import {
  canonicalJson, sha256, NecromanceEquipmentRules,
  NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION,
  NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION,
  NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand, createNecromanceGame, getNecromanceOpeningBoard, projectNecromanceWorld,
} from '@necromance/core-runtime';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';
import { openingBalancePolicy, type OpeningBalancePolicy } from './NecromanceOpeningBalancePolicies.js';

export const openingBalanceDigest = (value: unknown) => sha256(canonicalJson(value));
export const openingBalanceTargets = {
  A: { encounter: 'NBO_ENCOUNTER_GUARDIAN', version: NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, area: 'COLLAPSED_ROAD', boardVersion: 'NB-AREA-BOARD-1.0.0' },
  B: { encounter: 'NBO_ENCOUNTER_SLUICE_BOSS', version: NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, area: 'OLD_SLUICE', boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION },
  D: { encounter: 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS', version: NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, area: 'BELL_TOWER_RUINS', boardVersion: NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION },
} as const;
type Target = keyof typeof openingBalanceTargets;
type Gear = 'current-ui' | 'zero' | 'standard';

export class OpeningBalanceRun {
  constructor(public save: NecromanceSave) {}

  send(operation: Operation) {
    const seq = (this.save.receipts.byProducer.PLAYER?.highWater ?? 0) + 1;
    this.save = applyNecromanceCommand(this.save, {
      producerId: 'PLAYER', commandId: 'OPENING_BALANCE_' + seq, actionSeq: seq,
      expectedRevision: this.save.revision, operation,
    }).save;
  }

  step(...tiles: string[]) {
    for (const tileId of tiles) this.send({ kind: 'OPENING_BOARD_STEP', tileId });
  }

  enter(areaId: string) {
    this.send({ kind: 'OPENING_ENTER_AREA', areaId });
  }

  fight(policy: OpeningBalancePolicy) {
    const choose = openingBalancePolicy(policy);
    for (let count = 0; count < 300; count++) {
      const battle = this.save.combat!;
      if (battle.phase === 'SETTLED') return battle.outcome;
      this.send(battle.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : choose(this.save));
    }
    return this.save.combat!.outcome ?? 'ABORT';
  }

  clear(choice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL') {
    const outcome = this.fight('reactive');
    if (outcome !== 'VICTORY') throw new Error('Route battle ended with ' + outcome + ' at ' + this.save.combat!.encounterId);
    const body = this.save.ownership.opportunities.find(o => o.choice === null);
    if (body) this.send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice });
  }

  prepare() {
    for (const id of this.save.ownership.ownedIds) {
      if (this.save.actors.undeadById[id].dispersedExpeditionId !== null) this.send({ kind: 'RECONSTRUCT', individualId: id });
    }
    this.send({ kind: 'PREPARE', deployedIds: this.save.ownership.ownedIds.slice(0, 3), core: 'DOMINION' });
    this.send({ kind: 'RECOVER' });
  }

  medicine() {
    const contact = projectNecromanceWorld(this.save).contact;
    if (contact && contact.treatment > 0 && contact.medicine > 0) this.send({ kind: 'WORLD_USE_MEDICINE' });
  }
}

function clearCollapsedRoad(run: OpeningBalanceRun) {
  const enter = () => run.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  enter();
  run.step('wolf');
  run.clear('ACQUIRE');
  run.step('refuge');
  run.send({ kind: 'TRAIN', lessonId: 'HERO' });
  run.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  run.prepare();
  run.step('barracks');
  run.clear('ACQUIRE');
  run.step('bridge', 'exit');
  run.prepare();
  enter();
  run.step('wolf');
  run.clear();
  run.step('refuge');
  run.send({ kind: 'RECOVER' });
  run.step('wagon', 'cistern', 'deepest');
}

function clearOldSluiceV2(run: OpeningBalanceRun) {
  run.enter('OLD_SLUICE');
  run.step('sluice_approach_east', 'sluice_patrol');
  run.clear('ACQUIRE');
  run.step('sluice_drain_walk', 'sluice_cabinet', 'sluice_sluicegate');
  run.medicine();
  run.step('sluice_boss');
}

function clearGuardhouse(run: OpeningBalanceRun) {
  run.prepare();
  run.enter('OLD_TOWN_GUARDHOUSE');
  run.step('guardhouse_tracks', 'guardhouse_watchpost');
  run.clear();
  run.step('guardhouse_courtyard', 'guardhouse_stone_bench', 'guardhouse_aid_box', 'guardhouse_front');
  run.medicine();
  run.step('guardhouse_boss');
  run.clear();
  run.step('guardhouse_exit');
}

function reachBellTower(run: OpeningBalanceRun) {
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
  run.step('c_boss');
}

function upgrade(run: OpeningBalanceRun, slot: 'WEAPON' | 'BODY', planned: number) {
  const equipment = run.save.inventory.equipment!;
  const item = equipment.items.find(i => i.id === equipment.equipped[slot])!;
  const cost = NecromanceEquipmentRules.upgradeCost(item);
  const wallet = { ...run.save.inventory.wallet };
  if (item.plusLevel !== planned - 1) return { slot, planned, wallet, cost, bought: false, reason: 'PREREQUISITE' };
  if (wallet.col < cost.col || wallet.researchRemnants < cost.remnants) {
    return { slot, planned, wallet, cost, bought: false, reason: 'UNAFFORDABLE' };
  }
  run.send({ kind: 'UPGRADE_ITEM', itemId: item.id });
  return { slot, planned, wallet, cost, bought: true };
}

export function reachOpeningBalanceCheckpoints(seed: number) {
  const run = new OpeningBalanceRun(createNecromanceGame({
    seed, worldId: 'OPENING_BALANCE_' + seed, rulesetVersion: openingBalanceTargets.A.version,
  }));
  const checkpoints = new Map<string, { save: NecromanceSave; board: ReturnType<typeof getNecromanceOpeningBoard> }>();
  const failures = new Map<string, { reason: string; save: NecromanceSave }>();
  const purchases = new Map<Gear, ReturnType<typeof upgrade>[]>();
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
    clearCollapsedRoad(run);
    checkpoint(run, 'A', 'current-ui');
    run.clear();
    run.step('exit');
    if (run.save.rules.rulesetVersion !== NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION) throw new Error('Unexpected first return version: ' + run.save.rules.rulesetVersion);
    run.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: openingBalanceTargets.B.version });
    const base = run.save;
    for (const gear of ['zero', 'standard'] as const) {
      const branch = new OpeningBalanceRun(base);
      const spending: ReturnType<typeof upgrade>[] = [];
      purchases.set(gear, spending);
      capture(branch, ['B/' + gear, 'D/' + gear], () => {
        branch.prepare();
        if (gear === 'standard') spending.push(upgrade(branch, 'WEAPON', 1), upgrade(branch, 'BODY', 1));
        clearOldSluiceV2(branch);
        checkpoint(branch, 'B', gear);
        branch.clear();
        branch.step('sluice_exit');
        clearGuardhouse(branch);
        if (gear === 'standard') spending.push(upgrade(branch, 'WEAPON', 2));
        reachBellTower(branch);
        checkpoint(branch, 'D', gear);
      });
    }
  });
  return { checkpoints, failures, purchases };
}
