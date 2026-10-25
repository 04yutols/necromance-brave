export type PrimaryStatKey = "STR" | "VIT" | "AGI" | "DEX";
export type SoulElementKey = "NONE" | "FIRE" | "ICE" | "BOLT" | "DARK";

export interface BaseSwordSkillSpec {
  skillId: string;
  name: string;
  tier: 1 | 2 | 3;
  spCost: number;
  baseDelay: number;
  postDelay: number;
  damageMult: number;
  hitCount: number;
  baseBreak: number;
}

export interface MutatedSwordSkillSpec extends BaseSwordSkillSpec {
  mutationPrefix: string;
  elementSuffix: string;
  critBonusPct: number;
  superArmorActive: boolean;
  hpLeechPct: number;
  ailmentChanceMultiplier: number;
  weakBreakMultiplier: number;
  castDamageTakenMultiplier: number;
  element: SoulElementKey;
  physicalRatio: number;
  elementRatio: number;
  bonusAilment?: string;
  bonusAilmentChance: number;
}

export class CardinalSkillMutationEngine {
  public static resolveDominantStat(stats: Record<PrimaryStatKey, number>): PrimaryStatKey {
    const order: PrimaryStatKey[] = ["STR", "AGI", "DEX", "VIT"];
    return order.reduce((best, cur) => (stats[cur] > stats[best] ? cur : best), "STR");
  }

  public static resolveMutatedSkill(base: BaseSwordSkillSpec, stats: Record<PrimaryStatKey, number>, proficiency: number, soulElement: SoulElementKey = "NONE") {
    return this.mutateSkill(base, stats, proficiency, soulElement);
  }
  public static mutateSkill(
    base: BaseSwordSkillSpec,
    stats: Record<PrimaryStatKey, number>,
    proficiency: number,
    soulElement: SoulElementKey = "NONE"
  ): MutatedSwordSkillSpec {
    if (proficiency < 350.0 || (base.tier === 3 && proficiency < 600.0)) {
      return {
        ...base,
        mutationPrefix: "",
        elementSuffix: "",
        critBonusPct: 0,
        superArmorActive: false,
        hpLeechPct: 0, ailmentChanceMultiplier: 1, weakBreakMultiplier: 1, castDamageTakenMultiplier: 1, element: "NONE", physicalRatio: 1, elementRatio: 0, bonusAilmentChance: 0
      };
    }

    const dom = this.resolveDominantStat(stats);
    let prefix = "";
    let damageMult = base.damageMult;
    let baseBreak = base.baseBreak;
    let baseDelay = base.baseDelay;
    let postDelay = base.postDelay;
    let hitCount = base.hitCount;
    let critBonusPct = 0;
    let superArmorActive = false;
    let hpLeechPct = 0;

    if (dom === "STR") {
      prefix = "剛閃・";
      damageMult = Number((damageMult * 1.15).toFixed(2));
      baseBreak = Math.floor(baseBreak * 1.25);
      postDelay += 2;
    } else if (dom === "AGI") {
      prefix = "迅閃・";
      hitCount += 1;
      baseDelay = Math.max(4, Math.floor(baseDelay * 0.80));
      postDelay = Math.max(5, Math.floor(postDelay * 0.80));
    } else if (dom === "DEX") {
      prefix = "穿閃・";
      critBonusPct = 15;
      // DEX affects weak hits only; base Break remains unchanged.
    } else {
      prefix = "剛毅・";
      superArmorActive = true;
      hpLeechPct = 3;
    }

    let elementSuffix = "";
    if (proficiency >= 600.0 && soulElement !== "NONE") {
      const map: Record<Exclude<SoulElementKey, "NONE">, string> = {
        FIRE: "・焔",
        ICE: "・零",
        BOLT: "・雷",
        DARK: "・冥"
      };
      elementSuffix = map[soulElement];
    }

    return {
      ...base,
      name: `${prefix}${base.name}${elementSuffix}`,
      damageMult,
      baseBreak,
      baseDelay,
      postDelay,
      hitCount,
      mutationPrefix: prefix,
      elementSuffix,
      critBonusPct,
      superArmorActive,
      hpLeechPct,
      ailmentChanceMultiplier: dom === "DEX" ? 1.3 : 1,
      weakBreakMultiplier: dom === "DEX" ? 1.2 : 1,
      castDamageTakenMultiplier: dom === "VIT" ? 0.75 : 1,
      element: elementSuffix ? soulElement : "NONE",
      physicalRatio: elementSuffix ? 0.5 : 1,
      elementRatio: elementSuffix ? 0.5 : 0,
      bonusAilment: elementSuffix ? ({ FIRE: "AIL_02_BURN", ICE: "AIL_05_FREEZE", BOLT: "AIL_04_PARALYSIS", DARK: "AIL_01_POISON", NONE: undefined }[soulElement]) : undefined,
      bonusAilmentChance: elementSuffix ? soulElement === "ICE" ? 0.2 : 0.25 : 0
    };
  }
}
