import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalDungeonDAGGenerator as DAG, CardinalUniqueSkillSynthesizer as Synth, CardinalAuthorityRules as Rules, CardinalTownEconomyGenerator as Town, CardinalShieldGenerator as Shields, CardinalTelemetrySynthesizer as T, CardinalMonsterAndSoulGenerator as G, SeededPRNG } from '@necromance/cardinal-engine';
import { createGameSave, GameRuntime, ExperienceProgressionManager as XP, CombatSession, AuthorityEquipmentResolver as Gear, AuthorityTrialBattle as Battle, AuthorityTrialManager as Trial, CTBTimelineEngine, AuthorityEffectResolver as Effects, uniqueWeaponItem } from '../index.js';
function setup(topology:'DUAL'|'TITAN'|'AEGIS'|'IAI'='IAI'){
 const save=createGameSave(404),stock=Town.generateTownMarketAndRecipes(76,1,42).stock;
 const stats={STR:topology==='TITAN'?1000:700,VIT:topology==='AEGIS'?1000:700,AGI:topology==='DUAL'||topology==='IAI'?1000:700,DEX:700};
 save.profile.currentActiveFloor=76;save.profile.highestFloorReached=76;save.profile.playerLevel=save.inventory.player.level=760;save.profile.playerBaseStats=stats;save.inventory.player.baseStats={...stats};save.profile.proficiencyMap=Object.fromEntries(Object.keys(save.profile.proficiencyMap).map(w=>[w,1000]));save.profile.flawlessLateWins=30;
 save.profile.synthesizedTier1Skills=['CLUTCH_HP10','PARRY_MASTER','SWITCH_CHAIN','BREAK_CRUSHER','SKILL_SEEKER','CRISIS_EDGE'].map(t=>T.synthesizeTier1(t as any,'STR',1));save.profile.combatTelemetry=topology==='AEGIS'?{FRONT_TANK:3000}:{PARRY_MASTER:3000};save.inventory.playerWallet.col=1e9;
 save.inventory.playerEquippedWeapon=structuredClone(stock.find(w=>w.weaponType===(topology==='TITAN'?'AXE_2H':'SWORD_1H'))!);
 const sub=topology==='IAI'?undefined:topology==='AEGIS'?Shields.market(76)[0]:structuredClone(stock.find(w=>w.weaponType==='DAGGER')!);if(sub?.weaponType==='SHIELD')save.inventory.playerShieldArsenal=[sub];else if(sub)save.inventory.playerWeaponArsenal=[sub];
 const g=new GameRuntime(save);g.refreshEquipment();return{g,save,sub};
}
test('all four real trial builds copy full equipment, resume exactly, isolate assets and grant once',async()=>{
 for(const topology of ['DUAL','TITAN','AEGIS','IAI'] as const){const {g,save,sub}=setup(topology);g.prepareAuthorityTrial(sub?.id);g.purchaseAuthorityMap();const original=structuredClone(save.inventory);g.startAuthorityTrial();assert.equal(g.party.length,1);assert.equal(g.combat!.enemy.atk,g.party[0].atk);assert.deepEqual(g.combat!.enemy.authority,g.party[0].authority);assert.deepEqual(save.inventory,original);
  for(let i=0;i<3&&g.combat;i++)g.advance({kind:'NORMAL'});await g.persist();assert.deepEqual(save.inventory,original);
  if(g.combat){const copy=new GameRuntime(structuredClone(save));assert.equal(copy.combat!.timeline.count,g.combat.timeline.count);assert.deepEqual(copy.combat!.snapshot(),g.combat.snapshot());g.abandonAuthorityTrial();assert.deepEqual(save.inventory,original);}
 }
});
test('off-hand rules apply atomically, do not compound, and include both sockets and signatures',()=>{
 const {g,save,sub}=setup('DUAL'),a=save.inventory.player,main=save.inventory.playerEquippedWeapon;
 const authority=Synth.synthesizeTier2Authority(main.weaponType,sub!.weaponType,a.baseStats!,save.profile.combatTelemetry);
 Gear.apply(a,main,[],sub,authority,save.profile.combatTelemetry);const snapshot=structuredClone(a);for(let i=0;i<10;i++)Gear.apply(a,main,[],sub,authority,save.profile.combatTelemetry);assert.deepEqual(a,snapshot);
 const plain=structuredClone(a);Gear.apply(plain,main,[]);assert.equal(a.atk-plain.atk,Math.floor((sub as any).atk*.65));
 assert.throws(()=>Gear.apply(a,main,[],undefined,authority));assert.deepEqual(a,snapshot);
 const titan=setup('TITAN');titan.save.profile.authority=Synth.synthesizeTier2Authority('AXE_2H','DAGGER',titan.save.inventory.player.baseStats!);titan.save.inventory.playerOffHand=titan.sub;titan.g.refreshEquipment();titan.g.party[0].totalWT=1e5;assert.equal(CTBTimelineEngine.weightMultiplier(titan.g.party[0]),1);
});
test('ultimate consumes exactly 75 SP and executes its normalized packet; dual normal recovers 22 SP',()=>{
 for(const topology of ['DUAL','TITAN','AEGIS','IAI'] as const){const {g,save,sub}=setup(topology);save.profile.authority=Synth.synthesizeTier2Authority(save.inventory.playerEquippedWeapon.weaponType,sub?.weaponType??'EMPTY',save.inventory.player.baseStats!);save.inventory.playerOffHand=sub;g.refreshEquipment();const d=structuredClone(G.generateFloorEcosystem(76,42).monsters[0]);d.hp=1e8;const s=new CombatSession(g.party,d,2,new SeededPRNG(42)),p=s.party[0];s.rng.nextFloat=()=>.5;const events:any[]=[];s.events.on('ON_DAMAGE_CALC',e=>events.push(e));s.execute(p,{kind:'ULTIMATE'});assert.equal(p.sp,25);assert.equal(events[0].hits,p.authority!.ultimate.hitCount);assert.ok(events[0].damage>0);assert.equal(events.length,1);
 if(topology==='DUAL'){p.sp=0;s.execute(p,{kind:'NORMAL'});assert.equal(p.sp,22);assert.equal(events[1].hits,2);}
 const before=structuredClone(s.snapshot());p.sp=0;const empty=structuredClone(s.snapshot());assert.throws(()=>s.execute(p,{kind:'ULTIMATE'}));assert.deepEqual(s.snapshot(),empty);
 }
});
test('bound authority passives grow by their original counter and all ten conditional effects execute',()=>{
 const {g,save}=setup(),a=save.inventory.player;
 for(const row of Rules.rules.passives){const authority=Synth.synthesizeTier2Authority('SWORD_1H','EMPTY',a.baseStats!,{[row.trigger]:2500});a.authority=authority;a.hp=Math.floor(a.maxHp*.2);a.authorityParryRemaining=30;a.damageTaken=0;a.activePostDelay=20;
  const c={skill:true,soul:true,switch:true,weak:true,break:true,telegraph:true};if(row.opcode==='CAST_DAMAGE_REDUCTION')assert.ok(Effects.mitigation(a)<1);else assert.ok(Effects.damage(a,c)>1);
  Gear.apply(a,save.inventory.playerEquippedWeapon,[],undefined,authority,{[row.trigger]:5000,OTHER:999999});assert.equal(a.authority!.passive.trigger,row.trigger);assert.equal(a.authority!.passive.bonusBps,1500);
 }
});
test('a real guard-only defeat grants nothing and retries with a new ticket without consuming body resources',()=>{
 const {g,save}=setup();g.prepareAuthorityTrial();g.purchaseAuthorityMap();const original=structuredClone(save.inventory),col=save.inventory.playerWallet.col;g.startAuthorityTrial();const ticket=save.profile.authorityTrial!.battle!.trialId;
 while(!g.combat!.finished)g.combat!.step({kind:'GUARD'});g.advance();assert.equal(save.profile.authority,undefined);assert.equal(save.profile.authorityTrial!.status,'FAILED');assert.deepEqual(save.inventory,original);
 g.startAuthorityTrial();assert.notEqual(save.profile.authorityTrial!.battle!.trialId,ticket);assert.equal(save.inventory.playerWallet.col,col);assert.equal(g.combat!.party[0].hp,g.combat!.party[0].maxHp);
});
test('six sockets and both unique signatures operate together and duplicate monsters reject without mutation',()=>{
 const {g,save}=setup('DUAL'),main=uniqueWeaponItem(1,'main'),sub=uniqueWeaponItem(2,'sub'),a=save.inventory.player;
 const souls=structuredClone(G.generateFloorEcosystem(3,42).souls.slice(0,6));main.sockets=souls.slice(0,3).map(s=>s.id);sub.sockets=souls.slice(3).map(s=>s.id);
 const authority=Synth.synthesizeTier2Authority(main.weaponType,sub.weaponType,a.baseStats!,save.profile.combatTelemetry);Gear.apply(a,main,souls,sub,authority,save.profile.combatTelemetry);assert.deepEqual(a.signatures?.sort(),['COUNTER_BREAKER','GALE_CHAIN']);assert.ok(a.soulBurst);assert.equal(a.element,souls[0].element);assert.ok(Object.keys(a.soulEffects!).length>=6);
 const before=structuredClone(a),duplicate=structuredClone(sub);duplicate.sockets[0]=main.sockets[0];assert.throws(()=>Gear.apply(a,main,souls,duplicate,authority));assert.deepEqual(a,before);
 save.profile.authority=authority;save.inventory.playerEquippedWeapon=main;save.inventory.playerOffHand=sub;save.inventory.playerWeaponArsenal=[];save.inventory.playerSoulInventory=souls;
 g.refreshEquipment();const owned=structuredClone(save.inventory);assert.throws(()=>g.socketSoul(sub.id,souls[0].id));assert.deepEqual(save.inventory,owned);
});
test('aegis extends the parry window and counters by five percent HP, while iai retains half of casting evasion',()=>{
 const {g,save,sub}=setup('AEGIS');save.profile.authority=Synth.synthesizeTier2Authority('SWORD_1H','SHIELD',save.inventory.player.baseStats!,save.profile.combatTelemetry);save.inventory.playerOffHand=sub;g.refreshEquipment();
 const d=structuredClone(G.generateFloorEcosystem(76,42).monsters[0]);d.hp=1e8;const s=new CombatSession(g.party,d,2,new SeededPRNG(42)),p=s.party[0];s.party.forEach(a=>a.hate=0);p.hate=1e9;s.rng.nextFloat=()=>.5;s.enemy.charging={...d.behaviorNodes[1],targetRule:'HATE'};s.enemy.waitCount=7;assert.equal(s.canPlayerParry,true);s.execute(p,{kind:'PARRY'});assert.equal(p.parryRemaining,8);const hp=s.enemy.hp;(s as any).enemyTurn();assert.equal(hp-s.enemy.hp,Math.floor(p.maxHp*.05));
 const iai=setup('IAI');iai.save.profile.authority=Synth.synthesizeTier2Authority('SWORD_1H','EMPTY',iai.save.inventory.player.baseStats!);iai.g.refreshEquipment();const duel=new CombatSession(iai.g.party,d,2,new SeededPRNG(42)),actor=duel.party[0];actor.activePostDelay=10;assert.ok((duel as any).evasion(actor)>0);const cast=(duel as any).evasion(actor);actor.activePostDelay=0;assert.equal(cast,(duel as any).evasion(actor)*.5);
});
test('town return preserves the awarded off-hand authority and rebuilds full healing from the complete loadout',()=>{
 const {g,save,sub}=setup('DUAL');save.profile.authority=Synth.synthesizeTier2Authority('SWORD_1H','DAGGER',save.inventory.player.baseStats!,save.profile.combatTelemetry);save.inventory.playerOffHand=sub;save.inventory.playerWeaponArsenal=[];g.refreshEquipment();const atk=g.party[0].atk;
 g.party[0].hp=1;g.party[0].sp=0;g.returnToTown();assert.equal(g.party[0].atk,atk);assert.equal(g.party[0].hp,g.party[0].maxHp);assert.equal(g.party[0].sp,g.party[0].maxSp);assert.equal(g.party[0].authority?.skillUid,g.save.profile.authority?.skillUid);assert.equal(g.save.inventory.playerOffHand?.id,sub?.id);
 const reloaded=new GameRuntime(structuredClone(g.save));assert.equal(reloaded.party[0].atk,atk);assert.equal(reloaded.party[0].authority?.skillUid,g.save.profile.authority?.skillUid);
});

test('level growth preserves the complete authority loadout and its derived gains',()=>{
 const {g,save,sub}=setup('DUAL');save.profile.currentActiveFloor=100;save.profile.authority=Synth.synthesizeTier2Authority('SWORD_1H','DAGGER',save.inventory.player.baseStats!,save.profile.combatTelemetry);save.inventory.playerOffHand=sub;save.inventory.playerWeaponArsenal=[];g.refreshEquipment();const uid=g.party[0].authority!.skillUid;save.inventory.player.experience=75999;save.run.combatSerial=1;
 const result=XP.settleVictory(save,G.generateFloorEcosystem(100,42).monsters[0]);assert.equal(result.awarded,true);assert.ok(save.inventory.player.level>760);assert.equal(save.inventory.player.authority!.skillUid,uid);const before=structuredClone(save.inventory.player);g.refreshEquipment();assert.deepEqual(save.inventory.player,before);
});

test('camp cooking keeps the authority and off-hand inside its transactional derived-stat update',()=>{
 const {g,save,sub}=setup('DUAL');save.profile.authority=Synth.synthesizeTier2Authority('SWORD_1H','DAGGER',save.inventory.player.baseStats!,save.profile.combatTelemetry);save.inventory.playerOffHand=sub;save.inventory.playerWeaponArsenal=[];g.refreshEquipment();const uid=g.party[0].authority!.skillUid;
 const node=DAG.generate(g.floor,'SPOT_02_FIELD',save.profile.masterSeed).flat().find(n=>n.type==='NODE_05_SAFE_CAMP')!;assert.ok(node);save.run.activeSpotId='SPOT_02_FIELD';save.run.currentDepth=node.depth;save.run.pendingNode=node;save.run.pendingCamp={rulesetVersion:'1.0.0',floor:g.floor,depth:node.depth,nodeId:node.id,spotId:'SPOT_02_FIELD'};
 g.cook('BASIC');assert.equal(g.party[0].authority?.skillUid,uid);const expected=structuredClone(g.party[0]);Gear.apply(expected,save.inventory.playerEquippedWeapon,save.inventory.playerSoulInventory,sub,save.profile.authority,save.profile.combatTelemetry);assert.equal(g.party[0].atk,expected.atk);
});
