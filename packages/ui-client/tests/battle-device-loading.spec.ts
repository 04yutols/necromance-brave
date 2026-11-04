import {test,expect} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {emptyLoadTiming,readLoadPerformance,MAX_LOAD_RESOURCES} from '../src/renderer/BattleLoadTiming.js';
const root=process.env.DEVICE_EVIDENCE_DIR??fileURLToPath(new URL('../../../docs/design/device-quality/loading-cost/regression/',import.meta.url));

test('loading entries retain unavailable and reported-zero fields while omitting queries and unrelated origins',()=>{
 const origin='https://probe.example',data=readLoadPerformance({getEntriesByType:type=>type==='navigation'?[{name:origin+'/battle-flow-lab.html?secret=hidden',duration:20,fetchStart:0}]:[
  {name:origin+'/pixel-studio/catalog.json?secret=hidden',initiatorType:'fetch',startTime:5,duration:12,transferSize:0,decodedBodySize:NaN,responseStart:-1},
  {name:'https://other.example/assets/private.js?secret=hidden',duration:1},
  {name:origin+'/auth/private?secret=hidden',duration:1}
 ]},origin);
 expect(data.navigation).toMatchObject({path:'/battle-flow-lab.html',duration:20,fetchStart:0,responseStart:null});
 expect(data.resources).toHaveLength(1);expect(data.resources![0]).toMatchObject({path:'/pixel-studio/catalog.json',initiatorType:'fetch',transferSize:0,decodedBodySize:null,responseStart:null});expect(data.resourceCount).toBe(1);expect(data.resourcesTruncated).toBe(false);expect(JSON.stringify(data)).not.toContain('secret');
});
test('unavailable loading APIs remain null and do not become zero-time or zero-byte records',()=>{
 const expected={navigation:null,resources:null,resourceCount:null,resourcesTruncated:null};expect(readLoadPerformance(undefined,'https://probe.example')).toEqual(expected);expect(readLoadPerformance({getEntriesByType(){throw new Error('unsupported');}},'https://probe.example')).toEqual(expected);
 expect(emptyLoadTiming()).toMatchObject({frameNavigationMs:null,postLoadReadyMs:null,collectionMs:null,...expected});
 expect(readLoadPerformance({getEntriesByType:()=>[]},'https://probe.example')).toEqual({...expected,resources:[],resourceCount:0,resourcesTruncated:false});
});
test('loading resources are bounded and a resource API failure does not erase available navigation data',()=>{
 const origin='https://probe.example',entries=Array.from({length:MAX_LOAD_RESOURCES+2},(_,n)=>({name:origin+`/assets/file-${n}.js`,duration:n}));
 const data=readLoadPerformance({getEntriesByType:type=>type==='resource'?entries:[]},origin);expect(data.resources).toHaveLength(MAX_LOAD_RESOURCES);expect(data.resourceCount).toBe(MAX_LOAD_RESOURCES+2);expect(data.resourcesTruncated).toBe(true);
 const partial=readLoadPerformance({getEntriesByType:type=>{if(type==='resource')throw new Error('unsupported');return[{name:origin+'/battle-flow-lab.html',duration:10}];}},origin);expect(partial.navigation?.duration).toBe(10);expect(partial.resources).toBeNull();
});

test('a delayed material fetch is exported with separate loading milestones and unchanged skip results',async({page,browserName,baseURL})=>{
 test.setTimeout(60000);let delayed=false;
 // Delay actual HTTP response headers; browser interception timings differ between engines.
 const server=createServer(async(req,res)=>{try{const target=new URL(req.url!,baseURL);if(target.origin!==new URL(baseURL!).origin){res.writeHead(403);res.end();return;}const response=await fetch(target),body=Buffer.from(await response.arrayBuffer());if(target.pathname==='/pixel-studio/catalog.json'){await new Promise(resolve=>setTimeout(resolve,250));delayed=true;}res.writeHead(response.status,{'content-type':response.headers.get('content-type')??'application/octet-stream'});res.end(body);}catch{res.writeHead(502);res.end();}});
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const address=server.address();if(!address||typeof address==='string')throw new Error('Test HTTP server unavailable');
 try{
 await page.goto(`http://127.0.0.1:${address.port}/battle-device-lab.html`);await page.locator('#enemy').selectOption('SKEL_WYVERN');await page.locator('#speed').selectOption('SKIP');await page.locator('#start').click();await expect(page.locator('#status')).toContainText('計測が完了',{timeout:45000});
 const data=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('necromance-device-probe-report-v1')!)),load=data.loading;
 expect(data.status).toBe('COMPLETE');expect(load.version).toBe('battle-load-timing-1');expect(load.frameNavigationMs).toBeGreaterThanOrEqual(0);expect(load.postLoadReadyMs).toBeGreaterThanOrEqual(0);expect(load.collectionMs).toBeGreaterThanOrEqual(0);expect(load.frameNavigationMs+load.postLoadReadyMs).toBeCloseTo(data.loadToReadyMs,5);
 const catalog=load.resources.find((r:any)=>r.path==='/pixel-studio/catalog.json');expect(delayed).toBe(true);expect(catalog).toBeTruthy();expect(catalog.duration).toBeGreaterThanOrEqual(240);expect(load.resources.every((r:any)=>r.path.startsWith('/')&&!r.path.includes('?'))).toBe(true);
 expect(data.trials[0].outcomeMatches&&data.trials[0].cleanup).toBe(true);expect(data.trials[0].samples).toEqual([]);expect(data.trials[0].metrics.p95Ms).toBeNull();await mkdir(root,{recursive:true});await writeFile(root+`${browserName}-loading-delayed.json`,JSON.stringify(data,null,2)+'\n');
 }finally{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
});
test('unsupported child timing APIs do not prevent loading or invent resource timings',async({page,browserName})=>{
 test.setTimeout(60000);await page.addInitScript(()=>{if(window.parent!==window)Object.defineProperty(performance,'getEntriesByType',{configurable:true,value:()=>{throw new Error('unsupported timing API');}});});
 await page.goto('/battle-device-lab.html');await page.locator('#speed').selectOption('SKIP');await page.locator('#start').click();await expect(page.locator('#status')).toContainText('計測が完了',{timeout:45000});
 const data=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('necromance-device-probe-report-v1')!));expect(data.status).toBe('COMPLETE');expect(data.loading).toMatchObject({navigation:null,resources:null,resourceCount:null,resourcesTruncated:null});expect(data.loading.frameNavigationMs+data.loading.postLoadReadyMs).toBeCloseTo(data.loadToReadyMs,5);expect(data.trials[0].outcomeMatches&&data.trials[0].cleanup).toBe(true);await mkdir(root,{recursive:true});await writeFile(root+`${browserName}-loading-unavailable.json`,JSON.stringify(data,null,2)+'\n');
});
