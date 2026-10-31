import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalEnemyPresentation,extendEnemyCatalog,NEW_ENEMY_ASSETS,CardinalPixelStudio,CardinalCharacterPresentation,CardinalCombatPresentation,CHARACTER_WEAPONS,type StudioCatalog,type SwordRig,type EnemyPartAsset,type CharacterRole,type WeaponCategory} from '../index.js';
const read=(p:string)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8')),source:StudioCatalog=read('../../../ui-client/public/pixel-studio/catalog.json'),rig:SwordRig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json'),catalog=extendEnemyCatalog(source),enemies=new CardinalEnemyPresentation(),studio=new CardinalPixelStudio(catalog),characters=new CardinalCharacterPresentation(catalog,rig);
const hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex');
const recipe=(asset:EnemyPartAsset,id=`review/${asset}`,seed=76544)=>enemies.recipe({seed,enemyId:id,skeleton:`SKEL_${asset.replace('_LARGE','')}`,rank:asset.endsWith('_LARGE')?'ELITE':'NORMAL'});

test('adding the eleven part families preserves original materials and emits validated five-pose catalogs',()=>{
 assert.deepEqual(source,read('../../../ui-client/public/pixel-studio/catalog.json'));for(const key of Object.keys(source.enemies))assert.deepEqual(catalog.enemies[key],source.enemies[key]);assert.equal(Object.keys(catalog.enemies).length,25);
 for(const asset of NEW_ENEMY_ASSETS){const r=recipe(asset),s=studio.recipe({seed:r.seed,enemyId:r.enemyId,enemy:asset,actor:'PLAYER',weapon:'SWORD_1H',subjectId:'PLAYER',itemId:'reference'});assert.equal(hash(enemies.renderFrame(r,'IDLE',0).pixels),hash(studio.renderEnemy(s,'IDLE')),asset);}
 const copy=extendEnemyCatalog(source);copy.enemies.KOBOLD.palette[1][0]=255;assert.notDeepEqual(copy,extendEnemyCatalog(source));
});

test('each body has distinct anticipation, strike, hitstop, recovery and defeat with correct ground or floating anchors',()=>{
 for(const asset of NEW_ENEMY_ASSETS){const r=recipe(asset),idle=enemies.renderFrame(r,'IDLE',0),hit=enemies.renderFrame(r,'ATTACK',r.impactAt);assert.notEqual(hash(idle.pixels),hash(hit.pixels));assert.notEqual(hash(enemies.renderFrame(r,'ATTACK',Math.round(r.impactAt*.65)).pixels),hash(hit.pixels));assert.equal(hash(hit.pixels),hash(enemies.renderFrame(r,'ATTACK',r.impactAt+r.stop-1).pixels));assert.equal(hash(idle.pixels),hash(enemies.renderFrame(r,'ATTACK',r.duration).pixels));assert.equal(enemies.renderFrame(r,'ATTACK',r.impactAt).stage,'HIT');
  for(const action of ['ATTACK','HURT','DEFEAT'] as const)for(let t=0;t<(action==='ATTACK'?r.duration:600);t+=20){const f=enemies.renderFrame(r,action,t);if(!f.opacity)continue;assert.ok(f.bounds.left>0&&f.bounds.right<255&&f.bounds.top>0&&f.bounds.bottom<223,`${asset}/${action}/${t} ${JSON.stringify(f.bounds)}`);for(const [x,y]of f.feet){assert.equal(y,208);let visible=false;for(let dx=-4;dx<=4;dx++)if(f.pixels[(207*256+Math.round(x)+dx)*4+3])visible=true;assert.ok(visible,`${asset}/${action}/${t}: foot ${x}`);}}
  assert.equal(enemies.renderFrame(r,'DEFEAT',640).opacity,0);assert.ok(!enemies.renderFrame(r,'DEFEAT',640).pixels.some(v=>v));
 }
});

test('the enemy contact is on the real cutting edge, mandible or muzzle at impact',()=>{
 for(const asset of NEW_ENEMY_ASSETS){const r=recipe(asset),f=enemies.renderFrame(r,'ATTACK',r.impactAt),[x,y]=f.impactContact;assert.deepEqual(f.contact,f.impactContact);let visible=false;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(f.pixels[((Math.round(y)+dy)*256+Math.round(x)+dx)*4+3])visible=true;assert.ok(visible,asset);}
});

test('every weapon hits each new silhouette and each role can retain its actual equipment against large enemies',()=>{
 const inputs:{actor:CharacterRole;enemy:EnemyPartAsset;weapon:WeaponCategory}[]=NEW_ENEMY_ASSETS.flatMap(enemy=>CHARACTER_WEAPONS.map(weapon=>({actor:'PLAYER' as const,enemy,weapon})));for(const actor of ['DPS','TANK','HEAL'] as const)for(const weapon of CHARACTER_WEAPONS)inputs.push({actor,enemy:'WYVERN_LARGE',weapon});
 for(const i of inputs){for(const skill of characters.skills(i.actor,i.weapon)){
  const r=characters.recipe({seed:76544,subjectId:i.actor,itemId:i.weapon,enemyId:i.enemy,...i},skill),f=characters.renderFrame(r,r.impactAt),p=catalog.enemies[i.enemy].poses.IDLE,x=f.contact[0]-f.enemyOffset[0]-p.x,y=f.contact[1]-32-p.y;assert.equal(catalog.enemies[i.enemy].palette[p.pixels[y*p.width+x]][3],255,`${i.actor}/${i.weapon}/${i.enemy}/${skill}`);
  assert.equal(hash(characters.renderFrame(r,r.duration,{effects:false}).actor),hash(characters.renderFrame(r,0,{effects:false}).actor));const hurt=characters.renderFrame(r,r.impactAt+r.stop+80,{effects:false});assert.ok(hurt.enemyBounds.left>=0&&hurt.enemyBounds.right<384);
 }}
});

test('old three-species combat recipes retain their exact output with the new implementation',()=>{
 const old=new CardinalCombatPresentation(source,rig),expanded=new CardinalCombatPresentation(catalog,rig);for(const enemy of ['SLIME','WOLF','GOLEM'])for(const skill of old.skills('PLAYER','SWORD_1H')){const i={seed:7,actor:'PLAYER',weapon:'SWORD_1H' as const,enemy,enemyId:enemy,subjectId:'PLAYER',itemId:'blade'},a=old.recipe(i,skill),b=expanded.recipe(i,skill);for(const t of [0,a.impactAt,a.impactAt+a.stop+80,a.duration])assert.equal(hash(old.renderFrame(a,t).pixels),hash(expanded.renderFrame(b,t).pixels));}
});

test('native recipes are replayable and identity/material choices do not change anatomy or poison caches',()=>{
 for(const asset of NEW_ENEMY_ASSETS){const r=recipe(asset),serialized=JSON.stringify(r),first=hash(enemies.renderFrame(r,'ATTACK',200).pixels);const f=enemies.renderFrame(r,'ATTACK',200);f.pixels.fill(0);f.impactContact.fill(0);enemies.renderFrame(r,'DEFEAT',500);assert.equal(hash(enemies.renderFrame(JSON.parse(serialized),'ATTACK',200).pixels),first);assert.equal(JSON.stringify(r),serialized);const brief=enemies.generationBrief(r.skeleton);assert.equal(brief.facing,'LEFT');assert.ok(brief.partsDigest.length===64);}
 const r=recipe('KOBOLD');assert.throws(()=>enemies.renderFrame({...r,partsDigest:'bad'},'IDLE',0),/match/);assert.throws(()=>enemies.renderFrame({...r,duration:r.duration+1},'IDLE',0),/match/);assert.throws(()=>enemies.renderFrame(r,'IDLE',.5),/time/);assert.throws(()=>enemies.recipe({...r,enemyId:''}),/identity/);assert.equal(CardinalEnemyPresentation.asset('__proto__'),undefined);assert.equal(CardinalEnemyPresentation.asset('SKEL_WOLF'),undefined);
});


test('accepted six enemy recipes and review pixels remain unchanged after adding floating and rooted rigs',()=>{
 const previous=read('../../../../docs/design/enemy-presentations/REVIEW.json');for(const {recipe:r,hashes}of previous.records){assert.deepEqual(enemies.recipe(r),r);for(const {action,time,sha256}of hashes)assert.equal(hash(enemies.renderFrame(r,action,time).pixels),sha256);}
});

test('floating bodies have no planted feet, retain a clear floor gap and repeat their idle clock exactly',()=>{
 for(const asset of ['WRAITH','WRAITH_LARGE'] as const){const r=recipe(asset);for(let t=0;t<3200;t+=80){const f=enemies.renderFrame(r,'IDLE',t);assert.equal(f.locomotion,'FLOAT');assert.deepEqual(f.feet,[]);assert.ok(f.bounds.bottom<=200,`${asset}/${t}: hem touches floor`);assert.deepEqual(f.shadow,[145,208,24]);assert.equal(hash(f.pixels),hash(enemies.renderFrame(r,'IDLE',t+3200).pixels));}assert.notEqual(hash(enemies.renderFrame(r,'IDLE',0).pixels),hash(enemies.renderFrame(r,'IDLE',800).pixels));}
});

test('rooted lunges keep the real roots and shadow fixed when the flower reaches across the battlefield',()=>{
 for(const asset of ['PLANT','PLANT_LARGE'] as const){const r=recipe(asset),base=enemies.renderFrame(r,'IDLE',0);for(let t=0;t<r.duration;t+=40){const offset:[number,number]=[Math.round(Math.sin(t/r.duration*Math.PI)*130),Math.round(-Math.sin(t/r.duration*Math.PI)*40)],f=enemies.renderFrame(r,'ATTACK',t,{rootOffset:offset}),local=enemies.renderFrame(r,'ATTACK',t);assert.equal(f.locomotion,'ROOTED');assert.deepEqual(f.contact,local.contact);assert.deepEqual(f.feet.map(([x,y])=>[x-offset[0],y-offset[1]]),base.feet);assert.deepEqual([f.shadow[0]-offset[0],f.shadow[1]-offset[1]],[145,208]);assert.ok(f.bounds.left>0&&f.bounds.right<f.width-1&&f.bounds.top>0&&f.bounds.bottom<f.height-1);for(const [x,y]of f.feet){let visible=false;for(let dx=-4;dx<=4;dx++)if(f.pixels[((y-1+f.origin[1])*f.width+Math.round(x)+f.origin[0]+dx)*4+3])visible=true;assert.ok(visible,`${asset}/${t}: missing rooted foot`);}}
  assert.throws(()=>enemies.renderFrame(r,'ATTACK',10,{rootOffset:[Infinity,0]}),/placement/);
 }assert.throws(()=>enemies.renderFrame(recipe('WRAITH'),'ATTACK',0,{rootOffset:[1,0]}),/placement/);
});


test('rooted surfaces include the full flower and root crown when targets are distant in depth or sideways',()=>{
 for(const asset of ['PLANT','PLANT_LARGE'] as const)for(const offset of [[0,-240],[240,-240],[-100,80],[400,-300]] as [number,number][]){const r=recipe(asset),f=enemies.renderFrame(r,'ATTACK',r.impactAt,{rootOffset:offset});assert.ok(f.bounds.left>0&&f.bounds.right<f.width-1&&f.bounds.top>0&&f.bounds.bottom<f.height-1);for(const [x,y]of [...f.feet.map(([x,y])=>[x,y-1] as [number,number]),f.contact]){let visible=false;for(let dy=-2;dy<=2;dy++)for(let dx=-4;dx<=4;dx++)if(f.pixels[((Math.round(y)+f.origin[1]+dy)*f.width+Math.round(x)+f.origin[0]+dx)*4+3])visible=true;assert.ok(visible,`${asset}/${offset}: clipped anchor ${x},${y}`);}}
});
