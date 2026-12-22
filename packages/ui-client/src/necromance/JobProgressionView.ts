import {
  canChangeNecromanceJob, jobInheritedBps, jobCurrentBps, jobThresholds, jobNextInherited, jobStars,
  necromanceJobIds, necromanceJobs, necromanceJobStatLabels, type JobProgression,
} from '@necromance/core-runtime';

const jobsWithPortraits = new Set<JobProgression['current']>([
  'WARRIOR', 'MAGE', 'WARDEN', 'BREAKER_KNIGHT', 'SOUL_MARSHAL', 'WEDGE', 'HEALER',
]);

export function jobProgressionView(jobs: JobProgression, canSwitch: boolean): string {
  const current = necromanceJobs[jobs.current];
  if (jobs.gate === 1) return '';
  const inherited = Object.entries(jobInheritedBps(jobs)).map(([stat, bps]) =>
    `${necromanceJobStatLabels[stat as keyof typeof necromanceJobStatLabels]} +${bps / 100}%`).join(' ／ ');
  const next = jobNextInherited(jobs, jobs.current);
  const stars = jobStars(jobs, jobs.current);
  const target = jobThresholds[current.tier][stars];
  const currentText = `熟練 ★${stars} ・ ${jobs.points[jobs.current] ?? 0}${target ? ' / ' + target : ''} pt`;
  const bonusText = (id: typeof jobs.current) => Object.entries(jobCurrentBps({ ...jobs, current: id }))
    .map(([stat, bps]) => `${necromanceJobStatLabels[stat as keyof typeof necromanceJobStatLabels]} +${bps / 100}%`).join('　');
  const portraits = jobsWithPortraits.has(jobs.current)
    ? `<div class="nc-job-art" data-job-art="${jobs.current}"><span role="img" aria-label="通常"></span><span role="img" aria-label="魔神化"></span></div>`
    : '<p>立ち絵は準備中です（仮表示）</p>';
  return `<section class="nc-s2-card" aria-label="職業と熟練" data-job-progress>
    ${portraits}
    <h2>現職　${current.label} <small>${current.tier}次職</small></h2>
    <p>${currentText}</p><p>現職補正　${bonusText(jobs.current)}</p>
    ${next ? `<p>次の継承：★${next.stars}（${next.points} pt）で全職の${necromanceJobStatLabels[next.stat]} +${next.bps / 100}%</p>` : '<p>この職の固定継承は取得済みです。</p>'}
    <p>固定継承：${inherited || 'まだなし'}</p>
    <h3>転職先</h3>
    <div class="nc-job-list">${necromanceJobIds.filter(id => necromanceJobs[id].tier <= jobs.gate).sort((a,b) => necromanceJobs[a].tier - necromanceJobs[b].tier).map(id => {
      const job = necromanceJobs[id];
      const available = canChangeNecromanceJob(jobs, id);
      const needed = !available && job.prerequisites?.map(([parent, stars]) => `${necromanceJobs[parent].label}★${stars}`).join(' ＋ ');
      return `<button type="button" class="nc-s2-btn-secondary" data-job-change="${id}" ${!canSwitch || !available || jobs.current === id ? 'disabled' : ''}><span>${job.tier}次　${job.label}${jobs.current === id ? '（現在）' : needed ? `（${needed}）` : 'に転職'}</span><small>★${jobStars(jobs, id)}　${bonusText(id)}</small></button>`;
    }).join('')}</div>
  </section>`;
}
