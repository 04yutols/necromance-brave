import test from 'node:test';
import assert from 'node:assert/strict';
import{CardinalFloorQuestGenerator as Q}from'@necromance/cardinal-engine';
import{createGameSave,GameRuntime,CampaignQuestManager,createCloudCheckpoint,restoreCloudCheckpoint}from'../index.js';
test('new long campaigns gate bosses while old saves keep their existing access contract',()=>{
 const s=createGameSave(771,undefined,{campaign:true}),g=new GameRuntime(s);g.state.milestoneFlags=256;
 const before=structuredClone(s);assert.throws(()=>g.startBoss(),/campaign quests/);assert.deepEqual(s,before);
 const old=new GameRuntime(createGameSave(772));old.state.milestoneFlags=256;old.startBoss();assert.ok(old.combat);
 const legacy=new GameRuntime(createGameSave(7720));legacy.state.spotExplorePct[1]=100;legacy.state.counters.QUEST_NORMAL_WINS=1000;assert.throws(()=>legacy.claimQuest(legacy.quests.definitions()[0].id),/Enable the campaign/);
});
test('quest chains require reports, deliver atomically, reward once and survive cloud round trips',()=>{
 const s=createGameSave(773,undefined,{campaign:true}),g=new GameRuntime(s),defs=g.quests.definitions();
 g.state.spotExplorePct[1]=80;g.state.counters.QUEST_NORMAL_WINS=100;
 const first=defs.find(q=>q.chain==='SUPPLY'&&q.step===1)!,second=defs.find(q=>q.chain==='SUPPLY'&&q.step===2)!;
 assert.throws(()=>g.claimQuest(second.id));const before=structuredClone(s.inventory.playerWallet);g.claimQuest(first.id);assert.equal(s.inventory.playerWallet.col,before.col+first.reward.col);const after=structuredClone(s);assert.throws(()=>g.claimQuest(first.id));assert.deepEqual(s,after);
 const missing=structuredClone(s);assert.throws(()=>g.claimQuest(second.id));assert.deepEqual(s,missing);
 const cost=second.objectives.find(o=>o.kind==='DELIVERY')!;if(cost.kind!=='DELIVERY')throw new Error('Expected delivery');s.inventory.playerWallet.col=cost.col;s.inventory.playerWallet.lowOre=cost.lowOre;
 g.claimQuest(second.id);assert.equal(s.inventory.playerWallet.col,second.reward.col);assert.equal(s.inventory.playerWallet.lowOre,second.reward.lowOre);
 const copy=restoreCloudCheckpoint(createCloudCheckpoint(s));assert.deepEqual(copy.floors[0].questClaims,s.floors[0].questClaims);assert.equal(copy.profile.campaignRulesetVersion,Q.version);
});
test('quest claims reject unsupported or corrupt identities and do not require sealing the gimmick',()=>{
 const s=createGameSave(774,undefined,{campaign:true}),g=new GameRuntime(s);for(const floor of [1,5,25,100]){s.profile.currentActiveFloor=floor;const defs=g.quests.definitions();assert.ok(defs.filter(q=>q.requiredForBoss).every(q=>!q.objectives.some(o=>o.kind==='COUNTER'&&o.key.includes('M02'))));}
 s.profile.currentActiveFloor=1;s.floors[0].questClaims=['UNKNOWN'];assert.throws(()=>CampaignQuestManager.validate(s));s.floors[0].questClaims=[];s.profile.campaignRulesetVersion='future';assert.throws(()=>new GameRuntime(s));
});
test('spare weapon sales share the canonical resale rule and protect equipped or inhabited items',async()=>{
 const {CardinalEconomyRules}=await import('@necromance/cardinal-engine'),s=createGameSave(775),g=new GameRuntime(s),item={...structuredClone(s.inventory.playerEquippedWeapon),id:'SALE_SPARE'};s.inventory.playerWeaponArsenal.push(item);const expected=CardinalEconomyRules.sale(item),col=s.inventory.playerWallet.col;
 assert.equal(g.sellWeapon(item.id),expected);assert.equal(s.inventory.playerWallet.col,col+expected);assert.throws(()=>g.sellWeapon(item.id));assert.throws(()=>g.sellWeapon(s.inventory.playerEquippedWeapon.id));
 const guarded={...structuredClone(item),id:'INHABITED',sockets:['SOUL_GUARD',null,null]};s.inventory.playerWeaponArsenal.push(guarded);const before=structuredClone(s.inventory);assert.throws(()=>g.sellWeapon(guarded.id));assert.deepEqual(s.inventory,before);
});
test('campaign boss profiles stay frozen through restore and legacy combat does not acquire campaign metadata',async()=>{
 const {CardinalMonsterAndSoulGenerator:G}=await import('@necromance/cardinal-engine'),{CombatSession}=await import('../index.js'),{SeededPRNG}=await import('@necromance/cardinal-engine'),s=createGameSave(99120,undefined,{campaign:true}),party=[s.inventory.player,...s.inventory.allies.map(a=>a.actor)],boss=G.generateFloorEcosystem(25,42).monsters[7];
 const current=new CombatSession(structuredClone(party),boss,2,new SeededPRNG(42),undefined,undefined,{campaign:true});assert.equal(current.enemy.definition.campaignCombat?.kind,'CHAPTER');const saved=structuredClone(current.snapshot()),copy=CombatSession.restore(saved);assert.deepEqual(copy.snapshot(),saved);
 const corrupt=structuredClone(saved);corrupt.enemy.definition.campaignCombat!.kind='NORMAL';assert.throws(()=>CombatSession.restore(corrupt),/campaign combat checkpoint/);
 const old=new CombatSession(structuredClone(party),boss,2,new SeededPRNG(42));assert.equal(old.enemy.definition.campaignCombat,undefined);assert.equal(CombatSession.restore(old.snapshot()).enemy.definition.campaignCombat,undefined);
});
