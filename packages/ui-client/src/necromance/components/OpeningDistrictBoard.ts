import type { getNecromanceOpeningBoard } from '@necromance/core-runtime';
import { uiEscape as esc } from '../../UIPrimitives.js';

type Board = NonNullable<ReturnType<typeof getNecromanceOpeningBoard>>;
const eventLabel = {
  UNKNOWN: '未確認', ENTRY: '入口', BATTLE: '戦闘', REFUGE: '安全点',
  EXIT: '帰還', TALK: '会話', RECORD: '調査', SUPPLIES: 'アイテム', RESCUE: '救援戦',
  RECOVERY: '回復', QUIET: '何もなし',
};
const itemLabel = { MEDICINE: '携行薬', REMNANT: '研究残滓' };

export interface DistrictBoardVital {
  name: string;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
}

const courtyardBranchSigns = [
  { direction: '左', hint: '荷の匂いと下り坂の風。物資を拾って戻れそうだ。' },
  { direction: '中央', hint: '静かな腰掛けと薬箱の気配。一息ついて奥を見据えられる。' },
  { direction: '右', hint: '濃い怨気と施錠扉。もう一戦の先に見返りがありそうだ。' },
] as const;

const bellPlazaBranchSigns = [
  { direction: '左・表', hint: '風の抜ける踊り場と表階段。手当てしながら銘板・三へ向かえる。' },
  { direction: '右・裏', hint: '表門で得た鍵で開く裏口。怨霊の先で銘板・二と納骨堂へ続く。' },
] as const;

export function openingDistrictBoard(
  board: Board,
  scenery: string,
  paused: boolean,
  party?: readonly DistrictBoardVital[],
  medicine?: number,
) {
  const byId = new Map(board.tiles.map(tile => [tile.id, tile]));
  const maxRow = Math.max(...board.tiles.map(tile => tile.row));
  const gridHeight = maxRow <= 5 ? 290 : maxRow === 6 ? 356 : 54 + maxRow * 46;
  const y = (row: number) => maxRow <= 3 ? 244 - row * 66 : maxRow <= 5 ? 263 - row * 47 : maxRow === 6 ? 326 - row * 48 : (gridHeight - 26) - row * 46;
  const isSluice = board.areaId === 'OLD_SLUICE';
  const isGuardhouse = board.areaId === 'OLD_TOWN_GUARDHOUSE';
  const isBellTower = board.areaId === 'BELL_TOWER_RUINS';
  const isBarracks = board.areaId === 'COLLAPSED_BARRACKS';
  const isOssuary = board.areaId === 'INNER_OSSUARY';
  const isExecutionHall = board.areaId === 'EXECUTION_HALL';
  const tileX = (x: number) => (isBellTower || isBarracks || isOssuary || isExecutionHall) ? Math.max(15, Math.min(85, x)) : x;
  const remainingClues = Math.max(0, board.requiredClues - board.clues.length);
  const denseBranches = board.tiles.filter(tile => tile.compact).length > 4;
  const paths = board.tiles.flatMap(tile => tile.next.map(id => {
    const next = byId.get(id)!;
    const index = board.path.indexOf(tile.id);
    const tone = index >= 0 && board.path[index + 1] === id ? 'visited' :
      tile.id === board.current && board.next.includes(id) ? 'open' :
      next.locked ? 'locked' :
      tile.status === 'bypassed' || tile.status === 'visited' ? 'bypassed' : 'future';
    return `<line data-path="${tone}" x1="${tileX(tile.x)}" y1="${y(tile.row)}" x2="${tileX(next.x)}" y2="${y(next.row)}"></line>`;
  })).join('');
  const tiles = board.tiles.map(tile => {
    const open = tile.status === 'open';
    const tag = open ? 'button' : 'div';
    const unknown = tile.kind === 'UNKNOWN';
    const special = tile.request ? 'request' : tile.id === 'deepest' || tile.id === 'sluice_boss' || tile.id === 'guardhouse_boss' || tile.id === 'c_boss' || tile.id === 'barracks_boss' || tile.id === 'ossuary_boss' || tile.id === 'execution_boss' ? 'boss' : '';
    const pulse = unknown && (special === 'request' && board.path.length === 1 || special === 'boss' && Boolean(board.clue) && board.unlocked);
    const pickup = tile.pickupItem ? itemLabel[tile.pickupItem] : '';
    const kind = pickup || (tile.id === 'execution_boss' && tile.kind === 'BATTLE' ? '地域ボス戦' :
      tile.id === 'c_boss' && tile.kind === 'BATTLE' ? '中ボス戦' :
      (tile.id === 'sluice_boss' || tile.id === 'guardhouse_boss' || tile.id === 'barracks_boss' || tile.id === 'ossuary_boss') && tile.kind === 'BATTLE' ? 'ボス戦' : eventLabel[tile.kind]);
    const fork = open && tile.next.length > 1;
    const hint = tile.status === 'current' ? '現在地 · ' + kind : tile.request ? '依頼 · ' + kind :
      kind + (tile.clueKnown ? ' · 発見済' : fork ? ' · 分岐' : '');
    const visibleHint = denseBranches && tile.compact && tile.status !== 'current' ? kind : hint;
    const lockNote = tile.locked
      ? (tile.id === 'c_boss' ? `・未開放（鐘の銘板 ${board.clues.length} / ${board.requiredClues}、残り${remainingClues}枚）`
        : (tile.id === 'barracks_boss' || tile.id === 'ossuary_boss') ? `・未開放（手掛かり ${board.clues.length} / ${board.requiredClues}、残り${remainingClues}件）`
        : tile.id === 'execution_boss' ? '・施錠中（執行殿の通行鍵が必要）'
        : '・施錠中（裏口の鍵が必要）')
      : '';
    const unknownLabel = (tile.explored ? '再調査の区画' : '未開拓の区画') +
      (special === 'request' ? '・依頼' : special === 'boss' ? '・最奥' : '') +
      lockNote +
      `、${tile.row + 1}段目の左から${board.tiles.filter(other => other.row === tile.row && other.x < tile.x).length + 1}番`;
    const label = unknown ? unknownLabel : `${tile.label}、${pickup ? 'アイテム・' : ''}${hint}${lockNote}`;
    const action = open ? ` type="button" data-route-choice="board-${tile.id}"${paused ? ' disabled' : ''}` : '';
    const accessible = open ? ` aria-label="${esc(label)}"` : unknown ? ` role="img" aria-label="${esc(label)}"` : '';
    return `<${tag} class="nc-district-tile" data-district-tile="${tile.id}" data-state="${tile.status}" data-event-kind="${tile.kind}"
        style="--tile-x:${tileX(tile.x)}%;--tile-y:${y(tile.row)}px" data-explored="${tile.explored}"${tile.locked ? ' data-district-locked="true"' : ''}${special ? ` data-district-special="${special}"` : ''}${pulse ? ' data-discovery-pulse' : ''}${tile.request ? ' data-district-request' : ''}${tile.compact ? ' data-district-compact' : ''}${tile.status === 'current' ? ' aria-current="location"' : ''}${action}${accessible}>${unknown
        ? '<span class="nc-district-question" aria-hidden="true">?</span>' : `<strong>${esc(tile.label)}</strong><small>${esc(visibleHint)}</small>`}</${tag}>`;
  }).join('');
  const current = board.current && byId.get(board.current);
  const growthGate = 'growthGate' in board ? board.growthGate : undefined;
  const status = isExecutionHall
    ? (board.cleared ? '執行の間を突破' : board.keys.includes('EXECUTION_HALL_SEAL') ? '執行殿開放 · 通行鍵あり' : '封印台で通行鍵を得る')
    : isOssuary
    ? (board.cleared ? '王都内郭の納骨路を突破' : board.unlocked ? `最奥開放 · 手掛かり ${board.clues.length} / ${board.requiredClues}` : `最奥への手掛かり ${board.clues.length} / ${board.requiredClues}（残り ${remainingClues}）`)
    : isBarracks
      ? (board.cleared ? '崩れた兵舎を突破' : board.unlocked ? `最奥開放 · 手掛かり ${board.clues.length} / ${board.requiredClues}` : `最奥への手掛かり ${board.clues.length} / ${board.requiredClues}（残り ${remainingClues}）`)
      : isBellTower
    ? (board.cleared ? '鐘楼跡（仮）を突破' : board.unlocked ? `頂上開放 · 銘板 ${board.clues.length} / ${board.requiredClues}` : `鐘の銘板 ${board.clues.length} / ${board.requiredClues}（残り ${remainingClues}）`)
    : isGuardhouse
      ? (board.cleared ? '旧市街の番所（仮）を突破' : '戦ったあとで進路を選ぶ')
      : isSluice
        ? (board.cleared ? '旧水門跡を突破' : '手前で回収 · 奥へ挑戦')
        : (board.cleared ? '崩落街道を突破' : board.unlocked ? '最奥開通' : `最奥への手掛かり ${board.clues.length} / ${board.requiredClues}`);
  let gateGuidance = '';
  if (growthGate && !board.unlocked) {
    const remainingXp = growthGate.requiredXp - growthGate.cumulativeXp;
    const clueStatus = remainingClues ? `残り ${remainingClues} 件` : '達成';
    const xpStatus = remainingXp > 0 ? `残り ${remainingXp} XP` : '達成';
    gateGuidance = `<p data-guardian-gate-status>最奥へ進むには、手掛かりをすべて集め、勇者の累積XPを${growthGate.requiredXp}まで上げる必要があります。手掛かり ${clueStatus} · 勇者の累積XP ${growthGate.cumulativeXp} / ${growthGate.requiredXp}（${xpStatus}）</p>`;
  }
  const message = board.clue
    ? (isBellTower ? `${board.clue}を発見（${board.clues.length} / ${board.requiredClues}）` : `${board.clue}を発見`)
    : board.keyFound
      ? `${board.keyFound}を入手`
      : board.next.length ? `進める区画 ${board.next.length}` : '';
  const effect = board.pickup ? `${itemLabel[board.pickup.item]}を${board.pickup.quantity}個回収した。` :
    board.restoredHp !== undefined ? (board.restoredHp ? `HPが${board.restoredHp}回復した。` : 'HPは満タンです。') :
    current && current.kind === 'SUPPLIES' ? '回収済み。' : '';
  const guidance = paused ? '<p>冒険を再開すると進めます。</p>' :
    isExecutionHall ? (
      board.current === 'execution_boss' && board.next.includes('execution_exit')
        ? '<p>深淵執行者を撃破しました。帰還口から拠点へ戻ると、陥没した王都の制覇が記録されます。</p>'
        : board.next.includes('execution_boss')
          ? '<p>深淵執行者へ挑むか、帰還口から拠点へ戻るかを選べます。</p>'
          : board.current === 'execution_seal' && board.keyFound
            ? '<p data-execution-key-status>封印台から執行殿の通行鍵を入手した。石段と前室の先で深淵執行者へ挑める。</p>'
            : ''
    ) :
    isOssuary ? (
      board.current === 'ossuary_boss' && board.next.includes('ossuary_exit')
        ? '<p>王都内郭の納骨路を突破しました。帰還口から拠点へ戻れます。</p>'
        : board.next.includes('ossuary_boss')
          ? '<p>納骨路の重殻蟲へ挑むか、帰還口から拠点へ戻るかを選べます。</p>'
          : ''
    ) :
    isBarracks ? (
      board.current === 'barracks_boss' && board.next.includes('barracks_exit')
        ? '<p>崩れた兵舎を突破しました。帰還口から拠点へ戻れます。</p>'
        : board.next.includes('barracks_boss')
          ? '<p>兵舎の骸骨隊長へ挑むか、帰還口から拠点へ戻るかを選べます。</p>'
          : ''
    ) :
    isBellTower ? (
      board.current === 'c_boss' && board.next.includes('c_exit')
        ? '<p>鐘楼跡（仮）の中ボスを撃破しました。帰還口から拠点へ戻れます。</p>'
        : board.current === 'c_top_front' && !board.unlocked
          ? `<p data-bell-plaque-status>鐘の銘板 ${board.clues.length} / ${board.requiredClues} 枚（残り ${remainingClues} 枚）。鐘楼の頂上へ進むには、表と裏の経路で銘板を3枚すべて集める必要があります。今は帰還口から拠点へ戻れます。</p>`
          : board.next.includes('c_boss')
            ? '<p data-bell-plaque-status>鐘の銘板が3枚そろい、鐘楼の頂上が開放されています。鐘守の怨霊（仮）へ挑むか、帰還口から拠点へ戻るかを選べます。</p>'
            : board.current === 'c_front_gate' && board.keyFound
              ? '<p data-bell-key-status>表門の甲殻蟲から裏口の鍵を入手した。中層の広場から裏口へ進める。</p>'
              : ''
    ) :
    isGuardhouse ? (board.current === 'guardhouse_boss' && board.next.includes('guardhouse_exit') ? '<p>旧市街の番所（仮）を突破しました。帰還口から拠点へ戻れます。</p>' :
      board.next.includes('guardhouse_boss') ? '<p>番所の最奥へ挑むか、帰還口から拠点へ戻るかを選べます。</p>' : '') :
    isSluice ? (board.current === 'sluice_boss' && board.next.includes('sluice_exit') ? '<p>旧水門跡を突破しました。街道へ帰還から拠点へ戻れます。</p>' :
      board.next.includes('sluice_boss') ? '<p>旧水門の最奥へ挑むか、街道へ帰還するかを選べます。</p>' : '') :
    (board.current === 'deepest' && board.next.includes('exit') ? '<p>街道出口から帰還すると、次のエリアに出発できます。</p>' :
      board.next.includes('deepest') ? '<p>最奥へ進むか、街道出口から帰還するかを選べます。</p>' : '');
  const hero = party?.[0];
  const allies = party?.slice(1) ?? [];
  const heroPct = hero && hero.maxHp > 0 ? Math.max(0, Math.min(100, Math.round((hero.hp / hero.maxHp) * 100))) : 100;
  const heroTone = heroPct <= 40 ? 'low' : heroPct <= 75 ? 'mid' : 'high';
  const vitalsHtml = hero ? `<div class="nc-district-vitals" data-district-vitals aria-label="現在の消耗">
    <div class="nc-district-vitals-hero">
      <span class="nc-district-vitals-label">現在HP</span>
      <strong data-district-hero-hp="${hero.hp}/${hero.maxHp}" data-hp-tone="${heroTone}">${hero.hp} / ${hero.maxHp}</strong>
      <span class="nc-district-hp-bar" aria-hidden="true"><span data-hp-tone="${heroTone}" style="width:${heroPct}%"></span></span>
      <small>SP ${hero.sp}/${hero.maxSp}${medicine !== undefined ? ` · 薬 ${medicine}` : ''}</small>
    </div>
    ${allies.length ? `<div class="nc-district-vitals-allies">${allies.map(unit => `<span>${esc(unit.name)} ${unit.hp}/${unit.maxHp}</span>`).join('')}</div>` : ''}
  </div>` : '';
  const branchSignsHtml = isGuardhouse && board.current === 'guardhouse_courtyard' ? `<ul class="nc-district-branch-signs" data-branch-signs aria-label="各方向の気配">
    ${courtyardBranchSigns.map(sign => `<li><strong>${sign.direction}</strong><span>${sign.hint}</span></li>`).join('')}
  </ul>` : isBellTower && board.current === 'c_mid_plaza' ? `<ul class="nc-district-branch-signs" data-branch-signs aria-label="各方向の気配">
    ${bellPlazaBranchSigns.map(sign => `<li><strong>${sign.direction}</strong><span>${sign.hint}</span></li>`).join('')}
  </ul>` : '';
  const clueRecordTitle = isBellTower
    ? `鐘の銘板 ${board.clues.length} / ${board.requiredClues} 枚${remainingClues > 0 ? `（残り ${remainingClues} 枚）` : '（開放済み）'}`
    : `最奥への手掛かり ${board.clues.length}件`;
  const clueEmptyText = isBellTower
    ? 'まだ銘板は見つかっていません。表と裏の経路で3枚集めると頂上が開きます。'
    : 'まだ手掛かりはありません。';
  return `<section class="nc-district" data-district-area="${esc(board.areaId)}" aria-label="${esc(board.areaLabel)}の区画タイル">
    <div class="nc-district-cover">${scenery}<div><small>深度1 · 第${board.sortie}回の探索</small>
      <h2>${esc(board.areaLabel)}</h2><p>現在地 <strong data-exploration-location>${esc(current ? current.label : '縁辺の拠点')}</strong></p></div></div>
    <div class="nc-district-status"><strong data-district-clues>${status}</strong><span role="status">${esc(message)}</span></div>
    <div class="nc-district-grid"${denseBranches ? ' data-district-dense' : ''} style="--grid-height:${gridHeight}px">
      <svg viewBox="0 0 100 ${gridHeight}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>${tiles}
    </div>
    ${vitalsHtml}
    <div class="nc-district-event" aria-live="polite">
      ${board.observation ? `<p data-district-observation>${esc(board.observation)}${effect ? ` <strong>${esc(effect)}</strong>` : ''}</p>` : ''}
      ${branchSignsHtml}
      ${gateGuidance}${guidance}
    </div>
    ${board.requiredClues > 0 ? `<details class="nc-district-record"><summary>${clueRecordTitle}</summary>
      ${board.clues.length ? `<ul>${board.clues.map(clue => `<li>${esc(clue)}</li>`).join('')}</ul>` : `<p>${clueEmptyText}</p>`}
    </details>` : ''}
  </section>`;
}
