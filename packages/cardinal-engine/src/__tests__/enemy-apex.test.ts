import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalEnemyPresentation as Enemies,extendEnemyCatalog,type EnemyPartAsset} from '../index.js';
const director=new Enemies(),assets=['DRAKE','DEMON','DRAKE_LARGE','DEMON_LARGE'] as const,hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex');
const read=(p:string)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const recipe=(asset:EnemyPartAsset)=>director.recipe({seed:76544,enemyId:`review/${asset}`,skeleton:`SKEL_${asset.replace('_LARGE','')}`,rank:asset.endsWith('_LARGE')?'ELITE':'NORMAL'});
function visible(p:Uint8ClampedArray,x:number,y:number,radius=3){for(let r=0;r<=radius;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const xx=Math.round(x)+dx,yy=Math.round(y)+dy;if(xx>=0&&xx<256&&yy>=0&&yy<224&&p[(yy*256+xx)*4+3])return yy*256+xx;}return -1;}

test('all fourteen generated skeletons have their own catalog art and the eighteen previous part recipes retain exact pixels',()=>{
 const catalog=extendEnemyCatalog(read('../../../ui-client/public/pixel-studio/catalog.json')),config=read('../../../../docs/specs/cardinal_procedural_generators_config.json'),codes=new Set(Object.values(catalog.enemies).map((e:any)=>e.skeleton));
 const skeletons=config.monsterAndSoulGenerator.speciesSkeletons;
 assert.ok(skeletons,'master skeleton list');for(const s of skeletons)assert.ok(codes.has(s.code),s.code);
 for(const folder of ['enemy-presentations','enemy-float-root-presentations','enemy-combatants'])for(const {recipe:r,hashes}of read(`../../../../docs/design/${folder}/REVIEW.json`).records){assert.deepEqual(director.recipe(r),r);for(const f of hashes)assert.equal(hash(director.renderFrame(r,f.action,f.time).pixels),f.sha256);}
});

test('four-legged drakes and hoofed demons keep their heads connected to every supporting foot before defeat',()=>{
 for(const asset of assets){const r=recipe(asset);for(const time of [0,Math.round(r.impactAt*.65),r.impactAt,Math.round(r.duration*.8)]){const f=director.renderFrame(r,'ATTACK',time),start=visible(f.pixels,...f.face!),seen=new Set<number>([start]),todo=[start];assert.ok(start>=0);while(todo.length){const n=todo.pop()!,x=n%256;for(const k of [n-1,n+1,n-256,n+256])if(k>=0&&k<256*224&&Math.abs(k%256-x)<=1&&!seen.has(k)&&f.pixels[k*4+3]){seen.add(k);todo.push(k);}}assert.equal(f.feet.length,asset.startsWith('DRAKE')?4:2);for(const[x,y]of f.feet){let connected=false;for(let dx=-4;dx<=4;dx++)if(seen.has((y-1)*256+Math.round(x)+dx))connected=true;assert.ok(connected,`${asset}/${time}: detached head or foot ${x}`);}}}
});

test('the drake jaw opens in anticipation and the demon retains its grip throughout the full attack',()=>{
 for(const asset of assets){const r=recipe(asset);if(asset.startsWith('DRAKE')){const load=director.renderFrame(r,'ATTACK',Math.round(r.impactAt*.65)),hit=director.renderFrame(r,'ATTACK',r.impactAt);assert.ok(load.geometry.jaw!>.9);assert.ok(hit.geometry.jaw!<load.geometry.jaw!);assert.deepEqual(load.grips,[]);}else for(let t=0;t<r.duration;t+=16){const f=director.renderFrame(r,'ATTACK',t);assert.equal(f.grips.length,1);assert.ok(Math.hypot(f.grips[0][0]-f.gripTargets[0][0],f.grips[0][1]-f.gripTargets[0][1])<1);assert.ok(visible(f.pixels,...f.grips[0],1)>=0);}}
});

test('both apex idle loops replay without shifting floor anchors and strong forms add distinct parts',()=>{
 for(const asset of assets){const r=recipe(asset);for(let time=0;time<2400;time+=120){const f=director.renderFrame(r,'IDLE',time);assert.equal(hash(f.pixels),hash(director.renderFrame(r,'IDLE',time+2400).pixels));for(const[x,y]of f.feet)assert.ok(visible(f.pixels,x,y-1,2)>=0);}assert.notEqual(hash(director.renderFrame(r,'IDLE',0).pixels),hash(director.renderFrame(r,'IDLE',1200).pixels));assert.equal(Enemies.animatedIdle(asset),true);assert.equal(director.generationBrief(r.skeleton).facing,'LEFT');}
 for(const asset of ['DRAKE','DEMON'] as const)assert.notEqual(hash(director.renderFrame(recipe(asset),'IDLE',0).pixels),hash(director.renderFrame(recipe(`${asset}_LARGE`),'IDLE',0).pixels));
});
