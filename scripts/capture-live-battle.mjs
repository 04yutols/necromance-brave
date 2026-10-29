import {createServer} from 'node:http';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {resolve,extname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {chromium} from '@playwright/test';
import {createGameSave,GameRuntime,CombatSession} from '../packages/core-runtime/dist/index.js';
import {SeededPRNG} from '../packages/cardinal-engine/dist/index.js';

// Isolated browser saves: this exporter never opens the user's browser or current game.
const root=resolve('packages/ui-client/dist'),out=resolve('docs/design/live-battle');await mkdir(out,{recursive:true});
const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname,path=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!path.startsWith(root+'/')){res.writeHead(403).end();return;}const body=await readFile(path);res.setHeader('content-type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'}[extname(path)]??'application/octet-stream'));res.end(body);}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`,work=await mkdtemp(join(tmpdir(),'live-battle-')),browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL==='chromium'?undefined:'chrome'});
try{
 const sources=[];
 for(const [name,axe,action]of [['normal',false,'NORMAL'],['heavy',true,'HEAVY']]){
  const g=new GameRuntime(createGameSave(76544));if(axe){const item=g.market.stock.find(w=>w.weaponType==='AXE_2H'&&w.rarity==='COMMON');g.save.inventory.playerWallet.col=item.price;g.purchase(item);g.equip(g.save.inventory.playerWeaponArsenal.find(w=>w.weaponType==='AXE_2H').id);}
  g.save.run.activeSpotId='SPOT_02_FIELD';g.combat=new CombatSession(g.party,g.ecosystem.monsters[0],0,new SeededPRNG(76544),g.events);g.combat.legacySkills=axe;g.combat.party.forEach((a,n)=>a.waitCount=n?1000:0);g.combat.enemy.waitCount=200;await g.persist();
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();await page.goto(url);await page.evaluate(async save=>{const db=await new Promise(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});await new Promise(resolve=>{const t=db.transaction('save','readwrite');t.objectStore('save').put(save,'current');t.oncomplete=resolve;});db.close();},g.save);await page.reload();await page.locator('[data-battle-scene][data-ready="true"]').waitFor();await page.locator('#app-viewport').screenshot({path:join(out,`${name}-mobile.png`)});
  await page.evaluate(()=>{
   const host=document.querySelector('[data-battle-scene]'),canvas=host.querySelector('canvas'),ctx=canvas.getContext('2d');window.battleCapture={frames:[],done:false};let begun=false,last=-Infinity,start=0;
   const sample=now=>{const data=ctx.getImageData(0,0,384,320).data;let raw='';for(let n=0;n<data.length;n+=8192)raw+=String.fromCharCode(...data.subarray(n,n+8192));window.battleCapture.frames.push({time:now-start,data:btoa(raw),phase:host.dataset.visualPhase??'IDLE'});last=now;};
   const tick=now=>{if(host.dataset.playing==='true'){if(!begun){begun=true;start=now;}if(now-last>=45)sample(now);}else if(begun){sample(now);window.battleCapture.done=true;return;}requestAnimationFrame(tick);};requestAnimationFrame(tick);
  });
  await page.locator(`[data-action="act"][data-value="${action}"]`).click();await page.waitForFunction(()=>window.battleCapture.done);const capture=await page.evaluate(()=>window.battleCapture.frames);sources.push({name,frames:capture.map(f=>({...f,rgba:Buffer.from(f.data,'base64')}))});await context.close();
 }
 // One weighted palette for both real browser captures keeps small sprite colors stable.
 const counts=new Map();for(const {frames}of sources)for(const {rgba}of frames)for(let i=0;i<rgba.length;i+=4){const key=rgba[i]<<16|rgba[i+1]<<8|rgba[i+2];counts.set(key,(counts.get(key)??0)+1);}
 const entries=Array.from(counts,([key,count])=>({rgb:[key>>>16,key>>>8&255,key&255],count})).sort((a,b)=>b.count-a.count),reserved=entries.slice(0,32),boxes=[entries.slice(32)];
 const ranges=box=>[0,1,2].map(c=>Math.max(...box.map(p=>p.rgb[c]))-Math.min(...box.map(p=>p.rgb[c])));
 while(boxes.length<224){let pick=-1,score=-1;for(let i=0;i<boxes.length;i++){if(boxes[i].length<2)continue;const s=Math.max(...ranges(boxes[i]))*Math.sqrt(boxes[i].reduce((n,p)=>n+p.count,0));if(s>score){score=s;pick=i;}}if(pick<0)break;const box=boxes.splice(pick,1)[0],range=ranges(box),axis=range.indexOf(Math.max(...range));box.sort((a,b)=>a.rgb[axis]-b.rgb[axis]);const total=box.reduce((n,p)=>n+p.count,0);let sum=0,split=1;for(let i=0;i<box.length-1;i++){sum+=box[i].count;split=i+1;if(sum>=total/2)break;}boxes.push(box.slice(0,split),box.slice(split));}
 const palette=[...reserved.map(p=>p.rgb),...boxes.map(box=>{const total=box.reduce((n,p)=>n+p.count,0);return[0,1,2].map(c=>Math.round(box.reduce((n,p)=>n+p.rgb[c]*p.count,0)/total));})];while(palette.length<256)palette.push([0,0,0]);const cache=new Map();
 const nearest=key=>{if(cache.has(key))return cache.get(key);const rgb=[key>>>16,key>>>8&255,key&255];let best=0,d=Infinity;for(let n=0;n<256;n++){const next=palette[n].reduce((sum,c,i)=>sum+(c-rgb[i])**2,0);if(next<d){d=next;best=n;}}cache.set(key,best);return best;};
 const clips=[],report=[];
 for(const {name,frames}of sources){const encoded=[];for(let n=0;n<frames.length;n++){const {rgba}=frames[n],bytes=new Uint8Array(384*320);for(let p=0;p<bytes.length;p++){const i=p*4;bytes[p]=nearest(rgba[i]<<16|rgba[i+1]<<8|rgba[i+2]);}const path=join(work,`${name}-${n}.idx`);await writeFile(path,bytes);encoded.push({path,delayCs:n===frames.length-1?80:Math.max(2,Math.round(((frames[n+1]?.time??frames[n].time+80)-frames[n].time)/10))});}const hit=frames.findIndex(f=>f.phase==='HIT');clips.push({name,width:384,height:320,frames:encoded,sampleFrame:Math.max(0,hit),output:join(out,`${name}.gif`),proof:join(out,`${name}-hit.png`)});report.push({name,frames:frames.length,timestamps:frames.map(f=>Math.round(f.time)),source:'Actual LiveBattleScene playback following GameRuntime.advance',seed:76544});}
 const manifest=join(work,'manifest.json');await writeFile(manifest,JSON.stringify({palette:palette.flat(),clips}));const run=spawnSync('swift',['-module-cache-path',join(tmpdir(),'codex-gif-module-cache'),resolve('scripts/encode-preview-gif.swift'),manifest],{encoding:'utf8'});if(run.status!==0)throw new Error(run.stderr||run.stdout);await writeFile(join(out,'CAPTURE.json'),JSON.stringify(report,null,2)+'\n');console.log(run.stdout.trim());
}finally{await browser.close();await new Promise(r=>server.close(r));await rm(work,{recursive:true,force:true});}
