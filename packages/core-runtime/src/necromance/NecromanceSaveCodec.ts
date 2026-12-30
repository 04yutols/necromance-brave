import { rememberResultsOrigin } from './NecromanceResults.js';
import type { OpeningBalanceCandidate } from './NecromanceOpeningBalanceCandidate.js';
import { canonicalJson, NecromanceExecutionRules } from '@necromance/cardinal-engine';
import { checkpointOrigin, createNecromanceGame, applyNecromanceCommand } from './NecromanceRuntime.js';
import type { NecromanceSave } from './NecromanceState.js';
import { strictJson, exact, fail } from './NecromanceValidation.js';

/** Full deterministic replay validates both the shape and the meaning of every saved field. */
function decode(raw: unknown, context?: OpeningBalanceCandidate, prefixes?: NecromanceSave[], fromCommand = 0, priorContext?: OpeningBalanceCandidate) {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    if (new TextEncoder().encode(raw).length > 33554432) fail('SAVE_TOO_LARGE');
    try { value = JSON.parse(raw); } catch { fail('CORRUPT_SAVE'); }
  }
  const json = strictJson(value);
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('INVALID_SHAPE');
  const schema = (value as Record<string, unknown>).schemaVersion;
  exact(value, ['kind', 'schemaVersion', 'rules', 'worldId', 'revision', 'identity', 'actors', 'ownership', 'inventory', 'progression', 'expedition', 'combat', 'events', 'receipts', ...(['1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.6.0', '1.7.0'].includes(schema as string) ? ['story', 'knowledge', 'presentation'] : []), ...(['1.3.0', '1.4.0', '1.6.0', '1.7.0'].includes(schema as string) ? ['world'] : []), ...(schema === '1.5.0' ? ['regional'] : []), ...(schema === '1.7.0' ? ['openingProgress', 'openingUpgradeVersions', ...('lastResults' in value ? ['lastResults'] : [])] : []), ...(schema === '1.6.0' || schema === '1.7.0' && 'campaign' in value ? ['campaign'] : [])]);
  if (value.kind !== 'NECROMANCE' || !['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0', '1.7.0'].includes(value.schemaVersion as string)) fail('UNSUPPORTED_SAVE');
  const candidate = value as unknown as NecromanceSave;
  exact(candidate.receipts, ['initial', 'commands', 'byProducer', ...(schema === '1.7.0' ? ['base'] : [])]);
  if (!Array.isArray(candidate.receipts.commands)) fail('INVALID_HISTORY');
  const commands = candidate.receipts.commands;
  const base = candidate.receipts.base;
  if (base && (context || prefixes || priorContext)) fail('CHECKPOINT_UNAVAILABLE');
  const prefix = prefixes?.find(save => save.receipts.commands.length <= commands.length &&
    canonicalJson(save.receipts.initial) === canonicalJson(candidate.receipts.initial) &&
    canonicalJson(save.receipts.commands) === canonicalJson(commands.slice(0, save.receipts.commands.length)));
  let replay = base ? checkpointOrigin(candidate) : prefix ?? createNecromanceGame(candidate.receipts.initial, priorContext ?? context);
  // Legacy runs resumed from plain JSON after preparing tactics can have
  // detached recovery records. Keep only replay-derived snapshots at those
  // boundaries. Never copy a payload or a resource value from the input.
  const detached = new Map<number, NecromanceSave['events']['outbox'][number]>();
  let recovery = -1;
  let departure: NecromanceSave | undefined, lastBattleDeparture: NecromanceSave | undefined;
  for (let i = replay.receipts.commands.length; i < commands.length; i++) {
    if (commands[i]?.operation?.kind === 'CHECKPOINT') fail('INVALID_HISTORY');
    const before = replay;
    const first = replay.events.outbox.length;
    replay = applyNecromanceCommand(replay, commands[i], i < fromCommand ? priorContext : context).save;
    if (base) continue;
    if (before.expedition.siteId === 'B0' && !before.campaign?.active &&
        (replay.expedition.siteId !== 'B0' || replay.campaign?.active)) departure = before;
    for (let j = first; j < replay.events.outbox.length; j++) {
      if (replay.events.outbox[j].kind === 'COMBAT_SETTLED') lastBattleDeparture = departure;
      if (replay.events.outbox[j].kind === 'BASE_RECOVERED') recovery = j;
    }
    if (recovery >= 0 && commands[i].operation.kind === 'PREPARE_TACTICS' &&
        ['PREPARE', 'UPGRADE_EXECUTION'].includes(commands[i + 1]?.operation?.kind)) {
      detached.set(recovery, replay.events.outbox[recovery]);
    }
  }
  if (detached.size && Array.isArray(candidate.events?.outbox)) {
    for (const [index, snapshot] of detached) {
      const saved = candidate.events.outbox[index];
      if (saved && canonicalJson(saved) === canonicalJson(snapshot) &&
          canonicalJson(snapshot) !== canonicalJson(replay.events.outbox[index])) {
        replay.events.outbox[index] = snapshot;
      }
    }
  }
  if (canonicalJson(replay) !== json) {
    // Reproduce the other published binding from the replay version alone. A folded
    // origin fixes its own binding until an actual upgrade. Never edit a checkpoint.
    const version = replay.rules.rulesetVersion;
    const rules = base?.state.rules.rulesetVersion !== version && !context && !prefixes && !priorContext
      ? NecromanceExecutionRules.depthSixReissue(version) : undefined;
    if (!rules || canonicalJson({ ...replay, rules }) !== json) fail('SAVE_REPLAY_MISMATCH');
    replay = { ...replay, rules };
  }
  if (!base && !context && !prefixes && !candidate.receipts.initial.purpose && departure) {
    rememberResultsOrigin(replay, lastBattleDeparture ?? departure);
  }
  return { replay, json };
}

export function decodeNecromanceSave(raw: unknown, context?: OpeningBalanceCandidate): NecromanceSave {
  return decode(raw, context).replay;
}

/** Retain only independently verified checkpoint prefixes for one candidate and seed. */
export function createOpeningBalanceSaveVerifier(context?: OpeningBalanceCandidate) {
  const prefixes: NecromanceSave[] = [];
  const retained = (save: NecromanceSave, retainPrefix: boolean) => {
    const { replay, json } = decode(save, context, prefixes);
    if (retainPrefix) {
      prefixes.push(replay);
      prefixes.sort((a, b) => b.revision - a.revision);
    }
    return json;
  };
  return Object.assign(retained, {
    branch(candidate: OpeningBalanceCandidate, fromCommand: number) {
      // A verified prefix from before the encounter can be shared across HP variants.
      const prior = prefixes.filter(save => save.receipts.commands.length <= fromCommand);
      return (save: NecromanceSave, retainPrefix: boolean) => {
        const { replay, json } = decode(save, candidate, prior, fromCommand, context);
        if (retainPrefix) prior.unshift(replay);
        return json;
      };
    },
  });
}
export function encodeNecromanceSave(save: NecromanceSave, context?: OpeningBalanceCandidate) { return strictJson(decodeNecromanceSave(save, context)); }
