import{createRequire}from'node:module';
import{pathToFileURL}from'node:url';
import{readFile,writeFile}from'node:fs/promises';
import{createHash}from'node:crypto';
import{resolve}from'node:path';
import{CardinalPixelStudio,STUDIO_POSES,STUDIO_ENEMY_POSES}from'../packages/cardinal-engine/dist/index.js';
import{encodePixelApng}from'./lib/pixel-apng.mjs';
const require=createRequire(new URL('../packages/ui-client/package.json',import.meta.url)),{chromium}=require('@playwright/test'),{build}=await import(pathToFileURL(require.resolve('vite')));
const root='docs/design/pixel-studio',catalogText=await readFile('packages/ui-client/public/pixel-studio/catalog.json','utf8'),catalog=JSON.parse(catalogText),bake=JSON.parse(await readFile(`${root}/BAKE.json`,'utf8')),engine=new CardinalPixelStudio(catalog);
const hash=p=>createHash('sha256').update(p).digest('hex');
const sourceHashesMatch=(await Promise.all(Object.entries(bake.sourceHashes).map(async([file,sha])=>hash(await readFile(`${root}/sources/${file}`))===sha))).every(Boolean),catalogFileHashMatches=hash(catalogText)===bake.catalogSha256;
const cases=[],base=(seed,actor,weapon,enemy='SLIME')=>engine.recipe({seed,actor,weapon,enemy,subjectId:`${actor}/pixel-studio`,itemId:`studio/${weapon}`,enemyId:`studio/${enemy}`});
const measure=(pixels,width)=>{let visible=0,edge=0,partial=0;const height=pixels.length/4/width;for(let i=3;i<pixels.length;i+=4){const a=pixels[i];if(!a)continue;visible++;if(a!==255)partial++;const n=(i-3)/4,x=n%width,y=Math.floor(n/width);if(x===0||x===width-1||y===0||y===height-1)edge++;}return{visible,edge,partial};};
const add=(kind,recipe,value,pixels,width=256)=>cases.push({kind,recipe,value,sha256:hash(pixels),...measure(pixels,width)});
for(const seed of [7,388291,9001]){
  for(const actor of engine.actorIds)for(const weapon of engine.supportedWeapons(actor)){
    const r=base(seed,actor,weapon);
    for(const pose of STUDIO_POSES)add('ACTOR',r,pose,engine.renderActor(r,pose));
    for(let frame=0;frame<8;frame++)add('EFFECT',r,frame*32,engine.renderEffect(r,frame*32));
    const{impactAt,duration}=CardinalPixelStudio.sampleAttack(weapon,0),times=[0,impactAt-1,impactAt,impactAt+32,impactAt+96,impactAt+224,duration-1,duration];
    for(const enemy of engine.enemyIds){const sceneRecipe=base(seed,actor,weapon,enemy);for(const time of times)add('SCENE',sceneRecipe,time,engine.renderScene(sceneRecipe,time).pixels,384);}
  }
  for(const enemy of engine.enemyIds){const r=base(seed,'PLAYER','SWORD_1H',enemy);for(const pose of STUDIO_ENEMY_POSES)add('ENEMY',r,pose,engine.renderEnemy(r,pose));}
}
const bundle=await build({configFile:false,logLevel:'silent',build:{write:false,lib:{entry:resolve('packages/cardinal-engine/src/visual/CardinalPixelStudio.ts'),formats:['es'],fileName:'studio'},minify:false}}),code=(Array.isArray(bundle)?bundle[0]:bundle).output.find(o=>o.type==='chunk'&&o.isEntry).code;
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();await page.goto(pathToFileURL(resolve('packages/ui-client/pixel-lab.html')).href);
 const result=await page.evaluate(async({catalog,code,cases})=>{
  const{CardinalPixelStudio}=await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'}))),engine=new CardinalPixelStudio(catalog),hashes=[];
  for(const c of cases){let pixels;if(c.kind==='ACTOR')pixels=engine.renderActor(c.recipe,c.value);else if(c.kind==='ENEMY')pixels=engine.renderEnemy(c.recipe,c.value);else if(c.kind==='EFFECT')pixels=engine.renderEffect(c.recipe,c.value);else pixels=engine.renderScene(c.recipe,c.value).pixels;
    hashes.push(Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(pixels))),n=>n.toString(16).padStart(2,'0')).join(''));
  }
  const base=(actor,weapon,enemy='SLIME')=>engine.recipe({seed:7,actor,weapon,enemy,subjectId:`${actor}/pixel-studio`,itemId:`studio/${weapon}`,enemyId:`studio/${enemy}`});
  const draw=(ctx,pixels,width,height,x,y,scale)=>{const c=document.createElement('canvas');c.width=width;c.height=height;c.getContext('2d').putImageData(new ImageData(pixels,width,height),0,0);ctx.drawImage(c,x,y,width*scale,height*scale);};
  const board=(columns,rows,cellWidth,cellHeight)=>{const canvas=document.createElement('canvas');canvas.width=columns*cellWidth;canvas.height=rows*cellHeight;const ctx=canvas.getContext('2d');ctx.fillStyle='#19252a';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=false;ctx.font='18px monospace';return{canvas,ctx};};
  const cast=board(3,2,512,480);let index=0;
  for(const actor of engine.actorIds){const weapon=engine.supportedWeapons(actor)[0];draw(cast.ctx,engine.renderActor(base(actor,weapon),'IDLE'),256,224,index*512,0,2);cast.ctx.fillStyle='#d7c496';cast.ctx.fillText(actor,index*512+20,465);index++;}
  index=0;for(const enemy of engine.enemyIds){draw(cast.ctx,engine.renderEnemy(base('PLAYER','SWORD_1H',enemy),'IDLE'),256,224,index*512,480,2);cast.ctx.fillStyle='#d7c496';cast.ctx.fillText(enemy,index*512+20,945);index++;}
  const fx=board(4,3,512,480);for(const[row,weapon]of ['SWORD_1H','AXE_2H','SCYTHE'].entries())for(const[col,age]of [0,64,128,224].entries()){draw(fx.ctx,engine.renderEffect(base('PLAYER',weapon),age),256,224,col*512,row*480,2);fx.ctx.fillStyle='#d7c496';fx.ctx.fillText(`${weapon} / ${age} ms`,col*512+20,row*480+465);}
  const scenes=board(3,1,768,512);for(const[col,[actor,weapon,enemy]]of [['PLAYER','SWORD_1H','WOLF'],['TANK','AXE_2H','GOLEM'],['PLAYER','SCYTHE','SLIME']].entries()){const r=base(actor,weapon,enemy),m=CardinalPixelStudio.sampleAttack(weapon,0);draw(scenes.ctx,engine.renderScene(r,m.impactAt+32).pixels,384,256,col*768,0,2);}
  const atlas=board(10,6,256,224);atlas.ctx.clearRect(0,0,atlas.canvas.width,atlas.canvas.height);let row=0;for(const actor of engine.actorIds)for(const weapon of engine.supportedWeapons(actor)){for(const[col,pose]of ['IDLE','ANTICIPATE','WINDUP','RELEASE','STRIKE','FOLLOWTHROUGH','RECOVER','SETTLE','GUARD','HURT'].entries())draw(atlas.ctx,engine.renderActor(base(actor,weapon),pose),256,224,col*256,row*224,1);row++;}
  return{hashes,cast:cast.canvas.toDataURL(),effects:fx.canvas.toDataURL(),scenes:scenes.canvas.toDataURL(),atlas:atlas.canvas.toDataURL()};
 },{catalog,code,cases});
 for(const[name,png]of [['pixel-studio-cast',result.cast],['pixel-studio-effects',result.effects],['pixel-studio-scenes',result.scenes]])await writeFile(`docs/verification/${name}.png`,Buffer.from(png.split(',')[1],'base64'));
 await writeFile(`${root}/actor-atlas.png`,Buffer.from(result.atlas.split(',')[1],'base64'));
 const failures=cases.filter((c,i)=>c.sha256!==result.hashes[i]||c.partial||c.kind!=='SCENE'&&c.edge||c.visible<(c.kind==='EFFECT'?1:1000));
 const report={version:CardinalPixelStudio.version,catalogDigest:engine.digest,sourceHashesMatch,catalogFileHashMatches,passed:sourceHashesMatch&&catalogFileHashMatches&&!failures.length,counts:Object.fromEntries(['ACTOR','ENEMY','EFFECT','SCENE'].map(k=>[k,cases.filter(c=>c.kind===k).length])),cases:cases.map((c,i)=>({...c,browserSha256:result.hashes[i]}))};
 await writeFile('docs/verification/pixel-studio-audit.json',JSON.stringify(report,null,2)+'\n');
 const animation=[],animationFrames=[];for(const[actor,weapon,enemy]of [['PLAYER','SWORD_1H','WOLF'],['TANK','AXE_2H','GOLEM'],['PLAYER','SCYTHE','SLIME']]){const recipe=base(7,actor,weapon,enemy),period=CardinalPixelStudio.sampleAttack(weapon,0).duration+320;for(let time=0;time<period;time+=32){const pixels=engine.renderScene(recipe,time).pixels;animation.push(pixels);animationFrames.push({recipe,time,sha256:hash(pixels)});}}
 await writeFile(`${root}/attack-preview.png`,encodePixelApng(384,256,animation));await writeFile(`${root}/attack-preview-frames.json`,JSON.stringify({width:384,height:256,frameDurationMs:32,frames:animationFrames},null,2)+'\n');
 console.log(JSON.stringify({cases:cases.length,counts:report.counts,passed:report.passed,animationFrames:animation.length,failures:failures.map(f=>({kind:f.kind,actor:f.recipe.actor,weapon:f.recipe.weapon,value:f.value,edge:f.edge,partial:f.partial,visible:f.visible}))}));if(!report.passed)process.exitCode=1;
}finally{await browser.close();}
