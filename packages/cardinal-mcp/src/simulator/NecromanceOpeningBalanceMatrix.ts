import { NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, hasNecromanceEquipmentStage2, hasNecromanceEquipmentSystem, NECROMANCE_EQUIPMENT_SLOTS, NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION, hasNecromanceEquipmentStage1, NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION, NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION, openingGrowthRegionEfDefinition, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION } from '@necromance/cardinal-engine';
import type { NecromanceEquipmentItem } from '@necromance/cardinal-engine';
import { NECROMANCE_OPENING_GROWTH_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION, NecromanceEquipmentRules, resolveOpeningGrowth, verifyOpeningGrowthBudgets } from '@necromance/cardinal-engine';
import {
  NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION, NECROMANCE_OPENING_HUNT_VERSION,
  NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION,
  necromanceOpeningRequestRules, necromanceBarracksHuntRules, NecromanceRules,
} from '@necromance/cardinal-engine';
import { actorStats, createNecromanceGame, getNecromanceOpeningBoard, fieldTreatmentAmount, isNecromanceShopSlotUnlocked, openingShopCappedRebuildCost, projectNecromanceWorld, resolveNecromanceShopDepth, resolveNecromanceUpgradeAreaId } from '@necromance/core-runtime';
import type { NecromanceSave, Operation, OpeningBalanceCandidate } from '@necromance/core-runtime';
import {
  OpeningBalanceRun, prepareCollapsedRoad, reachGuardian, clearOldSluiceV2, clearGuardhouse,
  reachBellTower, openingBalanceTargets, upgrade, applyBudgetMaxEquipment, measureOpeningHp, type Gear,
} from './NecromanceOpeningBalanceRoutes.js';
import type { CombatPolicy, OpeningBalancePolicy } from './NecromanceOpeningBalancePolicies.js';

export const openingAreas = ['A', 'B', 'C', 'D'] as const;
export type Area = typeof openingAreas[number];
const districts = {
  A: { areaId: openingBalanceTargets.A.area, boardVersion: openingBalanceTargets.A.boardVersion },
  B: { areaId: openingBalanceTargets.B.area, boardVersion: openingBalanceTargets.B.boardVersion },
  C: { areaId: 'OLD_TOWN_GUARDHOUSE', boardVersion: NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION },
  D: { areaId: openingBalanceTargets.D.area, boardVersion: openingBalanceTargets.D.boardVersion },
};
const row = (area: Area, tile: string, definitionId: string, encounterClass: 'road' | 'boss' | 'request' = 'road', routeId = 'baseline') => ({
  area, ...districts[area], tile, definitionId, encounterClass, routeId, checkpointId: definitionId, targetId: definitionId,
  prerequisites: area === 'A' ? [] : [openingAreas[openingAreas.indexOf(area) - 1]],
  gear: area === 'A' ? ['current-ui'] as const : ['current-ui', 'zero', 'standard'] as const,
});
export const openingBattleMatrix = [
  row('A', 'wolf', 'NBO_ENCOUNTER_FIRST'),
  row('A', 'barracks', 'NBO_ENCOUNTER_SHELL'),
  row('A', 'wolf', 'NBO_ENCOUNTER_WOLF_REVISIT'),
  row('A', 'deepest', openingBalanceTargets.A.encounter, 'boss'),
  row('A', 'sluice', necromanceOpeningRequestRules.encounter.id, 'request', 'canal-rescue'),
  row('A', 'armory', necromanceBarracksHuntRules.encounter.id, 'request', 'barracks-hunt'),
  row('B', 'sluice_shell_nest', 'NBO_ENCOUNTER_SLUICE_SHELL', 'road', 'shell-branch'),
  row('B', 'sluice_patrol', 'NBO_ENCOUNTER_SLUICE_SLIME'),
  row('B', 'sluice_boss', openingBalanceTargets.B.encounter, 'boss'),
  row('C', 'guardhouse_watchpost', 'NBO_ENCOUNTER_GUARDHOUSE_WOLF'),
  row('C', 'guardhouse_narrow_alley', 'NBO_ENCOUNTER_GUARDHOUSE_WISP', 'road', 'alley-branch'),
  row('C', 'guardhouse_boss', 'NBO_ENCOUNTER_GUARDHOUSE_BOSS', 'boss'),
  row('D', 'c_front_gate', 'ENC_BELL_SHELL'),
  row('D', 'c_back_plaque2', 'ENC_BELL_WISP'),
  row('D', 'c_boss', openingBalanceTargets.D.encounter, 'boss'),
];
export const openingCompatibility = [{
  ...row('B', 'sluice_patrol', 'NBO_ENCOUNTER_SLUICE_WISP', 'road', 'legacy-sluice'),
  rulesetVersion: NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION,
  gear: ['current-ui'],
  availability: 'Legacy definition; unreachable on the current board',
}, {
  ...row('A', 'canal', 'NBO_ENCOUNTER_WISP', 'road', 'canal-revisit'),
  rulesetVersion: NECROMANCE_OPENING_HUNT_VERSION,
  availability: 'Legacy definition; unreachable on the current board (TALK)',
}];

export const expectedOpeningGrowth = {
  A: { level: 1, xp: 0, individuals: {} },
  B: { level: 5, xp: 250, individuals: { NRS_WOLF: 5, NRS_SHELL: 4 } },
  C: { level: 6, xp: 500, individuals: { NRS_WOLF: 6, NRS_SHELL: 6, NRS_SLIME: 3 } },
  D: { level: 7, xp: 650, individuals: { NRS_WOLF: 7, NRS_SHELL: 7, NRS_SLIME: 5 } },
};

type XpAward = { rewardId: string; xp: number; depth: number };
export function openingGrowth(save: NecromanceSave, awards: readonly XpAward[] = []) {
  const { hero, necromancy, rewards, highestSafeDepth } = save.progression;
  const recipients = new Map<string, { level: number; xp: number }>();
  const issues: string[] = [];
  for (const { rewardId, xp, depth } of awards) {
    const { grants, preAcquisitionOwnedIds } = rewards[rewardId];
    const expected = [['HERO', save.identity.protagonistId], ['NECROMANCY', save.identity.protagonistId],
      ...preAcquisitionOwnedIds.map(id => ['INDIVIDUAL', id])];
    if (grants.length !== expected.length) issues.push(rewardId + '/count');
    for (const [index, grant] of grants.entries()) {
      const key = grant.track + '/' + grant.recipientId;
      const before = recipients.get(key) ?? { level: 1, xp: 0 };
      const rule = NecromanceRules.grantGrowth(before, xp, depth);
      if (expected[index]?.join('/') !== key || before.level !== grant.before.level || before.xp !== grant.before.xp ||
          rule.growth.level !== grant.after.level || rule.growth.xp !== grant.after.xp ||
          rule.discardedXp !== grant.discardedXp || rule.cap !== grant.cap) issues.push(rewardId + '/' + key);
      recipients.set(key, rule.growth);
    }
  }
  const individuals = save.ownership.ownedIds.map(id => save.actors.undeadById[id]);
  for (const [key, observed] of [[`HERO/${save.identity.protagonistId}`, hero],
    [`NECROMANCY/${save.identity.protagonistId}`, necromancy],
    ...individuals.map(u => [`INDIVIDUAL/${u.individualId}`, u.growth] as const)] as const) {
    const expected = recipients.get(key) ?? { level: 1, xp: 0 };
    if (observed.level !== expected.level || observed.xp !== expected.xp) issues.push(key);
  }
  if (Object.keys(rewards).length !== awards.length) issues.push('Missing reward evidence');
  return {
    hero, necromancy, highestSafeDepth, individuals, deployed: save.ownership.deployedIds,
    resources: save.inventory.resourcesByOwner, awards: [...awards], allocationIssues: issues,
    discardedXp: Object.values(rewards).reduce((sum, r) => sum + r.grants.reduce((n, grant) => n + grant.discardedXp, 0), 0),
  };
}

class MatrixRun extends OpeningBalanceRun {
  area: Area = 'A';
  gear: Gear = 'current-ui';
  private sortie: { maxHp: number; maxSp: number; hp: number; sp: number } | undefined;
  readonly sorties: NonNullable<MatrixRun['sortie']>[] = [];
  readonly heroHp: (ReturnType<typeof measureOpeningHp> & { expeditionId: string | null; maxHp: number | null })[] = [];
  readonly medicineOpportunities: { commandId: string; treatment: number; stock: number }[] = [];
  enterGrowth: ReturnType<typeof openingGrowth> | undefined;
  purchases: ReturnType<typeof upgrade>[] = [];
  awards: XpAward[] = [];

  constructor(save: NecromanceSave, candidate: OpeningBalanceCandidate | undefined, readonly policy: OpeningBalancePolicy,
    readonly onBattle?: (run: MatrixRun, id: string) => void, readonly instrument = false, singleUndead = false) {
    super(save, candidate, singleUndead);
  }

  readonly battleDeployments: { encounterId: string; owned: number; undead: { id: string; speciesId: string; level: number }[] }[] = [];

  override send(operation: Operation) {
    const departing = operation.kind === 'OPENING_ENTER_AREA' || operation.kind === 'OPENING_MOVE';
    const before = this.save;
    const priorSortie = this.sortie;
    super.send(operation);
    const combat = this.save.combat;
    if (this.singleUndead && combat && combat.encounterId !== before.combat?.encounterId) {
      const undead = combat.participants.filter(actor => actor.role === 'UNDEAD').map(({ id }) => {
        const individual = this.save.actors.undeadById[id];
        return { id, speciesId: individual.origin.speciesId, level: individual.growth.level };
      });
      if (undead.length > 1) throw new Error('Growth battle exceeded the one-undead limit');
      this.battleDeployments.push({ encounterId: combat.encounterId, owned: this.save.ownership.ownedIds.length, undead });
    }
    const events = this.save.events.outbox.slice(before.events.outbox.length);
    for (const event of events) {
      if (event.kind === 'GROWTH_GRANTED') this.awards.push({
        rewardId: String(event.payload.rewardId), xp: this.save.combat!.definition.xp, depth: this.save.progression.highestSafeDepth,
      });
    }
    if (departing) {
      this.enterGrowth ??= openingGrowth(this.save, this.awards);
      const { maxHp, maxSp } = actorStats(this.save, this.save.identity.protagonistId, this.candidate);
      this.sortie = { maxHp, maxSp, hp: 0, sp: 0 };
      this.sorties.push(this.sortie);
    }
    if (this.instrument) {
      const hp = measureOpeningHp(before, this.save, operation, events);
      const expeditionId = before.expedition.id;
      if (hp.changes.length || hp.issues.length) {
        this.heroHp.push({ ...hp, expeditionId, maxHp: expeditionId ? priorSortie?.maxHp ?? null : null });
      }
      if (before.world?.contact && fieldTreatmentAmount(before, this.candidate) > 0) {
        const contact = projectNecromanceWorld(before, this.candidate).contact;
        if (contact && contact.medicine > 0 && contact.treatment > 0) {
          this.medicineOpportunities.push({ commandId: hp.commandId, treatment: contact.treatment, stock: contact.medicine });
        }
      }
    }
    if (operation.kind === 'OPENING_BOARD_STEP' && this.save.combat?.phase !== undefined &&
        this.save.combat.phase !== 'SETTLED' && this.save.combat.actionCount === 0) {
      const battle = this.save.combat;
      const id = this.save.story!.encounters[battle.encounterId].definitionId;
      this.onBattle?.(this, id);
    }
  }

  override fight(_policy: CombatPolicy) {
    const id = this.save.identity.protagonistId;
    return super.fight(this.policy, (before, after) => {
      if (!this.sortie) return;
      const prior = before.inventory.resourcesByOwner[id], next = after.inventory.resourcesByOwner[id];
      this.sortie.hp += Math.max(0, prior.hp - next.hp);
      for (const event of after.events.outbox.slice(before.events.outbox.length)) {
        if (event.kind === 'ACTION_RESOLVED' && event.payload.actorId === id) {
          this.sortie.sp += Number(event.payload.spCost ?? 0);
        }
      }
    });
  }
}

function start(seed: number, candidate?: OpeningBalanceCandidate) {
  return new MatrixRun(createNecromanceGame({
    seed, worldId: 'OPENING_BALANCE_' + seed, rulesetVersion: openingBalanceTargets.A.version,
  }), candidate, 'reactive');
}

type Capture = { save: NecromanceSave; purchases: MatrixRun['purchases'] };
export function reachOpeningBattleMatrix(seed: number, candidate?: OpeningBalanceCandidate) {
  const checkpoints = new Map<string, Capture>();
  const failures = new Map<string, { save: NecromanceSave; reason: string }>();
  const entries = new Map<string, ReturnType<typeof openingGrowth>>();
  const key = (id: string, gear: Gear) => id + '/' + gear;
  function capture(run: MatrixRun, id: string) {
    const spec = openingBattleMatrix.find(spec => spec.definitionId === id);
    const board = getNecromanceOpeningBoard(run.save);
    const version = spec?.area === 'A' ? openingBalanceTargets.A.version
      : run.gear === 'current-ui' ? NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION : openingBalanceTargets.B.version;
    if (!spec || spec.area !== run.area || board?.areaId !== spec.areaId ||
        board.boardVersion !== spec.boardVersion || board.current !== spec.tile || run.save.rules.rulesetVersion !== version) {
      throw new Error('Unexpected matrix checkpoint ' + id);
    }
    const checkpoint = key(id, run.gear);
    if (!checkpoints.has(checkpoint)) checkpoints.set(checkpoint, { save: run.save, purchases: [...run.purchases] });
  }
  function fork(parent: MatrixRun, gear = parent.gear, targetId?: string) {
    const run = new MatrixRun(parent.save, candidate, 'reactive', (run, id) => {
      if (targetId === undefined || id === targetId) capture(run, id);
    });
    run.area = parent.area;
    run.gear = gear;
    run.purchases = [...parent.purchases];
    run.awards = [...parent.awards];
    return run;
  }
  function attempt(run: MatrixRun, ids: string[], fn: () => void) {
    try { fn(); }
    catch (error) {
      for (const id of ids) {
        const checkpoint = key(id, run.gear);
        if (!checkpoints.has(checkpoint)) failures.set(checkpoint, { save: run.save, reason: String(error) });
      }
    }
  }
  const ids = (area: Area) => openingBattleMatrix.filter(spec => spec.area === area).map(spec => spec.definitionId);
  const base = fork(start(seed, candidate));
  attempt(base, ids('A'), () => {
    prepareCollapsedRoad(base);
    reachGuardian(base, () => {
      for (const request of [necromanceOpeningRequestRules, necromanceBarracksHuntRules]) {
        const branch = fork(base, base.gear, request.encounter.id);
        attempt(branch, [request.encounter.id], () => {
          branch.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: request.id });
          branch.prepare();
          branch.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
          branch.step('wolf');
          branch.clear();
          branch.step('refuge');
          branch.send({ kind: 'RECOVER' });
          branch.step(request === necromanceBarracksHuntRules ? 'barracks' : 'canal');
          if (branch.save.combat && branch.save.combat.phase !== 'SETTLED') branch.clear();
          branch.step(request.tileId);
        });
      }
    });
    base.clear();
    base.step('exit');
  });
  if (base.enterGrowth) entries.set('A/current-ui', base.enterGrowth);
  for (const gear of ['current-ui', 'zero', 'standard'] as const) {
    const run = fork(base, gear);
    attempt(run, openingAreas.slice(1).flatMap(ids), () => {
      if (gear !== 'current-ui') run.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: openingBalanceTargets.B.version });
      run.prepare();
      if (gear === 'standard') run.purchases.push(upgrade(run, 'WEAPON', 1), upgrade(run, 'BODY', 1));
      run.area = 'B';
      run.enterGrowth = undefined;
    run.heroHp.length = 0;
    run.medicineOpportunities.length = 0;
      clearOldSluiceV2(run, () => {
        const branch = fork(run);
        attempt(branch, ['NBO_ENCOUNTER_SLUICE_SHELL'], () => branch.step('sluice_shell_nest'));
      });
      entries.set('B/' + gear, run.enterGrowth!);
      run.step('sluice_boss');
      run.clear();
      run.step('sluice_exit');
      run.area = 'C';
      run.enterGrowth = undefined;
    run.heroHp.length = 0;
    run.medicineOpportunities.length = 0;
      clearGuardhouse(run, () => {
        const branch = fork(run);
        attempt(branch, ['NBO_ENCOUNTER_GUARDHOUSE_WISP'], () => branch.step('guardhouse_narrow_alley'));
      });
      entries.set('C/' + gear, run.enterGrowth!);
      if (gear === 'standard') run.purchases.push(upgrade(run, 'WEAPON', 2));
      run.area = 'D';
      run.enterGrowth = undefined;
    run.heroHp.length = 0;
    run.medicineOpportunities.length = 0;
      reachBellTower(run);
      entries.set('D/' + gear, run.enterGrowth!);
      run.step('c_boss');
    });
    if (run.enterGrowth) entries.set(run.area + '/' + gear, run.enterGrowth);
  }
  return { checkpoints, failures, entries };
}

export function runOpeningSegments(seed: number, policy: OpeningBalancePolicy, gear: Gear, candidate?: OpeningBalanceCandidate) {
  const run = new MatrixRun(start(seed, candidate).save, candidate, policy, undefined, true);
  const results = [];
  for (const area of openingAreas) {
    run.sorties.length = 0;
    run.enterGrowth = undefined;
    run.heroHp.length = 0;
    run.medicineOpportunities.length = 0;
    const firstEvent = run.save.events.nextSeq;
    let outcome = 'VICTORY', reason: string | undefined;
    try {
      if (area === 'A') {
        prepareCollapsedRoad(run);
        reachGuardian(run);
        run.clear();
        run.step('exit');
      } else if (area === 'B') {
        if (gear !== 'current-ui') run.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: openingBalanceTargets.B.version });
        run.prepare();
        if (gear === 'standard') run.purchases.push(upgrade(run, 'WEAPON', 1), upgrade(run, 'BODY', 1));
        clearOldSluiceV2(run);
        run.step('sluice_boss');
        run.clear();
        run.step('sluice_exit');
      } else if (area === 'C') {
        clearGuardhouse(run);
      } else {
        if (gear === 'standard') run.purchases.push(upgrade(run, 'WEAPON', 2));
        reachBellTower(run);
        run.step('c_boss');
        run.clear();
        run.step('c_exit');
      }
    } catch (error) {
      reason = String(error);
      outcome = /^Error: Route battle ended with (DEFEAT|RETREAT|ABORT) at /.exec(reason)?.[1] ?? 'ERROR';
    }
    const medicine = run.save.events.outbox.filter(e => e.seq >= firstEvent && e.kind === 'WORLD_MEDICINE_USED');
    const hpLossContributionBySource: Record<string, number> = {};
    for (const row of run.heroHp) {
      if (row.maxHp === null) continue;
      for (const change of row.changes) {
        if (change.delta < 0 && change.source !== 'equipmentAdjustment') {
          hpLossContributionBySource[change.source] = (hpLossContributionBySource[change.source] ?? 0) - change.delta / row.maxHp;
        }
      }
    }
    const spContribution = run.sorties.reduce((sum, s) => sum + s.sp / s.maxSp, 0);
    results.push({
      seed, policy, gear, area, outcome, reason, started: run.sorties.length > 0, entry: run.enterGrowth as ReturnType<typeof openingGrowth> | undefined,
      sorties: [...run.sorties], attrition: run.sorties.reduce((sum, s) => sum + s.hp / s.maxHp + s.sp / s.maxSp, 0),
      medicine: medicine.length, restored: medicine.reduce((sum, e) => sum + Number(e.payload.restored), 0),
      purchases: [...run.purchases],
      instrumentation: {
        heroHp: [...run.heroHp], hpLossContributionBySource,
        spContribution,
        measuredAttrition: Object.values(hpLossContributionBySource).reduce((sum, contribution) => sum + contribution, spContribution),
        medicineOpportunities: [...run.medicineOpportunities], medicineUses: medicine.length,
      },
    });
    if (outcome !== 'VICTORY') break;
  }
  return results;
}

export const openingGrowthBossMatrix = openingBattleMatrix.filter(spec => spec.encounterClass === 'boss').map(spec => ({
  ...spec, routeId: resolveOpeningGrowth(spec.areaId as Parameters<typeof resolveOpeningGrowth>[0]).routeId,
  gear: ['zero', 'budget-max'] as const,
}));

export type GrowthRouteArea = Area | 'E' | 'F';
export type RegionGRouteArea = GrowthRouteArea | 'G';
type GrowthBossSpec = {
  area: GrowthRouteArea;
  areaId: string;
  boardVersion: string;
  tile: string;
  definitionId: string;
  encounterClass: 'boss';
  routeId: string;
  defaultRounds?: number;
  gear: readonly ['zero', 'budget-max'];
};
export type RegionGBossSpec = Omit<GrowthBossSpec, 'area'> & { area: RegionGRouteArea };
export const regionEfGrowthBossMatrix: readonly GrowthBossSpec[] = [
  ...openingGrowthBossMatrix as unknown as GrowthBossSpec[],
  {
    area: 'E',
    areaId: 'COLLAPSED_BARRACKS',
    boardVersion: NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION,
    tile: 'barracks_boss',
    definitionId: 'ENC_BARRACKS_BOSS',
    encounterClass: 'boss',
    routeId: resolveOpeningGrowth('COLLAPSED_BARRACKS').routeId,
    gear: ['zero', 'budget-max'],
  },
  {
    area: 'F',
    areaId: 'INNER_OSSUARY',
    boardVersion: NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION,
    tile: 'ossuary_boss',
    definitionId: 'ENC_OSSUARY_BOSS',
    encounterClass: 'boss',
    routeId: resolveOpeningGrowth('INNER_OSSUARY').routeId,
    gear: ['zero', 'budget-max'],
  },
];
export const regionGGrowthBossMatrix: readonly RegionGBossSpec[] = [
  ...regionEfGrowthBossMatrix,
  {
    area: 'G',
    areaId: 'EXECUTION_HALL',
    boardVersion: NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION,
    tile: 'execution_boss',
    definitionId: 'ENC_EXECUTION_HALL_BOSS',
    encounterClass: 'boss',
    routeId: 'P0_EXECUTION_HALL',
    defaultRounds: 1,
    gear: ['zero', 'budget-max'],
  },
];

type GrowthGear = typeof openingGrowthBossMatrix[number]['gear'][number];

export type BudgetDiagnosticPurchase =
  ReturnType<typeof NecromanceEquipmentRules.upgradeCost> & { slot: NecromanceEquipmentItem['slot']; kind?: 'BUY' | 'UPGRADE' };

export function diagnoseAffordableAtBoss(
  save: NecromanceSave,
  candidate?: OpeningBalanceCandidate,
): {
  affordableAtBoss: BudgetDiagnosticPurchase[];
  walletBefore: NecromanceSave['inventory']['wallet'];
  walletAfter: NecromanceSave['inventory']['wallet'];
} {
  const wallet = { ...save.inventory.wallet };
  const equipment = save.inventory.equipment;
  const items = equipment
    ? Object.values(equipment.equipped).map(id => ({ ...equipment.items.find(item => item.id === id)! }))
    : [];
  const additional: BudgetDiagnosticPurchase[] = [];
  const version = save.rules.rulesetVersion;
  const areaId = hasNecromanceEquipmentStage1(version) ? resolveNecromanceUpgradeAreaId(save) : undefined;

  if (hasNecromanceEquipmentStage2(version)) {
    if (equipment && hasNecromanceEquipmentSystem(version)) {
      const depth = resolveNecromanceShopDepth(save);
      const shopCost = NecromanceEquipmentRules.shopPrice(depth);
      for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
        if (!isNecromanceShopSlotUnlocked(save, slot)) continue;
        const idx = items.findIndex(item => item.slot === slot);
        if (idx < 0 || items[idx].equipmentClass !== 'WORN') continue;
        if (wallet.col < shopCost) continue;
        wallet.col -= shopCost;
        items[idx] = NecromanceEquipmentRules.buildItem({
          id: `DIAG_SHOP_${slot}_${depth}`,
          slot,
          archetype: 'BASTION',
          rarity: 'COMMON',
          depth,
          plusLevel: 0,
          equipmentClass: 'SHOP',
          rulesetVersion: version,
        });
        additional.push({ kind: 'BUY', slot, col: shopCost, remnants: 0, nextPlusLevel: 0 });
      }
      const nextStage2Upgrade = () => items
        .filter(item => item.equipmentClass !== 'WORN')
        .flatMap(item => {
          const cap = NecromanceEquipmentRules.maxPlusFor(item, version, areaId);
          if (item.plusLevel >= cap) return [];
          const cost = NecromanceEquipmentRules.upgradeCost(item, version, areaId);
          return cost.col <= wallet.col && cost.remnants <= wallet.researchRemnants ? [{ item, cost }] : [];
        })
        .sort((a, b) => a.cost.remnants - b.cost.remnants || a.cost.col - b.cost.col || a.item.slot.localeCompare(b.item.slot))[0];
      for (let next = nextStage2Upgrade(); next; next = nextStage2Upgrade()) {
        const { item, cost } = next;
        wallet.col -= cost.col;
        wallet.researchRemnants -= cost.remnants;
        item.plusLevel = cost.nextPlusLevel;
        additional.push({ kind: 'UPGRADE', slot: item.slot, ...cost });
      }
    }
    return { affordableAtBoss: additional, walletBefore: save.inventory.wallet, walletAfter: wallet };
  }

  const simulatedUpgrades = new Set<string>();
  const nextLegacyUpgrade = () => items.flatMap(item => {
    const cap = NecromanceEquipmentRules.maxPlusFor(item, version, areaId);
    const cost = item.plusLevel < cap
      ? NecromanceEquipmentRules.upgradeCost(item, version, areaId)
      : simulatedUpgrades.has(item.id) ? undefined : openingShopCappedRebuildCost(save, item, candidate);
    return cost && cost.col <= wallet.col && cost.remnants <= wallet.researchRemnants ? [{ item, cost }] : [];
  }).sort((a, b) => a.cost.remnants - b.cost.remnants || a.cost.col - b.cost.col || a.item.slot.localeCompare(b.item.slot))[0];
  for (let next = nextLegacyUpgrade(); next; next = nextLegacyUpgrade()) {
    const { item, cost } = next;
    wallet.col -= cost.col;
    wallet.researchRemnants -= cost.remnants;
    simulatedUpgrades.add(item.id);
    item.plusLevel = cost.nextPlusLevel;
    additional.push({ slot: item.slot, ...cost });
  }
  return { affordableAtBoss: additional, walletBefore: save.inventory.wallet, walletAfter: wallet };
}

export function runOpeningGrowthRoute(seed: number, gear: GrowthGear, onBoss: (save: NecromanceSave, area: GrowthRouteArea, before: NecromanceSave) => void, candidate?: OpeningBalanceCandidate, singleUndead = false,
  verifyEnd?: (save: NecromanceSave) => boolean, soloFinalD = false, stopAfterA = false,
  observeRoadBattle?: (save: NecromanceSave, id: string) => void, rulesetVersion: typeof NECROMANCE_OPENING_GROWTH_VERSION | typeof NECROMANCE_OPENING_BALANCED_VERSION | typeof NECROMANCE_OPENING_GUARDIAN_GATE_VERSION | typeof NECROMANCE_OPENING_REGION_EF_VERSION | typeof NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION | typeof NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION = NECROMANCE_OPENING_GROWTH_VERSION) {
  const equipmentVersion = rulesetVersion === NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION
    ? NECROMANCE_EQUIPMENT_STAGE2_VERSION
    : rulesetVersion === NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION
    ? NECROMANCE_EQUIPMENT_STAGE1_VERSION
    : rulesetVersion === NECROMANCE_OPENING_REGION_EF_VERSION
    ? NECROMANCE_EQUIPMENT_REGION_EF_VERSION
    : rulesetVersion === NECROMANCE_OPENING_GUARDIAN_GATE_VERSION
    ? NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION
    : rulesetVersion === NECROMANCE_OPENING_BALANCED_VERSION
    ? NECROMANCE_EQUIPMENT_BALANCED_VERSION : NECROMANCE_EQUIPMENT_GROWTH_VERSION;
  const isRegionEf = rulesetVersion === NECROMANCE_OPENING_REGION_EF_VERSION || rulesetVersion === NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION || rulesetVersion === NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION;
  const bossMatrix: readonly GrowthBossSpec[] = isRegionEf ? regionEfGrowthBossMatrix : (openingGrowthBossMatrix as unknown as GrowthBossSpec[]);
  const activeBudgets = isRegionEf ? regionEfGrowthBudgets : growthBudgets;
  const run = new MatrixRun(createNecromanceGame({
    seed, worldId: 'OPENING_GROWTH_' + seed, rulesetVersion,
  }, candidate), candidate, 'reactive', observeRoadBattle && ((run, id) => observeRoadBattle(run.save, id)), true, singleUndead);
  const rounds = [];
  const entries = [];
  const input = run.save.receipts.initial;
  type Wallet = NecromanceSave['inventory']['wallet'];
  type Purchase = BudgetDiagnosticPurchase;
  const purchases: (Purchase & { area: GrowthRouteArea; round: number; wallet: Wallet })[] = [];
  const budgetDiagnostics: { area: GrowthRouteArea; affordableAtBoss: Purchase[]; walletBefore: Wallet; walletAfter: Wallet }[] = [];
  let failure: { area: GrowthRouteArea; round: number; reason: string; encounter?: string } | undefined;

  const road = () => {
    run.prepare();
    run.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    run.step('wolf');
    run.clear();
    run.step('refuge');
    run.send({ kind: 'RECOVER' });
  };
  const fightBoss = (spec: GrowthBossSpec) => {
    const before = run.save;
    run.step(spec.tile);
    const save = run.save;
    const board = getNecromanceOpeningBoard(save, candidate);
    if (board?.areaId !== spec.areaId || board.current !== spec.tile || !save.combat ||
        save.story?.encounters[save.combat.encounterId]?.definitionId !== spec.definitionId ||
        save.combat.phase === 'SETTLED' || save.combat.actionCount !== 0 ||
        save.rules.rulesetVersion !== (spec.area === 'A' ? rulesetVersion : equipmentVersion) ||
        (save.inventory.equipment?.items.some(item => item.plusLevel > 0) ?? false) && gear === 'zero') {
      throw new Error('Invalid growth boss checkpoint: ' + spec.definitionId);
    }
    if (candidate && gear === 'budget-max') {
      budgetDiagnostics.push({ area: spec.area, ...diagnoseAffordableAtBoss(save, candidate) });
    }
    onBoss(save, spec.area, before);
    run.clear();
  };

  for (const spec of bossMatrix) {
    const { area } = spec;
    const config = resolveOpeningGrowth(spec.areaId as Parameters<typeof resolveOpeningGrowth>[0]);
    if (area === 'A' || area === 'B' || area === 'C' || area === 'D') run.area = area;
    entries.push({ area, ...run.save.progression.hero });
    for (let round = 1; round <= config.targetRuns; round++) {
      const before = run.save;
      const final = round === config.targetRuns;
      try {
        if (round === 1 && (before.progression.hero.level !== config.entryLevel || ((area === 'A' || area === 'B' || area === 'C' || area === 'D') && before.progression.hero.xp !== 0))) {
          throw new Error('Unexpected growth entry level: ' + area);
        }
        if (area === 'B' && round === 1) run.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: equipmentVersion });
        if (area !== 'A' && final && gear === 'budget-max') {
          const isStage2 = hasNecromanceEquipmentStage2(run.save.rules.rulesetVersion);
          for (const record of applyBudgetMaxEquipment(run, candidate)) {
            const { kind, ...rest } = record;
            purchases.push({ area, round, ...rest, ...(isStage2 ? { kind } : {}) });
          }
        }
        if (area === 'A') {
          if (round === 1) {
            prepareCollapsedRoad(run);
            run.clear('ACQUIRE');
            run.step('bridge', 'exit');
          } else {
            const request = round === 3 ? necromanceOpeningRequestRules : round === 4 ? necromanceBarracksHuntRules : undefined;
            if (request) run.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: request.id });
            road();
            if (request) {
              run.step(request.entryFrom);
              if (request === necromanceBarracksHuntRules) run.clear();
              run.step(request.tileId);
              run.clear();
              run.step('exit');
            } else {
              run.step('wagon', 'cistern');
              if (final) { fightBoss(spec); }
              run.step('exit');
            }
          }
        } else if (area === 'B') {
          run.prepare();
          run.enter('OLD_SLUICE');
          run.step('sluice_approach_east', 'sluice_patrol');
          run.clear(round === 1 ? 'ACQUIRE' : 'MATERIAL');
          run.step('sluice_drain_walk', 'sluice_cabinet', 'sluice_sluicegate');
          if (final) { run.medicine(); fightBoss(spec); }
          run.step('sluice_exit');
        } else if (area === 'C') {
          run.prepare();
          run.enter('OLD_TOWN_GUARDHOUSE');
          run.step('guardhouse_tracks', 'guardhouse_watchpost');
          run.clear();
          run.step('guardhouse_courtyard');
          if (round === 1) run.step('guardhouse_stone_bench', 'guardhouse_aid_box');
          else { run.step('guardhouse_narrow_alley'); run.clear(); run.step('guardhouse_locked_store'); }
          run.step('guardhouse_front');
          if (final) { run.medicine(); fightBoss(spec); }
          run.step('guardhouse_exit');
        } else if (area === 'D') {
          run.prepare(soloFinalD && final);
          run.enter('BELL_TOWER_RUINS');
          run.step('c_approach', 'c_front_gate');
          run.clear();
          if (final) {
            run.step('c_aidbox', 'c_mid_plaza', 'c_back_entrance', 'c_back_plaque2');
            run.clear();
            run.step('c_back_ossuary', 'c_top_front');
            run.medicine();
            fightBoss(spec);
          } else run.step('c_plaque1', 'c_mid_plaza', 'c_front_landing', 'c_plaque3', 'c_front_store', 'c_top_front');
          run.step('c_exit');
        } else if (area === 'E') {
          run.prepare();
          run.enter('COLLAPSED_BARRACKS');
          run.step('barracks_survey', 'barracks_fight');
          run.clear();
          run.step('barracks_trace');
          if (round === 1) {
            run.step('barracks_med', 'barracks_exit');
          } else if (round === 3) {
            run.step('barracks_direct');
            run.clear();
            run.step('barracks_banner', 'barracks_gate', 'barracks_exit');
          } else {
            run.step('barracks_med', 'barracks_rest', 'barracks_rear');
            run.clear();
            run.step('barracks_gate');
            if (final) { run.medicine(); fightBoss(spec); }
            run.step('barracks_exit');
          }
        } else {
          run.prepare();
          run.enter('INNER_OSSUARY');
          run.step('ossuary_survey', 'ossuary_fight');
          run.clear();
          run.step('ossuary_trace');
          if (round === 1) {
            run.step('ossuary_med', 'ossuary_exit');
          } else if (round === 3) {
            run.step('ossuary_direct');
            run.clear();
            run.step('ossuary_ward');
            run.clear();
            run.step('ossuary_banner', 'ossuary_gate', 'ossuary_exit');
          } else {
            run.step('ossuary_med', 'ossuary_rest', 'ossuary_rear');
            run.clear();
            run.step('ossuary_gate');
            if (final) { run.medicine(); fightBoss(spec); }
            run.step('ossuary_exit');
          }
        }
        const victories = Object.entries(run.save.story!.encounters).filter(([id, encounter]) =>
          !before.story!.encounters[id] && encounter.outcome === 'VICTORY').map(([, encounter]) => encounter.definitionId);
        if (JSON.stringify(victories) !== JSON.stringify(config.runs[round - 1])) {
          throw new Error('Growth route encounters differ: ' + victories.join(', '));
        }
      } catch (error) {
        const reason = String(error);
        const id = run.save.combat?.encounterId;
        failure = { area, round, reason, ...(candidate?.diff.encounterScales && id && {
          encounter: run.save.story?.encounters[id]?.definitionId,
        }) };
      }
      const events = run.save.events.outbox.slice(before.events.outbox.length);
      const awards = run.awards.filter(award => !before.progression.rewards[award.rewardId]);
      const xp = awards.reduce((sum, award) => sum + award.xp, 0);
      if (!failure && xp !== activeBudgets.find(row => row.area === spec.areaId)!.runs[round - 1]) {
        failure = { area, round, reason: 'Received XP differs from growth budget: ' + xp };
      }
      rounds.push({
        area, round, hero: run.save.progression.hero, xp, awards, walletBefore: before.inventory.wallet, walletAfter: run.save.inventory.wallet,
        owned: run.save.ownership.ownedIds.length, deployed: run.save.ownership.deployedIds.length,
        commands: run.save.receipts.commands.slice(before.receipts.commands.length),
        events: events.filter(event => /REQUEST|ACQUISITION|UPGRADE|EQUIPMENT|SUPPLY/.test(event.kind)),
        hp: run.heroHp.splice(0), medicine: run.medicineOpportunities.splice(0),
      });
      if (failure) break;
    }
    if (failure || stopAfterA) break;
  }
  return { seed, gear, input, entries, rounds, purchases, failure, ...(candidate && { budgetDiagnostics }),
    ...(singleUndead && { battleDeployments: run.battleDeployments, endReplay: verifyEnd?.(run.save) }) };
}

const growthBudgets = verifyOpeningGrowthBudgets();
const regionEfGrowthBudgets = verifyOpeningGrowthBudgets(openingGrowthRegionEfDefinition);
