import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalEnemyPresentation as Enemies,type EnemyPartAsset} from '../index.js';
const director=new Enemies(),assets=['LIZARD','ARMOR','ASSASSIN','LIZARD_LARGE','ARMOR_LARGE','ASSASSIN_LARGE'] as const,hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex');
const recipe=(asset:EnemyPartAsset)=>director.recipe({seed:76544,enemyId:`review/${asset}`,skeleton:`SKEL_${asset.replace('_LARGE','')}`,rank:asset.endsWith('_LARGE')?'ELITE':'NORMAL'});
function visible(p:Uint8ClampedArray,x:number,y:number,radius=3){for(let r=0;r<=radius;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const xx=Math.round(x)+dx,yy=Math.round(y)+dy;if(xx>=0&&xx<256&&yy>=0&&yy<224&&p[(yy*256+xx)*4+3])return yy*256+xx;}return -1;}

test('all twelve previously accepted enemy recipes and their source pixels remain replayable',()=>{
 for(const folder of ['enemy-presentations','enemy-float-root-presentations']){const file=new URL(`../../../../docs/design/${folder}/REVIEW.json`,import.meta.url),{records}=JSON.parse(readFileSync(file,'utf8'));for(const {recipe:r,hashes}of records){assert.deepEqual(director.recipe(r),r);for(const f of hashes)assert.equal(hash(director.renderFrame(r,f.action,f.time).pixels),f.sha256);}}
});

test('spear grips, maul grips and both dagger hands stay attached throughout attacks and recoil',()=>{
 for(const asset of assets){const r=recipe(asset);for(const action of ['ATTACK','HURT'] as const)for(let t=0;t<(action==='ATTACK'?r.duration:360);t+=16){const f=director.renderFrame(r,action,t);assert.equal(f.grips.length,asset==='ARMOR'?1:2);for(let n=0;n<f.grips.length;n++){const a=f.grips[n],b=f.gripTargets[n];assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<1,`${asset}/${action}/${t}: unreachable grip ${n}`);assert.ok(visible(f.pixels,...a,1)>=0,`${asset}/${action}/${t}: invisible hand`);}}}
});

test('heads remain physically joined to the body before defeat and all supporting feet remain visible',()=>{
 for(const asset of assets){const r=recipe(asset);for(const time of [0,Math.round(r.impactAt*.65),r.impactAt]){const f=director.renderFrame(r,'ATTACK',time),start=visible(f.pixels,...f.face!),seen=new Set<number>(),todo=[start];assert.ok(start>=0);seen.add(start);while(todo.length){const n=todo.pop()!,x=n%256;for(const k of [n-1,n+1,n-256,n+256])if(k>=0&&k<256*224&&Math.abs(k%256-x)<=1&&!seen.has(k)&&f.pixels[k*4+3]){seen.add(k);todo.push(k);}}for(const[x,y]of f.feet){let connected=false;for(let dx=-4;dx<=4;dx++)if(seen.has((y-1)*256+Math.round(x)+dx))connected=true;assert.ok(connected,`${asset}/${time}: head detached from grounded body`);}}}
});

test('new idle loops retain ground and exact replay, and the three attack weights remain distinct',()=>{
 for(const asset of assets){const r=recipe(asset);assert.equal(Enemies.animatedIdle(asset),true);for(let time=0;time<2400;time+=120){const f=director.renderFrame(r,'IDLE',time);assert.equal(hash(f.pixels),hash(director.renderFrame(r,'IDLE',time+2400).pixels));for(const[x,y]of f.feet)assert.ok(visible(f.pixels,x,y-1,2)>=0);}assert.notEqual(hash(director.renderFrame(r,'IDLE',0).pixels),hash(director.renderFrame(r,'IDLE',1200).pixels));}
 const armor=recipe('ARMOR'),lizard=recipe('LIZARD'),assassin=recipe('ASSASSIN');assert.ok(armor.duration>lizard.duration&&lizard.duration>assassin.duration);assert.ok(director.renderFrame(armor,'HURT',42).geometry.dx<director.renderFrame(lizard,'HURT',42).geometry.dx);assert.ok(director.renderFrame(lizard,'HURT',42).geometry.dx<director.renderFrame(assassin,'HURT',42).geometry.dx);const feint=director.renderFrame(assassin,'ATTACK',Math.round(assassin.impactAt*.64));assert.ok(feint.geometry.feint!>.9);assert.equal(feint.stage,'WINDUP');assert.equal(director.renderFrame(assassin,'ATTACK',assassin.impactAt).geometry.feint,0);
});
