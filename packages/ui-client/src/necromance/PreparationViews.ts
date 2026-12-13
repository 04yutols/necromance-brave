import {
  necromanceDeploymentLimit,
  necromanceEffectiveLevelCap,
  necromanceEquipmentUpgrade,
  isNecromanceShopSlotUnlocked,
  necromanceShopPreview,
  resolveNecromanceUpgradeAreaId,
  actorStats,
  actorStats18,
} from '@necromance/core-runtime';
import {
  hasNecromanceAntiPassive, NECROMANCE_EQUIPMENT_ANTI_PASSIVE_VERSION,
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
} from '@necromance/cardinal-engine';
import type {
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
import { selectField, selectedValue, policyNames, abilityName } from './TacticalBattle.js';
import { RosterBinderComponent, rosterStateLabel } from './components/RosterBinderComponent.js';
import {
  EQUIPMENT_PASSIVE_INACTIVE_NOTE,
  EQUIPMENT_PASSIVE_NAMES,
  EQUIPMENT_RARITY_LABELS,
  EQUIPMENT_SLOT_LABELS,
  EQUIPMENT_STAT_LABELS,
  areEquipmentPassivesActive,
  collectActivePassives,
  displayEquipmentItemStats,
  equipmentGrowthLabel,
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

const amount = (key: NecromanceStatKey18, n: number) => formatEquipmentStatAmount(key, n);

function statTable(current: NecromanceStats18, candidate: NecromanceStats18, labels = ['現在', '比較先'], rulesetVersion?: string) {
  return `<table class="nc-prep-table"><thead><tr><th>能力</th><th>${esc(labels[0])}</th><th>${esc(labels[1])}</th></tr></thead><tbody>${visibleEquipmentStatKeys(rulesetVersion).map(key =>
    `<tr><th scope="row">${EQUIPMENT_STAT_LABELS[key]}</th><td>${amount(key, current[key])}</td><td>${amount(key, candidate[key])}${candidate[key] !== current[key] ? ' (' + formatEquipmentStatDelta(key, candidate[key] - current[key]) + ')' : ''}</td></tr>`,
  ).join('')}</tbody></table>`;
}

function statDeltaTable(
  current: NecromanceStats18,
  candidate: NecromanceStats18,
  slot: NecromanceEquipmentSlot,
  labels: [string, string],
  limit?: number,
  rulesetVersion?: string,
) {
  const ordered = [...new Set([...equipmentSlotPriorityStats(slot, rulesetVersion), ...visibleEquipmentStatKeys(rulesetVersion)])];
  const relevant = ordered.filter(key => current[key] !== candidate[key]);
  const shown = limit ? relevant.slice(0, limit) : relevant;
  if (!shown.length) {
    return '<p class="nc-gear-same-note">能力値に変化はありません。</p>';
  }
  return `<table class="nc-gear-deltas" aria-label="主な能力差">
    <thead><tr><th scope="col">能力</th><th scope="col">${esc(labels[0])}</th><th scope="col">${esc(labels[1])}</th><th scope="col">差</th></tr></thead>
    <tbody>${shown.map(key => {
      const delta = candidate[key] - current[key];
      const cls = delta > 0 ? 'is-pos' : delta < 0 ? 'is-neg' : 'is-eq';
      return `<tr data-gear-stat="${key}">
        <th scope="row">${EQUIPMENT_STAT_LABELS[key]}</th>
        <td>${amount(key, current[key])}</td>
        <td>${amount(key, candidate[key])}</td>
        <td class="${cls}" data-gear-delta="${delta}">${formatEquipmentStatDelta(key, delta)}</td>
      </tr>`;
    }).join('')}</tbody>
  </table>`;
}

function itemStatsList(item: NecromanceEquipmentItem, rulesetVersion?: string) {
  const stats = displayEquipmentItemStats(item, rulesetVersion);
  const ordered = [...new Set([...equipmentSlotPriorityStats(item.slot, rulesetVersion), ...visibleEquipmentStatKeys(rulesetVersion)])];
  const rows = ordered.filter(key => stats[key] !== 0);
  if (!rows.length) return '<p class="nc-gear-same-note">補正値はありません。</p>';
  return `<dl class="nc-gear-stat-list">${rows.map(key =>
    `<div><dt>${EQUIPMENT_STAT_LABELS[key]}</dt><dd>${amount(key, stats[key])}</dd></div>`,
  ).join('')}</dl>`;
}

const forgeResource = (col: number, remnants: number) => `${col.toLocaleString('ja-JP')} Col / 研究残滓 ${remnants}`;
const forgeWallet = ({ col, researchRemnants }: NecromanceSave['inventory']['wallet']) => forgeResource(col, researchRemnants);
const isShopRebuild = (item: NecromanceEquipmentItem, next?: NecromanceEquipmentItem) =>
  item.equipmentClass === 'WORN' && next?.equipmentClass === 'SHOP';

const forgeTarget = (item: NecromanceEquipmentItem, next?: NecromanceEquipmentItem) =>
  `<p class="nc-forge-target"><strong>${esc(item.name)}</strong> +${item.plusLevel}${next ? ` → ${isShopRebuild(item, next) ? esc(next.name) + ' ' : ''}+${next.plusLevel}` : ''}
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
    const uniqueWarn = isUnique
      ? `<p class="nc-forge-unique-warn" data-unique-dismantle-warn>警告：これは「${EQUIPMENT_RARITY_LABELS.FLOOR_UNIQUE}」レア度の希少な武具です。分解すると完全に失われ、元に戻せません。本当に「${EQUIPMENT_RARITY_LABELS.FLOOR_UNIQUE}」武具を分解しますか？</p>`
      : '';
    contentHtml = forgeTarget(item) + uniqueWarn +
      `<p>分解すると、この武具は所持品からなくなります。</p>
      <dl><div><dt>レア度</dt><dd><span class="nc-rarity-badge" data-rarity="${item.rarity}">${EQUIPMENT_RARITY_LABELS[item.rarity]}</span></dd></div>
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
  return hasNecromanceAntiPassive(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_ANTI_PASSIVE_VERSION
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

function renderEquipmentUnlockGuidance(save: NecromanceSave, button: Button, heading: string, actionLabel: string) {
  const equipmentVersion = resolveEquipmentUpgradeVersion(save.rules.rulesetVersion);
  const target = { kind: 'UPGRADE_EXECUTION', rulesetVersion: equipmentVersion } as const;
  const supported = isNecromanceSupplyContactVersion(save.rules.rulesetVersion) || canUpgradeNecromanceCampaign(save.rules.rulesetVersion, equipmentVersion);
  const atBase = save.expedition.siteId === 'B0' && !save.campaign?.active;
  const firstReturn = Boolean(save.story?.results.NBO_RETURN);
  const weapon = actorStats(save, save.identity.protagonistId);
  const available = atBase && firstReturn && supported;
  const status = !firstReturn ? '崩落街道の調査を終えて拠点に帰ると、武具の変更・鍛冶・店が使えるようになります。' :
    !atBase ? '縁辺の拠点へ帰還すると、武具の変更と鍛冶を始められます。' :
    !supported ? 'この保存では、先に拠点で冒険の最新版に切り替えてください。' :
    save.inventory.equipment ? '手持ちの武具を使って、装備の変更と鍛冶を始められます。' : '武具を使えるようにして、最初の武具5点を受け取れます。';
  return `<section class="nc-forge" aria-label="武具の案内">
      <h2>${esc(heading)}</h2>
      <p>現在の武器は深度 ${save.inventory.weapon.depth}。主人公の攻撃 ${weapon.atk}。</p>
      <p>${status}</p>
      ${available ? `<details><summary>引き継ぐ内容を確認</summary>
        <p>切替前の保存を保管し、所持個体・育成・調査の進捗を引き継ぎます。離散していない本人と死霊のHP/SPを上限へ整えます。</p>
        </details>${button('enable-equipment', actionLabel, target)}` : ''}
      </section>`;
}

function renderModeTabs(mode: GearMode) {
  const modes: readonly [GearMode, string][] = [
    ['equip', '装備'],
    ['forge', '鍛冶'],
    ['shop', '店'],
  ];
  return `<div class="nc-gear-modes" role="tablist" aria-label="武具の操作モード">${modes.map(([id, label]) =>
    `<button type="button" role="tab" data-gear-mode="${id}" aria-selected="${mode === id}" class="${mode === id ? 'is-active' : ''}">${label}</button>`,
  ).join('')}</div>`;
}

function renderSilhouetteSlots(
  save: NecromanceSave,
  mode: 'equip' | 'forge',
  highlightedSlot?: NecromanceEquipmentSlot,
) {
  const eq = save.inventory.equipment!;
  const renderSlotBtn = (slot: NecromanceEquipmentSlot, areaClass: string) => {
    const item = eq.items.find(i => i.id === eq.equipped[slot])!;
    const unlocked = isNecromanceShopSlotUnlocked(save, slot);
    const unlockBoss = equipmentUnlockBossLabel(slot);
    const justEquipped = mode === 'equip' && highlightedSlot === slot;
    const count = eq.items.filter(i => i.slot === slot).length;
    return `<button type="button"
      class="nc-silhouette-slot ${areaClass}${!unlocked ? ' is-locked' : ''}${justEquipped ? ' is-just-equipped' : ''}"
      data-gear-open-slot="${slot}"
      data-rarity="${item.rarity}"
      data-slot-locked="${!unlocked}"
      ${justEquipped ? 'data-just-equipped="true"' : ''}>
      <span class="nc-slot-head">
        <span class="nc-slot-label">${EQUIPMENT_SLOT_LABELS[slot]}</span>
        <span class="nc-slot-count">${count}点</span>
      </span>
      <strong class="nc-slot-item-name">${esc(item.name)} <span class="nc-slot-plus">+${item.plusLevel}</span></strong>
      ${justEquipped ? '<small class="nc-slot-equipped-flash">装着しました</small>' : ''}
      ${!unlocked
        ? `<small class="nc-slot-lock-cond">${esc(unlockBoss)}撃破で解放</small>`
        : `<small class="nc-slot-rarity-meta" data-rarity="${item.rarity}">${EQUIPMENT_RARITY_LABELS[item.rarity]} · ${equipmentGrowthLabel(item)}</small>`}
    </button>`;
  };

  return `<section class="nc-silhouette-stage" aria-label="${mode === 'forge' ? '鍛冶する部位を選ぶ' : '装備スロット'}">
    ${renderSlotBtn('HEAD', 'slot-head')}
    ${renderSlotBtn('WEAPON', 'slot-weapon')}
    <div class="nc-silhouette-hero" aria-hidden="true">${openingHeroPortrait(save)}</div>
    ${renderSlotBtn('BODY', 'slot-body')}
    ${renderSlotBtn('ARM', 'slot-arm')}
    ${renderSlotBtn('ACCESSORY', 'slot-accessory')}
  </section>`;
}

function renderHeroStatsAndPassives(save: NecromanceSave) {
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

  return `<section class="nc-gear-stats-panel" aria-label="${passivesActive ? '主人公の能力値と発動中の固有特性' : '主人公の能力値'}">
    <dl class="nc-gear-summary-grid">${summaryRows.map(([label, val]) =>
      `<div><dt>${label}</dt><dd>${val}</dd></div>`,
    ).join('')}</dl>
    ${passivesActive ? `<div class="nc-gear-active-passives" aria-label="発動中の固有特性">
      <h3>発動中の固有特性</h3>
      ${activePassives.length
        ? `<ul>${activePassives.map(p => `<li data-active-passive="${p}">${esc(formatEquipmentPassive(p, save.rules.rulesetVersion))}</li>`).join('')}</ul>`
        : '<p class="nc-gear-empty-passive">発動中の固有特性はありません</p>'}
    </div>` : ''}
    <details class="nc-gear-all-stats">
      <summary>${passivesActive ? '詳細（全能力・装備と特性込み）' : '詳細（全能力・装備込み）'}</summary>
      <dl class="nc-gear-all-stats-grid">${visibleEquipmentStatList(save.rules.rulesetVersion).map(({ key, label }) =>
        `<div><dt>${label}</dt><dd>${amount(key, hero18[key])}</dd></div>`,
      ).join('')}</dl>
    </details>
  </section>`;
}

function renderItemCardList(
  items: readonly NecromanceEquipmentItem[],
  equippedId: string,
  selectedId: string,
) {
  return `<div class="nc-gear-card-list" role="listbox" aria-label="所持武具一覧">${items.map(item => {
    const equipped = item.id === equippedId;
    const selected = item.id === selectedId;
    const growth = equipmentGrowthLabel(item);
    return `<button type="button"
      class="nc-gear-card${selected ? ' is-selected' : ''}${equipped ? ' is-equipped' : ''}"
      data-gear-select-item="${esc(item.id)}"
      data-rarity="${item.rarity}"
      aria-pressed="${selected}">
      <span class="nc-gear-card-top">
        <span class="nc-rarity-badge" data-rarity="${item.rarity}">${EQUIPMENT_RARITY_LABELS[item.rarity]}</span>
        ${equipped ? '<span class="nc-gear-equipped-tag">装着中</span>' : ''}
        <span class="nc-gear-growth-tag">${growth}</span>
      </span>
      <strong class="nc-gear-card-name">${esc(item.name)} <span class="nc-gear-card-plus">+${item.plusLevel}</span></strong>
    </button>`;
  }).join('')}</div>`;
}

function renderEquipSlotView(save: NecromanceSave, values: Values, button: Button) {
  const eq = save.inventory.equipment!;
  const slot = (NECROMANCE_EQUIPMENT_SLOTS.includes(values.equipmentSlot as NecromanceEquipmentSlot)
    ? values.equipmentSlot
    : 'WEAPON') as NecromanceEquipmentSlot;
  const current = eq.items.find(i => i.id === eq.equipped[slot])!;
  const sorted = sortEquipmentSlotItems(eq.items.filter(i => i.slot === slot), current.id);
  const selected = sorted.find(i => i.id === values.gearSelectedItem) ?? current;
  const areaId = resolveNecromanceUpgradeAreaId(save);
  const maxPlus = Equipment.maxPlusFor(selected, save.rules.rulesetVersion, areaId);
  const growth = equipmentGrowthLabel(selected);
  const passivesActive = areEquipmentPassivesActive(save.rules.rulesetVersion);
  const duplicatePassive = isPassiveActiveInOtherSlot(eq.items, eq.equipped, slot, selected.signaturePassive, save.rules.rulesetVersion);
  const unlocked = isNecromanceShopSlotUnlocked(save, slot);

  return `<section class="nc-gear-slot-view" data-gear-slot="${slot}" aria-label="${EQUIPMENT_SLOT_LABELS[slot]}の装備選択">
    <div class="nc-gear-slot-header">
      <button type="button" class="nc-gear-back" data-gear-back>シルエットへ戻る</button>
      <h2>${EQUIPMENT_SLOT_LABELS[slot]} <small>${sorted.length}点</small></h2>
    </div>
    ${!unlocked ? `<p class="nc-gear-lock-banner">未解放部位（店の解放条件：${esc(equipmentUnlockBossLabel(slot))}撃破）</p>` : ''}
    ${renderItemCardList(sorted, current.id, selected.id)}
    <section class="nc-gear-detail" data-rarity="${selected.rarity}" aria-label="選択した武具の詳細">
      <header class="nc-gear-detail-head">
        <h3>${esc(selected.name)}</h3>
        <div class="nc-gear-detail-badges">
          <span class="nc-rarity-badge" data-rarity="${selected.rarity}">${EQUIPMENT_RARITY_LABELS[selected.rarity]}</span>
          <span class="nc-gear-growth-tag">${growth}</span>
          <span class="nc-gear-plus-tag">強化 +${selected.plusLevel} / 上限 +${maxPlus}</span>
        </div>
      </header>
      ${selected.signaturePassive ? `<p class="nc-gear-passive-line${passivesActive ? '' : ' is-inactive'}" data-gear-passive="${selected.signaturePassive}" data-gear-passive-active="${passivesActive}">
        固有特性：<strong>${esc(passivesActive ? formatEquipmentPassive(selected.signaturePassive, save.rules.rulesetVersion) : EQUIPMENT_PASSIVE_NAMES[selected.signaturePassive])}</strong>
        ${!passivesActive ? `<span class="nc-gear-passive-inactive">（${EQUIPMENT_PASSIVE_INACTIVE_NOTE}）</span>` : ''}
        ${duplicatePassive ? '<span class="nc-gear-passive-dup">すでに発動中（重複しない）</span>' : ''}
      </p>` : ''}
      <div class="nc-gear-detail-block">
        <h4>武具の能力値</h4>
        ${itemStatsList(selected, save.rules.rulesetVersion)}
      </div>
      <div class="nc-gear-detail-block">
        <h4>装着中との差分</h4>
        ${selected.id === current.id
          ? '<p class="nc-gear-same-note">現在装着中の武具です。</p>'
          : statDeltaTable(displayEquipmentItemStats(current, save.rules.rulesetVersion), displayEquipmentItemStats(selected, save.rules.rulesetVersion), slot, ['装着中', '選択中'], undefined, save.rules.rulesetVersion)}
      </div>
      <div class="nc-gear-detail-actions">
        ${selected.id === current.id
          ? '<button type="button" class="nc-gear-primary-btn" disabled>装着中</button>'
          : button('equip-item', '装着する', { kind: 'EQUIP_ITEM', itemId: selected.id })}
      </div>
    </section>
  </section>`;
}

function renderForgeSlotView(save: NecromanceSave, values: Values, button: Button) {
  const eq = save.inventory.equipment!;
  const slot = (NECROMANCE_EQUIPMENT_SLOTS.includes(values.equipmentSlot as NecromanceEquipmentSlot)
    ? values.equipmentSlot
    : 'WEAPON') as NecromanceEquipmentSlot;
  const current = eq.items.find(i => i.id === eq.equipped[slot])!;
  const sorted = sortEquipmentSlotItems(eq.items.filter(i => i.slot === slot), current.id);
  const selected = sorted.find(i => i.id === values.gearSelectedItem) ?? current;
  const areaId = resolveNecromanceUpgradeAreaId(save);
  const maxPlus = Equipment.maxPlusFor(selected, save.rules.rulesetVersion, areaId);
  const growth = equipmentGrowthLabel(selected);
  const passivesActive = areEquipmentPassivesActive(save.rules.rulesetVersion);
  const unlocked = isNecromanceShopSlotUnlocked(save, slot);
  const isEquipped = selected.id === current.id;

  let upgrade: ReturnType<typeof necromanceEquipmentUpgrade> | undefined;
  let atMaxPlus = false;
  try {
    upgrade = necromanceEquipmentUpgrade(save, selected);
  } catch (error) {
    if (diagnostic(error) === 'EQUIPMENT_MAX_PLUS') atMaxPlus = true;
    else throw error;
  }
  const rebuild = Boolean(upgrade && isShopRebuild(selected, upgrade.upgraded));
  const dismantleGain = Equipment.dismantleValue(selected);

  return `<section class="nc-gear-slot-view" data-gear-slot="${slot}" aria-label="${EQUIPMENT_SLOT_LABELS[slot]}の鍛冶">
    <div class="nc-gear-slot-header">
      <button type="button" class="nc-gear-back" data-gear-back>シルエットへ戻る</button>
      <h2>${EQUIPMENT_SLOT_LABELS[slot]}の鍛冶 <small>${sorted.length}点</small></h2>
    </div>
    ${!unlocked ? `<p class="nc-gear-lock-banner">未解放部位（店の解放条件：${esc(equipmentUnlockBossLabel(slot))}撃破）</p>` : ''}
    ${renderItemCardList(sorted, current.id, selected.id)}
    <section class="nc-gear-detail nc-forge-detail" data-rarity="${selected.rarity}" aria-label="鍛冶の詳細">
      <header class="nc-gear-detail-head">
        <h3>${esc(selected.name)}</h3>
        <div class="nc-gear-detail-badges">
          <span class="nc-rarity-badge" data-rarity="${selected.rarity}">${EQUIPMENT_RARITY_LABELS[selected.rarity]}</span>
          <span class="nc-gear-growth-tag">${growth}</span>
          <span class="nc-gear-plus-tag">強化 +${selected.plusLevel} / 上限 +${maxPlus}</span>
        </div>
      </header>
      ${selected.signaturePassive ? `<p class="nc-gear-passive-line${passivesActive ? '' : ' is-inactive'}" data-gear-passive="${selected.signaturePassive}" data-gear-passive-active="${passivesActive}">
        固有特性：<strong>${esc(passivesActive ? formatEquipmentPassive(selected.signaturePassive, save.rules.rulesetVersion) : EQUIPMENT_PASSIVE_NAMES[selected.signaturePassive])}</strong>
        ${!passivesActive ? `<span class="nc-gear-passive-inactive">（${EQUIPMENT_PASSIVE_INACTIVE_NOTE}）</span>` : ''}
      </p>` : ''}
      ${atMaxPlus ? `
        <div class="nc-gear-detail-block nc-forge-cap-box">
          <p class="nc-gear-cap-reason" data-forge-cap-reason>この地域では上限です（+${selected.plusLevel} / 上限 +${maxPlus}）。</p>
          <button type="button" class="nc-gear-primary-btn" disabled>強化する</button>
        </div>
      ` : upgrade ? `
        <div class="nc-gear-detail-block">
          <h4>${rebuild ? '店売りの武具へ作り直す' : `強化（+${selected.plusLevel} → +${upgrade.cost.nextPlusLevel}）`}</h4>
          ${rebuild ? `<p class="nc-forge-rebuild-target" data-forge-rebuild-target>作り直し先：<strong>${esc(upgrade.upgraded.name)} +${upgrade.upgraded.plusLevel}</strong></p>` : ''}
          <dl class="nc-forge-cost-list">
            <div><dt>1回の費用</dt><dd data-forge-cost>${forgeResource(upgrade.cost.col, upgrade.cost.remnants)}</dd></div>
            <div><dt>現在の所持</dt><dd data-forge-balance>${forgeWallet(save.inventory.wallet)}</dd></div>
          </dl>
          ${statDeltaTable(displayEquipmentItemStats(selected, save.rules.rulesetVersion), displayEquipmentItemStats(upgrade.upgraded, save.rules.rulesetVersion), slot, ['現在', rebuild ? '作り直し後' : '強化後'], undefined, save.rules.rulesetVersion)}
          <div class="nc-gear-detail-actions">
            ${rebuild
              ? `<button type="button" class="nc-gear-primary-btn" data-forge-action="UPGRADE_ITEM" data-forge-item="${esc(selected.id)}">作り直す</button>`
              : button(
                  'forge-upgrade',
                  `強化する（+${upgrade.cost.nextPlusLevel}）`,
                  { kind: 'UPGRADE_ITEM', itemId: selected.id },
                )}
          </div>
        </div>
      ` : ''}
      <div class="nc-gear-detail-block nc-forge-dismantle-box">
        <h4>分解</h4>
        <p class="nc-forge-dismantle-gain">分解で獲得：${forgeResource(dismantleGain.col, dismantleGain.remnants)}</p>
        ${isEquipped
          ? '<button type="button" class="nc-gear-dismantle-btn" disabled>分解する</button><small class="nc-gear-dismantle-note">装着中の武具は分解できません。</small>'
          : `<button type="button" class="nc-gear-dismantle-btn" data-forge-action="DISMANTLE_ITEM" data-forge-item="${esc(selected.id)}">分解する</button>`}
      </div>
    </section>
  </section>`;
}

function renderShopMode(save: NecromanceSave, values: Values, button: Button) {
  if (!hasNecromanceEquipmentStage2(save.rules.rulesetVersion)) {
    return '<section class="nc-gear-shop-notice" aria-label="武具店"><p>この保存の実行版では店を利用できません。</p></section>';
  }
  const atBase = save.expedition.siteId === 'B0' && !save.campaign?.active;
  if (!atBase) {
    return '<section class="nc-gear-shop-notice" aria-label="武具店"><p>縁辺の拠点へ帰還すると、店で通常品を購入できます。</p></section>';
  }
  const eq = save.inventory.equipment!;
  const slot = (NECROMANCE_EQUIPMENT_SLOTS.includes(values.shopSlot as NecromanceEquipmentSlot)
    ? values.shopSlot
    : 'WEAPON') as NecromanceEquipmentSlot;
  const areaId = resolveNecromanceUpgradeAreaId(save);
  const slotUnlocked = isNecromanceShopSlotUnlocked(save, slot);
  const unlockBoss = equipmentUnlockBossLabel(slot);
  const full = eq.items.length >= necromanceEquipmentTuning.maxInventoryItems;
  const boughtItem = values.lastBoughtItemId ? eq.items.find(i => i.id === values.lastBoughtItemId) : undefined;

  const statusBar = `<div class="nc-gear-wallet-bar" data-shop-wallet>
    <span>所持 <strong>${save.inventory.wallet.col.toLocaleString('ja-JP')} Col</strong></span>
    <span>所持品 <strong>${eq.items.length} / ${necromanceEquipmentTuning.maxInventoryItems}</strong> 枠</span>
  </div>`;

  const postPurchase = boughtItem ? `<div class="nc-shop-bought-banner" data-shop-bought>
    <p>「${esc(boughtItem.name)}」を購入し、所持品に入れました。</p>
    <button type="button" class="nc-shop-equip-shortcut" data-gear-goto-equip="${esc(boughtItem.id)}" data-gear-goto-slot="${boughtItem.slot}">装着する</button>
  </div>` : '';

  const slotButtons = NECROMANCE_EQUIPMENT_SLOTS.map(s => {
    const unlocked = isNecromanceShopSlotUnlocked(save, s);
    return `<button type="button"
      class="nc-shop-slot-btn${!unlocked ? ' is-locked' : ''}"
      data-shop-slot="${s}"
      aria-pressed="${s === slot}"
      data-shop-locked="${!unlocked}">
      <span>${EQUIPMENT_SLOT_LABELS[s]}</span>
      ${unlocked ? '' : '<small>未解放</small>'}
    </button>`;
  }).join('');

  const cards = NECROMANCE_EQUIPMENT_ARCHETYPES.map(archetype => {
    const preview = necromanceShopPreview(save, slot, archetype);
    const growth = equipmentGrowthLabel({ archetype, rarity: 'COMMON' });
    const maxPlus = Equipment.maxPlusFor({ archetype, rarity: 'COMMON' }, save.rules.rulesetVersion, areaId);
    const previewStats = displayEquipmentItemStats(preview.item, save.rules.rulesetVersion);
    const priorityStats = equipmentSlotPriorityStats(slot, save.rules.rulesetVersion)
      .filter(key => previewStats[key] !== 0)
      .slice(0, 4);
    const statsPreview = priorityStats.map(key =>
      `<span><small>${EQUIPMENT_STAT_LABELS[key]}</small> ${amount(key, previewStats[key])}</span>`,
    ).join('');

    return `<article class="nc-shop-archetype-card${!preview.unlocked ? ' is-locked' : ''}" data-rarity="COMMON" data-shop-archetype="${archetype}">
      <header class="nc-shop-card-head">
        <div>
          <h3>${esc(preview.item.name)}</h3>
          <div class="nc-gear-detail-badges">
            <span class="nc-rarity-badge" data-rarity="COMMON">${EQUIPMENT_RARITY_LABELS.COMMON}</span>
            <span class="nc-gear-growth-tag">${growth}</span>
            <span class="nc-gear-plus-tag">上限 +${maxPlus}</span>
          </div>
        </div>
        <strong class="nc-shop-card-price" data-shop-price>${preview.price.toLocaleString('ja-JP')} Col</strong>
      </header>
      <div class="nc-shop-card-stats" aria-label="基礎能力の目安">${statsPreview}</div>
      <div class="nc-shop-card-action">
        ${button('buy-item-' + archetype, `購入する（${preview.price} Col）`, { kind: 'BUY_ITEM', slot, archetype })}
      </div>
    </article>`;
  }).join('');

  return `<section class="nc-gear-shop" aria-label="武具店">
    ${statusBar}
    ${postPurchase}
    <div class="nc-forge-slots nc-shop-slots" role="group" aria-label="購入する部位">${slotButtons}</div>
    ${!slotUnlocked ? `<p class="nc-shop-locked-note" data-shop-unlock-note>未解放：${esc(unlockBoss)}を倒すと「${EQUIPMENT_SLOT_LABELS[slot]}」を購入できます。</p>` : ''}
    ${full ? `<p class="nc-shop-locked-note" data-shop-full-note>所持品が上限（${necromanceEquipmentTuning.maxInventoryItems}枠）に達しています。鍛冶で分解して空きを作ってください。</p>` : ''}
    <div class="nc-shop-archetype-list">${cards}</div>
  </section>`;
}

export function gearPreparation(
  save: NecromanceSave,
  values: Values,
  button: Button,
  highlightedSlot?: NecromanceEquipmentSlot,
) {
  if (!hasNecromanceEquipmentSystem(save.rules.rulesetVersion) || !save.inventory.equipment) {
    const label = hasNecromanceEquipmentStage2(save.rules.rulesetVersion) ? '武具・鍛冶・店を始める' : '装備・鍛冶を始める';
    return renderEquipmentUnlockGuidance(save, button, '武具の解放', label);
  }
  const mode: GearMode = values.gearMode === 'forge' || values.gearMode === 'shop' ? values.gearMode : 'equip';
  const view = values.gearView === 'slot' ? 'slot' : 'silhouette';
  const eq = save.inventory.equipment;

  let bodyHtml: string;
  if (mode === 'shop') {
    bodyHtml = renderShopMode(save, values, button);
  } else if (mode === 'forge') {
    const walletBar = `<div class="nc-gear-wallet-bar" data-forge-wallet>
      <span>所持 <strong>${forgeWallet(save.inventory.wallet)}</strong></span>
      <span>所持品 <strong>${eq.items.length} / ${necromanceEquipmentTuning.maxInventoryItems}</strong> 枠</span>
    </div>`;
    bodyHtml = view === 'slot'
      ? walletBar + renderForgeSlotView(save, values, button)
      : walletBar + '<p class="nc-gear-mode-hint">強化・分解する部位を選んでください。</p>' + renderSilhouetteSlots(save, 'forge');
  } else {
    bodyHtml = view === 'slot'
      ? renderEquipSlotView(save, values, button)
      : renderSilhouetteSlots(save, 'equip', highlightedSlot) + renderHeroStatsAndPassives(save);
  }

  return `<section class="nc-forge nc-gear-screen" data-gear-screen-mode="${mode}" data-gear-screen-view="${view}" aria-label="武具">
    ${renderModeTabs(mode)}
    ${bodyHtml}
  </section>`;
}

const signed = (value: number) => value > 0 ? '+' + value : String(value);
const equipmentActive = (save: NecromanceSave) => hasNecromanceEquipmentSystem(save.rules.rulesetVersion) && Boolean(save.inventory.equipment);

export function growthPreparation(save: NecromanceSave) {
  const { hero, necromancy, highestSafeDepth } = save.progression;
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
  return `<section class="nc-growth" aria-label="勇者と死霊術の成長">
    <h2>${esc(save.identity.name)}の成長</h2>
    <dl class="nc-growth-tracks">${growth('勇者', hero)}${growth('死霊術', necromancy)}</dl>
    <h3>勇者の成長で伸びた能力</h3>
    <p>同じ装備と死霊術で、勇者Lv.1のときと比べています。</p>
    <table class="nc-growth-table" aria-label="勇者レベルによる能力差">
      <thead><tr><th scope="col">本人の能力</th><th scope="col">Lv.1</th><th scope="col">現在</th><th scope="col">差</th></tr></thead>
      <tbody>${stats.map(([key, label]) => `<tr data-hero-growth-stat="${key}"><th scope="row">${label}</th>
        <td data-base>${before[key]}</td><td data-current>${current[key]}</td><td data-delta="${current[key] - before[key]}">${signed(current[key] - before[key])}</td></tr>`).join('')}</tbody>
    </table>
    ${full ? `<details><summary>本人の18能力を比べる</summary>${statTable(...full, ['勇者Lv.1', '現在'], save.rules.rulesetVersion)}</details>` : ''}
    <div class="nc-growth-links">
      <button type="button" data-tab="prep" data-prep-category="training">${hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion) ? '技' : '技と訓練'}</button>
      ${equipmentActive(save) ? '<button type="button" data-tab="prep" data-prep-category="link">死霊の連結を確認</button>' :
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
  return `<section class="nc-growth nc-link-growth" aria-label="死霊術の連結配分">
    <div class="nc-link-head"><h2>死霊術の連結配分</h2><p>Lv.${level} · 配分枠 ${total}点</p></div>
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

export function rosterPreparation(save: NecromanceSave, values: Values, button: Button) {
  const limits = { ...NecromanceRules.snapshot().tuning.party, deployed: necromanceDeploymentLimit(save) };
  const { ownedIds, deployedIds } = save.ownership;
  const unitById = save.actors.undeadById;
  const states = Object.fromEntries(ownedIds.map(id => [id, unitById[id].dispersedExpeditionId !== null ?
    'DISPERSED' : deployedIds.includes(id) ? 'DEPLOYED' : 'RESERVE'] as const));
  const number = (id: string) => individualNumber(save, id);
  const categories = [
    ['all', 'すべて', ownedIds],
    ['deployed', '出撃枠', deployedIds],
    ['reserve', '待機中', ownedIds.filter(id => states[id] === 'RESERVE')],
    ['dispersed', '離散中', ownedIds.filter(id => states[id] === 'DISPERSED')],
  ] as const;
  const [category, , ids] = categories.find(([key]) => key === values.rosterCategory) ?? categories[0];
  const options = categories.map(([key, label, members]) => [key, `${label}（${members.length}）`] as const);
  const pages = Math.max(1, Math.ceil(ids.length / rosterPageSize));
  const page = Math.max(0, Math.min(pages - 1, Number(values.rosterPage) || 0));
  const visible = ids.slice(page * rosterPageSize, (page + 1) * rosterPageSize);
  const id = visible.includes(values.rosterId) ? values.rosterId : visible[0];
  const unit = id ? unitById[id] : undefined;
  const emptyText = {
    all: '所持している死霊はまだいません。',
    deployed: '主人公のみで出撃します。',
    reserve: '出撃枠に加えられる待機中の死霊はいません。',
    dispersed: '離散中の死霊はいません。',
  }[category];
  const hasTactics = hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion);
  let detail = '';
  if (unit) {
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
    detail = `<section class="nc-roster-detail" id="nc-roster-individual" aria-label="選択した個体">
      <div class="nc-roster-detail-header"><h3 tabindex="-1">${esc(unit.name)} <small>${number(id)}</small></h3>
        <button type="button" data-roster-back>一覧へ戻る</button></div>
      <p><b data-roster-detail-state="${states[id]}">${rosterStateLabel[states[id]]}</b> · Lv.${unit.growth.level} · HP ${resource.hp}/${stats.maxHp} · SP ${resource.sp}/${stats.maxSp}</p>
      ${states[id] === 'DISPERSED' ? `<section class="nc-roster-reconstruct" aria-label="離散した個体の再構成">
        <p>安全点で同じ核から体を戻します。費用はかかりません。レベル・経験値・${hasTactics ? '作戦' : '方針'}を引き継ぎます。${deployedIds.includes(id) ? '出撃枠に入っています。' : '再構成すると出撃枠へ加えられます。'}</p>
        ${button('reconstruct', '同じ核から再構成する', { kind: 'RECONSTRUCT', individualId: id })}</section>` : ''}
      <p>固有技　${esc(abilityName(NecromanceRules.species(unit.origin.speciesId).abilityId))}</p>
      ${hasTactics ? '' : `<label class="nc-roster-field">個体の方針
        ${selectField(field, '個体の方針', Object.entries(policyNames), policy)}</label>
      <small class="nc-roster-policy">現在の方針　${esc(policyNames[unit.policy])}。方針に合う有効な行動がない場合は通常攻撃などを使います。</small>
      ${button('policy', '選んだ方針を確定する', { kind: 'PREPARE_TACTICS', loadout: save.progression.training!.loadout, policies: { [id]: policy } },
        policy === unit.policy ? '別の方針を選ぶと確定できます。' : undefined)}`}
      <details><summary>種・個体育成・連結の内訳</summary><p>個体 Lv.${unit.growth.level} / 経験値 ${unit.growth.xp}。術者の死霊術 Lv.${save.progression.necromancy.level}。</p>
        <p>種と個体育成の基礎　HP ${base.base.maxHp} / 攻撃 ${base.base.atk} / 防御 ${base.base.def}。</p>
        <p>連結後の実効　HP ${base.effective.maxHp} / 攻撃 ${base.effective.atk} / 防御 ${base.effective.def}。連結は基礎へ一度だけ作用します。</p>
        ${equipmentActive(save) ? `<button type="button" data-tab="prep" data-prep-category="link" data-link-member="${esc(id)}">この個体で配分を比べる</button>` : ''}
        ${button('catch-up', '追いつき育成を確認・確定する', { kind: 'CATCH_UP', individualId: id },
          unit.growth.level >= NecromanceExecutionRules.catchUpLevel(save.progression.highestSafeDepth) ? '追いつき水準に到達済みです。' : undefined)}</details>
      <label class="nc-roster-field">比較対象${selectField('compare-' + id, '比較対象', compareOptions, other)}</label>
      ${other ? '<table class="nc-prep-table"><thead><tr><th>個体</th><th>HP</th><th>攻撃</th><th>防御</th><th>速度</th></tr></thead><tbody>' +
        statsRows(id) + statsRows(other) + '</tbody></table>' : ''}</section>`;
  }
  return RosterBinderComponent.render({
    count: ownedIds.length, max: limits.owned, deployed: deployedIds.length, limit: limits.deployed, page, pages, emptyText,
    slots: Array.from({ length: limits.deployed }, (_, index) => {
      const id = deployedIds[index], unit = unitById[id];
      return unit ? { id, name: unit.name, number: number(id), dispersed: states[id] === 'DISPERSED' } : null;
    }),
    filtersHtml: `<div class="nc-roster-filter">${selectField('rosterCategory', '一覧のカテゴリ', options, category)}</div>`,
    cards: visible.map(member => {
      const unit = unitById[member];
      return {
        id: member, number: number(member), name: unit.name, species: NecromanceRules.species(unit.origin.speciesId).skeletonDefinition.nameJa,
        speciesId: unit.origin.speciesId, level: unit.growth.level, policy: hasTactics ? '作戦リスト' : policyNames[unit.policy], selected: id === member,
        state: states[member], deployed: deployedIds.includes(member), reason: unavailable(save, rosterFormationOperation(save, member)!),
      };
    }),
    detailHtml: detail,
  });
}
