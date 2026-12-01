import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { performance } from 'node:perf_hooks';
import { MASTER_PROVENANCE } from '@necromance/cardinal-engine';
import { OpeningBalanceCandidate } from '@necromance/core-runtime';
import { sha } from './lib/necromance-provenance.mjs';
import { openingBattleMatrix, openingCompatibility } from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceMatrix.js';
import { summarizeOpeningMatrix, validateOpeningAuditSeeds } from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceFullAudit.js';

const configPath = 'docs/design/necromance-reframe/opening-balance-audit-seeds.json';
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const records = file => readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
const write = (file, data) => {
  writeFileSync(file + '.tmp', JSON.stringify(data, null, 2) + '\n');
  renameSync(file + '.tmp', file);
};
const writeRecords = (file, data) => {
  writeFileSync(file + '.tmp', data.map(row => JSON.stringify(row)).join('\n') + '\n');
  renameSync(file + '.tmp', file);
};
const module = new URL('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceFullAudit.js', import.meta.url);
const sourcePaths = [
  configPath, 'scripts/audit-necromance-opening-balance.mjs', 'scripts/audit-necromance-opening-matrix.mjs',
  ...['Auditor', 'FullAudit', 'Matrix', 'Policies', 'Routes'].map(part =>
    'packages/cardinal-mcp/src/simulator/NecromanceOpeningBalance' + part + '.ts'),
];
const mvpPath = 'dist/necromance-verification/opening-balance-mvp-review-verified';

function compareMvp(fragments) {
  if (!existsSync(join(mvpPath, 'trials.jsonl')) || !existsSync(join(mvpPath, 'replays.jsonl'))) return { status: 'INSUFFICIENT', path: mvpPath };
  const cellNames = {
    'A/current-ui': 'NBO_ENCOUNTER_GUARDIAN/current-ui',
    'B/zero': 'NBO_ENCOUNTER_SLUICE_BOSS/zero',
    'B/standard': 'NBO_ENCOUNTER_SLUICE_BOSS/standard',
    'D/zero': 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS/zero',
    'D/standard': 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS/standard',
  };
  const id = (row, cell = row.cell) => [row.seed, cell, row.policy].join('/');
  const trialById = new Map(fragments.flatMap(f => f.trials.map(row => [id(row), row])));
  const replayById = new Map(fragments.flatMap(f => f.replays.map(row => [id(row), row])));
  function compare(name, map, keys) {
    const baseline = records(join(mvpPath, name + '.jsonl'));
    const mismatches = baseline.flatMap(row => {
      const actual = map.get(id(row, cellNames[row.cell]));
      const fields = keys.filter(key => JSON.stringify(row[key]) !== JSON.stringify(actual?.[key]));
      return fields.length ? [{ id: id(row), fields }] : [];
    });
    return { count: baseline.length, mismatches };
  }
  const trials = compare('trials', trialById, ['outcome', 'startDigest', 'endDigest', 'metrics', 'undead', 'gearReady']);
  const replays = compare('replays', replayById, ['input', 'route', 'branch', 'startDigest', 'endDigest']);
  return { status: trials.count === 120 && replays.count === 8 && !trials.mismatches.length && !replays.mismatches.length ? 'PASS' : 'FAIL',
    path: mvpPath, trials, replays };
}

function askWorker(worker, work) {
  return new Promise((fulfill, reject) => {
    const clean = () => {
      worker.off('message', reply);
      worker.off('error', fail);
      worker.off('exit', exit);
    };
    const reply = data => { clean(); fulfill(data); };
    const fail = error => { clean(); reject(error); };
    const exit = code => fail(new Error('Opening audit worker exited: ' + code));
    worker.once('message', reply);
    worker.once('error', fail);
    worker.once('exit', exit);
    worker.postMessage(work);
  });
}

export async function runOpeningMatrix(directory, args, build) {
  const { values } = (await import('node:util')).parseArgs({
    args, options: { workers: { type: 'string' }, candidate: { type: 'string' }, resume: { type: 'boolean' }, extended: { type: 'boolean' } },
  });
  const count = Number(values.workers ?? Math.min(4, availableParallelism()));
  if (!Number.isInteger(count) || count < 1 || count > 4) throw new Error('Expected 1–4 workers');
  const seeds = validateOpeningAuditSeeds(read(configPath));
  const candidate = values.candidate ? new OpeningBalanceCandidate(read(values.candidate)) : undefined;
  directory = resolve(directory);
  const shards = join(directory, 'seeds');
  const manifestPath = join(directory, 'manifest.json');
  const manifest = {
    schemaVersion: '1.0.0', auditVersion: 'NB-OPENING-BALANCE-STEP3-1.1.0', build,
    masterDataDigest: MASTER_PROVENANCE.masterDataDigest,
    sourceSha256: Object.fromEntries(sourcePaths.map(file => [file, sha(readFileSync(file))])),
    contract: { seeds, matrix: openingBattleMatrix, compatibility: openingCompatibility, candidate: candidate ?? null,
      damageScope: 'Matrix direct hits; segment per-command HP loss including status effects',
      baselineEquipment: 'COMMON +0; standard B/C weapon +1 body +1; D weapon +2 body +1',
      baselineRoute: 'A barracks/revisit; B slime/recovery; C recovery; D two sorties via front and back' },
  };
  if (values.resume) {
    if (JSON.stringify(read(manifestPath)) !== JSON.stringify(manifest)) throw new Error('Resume manifest differs from current inputs');
  } else {
    mkdirSync(directory);
    mkdirSync(shards);
    write(manifestPath, manifest);
  }
  const workers = Array.from({ length: count }, () => new Worker(module));
  const started = performance.now();
  let outputMs = 0;
  const output = (path, data) => {
    const before = performance.now();
    write(path, data);
    outputMs += performance.now() - before;
  };
  async function evaluate(label, cohort) {
    const wall = performance.now();
    const fragments = new Map();
    let index = 0;
    const shard = seed => join(shards, seed + '.json');
    for (const seed of cohort) if (existsSync(shard(seed))) {
      const fragment = read(shard(seed));
      if (fragment.seed !== seed) throw new Error('Unexpected seed in ' + shard(seed));
      fragments.set(seed, fragment);
    }
    const pending = cohort.filter(seed => !fragments.has(seed));
    const ordered = () => cohort.flatMap(seed => fragments.has(seed) ? [fragments.get(seed)] : []);
    const progress = () => output(join(directory, label + '-partial.json'), {
      label, plannedSeeds: cohort, completedSeeds: ordered().map(f => f.seed), elapsedMs: performance.now() - wall,
      ...summarizeOpeningMatrix(ordered(), cohort.length),
    });
    progress();
    await Promise.all(workers.map(async worker => {
      while (index < pending.length) {
        const seed = pending[index++];
        const fragment = await askWorker(worker, { seed, diff: candidate?.diff });
        if (fragment.seed !== seed) throw new Error('Worker returned unexpected seed');
        output(shard(seed), fragment);
        fragments.set(seed, fragment);
        progress();
        console.log(label, fragments.size + '/' + cohort.length, 'seed=' + seed, 'workerMs=' + Math.round(fragment.elapsedMs));
      }
    }));
    const data = ordered();
    const responseCounts = { telegraphs: 0, responseOpportunities: 0, blockedTurns: 0, responded: 0, addressed: 0 };
    for (const { trials } of data) for (const { instrumentation } of trials) {
      if (!instrumentation) continue;
      responseCounts.telegraphs += instrumentation.telegraphs.length;
      for (const key of ['responseOpportunities', 'blockedTurns', 'responded', 'addressed']) {
        responseCounts[key] += instrumentation[key];
      }
    }
    const { telegraphs, responseOpportunities, responded, addressed } = responseCounts;
    const summary = {
      instrumentation: {
        ...responseCounts,
        responseRate: responseOpportunities ? responded / responseOpportunities : null,
        addressedRate: telegraphs ? addressed / telegraphs : null,
        definitions: {
          responseOpportunities: 'Protagonist turns with active intent and WAITING_INPUT',
          blockedTurns: 'Protagonist turns with active intent and no available input, excluded from response opportunities',
          responded: 'Input turns selecting an ability and target in legalOperations, regardless of canAddressIntent',
          addressed: 'Distinct intents interrupted or removed by preparer death caused by the selected protagonist action event',
          responseRate: 'responded / responseOpportunities',
          addressedRate: 'Phase B numerator addressed / all observed telegraphs',
        },
      },
      label, seeds: cohort, elapsedMs: performance.now() - wall, reusedSeeds: cohort.length - pending.length,
      ...summarizeOpeningMatrix(data, cohort.length),
      timings: Object.fromEntries(Object.keys(data[0].timings).map(key => [key, data.reduce((n, f) => n + f.timings[key], 0)])),
      ...(label === 'training' && !candidate && { mvpReproduction: compareMvp(data) }),
    };
    const filesStarted = performance.now();
    for (const [name, field] of [['trials', 'trials'], ['replays', 'replays'], ['segments', 'segments'], ['xp', 'entries']]) {
      writeRecords(join(directory, label + '-' + name + '.jsonl'), data.flatMap(f => f[field]));
    }
    outputMs += performance.now() - filesStarted;
    output(join(directory, label + '-summary.json'), summary);
    return summary;
  }
  try {
    const training = await evaluate('training', seeds.trainingSeeds);
    const holdout = await evaluate('holdout', seeds.holdoutSeeds);
    const extended = values.extended && holdout.retest.length
      ? await evaluate('extended', [...seeds.holdoutSeeds, ...seeds.additionalSeeds]) : null;
    const cohorts = [training, holdout, ...(extended ? [extended] : [])];
    const passed = cohorts.every(group => group.passed) && (!training.mvpReproduction || training.mvpReproduction.status === 'PASS');
    output(join(directory, 'summary.json'), {
      ...manifest, requested: cohorts.reduce((sum, group) => sum + group.requested, 0),
      completed: cohorts.reduce((sum, group) => sum + group.completed, 0),
      unreached: cohorts.reduce((sum, group) => sum + group.unreached, 0), elapsedMs: performance.now() - started,
      diagnostics: { workers: count, outputMs }, cohorts, passed,
    });
    console.log(directory);
    if (cohorts.some(group => group.checks.find(check => check.id === 'integrity').status !== 'PASS') ||
        (training.mvpReproduction && training.mvpReproduction.status !== 'PASS')) process.exitCode = 1;
  } finally {
    await Promise.all(workers.map(worker => worker.terminate()));
  }
}
