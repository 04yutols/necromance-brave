/** Experimental values for the isolated 戦士 → 破陣騎士 comparison. */
export const jobPilotIds = ['WARRIOR', 'BREAKER_KNIGHT'] as const;
export type JobPilotId = typeof jobPilotIds[number];
export type JobPilotProgress = { current: JobPilotId; victories: Record<JobPilotId, number> };

export const JOB_PILOT_UNLOCK = 3;
export const JOB_PILOT_RESONANCE_BPS = 2000;
export const JOB_PILOT_BREAK_THRESHOLD_BPS = 1600;
export const JOB_PILOT_LABELS: Record<JobPilotId, string> = {
  WARRIOR: '戦士',
  BREAKER_KNIGHT: '破陣騎士',
};

export const initialJobPilot = (): JobPilotProgress => ({
  current: 'WARRIOR', victories: { WARRIOR: 0, BREAKER_KNIGHT: 0 },
});

export const canChangePilotJob = (job: JobPilotProgress, target: JobPilotId): boolean =>
  target === 'WARRIOR' || job.victories.WARRIOR >= JOB_PILOT_UNLOCK;

export function jobPilotBonuses(job: JobPilotProgress) {
  return {
    // Fixed, cumulative unlocks rather than selectable passives.
    inheritedPatk: job.victories.WARRIOR >= 1 ? 8 : 0,
    inheritedMaxHp: job.victories.WARRIOR >= JOB_PILOT_UNLOCK ? 90 : 0,
    currentPatkBps: job.current === 'BREAKER_KNIGHT' ? 1200 + (job.victories.BREAKER_KNIGHT >= 2 ? 400 : 0) : 0,
    currentPdefBps: job.current === 'BREAKER_KNIGHT' ? 600 : 0,
  };
}

export function jobPilotStats<T extends { patk: number; pdef: number; maxHp: number }>(base: T, job: JobPilotProgress): T {
  const bonus = jobPilotBonuses(job);
  return {
    ...base,
    maxHp: base.maxHp + bonus.inheritedMaxHp,
    patk: base.patk + bonus.inheritedPatk + Math.floor(base.patk * bonus.currentPatkBps / 10000),
    pdef: base.pdef + Math.floor(base.pdef * bonus.currentPdefBps / 10000),
  };
}
