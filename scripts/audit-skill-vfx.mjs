import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {CardinalSwordStudy,CardinalSkillVfx,VFX_FAMILIES} from '../packages/cardinal-engine/dist/index.js';
import {encodePixelApng} from './lib/pixel-apng.mjs';
const require=createRequire(new URL('../packages/ui-client/package.json',import.meta.url)),{chromium}=require('@playwright/test'),{build}=await import(pathToFileURL(require.resolve('vite'))),hash=p=>createHash('sha256').update(p).digest('hex');
const catalog=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/catalog.json')),rig=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/sword/combat-rig.json')),study=new CardinalSwordStudy(catalog,rig),vfx=new CardinalSkillVfx(study),cases=[];
for(const family of VFX_FAMILIES)for(const enemy of ['SLIME','WOLF','GOLEM'])for(const intensity of [1,2,3]){
 const sword=study.recipe({seed:intensity===3?9001:7,actor:'PLAYER',enemy,weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:`studio/${enemy}`}),recipe=vfx.recipe(sword,family,intensity);
 for(const time of [0,recipe.impactAt-32,recipe.impactAt,recipe.impactAt+32,recipe.duration,recipe.duration+320]){const frame=vfx.renderFrame(recipe,time),off=vfx.renderFrame(recipe,time,false).pixels;let borderDifferences=0;for(let y=0;y<256;y++)for(let x=0;x<384;x++)if(x===0||y===0||x===383||y===255){const n=(y*384+x)*4;for(let c=0;c<4;c++)if(frame.pixels[n+c]!==off[n+c])borderDifferences++;}cases.push({recipe,time,sha256:hash(frame.pixels),borderDifferences});}
}
const bundle=await build({configFile:false,logLevel:'silent',build:{write:false,lib:{entry:resolve('packages/cardinal-engine/src/visual/CardinalSkillVfx.ts'),formats:['es']},minify:false}}),code=(Array.isArray(bundle)?bundle[0]:bundle).output.find(o=>o.type==='chunk'&&o.isEntry).code;
const swordBundle=await build({configFile:false,logLevel:'silent',build:{write:false,lib:{entry:resolve('packages/cardinal-engine/src/visual/CardinalSwordStudy.ts'),formats:['es']},minify:false}}),swordCode=(Array.isArray(swordBundle)?swordBundle[0]:swordBundle).output.find(o=>o.type==='chunk'&&o.isEntry).code;
const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const page=await browser.newPage();await page.goto(pathToFileURL(resolve('docs/design/skill-vfx/preview.html')).href);
 const rows=await page.evaluate(async({catalog,rig,code,swordCode,cases})=>{
  const mod=async code=>import(URL.createObjectURL(new Blob([code],{type:'text/javascript'}))),{CardinalSwordStudy}=await mod(swordCode),{CardinalSkillVfx}=await mod(code),vfx=new CardinalSkillVfx(new CardinalSwordStudy(catalog,rig)),rows=[];
  for(const c of cases){const p=vfx.renderFrame(c.recipe,c.time).pixels;rows.push(Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',p)),n=>n.toString(16).padStart(2,'0')).join(''));}return rows;
 },{catalog,rig,code,swordCode,cases});
 const report={version:CardinalSkillVfx.version,libraryDigest:vfx.libraryDigest,rigDigest:study.digest,cases:cases.length,passed:cases.every((c,i)=>c.sha256===rows[i]&&c.borderDifferences===0),rows:cases.map((c,i)=>({family:c.recipe.family,enemy:c.recipe.sword.scene.enemy,intensity:c.recipe.intensity,time:c.time,sha256:c.sha256,nodeChromeMatch:c.sha256===rows[i],borderDifferences:c.borderDifferences}))};
 await writeFile('docs/verification/skill-vfx-audit.json',JSON.stringify(report,null,2)+'\n');if(!report.passed)throw new Error('Skill replay or bounds audit failed');
 const sword=study.recipe({seed:7,actor:'PLAYER',enemy:'WOLF',weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:'studio/WOLF'}),grid=new Uint8Array(384*4*256*3*4);
 for(const[row,family]of ['FIRE','LIGHTNING','POWER'].entries()){const r=vfx.recipe(sword,family);for(const[col,time]of [Math.round(r.impactAt*.6),r.impactAt-20,r.impactAt,r.impactAt+140].entries()){const frame=vfx.renderFrame(r,time).pixels;for(let y=0;y<256;y++)grid.set(frame.subarray(y*384*4,(y+1)*384*4),((row*256+y)*1536+col*384)*4);}}
 await writeFile('docs/design/skill-vfx/contact-sheet.png',encodePixelApng(1536,768,[grid],32));console.log(JSON.stringify({cases:report.cases,passed:report.passed}));
}finally{await browser.close();}
