import { NECROMANCE_NARRATIVE_VERSION } from '@necromance/cardinal-engine';
import { IndexedDbNecromanceAdapter, NecromanceSaveStore } from '@necromance/core-runtime';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { tacticalBattle } from './TacticalBattle.js';
import type { BattleChoices } from './TacticalBattle.js';
import { diagnostic, openingCommand, openingError } from './OpeningChoices.js';
import { nav, openingView, tabs } from './OpeningView.js';
import type { Tab, Selections } from './OpeningView.js';
import './display.css';
import './opening.css';

const root = document.querySelector<HTMLDivElement>('#nb-opening')!;
const store = new NecromanceSaveStore(new IndexedDbNecromanceAdapter(indexedDB));
const values: Selections = {};
let battleChoices: BattleChoices = {};
let save: NecromanceSave | undefined;
let tab: Tab = 'home';
let notice = '';
let busy = false;
let needsReload = false;
let resumed = false;
let commands = new Map<string, Operation>();
const battleActive = () => save?.combat && save.combat.phase !== 'SETTLED';

function frame(stage: string, footer = '') {
  return `<header class="nb-frame-header"><strong>ネクロマンスブレイブ</strong><span>魔界の序盤</span></header>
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
  } else if (battleActive()) {
    const view = tacticalBattle(save, battleChoices, resumed);
    commands = view.commands;
    root.innerHTML = frame(view.html + (notice ? `<p role="status" class="no-notice">${esc(notice)}</p>` : ''),
      '<span>行動ごとに保存</span>' + (view.ready ? '<button type="button" data-command="retreat">戦闘から退く</button>' : ''));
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
    if (save && save.rules.rulesetVersion !== NECROMANCE_NARRATIVE_VERSION) {
      needsReload = true;
      notice = 'この保存の実行版に対応する画面で開いてください。';
    } else {
      needsReload = false;
      notice = '';
      resumed = Boolean(battleActive());
      if (save?.presentation?.narrative?.cursor) {
        tab = 'quests';
        values.questCategory = 'story';
      } else if (save?.expedition.location === 'FIELD') tab = 'explore';
    }
  } catch {
    needsReload = true;
    notice = '保存を読み込めませんでした。ブラウザーの保存設定を確認して読み直してください。';
  } finally {
    busy = false;
    render();
  }
}

async function commit(operation?: Operation) {
  busy = true;
  root.setAttribute('aria-busy', 'true');
  root.setAttribute('aria-disabled', 'true');
  notice = '';
  try {
    if (!operation && !save) {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      save = await store.start({ worldId: crypto.randomUUID(), seed, rulesetVersion: NECROMANCE_NARRATIVE_VERSION });
    } else if (operation && save) {
      const wasFighting = battleActive();
      await store.dispatch(openingCommand(save, operation));
      save = store.snapshot();
      if (operation.kind === 'OPENING_ENCOUNTER' || operation.kind.startsWith('ACT')) battleChoices = {};
      if (operation.kind === 'RETURN' || wasFighting && !battleActive()) tab = 'explore';
      if (operation.kind === 'RETURN') notice = '拠点へ帰還しました。';
      else if (wasFighting && !battleActive()) {
        notice = save.combat?.outcome === 'VICTORY' ? '戦闘に勝利しました。' :
          save.combat?.outcome === 'DEFEAT' ? '安全点に退避しました。準備で回復できます。' : '戦闘から退きました。';
      } else if (operation.kind === 'ACQUIRE') notice = '身体の扱いを確定しました。';
      resumed = false;
    }
  } catch (error) {
    const code = diagnostic(error);
    needsReload = !code || ['STORAGE_CONFLICT', 'STORE_STOPPED'].includes(code);
    notice = code ? openingError(error) : '保存を確定できませんでした。保存を読み直してください。';
  } finally {
    busy = false;
    root.removeAttribute('aria-busy');
    root.removeAttribute('aria-disabled');
    render(true);
  }
}

root.addEventListener('click', event => {
  const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null;
  if (!target || target.disabled || busy) return;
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
  (battleActive() ? battleChoices : values)[event.target.dataset.select] = event.target.value;
  render(true);
});

void load();
