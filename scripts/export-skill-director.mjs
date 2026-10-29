import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {CardinalSkillDirector,SIGNATURE_SKILLS} from '../packages/cardinal-engine/dist/index.js';
import {encodePixelApng} from './lib/pixel-apng.mjs';
const root='docs/design/skill-director',destination=`${root}/gifs`,sha=bytes=>createHash('sha256').update(bytes).digest('hex');await mkdir(destination,{recursive:true});
const catalog=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/catalog.json')),rig=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/sword/polish-rig.json'));
const crop=frame=>{const out=new Uint8Array(360*192*4);for(let row=0;row<192;row++)out.set(frame.subarray(((64+row)*384+24)*4,((64+row)*384+384)*4),row*360*4);return out;};
const director=new CardinalSkillDirector(catalog,rig),legacy=new CardinalSkillDirector(catalog,rig,'ORIGINAL'),input={seed:7,actor:'PLAYER',enemy:'WOLF',weapon:'SWORD_1H',subjectId:'PLAYER/pixel-studio',itemId:'studio/SWORD_1H',enemyId:'studio/WOLF'};
const sources=SIGNATURE_SKILLS.map(skill=>{
 const recipe=director.recipe(input,skill),frames=[],hashes=[];
 for(let time=0;time<recipe.duration+320;time+=20){const frame=director.renderFrame(recipe,time).pixels;frames.push(crop(frame));hashes.push({time,stage:director.stage(recipe,time),sha256:sha(frame)});}return{name:skill.toLowerCase().replaceAll('_','-'),frames,w:360,h:192,sampleFrame:Math.round(recipe.impactAt/20),recipe,hashes};
});
const grid=new Uint8Array(1920*768*4),sheet=[];
for(const[row,s]of sources.entries()){const r=s.recipe,coat=r.cues.find(c=>c.role==='COAT'),release=r.cues.find(c=>c.role==='TRAIL');for(const[col,time]of [Math.round((coat.start+release.start)/2),r.impactAt-20,r.impactAt,r.impactAt+r.stop+100,r.skill==='FIRE_SWEEP'?820:r.impactAt+r.stop+200].entries()){const frame=director.renderFrame(r,time).pixels;for(let y=0;y<256;y++)grid.set(frame.subarray(y*384*4,(y+1)*384*4),((row*256+y)*1920+col*384)*4);sheet.push({skill:r.skill,time,stage:director.stage(r,time)});}}
await writeFile(`${root}/contact-sheet.png`,encodePixelApng(1920,768,[grid],32));
const sweep=sources[0],oldRecipe=legacy.recipe(input,'FIRE_SWEEP'),comparisonFrames=[],comparisonHashes=[];
for(const{time}of sweep.hashes){const top=crop(legacy.renderFrame(oldRecipe,time,false).pixels),bottom=crop(director.renderFrame(sweep.recipe,time,false).pixels),frame=new Uint8Array(top.length+bottom.length);frame.set(top);frame.set(bottom,top.length);comparisonFrames.push(frame);comparisonHashes.push({time,sha256:sha(frame)});}
const poseGrid=new Uint8Array(1920*512*4),poseTimes=[240,480,500,660,820];for(let row=0;row<2;row++)for(const[col,time]of poseTimes.entries()){const d=row===0?legacy:director,r=row===0?oldRecipe:sweep.recipe,frame=d.renderFrame(r,time,false).pixels;for(let y=0;y<256;y++)poseGrid.set(frame.subarray(y*384*4,(y+1)*384*4),((row*256+y)*1920+col*384)*4);}await writeFile(`${root}/body-comparison.png`,encodePixelApng(1920,512,[poseGrid],32));
await writeFile(`${root}/recipes.json`,JSON.stringify({version:CardinalSkillDirector.version,libraryDigest:director.libraryDigest,clips:sources.map(({name,recipe,hashes})=>({name,recipe,hashes})),briefs:SIGNATURE_SKILLS.flatMap(s=>['TELL','COAT','TRAIL','CONTACT','RESIDUE'].map(role=>director.generationBrief(s,role))),motionBriefs:SIGNATURE_SKILLS.map(s=>director.motionBrief(s)),sheet,bodyComparison:{top:'ORIGINAL',bottom:'FULL_BODY',effects:false,times:poseTimes,oldRecipe,newRecipe:sweep.recipe,hashes:comparisonHashes}},null,2)+'\n');
sources.push({...sources[1],name:'thunder-thrust-slow',slow:true},{...sources[0],name:'fire-sweep-slow',slow:true},{name:'body-before-after',frames:comparisonFrames,w:360,h:384,sampleFrame:41,recipe:sweep.recipe,slow:true});
// A shared palette avoids color shifts between frames and between the three previews.
const counts=new Map();for(const frame of sources.flatMap(s=>s.frames))for(let i=0;i<frame.length;i+=4){const key=frame[i]<<16|frame[i+1]<<8|frame[i+2];counts.set(key,(counts.get(key)||0)+1);}
const entries=Array.from(counts,([key,count])=>({rgb:[key>>>16,key>>>8&255,key&255],count})).sort((a,b)=>b.count-a.count);
const reserved=entries.slice(0,32),remaining=entries.slice(32),boxes=remaining.length?[remaining]:[];
const ranges=box=>[0,1,2].map(c=>Math.max(...box.map(p=>p.rgb[c]))-Math.min(...box.map(p=>p.rgb[c])));
while(reserved.length+boxes.length<256){let selected=-1,score=-1;for(let i=0;i<boxes.length;i++){if(boxes[i].length<2)continue;const value=Math.max(...ranges(boxes[i]))**2*Math.sqrt(boxes[i].reduce((n,p)=>n+p.count,0));if(value>score){selected=i;score=value;}}if(selected<0)break;
 const box=boxes.splice(selected,1)[0],range=ranges(box),axis=range.indexOf(Math.max(...range));box.sort((a,b)=>a.rgb[axis]-b.rgb[axis]);const weight=box.reduce((n,p)=>n+p.count,0);let sum=0,split=1;for(let i=0;i<box.length-1;i++){sum+=box[i].count;split=i+1;if(sum>=weight/2)break;}boxes.push(box.slice(0,split),box.slice(split));
}
const palette=[...reserved.map(p=>p.rgb),...boxes.map(box=>{const total=box.reduce((n,p)=>n+p.count,0);return[0,1,2].map(c=>Math.round(box.reduce((n,p)=>n+p.rgb[c]*p.count,0)/total));})];while(palette.length<256)palette.push([0,0,0]);
const indices=new Map();const nearest=key=>{if(indices.has(key))return indices.get(key);const r=key>>>16,g=key>>>8&255,b=key&255;let best=0,distance=Infinity;for(let i=0;i<palette.length;i++){const p=palette[i],d=(r-p[0])**2+(g-p[1])**2+(b-p[2])**2;if(d<distance){distance=d;best=i;}}indices.set(key,best);return best;};
const work=await mkdtemp(join(tmpdir(),'necromance-gifs-'));
try{
 const clips=[];
 for(const{name,frames,w,h,sampleFrame,slow}of sources){
  const width=w*2,height=h*2,manifestFrames=[];
  for(let i=0;i<frames.length;i++){
   const frame=frames[i],out=new Uint8Array(width*height);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const offset=(y*w+x)*4,index=nearest(frame[offset]<<16|frame[offset+1]<<8|frame[offset+2]),n=y*2*width+x*2;out[n]=index;out[n+1]=index;out[n+width]=index;out[n+width+1]=index;}
   const path=join(work,`${name}-${i}.idx`);await writeFile(path,out);manifestFrames.push({path,delayCs:Math.round((i+1)*(slow?4:2))-Math.round(i*(slow?4:2))});
  }
  clips.push({name,width,height,frames:manifestFrames,sampleFrame,output:resolve(`${destination}/${name}.gif`),proof:resolve(`${root}/${name}-proof.png`)});
 }
 const path=join(work,'manifest.json');await writeFile(path,JSON.stringify({palette:palette.flat(),clips}));
 const run=spawnSync('swift',['-module-cache-path',join(tmpdir(),'codex-gif-module-cache'),resolve('scripts/encode-preview-gif.swift'),path],{encoding:'utf8',maxBuffer:2_000_000});if(run.status!==0)throw new Error(run.stderr||run.stdout||'GIF encoder failed');
 const results=JSON.parse(run.stdout);
 // Read the actual GIF graphic-control blocks to verify playback durations.
 for(const[result,clip]of results.map((r,i)=>[r,clips[i]])){
  let bytes=await readFile(result.path);if(!['GIF87a','GIF89a'].includes(bytes.toString('ascii',0,6)))throw new Error('Invalid GIF header');
  // ImageIO may mark animated output as 87a; declare the extension-capable 89a format.
  bytes.write('GIF89a',0,'ascii');
  const start=13+((bytes[10]&128)?3*(2**((bytes[10]&7)+1)):0);
  if(!bytes.includes(Buffer.from('NETSCAPE2.0'))&&!bytes.includes(Buffer.from('ANIMEXTS1.0')))bytes=Buffer.concat([bytes.subarray(0,start),Buffer.from([0x21,0xff,11]),Buffer.from('NETSCAPE2.0'),Buffer.from([3,1,0,0,0]),bytes.subarray(start)]);
  await writeFile(result.path,bytes);let p=start,frames=0,delay=0,delays=[];
  const skip=()=>{while(bytes[p])p+=1+bytes[p];p++;};
  while(p<bytes.length){const type=bytes[p++];if(type===0x3b)break;if(type===0x21){const label=bytes[p++];if(label===0xf9){const size=bytes[p++];delay=bytes.readUInt16LE(p+1);p+=size+1;}else skip();}else if(type===0x2c){const flags=bytes[p+8];p+=9;if(flags&128)p+=3*2**((flags&7)+1);p++;skip();frames++;delays.push(delay);}else throw new Error('Invalid GIF block');}
  if(frames!==clip.frames.length||delays.some((d,i)=>d!==clip.frames[i].delayCs))throw new Error('Incorrect GIF frame timing');result.durationMs=delays.reduce((a,b)=>a+b,0)*10;result.bytes=bytes.length;result.sha256=sha(bytes);
 }
 await writeFile(`${destination}/EXPORT.json`,JSON.stringify({signatureRecipes:sources.map(s=>s.recipe),sharedPalette:256,integerScale:2,crop:[24,64,360,192],clips:results},null,2)+'\n');console.log(JSON.stringify(results));
}finally{await rm(work,{recursive:true,force:true});}
