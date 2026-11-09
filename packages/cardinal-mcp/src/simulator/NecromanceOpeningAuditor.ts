import { readFileSync } from 'node:fs';
import { NECROMANCE_OPENING_VERSION, NecromanceExecutionRules as R, NecromanceRules as F, NecromanceOpeningRules,
  canonicalJson, sha256, MASTER_PROVENANCE, hasNecromanceEquipmentSystem } from '@necromance/cardinal-engine';
import { createNecromanceGame, applyNecromanceCommand, abilityUnavailable, decodeNecromanceSave, encodeNecromanceSave, getNecromanceOpeningProgress } from '@necromance/core-runtime';
import type { NecromanceSave, NewNecromanceGame, Command, Operation, CombatControl } from '@necromance/core-runtime';
export const NECROMANCE_OPENING_AUDIT_CONTRACT = {
  version: 'NB3-OPENING-PROGRESS-AUDIT-1.0.0', scope: 'NORMAL_COMMAND_OPENING_PROGRESS_NOT_HUMAN_PLAY_REVIEW', fullTrials: 48,
  seeds: [0, 1, 2, 42, 101, 255, 65535, 4294967295], repetitions: 2, perBattleCommandLimit: 300, pathCommandLimit: 500,
  cases: [
    { id: 'SOLO_PASS', count: 0, firstChoice: 'PASS' },
    { id: 'SOLO_MATERIAL', count: 0, firstChoice: 'MATERIAL' },
    { id: 'RESERVE_FIRST', count: 0, firstChoice: 'ACQUIRE' },
    { id: 'ONE', count: 1, firstChoice: 'ACQUIRE' },
    { id: 'TWO', count: 2, firstChoice: 'ACQUIRE' },
    { id: 'THREE', count: 3, firstChoice: 'ACQUIRE' },
  ],
  acceptance: 'Every declared path must return with the authored result, preserve normal individual IDs, create no guardian body, replay byte-identically, use no audit operations and settle within the declared limits. This is a deterministic scripted feasible path, not a player success-rate or natural-play approval.',
} as const;
type Configuration = typeof NECROMANCE_OPENING_AUDIT_CONTRACT.cases[number];
const signature = (s: NecromanceSave) => sha256(canonicalJson(s));
/** Chooses only from the public current intent/resources and canonical ability/wait rules. */
export function chooseOpeningAuditInput(s: NecromanceSave): Operation {
  const b = s.combat!, ctrl = b.control!, hero = s.identity.protagonistId, enemy = b.participants.find(p => p.role === 'ENEMY')!.id;
  if (b.phase === 'AUTO_PENDING') return { kind: 'ADVANCE' };
  const intent = ctrl.enemyIntent; let abilityId = 'NRA_HERO_ATTACK', targetId = enemy;
  const heroActor = b.participants.find(p => p.id === hero)!;
  const guardWindow = !hasNecromanceEquipmentSystem(s.rules.rulesetVersion) ||
    (intent !== null && b.count + R.wait(F.ability('NRA_HERO_ATTACK').nextWait, heroActor.stats.agi) >= intent.resolveAt);
  if (intent && b.count >= ctrl.interruptImmuneUntil && !abilityUnavailable(s, hero, 'NRA_BIND', enemy)) abilityId = 'NRA_BIND';
  else if (intent && guardWindow && !ctrl.effects.some(e => e.kind === 'GUARD' && e.targetId === intent.targetId) && !abilityUnavailable(s, hero, 'NRA_HERO_GUARD', intent.targetId)) { abilityId = 'NRA_HERO_GUARD'; targetId = intent.targetId; }
  else if (!abilityUnavailable(s, hero, 'NRA_HERO_BREAK', enemy) && s.inventory.resourcesByOwner[hero].sp >= 35) abilityId = 'NRA_HERO_BREAK';
  else if (intent?.targetId === hero && intent.resolveAt <= b.count + R.wait(F.ability('NRA_HERO_ATTACK').nextWait, heroActor.stats.agi)) { abilityId = 'NRA_HERO_DEFEND'; targetId = hero; }
  const wisp = b.participants.find(p => p.role === 'UNDEAD' && s.actors.undeadById[p.id].origin.speciesId === 'NRS_WISP' && s.inventory.resourcesByOwner[p.id].hp > 0);
  const directive = intent && wisp && abilityId !== 'NRA_BIND' && b.count >= ctrl.interruptImmuneUntil && !abilityUnavailable(s, wisp.id, 'NRA_DISRUPT', enemy)
    ? { actorId: wisp.id, abilityId: 'NRA_DISRUPT', targetId: enemy } : null;
  return { kind: 'ACT_TACTICAL', abilityId, targetId, directive, policyChanges: {} };
}
class Driver {
  commands: Command[] = [];
  checkpoints: { label: string; revision: number; digest: string }[] = [];
  battles: { definitionId: string; outcome: string | null; actions: number; counts: number; hpConsumed: number; metrics: CombatControl['metrics']; growth: unknown }[] = [];
  constructor(public s: NecromanceSave, private resume: boolean) {}
  send(operation: Operation) {
    if (this.commands.length >= NECROMANCE_OPENING_AUDIT_CONTRACT.pathCommandLimit) throw new Error('OPENING_PATH_NON_TERMINATION');
    const seq = this.commands.length + 1;
    const command: Command = { producerId: 'PLAYER', actionSeq: seq, commandId: 'OPENING_INPUT_' + seq, expectedRevision: this.s.revision, operation };
    this.s = applyNecromanceCommand(this.s, command).save; this.commands.push(command);
  }
  move(destinationId: string) { this.send({ kind: 'OPENING_MOVE', destinationId }); }
  checkpoint(label: string) {
    const digest = signature(this.s), raw = encodeNecromanceSave(this.s);
    if (this.resume) this.s = decodeNecromanceSave(raw);
    if (signature(this.s) !== digest) throw new Error('OPENING_CHECKPOINT_MISMATCH');
    this.checkpoints.push({ label, revision: this.s.revision, digest });
  }
  battle(definitionId: string) {
    const beforeHp = this.s.inventory.resourcesByOwner[this.s.identity.protagonistId].hp;
    this.send({ kind: 'OPENING_ENCOUNTER', definitionId });
    let count = 0;
    while (this.s.combat!.phase !== 'SETTLED') {
      if (++count > NECROMANCE_OPENING_AUDIT_CONTRACT.perBattleCommandLimit) throw new Error('OPENING_BATTLE_NON_TERMINATION');
      this.send(chooseOpeningAuditInput(this.s));
    }
    const b = this.s.combat!;
    this.battles.push({ definitionId, outcome: b.outcome, actions: b.actionCount, counts: b.count,
      hpConsumed: beforeHp - this.s.inventory.resourcesByOwner[this.s.identity.protagonistId].hp,
      metrics: structuredClone(b.control!.metrics), growth: structuredClone(this.s.progression) });
    if (b.outcome !== 'VICTORY') throw new Error('OPENING_PATH_DEFEAT_' + definitionId);
  }
  acquire(choice: 'ACQUIRE' | 'MATERIAL' | 'PASS') {
    const opportunityId = this.s.ownership.opportunities.find(o => o.choice === null)!.opportunityId;
    this.send({ kind: 'ACQUIRE', opportunityId, choice });
  }
  prepare(count: number) {
    const ids = this.s.ownership.ownedIds.slice(0, count);
    this.send({ kind: 'PREPARE', deployedIds: ids, core: 'DOMINION' });
    this.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: Object.fromEntries(ids.map(id => [id,
      this.s.actors.undeadById[id].origin.speciesId === 'NRS_SHELL' ? 'GUARD' : this.s.actors.undeadById[id].origin.speciesId === 'NRS_WISP' ? 'DISRUPT' : 'ASSAULT'])) });
    this.send({ kind: 'RECOVER' });
  }
}
export function runNecromanceOpeningPath(seed: number, configuration: Configuration, resume = false) {
  const input: NewNecromanceGame = { worldId: 'NB3_OPENING_' + configuration.id + '_' + seed, seed, rulesetVersion: NECROMANCE_OPENING_VERSION };
  const d = new Driver(createNecromanceGame(input), resume);
  d.send({ kind: 'OPENING_BEGIN' }); d.move('D1_ENTRY'); d.battle('NBO_ENCOUNTER_FIRST'); d.acquire(configuration.firstChoice);
  d.move('D1_SAFE'); d.send({ kind: 'TRAIN', lessonId: 'HERO' }); d.prepare(Math.min(configuration.count, 1));
  d.move('D1_STREET'); d.send({ kind: 'OPENING_INVESTIGATE', investigationId: 'SURVEY_STREET' });
  if (configuration.count >= 2) {
    d.move('D1_SIDE_SHELL'); d.battle('NBO_ENCOUNTER_SHELL'); d.acquire('ACQUIRE'); d.move('D1_STREET'); d.move('D1_SAFE'); d.prepare(2); d.move('D1_STREET');
  }
  if (configuration.count >= 3) {
    d.move('D1_SIDE_WISP'); d.battle('NBO_ENCOUNTER_WISP'); d.acquire('ACQUIRE'); d.move('D1_STREET'); d.move('D1_SAFE'); d.prepare(3); d.move('D1_STREET');
  }
  d.move('D1_GATE'); d.battle('NBO_ENCOUNTER_GUARDIAN'); d.checkpoint('VICTORY_BEFORE_OBSERVATION');
  d.send({ kind: 'OPENING_INVESTIGATE', investigationId: 'OBSERVE_REMAINS' }); d.checkpoint('OBSERVATION_BEFORE_CONTACT');
  d.send({ kind: 'OPENING_INVESTIGATE', investigationId: 'LOOK_AROUND' });
  d.send({ kind: 'OPENING_INVESTIGATE', investigationId: 'CONFIRM_PASSAGE' }); d.send({ kind: 'RETURN' });
  const view = getNecromanceOpeningProgress(d.s);
  if (!view.complete || view.location.id !== 'B0') throw new Error('OPENING_RETURN_INCOMPLETE');
  if (d.s.ownership.opportunities.some(o => d.s.story!.encounters[o.encounterId].definitionId === 'NBO_ENCOUNTER_GUARDIAN')) throw new Error('GUARDIAN_BODY_CREATED');
  const acquired = d.s.ownership.opportunities.filter(o => o.choice === 'ACQUIRE').map(o => o.individualId!);
  if (canonicalJson(acquired) !== canonicalJson(d.s.ownership.ownedIds)) throw new Error('OPENING_INDIVIDUAL_ID_DRIFT');
  return { input, caseId: configuration.id, count: configuration.count, firstChoice: configuration.firstChoice, commands: d.commands,
    checkpoints: d.checkpoints, battles: d.battles, actions: d.battles.reduce((n, b) => n + b.actions, 0),
    hpConsumed: d.battles.reduce((n, b) => n + b.hpConsumed, 0), terminalDigest: signature(d.s),
    spSpent: d.battles.reduce((n, b) => n + b.metrics.spSpent, 0), heroOpportunities: d.battles.reduce((n, b) => n + b.metrics.heroOpportunities, 0),
    undeadOpportunities: d.battles.reduce((n, b) => n + b.metrics.undeadOpportunities, 0), prevented: d.battles.reduce((n, b) => n + b.metrics.prevented, 0),
    interrupts: d.battles.reduce((n, b) => n + b.metrics.interrupts, 0), formation: [...d.s.ownership.deployedIds],
    finalGrowth: structuredClone(d.s.progression), finalResources: structuredClone(d.s.inventory.resourcesByOwner), wallet: { ...d.s.inventory.wallet },
    individuals: d.s.ownership.ownedIds.map(id => { const u = d.s.actors.undeadById[id]; return { ...structuredClone(u), stats: F.undeadStats(u.origin.speciesId, u.growth.level, d.s.progression.necromancy.level) }; }),
    storyResults: structuredClone(d.s.story!.results), knownFactIds: Object.keys(d.s.knowledge!.factsByViewer[d.s.identity.protagonistId]), complete: view.complete };
}
export function replayNecromanceOpeningRecord(record: ReturnType<typeof runNecromanceOpeningPath>) {
  let state = createNecromanceGame(record.input);
  for (const command of record.commands) state = applyNecromanceCommand(state, command).save;
  state = decodeNecromanceSave(encodeNecromanceSave(state));
  if (signature(state) !== record.terminalDigest || !getNecromanceOpeningProgress(state).complete) throw new Error('OPENING_TRACE_REPLAY_MISMATCH');
  return state;
}
export function auditNecromanceOpening(mode: 'SMOKE' | 'FULL' = 'FULL') {
  if (!['SMOKE', 'FULL'].includes(mode)) throw new Error('INVALID_OPENING_AUDIT_MODE');
  const records: ReturnType<typeof runNecromanceOpeningPath>[] = [], errors: { caseId: string; seed: number; message: string }[] = [];
  const seeds = mode === 'FULL' ? NECROMANCE_OPENING_AUDIT_CONTRACT.seeds : [42];
  for (const configuration of NECROMANCE_OPENING_AUDIT_CONTRACT.cases) for (const seed of seeds) {
    try {
      const first = runNecromanceOpeningPath(seed, configuration), resumed = runNecromanceOpeningPath(seed, configuration, true);
      if (canonicalJson(first) !== canonicalJson(resumed)) throw new Error('OPENING_DETERMINISM_MISMATCH');
      replayNecromanceOpeningRecord(first); records.push(first);
    } catch (e) { errors.push({ caseId: configuration.id, seed, message: String(e) }); }
  }
  const summaries = NECROMANCE_OPENING_AUDIT_CONTRACT.cases.map(c => {
    const group = records.filter(r => r.caseId === c.id);
    return { caseId: c.id, trials: group.length, completed: group.filter(r => r.complete).length,
      averageActions: group.reduce((n, r) => n + r.actions, 0) / (group.length || 1),
      averageSpSpent: group.reduce((n, r) => n + r.spSpent, 0) / (group.length || 1),
      averageHpConsumed: group.reduce((n, r) => n + r.hpConsumed, 0) / (group.length || 1) };
  });
  const checks = [
    { id: 'complete-declared-paths', passed: errors.length === 0 && records.length === seeds.length * 6 },
    { id: 'no-audit-or-progression-injection', passed: records.every(r => !r.input.purpose && r.commands.every(c => !c.operation.kind.startsWith('AUDIT_'))) },
    { id: 'all-guardians-unqualified', passed: records.every(r => Object.values(r.storyResults).some(s => s.definitionId === 'NBO_GUARDIAN')) },
    { id: 'distinct-observation-and-contact', passed: records.every(r => r.storyResults.NBO_GUARDIAN.causeCommandId !== r.storyResults.NBO_REMNANT.causeCommandId && r.storyResults.NBO_REMNANT.causeCommandId !== r.storyResults.NBO_BANDIT.causeCommandId) },
    { id: 'two-checkpoints-per-path', passed: records.every(r => r.checkpoints.length === 2) },
  ];
  const sourcePaths = ['packages/cardinal-mcp/src/simulator/NecromanceOpeningAuditor.ts', 'packages/core-runtime/src/narrative/NecromanceOpeningRuntime.ts',
    ...['NecromanceRuntime', 'NecromanceCombat', 'NecromanceForm', 'NecromanceState', 'NecromanceSaveCodec', 'NecromanceSaveStore', 'NecromanceValidation'].map(n => 'packages/core-runtime/src/necromance/' + n + '.ts'),
    ...['NecromanceOpeningRules', 'NecromanceExecutionRules', 'NecromanceCombatRules', 'NecromanceFormRules', 'NecromanceAuditRules'].map(n => 'packages/cardinal-engine/src/execution/' + n + '.ts'),
    ...['NecromanceRules', 'NecromanceTypes', 'NecromanceFoundation'].map(n => 'packages/cardinal-engine/src/necromance/' + n + '.ts'),
    'packages/cardinal-engine/src/scaling/CardinalFloorScaler.ts', 'packages/cardinal-engine/src/scaling/CardinalProgressionRules.ts', 'docs/specs/necromance_opening_story_design.json'];
  return { scope: NECROMANCE_OPENING_AUDIT_CONTRACT.scope, mode, contract: structuredClone(NECROMANCE_OPENING_AUDIT_CONTRACT), binding: R.binding(NECROMANCE_OPENING_VERSION),
    masterDataDigest: MASTER_PROVENANCE.masterDataDigest, sourceSha256: Object.fromEntries(sourcePaths.map(p => [p, sha256(readFileSync(new URL('../../../../' + p, import.meta.url), 'utf8'))])),
    trials: seeds.length * 6, completedTrials: records.length, errors: errors.length, diagnostics: errors, deterministicRepetitions: 2, summaries, checks, passed: checks.every(c => c.passed), records,
    notExecuted: ['Formal narrative censorship/bake and all-chapter reachability', 'UI/natural progression/human/device evaluation', 'World clock/CPU, actual browser IndexedDB and formal transformation learning'] };
}
export function summarizeNecromanceOpeningAudit(report: ReturnType<typeof auditNecromanceOpening>) {
  const { records, ...summary } = report;
  return { ...summary, traceDigest: sha256(canonicalJson(records)), recordSummaries: records.map(r => ({ caseId: r.caseId, seed: r.input.seed, count: r.count, firstChoice: r.firstChoice, complete: r.complete, actions: r.actions, terminalDigest: r.terminalDigest })) };
}
