import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalTelemetrySynthesizer as Synth, TELEMETRY_TRIGGERS, CardinalMonsterAndSoulGenerator as G, SeededPRNG } from '@necromance/cardinal-engine';
import { TelemetryEffectResolver as T1, CombatSession, createActor, createGameSave, GameRuntime } from '../index.js';
function actor(){const p=createActor('PLAYER','PLAYER',10,{STR:20,AGI:20,VIT:20,DEX:20},100);p.proficiency=1000;return p;}
function session(p=actor()){
 const party=[p,...(['DPS','TANK','HEAL'] as const).map(r=>createActor(r,r,10,{STR:20,AGI:20,VIT:20,DEX:20},100))];
 const d=structuredClone(G.generateFloorEcosystem(1,42).monsters[0]);Object.assign(d,{hp:1000000,maxBreak:1000000,weakPhysical:'NONE',weakElement:'NONE'});
 return new CombatSession(party,d,2,new SeededPRNG(42));
}
test('all 120 generated Tier 1 definitions activate their opcode under the declared conditions',()=>{
 for(const trigger of TELEMETRY_TRIGGERS)for(const stat of ['STR','AGI','DEX','VIT'] as const)for(const rank of [1,2,3] as const){
  const p=actor(),skill=Synth.synthesizeTier1(trigger,stat,rank);T1.freeze(p,[skill]);p.hp=Math.floor(p.maxHp*.2);p.activePostDelay=20;p.tier1Front=true;
  const context={hook:skill.triggerHook,weak:true,skill:true,soul:true,front:true},hp=p.hp;T1.trigger(p,skill.triggerHook,context);const effects=T1.effects(p,context);
  switch(skill.opcodeType){case'OP_TURN_HEAL':assert.ok(p.hp>hp);break;case'OP_DMG_MITIGATE':assert.ok(effects.mitigationMultiplier<1);break;case'OP_BUFF_ATK_PCT':assert.ok(effects.atkMultiplier>1);break;case'OP_REDUCE_WAIT':assert.ok(effects.waitMultiplier<1);break;case'OP_BREAK_AMP':assert.ok(effects.breakMultiplier>1);break;case'OP_SP_SAVER':assert.equal(effects.spSaving,skill.effectValue);break;default:assert.fail(skill.opcodeType);}
 }
});
test('crisis, weak hit, flawless, recovery and event windows do not leak outside their conditions',()=>{
 const cases=[['CRISIS_EDGE',{hp:1},{}],['WEAK_HUNTER',{}, {weak:true}],['FLAWLESS_WIN',{},{}],['FRONT_TANK',{activePostDelay:20,tier1Front:true},{}]] as const;
 for(const [trigger,state,context]of cases){const p=actor();T1.freeze(p,[Synth.synthesizeTier1(trigger,'STR',1)]);Object.assign(p,state);assert.ok(T1.effects(p,context).atkMultiplier>1);p.hp=p.maxHp;p.damageTaken=1;p.activePostDelay=0;assert.equal(T1.effects(p).atkMultiplier,1,trigger);}
 const p=actor();T1.freeze(p,[Synth.synthesizeTier1('CLUTCH_HP10','STR',1)]);assert.equal(T1.effects(p).atkMultiplier,1);p.hp=Math.floor(p.maxHp*.5);assert.ok(T1.effects(p).atkMultiplier>1);
 T1.freeze(p,[Synth.synthesizeTier1('PARRY_MASTER','STR',1)]);assert.equal(T1.effects(p).atkMultiplier,1);T1.trigger(p,'ON_PARRY_SUCCESS');assert.ok(T1.effects(p).atkMultiplier>1);T1.elapse(p,29);assert.ok(T1.effects(p).atkMultiplier>1);T1.elapse(p,1);assert.equal(T1.effects(p).atkMultiplier,1);
});
test('SP saving, break amplification and mitigation change real battle calculations without rank stacking',()=>{
 const amount=(trigger:typeof TELEMETRY_TRIGGERS[number],stat:'DEX'|'VIT',rank:1|3)=>{
  const p=actor(),s=session(p);T1.freeze(p,[Synth.synthesizeTier1(trigger,stat,1),Synth.synthesizeTier1(trigger,stat,rank)]);s.rng.nextFloat=()=>.5;p.activePostDelay=20;p.tier1Front=true;
  const cost=s.skillCost(p,'SK_SW1_01');s.execute(p,{kind:'SKILL',skillId:'SK_SW1_01'});return{cost,gauge:s.enemy.breakGauge,p,s};
 };
 assert.equal(amount('SKILL_SEEKER','DEX',1).cost-amount('SKILL_SEEKER','DEX',3).cost,1);
 assert.ok(amount('BREAK_CRUSHER','DEX',3).gauge>amount('BREAK_CRUSHER','DEX',1).gauge);
 const take=(rank:1|3)=>{const {p,s}=amount('FRONT_TANK','VIT',rank);p.activePostDelay=20;p.hate=1e9;s.enemy.waitCount=0;s.party.forEach(a=>a.waitCount=100);s.step();return p.damageTaken;};assert.ok(take(3)<take(1));
});
test('additional documented opcodes execute and frozen effects ignore event bus replays and later acquisitions',()=>{
 const p=actor(),base=Synth.synthesizeTier1('BREAK_CRUSHER','STR',1);
 T1.freeze(p,[{...base,opcodeType:'OP_PASSIVE_ATK',effectValue:.1},{...base,skillUid:'T1_C03_AGI_R2',rank:2,opcodeType:'OP_REDUCE_POST',effectValue:2},{...base,skillUid:'T1_C03_DEX_R3',rank:3,opcodeType:'OP_CRIT_UP',effectValue:.02}]);
 const effects=T1.effects(p);assert.equal(effects.atkMultiplier,1.1);assert.equal(effects.postReduction,2);assert.equal(effects.critBonus,.02);
 const save=createGameSave(380),g=new GameRuntime(save);save.profile.synthesizedTier1Skills=[Synth.synthesizeTier1('PARRY_MASTER','VIT',1)];(g as any).encounter(g.ecosystem.monsters[0]);const before=structuredClone(g.party[0]);g.events.emit('ON_PARRY_SUCCESS',{actorId:'PLAYER',enemyId:'TEST_ENEMY'});assert.deepEqual(g.party[0],before);
 const frozen=structuredClone(g.combat!.snapshot());save.profile.synthesizedTier1Skills.push(Synth.synthesizeTier1('CLUTCH_HP10','STR',1));assert.deepEqual(g.combat!.snapshot(),frozen);
 const a=CombatSession.restore(frozen),b=CombatSession.restore(frozen);assert.deepEqual(a.run(),b.run());assert.deepEqual(a.party,b.party);
});
