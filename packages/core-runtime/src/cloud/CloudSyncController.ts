import type { SaveAdapter, GameSave } from '../store/GameSaveStore.js';
import { createCloudCheckpoint, restoreCloudCheckpoint, validateCloudCheckpoint, type CloudCheckpoint, type CheckpointKind } from './CloudCheckpoint.js';

export interface RemoteCheckpoint { revision:number; updatedAt:string; checkpoint:CloudCheckpoint }
export interface PendingCheckpoint { operationId:string; baseRevision?:number; kind:CheckpointKind; checkpoint:CloudCheckpoint }
export interface CloudState {
  config?:{endpoint:string;token:string;contextId:string};
  revision?:number;
  pending?:PendingCheckpoint;
  conflict?:RemoteCheckpoint;
  lastError?:string;
  lastSyncedAt?:string;
  lastSyncedCheckpoint?:string;
  backup?:GameSave;
}
export interface CloudTransactionResult<T> {state:CloudState;save?:GameSave;value:T}
export type CloudTransaction = <T>(update:(state:CloudState,save:GameSave|undefined)=>CloudTransactionResult<T>)=>Promise<T>;
export type CloudStatus = {connected:boolean;endpoint?:string;pending:boolean;conflict?:{revision:number;updatedAt:string;playerName:string;level:number};revision?:number;lastError?:string;lastSyncedAt?:string;hasBackup:boolean};
interface HttpResponse {status:number;json():Promise<unknown>}
export type CloudFetch = (url:string,options:{method:string;headers:Record<string,string>;body?:string;signal:AbortSignal})=>Promise<HttpResponse>;
function endpoint(value:string):string {
  const url=new URL(value);
  if(url.username||url.password||url.search||url.hash||url.pathname!=='/'||!(url.protocol==='https:'||url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)))throw new Error('同期先はHTTPSまたはローカルHTTPを指定してください');
  return url.origin;
}
export class CloudSyncController {
  private readonly transaction:CloudTransaction;
  private flushing?:Promise<void>;
  public onChange?:()=>void;
  public readonly validatesLocalWrites:boolean;
  constructor(adapter:SaveAdapter,private readonly fetcher:CloudFetch=(url,options)=>globalThis.fetch(url,options),private readonly timeoutMs=5000){
    this.validatesLocalWrites=adapter.validatesLocalWrites===true;
    if(!adapter.cloudTransaction)throw new Error('Cloud sync requires atomic local storage');
    this.transaction=adapter.cloudTransaction.bind(adapter);
  }
  private async change<T>(update:(state:CloudState,save:GameSave|undefined)=>CloudTransactionResult<T>){const result=await this.transaction(update);this.onChange?.();return result;}
  private state(){return this.transaction(state=>({state,value:structuredClone(state)}));}
  public async status():Promise<CloudStatus>{
    const s=await this.state();
    return {connected:!!s.config,endpoint:s.config?.endpoint,pending:!!s.pending,revision:s.revision,lastError:s.lastError,lastSyncedAt:s.lastSyncedAt,hasBackup:!!s.backup,conflict:s.conflict?{revision:s.conflict.revision,updatedAt:s.conflict.updatedAt,playerName:s.conflict.checkpoint.profile.playerName,level:s.conflict.checkpoint.profile.playerLevel}:undefined};
  }
  public async configure(url:string,token:string){
    const address=endpoint(url);
    if(!/^[A-Za-z0-9_-]{32,256}$/.test(token))throw new Error('認証トークンの形式が正しくありません');
    await this.change(s=>({state:{config:{endpoint:address,token,contextId:crypto.randomUUID()},backup:s.backup},value:undefined}));
  }
  public async disconnect(){await this.change(s=>({state:{backup:s.backup},value:undefined}));}
  public async persistLocal(save:GameSave,kind?:CheckpointKind){
    // Projection failures must not roll back a successful local game save.
    let checkpoint:CloudCheckpoint|undefined,error:string|undefined;
    if(kind)try{checkpoint=createCloudCheckpoint(save);}catch{error='CHECKPOINT_INVALID';}
    await this.change(s=>{
      if(s.config&&kind){
        if(checkpoint){
          const same=JSON.stringify(s.pending?.checkpoint)===JSON.stringify(checkpoint);
          if(!same&&(s.pending||JSON.stringify(checkpoint)!==s.lastSyncedCheckpoint))s.pending={operationId:crypto.randomUUID(),baseRevision:s.revision,kind,checkpoint};
        }
        s.lastError=error;
      }
      return{state:s,save:structuredClone(save),value:undefined};
    });
    void this.flush().catch(()=>{});
  }
  private async request(s:CloudState,method:string,body?:unknown):Promise<{status:number;data:unknown}>{
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),this.timeoutMs);
    try{
      const response=await this.fetcher(`${s.config!.endpoint}/v1/save`,{method,headers:{Authorization:`Bearer ${s.config!.token}`,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:abort.signal});
      const data=await response.json();return{status:response.status,data};
    }finally{clearTimeout(timer);}
  }
  private remote(value:unknown):RemoteCheckpoint{
    const r=value as RemoteCheckpoint;
    if(!r||!Number.isSafeInteger(r.revision)||r.revision<1||typeof r.updatedAt!=='string'||!Number.isFinite(Date.parse(r.updatedAt)))throw new Error('Invalid remote revision');
    validateCloudCheckpoint(r.checkpoint);return r;
  }
  public flush():Promise<void>{
    if(this.flushing)return this.flushing;
    const job=this.flushLoop().catch(async()=>{await this.change(s=>({state:{...s,lastError:'NETWORK_OR_SERVER_ERROR'},value:undefined}));}).finally(()=>{if(this.flushing===job)this.flushing=undefined;void this.state().then(s=>{if(s.config&&s.pending&&!s.conflict&&!s.lastError)void this.flush().catch(()=>{});}).catch(()=>{});});
    this.flushing=job;return job;
  }
  private async flushLoop(){
    // A bounded loop coalesces new checkpoints without blocking gameplay.
    for(let attempt=0;attempt<16;attempt++){
      const s=await this.state();if(!s.config||!s.pending||s.conflict||s.lastError==='CHECKPOINT_INVALID')return;
      const context=s.config.contextId;
      try{
        if(s.revision===undefined){
          const response=await this.request(s,'GET');
          if(response.status!==200&&response.status!==404)throw new Error(response.status===401?'AUTH_REQUIRED':'SERVER_ERROR');
          const remote=response.status===200?this.remote(response.data):undefined;
          await this.change(current=>{
            if(current.config?.contextId===context){if(remote)current.conflict=remote;else{current.revision=0;if(current.pending)current.pending.baseRevision=0;}delete current.lastError;}
            return{state:current,value:undefined};
          });
          continue;
        }
        const pending=s.pending;
        const response=await this.request(s,'PUT',{schemaVersion:1,baseRevision:pending.baseRevision??s.revision,operationId:pending.operationId,kind:pending.kind,checkpoint:pending.checkpoint});
        if(response.status===409){
          const remote=this.remote(response.data);
          await this.change(current=>{
            if(current.config?.contextId===context){
              if((current.revision??0)>=remote.revision){if(current.pending)current.pending.baseRevision=current.revision;}
              else current.conflict=remote;
            }
            return{state:current,value:undefined};
          });continue;
        }
        if(response.status!==200)throw new Error(response.status===401?'AUTH_REQUIRED':'SERVER_ERROR');
        const ack=this.remote(response.data);
        await this.change(current=>{
          if(current.config?.contextId===context){
            current.revision=Math.max(current.revision??0,ack.revision);current.lastSyncedAt=ack.updatedAt;current.lastSyncedCheckpoint=JSON.stringify(ack.checkpoint);delete current.lastError;
            if(current.pending?.operationId===pending.operationId)delete current.pending;
            else if(current.pending)current.pending.baseRevision=current.revision;
            if(current.conflict&&current.conflict.revision<=ack.revision)delete current.conflict;
          }
          return{state:current,value:undefined};
        });
      }catch(error){
        await this.change(current=>{if(current.config?.contextId===context)current.lastError=error instanceof Error&&error.message==='AUTH_REQUIRED'?'AUTH_REQUIRED':'NETWORK_OR_SERVER_ERROR';return{state:current,value:undefined};});return;
      }
    }
  }
  public async inspectRemote(){
    const s=await this.state();if(!s.config)throw new Error('同期先を設定してください');
    try{
      const response=await this.request(s,'GET');
      if(response.status!==200)throw new Error(response.status===404?'クラウドに保存データがありません':'クラウドを読み込めませんでした');
      const remote=this.remote(response.data);
      await this.change(current=>{if(current.config?.contextId===s.config!.contextId)current.conflict=remote;return{state:current,value:undefined};});
    }catch(error){await this.change(current=>{if(current.config?.contextId===s.config!.contextId)current.lastError='NETWORK_OR_SERVER_ERROR';return{state:current,value:undefined};});throw error;}
  }
  public async chooseLocal(save:GameSave){
    const checkpoint=createCloudCheckpoint(save);
    await this.change(s=>{
      if(!s.config||!s.conflict)throw new Error('比較するクラウド保存がありません');
      s.revision=s.conflict.revision;s.pending={operationId:crypto.randomUUID(),baseRevision:s.revision,kind:'ON_TOWN_ENTER',checkpoint};delete s.conflict;delete s.lastError;
      return{state:s,save:structuredClone(save),value:undefined};
    });await this.flush();
  }
  public async chooseRemote():Promise<GameSave>{
    return this.change((s,local)=>{
      if(!s.config||!s.conflict)throw new Error('比較するクラウド保存がありません');
      if(local&&(local.run.activeSpotId!=='SPOT_01_TOWN'||local.run.combatSnapshot||local.profile.authorityTrial?.status==='ACTIVE'))throw new Error('街へ帰還してから復元してください');
      const restored=restoreCloudCheckpoint(s.conflict.checkpoint);s.backup=local?structuredClone(local):s.backup;s.revision=s.conflict.revision;s.lastSyncedAt=s.conflict.updatedAt;s.lastSyncedCheckpoint=JSON.stringify(s.conflict.checkpoint);delete s.pending;delete s.conflict;delete s.lastError;
      return{state:s,save:restored,value:restored};
    });
  }
  public async restoreBackup():Promise<GameSave>{
    return this.change((s,local)=>{
      if(!s.backup)throw new Error('端末バックアップがありません');
      if(local&&(local.run.activeSpotId!=='SPOT_01_TOWN'||local.run.combatSnapshot||local.profile.authorityTrial?.status==='ACTIVE'))throw new Error('街へ帰還してから復元してください');
      const restored=structuredClone(s.backup);s.backup=local;delete s.pending;delete s.conflict;s.revision=undefined;
      return{state:s,save:restored,value:restored};
    });
  }
}
