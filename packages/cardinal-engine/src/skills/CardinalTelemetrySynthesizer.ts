import { CardinalTelemetryRules as Rules } from './CardinalTelemetryRules.js';
import type { SoulItem } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { CardinalAuthorityRules as AuthorityRules } from './CardinalAuthorityRules.js';
import { PrimaryStatKey, CardinalSkillMutationEngine } from './CardinalSkillMutationEngine.js';
import { WeaponCategory } from '../weapons/CardinalUniqueGenerator.js';
import { CardinalUniqueSkillSynthesizer } from './CardinalUniqueSkillSynthesizer.js';
export const TELEMETRY_TRIGGERS = ['CLUTCH_HP10', 'PARRY_MASTER', 'SWITCH_CHAIN', 'BREAK_CRUSHER', 'SKILL_SEEKER', 'CRISIS_EDGE', 'FRONT_TANK', 'SOUL_RESONANCE', 'WEAK_HUNTER', 'FLAWLESS_WIN'] as const;
const thresholds = Rules.rules.triggers.map(t=>t.rank1Threshold);
const prefixes = ['オート', 'パリィ', 'スイッチ', 'ブレイク', 'ソード', 'クライシス', 'アイアン', 'ソウル', 'エレメンタル', 'ファントム'];
const hooks = Rules.rules.triggers.map(t=>t.hook);
export interface TelemetryUnique { skillUid: string; tierLevel: 1; displayName: string; triggerHook: string; opcodeType: string; effectValue: number; isStackable: false; rank: number }
export class CardinalTelemetrySynthesizer {
  public static synthesizeTier1(trigger: typeof TELEMETRY_TRIGGERS[number], stat: PrimaryStatKey, rank: 1 | 2 | 3): TelemetryUnique {
    Rules.assertTrigger(trigger); if (!AuthorityRules.rules.statPriority.includes(stat)) throw new Error('Unknown telemetry stat'); if (![1,2,3].includes(rank)) throw new RangeError('Invalid telemetry rank');
    const i = TELEMETRY_TRIGGERS.indexOf(trigger);
    const suffix = stat === 'VIT' ? i === 6 ? 'バスティオン' : 'ヒーリング' : stat === 'STR' ? 'テンション' : stat === 'AGI' ? i === 2 ? 'レゾナンス' : 'アクセラレート' : i === 4 ? 'シーカー' : 'インパルス';
    const opcode = stat === 'VIT' ? i === 6 ? 'OP_DMG_MITIGATE' : 'OP_TURN_HEAL' : stat === 'STR' ? 'OP_BUFF_ATK_PCT' : stat === 'AGI' ? 'OP_REDUCE_WAIT' : i === 4 ? 'OP_SP_SAVER' : 'OP_BREAK_AMP';
    return { skillUid: `T1_C${String(i).padStart(2, '0')}_${stat}_R${rank}`, tierLevel: 1, displayName: `《${prefixes[i]}${suffix}》`, triggerHook: hooks[i], opcodeType: opcode, effectValue: (stat === 'DEX' ? i === 4 ? 1 : 0.02 : stat === 'VIT' && i === 6 ? 0.05 : 0.01) * Rules.rules.rankEffectMultipliers[rank - 1], isStackable: false, rank };
  }
  public static evaluate(telemetry: Record<string, number>, stats: Record<PrimaryStatKey, number>, known: readonly string[]) {
    AuthorityRules.stats(stats);
    for (const [key,value] of Object.entries(telemetry)) { Rules.assertTrigger(key); if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Invalid telemetry counter'); }
    const slots = new Set(known.map(id=>Rules.slot(id)).filter(Boolean));
    const order = (['STR', 'AGI', 'DEX', 'VIT'] as PrimaryStatKey[]).sort((a, b) => stats[b] - stats[a]);
    return TELEMETRY_TRIGGERS.flatMap((trigger, i) => ([1, 2, 3] as const).filter(rank => (telemetry[trigger] ?? 0) >= thresholds[i] * Rules.rules.rankCountMultipliers[rank - 1]).map(rank => this.synthesizeTier1(trigger, order[rank - 1], rank))).filter(s => !slots.has(Rules.slot(s.skillUid)));
  }
  public static trySynthesizeAuthority(input: { floor: number; level: number; stats: Record<PrimaryStatKey, number>; proficiencies: Record<WeaponCategory, number>; main: WeaponCategory; sub: WeaponCategory | 'SHIELD' | 'EMPTY'; tier1Count: number; flawlessLateWins: number; soloMirrorWon: boolean; telemetry?: Record<string,number>; souls?: readonly SoulItem[] }) {
    CardinalFloorScaler.assertFloor(input.floor);
    if (!Number.isInteger(input.level) || input.level < 1 || input.level > 1000 || !Number.isSafeInteger(input.tier1Count) || input.tier1Count < 0 || !Number.isSafeInteger(input.flawlessLateWins) || input.flawlessLateWins < 0) throw new RangeError('Invalid authority gate input');
    for (const w of [...AuthorityRules.rules.oneHand, ...AuthorityRules.rules.heavy]) if (!Number.isFinite(input.proficiencies[w as WeaponCategory]) || input.proficiencies[w as WeaponCategory] < 0) throw new RangeError('Missing authority proficiency');
    const stat = CardinalSkillMutationEngine.resolveDominantStat(input.stats), sorted = Object.values(input.stats).sort((a, b) => b - a);
    const oneHand = ['SWORD_1H', 'RAPIER', 'KATANA', 'DAGGER'];
    const authority = CardinalUniqueSkillSynthesizer.synthesizeTier2Authority(input.main, input.sub, input.stats, input.telemetry, input.souls);
    const gates = [input.floor >= 75, input.level >= 750 && sorted[0] >= 850 && sorted[1] >= 700,
      input.proficiencies[input.main] >= 800 && Object.entries(input.proficiencies).filter(([w, p]) => w !== input.main && p >= 400).length >= 2,
      input.tier1Count >= 6, input.flawlessLateWins >= 30, input.soloMirrorWon];
    if (authority.topology === 'TOPOLOGY_DUAL') gates[2] &&= oneHand.includes(input.main) && oneHand.includes(input.sub) && (stat === 'AGI' || stat === 'DEX') && input.proficiencies[input.sub as WeaponCategory] >= 600;
    if (authority.topology === 'TOPOLOGY_TITAN') gates[2] &&= stat === 'STR';
    if (authority.topology === 'TOPOLOGY_AEGIS') gates[2] &&= stat === 'VIT' && (input.telemetry?.FRONT_TANK ?? 0) > 0 && AuthorityRules.passive(input.telemetry ?? {}).trigger === 'FRONT_TANK';
    if (authority.topology === 'TOPOLOGY_IAI') gates[2] &&= input.proficiencies[input.main] >= 900 && (stat === 'AGI' || stat === 'DEX');
    return { gates, preview: gates.slice(0,5).every(Boolean) ? authority : undefined, authority: gates.every(Boolean) ? authority : undefined };
  }
}
