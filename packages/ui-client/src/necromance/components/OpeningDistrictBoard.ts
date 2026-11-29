import type { getNecromanceOpeningBoard } from '@necromance/core-runtime';
import { uiEscape as esc } from '../../UIPrimitives.js';

type Board = NonNullable<ReturnType<typeof getNecromanceOpeningBoard>>;
const eventLabel = {
  UNKNOWN: '未確認', ENTRY: '入口', BATTLE: '戦闘', REFUGE: '安全点',
  EXIT: '帰還', TALK: '会話', RECORD: '調査', SUPPLIES: '物資', RESCUE: '救援',
};
const y = (row: number) => 263 - row * 47;

export function openingDistrictBoard(board: Board, scenery: string, paused: boolean) {
  const byId = new Map(board.tiles.map(tile => [tile.id, tile]));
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
    const kind = eventLabel[tile.kind];
    const fork = open && tile.next.length > 1;
    const hint = tile.status === 'current' ? '現在地 · ' + kind : tile.request ? '依頼 · ' + kind :
      kind + (tile.clueKnown ? ' · 発見済' : fork ? ' · 分岐' : '');
    const visibleHint = denseBranches && tile.compact && tile.status !== 'current' ? kind : hint;
    const action = open ? ` type="button" data-route-choice="board-${tile.id}" aria-label="${esc(tile.label)}、${esc(hint)}"${paused ? ' disabled' : ''}` : '';
    return `<${tag} class="nc-district-tile" data-district-tile="${tile.id}" data-state="${tile.status}" data-event-kind="${tile.kind}"
        style="--tile-x:${tile.x}%;--tile-y:${y(tile.row)}px"${tile.request ? ' data-district-request' : ''}${tile.compact ? ' data-district-compact' : ''}${tile.status === 'current' ? ' aria-current="location"' : ''}${action}>
        <strong>${esc(tile.label)}</strong><small>${esc(visibleHint)}</small></${tag}>`;
  }).join('');
  const current = board.current && byId.get(board.current);
  const status = board.cleared ? '崩落街道を突破' : board.unlocked ? '最奥開通' : `最奥への手掛かり ${board.clues.length} / ${board.requiredClues}`;
  const message = board.clue ? `${board.clue}を発見` : board.next.length ? `進める区画 ${board.next.length}` : '';
  return `<section class="nc-district" aria-label="崩落街道の区画タイル">
    <div class="nc-district-cover">${scenery}<div><small>深度1 · 第${board.sortie}回の探索</small>
      <h2>崩落街道</h2><p>現在地 <strong data-exploration-location>${esc(current ? current.label : '縁辺の拠点')}</strong></p></div></div>
    <div class="nc-district-status"><strong data-district-clues>${status}</strong><span role="status">${esc(message)}</span></div>
    <div class="nc-district-grid"${denseBranches ? ' data-district-dense' : ''}>
      <svg viewBox="0 0 100 290" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>${tiles}
    </div>
    <div class="nc-district-event" aria-live="polite">
      ${board.observation ? `<p data-district-observation>${esc(board.observation)}${board.supplies ? 'から研究残滓を回収した。' : current && current.kind === 'SUPPLIES' ? 'は回収済み。' : ''}</p>` : ''}
      ${paused ? '<p>冒険を再開すると進めます。</p>' : board.current === 'deepest' && board.next.includes('exit') ? '<p>街道出口から帰還すると、次のエリアに出発できます。</p>' : board.next.includes('deepest') ? '<p>最奥へ進むか、街道出口から帰還するかを選べます。</p>' : ''}
    </div>
    <details class="nc-district-record"><summary>最奥への手掛かり ${board.clues.length}件</summary>
      ${board.clues.length ? `<ul>${board.clues.map(clue => `<li>${esc(clue)}</li>`).join('')}</ul>` : '<p>まだ手掛かりはありません。</p>'}
    </details>
  </section>`;
}
