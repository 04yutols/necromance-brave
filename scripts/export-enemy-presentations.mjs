import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {CardinalEnemyPresentation,NEW_ENEMY_ASSETS,extendEnemyCatalog} from '../packages/cardinal-engine/dist/index.js';
import {encodePixelApng} from './lib/pixel-apng.mjs';
const extended=process.argv.includes('--extended'),assets=NEW_ENEMY_ASSETS.slice(extended?6:0,extended?12:6),root=extended?'docs/design/enemy-float-root-presentations':'docs/design/enemy-presentations';await mkdir(root,{recursive:true});
const source=JSON.parse(await readFile('packages/ui-client/public/pixel-studio/catalog.json'));extendEnemyCatalog(source);
const director=new CardinalEnemyPresentation(),width=1536,height=224*assets.length,sheet=new Uint8Array(width*height*4),records=[];
for(let n=0;n<sheet.length;n+=4)sheet.set([28,39,43,255],n);
function compose(frame){const out=new Uint8Array(256*224*4);for(let n=0;n<out.length;n+=4)out.set([28,39,43,255],n);for(let y=205;y<214;y++)for(let x=70;x<220;x++)if((x-145)**2/65**2+(y-210)**2/9<1)out.set([Math.round(28-11*frame.opacity),Math.round(39-13*frame.opacity),Math.round(43-12*frame.opacity),255],(y*256+x)*4);for(let n=0;n<out.length;n+=4)if(frame.pixels[n+3]){const alpha=frame.opacity;for(let c=0;c<3;c++)out[n+c]=Math.round(out[n+c]*(1-alpha)+frame.pixels[n+c]*alpha);}return out;}
for(const[row,asset]of assets.entries()){
 const skeleton=`SKEL_${asset.replace('_LARGE','')}`,recipe=director.recipe({seed:76544,enemyId:`review/${asset}`,skeleton,rank:asset.endsWith('_LARGE')?'ELITE':'NORMAL'}),times=[['IDLE',0],['ATTACK',Math.round(recipe.impactAt*.65)],['ATTACK',recipe.impactAt],['ATTACK',Math.round(recipe.duration*.8)],['HURT',70],['DEFEAT',250]],hashes=[];
 for(const[col,[action,time]]of times.entries()){const frame=director.renderFrame(recipe,action,time),pixels=compose(frame);for(let y=0;y<224;y++)sheet.set(pixels.subarray(y*256*4,(y+1)*256*4),((row*224+y)*width+col*256)*4);hashes.push({action,time,sha256:createHash('sha256').update(frame.pixels).digest('hex')});}
 const frames=[];for(let time=0;time<recipe.duration+200;time+=40)frames.push(compose(director.renderFrame(recipe,'ATTACK',time)));if(!asset.endsWith('_LARGE')||asset==='WYVERN_LARGE')await writeFile(`${root}/${asset.toLowerCase()}-attack.png`,encodePixelApng(256,224,frames,40));
 const defeat=[];for(let time=0;time<=640;time+=40)defeat.push(compose(director.renderFrame(recipe,'DEFEAT',time)));if(!asset.endsWith('_LARGE'))await writeFile(`${root}/${asset.toLowerCase()}-defeat.png`,encodePixelApng(256,224,defeat,40));
 records.push({recipe,hashes,brief:director.generationBrief(skeleton)});
}
if(extended){const recipe=records.find(r=>r.recipe.asset==='WRAITH').recipe,frames=[];for(let time=0;time<3200;time+=80)frames.push(compose(director.renderFrame(recipe,'IDLE',time)));await writeFile(`${root}/wraith-idle.png`,encodePixelApng(256,224,frames,80));}
const comparison=[];for(let n=0;n<=40;n++){const pixels=new Uint8Array(768*224*4);for(const[col,{recipe}]of records.slice(0,3).entries()){const frame=compose(director.renderFrame(recipe,'ATTACK',Math.floor(n/36*recipe.duration)));for(let y=0;y<224;y++)pixels.set(frame.subarray(y*256*4,(y+1)*256*4),(y*768+col*256)*4);}comparison.push(pixels);}await writeFile(`${root}/three-attacks.png`,encodePixelApng(768,224,comparison,40));
await writeFile(`${root}/contact-sheet.png`,encodePixelApng(width,height,[sheet],40));await writeFile(`${root}/REVIEW.json`,JSON.stringify({version:CardinalEnemyPresentation.version,records},null,2)+'\n');console.log(JSON.stringify({path:`${root}/contact-sheet.png`,enemies:records.length}));
