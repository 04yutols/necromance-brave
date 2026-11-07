import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { NECROMANCE_REGIONAL_GENERATOR, NECROMANCE_REGIONAL_VERSION, NecromanceRegionalRules as Rules,
  NecromanceExecutionRules, canonicalJson } from '../packages/cardinal-engine/dist/index.js';
import { abilityUnavailable, applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave, encodeNecromanceSave,
  projectNecromanceRegionalExpedition } from '../packages/core-runtime/dist/index.js';
import { chooseOpeningAuditInput } from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
import { claimOutput } from './lib/necromance-verification.mjs';
import { sha } from './lib/necromance-provenance.mjs';

const scope = 'LOCAL_EXPEDITION_AUDIT_NOT_CAMPAIGN';
const seeds = [42, 101, 65535, 4294967295];
const depths = [2, 8, 9, 16, 17, 25, 34, 43, 51, 61, 73, 83, 93, 99];
const cases = [
  { profile: 'STANDARD', strategy: 'SURVEY' },
  { profile: 'STANDARD', strategy: 'ADAPTED' },
  { profile: 'STANDARD', strategy: 'OFFENSE' },
  { profile: 'LOW_GROWTH', strategy: 'ADAPTED' },
  { profile: 'OLD_WEAPON', strategy: 'ADAPTED' },
  { profile: 'UNDERPREPARED', strategy: 'SOLO' },
];
const generate = (seed, depth) => Rules.generate({ generatorVersion: NECROMANCE_REGIONAL_GENERATOR, seed, depth });
const heroResource = s => s.inventory.resourcesByOwner[s.identity.protagonistId];

class Expedition {
  constructor(state) { this.state = state; this.commands = []; }
  send(operation) {
    const state = this.state, actionSeq = (state.receipts.byProducer.REGIONAL_AUDITOR?.highWater ?? 0) + 1;
    const command = { producerId: 'REGIONAL_AUDITOR', commandId: 'REGIONAL_AUDIT_' + actionSeq,
      actionSeq, expectedRevision: state.revision, operation };
    const result = applyNecromanceCommand(state, command);
    assert.equal(applyNecromanceCommand(result.save, command).save, result.save);
    this.state = result.save;
    this.commands.push(command);
  }
  move(destination) { this.send({ kind: 'REGIONAL_MOVE', destination }); }
  fight(choose) {
    for (let count = 0; this.state.combat.phase !== 'SETTLED'; count++) {
      if (count >= 300) throw new Error('REGIONAL_BATTLE_LIMIT');
      this.send(choose(this.state));
    }
  }
  reload() { this.state = decodeNecromanceSave(encodeNecromanceSave(this.state)); }
}

function recruit(seed) {
  const d = new Expedition(createNecromanceGame({ worldId: 'NB6_REGIONAL_' + seed, seed, rulesetVersion: NECROMANCE_REGIONAL_VERSION, purpose: 'AUDIT' }));
  for (const speciesId of ['NRS_SHELL', 'NRS_WISP', 'NRS_WOLF']) {
    d.send({ kind: 'RECOVER' });
    d.send({ kind: 'DEPART' });
    d.send({ kind: 'ENCOUNTER', speciesId, rank: 'NORMAL' });
    d.fight(chooseOpeningAuditInput);
    assert.equal(d.state.combat.outcome, 'VICTORY');
    d.send({ kind: 'ACQUIRE', opportunityId: d.state.ownership.opportunities.at(-1).opportunityId, choice: 'ACQUIRE' });
    d.send({ kind: 'RETURN' });
  }
  return d.state;
}

function chooseAdapted(s) {
  const b = s.combat, hero = s.identity.protagonistId, enemy = b.participants.find(p => p.role === 'ENEMY').id;
  if (b.phase === 'AUTO_PENDING') return { kind: 'ADVANCE' };
  const intent = b.control.enemyIntent;
  const abilityId = s.progression.training.loadout.necromancy;
  const protection = intent && !b.control.effects.some(e => e.kind === 'GUARD' && e.targetId === intent.targetId);
  const canUse = (skill, target) => !abilityUnavailable(s, hero, skill, target);
  const response = (skill, target) => ({ kind: 'ACT_TACTICAL', abilityId: skill, targetId: target, directive: null, policyChanges: {} });
  if (intent && abilityId === 'NRA_BINDING' && b.count >= b.control.interruptImmuneUntil && canUse(abilityId, enemy)) return response(abilityId, enemy);
  if (protection && abilityId === 'NRA_WARD' && canUse(abilityId, intent.targetId)) return response(abilityId, intent.targetId);
  if (!intent && abilityId === 'NRA_DOMINION') {
    const attacker = s.ownership.deployedIds.find(id => s.actors.undeadById[id].origin.speciesId === 'NRS_WOLF');
    const supported = b.control.effects.some(e => e.kind === 'SUPPORT' && e.targetId === attacker);
    if (attacker && !supported && heroResource(s).sp >= 45 && canUse(abilityId, attacker)) return response(abilityId, attacker);
  }
  const fallback = chooseOpeningAuditInput(s);
  if (fallback.abilityId === 'NRA_HERO_BREAK' && heroResource(s).sp >= 30 && canUse('NRA_WEAPON_APPLICATION', enemy)) return response('NRA_WEAPON_APPLICATION', enemy);
  return fallback;
}

function trial(base, depth, config, reload = false) {
  const { profile, strategy } = config;
  const d = new Expedition(base);
  d.send({ kind: 'REGIONAL_CONFIGURE', profile, depth });
  const pack = projectNecromanceRegionalExpedition(d.state).package, job = pack.work.habitat;
  const originalCol = d.state.inventory.wallet.col;
  const beforeOwnership = d.state.ownership.opportunities.length;
  if (strategy === 'SURVEY') {
    d.move('APPROACH');
    assert.equal(projectNecromanceRegionalExpedition(d.state).moves.includes('HABITAT'), job.supplyCost === 0 && !job.requiresSurvey);
    d.move('SURVEY');
    d.send({ kind: 'REGIONAL_WORK' });
    if (reload) d.reload();
    d.move('EXIT');
    d.send({ kind: 'REGIONAL_RETURN' });
    assert.equal(d.state.inventory.wallet.col, originalCol);
    assert.equal(d.state.combat, null);
    assert.equal(d.state.regional.reachedExit, true);
    return { ...config, depth, region: pack.geography.regionId, packageDigest: pack.digest, reachedExit: true,
      actions: 0, cost: 0, reward: 0, commands: d.commands, terminalDigest: sha(canonicalJson(d.state)) };
  }
  const core = strategy === 'ADAPTED' ? pack.response.suggestedCore : 'DOMINION';
  const owned = d.state.ownership.ownedIds;
  const idFor = speciesId => owned.find(id => d.state.actors.undeadById[id].origin.speciesId === speciesId);
  const suggested = idFor(pack.response.suggestedSpeciesId), wolf = idFor('NRS_WOLF');
  const adapted = [...new Set([suggested, wolf, ...owned])].slice(0, depth < 51 ? 2 : 3);
  const deployed = strategy === 'ADAPTED' ? adapted : strategy === 'SOLO' ? [] : [wolf];
  const formation = deployed.map(id => d.state.actors.undeadById[id].origin.speciesId);
  const policies = Object.fromEntries(deployed.map(id => {
    const species = d.state.actors.undeadById[id].origin.speciesId;
    return [id, species === 'NRS_WISP' ? 'DISRUPT' : species === 'NRS_SHELL' ? 'GUARD' : 'ASSAULT'];
  }));
  d.send({ kind: 'PREPARE', deployedIds: deployed, core });
  for (const lessonId of ['CORE', 'HERO', 'WEAPON']) d.send({ kind: 'TRAIN', lessonId });
  d.send({ kind: 'PREPARE_TACTICS', policies, loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'],
    necromancy: core === 'BINDING' ? 'NRA_BINDING' : core === 'WARD' ? 'NRA_WARD' : 'NRA_DOMINION', free: 'NRA_WEAPON_APPLICATION' } });
  d.send({ kind: 'RECOVER' });
  if (job.supplyCost) d.send({ kind: 'REGIONAL_PROVISION' });
  const openingHp = heroResource(d.state).hp, weaponDepth = d.state.inventory.weapon.depth, level = d.state.progression.hero.level;
  d.move('APPROACH');
  if (job.requiresSurvey) {
    assert.ok(!projectNecromanceRegionalExpedition(d.state).moves.includes('HABITAT'));
    d.move('SURVEY'); d.send({ kind: 'REGIONAL_WORK' }); d.move('APPROACH');
  }
  d.move('HABITAT'); d.send({ kind: 'REGIONAL_WORK' });
  if (reload) d.reload();
  d.fight(strategy === 'ADAPTED' ? chooseAdapted : s => s.combat.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : {
    kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: s.combat.participants.find(p => p.role === 'ENEMY').id });
  const b = d.state.combat, victory = b.outcome === 'VICTORY';
  assert.equal(d.state.regional.encounterOutcome, b.outcome);
  assert.deepEqual(b.definition, job.encounter);
  const bodies = d.state.ownership.opportunities.slice(beforeOwnership);
  assert.equal(bodies.length, Number(victory && job.body !== null));
  if (bodies.length) {
    d.send({ kind: 'ACQUIRE', opportunityId: bodies[0].opportunityId, choice: 'ACQUIRE' });
    assert.equal(d.state.actors.undeadById[d.state.ownership.ownedIds.at(-1)].origin.speciesId, job.encounter.speciesId);
  }
  if (victory) { d.move('EXIT'); d.send({ kind: 'REGIONAL_RETURN' }); }
  assert.equal(d.state.expedition.location, 'SAFE');
  const reward = victory ? job.encounter.col : 0;
  assert.equal(d.state.inventory.wallet.col, originalCol - job.supplyCost + reward);
  const confirmedActions = d.state.events.outbox.filter(event => event.kind === 'ACTION_RESOLVED' && event.seq >= base.events.nextSeq);
  return { ...config, depth, region: pack.geography.regionId, packageDigest: pack.digest, objective: job.objective, rank: job.encounter.rank, hazard: job.hazard,
    level, weaponDepth, formation, core, reachedExit: d.state.regional.reachedExit, outcome: b.outcome, actions: b.actionCount, ctb: b.count,
    requiredSurvey: job.requiresSurvey, hpConsumed: openingHp - heroResource(d.state).hp, spSpent: b.control.metrics.spSpent, prevented: b.control.metrics.prevented,
    interrupts: b.control.metrics.interrupts, dispersed: b.control.metrics.dispersed, usedAbilityIds: [...new Set(confirmedActions.map(event => event.payload.abilityId))],
    acquired: bodies.length, cost: job.supplyCost, reward, commands: d.commands, terminalDigest: sha(canonicalJson(d.state)) };
}

const root = fileURLToPath(new URL('../', import.meta.url));
try {
  const args = process.argv.slice(2), step = process.env.NECROMANCE_VERIFICATION_STEP_OUTPUT;
  if (!(step && args.length === 0 || args.length === 2 && args[0] === '--output')) throw new Error('Use a fresh --output directory.');
  const directory = await claimOutput(root, step ? resolve(step, 'regional-artifacts') : args[1]);
  const binding = NecromanceExecutionRules.binding(NECROMANCE_REGIONAL_VERSION);
  const bases = {}, records = [], packages = [];
  for (const seed of seeds) {
    const base = recruit(seed);
    bases[seed] = { input: base.receipts.initial, commands: base.receipts.commands, digest: sha(canonicalJson(base)) };
    for (let depth = 2; depth <= 99; depth++) {
      const pack = generate(seed, depth);
      assert.equal(Rules.validate(pack).digest, pack.digest);
      packages.push({ seed, depth, digest: pack.digest, geography: pack.geography, encounter: pack.work.habitat.encounter });
    }
    for (const depth of depths) for (const config of cases) {
      const result = trial(base, depth, config);
      const repeat = trial(base, depth, config, seed === seeds[0]);
      assert.deepEqual(repeat, result);
      records.push({ seed, ...result });
    }
  }
  const regions = [...new Set(packages.map(record => record.geography.regionId))].map(region => {
    const local = records.filter(record => record.region === region);
    return { region, rows: local.length, surveyExits: local.filter(r => r.strategy === 'SURVEY' && r.reachedExit).length,
      standardWins: local.filter(r => r.strategy === 'ADAPTED' && r.profile === 'STANDARD' && r.reachedExit).length,
      outcomes: Object.fromEntries(cases.slice(1).map(c => {
        const set = local.filter(r => r.strategy === c.strategy && r.profile === c.profile);
        return [c.profile + '_' + c.strategy, { trials: set.length, wins: set.filter(r => r.reachedExit).length,
          hpConsumed: set.reduce((sum, r) => sum + r.hpConsumed, 0), actions: set.reduce((sum, r) => sum + r.actions, 0) }];
      })) };
  });
  const used = new Set(records.flatMap(r => r.usedAbilityIds ?? []));
  const checks = { everySurveyExit: records.filter(r => r.strategy === 'SURVEY').every(r => r.reachedExit && !r.cost && !r.reward),
    everyRegionOptionalVictory: regions.every(r => r.standardWins > 0),
    ecology: new Set(packages.map(p => p.encounter.speciesId)).size === 3,
    responses: ['NRA_DOMINION', 'NRA_WARD', 'NRA_BINDING', 'NRA_WEAPON_APPLICATION'].every(id => used.has(id)),
    variedJobs: records.some(r => r.objective === 'RESCUE' && r.reachedExit) && records.some(r => r.acquired === 1),
    routeDifferences: records.some(r => r.requiredSurvey) && records.some(r => r.requiredSurvey === false),
    difficultAlternatives: records.some(r => r.profile === 'UNDERPREPARED' && r.outcome === 'DEFEAT'),
    formationDifferences: new Set(records.filter(r => r.strategy === 'ADAPTED').map(r => r.formation.join('/'))).size >= 3,
  };
  const passed = Object.values(checks).every(Boolean), name = 'regional-audit.json.gz';
  const raw = canonicalJson({ binding, seeds, depths, cases, packages, records, bases }), compressed = gzipSync(raw);
  await writeFile(resolve(directory, name), compressed, { flag: 'wx' });
  const bytes = await readFile(resolve(directory, name));
  console.log(JSON.stringify({ passed, scope, binding, seeds, depths, cases, generated: packages.length, trials: records.length, errors: 0,
    resumedCases: depths.length * cases.length, checks, regions, usedAbilityIds: [...used].sort(),
    artifact: { path: name, sha256: sha(bytes), rawSha256: sha(raw), bytes: bytes.length },
    notExecuted: ['Connected chapter travel', 'Natural campaign progression and equipment acquisition', 'Regional browser UI and physical devices'] }));
  if (!passed) process.exitCode = 1;
} catch (error) {
  console.error(JSON.stringify({ passed: false, code: 'REGIONAL_AUDIT_FAILED', message: String(error), stack: error.stack }));
  process.exitCode = 1;
}
