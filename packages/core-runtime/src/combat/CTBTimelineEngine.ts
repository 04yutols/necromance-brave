import { AuthorityEffectResolver as Authority } from './AuthorityEffectResolver.js';
import { BuffStackingResolver } from './BuffStackingResolver.js';
import { EquipmentEffectResolver as Equipment } from './EquipmentEffectResolver.js';
import { config } from '@necromance/cardinal-engine';
import { CombatActor, deriveStats } from './types.js';
import { GlobalEventBus } from '../events/GlobalEventBus.js';
import { TrapConditionManager as Traps } from './TrapConditionManager.js';
export class CTBTimelineEngine {
  public count = 0;
  constructor(public readonly actors: CombatActor[], private readonly events = new GlobalEventBus()) {}
  public static weightMultiplier(actor: CombatActor): number {
    const ratio = actor.totalWT / (10 + actor.stats.STR * 0.05);
    return ratio < 0.5 ? 0.9 : ratio < 0.85 || Authority.is(actor,'TOPOLOGY_TITAN') ? 1 : 1.15;
  }
  public static actionWait(actor: CombatActor, baseDelay: number, postDelay: number, options: { affixDelayRed?: number; flatPostRed?: number; uniqueWaitRed?: number; combo?: boolean } = {}) {
    const speed = deriveStats(actor.level, {...actor.stats, AGI:actor.stats.AGI*(1+BuffStackingResolver.bonus(actor,'AGI'))}).speedFactor * this.weightMultiplier(actor);
    const paralysis = Math.max(actor.ailments.AIL_04_PARALYSIS ? 1.35 : 1, Traps.has(actor, 'PARALYSIS') ? config.trapRules.paralysisPostMultiplier : 1);
    const delayRed = Math.min(config.soulRules.caps.postDelayReductionBps / 10000, (options.affixDelayRed ?? 0) + (Equipment.effects(actor).postDelayReductionBps ?? 0) / 10000);
    const post = Math.max(0, Math.floor(postDelay * speed * (1 - delayRed) * (options.combo ? 0.85 : 1) * paralysis) - (options.flatPostRed ?? 0));
    return { postDelay: post, waitCount: Math.max(1, Math.floor(baseDelay * speed * (1 - (options.uniqueWaitRed ?? 0)) * (options.combo ? 0.8 : 1)) + post) };
  }
  public schedule(actor: CombatActor, baseDelay: number, postDelay: number, combo = false): void {
    const delay = CTBTimelineEngine.actionWait(actor, baseDelay, postDelay, { combo });
    actor.waitCount = delay.waitCount; actor.activePostDelay = delay.postDelay;
  }
  public advance(onElapsed: (counts: number) => void = () => {}): CombatActor | undefined {
    const living = this.actors.filter(a => a.hp > 0);
    if (!living.length) return undefined;
    const delta = Math.min(...living.map(a => a.waitCount));
    if (delta < 0 || !Number.isFinite(delta)) throw new Error('Invalid CTB wait');
    this.elapse(delta, onElapsed);
    const actor = living.find(a => a.hp > 0 && a.waitCount === 0);
    return actor;
  }
  public elapse(delta: number, onElapsed: (counts: number) => void = () => {}): void {
    const living = this.actors.filter(a => a.hp > 0);
    if (!Number.isInteger(delta) || delta < 0 || living.some(a => a.waitCount < delta)) throw new RangeError('Cannot advance past a ready actor');
    this.count += delta;
    for (const actor of this.actors) {
      actor.waitCount = Math.max(0, actor.waitCount - delta);
      for (const key of ['activePostDelay', 'parryRemaining', 'provokeRemaining', 'guardRemaining', 'superArmorRemaining','authorityParryRemaining'] as const) actor[key] = Math.max(0, (actor[key] ?? 0) - delta);
      for (const buff of actor.buffs) if(buff.turns===undefined)buff.remaining -= delta;
      actor.buffs = actor.buffs.filter(b => b.remaining > 0);
    }
    onElapsed(delta);
  }
  public beginParry(actor: CombatActor, enemyWait: number): boolean {
    if (actor.hp <= 0 || actor.sp < 10 || enemyWait > Authority.parryWindow(actor) || enemyWait < 0 || !Traps.canReact(actor)) return false;
    actor.sp -= 10; this.schedule(actor, 8, 5); actor.parryRemaining = Authority.parryWindow(actor)+1; return true;
  }
  public resolveParry(actor: CombatActor, enemyId: string, recoveryMultiplier = 1): boolean {
    if (actor.parryRemaining <= 0) return false;
    actor.sp = Math.min(actor.maxSp, actor.sp + Math.floor(35 * recoveryMultiplier)); actor.activePostDelay = 0; actor.waitCount = 0; actor.parryRemaining = 0;
    this.events.emit('ON_PARRY_SUCCESS', { actorId: actor.id, enemyId }); return true;
  }
}
