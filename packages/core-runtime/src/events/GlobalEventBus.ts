import type { WeaponCategory, MonsterDef, SpotType, BehaviorNode } from '@necromance/cardinal-engine';
import type { TacticsStance } from '../combat/types.js';

export interface EnemyAttackResult {actorId:string;hpBefore:number;hpAfter:number;hits:number[];parried:boolean;evaded:boolean}
export interface EnemyAttackObservation {enemyId:string;castId:string;node:BehaviorNode;results:EnemyAttackResult[]}
export interface GameEventPayloads {
  ON_GAME_INITIALIZED: { accountId: number };
  ON_TAVERN_SCOUT_INIT: { masterSeed: number; floor: number };
  ON_MILESTONE_UPDATED: { floor: number; milestoneIdx: number; rewards: { col: number; lowOre: number; midOre: number; highOre: number; soulDust: number; cleanse: number } };
  ON_NODE_RESOLVED: { floor: number; spotId: SpotType; nodeType: string };
  ON_BOSS_BATTLE_INIT: { floor: number };
  ON_COMBAT_START: { floor: number; enemyId: string };
  ON_TACTICS_CHANGED: { stance: TacticsStance; counterSupport: boolean };
  ON_ACTOR_TURN_START: { actorId: string; count: number };
  ON_SKILL_CAST: { actorId: string; kind: 'LIGHT' | 'MID' | 'HEAVY'; skillId?: string };
  ON_SKILL_UNLOCKED: { weaponType: WeaponCategory; skillId: string };
  ON_DAMAGE_CALC: { actorId: string; targetId: string; damage: number; skillId?: string; hits?: number; source?: 'AEGIS_COUNTER' };
  ON_PARRY_SUCCESS: { actorId: string; enemyId: string };
  ON_SWITCH_ENTRY: { actorId: string; outgoingId: string; stage: number };
  ON_ENEMY_DEFEATED: CombatOutcome;
  ON_FLOOR_BOSS_VICTORY: { floor: number };
  ON_TOWN_ENTER: { floor: number; returnReason: 'RETURN'; digest: string[] };
  ON_BOSS_PHASE_2: { floor: number };
  ON_SOUL_BURST: { actorId: string };
  ON_ENEMY_ATTACK_RESOLVED: EnemyAttackObservation;
  ON_DAMAGE_TAKEN: { actorId: string; sourceId: string; damage: number; singleTarget: boolean; front: boolean };
  ON_COMBAT_END: CombatOutcome;
  ON_FLOOR_UNLOCKED: { floor: number };
}
export interface CombatOutcome { floor: number; enemyId: string; won: boolean; rank: MonsterDef['rank']; }
export type GameEventType = keyof GameEventPayloads;
export type EventHandler<T> = (payload: Readonly<T>) => void;
export interface EventDeliveryError { event: GameEventType; message: string; }
function freeze(value: unknown): void {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return;
  for (const child of Object.values(value)) freeze(child);
  Object.freeze(value);
}

/** Synchronous observation only. Delivery failures never interrupt domain settlement. */
export class GlobalEventBus {
  private listeners = new Map<GameEventType, Set<EventHandler<any>>>();
  private failures: EventDeliveryError[] = [];
  public takeDeliveryErrors(): EventDeliveryError[] { return this.failures.splice(0); }
  private failed(event: GameEventType, error: unknown): void {
    this.failures.push({ event, message: error instanceof Error ? error.message : String(error) });
    if (this.failures.length > 32) this.failures.shift();
  }
  public on<K extends GameEventType>(event: K, handler: EventHandler<GameEventPayloads[K]>): () => void {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(handler);
    return () => { this.listeners.get(event)?.delete(handler); };
  }
  public emit<K extends GameEventType>(event: K, payload: GameEventPayloads[K]): void {
    const handlers = [...(this.listeners.get(event) ?? [])];
    if (!handlers.length) return;
    let snapshot: GameEventPayloads[K];
    try { snapshot = structuredClone(payload); freeze(snapshot); }
    catch (error) { this.failed(event, error); return; }
    for (const handler of handlers) {
      try {
        const result = handler(snapshot) as unknown;
        if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
          Promise.resolve(result).catch(error => this.failed(event, error));
        }
      } catch (error) { this.failed(event, error); }
    }
  }
}
