import type { getNecromanceOpeningBoard } from '@necromance/core-runtime';
import { uiEscape as esc } from '../../UIPrimitives.js';

type Board = NonNullable<ReturnType<typeof getNecromanceOpeningBoard>>;
const eventLabel = {
  UNKNOWN: '未確認', ENTRY: '入口', BATTLE: '戦闘', REFUGE: '安全点',
  EXIT: '帰還', TALK: '会話', RECORD: '調査', SUPPLIES: 'アイテム', RESCUE: '救援戦',
  RECOVERY: '回復', QUIET: '何もなし',
};
const itemLabel = { MEDICINE: '携行薬', REMNANT: '研究残滓' };

export function openingDistrictBoard(board: Board, scenery: string, paused: boolean) {
  const byId = new Map(board.tiles.map(tile => [tile.id, tile]));
  const maxRow = Math.max(...board.tiles.map(tile => tile.row));
  const gridHeight = maxRow <= 5 ? 290 : maxRow === 6 ? 356 : 64 + maxRow * 48;
  const y = (row: number) => maxRow <= 3 ? 244 - row * 66 : maxRow <= 5 ? 263 - row * 47 : (gridHeight - 30) - row * 48;
  const isSluice = board.areaId === 'OLD_SLUICE';
  const isGuardhouse = board.areaId === 'OLD_TOWN_GUARDHOUSE';
  const denseBranches = board.tiles.filter(tile => tile.compact).length > 4;
  const paths = board.tiles.flatMap(tile => tile.next.map(id => {
    const next = byId.get(id)!;
    const index = board.path.indexOf(tile.id);
    const tone = index >= 0 && board.path[index + 1] === id ? 'visited' :
      tile.id === board.current && board.next.includes(id) ? 'open' :
      tile.status === 'bypassed' || tile.status === 'visited' ? 'bypassed' : 'future';
    return `<line data-path="${tone}" x1="${tile.x}" y1="${y(tile.row)}" x2="${next.x}" y2="${y(next.row)}"></line>`;
  })).join('');
  const tiles = board.tiles.map(tile => {
    const open = tile.status === 'open';
    const tag = open ? 'button' : 'div';
    const unknown = tile.kind === 'UNKNOWN';
    const special = tile.request ? 'request' : tile.id === 'deepest' || tile.id === 'sluice_boss' || tile.id === 'guardhouse_boss' ? 'boss' : '';
    const pulse = unknown && (special === 'request' && board.path.length === 1 || special === 'boss' && Boolean(board.clue));
    const pickup = tile.pickupItem ? itemLabel[tile.pickupItem] : '';
    const kind = pickup || ((tile.id === 'sluice_boss' || tile.id === 'guardhouse_boss') && tile.kind === 'BATTLE' ? 'ボス戦' : eventLabel[tile.kind]);
    const fork = open && tile.next.length > 1;
    const hint = tile.status === 'current' ? '現在地 · ' + kind : tile.request ? '依頼 · ' + kind :
      kind + (tile.clueKnown ? ' · 発見済' : fork ? ' · 分岐' : '');
    const visibleHint = denseBranches && tile.compact && tile.status !== 'current' ? kind : hint;
    const unknownLabel = (tile.explored ? '再調査の区画' : '未開拓の区画') +
      (special === 'request' ? '・依頼' : special === 'boss' ? '・最奥' : '') +
      `、${tile.row + 1}段目の左から${board.tiles.filter(other => other.row === tile.row && other.x < tile.x).length + 1}番`;
    const label = unknown ? unknownLabel : `${tile.label}、${pickup ? 'アイテム・' : ''}${hint}`;
    const action = open ? ` type="button" data-route-choice="board-${tile.id}"${paused ? ' disabled' : ''}` : '';
    const accessible = open ? ` aria-label="${esc(label)}"` : unknown ? ` role="img" aria-label="${esc(label)}"` : '';
    return `<${tag} class="nc-district-tile" data-district-tile="${tile.id}" data-state="${tile.status}" data-event-kind="${tile.kind}"
        style="--tile-x:${tile.x}%;--tile-y:${y(tile.row)}px" data-explored="${tile.explored}"${special ? ` data-district-special="${special}"` : ''}${pulse ? ' data-discovery-pulse' : ''}${tile.request ? ' data-district-request' : ''}${tile.compact ? ' data-district-compact' : ''}${tile.status === 'current' ? ' aria-current="location"' : ''}${action}${accessible}>${unknown
        ? '<span class="nc-district-question" aria-hidden="true">?</span>' : `<strong>${esc(tile.label)}</strong><small>${esc(visibleHint)}</small>`}</${tag}>`;
  }).join('');
  const current = board.current && byId.get(board.current);
  const status = isGuardhouse
    ? (board.cleared ? '旧市街の番所（仮）を突破' : '戦ったあとで進路を選ぶ')
    : isSluice
      ? (board.cleared ? '旧水門跡を突破' : '手前で回収 · 奥へ挑戦')
      : (board.cleared ? '崩落街道を突破' : board.unlocked ? '最奥開通' : `最奥への手掛かり ${board.clues.length} / ${board.requiredClues}`);
  const message = board.clue ? `${board.clue}を発見` : board.next.length ? `進める区画 ${board.next.length}` : '';
  const effect = board.pickup ? `${itemLabel[board.pickup.item]}を${board.pickup.quantity}個回収した。` :
    board.restoredHp !== undefined ? (board.restoredHp ? `HPが${board.restoredHp}回復した。` : 'HPは満タンです。') :
    current && current.kind === 'SUPPLIES' ? '回収済み。' : '';
  const guidance = paused ? '<p>冒険を再開すると進めます。</p>' :
    isGuardhouse ? (board.current === 'guardhouse_boss' && board.next.includes('guardhouse_exit') ? '<p>旧市街の番所（仮）を突破しました。帰還口から拠点へ戻れます。</p>' :
      board.next.includes('guardhouse_boss') ? '<p>番所の最奥へ挑むか、帰還口から拠点へ戻るかを選べます。</p>' : '') :
    isSluice ? (board.current === 'sluice_boss' && board.next.includes('sluice_exit') ? '<p>旧水門跡を突破しました。街道へ帰還から拠点へ戻れます。</p>' :
      board.next.includes('sluice_boss') ? '<p>旧水門の最奥へ挑むか、街道へ帰還するかを選べます。</p>' : '') :
    (board.current === 'deepest' && board.next.includes('exit') ? '<p>街道出口から帰還すると、次のエリアに出発できます。</p>' :
      board.next.includes('deepest') ? '<p>最奥へ進むか、街道出口から帰還するかを選べます。</p>' : '');
  return `<section class="nc-district" data-district-area="${esc(board.areaId)}" aria-label="${esc(board.areaLabel)}の区画タイル">
    <div class="nc-district-cover">${scenery}<div><small>深度1 · 第${board.sortie}回の探索</small>
      <h2>${esc(board.areaLabel)}</h2><p>現在地 <strong data-exploration-location>${esc(current ? current.label : '縁辺の拠点')}</strong></p></div></div>
    <div class="nc-district-status"><strong data-district-clues>${status}</strong><span role="status">${esc(message)}</span></div>
    <div class="nc-district-grid"${denseBranches ? ' data-district-dense' : ''} style="--grid-height:${gridHeight}px">
      <svg viewBox="0 0 100 ${gridHeight}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>${tiles}
    </div>
    <div class="nc-district-event" aria-live="polite">
      ${board.observation ? `<p data-district-observation>${esc(board.observation)}${effect ? ` <strong>${esc(effect)}</strong>` : ''}</p>` : ''}
      ${guidance}
    </div>
    ${board.requiredClues > 0 ? `<details class="nc-district-record"><summary>最奥への手掛かり ${board.clues.length}件</summary>
      ${board.clues.length ? `<ul>${board.clues.map(clue => `<li>${esc(clue)}</li>`).join('')}</ul>` : '<p>まだ手掛かりはありません。</p>'}
    </details>` : ''}
  </section>`;
}
