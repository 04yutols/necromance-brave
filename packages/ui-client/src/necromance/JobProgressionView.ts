import { masteryStep } from './ResultGrowthPresentation.js';
import {
  currentJobDemonFormSkills, type NecromanceSave,
  canChangeNecromanceJob, jobInheritedBps, jobCurrentBps, jobNextInherited, jobStars, jobThresholds,
  necromanceJobIds, necromanceJobs, necromanceJobStatLabels, type JobProgression, type NecromanceJobId,
} from '@necromance/core-runtime';
import { DEPTH4_TIER3_PORTRAIT_PLACEHOLDERS } from './art/depth4PlaceholderCatalog.js';
import { adoptedSkillIconImg } from './SkillIconCatalog.js';

const jobsWithPortraits = new Set<JobProgression['current']>([
  'WARRIOR', 'MAGE', 'WARDEN', 'BREAKER_KNIGHT', 'SOUL_MARSHAL', 'WEDGE', 'HEALER',
  'RIFT_KNIGHT', 'GHOST_GENERAL', 'TIME_WARDEN', 'SANCTUARY', 'OATH_HERO', 'SOUL_MASTER',
]);

export const tier3PreviewJobIds: readonly NecromanceJobId[] = [
  'RIFT_KNIGHT', 'GHOST_GENERAL', 'TIME_WARDEN', 'SANCTUARY', 'OATH_HERO', 'SOUL_MASTER',
];

export const tier4JobIds: readonly NecromanceJobId[] = [
  'RIFT_SAINT', 'NETHER_GRAND_GENERAL', 'CHRONO_SEVERER', 'SANCTUARY_GUARDIAN', 'OATH_CHAMPION', 'SOUL_ARMY_COMMANDER',
];

const tier3Roles: Partial<Record<NecromanceJobId, string>> = {
  RIFT_KNIGHT: '物攻', GHOST_GENERAL: '魔攻', TIME_WARDEN: '楔・遅延',
  SANCTUARY: '護り・回復', OATH_HERO: '物魔融合', SOUL_MASTER: '死霊特化',
};

const tier4Roles: Partial<Record<NecromanceJobId, string>> = {
  RIFT_SAINT: '物攻・弱点極斬', NETHER_GRAND_GENERAL: '魔攻・死霊連携', CHRONO_SEVERER: '楔・最速遅延',
  SANCTUARY_GUARDIAN: '全体回復・障壁', OATH_CHAMPION: '物魔融合・連斬', SOUL_ARMY_COMMANDER: '死霊統率・代替槍',
};

export function jobProgressionView(
  jobs: JobProgression,
  canSwitch: boolean,
  options?: { readonly tier3Preview?: boolean; readonly tier4Preview?: boolean; readonly save?: NecromanceSave },
): string {
  const current = necromanceJobs[jobs.current];
  const save = options?.save;
  if (jobs.gate === 1) return '';
  const inherited = Object.entries(jobInheritedBps(jobs)).map(([stat, bps]) =>
    `${necromanceJobStatLabels[stat as keyof typeof necromanceJobStatLabels]} +${bps / 100}%`).join(' ／ ');
  const next = jobNextInherited(jobs, jobs.current);
  const {rank, value, need} = masteryStep(jobs);
  const maxStars = jobThresholds[current.tier].length;
  const currentText = `熟練 ★${rank}${maxStars > 7 ? ` / ★${maxStars}` : ''} ・ ${need ? value + ' / ' + need + ' pt' : 'MAX'}`;
  const bonusText = (id: typeof jobs.current) => Object.entries(jobCurrentBps({ ...jobs, current: id }))
    .map(([stat, bps]) => `${necromanceJobStatLabels[stat as keyof typeof necromanceJobStatLabels]} +${bps / 100}%`).join('　');
  const tier3ArtMeta = DEPTH4_TIER3_PORTRAIT_PLACEHOLDERS[jobs.current];
  const portraits = current.tier === 4
    ? `<div class="nc-job-art nc-job-art-tier4" data-job-art="${jobs.current}" data-job-art-normal-only="true"><span role="img" aria-label="通常（4次職立ち絵準備中）"></span></div>`
    : jobsWithPortraits.has(jobs.current)
      ? `<div class="nc-job-art" data-job-art="${jobs.current}"><span role="img" aria-label="通常"></span><span role="img" aria-label="魔神化"></span></div>`
      : tier3ArtMeta
        ? `<div class="nc-job-art nc-job-art-placeholder" data-job-art="${jobs.current}" data-portrait-placeholder="${tier3ArtMeta.normalAssetKey}"><span class="nc-job-silhouette" data-job-silhouette="${jobs.current}" role="img" aria-label="通常（シルエット仮表示）"></span><span class="nc-job-silhouette" data-job-silhouette="${jobs.current}" role="img" aria-label="魔神化（シルエット仮表示）"></span></div>`
        : '<p>立ち絵は準備中です（仮表示）</p>';
  const tier3PreviewHtml = jobs.gate === 2 && options?.tier3Preview
    ? `<h3>3次職（予告）</h3><div class="nc-job-list nc-job-tier3-preview" data-job-tier3-preview>${tier3PreviewJobIds.map(id => {
        const job = necromanceJobs[id];
        const prereq = job.prerequisites?.map(([parent, stars]) => `${necromanceJobs[parent].label}★${stars}`).join(' ＋ ');
        const artKey = DEPTH4_TIER3_PORTRAIT_PLACEHOLDERS[id]?.normalAssetKey ?? `tier3:portrait:${id}:normal`;
        return `<button type="button" class="nc-s2-btn-secondary nc-job-locked-preview" data-job-preview="${id}" data-job-locked-tier="3" data-portrait-placeholder="${artKey}" disabled aria-description="深度5で解放"><span class="nc-job-preview-row"><span class="nc-job-silhouette" data-job-silhouette="${id}" aria-hidden="true"></span><span class="nc-job-preview-copy"><strong>3次　${job.label}・${tier3Roles[id]}</strong><small>深度5で解放${prereq ? `　前提：${prereq}` : ''}</small></span></span></button>`;
      }).join('')}</div>`
    : '';
  const tier4PreviewHtml = jobs.gate === 3 && options?.tier4Preview
    ? `<h3>4次職（未解放）</h3><div class="nc-job-list nc-job-tier4-preview" data-job-tier4-preview>${tier4JobIds.map(id => {
        const job = necromanceJobs[id];
        const prereq = job.prerequisites?.map(([parent, stars]) => `${necromanceJobs[parent].label}★${stars}`).join(' ＋ ');
        return `<button type="button" class="nc-s2-btn-secondary nc-job-locked-preview" data-job-preview="${id}" data-job-locked-tier="4" disabled aria-description="深度9深度ボス撃破・拠点帰還で解放"><span class="nc-job-preview-copy"><strong>4次　${job.label}・${tier4Roles[id]}</strong><small>解放：深度9深度ボス撃破→拠点帰還${prereq ? `　前提：${prereq}` : ''}</small><small>熟練上限 ★9　固定継承　${job.inherited?.map(([stars, stat, bps]) => `★${stars} ${necromanceJobStatLabels[stat]} +${bps / 100}%`).join('　')}</small></span></button>`;
      }).join('')}</div>`
    : '';
  return `<section class="nc-s2-card" aria-label="職業と熟練" data-job-progress>
    ${portraits}
    <h2>現職　${current.label} <small>${current.tier}次職</small></h2>
    ${save ? `<p>全職共通 Lv.${save.progression.hero.level}　熟練度は職ごとに維持</p>` : ''}
    <p>${currentText}</p><p>現職補正　${bonusText(jobs.current)}</p>
    ${next ? `<p>次の継承：★${next.stars}（${next.points} pt）で全職の${necromanceJobStatLabels[next.stat]} +${next.bps / 100}%</p>` : '<p>この職の固定継承は取得済みです。</p>'}
    <p>固定継承：${inherited || 'まだなし'}</p>
    <h3>転職先</h3>
    <div class="nc-job-list">${necromanceJobIds.filter(id => necromanceJobs[id].tier <= jobs.gate).sort((a,b) => necromanceJobs[a].tier - necromanceJobs[b].tier).map(id => {
      const job = necromanceJobs[id];
      const available = canChangeNecromanceJob(jobs, id);
      const formSkills = save ? currentJobDemonFormSkills({
        ...save, progression: { ...save.progression, jobs: { ...jobs, current: id } },
      }) : [];
      const form = formSkills.map(skill => skill.name).join('・');
      const tier4SkillIcons = job.tier === 4 && formSkills.length
        ? `<span class="nc-job-skill-icons" aria-hidden="true">${formSkills.map(skill => adoptedSkillIconImg(skill.abilityId)).join('')}</span>`
        : '';
      const needed = !available && job.prerequisites?.map(([parent, stars]) => `${necromanceJobs[parent].label}★${stars}`).join(' ＋ ');
      const jobMaxStars = jobThresholds[job.tier].length;
      const starText = jobMaxStars > 7 ? `★${jobStars(jobs, id)} / ★${jobMaxStars}` : `★${jobStars(jobs, id)}`;
      return `<button type="button" class="nc-s2-btn-secondary" data-job-change="${id}" data-job-tier="${job.tier}" ${!canSwitch || !available || jobs.current === id ? 'disabled' : ''}>
        ${job.tier === 3 ? `<span class="nc-job-preview-row"><span class="nc-job-revealed" data-job-portrait="${id}" aria-hidden="true"></span><strong>${tier3Roles[id]}</strong></span>` : ''}
        ${job.tier === 4 ? `<span class="nc-job-preview-row">${tier4SkillIcons}<strong>${tier4Roles[id]}</strong></span>` : ''}
        <span>${job.tier}次　${job.label}${jobs.current === id ? '（現在）' : needed ? `（前提：${needed}）` : 'に転職'}</span><small>${starText}　${bonusText(id)}</small>
        ${form ? `<small>魔神化　${form}</small>` : ''}
        ${job.tier >= 3 ? `<small>固定継承　${job.inherited?.map(([stars, stat, bps]) => `★${stars} ${necromanceJobStatLabels[stat]} +${bps / 100}%`).join('　')}</small>` : ''}</button>`;
    }).join('')}</div>
    ${tier3PreviewHtml}
    ${tier4PreviewHtml}
  </section>`;
}
