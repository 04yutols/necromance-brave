import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalEncounterRules as Encounters, CardinalEconomyRules as E, CardinalFloorScaler as S, CardinalMonsterAndSoulGenerator as G, CardinalTownEconomyGenerator as Town, CardinalDungeonDAGGenerator as DAG, SeededPRNG } from '@necromance/cardinal-engine';
import { createGameSave, GameRuntime, BlacksmithAndSoulLabEngine as Forge, AllyTownBatchProcessor as Batch, GameSaveStore, MemorySaveAdapter, CombatSession, deriveStats, SoulEquipmentResolver, CardinalOreDropResolver, CardinalLootResolver } from '../index.js';
function soul(id: string, index = 0) { return { ...structuredClone(G.generateFloorEcosystem(1, 42).souls[index]), id }; }
function camp() {
  for (let seed = 0; seed < 500; seed++) {
    const node = DAG.generate(1, 'SPOT_02_FIELD', seed)[0].find(n => n.type === 'NODE_05_SAFE_CAMP');
    if (!node) continue;
    const save = createGameSave(500); save.profile.masterSeed = seed;
    const g = new GameRuntime(save); g.startSpot('SPOT_02_FIELD'); g.chooseNode(node.lane); return g;
  }
  throw new Error('Missing camp fixture');
}
function unchanged(g: GameRuntime, action: () => void) {
  const state = structuredClone(g.save), random = g.random.getState();
  assert.throws(action); assert.deepEqual(g.save, state); assert.equal(g.random.getState(), random);
}
test('sixteen ordinary souls reach rank five at the canonical total cost without creating dust', () => {
  const save = createGameSave(501), inv = save.inventory, wallet = inv.playerWallet;
  inv.playerSoulInventory = Array.from({ length: 16 }, (_, i) => soul(`fusion_${i}`)); wallet.col = 100000;
  let layer = [...inv.playerSoulInventory];
  while (layer.length > 1) {
    const next = [];
    for (let i = 0; i < layer.length; i += 2) { Forge.fuse(layer[i], layer[i + 1], inv.playerSoulInventory, wallet, [inv.playerEquippedWeapon]); next.push(layer[i]); }
    layer = next;
  }
  assert.equal(inv.playerSoulInventory.length, 1); assert.equal(layer[0].rank, 5); assert.equal(layer[0].effectMultiplier, 2);
  assert.equal(wallet.col, 100000 - 16 * S.getBaseCol(1)); assert.equal(wallet.soulDust, 0);
  const before = structuredClone(wallet); assert.throws(() => Forge.limitBreak(layer[0], wallet)); assert.deepEqual(wallet, before);
});
test('fusion protects all equipped materials, rejects forged ownership and permits an equipped target', () => {
  const save = createGameSave(502), inv = save.inventory, target = soul('target'), donor = soul('donor');
  inv.playerSoulInventory.push(target, donor); inv.playerWallet.col = 10000;
  const spare = structuredClone(inv.playerEquippedWeapon); spare.id = 'spare'; spare.sockets = [donor.id]; inv.playerWeaponArsenal.push(spare);
  const weapons = [inv.playerEquippedWeapon, spare];
  for (const action of [() => Forge.fuse(target, donor, inv.playerSoulInventory, inv.playerWallet, weapons), () => Forge.salvage({ ...donor }, inv.playerSoulInventory, inv.playerWallet, []), () => Forge.fuse(target, { ...donor }, inv.playerSoulInventory, inv.playerWallet, [])]) {
    const before = structuredClone(save); assert.throws(action); assert.deepEqual(save, before);
  }
  Forge.extract(spare, 0); Forge.socket(inv.playerEquippedWeapon, target, inv.playerSoulInventory, 0, weapons);
  Forge.fuse(target, donor, inv.playerSoulInventory, inv.playerWallet, weapons);
  assert.equal(target.rank, 2); assert.equal(inv.playerEquippedWeapon.sockets[0], target.id);
  SoulEquipmentResolver.apply(inv.player, inv.playerEquippedWeapon, inv.playerSoulInventory);
});
test('boss dust upgrades preserve established costs, reject insufficient resources and never permit donor fusion', () => {
  const save = createGameSave(503), boss = soul('boss', 7), wallet = save.inventory.playerWallet;
  wallet.col = S.getBaseCol(1) * 4; wallet.soulDust = 1459;
  for (let rank = 1; rank < 4; rank++) Forge.limitBreak(boss, wallet);
  const before = structuredClone({ boss, wallet }); assert.throws(() => Forge.limitBreak(boss, wallet)); assert.deepEqual({ boss, wallet }, before);
  wallet.soulDust++; Forge.limitBreak(boss, wallet); assert.equal(boss.rank, 5); assert.equal(wallet.col, 0); assert.equal(wallet.soulDust, 0);
  const donor = soul('boss2', 7); assert.throws(() => Forge.fuse(boss, donor, [boss, donor], wallet, []));
});
test('forge rejection leaves RNG and assets unchanged, while a probability failure consumes the full quote', () => {
  const g = new GameRuntime(createGameSave(504)), inv = g.save.inventory;
  unchanged(g, () => Forge.upgrade(inv.playerEquippedWeapon, inv.playerWallet, g.random));
  const rare = Town.generateTownMarketAndRecipes(1, 1, 42).stock.at(-1)!; rare.plusLevel = 10;
  const cost = Forge.getUpgradeRequirement(1, 10); Object.assign(inv.playerWallet, { col: cost.col, highOre: cost.oreCount });
  const rng = new SeededPRNG(1); rng.nextFloat = () => 0.99;
  assert.equal(Forge.upgrade(rare, inv.playerWallet, rng), false); assert.equal(rare.plusLevel, 10); assert.equal(inv.playerWallet.col, 0); assert.equal(inv.playerWallet.highOre, 0);
  const prior = structuredClone(inv.playerWallet); assert.throws(() => Forge.expandSocket(rare, inv.playerWallet)); assert.deepEqual(inv.playerWallet, prior);
  assert.throws(() => Forge.refineUpperOre(inv.playerWallet, 'bad' as any, 1)); assert.deepEqual(inv.playerWallet, prior);
});
test('shop quotes, intel ownership and potion caps prevent partial spending and repeated grants', () => {
  const g = new GameRuntime(createGameSave(505)), inv = g.save.inventory; inv.playerWallet.col = 100000;
  const item = Town.generateTownMarketAndRecipes(1, 0, g.save.profile.masterSeed).stock[0];
  unchanged(g, () => g.purchase({ ...item, price: 0 })); unchanged(g, () => g.purchase({ ...item, atk: item.atk * 2 }));
  g.purchase(item); assert.equal(inv.playerWeaponArsenal.length, 1);
  for (const id of ['SUB_ROUTE', 'SHRINE_ROUTE', 'RECON']) { const before = inv.playerWallet.col; g.purchaseIntel(id); assert.equal(inv.playerWallet.col, before - E.intel(1, id).col); unchanged(g, () => g.purchaseIntel(id)); }
  assert.ok(g.progression.unlocked('SPOT_04_SUB_DUNGEON')); assert.ok(g.progression.unlocked('SPOT_05_SHRINE')); assert.equal(g.progression.unlocked('SPOT_06_LABYRINTH'), false); assert.equal(g.state.milestoneFlags, 0);
  inv.player.potions.hp = 98; g.purchasePotion('hp'); assert.equal(inv.player.potions.hp, 99); unchanged(g, () => g.purchasePotion('hp'));
});
test('imprint validates its complete canonical quote, including procedurally generated later floors', () => {
  for (const floor of [1, 11, 100]) {
    const save = createGameSave(506), inv = save.inventory, bundle = G.generateFloorEcosystem(floor, 2026), recipe = Town.generateTownMarketAndRecipes(floor, 0, 2026, bundle).recipes[0];
    inv.playerSoulInventory.push({ ...structuredClone(bundle.souls[4]), id: `${recipe.soulId}_owned` }); Object.assign(inv.playerWallet, { col: 1e8, midOre: 100, highOre: 100 });
    const before = structuredClone(save); assert.throws(() => Forge.imprint(inv.playerEquippedWeapon, { ...recipe, col: 0 }, inv.playerSoulInventory, inv.playerWallet)); assert.deepEqual(save, before);
    Forge.imprint(inv.playerEquippedWeapon, recipe, inv.playerSoulInventory, inv.playerWallet); assert.equal(inv.playerSoulInventory.length, 0); assert.equal(inv.playerEquippedWeapon.imprintAffix, recipe.imprintAffix);
  }
});
test('camp choice resumes exactly, charges once, heals KO and replaces buffs without stat accumulation', async () => {
  const g = camp(); g.save.inventory.playerIngredients = { meat: 2, herb: 1, rabbit: 0 }; g.party.forEach(a => { a.hp = 0; a.sp = 0; });
  const before = structuredClone(g.save), random = g.random.getState(); assert.deepEqual(g.routeCards(), []); assert.equal(g.random.getState(), random); assert.deepEqual(g.save, before);
  unchanged(g, () => g.chooseNode(0)); unchanged(g, () => g.startBoss()); unchanged(g, () => g.cook('PREMIUM'));
  await g.persist(); const restored = new GameRuntime(structuredClone(g.save)); g.cook('MID'); restored.cook('MID'); await g.persist(); await restored.persist(); assert.deepEqual(g.save, restored.save);
  assert.ok(g.party.every(a => a.hp === Math.floor(a.maxHp * .6) && a.sp === 60));
  const atk = g.party[0].atk; for (let i = 0; i < 5; i++) g.refreshEquipment(); assert.equal(g.party[0].atk, atk);
  unchanged(g, () => g.cook('MID')); g.returnToTown(); assert.equal(g.save.run.activeCampMealBuff, undefined); assert.ok(g.party.every(a => !a.mealGrade && a.hp === a.maxHp));
});
test('camp and town failures after preparation roll back every actor, ingredient, loot credit and RNG', () => {
  const g = camp(); g.save.inventory.playerIngredients = { meat: 2, herb: 1, rabbit: 0 }; g.save.inventory.allies[2].wallet.lowOre = -1;
  unchanged(g, () => g.cook('MID')); unchanged(g, () => g.returnToTown());
  g.save.inventory.allies[2].wallet.lowOre = 0; g.returnToTown(); assert.equal(g.save.run.pendingCamp, undefined);
  const legacy = camp(); delete legacy.save.inventory.playerIngredients; delete legacy.save.inventory.recoveryParcels;
  const restoredLegacy = new GameRuntime(structuredClone(legacy.save)); assert.equal(restoredLegacy.save.inventory.playerIngredients, undefined); restoredLegacy.cook('BASIC'); assert.equal(restoredLegacy.save.inventory.playerIngredients!.rabbit, 0); assert.equal(restoredLegacy.save.inventory.playerIngredients!.meat, 0);
  const h = camp(); h.save.run.pendingCamp!.rulesetVersion = 'unknown'; assert.throws(() => new GameRuntime(h.save));
  const battle = new GameRuntime(createGameSave(513)); battle.startSpot('SPOT_02_FIELD'); battle.combat = new CombatSession(battle.party, G.generateFloorEcosystem(1, 42).monsters[0], 0, battle.random);
  unchanged(battle, () => battle.cook('BASIC')); assert.equal(battle.save.inventory.player, battle.combat.party[0]);
});
test('individual town wallets pay all replenishment and fusion, and an invalid late ally cannot partially settle the batch', () => {
  const save = createGameSave(507), rng = new SeededPRNG(42); save.inventory.allies.forEach(a => { a.actor.potions = { hp: 0, cleanse: 0 }; });
  Batch.executeOnTownEnter(save.inventory.allies, 1, rng); assert.ok(save.inventory.allies.every(a => a.actor.potions.hp === 0 && a.actor.potions.cleanse === 0));
  const ally = save.inventory.allies[0]; ally.wallet.col = 10000; ally.souls.push(soul('a'), soul('b')); const playerWallet = structuredClone(save.inventory.playerWallet);
  const hpPrice = E.col(1, E.rules.potions.hp); Batch.executeOnTownEnter(save.inventory.allies, 1, rng);
  assert.equal(ally.actor.potions.hp, 3); assert.equal(ally.actor.potions.cleanse, 2); assert.equal(ally.wallet.col, 10000 - 5 * hpPrice - E.col(1, .5)); assert.equal(ally.souls[0].rank, 2); assert.deepEqual(save.inventory.playerWallet, playerWallet);
  save.inventory.allies[0].pendingLoot.push(structuredClone(Town.generateTownMarketAndRecipes(1, 0, 42).stock[0])); save.inventory.allies[2].wallet.col = NaN;
  const before = structuredClone(save), random = rng.getState(); assert.throws(() => Batch.executeOnTownEnter(save.inventory.allies, 1, rng)); assert.deepEqual(save, before); assert.equal(rng.getState(), random);
});
test('defeat saves unrecovered items intact, and recovery uses the original floor quote exactly once', async () => {
  const save = createGameSave(508), g = new GameRuntime(save), item = structuredClone(invWeapon(save)); item.id = 'lost_item'; item.imprintAffix = 'GALE_IMPRINT';
  save.run.activeSpotId = 'SPOT_02_FIELD'; save.run.unappraisedLoot.push(item); save.inventory.player.hp = 0;
  g.combat = new CombatSession(g.party, G.generateFloorEcosystem(1, 42).monsters[0], 0, g.random); g.advance();
  const parcel = save.inventory.recoveryParcels![0]; assert.deepEqual(parcel.items[0], item); await g.persist();
  const restored = new GameRuntime(structuredClone(save)); restored.save.inventory.playerWallet.col = E.recovery(1, 1) - 1;
  unchanged(restored, () => restored.recover(parcel.id)); restored.save.inventory.playerWallet.col++;
  restored.save.profile.highestFloorReached = 100; restored.moveFloor(100); restored.recover(parcel.id);
  assert.equal(restored.save.inventory.playerWallet.col, 0); assert.deepEqual(restored.save.inventory.playerWeaponArsenal[0], item); unchanged(restored, () => restored.recover(parcel.id));
});
function invWeapon(save: ReturnType<typeof createGameSave>) { return save.inventory.playerEquippedWeapon; }
test('rabbit kills award rare ingredients once; escape resolves the node without emergency return or lost equipment', async () => {
  const create = () => {
    const save = createGameSave(509);
    let seed = 0;
    while (new SeededPRNG(seed).nextFloat() >= E.rules.rareRabbitNodeChance) seed++;
    save.run.randomState = seed;
    for (let world = 0; world < 500; world++) {
      const node = DAG.generate(1,'SPOT_02_FIELD',world)[0].find(n=>n.type==='NODE_01_NORMAL'&&Encounters.plan(1,'SPOT_02_FIELD',n,world,0)==='RARE_RABBIT'); if (!node) continue;
      save.profile.masterSeed = world; const g = new GameRuntime(save); g.startSpot('SPOT_02_FIELD'); g.chooseNode(node.lane);
      assert.equal(g.combat!.enemy.definition.encounterKind, 'RARE_RABBIT'); assert.equal(g.combat!.rules!.state.rule, 'RULE_D_TREASURE_HUNT'); return g;
    }
    throw new Error('Missing normal node fixture');
  };
  const g = create(); await g.persist(); const restored = new GameRuntime(structuredClone(g.save)); restored.combat!.enemy.hp = 0; restored.advance();
  assert.equal(restored.save.inventory.playerIngredients!.rabbit, 1); assert.ok(restored.save.inventory.allies.every(a => a.ingredients!.rabbit === 1)); const before = structuredClone(restored.save); restored.advance(); assert.deepEqual(restored.save, before);
  const escaped = create(); escaped.save.run.unappraisedLoot.push({ ...invWeapon(escaped.save), id: 'kept' }); escaped.combat!.rules!.state.escaped = true; escaped.advance();
  assert.equal(escaped.save.run.currentDepth, 2); assert.equal(escaped.atTown, false); assert.equal(escaped.save.run.unappraisedLoot.length, 1); assert.equal(escaped.save.inventory.playerIngredients!.rabbit, 0); assert.equal(escaped.save.inventory.player.experience, 0);
});
test('meal combat modifiers survive exact replay, apply turn SP and limit loot changes to unique and high ore chances', () => {
  const g = new GameRuntime(createGameSave(510)); g.party.forEach(a => { a.mealGrade = 'MID'; a.sp = 0; }); g.refreshEquipment();
  const session = new CombatSession(g.party, G.generateFloorEcosystem(1, 42).monsters[0], 0, new SeededPRNG(42)); session.enemy.waitCount = 999; g.party.forEach(a => a.waitCount = 200); g.party[0].waitCount = 0;
  const actor = session.nextActor()!; assert.equal(actor.role, 'PLAYER'); session.step({ kind: 'NORMAL' }); assert.equal(actor.sp, 17);
  const resumed = CombatSession.restore(structuredClone(session.snapshot())); assert.deepEqual(session.run(), resumed.run()); assert.deepEqual(session.party, resumed.party);
  const rng = new SeededPRNG(1); rng.nextFloat = () => .0055; rng.nextInt = (lo: number) => lo;
  const plain = CardinalOreDropResolver.rollMaterialDrops(1, 'NORMAL', rng), premium = CardinalOreDropResolver.rollMaterialDrops(1, 'NORMAL', rng, 1.25);
  assert.equal(plain.highOre, 0); assert.equal(premium.highOre, 1); assert.equal(plain.lowOre, premium.lowOre); assert.equal(plain.midOre, premium.midOre); assert.equal(plain.col, premium.col);
  const state = g.state; state.cachedBaseUniqueRate = 10000; rng.nextInt = () => 11000;
  assert.ok(CardinalLootResolver.resolveEnemyDrop(state, 'NORMAL', rng).every(v => !v)); assert.ok(CardinalLootResolver.resolveEnemyDrop(state, 'NORMAL', rng, 1.25).every(Boolean));
  state.cachedBaseUniqueRate = 100000000; rng.nextInt = () => 99999999; assert.ok(CardinalLootResolver.resolveEnemyDrop(state, 'NORMAL', rng, 1.25).every(Boolean));
});
test('a failed persistent write keeps the entire preceding save and a successful write persists the complete transaction', async () => {
  const adapter = new MemorySaveAdapter(), save = createGameSave(511), g = new GameRuntime(save, new GameSaveStore(adapter)); save.inventory.playerWallet.col = 10000; await g.persist(); const before = await adapter.read();
  const write = adapter.write.bind(adapter); adapter.write = async () => { throw new Error('Interrupted transaction'); };
  g.purchaseIntel('RECON'); await assert.rejects(g.persist()); assert.deepEqual(await adapter.read(), before);
  adapter.write = write; await g.persist(); const loaded = (await adapter.read())!; assert.equal(loaded.floors[0].purchasedIntelFlags, 4); assert.equal(loaded.inventory.playerWallet.col, 10000 - E.intel(1, 'RECON').col);
});

test('meal environment reduction excludes ailments, premium stats replace basic bonuses, and boss victory removes the meal after rewards', () => {
  const plain = new GameRuntime(createGameSave(512)), mid = new GameRuntime(createGameSave(512)); mid.party.forEach(a => a.mealGrade = 'MID'); mid.refreshEquipment();
  const enemy = G.generateFloorEcosystem(1, 42).monsters[7];
  const a = new CombatSession(plain.party, enemy, 0, new SeededPRNG(42)), b = new CombatSession(mid.party, enemy, 0, new SeededPRNG(42));
  const hp = a.party[0].hp; (a as any).elapse(10); (b as any).elapse(10); assert.ok(hp > a.party[0].hp); assert.equal(hp - b.party[0].hp, Math.floor((hp - a.party[0].hp) / 2));
  const g = camp(); g.save.inventory.playerIngredients = { meat: 0, herb: 0, rabbit: 1 }; g.cook('PREMIUM');
  const actor = g.party[0]; assert.equal(actor.stats.STR, Math.floor(actor.baseStats!.STR * 1.15)); assert.equal(actor.maxHp, deriveStats(actor.level, actor.stats).maxHp);
  g.state.bossRoomState = 1; (g as any).encounter(enemy); g.combat!.enemy.hp = 0; g.advance();
  assert.equal(g.save.run.activeCampMealBuff, undefined); assert.ok(g.party.every(a => a.mealGrade === undefined)); assert.equal(g.party[0].stats.STR, g.party[0].baseStats!.STR);
});
