import { CardinalFloorScaler, skills, WeaponCategory } from '@necromance/cardinal-engine';
import { GlobalEventBus } from '../events/GlobalEventBus.js';
export class WeaponProficiencyManager {
  public static gain(floor: number, weapon: WeaponCategory, current: number, action: 'NORMAL_ATTACK' | 'SWORD_SKILL_TIER1' | 'SWORD_SKILL_TIER2' | 'SWORD_SKILL_TIER3' | 'PARRY_OR_SWITCH', events?: GlobalEventBus) {
    if (!Number.isFinite(current) || current < 0 || current > 1000 || !Object.hasOwn(skills.proficiencySystem.actionBaseGains, action)) throw new RangeError('Invalid proficiency progress');
    const next = Math.max(current, Math.min(CardinalFloorScaler.getProficiencyCap(floor), Math.round((current + skills.proficiencySystem.actionBaseGains[action]) * 100) / 100));
    const unlocked = skills.weaponArchetypes.find(w => w.weaponType === weapon)!.skills.filter(s => s.unlockProf > current && s.unlockProf <= next);
    unlocked.forEach(skill => events?.emit('ON_SKILL_UNLOCKED', { weaponType: weapon, skillId: skill.skillId }));
    return { proficiency: next, unlocked: unlocked.map(s => s.skillId) };
  }
}
