import { CombatActor, RuntimeEnemy, TacticsStance } from './types.js';
import { SeededPRNG } from '@necromance/cardinal-engine';
import { GlobalEventBus } from '../events/GlobalEventBus.js';
import { TrapConditionManager as Traps } from './TrapConditionManager.js';
export class PartyFormationManager {
  public slots: string[];
  public switchCooldown = 0;
  public chain = 0;
  public chainRemaining = 0;
  public stance: TacticsStance = 'HATE_DIVERT';
  public counterSupport = false;
  public setCounterSupport(enabled:boolean){if(typeof enabled!=='boolean')throw new Error('Invalid counter support order');this.counterSupport=enabled;}
  constructor(public readonly party: CombatActor[], private readonly events = new GlobalEventBus(), public trackFront = true) {
    this.slots = ['PLAYER', 'TANK', 'DPS', 'HEAL','ENEMY'].flatMap(role => party.filter(a=>a.role===role).map(a=>a.id));
  }
  public isFront(actor: CombatActor): boolean { return this.slots.indexOf(actor.id) < 2; }
  public setStance(stance: TacticsStance): void { this.stance = stance; this.events.emit('ON_TACTICS_CHANGED', { stance, counterSupport: this.counterSupport }); }
  public elapse(counts: number): void {
    this.switchCooldown = Math.max(0, this.switchCooldown - counts);
    this.chainRemaining = Math.max(0, this.chainRemaining - counts);
    if (this.chain && !this.chainRemaining) this.finishChain();
  }
  public finishChain(): void { this.chain = 0; this.chainRemaining = 0; this.switchCooldown = this.stance === 'ACTIVE_SWITCH' ? 24 : 30; }
  public autoShift(): void {
    for (let i = 0; i < Math.min(2,this.slots.length); i++) if (this.party.find(a => a.id === this.slots[i])!.hp <= 0) {
      const candidate = [...this.party].filter(a => a.hp > 0 && !this.isFront(a)).sort((a, b) => ['PLAYER', 'TANK', 'DPS', 'HEAL'].indexOf(a.role) - ['PLAYER', 'TANK', 'DPS', 'HEAL'].indexOf(b.role))[0];
      if (candidate) { const j = this.slots.indexOf(candidate.id); [this.slots[i], this.slots[j]] = [this.slots[j], this.slots[i]]; }
    }
    if(this.trackFront)for(const actor of this.party)actor.tier1Front=actor.hp>0&&this.isFront(actor);
  }
  public responder(outgoing: CombatActor, enemy: RuntimeEnemy): CombatActor | undefined {
    const defensive = outgoing.hp / outgoing.maxHp < 0.4 || this.stance === 'HATE_DIVERT' || this.stance === 'DEFENSE_HEAL';
    const score = (a: CombatActor) => (a.role === 'DPS' ? 100 : a.role === 'TANK' ? defensive ? 200 : 70 : a.role === 'PLAYER' ? 110 : 20) + (enemy.ailments.AIL_05_FREEZE && (a.physicalAttr === 'STRIKE' || a.element === 'FIRE') ? 80 : 0) + a.hp / a.maxHp * 20;
    return this.party.filter(a => !this.isFront(a) && a.hp > 0 && a.sp >= 25 && !a.ailments.AIL_04_PARALYSIS && !Traps.has(a, 'PARALYSIS') && Traps.canReact(a)).sort((a, b) => score(b) - score(a))[0];
  }
  public switch(outgoing: CombatActor, incoming: CombatActor, enemy: RuntimeEnemy, rng: SeededPRNG): { damageMult: number; breakMult: number; forceBreak: boolean } | undefined {
    if (!this.isFront(outgoing) || this.isFront(incoming) || outgoing.hp <= 0 || incoming.hp <= 0 || outgoing.activePostDelay <= 0 || incoming.sp < 25 || this.switchCooldown > 0 || this.chain >= 3) return undefined;
    if (!Traps.canReact(outgoing) || !Traps.canReact(incoming)) return undefined;
    if (incoming.ailments.AIL_04_PARALYSIS || Traps.has(incoming, 'PARALYSIS')) return undefined;
    if ((outgoing.ailments.AIL_04_PARALYSIS || Traps.has(outgoing, 'PARALYSIS')) && rng.nextFloat() < 0.3) return undefined;
    const i = this.slots.indexOf(outgoing.id), j = this.slots.indexOf(incoming.id);
    [this.slots[i], this.slots[j]] = [this.slots[j], this.slots[i]];
    outgoing.waitCount = Math.max(0, outgoing.waitCount - outgoing.activePostDelay); outgoing.activePostDelay = 0;
    incoming.sp -= 25; incoming.waitCount = 15; incoming.activePostDelay = 15;
    const hate = outgoing.hate * 0.5; outgoing.hate -= hate; incoming.hate += hate;
    this.chain++; this.chainRemaining = 15;
    const stage = this.chain;
    if (stage === 2) enemy.waitCount += 4;
    this.events.emit('ON_SWITCH_ENTRY', { actorId: incoming.id, outgoingId: outgoing.id, stage });
    if (stage === 3) this.finishChain();
    return { damageMult: [1.35, 1.65, 2.2][stage - 1] + (this.stance === 'ACTIVE_SWITCH' ? 0.15 : 0), breakMult: [1.5, 2, 0][stage - 1], forceBreak: stage === 3 };
  }
}
