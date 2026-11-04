import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CardinalBossPresentation as Boss,BOSS_ASSETS,extendBossCatalog,extendEnemyCatalog,CardinalPixelStudio,CardinalCharacterPresentation,CardinalMonsterAndSoulGenerator,CHARACTER_WEAPONS,renderBossEffects,type BossMotion,type StudioCatalog,type SwordRig} from '../index.js';
const read=(p:string)=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8')),source:StudioCatalog=read('../../../ui-client/public/pixel-studio/catalog.json'),rig:SwordRig=read('../../../ui-client/public/pixel-studio/sword/polish-rig.json'),enemies=extendEnemyCatalog(source),catalog=extendBossCatalog(enemies),boss=new Boss(),studio=new CardinalPixelStudio(catalog),characters=new CardinalCharacterPresentation(catalog,rig),hash=(p:Uint8ClampedArray)=>createHash('sha256').update(p).digest('hex');
const recipe=(phase:1|2)=>boss.recipe({profile:'FLOOR_1_EXECUTIONER',seed:76544,enemyId:'ENEMY_F001_7',phase});

test('only the identified authored boss gets its own two forms without changing the generated enemy definition',()=>{
 const d=CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,76544).monsters[7],before=JSON.stringify(d);assert.equal(Boss.asset(d),'KOBOLD_LORD_SHIELD');assert.equal(Boss.asset(d,true),'KOBOLD_LORD_BLADE');assert.equal(d.skeleton,'SKEL_WYVERN');assert.equal(Boss.profile({...d,rank:'ELITE'}),undefined);assert.equal(Boss.profile({...d,name:'別の階層主'}),undefined);assert.equal(Boss.profile({...d,phase2Concept:'別の変身'}),undefined);assert.equal(Boss.profile({...d,encounterKind:'RED_MIRROR'}),undefined);assert.equal(JSON.stringify(d),before);assert.equal(boss.motion(d.behaviorNodes.find(n=>n.id.endsWith('_ULT'))!),'FOUR_CUT');assert.equal(boss.motion({...d.behaviorNodes[0],id:'unknown'}),undefined);
 for(const id of Object.keys(enemies.enemies))assert.deepEqual(catalog.enemies[id],enemies.enemies[id]);for(const phase of [1,2] as const){const r=recipe(phase),s=studio.recipe({seed:r.seed,enemyId:r.enemyId,enemy:r.asset,actor:'PLAYER',weapon:'SWORD_1H',subjectId:'PLAYER',itemId:'reference'});assert.equal(hash(boss.renderFrame(r,'IDLE',0).pixels),hash(studio.renderEnemy(s,'IDLE')));}
});

test('boss windup, four physical cuts, hitstops, foot anchors, visible blade contacts and recovery are native pixel poses',()=>{
 for(const phase of [1,2] as const)for(const motion of ['CLEAVE','STAMP','HEAVY','FOUR_CUT'] as BossMotion[]){const r=recipe(phase),p=boss.timing(motion),idle=boss.renderFrame(r,'IDLE',0);assert.notEqual(hash(idle.pixels),hash(boss.renderFrame(r,'CHARGE',600).pixels));for(let t=0;t<p.duration;t+=20){const f=boss.renderFrame(r,'ATTACK',t,{motion});assert.ok(f.bounds.left>0&&f.bounds.right<255&&f.bounds.top>0&&f.bounds.bottom<223,`${phase}/${motion}/${t} ${JSON.stringify(f.bounds)}`);for(const[x,y]of f.feet){assert.equal(y,208);let foot=false;for(let dx=-4;dx<=4;dx++)if(f.pixels[(207*256+Math.round(x)+dx)*4+3])foot=true;assert.ok(foot);}}
  for(const[n,t]of p.impacts.entries()){const f=boss.renderFrame(r,'ATTACK',t,{motion}),[x,y]=f.contact;assert.equal(hash(f.pixels),hash(boss.renderFrame(r,'ATTACK',t+p.stops[n]-1,{motion}).pixels));let edge=false;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)if(f.pixels[((Math.round(y)+dy)*256+Math.round(x)+dx)*4+3])edge=true;assert.ok(edge,`${phase}/${motion}/${n}: missing blade edge`);if(phase===2)for(let g=0;g<2;g++)assert.ok(Math.hypot(f.grips[g][0]-f.gripTargets[g][0],f.grips[g][1]-f.gripTargets[g][1])<1,`${motion}/${n}: second grip exceeds reach`);}
  assert.equal(hash(boss.renderFrame(r,'ATTACK',p.duration,{motion}).pixels),hash(idle.pixels));assert.equal(boss.renderFrame(r,'DEFEAT',640).opacity,0);
 }
});

test('all roles and seven actual weapons can contact both boss silhouettes',()=>{
 for(const actor of ['PLAYER','DPS','TANK','HEAL'] as const)for(const weapon of CHARACTER_WEAPONS)for(const enemy of BOSS_ASSETS)for(const skill of characters.skills(actor,weapon)){const r=characters.recipe({seed:76544,subjectId:actor,itemId:weapon,enemyId:'ENEMY_F001_7',actor,weapon,enemy},skill),f=characters.renderFrame(r,r.impactAt,{effects:false}),p=catalog.enemies[enemy].poses.IDLE,x=f.contact[0]-f.enemyOffset[0]-p.x,y=f.contact[1]-32-p.y;assert.equal(catalog.enemies[enemy].palette[p.pixels[y*p.width+x]][3],255);assert.ok(f.enemyBounds.left>=0&&f.enemyBounds.right<384);}
});

test('recipes replay and reject altered data, while transitions discard the shield without changing identity',()=>{
 for(const phase of [1,2] as const){const r=recipe(phase),first=hash(boss.renderFrame(r,'ATTACK',620,{motion:'FOUR_CUT'}).pixels);boss.renderFrame(r,'DEFEAT',300);assert.equal(hash(boss.renderFrame(JSON.parse(JSON.stringify(r)),'ATTACK',620,{motion:'FOUR_CUT'}).pixels),first);assert.throws(()=>boss.renderFrame({...r,tone:99},'IDLE',0),/match/);assert.throws(()=>boss.renderFrame(r,'IDLE',-1),/frame/);}
 const r=recipe(2);assert.notEqual(hash(boss.renderFrame(r,'TRANSITION',100).pixels),hash(boss.renderFrame(r,'TRANSITION',500).pixels));assert.equal(hash(boss.renderFrame(r,'TRANSITION',760).pixels),hash(boss.renderFrame(r,'IDLE',0).pixels));assert.equal(boss.generationBrief().source,'BOSS_F001_KOBOLD_LORD');
});

test('each physical wave is bounded and every party face is excluded from both effect layers',()=>{
 const faces=[[30,96,40,34],[104,144,40,34],[180,188,40,34],[20,240,40,34]] as const;
 for(const time of [520,620,650,960,1300,1670,1740,2180]){const f=renderBossEffects({width:384,height:448,motion:'FOUR_CUT',time,source:[250,160],targets:[{point:[124,196],damage:12,parried:false,evaded:false},{point:[200,232],damage:9,parried:false,evaded:false}],faces});for(const layer of [f.back,f.front])for(const[x,y,w,h]of faces)for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)assert.equal(layer[(yy*384+xx)*4+3],0);if(time===2180)assert.ok(!f.front.some(v=>v)&&!f.back.some(v=>v));}
});
