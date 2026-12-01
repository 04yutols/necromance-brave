import {
  canonicalJson, sha256, MASTER_PROVENANCE, NecromanceEquipmentRules, NecromanceRules, NecromanceExecutionRules,
  NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION,
  NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION, necromanceOldSluiceAreaRulesV2, necromanceBellTowerMidbossRules,
} from '@necromance/cardinal-engine';
import type { OpeningEncounterTuning } from '@necromance/cardinal-engine';
import type { NecromanceSave } from './NecromanceState.js';

type EncounterDiff = Partial<Pick<OpeningEncounterTuning, 'hpBps' | 'attackBps'>>;
type BellDiff = EncounterDiff & Partial<Pick<OpeningEncounterTuning, 'actionPattern' | 'windupCounts'>>;
type BreakDiff = Readonly<Partial<{ potencyBps: number; wait: number; spCost: number }>>;
export type OpeningBalanceDiff = Readonly<{
  B?: EncounterDiff;
  D?: BellDiff;
  break?: BreakDiff;
  commonStepBps?: number;
}>;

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
      if (!['B', 'D', 'break', 'commonStepBps'].includes(key)) throw new Error('Unsupported candidate group: ' + key);
    }
    const stepDiff = diff.commonStepBps === undefined ? undefined :
      normalize({ commonStepBps: diff.commonStepBps }, openingBalanceBaseline, ['commonStepBps']);
    const B = normalize(diff.B, openingBalanceBaseline.B, ['hpBps', 'attackBps']);
    const D = normalize(diff.D, openingBalanceBaseline.D, ['hpBps', 'attackBps', 'actionPattern', 'windupCounts']);
    const heroBreak = normalize(diff.break, openingBalanceBaseline.break, ['potencyBps', 'wait', 'spCost']);
    const step = stepDiff?.commonStepBps;
    this.diff = Object.freeze({
      ...(B && { B }), ...(D && { D }), ...(heroBreak && { break: heroBreak }),
      ...(step !== undefined && step !== openingBalanceBaseline.commonStepBps && { commonStepBps: step }),
    });
    this.id = sha256(canonicalJson({ baseline: openingBalanceBaseline, diff: this.diff }));
    Object.freeze(this);
  }
}

// Only a command's fresh working copy is bound. The binding is absent from save JSON.
const commandCandidates = new WeakMap<NecromanceSave, OpeningBalanceCandidate>();
export const openingBalanceCandidateFor = (save: NecromanceSave) => commandCandidates.get(save);
export function withOpeningBalanceCommand(save: NecromanceSave, candidate: OpeningBalanceCandidate, execute: () => void) {
  const versions: readonly string[] = [openingBalanceBaseline.initialVersion, openingBalanceBaseline.returnVersion, openingBalanceBaseline.equipmentVersion];
  if (save.receipts.initial.rulesetVersion !== openingBalanceBaseline.initialVersion ||
      !versions.includes(save.rules.rulesetVersion)) {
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
  if (!override) return NecromanceRules;
  return class extends NecromanceRules {
    static override ability(id: string) {
      const definition = super.ability(id);
      return id === abilityId ? { ...definition, ...override } : definition;
    }
  };
}
