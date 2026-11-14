import {createServer} from 'node:http';
import {readFile,writeFile,mkdir,cp,readdir,realpath} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {networkInterfaces} from 'node:os';
import {execFileSync} from 'node:child_process';
import {claimOutput} from './lib/necromance-verification.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));const args=process.argv.slice(2),opts={};
for(let i=0;i<args.length;i+=2){if(!['--output','--host','--port','--mode'].includes(args[i])||!args[i+1]||opts[args[i]])throw new Error('Use --output FRESH_DIRECTORY [--host PRIVATE_IP|auto|127.0.0.1] [--port PORT]');opts[args[i]]=args[i+1];}
if(!opts['--output'])throw new Error('Fresh output required');
const privateIp=s=>/^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(s);
const hosts=Object.entries(networkInterfaces()).filter(([name])=>/^(en\d|wlan|eth)/.test(name)).flatMap(([,entries])=>entries??[]).filter(n=>n.family==='IPv4'&&!n.internal&&privateIp(n.address)).map(n=>n.address);
const host=opts['--host']==='auto'?hosts[0]:opts['--host']??'127.0.0.1';if(!host||host!=='127.0.0.1'&&!privateIp(host))throw new Error('A local/private interface is required');const port=Number(opts['--port']??4198);if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Invalid port');
const out=await claimOutput(root,opts['--output']),site=resolve(out,'site');await cp(resolve(root,'packages/ui-client/dist'),site,{recursive:true,errorOnExist:true});
for(const name of ['review-portal.html','review-portal.js'])await cp(resolve(root,'packages/ui-client',name),resolve(site,name==='review-portal.html'?'review.html':name));
const hash=b=>createHash('sha256').update(b).digest('hex');const files=[];for(const name of (await readdir(site,{recursive:true})).sort()){try{const bytes=await readFile(resolve(site,name));files.push({path:name,bytes:bytes.length,sha256:hash(bytes)});}catch(e){if(e.code!=='EISDIR')throw e;}}
const build={scope:'OWNER_ONLY_NORMAL_GAME_REVIEW_NOT_RELEASE_OR_LEGACY_BATTLE_LAB',baseCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),createdAt:new Date().toISOString(),inputDigest:hash(JSON.stringify(files)),files};await writeFile(resolve(site,'review-build.json'),JSON.stringify(build,null,2)+'\n',{flag:'wx'});await mkdir(resolve(out,'reviews'));
const mode=opts['--mode']??'owner';if(!['owner','automated'].includes(mode)||mode==='automated'&&host!=='127.0.0.1')throw new Error('Invalid review mode');
const origin='http://'+host+':'+port,mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,origin);
 if(req.method==='POST'&&url.pathname==='/review-record'){
  if(req.headers.origin!==origin||!req.headers['content-type']?.startsWith('application/json')){res.writeHead(403).end();return;}
  let text='';for await(const chunk of req){text+=chunk;if(Buffer.byteLength(text)>32768){res.writeHead(413).end();return;}}
  const report=JSON.parse(text);if(report.scope!=='OWNER_PHYSICAL_REVIEW_SELF_REPORT_NOT_FIRST_TIME_UNASSISTED_OR_AUTOMATED_GATE'||report.buildDigest!==build.inputDigest||report.physicalAttestation!==true||typeof report.device!=='string'||!report.device.trim()||!['experienced','first_guided'].includes(report.experience)){res.writeHead(400).end();return;}
  const id='owner-'+Date.now()+'-'+randomUUID().slice(0,8);await writeFile(resolve(out,'reviews',id+'.json'),JSON.stringify({scope:mode==='owner'?'USER_SUBMITTED_SELF_REPORT_NOT_AGENT_VERIFIED_PHYSICAL_GATE':'AUTOMATED_REVIEW_PORTAL_TRANSPORT_TEST_NOT_HUMAN',id,receivedAt:new Date().toISOString(),buildDigest:build.inputDigest,report},null,2)+'\n',{flag:'wx'});res.writeHead(201,{'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify({id}));return;
 }
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
 const name=decodeURIComponent(url.pathname)==='/'?'index.html':'.'+decodeURIComponent(url.pathname),file=await realpath(resolve(site,name));if(!file.startsWith(site+sep)){res.writeHead(403).end();return;}const bytes=await readFile(file);res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream','cache-control':'no-store','x-content-type-options':'nosniff'}).end(req.method==='HEAD'?undefined:bytes);
}catch{res.writeHead(404).end('Not found');}});
server.listen(port,host,async()=>{const info={scope:build.scope,submissionMode:mode,url:origin+'/review.html',gameUrl:origin+'/necromance-opening.html',output:out,inputDigest:build.inputDigest,secureContextExpected:host==='127.0.0.1',physicalResults:'NOT_EXECUTED_UNTIL_OWNER_SUBMITS',offlineOnPrivateHttp:'UNAVAILABLE_REQUIRES_HTTPS'};await writeFile(resolve(out,'server.json'),JSON.stringify(info,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(info));});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));
