import { battleMusic } from './OpeningAudio.js';
import { necromanceIntentBreakRemaining } from '@necromance/core-runtime';
import { campaignCommanderRules, hasNecromanceBossBreak, isRegisteredDefinitionEncounterId, resolveNecromanceEncounterDefinition, necromanceSilhouette } from '@necromance/cardinal-engine';
import type { NecromanceSilhouette } from '@necromance/cardinal-engine';
import type { NecromanceSave, Participant } from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { adoptedArtFacePosition, resolveAdoptedArtForBattleActor, resolveAdoptedArtForSpecies } from './EnemyArtCatalog.js';
import { adoptedBattleEffectByKey, type AdoptedBattleEnvAsset } from './BattleEnvCatalog.js';

export const shapes: Record<NecromanceSilhouette | 'cursed-knight' | 'bound-predecessor' | 'monarch' | 'commander', string> = {
  commander: `<path class="art-cloth" d="M22 18l-8 11-3 23 10-4 8 14 15-4 7-26-9-13z"/>
    <path class="art-metal" d="M22 28l12 5 13-6-4 16-10 9-13-10zM24 11l9-8 10 5-1 13-10 5-8-5zM22 44l-6 17h10l7-13 6 13h10l-6-18"/>
    <path class="art-metal" d="M19 23l-9 7 3 11 10-7zm26 0 8 4 2 9-10-1z"/>
    <path class="art-blade" d="M55 41l7-8 6-25-9 7-9 21 1 8zM48 38l12 7-3 4-12-8z"/><path class="art-light" d="M28 16l5 2 6-3"/>`,
  monarch: `<path class="art-cloth" d="M24 21L13 26 5 59l17-5 11 9 13-7 18 3-9-34-14-4z"/>
    <path class="art-metal" d="M20 26l12 4 13-4 4 13-16 13-17-13zM25 11l8-5 10 6-3 13-7 4-8-6zM24 13L16 4l5 14 6 2m14-7 8-9-5 14-5 2"/>
    <path class="art-blade" d="M56 58l-2-26-4-5 5-16 7 13-3 7 1 27z"/>
    <path class="art-light" d="M27 17l6 3 6-3M32 33l5 4-4 5-4-5z"/><path class="art-rib" d="M16 43l-5 11m35-10 6 10"/>`,
  'bound-predecessor': `<path class="art-cloth" d="M27 16l-9 13-6 31 22-10 15 11 8-7-7-26-8-11z"/>
    <path class="art-metal" d="M22 28l13 3 11-5 5 14-17 11-17-9zM25 50l-5 12h9l6-12 6 12h9l-6-13zM26 11l9-7 10 8-2 12-9 3-9-6z"/>
    <path class="art-metal" d="M7 33l10-5 9 6-2 14-9 8-8-8z"/><path class="art-blade" d="M50 49l8-4 9-29 2 11-8 24-7 4z"/>
    <path class="art-light" d="M28 17l6 2 6-2"/><path class="art-thread" d="M9 39l41 5-29 7 28-19M24 29l18 8-12 8"/>`,
  'cursed-knight': `<path class="art-cloth" d="M29 19L17 28l-7 28 19-6 13 10 11-8-8-27z"/>
    <path class="art-metal" d="M25 12l9-7 9 9-2 14-10 4-10-8zM23 29l10 5 11-4 3 14-14 7-14-10zM22 47l-7 15h11l8-13 5 13h11l-8-18z"/>
    <path class="art-line" d="M21 29l-9 12 5 8m27-18 11 8-4 9"/>
    <path class="art-blade" d="M48 46l8-6 10-24-1 15-10 17-6 5zM43 42l14 7-3 4-13-8z"/>
    <path class="art-light" d="M28 18l5 2 5-2"/><path class="art-thread" d="M24 35l10 7 8-6-4 12M33 26l-2 8"/>`,
  hero: `<path class="art-cloth" d="M32 18l-9 10-7 31 19-6 13 5-4-31-7-9z"/>
    <path class="art-metal" d="M27 24l6 4 6-4 3 17-9 6-8-6zM29 48l-4 14h8l3-12 4 12h8l-6-17z"/>
    <path class="art-metal" d="M26 10l6-6 8 6 2 11-9 5-9-5z"/><path class="art-light" d="M28 15l5 2 5-2"/>
    <path class="art-line" d="M25 29l-7 13 7 4m16-16 8 11 5-5"/><path class="art-blade" d="M44 47l5-4 14-28 1 9-13 22-3 5z"/>
    <path class="art-blade" d="M44 41l10 6-2 3-10-6z"/><path class="art-thread" d="M32 31q-9 4-2 8l6-6-2-3z"/>`,
  demon: `<path class="art-cloth" d="M32 17L15 24 9 49l13-5-6 15 16-4 10 4 1-13 13 5-5-27-14-7z"/>
    <path class="art-metal" d="M25 12L17 4l4 16 6 5 4-1 6 2 8-10 2-13-11 11zM21 30l10 3 10-5 2 14-10 8-11-8zM26 46l-6 16h9l6-13 4 13h9l-8-17z"/>
    <path class="art-line" d="M21 29l-7 13 7 1m22-15 8 9 5-5"/><path class="art-blade" d="M44 47l7-6 11-24 2 12-9 15-5 7z"/>
    <path class="art-light" d="M25 18l6 2 6-2"/><path class="art-thread" d="M28 36l5-6 6 5-6 8z"/>`,
  wolf: `<path class="art-cloth" d="M7 44l7-12 19-4 9 4 7-10 7 6 3 7 9 3-8 6-10-1-7 8-24-3z"/>
    <path class="art-metal" d="M44 32l4-13 6 10 4-6 2 12 8 4-8 4-11-1z"/>
    <path class="art-line" d="M13 36l-7-2-3-7m19 20-4 10-5 1m18-11-1 12h-6m15-10 9 7h7m-9-12 11 8 5-1"/>
    <path class="art-rib" d="M19 36l11-4 11 4m-16-2-2 8m8-9-2 10m8-9-1 9"/><path class="art-light" d="M53 34l5 1"/>`,
  shell: `<path class="art-cloth" d="M14 43l8-14 15-5 16 6 8 12-8 8H20z"/>
    <path class="art-metal" d="M19 40l9-12 12-3 9 5 4 11-9 5H27zM49 37l10-2 6 7-7 6-8-2z"/>
    <path class="art-line" d="M23 36l-11 4-7 10m15-8-12 7-4 8m20-10-7 5-5 8m17-10-6 8 1 4m26-26 9-8 8 3m-13 12 11 3 3 8m-18-9 9 7 4 7m-18-10 5 9-1 5"/>
    <path class="art-rib" d="M28 31l5 5-3 7m9-15 4 6-4 9"/><path class="art-light" d="M55 41l6 1"/>`,
  wisp: `<path class="art-cloth" d="M34 7L23 20l-2 9-10 18 11-2-2 11 12-9 2 13 8-15 7 8-3-17-1-16z"/>
    <path class="art-metal" d="M26 20l8-7 7 9-2 14-7 3-7-7z"/><path class="art-light" d="M28 24l4 2 6-2"/>
    <path class="art-line" d="M23 28L13 35m30-5 13 7"/><path class="art-rib" d="M14 58l8-4m18 10 7-5m5-3 6-6"/>`,
  slime: `<path class="art-cloth" d="M11 54q1-17 11-26 13-11 26-2 11 8 13 28-10 5-25 5-15 0-25-5z"/>
    <path class="art-metal" d="M20 47q4-11 14-14 11-2 17 11-8 5-16 5-9 0-15-2z"/>
    <path class="art-rib" d="M24 34q4-5 10-4m9 8q4 3 5 8"/><path class="art-light" d="M28 42h4m9-1h4"/>`,
  skeleton: `<path class="art-cloth" d="M28 22l-8 10-4 24 12-4 7 6 11-5-4-22-7-9z"/>
    <path class="art-metal" d="M27 11l8-6 8 6-2 11-6 4-7-4zM25 27h20l-3 15H28zM28 45l-5 16h6l6-12 5 12h6l-5-16z"/>
    <path class="art-rib" d="M27 31h16m-15 5h14m-13 5h12"/>
    <path class="art-blade" d="M47 45l8-7 9-24 1 11-9 18-6 5z"/>
    <path class="art-light" d="M30 16h3m5 0h3"/>`,
  armor: `<path class="art-cloth" d="M21 20l-9 9-4 28 16-4 11 6 12-5 11 2-5-27-10-9z"/>
    <path class="art-metal" d="M25 11l10-6 10 6-2 13-8 4-8-4zM19 25l16 4 16-4 4 18-20 9-20-9zM24 46l-6 16h11l6-12 6 12h11l-6-16z"/>
    <path class="art-metal" d="M16 27l-8 6 2 14 9-5zm38 0 8 6-2 14-9-5z"/>
    <path class="art-blade" d="M52 46l6-5 8-22 2 10-8 17-5 4z"/>
    <path class="art-light" d="M29 16l6 2 6-2"/>`,
  'abyssal-executioner': `<path class="art-cloth" d="M20 18L8 27 4 59l18-6 13 8 14-8 18 5-7-32-13-8z"/>
    <path class="art-metal" d="M24 12L15 3l4 15 7 5 9-2 9 2 7-5 4-15-9 9-11-4zM18 27l17 6 17-6 4 17-21 10-21-10zM24 47l-7 15h11l7-12 7 12h11l-7-15z"/>
    <path class="art-metal" d="M15 26l-8 8 3 13 9-6zm40 0 8 8-3 13-9-6z"/>
    <path class="art-blade" d="M55 58l-3-24-5-6 8-21 6 16-2 9 2 26zM48 39l13 5-2 4-13-5z"/>
    <path class="art-light" d="M28 16l7 3 7-3M31 33l4 4 4-4-4 7z"/>`,
  guardian: `<path class="art-cloth" d="M6 55l11-19 6-3 10-10 16 3 10 11 6 19-9-3-8-11-8 12H21l-6 5z"/>
    <path class="art-metal" d="M15 39l10-13 11-6 11 6 9 15-14 5-7-7-10 7zM46 30l8-11 5 7-3 11z"/>
    <path class="art-line" d="M23 43l-7 15h-6m20-12-5 14h-6m31-15 6 13h7"/>
    <path class="art-light" d="M38 34l5 1 5-2"/>`,
  living: `<path class="art-cloth" d="M27 20l-6 9-5 27 20 2 13-5-8-24-5-9z"/>
    <path class="art-metal" d="M27 13l5-8 7 6 2 12-10 4-7-6zM26 54l-2 9h8l3-9 4 9h8l-5-11z"/>
    <path class="art-line" d="M28 30l-9 10m21-12 12 12v6"/><path class="art-blade" d="M47 44h10l2 10-7 3-6-4z"/>
    <path class="art-light" d="M29 17l7 1"/>`,
  unknown: `<path class="art-cloth" d="M9 50l10-22 17-11 18 14 9 20-17 7-21-2z"/><path class="art-light" d="M27 37h16"/>`,
};

export function undeadArtworkSvg(speciesId: string, state: 'deployed' | 'reserve' | 'dispersed'): string {
  const adopted = resolveAdoptedArtForSpecies(speciesId);
  if (adopted) {
    return `<svg class="nb-undead-art-svg" viewBox="0 0 72 68" data-adopted-art="${esc(adopted.key)}" data-art-state="${state}" aria-hidden="true">
    <ellipse cx="35" cy="62" rx="24" ry="3.8" class="art-shadow"/>
    <image class="art-adopted-image" href="${adopted.url}" x="3" y="2" width="66" height="62" preserveAspectRatio="xMidYMax meet"/>
  </svg>`;
  }
  const shape = necromanceSilhouette('UNDEAD', speciesId);
  return `<svg class="nb-undead-art-svg" viewBox="0 0 72 68" aria-hidden="true">
    <ellipse cx="35" cy="62" rx="26" ry="4" class="art-shadow"/>
    <ellipse cx="35" cy="62" rx="15" ry="2.2" class="art-shadow-core"/>
    <g class="art-unit-shape">${shapes[shape]}</g>
    <g class="art-sigil">
      <circle cx="35" cy="39" r="26" class="art-sigil-outer"/>
      <ellipse cx="35" cy="39" rx="25" ry="23"/>
      <path class="art-sigil-star" d="M35 12l28 27-28 27L7 39z"/>
      <path class="art-sigil-cross" d="M17 39h36M35 21v36"/>
      <circle cx="35" cy="39" r="4.5" class="art-sigil-core"/>
    </g>
  </svg>`;
}

function battleActorShape(save: NecromanceSave, actor: Participant) {
  const battle = save.combat!;
  if (actor.role === 'ENEMY' && battle.storyActor) {
    const { origin } = battle.storyActor;
    if (origin.sourceId === campaignCommanderRules.encounter.origin.sourceId) return 'commander';
    if (origin.kind === 'PERSON') return 'monarch';
    return origin.kind === 'PERSONALITY_BOUND' ? 'bound-predecessor' : 'cursed-knight';
  }
  const encounter = save.story?.encounters[battle.encounterId];
  const enemyTarget = battle.definition.enemyTarget?.kind === 'ENEMY_ONLY' ? battle.definition.enemyTarget :
    encounter && !isRegisteredDefinitionEncounterId(encounter.definitionId) &&
      resolveNecromanceEncounterDefinition(encounter.definitionId).origin === 'UNKNOWN' ? undefined : battle.definition.speciesId;
  const speciesId = actor.role === 'ENEMY' ? enemyTarget : save.actors.undeadById[actor.id]?.origin.speciesId;
  return necromanceSilhouette(actor.role, speciesId, actor.role === 'PROTAGONIST' && battle.control?.form?.state.kind === 'ACTIVE');
}

const faceCrop: Partial<Record<keyof typeof shapes, string>> = {
  wolf: '40 17 30 30', shell: '45 29 23 23', wisp: '20 6 29 29', slime: '17 24 37 37',
  guardian: '20 17 35 35', unknown: '16 16 38 38',
};

export function battleFace(save: NecromanceSave, actor: Participant) {
  const adopted = resolveAdoptedArtForBattleActor(save, actor);
  if (adopted) {
    return `<img class="nc-order-face nc-order-face-img" data-adopted-art="${esc(adopted.key)}" src="${adopted.url}" alt="" aria-hidden="true" style="object-position:${adoptedArtFacePosition(adopted.key)}" decoding="async">`;
  }
  const shape = battleActorShape(save, actor);
  return `<svg class="nc-order-face" viewBox="${faceCrop[shape] ?? '17 1 33 33'}" aria-hidden="true">${shapes[shape]}</svg>`;
}

export function battleGround(boss: boolean, background?: AdoptedBattleEnvAsset) {
  if (background) {
    return `<div class="nc-battle-ground nc-battle-ground-adopted" data-battle-bg="${esc(background.key)}"${boss ? ' data-boss-bg="true"' : ''} aria-hidden="true">
      <img class="nc-battle-bg-img" src="${background.url}" alt="" decoding="async">
    </div>`;
  }
  return `<svg class="nc-battle-ground" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
    <path fill="#17171e" d="M0 0h400v260H0z"/>
    ${boss ? `<g opacity=".38">
      <path fill="#292432" stroke="#504457" d="M139 118V70l77-33 77 33v48h-18V76l-59-25-59 25v42z"/>
      <path fill="#18151e" d="M157 118V76l59-25 59 25v42z"/>
    </g>` : ''}
    <path fill="#1d2324" d="M0 118h400v142H0z"/>
    <path fill="#1a2021" d="M0 145h135l-49 40H0zm193 0h58l38 40H192zM86 185h106l-1 60H12zm203 0h111v60h-54z"/>
    <path fill="none" stroke="#3d4240" d="M0 118h400M0 145h400M0 185h400M0 245h400M-7 260l177-142m20 142 4-142m166 142L225 118M480 260L251 118"/>
    <path fill="none" stroke="#8c7655" vector-effect="non-scaling-stroke" d="M0 228l43-11 35 6 49-25 38 3 31-25 51-11 36-24 33 3 34-16 50-6m-273 76-4 18 25 28m99-79 30 11 43 1"/>
  </svg>`;
}

function resourceBar(label: 'HP' | 'SP', current: number, max: number, name: string) {
  const ratio = max > 0 ? Math.max(0, Math.min(100, current / max * 100)) : 0;
  return `<span class="nc-status-bar" data-resource="${label}" role="meter" aria-label="${esc(name)}の${label}"
    aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${current}"><i style="width:${ratio}%"></i></span>`;
}

export function enemySmallBreakGauge(save: NecromanceSave, boss: boolean): string {
  const battle = save.combat;
  if (!battle || !save.rules?.rulesetVersion || !hasNecromanceBossBreak(save.rules.rulesetVersion)) return '';
  const intent = battle.control?.enemyIntent;
  const breakIntent = battle.phase !== 'SETTLED' && intent?.breakThreshold !== undefined ? intent : null;
  if (!boss && !breakIntent) return '';
  const phase: 'charging' | 'broken' | 'idle' = breakIntent ? (breakIntent.broken ? 'broken' : 'charging') : 'idle';
  const threshold = breakIntent?.breakThreshold ?? 100;
  const remaining = necromanceIntentBreakRemaining(breakIntent) ?? 0;
  const pct = phase === 'charging' && threshold > 0 ? Math.max(0, Math.min(100, Math.round(remaining * 100 / threshold))) : 0;
  const tag = phase === 'charging' ? '予兆中' : phase === 'broken' ? '阻止' : '待機';
  return `<div class="nc-boss-bar nc-enemy-break-small" data-enemy-break-small data-break-phase="${phase}" data-break-remaining="${remaining}" data-break-threshold="${threshold}" data-break-pct="${pct}">
    <b class="nc-enemy-break-label">ブレイク</b>
    <span class="nc-status-bar nc-break-small-bar" data-resource="BREAK" role="meter" aria-label="敵HP下のブレイクゲージ" aria-valuemin="0" aria-valuemax="${threshold}" aria-valuenow="${remaining}"><i style="width:${pct}%"></i></span>
    <em class="nc-enemy-break-tag">${tag}</em>
  </div>`;
}

export function battleEnemyHud(save: NecromanceSave, enemy: Participant, enemyLabel: string, boss: boolean): string {
  const battle = save.combat!;
  const res = save.inventory.resourcesByOwner[enemy.id];
  const hpRatio = enemy.stats.maxHp > 0 ? Math.max(0, Math.min(100, res.hp / enemy.stats.maxHp * 100)) : 0;
  const hasBleed = Boolean(battle.control?.statuses.some(status => status.targetId === enemy.id && status.kind === 'POISON'));
  const bleedAsset = adoptedBattleEffectByKey('bleed');
  const activeGuard = battle.phase !== 'SETTLED' ? battle.control?.enemyGuard?.active ?? null : null;
  const guardRemaining = activeGuard ? Math.max(0, activeGuard.expiresAtCount - battle.count) : 0;
  const guardPct = activeGuard ? Math.round(activeGuard.reductionBps / 100) : 0;
  const activeFrenzy = battle.phase !== 'SETTLED' && battle.control?.bossFrenzy && battle.control.bossFrenzy.stage > 0
    ? battle.control.bossFrenzy
    : null;
  const frenzyDmgPct = activeFrenzy ? Math.round(activeFrenzy.directAttackPowerBonusBps / 100) : 0;
  return `<section class="nc-boss-hud nc-ink-frame" data-enemy-hud data-status-actor="${esc(enemy.id)}" data-status-role="ENEMY" data-battle-inspect-actor="${esc(enemy.id)}"${hasBleed ? ' data-status-bleed="true"' : ''}${activeFrenzy ? ` data-boss-frenzy="true" data-boss-frenzy-stage="${activeFrenzy.stage}"` : ''} aria-label="敵の状態">
    <div class="nc-boss-portrait">${battleFace(save, enemy)}${hasBleed ? `<img class="nc-status-bleed-badge" data-battle-effect="bleed" src="${bleedAsset.url}" alt="" aria-hidden="true" decoding="async">` : ''}</div>
    <div class="nc-boss-info">
      <div class="nc-boss-name">
        <small>${boss ? 'BOSS' : '敵'}</small>
        <strong>${esc(enemyLabel)}</strong>
        ${activeGuard ? `<span class="nc-boss-guard-pill" data-enemy-guard="true" data-enemy-guard-remaining="${guardRemaining}" data-enemy-guard-expires="${activeGuard.expiresAtCount}">防護 ${guardPct}%軽減</span>` : ''}
        ${activeFrenzy ? `<span class="nc-boss-frenzy-pill" data-boss-frenzy-pill="true" data-boss-frenzy-stage="${activeFrenzy.stage}" data-boss-frenzy-max="${activeFrenzy.maxStage}">狂暴化 ${activeFrenzy.stage}</span>` : ''}
      </div>
      <div class="nc-boss-bar" data-primary-vitals>
        <b>HP</b>
        <span class="nc-status-bar nc-boss-hp-bar" data-resource="HP" role="meter" aria-label="${esc(enemyLabel)}のHP" aria-valuemin="0" aria-valuemax="${enemy.stats.maxHp}" aria-valuenow="${res.hp}"><i style="width:${hpRatio}%"></i></span>
        <em>${res.hp} / ${enemy.stats.maxHp}</em>
      </div>
      ${enemySmallBreakGauge(save, boss)}
      ${activeFrenzy ? `<div class="nc-boss-frenzy-note" data-boss-frenzy-banner="true" data-boss-frenzy-stage="${activeFrenzy.stage}" role="status"><strong>狂暴化 段階${activeFrenzy.stage}</strong><span>直撃+${frenzyDmgPct}% · 溜め短縮-${activeFrenzy.windupReductionCounts}</span></div>` : ''}
    </div>
  </section>`;
}

export function battlePartyHud(save: NecromanceSave, allies: readonly Participant[], labelOf: (actor: Participant) => string): string {
  const control = save.combat?.control;
  const bleedAsset = adoptedBattleEffectByKey('bleed');
  return `<section class="nc-party-hud" data-party-hud aria-label="味方の状態">
    <div class="nc-party-label">
      <span>味方 <strong>${allies.length}体</strong></span>
      <small><span>HP</span> 体力　<b>SP</b> スキル</small>
    </div>
    <div class="nc-party-grid" data-party-size="${allies.length}">
      ${allies.map(actor => {
        const res = save.inventory.resourcesByOwner[actor.id];
        const { maxHp, maxSp } = actor.stats;
        const isLeader = actor.role === 'PROTAGONIST';
        const label = labelOf(actor);
        const down = res.hp === 0 ? (actor.role === 'UNDEAD' ? '離散' : '戦闘不能') : '';
        const hasBleed = Boolean(control?.statuses.some(status => status.targetId === actor.id && status.kind === 'POISON'));
        const conditions = control?.statuses.filter(status => status.targetId === actor.id)
          .map(status => status.kind === 'POISON' ? '毒' : '阻害').join('・');
        const isTargeted = Boolean(control?.enemyIntent && !control.enemyIntent.broken && control.enemyIntent.targetId === actor.id);
        const vitalsAttr = isLeader ? 'data-primary-vitals' : 'data-companion-vitals';
        return `<button type="button" class="nc-party-unit nc-ink-frame${isLeader ? ' is-leader' : ''}${down ? ' is-down' : ''}" data-status-actor="${esc(actor.id)}" data-status-role="${actor.role}" data-battle-inspect-actor="${esc(actor.id)}"${isTargeted ? ' data-enemy-target="true"' : ''}${hasBleed ? ' data-status-bleed="true"' : ''} aria-label="${esc(label)}の状態">
          <span class="nc-party-unit-face">${battleFace(save, actor)}${hasBleed ? `<img class="nc-status-bleed-badge" data-battle-effect="bleed" src="${bleedAsset.url}" alt="" aria-hidden="true" decoding="async">` : ''}</span>
          <span class="nc-party-unit-info" ${vitalsAttr}>
            <strong>${down || conditions ? `<em class="nc-unit-down">${down || conditions}</em> ` : ''}${esc(label)}</strong>
            <span class="nc-party-meter"><b>HP</b><em>${res.hp} / ${maxHp}</em>${resourceBar('HP', res.hp, maxHp, label)}</span>
            ${actor.role !== 'RESCUE' ? `<span class="nc-party-meter"><b>SP</b><em>${res.sp} / ${maxSp}</em>${resourceBar('SP', res.sp, maxSp, label)}</span>` : ''}
          </span>
        </button>`;
      }).join('')}
    </div>
  </section>`;
}

export function battleArtwork(save: NecromanceSave, name: (id: string) => string, stage = false, tell = '', abyss = false) {
  const battle = save.combat!, control = battle.control;
  const roleLabels = { PROTAGONIST: '主人公', UNDEAD: '死霊', ENEMY: '敵', RESCUE: '生者' };
  const order = [...battle.participants.filter(actor => actor.role !== 'ENEMY'), ...battle.participants.filter(actor => actor.role === 'ENEMY')];
  const bleedAsset = adoptedBattleEffectByKey('bleed');
  const floorMarkAsset = adoptedBattleEffectByKey('floorMark');
  const unit = (actor: (typeof order)[number]) => {
      const shape = battleActorShape(save, actor);
      const adopted = resolveAdoptedArtForBattleActor(save, actor);
      const resource = save.inventory.resourcesByOwner[actor.id];
      const ratio = Math.max(0, Math.min(100, resource.hp / actor.stats.maxHp * 100));
      const companion = actor.role === 'UNDEAD' || actor.role === 'RESCUE';
      const dispersed = actor.role === 'UNDEAD' && resource.hp === 0;
      const enemyTell = actor.role === 'ENEMY' && !!control?.enemyIntent;
      const enemyTellBroken = enemyTell && Boolean(control?.enemyIntent?.broken);
      const enemyTargetHit = Boolean(control?.enemyIntent && !control.enemyIntent.broken && control.enemyIntent.targetId === actor.id);
      const enemyTellWeakened = enemyTell && Boolean(control?.enemyIntent?.weakened);
      const enemyGuarding = actor.role === 'ENEMY' && Boolean(control?.enemyGuard?.active);
      const enemyFrenzyStage = actor.role === 'ENEMY' && battle.phase !== 'SETTLED' ? (control?.bossFrenzy?.stage ?? 0) : 0;
      const hasBleedStatus = Boolean(control?.statuses.some(status => status.targetId === actor.id && status.kind === 'POISON'));
      return `<figure class="nb-unit" aria-label="${esc(roleLabels[actor.role] + '　' + name(actor.id))}"
        data-art-actor="${esc(actor.id)}" data-art-role="${actor.role}" data-shape="${shape}"${adopted ? ` data-adopted-art="${esc(adopted.key)}"${adopted.key.startsWith('job-') ? ' data-job-portrait="true"' : ''}` : ''}
        data-down="${resource.hp === 0}" data-tell="${enemyTell}" data-tell-weakened="${enemyTellWeakened}" data-tell-broken="${enemyTellBroken}" data-enemy-guard="${enemyGuarding}" data-target="${enemyTargetHit}"
        data-active="${actor.id === battle.activeId}" data-directive="${Boolean(control?.pendingDirective && control.pendingDirective.actorId === actor.id)}"${hasBleedStatus ? ' data-status-bleed="true"' : ''}${enemyFrenzyStage > 0 ? ` data-boss-frenzy-stage="${enemyFrenzyStage}"` : ''}>
        <svg class="nb-silhouette" viewBox="0 0 72 68"${stage ? ' preserveAspectRatio="xMidYMax meet"' : ''} aria-hidden="true">
          ${adopted?.key.startsWith('job-') ? `<defs><filter id="nb-job-keyout" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  18 18 18 0 -0.45"/></filter></defs>` : ''}
          <ellipse cx="35" cy="62" rx="26" ry="4" class="art-shadow"/>
          <ellipse cx="35" cy="62" rx="15" ry="2.2" class="art-shadow-core"/>
          ${shape === 'demon' ? `<g class="art-demon-flame" aria-hidden="true">
            <path class="art-flame-outer" d="M25 46q-9-13-2-28q6 5 4 11q6-15 17-21q-3 10 4 13q8-15 16-7q-7 9-3 19q-4-3-8 0q-2 11-13 13z"/>
            <path class="art-flame-inner" d="M29 42q-5-9-1-18q4 3 3 7q5-10 12-14q-1 6 3 9q6-10 11-4q-4 6-2 13q-3-2-6 0q-1 7-9 7z"/>
          </g>` : ''}
          ${actor.role === 'ENEMY' ? `<g class="art-enemy-aura" aria-hidden="true">
            <path class="art-dread-wave" d="M9 58Q5 32 24 16Q35 6 48 12Q64 20 65 58"/>
          </g>` : ''}
          <g class="art-unit-shape">${adopted ? (actor.role === 'UNDEAD' ? `<g transform="translate(72 0) scale(-1 1)"><image class="art-adopted-image" href="${adopted.url}" x="2" y="2" width="68" height="62" preserveAspectRatio="xMidYMax meet"/></g>` : `<image class="art-adopted-image" href="${adopted.url}" x="2" y="2" width="68" height="62" preserveAspectRatio="xMidYMax meet"${adopted.key.startsWith('job-') ? ' filter="url(#nb-job-keyout)"' : ''}/>`) : shapes[shape]}</g>
          <g class="art-sigil">
            <circle cx="35" cy="39" r="26" class="art-sigil-outer"/>
            <ellipse cx="35" cy="39" rx="25" ry="23"/>
            <path class="art-sigil-star" d="M35 12l28 27-28 27L7 39z"/>
            <path class="art-sigil-cross" d="M17 39h36M35 21v36"/>
            <circle cx="35" cy="39" r="4.5" class="art-sigil-core"/>
          </g>
        </svg>
        ${stage && hasBleedStatus ? `<img class="nc-status-bleed-badge" data-battle-effect="bleed" src="${bleedAsset.url}" alt="" aria-hidden="true" decoding="async">` : ''}
        ${!stage ? `<figcaption title="${esc(name(actor.id))}">${esc(name(actor.id))}</figcaption>
        <div class="nb-art-hp" role="meter" aria-label="${esc(name(actor.id))}のHP" aria-valuemin="0" aria-valuemax="${actor.stats.maxHp}" aria-valuenow="${resource.hp}">
          <span style="width:${ratio}%"></span></div>` : ''}
        ${!stage && companion ? `<div class="nc-actor-resources" data-companion-vitals>
          <span>HP ${resource.hp}</span>
          ${dispersed ? '<strong>離散</strong>' : actor.role === 'UNDEAD' ? `<span>SP ${resource.sp}</span>` : resource.hp === 0 ? '<strong>戦闘不能</strong>' : ''}
        </div>` : ''}
        ${stage ? `<span class="nc-foot-ring" aria-hidden="true"></span>` : ''}
        ${stage && (actor.id === battle.activeId || enemyTargetHit) ? `<figcaption class="nc-field-name">${esc(name(actor.id))}<b>${actor.id === battle.activeId ? '行動' : ''}${enemyTargetHit ? ' 対象' : ''}</b></figcaption>` : ''}
        ${stage && enemyTargetHit ? '<span class="nc-target-seep" aria-hidden="true"></span>' : ''}
        ${stage ? `<button type="button" class="nc-arena-target" data-arena-target="${esc(actor.id)}"
          aria-label="${esc(name(actor.id))}を対象に選ぶ" hidden></button>` : ''}
      </figure>`;
  };
  if (!stage) return `<div class="nb-tableau" aria-label="戦場の配置">${order.map(unit).join('')}</div>`;
  const definitionId = save.story?.encounters[battle.encounterId]?.definitionId;
  const scene = definitionId && battleMusic(definitionId);
  const grade = scene === 'battleDepth' ? 'depth' : scene === 'battleRegion' ? 'region'
    : scene === 'battleArea' || battle.definition.rank === 'ELITE' || battle.storyActor ? 'area' : 'normal';
  const allies = order.filter(actor => actor.role !== 'ENEMY');
  const enemy = order.find(actor => actor.role === 'ENEMY')!;
  return `<div class="nb-tableau" aria-label="戦場の配置">
    <div class="nc-arena-allies" data-party-size="${allies.length}">${allies.map(unit).join('')}</div>
    <div class="nc-arena-enemy" data-enemy-grade="${grade}">${abyss ? '<span class="nc-abyss-seep" aria-hidden="true"></span>' : ''}<img class="nc-battle-floor-mark" data-battle-effect="floor-mark" src="${floorMarkAsset.url}" alt="" aria-hidden="true" decoding="async">${unit(enemy)}</div>
    ${tell}
  </div>`;
}
