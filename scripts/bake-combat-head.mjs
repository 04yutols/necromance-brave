import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const require=createRequire(new URL('../packages/ui-client/package.json',import.meta.url)),{chromium}=require('@playwright/test');
const source=await readFile('docs/design/skill-vfx/sources/combat-head.png'),rig=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/sword/rig.json'));
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();
 const head=await page.evaluate(async({url,palette})=>{
  const image=new Image();image.src=url;await image.decode();const canvas=new OffscreenCanvas(image.width,image.height),ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);const data=ctx.getImageData(0,0,image.width,image.height).data;let left=image.width,right=0,top=image.height,bottom=0;
  for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++)if(data[(y*image.width+x)*4+3]>=128){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  const pixels=[];for(let y=0;y<62;y++)for(let x=0;x<66;x++){
   if(x<3||x>=63){pixels.push(0);continue;}const sx=left+Math.floor((x-3+.5)*(right-left+1)/60),sy=top+Math.floor((y+.5)*(bottom-top+1)/62),n=(sy*image.width+sx)*4;
   if(data[n+3]<128){pixels.push(0);continue;}let best=1,distance=Infinity;for(let i=1;i<palette.length;i++){const d=palette[i].slice(0,3).reduce((s,v,c)=>s+(v-data[n+c])**2,0);if(d<distance){distance=d;best=i;}}pixels.push(best);
  }return {width:66,height:62,pivot:[37,58],palette:'HEAD',pixels,clothPixels:[]};
 },{url:'data:image/png;base64,'+source.toString('base64'),palette:rig.headPalette});
 rig.parts.HEAD=head;const json=JSON.stringify(rig)+'\n',path='packages/ui-client/public/pixel-studio/sword/combat-rig.json';
 if(process.argv.includes('--check')){if(await readFile(path,'utf8')!==json)throw new Error('Combat head bake differs');}else{await writeFile(path,json);await writeFile('docs/design/skill-vfx/HEAD-BAKE.json',JSON.stringify({sourceSha256:createHash('sha256').update(source).digest('hex'),rigSha256:createHash('sha256').update(json).digest('hex'),pivot:head.pivot,native:[66,62],facing:'RIGHT'},null,2)+'\n');}
 console.log(JSON.stringify({path,bytes:json.length,checked:process.argv.includes('--check')}));
}finally{await browser.close();}
