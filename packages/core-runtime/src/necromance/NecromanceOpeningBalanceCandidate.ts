import {
  OPENING_GROWTH_COMPARISON_VERSION, openingGrowthIncrement, openingGrowthAttackLink, hasNecromanceOpeningGrowth,
  NECROMANCE_OPENING_GROWTH_VERSION, canonicalJson, sha256, MASTER_PROVENANCE, NecromanceEquipmentRules, NecromanceRules, NecromanceExecutionRules,
  NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION,
  NECROMANCE_OPENING_BALANCED_VERSION, hasNecromanceOpeningBalance,
  NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, necromanceOldSluiceAreaRulesV2, necromanceBellTowerMidbossRules,
} from '@necromance/cardinal-engine';
import type { NecromanceEquipmentItem, NecromanceEquipmentSlot, OpeningEncounterTuning, OpeningGrowthComparison } from '@necromance/cardinal-engine';
import type { NecromanceSave } from './NecromanceState.js';

type EncounterDiff = Partial<Pick<OpeningEncounterTuning, 'hpBps' | 'attackBps'>>;
type BellDiff = EncounterDiff & Partial<Pick<OpeningEncounterTuning, 'actionPattern' | 'windupCounts'>>;
type BreakDiff = Readonly<Partial<{ potencyBps: number; wait: number; spCost: number }>>;
const shopUnlockBoss = {
  A: 'NBO_ENCOUNTER_GUARDIAN',
  B: 'NBO_ENCOUNTER_SLUICE_BOSS',
  C: 'NBO_ENCOUNTER_GUARDHOUSE_BOSS',
} as const;
type ShopUnlocks = Readonly<Record<NecromanceEquipmentSlot, keyof typeof shopUnlockBoss>>;
const defaultShopUnlocks: ShopUnlocks = { WEAPON: 'A', BODY: 'A', HEAD: 'B', ARM: 'B', ACCESSORY: 'C' };
export type OpeningBalanceDiff = Readonly<{
  B?: EncounterDiff;
  D?: BellDiff;
  break?: BreakDiff;
  commonStepBps?: number;
  shopEquipmentComparison?: true;
  shopLadder?: Readonly<{ shopScaleBps: 10000 | 8500 | 7000 | 5500; unlockAfter?: ShopUnlocks }>;
  encounterScales?: Readonly<Record<string, Readonly<{ hpBps: number; attackBps: number }>>>;
  growth?: OpeningGrowthComparison;
  guardianGate?: 'ALL_CLUES_AND_GROWTH_BUDGET';
}>;

const openingEncounterScaleIds: readonly string[] = [
  'NBO_ENCOUNTER_FIRST', 'NBO_ENCOUNTER_WOLF_REVISIT', 'NBO_ENCOUNTER_SHELL',
  'NBO_ENCOUNTER_CANAL_RESCUE', 'NBO_ENCOUNTER_BARRACKS_HUNT', 'NBO_ENCOUNTER_GUARDIAN',
];

const breakAbility = NecromanceRules.ability('NRA_HERO_BREAK');
const b = necromanceOldSluiceAreaRulesV2.encounters.NBO_ENCOUNTER_SLUICE_BOSS.combat;
const d = necromanceBellTowerMidbossRules.encounter.combat;
export const openingBalanceBaseline = Object.freeze({
  initialVersion: NECROMANCE_OPENING_MONSTER_VARIETY_VERSION,
  returnVersion: NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION,
  equipmentVersion: NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION,
  bindings: Object.freeze([
    NECROMANCE_OPENING_MONSTER_VARIETY_VERSION,
    NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION,
    NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION,
  ].map(version => Object.freeze(NecromanceExecutionRules.binding(version)))),
  masterDataDigest: MASTER_PROVENANCE.masterDataDigest,
  B: Object.freeze({ ...b }),
  D: Object.freeze({ ...d, actionPattern: Object.freeze([...d.actionPattern]) }),
  break: Object.freeze({ potencyBps: breakAbility.potencyBps, wait: breakAbility.nextWait, spCost: breakAbility.spCost }),
  commonStepBps: NecromanceEquipmentRules.snapshot().rarityRules.COMMON.stepBps,
});

function normalize<T extends object>(patch: T | undefined, baseline: object, keys: readonly string[]): T | undefined {
  if (patch === undefined) return undefined;
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Invalid candidate patch');
  const entries = Object.keys(patch).sort().map(key => [key, Reflect.get(patch, key)] as const).filter(([key, value]) => {
    if (!keys.includes(key)) throw new Error('Unsupported candidate parameter: ' + key);
    const valid = key === 'actionPattern'
      ? Array.isArray(value) && value.length > 0 && value.length <= 32 && [...value].every(action => action === 'ATTACK' || action === 'HEAVY')
      : typeof value === 'number' && Number.isSafeInteger(value) && value >= (key === 'spCost' ? 0 : 1) && value <= 100000;
    if (!valid) throw new Error('Invalid candidate parameter: ' + key);
    return canonicalJson(value) !== canonicalJson(Reflect.get(baseline, key));
  });
  if (!entries.length) return undefined;
  return Object.freeze(Object.fromEntries(entries.map(([key, value]) =>
    [key, Array.isArray(value) ? Object.freeze([...value]) : value]))) as T;
}

export class OpeningBalanceCandidate {
  readonly diff: OpeningBalanceDiff;
  readonly id: string;

  constructor(diff: OpeningBalanceDiff) {
    if (!diff || typeof diff !== 'object' || Array.isArray(diff)) throw new Error('Invalid candidate diff');
    for (const key of Object.keys(diff)) {
      if (!['B', 'D', 'break', 'commonStepBps', 'growth', 'shopEquipmentComparison', 'shopLadder', 'encounterScales', 'guardianGate'].includes(key)) throw new Error('Unsupported candidate group: ' + key);
    }
    if (Object.hasOwn(diff, 'guardianGate') &&
        (diff.guardianGate !== 'ALL_CLUES_AND_GROWTH_BUDGET' || Object.keys(diff).length !== 1)) {
      throw new Error('Invalid guardian gate comparison');
    }
    const stepDiff = diff.commonStepBps === undefined ? undefined :
      normalize({ commonStepBps: diff.commonStepBps }, openingBalanceBaseline, ['commonStepBps']);
    const B = normalize(diff.B, openingBalanceBaseline.B, ['hpBps', 'attackBps']);
    const D = normalize(diff.D, openingBalanceBaseline.D, ['hpBps', 'attackBps', 'actionPattern', 'windupCounts']);
    const heroBreak = normalize(diff.break, openingBalanceBaseline.break, ['potencyBps', 'wait', 'spCost']);
    const step = stepDiff?.commonStepBps;
    const growth = diff.growth;
    if (growth && (growth.version !== OPENING_GROWTH_COMPARISON_VERSION ||
        Object.entries(growth).some(([key, value]) => key === 'version' ? false :
          key === 'curve' ? value !== 'anchored' && value !== 'floor' :
          key === 'heroHpIncrementBps' ? value !== 5000 && value !== 2500 :
          key === 'bossHpScaleBps' ? typeof value !== 'number' || !Number.isSafeInteger(value) || value === 10000 || value < (diff.encounterScales ? 1000 : 10001) || value > 1000000 :
          !['heroHp', 'heroPatk', 'undeadPatk', 'linkAtk', 'bellBonus'].includes(key) || value !== true) ||
        growth.bellBonus && !growth.curve || growth.curve && growth.bossHpScaleBps !== undefined ||
        growth.heroHp && growth.heroHpIncrementBps !== undefined || B || D || heroBreak || step !== undefined)) {
      throw new Error('Invalid opening growth comparison');
    }
    if (diff.shopEquipmentComparison !== undefined && (diff.shopEquipmentComparison !== true || !growth)) {
      throw new Error('Invalid shop equipment comparison');
    }
    const ladder = diff.shopLadder;
    if (ladder !== undefined && (!diff.shopEquipmentComparison || !ladder ||
        typeof ladder !== 'object' || Array.isArray(ladder) ||
        Object.keys(ladder).some(key => key !== 'shopScaleBps' && key !== 'unlockAfter') ||
        !Object.hasOwn(ladder, 'shopScaleBps') ||
        ![10000, 8500, 7000, 5500].includes(ladder.shopScaleBps))) {
      throw new Error('Invalid shop ladder comparison');
    }
    const unlockAfter = ladder?.unlockAfter;
    if (unlockAfter !== undefined && (!unlockAfter || typeof unlockAfter !== 'object' ||
        Array.isArray(unlockAfter) || Object.keys(unlockAfter).length !== Object.keys(defaultShopUnlocks).length ||
        Object.keys(defaultShopUnlocks).some(slot => !Object.hasOwn(unlockAfter, slot) ||
          !['A', 'B', 'C'].includes(unlockAfter[slot as NecromanceEquipmentSlot])))) {
      throw new Error('Invalid shop ladder unlocks');
    }
    if (diff.encounterScales !== undefined &&
        (!diff.encounterScales || typeof diff.encounterScales !== 'object' || Array.isArray(diff.encounterScales))) {
      throw new Error('Invalid opening encounter scales');
    }
    const encounterScales = diff.encounterScales && Object.fromEntries(
      Object.entries(diff.encounterScales).map(([id, scale]) => {
        if (!growth || !openingEncounterScaleIds.includes(id) ||
            !scale || Object.keys(scale).length !== 2 ||
            ![scale.hpBps, scale.attackBps].every(value => Number.isSafeInteger(value) && value >= 100 && value <= 100000)) {
          throw new Error('Invalid opening encounter scale: ' + id);
        }
        return [id, Object.freeze({ hpBps: scale.hpBps, attackBps: scale.attackBps })] as const;
      }).filter(([, scale]) => scale.hpBps !== 10000 || scale.attackBps !== 10000),
    );
    this.diff = Object.freeze({
      ...(encounterScales && Object.keys(encounterScales).length && { encounterScales: Object.freeze(encounterScales) }),
      ...(diff.shopEquipmentComparison && { shopEquipmentComparison: true }),
      ...(ladder && { shopLadder: Object.freeze({
        shopScaleBps: ladder.shopScaleBps,
        ...(unlockAfter && canonicalJson(unlockAfter) !== canonicalJson(defaultShopUnlocks) &&
          { unlockAfter: Object.freeze({ ...unlockAfter }) }),
      }) }),
      ...(diff.guardianGate && { guardianGate: diff.guardianGate }),
      ...(growth && { growth: Object.freeze({ ...growth }) }),
      ...(B && { B }), ...(D && { D }), ...(heroBreak && { break: heroBreak }),
      ...(step !== undefined && step !== openingBalanceBaseline.commonStepBps && { commonStepBps: step }),
    });
    const baseline = diff.guardianGate ? NecromanceExecutionRules.binding(NECROMANCE_OPENING_BALANCED_VERSION) :
      growth ? NecromanceExecutionRules.binding(NECROMANCE_OPENING_GROWTH_VERSION) : openingBalanceBaseline;
    this.id = sha256(canonicalJson({ baseline, diff: this.diff }));
    Object.freeze(this);
  }
}

// Only a command's fresh working copy is bound. The binding is absent from save JSON.
const commandCandidates = new WeakMap<NecromanceSave, OpeningBalanceCandidate>();
export const openingBalanceCandidateFor = (save: NecromanceSave) => commandCandidates.get(save);
export function withOpeningBalanceCommand(save: NecromanceSave, candidate: OpeningBalanceCandidate, execute: () => void) {
  const versions: readonly string[] = [openingBalanceBaseline.initialVersion, openingBalanceBaseline.returnVersion, openingBalanceBaseline.equipmentVersion];
  const compatible = candidate.diff.guardianGate
    ? save.receipts.initial.rulesetVersion === NECROMANCE_OPENING_BALANCED_VERSION && hasNecromanceOpeningBalance(save.rules.rulesetVersion)
    : candidate.diff.growth
    ? save.receipts.initial.rulesetVersion === NECROMANCE_OPENING_GROWTH_VERSION && hasNecromanceOpeningGrowth(save.rules.rulesetVersion)
    : save.receipts.initial.rulesetVersion === openingBalanceBaseline.initialVersion && versions.includes(save.rules.rulesetVersion);
  if (!compatible) {
    throw new Error('Opening balance candidate baseline version mismatch');
  }
  commandCandidates.set(save, candidate);
  try { execute(); } finally { commandCandidates.delete(save); }
}

export function openingBalanceBreakOverride(abilityId: string, candidate?: OpeningBalanceCandidate) {
  const override = abilityId === 'NRA_HERO_BREAK' ? candidate?.diff.break : undefined;
  return override && {
    potencyBps: override.potencyBps ?? breakAbility.potencyBps,
    nextWait: override.wait ?? breakAbility.nextWait,
    spCost: override.spCost ?? breakAbility.spCost,
  };
}

/** Use the shipped formula with an execution-local ability lookup. */
export function openingBalanceAbilityRules(abilityId: string, candidate?: OpeningBalanceCandidate) {
  const override = openingBalanceBreakOverride(abilityId, candidate);
  const growth = candidate?.diff.growth;
  if (!override && !growth) return NecromanceRules;
  return class extends NecromanceRules {
    static override heroStats(level: number, depth: number) {
      const stats = super.heroStats(level, depth);
      if (growth?.heroHp || growth?.heroHpIncrementBps) {
        stats.maxHp = openingGrowthIncrement(super.heroStats(1, depth).maxHp, stats.maxHp, growth.heroHpIncrementBps);
      }
      if (growth?.heroPatk) stats.atk = openingGrowthIncrement(super.heroStats(1, depth).atk, stats.atk);
      return stats;
    }

    static override undeadStats(speciesId: string, individualLevel: number, necromancyLevel: number) {
      const stats = super.undeadStats(speciesId, individualLevel, necromancyLevel);
      if (growth?.undeadPatk) {
        const lv1 = super.undeadStats(speciesId, 1, necromancyLevel);
        stats.base.atk = openingGrowthIncrement(lv1.base.atk, stats.base.atk);
      }
      if (growth?.linkAtk) stats.linkBps.atk = openingGrowthAttackLink(stats.linkBps.atk);
      stats.effective.atk = Math.floor(stats.base.atk * (10000 + stats.linkBps.atk) / 10000);
      return stats;
    }

    static override ability(id: string) {
      const definition = super.ability(id);
      return override && id === abilityId ? { ...definition, ...override } : definition;
    }
  };
}

function openingShopSlotUnlocked(save: NecromanceSave, slot: NecromanceEquipmentSlot, unlockAfter = defaultShopUnlocks) {
  return Object.values(save.story?.encounters ?? {}).some(encounter =>
    encounter.definitionId === shopUnlockBoss[unlockAfter[slot]] && encounter.outcome === 'VICTORY');
}

export function openingShopStarter(save: NecromanceSave, item: NecromanceEquipmentItem, candidate = openingBalanceCandidateFor(save)) {
  return candidate?.diff.shopEquipmentComparison === true &&
    NecromanceEquipmentRules.starterSet(save.worldId, item.depth).equipped[item.slot] === item.id;
}

export function openingShopLadderBaseScale(save: NecromanceSave, item: NecromanceEquipmentItem, candidate = openingBalanceCandidateFor(save)) {
  const ladder = candidate?.diff.shopLadder;
  if (!ladder || !openingShopStarter(save, item, candidate)) return undefined;
  return openingShopSlotUnlocked(save, item.slot, ladder.unlockAfter) ? ladder.shopScaleBps : 1250;
}

const maxStarterPlus = NecromanceEquipmentRules.snapshot().rarityRules.COMMON.maxPlus;

export function openingShopCappedRebuildCost(save: NecromanceSave, item: NecromanceEquipmentItem, candidate = openingBalanceCandidateFor(save)) {
  const ladder = candidate?.diff.shopLadder;
  if (!ladder || item.plusLevel !== maxStarterPlus || !item.name.startsWith('型落ち・') ||
      !openingShopStarter(save, item, candidate) || !openingShopSlotUnlocked(save, item.slot, ladder.unlockAfter)) return undefined;
  return NecromanceEquipmentRules.upgradeCost({ ...item, plusLevel: item.plusLevel - 1 });
}
