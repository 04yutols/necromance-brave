import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalEnemyCastTransitions as Transitions,CardinalEnemyCastPresentation as Casts,CardinalEnemyPresentation as Enemies,CardinalCharacterPresentation,extendEnemyCatalog,enemyCastStudyRecipes,extendedEnemyCastStudyRecipes,renderEnemyCastStudy,renderEnemyCastTransitionStudy,type EnemyCastTransitionMode,type CharacterPresentationInput} from '../index.js';
const d=new Transitions(),casts=new Casts(),enemies=new Enemies(),hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex'),read=(p:string)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8')),catalog=extendEnemyCatalog(read('../../../ui-client/public/pixel-studio/catalog.json')),rig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json'),characters=new CardinalCharacterPresentation(catalog,rig);
const recipes=()=>[...extendedEnemyCastStudyRecipes(76544,'DARK'),...enemyCastStudyRecipes(76544,'FIRE')].flatMap(r=>[r,casts.recipe({seed:r.body.seed,definition:{id:r.body.enemyId,skeleton:r.body.skeleton,rank:'ELITE',element:r.element},node:{id:r.nodeId,name:r.name,isTelegraphedSkill:true,targetRule:r.targetRule} as any})]);

test('all twelve accepted species cast recipes retain exact historical review pixels',()=>{
 const actor=characters.renderFrame(characters.recipe({seed:76544,subjectId:'PLAYER',itemId:'study/reference',enemyId:'study/target',actor:'PLAYER',weapon:'SWORD_1H',enemy:'WOLF'},'FIRE_SWEEP'),0,{effects:false}).actor;
 for(const {recipe:r,hashes}of read('../../../../docs/design/enemy-species-casts/REVIEW.json').records)for(const f of hashes)assert.equal(hash(renderEnemyCastStudy(r,f.time,actor).pixels),f.sha256);
});

test('prepared hits retain the charge; interruptions settle and killing hits never resume it',()=>{
 for(const cast of recipes())for(const mode of ['HOLD','CANCEL','DEFEAT'] as const){const r=d.recipe(cast,mode),start=d.renderFrame(r,0),end=d.renderFrame(r,r.duration);assert.deepEqual(start.pixels,casts.renderFrame(cast,0,true).pixels);assert.deepEqual(start.pixels,d.renderFrame(JSON.parse(JSON.stringify(r)),0).pixels);assert.notEqual(hash(d.renderFrame(r,60).pixels),hash(start.pixels));
  if(mode==='HOLD'){assert.deepEqual(end.pixels,start.pixels);assert.deepEqual(d.renderFrame(r,60,false).pixels,start.pixels);}else if(mode==='CANCEL'){const idle=enemies.renderFrame(cast.body,'IDLE',0);assert.deepEqual(end.pixels,idle.pixels);let changes=0;const near=d.renderFrame(r,r.duration-1);for(let n=0;n<near.pixels.length;n+=4)if(near.pixels.slice(n,n+4).some((v,c)=>v!==idle.pixels[n+c]))changes++;assert.ok(changes<120,`${cast.body.asset} last-frame snap ${changes}`);}else{assert.equal(end.opacity,0);assert.ok(!end.pixels.some(n=>n));}
 }
});

test('linked recovery begins at the real release pose and delays appendages without shifting supports',()=>{
 for(const cast of recipes()){const start=cast.impacts.at(-1)!+120,r=d.recipe(cast,'RECOVER');assert.deepEqual(d.renderLinkedFrame(cast,start).pixels,casts.renderFrame(cast,start).pixels);const late=d.renderFrame(r,Math.round(r.duration*.6));assert.ok(late.drag>0);assert.deepEqual(d.renderFrame(r,r.duration).pixels,enemies.renderFrame(cast.body,'IDLE',0).pixels);
  for(const mode of ['HOLD','CANCEL','DEFEAT','RECOVER'] as EnemyCastTransitionMode[]){const transition=d.recipe(cast,mode),base=enemies.renderFrame(cast.body,'IDLE',0);for(let time=0;time<transition.duration;time+=24){const f=d.renderFrame(transition,time);assert.deepEqual(f.feet,base.feet);assert.deepEqual(f.shadow,base.shadow);let bottom=0;for(let y=0;y<224;y++)for(let x=0;x<256;x++)if(f.pixels[(y*256+x)*4+3]){assert.ok(x>0&&x<255&&y>0&&y<223,`${cast.body.asset}/${mode}/${time} clip`);bottom=Math.max(bottom,y);}if(cast.kind==='WRAITH_RITE')assert.ok(bottom<202,'floating gap');if(cast.kind==='ROOT_BURST'&&f.opacity===1)assert.deepEqual(f.pixels.slice(203*256*4,208*256*4),base.pixels.slice(203*256*4,208*256*4));}}
 }
});

test('incoming contacts for all weapon classes land on opaque prepared silhouettes',()=>{
 const weapons=['SWORD_1H','RAPIER','DAGGER','KATANA','AXE_2H','SCYTHE','MACE_2H'] as CharacterPresentationInput['weapon'][];
 for(const cast of recipes())for(const weapon of weapons){const r=characters.recipe({seed:76544,actor:'PLAYER',weapon,subjectId:'PLAYER',itemId:'test/contact',enemyId:cast.body.enemyId,enemy:cast.body.asset},characters.skills('PLAYER',weapon)[0]),hit=characters.renderFrame(r,r.impactAt,{effects:false}),point=d.contactPoint(d.recipe(cast,'HOLD'),[hit.contact[0]-hit.enemyOffset[0],hit.contact[1]-32]),f=casts.renderFrame(cast,0,true);assert.ok(f.pixels[(point[1]*256+point[0])*4+3]);assert.ok(Math.abs(point[1]-(hit.contact[1]-32))<42,`${cast.kind}/${weapon} distant contact`);}
});

test('interrupted charge effects dissipate without projectiles or contact sparks and recipes reject drift',()=>{
 const input={width:384,height:288,source:[250,120] as [number,number],targets:[{id:'PLAYER',point:[80,210] as [number,number],hits:[9],parried:false,evaded:false}],protectedRects:[]};
 for(const cast of recipes()){const r=d.recipe(cast,'CANCEL'),a=d.renderEffects(r,0,input),b=d.renderEffects(r,140,input);assert.ok(a.back.some(n=>n));assert.ok(!a.front.some(n=>n));assert.ok(!b.front.some(n=>n)&&!b.back.some(n=>n));assert.deepEqual(a,d.renderEffects(r,0,{...input,targets:[]}));assert.equal(hash(renderEnemyCastTransitionStudy(r,80).pixels),hash(renderEnemyCastTransitionStudy(JSON.parse(JSON.stringify(r)),80).pixels));assert.throws(()=>d.renderFrame({...r,duration:r.duration+1},0),/match/);assert.throws(()=>d.renderFrame(r,-1));assert.throws(()=>d.renderEffects(r,NaN,input));}
});

test('all twenty-four normal and strong reaction recipes replay the archived review pixels',()=>{
 for(const {recipe:r,hashes}of read('../../../../docs/design/enemy-cast-transitions/REVIEW.json').records)for(const f of hashes)assert.equal(hash(renderEnemyCastTransitionStudy(r,f.time).pixels),f.sha256);
});

test('transition poses retain a connected head, emitter and planted supports',()=>{
 const near=(p:Uint8ClampedArray,[x,y]:readonly number[])=>{for(let yy=-3;yy<=3;yy++)for(let xx=-3;xx<=3;xx++){const n=(Math.round(y)+yy)*256+Math.round(x)+xx;if(n>=0&&n<256*224&&p[n*4+3])return n;}return -1;};
 for(const cast of recipes())for(const mode of ['HOLD','CANCEL','RECOVER'] as const){const r=d.recipe(cast,mode);for(const time of [36,120,Math.round(r.duration*.7)]){const f=d.renderFrame(r,time),start=near(f.pixels,f.face!),seen=new Set<number>([start]),todo=[start];assert.ok(start>=0);while(todo.length){const n=todo.pop()!,x=n%256;for(const a of [n-1,n+1,n-256,n+256])if(a>=0&&a<256*224&&Math.abs(a%256-x)<=1&&!seen.has(a)&&f.pixels[a*4+3]){seen.add(a);todo.push(a);}}for(const[x,y]of [f.emitter!,...f.feet.map(([x,y])=>[x,y-1])]){let joined=false;for(let yy=-3;yy<=3;yy++)for(let xx=-3;xx<=3;xx++)if(seen.has((Math.round(y)+yy)*256+Math.round(x)+xx))joined=true;assert.ok(joined,`${cast.body.asset}/${mode}/${time} detached ${x},${y}`);}}}
});


test('apex transitions keep separate brief and recipe digests and replay all sixteen archived examples',()=>{
 for(const {recipe:r,hashes}of read('../../../../docs/design/enemy-apex-transitions/REVIEW.json').records){assert.equal(d.generationBrief(r.cast.kind).libraryDigest,r.libraryDigest);assert.notEqual(d.generationBrief().libraryDigest,r.libraryDigest);for(const f of hashes)assert.equal(hash(renderEnemyCastTransitionStudy(r,f.time).pixels),f.sha256);}
});
