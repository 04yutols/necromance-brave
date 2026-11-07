import { canonicalJson } from '@necromance/cardinal-engine';
import { createNecromanceGame, applyNecromanceCommand } from './NecromanceRuntime.js';
import type { NecromanceSave } from './NecromanceState.js';
import { strictJson, exact, fail } from './NecromanceValidation.js';

/** Full deterministic replay validates both the shape and the meaning of every saved field. */
export function decodeNecromanceSave(raw: unknown): NecromanceSave {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    if (new TextEncoder().encode(raw).length > 33554432) fail('SAVE_TOO_LARGE');
    try { value = JSON.parse(raw); } catch { fail('CORRUPT_SAVE'); }
  }
  const json = strictJson(value);
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('INVALID_SHAPE');
  const schema = (value as Record<string, unknown>).schemaVersion;
  exact(value, ['kind', 'schemaVersion', 'rules', 'worldId', 'revision', 'identity', 'actors', 'ownership', 'inventory', 'progression', 'expedition', 'combat', 'events', 'receipts', ...(['1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.6.0'].includes(schema as string) ? ['story', 'knowledge', 'presentation'] : []), ...(['1.3.0', '1.4.0', '1.6.0'].includes(schema as string) ? ['world'] : []), ...(schema === '1.5.0' ? ['regional'] : []), ...(schema === '1.6.0' ? ['campaign'] : [])]);
  if (value.kind !== 'NECROMANCE' || !['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0'].includes(value.schemaVersion as string)) fail('UNSUPPORTED_SAVE');
  const candidate = value as unknown as NecromanceSave;
  exact(candidate.receipts, ['initial', 'commands', 'byProducer']);
  if (!Array.isArray(candidate.receipts.commands)) fail('INVALID_HISTORY');
  let replay = createNecromanceGame(candidate.receipts.initial);
  for (const c of candidate.receipts.commands) replay = applyNecromanceCommand(replay, c).save;
  if (canonicalJson(replay) !== json) fail('SAVE_REPLAY_MISMATCH');
  return replay;
}
export function encodeNecromanceSave(save: NecromanceSave) { return strictJson(decodeNecromanceSave(save)); }
