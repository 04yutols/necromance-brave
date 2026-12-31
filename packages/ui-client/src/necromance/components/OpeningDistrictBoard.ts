import { NecromanceSupplyRules, getRegisteredRegionArea, necromanceOldSluiceAreaRules, necromanceOldTownGuardhouseAreaRules } from '@necromance/cardinal-engine';
import { uiEscape as esc } from '../../UIPrimitives.js';
import { MIST_CLOUD_URL } from '../art/mistCloudData.js';
import { DISTRICT_HEX_WIDTH, districtHexImage, districtHexLayout, districtHexRoad } from './OpeningDistrictHex.js';
import { isVisitedBoardTile, planDistrictAutoWalk, previewDistrictRoute } from './OpeningDistrictAutoWalk.js';
import type { DistrictAutoWalkView, DistrictBoard, DistrictBoardTile } from './OpeningDistrictAutoWalk.js';

type Board = DistrictBoard;
type BoardTile = DistrictBoardTile;
type SealStage = 'sealed' | 'unsealing' | 'shut' | 'open' | 'cleared';

const MIST_CLOUD_SRC = MIST_CLOUD_URL.startsWith('data:')
  ? MIST_CLOUD_URL
  : `data:image/webp;base64,${MIST_CLOUD_URL}`;

const eventLabel = {
  UNKNOWN: '未確認', ENTRY: '入口', BATTLE: '戦闘', REFUGE: '安全点',
  EXIT: '帰還', TALK: '会話', RECORD: '調査', SUPPLIES: 'アイテム', RESCUE: '救援戦',
  RECOVERY: '回復', QUIET: '何もなし',
};
const itemLabel = { MEDICINE: '携行薬', REMNANT: '研究残滓' };

const bossTileIds = new Set([
  'deepest',
  'sluice_boss',
  'guardhouse_boss',
  'c_boss',
  'barracks_boss',
  'ossuary_boss',
  'execution_boss',
]);

const bossNameByTile: Readonly<Record<string, string>> = {
  deepest: '守護者',
  sluice_boss: necromanceOldSluiceAreaRules.encounters.NBO_ENCOUNTER_SLUICE_BOSS.label,
  guardhouse_boss: necromanceOldTownGuardhouseAreaRules.encounters.NBO_ENCOUNTER_GUARDHOUSE_BOSS.label,
  c_boss: '鐘守の怨霊',
  barracks_boss: '骸骨隊長',
  ossuary_boss: '重殻蟲',
  execution_boss: '深淵執行者',
};

export interface DistrictBoardVital {
  name: string;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  dispersed?: boolean;
}

export interface DistrictPendingAwakeningUnit {
  readonly id: string;
  readonly name: string;
  readonly currentPoints: number;
  readonly pendingPoints: number;
  readonly afterReturn: number;
  readonly cost: number;
  readonly readyAfterReturn: boolean;
}

export interface DistrictExpeditionStakes {
  readonly confirmed: {
    readonly xp: number;
    readonly col: number;
    readonly equipmentCount: number;
    readonly autoDismantledCount: number;
    readonly remnants: number;
    readonly medicine: number;
  };
  readonly pendingAwakening: {
    readonly unlocked: boolean;
    readonly totalPoints: number;
    readonly units: readonly DistrictPendingAwakeningUnit[];
  };
}

export function renderReturnStakesHtml(stakes: DistrictExpeditionStakes): string {
  const { confirmed, pendingAwakening } = stakes;
  const confirmedItems = [
    `XP +${confirmed.xp}`,
    `Col +${confirmed.col}`,
    `装備 ${confirmed.equipmentCount}点`,
    ...(confirmed.autoDismantledCount > 0 ? [`自動分解 ${confirmed.autoDismantledCount}点`] : []),
    ...(confirmed.remnants > 0 ? [`研究残滓 +${confirmed.remnants}`] : []),
    ...(confirmed.medicine > 0 ? [`携行薬 +${confirmed.medicine}`] : []),
  ];
  const pendingHtml = pendingAwakening.units.length > 0
    ? `<section class="nc-return-stake is-pending" data-return-pending>
        <h3>未確定の覚醒pt（帰還で確定／敗北・撤退で消失）</h3>
        <ul class="nc-return-pending-list">${pendingAwakening.units.map(u =>
          `<li>${esc(u.name)} +${u.pendingPoints}pt（${u.currentPoints}→${u.afterReturn}/${u.cost}pt${u.readyAfterReturn ? '・覚醒可能' : ''}）</li>`).join('')}</ul>
        <p>今帰還すると上記の覚醒ptが確定します。遠征中の敗北・撤退では未確定分が消失します。</p>
      </section>`
    : '';
  return `<div class="nc-return-stakes" data-return-stakes>
    <section class="nc-return-stake is-confirmed" data-return-confirmed>
      <h3>確定済み（敗北・撤退でも保持）</h3>
      <ul class="nc-hex-return-loot">${confirmedItems.map(item => `<li>${esc(item)}</li>`).join('')}</ul>
      <p>勝利で得たXP・Col・装備は確定済みのため、敗北・撤退でも失われません。</p>
    </section>
    ${pendingHtml}
  </div>`;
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

function isBossTile(tile: BoardTile, board?: Board): boolean {
  if (bossTileIds.has(tile.id)) return true;
  if (board) {
    const defArea = getRegisteredRegionArea(board.areaId);
    if (defArea && defArea.area.bossTileId === tile.id) return true;
  }
  return false;
}

function bossKindLabel(tileId: string, board?: Board): string {
  if (board) {
    const defArea = getRegisteredRegionArea(board.areaId);
    if (defArea && defArea.area.bossTileId === tileId) {
      if (defArea.skeleton.kind === 'REGION_BOSS') return '地域ボス戦';
      if (defArea.skeleton.kind === 'MIDBOSS') return '中ボス戦';
      return 'ボス戦';
    }
  }
  if (tileId === 'execution_boss') return '地域ボス戦';
  if (tileId === 'c_boss') return '中ボス戦';
  return 'ボス戦';
}

function bossNameForTile(tileId: string, board?: Board): string | undefined {
  if (board) {
    const defArea = getRegisteredRegionArea(board.areaId);
    if (defArea && defArea.area.bossTileId === tileId) {
      return defArea.area.boss.name;
    }
  }
  return bossNameByTile[tileId];
}

function resolveBossSealStage(board: Board, tile: BoardTile, paused: boolean): SealStage {
  if (tile.status === 'open' && !paused) return 'open';
  if (board.cleared) return 'cleared';
  if (tile.locked) {
    if (board.requiredClues > 0 && board.clues.length > 0 && board.clues.length < board.requiredClues) {
      return 'unsealing';
    }
    return 'sealed';
  }
  return 'shut';
}

/**
 * Engraved silhouette marks: filled shapes with carved negative-space cutouts/highlights.
 * Consistent 24x24 viewBox across all tile kinds.
 */
function tileMarkSvg(
  kind: BoardTile['kind'],
  options?: { requestKind?: BoardTile['requestKind']; pickupItem?: BoardTile['pickupItem']; sidePathOpen?: boolean },
): string {
  if (options?.requestKind === 'SIDEPATH') {
    if (options.sidePathOpen) {
      // Opened side-path doorway: parted fractured arch with dark passage and gold hairline crack.
      return '<svg class="nc-tile-mark" data-mark="sidepath-open" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path class="nc-mark-body" fill-rule="evenodd" d="M3.2 20.6 V6.6 L7.6 3.2 H16.4 L20.8 6.6 V20.6 H15.8 V10.2 C15.8 8.4 14.2 7.2 12 7.2 C9.8 7.2 8.2 8.4 8.2 10.2 V20.6 Z"/>' +
        '<path class="nc-mark-crack" d="M6.4 4.4 L9.2 7.4 L7.6 9.8 M17.6 5.2 L15.4 8.0 L16.9 10.6"/>' +
      '</svg>';
    }
    // Closed side-path wall / sealed stone doorway with fractured masonry seam.
    return '<svg class="nc-tile-mark" data-mark="sidepath-closed" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path class="nc-mark-body" fill-rule="evenodd" d="M3.2 20.6 V6.6 L7.6 3.2 H16.4 L20.8 6.6 V20.6 Z M7.6 9.0 H16.4 V19.0 H7.6 Z"/>' +
      '<path class="nc-mark-body" d="M8.5 9.9 H15.5 V18.4 H8.5 Z"/>' +
      '<path class="nc-mark-cut" d="M12.2 4.6 L10.8 9.2 L13.1 13.4 L11.4 18.6 L12.4 18.9 L14.2 13.3 L11.9 9.1 L13.1 4.9 Z"/>' +
    '</svg>';
  }
  if (options?.requestKind === 'ELITE') {
    // Elite horned beast face: same family as battle mark, with dramatically larger sweeping horns and abyssal purple eyes.
    return '<svg class="nc-tile-mark" data-mark="elite" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path class="nc-mark-body" d="M0.9 1.0 C0.6 7.4 2.8 11.4 5.5 13.5 L6.4 18.0 L8.5 19.5 L9.5 23.0 L11.1 20.0 L12.9 20.0 L14.5 23.0 L15.5 19.5 L17.6 18.0 L18.5 13.5 C21.2 11.4 23.4 7.4 23.1 1.0 C20.4 4.9 17.9 6.8 15.2 7.2 L13.8 5.4 L10.2 5.4 L8.8 7.2 C6.1 6.8 3.6 4.9 0.9 1.0 Z"/>' +
      '<polygon class="nc-mark-elite-eye" points="6.6,11.2 10.9,13.0 7.7,14.8"/>' +
      '<polygon class="nc-mark-elite-eye" points="17.4,11.2 13.1,13.0 16.3,14.8"/>' +
      '<path class="nc-mark-cut" d="M11.0 16.0 L12 14.5 L13.0 16.0 L12 17.2 Z"/>' +
    '</svg>';
  }
  if ((kind === 'SUPPLIES' || options?.requestKind === 'TREASURE') && options?.pickupItem === 'MEDICINE') {
    // Apothecary medicine vial: stoppered neck, flared shoulder, rounded flask body with carved cross-notch cutout.
    return '<svg class="nc-tile-mark" data-mark="medicine" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path class="nc-mark-body" fill-rule="evenodd" d="M9.6 2.6 H14.4 V4.8 H13.4 V7.4 L17.8 11.6 C18.8 12.6 19.2 14.0 19.2 15.6 C19.2 18.8 16.8 21.0 12 21.0 C7.2 21.0 4.8 18.8 4.8 15.6 C4.8 14.0 5.2 12.6 6.2 11.6 L10.6 7.4 V4.8 H9.6 Z M11.1 12.2 V14.4 H8.9 V16.2 H11.1 V18.4 H12.9 V16.2 H15.1 V14.4 H12.9 V12.2 Z"/>' +
    '</svg>';
  }
  switch (kind) {
    case 'BATTLE':
    case 'RESCUE':
      // Horned beast face: bold filled silhouette, bright negative-space eyes, two fangs below.
      return '<svg class="nc-tile-mark" data-mark="battle" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path class="nc-mark-body" d="M2.2 2.8 C1.6 7.8 3.8 11.4 6.1 13.1 L6.9 17.5 L8.8 19.0 L9.7 22.6 L11.1 19.7 L12.9 19.7 L14.3 22.6 L15.2 19.0 L17.1 17.5 L17.9 13.1 C20.2 11.4 22.4 7.8 21.8 2.8 C19.8 5.8 17.5 7.3 15.2 7.5 L13.8 6.1 L10.2 6.1 L8.8 7.5 C6.5 7.3 4.2 5.8 2.2 2.8 Z"/>' +
        '<polygon class="nc-mark-eye" points="7.1,11.6 10.7,13.1 8.0,14.5"/>' +
        '<polygon class="nc-mark-eye" points="16.9,11.6 13.3,13.1 16.0,14.5"/>' +
        '<path class="nc-mark-cut" d="M11.1 15.8 L12 14.4 L12.9 15.8 L12 16.9 Z"/>' +
      '</svg>';
    case 'REFUGE':
    case 'RECOVERY':
      // Soul lamp (reserved soul aqua): iron lantern silhouette with carved flame cutout.
      return '<svg class="nc-tile-mark" data-mark="soul" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path class="nc-mark-body" fill-rule="evenodd" d="M11 2.4 H13 V4.4 L16.2 6.8 H7.8 L11 4.4 Z M8.2 7.8 H15.8 L17.2 16.6 H6.8 Z M12 9.4 C10.4 11.3 9.9 13.1 10.7 14.5 C11.2 15.3 12.8 15.3 13.3 14.5 C14.1 13.1 13.6 11.3 12 9.4 Z M6.2 17.6 H17.8 L16.4 19.4 H14.2 V21.2 H9.8 V19.4 H7.6 Z"/>' +
        '<path class="nc-mark-spark" d="M12 11.1 C11.3 12.2 11.2 13.2 12 14.1 C12.8 13.2 12.7 12.2 12 11.1 Z"/>' +
      '</svg>';
    case 'ENTRY':
    case 'EXIT':
      // Gate: royal stepped stone archway silhouette with carved portal cutout.
      return '<svg class="nc-tile-mark" data-mark="gate" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path class="nc-mark-body" fill-rule="evenodd" d="M3.5 4 H7.5 V6.2 H10.2 V4 H13.8 V6.2 H16.5 V4 H20.5 V8.2 H19.2 V20.5 H14.8 V13.6 C14.8 11.5 13.6 10.2 12 10.2 C10.4 10.2 9.2 11.5 9.2 13.6 V20.5 H4.8 V8.2 H3.5 Z"/>' +
        '<path class="nc-mark-cut" d="M6.8 8.2 H17.2 V9.1 H6.8 Z"/>' +
      '</svg>';
    case 'RECORD':
      // Stone plaque: beveled memorial tablet with carved unequal inscription grooves.
      return '<svg class="nc-tile-mark" data-mark="plaque" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path class="nc-mark-body" fill-rule="evenodd" d="M6.2 3.2 H17.8 L19.6 5.6 V19.2 L17.8 21 H6.2 L4.4 19.2 V5.6 Z M8 8.2 H16 V9.6 H8 Z M8 11.6 H14.4 V13 H8 Z M8 15 H15.6 V16.4 H8 Z"/>' +
      '</svg>';
    case 'SUPPLIES':
      // Remnant crystal: tall central faceted shard + secondary side shard with facet cutout.
      return '<svg class="nc-tile-mark" data-mark="crystal" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path class="nc-mark-body" fill-rule="evenodd" d="M11.6 2.4 L16.2 8.4 L14.4 20.6 H8.8 L7.0 8.4 Z M11.6 5.2 L9.6 8.8 L11.4 17.8 L12.0 8.8 Z"/>' +
        '<path class="nc-mark-body" d="M16.8 10.4 L20.0 13.2 L18.2 20.6 H15.6 Z"/>' +
        '<path class="nc-mark-body" d="M6.4 12.6 L4.2 15.0 L5.8 20.6 H7.8 Z"/>' +
      '</svg>';
    case 'TALK':
      // Speech mark: chiseled octagonal speech plaque with tail and carved lines.
      return '<svg class="nc-tile-mark" data-mark="talk" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path class="nc-mark-body" fill-rule="evenodd" d="M5.4 4.4 H18.6 L20.6 6.4 V14.6 L18.6 16.6 H11.4 L7.2 20.4 V16.6 H5.4 L3.4 14.6 V6.4 Z M7.4 8.6 H16.6 V10.0 H7.4 Z M7.4 11.6 H13.8 V13.0 H7.4 Z"/>' +
      '</svg>';
    case 'QUIET':
    default:
      // Plain stone: quiet beveled flagstone slab with a subtle carved fissure.
      return '<svg class="nc-tile-mark" data-mark="stone" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path class="nc-mark-body" fill-rule="evenodd" d="M5.2 8.4 L10.0 6.6 H17.4 L20.2 10.4 L19.0 16.8 L13.8 18.2 H6.0 L3.8 14.2 Z M11.4 10.2 L13.2 12.4 L12.2 14.6 L13.1 14.9 L14.4 12.3 L12.2 9.6 Z"/>' +
      '</svg>';
  }
}

function heroMarkerSvg(): string {
  return '<span class="nc-hero-marker" aria-hidden="true">' +
    '<svg viewBox="0 0 18 20" aria-hidden="true">' +
      '<path class="nc-hero-rim" d="M9 1.2 L12.6 4.4 L11.9 7.8 L15.4 11.8 L13.8 18.4 H4.2 L2.6 11.8 L6.1 7.8 L5.4 4.4 Z"/>' +
      '<path class="nc-hero-body" d="M9 2.6 L11.4 4.8 L10.9 7.9 L14.0 11.8 L12.7 17.2 H5.3 L4.0 11.8 L7.1 7.9 L6.6 4.8 Z"/>' +
      '<circle class="nc-hero-core" cx="9" cy="5.7" r="1.05"/>' +
    '</svg>' +
  '</span>';
}

function cluePlaqueBadgeSvg(): string {
  return '<span class="nc-clue-badge" aria-hidden="true">' +
    '<svg viewBox="0 0 14 16" aria-hidden="true">' +
      '<path fill="currentColor" fill-rule="evenodd" d="M2.5 1.2 H11.5 L12.8 2.8 V13.2 L11.5 14.8 H2.5 L1.2 13.2 V2.8 Z M4 5.2 H10 V6.4 H4 Z M4 8.0 H8.8 V9.2 H4 Z M4 10.8 H9.6 V12.0 H4 Z"/>' +
    '</svg>' +
  '</span>';
}

function questMark(active: boolean): string {
  return active ? `<span class="nc-hex-quest" data-quest-entrance role="img" aria-label="受注中の依頼">${districtHexImage('basic-05', 'nc-hex-quest-art')}</span>` : '';
}

function tilePosition(x: number, y: number, height: number): string {
  return `--tile-x:${x / DISTRICT_HEX_WIDTH * 100}%;--tile-y:${y / height * 100}%`;
}

type FullMapStaticKind = 'entry' | 'exit' | 'safe' | 'clue' | 'boss' | 'visited' | 'unknown';

interface FullMapTilePresentation {
  readonly staticKind: FullMapStaticKind;
  readonly label: string;
  readonly markHtml: string;
  readonly ariaLabel: string;
}

/**
 * Full map ("黒曜石の見取り図"): strictly static-only content.
 * Shows entrance, exit, safe points, found clues, boss door, and current location.
 * Never reveals enemies, battle icons, or unvisited tile kinds/labels.
 */
function fullMapTilePresentation(board: Board, tile: BoardTile, paused: boolean): FullMapTilePresentation {
  const currentSuffix = tile.status === 'current' ? '、現在地' : '';
  if (isBossTile(tile, board)) {
    const stage = resolveBossSealStage(board, tile, paused);
    const bossName = bossNameForTile(tile.id, board) ?? bossKindLabel(tile.id, board);
    const stageText = stage === 'open' ? '開放' : stage === 'cleared' ? '突破済' : stage === 'unsealing' ? '解除中' : '封印';
    return {
      staticKind: 'boss',
      label: bossName,
      markHtml: districtHexImage('basic-04', 'nc-hex-art'),
      ariaLabel: `${bossName}、封印の扉、${stageText}${currentSuffix}`,
    };
  }
  if (tile.kind === 'UNKNOWN' || (!tile.explored && tile.kind !== 'ENTRY')) {
    const lockText = tile.locked ? '・施錠中' : '';
    return {
      staticKind: 'unknown',
      label: '?',
      markHtml: '',
      ariaLabel: `未踏の区画${lockText}${currentSuffix}`,
    };
  }
  if (tile.kind === 'ENTRY') {
    return {
      staticKind: 'entry',
      label: tile.label,
      markHtml: tileMarkSvg('ENTRY'),
      ariaLabel: `${tile.label}、入口${currentSuffix}`,
    };
  }
  if (tile.kind === 'EXIT') {
    return {
      staticKind: 'exit',
      label: tile.label,
      markHtml: tileMarkSvg('EXIT'),
      ariaLabel: `${tile.label}、帰還${currentSuffix}`,
    };
  }
  if (tile.kind === 'REFUGE' || tile.kind === 'RECOVERY') {
    const sub = tile.kind === 'REFUGE' ? '安全点' : '回復';
    return {
      staticKind: 'safe',
      label: tile.label,
      markHtml: tileMarkSvg('REFUGE'),
      ariaLabel: `${tile.label}、${sub}${currentSuffix}`,
    };
  }
  if (tile.clueKnown) {
    return {
      staticKind: 'clue',
      label: tile.label,
      markHtml: tileMarkSvg('RECORD'),
      ariaLabel: `${tile.label}、発見済みの手掛かり${currentSuffix}`,
    };
  }
  return {
    staticKind: 'visited',
    label: tile.label,
    markHtml: tileMarkSvg('QUIET'),
    ariaLabel: `${tile.label}、踏破済み${currentSuffix}`,
  };
}

export function openingDistrictFullMap(
  board: Board,
  paused: boolean,
  selectedId?: string,
  questEntrances: ReadonlySet<string> = new Set(),
): string {
  const byId = new Map(board.tiles.map(tile => [tile.id, tile]));
  const current = board.current ? byId.get(board.current) : undefined;
  const selected = selectedId && selectedId !== current?.id ? byId.get(selectedId) : undefined;
  const plan = selected ? planDistrictAutoWalk(board, selected.id, byId) : undefined;
  const layout = districtHexLayout(board, board.tiles.find(tile => isBossTile(tile, board))?.id);
  const fx = (tile: BoardTile) => layout.points.get(tile.id)!.x / DISTRICT_HEX_WIDTH * 100;
  const fy = (tile: BoardTile) => layout.points.get(tile.id)!.y / layout.height * 100;

  const route = plan?.route ?? [];
  const routeSet = new Set(route);
  const stopIndex = plan
    ? (plan.canAutoWalk ? route.length - 1 : (plan.stopBeforeId ? route.indexOf(plan.stopBeforeId) : 0))
    : -1;

  const edges = board.tiles.flatMap(tile => tile.next.map(id => {
    const next = byId.get(id);
    if (!next) return '';
    const routeIdx = route.indexOf(tile.id);
    const onRoute = routeIdx >= 0 && route[routeIdx + 1] === id;
    const edgeState = onRoute
      ? (plan?.canAutoWalk ? 'route' : routeIdx < stopIndex ? 'visited-prefix' : 'blocked')
      : next.locked ? 'locked' : 'base';
    const points = layout.edges.get(tile.id)?.get(id)?.map(({ x, y }) =>
      `${x / DISTRICT_HEX_WIDTH * 100},${y / layout.height * 100}`).join(' ');
    return `<polyline data-fullmap-edge="${edgeState}" points="${points}"/>`;
  })).join('');

  const nodes = board.tiles.map(tile => {
    const info = fullMapTilePresentation(board, tile, paused);
    const isCurrent = tile.status === 'current';
    const isSelected = selected?.id === tile.id;
    const isStopPoint = Boolean(plan && !plan.canAutoWalk && plan.stopBeforeId === tile.id);
    const onRoute = routeSet.has(tile.id);
    const visited = isVisitedBoardTile(tile);
    const nodeRouteState = !onRoute ? '' : plan?.canAutoWalk ? 'route' : (route.indexOf(tile.id) <= stopIndex ? 'visited-prefix' : 'blocked');
    const inner = info.staticKind === 'unknown'
      ? `${isCurrent ? '<span class="nc-fullmap-current-dot" aria-hidden="true"></span>' : ''}<span class="nc-fullmap-question" aria-hidden="true">?</span>`
      : `${isCurrent ? '<span class="nc-fullmap-current-dot" aria-hidden="true"></span>' : ''}` +
        `<span class="nc-fullmap-node-head">${info.markHtml}<strong>${esc(info.label)}</strong></span>` +
        ``;

    return `<button type="button" class="nc-fullmap-node" data-fullmap-tile="${esc(tile.id)}" data-fullmap-static="${info.staticKind}"` +
      ` data-fullmap-visited="${visited}"${isCurrent ? ' data-fullmap-current="true"' : ''}` +
      `${isSelected ? ' data-fullmap-selected="true" aria-pressed="true"' : ' aria-pressed="false"'}` +
      `${isStopPoint ? ' data-fullmap-stop-point="true"' : ''}` +
      `${nodeRouteState ? ` data-fullmap-route="${nodeRouteState}"` : ''}` +
      `${tile.locked ? ' data-fullmap-locked="true"' : ''}` +
      ` style="--fm-x:${fx(tile)}%;--fm-y:${fy(tile)}%" aria-label="${esc(info.ariaLabel + (questEntrances.has(tile.id) ? '、受注中の依頼' : ''))}">` +
      `${inner}${questMark(questEntrances.has(tile.id))}${isStopPoint ? '<span class="nc-fullmap-stop-badge" aria-hidden="true">ここで停止</span>' : ''}</button>`;
  }).join('');

  const distancePlaque = selected && plan
    ? `<span class="nc-fullmap-distance" data-fullmap-distance role="status" style="--fm-x:${fx(selected)}%;--fm-y:${fy(selected)}%">${plan.steps > 0 ? `あと${plan.steps}マス` : '進める経路なし'}</span>`
    : '';

  let footerHtml = '<p class="nc-fullmap-note">行き先の区画を選ぶと経路を確認できます。踏破済みの道は自動で歩けます。</p>';
  if (selected && plan) {
    const destInfo = fullMapTilePresentation(board, selected, paused);
    const destName = destInfo.staticKind === 'unknown' ? '未踏の区画' : destInfo.label;
    const stepBadge = plan.steps > 0 ? `あと${plan.steps}マス` : '進める経路なし';
    if (paused) {
      footerHtml = `<div class="nc-fullmap-plan">
        <div class="nc-fullmap-plan-head"><strong>${esc(destName)}</strong><span class="nc-fullmap-steps">${stepBadge}</span></div>
        <p class="nc-fullmap-note">冒険を中断中のため自動歩行はできません。</p>
      </div>`;
    } else if (plan.canAutoWalk) {
      footerHtml = `<div class="nc-fullmap-plan">
        <div class="nc-fullmap-plan-copy">
          <div class="nc-fullmap-plan-head"><strong>${esc(destName)}</strong><span class="nc-fullmap-steps">${stepBadge}</span></div>
          <p class="nc-fullmap-note">踏破済みの区画だけで進めます。</p>
        </div>
        <button type="button" class="nc-fullmap-walk-btn" data-fullmap-autowalk="${esc(selected.id)}">自動で歩く</button>
      </div>`;
    } else if (plan.steps > 0 && plan.stopBeforeId) {
      const stopTile = byId.get(plan.stopBeforeId);
      const stopDesc = stopTile
        ? (stopTile.id === board.current ? `現在地「${stopTile.label}」` : `手前の「${stopTile.label}」`)
        : '手前の区画';
      footerHtml = `<div class="nc-fullmap-plan">
        <div class="nc-fullmap-plan-head"><strong>${esc(destName)}</strong><span class="nc-fullmap-steps">${stepBadge}</span></div>
        <p class="nc-fullmap-note" data-fullmap-blocked-note>未踏の区画を通るため自動では歩けません（${esc(stopDesc)}で停止します）。</p>
      </div>`;
    } else {
      footerHtml = `<div class="nc-fullmap-plan">
        <div class="nc-fullmap-plan-head"><strong>${esc(destName)}</strong><span class="nc-fullmap-steps">進める経路なし</span></div>
        <p class="nc-fullmap-note">現在地から進める経路がありません。</p>
      </div>`;
    }
  }

  return `<section class="nc-fullmap-overlay" data-district-fullmap role="dialog" aria-modal="true" aria-labelledby="nc-fullmap-title">
    <div class="nc-fullmap-tablet">
      <header class="nc-fullmap-head">
        <div><small>黒曜石の見取り図</small><h2 id="nc-fullmap-title">${esc(board.areaLabel)}</h2></div>
        <button type="button" class="nc-fullmap-close" data-fullmap-close>閉じる</button>
      </header>
      <nav class="nc-fullmap-zoom" aria-label="表示倍率">
        <button type="button" data-fullmap-zoom="fit" aria-pressed="true">全体表示</button>
        <button type="button" data-fullmap-zoom="75" aria-pressed="false">75%</button>
        <button type="button" data-fullmap-zoom="100" aria-pressed="false">100%</button>
        <output data-fullmap-scale aria-live="polite">全体</output>
      </nav>
      <div class="nc-fullmap-viewport" data-fullmap-viewport tabindex="0" aria-label="探索全体図">
        <div class="nc-fullmap-stage" data-fullmap-stage>
          <div class="nc-fullmap-canvas nc-hex-overview" data-fullmap-aspect="${layout.height / DISTRICT_HEX_WIDTH}"${route.length ? ' data-fullmap-has-route="true"' : ''} style="--hex-ratio:${DISTRICT_HEX_WIDTH}/${layout.height};--hex-scale:${DISTRICT_HEX_WIDTH / layout.height}">
            <svg class="nc-fullmap-paths" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${edges}</svg>
            ${nodes}
            ${distancePlaque}
          </div>
        </div>
      </div>
      <div class="nc-fullmap-legend" aria-hidden="true">
        <span><i class="nc-legend-dot is-current"></i>現在地</span>
        <span><i class="nc-legend-dot is-gate"></i>入口・帰還</span>
        <span><i class="nc-legend-dot is-safe"></i>安全点</span>
        <span><i class="nc-legend-dot is-clue"></i>手掛かり</span>
        <span><i class="nc-legend-dot is-boss"></i>封印扉</span>
      </div>
      <footer class="nc-fullmap-footer">${footerHtml}</footer>
    </div>
  </section>`;
}

export function openingDistrictBoard(
  board: Board,
  scenery: string,
  paused: boolean,
  party?: readonly DistrictBoardVital[],
  medicine?: number,
  selectedId?: string,
  autoWalk?: DistrictAutoWalkView,
  questEntrances: ReadonlySet<string> = new Set(),
  pickupKey?: string,
  canReturn = false,
  mobile?: { readonly growth: string; readonly quickActions: string; readonly details: string; readonly detailsLabel: string; readonly feedback?: string },
  stakes?: DistrictExpeditionStakes,
  returnReason = '',
) {
  const byId = new Map(board.tiles.map(tile => [tile.id, tile]));
  const current = board.current ? byId.get(board.current) : undefined;
  const walking = Boolean(autoWalk && autoWalk.route.length > 1 && !paused);
  const effectiveWalkedCount = walking && autoWalk
    ? Math.max(autoWalk.walkedCount, board.current ? Math.max(0, autoWalk.route.indexOf(board.current)) : 0)
    : 0;
  const walkRoute = walking && autoWalk ? autoWalk.route : [];
  const walkRouteSet = new Set(walkRoute);
  const selected = !paused && !walking && selectedId !== current?.id && selectedId ? byId.get(selectedId) : undefined;
  const enterable = Boolean(selected && board.next.includes(selected.id));
  const showsCard = Boolean(selected && (enterable || (isBossTile(selected, board) || selected.locked) && current?.next.some(id => id === selected.id)));
  const route = selected && !showsCard ? previewDistrictRoute(board, selected.id, byId, false) : [];
  const routeTiles = new Set(route);
  let card = '';
  let selectedHint = '';

  const stepCard = (
    tile: BoardTile,
    kind: BoardTile['kind'],
    name: string,
    hint: string,
    routeTag?: { readonly kind: string; readonly label: string },
  ) => {
    selectedHint = hint;
    const isExit = kind === 'EXIT';
    const confirmLabel = isExit ? '帰還して立て直す' : '進む';
    const cancelLabel = isExit ? '探索を続ける' : 'やめる';
    return `<section class="nc-district-step" id="nc-district-step" aria-labelledby="nc-district-step-title">
      ${tileMarkSvg(kind, { requestKind: tile.requestKind, pickupItem: tile.pickupItem, sidePathOpen: tile.status === 'open' || tile.status === 'current' || tile.explored })}
      <div class="nc-district-step-copy">
        <div class="nc-district-step-head"><h3 id="nc-district-step-title">${esc(name)}</h3>${routeTag ? `<span class="nc-district-route-tag" data-district-route-tag="${esc(routeTag.kind)}">${esc(routeTag.label)}</span>` : ''}</div>
        <p>${esc(hint)}</p>
      </div>
      <div class="nc-district-step-actions">
        ${enterable ? `<button type="button" data-district-confirm="board-${esc(tile.id)}" aria-describedby="nc-district-step-title">${confirmLabel}</button>` : ''}
        <button type="button" data-district-cancel aria-describedby="nc-district-step-title">${cancelLabel}</button>
      </div>
    </section>`;
  };

  const layout = districtHexLayout(board, board.tiles.find(tile => isBossTile(tile, board))?.id);
  const position = (tile: BoardTile) => {
    const { x, y } = layout.points.get(tile.id)!;
    return tilePosition(x, y, layout.height);
  };
  const neighbors = new Map(board.tiles.map(tile => [tile.id, new Set(tile.next)]));
  for (const tile of board.tiles) {
    for (const id of tile.next) neighbors.get(id)?.add(tile.id);
  }

  const isSluice = board.areaId === 'OLD_SLUICE';
  const isGuardhouse = board.areaId === 'OLD_TOWN_GUARDHOUSE';
  const isBellTower = board.areaId === 'BELL_TOWER_RUINS';
  const isBarracks = board.areaId === 'COLLAPSED_BARRACKS';
  const isOssuary = board.areaId === 'INNER_OSSUARY';
  const isExecutionHall = board.areaId === 'EXECUTION_HALL';
  const defAreaEntry = getRegisteredRegionArea(board.areaId);
  const remainingClues = Math.max(0, board.requiredClues - board.clues.length);

  const paths = board.tiles.flatMap(tile => tile.next.map(id => {
    const next = byId.get(id);
    if (!next) return '';
    const index = board.path.indexOf(tile.id);
    const tone = index >= 0 && board.path[index + 1] === id ? 'visited' :
      tile.id === board.current && board.next.includes(id) ? 'open' :
      next.locked ? 'locked' :
      tile.status === 'bypassed' || tile.status === 'visited' ? 'bypassed' : 'future';
    const highlighted = routeTiles.has(tile.id) && route[route.indexOf(tile.id) + 1] === id;
    const walkSegIdx = walking ? walkRoute.indexOf(tile.id) : -1;
    const walkEdge = walkSegIdx >= 0 && walkRoute[walkSegIdx + 1] === id
      ? (walkSegIdx < effectiveWalkedCount ? ' data-walk-edge="walked"' : ' data-walk-edge="remaining"')
      : '';
    const points = layout.edges.get(tile.id)?.get(id)?.map(({ x, y }) => `${x},${y}`).join(' ');
    return `<polyline data-path="${tone}"${highlighted ? ' data-preview-edge' : ''}${walkEdge} points="${points}"/>`;
  })).join('');

  const tiles = board.tiles.map(tile => {
    const open = tile.status === 'open';
    const tag = open || !paused ? 'button' : 'div';
    const unknown = tile.kind === 'UNKNOWN';
    const boss = isBossTile(tile, board);
    const special = tile.request ? 'request' : boss ? 'boss' : '';
    const marked = questEntrances.has(tile.id);
    const pickup = tile.pickupItem ? itemLabel[tile.pickupItem] : '';
    const selectedTile = selected?.id === tile.id;
    const action = tag === 'button' ? ` type="button"${open ? ` data-route-choice="board-${esc(tile.id)}"` : ''}${
      paused ? ' disabled' : ` aria-pressed="${selectedTile}"${selectedTile && showsCard ? ' aria-controls="nc-district-step"' : ''}`
    }` : '';
    const previewMark = routeTiles.has(tile.id) ? ' data-preview-tile' : '';
    const walkTileIdx = walking && walkRouteSet.has(tile.id) ? walkRoute.indexOf(tile.id) : -1;
    const walkMark = walkTileIdx >= 0
      ? ` data-walk-tile="${walkTileIdx === effectiveWalkedCount ? 'current' : walkTileIdx < effectiveWalkedCount ? 'walked' : 'remaining'}"`
      : '';

    if (boss) {
      const stage = resolveBossSealStage(board, tile, paused);
      const kind = bossKindLabel(tile.id, board);
      const bossName = bossNameForTile(tile.id, board) ?? kind;
      const flavor = tile.label && tile.label !== bossName && !tile.label.includes(bossName) ? tile.label : '';
      const clueUnit = isBellTower ? '枚' : '件';
      const clueNoun = isBellTower ? '鐘の銘板' : '手掛かり';

      let bossHint = '';
      let sealAria = '';
      if (stage === 'open') {
        bossHint = flavor ? `${flavor} · 挑める` : '挑める';
        sealAria = board.requiredClues > 0
          ? `開放・挑める（${clueNoun} ${board.clues.length} / ${board.requiredClues}）`
          : '開放・挑める';
      } else if (stage === 'cleared') {
        bossHint = flavor ? `${flavor} · 突破済` : '突破済';
        sealAria = tile.status === 'current' ? '現在地・突破済み' : '突破済み';
      } else if (stage === 'unsealing') {
        bossHint = flavor
          ? `${flavor} · 封印 ${board.clues.length} / ${board.requiredClues}`
          : `封印 ${board.clues.length} / ${board.requiredClues}`;
        sealAria = `封印解除中（${clueNoun} ${board.clues.length} / ${board.requiredClues}、残り${remainingClues}${clueUnit}）`;
      } else if (stage === 'sealed') {
        if (board.requiredClues > 0) {
          bossHint = flavor
            ? `${flavor} · 封印 ${board.clues.length} / ${board.requiredClues}`
            : `封印 ${board.clues.length} / ${board.requiredClues}`;
          sealAria = `封印中（${clueNoun} ${board.clues.length} / ${board.requiredClues}、残り${remainingClues}${clueUnit}）`;
        } else if (tile.id === 'execution_boss') {
          bossHint = flavor ? `${flavor} · 封印（要通行鍵）` : '封印 · 要通行鍵';
          sealAria = '封印中（執行殿の通行鍵が必要）';
        } else {
          bossHint = flavor ? `${flavor} · 封印` : '封印';
          sealAria = '封印中';
        }
      } else {
        // stage === 'shut'
        if (paused) {
          bossHint = flavor ? `${flavor} · 中断中` : '中断中';
          sealAria = '中断中';
        } else if (tile.status === 'current') {
          bossHint = flavor ? `${flavor} · 対峙中` : '対峙中';
          sealAria = '現在地・対峙中';
        } else if (tile.id === 'deepest' && board.unlocked) {
          bossHint = flavor ? `${flavor} · 開通` : '開通';
          sealAria = '最奥開通';
        } else {
          bossHint = flavor ? `${flavor} · 閉鎖` : '閉鎖';
          sealAria = board.requiredClues > 0
            ? `閉鎖中（${clueNoun} ${board.clues.length} / ${board.requiredClues}）`
            : '閉鎖中';
        }
      }

      const nameForAria = flavor && bossName !== kind
        ? `${bossName}（${flavor}）`
        : flavor
          ? flavor
          : bossName;
      const kindPart = nameForAria.includes(kind) ? '' : `、${kind}`;
      const bossAriaLabel = `${nameForAria}${kindPart}、${sealAria}`;
      if (selectedTile && showsCard) {
        const bossRouteTag = tile.locked
          ? { kind: 'locked', label: stage === 'unsealing' ? '封印解除中' : '封印中' }
          : stage === 'cleared'
            ? { kind: 'boss-cleared', label: '最奥（突破済）' }
            : { kind: 'boss', label: `${kind}（最奥）` };
        card = stepCard(tile, 'BATTLE', bossName,
          [flavor, kind, sealAria].filter(Boolean).join(' · '), bossRouteTag);
      }
      const accessible = tag === 'button' ? ` aria-label="${esc(bossAriaLabel)}"` : ` role="group" aria-label="${esc(bossAriaLabel)}"`;
      const frontMistHtml = stage === 'cleared'
        ? ''
        : `<span class="nc-boss-mist-front-wrap" aria-hidden="true"><img class="nc-boss-mist nc-boss-mist-front" src="${MIST_CLOUD_SRC}" alt="" aria-hidden="true"></span>`;

      return `<${tag} class="nc-district-tile" data-district-tile="${tile.id}" data-state="${tile.status}" data-event-kind="${tile.kind}"` +
        ` style="${position(tile)}" data-explored="${tile.explored}"` +
        `${tile.locked ? ' data-district-locked="true"' : ''} data-district-special="boss" data-seal-stage="${stage}"` +
        `${tile.status === 'current' ? ' aria-current="location"' : ''}${previewMark}${walkMark}${action}${accessible}>` +
        districtHexImage('basic-04', 'nc-hex-art nc-hex-boss-art') +
        (stage === 'open' ? '<span class="nc-hex-boss-eyes" aria-hidden="true"></span>' : '') +
        `${tile.status === 'current' ? heroMarkerSvg() : ''}` +
        `${frontMistHtml}${questMark(marked)}` +
        `<span class="nc-boss-copy"><strong>${esc(bossName)}</strong><small>${esc(bossHint)}</small></span>` +
      `</${tag}>`;
    }

    const requestKind = tile.requestKind;
    const sidePathOpen = requestKind === 'SIDEPATH' && (tile.status === 'open' || tile.status === 'current' || tile.explored);
    const kind = requestKind === 'SIDEPATH' ? '横道' :
      requestKind === 'ELITE' ? '強敵' :
      pickup || eventLabel[tile.kind];
    const fork = open && tile.next.length > 1;
    const hint = tile.status === 'current' ? '現在地 · ' + kind : tile.request ? '依頼 · ' + kind :
      kind + (tile.clueKnown ? ' · 発見済' : fork ? ' · 分岐' : '');
    const lockNote = tile.locked ? '・施錠中（裏口の鍵が必要）' : '';
    const purpose = 'branchPurpose' in tile ? tile.branchPurpose : undefined;
    const purposeLabel = purpose === 'RESCUE' ? '救援' : purpose === 'SUPPLIES' ? '補給' : purpose ? eventLabel[purpose] : '';
    const showName = board.areaId === 'COLLAPSED_ROAD' && open && !paused && board.next.includes(tile.id);
    const unknownLabel = (showName ? `${tile.label}、` : '') + (purposeLabel ? `${purposeLabel}、` : '') + (tile.explored ? '再調査の区画' : '未開拓の区画') +
      (special === 'request' ? '・依頼' : '') +
      lockNote +
      `、${tile.row + 1}段目の左から${board.tiles.filter(other => other.row === tile.row && other.x < tile.x).length + 1}番`;
    const label = (unknown ? unknownLabel : `${tile.label}、${pickup ? 'アイテム・' : ''}${hint}${lockNote}`) +
      (marked ? '、受注中の依頼' : '') + (!unknown && purpose === 'RESCUE' ? '、救援' : '');
    if (selectedTile && showsCard) {
      const preview = board.stepPreview;
      const supplyKindLabel = (item?: 'MEDICINE' | 'REMNANT' | 'COL') =>
        item === 'MEDICINE' ? '携行薬' : item === 'REMNANT' ? '研究残滓' : item === 'COL' ? 'Col' : '';
      const visibleSupply = !unknown
        ? (pickup || supplyKindLabel(preview?.supply?.item))
        : (tile.requestKind === 'TREASURE' ? pickup : '');
      const isExitStep = tile.kind === 'EXIT' || preview?.kind === 'EXIT';
      const stepKind: BoardTile['kind'] = tile.locked ? tile.kind : isExitStep ? 'EXIT' : unknown ? 'UNKNOWN' : tile.kind;
      let routeTag: { readonly kind: string; readonly label: string };
      let detail: string;
      if (tile.locked) {
        routeTag = { kind: 'locked', label: '施錠中' };
        detail = '施錠中（裏口の鍵が必要）';
      } else if (isExitStep) {
        routeTag = { kind: 'exit', label: '帰還口（拠点へ戻る）' };
        const pendingCount = stakes?.pendingAwakening.units.length ?? 0;
        detail = pendingCount > 0
          ? '確定済みは保持。未確定の覚醒ptは帰還で確定します。踏破した区画・手掛かりは引き継がれます。'
          : '確定済みは保持。踏破した区画、手掛かり、受注中の依頼は引き継がれます。次に出撃すると入口から始まります。';
      } else if (tile.requestKind === 'ELITE') {
        routeTag = { kind: 'elite-detour', label: '強敵へ寄り道（任意・戦闘あり）' };
        detail = visibleSupply ? `強敵との任意戦闘 · 報酬種別: ${visibleSupply}` : '強敵との任意戦闘';
      } else if (tile.request && tile.kind === 'RESCUE') {
        routeTag = { kind: 'rescue-detour', label: '救援へ寄り道（戦闘あり）' };
        detail = '救援の戦闘あり';
      } else if (tile.requestKind === 'SIDEPATH') {
        routeTag = { kind: 'sidepath', label: `横道へ寄り道（${tile.explored ? '踏破済み' : '未踏'}）` };
        detail = tile.explored ? '踏破済みの横道' : '横道を調べる';
      } else if (tile.requestKind === 'TREASURE') {
        routeTag = { kind: 'detour', label: tile.explored ? '寄り道（回収済み）' : visibleSupply ? `寄り道（${visibleSupply}）` : '寄り道（物資）' };
        detail = tile.explored ? '回収済みの区画' : visibleSupply ? `${visibleSupply}の回収地点` : '物資を調べる';
      } else if (unknown) {
        if (preview?.requiredBattle) {
          routeTag = { kind: 'main-battle', label: '本道（通過に必要な戦闘）' };
          detail = '通過に必要な戦闘';
        } else if (purposeLabel) {
          routeTag = { kind: purpose === 'BATTLE' || purpose === 'RESCUE' ? 'branch-battle' : 'branch', label: `分岐（未踏・${purposeLabel}）` };
          detail = purpose === 'BATTLE' || purpose === 'RESCUE' ? '未踏の区画 · 戦闘の気配' : `未踏の区画 · ${purposeLabel}の気配`;
        } else {
          routeTag = { kind: 'main-unexplored', label: '本道へ進む（未踏）' };
          detail = tile.explored ? '再調査の区画' : '未踏の区画（先の状況は未確認）';
        }
      } else if (tile.kind === 'REFUGE') {
        routeTag = { kind: 'safe', label: tile.explored ? '安全点へ戻る（踏破済み）' : '安全点' };
        detail = '安全点に到達し、帰還先として登録する';
      } else if (tile.kind === 'RECOVERY') {
        routeTag = { kind: 'recovery', label: tile.explored ? '回復点（踏破済み）' : '回復点' };
        const maxHp = party?.[0]?.maxHp;
        const cap = maxHp === undefined ? undefined : Math.floor(maxHp / NecromanceSupplyRules.snapshot().medicineHealDivisor);
        detail = cap === undefined ? '主人公のHPを回復' : `主人公のHPを最大${cap}回復`;
      } else if (tile.kind === 'BATTLE' || tile.kind === 'RESCUE') {
        if (preview?.elite) {
          routeTag = { kind: 'elite', label: '強敵（戦闘あり）' };
          detail = visibleSupply ? `強敵 · 報酬種別: ${visibleSupply}` : '強敵との戦闘';
        } else if (preview?.requiredBattle) {
          routeTag = { kind: 'main-battle', label: '本道（通過に必要な戦闘）' };
          detail = '通過に必要な戦闘';
        } else {
          routeTag = { kind: 'main-battle', label: tile.kind === 'RESCUE' ? '救援戦（戦闘あり）' : `本道（戦闘あり・${tile.explored ? '踏破済み' : '既知'}）` };
          detail = visibleSupply ? `戦闘あり · 報酬種別: ${visibleSupply}` : '戦闘あり';
        }
      } else if (tile.kind === 'SUPPLIES') {
        routeTag = { kind: 'main-known', label: tile.explored ? '本道（回収済み）' : visibleSupply ? `本道（${visibleSupply}）` : '本道（物資）' };
        detail = tile.explored ? '回収済みの区画' : visibleSupply ? `${visibleSupply}の回収地点` : '物資を調べる';
      } else if (tile.kind === 'RECORD') {
        routeTag = { kind: 'main-known', label: tile.clueKnown ? '本道（手掛かり発見済）' : '本道（調査）' };
        detail = preview?.uncollectedClue ? '手掛かりが眠っている気配' : (preview?.hint ?? hint);
      } else {
        routeTag = { kind: 'main-known', label: tile.explored ? '本道へ進む（踏破済み）' : '本道へ進む（既知）' };
        detail = preview?.hint ?? hint;
      }
      const stepTitle = isExitStep ? '拠点に帰還しますか？' : (unknown && !showName ? '未踏の区画' : tile.label);
      card = stepCard(tile, stepKind, stepTitle, detail, routeTag);
    }
    const accessible = tag === 'button' ? ` aria-label="${esc(label)}"` : unknown ? ` role="img" aria-label="${esc(label)}"` : '';
    const elite = requestKind === 'ELITE';
    const enemy = tile.kind === 'BATTLE' || tile.kind === 'RESCUE';
    const chest = (tile.kind === 'SUPPLIES' && tile.pickupItem !== 'MEDICINE') || requestKind === 'TREASURE';
    const center = layout.points.get(tile.id)!;
    const ports = [...(neighbors.get(tile.id) ?? [])].flatMap(id => {
      const route = layout.edges.get(tile.id)?.get(id);
      const incoming = layout.edges.get(id)?.get(tile.id);
      const port = route?.[1] ?? incoming?.at(-2);
      return port ? [port] : [];
    });
    const art = unknown ? '' : elite ? districtHexImage('basic-elite-D', 'nc-hex-art')
      : enemy ? districtHexImage('basic-02', 'nc-hex-art')
      : chest ? districtHexImage('basic-03', 'nc-hex-art') : districtHexRoad(center, ports, layout.road);
    const mark = !unknown && !elite && !enemy && !chest && tile.kind !== 'QUIET'
      ? tileMarkSvg(tile.kind, { requestKind, pickupItem: tile.pickupItem, sidePathOpen }) : '';
    const innerHtml = art + (unknown
      ? showName
        ? `<span class="nc-next-place" aria-hidden="true">${esc(tile.label)}${purposeLabel ? `<small data-branch-purpose>${purposeLabel}</small>` : ''}</span>`
        : purposeLabel
        ? `<span class="nc-district-purpose" data-branch-purpose aria-hidden="true">${purposeLabel}</span>`
        : '<span class="nc-district-question" aria-hidden="true">?</span>'
      : `${tile.status === 'current' ? heroMarkerSvg() : ''}${tile.clueKnown ? cluePlaqueBadgeSvg() : ''}
        <span class="nc-tile-head">${mark}<strong>${esc(tile.label)}</strong>${purpose === 'RESCUE' ? '<small data-branch-purpose>救援</small>' : ''}</span>`) + questMark(marked);

    return `<${tag} class="nc-district-tile" data-district-tile="${tile.id}" data-state="${tile.status}" data-event-kind="${tile.kind}"` +
      ` style="${position(tile)}" data-explored="${tile.explored}"` +
      `${tile.locked ? ' data-district-locked="true"' : ''}${special ? ` data-district-special="${special}"` : ''}` +
      `${requestKind ? ` data-request-kind="${requestKind.toLowerCase()}"` : ''}` +
      `${sidePathOpen ? ' data-sidepath-open="true"' : ''}` +
      `${tile.request ? ' data-district-request' : ''}` +
      `${tile.status === 'current' ? ' aria-current="location"' : ''}` +
      `${previewMark}${walkMark}${action}${accessible}>${innerHtml}</${tag}>`;
  }).join('');

  const growthGate = 'growthGate' in board ? board.growthGate : undefined;
  const status = defAreaEntry
    ? (board.cleared
      ? `${board.areaLabel}を突破`
      : board.requiredClues > 0
        ? (board.unlocked ? `最奥開放 · 手掛かり ${board.clues.length} / ${board.requiredClues}` : `最奥への手掛かり ${board.clues.length} / ${board.requiredClues}（残り ${remainingClues}）`)
        : `${board.areaLabel}を探索中`)
    : isExecutionHall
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
  if ('recommendedLevel' in board && board.recommendedLevel !== undefined && !board.cleared) {
    const missing = board.missingClueBranches ?? [];
    const directions = board.current === 'entry'
      ? '崩れた門へ進んでください。'
      : board.current === 'refuge'
      ? `${missing.map(esc).join('・')}を調べてください。`
      : `石垣の陰から${missing.map(esc).join('・')}へ進んでください。`;
    const needsReturn = board.current !== undefined && !['entry', 'wolf', 'refuge'].includes(board.current);
    gateGuidance = `<p data-guardian-gate-status>${!board.unlocked
      ? `最奥まで手掛かりあと${remainingClues}件。${needsReturn ? 'いったん帰還し、' : ''}${directions}`
      : '最奥が開いています。'}<br>最奥の推奨 Lv.${board.recommendedLevel}</p>`;
  } else if (growthGate && !board.unlocked) {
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
    defAreaEntry ? (
      board.current === defAreaEntry.area.bossTileId && board.next.includes(defAreaEntry.area.exitTileId)
        ? `<p>${esc(defAreaEntry.area.texts.bossCleared)}</p>`
        : board.next.includes(defAreaEntry.area.bossTileId)
          ? `<p>${esc(defAreaEntry.area.boss.name)}へ挑むか、帰還口から拠点へ戻るかを選べます。</p>`
          : ''
    ) :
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
  const spPct = hero && hero.maxSp > 0 ? Math.max(0, Math.min(100, Math.round((hero.sp / hero.maxSp) * 100))) : 0;
  const dispersedAllies = allies.filter(unit => unit.dispersed || unit.hp <= 0).length;
  const woundedAllies = allies.filter(unit => !unit.dispersed && unit.hp > 0 && unit.maxHp > 0 && unit.hp * 2 <= unit.maxHp).length;
  const activeAllies = allies.length - dispersedAllies;
  const allySummaryText = allies.length === 0
    ? '死霊 0体'
    : `死霊 ${activeAllies}/${allies.length}${dispersedAllies > 0 ? ` 離散${dispersedAllies}` : woundedAllies > 0 ? ` 負傷${woundedAllies}` : ' 健在'}`;
  const allyAriaDetail = allies.length === 0
    ? '編成死霊なし'
    : allies.map(unit => `${unit.name} HP ${unit.hp}/${unit.maxHp}${unit.dispersed || unit.hp <= 0 ? ' 離散中' : ''}`).join('、');
  const vitalsHtml = hero && mobile ? `<div class="nc-district-vitals nc-district-vitals-bar" data-district-vitals aria-label="現在の消耗（${esc(allyAriaDetail)}）">
    <span class="nc-vital-chip">
      <span class="nc-vital-k">HP</span>
      <strong data-district-hero-hp="${hero.hp}/${hero.maxHp}" data-hp-tone="${heroTone}">${hero.hp}/${hero.maxHp}</strong>
      <span class="nc-district-hp-bar" aria-hidden="true"><span data-hp-tone="${heroTone}" style="width:${heroPct}%"></span></span>
    </span>
    <span class="nc-vital-chip">
      <span class="nc-vital-k">SP</span>
      <strong data-district-hero-sp="${hero.sp}/${hero.maxSp}">${hero.sp}/${hero.maxSp}</strong>
      <span class="nc-district-sp-bar" aria-hidden="true"><span style="width:${spPct}%"></span></span>
    </span>
    <span class="nc-vital-allies" data-district-ally-summary>${esc(allySummaryText)}${medicine !== undefined ? ` · 薬${medicine}` : ''}</span>
  </div>` : hero ? `<div class="nc-district-vitals" data-district-vitals aria-label="現在の消耗（${esc(allyAriaDetail)}）">
    <div class="nc-district-vitals-hero">
      <span class="nc-district-vitals-label">現在HP</span>
      <strong data-district-hero-hp="${hero.hp}/${hero.maxHp}" data-hp-tone="${heroTone}">${hero.hp} / ${hero.maxHp}</strong>
      <span class="nc-district-hp-bar" aria-hidden="true"><span data-hp-tone="${heroTone}" style="width:${heroPct}%"></span></span>
      <small>SP ${hero.sp}/${hero.maxSp}${medicine !== undefined ? ` · 薬 ${medicine}` : ''} · <span data-district-ally-summary>${esc(allySummaryText)}</span></small>
    </div>
    ${allies.length ? `<div class="nc-district-vitals-allies">${allies.map(unit => `<span>${esc(unit.name)} ${unit.hp}/${unit.maxHp}${unit.dispersed || unit.hp <= 0 ? '（離散）' : ''}</span>`).join('')}</div>` : ''}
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

  const remainingWalkSteps = walking && autoWalk ? Math.max(0, autoWalk.route.length - 1 - effectiveWalkedCount) : 0;
  const autoWalkBarHtml = walking && autoWalk
    ? `<div class="nc-district-autowalk" data-autowalk-status role="status" aria-live="polite">
        <div class="nc-district-autowalk-copy">
          <strong>自動で歩いています</strong>
          <small>目的地：${esc(autoWalk.destinationLabel)}${remainingWalkSteps > 0 ? `（あと${remainingWalkSteps}マス）` : ''}</small>
        </div>
        <button type="button" class="nc-district-autowalk-stop" data-autowalk-stop>止まる</button>
      </div>`
    : '';
  const terrain = layout.terrain.map(({ point, key }) =>
    `<span class="nc-hex-terrain" style="${tilePosition(point.x, point.y, layout.height)}" aria-hidden="true">${districtHexImage(key, 'nc-hex-art')}</span>`).join('');
  const chestCard = pickupKey && board.pickup ? `<section class="nc-s2-card nc-hex-chest" data-district-chest="${esc(pickupKey)}" aria-labelledby="nc-chest-title">
    <h3 id="nc-chest-title">宝箱を開けた</h3>
    <p>${esc(itemLabel[board.pickup.item])} ×${board.pickup.quantity} <small>受け取り済み</small></p>
    <button type="button" class="nb-primary-btn" data-district-chest-close>探索を続ける</button>
  </section>` : '';
  const region = defAreaEntry?.region.label ?? '陥没した王都';

  const cover = `<div class="nc-district-cover">${scenery}<div><small>${esc(region)} · 第${board.sortie}回の探索</small>
      <h2>${esc(board.areaLabel)}</h2><p>現在地 <strong data-exploration-location>${esc(current ? current.label : '縁辺の拠点')}</strong></p></div></div>`;
  const statusHtml = `<div class="nc-district-status"><strong data-district-clues>${status}</strong><span role="status">${esc(message)}</span></div>`;
  const tools = `<nav class="nc-hex-tools" aria-label="盤面の操作">${canReturn ? `<button type="button" class="nc-s2-btn-secondary" data-route-detail="return" aria-haspopup="dialog" aria-label="拠点へ帰還する">${mobile ? '帰還' : '拠点へ帰還する'}</button>` : ''}${mobile ? '<button type="button" class="nc-s2-btn-secondary" data-district-recenter aria-label="現在地へ移動">現在地</button>' : ''}<button type="button" class="nc-s2-btn-secondary" data-minimap-open aria-haspopup="dialog" aria-label="全体図を開く">全体図</button></nav>`;
  const grid = `<div class="nc-hex-viewport" data-hex-viewport tabindex="0" aria-label="探索盤面">
    <div class="nc-district-grid" data-district-interactive="${!paused && !walking}"${route.length ? ' data-route-preview' : ''}${walking ? ' data-autowalk-active="true"' : ''} style="--hex-ratio:${DISTRICT_HEX_WIDTH}/${layout.height}">
      ${terrain}<svg class="nc-district-paths" viewBox="0 0 ${DISTRICT_HEX_WIDTH} ${layout.height}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>${tiles}
      ${selected && !showsCard ? `<span class="nc-district-distance" role="status"
        style="--preview-offset:${isBossTile(selected, board) ? 36 : 25}px;--preview-x:var(--tile-x);--preview-y:var(--tile-y);${position(selected)}">${route.length ? `あと${route.length - 1}マス` : '進める経路なし'}</span>` : ''}
    </div></div>`;
  const event = `<div class="nc-district-event" aria-live="polite">
      ${board.observation ? `<p data-district-observation>${esc(board.observation)}${effect ? ` <strong>${esc(effect)}</strong>` : ''}</p>` : ''}
      ${branchSignsHtml}
      ${gateGuidance}${guidance}
    </div>`;
  const record = board.requiredClues > 0 ? `<details class="nc-district-record"><summary>${clueRecordTitle}</summary>
      ${board.clues.length ? `<ul>${board.clues.map(clue => `<li>${esc(clue)}</li>`).join('')}</ul>` : `<p>${clueEmptyText}</p>`}
    </details>` : '';
  const confirmedLine = (c: DistrictExpeditionStakes['confirmed']) => {
    const parts = [`XP +${c.xp}`, `Col +${c.col}`, `装備 ${c.equipmentCount}点`];
    if (c.autoDismantledCount > 0) parts.push(`自動分解 ${c.autoDismantledCount}点`);
    return parts.join(' · ');
  };
  const pendingUnits = stakes?.pendingAwakening.units ?? [];
  const pendingPrimary = pendingUnits[0];
  const pendingCompactText = pendingPrimary
    ? (pendingUnits.length > 1
      ? `${pendingPrimary.name} +${pendingPrimary.pendingPoints}pt 他${pendingUnits.length - 1}体（計+${stakes!.pendingAwakening.totalPoints}pt）`
      : `${pendingPrimary.name} +${pendingPrimary.pendingPoints}pt（${pendingPrimary.currentPoints}→${pendingPrimary.afterReturn}/${pendingPrimary.cost}pt）`)
    : '';
  const stakesHtml = stakes ? `<div class="nc-district-stakes" data-expedition-stakes aria-label="今回の遠征の確保と保留">
    <section class="nc-stake-card is-confirmed" data-expedition-confirmed aria-label="確定済みの獲得">
      <span class="nc-stake-head"><strong>確定済</strong><small>敗北でも保持</small></span>
      <span class="nc-stake-values">${esc(confirmedLine(stakes.confirmed))}</span>
    </section>
    ${pendingPrimary ? `<section class="nc-stake-card is-pending" data-expedition-pending aria-label="未確定の死霊覚醒pt">
      <span class="nc-stake-head"><strong>未確定</strong><small>帰還で確定／敗北・撤退で消失</small></span>
      <span class="nc-stake-values">${esc(pendingCompactText)}</span>
    </section>` : ''}
  </div>` : '';
  const pendingDetailsHtml = pendingUnits.length > 0
    ? `<section class="nc-district-pending-detail" data-expedition-pending-detail aria-label="保留中の死霊覚醒pt内訳">
        <h3>保留中の死霊覚醒pt（帰還で確定／敗北・撤退で消失）</h3>
        <ul>${pendingUnits.map(u => `<li>${esc(u.name)} +${u.pendingPoints}pt（現在 ${u.currentPoints} → 帰還後 ${u.afterReturn} / ${u.cost}pt${u.readyAfterReturn ? ' · 覚醒可能' : ''}）</li>`).join('')}</ul>
      </section>`
    : '';
  const openExitTile = !paused && !walking
    ? board.tiles.find(tile => board.next.includes(tile.id) &&
        (tile.kind === 'EXIT' || tile.id === 'exit' || tile.id.endsWith('_exit') || tile.id === defAreaEntry?.area.exitTileId))
    : undefined;
  const legalReturnOnIdle = !paused && !walking && !returnReason && (canReturn || Boolean(openExitTile));
  const idleDescription = selected
    ? '地図で経路を確認できます。'
    : paused
      ? '冒険を再開すると進めます。'
      : returnReason
        ? returnReason
        : mobile?.feedback || board.observation || message || '進める区画を選んでください。';
  const idleActions = legalReturnOnIdle
    ? `<div class="nc-district-idle-actions" data-return-choice-row>
        <button type="button" class="nc-s2-btn-secondary" ${openExitTile ? `data-district-select-exit="${esc(openExitTile.id)}"` : 'data-return-decision="return"'}>帰還して立て直す</button>
        <button type="button" class="nb-primary-btn" disabled>探索を続ける</button>
      </div>`
    : `<button type="button" class="nb-primary-btn" disabled>進む</button>`;
  const selectionPlaceholder = `<div class="nc-district-selection-idle" role="status"><strong>${walking ? '自動で歩いています' : paused ? '冒険を中断中' : selected ? (route.length ? `あと${route.length - 1}マス` : '進める経路なし') : '次の区画を選択'}</strong><p>${esc(idleDescription)}</p>${idleActions}</div>`;
  const mobileFooter = mobile ? `<div class="nc-district-fixed-footer">
      <div class="nc-district-resources-row">${stakesHtml || vitalsHtml}<details class="nc-district-more" data-district-more>
        <summary aria-label="${esc(mobile.detailsLabel)}">${esc(mobile.detailsLabel)}</summary>
        <div class="nc-district-more-panel" aria-label="探索の詳細と準備">
          ${selectedHint ? `<p class="nc-district-selected-hint">${esc(selectedHint)}</p>` : ''}${pendingDetailsHtml}${event}${record}${mobile.details}
        </div>
      </details></div>
      ${mobile.quickActions ? `<div class="nc-district-quick-actions">${mobile.quickActions}</div>` : ''}
      <div class="nc-district-action-slot">${card || chestCard || selectionPlaceholder}</div>
    </div>` : '';
  return `<section class="nc-district" data-district-area="${esc(board.areaId)}" data-hex-board data-hex-position="${esc([board.areaId, board.sortie, board.current].join(':'))}"${mobile ? ' data-district-fixed' : ''} aria-label="${esc(board.areaLabel)}の区画タイル">
    ${cover}
    ${mobile ? `<div class="nc-district-topline">${statusHtml}${tools}</div><div class="nc-field-growth">${mobile.growth}</div>${stakes ? vitalsHtml : ''}${autoWalkBarHtml}${grid}${mobileFooter}` : `${statusHtml}${vitalsHtml}${autoWalkBarHtml}${tools}${grid}${stakesHtml}${card || chestCard}${event}${record}`}
  </section>`;
}
