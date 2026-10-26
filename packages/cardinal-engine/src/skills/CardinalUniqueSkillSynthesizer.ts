import { CardinalAuthorityRules as Rules } from './CardinalAuthorityRules.js';
import type { SoulItem } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import { PrimaryStatKey } from "./CardinalSkillMutationEngine.js";
import { WeaponCategory, WEAPON_ROTATION_TABLE } from "../weapons/CardinalUniqueGenerator.js";

export type StanceTopologyType = "TOPOLOGY_DUAL" | "TOPOLOGY_TITAN" | "TOPOLOGY_AEGIS" | "TOPOLOGY_IAI";

export interface SynthesizedUltimateSpec {
  ultimateName: string;
  spCost: 75;
  hitCount: number;
  totalDamageMult: number;
  totalDamageUnits: number; totalDamageDenominator: number; hitFractions: { numerator: number; denominator: number }[];
}

export interface SynthesizedTier2Authority {
  mainWeapon?: WeaponCategory; subEquipment?: WeaponCategory|'SHIELD'|'EMPTY';
  skillUid: string;
  displayName: string;
  topology: StanceTopologyType;
  rulesetVersion: string; baseStats: Record<PrimaryStatKey,number>; element: string; passive: ReturnType<typeof Rules.passive>; equipmentRules: typeof Rules.rules.equipment;
  ultimate: SynthesizedUltimateSpec;
}

export class CardinalUniqueSkillSynthesizer {
  public static synthesizeTier2Authority(
    mainWeapon: WeaponCategory,
    subHandWeaponOrShield: WeaponCategory | "SHIELD" | "EMPTY",
    stats: Record<PrimaryStatKey, number>,
    telemetry: Readonly<Record<string,number>> = {}, souls: readonly SoulItem[] = []
  ): SynthesizedTier2Authority {
    const dominant = Rules.stats(stats)[0], topology = Rules.topology(mainWeapon, subHandWeaponOrShield);
    const ultimate = Rules.ultimate(topology, stats), { hitCount } = ultimate;
    const passive = Rules.passive(telemetry), element = Rules.element(souls);
    const prefix = { STR: '天稟', VIT: '不滅', AGI: '神速', DEX: '極致' }[dominant];
    const noun = { TOPOLOGY_DUAL: '双連刃', TOPOLOGY_TITAN: '覇王腕', TOPOLOGY_AEGIS: '聖盾剣', TOPOLOGY_IAI: '無明刀' }[topology];
    let displayName = `《${prefix}の${noun}・${WEAPON_ROTATION_TABLE.find(w=>w.code===mainWeapon)!.nameJp}》`;
    let ultimateName = `《神速・${hitCount}連絶斬》`;

    if (topology === "TOPOLOGY_DUAL" && mainWeapon === "SWORD_1H" && subHandWeaponOrShield === "SWORD_1H") {
      displayName = "《二刀流（Dual Blades）》";
      ultimateName = "《エクリプス・ランページ》";
    } else if (topology === "TOPOLOGY_DUAL" && mainWeapon === "SWORD_1H" && subHandWeaponOrShield === "RAPIER") {
      displayName = "《双星剣（Twin Star Saber）》";
      ultimateName = "《アストラル・クロス・ノヴァ》";
    } else if (topology === 'TOPOLOGY_DUAL' && mainWeapon === 'KATANA' && subHandWeaponOrShield === 'DAGGER') {
      displayName = '《二天一流（Dual Heaven Style）》'; ultimateName = '《無明・双龍絶影斬》';
    } else if (topology === 'TOPOLOGY_TITAN' && mainWeapon === 'SCYTHE' && subHandWeaponOrShield === 'AXE_2H') {
      displayName = '《冥王双断（Abyssal Reaper Grip）》'; ultimateName = '《カラミティ・ギロチン・レクイエム》';
    } else if (topology === "TOPOLOGY_AEGIS") {
      displayName = "《神聖剣（Divine Aegis Blade）》";
      ultimateName = "《セイクリッド・クロス・ディバイド》";
    } else if (topology === 'TOPOLOGY_IAI' && mainWeapon === 'RAPIER') {
      displayName = '《光速刺突（Luminary Rapier）》'; ultimateName = '《クエーサー・ミリオン・スラスト》';
    } else if (topology === "TOPOLOGY_IAI") {
      displayName = "《神速抜刀（Phantom Iaido）》";
      ultimateName = "《天閃・零式絶刀》";
    } else if (topology === "TOPOLOGY_TITAN") {
      displayName = "《覇王剛殻（Titan Juggernaut）》";
      ultimateName = "《ラグナロク・アースシェイカー》";
    }

    return {
      mainWeapon,subEquipment:subHandWeaponOrShield,
      skillUid: `T2_V1_${topology}_${mainWeapon}_${subHandWeaponOrShield}_${dominant}_${passive.trigger}_${element}_${['STR','VIT','AGI','DEX'].map(k=>stats[k as PrimaryStatKey]).join('_')}`,
      rulesetVersion: Rules.version, baseStats: { ...stats }, element, passive, equipmentRules: { ...Rules.rules.equipment },
      displayName, topology, ultimate: { ...ultimate, ultimateName }

    };
  }
}
