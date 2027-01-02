import { depthGrowthForVersion, hasNecromanceBossBreakF, hasNecromanceFourthJobs, getRegisteredRegions, isRegisteredDefinitionBossEncounterId } from '@necromance/cardinal-engine';
import type { NecromanceStats18 } from '@necromance/cardinal-engine';

export const necromanceJobIds = [
  'WARRIOR', 'MAGE', 'WARDEN',
  'BREAKER_KNIGHT', 'SOUL_MARSHAL', 'WEDGE', 'HEALER',
  'TIME_WARDEN', 'SANCTUARY', 'SOUL_MASTER', 'RIFT_KNIGHT', 'GHOST_GENERAL', 'OATH_HERO',
  'RIFT_SAINT', 'NETHER_GRAND_GENERAL', 'CHRONO_SEVERER', 'SANCTUARY_GUARDIAN', 'OATH_CHAMPION', 'SOUL_ARMY_COMMANDER',
] as const;
export type NecromanceJobId = typeof necromanceJobIds[number];
type JobStat = 'maxHp' | 'maxSp' | 'patk' | 'matk' | 'pdef' | 'mdef' | 'dex';
type Bonus = readonly [stars: number, stat: JobStat, bps: number];
type Job = {
  label: string;
  tier: 1 | 2 | 3 | 4;
  prerequisites?: readonly (readonly [NecromanceJobId, number])[];
  inherited?: readonly Bonus[];
  current?: Partial<Record<JobStat, number>>;
};
export const necromanceJobs: Readonly<Record<NecromanceJobId, Job>> = {
  // 新職の名称・配分は仮置き。戦士は門が開くまで無補正。
  WARRIOR: { label: '戦士', tier: 1, inherited: [[2, 'maxHp', 200], [5, 'patk', 100]], current: { patk: 600, pdef: 300 } },
  MAGE: { label: '魔術師', tier: 1, inherited: [[2, 'maxSp', 200], [5, 'matk', 100]], current: { matk: 600, mdef: 300 } },
  WARDEN: { label: '守護兵', tier: 1, inherited: [[2, 'mdef', 100], [5, 'pdef', 100]], current: { maxHp: 600, pdef: 300 } },
  WEDGE: { label: '遅延楔師', tier: 2, inherited: [[2, 'maxSp', 200], [5, 'dex', 200]], current: { dex: 1200, maxSp: 600 } },
  HEALER: { label: '護りの治癒師', tier: 2, inherited: [[2, 'maxHp', 200], [5, 'mdef', 200]], current: { maxHp: 1200, mdef: 600 } },
  TIME_WARDEN: { label: '時縛の楔師', tier: 3, prerequisites: [['WEDGE', 5]], inherited: [[2, 'maxSp', 200], [5, 'dex', 200]], current: { dex: 1600, maxSp: 900 } },
  SANCTUARY: { label: '聖域の治癒師', tier: 3, prerequisites: [['HEALER', 5]], inherited: [[2, 'maxHp', 300], [5, 'mdef', 200]], current: { maxHp: 1600, mdef: 900 } },
  SOUL_MASTER: { label: '死霊統率者', tier: 3, prerequisites: [['SOUL_MARSHAL', 5]], inherited: [[2, 'maxSp', 200], [5, 'matk', 200]], current: { matk: 1600, maxSp: 900 } },
  BREAKER_KNIGHT: { label: '破陣騎士', tier: 2, inherited: [[2, 'pdef', 200], [5, 'patk', 200]], current: { patk: 1200, pdef: 600 } },
  SOUL_MARSHAL: { label: '冥将', tier: 2, inherited: [[2, 'mdef', 200], [5, 'matk', 200]], current: { matk: 1200, mdef: 600 } },
  RIFT_KNIGHT: { label: '断界騎士', tier: 3, prerequisites: [['BREAKER_KNIGHT', 5]], inherited: [[2, 'maxHp', 300], [5, 'patk', 200]], current: { patk: 1600, pdef: 900 } },
  GHOST_GENERAL: { label: '幽陣の将', tier: 3, prerequisites: [['SOUL_MARSHAL', 5]], inherited: [[2, 'maxSp', 200], [5, 'mdef', 200]], current: { matk: 1600, mdef: 900 } },
  OATH_HERO: { label: '冥誓の勇者', tier: 3, prerequisites: [['BREAKER_KNIGHT', 4], ['SOUL_MARSHAL', 4]], inherited: [[2, 'maxHp', 300], [5, 'pdef', 200]], current: { patk: 1000, matk: 1000, pdef: 500, mdef: 500 } },
  RIFT_SAINT: { label: '断界剣聖', tier: 4, prerequisites: [['RIFT_KNIGHT', 5]], inherited: [[2, 'pdef', 100], [5, 'maxHp', 100], [9, 'patk', 100]], current: { patk: 2600, pdef: 1500 } },
  NETHER_GRAND_GENERAL: { label: '幽冥の大将', tier: 4, prerequisites: [['GHOST_GENERAL', 5]], inherited: [[2, 'mdef', 100], [5, 'maxSp', 100], [9, 'matk', 100]], current: { matk: 2600, mdef: 1500 } },
  CHRONO_SEVERER: { label: '時断の楔師', tier: 4, prerequisites: [['TIME_WARDEN', 5]], inherited: [[2, 'maxSp', 100], [5, 'mdef', 100], [9, 'dex', 100]], current: { dex: 2600, maxSp: 1500 } },
  SANCTUARY_GUARDIAN: { label: '聖域の守護者', tier: 4, prerequisites: [['SANCTUARY', 5]], inherited: [[2, 'maxHp', 100], [5, 'pdef', 100], [9, 'mdef', 100]], current: { maxHp: 2600, mdef: 1500 } },
  OATH_CHAMPION: { label: '冥誓の英雄', tier: 4, prerequisites: [['OATH_HERO', 5]], inherited: [[2, 'patk', 20], [5, 'matk', 20], [9, 'maxHp', 20]], current: { patk: 1300, matk: 1300, pdef: 600, mdef: 600 } },
  SOUL_ARMY_COMMANDER: { label: '魂軍の統率者', tier: 4, prerequisites: [['SOUL_MASTER', 5]], inherited: [[2, 'maxSp', 100], [5, 'dex', 100], [9, 'matk', 100]], current: { matk: 2600, maxSp: 1500 } },
};
export const necromanceJobStatLabels: Record<JobStat, string> = {
  dex: '器用', maxHp: '最大HP', maxSp: '最大SP', patk: '物攻', matk: '魔攻', pdef: '物防', mdef: '魔防',
};
export const jobThresholds = {
  1: [0, 8, 18, 32, 50, 72, 98],
  2: [0, 12, 26, 44, 68, 96, 128],
  3: [0, 14, 30, 52, 80, 114, 154],
  4: [0, 14, 30, 52, 80, 114, 154, 200, 254],
} as const;
export type JobProgression = {
  current: NecromanceJobId;
  gate: 1 | 2 | 3 | 4;
  points: Partial<Record<NecromanceJobId, number>>;
  firstGroups: string[];
  recentReplay: Partial<Record<NecromanceJobId, string[]>>;
};
export const initialJobProgression = (): JobProgression => ({
  current: 'WARRIOR', gate: 1, points: {}, firstGroups: [], recentReplay: {},
});

export type JobEncounter = { group: string; band: number; kind: 'NORMAL' | 'BOSS' };
export type JobEdition = {
  tier2AfterDepth: number;
  tier3AfterDepth: number;
  tier4AfterDepth?: number;
  doors: { areaId: string; encounterId: string; depth: number }[];
  encounters: Record<string, JobEncounter>;
};

function buildJobEdition(): JobEdition {
  const edition: JobEdition = { tier2AfterDepth: 2, tier3AfterDepth: 4, doors: [], encounters: {} };
  for (const { region, areasById, quests } of getRegisteredRegions()) {
    const depth = region.depth;
    const register = (id: string) => {
      if (depth > edition.tier2AfterDepth) edition.encounters[id] = {
        group: id, band: depth, kind: isRegisteredDefinitionBossEncounterId(id) ? 'BOSS' : 'NORMAL',
      };
    };
    for (const area of Object.values(areasById)) {
      if (area.depthBoss) edition.doors.push({ areaId: area.areaId, encounterId: area.depthBoss.encounterId, depth });
      for (const encounter of area.encounters) register(encounter.id);
    }
    for (const quest of quests) if (quest.encounter) register(quest.encounter.id);
  }
  return edition;
}
const depth3Edition = buildJobEdition();
const depth4JobsEdition: JobEdition = { ...depth3Edition, tier4AfterDepth: 9 };
export const necromanceJobEdition = (version: string) =>
  (version.startsWith('NB-SUPPLY-CONTACT-') ||
    (version.startsWith('NB-CAMPAIGN-ENTRY-') && depthGrowthForVersion(version).some(g => g.depth === 4)) ||
    (version.startsWith('NB-EQUIPMENT-') && depthGrowthForVersion(version).some(g => g.depth === 5)))
  && hasNecromanceBossBreakF(version)
    ? (hasNecromanceFourthJobs(version) ? depth4JobsEdition : depth3Edition)
    : undefined;

export function jobStars(state: JobProgression, id: NecromanceJobId): number {
  return jobThresholds[necromanceJobs[id].tier].filter(n => (state.points[id] ?? 0) >= n).length;
}

export function jobNextInherited(state: JobProgression, id: NecromanceJobId) {
  const job = necromanceJobs[id];
  const next = job.inherited?.find(([stars]) => stars > jobStars(state, id));
  return next && { stars: next[0], points: jobThresholds[job.tier][next[0] - 1], stat: next[1], bps: next[2] };
}

export function canChangeNecromanceJob(state: JobProgression, id: NecromanceJobId): boolean {
  const job = necromanceJobs[id];
  return (id === 'WARRIOR' || state.gate >= 2) && state.gate >= job.tier && (job.prerequisites?.every(([parent, stars]) => jobStars(state, parent) >= stars) ?? true);
}

/** Call once in the runtime's victory transaction, never from action/UI callbacks. */
export function grantJobVictory(state: JobProgression, encounter: JobEncounter, frontier: number) {
  const id = state.current;
  const tier = necromanceJobs[id].tier;
  if (state.gate < 2 || !canChangeNecromanceJob(state, id) || encounter.band < frontier - 1 || encounter.band > frontier) return;
  const before = state.points[id] ?? 0;
  const thresholds = jobThresholds[tier];
  const cap = thresholds[thresholds.length - 1];
  const first = !state.firstGroups.includes(encounter.group);
  if (first) state.firstGroups.push(encounter.group);
  const recent = state.recentReplay[id] ?? [];
  if (!first && (before >= cap || recent.includes(encounter.group))) return;
  const after = Math.min(cap, before + (first ? (encounter.kind === 'BOSS' ? 6 : 3) : 1));
  if (!first) state.recentReplay[id] = [...recent, encounter.group].slice(-2);
  if (after === before) return;
  state.points[id] = after;
  return { jobId: id, group: encounter.group, first, before, after, points: after - before, stars: jobStars(state, id) };
}

export function jobInheritedBps(state: JobProgression): Partial<Record<JobStat, number>> {
  const totals: Partial<Record<JobStat, number>> = {};
  for (const id of necromanceJobIds) {
    for (const [stars, stat, bps] of necromanceJobs[id].inherited ?? []) {
      if (jobStars(state, id) >= stars) totals[stat] = (totals[stat] ?? 0) + bps;
    }
  }
  return totals;
}

// 仮置き。★6・7で現職の主能力を各+1%、★8・9で現職の主能力を各+0.5%加算。
export function jobCurrentBps(state: JobProgression) {
  const current = { ...necromanceJobs[state.current].current };
  const primary = (Object.keys(current) as JobStat[]).sort((a, b) => current[b]! - current[a]!)[0];
  if (primary) {
    const stars = jobStars(state, state.current);
    const tier67 = Math.min(2, Math.max(0, stars - 5)) * 100;
    const tier89 = Math.max(0, stars - 7) * 50;
    current[primary] = current[primary]! + tier67 + tier89;
  }
  return current;
}

/** Both bonuses use the pre-equipment, pre-job base. The inherited sum is rounded only once. */
export function applyJobStats(stats: NecromanceStats18, base: NecromanceStats18, state: JobProgression): NecromanceStats18 {
  if (state.gate < 2) return stats;
  const inherited = jobInheritedBps(state), current = jobCurrentBps(state);
  const next = { ...stats };
  for (const stat of Object.keys(necromanceJobStatLabels) as JobStat[]) {
    const bps = inherited[stat] ?? 0;
    next[stat] += (bps ? Math.max(1, Math.floor(base[stat] * bps / 10000)) : 0)
      + Math.floor(base[stat] * (current[stat] ?? 0) / 10000);
  }
  return next;
}

export const jobTrialEncounters = {
  GATE: { group: 'TRIAL_GATE', band: 1, kind: 'BOSS' },
  A: { group: 'TRIAL_A', band: 1, kind: 'NORMAL' },
  B: { group: 'TRIAL_B', band: 1, kind: 'NORMAL' },
  C: { group: 'TRIAL_C', band: 1, kind: 'BOSS' },
} as const satisfies Record<string, JobEncounter>;
export type JobTrialEncounterId = keyof typeof jobTrialEncounters;
