import { campaignFinaleRules, campaignThroneApproachRules, NECROMANCE_NARRATIVE_VERSION, NECROMANCE_SUPPLY_CONTACT_VERSION, isNecromanceWorldVersion } from '@necromance/cardinal-engine';
import { IndexedDbNecromanceAdapter, NecromanceSaveStore } from '@necromance/core-runtime';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { BattlePlayback, committedBattleCues, describeBattleCue } from './BattlePlayback.js';
import { abilityName, tacticalBattle } from './TacticalBattle.js';
import type { BattleChoices } from './TacticalBattle.js';
import { diagnostic, openingCommand, openingError } from './OpeningChoices.js';
import { nav, openingView, tabs } from './OpeningView.js';
import type { Tab, Selections } from './OpeningView.js';
import '../ui-theme.css';
import '../style.css';
import './display.css';
import './opening.css';

const root = document.querySelector<HTMLDivElement>('#nb-opening')!;
const store = new NecromanceSaveStore(new IndexedDbNecromanceAdapter(indexedDB));
const values: Selections = {};
const playback = new BattlePlayback();
let battleChoices: BattleChoices = {};
let save: NecromanceSave | undefined;
let tab: Tab = 'home';
let notice = '';
let busy = false;
let needsReload = false;
let resumed = false;
let finishingHit = false;
let automaticTurn: number | undefined;
const standardTurnDelay = 320;
const routineUndeadDelay = 48;
let automaticTurnDelay = standardTurnDelay;
let commands = new Map<string, Operation>();
const battleActive = () => save?.combat && save.combat.phase !== 'SETTLED';

interface OpeningMetricSample {
  index: number;
  operationKind: string;
  inputAcceptedMs: number;
  saveCommittedMs: number;
  presentationStartedMs: number;
  controlRestoredMs: number;
  hadPlayback: boolean;
  revision: number;
}
const samples: OpeningMetricSample[] = [];
let hiddenPauses = 0;
let resumes = 0;

function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
}

Object.defineProperty(window, '__nbOpeningMetrics', {
  configurable: true,
  value: {
    samples,
    get hiddenPauses() { return hiddenPauses; },
    get resumes() { return resumes; },
    clear() {
      samples.length = 0;
      hiddenPauses = 0;
      resumes = 0;
    },
    summary() {
      const inputAccepted = samples.map(s => s.inputAcceptedMs);
      const saveCommitted = samples.map(s => s.saveCommittedMs);
      const presentationStarted = samples.map(s => s.presentationStartedMs);
      const controlRestored = samples.map(s => s.controlRestoredMs);
      return {
        count: samples.length,
        inputAcceptedP50Ms: percentile(inputAccepted, 50),
        inputAcceptedP95Ms: percentile(inputAccepted, 95),
        saveCommittedP50Ms: percentile(saveCommitted, 50),
        saveCommittedP95Ms: percentile(saveCommitted, 95),
        presentationStartedP50Ms: percentile(presentationStarted, 50),
        presentationStartedP95Ms: percentile(presentationStarted, 95),
        controlRestoredP50Ms: percentile(controlRestored, 50),
        controlRestoredP95Ms: percentile(controlRestored, 95),
        maxInputAcceptedMs: inputAccepted.length ? Math.max(...inputAccepted) : null,
        hiddenPauses,
        resumes,
      };
    },
  },
});

function scheduleAutomaticTurn() {
  window.clearTimeout(automaticTurn);
  if (busy || needsReload || document.hidden || save?.world?.manualPause || save?.combat?.phase !== 'AUTO_PENDING') return;
  const revision = save.revision;
  automaticTurn = window.setTimeout(() => {
    if (!busy && !needsReload && !document.hidden && save?.revision === revision && !save.world?.manualPause &&
      save.combat?.phase === 'AUTO_PENDING') void commit({ kind: 'ADVANCE' });
  }, automaticTurnDelay);
}

document.addEventListener('visibilitychange', () => {
  store.setWorldHidden(document.hidden);
  if (document.hidden) {
    hiddenPauses++;
    playback.stopSword();
  } else {
    resumes++;
  }
  scheduleAutomaticTurn();
});

function frame(stage: string, footer = '') {
  return `<header class="nb-frame-header"><strong>ネクロマンスブレイブ</strong><span>${save?.world ? '<b data-world-tick>' + save.world.tick + '</b> tick' : '魔界の序盤'}</span></header>
    <div data-opening-stage>${stage}</div><footer class="nb-frame-footer">${footer}</footer>`;
}

function render(preserveFocus = false) {
  const focused = document.activeElement;
  const focusKey = preserveFocus && focused instanceof HTMLElement && root.contains(focused) ?
    ['select', 'run', 'command', 'tab', 'battlePanel'].find(key => focused.dataset[key]) : undefined;
  const focusId = focusKey && focused instanceof HTMLElement ? focused.dataset[focusKey] : undefined;
  commands = new Map();
  if (needsReload || !save) {
    root.innerHTML = frame(`<main class="no-stage"><h1 tabindex="-1">魔界の序盤</h1><div class="no-panel">
      <p>${needsReload ? esc(notice) : '親友の魂と結ばれた勇者が、魔界で旅を始めます。'}</p>
      </div><div class="no-footer no-controls">${needsReload ? '<button data-reload>保存を読み直す</button>' : '<button data-start>冒険を始める</button>'}</div></main>`,
      '<a class="no-link" href="./">タイトルへ戻る</a>');
  } else if (battleActive() || finishingHit) {
    const view = tacticalBattle(save, battleChoices, resumed, playback, true);
    commands = view.commands;
    root.innerHTML = frame(view.html + (notice ? `<p role="status" class="no-notice">${esc(notice)}</p>` : ''),
      `<span class="nt-durable-cue"${view.monarchBattle ? ' role="status"' : ''}>${esc(view.cueText.at(-1) ?? '行動ごとに保存')}</span>` + (view.ready ? '<button type="button" data-command="retreat">戦闘から退く</button>' : ''));
    playback.attachSword(root, save);
  } else {
    const view = openingView(save, tab, values, notice);
    commands = view.commands;
    root.innerHTML = frame(view.html,
      `<nav class="no-nav" aria-label="序盤の画面">${Object.entries(tabs).map(([id, title]) => nav(id as Tab, title, tab === id)).join('')}</nav>`);
  }
  const replacement = focusKey && focusId ?
    root.querySelector<HTMLElement>(`[data-${focusKey === 'battlePanel' ? 'battle-panel' : focusKey}="${CSS.escape(focusId)}"]:not(:disabled)`) : null;
  if (preserveFocus) (replacement ?? root.querySelector<HTMLElement>('h1'))?.focus({ preventScroll: true });
}

async function load() {
  busy = true;
  try {
    save = await store.load();
    playback.cues = [];
    if (save && save.rules.rulesetVersion !== NECROMANCE_NARRATIVE_VERSION && !isNecromanceWorldVersion(save.rules.rulesetVersion)) {
      needsReload = true;
      notice = 'この保存の実行版に対応する画面で開いてください。';
    } else {
      needsReload = false;
      notice = '';
      resumed = Boolean(battleActive());
      if (save?.presentation?.narrative?.cursor) {
        tab = 'quests';
        values.questCategory = 'story';
      } else if (save?.campaign?.active || save?.expedition.location === 'FIELD') tab = 'explore';
    }
  } catch {
    needsReload = true;
    notice = '保存を読み込めませんでした。ブラウザーの保存設定を確認して読み直してください。';
  } finally {
    busy = false;
    render();
    scheduleAutomaticTurn();
  }
}

async function commit(operation?: Operation) {
  const t0 = performance.now();
  busy = true;
  root.setAttribute('aria-busy', 'true');
  root.setAttribute('aria-disabled', 'true');
  const tAccepted = performance.now();
  let tSaved = tAccepted;
  notice = '';
  window.clearTimeout(automaticTurn);
  playback.stopSword();
  store.setWorldHidden(document.hidden);
  let play = false;
  try {
    if (!operation && !save) {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      save = await store.start({ worldId: crypto.randomUUID(), seed, rulesetVersion: NECROMANCE_SUPPLY_CONTACT_VERSION });
      tSaved = performance.now();
    } else if (operation && save) {
      const wasFighting = battleActive();
      const before = save;
      const result = await store.dispatch(openingCommand(save, operation));
      tSaved = performance.now();
      save = store.snapshot();
      playback.cues = committedBattleCues(before, save, result);
      const routineUndead = operation.kind === 'ADVANCE' && before.campaign?.active && before.combat && save.combat?.phase !== 'SETTLED' &&
        (before.combat.depth === campaignThroneApproachRules.defenseDepth || before.combat.depth === campaignFinaleRules.depth) &&
        before.combat.participants.some(actor => actor.id === before.combat!.activeId && actor.role === 'UNDEAD') &&
        before.combat.control?.pendingDirective?.actorId !== before.combat.activeId &&
        playback.cues.every(cue => ['hit', 'guard', 'support', 'ineffective'].includes(cue.kind));
      automaticTurnDelay = routineUndead ? routineUndeadDelay : standardTurnDelay;
      play = playback.cues.length > 0 && !routineUndead;
      if (operation.kind === 'OPENING_ENCOUNTER' || operation.kind === 'CAMPAIGN_HUNT' || operation.kind === 'CAMPAIGN_CONFRONT' || operation.kind.startsWith('ACT')) battleChoices = {};
      if (operation.kind === 'RETURN' || wasFighting && !battleActive()) tab = 'explore';
      if (operation.kind === 'WORLD_OBSERVE_SUPPLY' && save.world?.contact) {
        tab = 'prep';
        values.prepCategory = 'supply';
      }
      if (operation.kind === 'WORLD_BUY_MEDICINE') notice = '携行薬を1個買いました。';
      else if (operation.kind === 'CAMPAIGN_REFIT') notice = '予備武器に持ち替えました。';
      else if (operation.kind === 'EQUIP_ITEM') notice = '装備を変更しました。';
      else if (operation.kind === 'UPGRADE_ITEM') notice = '装備を強化しました。';
      else if (operation.kind === 'DISMANTLE_ITEM') notice = '装備を分解しました。';
      else if (operation.kind === 'ALLOCATE_LINK_POINTS') notice = '死霊連結補正を配分しました。';
      else if (operation.kind === 'WORLD_USE_MEDICINE') notice = '主人公の傷を手当てしました。';
      else if (operation.kind === 'RETURN') notice = '拠点へ帰還しました。';
      else if (wasFighting && !battleActive()) {
        finishingHit = tab === 'explore' && playback.canPlaySword(save);
        notice = save.combat?.outcome === 'VICTORY' ? '戦闘に勝利しました。' :
          save.combat?.outcome === 'DEFEAT' ? '安全点に退避しました。準備で回復できます。' : '戦闘から退きました。';
        const finalCue = playback.cues.at(-1);
        if (finalCue) notice += ' ' + describeBattleCue(finalCue, id => {
          if (id === before.identity.protagonistId) return '主人公';
          return before.actors.undeadById[id]?.name ?? (before.combat?.participants.find(actor => actor.id === id)?.role === 'RESCUE' ? '救援対象' : '敵');
        }, abilityName);
      } else if (operation.kind === 'ACQUIRE') notice = '身体の扱いを確定しました。';
      resumed = false;
    }
  } catch (error) {
    const code = diagnostic(error);
    needsReload = !code || ['STORAGE_CONFLICT', 'STORE_STOPPED', 'SUPPLY_SIMULATION_FAULT'].includes(code) ||
      operation?.kind === 'ADVANCE' && code !== 'WORLD_HIDDEN_PAUSED';
    notice = code ? openingError(error) : '保存を確定できませんでした。保存を読み直してください。';
  } finally {
    busy = false;
    root.removeAttribute('aria-busy');
    root.removeAttribute('aria-disabled');
    render(true);
    const tPresentation = performance.now();
    const sample: OpeningMetricSample = {
      index: samples.length + 1,
      operationKind: operation?.kind ?? 'START',
      inputAcceptedMs: Number((tAccepted - t0).toFixed(3)),
      saveCommittedMs: Number((tSaved - t0).toFixed(3)),
      presentationStartedMs: Number((tPresentation - t0).toFixed(3)),
      controlRestoredMs: Number((tPresentation - t0).toFixed(3)),
      hadPlayback: play,
      revision: save?.revision ?? 0,
    };
    samples.push(sample);
    if (play) playback.play(root, save, finishingHit ? () => {
      sample.controlRestoredMs = Number((performance.now() - t0).toFixed(3));
      finishingHit = false;
      render(true);
    } : undefined);
    scheduleAutomaticTurn();
  }
}

function hapticPulse(ms = 8) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try { navigator.vibrate(ms); } catch { /* ignore */ }
  }
}

root.addEventListener('click', event => {
  const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null;
  if (!target || target.disabled || busy || finishingHit) return;
  hapticPulse(10);
  if ('reload' in target.dataset) { void load(); return; }
  if (needsReload) return;
  if ('start' in target.dataset && !save) { void commit(); return; }
  if (!save) return;
  if (target.dataset.tab && Object.hasOwn(tabs, target.dataset.tab)) {
    tab = target.dataset.tab as Tab;
    notice = '';
    render(true);
    return;
  }
  if (target.dataset.battlePanel && battleActive()) {
    battleChoices.battlePanel = target.dataset.battlePanel;
    render(true);
    return;
  }
  const operation = commands.get((battleActive() ? target.dataset.command : target.dataset.run) ?? '');
  if (operation) void commit(operation);
});

root.addEventListener('change', event => {
  if (busy || needsReload || !(event.target instanceof HTMLSelectElement) || !event.target.dataset.select) return;
  const key = event.target.dataset.select;
  if (key.startsWith('media-') && battleActive()) playback.set(key.slice(6), event.target.value === 'on');
  else (battleActive() ? battleChoices : values)[key] = event.target.value;
  render(true);
});

void load();
