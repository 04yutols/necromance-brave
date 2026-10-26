import test from 'node:test';
import assert from 'node:assert/strict';
import { SeededPRNG, CardinalMonsterAndSoulGenerator, CardinalTownEconomyGenerator, CardinalFloorScaler } from '@necromance/cardinal-engine';
import { createActor, createEnemy, CTBTimelineEngine, StatusAilmentManager, PartyFormationManager, BossBattleCompiler, BuffStackingResolver, CombatDamageAndBuffResolver, createGameSave, BlacksmithAndSoulLabEngine as Forge, DropRateManager, CardinalLootResolver, AllyTownBatchProcessor, FloorProgressionAndReconManager, GameSaveStore, MemorySaveAdapter, CombatSession } from '../index.js';
function setup() { const party = (['PLAYER', 'DPS', 'TANK', 'HEAL'] as const).map(role => createActor(role, role, 10, { STR: 20, VIT: 20, AGI: 20, DEX: 20 }, 100)); const boss = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 42).monsters[7]; return { party, boss, enemy: createEnemy(boss) }; }
test('CTB separates recovery, clamps time, parry window costs 10 and recovers 35', () => {
  const { party } = setup(); const p = party[0], t = new CTBTimelineEngine(party);
  t.schedule(p, 14, 28); assert.ok(p.activePostDelay > 0 && p.waitCount > p.activePostDelay);
  assert.equal(t.beginParry(p, 6), false); p.sp = 50;
  assert.equal(t.beginParry(p, 5), true); assert.equal(p.sp, 40);
  assert.equal(t.resolveParry(p, 'enemy'), true); assert.equal(p.sp, 75); assert.equal(p.activePostDelay, 0); assert.equal(t.resolveParry(p, 'enemy'), false);
});
test('all three chain stages swap unique formation slots, cancel delay and force BREAK', () => {
  const { party, enemy } = setup(); const f = new PartyFormationManager(party), rng = new SeededPRNG(10);
  party[0].activePostDelay = 30; party[0].waitCount = 40;
  const first = f.switch(party[0], party[1], enemy, rng)!; assert.equal(first.damageMult, 1.35); assert.equal(party[0].activePostDelay, 0); assert.equal(party[0].waitCount, 10);
  const second = f.switch(party[1], party[3], enemy, rng)!; assert.equal(second.damageMult, 1.65); assert.equal(enemy.waitCount, 4);
  const third = f.switch(party[3], party[0], enemy, rng)!; assert.equal(third.forceBreak, true); assert.equal(f.switchCooldown, 30); assert.equal(new Set(f.slots).size, 4);
});
test('bleed bursts at 5, shatter consumes freeze, boss resistance caps and decays', () => {
  const { party, enemy } = setup(); const s = new StatusAilmentManager(new SeededPRNG(2));
  for (let i = 0; i < 5; i++) assert.ok(s.tryInflictAilment(party[0], enemy, 'AIL_03_BLEED', 100));
  assert.equal(enemy.ailments.AIL_03_BLEED, undefined); assert.equal(enemy.hp, enemy.maxHp - Math.floor(party[0].atk * 2.5));
  assert.ok(s.tryInflictAilment(party[0], enemy, 'AIL_05_FREEZE', 100)); assert.equal(enemy.waitCount, 10);
  assert.deepEqual(s.shatter(enemy, 'STRIKE', 'NONE'), { damageMultiplier: 1.5, extraBreak: 40 });
  assert.equal(enemy.ailments.AIL_05_FREEZE, undefined); assert.equal(enemy.resistance.AIL_03_BLEED?.bonus, 0.75);
  s.elapse(enemy, 60); assert.equal(enemy.resistance.AIL_03_BLEED, undefined);
});
test('four buckets cap active boosts and unique IDs do not stack; weaker groups extend duration', () => {
  const { party } = setup(), a = party[0];
  const buff = { groupId: 'ATK', skillUid: 'A', potency: 0.25, remaining: 10, bucket: 'B' as const, stat: 'ATK' as const, stackable: false };
  BuffStackingResolver.apply(a, buff); BuffStackingResolver.apply(a, { ...buff, skillUid: 'B', potency: 0.15, remaining: 20 });
  assert.equal(a.buffs[0].potency, 0.25); assert.equal(a.buffs[0].remaining, 20);
  const u = { ...buff, bucket: 'C' as const, skillUid: 'UNIQUE', potency: 0.01 };
  BuffStackingResolver.apply(a, u); BuffStackingResolver.apply(a, u); assert.equal(a.buffs.filter(b => b.bucket === 'C').length, 1);
  assert.equal(CombatDamageAndBuffResolver.resolveFourBucketStat(100, 0, 0, 9, 0, [], 1), 180);
  assert.equal(CombatDamageAndBuffResolver.resolveFourBucketStat(100, 0, 0, 0, 9, [], 1), 50);
});
test('boss seal purges tagged nodes, normalizes weights, and leaves the master immutable', () => {
  const { boss } = setup(), compiled = BossBattleCompiler.compile(boss, 2);
  assert.equal(compiled.environmentalAura, undefined); assert.ok(boss.environmentalAura);
  assert.ok(compiled.behaviorNodes.every(n => !n.sealMilestone)); assert.ok(Math.abs(compiled.behaviorNodes.reduce((s, n) => s + n.weight, 0) - 100) < 1e-9);
});
test('drop gates, delayed key unlock and player-only pity', () => {
  const save = createGameSave(1), state = save.floors[0];
  DropRateManager.onMilestoneCleared(state, 3); assert.equal(state.cachedBaseUniqueRate, 0);
  DropRateManager.onMilestoneCleared(state, 0); assert.equal(state.cachedBaseUniqueRate, 2000);
  for (let i = 0; i < 10; i++) DropRateManager.onMilestoneCleared(state, i);
  assert.equal(state.cachedBaseUniqueRate, 10000); assert.equal(state.isPityActive, true);
  state.uniquePityPoints = 19999;
  assert.deepEqual(CardinalLootResolver.resolveEnemyDrop(state, 'FLOOR_BOSS', new SeededPRNG(3)), [false, false, false, false]); assert.equal(state.uniquePityPoints, 19999);
  const won = CardinalLootResolver.resolveEnemyDrop(state, 'SUB_BOSS', new SeededPRNG(3)); assert.equal(won[0], true); assert.equal(state.uniquePityPoints, 0);
});
test('forge costs, failure preserves weapon; soul protection and resource transactions', () => {
  const save = createGameSave(3), w = save.inventory.playerEquippedWeapon, wallet = save.inventory.playerWallet;
  wallet.col = 100000; wallet.lowOre = 100; wallet.midOre = 100;
  for (let i = 0; i < 5; i++) assert.ok(Forge.upgrade(w, wallet, new SeededPRNG(i)));
  assert.equal(w.plusLevel, 5); assert.equal(wallet.lowOre, 80); assert.throws(() => Forge.upgrade(w, wallet, new SeededPRNG(0)));
  assert.equal(Forge.refineUpperOre(wallet, 'midOre', 2), true); assert.equal(wallet.lowOre, 70);
  const soul = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, 4).souls[7];
  assert.throws(() => Forge.salvage(soul, [soul], wallet, []));
});
test('town batches complete 1000 returns with isolated wallets and no repeated loot credits', () => {
  const save = createGameSave(123), rng = new SeededPRNG(11);
  const original = structuredClone(save.inventory.playerWallet);
  for (let i = 0; i < 1000; i++) {
    const ally = save.inventory.allies[i % 3]; ally.wallet.col += 1000; ally.wallet.lowOre += 10;
    ally.pendingLoot.push(structuredClone(CardinalTownEconomyGenerator.generateTownMarketAndRecipes(1, 1, i).stock[i % 14]));
    const result = AllyTownBatchProcessor.executeOnTownEnter(save.inventory.allies, 1, rng);
    assert.ok(result.banner.length <= 3); assert.ok(save.inventory.allies.every(a => a.pendingLoot.length === 0 && a.wallet.col >= 0));
  }
  assert.deepEqual(save.inventory.playerWallet, original);
  save.run.collectedCol = 100; AllyTownBatchProcessor.returnToTown(save, rng); AllyTownBatchProcessor.returnToTown(save, rng); assert.equal(save.inventory.playerWallet.col, 100);
});
test('map sales are idempotent, boss lifecycle prevents rewards twice', () => {
  const save = createGameSave(1), f = new FloorProgressionAndReconManager(save);
  f.state.exploreProgressPct = 100; assert.equal(f.sellMap(), 1375); assert.equal(f.sellMap(), 0);
  assert.throws(() => f.beginBoss());f.state.spotExplorePct[5]=80;f.state.counters.labyrinthDepth=15; f.clearMilestone(8); f.beginBoss(); f.bossVictory(); assert.equal(f.state.bossRoomState, 2); assert.throws(() => f.beginBoss()); assert.throws(() => f.bossVictory());
});

test('all 100 map totals equal actual staged and bulk payouts, including resumed old sales', () => {
  for (let floor = 1; floor <= 100; floor++) {
    const staged = createGameSave(1), bulk = createGameSave(1);
    staged.profile.currentActiveFloor = bulk.profile.currentActiveFloor = floor;
    const progress = new FloorProgressionAndReconManager(staged), oneSale = new FloorProgressionAndReconManager(bulk);
    for (const threshold of [25, 50, 80, 100]) { progress.state.exploreProgressPct = threshold; progress.sellMap(); assert.equal(progress.sellMap(), 0); }
    oneSale.state.exploreProgressPct = 100;
    assert.equal(oneSale.sellMap(), staged.inventory.playerWallet.col);
    assert.equal(staged.inventory.playerWallet.col, CardinalFloorScaler.computeFloorSnapshot(floor).totalMapRewardCol);
    const legacy = createGameSave(1); legacy.profile.currentActiveFloor = floor;
    const old = new FloorProgressionAndReconManager(legacy); old.state.soldMapMilestonePct = 80; old.state.exploreProgressPct = 100;
    legacy.inventory.playerWallet.col = 123;
    const expected = CardinalFloorScaler.getMapSaleRewards(floor)[3].rewardCol;
    assert.equal(old.sellMap(), expected); assert.equal(old.sellMap(), 0);
    assert.equal(legacy.inventory.playerWallet.col, 123 + expected);
  }
});
test('persistence clones snapshots and synchronizes only changed checkpoint data', async () => {
  const calls: unknown[] = [], store = new GameSaveStore(new MemorySaveAdapter(), async delta => { calls.push(delta); }), save = createGameSave(1);
  await store.persist(save); assert.equal(calls.length, 0); await store.persist(save, 'ON_TOWN_ENTER'); await store.persist(save, 'ON_TOWN_ENTER'); assert.equal(calls.length, 1);
  save.inventory.playerWallet.col = 5; assert.equal((await store.load())!.inventory.playerWallet.col, 0);
  await store.persist(save, 'ON_TOWN_ENTER'); assert.equal(calls.length, 2);
});
test('1000 seeded headless CTB battles terminate deterministically without errors', () => {
  const { party, boss } = setup();
  for (let i = 0; i < 1000; i++) {
    const session = new CombatSession(structuredClone(party), boss, i % 2 ? 2 : 0, new SeededPRNG(i)); const result = session.run();
    assert.ok(result.actions > 0 && result.actions < 10000); assert.ok(Number.isFinite(result.counts));
    if (i < 5) assert.deepEqual(result, new CombatSession(structuredClone(party), boss, i % 2 ? 2 : 0, new SeededPRNG(i)).run());
  }
});

test('mid-combat snapshot resumes the same CTB outcome and random sequence', () => {
  const { party, boss } = setup(), session = new CombatSession(party, boss, 0, new SeededPRNG(42));
  for (let i = 0; i < 6 && !session.finished; i++) session.step();
  const restored = CombatSession.restore(structuredClone(session.snapshot()));
  assert.deepEqual(restored.run(), session.run());
  assert.equal(restored.enemy.hp, session.enemy.hp);
  assert.deepEqual(restored.party.map(a => a.hp), session.party.map(a => a.hp));
});

test('legacy saves preserve rolled items, wallets and active combat values without rescaling', async () => {
  const { GameRuntime } = await import('../index.js');
  const save = createGameSave(42), game = new GameRuntime(save);
  save.inventory.playerWallet.col = 1234;
  save.inventory.playerEquippedWeapon.baseAtk = 96; save.inventory.playerEquippedWeapon.atk = 124;
  const weapon = structuredClone(save.inventory.playerEquippedWeapon);
  const session = new CombatSession(game.party, game.ecosystem.monsters[7], 2, new SeededPRNG(42));
  session.enemy.hp = 1700; session.enemy.atk = 201;
  const legacy = JSON.parse(JSON.stringify(session.snapshot()));
  delete legacy.enemy.definition.scalingRulesetVersion;
  delete legacy.enemy.breakRecoveryRemaining;
  save.run.combatSnapshot = legacy;
  const restored = new GameRuntime(save);
  assert.deepEqual(save.inventory.playerEquippedWeapon, weapon);
  assert.equal(save.inventory.playerWallet.col, 1234);
  assert.equal(restored.combat!.enemy.hp, 1700); assert.equal(restored.combat!.enemy.atk, 201);
  assert.equal(restored.combat!.enemy.breakRecoveryRemaining, 0);
  assert.deepEqual(restored.combat!.run(), session.run());
});

test('Tier 1 gameplay progresses from registration through ten floors without bypassing gates', async () => {
  const { GameRuntime } = await import('../index.js');
  const g = new GameRuntime(createGameSave(123));
  const prepare = () => {
    assert.ok(g.atTown);
    while (g.save.profile.unallocatedStatPoints > 0) {
      for (const stat of ['STR', 'VIT', 'AGI'] as const) if (g.save.profile.unallocatedStatPoints > 0) g.allocateStat(stat);
    }
    g.progression.sellMap();
    const inv = g.save.inventory;
    const next = CardinalTownEconomyGenerator.generateTownMarketAndRecipes(g.floor, g.state.milestoneFlags, g.save.profile.masterSeed).stock.find(w => w.weaponType === 'SWORD_1H' && w.rarity === 'COMMON')!;
    if (next.floor > inv.playerEquippedWeapon.floor && inv.playerWallet.col >= next.price) {
      g.purchase(next); g.equip(inv.playerWeaponArsenal.at(-1)!.id);
    }
    const weapon = inv.playerEquippedWeapon, wallet = inv.playerWallet;
    while (weapon.plusLevel < weapon.maxPlusLevel) {
      const cost = Forge.getUpgradeRequirement(weapon.floor, weapon.plusLevel);
      if (wallet.col < cost.col || wallet[cost.oreType] < cost.oreCount) break;
      Forge.upgrade(weapon, wallet, g.random);
    }
    g.returnToTown();
  };
  const fight = () => {
    let limit = 0;
    while (g.combat) {
      const player = g.party[0];
      if (g.combat.canPlayerParry) g.advance({ kind: 'PARRY' });
      else g.advance({ kind: player.proficiency >= 200 && player.sp >= 55 ? 'HEAVY' : player.proficiency >= 120 && player.sp >= 35 ? 'MID' : player.sp >= 22 ? 'LIGHT' : 'NORMAL' });
      if (++limit > 10000) throw new Error('Combat did not finish');
    }
  };
  const explore = (spot: Parameters<typeof g.startSpot>[0]) => {
    prepare(); g.startSpot(spot);
    while (!g.atTown && g.routeCards().length) {
      g.chooseNode(0);
      if (g.chestOffer) g.resolveChest('DISARM');
      if (g.save.run.pendingCamp) g.cook('BASIC');
      fight();
    }
    if (!g.atTown) g.returnToTown();
  };
  for (let floor = 1; floor <= 10; floor++) {
    for (let tries = 0; g.state.spotExplorePct[1] < 50 && tries < 20; tries++) explore('SPOT_02_FIELD');
    for (let tries = 0; !(g.state.milestoneFlags & 1) && tries < 20; tries++) explore('SPOT_03_OUTPOST');
    for (let tries = 0; !(g.state.milestoneFlags & 2) && tries < 20; tries++) explore('SPOT_04_SUB_DUNGEON');
    for (let tries = 0; !(g.state.milestoneFlags & 256) && tries < 20; tries++) explore('SPOT_06_LABYRINTH');
    assert.ok(g.state.milestoneFlags & 2); assert.ok(g.state.milestoneFlags & 256);
    for (let tries = 0; g.state.bossRoomState !== 2 && tries < 30; tries++) {
      prepare(); g.startBoss(); fight(); if (!g.atTown) g.returnToTown();
    }
    assert.equal(g.state.bossRoomState, 2, `Floor ${floor}`);
    assert.throws(() => g.startBoss());
    if (floor < 10) g.moveFloor(floor + 1);
  }
  assert.equal(g.save.profile.highestFloorReached, 11);
});

test('special rules resolve core destruction, part sealing, VIP defeat, escape delay and mirror state', async () => {
  const { SpecialCombatRuleManager } = await import('../index.js'); const { enemy, party } = setup();
  const core = new SpecialCombatRuleManager('RULE_A_SEAL_CORE', 1);
  assert.equal(core.outcome(enemy), undefined); core.damageTarget('SEAL_CORE', 1e6, enemy); assert.equal(core.outcome(enemy), 'WON');
  const parts = new SpecialCombatRuleManager('RULE_B_PART_BREAK', 1); parts.damageTarget('RIGHT_ARM', 1e6, enemy); assert.ok(enemy.definition.behaviorNodes.every(n=>n.requiredPartId!=='RIGHT_ARM'));assert.ok(enemy.definition.behaviorNodes.some(n=>n.requiredPartId==='MIASMA_SAC'));
  const vip = new SpecialCombatRuleManager('RULE_C_VIP_RESCUE', 1); vip.state.vip!.hp = 0; assert.equal(vip.outcome(enemy), 'LOST');
  const hunt = new SpecialCombatRuleManager('RULE_D_TREASURE_HUNT', 1); hunt.delayEscape(4); hunt.elapse(25, enemy); assert.equal(hunt.outcome(enemy), undefined); hunt.elapse(4, enemy); assert.equal(hunt.outcome(enemy), 'LOST');
});

test('imprint crafting spends the declared soul/ore/Col once and preserves resources on failure', () => {
  const save = createGameSave(9), ecosystem = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1, save.profile.masterSeed);
  const recipe = CardinalTownEconomyGenerator.generateTownMarketAndRecipes(1, 0, save.profile.masterSeed).recipes[0];
  const inv = save.inventory; inv.playerWallet.col = recipe.col; inv.playerWallet.midOre = recipe.oreCount; inv.playerWallet.highOre = recipe.oreCount;
  inv.playerSoulInventory.push(structuredClone(ecosystem.souls[4]));
  Forge.imprint(inv.playerEquippedWeapon, recipe, inv.playerSoulInventory, inv.playerWallet);
  assert.equal(inv.playerEquippedWeapon.imprintAffix, recipe.imprintAffix); assert.equal(inv.playerSoulInventory.length, 0);
  const before = structuredClone(inv.playerWallet); assert.throws(() => Forge.imprint(inv.playerEquippedWeapon, recipe, inv.playerSoulInventory, inv.playerWallet)); assert.deepEqual(inv.playerWallet, before);
});

test('leader defeat immediately ends combat and emergency return retains currency and ores', async () => {
  const { GameRuntime } = await import('../index.js');
  const save = createGameSave(90), g = new GameRuntime(save), { boss } = setup();
  save.run.activeSpotId = 'SPOT_02_FIELD'; save.run.collectedCol = 50; save.run.collectedOres.lowOre = 3;
  save.run.isAntiCrystalLocked = true;
  const kept = { ...structuredClone(save.inventory.playerEquippedWeapon), id: 'safe-loot' }, lost = { ...structuredClone(kept), id: 'unsafe-loot' };
  save.run.unappraisedLoot.push(kept, lost); save.run.safeLootCount = 1;
  save.inventory.player.hp = 0;
  g.combat = new CombatSession(g.party, boss, 0, new SeededPRNG(1));
  assert.equal(g.combat.finished, true); assert.equal(g.combat.won, false);
  g.advance();
  assert.equal(g.atTown, true); assert.equal(save.inventory.playerWallet.col, 50); assert.equal(save.inventory.playerWallet.lowOre, 3);
  assert.deepEqual(save.inventory.playerWeaponArsenal.map(w => w.id), ['safe-loot']);
  assert.ok(g.party.every(a => a.hp === a.maxHp));
});
