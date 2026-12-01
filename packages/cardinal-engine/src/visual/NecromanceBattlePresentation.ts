import { NecromanceRules } from '../necromance/NecromanceRules.js';

export const NECROMANCE_BATTLE_PRESENTATION_VERSION = 'nb-opening-presentation-1.0.0';

type Role = 'PROTAGONIST' | 'UNDEAD' | 'ENEMY' | 'RESCUE';
export type NecromanceSilhouette = 'hero' | 'demon' | 'wolf' | 'shell' | 'wisp' | 'slime' | 'skeleton' | 'armor' | 'guardian' | 'living' | 'unknown';

export function necromanceSilhouette(role: Role, speciesId: string | undefined, transformed = false): NecromanceSilhouette {
  if (role === 'PROTAGONIST') return transformed ? 'demon' : 'hero';
  if (role === 'RESCUE') return 'living';
  if (!speciesId) return role === 'ENEMY' ? 'guardian' : 'unknown';
  switch (NecromanceRules.species(speciesId).skeleton) {
    case 'SKEL_WOLF': return 'wolf';
    case 'SKEL_INSECT': return 'shell';
    case 'SKEL_WRAITH': return 'wisp';
    case 'SKEL_SLIME': return 'slime';
    case 'SKEL_SKELETON': return 'skeleton';
    case 'SKEL_ARMOR': return 'armor';
    default: return 'unknown';
  }
}

interface RecordedEvent { eventId: string; kind: string; payload: Record<string, unknown> }
export interface NecromanceCue {
  eventId: string;
  actorId: string | null;
  targetId: string | null;
  abilityId: string | null;
  kind: 'hit' | 'guard' | 'support' | 'bind' | 'interrupt' | 'tell' | 'form' | 'contribution' | 'status' | 'ineffective' | 'skip';
  damage?: number;
  detail?: string;
}
const abilities = new Map(NecromanceRules.snapshot().abilities.map(ability => [ability.id, ability]));
const string = (value: unknown) => typeof value === 'string' ? value : null;
const stateKind = (value: unknown) => value && typeof value === 'object' && 'kind' in value ? value.kind : null;
const effectCues = { GUARD: 'guard', SUPPORT: 'support', BIND: 'bind', INTERRUPT: 'interrupt' } as const;

/** Project the committed domain events in their recorded order. No outcome is inferred from an animation. */
export function necromanceBattleCues(events: readonly RecordedEvent[], heroId: string): NecromanceCue[] {
  return events.flatMap((event): NecromanceCue[] => {
    const p = event.payload;
    const cue = { eventId: event.eventId, actorId: string(p.actorId), targetId: string(p.targetId), abilityId: string(p.abilityId) };
    if (event.kind === 'ENEMY_PREPARED') return [{ ...cue, kind: 'tell', detail: p.kind === 'HEX' ? 'HEX' : 'HEAVY' }];
    if (event.kind === 'CAMPAIGN_COMMANDER_INTERVENED') return [{ ...cue, kind: 'interrupt', detail: 'COMMANDER_INTERVENTION' }];
    if (event.kind === 'FORM_CHANGED') {
      const before = stateKind(p.before), after = stateKind(p.after);
      if (before === after || before !== 'ACTIVE' && after !== 'ACTIVE') return [];
      return [{ ...cue, actorId: heroId, kind: 'form', detail: after === 'ACTIVE' ? 'ACTIVE' : 'END' }];
    }
    if (event.kind === 'FORM_CONTRIBUTION') {
      return [{ ...cue, kind: 'contribution', detail: p.source === 'HERO' ? 'HERO' : 'NECROMANCY' }];
    }
    if (event.kind === 'STATUS_RESOLVED') return [{ ...cue, kind: 'status', detail: p.kind === 'STUN' ? 'STUN' : 'POISON' }];
    if (event.kind !== 'ACTION_RESOLVED') return [];
    if (cue.abilityId === 'SKIP') return [{ ...cue, kind: 'skip' }];
    if (typeof p.damage === 'number' && p.damage > 0) return [{ ...cue, kind: 'hit', damage: p.damage }];
    const effect = cue.abilityId ? abilities.get(cue.abilityId)?.effect : undefined;
    if (p.effective === true && effect && effect !== 'DAMAGE') return [{ ...cue, kind: effectCues[effect] }];
    return cue.abilityId ? [{ ...cue, kind: 'ineffective' }] : [];
  });
}
