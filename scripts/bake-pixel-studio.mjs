import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const require=createRequire(new URL('../packages/ui-client/package.json',import.meta.url)),{chromium}=require('@playwright/test');
const root='docs/design/pixel-studio',manifest=JSON.parse(await readFile(`${root}/SOURCES.json`,'utf8'));
const names=[...new Set([...Object.values(manifest.actors).flatMap(a=>Object.values(a.rigs).map(r=>r.file)),...Object.values(manifest.enemies).map(e=>e.file)])];
const sources=Object.fromEntries(await Promise.all(names.map(async file=>{const bytes=await readFile(`${root}/sources/${file}`);return[file,{url:'data:image/png;base64,'+bytes.toString('base64'),sha256:createHash('sha256').update(bytes).digest('hex')}];})));
const old=JSON.parse(await readFile('packages/ui-client/public/pixel-pilot/catalog.json','utf8'));
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const page=await browser.newPage();
  const result=await page.evaluate(async({manifest,sources,old})=>{
    const poses=['IDLE','ANTICIPATE','WINDUP','RELEASE','STRIKE','FOLLOWTHROUGH','RECOVER','SETTLE','GUARD','HURT'],enemyPoses=['IDLE','WINDUP','STRIKE','RECOVER','HURT'];
    const images=Object.fromEntries(await Promise.all(Object.entries(sources).map(async([key,source])=>{const im=new Image();im.src=source.url;await im.decode();return[key,im];})));
    const stats=[],decoded=new Map();
    const extract=(spec,index)=>{
      const im=images[spec.file];
      if(!decoded.has(spec.file)){
        const c=new OffscreenCanvas(im.width,im.height),ctx=c.getContext('2d');ctx.drawImage(im,0,0);const data=ctx.getImageData(0,0,c.width,c.height).data;
        let removed=0;for(let i=0;i<data.length;i+=4){const[r,g,b,a]=data.subarray(i,i+4);if(a<128||(spec.chromaGuide&&r>100&&b>100&&g<Math.min(r,b)*.55)){if(a>=128)removed++;data[i+3]=0;}else data[i+3]=255;}
        // Extract whole connected figures; generated sheets need not respect exact cell edges.
        const labels=new Int32Array(c.width*c.height),queue=new Int32Array(labels.length),components=[];
        for(let n=0;n<labels.length;n++){
          if(labels[n]||!data[n*4+3])continue;
          const label=components.length+1;let read=0,write=1,left=c.width,right=0,top=c.height,bottom=0;queue[0]=n;labels[n]=label;
          while(read<write){const p=queue[read++],x=p%c.width,y=Math.floor(p/c.width);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
            for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy,j=yy*c.width+xx;if(xx>=0&&yy>=0&&xx<c.width&&yy<c.height&&!labels[j]&&data[j*4+3]){labels[j]=label;queue[write++]=j;}}
          }components.push({label,count:write,left,right,top,bottom});
        }
        decoded.set(spec.file,{data,labels,components,width:c.width,height:c.height,removed});
      }
      const{data,labels,components,width:sourceWidth,removed}=decoded.get(spec.file),cx=(index%spec.columns+.5)*im.width/spec.columns,cy=(Math.floor(index/spec.columns)+.5)*im.height/spec.rows;
      const minCount=Math.max(...components.map(c=>c.count))/12;
      const main=components.filter(c=>c.count>=minCount).sort((a,b)=>(((a.left+a.right)/2-cx)/im.width)**2+(((a.top+a.bottom)/2-cy)/im.height)**2-(((b.left+b.right)/2-cx)/im.width)**2-(((b.top+b.bottom)/2-cy)/im.height)**2)[0];
      if(!main)throw new Error(`Empty source cell ${spec.file}/${index}`);
      const keep=components.filter(c=>c.label===main.label||(c.count<main.count/8&&c.left>=main.left-5&&c.right<=main.right+5&&c.top>=main.top-5&&c.bottom<=main.bottom+5));
      const kept=new Set(keep.map(c=>c.label)),left=Math.min(...keep.map(c=>c.left)),right=Math.max(...keep.map(c=>c.right)),top=Math.min(...keep.map(c=>c.top)),bottom=Math.max(...keep.map(c=>c.bottom));
      const width=Math.round((right-left+1)*spec.scale),height=Math.round((bottom-top+1)*spec.scale),colors=[];
      if(width>240||height>200)throw new Error(`Oversized source cell ${spec.file}/${index}`);
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const sx=left+Math.min(right-left,Math.floor((x+.5)*(right-left+1)/width)),sy=top+Math.min(bottom-top,Math.floor((y+.5)*(bottom-top+1)/height)),i=(sy*sourceWidth+sx)*4;
        colors.push(data[i+3]&&kept.has(labels[sy*sourceWidth+sx])?[data[i],data[i+1],data[i+2],255]:[0,0,0,0]);
      }
      stats.push({file:spec.file,index,width,height,sourceBounds:[left,top,right,bottom],component:main.label,guidePixelsRemoved:removed});
      return {width,height,colors,left,top};
    };
    const quantize=layers=>{
      const counts=new Map();for(const l of layers)for(const[r,g,b,a]of l.colors)if(a){const k=[r>>3,g>>3,b>>3].join(',');counts.set(k,(counts.get(k)||0)+1);}
      const palette=[[0,0,0,0],...Array.from(counts).sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:a[0]>b[0]?1:0)).slice(0,191).map(([k])=>[...k.split(',').map(n=>Number(n)*8+4),255])],cache=new Map();
      for(const l of layers){l.target.pixels=l.colors.map(([r,g,b,a])=>{if(!a)return 0;const k=[r,g,b].join(',');if(cache.has(k))return cache.get(k);let best=1,distance=Infinity;for(let i=1;i<palette.length;i++){const c=palette[i],d=(r-c[0])**2+(g-c[1])**2+(b-c[2])**2;if(d<distance){best=i;distance=d;}}cache.set(k,best);return best;});}
      return palette;
    };
    const actors={},enemies={};
    for(const[id,spec]of Object.entries(manifest.actors)){
      const actor={role:spec.role,weapons:spec.weapons,palette:[],clothIndices:[],rigs:{}},layers=[];
      for(const[rigName,rig]of Object.entries(spec.rigs)){
        const bodies={};
        for(let i=0;i<10;i++){
          const l=extract(rig,i),x=96-Math.round(l.width/2),y=208-l.height;
          const grips=rig.grips[i].map(([gx,gy])=>[x+Math.round((gx-l.left)*rig.scale),y+Math.round((gy-l.top)*rig.scale)]);
          const overlays=grips.map(([gx,gy])=>[Math.max(0,Math.min(l.width-10,gx-x-5)),Math.max(0,Math.min(l.height-10,gy-y-5)),10,10]);
          let rotation=rig.rotations?.[i];if(!rotation){const dx=grips[0][0]-grips[1][0],dy=grips[0][1]-grips[1][1],length=Math.hypot(dx,dy);if(length<5)throw new Error(`Hands too close ${id}/${i}`);rotation=[Math.round(-dy/length*1024),Math.round(dx/length*1024)];}
          const body={width:l.width,height:l.height,pixels:[],x,y,grips,overlays,rotation,clothPixels:[],weaponBehind:rigName==='TWO_HAND'&&(poses[i]==='WINDUP'||poses[i]==='RELEASE')};
          bodies[poses[i]]=body;layers.push({target:body,colors:l.colors});
        }
        actor.rigs[rigName]=bodies;
      }
      actor.palette=quantize(layers);
      actor.clothIndices=actor.palette.flatMap(([r,g,b,a],i)=>a&&(spec.cloth==='TEAL'?g>r*1.35&&b>r*1.25&&Math.abs(g-b)<65:spec.cloth==='BLUE'?b>r*1.3&&b>g*1.1:spec.cloth==='OCHRE'?r>g*1.1&&g>b*1.35&&r>65:false)?[i]:[]);
      for(const rig of Object.values(actor.rigs))for(const b of Object.values(rig))b.clothPixels=b.pixels.flatMap((color,i)=>{
        const x=i%b.width,y=Math.floor(i/b.width),hand=b.overlays.some(([hx,hy,hw,hh])=>x>=hx&&x<hx+hw&&y>=hy&&y<hy+hh);
        return !hand&&y>b.height*.4&&y<b.height*.81&&x>b.width*.18&&x<b.width*.84&&actor.clothIndices.includes(color)?[i]:[];
      });
      actors[id]=actor;
    }
    for(const[id,spec]of Object.entries(manifest.enemies)){
      const enemy={skeleton:spec.skeleton,palette:[],tintIndices:[],poses:{}},layers=[];
      for(let i=0;i<5;i++){const l=extract(spec,i),body={width:l.width,height:l.height,pixels:[],x:128-Math.round(l.width/2),y:208-l.height};enemy.poses[enemyPoses[i]]=body;layers.push({target:body,colors:l.colors});}
      enemy.palette=quantize(layers);enemy.tintIndices=enemy.palette.flatMap(([r,g,b,a],i)=>a&&(spec.tint==='TEAL'?g>r*1.3&&b>r*1.2:Math.abs(r-g)<25&&Math.abs(g-b)<25&&r>40&&r<150)?[i]:[]);enemies[id]=enemy;
    }
    return {catalog:{version:'pixel-studio-assets-1',width:256,height:224,ground:208,actors,enemies,weapons:{palette:old.palette,layers:old.weapons}},stats};
  },{manifest,sources,old});
  const catalog=JSON.stringify(result.catalog)+'\n',summary=JSON.stringify({version:'pixel-studio-assets-1',alphaThreshold:128,palettePerActor:192,sourceHashes:Object.fromEntries(Object.entries(sources).map(([f,s])=>[f,s.sha256])),catalogSha256:createHash('sha256').update(catalog).digest('hex'),cells:result.stats},null,2)+'\n';
  await mkdir('packages/ui-client/public/pixel-studio',{recursive:true});
  if(process.argv.includes('--check')){if(await readFile('packages/ui-client/public/pixel-studio/catalog.json','utf8')!==catalog||await readFile(`${root}/BAKE.json`,'utf8')!==summary)throw new Error('Studio bake differs');}
  else{await writeFile('packages/ui-client/public/pixel-studio/catalog.json',catalog);await writeFile(`${root}/BAKE.json`,summary);}
  console.log(JSON.stringify({checked:process.argv.includes('--check'),actors:Object.keys(result.catalog.actors),enemies:Object.keys(result.catalog.enemies),cells:result.stats.length,bytes:catalog.length}));
}finally{await browser.close();}
