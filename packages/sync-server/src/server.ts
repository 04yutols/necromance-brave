import { createServer, type Server, type IncomingMessage } from 'node:http';
import { createHash, timingSafeEqual, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { validateCloudCheckpoint, assertJsonData, type CloudCheckpoint, type CheckpointKind, type RemoteCheckpoint } from '@necromance/core-runtime';

export const MAX_BODY_BYTES=5*1024*1024;
export interface Account { accountId:string; tokenHash:string }
interface Operation {operationId:string;digest:string;revision:number;updatedAt:string}
interface AccountRecord {current:RemoteCheckpoint;history:RemoteCheckpoint[];operations:Operation[]}
interface PutRequest {schemaVersion:1;baseRevision:number;operationId:string;kind:CheckpointKind;checkpoint:CloudCheckpoint}
export const hashToken=(token:string)=>createHash('sha256').update(token).digest('hex');
async function atomicWrite(path:string,data:unknown){
  const temporary=`${path}.${randomUUID()}.tmp`;
  try{
    const file=await open(temporary,'wx',0o600);
    try{await file.writeFile(JSON.stringify(data));await file.sync();}finally{await file.close();}
    await rename(temporary,path);
    const directory=await open(resolve(path,'..'),'r');try{await directory.sync();}finally{await directory.close();}
  }finally{await unlink(temporary).catch(error=>{if(error.code!=='ENOENT')throw error;});}
}
function accountId(value:string){if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value))throw new Error('Invalid account ID');return value;}
export async function createAccount(dataDir:string,id:string):Promise<string>{
  accountId(id);const directory=resolve(dataDir);await mkdir(directory,{recursive:true,mode:0o700});
  const release=await lock(directory);
  try{
    const path=join(directory,'accounts.json');let accounts:Account[]=[];
    try{accounts=JSON.parse(await readFile(path,'utf8'));}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
    if(accounts.some(a=>a.accountId===id))throw new Error('Account already exists');
    const token=randomBytes(32).toString('base64url');accounts.push({accountId:id,tokenHash:hashToken(token)});await atomicWrite(path,accounts);return token;
  }finally{await release();}
}
async function lock(directory:string):Promise<()=>Promise<void>>{
  const path=join(directory,'.server.lock');
  for(let attempt=0;attempt<2;attempt++){
    try{
      const file=await open(path,'wx',0o600);await file.writeFile(String(process.pid));await file.close();
      return()=>unlink(path);
    }catch(error){
      if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;
      const owner=Number(await readFile(path,'utf8'));
      if(!Number.isSafeInteger(owner)||owner<1)throw new Error('Sync storage lock is invalid');
      try{process.kill(owner,0);throw new Error('Sync storage already in use');}
      catch(e){if((e as NodeJS.ErrnoException).code!=='ESRCH')throw e;}
      await unlink(path);
    }
  }
  throw new Error('Sync storage lock unavailable');
}
async function body(request:IncomingMessage):Promise<unknown>{
  const chunks:Buffer[]=[];let size=0;
  for await(const chunk of request){size+=chunk.length;if(size>MAX_BODY_BYTES)throw new Error('BODY_TOO_LARGE');chunks.push(chunk);}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function put(value:unknown):PutRequest{
  assertJsonData(value);const p=value as PutRequest;
  if(!p||p.schemaVersion!==1||!Number.isSafeInteger(p.baseRevision)||p.baseRevision<0||typeof p.operationId!=='string'||!/^[A-Za-z0-9_-]{16,128}$/.test(p.operationId)||!['ON_TOWN_ENTER','ON_FLOOR_BOSS_VICTORY'].includes(p.kind)||Object.keys(p).some(k=>!['schemaVersion','baseRevision','operationId','kind','checkpoint'].includes(k)))throw new Error('INVALID_REQUEST');
  validateCloudCheckpoint(p.checkpoint);return p;
}
export async function startSyncServer(options:{dataDir:string;accounts?:Account[];host?:string;port?:number;allowedOrigins?:string[];now?:()=>Date}):Promise<{server:Server;url:string;close():Promise<void>}>{
  const directory=resolve(options.dataDir);await mkdir(directory,{recursive:true,mode:0o700});
  const release=await lock(directory);
  try{
    const accounts=options.accounts??JSON.parse(await readFile(join(directory,'accounts.json'),'utf8')) as Account[];
    if(!Array.isArray(accounts)||!accounts.length||new Set(accounts.map(a=>a.accountId)).size!==accounts.length)throw new Error('Invalid sync accounts');
    for(const a of accounts){accountId(a.accountId);if(!/^[0-9a-f]{64}$/.test(a.tokenHash))throw new Error('Invalid token hash');}
    const origins=options.allowedOrigins??['http://127.0.0.1:5173','http://localhost:5173','http://127.0.0.1:4173','http://localhost:4173'];
    const now=options.now??(()=>new Date());const queues=new Map<string,Promise<unknown>>();
    const server=createServer(async(request,response)=>{
      const headers:Record<string,string>={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
      const send=(status:number,data:unknown)=>{response.writeHead(status,headers);response.end(JSON.stringify(data));};
      try{
        const origin=request.headers.origin;
        if(origin&&!origins.includes(origin)){send(403,{error:'ORIGIN_NOT_ALLOWED'});return;}
        if(origin)headers['Access-Control-Allow-Origin']=origin;
        if(request.url==='/healthz'&&request.method==='GET'){send(200,{status:'ok'});return;}
        if(request.url!=='/v1/save'){send(404,{error:'NOT_FOUND'});return;}
        if(request.method==='OPTIONS'){headers['Access-Control-Allow-Methods']='GET,PUT,OPTIONS';headers['Access-Control-Allow-Headers']='Authorization,Content-Type';send(204,{});return;}
        const token=/^Bearer ([A-Za-z0-9_-]{32,256})$/.exec(request.headers.authorization??'')?.[1];
        const hash=Buffer.from(hashToken(token??''),'hex');let account:Account|undefined;
        for(const a of accounts)if(timingSafeEqual(hash,Buffer.from(a.tokenHash,'hex')))account=a;
        if(!token||!account){send(401,{error:'UNAUTHORIZED'});return;}
        if(!['GET','PUT'].includes(request.method??'')){send(405,{error:'METHOD_NOT_ALLOWED'});return;}
        if(Number(request.headers['content-length'])>MAX_BODY_BYTES){send(413,{error:'BODY_TOO_LARGE'});return;}
        if(request.method==='PUT'&&!request.headers['content-type']?.startsWith('application/json')){send(415,{error:'JSON_REQUIRED'});return;}
        const update=request.method==='PUT'?put(await body(request)):undefined;
        const id=account.accountId;
        const task=(queues.get(id)??Promise.resolve()).then(async()=>{
          const path=join(directory,`${id}.json`);let record:AccountRecord|undefined;
          try{record=JSON.parse(await readFile(path,'utf8'));}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
          if(!update){send(record?200:404,record?.current??{error:'SAVE_NOT_FOUND'});return;}
          const digest=createHash('sha256').update(JSON.stringify({kind:update.kind,checkpoint:update.checkpoint})).digest('hex');
          const existing=record?.operations.find(o=>o.operationId===update.operationId);
          if(existing){
            if(existing.digest!==digest){send(422,{error:'OPERATION_ID_REUSED'});return;}
            send(200,{revision:existing.revision,updatedAt:existing.updatedAt,checkpoint:update.checkpoint});return;
          }
          if(update.baseRevision!==(record?.current.revision??0)){send(409,record?.current??{error:'REVISION_CONFLICT'});return;}
          const date=now(),updatedAt=date.toISOString(),revision=(record?.current.revision??0)+1;
          if(!Number.isSafeInteger(revision))throw new Error('REVISION_OVERFLOW');
          const current={revision,updatedAt,checkpoint:update.checkpoint},cutoff=date.getTime()-30*24*60*60*1000;
          const next:AccountRecord={current,history:[...(record?.history??[]),...(record?[record.current]:[])].filter(r=>Date.parse(r.updatedAt)>=cutoff).slice(-20),operations:[...(record?.operations??[]),{operationId:update.operationId,digest,revision,updatedAt}].filter(o=>Date.parse(o.updatedAt)>=cutoff).slice(-256)};
          await atomicWrite(path,next);send(200,current);
        });
        const queued=task.catch(()=>{});queues.set(id,queued);try{await task;}finally{if(queues.get(id)===queued)queues.delete(id);}
      }catch(error){
        if(!response.headersSent){const tooLarge=error instanceof Error&&error.message==='BODY_TOO_LARGE';send(tooLarge?413:error instanceof SyntaxError?400:request.method==='PUT'?422:500,{error:tooLarge?'BODY_TOO_LARGE':'REQUEST_FAILED'});}
        else response.end();
      }
    });
    server.requestTimeout=30000;server.headersTimeout=15000;
    await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(options.port??8787,options.host??'127.0.0.1',()=>{server.removeListener('error',reject);resolve();});});
    const address=server.address();if(!address||typeof address==='string')throw new Error('Invalid listen address');
    let closed=false;
    return{server,url:`http://${address.address.includes(':')?`[${address.address}]`:address.address}:${address.port}`,close:async()=>{if(closed)return;closed=true;await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));await release();}};
  }catch(error){await release();throw error;}
}
