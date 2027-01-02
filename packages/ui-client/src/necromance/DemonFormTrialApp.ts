import {
  NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION,
  NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION,
  NECROMANCE_OPENING_FOURTH_JOBS_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_FIX_VERSION,
  NECROMANCE_WEDGE_REDESIGN_CANDIDATE_VERSIONS,
  NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS,
  hasNecromanceDemonFormAllJobs,
  hasNecromanceFourthJobs,
  necromanceDemonFormJobSkillsForJob,
} from '@necromance/cardinal-engine';
import {
  actorStats18,
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  necromanceJobIds,
  necromanceJobs,
  type JobTrialEncounterId,
  type NecromanceJobId,
  type NecromanceSave,
  type Operation,
} from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { BattlePlayback } from './BattlePlayback.js';
import { openingError } from './OpeningChoices.js';
import { bindBattleTimelinePreview, tacticalBattle, type BattleChoices } from './TacticalBattle.js';
import './zero-base-tokens.css';
import './zero-base-components.css';
import '../ui-theme.css';
import '../style.css';
import './display.css';
import './openingStyles.js';
import './cycle-presentation.css';
import './final-vfx.css';

const TIER1_JOBS: readonly NecromanceJobId[] = ['WARRIOR', 'MAGE', 'WARDEN'];
const TIER2_JOBS: readonly NecromanceJobId[] = ['BREAKER_KNIGHT', 'SOUL_MARSHAL', 'WEDGE', 'HEALER'];
const TIER3_JOBS: readonly NecromanceJobId[] = ['RIFT_KNIGHT', 'GHOST_GENERAL', 'TIME_WARDEN', 'SANCTUARY', 'SOUL_MASTER', 'OATH_HERO'];
const TIER4_JOBS: readonly NecromanceJobId[] = ['RIFT_SAINT', 'NETHER_GRAND_GENERAL', 'CHRONO_SEVERER', 'SANCTUARY_GUARDIAN', 'OATH_CHAMPION', 'SOUL_ARMY_COMMANDER'];
const STORAGE_KEY = 'necromance-demon-form-trial-v1';
const PRODUCER_ID = 'DEMON_TRIAL_UI';
const AUTO_TURN_DELAY_MS = 280;

const root = document.querySelector<HTMLDivElement>('#nb-opening')!;
root.classList.add('nb-zero-base-root');

const playback = new BattlePlayback();
let save: NecromanceSave;
let battleChoices: BattleChoices = {};
let battleControlOpener = '';
let commands = new Map<string, Operation>();
let busy = false;
let automaticTurn: number | undefined;
let notice = '';
let resumed = false;

function nextCommand(state: NecromanceSave, operation: Operation) {
  const seq = (state.receipts.byProducer[PRODUCER_ID]?.highWater ?? 0) + 1;
  return {
    producerId: PRODUCER_ID,
    actionSeq: seq,
    commandId: `${PRODUCER_ID}_${seq}`,
    expectedRevision: state.revision,
    operation,
  };
}

function selectedTrialRulesetVersion(): string {
  const raw = new URLSearchParams(window.location.search).get('candidate')?.trim();
  const upper = raw?.toUpperCase();
  if (upper === 'P0' || raw === NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION) {
    return NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION;
  }
  if (upper === 'A' || upper === 'B' || upper === 'C') {
    return NECROMANCE_WEDGE_REDESIGN_CANDIDATE_VERSIONS[upper];
  }
  if (upper === 'B_FIX') {
    return NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_FIX_VERSION;
  }
  if (upper === 'STAGE2' || upper === 'STAGE2_BASE') {
    return NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.base;
  }
  if (upper === 'ALL13' || upper === 'PR_C' || raw === NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION) {
    return NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION;
  }
  if (upper === 'ALL19' || upper === 'FOURTH' || upper === 'FOURTH_JOBS' || raw === NECROMANCE_OPENING_FOURTH_JOBS_VERSION) {
    return NECROMANCE_OPENING_FOURTH_JOBS_VERSION;
  }
  const lower = raw?.toLowerCase();
  if (lower && Object.hasOwn(NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS, lower)) {
    return NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS[lower as keyof typeof NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS];
  }
  return NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION;
}

function allowedJobsForVersion(rulesetVersion: string): readonly NecromanceJobId[] {
  if (hasNecromanceFourthJobs(rulesetVersion)) return necromanceJobIds;
  return hasNecromanceDemonFormAllJobs(rulesetVersion)
    ? [...TIER1_JOBS, ...TIER2_JOBS, ...TIER3_JOBS]
    : TIER2_JOBS;
}

function createFreshTrial(jobId?: NecromanceJobId, deployUndeadCount = 1): NecromanceSave {
  const rulesetVersion = selectedTrialRulesetVersion();
  const allowedJobs = allowedJobsForVersion(rulesetVersion);
  let state = createNecromanceGame({
    worldId: hasNecromanceDemonFormAllJobs(rulesetVersion) ? 'DEMON_FORM_TRIAL_PRC' : 'DEMON_FORM_TRIAL_P0',
    seed: 20261225,
    rulesetVersion,
    purpose: 'DEMON_FORM_TRIAL',
  });
  if (jobId && allowedJobs.includes(jobId) && jobId !== state.progression.jobs?.current) {
    state = applyNecromanceCommand(state, nextCommand(state, { kind: 'JOB_CHANGE', jobId })).save;
  }
  const targetDeployed = state.ownership.ownedIds.slice(0, Math.max(0, Math.min(deployUndeadCount, state.ownership.ownedIds.length)));
  if (targetDeployed.length !== state.ownership.deployedIds.length) {
    state = applyNecromanceCommand(state, nextCommand(state, {
      kind: 'PREPARE',
      deployedIds: targetDeployed,
      core: state.progression.core,
    })).save;
  }
  return state;
}

function battleActive(): boolean {
  return Boolean(save.combat && save.combat.phase !== 'SETTLED');
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, encodeNecromanceSave(save));
  } catch {
    /* Detached trial storage is best-effort. */
  }
}

function scheduleAutomaticTurn() {
  window.clearTimeout(automaticTurn);
  if (busy || playback.cinematicLocked || document.hidden || save.combat?.phase !== 'AUTO_PENDING') return;
  const revision = save.revision;
  const advance = () => {
    if (!busy && !playback.cinematicLocked && !document.hidden && save.revision === revision && save.combat?.phase === 'AUTO_PENDING') {
      const remaining = playback.hitEffectRemaining;
      if (remaining > 0) {
        automaticTurn = window.setTimeout(advance, remaining);
      } else {
        dispatch({ kind: 'ADVANCE' });
      }
    }
  };
  automaticTurn = window.setTimeout(advance, AUTO_TURN_DELAY_MS);
}

function paintBattleTarget(highlightedTarget: string, candidates: readonly string[]) {
  const allowed = new Set(candidates);
  for (const button of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-arena-target]'))) {
    const id = button.dataset.arenaTarget ?? '';
    button.hidden = !allowed.has(id);
    button.setAttribute('aria-pressed', String(Boolean(highlightedTarget && id === highlightedTarget)));
  }
}

function refreshBattleControls(focusSelector?: string, resetScroll = false) {
  const battle = root.querySelector<HTMLElement>('[data-live-battle]');
  const controls = battle?.querySelector<HTMLElement>('[data-battle-inputs]');
  const sheetHost = battle?.querySelector<HTMLElement>('[data-battle-sheet-host]');
  if (!battle || !controls || !battleActive()) return;
  const oldScroll = (sheetHost ?? controls).querySelector('.nc-battle-sheet-body')?.scrollTop ?? 0;
  const view = tacticalBattle(save, battleChoices, resumed, playback, true);
  commands = view.commands;
  const order = battle.querySelector<HTMLElement>('.nb-order');
  if (order) order.outerHTML = view.timelineHtml;
  if (sheetHost) sheetHost.innerHTML = view.sheetHtml;
  controls.innerHTML = view.controlsHtml;
  battle.dataset.battleSheetOpen = String(view.sheetOpen);
  paintBattleTarget(view.highlightedTarget, view.targetCandidates);
  const body = (sheetHost ?? controls).querySelector('.nc-battle-sheet-body');
  if (body && !resetScroll) body.scrollTop = oldScroll;
  if (focusSelector) battle.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
}

function closeBattleControls() {
  battleChoices = Object.fromEntries(Object.entries(battleChoices).filter(([key]) =>
    key === 'battleDirective' || key.startsWith('directiveAbility-') || key.startsWith('directiveTarget-')));
  const opener = battleControlOpener || '[data-battle-panel="skills"]';
  refreshBattleControls(opener, true);
  battleControlOpener = '';
}

function renderBase(): string {
  const jobs = save.progression.jobs!;
  const currentJob = jobs.current;
  const allJobsEnabled = hasNecromanceDemonFormAllJobs(save.rules.rulesetVersion);
  const fourthJobsEnabled = hasNecromanceFourthJobs(save.rules.rulesetVersion);
  const stats = actorStats18(save, save.identity.protagonistId);
  const heroRes = save.inventory.resourcesByOwner[save.identity.protagonistId];
  const deployedCount = save.ownership.deployedIds.length;
  const maxOwnedUndead = save.ownership.ownedIds.length;
  const jobSkills = necromanceDemonFormJobSkillsForJob(save.rules.rulesetVersion, currentJob);
  const battle = save.combat;
  const settledLabel = battle?.phase === 'SETTLED'
    ? (battle.outcome === 'VICTORY' ? '勝利しました。拠点へ戻れます。' : battle.outcome === 'DEFEAT' ? '敗北しました。拠点へ戻れます。' : '撤退しました。拠点へ戻れます。')
    : '';
  const jobButton = (id: NecromanceJobId) => `<button type="button" class="nc-battle-btn ${currentJob === id ? 'nc-battle-btn-demon' : 'nc-battle-btn-soft'} nc-ink-frame" data-trial-job="${id}" data-job-tier="${necromanceJobs[id].tier}" ${currentJob === id ? 'data-demon-ready="true" aria-pressed="true"' : 'aria-pressed="false"'}${battle ? ' disabled' : ''}>${esc(necromanceJobs[id].label)}</button>`;
  const jobSelectorHtml = allJobsEnabled
    ? `<p style="margin:4px 0 4px; font-size:0.74rem; color:#bfb39a;">1次職（3職）</p>
        <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:5px;" role="group" aria-label="1次職の切替">
          ${TIER1_JOBS.map(jobButton).join('')}
        </div>
        <p style="margin:6px 0 4px; font-size:0.74rem; color:#bfb39a;">2次職（4職）</p>
        <div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:5px;" role="group" aria-label="2次職の切替">
          ${TIER2_JOBS.map(jobButton).join('')}
        </div>
        <p style="margin:6px 0 4px; font-size:0.74rem; color:#bfb39a;">3次職（6職）</p>
        <div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:5px;" role="group" aria-label="3次職の切替">
          ${TIER3_JOBS.map(jobButton).join('')}
        </div>
        ${fourthJobsEnabled ? `<p style="margin:6px 0 4px; font-size:0.74rem; color:#bfb39a;">4次職（6職）</p>
        <div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:5px;" role="group" aria-label="4次職の切替">
          ${TIER4_JOBS.map(jobButton).join('')}
        </div>` : ''}`
    : `<div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:6px;" role="group" aria-label="2次職の切替">
          ${TIER2_JOBS.map(jobButton).join('')}
        </div>`;
  return `<header class="nb-frame-header nc-battle-header">
    <div class="nc-battle-header-title">
      <small>${fourthJobsEnabled ? '4次職 仮数値試遊版' : allJobsEnabled ? 'PR C 仮数値試遊版' : 'P0 試遊版'} (${esc(save.rules.rulesetVersion)})</small>
      <h1 tabindex="-1">${fourthJobsEnabled ? '魔神化・全19職専用技 試遊' : allJobsEnabled ? '魔神化・全13職専用技 試遊' : '魔神化・4職専用技 試遊'}</h1>
    </div>
    <button type="button" class="nc-session-button" data-trial-reset>初期化</button>
  </header>
  <div data-opening-stage class="nb-zero-stage-container">
    <main class="no-stage" style="padding:10px 12px; display:grid; gap:10px; overflow-y:auto;">
      ${battle?.phase === 'SETTLED' ? `<section class="nc-ink-frame" style="padding:10px; background:#231b2d; border:1px solid #b77cf2;">
        <p role="status" data-trial-settled style="margin:0 0 8px;">${esc(settledLabel)}</p>
        <button type="button" class="nc-battle-btn nc-battle-btn-main nc-ink-frame" data-trial-return style="width:100%;">拠点へ戻る</button>
      </section>` : ''}
      <section class="nc-ink-frame" style="padding:10px; background:#1b1e22; border:1px solid #6a5a44;">
        <h2 style="margin:0 0 6px; font-size:0.95rem;">1. 職業を選ぶ（${fourthJobsEnabled ? '全19職' : allJobsEnabled ? '全13職' : '2次職 4職'}）</h2>
        ${jobSelectorHtml}
        <p style="margin:8px 0 4px; font-size:0.8rem; color:#d8cbb0;">Lv.${save.progression.hero.level} · HP ${heroRes.hp}/${stats.maxHp} · SP ${heroRes.sp}/${stats.maxSp} · 物攻 ${stats.patk} / 魔攻 ${stats.matk} / 器用 ${stats.dex}</p>
        <ul style="margin:4px 0 0; padding-left:1.1rem; font-size:0.78rem; color:#e6d5f7;" data-trial-job-skills>
          ${jobSkills.map(skill => `<li><strong>${esc(skill.name)}</strong>（SP ${skill.spCost} / 仮数値 provisional）: ${esc(skill.shortDescription)}</li>`).join('')}
        </ul>
      </section>
      <section class="nc-ink-frame" style="padding:10px; background:#1b1e22; border:1px solid #6a5a44;">
        <h2 style="margin:0 0 6px; font-size:0.95rem;">2. 編成（死霊の同行）</h2>
        <div style="display:flex; gap:6px;" role="group" aria-label="死霊の同行切替">
          <button type="button" class="nc-battle-btn ${deployedCount === 1 ? 'nc-battle-btn-main' : 'nc-battle-btn-soft'} nc-ink-frame" data-trial-undead="1" aria-pressed="${deployedCount === 1}"${battle ? ' disabled' : ''}>死霊1体</button>
          ${maxOwnedUndead >= 2 ? `<button type="button" class="nc-battle-btn ${deployedCount === 2 ? 'nc-battle-btn-main' : 'nc-battle-btn-soft'} nc-ink-frame" data-trial-undead="2" aria-pressed="${deployedCount === 2}"${battle ? ' disabled' : ''}>死霊2体</button>` : ''}
          ${maxOwnedUndead >= 3 ? `<button type="button" class="nc-battle-btn ${deployedCount === 3 ? 'nc-battle-btn-main' : 'nc-battle-btn-soft'} nc-ink-frame" data-trial-undead="3" aria-pressed="${deployedCount === 3}"${battle ? ' disabled' : ''}>死霊3体</button>` : ''}
          <button type="button" class="nc-battle-btn ${deployedCount === 0 ? 'nc-battle-btn-main' : 'nc-battle-btn-soft'} nc-ink-frame" data-trial-undead="0" aria-pressed="${deployedCount === 0}"${battle ? ' disabled' : ''}>主人公単独</button>
        </div>
      </section>
      <section class="nc-ink-frame" style="padding:10px; background:#1b1e22; border:1px solid #6a5a44;">
        <h2 style="margin:0 0 6px; font-size:0.95rem;">3. 試遊戦闘を開始</h2>
        <div style="display:flex; gap:6px;">
          <button type="button" class="nc-battle-btn nc-battle-btn-demon nc-ink-frame" data-demon-ready="true" data-trial-fight="C"${battle ? ' disabled' : ''}>エリアボス戦（予兆あり）</button>
          <button type="button" class="nc-battle-btn nc-battle-btn-soft nc-ink-frame" data-trial-fight="A"${battle ? ' disabled' : ''}>哨戒戦</button>
        </div>
      </section>
      ${notice ? `<p role="status" data-trial-notice style="margin:0; font-size:0.82rem; color:#f2d596;">${esc(notice)}</p>` : ''}
    </main>
  </div>
  <footer class="nb-frame-footer"></footer>`;
}

function render() {
  if (battleActive()) {
    const view = tacticalBattle(save, battleChoices, resumed, playback, true);
    commands = view.commands;
    const jobLabel = necromanceJobs[save.progression.jobs!.current].label;
    const allJobsEnabled = hasNecromanceDemonFormAllJobs(save.rules.rulesetVersion);
  const fourthJobsEnabled = hasNecromanceFourthJobs(save.rules.rulesetVersion);
    root.innerHTML = `<header class="nb-frame-header nc-battle-header">
      <div class="nc-battle-header-title">
        <small>${esc(jobLabel)} · ${allJobsEnabled ? 'PR C試遊' : 'P0試遊'}</small>
        <h1 tabindex="-1">戦闘</h1>
      </div>
      <span data-count="${view.count}" hidden></span>
      <button type="button" class="nc-session-button" data-trial-motion>${playback.motion ? '演出あり' : '演出なし'}</button>
    </header>
    <div data-opening-stage class="nb-zero-stage-container">${view.html}</div>
    <footer class="nb-frame-footer"></footer>`;
    paintBattleTarget(view.highlightedTarget, view.targetCandidates);
    void playback.attachSword(root, save);
  } else {
    commands = new Map();
    root.innerHTML = renderBase();
  }
}

function dispatch(operation: Operation): boolean {
  if (busy || playback.cinematicLocked) return false;
  busy = true;
  root.setAttribute('aria-busy', 'true');
  window.clearTimeout(automaticTurn);
  playback.stopSword();
  notice = '';
  let play = false;
  try {
    const before = save;
    const res = applyNecromanceCommand(save, nextCommand(save, operation));
    save = res.save;
    playback.record(before, save, res.result);
    play = playback.cues.length > 0;
    if (operation.kind === 'JOB_TRIAL_BATTLE' || operation.kind.startsWith('ACT') || operation.kind === 'FORM_PASS') {
      battleChoices = {};
      battleControlOpener = '';
    } else if (operation.kind === 'FORM_ACTIVATE') {
      battleChoices = playback.willPlayMajor ? {} : { battlePanel: 'skills' };
      battleControlOpener = '';
    }
    resumed = false;
    persist();
  } catch (error) {
    notice = openingError(error);
    busy = false;
    root.removeAttribute('aria-busy');
    render();
    scheduleAutomaticTurn();
    return false;
  }
  busy = false;
  root.removeAttribute('aria-busy');
  render();
  const afterPlayback = () => {
    if (operation.kind === 'FORM_ACTIVATE' && battleActive() && save.combat?.control?.form?.state.kind === 'ACTIVE') {
      battleChoices = { battlePanel: 'skills' };
      refreshBattleControls('.nc-battle-sheet h2', true);
    }
    scheduleAutomaticTurn();
  };
  if (play) {
    playback.play(root, save, playback.willPlayMajor ? afterPlayback : undefined);
    if (!playback.willPlayMajor) afterPlayback();
  } else {
    afterPlayback();
  }
  return true;
}

root.addEventListener('click', event => {
  const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null;
  if (!target || target.disabled || busy || playback.cinematicLocked) return;

  if ('trialReset' in target.dataset) {
    localStorage.removeItem(STORAGE_KEY);
    save = createFreshTrial(save.progression.jobs?.current, save.ownership.deployedIds.length);
    battleChoices = {};
    playback.cues = [];
    notice = '試遊データを初期化しました。';
    persist();
    render();
    return;
  }
  if ('trialMotion' in target.dataset) {
    playback.set('motion', !playback.motion);
    render();
    return;
  }
  if (target.dataset.trialJob && allowedJobsForVersion(save.rules.rulesetVersion).includes(target.dataset.trialJob as NecromanceJobId)) {
    dispatch({ kind: 'JOB_CHANGE', jobId: target.dataset.trialJob as NecromanceJobId });
    return;
  }
  if (target.dataset.trialUndead !== undefined) {
    const count = Math.max(0, Math.min(Number(target.dataset.trialUndead) || 0, save.ownership.ownedIds.length));
    dispatch({
      kind: 'PREPARE',
      deployedIds: save.ownership.ownedIds.slice(0, count),
      core: save.progression.core,
    });
    return;
  }
  if (target.dataset.trialFight) {
    dispatch({ kind: 'JOB_TRIAL_BATTLE', encounter: target.dataset.trialFight as JobTrialEncounterId });
    return;
  }
  if ('trialReturn' in target.dataset) {
    dispatch({ kind: 'JOB_TRIAL_RETURN' });
    return;
  }

  const registeredOp = commands.get(target.dataset.command ?? '');
  if (registeredOp) {
    dispatch(registeredOp);
    return;
  }
  if ('battleClose' in target.dataset && battleActive()) {
    closeBattleControls();
    return;
  }
  if (target.dataset.battlePanel && battleActive()) {
    const { battlePanel } = target.dataset;
    const selector = `[data-battle-panel="${CSS.escape(battlePanel)}"]`;
    if (!battleChoices.battlePanel || battleChoices.battlePanel === 'actions') battleControlOpener = selector;
    delete battleChoices.battleSkillPicked;
    battleChoices.battlePanel = battlePanel;
    refreshBattleControls(battlePanel === 'actions' ? battleControlOpener || '[data-battle-panel="skills"]' : '.nc-battle-sheet h2', true);
    return;
  }
  if (target.dataset.battleSelectSkill && battleActive()) {
    battleChoices.battleSkill = target.dataset.battleSelectSkill;
    battleChoices.battleSkillPicked = '1';
    battleChoices.battlePanel = 'skills';
    refreshBattleControls('.nc-battle-sheet h2', true);
    return;
  }
  if ('battleSkillBack' in target.dataset && battleActive()) {
    delete battleChoices.battleSkillPicked;
    battleChoices.battlePanel = 'skills';
    refreshBattleControls('.nc-battle-sheet h2', true);
    return;
  }
  if (target.dataset.battleChooseTarget && target.dataset.battleTargetKey && battleActive()) {
    battleChoices[target.dataset.battleTargetKey] = target.dataset.battleChooseTarget;
    refreshBattleControls();
    return;
  }
  if (target.dataset.battleInspectActor && battleActive()) {
    const alreadyStatus = battleChoices.battlePanel === 'status';
    if (!battleChoices.battlePanel || battleChoices.battlePanel === 'actions') battleControlOpener = '[data-battle-panel="status"]';
    delete battleChoices.battleSkillPicked;
    battleChoices.battleStatus = target.dataset.battleInspectActor;
    battleChoices.battlePanel = 'status';
    refreshBattleControls(alreadyStatus ? undefined : '.nc-battle-sheet h2', !alreadyStatus);
    return;
  }
});

root.addEventListener('change', event => {
  if (busy || playback.cinematicLocked || !(event.target instanceof HTMLSelectElement)) return;
  const key = event.target.dataset.select;
  if (!key) return;
  if (key.startsWith('media-')) playback.set(key.slice(6), event.target.value === 'on');
  else battleChoices[key] = event.target.value;
  if (battleActive()) refreshBattleControls(`[data-select="${CSS.escape(key)}"]`);
});

bindBattleTimelinePreview(root, () => ({
  save,
  choice: battleChoices,
  resumed,
  playback,
  automatic: true,
  active: Boolean(!busy && !playback.cinematicLocked && battleActive()),
}));

// Initialize from URL parameters or localStorage.
const params = new URLSearchParams(window.location.search);
if (params.get('motion') === 'off') playback.set('motion', false);
const paramJob = params.get('job') as NecromanceJobId | null;
const paramUndead = params.get('undead');
const resetRequested = params.get('reset') === '1' || Boolean(paramJob || paramUndead !== null);
const stored = !resetRequested ? localStorage.getItem(STORAGE_KEY) : null;
const requestedVersion = selectedTrialRulesetVersion();
const allowedInitialJobs = allowedJobsForVersion(requestedVersion);
const parsedUndead = paramUndead === null ? 1 : Math.max(0, Math.min(2, Number(paramUndead) || 0));
if (stored) {
  try {
    const restored = decodeNecromanceSave(stored);
    if (restored.receipts.initial.purpose === 'DEMON_FORM_TRIAL' && restored.rules.rulesetVersion === requestedVersion) {
      save = restored;
      resumed = true;
    } else {
      save = createFreshTrial();
    }
  } catch {
    save = createFreshTrial();
  }
} else {
  save = createFreshTrial(
    paramJob && allowedInitialJobs.includes(paramJob) ? paramJob : 'BREAKER_KNIGHT',
    parsedUndead,
  );
}

if (params.get('autoStart') === '1' && !save.combat) {
  const enc = (params.get('encounter') === 'A' ? 'A' : 'C') as JobTrialEncounterId;
  save = applyNecromanceCommand(save, nextCommand(save, { kind: 'JOB_TRIAL_BATTLE', encounter: enc })).save;
}
persist();

// Read-only test/QA inspection hook (never mutates runtime state).
Object.defineProperty(window, '__demonFormTrial', {
  configurable: true,
  value: {
    snapshot: () => structuredClone(save),
    cinematicLocked: () => playback.cinematicLocked,
    lastCues: () => structuredClone(playback.cues),
  },
});

render();
scheduleAutomaticTurn();
