import { CardinalProgressionRules } from '@necromance/cardinal-engine';
import {
  canChangeNecromanceJob, jobCurrentBps, jobInheritedBps, jobNextInherited, jobStars, jobThresholds,
  necromanceEffectiveLevelCap, necromanceJobIds, necromanceJobs, necromanceJobStatLabels,
  type JobProgression, type NecromanceBattleResult, type NecromanceJourneyResult, type NecromanceSave,
} from '@necromance/core-runtime';

export type Step = { rank: number; value: number; need: number };
export type Gauge = { label: string; before: Step; after: Step; gain: number; discarded?: number; effect?: string };

function experience({level, xp, cap}: {level: number; xp: number; cap: number}): Step {
  const need = level >= cap ? 0 : CardinalProgressionRules.requiredXp(level);
  return { rank: level, value: Math.min(need, Math.max(0, xp)), need };
}

export function masteryStep(jobs: JobProgression): Step {
  const id = jobs.current;
  const rank = jobStars(jobs, id);
  const thresholds = jobThresholds[necromanceJobs[id].tier];
  const floor = thresholds[rank - 1];
  return { rank, value: (jobs.points[id] ?? 0) - floor, need: (thresholds[rank] ?? floor) - floor };
}

function mastery(before: JobProgression, after: JobProgression): Gauge {
  const id = after.current;
  const effects: string[] = [];
  for (const [label, bonuses] of [['継承', jobInheritedBps], ['現職', jobCurrentBps]] as const) {
    const from = bonuses(before), to = bonuses(after);
    for (const stat of Object.keys(to) as (keyof typeof to)[]) {
      const delta = (to[stat] ?? 0) - (from[stat] ?? 0);
      if (delta > 0) effects.push(label + ' ' + necromanceJobStatLabels[stat] + ' +' + delta / 100 + '%');
    }
  }
  const next = jobNextInherited(after, id);
  return { label: necromanceJobs[id].label, before: masteryStep(before), after: masteryStep(after),
    gain: (after.points[id] ?? 0) - (before.points[id] ?? 0),
    effect: effects.join('・') || (next && '★' + next.stars + ' 継承 ' + necromanceJobStatLabels[next.stat] + ' +' + next.bps / 100 + '%') };
}

export function fieldGrowth(save: NecromanceSave, battle?: NecromanceBattleResult): Gauge[] {
  const {hero, jobs} = save.progression;
  const after = experience({...hero, cap: necromanceEffectiveLevelCap(save)});
  const grant = battle?.grants.find(g => g.track === 'HERO');
  const before = grant ? experience({...grant.before, cap: grant.cap}) : after;
  const gauges: Gauge[] = [{label: 'EXP', before, after, gain: grant ? battle!.xp - grant.discardedXp : 0}];
  if (jobs && jobs.gate >= 2) {
    const m = battle?.mastery;
    gauges.push(mastery(m?.jobId === jobs.current && m.before !== undefined
      ? {...jobs, points: {...jobs.points, [jobs.current]: m.before}} : jobs, jobs));
  }
  return gauges;
}

export function journeyReceipts(journey: NecromanceJourneyResult) {
  const records = journey.battles.map(({xp, grants}) => ({xp, grants}));
  for (const {afterBattles, grants} of [...(journey.additionalGrowth ?? [])].reverse()) {
    const hero = grants.find(g => g.track === 'HERO');
    if (!hero) continue;
    const total = (g: typeof hero.before) => CardinalProgressionRules.cumulativeXp(g.level) + g.xp;
    const xp = total(hero.after) - total(hero.before) + hero.discardedXp;
    records.splice(afterBattles, 0, {xp, grants});
  }
  return records;
}

export function journeyGrowth(journey: NecromanceJourneyResult) {
  const {growth, battles} = journey;
  const grants = journeyReceipts(journey).flatMap(b => b.grants.filter(g => g.track === 'HERO').map(g => ({g, xp: b.xp})));
  const first = grants[0]?.g, last = grants.at(-1)?.g;
  const start = growth?.before ?? (first && {...first.before, cap: first.cap});
  const end = growth?.after ?? (last && {...last.after, cap: last.cap});
  const xp: Gauge | undefined = start && end && {
    label: 'EXP', before: experience(start), after: experience(end),
    gain: grants.reduce((n, {g, xp}) => n + Math.max(0, xp - g.discardedXp), 0),
    discarded: grants.reduce((n, {g}) => n + g.discardedXp, 0),
  };
  const jobs: Gauge[] = [], unlocks: string[] = [];
  const from = growth?.before.jobs, to = growth?.after.jobs;
  if (from && to) {
    const before = {...from, firstGroups: [], recentReplay: {}};
    const after = {...to, firstGroups: [], recentReplay: {}};
    for (const id of necromanceJobIds) {
      if (!canChangeNecromanceJob(before, id) && canChangeNecromanceJob(after, id)) unlocks.push(necromanceJobs[id].label);
    }
  }
  let unknown = 0;
  const records = new Map<JobProgression['current'], {before: number; after: number}>();
  for (const {mastery: m} of battles) {
    if (!m) continue;
    if (!m.jobId || m.before === undefined || m.after === undefined) { unknown += m.points; continue; }
    records.set(m.jobId, {before: records.get(m.jobId)?.before ?? m.before, after: m.after});
  }
  if (to && to.gate >= 2 && !records.has(to.current) && !unknown) {
    records.set(to.current, {before: from?.points[to.current] ?? 0, after: to.points[to.current] ?? 0});
  }
  for (const [current, record] of records) {
    // Isolate the job so inherited bonuses from other jobs are never counted twice.
    const state = (points: number): JobProgression => ({current, gate: to?.gate ?? necromanceJobs[current].tier,
      points: {[current]: points}, firstGroups: [], recentReplay: {}});
    const gauge = mastery(state(record.before), state(record.after));
    if (current === to?.current) jobs.unshift(gauge);
    else jobs.push(gauge);
  }
  return {xp, jobs, unknown, unlocks};
}

// Collapse intermediate ranks into one fill, then show the final remainder.
export function growthFrame({before, after}: Gauge, t: number): Step {
  if (t >= 1) return after;
  if (t <= 0) return before;
  const up = before.rank !== after.rank;
  if (up && t >= .55) return {...after, value: Math.floor(after.value * (t - .55) / .45)};
  const target = up ? before.need : after.value;
  return {...before, value: before.value + Math.round((target - before.value) * (up ? Math.min(1, t / .5) : t))};
}
