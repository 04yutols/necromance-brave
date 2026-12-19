import { equipmentDisplayName } from './EquipmentIconCatalog.js';
import {
  NecromanceEquipmentRules as Equipment,
  NECROMANCE_EQUIPMENT_SLOTS,
  NECROMANCE_STAT_KEYS_18,
  hasNecromanceBattleRedesignStage2,
  hasNecromanceBossBreak,
  hasNecromanceEquipmentStage1,
  necromanceBossBreakRules,
  necromanceGuardMembraneRefreshRules,
  openingBalanceEquipmentStage1Definition,
  openingBalanceEquipmentStage2Definition,
} from '@necromance/cardinal-engine';
import type {
  NecromanceEquipmentGrowthType,
  NecromanceEquipmentItem,
  NecromanceEquipmentSlot,
  NecromanceStatKey18,
} from '@necromance/cardinal-engine';

export type SignaturePassiveId = NonNullable<NecromanceEquipmentItem['signaturePassive']>;

export const EQUIPMENT_SLOT_LABELS: Record<NecromanceEquipmentSlot, string> = {
  WEAPON: '武器',
  HEAD: '頭',
  BODY: '胴',
  ARM: '腕',
  ACCESSORY: '装飾品',
};

export const EQUIPMENT_RARITY_LABELS: Record<NecromanceEquipmentItem['rarity'], string> = {
  COMMON: '通常',
  MAGIC: 'マジック',
  RARE: 'レア',
  EPIC: 'エピック',
  FLOOR_UNIQUE: 'ユニーク',
};

export const EQUIPMENT_RARITY_RANK: Record<NecromanceEquipmentItem['rarity'], number> = {
  FLOOR_UNIQUE: 5,
  EPIC: 4,
  RARE: 3,
  MAGIC: 2,
  COMMON: 1,
};

export const EQUIPMENT_GROWTH_LABELS: Record<NecromanceEquipmentGrowthType, string> = {
  EARLY: '早熟',
  BALANCED: 'バランス',
  LATE: '晩成',
};

export const EQUIPMENT_PASSIVE_NAMES: Record<SignaturePassiveId, string> = {
  TECTONIC_CRUSH: '震殻',
  SOUL_AEGIS: '魂守',
  ABYSS_WARD: '深淵の加護',
  COUNTER_BREAKER: '破撃の息吹',
  GALE_CHAIN: '疾風',
};

export const EQUIPMENT_UNLOCK_BOSS_LABELS: Record<string, string> = {
  NBO_ENCOUNTER_GUARDIAN: '崩落街道の守護者',
  NBO_ENCOUNTER_SLUICE_BOSS: '旧水門のボス',
  NBO_ENCOUNTER_GUARDHOUSE_BOSS: '旧市街詰所のボス',
};

export const EQUIPMENT_STAT_LABELS: Record<NecromanceStatKey18, string> = {
  maxHp: 'HP上限',
  maxSp: 'SP上限',
  spRegen: 'SP再生',
  patk: '物理攻撃',
  matk: '術式攻撃',
  critRateBps: '会心率',
  critMultBps: '会心倍率',
  pdef: '物理防御',
  mdef: '術式防御',
  guardBps: '防護効果',
  agi: '素早さ',
  dex: '技量',
  poise: '強靭',
  ailmentResBps: '状態耐性',
  heavyResBps: '重撃耐性',
  linkHpBps: '死霊HP連結',
  linkAtkBps: '死霊攻撃連結',
  linkDefBps: '死霊防御連結',
};

export const EQUIPMENT_STAT_LIST: readonly { key: NecromanceStatKey18; label: string }[] =
  NECROMANCE_STAT_KEYS_18.map(key => ({ key, label: EQUIPMENT_STAT_LABELS[key] }));

export const EQUIPMENT_SLOT_PRIORITY_STATS: Record<NecromanceEquipmentSlot, readonly NecromanceStatKey18[]> = {
  WEAPON: ['patk', 'matk', 'agi', 'dex', 'critRateBps', 'critMultBps', 'spRegen'],
  HEAD: ['maxHp', 'pdef', 'mdef', 'dex', 'ailmentResBps', 'maxSp'],
  BODY: ['maxHp', 'pdef', 'mdef', 'poise', 'heavyResBps'],
  ARM: ['maxHp', 'pdef', 'mdef', 'patk', 'guardBps', 'poise', 'heavyResBps'],
  ACCESSORY: ['maxSp', 'spRegen', 'matk', 'mdef', 'ailmentResBps', 'linkHpBps', 'linkAtkBps', 'linkDefBps'],
};

const formatPercentFromBps = (bps: number) =>
  (bps / 100).toLocaleString('ja-JP', { maximumFractionDigits: 2 }) + '%';

export function formatEquipmentStatAmount(key: NecromanceStatKey18, value: number): string {
  return key.endsWith('Bps') ? formatPercentFromBps(value) : String(value);
}

export function formatEquipmentStatDelta(key: NecromanceStatKey18, delta: number): string {
  if (delta === 0) return '±0';
  return (delta > 0 ? '+' : '') + formatEquipmentStatAmount(key, delta);
}

export const EQUIPMENT_PASSIVE_INACTIVE_NOTE = 'この版では効果は適用されません';

export function isGuardMembraneRefreshed(rulesetVersion?: string): boolean {
  return Boolean(rulesetVersion && hasNecromanceBattleRedesignStage2(rulesetVersion));
}

export function visibleEquipmentStatKeys(rulesetVersion?: string): readonly NecromanceStatKey18[] {
  return isGuardMembraneRefreshed(rulesetVersion)
    ? NECROMANCE_STAT_KEYS_18.filter(key => key !== 'guardBps')
    : NECROMANCE_STAT_KEYS_18;
}

export function visibleEquipmentStatList(rulesetVersion?: string): readonly { key: NecromanceStatKey18; label: string }[] {
  return isGuardMembraneRefreshed(rulesetVersion)
    ? EQUIPMENT_STAT_LIST.filter(({ key }) => key !== 'guardBps')
    : EQUIPMENT_STAT_LIST;
}

export function equipmentSlotPriorityStats(slot: NecromanceEquipmentSlot, rulesetVersion?: string): readonly NecromanceStatKey18[] {
  const keys = EQUIPMENT_SLOT_PRIORITY_STATS[slot];
  return isGuardMembraneRefreshed(rulesetVersion)
    ? keys.filter(key => key !== 'guardBps')
    : keys;
}

export function displayEquipmentItemStats(
  item: Pick<NecromanceEquipmentItem, 'slot' | 'stats'>,
  rulesetVersion?: string,
) {
  return Equipment.effectiveItemStats(item, rulesetVersion);
}

export function areEquipmentPassivesActive(rulesetVersion: string): boolean {
  return hasNecromanceEquipmentStage1(rulesetVersion);
}

export function equipmentPassiveEffectText(id: SignaturePassiveId, rulesetVersion?: string): string {
  const fx = openingBalanceEquipmentStage1Definition.equipment.stage1.passiveEffects;
  switch (id) {
    case 'TECTONIC_CRUSH':
      return `${EQUIPMENT_STAT_LABELS.dex} +${formatPercentFromBps(fx.TECTONIC_CRUSH.dexBonusBps)}`;
    case 'SOUL_AEGIS':
      return rulesetVersion && hasNecromanceBossBreak(rulesetVersion)
        ? `${EQUIPMENT_STAT_LABELS.pdef}・${EQUIPMENT_STAT_LABELS.mdef} +${formatPercentFromBps(necromanceBossBreakRules.soulAegisDefBonusBps)}`
        : isGuardMembraneRefreshed(rulesetVersion)
          ? `護りの膜 +${formatPercentFromBps(necromanceGuardMembraneRefreshRules.soulAegisMembraneBonusBps)}`
          : `${EQUIPMENT_STAT_LABELS.guardBps} +${formatPercentFromBps(fx.SOUL_AEGIS.guardBpsBonus)}`;
    case 'ABYSS_WARD':
      return fx.ABYSS_WARD.ailmentResBpsBonus === fx.ABYSS_WARD.heavyResBpsBonus
        ? `${EQUIPMENT_STAT_LABELS.ailmentResBps}・${EQUIPMENT_STAT_LABELS.heavyResBps} +${formatPercentFromBps(fx.ABYSS_WARD.ailmentResBpsBonus)}`
        : `${EQUIPMENT_STAT_LABELS.ailmentResBps} +${formatPercentFromBps(fx.ABYSS_WARD.ailmentResBpsBonus)}・${EQUIPMENT_STAT_LABELS.heavyResBps} +${formatPercentFromBps(fx.ABYSS_WARD.heavyResBpsBonus)}`;
    case 'COUNTER_BREAKER':
      return `${EQUIPMENT_STAT_LABELS.spRegen} +${formatPercentFromBps(fx.COUNTER_BREAKER.spRegenBonusBps)}`;
    case 'GALE_CHAIN':
      return `${EQUIPMENT_STAT_LABELS.agi} +${formatPercentFromBps(fx.GALE_CHAIN.agiBonusBps)}`;
  }
}

export function formatEquipmentPassive(id: SignaturePassiveId, rulesetVersion?: string): string {
  return `${EQUIPMENT_PASSIVE_NAMES[id]}（${equipmentPassiveEffectText(id, rulesetVersion)}）`;
}

export function formatEquipmentPassiveForVersion(id: SignaturePassiveId, rulesetVersion?: string): string {
  return rulesetVersion && areEquipmentPassivesActive(rulesetVersion)
    ? formatEquipmentPassive(id, rulesetVersion)
    : `${EQUIPMENT_PASSIVE_NAMES[id]}（${EQUIPMENT_PASSIVE_INACTIVE_NOTE}）`;
}

export function equipmentUnlockBossLabel(slot: NecromanceEquipmentSlot): string {
  const requiredEncounterId = openingBalanceEquipmentStage2Definition.equipment.unlockAfter[slot];
  return EQUIPMENT_UNLOCK_BOSS_LABELS[requiredEncounterId] ?? requiredEncounterId;
}

export function equipmentNameWithType(item: NecromanceEquipmentItem): string {
  const name = equipmentDisplayName(item);
  if (item.rarity === 'COMMON' || item.rarity === 'MAGIC') return name;
  return `${name}（${Equipment.archetypeLabel(item.archetype)}・${EQUIPMENT_SLOT_LABELS[item.slot]}）`;
}

export function equipmentGrowthLabel(item: Pick<NecromanceEquipmentItem, 'archetype' | 'rarity'>): string {
  return EQUIPMENT_GROWTH_LABELS[Equipment.growthTypeFor(item.archetype, item.rarity)];
}

export function sortEquipmentSlotItems(items: readonly NecromanceEquipmentItem[], equippedId: string): NecromanceEquipmentItem[] {
  return [...items].sort((a, b) => {
    const aEq = a.id === equippedId ? 1 : 0;
    const bEq = b.id === equippedId ? 1 : 0;
    if (aEq !== bEq) return bEq - aEq;
    const rDiff = EQUIPMENT_RARITY_RANK[b.rarity] - EQUIPMENT_RARITY_RANK[a.rarity];
    if (rDiff !== 0) return rDiff;
    if (b.plusLevel !== a.plusLevel) return b.plusLevel - a.plusLevel;
    return a.name.localeCompare(b.name, 'ja');
  });
}

export function collectActivePassives(
  items: readonly NecromanceEquipmentItem[],
  equipped: Record<NecromanceEquipmentSlot, string>,
  rulesetVersion: string,
): SignaturePassiveId[] {
  if (!areEquipmentPassivesActive(rulesetVersion)) return [];
  const seen = new Set<SignaturePassiveId>();
  for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
    const passive = items.find(i => i.id === equipped[slot])?.signaturePassive;
    if (passive) seen.add(passive);
  }
  return [...seen];
}

export function isPassiveActiveInOtherSlot(
  items: readonly NecromanceEquipmentItem[],
  equipped: Record<NecromanceEquipmentSlot, string>,
  targetSlot: NecromanceEquipmentSlot,
  passive: SignaturePassiveId | null,
  rulesetVersion: string,
): boolean {
  if (!passive || !areEquipmentPassivesActive(rulesetVersion)) return false;
  return NECROMANCE_EQUIPMENT_SLOTS.some(slot => {
    if (slot === targetSlot) return false;
    const equippedItem = items.find(i => i.id === equipped[slot]);
    return equippedItem?.signaturePassive === passive;
  });
}
