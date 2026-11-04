import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const project=process.env.DEVICE_SITE_ROOT;if(!project)throw new Error('DEVICE_SITE_ROOT is required');
const root=await realpath(resolve(project,'dist'));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'};
createServer(async(req,res)=>{
 try{const url=new URL(req.url,'http://127.0.0.1:4191'),path=decodeURIComponent(url.pathname);
  if(path.endsWith('.html')){res.writeHead(307,{location:path.slice(0,-5)+url.search});res.end();return;}
  const file=resolve(root,path==='/'?'index.html':'.'+path+(extname(path)?'':'.html'));
  if(!file.startsWith(root+sep)){res.writeHead(403);res.end();return;}
  const actual=await realpath(file);if(!actual.startsWith(root+sep)){res.writeHead(403);res.end();return;}
  const bytes=await readFile(actual);res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream','cache-control':'no-store','content-length':bytes.length});res.end(req.method==='HEAD'?undefined:bytes);
 }catch{res.writeHead(404,{'content-type':'text/plain'});res.end('Not found');}
}).listen(4191,'127.0.0.1',()=>console.log('Device package preview: http://127.0.0.1:4191/'));
