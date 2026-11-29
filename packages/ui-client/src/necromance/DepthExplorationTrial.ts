import { NecromanceExecutionRules, projectDepthProgression, recordDepthMilestone } from '@necromance/cardinal-engine';
import type { DepthMilestone, DepthProgress } from '@necromance/cardinal-engine';
import { uiEscape as esc } from '../UIPrimitives.js';
import { bossLabels, capitalAreaA, capitalAreaB, depthOne, roadWarden, trialRoutes } from './DepthExplorationTrialData.js';
import type { TrialEnemy, TrialRouteId, TrialTile } from './DepthExplorationTrialData.js';
import './depth-exploration-trial.css';

const root = document.querySelector<HTMLElement>('#depth-trial')!;
const emptyProgress: DepthProgress = { clearedAreas: [], completedQuests: [], defeatedDepthBosses: [] };
let progress = emptyProgress;
type Screen = 'depth' | 'region' | 'board' | 'gate' | 'next-depth';
let screen: Screen = 'region';
let variant: TrialRouteId = 'supplies';

const newRun = () => ({
  sorties: 0, active: false, current: '', visited: new Set<string>(), passed: new Set<string>(), clues: new Set<string>(),
  report: '', remnants: 0, medicine: 0, battle: null as null | { tile: TrialTile; enemy: TrialEnemy },
});
const runs = { supplies: newRun(), routes: newRun() };
const run = () => runs[variant];
const moveScreen = (next: Screen) => { screen = next; };
const record = (milestone: DepthMilestone) => { progress = recordDepthMilestone(depthOne, progress, milestone); };
const verified = () => projectDepthProgression(depthOne, progress);

function depthMap() {
  const state = verified();
  return `<header><p class="eyebrow">魔界の地図</p><h1>深度1</h1></header>
    <div class="depth-regions">${state.regions.map((region, index) => {
      const summary = region.complete ? '攻略済み' : region.available ? `${region.areas.filter(area => area.complete).length} / ${region.areas.length} エリア` : '封鎖中';
      const content = `<strong>${esc(region.label)}</strong><small>${summary}</small>`;
      return index === 0 ? `<button data-action="region">${content}</button>` : `<div>${content}</div>`;
    }).join('')}</div>
    <section class="depth-summary"><h2>${depthOne.boss.label}</h2>${conditions()}
      <button data-action="gate">関門の解放を試す</button>
    </section>`;
}

function regionMap() {
  const region = verified().regions[0];
  const state = run();
  return `<header><button class="back" data-action="depth">深度1の地図</button><h1>${region.label}</h1></header>
    ${!state.active && state.report ? `<p role="status">${esc(state.report)}</p>` : ''}
    <ol class="area-list">${region.areas.map((area, index) => {
      const status = area.complete ? '突破済み' : area.available ? ['突破済みとして進む', state.active ? '探索を再開' : '入る'][index] ?? '開通・準備中' : '未開通';
      const content = `<span><strong>${esc(area.label)}</strong><small>${bossLabels[area.bossRole]}</small></span><span>${status}</span>`;
      const action = index === 0 && !area.complete ? 'opening' : index === 1 && area.available ? 'enter-area' : '';
      return `<li data-area="${area.id}">${action ? `<button data-action="${action}">${content}</button>` : `<div>${content}</div>`}</li>`;
    }).join('')}</ol>
    ${region.areas[0].complete ? '' : '<p class="note">崩落街道の突破後から試遊できます。</p>'}
    ${trialSettings()}`;
}

function trialSettings() {
  return `<details class="trial-settings"><summary>試遊用の盤面を切り替える</summary>
    <div class="trial-choices">${Object.entries(trialRoutes).map(([id, option]) => `<button data-action="select" data-variant="${id}" aria-pressed="${id === variant}">
      <strong>${option.label}</strong><span>${option.hint}</span></button>`).join('')}</div></details>`;
}

function tileType(tile: TrialTile) {
  switch (tile.action.kind) {
    case 'ENTRY': return '入口';
    case 'EXIT': return '帰還';
    case 'RECOVERY': return '回復';
    case 'CLUE': return '調査';
    case 'SUPPLY': return tile.action.item;
    case 'BATTLE': return '戦闘';
    case 'BOSS': return 'ボス戦';
  }
}

function board() {
  const state = run(), route = trialRoutes[variant], unlocked = state.clues.size >= route.requiredClues;
  const tiles: readonly TrialTile[] = route.tiles.filter(tile => tile.id !== 'boss' || unlocked);
  const rows = Math.max(...tiles.map(tile => tile.row));
  const current = tiles.find(tile => tile.id === state.current);
  const lines = tiles.flatMap(tile => tile.next.map(next => {
    const target = tiles.find(candidate => candidate.id === next);
    if (!target) return '';
    const walked = state.passed.has(`${tile.id}:${next}`);
    return `<line x1="${tile.column * 100 - 50}" y1="${tile.row * 70 - 35}" x2="${target.column * 100 - 50}" y2="${target.row * 70 - 35}"${walked ? ' class="walked"' : ''}/>`;
  })).join('');
  return `<header><button class="back" data-action="region">陥没した王都</button><h1>旧水門跡</h1>
    <p>出撃 ${state.sorties}回目</p></header>
    <section class="board-wrap" aria-label="区画タイル">
      <div class="board-status"><span>現在地 <strong>${esc(current?.label ?? '縁辺の拠点')}</strong></span>${route.requiredClues ? `<span data-clues>手掛かり ${state.clues.size} / ${route.requiredClues}</span>` : ''}</div>
      <div class="trial-board" style="--rows:${rows}"><svg aria-hidden="true" viewBox="0 0 300 ${rows * 70}" preserveAspectRatio="none">${lines}</svg>
        ${tiles.map(tile => {
          const known = state.visited.has(tile.id) || tile.id === 'entry';
          const next = current?.next.includes(tile.id) && state.active && !state.battle;
          const here = tile.id === state.current;
          const attrs = `class="trial-tile" data-tile="${tile.id}" style="grid-area:${tile.row}/${tile.column}"${known ? ' data-known' : ''}${tile.id === 'boss' ? ' data-boss' : ''}${here ? ' aria-current="location"' : ''}`;
          const content = known ? `<strong>${esc(tile.label)}</strong><small>${tileType(tile)}</small>` : '<strong class="question">?</strong>';
          const label = known ? `${tile.label}、${tileType(tile)}` : tile.id === 'boss' ? '未開拓の最奥' : `未開拓、${tile.row}段目の${['左', '中央', '右'][tile.column - 1]}`;
          return next ? `<button ${attrs} aria-label="${esc(label)}" data-action="tile">${content}</button>` : `<div ${attrs}${known ? '' : ` role="img" aria-label="${esc(label)}"`}>${content}</div>`;
        }).join('')}
      </div>
    </section>
    ${state.battle ? battlePanel(state.battle.enemy) : `<section class="sortie-actions" aria-label="探索状況">
      <p role="status">${esc(state.report || '区画に入り、物資や手掛かりを探す。')}</p>
      <p class="supplies">持ち帰った物資と今回の回収分 <strong>研究残滓 ${state.remnants} · 携行薬 ${state.medicine}</strong></p>
    </section>`}`;
}

function battlePanel(enemy: TrialEnemy) {
  const stats = NecromanceExecutionRules.encounter(depthOne.depth, enemy.species, enemy.rank, enemy.tuning);
  const previous = NecromanceExecutionRules.encounter(depthOne.depth, roadWarden.species, roadWarden.rank);
  return `<section class="depth-summary battle" aria-label="戦闘の確認">
    <h2>${enemy.label} <span>Lv.${enemy.level}</span></h2><p>${enemy.feature}</p>
    <details><summary>敵の能力を比較</summary><p>HP ${stats.maxHp} · 攻撃 ${stats.atk} · 敏捷 ${stats.agi}</p>
      ${enemy.rank === 'ELITE' ? `<p>崩落街道の番獣 Lv.1 · HP ${previous.maxHp} · 攻撃 ${previous.atk} · 敏捷 ${previous.agi}</p>` : ''}
      <p class="note">比較値はカーディナルの現行計算による候補値です。</p></details>
    <p class="note">試遊では戦闘結果を選べます。</p>
    <div class="actions"><button data-action="win">勝利として進む</button><button data-action="withdraw">撤退する</button></div>
  </section>`;
}

function conditions() {
  const { regions, questComplete } = verified();
  return `<ul class="condition-list">
    <li>地域攻略 <strong>${regions.filter(region => region.complete).length} / ${regions.length}</strong></li>
    <li>主軸クエスト <strong>${questComplete ? '完了' : '未完了'}</strong></li></ul>`;
}

function gate() {
  const state = verified();
  return `<header><button class="back" data-action="depth">深度1の地図</button><h1>深度1の関門</h1></header>
    <section class="depth-summary"><h2>${depthOne.boss.label}</h2>${conditions()}
      ${state.bossComplete ? '<p role="status">深度2への道が開いた。</p><button data-action="next-depth">深度2へ進む</button>' :
        state.bossAvailable ? '<p role="status">深度ボスに挑める。</p><button data-action="depth-victory">深度ボスに勝利として進む</button>' :
          '<p role="status">全地域の攻略と主軸クエストの完了で開く。</p>'}
    </section><section class="depth-summary"><h2>条件確認用</h2>
      <div class="actions"><button data-action="sample-regions">地域攻略済みから試す</button><button data-action="sample-quest">主軸クエスト完了から試す</button></div>
      ${!state.questComplete ? `<p>${depthOne.mainQuest.label}</p><button data-action="quest-done"${state.questAvailable ? '' : ' disabled'}>主軸クエストを完了する</button>` : ''}
    </section>`;
}

function render() {
  const content = { depth: depthMap, region: regionMap, board, gate,
    'next-depth': () => '<header><button class="back" data-action="depth">深度1の地図</button><h1>深度2</h1><p>深度1の番人を突破しました。</p></header><div class="depth-regions"><div>地域E</div><div>地域F</div><div>地域G</div><div>地域H</div></div>',
  }[screen]();
  root.innerHTML = `<aside class="trial-label">深度の構成と探索の試遊</aside>${content}`;
}

function endSortie(report: string) {
  Object.assign(run(), { active: false, current: '', battle: null, report });
  moveScreen('region');
}

function enterTile(id: string) {
  const state = run(), route = trialRoutes[variant];
  const current = route.tiles.find(tile => tile.id === state.current);
  const tile = route.tiles.find(item => item.id === id);
  if (!state.active || state.battle || !current?.next.includes(id) || !tile || id === 'boss' && state.clues.size < route.requiredClues) return;
  state.passed.add(`${current.id}:${id}`);
  state.current = id;
  state.visited.add(id);
  const action = tile.action;
  switch (action.kind) {
    case 'BATTLE': case 'BOSS': state.battle = { tile, enemy: action.enemy }; break;
    case 'EXIT': endSortie('拠点に帰還した。踏んだタイルの情報は次の出撃に残る。'); break;
    case 'RECOVERY': state.report = '休息のくぼみで傷を手当てした。'; break;
    case 'CLUE':
      state.report = state.clues.has(id) ? `${action.label}を確認した。` : `${action.label}を発見した。`;
      state.clues.add(id);
      if (state.clues.size === route.requiredClues) state.report += ' 水門の最奥へ進める。';
      break;
    case 'SUPPLY':
      if (action.item === '携行薬') state.medicine++;
      else state.remnants++;
      state.report = `${action.item}を1個回収した。`;
      break;
  }
}

root.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
  if (!button || button.disabled) return;
  switch (button.dataset.action) {
    case 'depth': moveScreen('depth'); break;
    case 'region': moveScreen('region'); break;
    case 'gate': moveScreen('gate'); break;
    case 'opening': record({ kind: 'AREA_VICTORY', id: capitalAreaA }); break;
    case 'select': variant = button.dataset.variant as TrialRouteId; break;
    case 'enter-area':
      if (!run().active) {
        Object.assign(run(), { active: true, current: 'entry', passed: new Set(), battle: null, report: '入口に着いた。つながっているタイルを選ぶ。' });
        run().sorties++;
      }
      moveScreen('board');
      break;
    case 'tile': enterTile(button.dataset.tile!); break;
    case 'win': {
      const state = run();
      if (!state.battle) return;
      if (state.battle.tile.action.kind === 'BOSS') {
        record({ kind: 'AREA_VICTORY', id: capitalAreaB });
        endSortie('旧水門跡を突破した。陥没した王都の次のエリアが開いた。');
      } else {
        state.battle = null;
        state.report = '戦闘に勝利した。';
      }
      break;
    }
    case 'withdraw': endSortie('拠点へ撤退した。発見済みの区画は記録に残る。'); break;
    case 'sample-regions':
      for (const region of verified().regions) for (const area of region.areas) record({ kind: 'AREA_VICTORY', id: area.id });
      break;
    case 'sample-quest':
      record({ kind: 'AREA_VICTORY', id: capitalAreaA });
      record({ kind: 'MAIN_QUEST_COMPLETED', id: depthOne.mainQuest.id });
      break;
    case 'quest-done': record({ kind: 'MAIN_QUEST_COMPLETED', id: depthOne.mainQuest.id }); break;
    case 'depth-victory': record({ kind: 'DEPTH_BOSS_VICTORY', id: depthOne.boss.id }); break;
    case 'next-depth': if (verified().nextDepth === 2) moveScreen('next-depth'); break;
    default: return;
  }
  render();
  if (button.dataset.action === 'select') {
    const settings = root.querySelector<HTMLDetailsElement>('.trial-settings')!;
    settings.open = true;
    settings.querySelector<HTMLElement>('button[aria-pressed="true"]')?.focus({ preventScroll: true });
    return;
  }
  const target = root.querySelector<HTMLElement>('button[data-tile], button[data-action="win"], button[data-action="enter-area"]') ?? root.querySelector('h1');
  if (target instanceof HTMLElement) {
    if (target.tagName === 'H1') target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
});

render();
