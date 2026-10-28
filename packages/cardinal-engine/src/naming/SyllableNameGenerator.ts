import { containsEmoji, forbiddenMatches } from '../text/NarrativeGovernance.js';
import { SeededPRNG } from "../prng/SeededPRNG.js";

export type CombatRoleType = "DPS" | "TANK" | "HEAL" | "PLAYER";

const PREFIX_POOL = ["ル", "ヴ", "エ", "レ", "セ", "ク", "カ", "オ", "ア", "ジ", "ノ", "シ", "テ", "ハ", "ロ", "ユ"] as const;
const CORE_POOL = ["シ", "ル", "オ", "ス", "ア", "ナ", "リ", "ド", "ロ", "ラ", "レ", "ン", "ディ", "ギ"] as const;
const SUFFIX_POOL = ["アン", "ス", "ア", "ク", "ト", "ド", "ン", "エル", "イン", "フィ", "ル", "アス"] as const;

const ROLE_PREFIX_BIAS: Record<CombatRoleType, readonly string[]> = {
  DPS: ["セ", "シ", "ル", "レ", "カ", "ジ"],
  TANK: ["ヴ", "オ", "ク", "ロ", "ハ", "ア"],
  HEAL: ["ノ", "エ", "テ", "ユ", "ア", "セ"],
  PLAYER: PREFIX_POOL
};

const GAMER_TAGS: Record<CombatRoleType, readonly string[]> = {
  DPS: ["Shadow", "Blade", "Spike", "Edge", "Gale", "Slash", "Lynx", "Ace"],
  TANK: ["Falcon", "Chrome", "Onyx", "Flint", "Wolf", "Rex", "Storm", "Rust"],
  HEAL: ["Silver", "Zephyr", "Frost", "Nova", "Ash", "Raven", "Zero", "Cross"],
  PLAYER: ["Shadow", "Blade", "Falcon", "Silver", "Gale", "Nova", "Raven", "Zero"]
};

export class SyllableNameGenerator {
  public static enumerateSyllableCandidates(): string[] {
    return PREFIX_POOL.flatMap(p => CORE_POOL.flatMap(c => SUFFIX_POOL.map(s => `${p}${c}${s}`)));
  }
  public static isNameAllowed(name: string): boolean {
    const trimmed = name.trim();
    if (trimmed.length < 4 || trimmed.length > 6) return false;
    return !containsEmoji(trimmed) && forbiddenMatches(trimmed).length === 0 && /^[\p{L}\p{N}_-]+$/u.test(trimmed);
  }

  public static generateCharacterName(
    prng: SeededPRNG,
    role: CombatRoleType = "PLAYER",
    existingNames: readonly string[] = []
  ): string {
    const tagSelected = prng.nextFloat() < 0.25;
    // Large persistent rosters can exhaust the finite role-specific tag pool.
    const useGamerTag = tagSelected && GAMER_TAGS[role].some(tag => this.isNameAllowed(tag) && !existingNames.includes(tag));
    for (let attempt = 0; attempt < 100; attempt++) {
      let candidate = "";

      if (useGamerTag) {
        candidate = prng.pick(GAMER_TAGS[role]);
      } else {
        const prefix = prng.nextFloat() < 0.70 ? prng.pick(ROLE_PREFIX_BIAS[role]) : prng.pick(PREFIX_POOL);
        const core = prng.pick(CORE_POOL);
        const suffix = prng.pick(SUFFIX_POOL);
        candidate = `${prefix}${core}${suffix}`;
        if (/([アイウエオ])\1/.test(candidate)) continue;
        // Phonotactic cleanup: prevent double 'ン'
        candidate = candidate.replace(/ンン+/g, "ン");
        if (candidate.length < 4 || candidate.length > 6) continue;
      }

      if (this.isNameAllowed(candidate) && !existingNames.includes(candidate)) {
        return candidate;
      }
    }
    throw new Error('Could not generate a distinct allowed name');
  }
}
