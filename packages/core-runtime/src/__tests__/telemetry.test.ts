import test from 'node:test';import assert from 'node:assert/strict';
import{CardinalMonsterAndSoulGenerator as G,CardinalTelemetrySynthesizer as T,CardinalEconomyRules as E,CardinalTelemetryRules as R,SeededPRNG}from'@necromance/cardinal-engine';
import{createGameSave,GameRuntime,CombatSession,TelemetryRuntime as Telemetry,GlobalEventBus,AuthorityTrialManager as Trial}from'../index.js';
function battle(floor=1){const save=createGameSave(808);save.profile.currentActiveFloor=floor;save.run.activeSpotId='SPOT_02_FIELD';save.run.combatSerial=1;const g=new GameRuntime(save);g.combat=new CombatSession(g.party,G.generateFloorEcosystem(floor,42).monsters[0],0,g.random,g.events,undefined,{rank5SoulCount:1});return g;}
function eligible(){const save=createGameSave(809);save.profile.currentActiveFloor=75;save.profile.playerLevel=save.inventory.player.level=750;save.profile.playerBaseStats={STR:700,VIT:700,AGI:900,DEX:700};save.inventory.player.baseStats={...save.profile.playerBaseStats};save.profile.proficiencyMap=Object.fromEntries(Object.keys(save.profile.proficiencyMap).map(w=>[w,1000]));save.profile.synthesizedTier1Skills=['CLUTCH_HP10','PARRY_MASTER','SWITCH_CHAIN','BREAK_CRUSHER','SKILL_SEEKER','CRISIS_EDGE'].map(t=>T.synthesizeTier1(t as any,'STR',1));save.profile.flawlessLateWins=30;save.inventory.playerWallet.col=1e9;const g=new GameRuntime(save);g.refreshEquipment();return save;}
test('actual casts, double weak hits, soul bursts and final-five-count attacks credit the player rather than allies or packets',()=>{
 const g=battle(),s=g.combat!,p=g.party[0];s.rng.nextFloat=()=>0;p.proficiency=1000;p.sp=100;p.atk=1;s.enemy.hp=s.enemy.maxHp=1e8;p.physicalAttr=s.enemy.definition.weakPhysical.split('|')[0];p.element=s.enemy.definition.weakElement;s.enemy.charging=s.enemy.definition.behaviorNodes[1];s.enemy.waitCount=5;
 s.execute(p,{kind:'LIGHT'});assert.equal(s.telemetry.counts.SKILL_SEEKER,1);assert.equal(s.telemetry.counts.CRISIS_EDGE,1);assert.equal(s.telemetry.counts.WEAK_HUNTER,1);
 const counts=structuredClone(s.telemetry.counts);s.execute(g.party[1],{kind:'LIGHT'});assert.deepEqual(s.telemetry.counts,counts);
 p.sp=0;s.execute(p,{kind:'HEAVY'});assert.equal(s.telemetry.counts.SKILL_SEEKER,1);
 p.soulBurst={spCost:40,damageMult:1,element:'FIRE'};p.sp=100;s.execute(p,{kind:'SOUL'});assert.equal(s.telemetry.counts.SOUL_RESONANCE,1);
});
test('actual break attribution and parry counters exclude allies, blocked BREAK and a parry stance without success',()=>{
 const g=battle(),s=g.combat!,p=g.party[0];s.addBreak(999,false,g.party[1]);assert.equal(s.telemetry.counts.BREAK_CRUSHER,undefined);s.enemy.breakRemaining=0;s.enemy.breakRecoveryRemaining=0;s.enemy.breakGauge=0;s.addBreak(999,false,p);assert.equal(s.telemetry.counts.BREAK_CRUSHER,1);s.addBreak(999,true,p);assert.equal(s.telemetry.counts.BREAK_CRUSHER,1);
 s.enemy.breakRemaining=0;s.enemy.breakRecoveryRemaining=0;s.enemy.charging={...s.enemy.definition.behaviorNodes[1],targetRule:'ALL'};s.enemy.waitCount=5;s.execute(p,{kind:'PARRY'});assert.equal(s.telemetry.counts.PARRY_MASTER,undefined);(s as any).enemyTurn();assert.equal(s.telemetry.counts.PARRY_MASTER,1);assert.equal(s.telemetry.counts.CRISIS_EDGE,1);
});
test('front single-target damage counts once for a multi-hit attack and excludes AOE and indirect loss',()=>{
 const g=battle(),s=g.combat!,p=g.party[0];s.enemy.atk=1;s.rng.nextFloat=()=>.99;s.rng.nextInt=(a:number)=>a;const n={...s.enemy.definition.behaviorNodes[0],targetRule:'SNIPE_DELAY' as const,execution:{hitCount:4,targetRule:'HATE' as const,ailments:[],defIgnoreBps:0,defDownBps:0,defDownCounts:0}};p.activePostDelay=30;s.enemy.charging=n;(s as any).enemyTurn();assert.equal(s.telemetry.counts.FRONT_TANK,1);
 s.enemy.charging={...n,targetRule:'ALL'};(s as any).enemyTurn();s.status.damage(p,1);assert.equal(s.telemetry.counts.FRONT_TANK,1);
});
test('a complete three-stage chain credits participation and completion once, while partial ally-only chains do not',()=>{
 const g=battle(),s=g.combat!,p=g.party[0];s.rng.nextFloat=()=>.99;s.enemy.hp=s.enemy.maxHp=1e8;s.formation.slots=['PLAYER','TANK','DPS','HEAL'];
 for(let stage=0;stage<3;stage++){const front=s.party.find(a=>s.formation.isFront(a)&&a.id==='PLAYER')??s.party.find(a=>s.formation.isFront(a))!;front.activePostDelay=20;front.waitCount=20;s.party.forEach(a=>a.sp=100);assert.ok(s.switch(front));}
 assert.equal(s.telemetry.tripleChains,1);assert.ok(s.telemetry.counts.SWITCH_CHAIN>0);const count=s.telemetry.counts.SWITCH_CHAIN;assert.equal(s.switch(p),false);assert.equal(s.telemetry.counts.SWITCH_CHAIN,count);
});
test('mid-battle sync, save restore and event replay cannot add the same action or rank twice',async()=>{
 const g=battle();g.save.profile.combatTelemetry.PARRY_MASTER=499;g.combat!.telemetry.counts.PARRY_MASTER=1;await g.persist();assert.equal(g.save.profile.combatTelemetry.PARRY_MASTER,500);assert.equal(g.save.profile.synthesizedTier1Skills.length,1);
 const restored=new GameRuntime(structuredClone(g.save));await restored.persist();restored.events.emit('ON_PARRY_SUCCESS',{actorId:'PLAYER',enemyId:'TEST_ENEMY'});await restored.persist();assert.equal(restored.save.profile.combatTelemetry.PARRY_MASTER,500);assert.equal(restored.save.profile.synthesizedTier1Skills.length,1);
 restored.combat!.enemy.hp=0;const settledCounts=structuredClone(restored.combat!.telemetry.counts);restored.combat!.execute(restored.party[0],{kind:'LIGHT'});assert.equal(restored.combat!.switch(restored.party[0]),false);assert.deepEqual(restored.combat!.telemetry.counts,settledCounts);restored.advance();const counts=structuredClone(restored.save.profile.combatTelemetry);restored.events.emit('ON_ENEMY_DEFEATED',{won:true,floor:1,enemyId:'TEST_ENEMY',rank:'NORMAL'});restored.advance();assert.deepEqual(restored.save.profile.combatTelemetry,counts);
});
test('winning counters, environmental loss and the late-game qualification receipt settle once',()=>{
 const g=battle(70),s=g.combat!;s.enemy.definition.rank='ELITE';s.telemetry.parries=3;s.telemetry.tripleChains=1;s.enemy.hp=0;Telemetry.syncCombat(g.save,s);assert.equal(g.save.profile.combatTelemetry.FLAWLESS_WIN,1);assert.equal(g.save.profile.flawlessLateWins,1);Telemetry.syncCombat(g.save,s);assert.equal(g.save.profile.flawlessLateWins,1);
 const hurt=battle(70);hurt.combat!.enemy.definition.rank='ELITE';hurt.combat!.telemetry.parries=3;hurt.combat!.telemetry.tripleChains=1;hurt.combat!.status.damage(hurt.party[0],1);hurt.combat!.enemy.hp=0;Telemetry.syncCombat(hurt.save,hurt.combat!);assert.equal(hurt.save.profile.flawlessLateWins,undefined);assert.equal(hurt.save.profile.combatTelemetry.FLAWLESS_WIN,undefined);
 for (const [floor,rank,kind,parries,triples] of [[69,'ELITE',undefined,3,1],[70,'FLOOR_BOSS',undefined,3,1],[70,'ELITE','TRAP_MIMIC',3,1],[70,'SUB_BOSS',undefined,2,1],[70,'SUB_BOSS',undefined,3,0]] as const) { const rejected=battle(floor); rejected.combat!.enemy.definition.rank=rank; rejected.combat!.enemy.definition.encounterKind=kind; rejected.combat!.telemetry.parries=parries; rejected.combat!.telemetry.tripleChains=triples; rejected.combat!.enemy.hp=0;Telemetry.syncCombat(rejected.save,rejected.combat!);assert.equal(rejected.save.profile.flawlessLateWins,undefined); }
 const low=battle();low.party[0].hp=1;low.party[0].damageTaken=1;low.combat!.enemy.hp=0;Telemetry.syncCombat(low.save,low.combat!);assert.equal(low.save.profile.combatTelemetry.CLUTCH_HP10,1);
});
test('rank slots freeze after stat reassignment, duplicate legacy opcodes do not stack and invalid cursors reject atomically',()=>{
 const save=createGameSave(810);Telemetry.record(save,'PARRY_MASTER',500);save.inventory.player.baseStats={STR:0,AGI:0,DEX:0,VIT:1000};Telemetry.record(save,'PARRY_MASTER',0);assert.equal(save.profile.synthesizedTier1Skills.length,1);
 const rank1=T.synthesizeTier1('PARRY_MASTER','VIT',1),rank2=T.synthesizeTier1('PARRY_MASTER','VIT',2);assert.deepEqual(Telemetry.activeSkills([rank1,rank2]),[rank2]);
 const str1=T.synthesizeTier1('PARRY_MASTER','STR',1),str2=T.synthesizeTier1('PARRY_MASTER','STR',2);save.profile.synthesizedTier1Skills=[str1,str2];save.inventory.player.buffs=[{groupId:str1.skillUid,skillUid:str1.skillUid,bucket:'C',stat:'ATK',potency:.01,remaining:30,stackable:false}];Telemetry.trigger(save,'ON_PARRY_SUCCESS',save.inventory.player);assert.equal(save.inventory.player.buffs.length,1);assert.equal(save.inventory.player.buffs[0].potency,.015);
 const g=battle();g.combat!.telemetry.counts.SKILL_SEEKER=1;Telemetry.syncCombat(g.save,g.combat!);g.combat!.telemetry.counts.SKILL_SEEKER=0;const before=structuredClone(g.save);assert.throws(()=>Telemetry.syncCombat(g.save,g.combat!));assert.deepEqual(g.save,before);
 g.save.run.telemetryCursor!.rulesetVersion='future';assert.throws(()=>new GameRuntime(g.save));
});
test('restore does not re-emit combat start, legacy snapshots gain no invented actions and trial copies grant no normal telemetry',()=>{
 const g=battle(),events=new GlobalEventBus();let starts=0;events.on('ON_COMBAT_START',()=>starts++);const snapshot=structuredClone(g.combat!.snapshot());delete(snapshot as any).telemetry;delete(snapshot as any).telemetryContext;const s=CombatSession.restore(snapshot,events);assert.equal(starts,0);assert.deepEqual(s.telemetry.counts,{});
 const learned=battle();learned.save.profile.synthesizedTier1Skills.push(T.synthesizeTier1('CLUTCH_HP10','VIT',1));learned.party[0].hp=1;learned.party[0].waitCount=0;learned.party[0].ailments.AIL_01_POISON={stacks:1,remaining:3,sourceAtk:1,tickProgress:0};learned.combat!.step();assert.equal(learned.party[0].hp,0);
 const trial=new CombatSession(g.party,G.generateFloorEcosystem(1,42).monsters[0],0,g.random,undefined,undefined,{trial:true,rank5SoulCount:1});trial.addBreak(999,false,g.party[0]);trial.enemy.hp=0;Telemetry.syncCombat(g.save,trial);assert.deepEqual(g.save.profile.combatTelemetry,{});
});
test('trial preparation is only a candidate; fee shortage, stale build and duplicate tickets preserve resources',()=>{
 const save=eligible(),before=structuredClone(save.inventory);Trial.prepare(save,'EMPTY');assert.equal(save.profile.authority,undefined);assert.deepEqual(save.inventory,before);save.inventory.playerWallet.col=0;const frozen=structuredClone(save);assert.throws(()=>Trial.purchaseMap(save));assert.deepEqual(save,frozen);
 save.inventory.playerWallet.col=1e9;Trial.purchaseMap(save);assert.equal(save.inventory.playerWallet.col,1e9-E.col(75,R.rules.trialIntelColMultiplier));const paid=structuredClone(save);assert.throws(()=>Trial.purchaseMap(save));assert.deepEqual(save,paid);
 save.inventory.player.baseStats!.AGI++;assert.throws(()=>Trial.begin(save));assert.equal(save.profile.authority,undefined);
});
test('trial copies checkpoint without healing on reload; failed retries have new IDs and award exactly once from a solo win',()=>{
 const save=eligible();Trial.prepare(save,'EMPTY');Trial.purchaseMap(save);save.inventory.player.hp=1;const original=structuredClone(save.inventory.player);let b=Trial.begin(save);assert.equal(b.party.length,1);assert.equal(b.party[0].hp,b.party[0].maxHp);assert.deepEqual(save.inventory.player,original);assert.throws(()=>Trial.settle(save));
 const altered=structuredClone(b);altered.mirror.atk++;assert.throws(()=>Trial.checkpoint(save,altered));
 b.party[0].hp=1;Trial.checkpoint(save,b);const restored=structuredClone(save);assert.equal(Trial.begin(restored).party[0].hp,1);b.party[0].hp=0;Trial.checkpoint(restored,b);assert.equal(Trial.settle(restored),false);const paid=restored.inventory.playerWallet.col;const next=Trial.begin(restored);assert.notEqual(next.trialId,b.trialId);assert.equal(restored.inventory.playerWallet.col,paid);assert.throws(()=>Trial.checkpoint(restored,b));
 const invalid=structuredClone(next);invalid.party.push(structuredClone(invalid.party[0]));assert.throws(()=>Trial.checkpoint(restored,invalid));next.mirror.hp=0;Trial.checkpoint(restored,next);assert.equal(Trial.settle(restored),true);const awarded=structuredClone(restored.profile.authority);assert.equal(Trial.settle(restored),false);assert.deepEqual(restored.profile.authority,awarded);assert.throws(()=>Trial.prepare(restored,'EMPTY'));
});

test('replaying an already-settled finished snapshot cannot grant loot, XP or telemetry again',async()=>{
 const g=battle();g.combat!.enemy.hp=0;await g.persist();const snapshot=structuredClone(g.combat!.snapshot());g.advance();
 const before=structuredClone({profile:g.save.profile,inventory:g.save.inventory});g.combat=CombatSession.restore(snapshot);g.advance();assert.deepEqual({profile:g.save.profile,inventory:g.save.inventory},before);
});
