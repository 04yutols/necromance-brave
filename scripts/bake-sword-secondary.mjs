import{readFile,writeFile}from'node:fs/promises';
import{createHash}from'node:crypto';
const source=await readFile('packages/ui-client/public/pixel-studio/sword/combat-rig.json','utf8'),rig=JSON.parse(source),head=rig.parts.HEAD,original=[...head.pixels];
const extract=(x,y,width,height,pivot)=>({width,height,pivot,palette:'HEAD',clothPixels:[],pixels:Array.from({length:width*height},(_,n)=>original[(y+Math.floor(n/width))*head.width+x+n%width])});
rig.secondary={CROWN:{part:extract(0,0,66,20,[37,18]),headPivot:[37,18]},BACK:{part:extract(0,18,22,29,[19,5]),headPivot:[19,23]}};
for(let y=0;y<head.height;y++)for(let x=0;x<head.width;x++)if(y<16||x<15&&y>=18&&y<45)head.pixels[y*head.width+x]=0;
const json=JSON.stringify(rig)+'\n',path='packages/ui-client/public/pixel-studio/sword/polish-rig.json',manifest={version:'sword-secondary-1',sourceSha256:createHash('sha256').update(source).digest('hex'),rigSha256:createHash('sha256').update(json).digest('hex'),layers:{CROWN:{crop:[0,0,66,20],pivot:[37,18],cut:'y < 16'},BACK:{crop:[0,18,22,29],pivot:[19,5],cut:'x < 15 and 18 <= y < 45'}},method:'Split existing indexed pixel parts; original face pixels and palette retained'};
if(process.argv.includes('--check')){if(await readFile(path,'utf8')!==json)throw new Error('Secondary rig differs');}else{await writeFile(path,json);await writeFile('docs/design/sword-polish-v2/SECONDARY-BAKE.json',JSON.stringify(manifest,null,2)+'\n');}
console.log(JSON.stringify({path,bytes:json.length,checked:process.argv.includes('--check')}));
