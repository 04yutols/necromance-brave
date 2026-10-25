import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { tier1 } from '../data/masters.js';
const themes = ['石造迷宮・黒鉄荒野', '水没回廊・湿原', '巨樹林・腐海', '灼熱火山・廃坑', '氷雪山嶺・白銀迷宮', '雷雲浮島・巨石神殿', '幽霊船団・死海洞窟', '結晶迷宮・鏡面回廊', '虚空回廊・空中都市', '紅玉宮・終焉螺旋'];
const elements = ['DARK', 'ICE', 'DARK', 'FIRE', 'ICE', 'BOLT', 'DARK', 'BOLT', 'DARK', 'FIRE'] as const;
const gimmicks = ['MIASMA', 'SUBMERGE', 'SPORE', 'MAGMA', 'BLIZZARD', 'THUNDER', 'CURSE', 'REFLECT', 'GRAVITY', 'CALAMITY'];
const names = ['濃密猛毒霧', '深淵高水圧', '麻痺胞子乱気流', '熔岩硬化外殻', '絶対零度吹雪', '誘導落雷フィールド', '怨霊のヘイト呪縛', 'プリズム鏡面反射', '超重力空間断裂', '終焉の複合覇気'];
const colors = ['#1C222D', '#142B3B', '#1E2E1E', '#331414', '#D8E8F8', '#261C38', '#0E1118', '#2B384E', '#090B10', '#3A0A14'];
const auras = ['#00F0FF', '#4EF0D0', '#A8FF3E', '#FF4400', '#8BF0FF', '#B55FE6', '#FF2A5F', '#FAE29C', '#7B61FF', '#FFD700'];
export function getFloorContext(floor: number) {
  CardinalFloorScaler.assertFloor(floor);
  const i = CardinalFloorScaler.getTier(floor) - 1;
  const fixed = tier1.floors.find(f => f.floor === floor);
  return { floor, tier: i + 1, theme: themes[i], element: elements[i],
    gimmick: fixed ? structuredClone(fixed.floorBoss.gimmick) : { id: `GMK_${String(i + 1).padStart(2, '0')}_${gimmicks[i]}`, name: names[i], sealMilestone: 'M02_SUB_BOSS', effect: names[i] },
    palette: [colors[i], auras[i], '#04060B', '#080C14', '#111827', '#1E293B', '#334155', '#475569', '#64748B', '#94A3B8', '#CBD5E1', '#E2E8F0', '#FFFFFF', '#C9A66B', '#9F3445', '#397F70'],
    spots: fixed ? structuredClone(fixed.spots) : { town: `第${floor}層転移門市街`, field: `${themes[i]}外縁`, outpost: `第${floor}層前線野営地`, subDungeon: `${themes[i]}封印機構`, shrine: `第${floor}層の古祠`, labyrinth: `${themes[i]}深層迷宮` },
    scaling: CardinalFloorScaler.computeFloorSnapshot(floor) };
}
