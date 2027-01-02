import { hasUndeadAwakening } from '@necromance/cardinal-engine';
import { awakeningCost, awakeningOffer, undeadProfile } from '@necromance/core-runtime';
import { undeadCapacity, undeadGrowthRules } from '@necromance/cardinal-engine';
import { undeadCatchUpLevel } from '@necromance/core-runtime';
import {
  necromanceDeploymentLimit,
  necromanceEffectiveLevelCap,
  necromanceEquipmentUpgrade,
  isNecromanceShopSlotUnlocked,
  necromanceShopPreview,
  projectNecromanceWorld,
  resolveNecromanceUpgradeAreaId,
  actorStats,
  actorStats18,
  jobCurrentBps,
  jobStars,
  necromanceJobs,
  necromanceJobStatLabels,
} from '@necromance/core-runtime';
import type { NecromanceJobId } from '@necromance/core-runtime';
import {
  getRegisteredRegions, isDefinitionAreaEnabledForVersion,
  hasNecromanceBossBreak, NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
  hasNecromanceRtrQuestsFull, NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,
  hasNecromanceRtrQuests, NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION,
  hasNecromanceRustedTriumphalRoadAreas0204, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  hasNecromanceRustedTriumphalRoadArea01Tuning, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  hasNecromanceRustedTriumphalRoadStage1, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  hasNecromanceBattleRedesignStage2, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  hasNecromanceBattleRedesignStage1,
  NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION,
  hasNecromanceEquipmentStage2,
  NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  hasNecromanceEquipmentStage1,
  NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  hasNecromanceRegionG,
  NECROMANCE_EQUIPMENT_REGION_G_VERSION,
  hasNecromanceRegionEf,
  NECROMANCE_EQUIPMENT_REGION_EF_VERSION,
  hasNecromanceGuardianGate,
  NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION,
  hasNecromanceOpeningBalance,
  NECROMANCE_EQUIPMENT_BALANCED_VERSION,
  hasNecromanceOpeningGrowth,
  NECROMANCE_EQUIPMENT_GROWTH_VERSION,
  NECROMANCE_EQUIPMENT_ARCHETYPES,
  necromanceEquipmentTuning,
  necromanceEquipmentInventoryLimit,
  isNecromanceEquipmentAutoDismantleProtected,
  CardinalProgressionRules,
  NECROMANCE_EQUIPMENT_CYCLE_VERSION,
  NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION,
  NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION,
  NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION,
  hasNecromanceMonsterVarietyVersion,
  hasNecromanceBellTowerVersion,
  hasNecromanceGuardhouseVersion,
  isNecromanceSupplyContactVersion,
  NECROMANCE_EQUIPMENT_SLOTS,
  NECROMANCE_STAT_KEYS_18,
  NecromanceEquipmentRules as Equipment,
  NecromanceRules,
  NecromanceExecutionRules,
  canUpgradeNecromanceCampaign,
  hasNecromanceEquipmentSystem,
  regionEditionForVersion,
  openingEncounterDefinitionForLegacy,
  resolveNecromanceEncounterDefinition,
} from '@necromance/cardinal-engine';
import type {
  NecromanceEquipmentArchetype,
  NecromanceEquipmentSlot,
  NecromanceEquipmentItem,
  NecromanceStatKey18,
  NecromanceStats18,
  NecromancePolicy,
  NecromanceLinkAllocation,
} from '@necromance/cardinal-engine';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { unavailable, diagnostic, individualNumber } from './OpeningChoices.js';
import { openingHeroPortrait } from './OpeningScenery.js';
import { selectField, selectedValue, policyNames, abilityName, effectNames } from './TacticalBattle.js';
import { rosterStateLabel } from './components/RosterBinderComponent.js';
import { s2Header, s2HeroArtImg, s2Icon, s2LevelText, s2Meter, s2SectionHead, s2UndeadArt } from './Stage2UiKit.js';
import { atDepartureHub } from './OpeningChoices.js';
import { equipmentDisplayName, equipmentIconImg } from './EquipmentIconCatalog.js';
import {
  EQUIPMENT_PASSIVE_INACTIVE_NOTE,
  EQUIPMENT_PASSIVE_NAMES,
  EQUIPMENT_RARITY_LABELS,
  EQUIPMENT_RARITY_RANK,
  EQUIPMENT_SLOT_LABELS,
  EQUIPMENT_STAT_LABELS,
  areEquipmentPassivesActive,
  collectActivePassives,
  displayEquipmentItemStats,
  equipmentGrowthLabel,
  equipmentNameWithType,
  equipmentSlotPriorityStats,
  equipmentUnlockBossLabel,
  formatEquipmentPassive,
  formatEquipmentStatAmount,
  formatEquipmentStatDelta,
  isPassiveActiveInOtherSlot,
  sortEquipmentSlotItems,
  visibleEquipmentStatKeys,
  visibleEquipmentStatList,
} from './EquipmentPresentation.js';

type Button = (id: string, label: string, operation: Operation, reason?: string) => string;
type Values = Record<string, string>;
export type ForgeOperation = Extract<Operation, { kind: 'UPGRADE_ITEM' | 'DISMANTLE_ITEM' }>;
export type GearMode = 'equip' | 'forge' | 'shop';
export type GearView = 'overview' | 'inventory' | 'compare' | 'enhance' | 'enhance-result';

export interface GearUpgradeReport {
  readonly before: NecromanceSave;
  readonly after: NecromanceSave;
  readonly itemId: string;
  readonly rebuilt: boolean;
}

const amount = (key: NecromanceStatKey18, n: number) => formatEquipmentStatAmount(key, n);

function primaryStatForItem(
  item: NecromanceEquipmentItem,
  rulesetVersion?: string,
): { key: NecromanceStatKey18; label: string; value: number } {
  const stats = displayEquipmentItemStats(item, rulesetVersion);
  const priority = equipmentSlotPriorityStats(item.slot, rulesetVersion);
  const key = priority.find(k => stats[k] !== 0) ?? priority[0] ?? 'patk';
  return { key, label: EQUIPMENT_STAT_LABELS[key], value: stats[key] };
}

function statTable(current: NecromanceStats18, candidate: NecromanceStats18, labels = ['現在', '比較先'], rulesetVersion?: string) {
  return `<table class="nc-prep-table"><thead><tr><th>能力</th><th>${esc(labels[0])}</th><th>${esc(labels[1])}</th></tr></thead><tbody>${visibleEquipmentStatKeys(rulesetVersion).map(key =>
    `<tr><th scope="row">${EQUIPMENT_STAT_LABELS[key]}</th><td>${amount(key, current[key])}</td><td>${amount(key, candidate[key])}${candidate[key] !== current[key] ? ' (' + formatEquipmentStatDelta(key, candidate[key] - current[key]) + ')' : ''}</td></tr>`,
  ).join('')}</tbody></table>`;
}

function statDeltaRows(
  current: NecromanceStats18,
  candidate: NecromanceStats18,
  slot: NecromanceEquipmentSlot,
  rulesetVersion?: string,
  includeUnchangedPriority = false,
): { key: NecromanceStatKey18; label: string; before: number; after: number; delta: number }[] {
  const priority = equipmentSlotPriorityStats(slot, rulesetVersion);
  const ordered = [...new Set([...priority, ...visibleEquipmentStatKeys(rulesetVersion)])];
  const changed = ordered.filter(key => current[key] !== candidate[key]);
  const keys = includeUnchangedPriority
    ? [...new Set([...changed, ...priority.filter(k => current[k] !== 0 || candidate[k] !== 0).slice(0, 3)])]
    : changed;
  return keys.map(key => ({
    key,
    label: EQUIPMENT_STAT_LABELS[key],
    before: current[key],
    after: candidate[key],
    delta: candidate[key] - current[key],
  }));
}

function statDeltaTable(
  current: NecromanceStats18,
  candidate: NecromanceStats18,
  slot: NecromanceEquipmentSlot,
  labels: [string, string],
  limit?: number,
  rulesetVersion?: string,
  includeUnchangedPriority = false,
) {
  const rows = statDeltaRows(current, candidate, slot, rulesetVersion, includeUnchangedPriority);
  const shown = limit ? rows.slice(0, limit) : rows;
  if (!shown.length) {
    return '<p class="nc-s3-muted-note">能力値に変化はありません。</p>';
  }
  return `<table class="nc-s3-delta-table nc-gear-deltas" aria-label="主な能力差">
    <thead><tr><th scope="col">能力</th><th scope="col">${esc(labels[0])}</th><th scope="col" aria-hidden="true"></th><th scope="col">${esc(labels[1])}</th><th scope="col">差</th></tr></thead>
    <tbody>${shown.map(row => {
      const cls = row.delta > 0 ? 'is-pos' : row.delta < 0 ? 'is-neg' : 'is-eq';
      return `<tr data-gear-stat="${row.key}">
        <th scope="row">${esc(row.label)}</th>
        <td class="is-before">${amount(row.key, row.before)}</td>
        <td class="is-arrow" aria-hidden="true">→</td>
        <td class="is-after ${cls}">${amount(row.key, row.after)}</td>
        <td class="is-diff ${cls}" data-gear-delta="${row.delta}">${formatEquipmentStatDelta(row.key, row.delta)}</td>
      </tr>`;
    }).join('')}</tbody>
  </table>`;
}

function renderUpgradeDiffLines(
  beforeStats: NecromanceStats18,
  afterStats: NecromanceStats18,
  slot: NecromanceEquipmentSlot,
  rulesetVersion?: string,
  limit = 4,
): string {
  const rows = statDeltaRows(beforeStats, afterStats, slot, rulesetVersion);
  const shown = rows.slice(0, limit);
  if (!shown.length) {
    return '<p class="nc-s3-muted-note">能力値に変化はありません。</p>';
  }
  return `<div class="nc-s3-diff-lines">${shown.map(row => {
    const cls = row.delta > 0 ? 'is-pos' : row.delta < 0 ? 'is-neg' : 'is-eq';
    return `<div class="nc-s3-diff-line" data-gear-stat="${row.key}">
      <span class="nc-s3-diff-label">${esc(row.label)}</span>
      <span class="nc-s3-diff-values">
        <strong>${amount(row.key, row.before)}</strong>
        <span class="nc-s3-diff-arrow" aria-hidden="true">→</span>
        <strong class="${cls}">${amount(row.key, row.after)}</strong>
        <span class="nc-s3-diff-delta ${cls}" data-gear-delta="${row.delta}">(${formatEquipmentStatDelta(row.key, row.delta)})</span>
      </span>
    </div>`;
  }).join('')}</div>`;
}

function renderPassiveRow(
  item: NecromanceEquipmentItem,
  save: NecromanceSave,
  duplicate = false,
): string {
  if (!item.signaturePassive) return '';
  const active = areEquipmentPassivesActive(save.rules.rulesetVersion);
  return `<div class="nc-s3-passive-row${active ? '' : ' is-inactive'}" data-gear-passive="${item.signaturePassive}" data-gear-passive-active="${active}">
    <span class="nc-s3-passive-tag">固有特性</span>
    <strong>${esc(active ? formatEquipmentPassive(item.signaturePassive, save.rules.rulesetVersion) : EQUIPMENT_PASSIVE_NAMES[item.signaturePassive])}</strong>
    ${!active ? `<small class="nc-s3-passive-note">（${EQUIPMENT_PASSIVE_INACTIVE_NOTE}）</small>` : ''}
    ${duplicate ? '<small class="nc-s3-passive-dup">すでに発動中（重複しない）</small>' : ''}
  </div>`;
}

// 役割差は現行パラメータ（能力値の増減）からだけ導く。武器種（槍・斧など）は現行に無いため謳わない。
const EQUIPMENT_ROLE_IMPLICATIONS: Partial<Record<NecromanceStatKey18, { up: string; down: string }>> = {
  patk: { up: '本人の物理攻撃が上がり、通常攻撃と勇者技の火力が伸びる', down: '本人の物理攻撃が下がり、火力は落ちる' },
  matk: { up: '術式攻撃が上がり、術式攻撃をもとにする技の火力が伸びる', down: '術式攻撃が下がり、術式攻撃をもとにする技の火力は落ちる' },
  agi: { up: '素早さが上がり、敵の大技より先に動ける場面が増える', down: '素早さが下がり、行動順が遅くなることがある' },
  critRateBps: { up: '会心が出やすくなり、大技のブレイクを削る一手が安定する', down: '会心が出にくくなる' },
  critMultBps: { up: '会心時の一撃が重くなり、ブレイク向きになる', down: '会心時の一撃は軽くなる' },
  maxHp: { up: 'HP上限が上がり、受け切れる場面が増える', down: 'HP上限が下がる' },
  pdef: { up: '物理防御が上がり、護りの効きも伸びる', down: '物理防御が下がる' },
  mdef: { up: '術式防御が上がる', down: '術式防御が下がる' },
  maxSp: { up: 'SP上限が上がり、技を使える回数が増える', down: 'SP上限が下がる' },
  spRegen: { up: 'SP再生が上がり、技の回転が良くなる', down: 'SP再生が下がる' },
  linkHpBps: { up: '死霊のHP連結が上がり、死霊が倒れにくくなる', down: '死霊のHP連結が下がる' },
  linkAtkBps: { up: '死霊の攻撃連結が上がり、死霊の火力が伸びる', down: '死霊の攻撃連結が下がる' },
  linkDefBps: { up: '死霊の防御連結が上がり、死霊が受け切れる場面が増える', down: '死霊の防御連結が下がる' },
  poise: { up: '強靭が上がる', down: '強靭が下がる' },
  dex: { up: '技量が上がり、楔など器用さをもとにする技の効きが伸びる', down: '技量が下がり、器用さをもとにする技の効きは落ちる' },
};

export function equipmentRoleLines(
  current: NecromanceStats18,
  candidate: NecromanceStats18,
): string[] {
  const rows = (Object.keys(EQUIPMENT_ROLE_IMPLICATIONS) as NecromanceStatKey18[])
    .map(key => ({ key, delta: candidate[key] - current[key] }))
    .filter(row => row.delta !== 0)
    .sort((a, b) => {
      const rank = (key: NecromanceStatKey18) => {
        const base = Math.max(1, Math.abs(current[key]), Math.abs(candidate[key]));
        return Math.abs(candidate[key] - current[key]) / base;
      };
      return rank(b.key) - rank(a.key);
    });
  const ups = rows.filter(row => row.delta > 0).slice(0, 2);
  const downs = rows.filter(row => row.delta < 0).slice(0, 1);
  return [...ups, ...downs].map(row =>
    EQUIPMENT_ROLE_IMPLICATIONS[row.key]![row.delta > 0 ? 'up' : 'down']);
}

function rarityBadge(rarity: NecromanceEquipmentItem['rarity']): string {
  return `<span class="nc-s3-rarity-badge nc-rarity-badge" data-rarity="${rarity}">${EQUIPMENT_RARITY_LABELS[rarity]}</span>`;
}

const forgeResource = (col: number, remnants: number) => `${col.toLocaleString('ja-JP')} Col / 研究残滓 ${remnants}`;
const forgeWallet = ({ col, researchRemnants }: NecromanceSave['inventory']['wallet']) => forgeResource(col, researchRemnants);
const isShopRebuild = (item: NecromanceEquipmentItem, next?: NecromanceEquipmentItem) =>
  item.equipmentClass === 'WORN' && next?.equipmentClass === 'SHOP';

const forgeTarget = (item: NecromanceEquipmentItem, next?: NecromanceEquipmentItem) =>
  `<p class="nc-forge-target"><strong>${esc(equipmentNameWithType(item))}</strong> +${item.plusLevel}${next ? ` → ${isShopRebuild(item, next) ? esc(equipmentNameWithType(next)) + ' ' : ''}+${next.plusLevel}` : ''}
    <small>${EQUIPMENT_SLOT_LABELS[item.slot]} · <span class="nc-rarity-text" data-rarity="${item.rarity}">${EQUIPMENT_RARITY_LABELS[item.rarity]}</span></small></p>`;

export function forgeConfirmation(save: NecromanceSave, operation: ForgeOperation) {
  const item = save.inventory.equipment?.items.find(candidate => candidate.id === operation.itemId);
  if (!item) return undefined;
  const reason = unavailable(save, operation);
  const wallet = forgeWallet(save.inventory.wallet);
  const upgrade = operation.kind === 'UPGRADE_ITEM';
  let contentHtml: string;
  let rebuild = false;
  const isUnique = item.rarity === 'FLOOR_UNIQUE';
  if (upgrade) {
    let result: ReturnType<typeof necromanceEquipmentUpgrade> | undefined;
    try { result = necromanceEquipmentUpgrade(save, item); }
    catch (error) { if (diagnostic(error) !== 'EQUIPMENT_MAX_PLUS') throw error; }
    const cost = result?.cost, next = result?.upgraded;
    rebuild = isShopRebuild(item, next);
    contentHtml = forgeTarget(item, next) + (cost && next ? `
      <dl><div><dt>必要な費用</dt><dd data-forge-cost>${forgeResource(cost.col, cost.remnants)}</dd></div>
        <div><dt>現在の所持</dt><dd data-forge-balance>${wallet}</dd></div></dl>
      ${statDeltaTable(displayEquipmentItemStats(item, save.rules.rulesetVersion), displayEquipmentItemStats(next, save.rules.rulesetVersion), item.slot, ['現在', rebuild ? '作り直し後' : '強化後'], undefined, save.rules.rulesetVersion)}
      <details><summary>武具の18能力を比べる</summary>${statTable(displayEquipmentItemStats(item, save.rules.rulesetVersion), displayEquipmentItemStats(next, save.rules.rulesetVersion), undefined, save.rules.rulesetVersion)}</details>` : '');
  } else {
    const gain = Equipment.dismantleValue(item);
    const lossWarning = isUnique
      ? `<p class="nc-forge-unique-warn" data-unique-dismantle-warn>警告：これは「${EQUIPMENT_RARITY_LABELS.FLOOR_UNIQUE}」レア度の希少な武具です。分解すると完全に失われ、元に戻せません。本当に「${EQUIPMENT_RARITY_LABELS.FLOOR_UNIQUE}」武具を分解しますか？</p>`
      : EQUIPMENT_RARITY_RANK[item.rarity] >= EQUIPMENT_RARITY_RANK.RARE || item.plusLevel > 0
        ? '<p class="nc-forge-unique-warn">この武具と強化段階を失います。分解は取り消せません。</p>' : '';
    contentHtml = forgeTarget(item) + lossWarning +
      `<p>分解すると、この武具は所持品からなくなります。</p>
      <dl><div><dt>レア度</dt><dd>${rarityBadge(item.rarity)}</dd></div>
        <div><dt>受け取る資源</dt><dd data-forge-gain>${forgeResource(gain.col, gain.remnants)}</dd></div>
        <div><dt>現在の所持</dt><dd data-forge-balance>${wallet}</dd></div></dl>`;
  }
  return {
    title: rebuild ? '店売りの武具へ作り直す' : upgrade ? '武具を強化' : isUnique ? 'ユニーク武具を分解' : '武具を分解',
    contentHtml: `<div class="nc-forge-sheet">${contentHtml}</div>`,
    footerHtml: `<div class="nc-forge-confirm">${reason ? `<p id="nc-forge-blocked">${esc(reason)}</p>` : ''}
      <button type="button" data-forge-commit="${operation.kind}" ${reason ? 'disabled aria-describedby="nc-forge-blocked"' : ''}>
        ${rebuild ? '作り直す' : upgrade ? '強化する' : isUnique ? 'ユニーク武具を分解する' : '分解する'}</button>
      <p role="status" data-sheet-busy hidden>保存しています…</p></div>`,
  };
}

export function forgeResult(before: NecromanceSave, after: NecromanceSave, operation: ForgeOperation) {
  const eq = after.inventory.equipment!;
  const item = before.inventory.equipment!.items.find(candidate => candidate.id === operation.itemId)!;
  const updated = eq.items.find(candidate => candidate.id === item.id);
  const previous = before.inventory.wallet, now = after.inventory.wallet;
  const change = forgeResource(Math.abs(now.col - previous.col), Math.abs(now.researchRemnants - previous.researchRemnants));
  const rebuilt = isShopRebuild(item, updated);
  return {
    title: rebuilt ? '店売りの武具へ作り直しました' : updated ? '強化しました' : '分解しました',
    contentHtml: `<div class="nc-forge-sheet" data-forge-result>
      ${forgeTarget(item, updated)}
      ${updated ? statDeltaTable(displayEquipmentItemStats(item, after.rules.rulesetVersion), displayEquipmentItemStats(updated, after.rules.rulesetVersion), item.slot, [rebuilt ? '作り直し前' : '強化前', rebuilt ? '作り直し後' : '強化後'], undefined, after.rules.rulesetVersion) :
        `<p>この武具を所持品から取り除きました。${EQUIPMENT_SLOT_LABELS[item.slot]}の所持数は ${eq.items.filter(candidate => candidate.slot === item.slot).length} 点です。</p>`}
      <dl><div><dt>${updated ? '支払った費用' : '受け取った資源'}</dt><dd>${change}</dd></div>
        <div><dt>現在の所持</dt><dd data-forge-balance>${forgeWallet(now)}</dd></div></dl>
      </div>`,
  };
}

function resolveEquipmentUpgradeVersion(rulesetVersion: string) {
  const edition = regionEditionForVersion(rulesetVersion);
  if (edition) return edition.edition.versions.equipment;
  return hasNecromanceBossBreak(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION
    : hasNecromanceRtrQuestsFull(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION
    : hasNecromanceRtrQuests(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION
    : hasNecromanceRustedTriumphalRoadAreas0204(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION
    : hasNecromanceRustedTriumphalRoadArea01Tuning(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION
    : hasNecromanceRustedTriumphalRoadStage1(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION
    : hasNecromanceBattleRedesignStage2(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION
    : hasNecromanceBattleRedesignStage1(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION
    : hasNecromanceEquipmentStage2(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_STAGE2_VERSION
    : hasNecromanceEquipmentStage1(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_STAGE1_VERSION
    : hasNecromanceRegionG(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_REGION_G_VERSION
    : hasNecromanceRegionEf(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_REGION_EF_VERSION
    : hasNecromanceGuardianGate(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION
    : hasNecromanceOpeningBalance(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_BALANCED_VERSION
    : hasNecromanceOpeningGrowth(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_GROWTH_VERSION
    : hasNecromanceMonsterVarietyVersion(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION
    : hasNecromanceBellTowerVersion(rulesetVersion)
      ? NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION
      : hasNecromanceGuardhouseVersion(rulesetVersion)
        ? NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION
        : NECROMANCE_EQUIPMENT_CYCLE_VERSION;
}

function renderEquipmentUnlockGuidance(save: NecromanceSave, button: Button, heading: string, actionLabel: string, eyebrow = '拠点 · 装備管理') {
  const equipmentVersion = resolveEquipmentUpgradeVersion(save.rules.rulesetVersion);
  const target = { kind: 'UPGRADE_EXECUTION', rulesetVersion: equipmentVersion } as const;
  const supported = isNecromanceSupplyContactVersion(save.rules.rulesetVersion) || canUpgradeNecromanceCampaign(save.rules.rulesetVersion, equipmentVersion);
  const atBase = save.expedition.siteId === 'B0' && !save.campaign?.active;
  const firstReturn = Boolean(save.story?.results.NBO_RETURN);
  const weapon = actorStats(save, save.identity.protagonistId);
  const available = atBase && firstReturn && supported;
  const status = !firstReturn ? '崩落街道の調査を終えて拠点に帰ると、武具の変更・強化・店が使えるようになります。' :
    !atBase ? '縁辺の拠点へ帰還すると、武具の変更と強化を始められます。' :
    !supported ? 'この保存では、先に拠点で冒険の最新版に切り替えてください。' :
    save.inventory.equipment ? '手持ちの武具を使って、装備の変更と強化を始められます。' : '武具を使えるようにして、最初の武具5点を受け取れます。';
  return `<section class="nc-forge nc-s2-screen nc-s3-screen" data-s3-screen="gear-unlock" aria-label="武具の案内">
    ${s2Header({
      eyebrow,
      title: heading,
      backAttrs: atDepartureHub(save) ? 'data-tab="home"' : 'data-tab="explore"',
      backLabel: atDepartureHub(save) ? '拠点へ戻る' : '探索へ戻る',
      metaHtml: `<span>所持金</span><strong>${save.inventory.wallet.col.toLocaleString('ja-JP')} Col</strong>`,
    })}
    <article class="nc-s2-card nc-s3-unlock-card">
      <h2>${esc(heading)}</h2>
      <p>現在の武器は深度 ${save.inventory.weapon.depth}。主人公の攻撃 ${weapon.atk}。</p>
      <p>${status}</p>
      ${available ? `<details class="nc-s3-disclosure"><summary>引き継ぐ内容を確認</summary>
        <p>切替前の保存を保管し、所持個体・育成・調査の進捗を引き継ぎます。離散していない本人と死霊のHP/SPを上限へ整えます。</p>
      </details><div class="nc-s3-unlock-action">${button('enable-equipment', actionLabel, target)}</div>` : ''}
    </article>
  </section>`;
}

function renderHeroStatsDisclosure(save: NecromanceSave): string {
  const eq = save.inventory.equipment!;
  const heroId = save.identity.protagonistId;
  const hero18 = actorStats18(save, heroId);
  const summary = actorStats(save, heroId);
  const passivesActive = areEquipmentPassivesActive(save.rules.rulesetVersion);
  const activePassives = collectActivePassives(eq.items, eq.equipped, save.rules.rulesetVersion);
  const summaryRows: readonly [string, number][] = [
    ['HP', summary.maxHp],
    ['SP', summary.maxSp],
    ['攻撃', summary.atk],
    ['防御', summary.def],
    ['素早さ', summary.agi],
  ];
  return `<details class="nc-s3-disclosure nc-s3-hero-stats-box" data-gear-hero-stats>
    <summary>主人公の合計能力${passivesActive && activePassives.length ? ` · 固有特性 ${activePassives.length}件` : ''}</summary>
    <dl class="nc-s3-summary-grid">${summaryRows.map(([label, val]) =>
      `<div><dt>${label}</dt><dd>${val}</dd></div>`,
    ).join('')}</dl>
    ${passivesActive ? `<div class="nc-s3-active-passives" aria-label="発動中の固有特性">
      <h3>発動中の固有特性</h3>
      ${activePassives.length
        ? `<ul>${activePassives.map(p => `<li data-active-passive="${p}">${esc(formatEquipmentPassive(p, save.rules.rulesetVersion))}</li>`).join('')}</ul>`
        : '<p class="nc-s3-muted-note">発動中の固有特性はありません</p>'}
    </div>` : ''}
    <dl class="nc-s3-all-stats-grid">${visibleEquipmentStatList(save.rules.rulesetVersion).map(({ key, label }) =>
      `<div><dt>${label}</dt><dd>${amount(key, hero18[key])}</dd></div>`,
    ).join('')}</dl>
  </details>`;
}

function tryUpgradePreview(save: NecromanceSave, item: NecromanceEquipmentItem) {
  try {
    return { upgrade: necromanceEquipmentUpgrade(save, item), atMaxPlus: false };
  } catch (error) {
    if (diagnostic(error) === 'EQUIPMENT_MAX_PLUS') {
      return { upgrade: undefined, atMaxPlus: true };
    }
    throw error;
  }
}

function inventoryCount(save: NecromanceSave) {
  const count = save.inventory.equipment!.items.length;
  const version = save.rules.rulesetVersion;
  const limit = necromanceEquipmentInventoryLimit(version);
  const warning = isNecromanceEquipmentAutoDismantleProtected(version, 'MAGIC')
    ? '満杯時、新たな通常品は自動分解'
    : '満杯時、高レアも自動分解の対象';
  return `<strong data-equipment-inventory-count>所持 ${count} / ${limit}</strong>${limit - count <= 5
    ? `<span class="is-neg" role="status">${warning}</span>` : ''}`;
}

/* 09 武具（装備中一覧 + 強化プレビュー） */
function renderGearOverviewScreen(
  save: NecromanceSave,
  values: Values,
  highlightedSlot?: NecromanceEquipmentSlot,
): string {
  const eq = save.inventory.equipment!;
  const selectedSlot = (NECROMANCE_EQUIPMENT_SLOTS.includes(values.equipmentSlot as NecromanceEquipmentSlot)
    ? values.equipmentSlot
    : 'WEAPON') as NecromanceEquipmentSlot;
  const selectedItem = eq.items.find(i => i.id === eq.equipped[selectedSlot])!;
  const areaId = resolveNecromanceUpgradeAreaId(save);
  const maxPlus = Equipment.maxPlusFor(selectedItem, save.rules.rulesetVersion, areaId);
  const growth = equipmentGrowthLabel(selectedItem);
  const heroLevel = save.progression.hero.level;
  const levelCap = necromanceEffectiveLevelCap(save);
  const { upgrade, atMaxPlus } = tryUpgradePreview(save, selectedItem);
  const rebuild = Boolean(upgrade && isShopRebuild(selectedItem, upgrade.upgraded));
  const upgradeOp: Operation = { kind: 'UPGRADE_ITEM', itemId: selectedItem.id };
  const upgradeBlockReason = atMaxPlus
    ? `強化上限（+${maxPlus}）に到達しています`
    : unavailable(save, upgradeOp);

  const slotRowsHtml = NECROMANCE_EQUIPMENT_SLOTS.map(slot => {
    const item = eq.items.find(i => i.id === eq.equipped[slot])!;
    const isSelected = slot === selectedSlot;
    const justEquipped = highlightedSlot === slot;
    const unlocked = isNecromanceShopSlotUnlocked(save, slot);
    const slotMaxPlus = Equipment.maxPlusFor(item, save.rules.rulesetVersion, areaId);
    return `<button type="button"
      class="nc-s3-slot-row${isSelected ? ' is-selected' : ''}${justEquipped ? ' is-just-equipped' : ''}"
      data-gear-select-slot="${slot}"
      data-slot-name="${slot === 'ACCESSORY' ? '護符' : EQUIPMENT_SLOT_LABELS[slot]}" aria-label="${EQUIPMENT_SLOT_LABELS[slot]} ${esc(equipmentDisplayName(item))} +${item.plusLevel}"
      data-gear-open-slot="${slot}"
      data-rarity="${item.rarity}"
      data-slot-locked="${!unlocked}"
      aria-pressed="${isSelected}"
      ${justEquipped ? 'data-just-equipped="true"' : ''}>
      <span class="nc-s3-slot-icon-frame" data-rarity="${item.rarity}">
        ${equipmentIconImg(item, 'nc-s3-equip-icon')}
      </span>
      <span class="nc-s3-slot-body">
        <span class="nc-s3-slot-top">
          <span class="nc-s3-slot-kind">${slot === 'ACCESSORY' ? '護符' : EQUIPMENT_SLOT_LABELS[slot]} · ${esc(Equipment.archetypeLabel(item.archetype))}</span>
          <span class="nc-s3-slot-plus">+${item.plusLevel}/${slotMaxPlus}</span>
        </span>
        <strong class="nc-s3-slot-name">${esc(equipmentDisplayName(item))}</strong>
        ${justEquipped ? '<small class="nc-s3-slot-flash">装着しました</small>' : ''}
      </span>
      ${isSelected ? '<span class="nc-s3-slot-selected-tag">選択中</span>' : ''}
    </button>`;
  }).join('');

  const curRem = save.inventory.wallet.researchRemnants;
  const curCol = save.inventory.wallet.col;
  const costRowHtml = atMaxPlus
    ? `<div class="nc-s3-preview-cap" data-forge-cap-reason>強化上限（+${selectedItem.plusLevel} / 上限 +${maxPlus}）に到達しています。</div>`
    : upgrade
      ? `<div class="nc-s3-preview-costs">
          <span class="nc-s3-preview-cost-label">必要素材</span>
          <span class="nc-s3-preview-cost-vals">
            <span class="${curRem < upgrade.cost.remnants ? 'is-short' : ''}" data-forge-cost-remnants>研究残滓 ${upgrade.cost.remnants} 個</span>
            <strong class="${curCol < upgrade.cost.col ? 'is-short' : ''}" data-forge-cost-col>${upgrade.cost.col.toLocaleString('ja-JP')} Col</strong>
          </span>
        </div>`
      : '';

  const previewStatsHtml = atMaxPlus
    ? (() => {
      const s = displayEquipmentItemStats(selectedItem, save.rules.rulesetVersion);
      const keys = equipmentSlotPriorityStats(selectedItem.slot, save.rules.rulesetVersion).filter(k => s[k] !== 0).slice(0, 3);
      return `<div class="nc-s3-diff-lines">${keys.map(k =>
        `<div class="nc-s3-diff-line"><span class="nc-s3-diff-label">${esc(EQUIPMENT_STAT_LABELS[k])}</span><span class="nc-s3-diff-values"><strong>${amount(k, s[k])}</strong></span></div>`,
      ).join('')}</div>`;
    })()
    : upgrade
      ? renderUpgradeDiffLines(
          displayEquipmentItemStats(selectedItem, save.rules.rulesetVersion),
          displayEquipmentItemStats(upgrade.upgraded, save.rules.rulesetVersion),
          selectedItem.slot,
          save.rules.rulesetVersion,
          3,
        )
      : '';

  const enhanceLabel = rebuild ? '作り直す' : '強化する';
  const enhanceDisabled = atMaxPlus;

  return `<section class="nc-forge nc-s2-screen nc-s3-screen eq-mobile" data-s3-screen="gear" data-gear-screen-mode="equip" data-gear-screen-view="overview" aria-label="武具">
    ${s2Header({
      eyebrow: '拠点 · 装備管理',
      title: '武具',
      backAttrs: atDepartureHub(save) ? 'data-tab="home"' : 'data-tab="explore"',
      backLabel: atDepartureHub(save) ? '拠点へ戻る' : '探索へ戻る',
      metaHtml: inventoryCount(save),
    })}
    ${s2SectionHead('装備中', `${save.identity.name} ${s2LevelText(heroLevel, levelCap)}`)}
    <div class="nc-s3-gear-layout">
      <div class="nc-s2-card nc-s3-hero-card">
        <div class="nc-s3-hero-frame">
          ${s2HeroArtImg('nc-s3-hero-art')}
        </div>
        <span class="nc-s3-hero-caption">墓灯の旅人</span>
      </div>
      <div class="nc-s3-slot-list" role="listbox" aria-label="装備中の武具">
        ${slotRowsHtml}
      </div>
    </div>
    <article class="nc-s2-card nc-s3-preview-card" data-rarity="${selectedItem.rarity}" data-gear-preview="${esc(selectedItem.id)}" aria-label="強化プレビュー">
      <div class="nc-s3-preview-head">
        <div class="nc-s3-preview-title-wrap">
          <small class="nc-s3-preview-eyebrow">${atMaxPlus ? '装備詳細 · 上限到達' : rebuild ? '作り直しプレビュー' : '強化プレビュー'}</small>
          <h2 class="nc-s3-preview-name">${esc(equipmentDisplayName(selectedItem))}</h2>
          <span class="nc-s3-preview-sub">${esc(Equipment.archetypeLabel(selectedItem.archetype))} · ${EQUIPMENT_SLOT_LABELS[selectedItem.slot]} · 強化 +${selectedItem.plusLevel} / 上限 +${maxPlus} · ${growth}</span>
        </div>
        ${rarityBadge(selectedItem.rarity)}
      </div>
      ${renderPassiveRow(selectedItem, save)}
      <div class="nc-s3-preview-body">
        ${previewStatsHtml}
      </div>
      ${costRowHtml}
      ${!atMaxPlus && upgradeBlockReason ? `<p class="nc-s3-reason-inline" data-gear-enhance-reason>${esc(upgradeBlockReason)}</p>` : ''}
    </article>
    <div class="nc-s2-footer-actions nc-s3-footer-actions">
      <button type="button" class="nc-s2-btn-secondary" data-gear-open-inventory="${selectedSlot}">所持品・付け替え</button>
      <div class="nc-s2-btn-wrap">
        <button type="button" class="nc-s2-btn-primary" data-gear-open-enhance="${esc(selectedItem.id)}"${enhanceDisabled ? ' disabled aria-describedby="nc-s3-enhance-cap-reason"' : ''}>${enhanceLabel}</button>
        ${enhanceDisabled ? `<small id="nc-s3-enhance-cap-reason" class="nc-s2-btn-reason">強化上限（+${maxPlus}）に到達しています</small>` : ''}
      </div>
    </div>
    ${renderHeroStatsDisclosure(save)}
  </section>`;
}

/* 周辺08 所持品一覧 */
function renderInventoryScreen(save: NecromanceSave, values: Values, button: Button): string {
  const eq = save.inventory.equipment!;
  const version = save.rules.rulesetVersion;
  const raw = values.inventoryFilter ?? values.equipmentSlot;
  const filter = raw === 'ALL' ? raw : NECROMANCE_EQUIPMENT_SLOTS.find(slot => slot === raw) ?? 'WEAPON';
  const held = new Set(Object.values(eq.equipped));
  const slots = filter === 'ALL' ? NECROMANCE_EQUIPMENT_SLOTS : [filter];
  const items = slots.flatMap(slot => sortEquipmentSlotItems(eq.items.filter(i => i.slot === slot), eq.equipped[slot]))
    .filter(item => !values.inventoryRarity || item.rarity === values.inventoryRarity);
  const sort = values.inventorySort;
  if (sort === 'plus') items.sort((a, b) => b.plusLevel - a.plusLevel);
  if (sort === 'rarity') items.sort((a, b) => EQUIPMENT_RARITY_RANK[b.rarity] - EQUIPMENT_RARITY_RANK[a.rarity]);
  // Once dismantled, leave the selection empty until the next explicit choice.
  const selected = values.gearSelectedItem === undefined
    ? items.find(i => !held.has(i.id)) ?? items[0]
    : items.find(i => i.id === values.gearSelectedItem);
  const current = selected && eq.items.find(i => i.id === eq.equipped[selected.slot]);
  const candidate = selected && current && current.id !== selected.id ? selected : undefined;
  const areaId = resolveNecromanceUpgradeAreaId(save);
  const choices = (key: string, label: string, options: Record<string, string>) =>
    `<select data-select="${key}" aria-label="${label}">${Object.entries(options).map(([id, text]) =>
      `<option value="${id}"${id === values[key] ? ' selected' : ''}>${text}</option>`).join('')}</select>`;
  const tabs = (['ALL', ...NECROMANCE_EQUIPMENT_SLOTS] as const).map(id =>
    `<button type="button" class="nc-s3-filter-tab${filter === id ? ' is-active' : ''}" data-inventory-filter="${id}" aria-pressed="${filter === id}">${id === 'ALL' ? '全部' : id === 'ACCESSORY' ? '護符' : EQUIPMENT_SLOT_LABELS[id]}</button>`).join('');
  const list = items.map(item => {
    const stat = primaryStatForItem(item, version);
    const max = Equipment.maxPlusFor(item, version, areaId);
    const equipped = held.has(item.id);
    const active = item.id === selected?.id;
    return `<button type="button" class="nc-s3-inv-row${active ? ' is-selected' : ''}${equipped ? ' is-equipped' : ''}"
      data-gear-select-item="${esc(item.id)}" data-rarity="${item.rarity}" aria-pressed="${active}">
      <span class="nc-s3-slot-icon-frame" data-rarity="${item.rarity}">${equipmentIconImg(item, 'nc-s3-equip-icon')}</span>
      <span class="nc-s3-inv-main">
        <strong class="nc-s3-inv-name">${esc(equipmentDisplayName(item))}</strong>
        <span class="nc-s3-inv-meta">${item.slot === 'ACCESSORY' ? '護符' : EQUIPMENT_SLOT_LABELS[item.slot]} · ${esc(Equipment.archetypeLabel(item.archetype))} +${item.plusLevel}/${max}
          ${equipped ? '<span class="nc-s3-equipped-pill">装備中</span>' : active ? '<span class="nc-s3-selected-label">選択中</span>' : ''}</span>
      </span>
      <span class="nc-s3-inv-right">${rarityBadge(item.rarity)}
        <span class="nc-s3-inv-stat">${esc(stat.label)} <strong>${amount(stat.key, stat.value)}</strong></span>
      </span>
    </button>`;
  }).join('');
  const heroComparison = current && candidate ? equipmentHeroComparison(save, candidate.id) : undefined;
  const changes = heroComparison ? heroComparison.rows : [];
  // Show a trade-off even when gains occupy the first several priority rows.
  const loss = changes.find(row => row.delta < 0);
  const gain = changes.find(row => row.delta > 0);
  const preview = gain && loss ? [gain, loss] : changes.slice(0, 2);
  const summary = current && selected ? `<div class="eq-summary" data-inventory-compare-bar aria-live="polite">
    <div><span>装備中</span><b>${esc(equipmentNameWithType(current))} +${current.plusLevel}</b></div>
    ${candidate ? `<div data-rarity="${candidate.rarity}"><span>候補</span><b>${esc(equipmentNameWithType(candidate))} +${candidate.plusLevel}</b></div>
      <div class="eq-delta">${preview.map(row =>
        `<strong class="${row.delta > 0 ? 'is-pos' : 'is-neg'}" data-inventory-delta-stat="${row.key}" data-before="${row.before}" data-after="${row.after}" data-delta="${row.delta}">${esc(row.label)} ${esc(amount(row.key, row.before))}→${esc(amount(row.key, row.after))} (${esc(formatEquipmentStatDelta(row.key, row.delta))})</strong>`).join('') || '能力差なし'}
      ${changes.length > preview.length ? `<span>ほか${changes.length - preview.length}件</span>` : ''}</div>` : ''}
    </div>` : '';
  return `<section class="nc-forge nc-s2-screen nc-s3-screen eq-mobile" data-s3-screen="inventory" data-gear-screen-mode="equip" data-gear-screen-view="inventory" data-gear-slot="${filter === 'ALL' ? (selected?.slot ?? 'WEAPON') : filter}" aria-label="所持品一覧">
    ${s2Header({ eyebrow: '拠点 · 武具', title: '所持品一覧', backAttrs: 'data-gear-view="overview" data-gear-back',
      backLabel: '武具へ戻る', metaHtml: inventoryCount(save) })}
    <div class="nc-s3-filter-tabs" role="group" aria-label="部位で絞り込み">${tabs}</div>
    <div class="eq-toolbar">
      ${choices('inventoryRarity', 'レア度', { '': '全レア度', ...EQUIPMENT_RARITY_LABELS })}
      ${choices('inventorySort', '並び順', { '': '装備中優先', rarity: 'レア度順', plus: '強化順' })}
      <span>${items.length}点</span>
    </div>
    <div class="nc-s3-inv-list" role="group" aria-label="所持武具一覧">${list || '<p>該当する武具がありません。レア度や部位を変更してください。</p>'}</div>
    ${summary}
    ${selected ? `<div class="nc-s2-footer-actions eq-actions">
      ${candidate ? `<button type="button" class="eq-break" data-forge-action="DISMANTLE_ITEM" data-forge-item="${esc(selected.id)}">分解</button>` : ''}
      <button type="button" class="nc-s2-btn-secondary" data-gear-open-enhance="${esc(selected.id)}">強化</button>
      ${candidate ? `<button type="button" class="nc-s2-btn-secondary" data-gear-open-compare="${esc(selected.id)}">比較</button>
        ${button('equip-item', '装備する', { kind: 'EQUIP_ITEM', itemId: selected.id })}` :
        '<button type="button" class="nc-s2-btn-secondary" data-gear-view="overview">武具へ戻る</button>'}
    </div>` : items.length ? '<p role="status">次の武具を選んでください。</p>' : ''}
  </section>`;
}


/* 周辺09 装備の比較 */
function renderCompareScreen(save: NecromanceSave, values: Values, button: Button): string {
  const eq = save.inventory.equipment!;
  const candidate = eq.items.find(i => i.id === values.gearSelectedItem);
  if (!candidate) return renderInventoryScreen(save, values, button);
  const current = eq.items.find(i => i.id === eq.equipped[candidate.slot])!;
  const areaId = resolveNecromanceUpgradeAreaId(save);
  const currentMax = Equipment.maxPlusFor(current, save.rules.rulesetVersion, areaId);
  const candidateMax = Equipment.maxPlusFor(candidate, save.rules.rulesetVersion, areaId);
  const curStats = displayEquipmentItemStats(current, save.rules.rulesetVersion);
  const candStats = displayEquipmentItemStats(candidate, save.rules.rulesetVersion);
  const heroLevel = save.progression.hero.level;
  const levelCap = necromanceEffectiveLevelCap(save);
  const subType = Equipment.archetypeLabel(candidate.archetype);
  const duplicatePassive = isPassiveActiveInOtherSlot(eq.items, eq.equipped, candidate.slot, candidate.signaturePassive, save.rules.rulesetVersion);
  const agiDrop = candStats.agi < curStats.agi;
  const sameItem = candidate.id === current.id;

  const renderPairCard = (role: 'current' | 'candidate', item: NecromanceEquipmentItem, maxPlus: number) => `
    <article class="nc-s2-card nc-s3-compare-card${role === 'candidate' ? ' is-candidate' : ''}" data-compare-role="${role}" data-rarity="${item.rarity}">
      <small class="nc-s3-compare-role">${role === 'current' ? '装備中' : '付け替え候補'}</small>
      <div class="nc-s3-hex-icon" data-rarity="${item.rarity}">
        ${equipmentIconImg(item, 'nc-s3-equip-icon-lg')}
      </div>
      <strong class="nc-s3-compare-name">${esc(equipmentDisplayName(item))}</strong>
      <span class="nc-s3-compare-plus">${esc(Equipment.archetypeLabel(item.archetype))} · +${item.plusLevel} / 上限 +${maxPlus} · ${equipmentGrowthLabel(item)}</span>
      ${rarityBadge(item.rarity)}
    </article>`;

  const passivesActive = areEquipmentPassivesActive(save.rules.rulesetVersion);
  const passiveDiffHtml = current.signaturePassive || candidate.signaturePassive
    ? `<div class="nc-s3-compare-passives">
        <div class="nc-s3-compare-passive-line">
          <span>固有特性（現在）</span>
          <strong>${current.signaturePassive ? esc(passivesActive ? formatEquipmentPassive(current.signaturePassive, save.rules.rulesetVersion) : EQUIPMENT_PASSIVE_NAMES[current.signaturePassive]) : 'なし'}</strong>
        </div>
        <div class="nc-s3-compare-passive-line">
          <span>固有特性（変更後）</span>
          <strong>${candidate.signaturePassive ? esc(passivesActive ? formatEquipmentPassive(candidate.signaturePassive, save.rules.rulesetVersion) : EQUIPMENT_PASSIVE_NAMES[candidate.signaturePassive]) : 'なし'}</strong>
        </div>
        ${duplicatePassive ? '<p class="nc-s3-reason-inline">同じ固有特性が他部位で発動中のため重複しません。</p>' : ''}
      </div>`
    : '';

  return `<section class="nc-forge nc-s2-screen nc-s3-screen eq-mobile" data-s3-screen="compare" data-gear-screen-mode="equip" data-gear-screen-view="compare" data-gear-slot="${candidate.slot}" aria-label="装備の比較">
    ${s2Header({
      eyebrow: '武具 · 付け替え',
      title: '装備の比較',
      backAttrs: 'data-gear-view="inventory"',
      backLabel: '所持品一覧へ戻る',
      metaHtml: `<span>${esc(save.identity.name)}</span><strong>${esc(s2LevelText(heroLevel, levelCap))}</strong>`,
    })}
    <div class="nc-s3-compare-pair">
      ${renderPairCard('current', current, currentMax)}
      ${renderPairCard('candidate', candidate, candidateMax)}
    </div>
    <div class="eq-details" tabindex="0" role="region" aria-label="能力と固有特性の比較">
    ${s2SectionHead('付け替え後の能力', `${EQUIPMENT_SLOT_LABELS[candidate.slot]} · ${subType}`)}
    <section class="nc-s2-card nc-s3-compare-table-card" aria-label="付け替え後の能力">
      ${statDeltaTable(curStats, candStats, candidate.slot, ['現在', '変更後'], undefined, save.rules.rulesetVersion, true)}
      ${renderHeroEquipmentCompareSummary(save, candidate.id)}
      ${passiveDiffHtml}
    </section>
    <div class="nc-s3-compare-notes">
      ${(() => { const lines = equipmentRoleLines(curStats, candStats); return lines.length
        ? `<section class="nc-s3-role-lines" data-gear-role-lines aria-label="役割の違い"><h3>役割の違い</h3><ul>${lines.map(line => `<li>${esc(line)}</li>`).join('')}</ul></section>`
        : '<p class="nc-s3-muted-note" data-gear-role-lines>役割の違いはありません。能力値の差だけです。</p>'; })()}
      ${agiDrop ? '<p class="nc-s3-warn-note">素早さが下がると、行動順が遅くなることがあります。</p>' : ''}
      <p class="nc-s3-muted-note">外した${esc(equipmentNameWithType(current))}は所持品に戻ります。</p>
    </div>
    </div>
    <div class="nc-s2-footer-actions nc-s3-footer-actions">
      <button type="button" class="nc-s2-btn-secondary" data-gear-view="inventory">選び直す</button>
      ${sameItem
        ? '<button type="button" class="nc-s2-btn-primary" disabled>装備中</button>'
        : button('equip-item', '付け替える', { kind: 'EQUIP_ITEM', itemId: candidate.id })}
    </div>
  </section>`;
}

/* 周辺10 強化の確認 */
function renderEnhanceConfirmScreen(save: NecromanceSave, values: Values, button: Button): string {
  const eq = save.inventory.equipment!;
  const selectedSlot = (NECROMANCE_EQUIPMENT_SLOTS.includes(values.equipmentSlot as NecromanceEquipmentSlot)
    ? values.equipmentSlot
    : 'WEAPON') as NecromanceEquipmentSlot;
  const item = eq.items.find(i => i.id === (values.gearSelectedItem ?? eq.equipped[selectedSlot]));
  if (!item) return renderInventoryScreen(save, values, button);
  const isEquipped = eq.equipped[item.slot] === item.id;
  const returnView = values.gearReturn === 'inventory' ? 'inventory' : 'overview';
  const areaId = resolveNecromanceUpgradeAreaId(save);
  const maxPlus = Equipment.maxPlusFor(item, save.rules.rulesetVersion, areaId);
  const subType = Equipment.archetypeLabel(item.archetype);
  const { upgrade, atMaxPlus } = tryUpgradePreview(save, item);
  const rebuild = Boolean(upgrade && isShopRebuild(item, upgrade.upgraded));
  const op: Operation = { kind: 'UPGRADE_ITEM', itemId: item.id };
  const reason = atMaxPlus ? `強化上限（+${maxPlus}）に到達しています。` : unavailable(save, op);

  const curRem = save.inventory.wallet.researchRemnants;
  const curCol = save.inventory.wallet.col;
  const remCost = upgrade?.cost.remnants ?? 0;
  const colCost = upgrade?.cost.col ?? 0;
  const remAfter = curRem - remCost;
  const colAfter = curCol - colCost;
  const stageText = atMaxPlus
    ? `+${item.plusLevel}（上限 +${maxPlus}）`
    : item.plusLevel === 0
      ? `強化なし → +${upgrade!.cost.nextPlusLevel}`
      : `+${item.plusLevel} → +${upgrade!.cost.nextPlusLevel}`;

  return `<section class="nc-forge nc-s2-screen nc-s3-screen eq-mobile" data-s3-screen="enhance" data-gear-screen-mode="forge" data-gear-screen-view="enhance" data-gear-slot="${item.slot}" aria-label="強化の確認">
    ${s2Header({
      eyebrow: '武具 · 強化',
      title: rebuild ? '作り直しの確認' : '強化の確認',
      backAttrs: `data-gear-view="${returnView}"`,
      backLabel: returnView === 'inventory' ? '所持品一覧へ戻る' : '武具へ戻る',
      metaHtml: `<span>所持金</span><strong>${curCol.toLocaleString('ja-JP')} Col</strong>`,
    })}
    <article class="nc-s2-card nc-s3-enhance-hero" data-rarity="${item.rarity}">
      <div class="nc-s3-enhance-hero-top">
        <div class="nc-s3-hex-icon" data-rarity="${item.rarity}">
          ${equipmentIconImg(item, 'nc-s3-equip-icon-lg')}
        </div>
        <div class="nc-s3-enhance-hero-info">
          <small class="nc-s3-enhance-meta">${isEquipped ? '装備中' : '所持品'} · ${esc(subType)} · ${equipmentGrowthLabel(item)}</small>
          <h2 class="nc-s3-enhance-name">${esc(equipmentDisplayName(item))}</h2>
          <div class="nc-s3-enhance-badges">
            ${rarityBadge(item.rarity)}
            <span class="nc-s3-enhance-cap">上限 +${maxPlus}</span>
          </div>
          <p class="nc-s3-enhance-stage" data-enhance-stage>${esc(stageText)}</p>
        </div>
      </div>
      ${renderPassiveRow(item, save)}
      <div class="nc-s3-enhance-hero-diffs">
        ${atMaxPlus
          ? `<p class="nc-s3-preview-cap" data-forge-cap-reason>強化上限（+${item.plusLevel} / 上限 +${maxPlus}）に到達しています。</p>`
          : upgrade
            ? (rebuild ? `<p class="nc-s3-rebuild-note" data-forge-rebuild-target>作り直し先：<strong>${esc(equipmentNameWithType(upgrade.upgraded))} +${upgrade.upgraded.plusLevel}</strong></p>` : '') +
              renderUpgradeDiffLines(
                displayEquipmentItemStats(item, save.rules.rulesetVersion),
                displayEquipmentItemStats(upgrade.upgraded, save.rules.rulesetVersion),
                item.slot,
                save.rules.rulesetVersion,
                6,
              )
            : ''}
      </div>
    </article>
    ${!atMaxPlus && upgrade ? `
      <section class="nc-s2-card nc-s3-remain-card" aria-label="費用と強化後の残り">
        <table class="nc-s3-remain-table">
          <thead><tr><th scope="col">資源</th><th scope="col">現在</th><th scope="col">消費</th><th scope="col">残り</th></tr></thead>
          <tbody>
            <tr data-enhance-remain="remnants">
              <th scope="row">研究残滓</th>
              <td>${curRem}</td><td data-forge-cost-remnants>${remCost}</td>
              <td class="${remAfter < 0 ? 'is-neg' : 'is-pos'}">${remAfter < 0 ? `${-remAfter} 不足` : remAfter}</td>
            </tr>
            <tr data-enhance-remain="col">
              <th scope="row">Col</th>
              <td>${curCol.toLocaleString('ja-JP')}</td><td data-forge-cost-col>${colCost.toLocaleString('ja-JP')}</td>
              <td class="${colAfter < 0 ? 'is-neg' : 'is-pos'}">${colAfter < 0 ? `${(-colAfter).toLocaleString('ja-JP')} 不足` : colAfter.toLocaleString('ja-JP')}</td>
            </tr>
          </tbody>
        </table>
      </section>
    ` : ''}
    ${reason ? `<p class="nc-s3-reason-banner" data-enhance-blocked role="status">${esc(reason)}</p>` : ''}
    <div class="nc-s2-footer-actions nc-s3-footer-actions">
      <button type="button" class="nc-s2-btn-secondary" data-gear-view="${returnView}" data-gear-back>キャンセル</button>
      ${atMaxPlus
        ? `<div class="nc-s2-btn-wrap"><button type="button" class="nc-s2-btn-primary" disabled>強化上限</button><small class="nc-s2-btn-reason">これ以上強化できません</small></div>`
        : button('forge-upgrade', `${rebuild ? '作り直す' : '強化する'} ${colCost.toLocaleString('ja-JP')} Col`, op)}
    </div>
  </section>`;
}

/* 周辺11 強化結果 */
function renderEnhanceResultScreen(save: NecromanceSave, report?: GearUpgradeReport): string {
  const eq = save.inventory.equipment!;
  const afterItem = (report ? eq.items.find(i => i.id === report.itemId) : undefined)
    ?? eq.items.find(i => i.id === eq.equipped.WEAPON)!;
  const beforeItem = report?.before.inventory.equipment?.items.find(i => i.id === afterItem.id) ?? afterItem;
  const isEquipped = eq.equipped[afterItem.slot] === afterItem.id;
  const areaId = resolveNecromanceUpgradeAreaId(save);
  const maxPlus = Equipment.maxPlusFor(afterItem, save.rules.rulesetVersion, areaId);
  const { atMaxPlus } = tryUpgradePreview(save, afterItem);
  const curRem = save.inventory.wallet.researchRemnants;
  const curCol = save.inventory.wallet.col;
  const continueReason = atMaxPlus ? `強化上限（+${maxPlus}）に到達しました` : '';

  return `<section class="nc-forge nc-s2-screen nc-s3-screen eq-mobile" data-s3-screen="enhance-result" data-gear-screen-mode="forge" data-gear-screen-view="enhance-result" data-forge-result aria-label="強化結果">
    ${s2Header({
      eyebrow: '武具 · 強化',
      title: '強化結果',
      backAttrs: 'data-gear-view="overview"',
      backLabel: '武具へ戻る',
      metaHtml: `<span>所持金</span><strong>${curCol.toLocaleString('ja-JP')} Col</strong>`,
    })}
    <article class="nc-s2-card nc-s3-result-hero" data-rarity="${afterItem.rarity}">
      <div class="nc-s3-result-banner" aria-hidden="true">
        <span></span><b>${report?.rebuilt ? '作り直し完了' : '強化完了'}</b><span></span>
      </div>
      <div class="nc-s3-result-showcase">
        <span class="nc-s3-sparkle is-left" aria-hidden="true">${s2Icon('sparkle')}</span>
        <div class="nc-s3-hex-icon is-hero" data-rarity="${afterItem.rarity}">
          ${equipmentIconImg(afterItem, 'nc-s3-equip-icon-xl')}
        </div>
        <span class="nc-s3-sparkle is-right" aria-hidden="true">${s2Icon('sparkle')}</span>
      </div>
      <h2 class="nc-s3-result-name">${esc(equipmentNameWithType(afterItem))} +${afterItem.plusLevel}</h2>
      <div class="nc-s3-result-meta">
        ${rarityBadge(afterItem.rarity)}
        <span>上限 +${maxPlus} · ${equipmentGrowthLabel(afterItem)}</span>
      </div>
      <div class="nc-s3-result-diffs">
        ${renderUpgradeDiffLines(
          displayEquipmentItemStats(beforeItem, save.rules.rulesetVersion),
          displayEquipmentItemStats(afterItem, save.rules.rulesetVersion),
          afterItem.slot,
          save.rules.rulesetVersion,
          6,
        )}
      </div>
    </article>
    ${s2SectionHead('残りの素材と所持金')}
    <section class="nc-s2-card nc-s3-result-wallet" aria-label="残りの素材と所持金">
      <div class="nc-s3-result-wallet-item" data-result-remain="remnants">
        <span class="nc-s3-res-badge is-remnant">${s2Icon('remnant')}</span>
        <div><small>研究残滓</small><strong>${curRem} 個</strong></div>
      </div>
      <div class="nc-s3-result-wallet-item" data-result-remain="col">
        <span class="nc-s3-res-badge is-coin">${s2Icon('coin')}</span>
        <div><small>所持金</small><strong>${curCol.toLocaleString('ja-JP')} Col</strong></div>
      </div>
    </section>
    <p class="nc-s3-result-note">${isEquipped ? '強化した武具は、そのまま装備しています。' : '強化した武具は、所持品に保管しています。'}</p>
    <div class="nc-s2-footer-actions nc-s3-footer-actions">
      <button type="button" class="nc-s2-btn-secondary" data-gear-view="overview" data-gear-back>武具へ戻る</button>
      <div class="nc-s2-btn-wrap">
        <button type="button" class="nc-s2-btn-primary" data-gear-open-enhance="${esc(afterItem.id)}"${atMaxPlus ? ' disabled aria-describedby="nc-s3-continue-reason"' : ''}>強化を続ける</button>
        ${continueReason ? `<small id="nc-s3-continue-reason" class="nc-s2-btn-reason">${esc(continueReason)}</small>` : ''}
      </div>
    </div>
  </section>`;
}

/* 12 店（通常品のみ・店内完結） */
export function shopPreparation(save: NecromanceSave, values: Values, button: Button): string {
  if (!hasNecromanceEquipmentSystem(save.rules.rulesetVersion) || !save.inventory.equipment) {
    const label = hasNecromanceEquipmentStage2(save.rules.rulesetVersion) ? '武具・強化・店を始める' : '装備・強化を始める';
    return renderEquipmentUnlockGuidance(save, button, '武具の解放', label, '拠点 · 武具店');
  }
  if (!hasNecromanceEquipmentStage2(save.rules.rulesetVersion)) {
    return `<section class="nc-forge nc-s2-screen nc-s3-screen" data-s3-screen="shop" data-gear-screen-mode="shop" aria-label="店">
      ${s2Header({
        eyebrow: '拠点 · 武具店',
        title: '店',
        backAttrs: 'data-tab="home"',
        backLabel: '拠点へ戻る',
        metaHtml: `<span>所持金</span><strong>${save.inventory.wallet.col.toLocaleString('ja-JP')} Col</strong>`,
      })}
      <article class="nc-s2-card"><p class="nc-s3-muted-note">この保存の実行版では店を利用できません。</p></article>
    </section>`;
  }
  const atBase = save.expedition.siteId === 'B0' && !save.campaign?.active;
  if (!atBase) {
    return `<section class="nc-forge nc-s2-screen nc-s3-screen" data-s3-screen="shop" data-gear-screen-mode="shop" aria-label="店">
      ${s2Header({
        eyebrow: '拠点 · 武具店',
        title: '店',
        backAttrs: 'data-tab="explore"',
        backLabel: '探索へ戻る',
        metaHtml: `<span>所持金</span><strong>${save.inventory.wallet.col.toLocaleString('ja-JP')} Col</strong>`,
      })}
      <article class="nc-s2-card"><p class="nc-s3-muted-note">縁辺の拠点へ帰還すると、店で通常品を購入できます。</p></article>
    </section>`;
  }

  const eq = save.inventory.equipment;
  const curCol = save.inventory.wallet.col;
  const worldContact = save.world ? projectNecromanceWorld(save).contact : undefined;
  const medicineShop = worldContact?.shop;

  const selectedTab: 'MEDICINE' | NecromanceEquipmentSlot =
    values.shopSlot === 'MEDICINE' && medicineShop
      ? 'MEDICINE'
      : NECROMANCE_EQUIPMENT_SLOTS.includes(values.shopSlot as NecromanceEquipmentSlot)
        ? (values.shopSlot as NecromanceEquipmentSlot)
        : 'WEAPON';

  const boughtItem = values.lastBoughtItemId ? eq.items.find(i => i.id === values.lastBoughtItemId) : undefined;
  const boughtMedicine = values.lastBoughtMedicine === 'true';

  const postPurchaseHtml = boughtItem
    ? `<div class="nc-s2-card nc-s3-shop-bought" data-shop-bought role="status">
        <div class="nc-s3-shop-bought-copy">
          ${equipmentIconImg(boughtItem, 'nc-s3-equip-icon-sm')}
          <p>「<strong>${esc(equipmentNameWithType(boughtItem))}</strong>」を購入し、所持品に入れました。</p>
        </div>
        <button type="button" class="nc-s2-sub-pill" data-gear-goto-equip="${esc(boughtItem.id)}" data-gear-goto-slot="${boughtItem.slot}">比較して装備</button>
      </div>`
    : boughtMedicine
      ? `<div class="nc-s2-card nc-s3-shop-bought" data-shop-bought="medicine" role="status">
          <p>携行薬を1個購入しました（所持 ${worldContact?.medicine ?? 0}個）。</p>
        </div>`
      : '';

  const slotTabBtns = [
    ...NECROMANCE_EQUIPMENT_SLOTS.map(s => {
      const unlocked = isNecromanceShopSlotUnlocked(save, s);
      return `<button type="button" role="tab"
        class="nc-s3-filter-tab${selectedTab === s ? ' is-active' : ''}${!unlocked ? ' is-locked' : ''}"
        data-shop-slot="${s}"
        aria-selected="${selectedTab === s}"
        data-shop-locked="${!unlocked}">
        <span>${EQUIPMENT_SLOT_LABELS[s]}</span>
        ${unlocked ? '' : s2Icon('lock', 'nc-s3-lock-mini')}
      </button>`;
    }),
    ...(medicineShop ? [`<button type="button" role="tab"
      class="nc-s3-filter-tab${selectedTab === 'MEDICINE' ? ' is-active' : ''}"
      data-shop-slot="MEDICINE"
      aria-selected="${selectedTab === 'MEDICINE'}">
      <span>携行薬</span>
    </button>`] : []),
  ].join('');

  if (selectedTab === 'MEDICINE' && medicineShop) {
    const op: Operation = { kind: 'WORLD_BUY_MEDICINE' };
    const afterCol = curCol - medicineShop.price;
    const ownedMed = worldContact?.medicine ?? 0;
    const medReason = unavailable(save, op);
    return `<section class="nc-forge nc-s2-screen nc-s3-screen" data-s3-screen="shop" data-gear-screen-mode="shop" aria-label="店">
      ${s2Header({
        eyebrow: '拠点 · 補給の商人',
        title: '店',
        backAttrs: 'data-tab="home"',
        backLabel: '拠点へ戻る',
        metaHtml: `<span>所持金</span><strong>${curCol.toLocaleString('ja-JP')} Col</strong>`,
      })}
      ${postPurchaseHtml}
      <div class="nc-s3-filter-tabs is-shop" role="tablist" aria-label="商品の種類">${slotTabBtns}</div>
      ${s2SectionHead('商品一覧', '単価')}
      <div class="nc-s3-shop-list">
        <div class="nc-s3-shop-row is-selected" data-shop-item="medicine">
          <span class="nc-s3-res-badge is-potion">${s2Icon('potion')}</span>
          <span class="nc-s3-shop-row-main">
            <strong>携行薬</strong>
            <small>探索中、戦闘の合間に主人公のHPを手当てする（在庫 ${medicineShop.stock}個）</small>
          </span>
          <strong class="nc-s3-shop-price">${medicineShop.price.toLocaleString('ja-JP')} Col</strong>
        </div>
      </div>
      <article class="nc-s2-card nc-s3-purchase-card" aria-label="購入する商品">
        <div class="nc-s3-purchase-head">
          <div>
            <small class="nc-s3-preview-eyebrow">購入する商品</small>
            <h2>携行薬</h2>
          </div>
          <span class="nc-s3-purchase-owned">所持数 ${ownedMed} → ${ownedMed + 1}</span>
        </div>
        <div class="nc-s3-purchase-rows">
          <div><span>合計</span><strong>${medicineShop.price.toLocaleString('ja-JP')} Col</strong></div>
          <div><span>購入後の所持金</span><strong class="${afterCol < 0 ? 'is-neg' : 'is-pos'}">${afterCol < 0 ? `${afterCol.toLocaleString('ja-JP')} Col（不足）` : `${afterCol.toLocaleString('ja-JP')} Col`}</strong></div>
        </div>
        ${medReason ? `<p class="nc-s3-reason-inline" data-shop-reason>${esc(medReason)}</p>` : ''}
      </article>
      <div class="nc-s2-footer-actions nc-s3-footer-actions">
        <button type="button" class="nc-s2-btn-secondary" data-tab="home">店を出る</button>
        ${button('buy-medicine', `購入する（${medicineShop.price} Col）`, op)}
      </div>
    </section>`;
  }

  const slot = selectedTab as NecromanceEquipmentSlot;
  const areaId = resolveNecromanceUpgradeAreaId(save);
  const slotUnlocked = isNecromanceShopSlotUnlocked(save, slot);
  const unlockBoss = equipmentUnlockBossLabel(slot);
  const selectedArchetype = (NECROMANCE_EQUIPMENT_ARCHETYPES.includes(values.shopArchetype as NecromanceEquipmentArchetype)
    ? values.shopArchetype
    : NECROMANCE_EQUIPMENT_ARCHETYPES[0]) as NecromanceEquipmentArchetype;

  const previews = NECROMANCE_EQUIPMENT_ARCHETYPES.map(archetype => ({
    archetype,
    preview: necromanceShopPreview(save, slot, archetype),
  }));
  const activeEntry = previews.find(e => e.archetype === selectedArchetype) ?? previews[0];
  const activeItem = activeEntry.preview.item;
  const activePrice = activeEntry.preview.price;
  const activeGrowth = equipmentGrowthLabel({ archetype: activeEntry.archetype, rarity: 'COMMON' });
  const activeMaxPlus = Equipment.maxPlusFor({ archetype: activeEntry.archetype, rarity: 'COMMON' }, save.rules.rulesetVersion, areaId);
  const activeStats = displayEquipmentItemStats(activeItem, save.rules.rulesetVersion);
  const activePriority = equipmentSlotPriorityStats(slot, save.rules.rulesetVersion).filter(k => activeStats[k] !== 0).slice(0, 4);
  const buyOp: Operation = { kind: 'BUY_ITEM', slot, archetype: activeEntry.archetype };
  const buyReason = unavailable(save, buyOp);
  const afterCol = curCol - activePrice;

  const rowsHtml = previews.map(({ archetype, preview }) => {
    const isSelected = archetype === activeEntry.archetype;
    const mainStat = primaryStatForItem(preview.item, save.rules.rulesetVersion);
    const growth = equipmentGrowthLabel({ archetype, rarity: 'COMMON' });
    const subType = Equipment.archetypeLabel(archetype);
    return `<button type="button"
      class="nc-s3-shop-row${isSelected ? ' is-selected' : ''}${!preview.unlocked ? ' is-locked' : ''}"
      data-shop-select-archetype="${archetype}"
      data-shop-archetype="${archetype}"
      data-rarity="COMMON"
      aria-pressed="${isSelected}">
      <span class="nc-s3-slot-icon-frame" data-rarity="COMMON">
        ${equipmentIconImg(preview.item, 'nc-s3-equip-icon')}
      </span>
      <span class="nc-s3-shop-row-main">
        <strong>${esc(equipmentDisplayName(preview.item))}</strong>
        <small>${esc(subType)} · ${growth} · ${esc(mainStat.label)} +${amount(mainStat.key, mainStat.value)}</small>
      </span>
      <strong class="nc-s3-shop-price" data-shop-price>${preview.price.toLocaleString('ja-JP')} Col</strong>
    </button>`;
  }).join('');

  return `<section class="nc-forge nc-s2-screen nc-s3-screen" data-s3-screen="shop" data-gear-screen-mode="shop" aria-label="店">
    ${s2Header({
      eyebrow: '拠点 · 武具店',
      title: '店',
      backAttrs: 'data-tab="home"',
      backLabel: '拠点へ戻る',
      metaHtml: `<span>所持金</span><strong>${curCol.toLocaleString('ja-JP')} Col</strong>`,
    })}
    ${postPurchaseHtml}
    <div class="nc-s3-filter-tabs is-shop" role="tablist" aria-label="購入する部位">${slotTabBtns}</div>
    ${!slotUnlocked ? `<p class="nc-s3-reason-banner" data-shop-unlock-note>未解放：${esc(unlockBoss)}を倒すと「${EQUIPMENT_SLOT_LABELS[slot]}」を購入できます。</p>` : ''}
    ${s2SectionHead('商品一覧（通常品のみ）', '単価')}
    <div class="nc-s3-shop-list" role="listbox" aria-label="武具店の商品一覧">
      ${rowsHtml}
    </div>
    <article class="nc-s2-card nc-s3-purchase-card" data-rarity="COMMON" aria-label="購入する商品">
      <div class="nc-s3-purchase-head">
        <div>
          <small class="nc-s3-preview-eyebrow">購入する商品</small>
          <h2>${esc(equipmentNameWithType(activeItem))}</h2>
        </div>
        <div class="nc-s3-purchase-badges">
          ${rarityBadge('COMMON')}
          <span>${activeGrowth} · 上限 +${activeMaxPlus}</span>
        </div>
      </div>
      <div class="nc-s3-purchase-stats" aria-label="基礎能力の目安">
        ${activePriority.map(k => `<span><small>${esc(EQUIPMENT_STAT_LABELS[k])}</small> <b>${amount(k, activeStats[k])}</b></span>`).join('')}
      </div>
      <div class="nc-s3-purchase-rows">
        <div><span>合計</span><strong>${activePrice.toLocaleString('ja-JP')} Col</strong></div>
        <div><span>購入後の所持金</span><strong class="${afterCol < 0 ? 'is-neg' : 'is-pos'}">${afterCol < 0 ? `${afterCol.toLocaleString('ja-JP')} Col（不足）` : `${afterCol.toLocaleString('ja-JP')} Col`}</strong></div>
      </div>
      ${buyReason ? `<p class="nc-s3-reason-inline" data-shop-reason>${esc(buyReason)}</p>` : ''}
    </article>
    <div class="nc-s2-footer-actions nc-s3-footer-actions">
      <button type="button" class="nc-s2-btn-secondary" data-tab="home">店を出る</button>
      ${button('buy-item-' + activeEntry.archetype, `購入する（${activePrice} Col）`, buyOp)}
    </div>
  </section>`;
}

export function gearPreparation(
  save: NecromanceSave,
  values: Values,
  button: Button,
  highlightedSlot?: NecromanceEquipmentSlot,
  upgradeReport?: GearUpgradeReport,
) {
  if (values.gearMode === 'shop') {
    return shopPreparation(save, values, button);
  }
  if (!hasNecromanceEquipmentSystem(save.rules.rulesetVersion) || !save.inventory.equipment) {
    const label = hasNecromanceEquipmentStage2(save.rules.rulesetVersion) ? '武具・強化・店を始める' : '装備・強化を始める';
    return renderEquipmentUnlockGuidance(save, button, '武具の解放', label);
  }
  const view = values.gearView as GearView | undefined;
  if (view === 'inventory') return renderInventoryScreen(save, values, button);
  if (view === 'compare') return renderCompareScreen(save, values, button);
  if (view === 'enhance') return renderEnhanceConfirmScreen(save, values, button);
  if (view === 'enhance-result') return renderEnhanceResultScreen(save, upgradeReport);
  return renderGearOverviewScreen(save, values, highlightedSlot);
}

const signed = (value: number) => value > 0 ? '+' + value : String(value);
const equipmentActive = (save: NecromanceSave) => hasNecromanceEquipmentSystem(save.rules.rulesetVersion) && Boolean(save.inventory.equipment);

export function growthPreparation(save: NecromanceSave) {
  const { hero, necromancy } = save.progression;
  const modern = hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion);
  const heroId = save.identity.protagonistId;
  const baseline: NecromanceSave = { ...save, progression: { ...save.progression, hero: { level: 1, xp: 0 } } };
  const full = equipmentActive(save) ? [actorStats18(baseline, heroId), actorStats18(save, heroId)] as const : undefined;
  const primaryStats = ({ maxHp, patk, pdef, agi }: NecromanceStats18) => ({ maxHp, atk: patk, def: pdef, agi });
  const [before, current] = full ? full.map(primaryStats) : [actorStats(baseline, heroId), actorStats(save, heroId)];
  const cap = necromanceEffectiveLevelCap(save);
  const growth = (label: string, track: typeof hero) =>
    `<div><dt>${label}</dt><dd>Lv.${track.level} · ${track.level >= cap ? '現在の成長上限' :
      `${track.xp} / ${CardinalProgressionRules.requiredXp(track.level)} XP`}</dd></div>`;
  const stats = [['maxHp', 'HP上限'], ['atk', full ? '物理攻撃' : '攻撃'], ['def', full ? '物理防御' : '防御'], ['agi', '素早さ']] as const;
  return `<section class="nc-growth" aria-label="主人公の成長">
    <h2>${esc(save.identity.name)}の成長</h2>
    <dl class="nc-growth-tracks">${growth(modern ? '共通レベル' : '勇者', hero)}${modern ? '' : growth('死霊術', necromancy)}</dl>
    <h3>勇者の成長で伸びた能力</h3>
    <p>同じ装備と死霊術で、勇者Lv.1のときと比べています。</p>
    <table class="nc-growth-table" aria-label="勇者レベルによる能力差">
      <thead><tr><th scope="col">本人の能力</th><th scope="col">Lv.1</th><th scope="col">現在</th><th scope="col">差</th></tr></thead>
      <tbody>${stats.map(([key, label]) => `<tr data-hero-growth-stat="${key}"><th scope="row">${label}</th>
        <td data-base>${before[key]}</td><td data-current>${current[key]}</td><td data-delta="${current[key] - before[key]}">${signed(current[key] - before[key])}</td></tr>`).join('')}</tbody>
    </table>
    ${full ? `<details><summary>能力の詳細を比べる</summary>${statTable(...full, ['勇者Lv.1', '現在'], save.rules.rulesetVersion)}</details>` : ''}
    <div class="nc-growth-links">
      <button type="button" data-tab="prep" data-prep-category="training">${hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion) ? '技' : '技と訓練'}</button>
      ${equipmentActive(save) ? '<button type="button" data-tab="prep" data-prep-category="link">死霊強化を確認</button>' :
        '<p>武具が使えるようになると、死霊術の連結を配分できます。</p>'}
    </div>
  </section>`;
}

export function linkPreparation(save: NecromanceSave, values: Values, button: Button) {
  const level = save.progression.necromancy.level;
  const total = Equipment.availableLinkPoints(level);
  const current = save.progression.linkAllocation ?? Equipment.defaultLinkAllocation(level);
  const minor = Math.floor(total * .2);
  const guardianHp = Math.floor(total * .4);
  const presets: Record<string, { label: string; points: NecromanceLinkAllocation }> = {
    current: { label: '現在の配分', points: current },
    balanced: { label: '均等', points: Equipment.defaultLinkAllocation(level) },
    assault: { label: '攻撃重視', points: { hpPoints: minor, atkPoints: total - 2 * minor, defPoints: minor } },
    guardian: { label: '防御重視', points: { hpPoints: guardianHp, atkPoints: minor, defPoints: total - guardianHp - minor } },
    vitality: { label: 'HP重視', points: { hpPoints: total - 2 * minor, atkPoints: minor, defPoints: minor } },
  };
  const options = Object.entries(presets).map(([key, { label }]) => [key, label] as const);
  const selected = selectedValue(options, values.linkPreset);
  const candidate = presets[selected].points;
  const changed = candidate.hpPoints !== current.hpPoints || candidate.atkPoints !== current.atkPoints || candidate.defPoints !== current.defPoints;
  const heroId = save.identity.protagonistId;
  const nowHero = actorStats18(save, heroId);
  const nextHero = changed ? actorStats18({ ...save, progression: { ...save.progression, linkAllocation: candidate } }, heroId) : nowHero;
  const state = (id: string) => save.actors.undeadById[id].dispersedExpeditionId !== null ? '離散中' :
    save.ownership.deployedIds.includes(id) ? '出撃中' : '待機中';
  const members = save.ownership.ownedIds.map(id =>
    [id, `${save.actors.undeadById[id].name} ${individualNumber(save, id)} · ${state(id)}`] as const);
  const id = selectedValue(members, values.linkIndividual ?? save.ownership.deployedIds[0]);
  const unit = save.actors.undeadById[id];
  const stats = [['maxHp', 'HP上限', 'linkHpBps', 'hpPoints'], ['atk', '攻撃', 'linkAtkBps', 'atkPoints'], ['def', '防御', 'linkDefBps', 'defPoints']] as const;
  const percent = (key: NecromanceStatKey18, value: number) => (value > 0 ? '+' : '') + amount(key, value);
  let individual = '<p>死霊を獲得すると、個体ごとの変化をここで確認できます。</p>';
  if (unit) {
    const args = [unit.origin.speciesId, unit.growth.level, level] as const;
    const now = Equipment.undeadStats18(...args, nowHero);
    const next = changed ? Equipment.undeadStats18(...args, nextHero) : now;
    individual = `<p>${state(id)} · Lv.${unit.growth.level} · ${unit.growth.xp} XP</p>
      <table class="nc-growth-table" aria-label="死霊の連結による能力差">
        <thead><tr><th scope="col">能力</th><th scope="col">基礎</th><th scope="col">現在</th><th scope="col">配分後</th><th scope="col">差</th></tr></thead>
        <tbody>${stats.map(([key, label]) => `<tr data-link-stat="${key}"><th scope="row">${label}</th><td data-base>${now.base[key]}</td>
          <td><span data-current>${now.effective[key]}</span><small data-current-bonus>(${signed(now.effective[key] - now.base[key])})</small></td>
          <td><span data-candidate>${next.effective[key]}</span><small data-candidate-bonus>(${signed(next.effective[key] - next.base[key])})</small></td>
          <td data-delta="${next.effective[key] - now.effective[key]}">${signed(next.effective[key] - now.effective[key])}</td></tr>`).join('')}</tbody>
      </table><p class="nc-growth-caption">括弧内は基礎からの上昇</p>`;
  }
  return `<section class="nc-growth nc-link-growth" aria-label="死霊強化">
    <div class="nc-link-head"><h2>死霊強化</h2><p>配分枠 ${total}点</p></div>
    <div class="nc-link-tools">
      <label class="nc-growth-choice">配分方針${selectField('linkPreset', '配分方針', options, selected)}</label>
      ${unit ? `<label class="nc-growth-choice">確認する死霊${selectField('linkIndividual', '確認する死霊', members, id)}</label>` : ''}
    </div>
    ${individual}
    ${button('allocate-link', '配分を確定する', { kind: 'ALLOCATE_LINK_POINTS', ...candidate },
      !total ? '死霊術が成長すると配分できます。' : !changed ? '現在と同じ配分です。' : undefined)}
    <details><summary>配分の点数と連結率</summary>
      <table class="nc-growth-table" aria-label="点数と連結率">
        <thead><tr><th scope="col">能力</th><th scope="col">現在</th><th scope="col">配分後</th></tr></thead>
        <tbody>${stats.map(([, label, key, points]) => `<tr data-link-rate="${key}"><th scope="row">${label}</th><td data-current-rate="${nowHero[key]}">${current[points]}点 · ${percent(key, nowHero[key])}</td>
          <td data-candidate-rate="${nextHero[key]}">${candidate[points]}点 · ${percent(key, nextHero[key])}</td></tr>`).join('')}</tbody>
      </table>
      <p>連結率は装備の補正を含みます。種と個体育成で決まる基礎値に一度だけかかり、配分は所持しているすべての死霊に反映されます。</p>
    </details>
  </section>`;
}

export const rosterPageSize = 3;

export function rosterFormationOperation(save: NecromanceSave, id: string): Operation | undefined {
  if (!save.ownership.ownedIds.includes(id)) return;
  const deployed = save.ownership.deployedIds;
  return { kind: 'PREPARE', core: save.progression.core,
    deployedIds: deployed.includes(id) ? deployed.filter(member => member !== id) : [...deployed, id] };
}

// 役割は種族技の実効果から導く（necromanceUndeadTacticsRules の説明と一致させる）。
const UNDEAD_ROLE_BY_ABILITY: Record<string, { label: string; detail: string }> = {
  NRA_PURSUIT: { label: '追撃', detail: '敵に追撃して削る攻め役' },
  NRA_BONE_STRIKE: { label: '強打', detail: '重い一撃で敵を強打する攻め役' },
  NRA_CARAPACE: { label: '庇う', detail: '味方一人を護る守り役' },
  NRA_AEGIS: { label: '庇う', detail: '味方一人を強く護る守り役' },
  NRA_DISRUPT: { label: '予兆妨害', detail: '敵の予兆を乱して大技を止めやすくする役' },
  NRA_ADHERE: { label: '着弾遅延', detail: '敵の行動を遅らせて着弾をずらす役' },
};

export function undeadRoleLabel(speciesId: string): string {
  const abilityId = NecromanceRules.species(speciesId).abilityId;
  const effect = NecromanceRules.ability(abilityId).effect;
  return UNDEAD_ROLE_BY_ABILITY[abilityId]?.label ?? effectNames[effect] ?? '支援';
}

export function undeadRoleDetail(speciesId: string): string {
  const abilityId = NecromanceRules.species(speciesId).abilityId;
  return UNDEAD_ROLE_BY_ABILITY[abilityId]?.detail ?? '';
}

function formatUndeadDisplayName(save: NecromanceSave, id: string): string {
  const unit = save.actors.undeadById[id];
  const sameSpeciesCount = save.ownership.ownedIds.filter(
    other => save.actors.undeadById[other].origin.speciesId === unit.origin.speciesId,
  ).length;
  return sameSpeciesCount > 1 ? `${unit.name} ${individualNumber(save, id)}` : unit.name;
}

function statDeltaSpan(before: number, after: number): string {
  const cls = after > before ? 'nc-s2-stat-up' : after < before ? 'nc-s2-stat-down' : 'nc-s2-stat-same';
  return `<span class="${cls}">${after}</span>`;
}

const AWAKENING_CONDITION_TEXT: Record<string, string> = {
  NO_OMEN: '予兆・弱点中を除く',
  GUARDED: '護りのある敵に対して、弱点中を除く',
  DIRECT: '予兆なしの直撃を受け止めた時',
  LOW: 'HPが半分以下の味方を護った時',
  HERO_LOW: 'HPが半分以下の主人公を護った時',
  SELF_LOW: '成功後、自分のHPが半分以下の時',
  SUCCESS: '妨害に成功した時',
};

function formatAwakeningEffectText(profile: NonNullable<ReturnType<typeof undeadProfile>>): string {
  switch (profile.effect) {
    case 'fixedDamageBps': return `ダメージ +${profile.value / 100}%`;
    case 'guardAmountBps': return `護りの吸収量 +${profile.value / 100}%`;
    case 'selfHealMaxHpBps': return `自分の最大HPの${profile.value / 100}%を回復`;
    case 'selfSpGain': return `自分のSP +${profile.value}`;
    default: return '';
  }
}

function formatAwakeningConditionText(profile: NonNullable<ReturnType<typeof undeadProfile>>): string {
  const base = AWAKENING_CONDITION_TEXT[profile.condition] ?? '';
  return `${base}${profile.limit ? `　1戦${profile.limit}回` : ''}`;
}

const JOB_ROLE_SUMMARY: Record<NecromanceJobId, { short: string; detail: string }> = {
  WARRIOR: { short: '物攻・物防', detail: '物攻・物防で前線を支える' },
  MAGE: { short: '魔攻・魔防', detail: '魔攻・魔防で術式火力を伸ばす' },
  WARDEN: { short: '最大HP・物防', detail: '最大HP・物防で受けを安定させる' },
  WEDGE: { short: '器用・最大SP', detail: '器用・最大SPで楔と妨害を回す' },
  HEALER: { short: '最大HP・魔防', detail: '最大HP・魔防で護りと回復を支える' },
  BREAKER_KNIGHT: { short: '物攻・物防', detail: '物攻・物防で攻めと受けを両立する' },
  SOUL_MARSHAL: { short: '魔攻・魔防', detail: '魔攻・魔防で術式と死霊を支える' },
  RIFT_KNIGHT: { short: '物攻・物防', detail: '物攻・物防で単体の削りと受けを担う' },
  GHOST_GENERAL: { short: '魔攻・魔防', detail: '魔攻・魔防で術式火力と耐久を伸ばす' },
  TIME_WARDEN: { short: '器用・最大SP', detail: '器用・最大SPで遅延と手数管理を担う' },
  SANCTUARY: { short: '最大HP・魔防', detail: '最大HP・魔防で護りと回復を厚くする' },
  SOUL_MASTER: { short: '魔攻・最大SP', detail: '魔攻・最大SPで死霊連携と技回転を担う' },
  OATH_HERO: { short: '物攻・魔攻混成', detail: '物攻・魔攻の混成と両防御で幅広く対応する' },
  RIFT_SAINT: { short: '物攻・弱点極斬', detail: '物攻・物防を伸ばし、弱点中の極斬で決戦打を担う' },
  NETHER_GRAND_GENERAL: { short: '魔攻・死霊連携', detail: '魔攻・魔防を伸ばし、魔攻と死霊全体強化を同時に回す' },
  CHRONO_SEVERER: { short: '器用・最速遅延', detail: '器用・最大SPを伸ばし、最速の短遅延で予兆へ介入する' },
  SANCTUARY_GUARDIAN: { short: '最大HP・障壁', detail: '最大HP・魔防を伸ばし、全体回復と単発障壁で立て直す' },
  OATH_CHAMPION: { short: '物魔融合・連斬', detail: '物魔混成と両防御で攻撃・予兆削り・次死霊連携を切り替える' },
  SOUL_ARMY_COMMANDER: { short: '魔攻・魂軍統率', detail: '魔攻・最大SPを伸ばし、死霊最大3体への大令と単独冥槍を使い分ける' },
};

export interface EquipmentHeroComparisonRow {
  readonly key: NecromanceStatKey18;
  readonly label: string;
  readonly before: number;
  readonly after: number;
  readonly delta: number;
}

export function equipmentHeroComparison(save: NecromanceSave, candidateId: string): {
  readonly current: NecromanceEquipmentItem;
  readonly candidate: NecromanceEquipmentItem;
  readonly before: NecromanceStats18;
  readonly after: NecromanceStats18;
  readonly rows: readonly EquipmentHeroComparisonRow[];
} | undefined {
  const eq = save.inventory.equipment;
  if (!eq || !hasNecromanceEquipmentSystem(save.rules.rulesetVersion)) return undefined;
  const candidate = eq.items.find(item => item.id === candidateId);
  if (!candidate) return undefined;
  const current = eq.items.find(item => item.id === eq.equipped[candidate.slot]);
  if (!current) return undefined;
  const heroId = save.identity.protagonistId;
  const before = actorStats18(save, heroId);
  const after = candidate.id === current.id
    ? before
    : actorStats18({
        ...save,
        inventory: {
          ...save.inventory,
          equipment: {
            ...eq,
            equipped: { ...eq.equipped, [candidate.slot]: candidate.id },
          },
        },
      }, heroId);
  const rows = statDeltaRows(before, after, candidate.slot, save.rules.rulesetVersion);
  return { current, candidate, before, after, rows };
}

function renderHeroEquipmentCompareSummary(save: NecromanceSave, candidateId: string): string {
  const comparison = equipmentHeroComparison(save, candidateId);
  if (!comparison || comparison.candidate.id === comparison.current.id) return '';
  if (!comparison.rows.length) return '';
  return `<div class="nc-gear-hero-compare" data-gear-hero-compare aria-label="装備後の主人公能力">
    <h3 class="nc-gear-hero-compare-title">装備後の主人公合計（現在→装備後）</h3>
    <ul class="nc-gear-hero-compare-list">${comparison.rows.map(row => {
      const cls = row.delta > 0 ? 'is-pos' : row.delta < 0 ? 'is-neg' : 'is-eq';
      return `<li data-hero-compare-stat="${row.key}" data-before="${row.before}" data-after="${row.after}" data-delta="${row.delta}">
        <span>${esc(row.label)}</span>
        <strong class="${cls}">${esc(amount(row.key, row.before))} → ${esc(amount(row.key, row.after))} (${esc(formatEquipmentStatDelta(row.key, row.delta))})</strong>
      </li>`;
    }).join('')}</ul>
  </div>`;
}

export interface PreparationOpponentSummary {
  readonly known: boolean;
  readonly label: string;
  readonly traits: readonly string[];
  readonly traitText: string;
}

export function resolveComparisonOpponent(save: NecromanceSave): PreparationOpponentSummary {
  const battle = save.combat;
  const preparingRematch = Boolean(
    battle && (battle.outcome === 'DEFEAT' || battle.outcome === 'RETREAT' || battle.phase !== 'SETTLED'),
  );
  if (!preparingRematch || !battle) {
    return { known: false, label: '未遭遇・未特定', traits: [], traitText: '特徴未判明' };
  }
  const encounter = save.story?.encounters[battle.encounterId];
  const encounterDef = encounter
    ? (hasNecromanceMonsterVarietyVersion(save.rules.rulesetVersion)
      ? resolveNecromanceEncounterDefinition(encounter.definitionId, save.rules.rulesetVersion)
      : openingEncounterDefinitionForLegacy(encounter.definitionId))
    : undefined;
  const resolvedEnemy = NecromanceExecutionRules.resolveEnemyTarget(
    battle.definition.enemyTarget ?? battle.definition.speciesId,
    save.rules.rulesetVersion,
  );
  const label = battle.storyActor?.label
    ?? (encounterDef && 'label' in encounterDef ? encounterDef.label : undefined)
    ?? (encounterDef?.origin === 'UNKNOWN' && resolvedEnemy.kind === 'SPECIES' ? '番獣' : resolvedEnemy.label);
  const traits: string[] = [];
  if (battle.definition.rank === 'ELITE' || Boolean(battle.storyActor)) traits.push('強敵');
  if (battle.control?.hazard === 'POISON') traits.push('毒あり');
  if (battle.control?.hazard === 'STUN') traits.push('行動阻害あり');
  if ((battle.control?.metrics.frenzyMaxStage ?? 0) > 0 || (battle.control?.bossFrenzy?.stage ?? 0) > 0) {
    traits.push('長期戦で狂暴化');
  }
  if (battle.control?.objective === 'RESCUE') traits.push('救援対象あり');
  return {
    known: true,
    label,
    traits,
    traitText: traits.length ? traits.join('・') : '特徴未判明',
  };
}

export interface PreparationJobSummary {
  readonly unlocked: boolean;
  readonly jobId?: NecromanceJobId;
  readonly label: string;
  readonly tier?: 1 | 2 | 3 | 4;
  readonly stars?: number;
  readonly roleShort: string;
  readonly roleDetail: string;
  readonly bonusText: string;
}

export function summarizePreparationJob(save: NecromanceSave): PreparationJobSummary {
  const jobs = save.progression.jobs;
  if (!jobs || jobs.gate < 2) {
    return {
      unlocked: false,
      label: '未解放',
      roleShort: '主人公の技と装備',
      roleDetail: '転職は深度2突破・帰還で解放されます',
      bonusText: '現職補正なし',
    };
  }
  const job = necromanceJobs[jobs.current];
  const stars = jobStars(jobs, jobs.current);
  const currentBps = jobCurrentBps(jobs);
  const bonusParts = (Object.entries(currentBps) as [keyof typeof necromanceJobStatLabels, number][])
    .filter(([, bps]) => bps > 0)
    .map(([stat, bps]) => `${necromanceJobStatLabels[stat]} +${bps / 100}%`);
  const role = JOB_ROLE_SUMMARY[jobs.current];
  return {
    unlocked: true,
    jobId: jobs.current,
    label: job.label,
    tier: job.tier,
    stars,
    roleShort: role.short,
    roleDetail: role.detail,
    bonusText: bonusParts.length ? bonusParts.join(' · ') : '現職補正なし',
  };
}

export interface PreparationUndeadSlotSummary {
  readonly slot: 1 | 2 | 3;
  readonly state: 'LOCKED' | 'EMPTY' | 'DEPLOYED' | 'DISPERSED';
  readonly actorId?: string;
  readonly name?: string;
  readonly level?: number;
  readonly role?: string;
  readonly awakeningStatus?: 'AWAKENED' | 'UNAWAKENED' | 'UNAVAILABLE';
  readonly awakeningLabel?: string;
  readonly awakeningEffectLine?: string;
}

export function summarizePreparationUndead(save: NecromanceSave): readonly PreparationUndeadSlotSummary[] {
  const limit = necromanceDeploymentLimit(save);
  const { deployedIds } = save.ownership;
  const unitById = save.actors.undeadById;
  const awakening = save.progression.awakening;
  return ([1, 2, 3] as const).map(slot => {
    if (slot > limit) {
      return { slot, state: 'LOCKED' as const };
    }
    const actorId = deployedIds[slot - 1];
    const unit = actorId ? unitById[actorId] : undefined;
    if (!actorId || !unit) {
      return { slot, state: 'EMPTY' as const };
    }
    const dispersed = unit.dispersedExpeditionId !== null;
    const role = undeadRoleLabel(unit.origin.speciesId);
    const profile = undeadProfile(save, actorId);
    if (!profile) {
      return {
        slot,
        state: dispersed ? 'DISPERSED' as const : 'DEPLOYED' as const,
        actorId,
        name: formatUndeadDisplayName(save, actorId),
        level: unit.growth.level,
        role,
        awakeningStatus: 'UNAVAILABLE' as const,
        awakeningLabel: '覚醒対象外',
      };
    }
    const unitAwake = awakening?.units[actorId];
    const effectText = formatAwakeningEffectText(profile);
    const condText = formatAwakeningConditionText(profile);
    if (unitAwake?.awakened) {
      return {
        slot,
        state: dispersed ? 'DISPERSED' as const : 'DEPLOYED' as const,
        actorId,
        name: formatUndeadDisplayName(save, actorId),
        level: unit.growth.level,
        role,
        awakeningStatus: 'AWAKENED' as const,
        awakeningLabel: '覚醒済',
        awakeningEffectLine: `${profile.name}：${effectText}（${condText}）`,
      };
    }
    const progress = awakening ? ` · ${unitAwake?.points ?? 0}/${awakeningCost} pt` : ' · 深度6突破・帰還で解放';
    return {
      slot,
      state: dispersed ? 'DISPERSED' as const : 'DEPLOYED' as const,
      actorId,
      name: formatUndeadDisplayName(save, actorId),
      level: unit.growth.level,
      role,
      awakeningStatus: 'UNAWAKENED' as const,
      awakeningLabel: `未覚醒（未発動${progress}）`,
      awakeningEffectLine: `覚醒後の効果（未発動）：${profile.name}・${effectText}（${condText}）`,
    };
  });
}

export function buildPreparationIntentText(save: NecromanceSave): string {
  const job = summarizePreparationJob(save);
  const slots = summarizePreparationUndead(save);
  const activeSlots = slots.filter(slot => slot.state === 'DEPLOYED' && slot.role);
  const dispersedCount = slots.filter(slot => slot.state === 'DISPERSED').length;
  const activeRoles = [...new Set(activeSlots.map(slot => slot.role!))];
  const opponent = resolveComparisonOpponent(save);

  const first = job.unlocked
    ? (activeRoles.length
      ? `${job.label}（${job.roleShort}）を軸に、死霊の${activeRoles.join('・')}で支える組み方です。`
      : `${job.label}（${job.roleShort}）を軸に、主人公単騎で戦う組み方です。`)
    : (activeRoles.length
      ? `主人公の技を軸に、死霊の${activeRoles.join('・')}で支える組み方です。`
      : '主人公単騎で戦う組み方です。');

  const missing = [
    !activeRoles.some(role => role === '強打' || role === '追撃') && '攻め',
    !activeRoles.includes('庇う') && '守り',
    !activeRoles.some(role => role === '予兆妨害' || role === '着弾遅延') && '妨害',
  ].filter(Boolean) as string[];

  const second = dispersedCount > 0
    ? `出撃枠に離散中の死霊が${dispersedCount}体いるため、再構成または入れ替えが必要です。`
    : opponent.known && opponent.traits.length > 0
      ? `相手「${opponent.label}」（${opponent.traitText}）に対し、足りない役割は主人公の技や装備で補います。`
      : activeRoles.length === 0
        ? '死霊を配置すると攻め・守り・妨害の役割を分担できます。'
        : missing.length > 0
          ? `死霊に${missing.join('・')}役がないため、必要に応じて主人公の技や装備で補います。`
          : '死霊で攻め・守り・妨害を分担できる構成です。';

  return `${first}${second}`;
}

export function renderPreparationComparisonCard(save: NecromanceSave): string {
  const opponent = resolveComparisonOpponent(save);
  const job = summarizePreparationJob(save);
  const undeadSlots = summarizePreparationUndead(save);
  const intentText = buildPreparationIntentText(save);
  const hasGear = equipmentActive(save);
  const heroId = save.identity.protagonistId;

  const gearHtml = hasGear ? (() => {
    const eq = save.inventory.equipment!;
    const hero18 = actorStats18(save, heroId);
    const activePassives = areEquipmentPassivesActive(save.rules.rulesetVersion)
      ? collectActivePassives(eq.items, eq.equipped, save.rules.rulesetVersion)
      : [];
    const equippedRows = NECROMANCE_EQUIPMENT_SLOTS.map(slot => {
      const item = eq.items.find(candidate => candidate.id === eq.equipped[slot]);
      if (!item) return '';
      const mainStat = primaryStatForItem(item, save.rules.rulesetVersion);
      return `<li data-prep-gear-slot="${slot}">
        <span class="nc-prep-compare-slot-tag">${slot === 'ACCESSORY' ? '護符' : EQUIPMENT_SLOT_LABELS[slot]}</span>
        <strong class="nc-prep-compare-gear-name">${esc(equipmentDisplayName(item))} +${item.plusLevel}</strong>
        <small>${esc(mainStat.label)} ${esc(amount(mainStat.key, mainStat.value))}</small>
      </li>`;
    }).join('');
    const totals: readonly [NecromanceStatKey18, string][] = [
      ['patk', '物攻'],
      ['matk', '魔攻'],
      ['maxHp', 'HP'],
      ['maxSp', 'SP'],
      ['pdef', '物防'],
      ['mdef', '魔防'],
      ['agi', '素早さ'],
    ];
    return `<div class="nc-prep-compare-block" data-prep-compare-gear>
      <div class="nc-prep-compare-row-head">
        <h3>装備中（現在値）</h3>
        <button type="button" class="nc-s2-sub-pill nc-prep-compare-jump" data-tab="prep" data-prep-category="equipment">武具で比較</button>
      </div>
      <dl class="nc-prep-compare-totals" aria-label="現在の主人公能力">${totals.map(([key, label]) =>
        `<div data-prep-hero-stat="${key}"><dt>${label}</dt><dd>${esc(amount(key, hero18[key]))}</dd></div>`,
      ).join('')}</dl>
      <ul class="nc-prep-compare-gear-list">${equippedRows}</ul>
      ${activePassives.length ? `<p class="nc-prep-compare-sub">発動中の固有特性：${esc(activePassives.map(p => formatEquipmentPassive(p, save.rules.rulesetVersion)).join(' / '))}</p>` : ''}
    </div>`;
  })() : `<div class="nc-prep-compare-block" data-prep-compare-gear>
    <div class="nc-prep-compare-row-head"><h3>装備</h3></div>
    <p class="nc-prep-compare-sub">武器深度 ${save.inventory.weapon.depth}（武具の付け替え・比較は崩落街道突破・帰還後に解放）</p>
  </div>`;

  const undeadRowsHtml = undeadSlots.map(slot => {
    if (slot.state === 'LOCKED') {
      return `<li class="is-muted" data-prep-undead-slot="${slot.slot}" data-prep-undead-state="LOCKED">
        <span class="nc-prep-compare-slot-tag">枠${slot.slot}</span>
        <span>未解禁</span>
      </li>`;
    }
    if (slot.state === 'EMPTY') {
      return `<li class="is-muted" data-prep-undead-slot="${slot.slot}" data-prep-undead-state="EMPTY">
        <span class="nc-prep-compare-slot-tag">枠${slot.slot}</span>
        <span>空き枠</span>
      </li>`;
    }
    const isUnawakened = slot.awakeningStatus === 'UNAWAKENED';
    const isAwakened = slot.awakeningStatus === 'AWAKENED';
    return `<li data-prep-undead-slot="${slot.slot}" data-prep-undead-state="${slot.state}" data-prep-undead-awakening="${slot.awakeningStatus ?? 'UNAVAILABLE'}">
      <div class="nc-prep-compare-undead-top">
        <span class="nc-prep-compare-slot-tag">枠${slot.slot}</span>
        <strong>${esc(slot.name!)} <small>Lv.${slot.level}</small></strong>
        <span class="nc-s2-pill-badge${slot.state === 'DISPERSED' ? ' is-warn' : ''}">${esc(slot.state === 'DISPERSED' ? '離散中' : slot.role!)}</span>
      </div>
      <div class="nc-prep-compare-undead-awake${isAwakened ? ' is-active' : isUnawakened ? ' is-unactive' : ''}">
        <span class="nc-prep-awake-tag">${esc(slot.awakeningLabel ?? '')}</span>
        ${slot.awakeningEffectLine ? `<small>${esc(slot.awakeningEffectLine)}</small>` : ''}
      </div>
    </li>`;
  }).join('');

  return `<section class="nc-s2-card nc-prep-compare" data-prep-comparison aria-label="現在の組み方の比較">
    <div class="nc-prep-compare-opponent" data-prep-opponent-known="${opponent.known}">
      <span class="nc-prep-compare-eyebrow">検討中の相手</span>
      <p><strong>${esc(opponent.known ? opponent.label : '未遭遇')}</strong> · <span data-prep-opponent-traits>${esc(opponent.traitText)}</span></p>
    </div>
    <div class="nc-prep-compare-block" data-prep-compare-job data-prep-job-unlocked="${job.unlocked}">
      <div class="nc-prep-compare-row-head">
        <h3>現職</h3>
        ${job.unlocked ? '<button type="button" class="nc-s2-sub-pill nc-prep-compare-jump" data-tab="prep" data-prep-category="jobs">転職へ</button>' : ''}
      </div>
      <p class="nc-prep-compare-job-line"><strong>${esc(job.label)}</strong>${job.unlocked && job.tier !== undefined && job.stars !== undefined ? ` <small>${job.tier}次職 · ★${job.stars}</small>` : ''}</p>
      <p class="nc-prep-compare-sub">${esc(job.roleDetail)} / ${esc(job.bonusText)}</p>
    </div>
    <div class="nc-prep-compare-block" data-prep-compare-undead>
      <div class="nc-prep-compare-row-head"><h3>死霊（最大3枠）</h3></div>
      <ul class="nc-prep-compare-undead-list">${undeadRowsHtml}</ul>
    </div>
    ${gearHtml}
    <div class="nc-prep-compare-intent" data-prep-intent>
      <h3>この組み方の狙い</h3>
      <p>${esc(intentText)}</p>
    </div>
  </section>`;
}

function awakeningPanel(save: NecromanceSave, id: string, button: Button) {
  const p = undeadProfile(save,id);
  if (!p) return '';
  const a = save.progression.awakening;
  const u = a?.units[id];
  const offer = awakeningOffer(save,id);
  const state = !a ? '深度6の登録官を倒し、拠点に帰還すると解放' : u?.awakened ? '覚醒済' :
    save.actors.undeadById[id].dispersedExpeditionId !== null ? '再構成後に覚醒できます' :
    !atDepartureHub(save) ? '帰還後に覚醒できます' : offer ? '覚醒可能' : '戦闘で貢献して帰還すると覚醒ptを獲得';
  const price = offer === 'FREE' ? '初回無料権を使う' : awakeningCost + 'ptを使う';
  return `<section class="nu-awake" data-awake-state="${u?.awakened ? 'done' : offer ?? 'waiting'}">
    <div><strong>${esc(p.name)}</strong><small>${a && !u?.awakened ? (u?.points ?? 0) + ' / ' + awakeningCost + ' pt' : '覚醒'}</small></div>
    <p>${u?.awakened ? '' : '<span class="nu-awake-unactive" data-awake-unactive="true">覚醒後の効果 · 未発動</span> '}${esc(abilityName(p.abilityId))} · ${esc(formatAwakeningEffectText(p))}</p>
    <small>${esc(formatAwakeningConditionText(p))}</small>
    <p role="status">${state}</p>
    ${offer ? `<details class="nu-step"><summary>覚醒を確認　${price}</summary>
      <p>${esc(save.actors.undeadById[id].name)}の「${esc(p.name)}」を解放します。取り消しはできません。</p>
      ${button('awaken',price + '・覚醒する',{kind:'AWAKEN',individualId:id,payment:offer})}</details>` : ''}
  </section>`;
}

function growthControls(save: NecromanceSave, id: string, button: Button) {
  const u = save.actors.undeadById[id];
  const ids = save.ownership.deployedIds;
  const level = undeadCatchUpLevel(save);
  const stats = actorStats(save, id);
  const ready = atDepartureHub(save) && save.expedition.location === 'SAFE';
  const healthy = u.dispersedExpeditionId === null;
  const slots = Array.from({ length: necromanceDeploymentLimit(save) }, (_, slot) => {
    const source = ids.indexOf(id);
    const old = ids[slot];
    if (source === slot || slot > ids.length || (source !== -1 && !old)) return '';
    const next = [...ids];
    if (source !== -1) next[source] = old;
    next[slot] = id;
    const label = old ? formatUndeadDisplayName(save, old) + (source === -1 ? 'を控えへ' : 'と入れ替え') : '空き枠へ';
    return button('place-' + slot, '枠' + (slot + 1) + '　' + label, { kind: 'PREPARE', core: save.progression.core, deployedIds: next });
  }).join('');
  const catchUp = healthy && u.growth.level < level ? (() => {
    const preview = { ...save, actors: { ...save.actors, undeadById: { ...save.actors.undeadById, [id]: { ...u, growth: { level, xp: 0 } } } } };
    const after = actorStats(preview, id);
    return `<details class="nu-step"><summary>追いつき育成　Lv.${u.growth.level} → ${level}</summary>
      <p>最大HP ${stats.maxHp} → ${after.maxHp}　攻撃 ${stats.atk} → ${after.atk}　防御 ${stats.def} → ${after.def}</p>
      <p>無料・覚醒ptは変化しません。</p>${button('catch-up', 'Lv.' + level + ' に育てる', { kind: 'CATCH_UP', individualId: id })}</details>`;
  })() : '';
  return `<div class="nu-controls"><p>攻撃 ${stats.atk}　防御 ${stats.def}　素早さ ${stats.agi}　技量 ${stats.dex}</p>
    ${ready ? `${button('favorite', u.favorite ? 'お気に入りを解除' : 'お気に入りに登録', { kind: 'FAVORITE', individualId: id, value: !u.favorite })}
      ${healthy && slots ? '<details class="nu-step"><summary>編成する</summary><p>交換先を選ぶと確定します。</p>' + slots + '</details>' : ''}
      ${catchUp}` : '<p>育成と入れ替えは拠点で行えます。</p>'}
    </div>`;
}

function renderRosterDetailPanel(save: NecromanceSave, values: Values, button: Button, id: string): string {
  const { ownedIds, deployedIds } = save.ownership;
  const unitById = save.actors.undeadById;
  const unit = unitById[id];
  if (!unit) return '';
  const state = unit.dispersedExpeditionId !== null ? 'DISPERSED' : deployedIds.includes(id) ? 'DEPLOYED' : 'RESERVE';
  const number = (actorId: string) => individualNumber(save, actorId);
  const hasTactics = hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion);
  const field = 'policy-' + id;
  const policy = selectedValue(Object.entries(policyNames), values[field] ?? unit.policy) as NecromancePolicy;
  const compareOptions = [['', '比較なし'] as const, ...ownedIds.filter(other => other !== id)
    .map(other => [other, unitById[other].name + ' ' + number(other)] as const)];
  const other = selectedValue(compareOptions, values['compare-' + id]);
  const base = hasNecromanceEquipmentSystem(save.rules.rulesetVersion) ?
    Equipment.undeadStats18(unit.origin.speciesId, unit.growth.level, save.progression.necromancy.level, actorStats18(save, save.identity.protagonistId)) :
    NecromanceRules.undeadStats(unit.origin.speciesId, unit.growth.level, save.progression.necromancy.level);
  const stats = actorStats(save, id), resource = save.inventory.resourcesByOwner[id];
  const statsRows = (actorId: string) => {
    const st = actorStats(save, actorId), r = save.inventory.resourcesByOwner[actorId];
    return `<tr><th scope="row">${esc(unitById[actorId].name)} ${number(actorId)}</th><td>${r.hp}/${st.maxHp}</td><td>${st.atk}</td><td>${st.def}</td><td>${st.agi}</td></tr>`;
  };
  return `<section class="nc-s2-card nc-roster-detail" id="nc-roster-individual" aria-label="選択した個体">
    <div class="nc-roster-detail-header">
      <h3 tabindex="-1">${esc(unit.name)} <small>${number(id)}</small></h3>
      <button type="button" class="nc-s2-sub-pill" data-roster-back>閉じる</button>
    </div>
    <p><b data-roster-detail-state="${state}">${rosterStateLabel[state]}</b> · Lv.${unit.growth.level} · HP ${resource.hp}/${stats.maxHp} · SP ${resource.sp}/${stats.maxSp}</p>
    ${state === 'DISPERSED' ? `<section class="nc-roster-reconstruct" aria-label="離散した個体の再構成">
      <p>安全点で同じ核から体を戻します。費用はかかりません。レベル・経験値・${hasTactics ? '作戦' : '方針'}を引き継ぎます。${deployedIds.includes(id) ? '出撃枠に入っています。' : '再構成すると出撃枠へ加えられます。'}</p>
      ${button('reconstruct', '同じ核から再構成する', { kind: 'RECONSTRUCT', individualId: id })}</section>` : ''}
    <p data-roster-role="${esc(undeadRoleLabel(unit.origin.speciesId))}">役割　${esc(undeadRoleLabel(unit.origin.speciesId))}${undeadRoleDetail(unit.origin.speciesId) ? '：' + esc(undeadRoleDetail(unit.origin.speciesId)) : ''}<br>固有技　${esc(abilityName(NecromanceRules.species(unit.origin.speciesId).abilityId))}</p>
    ${awakeningPanel(save,id,button)}
    ${undeadGrowthRules(save.rules.rulesetVersion) ? growthControls(save, id, button) : ''}
    ${hasTactics ? '' : `<label class="nc-roster-field">個体の方針
      ${selectField(field, '個体の方針', Object.entries(policyNames), policy)}</label>
    <small class="nc-roster-policy">現在の方針　${esc(policyNames[unit.policy])}。方針に合う有効な行動がない場合は通常攻撃などを使います。</small>
    ${button('policy', '選んだ方針を確定する', { kind: 'PREPARE_TACTICS', loadout: save.progression.training!.loadout, policies: { [id]: policy } },
      policy === unit.policy ? '別の方針を選ぶと確定できます。' : undefined)}`}
    <details><summary>種・個体育成・連結の内訳</summary>
      <p>個体 Lv.${unit.growth.level} / 経験値 ${unit.growth.xp}。${hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion) ? '' : '術者の死霊術 Lv.' + save.progression.necromancy.level + '。'}</p>
      <p>種と個体育成の基礎　HP ${base.base.maxHp} / 攻撃 ${base.base.atk} / 防御 ${base.base.def}。</p>
      <p>連結後の実効　HP ${base.effective.maxHp} / 攻撃 ${base.effective.atk} / 防御 ${base.effective.def}。連結は基礎へ一度だけ作用します。</p>
      ${equipmentActive(save) ? `<button type="button" data-tab="prep" data-prep-category="link" data-link-member="${esc(id)}">この個体で配分を比べる</button>` : ''}
      ${undeadGrowthRules(save.rules.rulesetVersion) ? '' : button('catch-up', '追いつき育成を確認・確定する', { kind: 'CATCH_UP', individualId: id },
        unit.growth.level >= NecromanceExecutionRules.catchUpLevel(save.progression.highestSafeDepth) ? '追いつき水準に到達済みです。' : undefined)}
    </details>
    <label class="nc-roster-field">比較対象${selectField('compare-' + id, '比較対象', compareOptions, other)}</label>
    ${other ? '<table class="nc-prep-table"><thead><tr><th>個体</th><th>HP</th><th>攻撃</th><th>防御</th><th>速度</th></tr></thead><tbody>' +
      statsRows(id) + statsRows(other) + '</tbody></table>' : ''}
  </section>`;
}

function slotRequirement(save: NecromanceSave, slot: number, compact = false) {
  for (const { region } of getRegisteredRegions()) {
    const rule = region.deploymentUnlocks.find(u => u.slots === slot);
    if (!rule || !isDefinitionAreaEnabledForVersion(rule.afterAreaClear, save.rules.rulesetVersion)) continue;
    const area = region.areas.find(a => a.areaId === rule.afterAreaClear);
    if (area) return compact ? area.label : region.label + '「' + area.label + '」を突破して帰還';
  }
  return compact ? '未対応' : 'この進行版では未対応';
}

function partyRoles(save: NecromanceSave, ids: readonly string[]) {
  const roles = ids.flatMap(id => {
    const u = save.actors.undeadById[id];
    return u && u.dispersedExpeditionId === null ? [undeadRoleLabel(u.origin.speciesId)] : [];
  });
  if (!roles.length) return '行動できる死霊は未配置';
  const missing = [
    !roles.some(role => role === '強打' || role === '追撃') && '攻め',
    !roles.includes('庇う') && '守り',
    !roles.some(role => role === '予兆妨害' || role === '着弾遅延') && '妨害',
  ].filter(Boolean);
  return missing.length ? '死霊に' + missing.join('・') + '役なし' : '死霊の攻め・守り・妨害が揃っています';
}

function renderRosterSwapScreen(save: NecromanceSave, values: Values, button: Button): string {
  const limit = necromanceDeploymentLimit(save);
  const { ownedIds, deployedIds } = save.ownership;
  const unitById = save.actors.undeadById;
  const heroId = save.identity.protagonistId;
  const heroStats = actorStats(save, heroId);
  const heroRes = save.inventory.resourcesByOwner[heroId];
  const heroLevel = save.progression.hero.level;
  const cap = necromanceEffectiveLevelCap(save);

  const requestedSlot = Number(values.swapSlot);
  const selectedSlotNum = requestedSlot >= 1 && requestedSlot <= limit ? requestedSlot : 1;
  const selectedSlotIdx = selectedSlotNum - 1;
  const currentSlotActorId = deployedIds[selectedSlotIdx];
  const currentSlotUnit = currentSlotActorId ? unitById[currentSlotActorId] : undefined;

  const reserveIds = ownedIds.filter(id => !deployedIds.includes(id));
  const selectableReserveIds = reserveIds.filter(id => unitById[id].dispersedExpeditionId === null);
  const defaultCandidate = selectableReserveIds[0] ?? (currentSlotActorId ? '__REMOVE__' : '');
  const selectedCandidate = values.swapCandidate !== undefined &&
    (values.swapCandidate === '__REMOVE__' && Boolean(currentSlotActorId) || selectableReserveIds.includes(values.swapCandidate))
    ? values.swapCandidate
    : defaultCandidate;

  const lockSummaryParts: string[] = [];
  if (limit < 2) lockSummaryParts.push('枠2：' + slotRequirement(save, 2));
  if (limit < 3) lockSummaryParts.push('枠3：' + slotRequirement(save, 3));

  const slotCardsHtml = [
    `<div class="nc-s2-card nc-s2-swap-slot is-hero" data-swap-slot-card="hero" aria-label="${esc(save.identity.name)}（固定・入れ替え不可）">
      <span class="nc-s2-swap-slot-top">Lv.${heroLevel} 固定</span>
      <div class="nc-s2-swap-slot-art">${s2HeroArtImg()}</div>
      <strong class="nc-s2-swap-slot-name">${esc(save.identity.name)}</strong>
      <div class="nc-s2-swap-slot-nums">
        <span><b>HP</b>${heroRes.hp}/${heroStats.maxHp}</span>
        <span><b>SP</b>${heroRes.sp}/${heroStats.maxSp}</span>
      </div>
    </div>`,
    ...([1, 2, 3] as const).map(slotNum => {
      const unlocked = slotNum <= limit;
      if (!unlocked) {
        return `<button type="button" class="nc-s2-card nc-s2-swap-slot is-locked" data-swap-slot-locked="${slotNum}" disabled aria-label="枠${slotNum} 未解禁">
          <span class="nc-s2-swap-slot-top">枠 ${slotNum}</span>
          <div class="nc-s2-swap-slot-art">${s2Icon('lock')}</div>
          <strong class="nc-s2-swap-slot-name">未解禁</strong>
          <div class="nc-s2-swap-slot-nums"><span>${esc(slotRequirement(save, slotNum, true))}</span></div>
        </button>`;
      }
      const actorId = deployedIds[slotNum - 1];
      const unit = actorId ? unitById[actorId] : undefined;
      const isSelected = slotNum === selectedSlotNum;
      if (!unit) {
        return `<button type="button" class="nc-s2-card nc-s2-swap-slot${isSelected ? ' is-selected' : ''}" data-swap-slot="${slotNum}" aria-pressed="${isSelected}">
          <span class="nc-s2-swap-slot-top">枠 ${slotNum}</span>
          <div class="nc-s2-swap-slot-art">${s2Icon('plus')}</div>
          <strong class="nc-s2-swap-slot-name">空き枠</strong>
          <div class="nc-s2-swap-slot-nums"><span>未配置</span></div>
        </button>`;
      }
      const st = actorStats(save, actorId);
      const res = save.inventory.resourcesByOwner[actorId];
      const dispersed = unit.dispersedExpeditionId !== null;
      return `<button type="button" class="nc-s2-card nc-s2-swap-slot${isSelected ? ' is-selected' : ''}" data-swap-slot="${slotNum}" aria-pressed="${isSelected}">
        <span class="nc-s2-swap-slot-top">枠 ${slotNum}${dispersed ? ' · 離散' : ''}</span>
        <div class="nc-s2-swap-slot-art">${s2UndeadArt(unit.origin.speciesId, dispersed ? 'dispersed' : 'deployed', unit.name)}</div>
        <strong class="nc-s2-swap-slot-name">${esc(formatUndeadDisplayName(save, actorId))}</strong>
        <div class="nc-s2-swap-slot-nums">
          <span><b>HP</b>${res.hp}/${st.maxHp}</span>
          <span><b>SP</b>${res.sp}/${st.maxSp}</span>
        </div>
      </button>`;
    }),
  ].join('');

  const reserveCardsHtml = reserveIds.map(id => {
    const unit = unitById[id];
    const dispersed = unit.dispersedExpeditionId !== null;
    const st = actorStats(save, id);
    const res = save.inventory.resourcesByOwner[id];
    const isSelected = selectedCandidate === id;
    const sigName = abilityName(NecromanceRules.species(unit.origin.speciesId).abilityId);
    const role = undeadRoleLabel(unit.origin.speciesId);
    return `<button type="button"
      class="nc-s2-card nc-s2-swap-candidate${isSelected ? ' is-selected' : ''}${dispersed ? ' is-locked' : ''}"
      data-swap-candidate="${esc(id)}"
      aria-pressed="${isSelected}"
      ${dispersed ? 'disabled aria-description="離散中のため配置できません。編成の詳細から再構成してください。"' : ''}>
      <span class="nc-s2-swap-candidate-art">${s2UndeadArt(unit.origin.speciesId, dispersed ? 'dispersed' : 'reserve', unit.name)}</span>
      <span class="nc-s2-swap-candidate-main">
        <strong>${esc(formatUndeadDisplayName(save, id))}</strong>
        <small>Lv.${unit.growth.level} · 役割 ${esc(role)} · ${esc(sigName)}${dispersed ? ' · 離散中（再構成後に配置可）' : ''}</small>
        ${undeadRoleDetail(unit.origin.speciesId) ? `<small data-swap-role-detail>${esc(undeadRoleDetail(unit.origin.speciesId))}</small>` : ''}
      </span>
      <span class="nc-s2-swap-candidate-vitals">
        <span><b>HP</b>${res.hp} / ${st.maxHp}</span>
        <span><b>SP</b>${res.sp} / ${st.maxSp}</span>
      </span>
      <span class="nc-s2-radio-mark" aria-hidden="true">${s2Icon('check')}</span>
    </button>`;
  }).join('');

  const removeOptionHtml = currentSlotUnit ? `<button type="button"
    class="nc-s2-card nc-s2-swap-candidate${selectedCandidate === '__REMOVE__' ? ' is-selected' : ''}"
    data-swap-candidate="__REMOVE__"
    aria-pressed="${selectedCandidate === '__REMOVE__'}">
    <span class="nc-s2-swap-candidate-art">${s2Icon('back')}</span>
    <span class="nc-s2-swap-candidate-main">
      <strong>枠 ${selectedSlotNum} から外す</strong>
      <small>${esc(formatUndeadDisplayName(save, currentSlotActorId!))}を控えに戻します</small>
    </span>
    <span class="nc-s2-swap-candidate-vitals"><span>控えへ</span></span>
    <span class="nc-s2-radio-mark" aria-hidden="true">${s2Icon('check')}</span>
  </button>` : '';

  let nextDeployedIds: string[] | undefined;
  let commitLabel = '死霊を入れ替える';
  let blockedReason: string | undefined;
  let previewHtml = '';

  if (selectedCandidate === '__REMOVE__' && currentSlotActorId && currentSlotUnit) {
    nextDeployedIds = deployedIds.filter(id => id !== currentSlotActorId);
    commitLabel = `枠 ${selectedSlotNum} から外す`;
    const curName = formatUndeadDisplayName(save, currentSlotActorId);
    previewHtml = `<article class="nc-s2-card nc-s2-swap-preview" data-swap-preview>
      <div class="nc-s2-swap-preview-head"><small>交代内容</small><span class="nc-s2-pill-badge">控えへ戻す</span></div>
      <div class="nc-s2-swap-preview-names"><span>${esc(curName)}</span><span class="nc-s2-skill-diff-arrow">→</span><span>空き枠</span></div>
      <p class="nc-s2-swap-preview-note">${esc(curName)}は控えに戻ります。設定済みの作戦はそのまま保持されます。</p>
    </article>`;
  } else if (selectedCandidate && unitById[selectedCandidate]) {
    const candUnit = unitById[selectedCandidate];
    const candStats = actorStats(save, selectedCandidate);
    const candName = formatUndeadDisplayName(save, selectedCandidate);
    const candRole = undeadRoleLabel(candUnit.origin.speciesId);
    if (currentSlotActorId && currentSlotUnit) {
      nextDeployedIds = deployedIds.map((id, idx) => idx === selectedSlotIdx ? selectedCandidate : id);
      commitLabel = '死霊を入れ替える';
      const curStats = actorStats(save, currentSlotActorId);
      const curName = formatUndeadDisplayName(save, currentSlotActorId);
      previewHtml = `<article class="nc-s2-card nc-s2-swap-preview" data-swap-preview>
        <div class="nc-s2-swap-preview-head"><small>交代内容</small><span class="nc-s2-pill-badge">${esc(candRole)}</span></div>
        <div class="nc-s2-swap-preview-names"><span>${esc(curName)}</span><span class="nc-s2-skill-diff-arrow">→</span><span>${esc(candName)}</span></div>
        <div class="nc-s2-swap-preview-stats">
          <span>攻撃力 ${curStats.atk} → ${statDeltaSpan(curStats.atk, candStats.atk)}</span>
          <span>防御力 ${curStats.def} → ${statDeltaSpan(curStats.def, candStats.def)}</span>
        </div>
        <p class="nc-s2-swap-preview-note">交代した${esc(curName)}は控えに戻ります。各死霊の作戦は個別に保存されたまま引き継がれます。</p>
      </article>`;
    } else {
      nextDeployedIds = [...deployedIds, selectedCandidate];
      commitLabel = `枠 ${selectedSlotNum} に配置する`;
      previewHtml = `<article class="nc-s2-card nc-s2-swap-preview" data-swap-preview>
        <div class="nc-s2-swap-preview-head"><small>交代内容</small><span class="nc-s2-pill-badge">${esc(candRole)}</span></div>
        <div class="nc-s2-swap-preview-names"><span>空き枠</span><span class="nc-s2-skill-diff-arrow">→</span><span>${esc(candName)}</span></div>
        <div class="nc-s2-swap-preview-stats">
          <span>攻撃力 <strong>${candStats.atk}</strong></span>
          <span>防御力 <strong>${candStats.def}</strong></span>
        </div>
        <p class="nc-s2-swap-preview-note">${esc(candName)}を枠${selectedSlotNum}に配置します。設定済みの作戦はそのまま引き継がれます。</p>
      </article>`;
    }
  } else {
    blockedReason = '入れ替える死霊を選んでください。';
    previewHtml = `<article class="nc-s2-card nc-s2-swap-preview" data-swap-preview>
      <div class="nc-s2-swap-preview-head"><small>交代内容</small></div>
      <p class="nc-s2-swap-preview-note">配置できる控えの死霊がいません。探索で魔物を死霊として迎えると入れ替えられます。</p>
    </article>`;
  }

  const swapOp: Operation = {
    kind: 'PREPARE',
    core: save.progression.core,
    deployedIds: nextDeployedIds ?? deployedIds,
  };
  const finalReason = blockedReason ?? unavailable(save, swapOp);

  return `<section class="nc-roster nc-s2-screen" data-s2-screen="party-swap" aria-label="死霊の入れ替え">
    ${s2Header({
      eyebrow: '拠点 · 編成',
      title: '死霊の入れ替え',
      backAttrs: 'data-roster-view="overview"',
      backLabel: '編成に戻る',
      metaHtml: `<span>出撃人数</span><strong>${1 + deployedIds.length} / ${1 + limit}</strong>`,
    })}
    ${s2SectionHead('交代する仲間', `${save.identity.name} ${s2LevelText(heroLevel, cap)} と死霊最大3体`)}
    <div class="nc-s2-swap-party-grid" role="group" aria-label="現在の編成">${slotCardsHtml}</div>
    ${lockSummaryParts.length ? `<p class="nc-s2-empty-note" data-swap-lock-note>${esc(lockSummaryParts.join(' / '))}</p>` : ''}
    ${s2SectionHead('控えの死霊', `交代先 枠${selectedSlotNum}`)}
    <div class="nc-s2-swap-list" role="radiogroup" aria-label="控えの死霊一覧">
      ${reserveCardsHtml || (!removeOptionHtml ? '<p class="nc-s2-card nc-s2-empty-note" data-swap-empty>控えの死霊はいません。</p>' : '')}
      ${removeOptionHtml}
    </div>
    ${previewHtml}
    ${nextDeployedIds ? `<p class="nc-s2-empty-note" data-party-role-preview>変更後　${esc(partyRoles(save, nextDeployedIds))}</p>` : ''}
    <div class="nc-s2-footer-actions">
      <button type="button" class="nc-s2-btn-secondary" data-roster-view="overview">キャンセル</button>
      ${button('swap-commit', commitLabel, swapOp, finalReason)}
    </div>
  </section>`;
}

export function rosterPreparation(save: NecromanceSave, values: Values, button: Button) {
  if (values.rosterView === 'swap') {
    return renderRosterSwapScreen(save, values, button);
  }
  const limit = necromanceDeploymentLimit(save);
  const { ownedIds, deployedIds } = save.ownership;
  const unitById = save.actors.undeadById;
  const heroId = save.identity.protagonistId;
  const heroStats = actorStats(save, heroId);
  const heroRes = save.inventory.resourcesByOwner[heroId];
  const heroLevel = save.progression.hero.level;
  const cap = necromanceEffectiveLevelCap(save);
  const hasTactics = hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion);
  const tacticsEnabled = hasTactics && atDepartureHub(save) && ownedIds.length > 0;
  const tacticsReason = !hasTactics
    ? '最新版で利用できます'
    : !atDepartureHub(save)
      ? '拠点で作戦を設定できます'
      : '死霊を獲得すると作戦を設定できます';

  const reserveIds = ownedIds.filter(id => !deployedIds.includes(id) && unitById[id].dispersedExpeditionId === null);
  const dispersedIds = ownedIds.filter(id => unitById[id].dispersedExpeditionId !== null);
  const reserveAllIds = ownedIds.filter(id => !deployedIds.includes(id));

  const heroCardHtml = `<article class="nc-s2-card nc-s2-unit-card is-hero" data-party-slot="hero" aria-label="${esc(save.identity.name)}（固定・入れ替え不可）">
    <div class="nc-s2-unit-card-top">
      <span class="nc-s2-slot-tag">固定</span>
      <span class="nc-s2-role-tag">勇者・死霊術師</span>
    </div>
    <div class="nc-s2-unit-art-frame">${s2HeroArtImg()}</div>
    <div class="nc-s2-unit-name-block">
      <strong>${esc(save.identity.name)}</strong>
      <small>${esc(s2LevelText(heroLevel, cap))}</small>
    </div>
    <div class="nc-s2-unit-meters">
      ${s2Meter('hp', heroRes.hp, heroStats.maxHp, '主人公のHP')}
      ${s2Meter('sp', heroRes.sp, heroStats.maxSp, '主人公のSP')}
    </div>
    <span class="nc-s2-unit-foot">主人公は入れ替え不可</span>
  </article>`;

  const undeadSlotCardsHtml = ([1, 2, 3] as const).map(slotNum => {
    const unlocked = slotNum <= limit;
    if (!unlocked) {
      const reason = slotRequirement(save, slotNum);
      return `<article class="nc-s2-card nc-s2-unit-card is-locked" data-party-slot="${slotNum}" data-slot-locked="true" aria-label="死霊枠${slotNum} ${esc(reason)}">
        <div class="nc-s2-unit-card-top">
          <span class="nc-s2-slot-tag">枠 ${slotNum}</span>
          <span class="nc-s2-role-tag">未解禁</span>
        </div>
        <div class="nc-s2-unit-art-frame">${s2Icon('lock')}</div>
        <div class="nc-s2-unit-name-block">
          <strong>枠 ${slotNum}</strong>
          <small>鍵がかかっています</small>
        </div>
        <span class="nc-s2-unit-foot">${esc(reason)}</span>
      </article>`;
    }
    const actorId = deployedIds[slotNum - 1];
    const unit = actorId ? unitById[actorId] : undefined;
    if (!unit) {
      return `<button type="button" class="nc-s2-card nc-s2-unit-card is-empty" data-party-slot="${slotNum}" data-roster-open-swap="${slotNum}" data-slot-state="empty">
        <div class="nc-s2-unit-card-top">
          <span class="nc-s2-slot-tag">枠 ${slotNum}</span>
          <span class="nc-s2-role-tag">空き</span>
        </div>
        <div class="nc-s2-unit-art-frame">${s2Icon('plus')}</div>
        <div class="nc-s2-unit-name-block">
          <strong>空き枠</strong>
          <small>タップで配置</small>
        </div>
        <span class="nc-s2-unit-foot">控えの死霊を配置できます</span>
      </button>`;
    }
    const st = actorStats(save, actorId);
    const res = save.inventory.resourcesByOwner[actorId];
    const dispersed = unit.dispersedExpeditionId !== null;
    const role = undeadRoleLabel(unit.origin.speciesId);
    return `<button type="button" class="nc-s2-card nc-s2-unit-card${dispersed ? ' is-dispersed' : ''}" data-party-slot="${slotNum}" data-roster-open-swap="${slotNum}" data-slot-state="${dispersed ? 'dispersed' : 'filled'}">
      <div class="nc-s2-unit-card-top">
        <span class="nc-s2-slot-tag">枠 ${slotNum}</span>
        <span class="nc-s2-role-tag">${esc(dispersed ? '離散中' : role)}</span>
      </div>
      <div class="nc-s2-unit-art-frame">${s2UndeadArt(unit.origin.speciesId, dispersed ? 'dispersed' : 'deployed', unit.name)}</div>
      <div class="nc-s2-unit-name-block">
        <strong>${esc(formatUndeadDisplayName(save, actorId))}</strong>
        <small>Lv.${unit.growth.level}</small>
      </div>
      <div class="nc-s2-unit-meters">
        ${s2Meter('hp', res.hp, st.maxHp, `${unit.name}のHP`)}
        ${s2Meter('sp', res.sp, st.maxSp, `${unit.name}のSP`)}
      </div>
      <span class="nc-s2-unit-foot">タップで入れ替え</span>
    </button>`;
  }).join('');

  const inspectedId = values.rosterId && ownedIds.includes(values.rosterId) ? values.rosterId : '';
  const detailHtml = inspectedId ? renderRosterDetailPanel(save, values, button, inspectedId) : '';

  const growth = undeadGrowthRules(save.rules.rulesetVersion);
  const filter = growth ? values.undeadFilter ?? 'すべて' : 'すべて';
  const enabled = hasUndeadAwakening(save.rules.rulesetVersion);
  const awakening = save.progression.awakening;
  const labels = ['すべて', '出撃中', '攻撃', '護り', '妨害', ...(enabled ? ['覚醒候補','固有種'] : []), 'お気に入り'];
  const filtered = ownedIds.filter(id => {
    const unit = unitById[id];
    const skill = NecromanceRules.species(unit.origin.speciesId).abilityId;
    const role = ['NRA_AEGIS','NRA_CARAPACE'].includes(skill) ? '護り' : ['NRA_ADHERE','NRA_DISRUPT'].includes(skill) ? '妨害' : '攻撃';
    if (filter === '覚醒候補') return Boolean(awakeningOffer(save,id));
    if (filter === '固有種') return 'encounter' in (undeadProfile(save,id) ?? {});
    return filter === 'すべて' || filter === role || (filter === 'お気に入り' && unit.favorite) || (filter === '出撃中' && deployedIds.includes(id));
  });
  const filters = growth && ownedIds.length ? `<div class="nu-filter" aria-label="死霊の絞り込み">${labels.map(label =>
    `<button type="button" data-undead-filter="${label}" aria-pressed="${filter === label}">${label}</button>`).join('')}</div>` : '';
  const reserveChipsHtml = ownedIds.length
    ? `<div class="nc-s2-reserve-chips" aria-label="所持死霊の詳細確認">${filtered.map(id => {
      const unit = unitById[id];
      const dispersed = unit.dispersedExpeditionId !== null;
      const deployed = deployedIds.includes(id);
      const profile = undeadProfile(save,id);
      const unitState = awakening?.units[id];
      const progress = !profile || !awakening ? '' : unitState?.awakened ? '覚醒済' : (unitState?.points ?? 0) + '/' + awakeningCost + ' pt';
      const stateText = dispersed ? '離散中' : deployed ? '出撃中' : '控え';
      return `<button type="button" class="nc-s2-reserve-chip" data-roster-inspect="${esc(id)}" aria-pressed="${inspectedId === id}">
        ${s2UndeadArt(unit.origin.speciesId, dispersed ? 'dispersed' : deployed ? 'deployed' : 'reserve')}
        <span>${unit.favorite ? 'お気に入り · ' : ''}${esc(formatUndeadDisplayName(save, id))} <small>Lv.${unit.growth.level} · ${esc(undeadRoleLabel(unit.origin.speciesId))} · ${stateText}</small></span>
        ${progress ? `<span class="nu-points" data-ready="${!!awakeningOffer(save,id)}">${progress}<small>${unitState?.awakened ? esc(profile!.name) : awakeningOffer(save,id) ? '覚醒可能' : ''}</small></span>` : ''}
      </button>`;
    }).join('')}</div>`
    : '';

  const swapDisabled = ownedIds.length === 0;
  const swapDisabledReason = '所持している死霊がいません';

  return `<section class="nc-roster nc-s2-screen" data-s2-screen="party" aria-label="死霊の編成">
    ${s2Header({
      eyebrow: '拠点 · パーティ管理',
      title: '編成',
      backAttrs: 'data-tab="home"',
      backLabel: '拠点に戻る',
      metaHtml: `<span>出撃人数</span><strong>${1 + deployedIds.length} / ${1 + limit}</strong>`,
    })}
    ${s2SectionHead('隊列', `主人公＋死霊最大3体（現在${limit}枠解禁）`)}
    <p class="nc-s2-empty-note" data-party-roles>${esc(partyRoles(save, deployedIds))}</p>
    <div class="nc-s2-party-grid" role="group" aria-label="出撃パーティ4枠">
      ${heroCardHtml}
      ${undeadSlotCardsHtml}
    </div>
    ${renderPreparationComparisonCard(save)}
    <section class="nc-s2-card nc-s2-reserve-card" data-roster-reserve-summary aria-label="控えの死霊">
      <div class="nc-s2-reserve-head">
        <strong>${growth ? '所持死霊 ' + ownedIds.length + ' / ' + undeadCapacity(save.rules.rulesetVersion) : '控えの死霊'}</strong>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <span class="nc-s2-pill-badge" data-reserve-count="${reserveIds.length}">控え ${reserveIds.length}体</span>
          ${dispersedIds.length ? `<span class="nc-s2-pill-badge is-warn" data-dispersed-count="${dispersedIds.length}">離散中 ${dispersedIds.length}体</span>` : ''}
        </div>
      </div>
      ${reserveAllIds.length === 0
        ? '<p class="nc-s2-empty-note" data-reserve-empty>控えの死霊はいません。探索で魔物を倒すと死霊として迎えられます。</p>'
        : '<p class="nc-s2-empty-note">死霊の枠をタップすると入れ替え画面を開きます。下の個体名から詳細・再構成を確認できます。</p>'}
      ${dispersedIds.length ? '<p class="nc-s2-empty-note" style="color:var(--s2-danger)">離散中の死霊がいます。下の個体を選んで安全点で再構成してください。</p>' : ''}
      ${enabled && ownedIds.length ? `<p class="nu-note">${!awakening ? '覚醒は深度6突破・帰還で解放' : awakening.free ? '初回無料 1体　' + awakeningCost + 'ptの個体はポイント優先' : '覚醒ptは戦闘で貢献して帰還すると獲得'}</p>` : ''}
      ${filters}
      ${ownedIds.length && !filtered.length ? '<p>条件に合う死霊はいません。</p>' : ''}
      ${reserveChipsHtml}
    </section>
    ${detailHtml}
    <div class="nc-s2-footer-actions">
      <div class="nc-s2-btn-wrap">
        <button type="button" class="nc-s2-btn-secondary" data-roster-view="swap"${swapDisabled ? ` disabled aria-description="${swapDisabledReason}"` : ''}>死霊を入れ替え</button>
        ${swapDisabled ? `<small class="nc-s2-btn-reason">${swapDisabledReason}</small>` : ''}
      </div>
      <div class="nc-s2-btn-wrap">
        <button type="button" class="nc-s2-btn-primary" data-tab="tactics"${tacticsEnabled ? '' : ` disabled aria-description="${esc(tacticsReason)}"`}>作戦を設定</button>
        ${tacticsEnabled ? '' : `<small class="nc-s2-btn-reason">${esc(tacticsReason)}</small>`}
      </div>
    </div>
  </section>`;
}
