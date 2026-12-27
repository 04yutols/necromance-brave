import {
  canonicalJson, sha256, NecromanceEquipmentRules, hasNecromanceBattleRedesignStage2, hasNecromanceEquipmentStage1, hasNecromanceEquipmentStage2, necromanceEquippableAbilitiesForLevel, necromanceSkillSlotLimit,
  NECROMANCE_EQUIPMENT_SLOTS, necromanceEquipmentTuning, necromanceEquipmentInventoryLimit, hasNecromanceEquipmentInventory500,
  NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION,
  NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION,
  NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION,
} from '@necromance/cardinal-engine';
import type { NecromanceEquipmentSlot } from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand, createNecromanceGame, equippedHeroAbilities, getNecromanceOpeningBoard, projectNecromanceWorld,
  resolveNecromanceUpgradeAreaId, isNecromanceShopSlotUnlocked, resolveNecromanceShopDepth, openingShopCappedRebuildCost,
} from '@necromance/core-runtime';
import type { NecromanceSave, Operation, OpeningBalanceCandidate } from '@necromance/core-runtime';
import { openingBalancePolicy, type CombatPolicy, type OpeningBalancePolicy, type OpeningBalancePolicyOptions } from './NecromanceOpeningBalancePolicies.js';

export const openingBalanceDigest = (value: unknown) => sha256(canonicalJson(value));
export const openingBalanceTargets = {
  A: { encounter: 'NBO_ENCOUNTER_GUARDIAN', version: NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, area: 'COLLAPSED_ROAD', boardVersion: 'NB-AREA-BOARD-1.0.0' },
  B: { encounter: 'NBO_ENCOUNTER_SLUICE_BOSS', version: NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, area: 'OLD_SLUICE', boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION },
  D: { encounter: 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS', version: NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, area: 'BELL_TOWER_RUINS', boardVersion: NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION },
} as const;
type Target = keyof typeof openingBalanceTargets;
export type Gear = 'current-ui' | 'zero' | 'standard';

export class OpeningBalanceRun {
  constructor(public save: NecromanceSave, readonly candidate?: OpeningBalanceCandidate, readonly singleUndead = false) {}

  send(operation: Operation) {
    const seq = (this.save.receipts.byProducer.PLAYER?.highWater ?? 0) + 1;
    this.save = applyNecromanceCommand(this.save, {
      producerId: 'PLAYER', commandId: 'OPENING_BALANCE_' + seq, actionSeq: seq,
      expectedRevision: this.save.revision, operation,
    }, this.candidate).save;
  }

  step(...tiles: string[]) {
    for (const tileId of tiles) this.send({ kind: 'OPENING_BOARD_STEP', tileId });
  }

  enter(areaId: string) {
    this.send({ kind: 'OPENING_ENTER_AREA', areaId });
  }

  fight(policy: CombatPolicy, observe?: (before: NecromanceSave, after: NecromanceSave, operation: Operation) => void,
    chooseOverride?: (save: NecromanceSave) => Operation,
    policyOptions?: OpeningBalancePolicyOptions) {
    const choose = chooseOverride ?? openingBalancePolicy(policy, this.candidate, policyOptions);
    let actions = 0;
    for (let commands = 0; commands < 600 && actions < 300; commands++) {
      const battle = this.save.combat!;
      if (battle.phase === 'SETTLED') return battle.outcome;
      const before = this.save;
      const operation: Operation = battle.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : choose(before);
      this.send(operation);
      observe?.(before, this.save, operation);
      if (operation.kind !== 'FORM_ACTIVATE' && operation.kind !== 'FORM_PASS') actions++;
    }
    return this.save.combat!.outcome ?? 'ABORT';
  }

  clear(choice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL', policy: CombatPolicy = 'reactive') {
    const outcome = this.fight(policy);
    if (outcome !== 'VICTORY') throw new Error('Route battle ended with ' + outcome + ' at ' + this.save.combat!.encounterId);
    const body = this.save.ownership.opportunities.find(o => o.choice === null);
    if (body) this.send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice });
  }

  syncStage2Loadout() {
    if (!hasNecromanceBattleRedesignStage2(this.save.rules.rulesetVersion) || !this.save.progression.training) return;
    const heroLevel = this.save.progression.hero.level;
    const available = new Set(necromanceEquippableAbilitiesForLevel(heroLevel, this.save.rules.rulesetVersion));
    const desired = ['NRA_HERO_BREAK', 'NRA_HERO_GUARD', 'NRA_BIND']
      .filter(id => available.has(id))
      .slice(0, necromanceSkillSlotLimit(heroLevel));
    const current = equippedHeroAbilities(this.save.progression.training.loadout);
    if (canonicalJson(current) !== canonicalJson(desired)) {
      this.send({ kind: 'PREPARE_TACTICS', loadout: { skills: desired }, policies: {} });
    }
  }

  prepare(withoutUndead = false) {
    for (const id of this.save.ownership.ownedIds) {
      if (this.save.actors.undeadById[id].dispersedExpeditionId !== null) this.send({ kind: 'RECONSTRUCT', individualId: id });
    }
    this.syncStage2Loadout();
    this.send({ kind: 'PREPARE', deployedIds: withoutUndead ? [] : this.save.ownership.ownedIds.slice(0, this.singleUndead ? 1 : 3), core: 'DOMINION' });
    this.send({ kind: 'RECOVER' });
  }

  medicine() {
    const contact = projectNecromanceWorld(this.save, this.candidate).contact;
    if (contact && contact.treatment > 0 && contact.medicine > 0) this.send({ kind: 'WORLD_USE_MEDICINE' });
  }
}

export function prepareCollapsedRoad(run: OpeningBalanceRun, atRefuge?: () => void) {
  const enter = () => run.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  enter();
  run.step('wolf');
  run.clear('ACQUIRE');
  run.step('refuge');
  if (hasNecromanceBattleRedesignStage2(run.save.rules.rulesetVersion)) {
    run.syncStage2Loadout();
  } else {
    run.send({ kind: 'TRAIN', lessonId: 'HERO' });
    run.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  }
  run.prepare();
  atRefuge?.();
  run.step('barracks');
}

export function reachGuardian(run: OpeningBalanceRun, atFirstReturn?: () => void) {
  const enter = () => run.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  run.clear('ACQUIRE');
  run.step('bridge', 'exit');
  atFirstReturn?.();
  run.prepare();
  enter();
  run.step('wolf');
  run.clear();
  run.step('refuge');
  run.send({ kind: 'RECOVER' });
  run.step('wagon', 'cistern', 'deepest');
}

export function clearOldSluiceV2(run: OpeningBalanceRun, atApproach?: () => void) {
  run.enter('OLD_SLUICE');
  run.step('sluice_approach_east');
  atApproach?.();
  run.step('sluice_patrol');
  run.clear('ACQUIRE');
  run.step('sluice_drain_walk', 'sluice_cabinet', 'sluice_sluicegate');
  run.medicine();
}

export function clearGuardhouse(run: OpeningBalanceRun, atCourtyard?: () => void) {
  run.prepare();
  run.enter('OLD_TOWN_GUARDHOUSE');
  run.step('guardhouse_tracks', 'guardhouse_watchpost');
  run.clear();
  run.step('guardhouse_courtyard');
  atCourtyard?.();
  run.step('guardhouse_stone_bench', 'guardhouse_aid_box', 'guardhouse_front');
  run.medicine();
  run.step('guardhouse_boss');
  run.clear();
  run.step('guardhouse_exit');
}

export function reachBellTower(run: OpeningBalanceRun) {
  const gate = () => {
    run.prepare();
    run.enter('BELL_TOWER_RUINS');
    run.step('c_approach', 'c_front_gate');
    run.clear();
  };
  gate();
  run.step('c_plaque1', 'c_mid_plaza', 'c_front_landing', 'c_plaque3', 'c_front_store', 'c_top_front', 'c_exit');
  gate();
  run.step('c_aidbox', 'c_mid_plaza', 'c_back_entrance', 'c_back_plaque2');
  run.clear();
  run.step('c_back_ossuary', 'c_top_front');
  run.medicine();
}

export function upgrade(run: OpeningBalanceRun, slot: 'WEAPON' | 'BODY', planned: number) {
  const equipment = run.save.inventory.equipment!;
  const item = equipment.items.find(i => i.id === equipment.equipped[slot])!;
  const version = run.save.rules.rulesetVersion;
  const areaId = hasNecromanceEquipmentStage1(version) ? resolveNecromanceUpgradeAreaId(run.save) : undefined;
  const cost = NecromanceEquipmentRules.upgradeCost(item, version, areaId);
  const wallet = { ...run.save.inventory.wallet };
  if (item.plusLevel !== planned - 1) return { slot, planned, wallet, cost, bought: false, reason: 'PREREQUISITE' };
  if (wallet.col < cost.col || wallet.researchRemnants < cost.remnants) {
    return { slot, planned, wallet, cost, bought: false, reason: 'UNAFFORDABLE' };
  }
  run.send({ kind: 'UPGRADE_ITEM', itemId: item.id });
  return { slot, planned, wallet, cost, bought: true };
}

export type BudgetMaxPurchaseRecord = {
  kind: 'BUY' | 'UPGRADE';
  slot: NecromanceEquipmentSlot;
  col: number;
  remnants: number;
  nextPlusLevel: number;
  wallet: NecromanceSave['inventory']['wallet'];
};

export function applyBudgetMaxEquipment(
  run: OpeningBalanceRun,
  candidate?: OpeningBalanceCandidate,
): BudgetMaxPurchaseRecord[] {
  const records: BudgetMaxPurchaseRecord[] = [];
  if (!run.save.inventory.equipment) return records;

  if (hasNecromanceEquipmentStage2(run.save.rules.rulesetVersion)) {
    const depth = resolveNecromanceShopDepth(run.save);
    const shopCost = NecromanceEquipmentRules.shopPrice(depth);
    for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
      const eq = run.save.inventory.equipment;
      if (!eq) break;
      if (!isNecromanceShopSlotUnlocked(run.save, slot)) continue;
      const current = eq.items.find(item => item.id === eq.equipped[slot]);
      if (!current || current.equipmentClass !== 'WORN') continue;
      if (run.save.inventory.wallet.col < shopCost) continue;
      if (eq.items.length >= necromanceEquipmentInventoryLimit(run.save.rules.rulesetVersion)) {
        const equippedIds = new Set(Object.values(eq.equipped));
        const victim = hasNecromanceEquipmentInventory500(run.save.rules.rulesetVersion)
          ? eq.items.find(item => !equippedIds.has(item.id) && item.rarity === 'COMMON')
          : eq.items.find(item => !equippedIds.has(item.id) && item.equipmentClass === 'WORN') ??
            eq.items.find(item => !equippedIds.has(item.id) && item.rarity !== 'FLOOR_UNIQUE');
        if (!victim) break;
        run.send({ kind: 'DISMANTLE_ITEM', itemId: victim.id });
      }
      const walletBeforeBuy = { ...run.save.inventory.wallet };
      const prevIds = new Set(run.save.inventory.equipment!.items.map(item => item.id));
      run.send({ kind: 'BUY_ITEM', slot, archetype: 'BASTION' });
      const bought = run.save.inventory.equipment!.items.find(item => !prevIds.has(item.id));
      if (!bought) throw new Error(`BUY_ITEM did not add an item for slot ${slot}`);
      run.send({ kind: 'EQUIP_ITEM', itemId: bought.id });
      records.push({ kind: 'BUY', slot, col: shopCost, remnants: 0, nextPlusLevel: 0, wallet: walletBeforeBuy });
    }
    while (run.save.inventory.equipment) {
      const equipment = run.save.inventory.equipment;
      const wallet = run.save.inventory.wallet;
      const version = run.save.rules.rulesetVersion;
      const areaId = resolveNecromanceUpgradeAreaId(run.save);
      const equippedItems = Object.values(equipment.equipped)
        .map(id => equipment.items.find(item => item.id === id)!)
        .filter(item => item.equipmentClass !== 'WORN');
      const next = equippedItems
        .flatMap(item => {
          const cap = NecromanceEquipmentRules.maxPlusFor(item, version, areaId);
          if (item.plusLevel >= cap) return [];
          const cost = NecromanceEquipmentRules.upgradeCost(item, version, areaId);
          return cost.col <= wallet.col && cost.remnants <= wallet.researchRemnants ? [{ item, cost }] : [];
        })
        .sort((a, b) => a.cost.remnants - b.cost.remnants || a.cost.col - b.cost.col || a.item.slot.localeCompare(b.item.slot))[0];
      if (!next) break;
      const walletBefore = { ...wallet };
      run.send({ kind: 'UPGRADE_ITEM', itemId: next.item.id });
      records.push({ kind: 'UPGRADE', slot: next.item.slot, ...next.cost, wallet: walletBefore });
    }
    return records;
  }

  // Legacy lines (Stage 1 and earlier): keep starter items equipped and rely on WORN -> SHOP rebuild.
  while (run.save.inventory.equipment) {
    const equipment = run.save.inventory.equipment;
    const wallet = run.save.inventory.wallet;
    const version = run.save.rules.rulesetVersion;
    const areaId = hasNecromanceEquipmentStage1(version) ? resolveNecromanceUpgradeAreaId(run.save) : undefined;
    const equippedItems = Object.values(equipment.equipped).map(id => equipment.items.find(item => item.id === id)!);
    const next = equippedItems
      .flatMap(item => {
        const cap = NecromanceEquipmentRules.maxPlusFor(item, version, areaId);
        const cost = item.plusLevel < cap
          ? NecromanceEquipmentRules.upgradeCost(item, version, areaId)
          : openingShopCappedRebuildCost(run.save, item, candidate);
        return cost && cost.col <= wallet.col && cost.remnants <= wallet.researchRemnants ? [{ item, cost }] : [];
      })
      .sort((a, b) => a.cost.remnants - b.cost.remnants || a.cost.col - b.cost.col || a.item.slot.localeCompare(b.item.slot))[0];
    if (!next) break;
    const walletBefore = { ...wallet };
    run.send({ kind: 'UPGRADE_ITEM', itemId: next.item.id });
    records.push({ kind: 'UPGRADE', slot: next.item.slot, ...next.cost, wallet: walletBefore });
  }
  return records;
}

type Purchase = ReturnType<typeof upgrade>;
type RoutePrefix = { save: NecromanceSave; purchases: Purchase[] };

export class OpeningBalanceRouteCache {
  private readonly prefixes = new Map<string, RoutePrefix>();

  use(key: string, produce: () => RoutePrefix): RoutePrefix {
    const cached = this.prefixes.get(key);
    if (cached) {
      this.prefixes.delete(key);
      this.prefixes.set(key, cached);
      return cached;
    }
    const prefix = produce();
    this.prefixes.set(key, prefix);
    if (this.prefixes.size > 224) this.prefixes.delete(this.prefixes.keys().next().value!);
    return prefix;
  }
}

export function reachOpeningBalanceCheckpoints(seed: number, candidate?: OpeningBalanceCandidate,
  cache?: OpeningBalanceRouteCache, targets: readonly Target[] = ['A', 'B', 'D']) {
  const run = new OpeningBalanceRun(createNecromanceGame({
    seed, worldId: 'OPENING_BALANCE_' + seed, rulesetVersion: openingBalanceTargets.A.version,
  }), candidate);
  const checkpoints = new Map<string, { save: NecromanceSave; board: ReturnType<typeof getNecromanceOpeningBoard> }>();
  const failures = new Map<string, { reason: string; save: NecromanceSave }>();
  const purchases = new Map<Gear, ReturnType<typeof upgrade>[]>();
  const diff = candidate?.diff;
  function prefix(driver: OpeningBalanceRun, stage: string, parameters: unknown, fn: () => void, spending?: Purchase[]) {
    if (!cache) { fn(); return; }
    const key = canonicalJson([seed, stage, parameters ?? null]);
    const snapshot = cache.use(key, () => {
      fn();
      return { save: driver.save, purchases: spending?.slice() ?? [] };
    });
    driver.save = snapshot.save;
    if (spending) spending.splice(0, spending.length, ...snapshot.purchases);
  }
  function checkpoint(driver: OpeningBalanceRun, target: Target, gear: Gear) {
    const { save } = driver, battle = save.combat!;
    const observed = save.story?.encounters[battle.encounterId]?.definitionId;
    const expected = openingBalanceTargets[target];
    const board = getNecromanceOpeningBoard(save);
    if (board?.areaId !== expected.area || board.boardVersion !== expected.boardVersion ||
        observed !== expected.encounter || save.rules.rulesetVersion !== expected.version ||
        battle.phase === 'SETTLED' || battle.actionCount !== 0) {
      throw new Error('Unexpected checkpoint ' + target + ': ' + observed + ' / ' + save.rules.rulesetVersion);
    }
    checkpoints.set(target + '/' + gear, { save, board });
  }
  function capture(driver: OpeningBalanceRun, keys: string[], route: () => void) {
    try { route(); }
    catch (error) {
      for (const key of keys) if (!checkpoints.has(key)) failures.set(key, { reason: String(error), save: driver.save });
    }
  }
  capture(run, ['A/current-ui', 'B/zero', 'D/zero', 'B/standard', 'D/standard'], () => {
    prefix(run, 'before-break', null, () => prepareCollapsedRoad(run));
    prefix(run, 'guardian', diff?.break, () => reachGuardian(run));
    if (targets.includes('A')) checkpoint(run, 'A', 'current-ui');
    if (!targets.includes('B') && !targets.includes('D')) return;
    prefix(run, 'first-return', diff?.break, () => {
      run.clear();
      run.step('exit');
      if (run.save.rules.rulesetVersion !== NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION) throw new Error('Unexpected first return version: ' + run.save.rules.rulesetVersion);
      run.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: openingBalanceTargets.B.version });
    });
    const base = run.save;
    for (const gear of ['zero', 'standard'] as const) {
      const branch = new OpeningBalanceRun(base, candidate);
      const spending: Purchase[] = [];
      purchases.set(gear, spending);
      const beforeB = { break: diff?.break, commonStepBps: gear === 'standard' ? diff?.commonStepBps : undefined };
      const beforeD = { ...beforeB, B: diff?.B };
      capture(branch, ['B/' + gear, 'D/' + gear], () => {
        prefix(branch, 'before-purchase/' + gear, diff?.break, () => branch.prepare());
        prefix(branch, 'before-B/' + gear, beforeB, () => {
          if (gear === 'standard') spending.push(upgrade(branch, 'WEAPON', 1), upgrade(branch, 'BODY', 1));
          clearOldSluiceV2(branch);
        }, spending);
        prefix(branch, 'B/' + gear, beforeD, () => branch.step('sluice_boss'), spending);
        if (targets.includes('B')) checkpoint(branch, 'B', gear);
        if (!targets.includes('D')) return;
        prefix(branch, 'before-D/' + gear, beforeD, () => {
          branch.clear();
          branch.step('sluice_exit');
          clearGuardhouse(branch);
          if (gear === 'standard') spending.push(upgrade(branch, 'WEAPON', 2));
          reachBellTower(branch);
        }, spending);
        branch.step('c_boss');
        checkpoint(branch, 'D', gear);
      });
    }
  });
  return { checkpoints, failures, purchases };
}

type HpSource = 'directAttack' | 'telegraph' | 'status' | 'medicine' | 'recoveryTile' |
  'baseRecovery' | 'recover' | 'equipmentAdjustment' | 'unattributed';
type HpChange = { source: HpSource; delta: number; eventSeq?: number; ctb?: number; detail?: string };

export function measureOpeningHp(before: NecromanceSave, after: NecromanceSave, operation: Operation,
  events = after.events.outbox.slice(before.events.outbox.length)) {
  const hero = before.identity.protagonistId;
  const hpBefore = before.inventory.resourcesByOwner[hero].hp;
  const hpAfter = after.inventory.resourcesByOwner[hero].hp;
  const changes: HpChange[] = [];
  const issues: string[] = [];
  let hp = hpBefore;
  for (const event of events) {
    const p = event.payload;
    const add = (source: HpSource, delta: number, detail?: string) => {
      hp += delta;
      if (delta) changes.push({ source, delta, eventSeq: event.seq, ctb: event.encounterCount ?? undefined, detail });
    };
    if (event.kind === 'ACTION_RESOLVED' && p.targetId === hero && typeof p.damage === 'number') {
      add(p.abilityId === 'HEAVY' || p.abilityId === 'HEX' ? 'telegraph' : 'directAttack', -p.damage, String(p.abilityId));
    } else if (event.kind === 'STATUS_RESOLVED') {
      const status = before.combat?.control?.statuses.find(s => s.id === p.statusId) ??
        after.combat?.control?.statuses.find(s => s.id === p.statusId);
      if (!status && p.kind !== 'STUN') issues.push('Missing status state for event ' + event.seq);
      if (status?.targetId === hero && status.kind !== 'STUN') add('status', -Math.min(hp, status.power), status.kind);
    } else if (p.ownerId === hero && typeof p.restored === 'number') {
      if (event.kind === 'WORLD_MEDICINE_USED') add('medicine', p.restored);
      if (event.kind === 'OPENING_BOARD_TREATED') add('recoveryTile', p.restored, String(p.tileId));
    } else if (event.kind === 'BASE_RECOVERED') {
      const restored = (p.restored as { ownerId: string; before: { hp: number }; after: { hp: number } }[])
        .find(row => row.ownerId === hero);
      if (restored) add('baseRecovery', restored.after.hp - restored.before.hp);
    }
  }
  if (hp !== hpAfter) {
    let source: HpSource = 'unattributed';
    if (operation.kind === 'RECOVER' && hpAfter > hp) source = 'recover';
    if ((operation.kind === 'UPGRADE_EXECUTION' && before.rules.rulesetVersion !== after.rules.rulesetVersion &&
        after.inventory.equipment) || events.some(e => e.payload.ownerId === hero &&
          (e.kind === 'EQUIPMENT_UPGRADED' || e.kind === 'EQUIPMENT_EQUIPPED'))) source = 'equipmentAdjustment';
    if (source === 'unattributed') issues.push('HP delta without source evidence');
    changes.push({ source, delta: hpAfter - hp });
  }
  const command = after.receipts.commands.at(-1)!;
  return { commandId: command.commandId, operation: operation.kind, hpBefore, hpAfter, changes, issues };
}
