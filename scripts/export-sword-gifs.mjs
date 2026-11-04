import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {inflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const root='docs/design/sword-polish',destination=`${root}/gifs`,sha=bytes=>createHash('sha256').update(bytes).digest('hex');
await mkdir(destination,{recursive:true});
const decode=bytes=>{
 const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20),frames=[];let offset=8,parts=[];
 const finish=()=>{if(!parts.length)return;const raw=inflateSync(Buffer.concat(parts)),rgba=new Uint8Array(width*height*4);for(let y=0;y<height;y++){if(raw[y*(width*4+1)]!==0)throw new Error('Unsupported PNG filter');rgba.set(raw.subarray(y*(width*4+1)+1,(y+1)*(width*4+1)),y*width*4);}frames.push(rgba);parts=[];};
 while(offset<bytes.length){const length=bytes.readUInt32BE(offset),type=bytes.toString('ascii',offset+4,offset+8),data=bytes.subarray(offset+8,offset+8+length);if(type==='fcTL')finish();if(type==='IDAT')parts.push(data);if(type==='fdAT')parts.push(data.subarray(4));offset+=length+12;}finish();return{width,height,frames};
};
const attackBytes=await readFile(`${root}/attack.png`),compareBytes=await readFile(`${root}/before-after.png`),attack=decode(attackBytes),comparison=decode(compareBytes);
const recorded=JSON.parse(await readFile(`${root}/animation-frames.json`,'utf8'));
if(attack.frames.length!==recorded.frames.length||attack.frames.some((frame,i)=>sha(frame)!==recorded.frames[i].sha256))throw new Error('APNG differs from recorded engine output');
const crop=(frame,width,x,y,w,h)=>{const out=new Uint8Array(w*h*4);for(let row=0;row<h;row++)out.set(frame.subarray(((y+row)*width+x)*4,((y+row)*width+x+w)*4),row*w*4);return out;};
const normal=attack.frames.filter((_,i)=>i%2===0).map(f=>crop(f,384,32,64,320,192));
const slow=attack.frames.map(f=>crop(f,384,32,64,320,192));
const stacked=comparison.frames.filter((_,i)=>i%2===0).map(f=>{const out=new Uint8Array(320*384*4);out.set(crop(f,768,32,64,320,192));out.set(crop(f,768,416,64,320,192),320*192*4);return out;});

// A shared palette avoids color shifts between frames and between the three previews.
const counts=new Map();for(const frame of stacked)for(let i=0;i<frame.length;i+=4){const key=frame[i]<<16|frame[i+1]<<8|frame[i+2];counts.set(key,(counts.get(key)||0)+1);}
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
 for(const[name,frames,w,h,sampleFrame]of [['sword-normal',normal,320,192,10],['sword-slow',slow,320,192,20],['sword-before-after',stacked,320,384,10]]){
  const width=w*2,height=h*2,manifestFrames=[];
  for(let i=0;i<frames.length;i++){
   const frame=frames[i],out=new Uint8Array(width*height);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const offset=(y*w+x)*4,index=nearest(frame[offset]<<16|frame[offset+1]<<8|frame[offset+2]),n=y*2*width+x*2;out[n]=index;out[n+1]=index;out[n+width]=index;out[n+width+1]=index;}
   const path=join(work,`${name}-${i}.idx`);await writeFile(path,out);manifestFrames.push({path,delayCs:Math.round((i+1)*3.2)-Math.round(i*3.2)});
  }
  clips.push({name,width,height,frames:manifestFrames,sampleFrame,output:resolve(`${destination}/${name}.gif`),proof:resolve(`docs/verification/${name}-gif.png`)});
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
 await writeFile(`${destination}/EXPORT.json`,JSON.stringify({sourceHashes:{attack:sha(attackBytes),comparison:sha(compareBytes)},rendererRecipe:recorded.recipe,sharedPalette:256,integerScale:2,crop:[32,64,320,192],comparisonLayout:'TOP_BEFORE_BOTTOM_AFTER',clips:results},null,2)+'\n');console.log(JSON.stringify(results));
}finally{await rm(work,{recursive:true,force:true});}
