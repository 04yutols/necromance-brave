import {
  canChangeNecromanceJob, jobInheritedBps, jobNextInherited, jobStars,
  necromanceJobIds, necromanceJobs, necromanceJobStatLabels, type JobProgression,
} from '@necromance/core-runtime';

export function jobProgressionView(jobs: JobProgression, canSwitch: boolean): string {
  const current = necromanceJobs[jobs.current];
  if (jobs.gate === 1) return '';
  const inherited = Object.entries(jobInheritedBps(jobs)).map(([stat, bps]) =>
    `${necromanceJobStatLabels[stat as keyof typeof necromanceJobStatLabels]} +${bps / 100}%`).join(' ／ ');
  const next = jobNextInherited(jobs, jobs.current);
  const currentText = current.tier === 1
    ? '1次職では熟練を獲得しません。'
    : `熟練 ★${jobStars(jobs, jobs.current)} ・ ${jobs.points[jobs.current] ?? 0} pt`;
  return `<section class="nc-s2-card" aria-label="職業と熟練" data-job-progress>
    <h2>${current.label} <small>${current.tier}次職</small></h2>
    <p>${currentText}</p>
    ${next ? `<p>次の継承：★${next.stars}（${next.points} pt）で全職の${necromanceJobStatLabels[next.stat]} +${next.bps / 100}%</p>` : ''}
    <p>固定継承：${inherited || 'まだなし'}</p>
    <div class="actions">${necromanceJobIds.filter(id => necromanceJobs[id].tier <= jobs.gate).map(id => {
      const job = necromanceJobs[id];
      const available = canChangeNecromanceJob(jobs, id);
      const needed = !available && job.prerequisites?.map(([parent, stars]) => `${necromanceJobs[parent].label}★${stars}`).join(' ＋ ');
      return `<button type="button" class="nc-s2-btn-secondary" data-job-change="${id}" ${!canSwitch || !available || jobs.current === id ? 'disabled' : ''}>${job.label}${jobs.current === id ? '（現在）' : needed ? `（${needed}）` : 'に転職'}</button>`;
    }).join('')}</div>
  </section>`;
}
