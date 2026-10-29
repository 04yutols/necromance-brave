import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { CardinalPixelPilot, PIXEL_POSES, PIXEL_WEAPONS } from '../packages/cardinal-engine/dist/index.js';
const require=createRequire(new URL('../packages/ui-client/package.json',import.meta.url));
const {chromium}=require('@playwright/test'),{build}=await import(pathToFileURL(require.resolve('vite')));
const catalog=JSON.parse(await readFile('packages/ui-client/public/pixel-pilot/catalog.json','utf8')), engine=new CardinalPixelPilot(catalog);
const bundle=await build({configFile:false,logLevel:'silent',build:{write:false,lib:{entry:resolve('packages/cardinal-engine/src/visual/CardinalPixelPilot.ts'),formats:['es'],fileName:'pixel-pilot'},minify:false}});
const code=(Array.isArray(bundle)?bundle[0]:bundle).output.find(o=>o.type==='chunk'&&o.isEntry).code;
const hash=p=>createHash('sha256').update(p).digest('hex'), cases=[];
for(const seed of [7,388291,9001])for(const weapon of PIXEL_WEAPONS)for(const pose of PIXEL_POSES){
  const recipe=engine.recipe({seed,subjectId:'PLAYER/pixel-pilot',itemId:`pilot/${weapon}`,pose,weapon}),pixels=engine.render(recipe);
  let visible=0,edge=0,partial=0;for(let i=3;i<pixels.length;i+=4){const a=pixels[i];if(!a)continue;visible++;if(a!==255)partial++;const n=(i-3)/4,x=n%catalog.width,y=Math.floor(n/catalog.width);if(x===0||y===0||x===catalog.width-1||y===catalog.height-1)edge++;}
  cases.push({recipe,sha256:hash(pixels),visible,edge,partial,roundtrip:hash(engine.render(JSON.parse(JSON.stringify(recipe)))) });
}
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:2688,height:1296},deviceScaleFactor:1});
 await page.goto(pathToFileURL(resolve('packages/ui-client/pixel-lab.html')).href);
 const result=await page.evaluate(async({catalog,code,cases})=>{
  const {CardinalPixelPilot}=await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'}))),engine=new CardinalPixelPilot(catalog);
  const hashes=[];for(const c of cases){const pixels=engine.render(c.recipe);hashes.push(Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(pixels))),n=>n.toString(16).padStart(2,'0')).join(''));}
  const main=document.createElement('canvas');main.width=2688;main.height=1296;document.body.style.margin='0';document.body.append(main);const ctx=main.getContext('2d');ctx.fillStyle='#151e22';ctx.fillRect(0,0,main.width,main.height);ctx.imageSmoothingEnabled=false;
  for(let i=0;i<18;i++){const c=cases[i],canvas=document.createElement('canvas');canvas.width=224;canvas.height=192;canvas.getContext('2d').putImageData(new ImageData(engine.render(c.recipe),224,192),0,0);const x=i%6*448,y=Math.floor(i/6)*432;ctx.fillStyle='#202c30';ctx.fillRect(x+4,y+4,440,416);ctx.drawImage(canvas,x,y,448,384);ctx.fillStyle='#d1bc91';ctx.font='15px monospace';ctx.fillText(`${c.recipe.weapon} / ${c.recipe.pose}`,x+18,y+403);}
  const atlas=document.createElement('canvas');atlas.width=224*6;atlas.height=192*3;const ax=atlas.getContext('2d');
  for(let i=0;i<18;i++){const pixels=engine.render(cases[i].recipe);ax.putImageData(new ImageData(pixels,224,192),i%6*224,Math.floor(i/6)*192);}
  return {hashes,png:main.toDataURL('image/png'),atlas:atlas.toDataURL('image/png')};
 },{catalog,code,cases});
 await mkdir('docs/verification',{recursive:true});
 await writeFile('docs/verification/pixel-pilot-matrix.png',Buffer.from(result.png.split(',')[1],'base64'));
 await writeFile('docs/design/pixel-pilot/composite-atlas.png',Buffer.from(result.atlas.split(',')[1],'base64'));
 const passed=cases.every((c,i)=>c.edge===0&&c.partial===0&&c.visible>2000&&c.sha256===c.roundtrip&&c.sha256===result.hashes[i])&&new Set(cases.map(c=>c.sha256)).size===cases.length;
 const report={version:'pixel-pilot-1',catalogDigest:engine.digest,dimensions:[224,192],nativeBodyHeight:Math.max(...Object.values(catalog.bodies).map(b=>b.height)),palette:catalog.palette.length,passed,cases:cases.map((c,i)=>({...c,browserSha256:result.hashes[i]}))};
 await writeFile('docs/verification/pixel-pilot-audit.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({cases:cases.length,unique:new Set(cases.map(c=>c.sha256)).size,passed,failures:cases.filter((c,i)=>c.edge||c.partial||c.visible<=2000||c.sha256!==c.roundtrip||c.sha256!==result.hashes[i])}));
 if(!passed)process.exitCode=1;
}finally{await browser.close();}
