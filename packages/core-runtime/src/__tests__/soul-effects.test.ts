import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalMonsterAndSoulGenerator as G, CardinalTownEconomyGenerator as Town, CardinalSoulRules as Rules, SeededPRNG, SoulEffects, SoulItem } from '@necromance/cardinal-engine';
import { createGameSave, GameRuntime, CombatSession, createActor, SoulEquipmentResolver as Equipment, BlacksmithAndSoulLabEngine as Forge, CTBTimelineEngine, StatusAilmentManager, AllyCombatAIEngine } from '../index.js';

function scenario(effects: SoulEffects = {}) {
  const party = (['PLAYER', 'DPS', 'TANK', 'HEAL'] as const).map(role => createActor(role, role, 10, { STR: 20, VIT: 20, AGI: 20, DEX: 20 }, 100));
  const definition = structuredClone(G.generateFloorEcosystem(1, 42).monsters[0]);
  definition.hp = 100000; definition.def = 100; definition.weakPhysical = 'NONE'; definition.resistPhysical = 'NONE'; definition.weakElement = 'NONE'; definition.maxBreak = 100000; definition.atk = 200;
  definition.behaviorNodes = [{ ...definition.behaviorNodes[0], damageMult: 1, weight: 1, targetRule: 'HATE', ailment: undefined }];
  const rng = new SeededPRNG(42); rng.nextFloat = () => 0.5;
  const session = new CombatSession(party, definition, 2, rng);
  party[0].soulEffects = effects;
  return { session, party, player: party[0], enemy: session.enemy };
}
function damage(effects: SoulEffects = {}, kind: 'NORMAL' | 'LIGHT' = 'NORMAL', setup: (s: ReturnType<typeof scenario>) => void = () => {}) {
  const s = scenario(effects); setup(s); s.player.proficiency = 100;
  s.session.execute(s.player, { kind });
  return { damage: 100000 - s.enemy.hp, ...s };
}
test('socket, rank changes, extraction and swapping rebuild Bucket A without accumulating or healing', () => {
  const save = createGameSave(31), g = new GameRuntime(save), inv = save.inventory;
  const w = inv.playerEquippedWeapon; w.sockets = [null, null, null];
  const soul = structuredClone(G.generateFloorEcosystem(9, 42).souls[7]); inv.playerSoulInventory.push(soul);
  const base = { ...inv.player.stats }, hp = inv.player.hp;
  Forge.socket(w, soul, inv.playerSoulInventory, 1); g.refreshEquipment();
  assert.equal(inv.player.soulBurst, undefined); assert.equal(inv.player.element, 'NONE');
  assert.equal(inv.player.stats.STR, Math.floor(base.STR * 1.08));
  const snapshot = structuredClone(inv.player);
  for (let i = 0; i < 20; i++) g.refreshEquipment();
  assert.deepEqual(inv.player, snapshot); assert.equal(inv.player.hp, hp);
  inv.playerWallet.soulDust = 2000; inv.playerWallet.col = 1e7;
  Forge.limitBreak(soul, inv.playerWallet); g.refreshEquipment();
  assert.equal(inv.player.soulEffects!.allStatsBps, 1000);
  Forge.extract(w, 1); g.refreshEquipment(); assert.deepEqual(inv.player.stats, base); assert.equal(inv.player.hp, hp);
  Forge.socket(w, soul, inv.playerSoulInventory, 0); g.refreshEquipment();
  assert.equal(inv.player.soulBurst!.damageMult, 3.4);
  const spare = structuredClone(Town.generateTownMarketAndRecipes(1, 0, 42).stock[1]); spare.id = 'SPARE'; spare.sockets = [null]; inv.playerWeaponArsenal.push(spare);
  assert.throws(() => Forge.socket(spare, soul, inv.playerSoulInventory, 0, [w, spare]), /Extract/);
  g.equip('SPARE'); assert.deepEqual(inv.player.stats, base); assert.equal(inv.player.soulBurst, undefined);
  g.equip(w.id); assert.equal(inv.player.soulEffects!.allStatsBps, 1000);
  assert.throws(() => Forge.socket(w, { ...soul, id: 'FAKE' }, inv.playerSoulInventory, 2));
});
test('derived stats and base growth survive save reload, level allocation and exact mid-battle continuation', async () => {
  const save = createGameSave(32), g = new GameRuntime(save), inv = save.inventory;
  const soul = structuredClone(G.generateFloorEcosystem(6, 42).souls[7]); delete soul.skeleton; delete soul.rulesetVersion;
  inv.playerSoulInventory.push(soul); Forge.socket(inv.playerEquippedWeapon, soul, inv.playerSoulInventory, 0); g.refreshEquipment();
  assert.equal(inv.player.stats.AGI, 23); assert.equal(inv.player.baseStats!.AGI, 8);
  save.profile.unallocatedStatPoints = 1; g.allocateStat('AGI');
  assert.equal(save.profile.playerBaseStats.AGI, 9); assert.equal(inv.player.stats.AGI, 24);
  const restored = new GameRuntime(structuredClone(save));
  assert.equal(restored.party[0].stats.AGI, 24); assert.equal(restored.party[0].baseStats!.AGI, 9);
  const definition = G.generateFloorEcosystem(1, 42).monsters[0];
  const session = new CombatSession(restored.party, definition, 2, new SeededPRNG(123));
  session.step({ kind: 'SOUL' }); const snapshot = structuredClone(session.snapshot());
  const other = CombatSession.restore(snapshot); assert.deepEqual(session.run(), other.run());
  assert.deepEqual(session.party, other.party);
  const locked = new GameRuntime(structuredClone(save)); locked.combat = CombatSession.restore(snapshot);
  assert.throws(() => locked.refreshEquipment(), /combat/);
});
test('damage passives affect only their declared contexts and HP drain uses actual damage', () => {
  const normal = damage().damage;
  assert.ok(damage({ defIgnoreBps: 5000 }).damage > normal);
  assert.equal(damage({ skillDamageBps: 5000 }).damage, normal);
  assert.ok(damage({ skillDamageBps: 5000 }, 'LIGHT').damage > damage({}, 'LIGHT').damage);
  assert.equal(damage({ switchDamageBps: 5000 }).damage, normal);
  assert.equal(damage({ fireOrStrikeDamageBps: 5000 }).damage, normal);
  assert.ok(damage({ fireOrStrikeDamageBps: 5000 }, 'NORMAL', s => { s.player.physicalAttr = 'STRIKE'; }).damage > normal);
  assert.equal(damage({ afflictedDamageBps: 5000 }).damage, normal);
  assert.ok(damage({ afflictedDamageBps: 5000 }, 'NORMAL', s => { s.enemy.ailments.AIL_01_POISON = { stacks: 1, remaining: 3, sourceAtk: 1, tickProgress: 0 }; }).damage > normal);
  assert.ok(damage({ elementDamageBps: 5000 }, 'NORMAL', s => { s.player.element = 'FIRE'; }).damage > damage({}, 'NORMAL', s => { s.player.element = 'FIRE'; }).damage);
  const leech = scenario({ lifeStealBps: 3000 }); leech.enemy.hp = 1; leech.player.hp = 100;
  leech.session.execute(leech.player, { kind: 'NORMAL' }); assert.equal(leech.player.hp, 100);
  const critical = damage({ critRateBps: 5000, critDamageBps: 5000 }); assert.ok(critical.damage > normal);
  assert.ok(damage({ breakDamageBps: 5000 }).enemy.breakGauge > damage().enemy.breakGauge);
  const shatter = (s: ReturnType<typeof scenario>) => { s.player.physicalAttr = 'STRIKE'; s.enemy.ailments.AIL_05_FREEZE = { stacks: 1, remaining: 20, sourceAtk: 1, tickProgress: 0 }; };
  assert.ok(damage({ shatterDamageBps: 5000 }, 'NORMAL', shatter).damage > damage({}, 'NORMAL', shatter).damage);
});
test('status chance, resistance, delay reduction and sword SP saving consume the resolved effects', () => {
  const plain = scenario(), boosted = scenario({ ailmentChanceBps: 6000 });
  assert.equal(plain.session.status.tryInflictAilment(plain.player, plain.enemy, 'AIL_01_POISON', 0.1), false);
  assert.equal(boosted.session.status.tryInflictAilment(boosted.player, boosted.enemy, 'AIL_01_POISON', 0.1), true);
  boosted.enemy.soulEffects = { ailmentResistBps: 8000 };
  assert.equal(boosted.session.status.tryInflictAilment(boosted.player, boosted.enemy, 'AIL_03_BLEED', 0.1), false);
  assert.ok(CTBTimelineEngine.actionWait({ ...plain.player, soulEffects: { postDelayReductionBps: 5000 } }, 10, 40).postDelay < CTBTimelineEngine.actionWait(plain.player, 10, 40).postDelay);
  const a = damage({}, 'LIGHT'), b = damage({ skillSpReductionBps: 5000 }, 'LIGHT'); assert.ok(b.player.sp > a.player.sp);
  const bleed = damage({ bleedChanceBps: 6000 }); assert.ok(bleed.enemy.ailments.AIL_03_BLEED);
});
test('turn regeneration never revives, and defensive passives reduce active guard and cast damage', () => {
  const s = scenario({ turnHpRegenBps: 1000, turnSpRegen: 3 }); s.player.hp = 100; s.player.sp = 0;
  s.session.step({ kind: 'GUARD' }); assert.equal(s.player.hp, 196); assert.equal(s.player.sp, 3);
  const poisoned = scenario({ turnHpRegenBps: 1000 }); poisoned.player.hp = 1;
  poisoned.player.ailments.AIL_01_POISON = { stacks: 1, remaining: 3, sourceAtk: 1, tickProgress: 0 };
  poisoned.session.step({ kind: 'GUARD' }); assert.equal(poisoned.player.hp, 0);
  const suffered = (effects: SoulEffects, mode: 'guard' | 'cast') => {
    const s = scenario(effects); s.party.forEach(a => a.waitCount = 100); s.enemy.waitCount = 0;
    s.party.forEach(a => a.hate = 0); s.player.hate = 1e6;
    if (mode === 'guard') s.player.guardRemaining = 15; else s.player.activePostDelay = 15;
    s.session.step(); return s.player.damageTaken;
  };
  assert.ok(suffered({ guardReductionBps: 2000 }, 'guard') < suffered({}, 'guard'));
  assert.ok(suffered({ castReductionBps: 2000 }, 'cast') < suffered({}, 'cast'));
});
test('all ten boss bursts use their authored opcodes and guaranteed effects respect a landed hit', () => {
  for (let floor = 1; floor <= 10; floor++) {
    const s = scenario(), soul = G.generateFloorEcosystem(floor, 42).souls[7];
    s.player.soulBurst = Rules.resolve(soul).burst; s.player.hp = 100;
    s.session.execute(s.player, { kind: 'SOUL' });
    assert.equal(s.player.sp, 60); assert.ok(s.enemy.hp < s.enemy.maxHp);
    if (floor === 3) assert.ok(s.enemy.ailments.AIL_01_POISON);
    if (floor === 6) assert.equal(s.enemy.waitCount, 6);
    if (floor === 7) assert.ok(s.enemy.ailments.AIL_02_BURN);
    if (floor === 8) assert.ok(s.player.hp > 100);
    if (floor === 9) assert.ok(s.enemy.ailments.AIL_05_FREEZE);
  }
  const miss = scenario(); miss.session.rng.nextFloat = () => 0.99; miss.player.stats.DEX = 0;
  miss.player.soulBurst = Rules.resolve(G.generateFloorEcosystem(9, 42).souls[7]).burst;
  miss.session.execute(miss.player, { kind: 'SOUL' }); assert.equal(miss.enemy.ailments.AIL_05_FREEZE, undefined);
});
test('switch, third chain, parry and evasion passives execute through real combat actions', () => {
  const switchHit = (effects: SoulEffects, third: boolean) => {
    const s = scenario(); s.party[1].soulEffects = effects; s.player.activePostDelay = 25;
    if (third) { s.session.formation.chain = 2; s.session.formation.chainRemaining = 15; }
    assert.equal(s.session.switch(s.player), true);
    return s.enemy.maxHp - s.enemy.hp;
  };
  assert.ok(switchHit({ switchDamageBps: 5000 }, false) > switchHit({}, false));
  assert.equal(switchHit({ tripleSwitchDamageBps: 5000 }, false), switchHit({}, false));
  assert.ok(switchHit({ tripleSwitchDamageBps: 5000 }, true) > switchHit({}, true));
  const s = scenario({ parryBreakFlat: 20 });
  s.party.forEach(a => { a.waitCount = 100; a.hate = 0; }); s.player.hate = 1e6;
  s.enemy.charging = s.enemy.definition.behaviorNodes[0]; s.enemy.waitCount = 1; s.player.parryRemaining = 6;
  s.session.step(); assert.equal(s.session.parries, 1); assert.equal(s.enemy.breakGauge, 65);
  const evade = (effects: SoulEffects) => {
    const s = scenario(effects); s.session.rng.nextFloat = () => 0.3;
    s.party.forEach(a => { a.waitCount = 100; a.hate = 0; }); s.player.hate = 1e6; s.enemy.waitCount = 0;
    s.session.step(); return s.player.damageTaken;
  };
  assert.ok(evade({}) > 0); assert.equal(evade({ evadeBps: 3500 }), 0);
  const ai = scenario(); ai.player.soulBurst = Rules.resolve(G.generateFloorEcosystem(1, 42).souls[7]).burst; ai.enemy.breakRemaining = 20;
  assert.equal(AllyCombatAIEngine.decideTurnAction(ai.player, ai.party, ai.enemy, 'FOCUS_ASSAULT').kind, 'SOUL');
});
