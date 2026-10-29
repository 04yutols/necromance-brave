import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const requireUi = createRequire(new URL('../packages/ui-client/package.json',import.meta.url));
const { build } = await import(pathToFileURL(requireUi.resolve('vite')));
const { chromium } = requireUi('@playwright/test');
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { config, CardinalEncounterRules, CardinalTrapRules } from '../packages/cardinal-engine/dist/index.js';
const bundle=await build({configFile:false,logLevel:'silent',build:{write:false,lib:{entry:resolve('packages/ui-client/src/renderer/ProceduralWeaponAndPaperDollRenderer.ts'),formats:['es'],fileName:'renderer'},minify:false}});
const code=(Array.isArray(bundle)?bundle[0]:bundle).output.find(o=>o.type==='chunk'&&o.isEntry).code;
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const page=await browser.newPage({viewport:{width:1440,height:2100},deviceScaleFactor:1});
 await page.setContent('<html><body style="margin:0;background:#0b1119;color:#c9a66b;font:10px monospace"><canvas id="matrix" width="1400" height="1950"></canvas></body></html>');
 const enemyInputs=[...config.monsterAndSoulGenerator.speciesSkeletons.map(s=>({id:`audit/${s.code}`,floor:1,skeleton:s.code})),CardinalEncounterRules.rareEnemy(1,388291,'RARE_RABBIT'),CardinalEncounterRules.rareEnemy(1,388291,'GOLDEN_BUG'),CardinalTrapRules.generateMimic(1,388291)].map(({id,floor,skeleton,encounterKind})=>({id,floor,skeleton,encounterKind}));
 const result=await page.evaluate(async ({code,enemyInputs})=>{
  const {rasterizePaperDoll,ProceduralWeaponAndPaperDollRenderer:Art}=await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));
  const types=['SWORD_1H','RAPIER','DAGGER','KATANA','AXE_2H','SCYTHE','MACE_2H'], one=types.slice(0,4), heavy=types.slice(4);
  const matrix=document.querySelector('#matrix'),ctx=matrix.getContext('2d');ctx.imageSmoothingEnabled=true;
  const rows=[];let index=0;
  for(let tier=1;tier<=10;tier++) for(const main of types) for(const topology of ['DUAL','TITAN','AEGIS','IAI']) {
   if(topology==='DUAL'&&!one.includes(main)||topology==='AEGIS'&&!one.includes(main)||topology==='TITAN'&&!heavy.includes(main)) continue;
   const sub=topology==='DUAL'?'DAGGER':topology==='TITAN'?'AXE_2H':topology==='AEGIS'?'SHIELD':'EMPTY',floor=tier*10;
   const canvas=await rasterizePaperDoll(main,floor,'PLAYER',sub,Math.max(1,floor-10));
   const width=canvas.width,height=canvas.height;
   const pixels=canvas.getContext('2d').getImageData(0,0,width,height).data, colors=new Set();let opaque=0,transparent=0,partial=0,edge=0;
   for(let i=0;i<pixels.length;i+=4) {const a=pixels[i+3],x=i/4%width,y=Math.floor(i/4/width);if(a===255){opaque++;colors.add(pixels.slice(i,i+3).join(','));if(x===0||x===width-1||y===0||y===height-1)edge++;}else if(a===0)transparent++;else {partial++;if(x===0||x===width-1||y===0||y===height-1)edge++;}}
   const empty=await rasterizePaperDoll(main,floor,'PLAYER');const base=empty.getContext('2d').getImageData(0,0,width,height).data;
   let subPixels=0;for(let i=0;i<pixels.length;i+=4) if(pixels.slice(i,i+4).some((v,j)=>v!==base[i+j]))subPixels++;
   const layers=(Art.paperDollSvg(main,floor,'PLAYER',sub).match(/data-layer=/g)||[]).length;
   const passed=opaque>3000&&transparent>30000&&partial>0&&edge===0&&layers===4&&(sub==='EMPTY'||subPixels>10);
   rows.push({main,tier,topology,sub,colors:colors.size,opaque,transparent,partial,edge,subPixels,layers,passed});
   const x=index%14*100,y=Math.floor(index/14)*150;ctx.fillStyle='#283642';ctx.fillRect(x,y,90,120);ctx.drawImage(canvas,x,y,90,120);ctx.fillStyle='#c9a66b';ctx.fillText(`${tier} ${main}`,x,y+133,96);ctx.fillText(topology,x,y+145,96);index++;
  }
  const enemies=[];
  for(const enemy of enemyInputs) {
   const source=Art.enemy(enemy,388291),url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml'}));
   try {
    const img=new Image();img.src=url;await img.decode();
    const canvas=new OffscreenCanvas(240,320),context=canvas.getContext('2d');context.drawImage(img,0,0);
    const pixels=context.getImageData(0,0,240,320).data;let visible=0,edge=0;
    for(let i=0;i<pixels.length;i+=4){if(!pixels[i+3])continue;visible++;const x=i/4%240,y=Math.floor(i/4/240);if(x===0||x===239||y===0||y===319)edge++;}
    enemies.push({id:enemy.id,skeleton:enemy.skeleton,visible,edge,passed:visible>3000&&edge===0});
   } finally {URL.revokeObjectURL(url);}
  }
  return {cases:rows.length,passed:rows.every(r=>r.passed)&&enemies.every(r=>r.passed),maxColors:Math.max(...rows.map(r=>r.colors)),rows,enemies};
 },{code,enemyInputs});
 await mkdir('docs/verification',{recursive:true});
 await page.locator('#matrix').screenshot({path:'docs/verification/vis01-black-iron-matrix.png'});
 await writeFile('docs/verification/vis01-black-iron-audit.json',JSON.stringify({date:'2026-10-28',rulesetVersion:'black-iron-1.0.0',dimensions:[240,320],antialiasing:true,...result},null,2)+'\n');
 console.log(JSON.stringify({cases:result.cases,enemies:result.enemies.length,maxColors:result.maxColors,passed:result.passed,failures:[...result.rows,...result.enemies].filter(r=>!r.passed)}));
 if(!result.passed)process.exitCode=1;
} finally {await browser.close();}
