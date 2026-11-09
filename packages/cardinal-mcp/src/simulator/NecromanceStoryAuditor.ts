import { readFileSync } from 'node:fs';
import { NECROMANCE_NARRATIVE_VERSION, NecromanceExecutionRules, NecromanceStoryPackage, canonicalJson, sha256 } from '@necromance/cardinal-engine';
import { createNecromanceGame, applyNecromanceCommand, projectNecromanceStory, decodeNecromanceSave, encodeNecromanceSave } from '@necromance/core-runtime';
import type { NecromanceSave, Operation, Command } from '@necromance/core-runtime';
import { runNecromanceOpeningPath, NECROMANCE_OPENING_AUDIT_CONTRACT } from './NecromanceOpeningAuditor.js';
export const NECROMANCE_STORY_AUDIT_CONTRACT = {
  version: 'NB3-STORY-AUDIT-1.0.0', scope: 'REGISTERED_OPENING_NARRATIVE_REACHABILITY_NOT_FULL_CHAPTER_GAME',
  fullPaths: 48, modes: ['NORMAL', 'FAST', 'SKIP'], repetitions: 2, expectedScenes: 22,
  acceptance: 'All opening scenes must be personally reachable in the normal command matrix; display modes, checkpoint reload and retry must preserve gameplay, observed context and unread history. Later chapters are static causal definitions only.',
} as const;
/** Presentation revisions/receipts/observation offsets are storage bookkeeping, not gameplay. */
export function necromanceStoryGameplay(s: NecromanceSave) {
  const { rules, receipts, presentation, revision, schemaVersion, knowledge, ...game } = s;
  const facts = Object.fromEntries(Object.entries(knowledge!.factsByViewer).map(([viewer, fs]) => [viewer,
    Object.fromEntries(Object.entries(fs).map(([id, { observedAtRevision, ...fact }]) => [id, fact]))]));
  return sha256(canonicalJson({ ...game, knowledge: facts }));
}
export function replayNecromanceStoryPath(base: ReturnType<typeof runNecromanceOpeningPath>, mode: 'NORMAL' | 'FAST' | 'SKIP', resume = false) {
  let s = createNecromanceGame({ ...base.input, rulesetVersion: NECROMANCE_NARRATIVE_VERSION });
  const commands: Command[] = [], seen = new Set<string>(), checkpoints: { revision: number; digest: string; cursor: unknown }[] = [];
  function send(operation: Operation, source?: Command) {
    const producerId = source?.producerId ?? 'READER', actionSeq = source?.actionSeq ?? (s.receipts.byProducer.READER?.highWater ?? 0) + 1;
    const c: Command = { producerId, actionSeq, commandId: source?.commandId ?? 'READ_' + actionSeq, expectedRevision: s.revision, operation };
    const before = necromanceStoryGameplay(s); const result = applyNecromanceCommand(s, c); s = result.save;
    if (!source && (necromanceStoryGameplay(s) !== before || result.result.eventIds.length)) throw new Error('PRESENTATION_CHANGED_GAMEPLAY');
    if (applyNecromanceCommand(s, c).save !== s) throw new Error('STORY_RETRY_CHANGED_STATE');
    commands.push(c);
  }
  function read() {
    const before = canonicalJson(s), view = projectNecromanceStory(s, 'HISTORY');
    if (canonicalJson(s) !== before) throw new Error('STORY_PROJECTION_MUTATED_STATE');
    if (!s.story!.results.NBO_BANDIT && /盗賊|首領|飛空艇/.test(JSON.stringify(view))) throw new Error('STORY_CONTACT_LEAK');
    for (const e of view.entries.filter(e => !seen.has(e.entryId))) {
      seen.add(e.entryId);
      if (mode === 'SKIP') send({ kind: 'STORY_SKIP', entryId: e.entryId });
      else {
        send({ kind: 'STORY_OPEN', entryId: e.entryId, pageIndex: 0 });
        if (checkpoints.length === 0) {
          const digest = sha256(canonicalJson(s)); if (resume) s = decodeNecromanceSave(encodeNecromanceSave(s));
          if (sha256(canonicalJson(s)) !== digest) throw new Error('STORY_CURSOR_RELOAD_DRIFT');
          checkpoints.push({ revision: s.revision, digest, cursor: structuredClone(s.presentation!.narrative!.cursor) });
          send({ kind: 'STORY_CLOSE' }); send({ kind: 'STORY_OPEN', entryId: e.entryId, pageIndex: null });
        }
        for (let page = 0; page < e.pages.length; page++) send({ kind: 'STORY_NEXT' });
      }
    }
  }
  send({ kind: 'STORY_SET_MODE', mode: mode === 'FAST' ? 'FAST' : 'NORMAL' }); read();
  for (const c of base.commands) { send(c.operation, c); read(); }
  const digest = sha256(canonicalJson(s)); if (resume) s = decodeNecromanceSave(encodeNecromanceSave(s));
  if (sha256(canonicalJson(s)) !== digest) throw new Error('STORY_FINAL_RELOAD_DRIFT');
  const history = projectNecromanceStory(s, 'HISTORY'); if (history.unreadCount !== 0) throw new Error('STORY_UNREAD_REMAINS');
  let old = createNecromanceGame(base.input); for (const c of base.commands) old = applyNecromanceCommand(old, c).save;
  if (necromanceStoryGameplay(old) !== necromanceStoryGameplay(s)) throw new Error('STORY_MODE_CHANGED_GAMEPLAY');
  return { input: s.receipts.initial, mode, caseId: base.caseId, commands, checkpoints, terminalDigest: digest, gameplayDigest: necromanceStoryGameplay(s),
    sceneIds: history.entries.map(e => e.sceneId), historyDigest: sha256(canonicalJson(history)), complete: Boolean(s.story!.results.NBO_RETURN) };
}
export function auditNecromanceStory(mode: 'FULL' | 'SMOKE' = 'FULL') {
  if (!['FULL', 'SMOKE'].includes(mode)) throw new Error('INVALID_STORY_AUDIT_MODE');
  const seeds = mode === 'FULL' ? NECROMANCE_OPENING_AUDIT_CONTRACT.seeds : [42], records: ReturnType<typeof replayNecromanceStoryPath>[] = [], diagnostics: { caseId: string; seed: number; message: string }[] = [];
  for (const c of NECROMANCE_OPENING_AUDIT_CONTRACT.cases) for (const seed of seeds) {
    try {
      const base = runNecromanceOpeningPath(seed, c);
      for (const display of NECROMANCE_STORY_AUDIT_CONTRACT.modes) {
        const first = replayNecromanceStoryPath(base, display), resumed = replayNecromanceStoryPath(base, display, true);
        if (canonicalJson(first) !== canonicalJson(resumed)) throw new Error('STORY_DETERMINISM_DRIFT'); records.push(first);
      }
    } catch (e) { diagnostics.push({ caseId: c.id, seed, message: String(e) }); }
  }
  const sceneIds = [...new Set(records.flatMap(r => r.sceneIds))].sort(), pkg = NecromanceStoryPackage.registered();
  const checks = [
    { id: 'complete-matrix', passed: diagnostics.length === 0 && records.length === seeds.length * 6 * 3 && records.every(r => r.complete) },
    { id: 'all-opening-scenes-reachable', passed: canonicalJson(sceneIds) === canonicalJson(pkg.definition.map(s => s.id).sort()) },
    { id: 'display-modes-preserve-gameplay', passed: records.length > 0 && NECROMANCE_OPENING_AUDIT_CONTRACT.cases.every(c => seeds.every(seed => new Set(records.filter(r => r.caseId === c.id && r.input.seed === seed).map(r => r.gameplayDigest)).size === 1)) },
    { id: 'normal-command-only', passed: records.every(r => !r.input.purpose && r.commands.every(c => !c.operation.kind.startsWith('AUDIT_'))) },
    { id: 'cursor-checkpoint-and-retry', passed: records.length > 0 && records.every(r => r.mode === 'SKIP' || r.checkpoints.length === 1) },
  ];
  const registry = JSON.parse(readFileSync(new URL('../../../../docs/specs/necromance_provenance_registry.json', import.meta.url), 'utf8'));
  const paths = [...new Set<string>([...registry.inventories.flatMap((i: { files: string[] }) => i.files), 'docs/specs/necromance_story_intent.json', 'docs/specs/necromance_opening_story_design.json', 'docs/specs/necromance_authoring_catalog.json'])].sort();
  return { scope: NECROMANCE_STORY_AUDIT_CONTRACT.scope, mode, contract: structuredClone(NECROMANCE_STORY_AUDIT_CONTRACT), binding: NecromanceExecutionRules.binding(NECROMANCE_NARRATIVE_VERSION), packageDigest: pkg.digest,
    sourceSha256: Object.fromEntries(paths.map(p => [p, sha256(readFileSync(new URL('../../../../' + p, import.meta.url), 'utf8'))])), trials: seeds.length * 6 * 3, completedTrials: records.length, errors: diagnostics.length, diagnostics,
    deterministicRepetitions: 2, sceneIds, checks, passed: checks.every(c => c.passed), records,
    notExecuted: ['Full twelve chapter and EX runtime reachability', 'World, UI, natural play, device/browser persistence and formal transformation learning'] };
}
export function summarizeNecromanceStoryAudit(report: ReturnType<typeof auditNecromanceStory>) {
  const { records, ...summary } = report;
  return { ...summary, traceDigest: sha256(canonicalJson(records)), recordSummaries: records.map(r => ({ caseId: r.caseId, seed: r.input.seed, mode: r.mode, complete: r.complete, terminalDigest: r.terminalDigest, gameplayDigest: r.gameplayDigest })) };
}
