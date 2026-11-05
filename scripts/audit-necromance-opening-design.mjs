import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, relative } from 'node:path';
import { containsEmoji, forbiddenMatches, TEXT_VARIABLES } from '../packages/cardinal-engine/dist/text/NarrativeGovernance.js';

// Static authored-design inspection only. Never commit results or simulate a battle here.
const root = fileURLToPath(new URL('../', import.meta.url));
const canonicalPath = 'docs/specs/necromance_opening_story_design.json';
const sha = v => createHash('sha256').update(v).digest('hex');
const read = p => readFileSync(resolve(root, p));
const unique = xs => new Set(xs).size === xs.length;
const sameSet = (a, b) => unique(a) && unique(b) && [...a].sort().join('\n') === [...b].sort().join('\n');
const checks = [], diagnostics = [];
const check = (id, passed, detail) => {
  checks.push({ id, passed: Boolean(passed), detail });
  if (!passed) diagnostics.push({ code: 'OPENING_DESIGN_MISMATCH', severity: 'ERROR', path: '$.' + id,
    ruleId: 'EVENT-03', relatedIds: [], message: 'Authored opening design failed ' + id,
    repairHint: 'Inspect the source and adopted constraints. This check cannot certify runtime reachability.' });
};

try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--input' || !args[1])) throw new Error('Use no arguments, or --input FILE for a read-only design inspection');
  const inputPath = args[1] ?? canonicalPath, bytes = read(inputPath);
  if (bytes.length > 512 * 1024) throw new Error('Design input exceeds the static 512 KiB inspection budget');
  const d = JSON.parse(bytes), catalogPath = 'docs/specs/necromance_authoring_catalog.json';
  const catalog = JSON.parse(read(catalogPath));
  if (!d || !['events', 'facts', 'scenes', 'roles', 'locations', 'encounters', 'choices', 'sourcePaths', 'deferred'].every(k => Array.isArray(d[k]))) throw new Error('Incomplete authored design');
  const events = new Map(d.events.map(e => [e.id, e])), facts = new Map(d.facts.map(f => [f.id, f])), roles = new Map(d.roles.map(r => [r.id, r])), locations = new Map(d.locations.map(l => [l.id, l]));
  check('design-only-version-and-scope', d.designVersion === 'NB-OPENING-STORY-DESIGN-1.0.0' && d.scope === 'AUTHORED_DESIGN_NOT_RUNTIME_PACKAGE' && d.rulesetVersion === null && d.executionBaseline === 'NB-AUDIT-1.0.0' && d.executionStatus === 'NOT_IMPLEMENTED', { designVersion: d.designVersion, scope: d.scope, rulesetVersion: d.rulesetVersion });
  check('unique-identities', ['events', 'facts', 'scenes', 'roles', 'locations', 'encounters', 'choices'].every(k => unique(d[k].map(v => v.id)) && d[k].every(v => typeof v.id === 'string' && /^[A-Z][A-Z0-9_]*$/.test(v.id))), null);
  const knownInitial = new Set(d.initialFacts);
  check('one-body-and-unlearned-opening', d.initialUndead === 0 && d.formLearningIncluded === false && sameSet(d.initialFacts, ['NB_FACT_BOUND_FRIEND']) && roles.get('COMPANION_SOUL')?.actingBody === null && roles.get('COMPANION_SOUL')?.undeadCommandTarget === false && roles.get('PROTAGONIST')?.actingBody === 'PROTAGONIST' && !roles.has('UNDEAD'), d.roles);
  const chapter = catalog.chapters.find(c => c.id === 'CH01');
  check('b0-and-first-chapter-depth-separated', d.authoredLocation.chapterId === 'CH01' && sameSet(d.authoredLocation.depths.map(String), ['1']) && d.authoredLocation.hub.id === 'B0' && d.authoredLocation.hub.depth === null && d.locations.every(l => l.id === 'B0' ? l.regionId === catalog.hub.regionId && l.depth === null : l.regionId === chapter.regionId && l.depth === 1), d.locations);
  check('personal-results-and-no-invented-tragedy', d.events.every(e => e.scope === 'PERSONAL_STORY' && e.owner === 'PROTAGONIST' && e.irreversible === 'NONE' && locations.has(e.location) && typeof e.trigger === 'string' && e.trigger && typeof e.commitEvidence === 'string' && e.commitEvidence && typeof e.purpose === 'string' && e.purpose), d.events.map(e => ({ id: e.id, trigger: e.trigger })));

  const badReferences = [];
  for (const e of d.events) {
    if (!Array.isArray(e.requiresFacts) || !Array.isArray(e.grantsFacts) || !unique(e.requiresFacts) || !unique(e.grantsFacts)) throw new Error('Event fact lists must be unique arrays');
    for (const f of e.requiresFacts) if (!knownInitial.has(f) && !facts.has(f)) badReferences.push(e.id + '/' + f);
    for (const f of e.grantsFacts) if (facts.get(f)?.producerEventId !== e.id || knownInitial.has(f)) badReferences.push(e.id + '/' + f);
  }
  for (const f of d.facts) if (f.publicAtStart !== false || !events.get(f.producerEventId)?.grantsFacts.includes(f.id) || d.events.filter(e => e.grantsFacts.includes(f.id)).length !== 1) badReferences.push(f.id);
  check('facts-have-one-explicit-producer', !badReferences.length, badReferences);

  // All-prerequisite closure is a design graph walk, with no RNG, clocks or runtime state.
  const visiting = new Set(), closure = new Map(), cycles = [];
  function priorFacts(eventId) {
    if (closure.has(eventId)) return closure.get(eventId);
    if (visiting.has(eventId)) { cycles.push(eventId); return new Set(); }
    visiting.add(eventId);
    const e = events.get(eventId), result = new Set(knownInitial);
    for (const f of e.requiresFacts) {
      result.add(f);
      const producer = facts.get(f)?.producerEventId;
      if (producer && events.has(producer)) for (const ancestor of priorFacts(producer)) result.add(ancestor);
    }
    visiting.delete(eventId); closure.set(eventId, result); return result;
  }
  for (const e of d.events) priorFacts(e.id);
  check('acyclic-knowledge-graph', !cycles.length, cycles);
  const allFacts = new Set(knownInitial), remaining = new Set(events.keys()), order = [];
  while (true) {
    const ready = [...remaining].filter(id => events.get(id).requiresFacts.every(f => allFacts.has(f))).sort();
    if (!ready.length) break;
    for (const id of ready) { remaining.delete(id); order.push(id); events.get(id).grantsFacts.forEach(f => allFacts.add(f)); }
  }
  check('all-authored-events-graph-reachable', remaining.size === 0 && order.length === d.events.length, { order, blocked: [...remaining] });
  const beaten = d.events.filter(e => e.beatId !== null);
  check('canonical-first-observation-and-contact', sameSet(beaten.map(e => e.beatId), ['NB_BEAT_REMNANT', 'NB_BEAT_BANDIT_FIRST']) && beaten.every(e => {
    const beat = catalog.beats.find(b => b.id === e.beatId);
    return beat?.chapterId === 'CH01' && beat.requiredOwner === e.owner && sameSet(beat.grantsFacts, e.grantsFacts);
  }) && closure.get('NBO_REMNANT')?.has('NBO_GUARDIAN_DEFEATED') && closure.get('NBO_BANDIT')?.has('NB_FACT_REMNANT') && closure.get('NBO_RETURN')?.has('NB_FACT_BANDIT_MET'), beaten);
  check('local-facts-do-not-rewrite-frozen-catalog', d.facts.every(f => f.catalogFactId === null ? f.id.startsWith('NBO_') && !catalog.facts.some(c => c.id === f.id) : f.catalogFactId === f.id && catalog.facts.some(c => c.id === f.id && c.producerBeatId === events.get(f.producerEventId)?.beatId)), null);

  const textErrors = [], usedVariables = new Set();
  // Inspect every authored string with the shared enforcement registry. Do not invoke old bundle requirements.
  function strings(v, path) {
    if (typeof v === 'string') {
      if (containsEmoji(v) || forbiddenMatches(v).length) textErrors.push(path + ': vocabulary');
      for (const match of v.matchAll(/\{([^{}]+)\}/g)) {
        usedVariables.add(match[1]);
        if (!TEXT_VARIABLES.includes(match[1]) || match[1] !== 'player_name') textErrors.push(path + ': unavailable binding');
      }
      if (/[{}]/.test(v.replace(/\{[^{}]+\}/g, ''))) textErrors.push(path + ': malformed placeholder');
    } else if (Array.isArray(v)) v.forEach((x, i) => strings(x, path + '[' + i + ']'));
    else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => strings(x, path + '.' + k));
  }
  strings(d, '$');
  check('shared-vocabulary-and-available-variables', !textErrors.length && usedVariables.has('player_name'), { errors: textErrors, usedVariables: [...usedVariables] });
  const sceneErrors = [];
  for (const s of d.scenes) {
    const e = events.get(s.eventId);
    if (!e || !['BEFORE', 'AFTER'].includes(s.phase) || !['SCENE', 'NOTICE', 'RUMOR'].includes(s.channel) || !d.presentationPolicy.allowedConditions.includes(s.condition) || !s.title || !s.objective || !s.lines?.length || s.lines.some(l => !roles.has(l.speaker) || !l.text?.trim())) { sceneErrors.push(s.id + ': structure'); continue; }
    const available = new Set(priorFacts(e.id));
    if (s.phase === 'AFTER') e.grantsFacts.forEach(f => available.add(f));
    if (!Array.isArray(s.usesFacts) || !unique(s.usesFacts) || s.usesFacts.some(f => !available.has(f))) sceneErrors.push(s.id + ': future fact');
    if (s.lines.some(l => l.speaker === 'BANDIT_LEADER') && !(s.phase === 'AFTER' && e.grantsFacts.includes('NB_FACT_BANDIT_MET') || available.has('NB_FACT_BANDIT_MET'))) sceneErrors.push(s.id + ': unmet speaker');
  }
  check('scene-knowledge-and-speaker-gates', !sceneErrors.length && d.events.every(e => d.scenes.some(s => s.eventId === e.id)), sceneErrors);
  const playerStrings = d.scenes.flatMap(s => [s.title, s.objective, ...s.lines.map(l => l.text)]);
  const protectedPhrases = catalog.facts.filter(f => f.chapterId !== 'CH01').flatMap(f => f.protectedPhrases);
  const earlySecret = /天界|神王|収穫|養殖|回収システム|監視者|楔は打たれた|魔王の真意|永久寿命|巨塔|コピー魂|複製魂/;
  check('no-later-revelations-in-player-surfaces', playerStrings.every(t => !earlySecret.test(t) && !protectedPhrases.some(p => t.includes(p))), { scannedSurfaces: playerStrings.length, semanticReviewStillRequired: true });

  const c = d.encounters;
  check('three-eligible-species-and-unqualified-guardian', c.length === 4 && c.every(e => events.has(e.eventId) && e.requiredOwnedCount === 0) && sameSet(c.filter(e => e.origin === 'ECOLOGICAL_MONSTER').map(e => e.templateSpecies), ['NRS_WOLF', 'NRS_SHELL', 'NRS_WISP']) && c.filter(e => e.origin === 'ECOLOGICAL_MONSTER').every(e => e.acquisition === 'ELIGIBLE_BODY_ONCE') && c.find(e => e.eventId === 'NBO_GUARDIAN')?.origin === 'UNKNOWN' && c.find(e => e.eventId === 'NBO_GUARDIAN')?.acquisition === 'FORBIDDEN_NO_MATERIAL', c);
  const bodyChoice = d.choices.find(c => c.id === 'NBO_CHOICE_BODY');
  check('exclusive-body-outcomes-and-route-choice', d.choices.every(c => events.has(c.eventId) && unique(c.options.map(o => o.id)) && c.options.every(o => o.label)) && sameSet(bodyChoice?.options.map(o => o.id) ?? [], ['ACQUIRE', 'MATERIAL', 'PASS']) && bodyChoice.resultPolicy === 'EXCLUSIVE_ONCE_PER_OPPORTUNITY' && sameSet(d.choices.find(c => c.id === 'NBO_CHOICE_ROUTE')?.options.map(o => o.id) ?? [], ['MAIN', 'SHELL', 'WISP', 'RETURN']), d.choices.map(c => c.id));
  const optionalFacts = new Set(d.events.filter(e => e.optional).flatMap(e => e.grantsFacts));
  check('optional-collection-never-gates-main-route', d.events.filter(e => !e.optional).every(e => [...priorFacts(e.id)].every(f => !optionalFacts.has(f))) && d.scenes.some(s => s.id === 'NBO_TEXT_PREPARE_SOLO') && d.scenes.some(s => s.id === 'NBO_TEXT_RETURN_SOLO'), [...optionalFacts]);

  // Counterfactual reader views exercise the design gates; these are not runtime playthroughs.
  const resultFacts = ids => new Set([...knownInitial, ...ids.flatMap(id => events.get(id).grantsFacts)]);
  function eligibleScenes(completed, known, firstChoice, ownedCount) {
    return d.scenes.filter(s => {
      const e = events.get(s.eventId);
      if (!e.requiresFacts.every(f => known.has(f)) || !s.usesFacts.every(f => known.has(f))) return false;
      if (s.phase === 'AFTER' ? !completed.includes(e.id) : completed.includes(e.id)) return false;
      return s.condition === 'ALWAYS' || s.condition === 'OWNED_ZERO' && ownedCount === 0 || s.condition === 'OWNED_POSITIVE' && ownedCount > 0 || s.condition === 'FIRST_CHOICE_' + firstChoice;
    }).map(s => s.id);
  }
  const atGate = ['NBO_BEGIN', 'NBO_EDGE', 'NBO_FIRST', 'NBO_DECIDE', 'NBO_PREPARE', 'NBO_SURVEY'];
  const paperCases = [];
  function paper(id, completed, firstChoice, ownedCount, expectedPresent, expectedAbsent) {
    const eligible = eligibleScenes(completed, resultFacts(completed), firstChoice, ownedCount);
    paperCases.push({ id, observationKind: 'DESIGN_GRAPH_WALK_NOT_RUNTIME', completedEvents: completed, firstChoice, ownedCount,
      eligibleSceneIds: eligible, passed: expectedPresent.every(id => eligible.includes(id)) && expectedAbsent.every(id => !eligible.includes(id)) });
  }
  const hidden = ['NBO_NOTICE_REMNANT', 'NBO_TEXT_BANDIT', 'NBO_TEXT_RETURN'];
  paper('START_NO_LATE_NAMES', [], 'PASS', 0, ['NBO_TEXT_BEGIN'], hidden);
  for (const choice of ['ACQUIRE', 'MATERIAL', 'PASS']) paper('CHOICE_' + choice, atGate, choice, choice === 'ACQUIRE' ? 1 : 0,
    ['NBO_TEXT_' + (choice === 'ACQUIRE' ? 'ACQUIRED' : choice), choice === 'ACQUIRE' ? 'NBO_TEXT_PREPARE_OWNED' : 'NBO_TEXT_PREPARE_SOLO', 'NBO_TEXT_GUARDIAN_BEFORE'],
    [...hidden, ...['ACQUIRED', 'MATERIAL', 'PASS'].filter(c => c !== (choice === 'ACQUIRE' ? 'ACQUIRED' : choice)).map(c => 'NBO_TEXT_' + c)]);
  paper('VICTORY_BEFORE_OBSERVATION', [...atGate, 'NBO_GUARDIAN'], 'PASS', 0, ['NBO_TEXT_GUARDIAN_AFTER'], [...hidden, 'NBO_TEXT_GUARDIAN_BEFORE']);
  paper('OBSERVATION_BEFORE_CONTACT', [...atGate, 'NBO_GUARDIAN', 'NBO_REMNANT'], 'PASS', 0, ['NBO_NOTICE_REMNANT'], ['NBO_TEXT_BANDIT', 'NBO_TEXT_RETURN']);
  paper('CONTACT_BEFORE_RETURN', [...atGate, 'NBO_GUARDIAN', 'NBO_REMNANT', 'NBO_BANDIT'], 'PASS', 0, ['NBO_TEXT_BANDIT'], ['NBO_TEXT_RETURN']);
  const mainOrder = order.filter(id => !events.get(id).optional);
  paper('RETURN_WITHOUT_COLLECTION', mainOrder, 'PASS', 0, ['NBO_TEXT_RETURN', 'NBO_TEXT_RETURN_SOLO'], ['NBO_TEXT_RETURN_OWNED', 'NBO_TEXT_SHELL', 'NBO_TEXT_WISP']);
  paper('RETURN_WITH_THREE_OWNED', order, 'ACQUIRE', 3, ['NBO_TEXT_RETURN_OWNED', 'NBO_TEXT_SHELL', 'NBO_TEXT_WISP'], ['NBO_TEXT_RETURN_SOLO']);
  paper('RETURN_WITH_RETAINED_CORE', order, 'ACQUIRE', 1, ['NBO_TEXT_RETURN_OWNED'], ['NBO_TEXT_RETURN_SOLO']);
  check('design-reader-boundary-cases', paperCases.every(c => c.passed), { count: paperCases.length, note: 'Eligibility for current scene/history only; no cursor, deployed actor, acquisition result or runtime progression is simulated. ownedCount is a case assumption.' });
  check('followup-implementation-not-implied', ['NB3-02', 'NB3-03', 'NB4-02', 'NB5-01', 'NB6-02'].every(id => d.deferred.some(x => x.task === id && x.work)) && d.retryPolicy && d.rewardPolicy && d.presentationPolicy.reading && d.presentationPolicy.hidden, d.deferred.map(x => x.task));

  const registryPath = 'docs/specs/necromance_provenance_registry.json', registry = JSON.parse(read(registryPath));
  check('registered-source-and-preserved-originals', registry.documents.includes(canonicalPath) && registry.documents.includes('docs/specs/necromance_opening_story_design_spec.md') && registry.buildInputs.includes('scripts/audit-necromance-opening-design.mjs') && registry.originals.every(o => sha(read(o.path)) === o.sha256), { preservedOriginals: registry.originals.length });
  const sourcePaths = [...new Set([inputPath, catalogPath, 'docs/specs/necromance_opening_story_design_spec.md', registryPath, 'scripts/audit-necromance-opening-design.mjs', 'packages/cardinal-engine/src/text/NarrativeGovernance.ts', ...d.sourcePaths])];
  const inputSha256 = Object.fromEntries(sourcePaths.map(p => [relative(root, resolve(root, p)), sha(read(p))]));
  console.log(JSON.stringify({ schemaVersion: '1.0.0', scope: 'AUTHORED_OPENING_DESIGN_INSPECTION_ONLY', passed: !diagnostics.length, counts: { events: d.events.length, facts: d.facts.length, scenes: d.scenes.length, encounters: d.encounters.length }, checks, paperCases, inputSha256, diagnostics,
    notExecuted: ['Formal narrative censorship/bake and runtime package emission', 'Runtime story/knowledge/save integration and normal reachability', 'Normal-growth encounter balance or acquisition playthrough', 'UI/natural progression/device and browser persistence', 'World clock/CPU and formal transformation learning'] }, null, 2));
  if (diagnostics.length) process.exitCode = 1;
} catch (error) {
  console.error(JSON.stringify({ scope: 'AUTHORED_OPENING_DESIGN_INSPECTION_ONLY', passed: false, diagnostics: [{ code: 'INVALID_OPENING_DESIGN', severity: 'ERROR', path: '$', ruleId: 'GOV-03', relatedIds: [], message: error.message, repairHint: 'Read the canonical design and build the shared engine validator before inspection.' }] }));
  process.exitCode = 1;
}
