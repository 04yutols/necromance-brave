import { readFileSync } from 'node:fs';
import { NecromanceExecutionRules as R, NECROMANCE_EXECUTION_VERSION, NecromanceRules as F,
  canonicalJson, sha256, SeededPRNG, MASTER_PROVENANCE } from '@necromance/cardinal-engine';
import { createNecromanceGame, applyNecromanceCommand, decodeNecromanceSave, abilityUnavailable, activeFormActivationWindow, canActivateForm } from '@necromance/core-runtime';
import type { NecromanceSave, Command, Operation, NewNecromanceGame } from '@necromance/core-runtime';

export const NECROMANCE_AUDIT_CONTRACT = {
  version: 'NB2-COMBAT-AUDIT-1.0.0', scope: 'NECROMANCE_RUNTIME_COMBAT_AUDIT', fullTrials: 1000,
  perEncounterCommandLimit: 300, deterministicRepetitions: 2,
  cases: [
    { id: 'INTRO_SOLO', count: 0, rank: 'NORMAL', objective: 'DEFEAT', hazard: 'NONE', chain: 1, form: false, minWinRate: .95 },
    { id: 'NORMAL_ONE', count: 1, rank: 'NORMAL', objective: 'DEFEAT', hazard: 'NONE', chain: 1, form: false, minWinRate: .70 },
    { id: 'NORMAL_TWO', count: 2, rank: 'NORMAL', objective: 'DEFEAT', hazard: 'NONE', chain: 1, form: false, minWinRate: .90 },
    { id: 'NORMAL_THREE', count: 3, rank: 'NORMAL', objective: 'DEFEAT', hazard: 'NONE', chain: 1, form: false, minWinRate: .95 },
    { id: 'ELITE', count: 3, rank: 'ELITE', objective: 'DEFEAT', hazard: 'NONE', chain: 1, form: false, minWinRate: .60 },
    { id: 'RESCUE', count: 3, rank: 'ELITE', objective: 'RESCUE', hazard: 'NONE', chain: 1, form: false, minWinRate: .60 },
    { id: 'STATUS', count: 3, rank: 'ELITE', objective: 'DEFEAT', hazard: 'ALTERNATING', chain: 1, form: false, minWinRate: .60 },
    { id: 'CHAIN', count: 3, rank: 'NORMAL', objective: 'DEFEAT', hazard: 'NONE', chain: 3, form: false, minWinRate: .60 },
    { id: 'FORM_HELD', count: 3, rank: 'ELITE', objective: 'DEFEAT', hazard: 'NONE', chain: 1, form: false, minWinRate: .60 },
    { id: 'FORM_USED', count: 3, rank: 'ELITE', objective: 'DEFEAT', hazard: 'NONE', chain: 1, form: true, minWinRate: .60 },
  ],
  rationale: 'Intro must remain reliable alone. Normal encounters with an established formation should be dependable; elites, rescue and attrition must remain feasible with the same cultivation. These are initial NB2 headless thresholds, not legacy win-rate bands or natural-play approval.',
} as const;
type Case = typeof NECROMANCE_AUDIT_CONTRACT.cases[number];
type Strategy = 'TACTICAL' | 'ATTACK_ONLY' | 'NO_HERO' | 'FORM_GUARD' | 'FORM_SUPPORT' | 'FORM_DISMISS';
interface Configuration { scenario: Case; profile: string; composition: string; core: 'DOMINION' | 'BINDING' | 'WARD'; strategy: Strategy; trialIndex: number }
const signature = (s: NecromanceSave) => sha256(canonicalJson(s));
class Driver {
  commands: Command[] = [];
  constructor(public s: NecromanceSave) {}
  send(operation: Operation) {
    const seq = (this.s.receipts.byProducer.AUDITOR?.highWater ?? 0) + 1;
    const command: Command = { producerId: 'AUDITOR', actionSeq: seq, commandId: 'AUDIT_INPUT_' + seq, expectedRevision: this.s.revision, operation };
    this.s = applyNecromanceCommand(this.s, command).save; this.commands.push(command);
  }
  enemy() { return this.s.combat!.participants.find(p => p.role === 'ENEMY')!.id; }
}
function chooseInput(d: Driver, configuration: Configuration): Operation {
  const s = d.s, b = s.combat!, ctrl = b.control!, hero = s.identity.protagonistId, enemy = d.enemy(), sp = s.inventory.resourcesByOwner[hero].sp;
  if (b.phase === 'AUTO_PENDING') return { kind: 'ADVANCE' };
  if (b.phase === 'FORM_WINDOW') {
    const win = activeFormActivationWindow(s)!;
    if (configuration.scenario.form && configuration.strategy !== 'NO_HERO' && configuration.strategy !== 'ATTACK_ONLY' && canActivateForm(s, win.windowId) && sp >= 40) {
      return { kind: 'FORM_ACTIVATE', windowId: win.windowId };
    }
    return { kind: 'FORM_PASS', windowId: win.windowId };
  }
  if (configuration.strategy === 'NO_HERO') return { kind: 'ACT', abilityId: 'NRA_HERO_DEFEND', targetId: hero };
  if (configuration.strategy === 'ATTACK_ONLY') return { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy };
  let abilityId = 'NRA_HERO_ATTACK', targetId = enemy;
  const intent = ctrl.enemyIntent, state = ctrl.form?.state;
  let mode: 'NONE' | 'ACTIVATE' | 'DISMISS' = 'NONE';
  if (configuration.scenario.form && state?.kind === 'READY' && sp >= 40) mode = 'ACTIVATE';
  if (mode === 'ACTIVATE' || state?.kind === 'ACTIVE') {
    if (sp >= (mode === 'ACTIVATE' ? 40 : 20)) {
      if (configuration.strategy === 'FORM_GUARD') { abilityId = 'NRA_DEMON_GUARD'; targetId = intent?.targetId ?? hero; }
      else if (configuration.strategy === 'FORM_SUPPORT' && s.ownership.deployedIds.some(id => s.inventory.resourcesByOwner[id].hp > 0)) {
        abilityId = 'NRA_DEMON_SUPPORT'; targetId = s.ownership.deployedIds.find(id => s.inventory.resourcesByOwner[id].hp > 0)!;
      } else if (configuration.strategy === 'FORM_DISMISS' && state?.kind === 'ACTIVE') { mode = 'DISMISS'; abilityId = 'NRA_HERO_ATTACK'; }
      else abilityId = 'NRA_DEMON_STRIKE';
    }
  } else if (intent && b.count >= ctrl.interruptImmuneUntil && sp >= 12 && !abilityUnavailable(s, hero, 'NRA_BIND', enemy)) abilityId = 'NRA_BIND';
  else if (intent && !ctrl.effects.some(e => e.kind === 'GUARD' && e.targetId === intent.targetId) && !abilityUnavailable(s, hero, 'NRA_HERO_GUARD', intent.targetId)) { abilityId = 'NRA_HERO_GUARD'; targetId = intent.targetId; }
  else if (!abilityUnavailable(s, hero, 'NRA_HERO_BREAK', enemy) && sp >= 35) abilityId = 'NRA_HERO_BREAK';
  const wisp = b.participants.find(p => p.role === 'UNDEAD' && s.actors.undeadById[p.id].origin.speciesId === 'NRS_WISP' && s.inventory.resourcesByOwner[p.id].hp > 0);
  const directive = intent && wisp && b.count >= ctrl.interruptImmuneUntil && abilityId !== 'NRA_BIND' && !abilityUnavailable(s, wisp.id, 'NRA_DISRUPT', enemy)
    ? { actorId: wisp.id, abilityId: 'NRA_DISRUPT', targetId: enemy } : null;
  return { kind: 'ACT_FORM', abilityId, targetId, mode, strikeBinding: 'KEEP', directive, policyChanges: {} };
}
function play(d: Driver, config: Configuration) {
  let iterations = 0;
  while (d.s.combat!.phase !== 'SETTLED') {
    if (++iterations > NECROMANCE_AUDIT_CONTRACT.perEncounterCommandLimit) throw new Error('AUDIT_NON_TERMINATION');
    d.send(chooseInput(d, config));
  }
}
function base(seed: number, composition: string) {
  const input: NewNecromanceGame = { worldId: 'NB2_AUDIT_' + seed, seed, rulesetVersion: NECROMANCE_EXECUTION_VERSION, purpose: 'AUDIT' };
  const d = new Driver(createNecromanceGame(input));
  const species = composition === 'MIXED' ? ['NRS_SHELL', 'NRS_WISP', 'NRS_WOLF'] : ['NRS_SHELL', ...Array.from({ length: 3 }, () => composition === 'WOLF3' ? 'NRS_WOLF' : composition === 'WISP3' ? 'NRS_WISP' : 'NRS_SHELL')];
  for (const speciesId of species) {
    d.send({ kind: 'RECOVER' }); d.send({ kind: 'DEPART' }); d.send({ kind: 'ENCOUNTER', speciesId, rank: 'NORMAL' });
    play(d, { scenario: NECROMANCE_AUDIT_CONTRACT.cases[0], profile: 'NATURAL_SETUP', composition, core: 'DOMINION', strategy: 'TACTICAL', trialIndex: 0 });
    if (d.s.combat!.outcome !== 'VICTORY') throw new Error('NATURAL_SETUP_DEFEAT');
    d.send({ kind: 'ACQUIRE', opportunityId: d.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'ACQUIRE' }); d.send({ kind: 'RETURN' });
  }
  return { input, commands: d.commands, state: d.s, digest: signature(d.s) };
}
function prepare(d: Driver, config: Configuration) {
  const ids = config.composition === 'MIXED' ? d.s.ownership.ownedIds.slice(0, config.scenario.count) : d.s.ownership.ownedIds.slice(-3);
  d.send({ kind: 'AUDIT_BATTLE_PROFILE', profileId: config.profile });
  d.send({ kind: 'PREPARE', deployedIds: ids, core: config.core });
  d.send({ kind: 'TRAIN', lessonId: 'HERO' }); d.send({ kind: 'TRAIN', lessonId: 'CORE' });
  d.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: config.core === 'DOMINION' ? 'NRA_DOMINION' : config.core === 'WARD' ? 'NRA_WARD' : 'NRA_BINDING', free: 'NRA_BIND' },
    policies: Object.fromEntries(ids.map(id => [id, d.s.actors.undeadById[id].origin.speciesId === 'NRS_WISP' ? 'DISRUPT' : d.s.actors.undeadById[id].origin.speciesId === 'NRS_SHELL' ? 'GUARD' : 'ASSAULT'])) });
  if (['FORM_HELD', 'FORM_USED'].includes(config.scenario.id)) d.send({ kind: 'AUDIT_FORM_LEARNING', scenarioId: 'COOPERATION_LEARNED' });
  d.send({ kind: 'RECOVER' }); d.send({ kind: 'DEPART' });
}
function trial(initial: NecromanceSave, config: Configuration, resume = false) {
  const d = new Driver(initial); if (d.s.expedition.location === 'SAFE') d.send({ kind: 'DEPART' });
  const battles: { outcome: string | null; actions: number; counts: number; metrics: NonNullable<NecromanceSave['combat']>['control'] }[] = [];
  const hero = initial.identity.protagonistId, beforeHp = initial.inventory.resourcesByOwner[hero].hp;
  for (let encounter = 0; encounter < config.scenario.chain; encounter++) {
    d.send({ kind: 'TACTICAL_ENCOUNTER', speciesId: config.scenario.id === 'INTRO_SOLO' ? 'NRS_SHELL' : 'NRS_WOLF', rank: config.scenario.rank,
      objective: config.scenario.objective, hazard: config.scenario.hazard === 'ALTERNATING' ? config.trialIndex % 2 ? 'STUN' : 'POISON' : 'NONE', enemyInitiative: config.scenario.id !== 'INTRO_SOLO' });
    if (resume) d.s = decodeNecromanceSave(d.s);
    play(d, config); const b = d.s.combat!;
    battles.push({ outcome: b.outcome, actions: b.actionCount, counts: b.count, metrics: structuredClone(b.control) });
    if (b.outcome !== 'VICTORY') break;
    d.send({ kind: 'ACQUIRE', opportunityId: d.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'PASS' });
  }
  const metrics = battles.map(b => b.metrics!.metrics);
  const finalResources = Object.fromEntries([hero, ...initial.ownership.deployedIds].map(id => [id, { ...d.s.inventory.resourcesByOwner[id] }]));
  const contributions = d.s.events.outbox.slice(initial.events.outbox.length).filter(e => ['ACTION_RESOLVED', 'FORM_CONTRIBUTION', 'DIRECTIVE_EXPIRED', 'STATUS_RESOLVED'].includes(e.kind)).map(e => ({ kind: e.kind, commandId: e.causeCommandId, count: e.encounterCount, payload: e.payload }));
  return { commands: d.commands, finalResources, contributions, terminalDigest: signature(d.s), won: battles.length === config.scenario.chain && battles.every(b => b.outcome === 'VICTORY'),
    outcomes: battles.map(b => b.outcome), actions: battles.reduce((n, b) => n + b.actions, 0), counts: battles.reduce((n, b) => n + b.counts, 0),
    hpConsumed: beforeHp - d.s.inventory.resourcesByOwner[hero].hp, partyHpConsumed: Object.keys(finalResources).reduce((n, id) => n + initial.inventory.resourcesByOwner[id].hp - finalResources[id].hp, 0),
    spSpent: metrics.reduce((n, m) => n + m.spSpent, 0),
    heroDamage: metrics.reduce((n, m) => n + m.heroDamage, 0), undeadDamage: metrics.reduce((n, m) => n + m.undeadDamage, 0),
    heroOpportunities: metrics.reduce((n, m) => n + m.heroOpportunities, 0), undeadOpportunities: metrics.reduce((n, m) => n + m.undeadOpportunities, 0),
    enemyOpportunities: metrics.reduce((n, m) => n + m.enemyOpportunities, 0), prevented: metrics.reduce((n, m) => n + m.prevented, 0),
    interrupts: metrics.reduce((n, m) => n + m.interrupts, 0), dispersed: metrics.reduce((n, m) => n + m.dispersed, 0),
    expiredDirectives: metrics.reduce((n, m) => n + m.expiredDirectives, 0), formActivations: d.s.events.outbox.slice(initial.events.outbox.length).filter(e => e.kind === 'FORM_CHANGED' && (e.payload.after as { kind: string }).kind === 'ACTIVE' && (e.payload.before as { kind: string }).kind === 'READY').length };
}
const average = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
export function auditNecromanceCombat(seed = 42, mode: 'SMOKE' | 'FULL' = 'FULL') {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff || !['SMOKE', 'FULL'].includes(mode)) throw new Error('INVALID_AUDIT_INPUT');
  const size = mode === 'FULL' ? 100 : 1, records: any[] = [], errors: { caseId: string; seed: number; message: string }[] = [];
  const bases: Record<string, { input: NewNecromanceGame; commands: Command[]; digest: string }> = {}, cache = new Map<string, ReturnType<typeof base>>();
  const checks: { id: string; passed: boolean; detail: unknown }[] = [];
  const getBase = (trialSeed: number, composition: string) => {
    const id = composition + '_' + trialSeed;
    if (!cache.has(id)) { const value = base(trialSeed, composition); cache.set(id, value); bases[id] = { input: value.input, commands: value.commands, digest: value.digest }; }
    return { id, value: cache.get(id)! };
  };
  const run = (scenario: Case, trialIndex: number, composition = 'MIXED', profile = 'STANDARD', strategy: Strategy = 'TACTICAL', core: Configuration['core'] = 'DOMINION') => {
    const trialSeed = SeededPRNG.computeDeterministicSeed(seed, 1, trialIndex), config: Configuration = { scenario, trialIndex, composition, profile, strategy, core };
    let initial: NecromanceSave, setupCommands: Command[] = [], baseId: string | null = null;
    if (scenario.id === 'INTRO_SOLO') initial = createNecromanceGame({ worldId: 'NB2_INTRO_' + trialSeed, seed: trialSeed, rulesetVersion: NECROMANCE_EXECUTION_VERSION, purpose: 'AUDIT' });
    else { const source = getBase(trialSeed, composition); baseId = source.id; const d = new Driver(source.value.state); prepare(d, config); initial = d.s; setupCommands = d.commands; }
    const first = trial(initial, config, false), second = trial(initial, config, trialIndex === 0);
    if (first.terminalDigest !== second.terminalDigest || canonicalJson(first) !== canonicalJson(second)) throw new Error('DETERMINISM_MISMATCH');
    return { caseId: scenario.id, seed: trialSeed, configuration: config, baseId, initial: baseId ? null : initial.receipts.initial, setupCommands,
      initialDigest: signature(initial), growth: structuredClone(initial.progression), formation: initial.ownership.deployedIds,
      linkBreakdown: initial.ownership.deployedIds.map(id => { const u = initial.actors.undeadById[id]; return { id, ...F.undeadStats(u.origin.speciesId, u.growth.level, initial.progression.necromancy.level) }; }),
      ...first };
  };
  for (const scenario of NECROMANCE_AUDIT_CONTRACT.cases) for (let i = 0; i < size; i++) {
    try { records.push(run(scenario, i)); } catch (e) { errors.push({ caseId: scenario.id, seed: SeededPRNG.computeDeterministicSeed(seed, 1, i), message: String(e) }); }
  }
  const summaries = NECROMANCE_AUDIT_CONTRACT.cases.map(c => {
    const group = records.filter(r => r.caseId === c.id), winRate = group.filter(r => r.won).length / size;
    const summary = { caseId: c.id, trials: group.length, wins: group.filter(r => r.won).length, winRate, minWinRate: c.minWinRate,
      averageActions: average(group.map(r => r.actions)), averageHpConsumed: average(group.map(r => r.hpConsumed)), averageSpSpent: average(group.map(r => r.spSpent)),
      averageHeroDamage: average(group.map(r => r.heroDamage)), averageUndeadDamage: average(group.map(r => r.undeadDamage)),
      formActivations: group.reduce((n, r) => n + r.formActivations, 0) };
    checks.push({ id: 'feasibility-' + c.id, passed: group.length === size && winRate >= c.minWinRate, detail: summary }); return summary;
  });
  const comparisons: any[] = [];
  const compare = (...args: Parameters<typeof run>) => {
    try { comparisons.push(run(...args)); } catch (e) { errors.push({ caseId: args[0].id, seed: SeededPRNG.computeDeterministicSeed(seed, 1, args[1]), message: String(e) }); }
  };
  if (mode === 'FULL') {
    const selected = [NECROMANCE_AUDIT_CONTRACT.cases[4], NECROMANCE_AUDIT_CONTRACT.cases[5]];
    for (const scenario of selected) for (let i = 0; i < 10; i++) {
      for (const composition of ['WOLF3', 'SHELL3', 'WISP3']) compare(scenario, i, composition);
      for (const profile of ['HERO_PLUS', 'NECROMANCY_PLUS', 'INDIVIDUAL_PLUS', 'WEAPON_COMPARISON']) compare(scenario, i, 'MIXED', profile);
      for (const strategy of ['ATTACK_ONLY', 'NO_HERO'] as const) compare(scenario, i, 'MIXED', 'STANDARD', strategy);
      for (const core of ['BINDING', 'WARD'] as const) compare(scenario, i, 'MIXED', 'STANDARD', 'TACTICAL', core);
    }
    for (let i = 0; i < 10; i++) for (const strategy of ['FORM_GUARD', 'FORM_SUPPORT', 'FORM_DISMISS'] as const) compare(NECROMANCE_AUDIT_CONTRACT.cases[9], i, 'MIXED', 'STANDARD', strategy);
  }
  const held = summaries.find(s => s.caseId === 'FORM_HELD')!, used = summaries.find(s => s.caseId === 'FORM_USED')!;
  checks.push({ id: 'form-cost-and-option', passed: used.formActivations > 0 && used.winRate >= held.winRate && used.averageActions <= held.averageActions && used.averageSpSpent > held.averageSpSpent, detail: { held, used } });
  checks.push({ id: 'complete-deterministic-trials', passed: errors.length === 0 && records.length === size * 10, detail: { completed: records.length, repetitions: 2, errors } });
  if (mode === 'FULL') {
    checks.push({ id: 'complete-comparison-matrix', passed: comparisons.length === 250 && errors.length === 0, detail: { expected: 250, completed: comparisons.length } });
    const tactical = records.filter(r => r.caseId === 'ELITE' && r.configuration.trialIndex < 10), passive = comparisons.filter(r => r.caseId === 'ELITE' && r.configuration.strategy === 'NO_HERO');
    checks.push({ id: 'hero-active-contribution', passed: tactical.every(r => r.heroDamage > 0) && passive.every(r => r.heroDamage === 0) && average(tactical.map(r => r.actions)) < average(passive.map(r => r.actions)), detail: { activeActions: average(tactical.map(r => r.actions)), passiveActions: average(passive.map(r => r.actions)) } });
    const mixed = records.filter(r => r.caseId === 'RESCUE' && r.configuration.trialIndex < 10), wolves = comparisons.filter(r => r.caseId === 'RESCUE' && r.configuration.composition === 'WOLF3');
    checks.push({ id: 'role-and-counter-difference', passed: average(mixed.map(r => r.prevented + r.interrupts)) !== average(wolves.map(r => r.prevented + r.interrupts)), detail: { mixedProtectionAndInterrupts: average(mixed.map(r => r.prevented + r.interrupts)), wolvesProtectionAndInterrupts: average(wolves.map(r => r.prevented + r.interrupts)) } });
  }
  const sourcePaths = ['packages/cardinal-mcp/src/simulator/NecromanceCombatAuditor.ts', ...['NecromanceRuntime', 'NecromanceCombat', 'NecromanceForm', 'NecromanceState', 'NecromanceSaveCodec', 'NecromanceValidation', 'NecromanceSaveStore'].map(n => 'packages/core-runtime/src/necromance/' + n + '.ts'),
    ...['NecromanceRules', 'NecromanceTypes', 'NecromanceFoundation'].map(n => 'packages/cardinal-engine/src/necromance/' + n + '.ts'),
    'packages/cardinal-engine/src/scaling/CardinalFloorScaler.ts', 'packages/cardinal-engine/src/scaling/CardinalProgressionRules.ts',
    ...['NecromanceExecutionRules', 'NecromanceCombatRules', 'NecromanceFormRules', 'NecromanceAuditRules'].map(n => 'packages/cardinal-engine/src/execution/' + n + '.ts')];
  return { schemaVersion: '1.0.0', scope: NECROMANCE_AUDIT_CONTRACT.scope, auditVersion: NECROMANCE_AUDIT_CONTRACT.version, mode, masterDataDigest: MASTER_PROVENANCE.masterDataDigest, binding: R.binding(), seed, trials: size * 10,
    errors: errors.length, failures: errors, completedTrials: records.length, deterministicRepetitions: 2,
    sourceSha256: Object.fromEntries(sourcePaths.map(p => [p, sha256(readFileSync(new URL('../../../../' + p, import.meta.url), 'utf8'))])),
    contract: structuredClone(NECROMANCE_AUDIT_CONTRACT), summaries, checks, bases, records, comparisons, comparisonTrials: comparisons.length,
    passed: checks.every(c => c.passed), notExecuted: ['normal-play-reachability', 'authored-form-learning', 'world-runtime', 'ui-natural-device', 'indexeddb-browser', 'all-100-depths'] };
}

/** Rebuild the recorded natural setup, explicit audit fixture and operation trace. */
export function replayNecromanceAuditRecord(report: ReturnType<typeof auditNecromanceCombat>, record: ReturnType<typeof auditNecromanceCombat>['records'][number]) {
  const base = record.baseId ? report.bases[record.baseId] : null;
  let state = createNecromanceGame(base?.input ?? record.initial);
  for (const c of base?.commands ?? []) state = applyNecromanceCommand(state, c).save;
  if (base && signature(state) !== base.digest) throw new Error('AUDIT_BASE_DRIFT');
  for (const c of record.setupCommands) state = applyNecromanceCommand(state, c).save;
  if (signature(state) !== record.initialDigest) throw new Error('AUDIT_INITIAL_DRIFT');
  for (const c of record.commands) state = applyNecromanceCommand(state, c).save;
  if (signature(state) !== record.terminalDigest) throw new Error('AUDIT_TERMINAL_DRIFT');
  return state;
}

export function summarizeNecromanceCombatAudit(report: ReturnType<typeof auditNecromanceCombat>) {
  const { bases, records, comparisons, ...summary } = report;
  return { ...summary, traceDigest: sha256(canonicalJson({ bases, records, comparisons })),
    recordSummaries: records.map(r => ({ caseId: r.caseId, seed: r.seed, won: r.won, initialDigest: r.initialDigest, terminalDigest: r.terminalDigest,
      actions: r.actions, counts: r.counts, hpConsumed: r.hpConsumed, partyHpConsumed: r.partyHpConsumed, spSpent: r.spSpent, heroDamage: r.heroDamage, undeadDamage: r.undeadDamage,
      enemyOpportunities: r.enemyOpportunities, formActivations: r.formActivations, dispersed: r.dispersed, expiredDirectives: r.expiredDirectives })),
    traceAccess: 'Full natural setup and command traces are emitted by scripts/audit-necromance-combat.mjs into its explicitly chosen fresh artifact directory.' };
}
