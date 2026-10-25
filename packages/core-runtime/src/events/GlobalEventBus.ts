export type GameEventType =
  | "ON_GAME_INITIALIZED"
  | "ON_TAVERN_SCOUT_INIT"
  | "ON_MILESTONE_UPDATED"
  | "ON_NODE_RESOLVED"
  | "ON_BOSS_BATTLE_INIT"
  | "ON_COMBAT_START"
  | "ON_TACTICS_CHANGED"
  | "ON_ACTOR_TURN_START"
  | "ON_SKILL_CAST"
  | "ON_SKILL_UNLOCKED"
  | "ON_DAMAGE_CALC"
  | "ON_PARRY_SUCCESS"
  | "ON_SWITCH_ENTRY"
  | "ON_ENEMY_DEFEATED"
  | "ON_FLOOR_BOSS_VICTORY"
  | "ON_TOWN_ENTER"
  | "ON_BOSS_PHASE_2"
  | "ON_SOUL_BURST"
  | "ON_DAMAGE_TAKEN"
  | "ON_COMBAT_END"
  | "ON_FLOOR_UNLOCKED";

export type EventHandler<T = unknown> = (payload: T) => void;

export class GlobalEventBus {
  private listeners: Map<GameEventType, Set<EventHandler<any>>> = new Map();

  public on<T = unknown>(event: GameEventType, handler: EventHandler<T>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler);
    return () => this.listeners.get(event)?.delete(handler);
  }

  public emit<T = unknown>(event: GameEventType, payload: T): void {
    const handlers = this.listeners.get(event);
    if (!handlers) return;
    for (const fn of handlers) {
      fn(payload);
    }
  }
}
