import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {CardinalCombatPresentation,createCombatRig} from '../packages/cardinal-engine/dist/index.js';
import {COMBAT_HEAD_SOURCES,COMBAT_HEAD_DIGEST} from '../packages/cardinal-engine/dist/visual/CombatHeadParts.js';
import {encodePixelApng} from './lib/pixel-apng.mjs';
const root='docs/design/combat-presentation',catalog=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/catalog.json')),template=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/sword/polish-rig.json')),before=JSON.parse(await readFile(`${root}/heads/previous-heads.json`)),review=[];
const width=528,height=496,scale=4,pixels=new Uint8Array(width*height*4);for(let n=0;n<pixels.length;n+=4)pixels.set([31,39,43,255],n);
for(const[row,actor]of ['DPS','TANK'].entries()){
 const rig=createCombatRig(catalog,template,actor,actor==='DPS'?'SWORD_1H':'AXE_2H'),part=rig.parts.HEAD,palette=rig.headPalette;
 review.push({actor,source:COMBAT_HEAD_SOURCES[actor],facing:'RIGHT',expression:'OPEN_EYES',headSha256:createHash('sha256').update(JSON.stringify({part,palette})).digest('hex')});
 for(const[col,data]of [before[actor],{part,palette}].entries())for(let y=0;y<62;y++)for(let x=0;x<66;x++){
  const color=data.palette[data.part.pixels[y*66+x]];if(!color[3])continue;for(let j=0;j<scale;j++)for(let i=0;i<scale;i++)pixels.set(color,(((row*62+y)*scale+j)*width+(col*66+x)*scale+i)*4);
 }
}
await writeFile(`${root}/heads/before-after.png`,encodePixelApng(width,height,[pixels],32));
const director=new CardinalCombatPresentation(catalog,template),grid=new Uint8Array(1152*512*4),poses=[];
for(const[row,actor]of ['DPS','TANK'].entries()){
 const weapon=actor==='DPS'?'SWORD_1H':'AXE_2H',skill=actor==='DPS'?'THUNDER_THRUST':'HEAVY_CLEAVE',r=director.recipe({seed:7,actor,weapon,enemy:'WOLF',subjectId:`${actor}/pixel-studio`,itemId:`studio/${weapon}`,enemyId:'studio/WOLF'},skill);
 for(const[col,time]of [0,r.impactAt,r.impactAt+r.stop+100].entries()){const f=director.renderFrame(r,time,{shake:false});for(let y=0;y<256;y++)grid.set(f.pixels.subarray(y*384*4,(y+1)*384*4),((row*256+y)*1152+col*384)*4);poses.push({actor,time,stage:f.stage});}
}
await writeFile(`${root}/heads/motion-review.png`,encodePixelApng(1152,512,[grid],32));
await writeFile(`${root}/heads/REVIEW.json`,JSON.stringify({version:'combat-heads-1',digest:COMBAT_HEAD_DIGEST,previousCommit:'e72a2e4',comparison:{columns:['PREVIOUS','CORRECTED'],rows:['DPS','TANK'],integerScale:4},review,poses},null,2)+'\n');
console.log(JSON.stringify({review,comparison:`${root}/heads/before-after.png`}));
