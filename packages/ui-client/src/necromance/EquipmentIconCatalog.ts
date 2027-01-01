import type {
  NecromanceEquipmentArchetype,
  NecromanceEquipmentItem,
  NecromanceEquipmentSlot,
} from '@necromance/cardinal-engine';
import {
  adoptedEquipmentIconData,
  type AdoptedEquipmentIconAsset,
  type AdoptedEquipmentIconKey,
  type AdoptedEquipmentIconKind,
  type AdoptedEquipmentIconRarity,
} from './art/adoptedEquipmentIconData.js';
import { depth10EquipmentIconData } from './art/depth10EquipmentIconData.js';
import { depth9EquipmentIconData } from './art/depth9EquipmentIconData.js';
import { depth8EquipmentIconData } from './art/depth8EquipmentIconData.js';
import { depth7EquipmentIconData } from './art/depth7EquipmentIconData.js';
import { depth6EquipmentIconData } from './art/depth6EquipmentIconData.js';
import { depth5EquipmentIconData } from './art/depth5EquipmentIconData.js';
import { depth4EquipmentIconData } from './art/depth4EquipmentIconData.js';
import { depth3EquipmentIconData } from './art/depth3EquipmentIconData.js';
import { depth2EquipmentIconData } from './art/depth2EquipmentIconData.js';

export type {
  AdoptedEquipmentIconAsset,
  AdoptedEquipmentIconKey,
  AdoptedEquipmentIconKind,
  AdoptedEquipmentIconRarity,
};

export const ADOPTED_RETOUCH_EQUIPMENT_ICON_KEYS: readonly AdoptedEquipmentIconKey[] = [
  'bow:FLOOR_UNIQUE',
  'spear:EPIC',
  'spear:FLOOR_UNIQUE',
  'axe:EPIC',
  'dagger:FLOOR_UNIQUE',
  'leg:FLOOR_UNIQUE',
  'leg:EPIC',
  'head:EPIC',
  'head:FLOOR_UNIQUE',
  'arm:RARE',
  'arm:MAGIC',
  'leg:MAGIC',
];

const WEAPON_KIND_BY_ARCHETYPE: Readonly<Record<NecromanceEquipmentArchetype, AdoptedEquipmentIconKind>> = {
  BASTION: 'sword',
  AEGIS: 'spear',
  WARDEN: 'staff',
  EXECUTIONER: 'axe',
  ASSASSIN: 'dagger',
  GALE: 'bow',
  HEXBINDER: 'staff',
};

type NamedRarity = 'RARE' | 'EPIC' | 'FLOOR_UNIQUE';

const EQUIPMENT_NAMES: Record<AdoptedEquipmentIconKind, Record<NamedRarity, string>> = {
  sword: { RARE: '番所の剣', EPIC: '鎖縛の剣', FLOOR_UNIQUE: '深淵を裂く墓守剣' },
  staff: { RARE: '鐘鳴りの杖', EPIC: '魂結びの杖', FLOOR_UNIQUE: '死者の灯を喰らう墓灯杖' },
  bow: { RARE: '水門の弓', EPIC: '亡霊狩りの弓', FLOOR_UNIQUE: '敗軍の凱旋を射る弓' },
  axe: { RARE: '納骨路の斧', EPIC: '軍旗斬り', FLOOR_UNIQUE: '重殻を砕き魂を割る斧' },
  spear: { RARE: '番所の槍', EPIC: '凱旋路の槍', FLOOR_UNIQUE: '深淵の底を突く槍' },
  dagger: { RARE: '墓荒らしの短剣', EPIC: '鍵開けの短剣', FLOOR_UNIQUE: '影を縫い命を断つ短剣' },
  head: { RARE: '番所の兜', EPIC: '鐘鳴りの兜', FLOOR_UNIQUE: '深淵を覗く墓守兜' },
  body: { RARE: '兵舎の鎧', EPIC: '鎖縛の鎧', FLOOR_UNIQUE: '死者の魂を纏う墓守鎧' },
  arm: { RARE: '水門の籠手', EPIC: '魂結びの籠手', FLOOR_UNIQUE: '影を掴む墓守籠手' },
  leg: { RARE: '凱旋路の護符', EPIC: '亡霊狩りの護符', FLOOR_UNIQUE: '深淵を守る墓守護符' },
};

const depthFourNames: typeof EQUIPMENT_NAMES = {
  sword: { RARE: '巡礼路の剣', EPIC: '灰を払う剣', FLOOR_UNIQUE: '残り火すべてを斬る剣' },
  staff: { RARE: '炉守りの杖', EPIC: '火を分ける杖', FLOOR_UNIQUE: 'すべての残り火を呼ぶ杖' },
  bow: { RARE: '渡し場の弓', EPIC: '流れを射る弓', FLOOR_UNIQUE: '逆流の先を射抜く弓' },
  axe: { RARE: '薪割りの斧', EPIC: '堰を砕く斧', FLOOR_UNIQUE: '逆流すべてを砕く斧' },
  spear: { RARE: '冥河の槍', EPIC: '流れを突く槍', FLOOR_UNIQUE: '渡れなかったすべてを突く槍' },
  dagger: { RARE: '墓守の短剣', EPIC: '名を剥ぐ短剣', FLOOR_UNIQUE: '名なしの影を断つ短剣' },
  head: { RARE: '巡礼者の兜', EPIC: '灰を聞く兜', FLOOR_UNIQUE: 'すべての巡礼者を被る兜' },
  body: { RARE: '集落の鎧', EPIC: '火を背負う鎧', FLOOR_UNIQUE: 'すべての残り火を纏う鎧' },
  arm: { RARE: '川守りの籠手', EPIC: '流れを受け止める籠手', FLOOR_UNIQUE: 'すべての逆流を引き受ける籠手' },
  leg: { RARE: '巡礼札の護符', EPIC: '名を刻む護符', FLOOR_UNIQUE: '名なしすべてを守る護符' },
};

const depthTenNames: typeof EQUIPMENT_NAMES = {
  sword: { RARE: '前哨隊の剣', EPIC: '盾壁を割る剣', FLOOR_UNIQUE: '二重の封鎖を断つ剣' },
  staff: { RARE: '術庫の杖', EPIC: '結縛を留める杖', FLOOR_UNIQUE: '二つの魂を導く杖' },
  bow: { RARE: '連送路の弓', EPIC: '滑車を射る弓', FLOOR_UNIQUE: '王命の封を射抜く弓' },
  axe: { RARE: '胸壁の斧', EPIC: '封鎖杭を砕く斧', FLOOR_UNIQUE: '魔将の前哨を砕く斧' },
  spear: { RARE: '巡回兵の槍', EPIC: '鎖の先を突く槍', FLOOR_UNIQUE: '封鎖線を貫く槍' },
  dagger: { RARE: '兵站の短剣', EPIC: '王命の封を裂く短剣', FLOOR_UNIQUE: '軍旗の影を断つ短剣' },
  head: { RARE: '前哨隊長の兜', EPIC: '軍旗を仰ぐ兜', FLOOR_UNIQUE: '魔将の印を被る兜' },
  body: { RARE: '封鎖隊の鎧', EPIC: '二重の鎖を背負う鎧', FLOOR_UNIQUE: '王命の鉄鎖を纏う鎧' },
  arm: { RARE: '連送主の籠手', EPIC: '術具を握る籠手', FLOOR_UNIQUE: '二つの力を握る籠手' },
  leg: { RARE: '術庫の護符', EPIC: '結び目を守る護符', FLOOR_UNIQUE: '二つの魂を護る護符' },
};

const depthNineNames: typeof EQUIPMENT_NAMES = {
  sword: { RARE: '街道の剣', EPIC: '逆さの旗を断つ剣', FLOOR_UNIQUE: '改められた敗北を斬る剣' },
  staff: { RARE: '閲覧室の杖', EPIC: '削られた字を呼ぶ杖', FLOOR_UNIQUE: '失われた原本を呼ぶ杖' },
  bow: { RARE: '石段の弓', EPIC: '碑を射抜く弓', FLOOR_UNIQUE: '勇者の面影を射る弓' },
  axe: { RARE: '石工の斧', EPIC: '台座を砕く斧', FLOOR_UNIQUE: '偽りの像を砕く斧' },
  spear: { RARE: '石橋の槍', EPIC: '綴じ目を突く槍', FLOOR_UNIQUE: '書き換えの先を貫く槍' },
  dagger: { RARE: '書庫の短剣', EPIC: '封印を剥がす短剣', FLOOR_UNIQUE: '偽りの頁を断つ短剣' },
  head: { RARE: '街道番の兜', EPIC: '風化した冠を被る兜', FLOOR_UNIQUE: '勇者の影を被る兜' },
  body: { RARE: '石像守の鎧', EPIC: '碑の刻印を背負う鎧', FLOOR_UNIQUE: '空席を纏う鎧' },
  arm: { RARE: '堂守の籠手', EPIC: '棺布を解く籠手', FLOOR_UNIQUE: '失われた名を引き受ける籠手' },
  leg: { RARE: '弔いの護符', EPIC: '記憶を守る護符', FLOOR_UNIQUE: '友の名を忘れぬ護符' },
};

const depthEightNames: typeof EQUIPMENT_NAMES = {
  sword: { RARE: '鐘主の剣', EPIC: '荷縄を切る剣', FLOOR_UNIQUE: '使役の鎖を断つ剣' },
  staff: { RARE: '機巧主の杖', EPIC: '鎚音を導く杖', FLOOR_UNIQUE: '止まぬ機巧を黙らせる杖' },
  bow: { RARE: '牽引路の弓', EPIC: '歯車を射抜く弓', FLOOR_UNIQUE: '終業の鐘を射る弓' },
  axe: { RARE: '削岩場の斧', EPIC: '支柱を砕く斧', FLOOR_UNIQUE: '使い切られた全てを砕く斧' },
  spear: { RARE: '荷車番の槍', EPIC: '岩盤を穿つ槍', FLOOR_UNIQUE: '廃棄の終端を貫く槍' },
  dagger: { RARE: '谷底の短剣', EPIC: '荷札を剥ぐ短剣', FLOOR_UNIQUE: '徴用の印を断つ短剣' },
  head: { RARE: '掘削主の兜', EPIC: '石粉を払う兜', FLOOR_UNIQUE: '尽きない労苦を被る兜' },
  body: { RARE: '工房門の鎧', EPIC: '搬送鎖を背負う鎧', FLOOR_UNIQUE: '使役の刻印を纏う鎧' },
  arm: { RARE: '荷役の籠手', EPIC: '鎚を受け止める籠手', FLOOR_UNIQUE: '削られぬ手の籠手' },
  leg: { RARE: '荷札の護符', EPIC: '作業の終わりを告げる護符', FLOOR_UNIQUE: '捨てられた名を守る護符' },
};

const depthSevenNames: typeof EQUIPMENT_NAMES = {
  sword: { RARE: '苗床主の剣', EPIC: '芽を摘む剣', FLOOR_UNIQUE: '名簿の外で育った剣' },
  staff: { RARE: '巣主の杖', EPIC: '孵化を呼ぶ杖', FLOOR_UNIQUE: '母の声を呼ぶ杖' },
  bow: { RARE: '原の弓', EPIC: '群れを散らす弓', FLOOR_UNIQUE: '巣窟の中心を射る弓' },
  axe: { RARE: '沼主の斧', EPIC: '顎を止める斧', FLOOR_UNIQUE: '名簿の外すべてを砕く斧' },
  spear: { RARE: '苗床の槍', EPIC: '根を突く槍', FLOOR_UNIQUE: '繭の先を突く槍' },
  dagger: { RARE: '巣窟の短剣', EPIC: '繭を裂く短剣', FLOOR_UNIQUE: 'すべての繭を断つ短剣' },
  head: { RARE: '巣窟の兜', EPIC: '群れの声を聞く兜', FLOOR_UNIQUE: 'すべての巣を被る兜' },
  body: { RARE: '原の鎧', EPIC: '群れを背負う鎧', FLOOR_UNIQUE: '名簿の外を纏う鎧' },
  arm: { RARE: '沼の籠手', EPIC: '沼を受け止める籠手', FLOOR_UNIQUE: 'すべての群れを引き受ける籠手' },
  leg: { RARE: '苗床の護符', EPIC: '芽吹きを守る護符', FLOOR_UNIQUE: '名簿の外で生まれた護符' },
};

const depthSixNames: typeof EQUIPMENT_NAMES = {
  sword: { RARE: '関門長の剣', EPIC: '検札を裂く剣', FLOOR_UNIQUE: '名簿の外すべてを斬る剣' },
  staff: { RARE: '書記長の杖', EPIC: '帳簿を呼ぶ杖', FLOOR_UNIQUE: 'すべての名を消す杖' },
  bow: { RARE: '墓原の弓', EPIC: '登録を射抜く弓', FLOOR_UNIQUE: '名簿にない者を射る弓' },
  axe: { RARE: '蔵守長の斧', EPIC: '配給を断つ斧', FLOOR_UNIQUE: '関門の内側すべてを砕く斧' },
  spear: { RARE: '関門の槍', EPIC: '内側を突く槍', FLOOR_UNIQUE: '登録官の先を突く槍' },
  dagger: { RARE: '墓原の短剣', EPIC: '名簿を断つ短剣', FLOOR_UNIQUE: 'すべての登録を断つ短剣' },
  head: { RARE: '詰所番の兜', EPIC: '検札を聞く兜', FLOOR_UNIQUE: 'すべての登録を被る兜' },
  body: { RARE: '貯蔵庫の鎧', EPIC: '配給を背負う鎧', FLOOR_UNIQUE: 'すべての名簿を纏う鎧' },
  arm: { RARE: '回廊の籠手', EPIC: '墨を受け止める籠手', FLOOR_UNIQUE: 'すべての帳簿を引き受ける籠手' },
  leg: { RARE: '検札の護符', EPIC: '登録を守る護符', FLOOR_UNIQUE: '名簿の外を守る護符' },
};

const depthFiveNames: typeof EQUIPMENT_NAMES = {
  sword: { RARE: '幽霊都市の剣', EPIC: '静寂を裂く剣', FLOOR_UNIQUE: '外周すべてを斬る剣' },
  staff: { RARE: '森の主の杖', EPIC: '腐敗を祓う杖', FLOOR_UNIQUE: 'すべての静寂を呼ぶ杖' },
  bow: { RARE: '山稜の弓', EPIC: '霧を射る弓', FLOOR_UNIQUE: '忘却の先を射抜く弓' },
  axe: { RARE: '腐海の斧', EPIC: '根を砕く斧', FLOOR_UNIQUE: '腐海すべてを砕く斧' },
  spear: { RARE: '都市の槍', EPIC: '静寂を突く槍', FLOOR_UNIQUE: '関門の先を突く槍' },
  dagger: { RARE: '山稜の短剣', EPIC: '忘却を断つ短剣', FLOOR_UNIQUE: 'すべての名を断つ短剣' },
  head: { RARE: '門衛の兜', EPIC: '静寂を聞く兜', FLOOR_UNIQUE: 'すべての静寂を被る兜' },
  body: { RARE: '腐海の鎧', EPIC: '腐敗を背負う鎧', FLOOR_UNIQUE: 'すべての腐海を纏う鎧' },
  arm: { RARE: '山の籠手', EPIC: '風を受け止める籠手', FLOOR_UNIQUE: 'すべての忘却を引き受ける籠手' },
  leg: { RARE: '地層の護符', EPIC: '名を守る護符', FLOOR_UNIQUE: 'すべての名を守る護符' },
};

const depthThreeNames: typeof EQUIPMENT_NAMES = {
  sword: { RARE: '職人の剣', EPIC: '契約を断つ剣', FLOOR_UNIQUE: '作りかけすべてを斬る剣' },
  staff: { RARE: '審査長の杖', EPIC: '格を上げる杖', FLOOR_UNIQUE: 'すべての職を呼ぶ杖' },
  bow: { RARE: '傭兵の弓', EPIC: '雇い主を射る弓', FLOOR_UNIQUE: '継ぐ者の名を射抜く弓' },
  axe: { RARE: '鍛冶場の斧', EPIC: '型を砕く斧', FLOOR_UNIQUE: '未完成すべてを砕く斧' },
  spear: { RARE: '祭壇の槍', EPIC: '貸しを突く槍', FLOOR_UNIQUE: '返しきれないすべてを突く槍' },
  dagger: { RARE: '記録庫の短剣', EPIC: '格を剥ぐ短剣', FLOOR_UNIQUE: '落第者の影を断つ短剣' },
  head: { RARE: '親方の兜', EPIC: '試練を聞く兜', FLOOR_UNIQUE: 'すべての職を被る兜' },
  body: { RARE: '雇い主の鎧', EPIC: '契約を背負う鎧', FLOOR_UNIQUE: 'すべての貸しを纏う鎧' },
  arm: { RARE: '祭司の籠手', EPIC: '供物を捧げる籠手', FLOOR_UNIQUE: 'すべての代償を引き受ける籠手' },
  leg: { RARE: '回廊の護符', EPIC: '試練の間を結ぶ護符', FLOOR_UNIQUE: '継承の道を守る護符' },
};

const depthTwoNames: typeof EQUIPMENT_NAMES = {
  sword: { RARE: '井戸端の剣', EPIC: '名を断つ剣', FLOOR_UNIQUE: '落とされたすべてを斬る剣' },
  staff: { RARE: '宿場の帳面杖', EPIC: '落ちた声を拾う杖', FLOOR_UNIQUE: '帰らない声を呼ぶ杖' },
  bow: { RARE: '宿場の名札弓', EPIC: '判決を射る弓', FLOOR_UNIQUE: '底に残る名を射抜く弓' },
  axe: { RARE: '逆さ墓地の斧', EPIC: '墓標を倒す斧', FLOOR_UNIQUE: '埋め切れないすべてを砕く斧' },
  spear: { RARE: '裁判所の槍', EPIC: '落とし物を拾い上げる槍', FLOOR_UNIQUE: '落とされたすべてを突く槍' },
  dagger: { RARE: '落とし物蔵の短剣', EPIC: '名を剥ぐ短剣', FLOOR_UNIQUE: '帰らない影を断つ短剣' },
  head: { RARE: '埋葬人の兜', EPIC: '反響を聞く兜', FLOOR_UNIQUE: '落とされた声を被る兜' },
  body: { RARE: '名なしの鎧', EPIC: '土を背負う鎧', FLOOR_UNIQUE: '底に残るすべてを纏う鎧' },
  arm: { RARE: '裁判所の籠手', EPIC: '供物を引き上げる籠手', FLOOR_UNIQUE: '落とされたすべてを引き上げる籠手' },
  leg: { RARE: '逆さ墓標の護符', EPIC: '判決の広間を記す護符', FLOOR_UNIQUE: '帰らない道を守る護符' },
};

export function equipmentDisplayName(
  item: Pick<NecromanceEquipmentItem, 'slot' | 'archetype' | 'rarity' | 'name'> & { depth?: number },
): string {
  const { rarity } = item;
  if (rarity !== 'RARE' && rarity !== 'EPIC' && rarity !== 'FLOOR_UNIQUE') return item.name;
  return (item.depth === 10 ? depthTenNames : item.depth === 9 ? depthNineNames : item.depth === 8 ? depthEightNames : item.depth === 7 ? depthSevenNames : item.depth === 6 ? depthSixNames : item.depth === 5 ? depthFiveNames : item.depth === 4 ? depthFourNames : item.depth === 3 ? depthThreeNames : item.depth === 2 ? depthTwoNames : EQUIPMENT_NAMES)[equipmentIconKindFor(item.slot, item.archetype)][rarity];
}

const WEAPON_KIND_LABEL_JA: Readonly<Record<AdoptedEquipmentIconKind, string>> = {
  sword: '剣',
  staff: '杖',
  bow: '弓',
  axe: '斧',
  spear: '槍',
  dagger: '短剣',
  head: '頭',
  body: '胴',
  arm: '腕',
  leg: '装飾品',
};

export function equipmentIconKindFor(
  slot: NecromanceEquipmentSlot,
  archetype?: NecromanceEquipmentArchetype,
): AdoptedEquipmentIconKind {
  if (slot === 'WEAPON') {
    return archetype ? WEAPON_KIND_BY_ARCHETYPE[archetype] : 'sword';
  }
  if (slot === 'HEAD') return 'head';
  if (slot === 'BODY') return 'body';
  if (slot === 'ARM') return 'arm';
  return 'leg';
}

export function equipmentSubTypeLabel(
  slot: NecromanceEquipmentSlot,
  archetype?: NecromanceEquipmentArchetype,
): string {
  return WEAPON_KIND_LABEL_JA[equipmentIconKindFor(slot, archetype)];
}

export function resolveAdoptedEquipmentIconByKey(key: AdoptedEquipmentIconKey): AdoptedEquipmentIconAsset {
  return adoptedEquipmentIconData[key];
}

export function resolveAdoptedEquipmentIcon(
  item: Pick<NecromanceEquipmentItem, 'slot' | 'archetype' | 'rarity'> & { depth?: number },
): AdoptedEquipmentIconAsset {
  const kind = equipmentIconKindFor(item.slot, item.archetype);
  const rarity: AdoptedEquipmentIconRarity =
    item.rarity === 'MAGIC' || item.rarity === 'RARE' || item.rarity === 'EPIC' || item.rarity === 'FLOOR_UNIQUE'
      ? item.rarity
      : 'COMMON';
  const key: AdoptedEquipmentIconKey = `${kind}:${rarity}`;
  if (item.depth === 10) return depth10EquipmentIconData[key] ?? adoptedEquipmentIconData[key];
  if (item.depth === 9) return depth9EquipmentIconData[key] ?? adoptedEquipmentIconData[key];
  if (item.depth === 8) return depth8EquipmentIconData[key] ?? adoptedEquipmentIconData[key];
  if (item.depth === 7) return depth7EquipmentIconData[key] ?? adoptedEquipmentIconData[key];
  if (item.depth === 6) return depth6EquipmentIconData[key] ?? adoptedEquipmentIconData[key];
  if (item.depth === 5) return depth5EquipmentIconData[key] ?? adoptedEquipmentIconData[key];
  // Talisman icons (ACCESSORY / leg, rare-and-above) are retroactively applied across Depth 1-4.
  if (kind === 'leg' && depth4EquipmentIconData[key]) return depth4EquipmentIconData[key];
  // Depth 2-4 have their own rare-and-above icons; common/magic reuse the depth 1 set.
  if (item.depth === 4) return depth4EquipmentIconData[key] ?? depth3EquipmentIconData[key] ?? adoptedEquipmentIconData[key];
  if (item.depth === 3) return depth3EquipmentIconData[key] ?? adoptedEquipmentIconData[key];
  if (item.depth === 2) {
    const depth2 = depth2EquipmentIconData[key];
    if (depth2) return depth2;
  }
  return adoptedEquipmentIconData[key];
}

export function equipmentIconImg(
  item: Pick<NecromanceEquipmentItem, 'slot' | 'archetype' | 'rarity'> & { depth?: number },
  cls = 'nc-s3-equip-icon',
): string {
  const asset = resolveAdoptedEquipmentIcon(item);
  return `<img class="${cls}" data-equipment-icon="${asset.key}" data-rarity="${asset.rarity}" src="${asset.url}" alt="" width="48" height="48" decoding="async">`;
}
