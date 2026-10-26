import { Buff, CombatActor } from './types.js';
import { CombatDamageAndBuffResolver } from './CombatDamageAndBuffResolver.js';
export class BuffStackingResolver {
  public static apply(actor: CombatActor, buff: Buff): void {
    if (actor.enhancedCurse && actor.ailments.AIL_06_CURSE && buff.potency > 0) return;
    const same = actor.buffs.find(b => buff.bucket === 'C' ? b.skillUid === buff.skillUid : b.groupId === buff.groupId);
    if (!same) { actor.buffs.push({ ...buff }); return; }
    if (!buff.stackable && same.skillUid === buff.skillUid) { same.remaining = Math.max(same.remaining, buff.remaining); if(buff.turns!==undefined){same.turns=Math.max(same.turns??0,buff.turns);same.appliedAction=buff.appliedAction;} return; }
    if (buff.potency < 0 && same.potency < 0 ? buff.potency <= same.potency : buff.potency >= same.potency) Object.assign(same, buff);
    else same.remaining = Math.max(same.remaining, buff.remaining);
  }
  public static bonus(actor:CombatActor,stat:'AGI'|'EVA'|'RES'):number{return Math.max(-.5,Math.min(.8,actor.buffs.filter(b=>b.stat===stat).reduce((n,b)=>n+b.potency,0)));}
  public static effective(actor: CombatActor, stat: 'ATK' | 'DEF', situational = 1): number {
    const active = actor.buffs.filter(b => b.stat === stat && b.bucket === 'B');
    const buffs = active.filter(b => b.potency > 0).reduce((s, b) => s + b.potency, 0);
    let debuffs = -active.filter(b => b.potency < 0).reduce((s, b) => s + b.potency, 0);
    if (stat === 'DEF') debuffs += (actor.ailments.AIL_02_BURN?.stacks ?? 0) * 0.1;
    return CombatDamageAndBuffResolver.resolveFourBucketStat(stat === 'ATK' ? actor.atk : actor.def, 0, 0, buffs, debuffs, actor.buffs.filter(b => b.stat === stat && b.bucket === 'C').map(b => b.potency), situational);
  }
}
