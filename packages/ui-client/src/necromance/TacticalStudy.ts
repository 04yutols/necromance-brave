import { canonicalJson, sha256 } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave, encodeNecromanceSave } from '@necromance/core-runtime';
import type { Operation } from '@necromance/core-runtime';
import checkpoint from '../../../../docs/design/necromance-reframe/evidence/nb2-03-2026-11-05/save-v3-audit.json' with { type: 'json' };
import { openingCommand, openingError } from './OpeningChoices.js';
import { BattlePlayback } from './BattlePlayback.js';
import { bindBattleTimelinePreview, restoreFocusWithoutTimelinePreview, tacticalBattle } from './TacticalBattle.js';
import type { BattleChoices } from './TacticalBattle.js';
import { uiEscape as esc } from '../UIPrimitives.js';
import './display.css';
import './openingStyles.js';
import './cycle-presentation.css';
import './final-vfx.css';

const active = decodeNecromanceSave(checkpoint);
let rescueBase = active;
let ready = createNecromanceGame(active.receipts.initial);
for (const command of active.receipts.commands) {
  if (command.operation.kind === 'ACT_FORM' && command.operation.mode === 'ACTIVATE') break;
  if (command.operation.kind === 'TACTICAL_ENCOUNTER') rescueBase = ready;
  ready = applyNecromanceCommand(ready, command).save;
}
if (ready.combat?.control?.form?.state.kind !== 'READY') throw new Error('The audit replay must reach form readiness.');

const rescueCase = new URLSearchParams(location.search).get('case') === 'rescue';
const initial = rescueCase ? applyNecromanceCommand(rescueBase, openingCommand(rescueBase,
  { kind: 'TACTICAL_ENCOUNTER', speciesId: 'NRS_WISP', rank: 'ELITE', objective: 'RESCUE', hazard: 'POISON', enemyInitiative: true })).save : ready;
const playback = new BattlePlayback();
const root = document.querySelector<HTMLDivElement>('#nb-opening')!;
let save = initial;
let choices: BattleChoices = {};
let commands = new Map<string, Operation>();
let resumed = false;
let notice = '';

function render(focus?: HTMLElement) {
  root.dataset.auditDigest = sha256(canonicalJson(save));
  const battle = save.combat;
  const title = battle?.control?.objective === 'RESCUE' ? '救援の検証戦' : '魔神化の検証戦';
  document.title = 'ネクロマンスブレイブ | ' + title;
  const view = battle && battle.phase !== 'SETTLED' ? tacticalBattle(save, choices, resumed, playback) : null;
  commands = view?.commands ?? new Map();
  root.innerHTML = `<header class="nb-frame-header"><strong>${title}</strong><span>監査データ・保存なし</span></header>
    <div data-opening-stage>${view?.html ?? '<main class="no-stage"><h1 tabindex="-1">検証戦終了</h1></main>'}
    ${notice ? '<p role="status">' + esc(notice) + '</p>' : ''}</div>
    <footer class="nb-frame-footer"><button type="button" data-reset="ready">準備済みに戻す</button>
    <button type="button" data-reset="active">発動中を開く</button>
    <button type="button" data-replay>保存形式で再開</button></footer>`;
  void playback.attachSword(root, save);
  if (!focus) return;
  const attrs = ['data-select', 'data-command', 'data-battle-panel', 'data-reset', 'data-replay'];
  const attr = attrs.find(key => focus.hasAttribute(key));
  const match = attr && root.querySelector<HTMLElement>(`[${attr}="${CSS.escape(focus.getAttribute(attr)!)}"]:not(:disabled)`);
  restoreFocusWithoutTimelinePreview(root, match || root.querySelector<HTMLElement>('h1'), { preventScroll: true });
}

root.addEventListener('change', event => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement) || !target.dataset.select) return;
  const key = target.dataset.select;
  if (key.startsWith('media-')) playback.set(key.slice(6), target.value === 'on');
  else choices[key] = target.value;
  render(target);
});
root.addEventListener('click', event => {
  const target = event.target instanceof Element ? event.target.closest('button') : null;
  if (!target || target.disabled) return;
  notice = '';
  let play = false;
  if (target.dataset.battlePanel) choices.battlePanel = target.dataset.battlePanel;
  else if (target.dataset.reset) {
    save = target.dataset.reset === 'active' ? active : initial;
    playback.cues = [];
    choices = {};
    resumed = false;
  } else if (target.hasAttribute('data-replay')) {
    save = decodeNecromanceSave(encodeNecromanceSave(save));
    resumed = true;
    playback.cues = [];
  } else {
    const command = commands.get(target.dataset.command ?? '');
    if (!command) return;
    try {
      const before = save;
      const resolved = applyNecromanceCommand(save, openingCommand(save, command));
      save = resolved.save;
      playback.record(before, save, resolved.result);
      play = playback.cues.length > 0;
      if (command.kind.startsWith('ACT')) choices = {};
      resumed = false;
    } catch (error) { notice = openingError(error); }
  }
  render(target);
  if (play) playback.play(root, save);
});
bindBattleTimelinePreview(root, () => ({
  save,
  choice: choices,
  resumed,
  playback,
  automatic: false,
  active: Boolean(save.combat && save.combat.phase !== 'SETTLED'),
}));
render();
