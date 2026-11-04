import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const require=createRequire(new URL('../packages/ui-client/package.json',import.meta.url)),{chromium}=require('@playwright/test');
const root='docs/design/sword-polish',bytes=await readFile(`${root}/sources/rig-parts.png`),catalog=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/catalog.json','utf8'));
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();
 const rig=await page.evaluate(async({url,catalog})=>{
  const image=new Image();image.src=url;await image.decode();const c=new OffscreenCanvas(image.width,image.height),ctx=c.getContext('2d');ctx.drawImage(image,0,0);const raw=ctx.getImageData(0,0,c.width,c.height).data,labels=new Int32Array(c.width*c.height),queue=new Int32Array(labels.length),components=[];
  for(let i=3;i<raw.length;i+=4)raw[i]=raw[i]>=128?255:0;
  for(let n=0;n<labels.length;n++){
   if(labels[n]||!raw[n*4+3])continue;const label=components.length+1;let read=0,write=1,left=c.width,right=0,top=c.height,bottom=0;queue[0]=n;labels[n]=label;
   while(read<write){const p=queue[read++],x=p%c.width,y=Math.floor(p/c.width);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy,j=yy*c.width+xx;if(xx>=0&&yy>=0&&xx<c.width&&yy<c.height&&!labels[j]&&raw[j*4+3]){labels[j]=label;queue[write++]=j;}}}
   components.push({label,count:write,left,right,top,bottom});
  }
  const specs=[['TORSO',36,32,18,30],['HIPS',40,20,20,9],['REAR_LEG',22,36,11,2],['FRONT_LEG',22,36,11,2],['UPPER_ARM',18,11,2,5],['FOREARM',17,10,2,5],['HAND',11,12,5,6],['FREE_ARM',17,32,10,3],['SCARF',32,22,29,4]],parts={},all=[];
  for(const[index,[key,width,height,px,py]]of specs.entries()){
   const cx=(index%3+.5)*c.width/3,cy=(Math.floor(index/3)+.5)*c.height/3;
   const main=components.filter(p=>p.count>300).sort((a,b)=>(((a.left+a.right)/2-cx)/c.width)**2+(((a.top+a.bottom)/2-cy)/c.height)**2-(((b.left+b.right)/2-cx)/c.width)**2-(((b.top+b.bottom)/2-cy)/c.height)**2)[0];
   let left=main.left;const{right,top,bottom}=main;if(key==='UPPER_ARM')left+=Math.round((right-left)*.59);
   const colors=[];for(let y=0;y<height;y++)for(let x=0;x<width;x++){const sx=left+Math.min(right-left,Math.floor((x+.5)*(right-left+1)/width)),sy=top+Math.min(bottom-top,Math.floor((y+.5)*(bottom-top+1)/height)),n=sy*c.width+sx,i=n*4;colors.push(labels[n]===main.label?[raw[i],raw[i+1],raw[i+2],255]:[0,0,0,0]);}
   const part={width,height,pivot:[px,py],palette:'MAIN',pixels:[],clothPixels:[]};parts[key]=part;all.push({part,colors});
  }
  const count=new Map();for(const l of all)for(const[r,g,b,a]of l.colors)if(a){const k=[r>>3,g>>3,b>>3].join(',');count.set(k,(count.get(k)||0)+1);}
  const palette=[[0,0,0,0],...Array.from(count).sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1)).slice(0,191).map(([k])=>[...k.split(',').map(v=>Number(v)*8+4),255])];
  for(const{part,colors}of all){part.pixels=colors.map(([r,g,b,a])=>{if(!a)return 0;let best=1,distance=Infinity;for(let i=1;i<palette.length;i++){const p=palette[i],d=(r-p[0])**2+(g-p[1])**2+(b-p[2])**2;if(d<distance){best=i;distance=d;}}return best;});part.clothPixels=part.pixels.flatMap((i,n)=>{const[r,g,b,a]=palette[i];return a&&g>r*1.35&&b>r*1.25?[n]:[];});}
  const actor=catalog.actors.PLAYER,body=actor.rigs.ONE_HAND.IDLE,headPixels=[];
  const isRed=(x,y)=>{const i=body.pixels[y*body.width+x],[r,g,b,a]=actor.palette[i]??[0,0,0,0];return a&&r>g*2&&r>b*1.6&&b>g*.85;};
  for(let y=0;y<62;y++)for(let x=8;x<74;x++){
   let keep=y<48&&(y<44||x>=30);
   if(y>=48&&x>=30&&x<=66){const[r,g,b]=actor.palette[body.pixels[y*body.width+x]];keep=isRed(x,y)||(r<50&&g<40&&b<40&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>isRed(x+dx,y+dy)));}
   headPixels.push(keep?body.pixels[y*body.width+x]:0);
  }
  parts.HEAD={width:66,height:62,pivot:[39,58],palette:'HEAD',pixels:headPixels,clothPixels:[]};
  const weapon=catalog.weapons.layers.SWORD_1H;let tipY=0;while(!weapon.pixels.slice(tipY*weapon.width,(tipY+1)*weapon.width).some(i=>catalog.weapons.palette[i][3]))tipY++;
  const tipXs=weapon.pixels.slice(tipY*weapon.width,(tipY+1)*weapon.width).flatMap((i,x)=>catalog.weapons.palette[i][3]?[x]:[]),tipX=Math.round(tipXs.reduce((a,b)=>a+b,0)/tipXs.length);
  return {version:'sword-rig-assets-1',width:256,height:224,ground:208,palette,headPalette:actor.palette,parts,weapon:{...weapon,tip:[tipX,tipY],palette:catalog.weapons.palette}};
 },{url:'data:image/png;base64,'+bytes.toString('base64'),catalog});
 const json=JSON.stringify(rig)+'\n',manifest=JSON.stringify({version:rig.version,sourceSha256:createHash('sha256').update(bytes).digest('hex'),headSourceCatalogDigest:createHash('sha256').update(JSON.stringify(catalog.actors.PLAYER.rigs.ONE_HAND.IDLE)).digest('hex'),rigSha256:createHash('sha256').update(json).digest('hex'),parts:Object.fromEntries(Object.entries(rig.parts).map(([k,p])=>[k,{width:p.width,height:p.height,pivot:p.pivot}]))},null,2)+'\n';
 if(process.argv.includes('--check')){if(await readFile('packages/ui-client/public/pixel-studio/sword/rig.json','utf8')!==json||await readFile(`${root}/BAKE.json`,'utf8')!==manifest)throw new Error('Sword rig bake differs');}
 else{await writeFile('packages/ui-client/public/pixel-studio/sword/rig.json',json);await writeFile(`${root}/BAKE.json`,manifest);}
 console.log(JSON.stringify({parts:Object.keys(rig.parts),bytes:json.length,checked:process.argv.includes('--check')}));
}finally{await browser.close();}
