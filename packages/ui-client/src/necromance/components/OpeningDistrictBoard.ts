import { NecromanceSupplyRules, getRegisteredRegionArea, isRegisteredDefinitionAreaId } from '@necromance/cardinal-engine';
import { uiEscape as esc } from '../../UIPrimitives.js';
import { MIST_CLOUD_URL } from '../art/mistCloudData.js';
import { adoptedBattleEffectByKey } from '../BattleEnvCatalog.js';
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

function crackPatternForTile(tileId: string): number {
  let hash = 0;
  for (let i = 0; i < tileId.length; i++) {
    hash = ((hash * 31) + tileId.charCodeAt(i)) >>> 0;
  }
  // Roughly one-third of non-boss tiles carry fine gold hairline cracks.
  const slot = hash % 9;
  return slot === 1 ? 1 : slot === 4 ? 2 : slot === 7 ? 3 : 0;
}

function tileCrackSvg(variant: number): string {
  if (variant === 1) {
    return '<svg class="nc-tile-crack" viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M10 0 L17 12 L13 21 L23 31 M17 12 L27 15"/></svg>';
  }
  if (variant === 2) {
    return '<svg class="nc-tile-crack" viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M92 48 L84 34 L88 24 L76 14 M84 34 L73 36"/></svg>';
  }
  if (variant === 3) {
    return '<svg class="nc-tile-crack" viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M0 30 L12 26 L19 33 L28 29 M78 0 L74 11 L81 17"/></svg>';
  }
  return '';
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

/**
 * Centerpiece boss door SVG (2:1 aspect ratio matching 140x68 boss tile with zero cropping):
 * - Stone monolith archway & unclipped skull crest above a heavy double door
 * - Stages: sealed (tight crossed chains + binding wedge), unsealing (loosened/broken chain +
 *   abyssal seam crack), shut (heavy closed door + iron bar chain & lock), open (chains gone,
 *   door ajar, deep black doorway with piercing purple eyes), cleared (quiet door, hollow skull).
 */
function bossDoorSvg(stage: SealStage): string {
  const showPurpleEyes = stage === 'open';
  const skullLit = stage === 'unsealing' || stage === 'open';
  const showChains = stage === 'sealed' || stage === 'unsealing' || stage === 'shut';

  const doorLeaves = stage === 'open'
    ? // Swung ajar left & right heavy door leaves revealing a deep black central doorway
      '<rect class="nc-boss-abyss" x="34" y="21" width="72" height="47"/>' +
      '<path class="nc-boss-door-leaf" d="M24 21 L39 24.5 V68 L24 68 Z"/>' +
      '<path class="nc-boss-door-leaf" d="M116 21 L101 24.5 V68 L116 68 Z"/>' +
      '<path class="nc-boss-door-trim" d="M39 24.5 V68 M101 24.5 V68 M27 33 H37 M27 52 H37 M103 33 H113 M103 52 H113"/>' +
      // Broken wall rings left on the stone jambs
      '<circle class="nc-boss-ring" cx="27" cy="27" r="2.2"/>' +
      '<circle class="nc-boss-ring" cx="113" cy="27" r="2.2"/>'
    : stage === 'cleared'
      ? // Quiet dark doors, no chains, no eyes
        '<rect class="nc-boss-abyss" x="25" y="21" width="90" height="47"/>' +
        '<path class="nc-boss-door-leaf" d="M25 21 H68 V68 H25 Z M72 21 H115 V68 H72 Z"/>' +
        '<path class="nc-boss-door-trim" d="M31 27 H63 V62 H31 Z M77 27 H109 V62 H77 Z"/>'
      : // Heavy closed obsidian double door panels with iron straps and center seam
        '<rect class="nc-boss-door-leaf" x="25" y="21" width="44.2" height="47"/>' +
        '<rect class="nc-boss-door-leaf" x="70.8" y="21" width="44.2" height="47"/>' +
        '<path class="nc-boss-door-trim" d="M31 26 H64 V62 H31 Z M76 26 H109 V62 H76 Z M25 34 H69 M71 34 H115 M25 51 H69 M71 51 H115"/>' +
        (stage === 'unsealing'
          ? '<path class="nc-boss-seam-glow" d="M70 21 V68"/>'
          : '<path class="nc-boss-seam" d="M70 21 V68"/>');

  let chainsAndWedge = '';
  if (stage === 'sealed') {
    // Heavy crossed iron chains & soul-binding wedge placed clearly in the upper-middle above the nameplate
    chainsAndWedge =
      '<g class="nc-boss-chains">' +
        '<path class="nc-boss-chain-shadow" d="M24 25 Q70 37 116 46 M116 25 Q70 37 24 46"/>' +
        '<path class="nc-boss-chain-links" d="M24 25 Q70 37 116 46 M116 25 Q70 37 24 46"/>' +
        '<path class="nc-boss-chain-links-alt" d="M24 25 Q70 37 116 46 M116 25 Q70 37 24 46"/>' +
        '<circle class="nc-boss-ring" cx="26.5" cy="25.8" r="2.5"/>' +
        '<circle class="nc-boss-ring" cx="113.5" cy="25.8" r="2.5"/>' +
        '<circle class="nc-boss-ring" cx="26.5" cy="45.6" r="2.5"/>' +
        '<circle class="nc-boss-ring" cx="113.5" cy="45.6" r="2.5"/>' +
      '</g>' +
      '<g class="nc-boss-wedge">' +
        '<polygon class="nc-boss-wedge-body" points="70,25 78,34 74.5,45 70,49.5 65.5,45 62,34"/>' +
        '<polygon class="nc-boss-wedge-core" points="70,30.5 73.5,35.5 70,41 66.5,35.5"/>' +
      '</g>';
  } else if (stage === 'unsealing') {
    // One chain still pulling taut; second chain visibly snapped & dangling slackly; cracked tilted wedge
    chainsAndWedge =
      '<g class="nc-boss-chains">' +
        '<path class="nc-boss-chain-shadow" d="M24 26 Q70 37 116 45"/>' +
        '<path class="nc-boss-chain-links" d="M24 26 Q70 37 116 45"/>' +
        '<path class="nc-boss-chain-links-alt" d="M24 26 Q70 37 116 45"/>' +
        // Broken slack chain halves hanging down from top-right and bottom-left rings
        '<path class="nc-boss-chain-shadow" d="M113 26 Q104 37 101 47 M27 45 Q38 43 44 53"/>' +
        '<path class="nc-boss-chain-links" d="M113 26 Q104 37 101 47 M27 45 Q38 43 44 53"/>' +
        '<circle class="nc-boss-ring" cx="26.5" cy="26.4" r="2.4"/>' +
        '<circle class="nc-boss-ring" cx="113.5" cy="26.4" r="2.4"/>' +
        '<circle class="nc-boss-ring" cx="26.5" cy="45" r="2.4"/>' +
        '<circle class="nc-boss-ring" cx="113.5" cy="45" r="2.4"/>' +
      '</g>' +
      '<g class="nc-boss-wedge nc-boss-wedge-loose" transform="rotate(-13 70 36)">' +
        '<polygon class="nc-boss-wedge-body" points="70,26 77,34.5 74,43.5 70,47.5 66,43.5 63,34.5"/>' +
        '<polygon class="nc-boss-wedge-core" points="70,31 73,35.5 70,40.5 67,35.5"/>' +
      '</g>';
  } else if (stage === 'shut') {
    // Heavy closed double doors bound by taut horizontal chain & central iron lock wedge
    chainsAndWedge =
      '<g class="nc-boss-chains">' +
        '<path class="nc-boss-chain-shadow" d="M24 35 H116"/>' +
        '<path class="nc-boss-chain-links" d="M24 35 H116"/>' +
        '<path class="nc-boss-chain-links-alt" d="M24 35 H116"/>' +
        '<circle class="nc-boss-ring" cx="26.5" cy="35" r="2.4"/>' +
        '<circle class="nc-boss-ring" cx="113.5" cy="35" r="2.4"/>' +
      '</g>' +
      '<g class="nc-boss-wedge">' +
        '<polygon class="nc-boss-wedge-body" points="70,26 77,35 70,44.5 63,35"/>' +
        '<polygon class="nc-boss-wedge-core" points="70,31 72.8,35 70,39 67.2,35"/>' +
      '</g>';
  }

  const abyssEyes = showPurpleEyes
    ? '<g class="nc-boss-eyes">' +
        '<ellipse class="nc-boss-eye-halo" cx="56.5" cy="32.8" rx="8.6" ry="3.6"/>' +
        '<ellipse class="nc-boss-eye-halo" cx="83.5" cy="32.8" rx="8.6" ry="3.6"/>' +
        '<polygon class="nc-boss-eye-shape" points="49.2,31.6 61.6,33.6 54.4,35.4"/>' +
        '<polygon class="nc-boss-eye-shape" points="90.8,31.6 78.4,33.6 85.6,35.4"/>' +
        '<circle class="nc-boss-eye-core" cx="56.4" cy="33.3" r="1.25"/>' +
        '<circle class="nc-boss-eye-core" cx="83.6" cy="33.3" r="1.25"/>' +
      '</g>'
    : '';

  const skullEyes = skullLit
    ? '<circle class="nc-boss-skull-glint" cx="65.2" cy="11.2" r="1.15"/>' +
      '<circle class="nc-boss-skull-glint" cx="74.8" cy="11.2" r="1.15"/>'
    : '';

  const archCracks = (stage === 'unsealing' || stage === 'open')
    ? '<path class="nc-boss-arch-crack" d="M16 14 L24 20 L21 26 M124 16 L116 22 L120 29"/>'
    : '';

  const adoptedSealedDoor = stage === 'sealed' || stage === 'shut' || stage === 'unsealing'
    ? `<image class="nc-boss-door-adopted" data-battle-effect="sealed-door" href="${adoptedBattleEffectByKey('sealedDoor').url}" x="24" y="21" width="92" height="47" preserveAspectRatio="xMidYMid slice"${stage === 'unsealing' ? ' opacity="0.62"' : ''}/>`
    : '';

  return `<svg class="nc-boss-door" data-door-stage="${stage}" viewBox="0 0 140 70" preserveAspectRatio="xMidYMid meet" aria-hidden="true">` +
    // Monolithic obsidian door arch frame
    '<path class="nc-boss-arch" d="M4 69 V16 L16 6 H51 L58 1.5 H82 L89 6 H124 L136 16 V69 H116 V21 H24 V69 Z"/>' +
    '<path class="nc-boss-arch-line" d="M9 68 V17.5 L18.5 9.5 H52.5 L59 5 H81 L87.5 9.5 H121.5 L131 17.5 V68"/>' +
    archCracks +
    doorLeaves +
    adoptedSealedDoor +
    abyssEyes +
    (showChains ? chainsAndWedge : '') +
    // Full unclipped skull crest mounted prominently in the pediment above the lintel
    '<g class="nc-boss-skull">' +
      '<path class="nc-boss-skull-body" fill-rule="evenodd" d="M70 2.6 C62.8 2.6 58.6 6.2 58.8 10.9 C58.9 13.3 60.3 14.9 62.2 15.8 L62.9 19.6 H65.6 V17.5 H67.6 V19.6 H72.4 V17.5 H74.4 V19.6 H77.1 L77.8 15.8 C79.7 14.9 81.1 13.3 81.2 10.9 C81.4 6.2 77.2 2.6 70 2.6 Z ' +
      'M62.6 9.8 L67.4 10.7 L66.4 13.1 L63.0 12.6 Z ' +
      'M77.4 9.8 L72.6 10.7 L73.6 13.1 L77.0 12.6 Z ' +
      'M70 12.5 L71.6 15.1 H68.4 Z"/>' +
      skullEyes +
    '</g>' +
  '</svg>';
}

function bossMiniDoorSvg(): string {
  return '<svg class="nc-tile-mark" data-mark="boss-door" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path class="nc-mark-body" fill-rule="evenodd" d="M4 21 V7 L8 3 H16 L20 7 V21 H16.4 V9 H7.6 V21 Z M9.2 10.6 H11.4 V20 H9.2 Z M12.6 10.6 H14.8 V20 H12.6 Z"/>' +
    '<circle class="nc-boss-mini-seal" cx="12" cy="6.2" r="1.45"/>' +
  '</svg>';
}

function tileXForBoard(board: Board, x: number): number {
  const clamp = board.areaId === 'BELL_TOWER_RUINS' || board.areaId === 'COLLAPSED_BARRACKS' ||
    board.areaId === 'INNER_OSSUARY' || board.areaId === 'EXECUTION_HALL' || isRegisteredDefinitionAreaId(board.areaId);
  return clamp ? Math.max(15, Math.min(85, x)) : x;
}

/**
 * Minimap: strictly static landmarks only (entrance, exit when revealed,
 * safe points when revealed, collected clues, and current location).
 * Never renders enemy positions or unvisited tile kinds.
 */
function renderDistrictMinimap(board: Board, byId: ReadonlyMap<string, BoardTile>, maxRow: number): string {
  const mx = (x: number) => 10 + (tileXForBoard(board, x) / 100) * 80;
  const my = (row: number) => maxRow > 0 ? 54 - (row / maxRow) * 46 : 31;

  const edges = board.tiles.flatMap(tile => tile.next.map(id => {
    const next = byId.get(id);
    if (!next) return '';
    return `<line class="nc-minimap-edge" x1="${mx(tile.x).toFixed(1)}" y1="${my(tile.row).toFixed(1)}" x2="${mx(next.x).toFixed(1)}" y2="${my(next.row).toFixed(1)}"/>`;
  })).join('');

  const staticDots = board.tiles.map(tile => {
    const cx = mx(tile.x).toFixed(1);
    const cy = my(tile.row).toFixed(1);
    if (tile.kind === 'ENTRY' || tile.kind === 'EXIT') {
      return `<rect class="nc-minimap-dot-gate" x="${(mx(tile.x) - 2.3).toFixed(1)}" y="${(my(tile.row) - 2.3).toFixed(1)}" width="4.6" height="4.6" rx="0.8"/>`;
    }
    if (tile.kind === 'REFUGE' || tile.kind === 'RECOVERY') {
      return `<circle class="nc-minimap-dot-safe" cx="${cx}" cy="${cy}" r="2.6"/>`;
    }
    if (tile.clueKnown) {
      const px = mx(tile.x);
      const py = my(tile.row);
      return `<polygon class="nc-minimap-dot-clue" points="${px.toFixed(1)},${(py - 2.8).toFixed(1)} ${(px + 2.8).toFixed(1)},${py.toFixed(1)} ${px.toFixed(1)},${(py + 2.8).toFixed(1)} ${(px - 2.8).toFixed(1)},${py.toFixed(1)}"/>`;
    }
    return '';
  }).join('');

  const currentTile = board.current ? byId.get(board.current) : undefined;
  const currentDot = currentTile
    ? `<circle class="nc-minimap-dot-current-ring" cx="${mx(currentTile.x).toFixed(1)}" cy="${my(currentTile.row).toFixed(1)}" r="4.6"/>` +
      `<circle class="nc-minimap-dot-current" cx="${mx(currentTile.x).toFixed(1)}" cy="${my(currentTile.row).toFixed(1)}" r="2.9"/>`
    : '';

  return `<button type="button" class="nc-district-minimap" data-minimap-open aria-haspopup="dialog" aria-label="全体図を開く">` +
    `<svg class="nc-district-minimap-svg" viewBox="0 0 100 62" aria-hidden="true">${edges}${staticDots}${currentDot}</svg>` +
    `<span class="nc-district-minimap-label">全体図</span>` +
  `</button>`;
}

type FullMapStaticKind = 'entry' | 'exit' | 'safe' | 'clue' | 'boss' | 'visited' | 'unknown';

interface FullMapTilePresentation {
  readonly staticKind: FullMapStaticKind;
  readonly label: string;
  readonly sub: string;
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
      sub: stageText,
      markHtml: bossMiniDoorSvg(),
      ariaLabel: `${bossName}、封印の扉、${stageText}${currentSuffix}`,
    };
  }
  if (tile.kind === 'UNKNOWN' || (!tile.explored && tile.kind !== 'ENTRY')) {
    const lockText = tile.locked ? '・施錠中' : '';
    return {
      staticKind: 'unknown',
      label: '?',
      sub: '',
      markHtml: '',
      ariaLabel: `未踏の区画${lockText}${currentSuffix}`,
    };
  }
  if (tile.kind === 'ENTRY') {
    return {
      staticKind: 'entry',
      label: tile.label,
      sub: '入口',
      markHtml: tileMarkSvg('ENTRY'),
      ariaLabel: `${tile.label}、入口${currentSuffix}`,
    };
  }
  if (tile.kind === 'EXIT') {
    return {
      staticKind: 'exit',
      label: tile.label,
      sub: '帰還',
      markHtml: tileMarkSvg('EXIT'),
      ariaLabel: `${tile.label}、帰還${currentSuffix}`,
    };
  }
  if (tile.kind === 'REFUGE' || tile.kind === 'RECOVERY') {
    const sub = tile.kind === 'REFUGE' ? '安全点' : '回復';
    return {
      staticKind: 'safe',
      label: tile.label,
      sub,
      markHtml: tileMarkSvg('REFUGE'),
      ariaLabel: `${tile.label}、${sub}${currentSuffix}`,
    };
  }
  if (tile.clueKnown) {
    return {
      staticKind: 'clue',
      label: tile.label,
      sub: '手掛かり',
      markHtml: tileMarkSvg('RECORD'),
      ariaLabel: `${tile.label}、発見済みの手掛かり${currentSuffix}`,
    };
  }
  return {
    staticKind: 'visited',
    label: tile.label,
    sub: '',
    markHtml: tileMarkSvg('QUIET'),
    ariaLabel: `${tile.label}、踏破済み${currentSuffix}`,
  };
}

function hasDenseCompactRow(tiles: readonly BoardTile[]): boolean {
  const counts = new Map<number, number>();
  for (const tile of tiles) {
    if (!tile.compact) continue;
    const count = (counts.get(tile.row) ?? 0) + 1;
    if (count > 4) return true;
    counts.set(tile.row, count);
  }
  return false;
}

export function openingDistrictFullMap(
  board: Board,
  paused: boolean,
  selectedId?: string,
): string {
  const byId = new Map(board.tiles.map(tile => [tile.id, tile]));
  const current = board.current ? byId.get(board.current) : undefined;
  const selected = selectedId && selectedId !== current?.id ? byId.get(selectedId) : undefined;
  const plan = selected ? planDistrictAutoWalk(board, selected.id, byId) : undefined;
  const maxRow = Math.max(...board.tiles.map(tile => tile.row));
  const denseBranches = hasDenseCompactRow(board.tiles);
  const tallBoard = maxRow >= 8;
  const padY = tallBoard ? 6 : 8;
  const fx = (x: number) => Math.max(10, Math.min(90, tileXForBoard(board, x)));
  const fy = (row: number) => maxRow > 0 ? (100 - padY) - (row / maxRow) * (100 - padY * 2) : 50;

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
    return `<line data-fullmap-edge="${edgeState}" x1="${fx(tile.x).toFixed(2)}" y1="${fy(tile.row).toFixed(2)}" x2="${fx(next.x).toFixed(2)}" y2="${fy(next.row).toFixed(2)}"/>`;
  })).join('');

  const nodes = board.tiles.map(tile => {
    const info = fullMapTilePresentation(board, tile, paused);
    const isCurrent = tile.status === 'current';
    const isSelected = selected?.id === tile.id;
    const isStopPoint = Boolean(plan && !plan.canAutoWalk && plan.stopBeforeId === tile.id);
    const onRoute = routeSet.has(tile.id);
    const visited = isVisitedBoardTile(tile);
    const nodeRouteState = !onRoute ? '' : plan?.canAutoWalk ? 'route' : (route.indexOf(tile.id) <= stopIndex ? 'visited-prefix' : 'blocked');
    const narrowRow = !tile.compact && board.tiles.some(other =>
      other.id !== tile.id && other.row === tile.row && Math.abs(fx(other.x) - fx(tile.x)) < 26);

    const inner = info.staticKind === 'unknown'
      ? `${isCurrent ? '<span class="nc-fullmap-current-dot" aria-hidden="true"></span>' : ''}<span class="nc-fullmap-question" aria-hidden="true">?</span>`
      : `${isCurrent ? '<span class="nc-fullmap-current-dot" aria-hidden="true"></span>' : ''}` +
        `<span class="nc-fullmap-node-head">${info.markHtml}<strong>${esc(info.label)}</strong></span>` +
        `${info.sub && !tallBoard ? `<small>${esc(info.sub)}</small>` : ''}`;

    return `<button type="button" class="nc-fullmap-node" data-fullmap-tile="${esc(tile.id)}" data-fullmap-static="${info.staticKind}"` +
      ` data-fullmap-visited="${visited}"${isCurrent ? ' data-fullmap-current="true"' : ''}` +
      `${isSelected ? ' data-fullmap-selected="true" aria-pressed="true"' : ' aria-pressed="false"'}` +
      `${isStopPoint ? ' data-fullmap-stop-point="true"' : ''}` +
      `${nodeRouteState ? ` data-fullmap-route="${nodeRouteState}"` : ''}` +
      `${tile.locked ? ' data-fullmap-locked="true"' : ''}` +
      `${tile.compact ? ' data-fullmap-compact="true"' : ''}${narrowRow ? ' data-fullmap-narrow="true"' : ''}` +
      ` style="--fm-x:${fx(tile.x)}%;--fm-y:${fy(tile.row)}%" aria-label="${esc(info.ariaLabel)}">` +
      `${inner}${isStopPoint ? '<span class="nc-fullmap-stop-badge" aria-hidden="true">ここで停止</span>' : ''}</button>`;
  }).join('');

  const distancePlaque = selected && plan
    ? `<span class="nc-fullmap-distance" data-fullmap-distance role="status" style="--fm-x:${fx(selected.x)}%;--fm-y:${fy(selected.row)}%">${plan.steps > 0 ? `あと${plan.steps}マス` : '進める経路なし'}</span>`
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
      <div class="nc-fullmap-canvas"${route.length ? ' data-fullmap-has-route="true"' : ''}${denseBranches ? ' data-fullmap-dense="true"' : ''}${tallBoard ? ' data-fullmap-tall="true"' : ''}>
        <svg class="nc-fullmap-paths" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${edges}</svg>
        ${nodes}
        ${distancePlaque}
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
  const showsCard = Boolean(selected && (enterable || isBossTile(selected, board) && current?.next.some(id => id === selected.id)));
  const route = selected && !showsCard ? previewDistrictRoute(board, selected.id, byId, false) : [];
  const routeTiles = new Set(route);
  let card = '';

  const stepCard = (tile: BoardTile, kind: BoardTile['kind'], name: string, hint: string) =>
    `<section class="nc-district-step" id="nc-district-step" aria-labelledby="nc-district-step-title">
      ${tileMarkSvg(kind, { requestKind: tile.requestKind, pickupItem: tile.pickupItem, sidePathOpen: tile.status === 'open' || tile.status === 'current' || tile.explored })}
      <div><h3 id="nc-district-step-title">${esc(name)}</h3><p>${esc(hint)}</p></div>
      <div class="nc-district-step-actions">
        ${enterable ? `<button type="button" data-district-confirm="board-${esc(tile.id)}" aria-describedby="nc-district-step-title">進む</button>` : ''}
        <button type="button" data-district-cancel aria-describedby="nc-district-step-title">やめる</button>
      </div>
    </section>`;

  const maxRow = Math.max(...board.tiles.map(tile => tile.row));
  const bossRows = new Set(board.tiles.filter(tile => isBossTile(tile, board)).map(tile => tile.row));

  // Compute vertical row positions with guaranteed clearance above and below the larger boss tile.
  const normalH = 44;
  const bossH = 66;
  const rowGap = maxRow <= 3 ? 20 : maxRow <= 5 ? 9 : maxRow === 6 ? 7 : 5;
  const padTop = bossRows.has(maxRow) ? 14 : 10;
  const padBottom = 10;
  const rowY = new Map<number, number>();
  let cursor = padTop;
  for (let row = maxRow; row >= 0; row--) {
    const h = bossRows.has(row) ? bossH : normalH;
    rowY.set(row, cursor + h / 2);
    cursor += h + (row > 0 ? rowGap : 0);
  }
  const gridHeight = Math.round(cursor + padBottom);
  const y = (row: number) => rowY.get(row) ?? padTop + normalH / 2;

  const isSluice = board.areaId === 'OLD_SLUICE';
  const isGuardhouse = board.areaId === 'OLD_TOWN_GUARDHOUSE';
  const isBellTower = board.areaId === 'BELL_TOWER_RUINS';
  const isBarracks = board.areaId === 'COLLAPSED_BARRACKS';
  const isOssuary = board.areaId === 'INNER_OSSUARY';
  const isExecutionHall = board.areaId === 'EXECUTION_HALL';
  const defAreaEntry = getRegisteredRegionArea(board.areaId);
  const tileX = (x: number) => (isBellTower || isBarracks || isOssuary || isExecutionHall || Boolean(defAreaEntry)) ? Math.max(15, Math.min(85, x)) : x;
  const remainingClues = Math.max(0, board.requiredClues - board.clues.length);
  const denseBranches = hasDenseCompactRow(board.tiles);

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
    return `<line data-path="${tone}"${highlighted ? ' data-preview-edge' : ''}${walkEdge} x1="${tileX(tile.x)}" y1="${y(tile.row)}" x2="${tileX(next.x)}" y2="${y(next.row)}"></line>`;
  })).join('');

  const tiles = board.tiles.map(tile => {
    const open = tile.status === 'open';
    const tag = open || !paused ? 'button' : 'div';
    const unknown = tile.kind === 'UNKNOWN';
    const boss = isBossTile(tile, board);
    const special = tile.request ? 'request' : boss ? 'boss' : '';
    const pulse = unknown && (special === 'request' && board.path.length === 1 || special === 'boss' && Boolean(board.clue) && board.unlocked);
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
        card = stepCard(tile, 'BATTLE', board.stepPreview?.enemyName ?? bossName,
          [flavor, kind, sealAria].filter(Boolean).join(' · '));
      }
      const accessible = tag === 'button' ? ` aria-label="${esc(bossAriaLabel)}"` : ` role="group" aria-label="${esc(bossAriaLabel)}"`;
      const frontMistHtml = stage === 'cleared'
        ? ''
        : `<span class="nc-boss-mist-front-wrap" aria-hidden="true"><img class="nc-boss-mist nc-boss-mist-front" src="${MIST_CLOUD_SRC}" alt="" aria-hidden="true"></span>`;

      return `<${tag} class="nc-district-tile" data-district-tile="${tile.id}" data-state="${tile.status}" data-event-kind="${tile.kind}"` +
        ` style="--tile-x:${tileX(tile.x)}%;--tile-y:${y(tile.row)}px" data-explored="${tile.explored}"` +
        `${tile.locked ? ' data-district-locked="true"' : ''} data-district-special="boss" data-seal-stage="${stage}"` +
        `${pulse ? ' data-discovery-pulse' : ''}${tile.status === 'current' ? ' aria-current="location"' : ''}${previewMark}${walkMark}${action}${accessible}>` +
        `<img class="nc-boss-mist nc-boss-mist-back" src="${MIST_CLOUD_SRC}" alt="" aria-hidden="true">` +
        `<span class="nc-boss-frame" aria-hidden="true">${bossDoorSvg(stage)}</span>` +
        `${tile.status === 'current' ? heroMarkerSvg() : ''}` +
        `${frontMistHtml}` +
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
    const visibleHint = denseBranches && tile.compact ? kind : hint;
    const narrowRow = !tile.compact && board.tiles.some(other =>
      other.id !== tile.id && other.row === tile.row && Math.abs(tileX(other.x) - tileX(tile.x)) < 28);
    const lockNote = tile.locked ? '・施錠中（裏口の鍵が必要）' : '';
    const unknownLabel = (tile.explored ? '再調査の区画' : '未開拓の区画') +
      (special === 'request' ? '・依頼' : '') +
      lockNote +
      `、${tile.row + 1}段目の左から${board.tiles.filter(other => other.row === tile.row && other.x < tile.x).length + 1}番`;
    const label = unknown ? unknownLabel : `${tile.label}、${pickup ? 'アイテム・' : ''}${hint}${lockNote}`;
    if (selectedTile && showsCard) {
      const preview = board.stepPreview;
      const stepKind = preview?.kind ?? tile.kind;
      const fallback = unknown ? eventLabel[stepKind] : hint;
      let detail = preview?.hint ?? fallback;
      if (preview?.enemyName) {
        const guide = preview.elite ? '強敵' : preview.requiredBattle ? '通過に必要な戦闘' : fallback;
        detail = `${preview.enemyName} · ${guide}`;
      } else if (stepKind === 'RECOVERY') {
        const maxHp = party?.[0]?.maxHp;
        const cap = maxHp === undefined ? undefined : Math.floor(maxHp / NecromanceSupplyRules.snapshot().medicineHealDivisor);
        detail = cap === undefined ? '主人公のHPを回復' : `主人公のHPを最大${cap}回復`;
      } else if (stepKind === 'REFUGE') {
        detail = '安全点に到達し、帰還先として登録する';
      } else if (stepKind === 'SUPPLIES' && preview?.supply) {
        detail = `${itemLabel[preview.supply.item]}を${preview.supply.quantity}個回収`;
      } else if (preview?.uncollectedClue && (stepKind === 'RECORD' || !preview.hint)) {
        detail = '手掛かりが眠っている気配';
      }
      card = stepCard(tile, stepKind, tile.label, detail);
    }
    const accessible = tag === 'button' ? ` aria-label="${esc(label)}"` : unknown ? ` role="img" aria-label="${esc(label)}"` : '';
    const crackVariant = sidePathOpen ? 1 : crackPatternForTile(tile.id);
    const eliteMistHtml = requestKind === 'ELITE'
      ? `<span class="nc-elite-mist-wrap" aria-hidden="true"><img class="nc-elite-mist" src="${MIST_CLOUD_SRC}" alt="" aria-hidden="true"></span>`
      : '';
    const markSvg = tileMarkSvg(tile.kind, { requestKind, pickupItem: tile.pickupItem, sidePathOpen });

    const innerHtml = unknown
      ? `${crackVariant ? tileCrackSvg(crackVariant) : ''}<span class="nc-district-question" aria-hidden="true">?</span>`
      : `${eliteMistHtml}` +
        `${crackVariant ? tileCrackSvg(crackVariant) : ''}` +
        `${tile.status === 'current' ? heroMarkerSvg() : ''}` +
        `${tile.clueKnown ? cluePlaqueBadgeSvg() : ''}` +
        `<span class="nc-tile-head">${markSvg}<strong>${esc(tile.label)}</strong></span>` +
        `<small>${esc(visibleHint)}</small>`;

    return `<${tag} class="nc-district-tile" data-district-tile="${tile.id}" data-state="${tile.status}" data-event-kind="${tile.kind}"` +
      ` style="--tile-x:${tileX(tile.x)}%;--tile-y:${y(tile.row)}px" data-explored="${tile.explored}"` +
      `${tile.locked ? ' data-district-locked="true"' : ''}${special ? ` data-district-special="${special}"` : ''}` +
      `${requestKind ? ` data-request-kind="${requestKind.toLowerCase()}"` : ''}` +
      `${sidePathOpen ? ' data-sidepath-open="true"' : ''}` +
      `${crackVariant ? ` data-obsidian-crack="${crackVariant}"` : ''}` +
      `${narrowRow ? ' data-narrow-row' : ''}` +
      `${pulse ? ' data-discovery-pulse' : ''}${tile.request ? ' data-district-request' : ''}` +
      `${tile.compact ? ' data-district-compact' : ''}${tile.status === 'current' ? ' aria-current="location"' : ''}` +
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
  const minimapHtml = renderDistrictMinimap(board, byId, maxRow);

  return `<section class="nc-district" data-district-area="${esc(board.areaId)}" aria-label="${esc(board.areaLabel)}の区画タイル">
    <div class="nc-district-cover">${scenery}<div><small>深度1 · 第${board.sortie}回の探索</small>
      <h2>${esc(board.areaLabel)}</h2><p>現在地 <strong data-exploration-location>${esc(current ? current.label : '縁辺の拠点')}</strong></p></div></div>
    <div class="nc-district-status"><strong data-district-clues>${status}</strong><span role="status">${esc(message)}</span></div>
    ${autoWalkBarHtml}
    <div class="nc-district-grid" data-district-interactive="${!paused && !walking}"${route.length ? ' data-route-preview' : ''}${walking ? ' data-autowalk-active="true"' : ''}${denseBranches ? ' data-district-dense' : ''} style="--grid-height:${gridHeight}px">
      <svg class="nc-district-paths" viewBox="0 0 100 ${gridHeight}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>${tiles}
      ${minimapHtml}
      ${selected && !showsCard ? `<span class="nc-district-distance" role="status"
        style="--preview-offset:${isBossTile(selected, board) ? 36 : 25}px;--preview-x:${tileX(selected.x)}%;--preview-y:${y(selected.row)}px">${route.length ? `あと${route.length - 1}マス` : '進める経路なし'}</span>` : ''}
      ${card}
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
