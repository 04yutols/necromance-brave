import { NECROMANCE_NARRATIVE_VERSION, canonicalJson } from '@necromance/cardinal-engine';
import { abilityUnavailable, applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave, encodeNecromanceSave } from '@necromance/core-runtime';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';
import returnedOpening from '../../../../docs/design/necromance-reframe/evidence/nb3-03-2026-11-05/save-story-return.json' with { type: 'json' };

export const displayCases = { normal: '通常', insufficient: 'SP不足', waiting: '待機', downed: '戦闘不能', resumed: '再開' } as const;
export type DisplayCase = keyof typeof displayCases;
const producer = 'DISPLAY_STUDY';

export function dispatchDisplayCommand(save: NecromanceSave, operation: Operation) {
  const actionSeq = (save.receipts.byProducer[producer]?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, { producerId: producer, actionSeq, commandId: `${producer}_${actionSeq}`, expectedRevision: save.revision, operation }).save;
}

function encounter(save: NecromanceSave, definitionId: string) {
  save = dispatchDisplayCommand(save, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  return dispatchDisplayCommand(save, { kind: 'OPENING_ENCOUNTER', definitionId });
}

function act(save: NecromanceSave, abilityId: string, targetId: string) {
  return dispatchDisplayCommand(save, { kind: 'ACT', abilityId, targetId });
}

function advanceUntil(save: NecromanceSave, done: (state: NecromanceSave) => boolean, abilityId: 'NRA_HERO_ATTACK' | 'NRA_HERO_GUARD') {
  for (let i = 0; i < 100; i++) {
    if (done(save)) return save;
    const battle = save.combat!;
    if (battle.phase === 'SETTLED') break;
    if (battle.phase === 'AUTO_PENDING') save = dispatchDisplayCommand(save, { kind: 'ADVANCE' });
    else {
      const target = abilityId === 'NRA_HERO_GUARD' ? save.identity.protagonistId : battle.participants.find(p => p.role === 'ENEMY')!.id;
      save = act(save, abilityId, target);
    }
  }
  throw new Error('Display fixture did not reach its required state');
}

export function createDisplayFixture(kind: DisplayCase): NecromanceSave {
  if (kind === 'downed') {
    const start = createNecromanceGame({ worldId: 'DISPLAY_FIRST_BATTLE', seed: 42, rulesetVersion: NECROMANCE_NARRATIVE_VERSION });
    const battle = encounter(dispatchDisplayCommand(start, { kind: 'OPENING_BEGIN' }), 'NBO_ENCOUNTER_FIRST');
    return advanceUntil(battle, s => s.combat?.outcome === 'DEFEAT', 'NRA_HERO_ATTACK');
  }

  let start = decodeNecromanceSave(returnedOpening);
  if (kind === 'insufficient') start = dispatchDisplayCommand(start, { kind: 'PREPARE', deployedIds: [], core: start.progression.core });
  start = dispatchDisplayCommand(start, { kind: 'RECOVER' });
  const battle = encounter(start, 'NBO_ENCOUNTER_WOLF_REVISIT');
  if (kind === 'normal') return battle;
  if (kind === 'insufficient') return advanceUntil(battle, s => {
    const hero = s.identity.protagonistId;
    return s.combat?.phase === 'WAITING_INPUT' && abilityUnavailable(s, hero, 'NRA_HERO_GUARD', hero) === 'INSUFFICIENT_OWN_SP';
  }, 'NRA_HERO_GUARD');

  const enemy = battle.combat!.participants.find(p => p.role === 'ENEMY')!;
  const waiting = act(battle, 'NRA_HERO_ATTACK', enemy.id);
  if (waiting.combat?.phase !== 'AUTO_PENDING') throw new Error('Display fixture expected an automatic turn');
  if (kind === 'waiting') return waiting;
  const resumed = decodeNecromanceSave(encodeNecromanceSave(waiting));
  if (canonicalJson(waiting) !== canonicalJson(resumed)) throw new Error('Display checkpoint changed during replay');
  return resumed;
}
