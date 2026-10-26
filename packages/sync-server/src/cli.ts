import { resolve } from 'node:path';
import { createAccount, startSyncServer } from './server.js';
const [command,...args]=process.argv.slice(2);
const option=(name:string)=>{const at=args.indexOf(name);return at>=0?args[at+1]:undefined;};
const dataDir=resolve(option('--data-dir')??'.local/sync-server');
try{
  if(command==='account'){
    const id=option('--account');if(!id)throw new Error('--account is required');
    const token=await createAccount(dataDir,id);
    console.log(`Account created: ${id}\nBearer token (store privately): ${token}`);
  }else if(command==='serve'){
    const port=Number(option('--port')??8787);if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid port');
    const service=await startSyncServer({dataDir,host:option('--host')??'127.0.0.1',port,allowedOrigins:option('--origins')?.split(',')});
    console.log(`Sync server listening: ${service.url}`);
    const close=()=>{void service.close().then(()=>process.exit(0),()=>process.exit(1));};process.once('SIGINT',close);process.once('SIGTERM',close);
  }else throw new Error('Use account or serve');
}catch(error){console.error(error instanceof Error?error.message:'Sync server failed');process.exitCode=1;}
