import{createRequire}from'node:module';
import{readFile,writeFile}from'node:fs/promises';
import{createHash}from'node:crypto';
import{pathToFileURL}from'node:url';
import{resolve}from'node:path';
import{CardinalSwordStudy,CardinalPixelStudio}from'../packages/cardinal-engine/dist/index.js';
import{encodePixelApng}from'./lib/pixel-apng.mjs';
const require=createRequire(new URL('../packages/ui-client/package.json',import.meta.url)),{chromium}=require('@playwright/test'),{build}=await import(pathToFileURL(require.resolve('vite')));
const root='docs/design/sword-polish',catalog=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/catalog.json')),rig=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/sword/rig.json')),study=new CardinalSwordStudy(catalog,rig),baseline=new CardinalPixelStudio(catalog),hash=p=>createHash('sha256').update(p).digest('hex');
const recipe=(seed,enemy)=>study.recipe({seed,actor:'PLAYER',enemy,weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:`studio/${enemy}`});
const times=[0,89,90,145,199,200,240,247,248,264,280,296,304,312,319,320,336,352,367,368,400,409,450,500,535,620,690,759,760,1080],cases=[],metrics=[];
const measure=pixels=>{let edge=0,partial=0,visible=0;for(let n=0;n<256*224;n++){const a=pixels[n*4+3];if(a){visible++;if(n%256===0||n%256===255||n<256||n>=256*223)edge++;if(a!==255)partial++;}}return{edge,partial,visible};};
for(const enemy of ['SLIME','WOLF','GOLEM']){
 const r=recipe(7,enemy);let previous,upperError=0,lowerError=0,handStep=0,headStep=0,tipStep=0,feetPassed=true,bladePassed=true;
 for(let time=0;time<=760;time++){
  const g=study.sample(r,time),length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);upperError=Math.max(upperError,Math.abs(length(g.shoulder,g.elbow)-17));lowerError=Math.max(lowerError,Math.abs(length(g.elbow,g.hand)-18));
  if(previous){handStep=Math.max(handStep,length(g.hand,previous.hand));headStep=Math.max(headStep,length(g.head,previous.head));tipStep=Math.max(tipStep,length(g.tip,previous.tip));}
  feetPassed&&=g.rearFoot[0]===75&&g.rearFoot[1]===208&&g.frontFoot[1]<=208&&(!(time>=320&&time<=500)||g.frontFoot[0]===137&&g.frontFoot[1]===208);
  bladePassed&&=g.tip[1]<=206.5;previous=g;
 }
 metrics.push({enemy,samples:761,upperError,lowerError,maxHandStepPerMs:handStep,maxHeadStepPerMs:headStep,maxTipStepPerMs:tipStep,feetPassed,bladePassed,passed:upperError<.02&&lowerError<.02&&handStep<4&&headStep<.5&&tipStep<8&&feetPassed&&bladePassed});
}
for(const seed of [7,388291,9001])for(const enemy of ['SLIME','WOLF','GOLEM'])for(const time of times){
 const r=recipe(seed,enemy),frame=study.renderFrame(r,time),actor=frame.actor,fx=study.renderEffects(r,time);cases.push({recipe:r,time,sceneSha256:hash(frame.pixels),actorSha256:hash(actor),effectSha256:hash(fx),actor:measure(actor),effects:measure(fx),roundtrip:hash(study.renderFrame(JSON.parse(JSON.stringify(r)),time).pixels)});
}
const bundle=await build({configFile:false,logLevel:'silent',build:{write:false,lib:{entry:resolve('packages/cardinal-engine/src/visual/CardinalSwordStudy.ts'),formats:['es'],fileName:'sword'},minify:false}}),code=(Array.isArray(bundle)?bundle[0]:bundle).output.find(o=>o.type==='chunk'&&o.isEntry).code;
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();await page.goto(pathToFileURL(resolve('packages/ui-client/pixel-lab.html')).href);
 const result=await page.evaluate(async({catalog,rig,code,cases})=>{
  const{CardinalSwordStudy}=await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'}))),study=new CardinalSwordStudy(catalog,rig),rows=[];
  const sha=async p=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(p))),n=>n.toString(16).padStart(2,'0')).join('');
  for(const c of cases){const frame=study.renderFrame(c.recipe,c.time);rows.push({scene:await sha(frame.pixels),actor:await sha(frame.actor),effects:await sha(study.renderEffects(c.recipe,c.time))});}
  const r=cases.find(c=>c.recipe.scene.enemy==='WOLF').recipe,times=[0,145,240,280,304,320,409,620],canvas=document.createElement('canvas');canvas.width=2048;canvas.height=1024;const ctx=canvas.getContext('2d');ctx.fillStyle='#19252a';ctx.fillRect(0,0,2048,1024);ctx.imageSmoothingEnabled=false;
  for(let i=0;i<times.length;i++){const frame=study.renderFrame(r,times[i]),part=document.createElement('canvas');part.width=256;part.height=224;part.getContext('2d').putImageData(new ImageData(frame.actor,256,224),0,0);const x=i%4*512,y=Math.floor(i/4)*512;ctx.drawImage(part,x,y,512,448);ctx.fillStyle='#d7c496';ctx.font='18px monospace';ctx.fillText(`${times[i]} ms`,x+20,y+480);}
  return{rows,poses:canvas.toDataURL()};
 },{catalog,rig,code,cases});
 await writeFile('docs/verification/sword-polish-poses.png',Buffer.from(result.poses.split(',')[1],'base64'));
 const r=recipe(7,'WOLF'),animation=[],comparison=[],animationRows=[];
 const oldTime=t=>Math.max(0,Math.round(t<=320?t*305/320:305+(t-320)*335/440));
 for(let time=0;time<1080;time+=16){const frame=study.renderFrame(r,time),old=baseline.renderScene(r.scene,oldTime(time)).pixels,both=new Uint8ClampedArray(768*256*4);for(let y=0;y<256;y++){both.set(old.subarray(y*384*4,(y+1)*384*4),y*768*4);both.set(frame.pixels.subarray(y*384*4,(y+1)*384*4),y*768*4+384*4);}animation.push(frame.pixels);comparison.push(both);animationRows.push({time,beforeTime:oldTime(time),sha256:hash(frame.pixels)});}
 await writeFile(`${root}/attack.png`,encodePixelApng(384,256,animation,16));await writeFile(`${root}/before-after.png`,encodePixelApng(768,256,comparison,16));await writeFile(`${root}/animation-frames.json`,JSON.stringify({recipe:r,frameDurationMs:16,frames:animationRows},null,2)+'\n');
 const report={version:CardinalSwordStudy.version,rigDigest:study.digest,passed:metrics.every(m=>m.passed)&&cases.every((c,i)=>c.actor.edge===0&&c.actor.partial===0&&c.effects.edge===0&&c.effects.partial===0&&c.roundtrip===c.sceneSha256&&result.rows[i].scene===c.sceneSha256&&result.rows[i].actor===c.actorSha256&&result.rows[i].effects===c.effectSha256),metrics,cases:cases.map((c,i)=>({...c,browser:result.rows[i]}))};
 await writeFile('docs/verification/sword-polish-audit.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({passed:report.passed,cases:cases.length,animationFrames:animation.length,metrics,failures:cases.filter((c,i)=>c.actor.edge||c.actor.partial||c.effects.edge||c.effects.partial||c.roundtrip!==c.sceneSha256||result.rows[i].scene!==c.sceneSha256)}));if(!report.passed)process.exitCode=1;
}finally{await browser.close();}
