import { PrimaryStatKey } from "./CardinalSkillMutationEngine.js";
import { WeaponCategory } from "../weapons/CardinalUniqueGenerator.js";

export type StanceTopologyType = "TOPOLOGY_DUAL" | "TOPOLOGY_TITAN" | "TOPOLOGY_AEGIS" | "TOPOLOGY_IAI";

export interface SynthesizedUltimateSpec {
  ultimateName: string;
  spCost: 75;
  hitCount: number;
  totalDamageMult: number;
}

export interface SynthesizedTier2Authority {
  skillUid: string;
  displayName: string;
  topology: StanceTopologyType;
  ultimate: SynthesizedUltimateSpec;
}

export class CardinalUniqueSkillSynthesizer {
  public static synthesizeTier2Authority(
    mainWeapon: WeaponCategory,
    subHandWeaponOrShield: WeaponCategory | "SHIELD" | "EMPTY",
    stats: Record<PrimaryStatKey, number>
  ): SynthesizedTier2Authority {
    const isTwoHander = mainWeapon === "AXE_2H" || mainWeapon === "SCYTHE" || mainWeapon === "MACE_2H";
    let topology: StanceTopologyType = "TOPOLOGY_DUAL";

    if (subHandWeaponOrShield === "EMPTY") {
      topology = "TOPOLOGY_IAI";
    } else if (isTwoHander) {
      topology = "TOPOLOGY_TITAN";
    } else if (subHandWeaponOrShield === "SHIELD") {
      topology = "TOPOLOGY_AEGIS";
    } else {
      topology = "TOPOLOGY_DUAL";
    }

    const baseHits =
      topology === "TOPOLOGY_DUAL" ? 7 :
      topology === "TOPOLOGY_TITAN" ? 3 :
      topology === "TOPOLOGY_AEGIS" ? 4 : 9;

    const hitCount = Math.min(24, Math.max(5, baseHits + Math.floor(stats.AGI / 120) + Math.floor(stats.DEX / 250)));
    const totalDamageMult = Number(
      (6.0 + Math.min(1.5, (stats.STR + stats.AGI + stats.DEX) / 2000)).toFixed(2)
    );

    let displayName = "《天稟の秘匿権能》";
    let ultimateName = `《神速・${hitCount}連絶斬》`;

    if (topology === "TOPOLOGY_DUAL" && mainWeapon === "SWORD_1H" && subHandWeaponOrShield === "SWORD_1H") {
      displayName = "《二刀流（Dual Blades）》";
      ultimateName = "《エクリプス・ランページ》";
    } else if (topology === "TOPOLOGY_DUAL" && mainWeapon === "SWORD_1H" && subHandWeaponOrShield === "RAPIER") {
      displayName = "《双星剣（Twin Star Saber）》";
      ultimateName = "《アストラル・クロス・ノヴァ》";
    } else if (topology === "TOPOLOGY_AEGIS") {
      displayName = "《神聖剣（Divine Aegis Blade）》";
      ultimateName = "《セイクリッド・クロス・ディバイド》";
    } else if (topology === "TOPOLOGY_IAI") {
      displayName = "《神速抜刀（Phantom Iaido）》";
      ultimateName = "《天閃・零式絶刀》";
    } else if (topology === "TOPOLOGY_TITAN") {
      displayName = "《覇王剛殻（Titan Juggernaut）》";
      ultimateName = "《ラグナロク・アースシェイカー》";
    }

    return {
      skillUid: `T2_${topology}_${mainWeapon}_${subHandWeaponOrShield}_${["STR", "AGI", "DEX", "VIT"].reduce((best, key) => stats[key as PrimaryStatKey] > stats[best as PrimaryStatKey] ? key : best)}`,
      displayName,
      topology,
      ultimate: {
        ultimateName,
        spCost: 75,
        hitCount,
        totalDamageMult
      }
    };
  }
}
