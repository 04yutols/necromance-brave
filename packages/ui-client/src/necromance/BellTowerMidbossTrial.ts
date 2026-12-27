import {
  NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION,
  NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION,
  canonicalJson,
  hasNecromanceBattleRedesignStage1,
  necromanceBellTowerMidbossRules,
  sha256,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  openingEncounterCombatRules,
} from '@necromance/core-runtime';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';
import { BattlePlayback } from './BattlePlayback.js';
import { openingCommand, openingError } from './OpeningChoices.js';
import { abilityName, bindBattleTimelinePreview, restoreFocusWithoutTimelinePreview, tacticalBattle } from './TacticalBattle.js';
import type { BattleChoices } from './TacticalBattle.js';
import { uiEscape as esc } from '../UIPrimitives.js';
import './display.css';
import './openingStyles.js';
import './cycle-presentation.css';
import './final-vfx.css';

type PresetId =
  | 'geared-solo'
  | 'geared-1'
  | 'geared-2'
  | 'geared-3'
  | 'ungeared-solo'
  | 'ungeared-1'
  | 'no-bind'
  | 'wounded-lowsp';

type PresetSpec = {
  readonly id: PresetId;
  readonly label: string;
  readonly rulesetVersion: string;
  readonly undeadCount: number;
  readonly equipBind: boolean;
  readonly preReturnWoundedLowSp?: boolean;
};

const PRESETS: readonly PresetSpec[] = [
  { id: 'geared-solo', label: '装備あり・主人公単独', rulesetVersion: NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, undeadCount: 0, equipBind: true },
  { id: 'geared-1', label: '装備あり・死霊1体', rulesetVersion: NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, undeadCount: 1, equipBind: true },
  { id: 'geared-2', label: '装備あり・死霊2体', rulesetVersion: NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, undeadCount: 2, equipBind: true },
  { id: 'geared-3', label: '装備あり・死霊3体', rulesetVersion: NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, undeadCount: 3, equipBind: true },
  { id: 'ungeared-solo', label: '標準（装備なし）・主人公単独', rulesetVersion: NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, undeadCount: 0, equipBind: true },
  { id: 'ungeared-1', label: '標準（装備なし）・死霊1体', rulesetVersion: NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, undeadCount: 1, equipBind: true },
  { id: 'no-bind', label: '拘束未装着・身構え検証（単独）', rulesetVersion: NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, undeadCount: 0, equipBind: false },
  { id: 'wounded-lowsp', label: '番所突破直後・消耗／SP不足（単独）', rulesetVersion: NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, undeadCount: 0, equipBind: true, preReturnWoundedLowSp: true },
];

type LogEntry = {
  readonly text: string;
  readonly prevented: number;
};

const STORAGE_KEY = 'nb-bell-midboss-trial-save-v1';
const TRIAL_RULESET_VERSIONS = new Set<string>(PRESETS.map(p => p.rulesetVersion));

function trialWorldIdFor(rulesetVersion: string): string {
  return `bell_trial_${rulesetVersion.replace(/[^A-Za-z0-9_-]/g, '_')}`;
}

function step(save: NecromanceSave, op: Operation): NecromanceSave {
  return applyNecromanceCommand(save, openingCommand(save, op)).save;
}

function resolveCurrentBattle(save: NecromanceSave, options?: { drainSp?: boolean }): NecromanceSave {
  let current = save;
  for (let guard = 0; guard < 160 && current.combat && current.combat.phase !== 'SETTLED'; guard++) {
    const b = current.combat;
    if (b.phase === 'AUTO_PENDING') {
      current = step(current, { kind: 'ADVANCE' });
      continue;
    }
    const enemy = b.participants.find(p => p.role === 'ENEMY')!;
    const heroId = current.identity.protagonistId;
    const heroRes = current.inventory.resourcesByOwner[heroId];
    const intent = b.control?.enemyIntent;
    const immune = (b.control?.interruptImmuneUntil ?? 0) > b.count;
    let abilityId: 'NRA_BIND' | 'NRA_HERO_DEFEND' | 'NRA_HERO_ATTACK' = 'NRA_HERO_ATTACK';
    if (options?.drainSp && heroRes.sp >= 12) {
      abilityId = 'NRA_BIND';
    } else if (intent && intent.targetId === heroId && !immune && heroRes.sp >= 12) {
      abilityId = 'NRA_BIND';
    } else if (!hasNecromanceBattleRedesignStage1(current.rules.rulesetVersion) && intent && intent.targetId === heroId && intent.resolveAt <= b.count + 12) {
      abilityId = 'NRA_HERO_DEFEND';
    }
    const targetId = abilityId === 'NRA_HERO_DEFEND' ? heroId : enemy.id;
    current = step(current, b.control?.form
      ? { kind: 'ACT_FORM', abilityId, targetId, mode: 'NONE', directive: null, policyChanges: {}, strikeBinding: 'KEEP' }
      : { kind: 'ACT_TACTICAL', abilityId, targetId, directive: null, policyChanges: {} });
  }
  while (current.ownership.opportunities.some(o => o.choice === null)) {
    const pending = current.ownership.opportunities.find(o => o.choice === null)!;
    const choice = current.ownership.ownedIds.length < 3 ? 'ACQUIRE' : 'MATERIAL';
    current = step(current, { kind: 'ACQUIRE', opportunityId: pending.opportunityId, choice });
  }
  return current;
}

function reconstructDispersed(save: NecromanceSave): NecromanceSave {
  let s = save;
  for (const id of s.ownership.ownedIds) {
    if (s.actors.undeadById[id].dispersedExpeditionId !== null) {
      s = step(s, { kind: 'RECONSTRUCT', individualId: id });
    }
  }
  return s;
}

const baseCache = new Map<string, { returned: NecromanceSave; preReturnWoundedLowSp: NecromanceSave }>();

function buildGuardhouseClearedSaves(rulesetVersion: string) {
  const cached = baseCache.get(rulesetVersion);
  if (cached) return cached;

  let s = createNecromanceGame({
    seed: 42,
    worldId: trialWorldIdFor(rulesetVersion),
    rulesetVersion,
    purpose: 'TRIAL',
  });

  // 1. Clear Area 1 (Collapsed Road) naturally and acquire up to 3 undead.
  s = step(s, { kind: 'OPENING_BEGIN' });
  s = step(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = step(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_FIRST' });
  s = resolveCurrentBattle(s);
  s = step(s, { kind: 'OPENING_MOVE', destinationId: 'D1_SAFE' });
  s = step(s, { kind: 'RECOVER' });
  if (s.ownership.ownedIds.length > 0) {
    s = step(s, { kind: 'PREPARE', deployedIds: s.ownership.ownedIds.slice(0, 3), core: s.progression.core });
  }
  s = step(s, { kind: 'OPENING_MOVE', destinationId: 'D1_STREET' });
  s = step(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'SURVEY_STREET' });
  s = step(s, { kind: 'OPENING_MOVE', destinationId: 'D1_SIDE_SHELL' });
  s = step(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_SHELL' });
  s = resolveCurrentBattle(s);
  s = step(s, { kind: 'OPENING_MOVE', destinationId: 'D1_STREET' });
  s = step(s, { kind: 'OPENING_MOVE', destinationId: 'D1_SIDE_WISP' });
  s = step(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_WISP' });
  s = resolveCurrentBattle(s);
  s = step(s, { kind: 'OPENING_MOVE', destinationId: 'D1_STREET' });
  s = step(s, { kind: 'OPENING_MOVE', destinationId: 'D1_GATE' });
  s = step(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_GUARDIAN' });
  s = resolveCurrentBattle(s);
  s = step(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'OBSERVE_REMAINS' });
  s = step(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'LOOK_AROUND' });
  s = step(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'CONFIRM_PASSAGE' });
  s = step(s, { kind: 'RETURN' });

  // Deploy acquired undead for Area 2 & 3 progression.
  s = reconstructDispersed(s);
  if (s.ownership.ownedIds.length > 0) {
    s = step(s, { kind: 'PREPARE', deployedIds: s.ownership.ownedIds.slice(0, 3), core: s.progression.core });
  }

  // 2. Clear Area 2 (Old Sluice) and return to base to unlock Area 3.
  s = step(s, { kind: 'OPENING_ENTER_AREA', areaId: 'OLD_SLUICE', boardVersion: 'NB-AREA-BOARD-2.0.0' });
  for (const tileId of ['sluice_approach_east', 'sluice_patrol', 'sluice_drain_walk', 'sluice_cabinet', 'sluice_sluicegate', 'sluice_boss', 'sluice_exit']) {
    s = step(s, { kind: 'OPENING_BOARD_STEP', tileId });
    s = resolveCurrentBattle(s);
  }
  s = reconstructDispersed(s);

  // Ensure at least 3 owned undead if probabilistic binding missed one.
  if (s.ownership.ownedIds.length < 3) {
    s = step(s, { kind: 'OPENING_ENTER_AREA', areaId: 'OLD_SLUICE', boardVersion: 'NB-AREA-BOARD-2.0.0' });
    for (const tileId of ['sluice_approach_west', 'sluice_shell_nest', 'sluice_ditch', 'sluice_valve_room', 'sluice_exit']) {
      s = step(s, { kind: 'OPENING_BOARD_STEP', tileId });
      s = resolveCurrentBattle(s);
    }
    s = reconstructDispersed(s);
  }

  // 3. Clear Area 3 (Old Town Guardhouse) boss.
  // For the wounded/low-SP branch, fight solo and spend SP during the Area 3 boss fight before returning.
  let woundedBranch = step(s, { kind: 'PREPARE', deployedIds: [], core: s.progression.core });
  woundedBranch = step(woundedBranch, { kind: 'OPENING_ENTER_AREA', areaId: 'OLD_TOWN_GUARDHOUSE' });
  for (const tileId of ['guardhouse_tracks', 'guardhouse_watchpost', 'guardhouse_courtyard', 'guardhouse_stone_bench', 'guardhouse_aid_box', 'guardhouse_front', 'guardhouse_boss']) {
    woundedBranch = step(woundedBranch, { kind: 'OPENING_BOARD_STEP', tileId });
    woundedBranch = resolveCurrentBattle(woundedBranch, { drainSp: tileId === 'guardhouse_boss' });
  }

  let normalBranch = step(s, { kind: 'OPENING_ENTER_AREA', areaId: 'OLD_TOWN_GUARDHOUSE' });
  for (const tileId of ['guardhouse_tracks', 'guardhouse_watchpost', 'guardhouse_courtyard', 'guardhouse_stone_bench', 'guardhouse_aid_box', 'guardhouse_front', 'guardhouse_boss', 'guardhouse_exit']) {
    normalBranch = step(normalBranch, { kind: 'OPENING_BOARD_STEP', tileId });
    normalBranch = resolveCurrentBattle(normalBranch);
  }
  normalBranch = reconstructDispersed(normalBranch);

  const pair = { returned: normalBranch, preReturnWoundedLowSp: woundedBranch };
  baseCache.set(rulesetVersion, pair);
  return pair;
}

const presetCache = new Map<PresetId, NecromanceSave>();

function buildPresetInitialSave(presetId: PresetId): NecromanceSave {
  const cached = presetCache.get(presetId);
  if (cached) return structuredClone(cached);
  const spec = PRESETS.find(p => p.id === presetId) ?? PRESETS[0];
  const base = buildGuardhouseClearedSaves(spec.rulesetVersion);
  let s = structuredClone(spec.preReturnWoundedLowSp ? base.preReturnWoundedLowSp : base.returned);

  if (!spec.preReturnWoundedLowSp) {
    const desiredUndead = s.ownership.ownedIds.slice(0, spec.undeadCount);
    s = step(s, { kind: 'PREPARE', deployedIds: desiredUndead, core: s.progression.core });
    if (!spec.equipBind) {
      const policies = Object.fromEntries(s.ownership.ownedIds.map(id => [id, s.actors.undeadById[id].policy]));
      s = step(s, { kind: 'PREPARE_TACTICS', loadout: { hero: [], necromancy: null, free: null }, policies });
    }
  }

  s = step(s, { kind: 'OPENING_ENCOUNTER', definitionId: necromanceBellTowerMidbossRules.encounter.id });
  // Advance enemy's opening telegraph at CTB 0 so the trial starts at Hero's first decision turn (CTB 12).
  while (s.combat && s.combat.phase === 'AUTO_PENDING') {
    s = step(s, { kind: 'ADVANCE' });
  }
  presetCache.set(presetId, s);
  return structuredClone(s);
}

const params = new URLSearchParams(location.search);
const initialPreset = PRESETS.find(p => p.id === params.get('preset'))?.id ?? 'geared-solo';
let activePreset: PresetId = initialPreset;
let stepMode = params.get('mode') === 'step';
let save = buildPresetInitialSave(activePreset);
let savedSnapshot: string | null = null;
let choices: BattleChoices = {};
let commands = new Map<string, Operation>();
let resumed = false;
let notice = '';
let recentLog: LogEntry[] = [];
const playback = new BattlePlayback();
const root = document.querySelector<HTMLDivElement>('#nb-opening')!;

function actorLabelFor(current: NecromanceSave, id: string | null): string {
  if (!id || !current.combat) return '';
  const actor = current.combat.participants.find(p => p.id === id);
  if (!actor) return '';
  if (actor.role === 'PROTAGONIST') return '主人公';
  if (actor.role === 'ENEMY') return necromanceBellTowerMidbossRules.encounter.label;
  return current.actors.undeadById[actor.id]?.name ?? '死霊';
}

function commitStep(op: Operation): boolean {
  const before = save;
  const resolved = applyNecromanceCommand(before, openingCommand(before, op));
  save = resolved.save;
  playback.record(before, save, resolved.result);
  const tuning = openingEncounterCombatRules(save, save.story?.encounters[save.combat?.encounterId ?? '']?.definitionId);
  const preventedDelta = (save.combat?.control?.metrics.prevented ?? 0) - (before.combat?.control?.metrics.prevented ?? 0);
  for (const cue of playback.cues) {
    const text = playback.description(cue, id => actorLabelFor(save, id), abilityName, tuning?.intentLabel);
    recentLog.unshift({ text, prevented: cue.kind === 'hit' ? preventedDelta : 0 });
  }
  if (recentLog.length > 8) recentLog = recentLog.slice(0, 8);
  return playback.cues.length > 0;
}

function advanceUntilHeroTurn() {
  for (let guard = 0; guard < 16 && save.combat && save.combat.phase === 'AUTO_PENDING'; guard++) {
    commitStep({ kind: 'ADVANCE' });
  }
}

function render(focus?: HTMLElement) {
  root.dataset.auditDigest = sha256(canonicalJson(save));
  root.dataset.trialPreset = activePreset;
  const battle = save.combat;
  const view = battle && battle.phase !== 'SETTLED' ? tacticalBattle(save, choices, resumed, playback, !stepMode) : null;
  commands = view?.commands ?? new Map();
  const ctrl = battle?.control;
  const preventedTotal = ctrl?.metrics.prevented ?? 0;
  const hero = battle?.participants.find(p => p.role === 'PROTAGONIST');
  const enemy = battle?.participants.find(p => p.role === 'ENEMY');
  const heroRes = hero ? save.inventory.resourcesByOwner[hero.id] : null;
  const enemyRes = enemy ? save.inventory.resourcesByOwner[enemy.id] : null;
  const presetOptions = PRESETS.map(p => `<option value="${esc(p.id)}"${p.id === activePreset ? ' selected' : ''}>${esc(p.label)}</option>`).join('');

  const settledSummary = battle && battle.phase === 'SETTLED'
    ? `<main class="no-stage" data-trial-settled="${esc(battle.outcome ?? '')}">
        <h1 tabindex="-1">${battle.outcome === 'VICTORY' ? '勝利：鐘守の怨霊（仮）を撃破' : battle.outcome === 'DEFEAT' ? '敗北：主人公が倒れた' : '撤退'}</h1>
        <p>累計防護軽減 ${preventedTotal} / 拘束・妨害 ${ctrl?.metrics.interrupts ?? 0} 回 / 消費SP ${ctrl?.metrics.spSpent ?? 0}</p>
        ${hero && heroRes ? `<p>主人公 HP ${heroRes.hp}/${hero.stats.maxHp} ・ SP ${heroRes.sp}/${hero.stats.maxSp}</p>` : ''}
        ${enemy && enemyRes ? `<p>${esc(necromanceBellTowerMidbossRules.encounter.label)} HP ${enemyRes.hp}/${enemy.stats.maxHp}</p>` : ''}
        <button type="button" data-trial-reset>同じ条件でやり直す</button>
      </main>`
    : '';

  const logHtml = `<section class="nb-trial-log" aria-label="解決結果と防護軽減" data-trial-log>
    <div class="nb-trial-metrics">
      <span data-trial-count="${battle?.count ?? 0}" hidden></span>
      <span data-trial-prevented>累計防護軽減: ${preventedTotal}</span>
      <span data-trial-interrupts>妨害: ${ctrl?.metrics.interrupts ?? 0}回</span>
      <span data-trial-immune>${ctrl && battle && ctrl.interruptImmuneUntil > battle.count ? '中断耐性中' : '中断耐性: なし'}</span>
    </div>
    ${recentLog.length ? `<ol>${recentLog.slice(0, 4).map(entry =>
      `<li data-log-prevented="${entry.prevented}"> ${esc(entry.text)}</li>`).join('')}</ol>` : '<p class="nb-trial-empty">初回の鐘撃（対象：主人公）を確認し、拘束・身構え・攻撃を比較できます。</p>'}
  </section>`;

  root.innerHTML = `<header class="nb-frame-header nb-trial-header">
      <strong>鐘楼跡・中ボス試作</strong>
      <label class="nb-trial-preset-wrap"><span class="sr-only">編成プリセット</span>
        <select data-trial-preset-select aria-label="試遊プリセット">${presetOptions}</select>
      </label>
    </header>
    <div data-opening-stage>
      ${view?.html ?? settledSummary}
      ${logHtml}
      ${notice ? `<p role="status" class="nb-trial-notice">${esc(notice)}</p>` : ''}
    </div>
    <footer class="nb-frame-footer nb-trial-footer">
      <button type="button" data-trial-reset>同じ条件でやり直す</button>
      <button type="button" data-trial-save>途中保存</button>
      <button type="button" data-trial-resume${savedSnapshot ? '' : ' disabled'}>保存から再開</button>
      <button type="button" data-trial-mode>${stepMode ? '自動進行へ' : '1手監査へ'}</button>
    </footer>`;

  if (view) void playback.attachSword(root, save);
  if (!focus) return;
  const attrs = ['data-select', 'data-command', 'data-battle-panel', 'data-battle-select-skill', 'data-battle-choose-target', 'data-battle-inspect-actor', 'data-trial-reset', 'data-trial-save', 'data-trial-resume', 'data-trial-mode'];
  const attr = attrs.find(key => focus.hasAttribute(key));
  const match = attr && root.querySelector<HTMLElement>(`[${attr}="${CSS.escape(focus.getAttribute(attr)!)}"]:not(:disabled)`);
  restoreFocusWithoutTimelinePreview(root, match || root.querySelector<HTMLElement>('h1'), { preventScroll: true });
}

// Inline minimal trial styles scoped cleanly to trial elements.
const style = document.createElement('style');
style.textContent = `
  .sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); }
  #nb-opening .nb-trial-header { display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:nowrap; padding:4px 8px; }
  #nb-opening .nb-trial-header strong { font-size:0.78rem; white-space:nowrap; }
  #nb-opening .nb-trial-preset-wrap { min-width:0; flex:0 1 auto; }
  #nb-opening .nb-trial-preset-wrap select { max-width:170px; width:100%; font-size:0.72rem; padding:2px 4px; background:#1c1922; color:#f1eadb; border:1px solid #6b5e54; border-radius:4px; }
  #nb-opening .nb-trial-log { margin:4px 8px; padding:5px 8px; border:1px solid #4c4240; border-radius:6px; background:#1b181f; font-size:0.72rem; line-height:1.35; }
  #nb-opening .nb-trial-metrics { display:flex; flex-wrap:wrap; gap:4px 10px; color:#e9cfa4; font-weight:600; margin-bottom:2px; }
  #nb-opening .nb-trial-log ol { margin:0; padding-left:1.1rem; color:#dfd6cb; }
  #nb-opening .nb-trial-log li span { color:#b9aa9a; margin-right:4px; font-variant-numeric:tabular-nums; }
  #nb-opening .nb-trial-empty { margin:0; color:#c8bdb0; }
  #nb-opening .nb-trial-footer { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:4px; padding:4px 6px; }
  #nb-opening .nb-trial-footer button { width:100%; min-height:30px; font-size:0.72rem; padding:3px 4px; }
  #nb-opening .nb-trial-notice { margin:4px 8px; color:#f7b9a4; font-size:0.72rem; }
`;
document.head.appendChild(style);

root.addEventListener('change', event => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement)) return;
  if (target.hasAttribute('data-trial-preset-select')) {
    activePreset = target.value as PresetId;
    save = buildPresetInitialSave(activePreset);
    choices = {};
    recentLog = [];
    playback.cues = [];
    resumed = false;
    notice = '';
    render();
    return;
  }
  if (!target.dataset.select) return;
  const key = target.dataset.select;
  if (key.startsWith('media-')) playback.set(key.slice(6), target.value === 'on');
  else choices[key] = target.value;
  render(target);
});

const LEGACY_SAVE_NOTICE = '旧試作の保存です。同じ条件でやり直してください';

type InvalidSnapshotReason =
  | 'CORRUPT_JSON'
  | 'UNEXPECTED_TYPE'
  | 'UNKNOWN_PRESET'
  | 'NON_TRIAL_PURPOSE'
  | 'DECODE_FAILED';

const INVALID_SAVE_NOTICES: Readonly<Record<InvalidSnapshotReason, string>> = {
  CORRUPT_JSON: '保存を読み込めませんでした（データ破損）。同じ条件でやり直してください',
  UNEXPECTED_TYPE: '保存を読み込めませんでした（未対応の形式）。同じ条件でやり直してください',
  UNKNOWN_PRESET: '保存を読み込めませんでした（未対応のプリセット）。同じ条件でやり直してください',
  NON_TRIAL_PURPOSE: '保存を読み込めませんでした（試作専用以外の保存）。同じ条件でやり直してください',
  DECODE_FAILED: '保存を読み込めませんでした（復号失敗）。同じ条件でやり直してください',
};

type SnapshotInspection =
  | { readonly kind: 'NONE' }
  | { readonly kind: 'LEGACY' }
  | { readonly kind: 'INVALID'; readonly reason: InvalidSnapshotReason }
  | { readonly kind: 'VALID'; readonly raw: string; readonly preset: PresetId; readonly save: NecromanceSave };

const LEGACY_326_PRODUCER_ID = 'OPENING_UI';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(obj: Record<string, unknown>, expectedSortedKeys: readonly string[]): boolean {
  const keys = Object.keys(obj);
  if (keys.length !== expectedSortedKeys.length) return false;
  keys.sort();
  return expectedSortedKeys.every((key, index) => keys[index] === key);
}

/**
 * 旧試作（git commit 326ecb7）が sessionStorage へ書き出していた保存形式と整合するかを判定する。
 *
 * 326ecb7 時点の実装仕様:
 * - 保存時は `JSON.stringify(encodeNecromanceSave(save))`（canonicalJson の二重JSON文字列）で保存。
 * - 初期生成は `createNecromanceGame({ seed: 42, worldId: trialWorldIdFor(rulesetVersion), rulesetVersion })`
 *   で `purpose` 未指定、`rulesetVersion` は試作 PRESETS の 2 種（いずれも schemaVersion 1.6.0）のみ。
 * - 操作はすべて `openingCommand`（producerId: 'OPENING_UI'）経由で実行され、
 *   Area 1〜3 クリア後に `OPENING_ENCOUNTER`（鐘守の怨霊）を必ず含む。
 * - 現行 TRIAL 保存とのセーブ内容上の構造差は `receipts.initial.purpose`（旧は欠如、現行は 'TRIAL'）のみ。
 *   そのため `purpose: 'TRIAL'` を補った候補が `decodeNecromanceSave` の決定論リプレイ
 *   （全トップレベルキー検証・全コマンド再実行・canonicalJson 一致・番所クリア前提）を
 *   通過することをもって、破損や不整合なデータではなく旧試作 326ecb7 形式と整合する保存データであることを確認する
 *   （生成元を暗号学的に証明するものではなく、旧形式の仕様とリプレイ整合性を満たすかどうかの判定にとどまる）。
 */
function isLegacy326Snapshot(parsed: unknown): boolean {
  if (typeof parsed !== 'string' || parsed.length === 0) return false;
  let inner: unknown;
  try {
    inner = JSON.parse(parsed);
  } catch {
    return false;
  }
  if (!isPlainObject(inner)) return false;
  try {
    if (canonicalJson(inner) !== parsed) return false;
  } catch {
    return false;
  }
  if (inner.kind !== 'NECROMANCE' || inner.schemaVersion !== '1.6.0') return false;
  if (typeof inner.revision !== 'number' || !Number.isSafeInteger(inner.revision) || inner.revision <= 0) return false;
  if (typeof inner.worldId !== 'string') return false;
  if (!isPlainObject(inner.receipts) || !hasExactKeys(inner.receipts, ['byProducer', 'commands', 'initial'])) {
    return false;
  }
  if (!isPlainObject(inner.receipts.initial) || !hasExactKeys(inner.receipts.initial, ['rulesetVersion', 'seed', 'worldId'])) {
    return false;
  }
  const initial = inner.receipts.initial;
  if (typeof initial.rulesetVersion !== 'string' || !TRIAL_RULESET_VERSIONS.has(initial.rulesetVersion)) return false;
  const expectedWorldId = trialWorldIdFor(initial.rulesetVersion);
  if (initial.worldId !== expectedWorldId || inner.worldId !== expectedWorldId) return false;
  if (initial.seed !== 42) return false;
  if (!isPlainObject(inner.receipts.byProducer) || !hasExactKeys(inner.receipts.byProducer, [LEGACY_326_PRODUCER_ID])) {
    return false;
  }
  if (!Array.isArray(inner.receipts.commands) || inner.receipts.commands.length !== inner.revision) {
    return false;
  }
  let hasBellEncounter = false;
  for (const cmd of inner.receipts.commands) {
    if (!isPlainObject(cmd) || cmd.producerId !== LEGACY_326_PRODUCER_ID || !isPlainObject(cmd.operation)) {
      return false;
    }
    if (
      cmd.operation.kind === 'OPENING_ENCOUNTER' &&
      cmd.operation.definitionId === necromanceBellTowerMidbossRules.encounter.id
    ) {
      hasBellEncounter = true;
    }
  }
  if (!hasBellEncounter) return false;

  try {
    const candidate = structuredClone(inner);
    (candidate.receipts as Record<string, unknown>).initial = {
      worldId: initial.worldId,
      seed: initial.seed,
      rulesetVersion: initial.rulesetVersion,
      purpose: 'TRIAL',
    };
    decodeNecromanceSave(candidate);
    return true;
  } catch {
    return false;
  }
}

function inspectStoredSnapshot(raw: string | null): SnapshotInspection {
  // 空文字列 ("") は未保存 (null) と同様に「保存なし (NONE)」として扱う。
  // ブラウザ環境や手動クリアで空文字列が残った場合に破損扱いとせず、
  // 再開ボタン無効・エラー案内なしの初期状態へ統一する意図。
  if (raw === null || raw === '') return { kind: 'NONE' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: 'INVALID', reason: 'CORRUPT_JSON' };
  }
  if (isLegacy326Snapshot(parsed)) {
    return { kind: 'LEGACY' };
  }
  if (!isPlainObject(parsed)) {
    return { kind: 'INVALID', reason: 'UNEXPECTED_TYPE' };
  }
  const keys = Object.keys(parsed);
  if (keys.length !== 2 || !Object.hasOwn(parsed, 'preset') || !Object.hasOwn(parsed, 'save')) {
    return { kind: 'INVALID', reason: 'UNEXPECTED_TYPE' };
  }
  if (typeof parsed.preset !== 'string' || typeof parsed.save !== 'string') {
    return { kind: 'INVALID', reason: 'UNEXPECTED_TYPE' };
  }
  const preset = PRESETS.find(p => p.id === parsed.preset)?.id;
  if (!preset) {
    return { kind: 'INVALID', reason: 'UNKNOWN_PRESET' };
  }
  let decoded: NecromanceSave;
  try {
    decoded = decodeNecromanceSave(parsed.save);
  } catch {
    return { kind: 'INVALID', reason: 'DECODE_FAILED' };
  }
  if (decoded.receipts.initial.purpose !== 'TRIAL') {
    return { kind: 'INVALID', reason: 'NON_TRIAL_PURPOSE' };
  }
  return { kind: 'VALID', raw, preset, save: decoded };
}

root.addEventListener('click', event => {
  const target = event.target instanceof Element ? event.target.closest('button') : null;
  if (!target || target.disabled) return;
  notice = '';
  let play = false;

  if (target.hasAttribute('data-battle-close')) {
    delete choices.battleSkillPicked;
    choices.battlePanel = 'actions';
  } else if (target.dataset.battlePanel) {
    delete choices.battleSkillPicked;
    choices.battlePanel = target.dataset.battlePanel;
  } else if (target.dataset.battleSelectSkill && !target.dataset.command) {
    choices.battleSkill = target.dataset.battleSelectSkill;
    choices.battleSkillPicked = '1';
    choices.battlePanel = 'skills';
  } else if (target.hasAttribute('data-battle-skill-back')) {
    delete choices.battleSkillPicked;
    choices.battlePanel = 'skills';
  } else if (!target.dataset.command && target.dataset.battleChooseTarget && target.dataset.battleTargetKey) {
    choices[target.dataset.battleTargetKey] = target.dataset.battleChooseTarget;
  } else if (target.dataset.battleInspectActor) {
    delete choices.battleSkillPicked;
    choices.battleStatus = target.dataset.battleInspectActor;
    choices.battlePanel = 'status';
  } else if (target.hasAttribute('data-trial-reset')) {
    save = buildPresetInitialSave(activePreset);
    choices = {};
    recentLog = [];
    playback.cues = [];
    resumed = false;
  } else if (target.hasAttribute('data-trial-save')) {
    savedSnapshot = JSON.stringify({ preset: activePreset, save: encodeNecromanceSave(save) });
    try { sessionStorage.setItem(STORAGE_KEY, savedSnapshot); } catch { /* ignore storage quota */ }
    notice = '途中保存しました。';
  } else if (target.hasAttribute('data-trial-resume')) {
    const raw = savedSnapshot ?? (() => { try { return sessionStorage.getItem(STORAGE_KEY); } catch { return null; } })();
    const inspected = inspectStoredSnapshot(raw);
    if (inspected.kind === 'NONE') { notice = '保存データがありません。'; render(target); return; }
    if (inspected.kind === 'LEGACY') {
      savedSnapshot = null;
      notice = LEGACY_SAVE_NOTICE;
      render(target);
      return;
    }
    if (inspected.kind === 'INVALID') {
      savedSnapshot = null;
      notice = INVALID_SAVE_NOTICES[inspected.reason];
      render(target);
      return;
    }
    save = inspected.save;
    activePreset = inspected.preset;
    choices = {};
    recentLog = [];
    playback.cues = [];
    resumed = true;
    notice = '保存した状態から再開しました。';
  } else if (target.hasAttribute('data-trial-mode')) {
    stepMode = !stepMode;
    if (!stepMode) advanceUntilHeroTurn();
  } else {
    const command = commands.get(target.dataset.command ?? '');
    if (!command) return;
    try {
      play = commitStep(command);
      if (command.kind.startsWith('ACT')) choices = {};
      if (!stepMode && command.kind !== 'ADVANCE') {
        advanceUntilHeroTurn();
      }
      resumed = false;
    } catch (error) {
      notice = openingError(error);
    }
  }
  render(target);
  if (play) playback.play(root, save);
});

bindBattleTimelinePreview(root, () => ({
  save,
  choice: choices,
  resumed,
  playback,
  automatic: !stepMode,
  active: Boolean(save.combat && save.combat.phase !== 'SETTLED'),
}));

try {
  const stored = sessionStorage.getItem(STORAGE_KEY);
  const inspected = inspectStoredSnapshot(stored);
  if (inspected.kind === 'VALID') {
    savedSnapshot = inspected.raw;
  } else if (inspected.kind === 'LEGACY') {
    savedSnapshot = null;
    notice = LEGACY_SAVE_NOTICE;
  } else if (inspected.kind === 'INVALID') {
    savedSnapshot = null;
    notice = INVALID_SAVE_NOTICES[inspected.reason];
  }
} catch { /* ignore */ }

render();
