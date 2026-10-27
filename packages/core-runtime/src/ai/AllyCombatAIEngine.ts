import { CardinalSwordSkillRules } from '@necromance/cardinal-engine';
import { planSwordSkill, swordSkillPlanContext } from '../combat/SwordSkillPlanner.js';
import { CombatActor, RuntimeEnemy, TacticsStance } from '../combat/types.js';
export type AllyAction = { kind: 'ULTIMATE' | 'SKILL' | 'SOUL' | 'NORMAL' | 'LIGHT' | 'MID' | 'HEAVY' | 'PARRY' | 'GUARD' | 'PROVOKE' | 'BUFF' | 'HEAL' | 'POTION' | 'CLEANSE'; targetId?: string; skillId?: string; targetRow?: 'FRONT'|'BACK' };
const reserve = { DPS: [0, 20, 30, 35], TANK: [15, 30, 35, 25], HEAL: [25, 35, 50, 30], PLAYER: [0, 20, 30, 25], ENEMY: [0, 0, 0, 0] };
export class AllyCombatAIEngine {
  public static decideTurnAction(actor: CombatActor, party: CombatActor[], enemy: RuntimeEnemy, stance: TacticsStance, legacy=false,catalogVersion:string=CardinalSwordSkillRules.version,counterSupport=false): AllyAction {
    const action=this.decideLegacy(actor,party,enemy,stance,counterSupport);
    if(!legacy&&actor.skillPolicy!=='LEGACY'&&['LIGHT','MID','HEAVY'].includes(action.kind)){
      const tier=action.kind==='HEAVY'?3:action.kind==='MID'?2:1;
      const context=swordSkillPlanContext(actor,enemy);
      const skills=CardinalSwordSkillRules.forWeapon(actor.weaponType,catalogVersion).filter(s=>s.tier<=tier&&s.unlockProf<=actor.proficiency).map(s=>planSwordSkill(actor,enemy,s.skillId,catalogVersion,context)).filter(s=>s.cost<=actor.sp).sort((a,b)=>b.skill.tier-a.skill.tier||(catalogVersion==='1.0.0'?b.skill.totalMultiplier/b.skill.spCost-a.skill.totalMultiplier/a.skill.spCost:b.mutation.damageMult/Math.max(1,b.cost)-a.mutation.damageMult/Math.max(1,a.cost)));
      return skills[0]?{kind:'SKILL',skillId:skills[0].skill.skillId}: {kind:'NORMAL'};
    }return action;
  }
  private static decideLegacy(actor: CombatActor, party: CombatActor[], enemy: RuntimeEnemy, stance: TacticsStance,counterSupport=false): AllyAction {
    const threshold = stance === 'FOCUS_ASSAULT' ? 0.35 : stance === 'DEFENSE_HEAL' ? 0.65 : 0.45;
    const targets = party.filter(a => a.hp > 0).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    const critical = targets.find(a => a.role === 'PLAYER' && a.hp / a.maxHp < threshold) ?? targets.find(a => a.id === actor.id && a.hp / a.maxHp < (stance === 'FOCUS_ASSAULT' ? 0.3 : stance === 'DEFENSE_HEAL' ? 0.6 : 0.4));
    const afflicted = targets.find(a => a.trapConditions || a.ailments.AIL_05_FREEZE || a.ailments.AIL_04_PARALYSIS || (a.ailments.AIL_03_BLEED?.stacks ?? 0) >= 4 || a.ailments.AIL_06_CURSE || stance === 'DEFENSE_HEAL' && Object.keys(a.ailments).length);
    if (afflicted && actor.potions.cleanse > 0) return { kind: 'CLEANSE', targetId: afflicted.id };
    if (critical) {
      if (actor.role === 'HEAL' && actor.sp >= 25) return { kind: 'HEAL', targetId: critical.id };
      if (actor.potions.hp > 0 && (critical.id === actor.id || actor.role === 'HEAL' || critical.role === 'PLAYER')) return { kind: 'POTION', targetId: critical.id };
    }
    if(counterSupport&&actor.role!=='PLAYER'&&actor.role!=='ENEMY')return{kind:'GUARD'};
    if (enemy.charging && enemy.waitCount <= 5 && actor.role === 'PLAYER' && actor.sp >= 10) return { kind: 'PARRY' };
    if (actor.role === 'TANK') {
      if (enemy.charging && enemy.waitCount <= 5) return { kind: 'GUARD' };
      if (actor.provokeRemaining <= 3 && actor.sp >= 15) return { kind: 'PROVOKE' };
    }
    if (actor.role === 'HEAL' && actor.sp >= 20 && !party.some(a => a.buffs.some(b => b.groupId === 'GRP_ATK_UP'))) return { kind: 'BUFF' };
    const usable = actor.sp - reserve[actor.role][['FOCUS_ASSAULT', 'HATE_DIVERT', 'DEFENSE_HEAL', 'ACTIVE_SWITCH'].indexOf(stance)];
    if (actor.soulBurst && stance !== 'DEFENSE_HEAL' && usable >= 40 && enemy.breakRemaining > 0) return { kind: 'SOUL' };
    if (stance !== 'DEFENSE_HEAL' && actor.sp >= 55 && (enemy.breakRemaining > 0 || enemy.ailments.AIL_05_FREEZE || usable >= 55)) return { kind: 'HEAVY' };
    if (stance !== 'DEFENSE_HEAL' && usable >= 35) return { kind: 'MID' };
    if (usable >= 20) return { kind: 'LIGHT' };
    return { kind: 'NORMAL' };
  }
}
