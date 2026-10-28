import type{GameSave}from'./GameSaveStore.js';
import type{CloudState,CloudTransaction}from'../cloud/CloudSyncController.js';
import{decodeLocalSave}from'./LocalSaveCodec.js';

export type LocalSaveIssueCode='CONFLICT'|'CORRUPT'|'UNSUPPORTED'|'STORAGE_FAILED';
export class LocalSaveError extends Error{constructor(public readonly code:LocalSaveIssueCode,message:string){super(message);this.name='LocalSaveError';}}
export interface LocalSaveMeta{schemaVersion:1;revision:number;generation?:string;json?:string}
export interface LocalSaveBackup{id:number;json:string}
export interface LocalSaveInspection{data:unknown;meta?:LocalSaveMeta;backups:LocalSaveBackup[];inconsistent:boolean;issue?:LocalSaveError}
export interface SaveAdapter<T=GameSave>{
 /** True only when write and cloud save transactions validate the complete incoming local save. */
 readonly validatesLocalWrites?:true;
 read():Promise<T|undefined>;write(save:T):Promise<void>;cloudTransaction?:CloudTransaction;
 inspect?(observeOnly?:boolean):Promise<LocalSaveInspection>;
 replaceWithArchive?(save:T|undefined,reason:string):Promise<void>;
 issue?:LocalSaveError;
}
type DocumentValidator=(input:unknown)=>{migrated:boolean};
interface Cursor{revision:number;generation:string;json:string|undefined}
interface Contents{data:unknown;meta?:LocalSaveMeta;backups:LocalSaveBackup[];cloud:CloudState}
function json(value:unknown){return value===undefined?undefined:JSON.stringify(value);}
function revision(meta:LocalSaveMeta|undefined){if(!meta)return 0;if(meta.schemaVersion!==1)throw new LocalSaveError('UNSUPPORTED','端末保存の管理形式が新しい版です');if(!Number.isSafeInteger(meta.revision)||meta.revision<1||meta.json!==undefined&&typeof meta.json!=='string'||meta.generation!==undefined&&typeof meta.generation!=='string')throw new LocalSaveError('CORRUPT','端末保存の管理情報が壊れています');return meta.revision;}
function looseRevision(meta:LocalSaveMeta|undefined){return Number.isSafeInteger(meta?.revision)&&meta!.revision>=1?meta!.revision:0;}
function inspect(c:Contents):LocalSaveInspection{
 let issue:LocalSaveError|undefined;try{revision(c.meta);}catch(error){issue=error as LocalSaveError;}
 if(!Array.isArray(c.backups)){issue??=new LocalSaveError('CORRUPT','端末バックアップの管理情報が壊れています');c={...c,backups:[]};}
 let text:string|undefined;try{text=json(c.data);}catch{return{data:structuredClone(c.data),meta:c.meta,backups:structuredClone(c.backups),inconsistent:true,issue};}
 return{data:structuredClone(c.data),meta:structuredClone(c.meta),backups:structuredClone(c.backups),inconsistent:!!issue||!!c.meta&&c.meta.json!==text,issue};
}
function cursor(c:Contents):Cursor{let text:string|undefined;try{text=json(c.data);}catch{text=undefined;}return{revision:looseRevision(c.meta),generation:typeof c.meta?.generation==='string'?c.meta.generation:'',json:text};}
function changed(c:Contents,expected:Cursor|undefined,recovery=false,validate:DocumentValidator=decodeLocalSave){
 if(c.meta?.schemaVersion!==undefined&&c.meta.schemaVersion!==1)throw new LocalSaveError('UNSUPPORTED','端末保存の管理形式が新しい版です');
 if(!recovery)revision(c.meta);
 const actual=cursor(c);
 if(!expected){if(actual.revision!==0||c.data!==undefined)throw new LocalSaveError('CONFLICT','保存を読み直してから操作してください');}
 else if(actual.revision!==expected.revision||actual.generation!==expected.generation||(!recovery||expected.json!==undefined)&&actual.json!==expected.json)throw new LocalSaveError('CONFLICT','別のタブで端末保存が更新されました');
 if(!recovery&&c.meta&&actual.json!==c.meta.json)throw new LocalSaveError('CORRUPT','端末保存が管理情報と一致しません');
 if(!recovery&&c.data!==undefined&&validate(c.data).migrated)throw new LocalSaveError('CORRUPT','原本を保持して旧保存を移行してください');
}
function commit(c:Contents,data:unknown,validate:DocumentValidator=decodeLocalSave){
 if(data){const validated=validate(data);if(validated.migrated)throw new LocalSaveError('CORRUPT','旧保存を読み込んで移行してから保存してください');}
 const next=Math.max(revision(c.meta),...c.backups.map(b=>Number.isSafeInteger(b.id)?b.id:0))+1;if(!Number.isSafeInteger(next))throw new LocalSaveError('STORAGE_FAILED','端末保存の版番号が上限です');
 const text=json(data);
 if(c.data!==undefined){const previous=json(c.data);if(previous!==undefined&&previous!==text)c.backups=[{id:revision(c.meta),json:previous},...c.backups].slice(0,3);}
 c.data=structuredClone(data);c.meta={schemaVersion:1,revision:next,generation:c.meta?.generation??crypto.randomUUID(),json:text};
}
export interface MemorySaveBackend{contents:Contents;archives:{reason:string;data:unknown;meta?:LocalSaveMeta}[]}
export class MemorySaveAdapter<T=GameSave> implements SaveAdapter<T>{
 public readonly validatesLocalWrites=true;
 private expected?:Cursor;public issue?:LocalSaveError;
 constructor(private readonly backend:MemorySaveBackend={contents:{data:undefined,backups:[],cloud:{}},archives:[]},private readonly validate:DocumentValidator=decodeLocalSave){}
 public fork(){return new MemorySaveAdapter<T>(this.backend,this.validate);}
 public async inspect(observeOnly=false){const result=inspect(this.backend.contents);if(!observeOnly){this.expected=cursor(this.backend.contents);this.issue=undefined;}return result;}
 public async read(){return(await this.inspect()).data as T|undefined;}
 private mutate<T>(fn:(c:Contents)=>T){try{const copy=structuredClone(this.backend.contents),result=fn(copy);this.backend.contents=copy;return structuredClone(result);}catch(error){if(error instanceof LocalSaveError)this.issue=error;throw error;}}
 public async write(save:T){let next:Cursor|undefined;this.mutate(c=>{changed(c,this.expected,false,this.validate);commit(c,save,this.validate);next=cursor(c);});this.expected=next;this.issue=undefined;}
 public cloudTransaction:CloudTransaction=async update=>{let next:Cursor|undefined;const value=this.mutate(c=>{const result=update(structuredClone(c.cloud),structuredClone(c.data)as GameSave|undefined);if(result.save){changed(c,this.expected,false,this.validate);commit(c,result.save,this.validate);next=cursor(c);}c.cloud=result.state;return result.value;});if(next){this.expected=next;this.issue=undefined;}return value;};
 public async replaceWithArchive(save:T|undefined,reason:string){let next:Cursor|undefined;const archive=this.mutate(c=>{changed(c,this.expected,true,this.validate);const old={reason,data:structuredClone(c.data),meta:structuredClone(c.meta),backups:structuredClone(c.backups)},r=looseRevision(c.meta);c.data=undefined;c.meta=r?{schemaVersion:1,revision:r}:undefined;if(!Array.isArray(c.backups))c.backups=[];commit(c,save,this.validate);c.cloud={config:c.cloud.config?{...c.cloud.config,contextId:crypto.randomUUID()}:undefined,backup:c.cloud.backup};next=cursor(c);return old;});this.backend.archives.push(archive);this.expected=next;this.issue=undefined;}
}

// The IDB factory is injected; this module remains usable without a DOM.
export class IndexedDbSaveAdapter<T=GameSave> implements SaveAdapter<T>{
 public readonly validatesLocalWrites=true;
 private expected?:Cursor;public issue?:LocalSaveError;
 constructor(private readonly factory:any,private readonly name='necromance-brave',private readonly validate:DocumentValidator=decodeLocalSave){}
 private database():Promise<any>{return new Promise((resolve,reject)=>{const request=this.factory.open(this.name,1);request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('save'))request.result.createObjectStore('save');};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new LocalSaveError('STORAGE_FAILED','別の画面が保存データの更新を妨げています'));});}
 private async transaction<T>(mode:'readonly'|'readwrite',update:(c:Contents,store:any)=>T):Promise<T>{
  let db:any,callbackFailure:unknown;
  try{db=await this.database();return await new Promise<T>((resolve,reject)=>{
   const tx=db.transaction('save',mode),store=tx.objectStore('save'),keys=['current','local-meta','local-backups','cloud'],requests=keys.map(k=>store.get(k));let result:T,failure:unknown;
   requests.at(-1).onsuccess=()=>{try{result=update({data:requests[0].result,meta:requests[1].result,backups:requests[2].result??[],cloud:requests[3].result??{}},store);}catch(error){failure=callbackFailure=error;tx.abort();}};
   tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(failure??tx.error);tx.onabort=()=>reject(failure??tx.error);
  });}catch(error){if(error===callbackFailure&&!(error instanceof LocalSaveError))throw error;this.issue=error instanceof LocalSaveError?error:new LocalSaveError('STORAGE_FAILED','端末保存に失敗しました。容量と保存許可を確認してください');throw this.issue;}finally{db?.close();}
 }
 public async inspect(observeOnly=false){const result=await this.transaction('readonly',c=>inspect(c));if(!observeOnly){this.expected=cursor({data:result.data,meta:result.meta,backups:[],cloud:{}});this.issue=undefined;}return result;}
 public async read(){return(await this.inspect()).data as T|undefined;}
 private writeContents(c:Contents,store:any){if(c.data===undefined)store.delete('current');else store.put(c.data,'current');if(c.meta)store.put(c.meta,'local-meta');else store.delete('local-meta');store.put(c.backups,'local-backups');}
 public async write(save:T){const expected=this.expected;let next:Cursor|undefined;await this.transaction('readwrite',(c,store)=>{changed(c,expected,false,this.validate);commit(c,save,this.validate);this.writeContents(c,store);next=cursor(c);});this.expected=next;this.issue=undefined;}
 public cloudTransaction:CloudTransaction=async update=>{const expected=this.expected;let next:Cursor|undefined;const value=await this.transaction('readwrite',(c,store)=>{const result=update(structuredClone(c.cloud),c.data as GameSave|undefined);if(result.save){changed(c,expected,false,this.validate);commit(c,result.save,this.validate);this.writeContents(c,store);next=cursor(c);}store.put(result.state,'cloud');return result.value;});if(next){this.expected=next;this.issue=undefined;}return value;};
 public async replaceWithArchive(save:T|undefined,reason:string){const expected=this.expected;let next:Cursor|undefined;await this.transaction('readwrite',(c,store)=>{changed(c,expected,true,this.validate);const r=looseRevision(c.meta);store.put({reason,data:c.data,meta:c.meta,backups:c.backups},`archive:${crypto.randomUUID()}`);c.data=undefined;c.meta=r?{schemaVersion:1,revision:r}:undefined;if(!Array.isArray(c.backups))c.backups=[];commit(c,save,this.validate);c.cloud={config:c.cloud.config?{...c.cloud.config,contextId:crypto.randomUUID()}:undefined,backup:c.cloud.backup};store.put(c.cloud,'cloud');this.writeContents(c,store);next=cursor(c);});this.expected=next;this.issue=undefined;}
}
