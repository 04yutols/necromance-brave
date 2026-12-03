import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { verifyOpeningGrowthBudgets } from '@necromance/cardinal-engine';
import { openingBalanceWinRateInterval } from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js';
import { validateOpeningAuditSeeds } from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceFullAudit.js';

const [cohort, directory, soloScale] = process.argv.slice(2);
const resumeStage6b = cohort === 'stage6b' && soloScale === '--resume-fixed96';
const stage6 = ['stage6', 'stage6-solo'].includes(cohort);
const soloFinalD = ['stage5-solo', 'stage6-solo'].includes(cohort);
const stage5 = cohort === 'stage5' || soloFinalD || stage6;
const singleUndead = cohort === 'stage4' || stage5;
if (!['training', 'holdout', 'search', 'diagnose', 'stage3', 'stage4', 'stage5', 'stage5-solo', 'stage6', 'stage6-solo', 'stage6b'].includes(cohort) || !directory || process.argv.length !== (soloFinalD || resumeStage6b ? 5 : 4) ||
    (soloFinalD && !(Number(soloScale) >= 1 && Number(soloScale) <= 14))) {
  throw new Error('Usage: node scripts/audit-necromance-opening-growth.mjs training|holdout|search|diagnose|stage3|stage4|stage5|stage6 DIRECTORY or stage5-solo|stage6-solo DIRECTORY SCALE or stage6b DIRECTORY [--resume-fixed96]');
}
const { trainingSeeds, holdoutSeeds, additionalSeeds } = validateOpeningAuditSeeds(JSON.parse(readFileSync(
  new URL('../docs/design/necromance-reframe/opening-balance-audit-seeds.json', import.meta.url), 'utf8',
)));
if (cohort === 'stage6b') {
  await measureStage6b();
  process.exit(0);
}
if (['diagnose', 'stage3', 'stage4', 'stage5', 'stage5-solo', 'stage6', 'stage6-solo'].includes(cohort)) {
  await diagnose();
  process.exit(0);
}
if (cohort === 'search') {
  const { optimizeOpeningGrowthComparison } = await import('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceOptimizer.js');
  mkdirSync(directory, { recursive: true });
  const result = await optimizeOpeningGrowthComparison(trainingSeeds, holdoutSeeds, Math.min(availableParallelism(), 4), (stage, data) => {
    const path = join(directory, stage + '.json');
    if (stage.includes('/')) mkdirSync(join(directory, stage.split('/')[0]), { recursive: true });
    writeFileSync(path, JSON.stringify(data) + '\n', { flag: 'wx' });
    console.log(stage, data.score ?? null);
  });
  writeFileSync(join(directory, 'summary.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  process.exit(0);
}
const seeds = cohort === 'training' ? trainingSeeds : holdoutSeeds;
const budgets = verifyOpeningGrowthBudgets();
const bands = { A: [[.55, .65], [.75, .85]], B: [[.45, .55], [.65, .75]], C: [[.45, .55], [.65, .75]], D: [[.40, .50], [.60, .70]] };
mkdirSync(directory, { recursive: true });
const pending = [...seeds];
const evidenceBySeed = new Map();
await Promise.all(Array.from({ length: Math.min(availableParallelism(), 4, seeds.length) }, async () => {
  const worker = new Worker(new URL('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceFullAudit.js', import.meta.url));
  try {
    for (let seed = pending.shift(); seed !== undefined; seed = pending.shift()) {
      const result = await new Promise((resolve, reject) => {
        worker.once('message', result => { worker.off('error', reject); resolve(result); });
        worker.once('error', reject);
        worker.postMessage({ seed, growth: true });
      });
      writeFileSync(join(directory, seed + '.json'), JSON.stringify(result) + '\n', { flag: 'wx' });
      evidenceBySeed.set(seed, result);
      console.log(seed, JSON.stringify(result.routes.map(({ gear, failure }) => ({ gear, failure }))));
    }
  } finally {
    await worker.terminate();
  }
}));
const evidence = seeds.map(seed => evidenceBySeed.get(seed));
const trials = evidence.flatMap(row => row.trials);
const counts = (rows, key) => Object.fromEntries([...new Set(rows.map(key))]
  .map(value => [value, rows.filter(row => key(row) === value).length]));
const cells = Object.entries(bands).flatMap(([area, comparisons]) =>
  ['zero', 'budget-max'].flatMap((gear, gearIndex) => ['skill', 'spam', 'reactive'].map(policy => {
    const rows = trials.filter(row => row.area === area && row.gear === gear && row.policy === policy);
    const reached = rows.filter(row => row.outcome !== 'UNREACHED');
    const settled = reached.filter(row => ['VICTORY', 'DEFEAT', 'RETREAT'].includes(row.outcome));
    const wins = settled.filter(row => row.outcome === 'VICTORY').length;
    const winRate = settled.length ? wins / settled.length : null;
    const band = comparisons[gearIndex];
    return {
      area, gear, policy, requested: seeds.length, reached: reached.length, settled: settled.length, wins, winRate,
      interval: openingBalanceWinRateInterval(wins, settled.length), band,
      gap: winRate === null ? null : winRate - Math.min(band[1], Math.max(band[0], winRate)),
      owned: counts(reached, row => row.owned), deployed: counts(reached, row => row.deployed),
      directDamage: [0, 1, 2, 3].map(deployed => {
        const group = settled.filter(row => row.deployed === deployed);
        const totals = group.reduce(([hero, undead], row) =>
          [hero + row.metrics.heroDamageDealt, undead + row.metrics.undeadDamageDealt], [0, 0]);
        return { deployed, trials: group.length, hero: totals[0], undead: totals[1],
          undeadShare: totals[0] + totals[1] ? totals[1] / (totals[0] + totals[1]) : null };
      }),
      failures: counts(rows.filter(row => row.reason), row => row.reason),
      unmatchedControls: reached.filter(row => row.matchedControls === false).length,
      replayErrors: reached.filter(row => !row.startReplay || !row.endReplay).length,
    };
  })),
);
const summary = { cohort, seeds, budgets, cells, routes: evidence.flatMap(row => row.routes.map(route => ({
  seed: route.seed, gear: route.gear, entries: route.entries, purchases: route.purchases, failure: route.failure,
  rounds: route.rounds.map(({ area, round, hero, xp, walletBefore, walletAfter, owned, deployed }) =>
    ({ area, round, hero, xp, walletBefore, walletAfter, owned, deployed })),
}))) };
writeFileSync(join(directory, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
if (cells.some(cell => cell.replayErrors || cell.reached !== cell.settled) ||
    summary.routes.some(route => route.failure && !/^Error: Route battle ended with (DEFEAT|RETREAT) at /.test(route.failure.reason) &&
          !(route.failure.encounter && route.failure.reason.includes('RECONSTRUCTION_REQUIRED')))) {
  process.exitCode = 1;
}

async function diagnose() {
  const { OPENING_GROWTH_COMPARISON_VERSION: version } = await import('@necromance/cardinal-engine');
  const { summarizeOpeningGrowthComparison } = await import('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceOptimizer.js');
  const { openingBalanceDistribution: distribution } = await import('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js');
  const workers = Array.from({ length: Math.min(availableParallelism(), 4) }, () =>
    new Worker(new URL('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceFullAudit.js', import.meta.url)));
  const save = (name, data) => {
    const file = join(directory, name + '.json');
    const temporary = file + '.' + process.pid + '.tmp';
    writeFileSync(temporary, JSON.stringify(data) + '\n');
    renameSync(temporary, file);
  };
  for (const stage of singleUndead ? ['training', 'holdout', 'fixed96'] :
    cohort === 'stage3' ? ['holdout', 'fixed96'] : ['axis1', 'axis2', 'axis3']) mkdirSync(join(directory, stage), { recursive: true });
  save('seeds', { trainingSeeds, holdoutSeeds, additionalSeeds });
  const allCells = ['A/zero', ...['B', 'C', 'D'].flatMap(area => [area + '/zero', area + '/budget-max'])];
  const request = (stage, scale, coefficient, selectedCells) => ({
    name: stage + '/x' + scale + '-hp' + coefficient +
      (cohort === 'diagnose' ? '' : '-' + selectedCells.map(cell => cell.replace('/', '-')).join('_')),
    scale, coefficient, selectedCells,
    growth: { version, ...(scale !== 1 && { bossHpScaleBps: Math.round(scale * 10000) }),
      ...(coefficient !== 100 && { heroHpIncrementBps: coefficient * 100 }) },
    seeds: stage === 'fixed96' ? additionalSeeds :
      stage === 'axis3' || stage === 'holdout' ? holdoutSeeds : trainingSeeds,
  });
  const read = name => {
    try {
      return JSON.parse(readFileSync(join(directory, name + '.json'), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  };
  const simulate = (worker, seed, { growth, selectedCells, firstWolf }) => new Promise((resolve, reject) => {
    const onError = error => { worker.off('message', onMessage); reject(error); };
    const onMessage = value => {
      worker.off('error', onError);
      if (value.error) reject(new Error(value.error));
      else resolve(value.fragment);
    };
    worker.once('message', onMessage);
    worker.once('error', onError);
    worker.postMessage({ seed, firstWolf, growth: true, optimizer: true, diff: { growth, ...(stage6 && { shopEquipmentComparison: true }) }, selectedCells: selectedCells ?? allCells, ...(singleUndead && { singleUndead: true }), ...(soloFinalD && { soloFinalD: true }) });
  });
  const forSeeds = (seeds, visit) => Promise.all(workers.map(async (worker, index) => {
    for (let i = index; i < seeds.length; i += workers.length) await visit(worker, seeds[i], i);
  }));
  const run = async (stage, scale, coefficient = 100, selectedCells) => {
    const job = request(stage, scale, coefficient, selectedCells);
    const cached = read(job.name);
    if (cached) {
      if (cohort !== 'diagnose') verifyGrowthEvidence(cached, job.seeds, selectedCells);
      return cached;
    }
    const evidence = new Array(job.seeds.length);
    if (stage5) mkdirSync(join(directory, job.name + '-seeds'), { recursive: true });
    await forSeeds(job.seeds, async (worker, seed, index) => {
      const part = job.name + '-seeds/' + seed;
      evidence[index] = (stage5 && read(part)) || await simulate(worker, seed, job);
      if (stage5 && !read(part)) save(part, evidence[index]);
    });
    return summarize(job, evidence);
  };
  const summarize = ({ name, scale, coefficient, growth, selectedCells, seeds }, evidence) => {
    const summary = summarizeOpeningGrowthComparison(evidence);
    const trials = evidence.flatMap(row => row.trials);
    const cells = summary.cells.filter(cell => cell.band && (!selectedCells || selectedCells.includes(cell.area + '/' + cell.gear)))
      .map(cell => {
        const rows = trials.filter(row => row.area === cell.area && row.gear === cell.gear && row.policy === cell.policy && row.metrics);
        const telegraphs = rows.flatMap(row => row.instrumentation.telegraphs);
        const hpLoss = rows.map(row => row.instrumentation.heroHp.flatMap(hp => hp.changes)
          .filter(change => change.delta < 0 && ['directAttack', 'telegraph', 'status'].includes(change.source)));
        const damage = rows.map(row => row.metrics.heroDamage);
        const perTrial = rows.map((row, i) => ({
          outcome: row.outcome, heroMaxHp: row.metrics.heroMaxHp, heroStartHp: row.resources[0].hp,
          telegraphHpLoss: hpLoss[i].filter(change => change.source === 'telegraph').map(change => -change.delta),
        }));
        const band = soloFinalD ? [0, .1] : stage5 ? (cell.gear === 'zero' ? [.15, .25] :
          cell.area === 'D' ? null : [.65, .75]) : cell.band;
        const gap = band && cell.rate !== null ? cell.rate - Math.min(band[1], Math.max(band[0], cell.rate)) : null;
        return { ...cell, band, gap, winCtb: distribution(rows.filter(row => row.outcome === 'VICTORY').map(row => row.metrics.ctb)),
          telegraphs: telegraphs.length, landed: telegraphs.filter(intent => intent.reason === 'landed').length,
          addressed: rows.reduce((sum, row) => sum + row.instrumentation.addressed, 0),
          heroDamage: { ...distribution(damage), min: damage.length ? Math.min(...damage) : null,
            max: damage.length ? Math.max(...damage) : null, zero: damage.filter(value => value === 0).length },
          perTrial };
      });
    const record = { scale, coefficient, growth, ...(stage6 && { shopEquipmentComparison: true }), cells, failures: summary.failures, evidence,
      ...(singleUndead && { singleUndead: true,
        routes: { requested: evidence.length * 2,
          completed: evidence.flatMap(row => row.routes).filter(route => !route.failure).length,
          replayMatched: evidence.flatMap(row => row.routes).filter(route => route.endReplay).length } }) };
    save(name, record);
    if (cohort !== 'diagnose') verifyGrowthEvidence(record, seeds, selectedCells);
    console.log(name, cells.filter(cell => cell.policy === 'skill').map(cell => cell.wins + '/' + cell.n).join(' '));
    return record;
  };
  const compact = ({ evidence, ...record }) => record;
  const runFixed = async selection => {
    const jobs = Object.entries(selection).flatMap(([key, points]) => points.map(({ scale, coefficient }) =>
      ({ ...request('fixed96', scale, coefficient, stage5 ? growthStage5Cells(key) : key === 'C' ? ['C/zero', 'C/budget-max'] : [key]), key })));
    const fixed96 = Object.fromEntries(Object.keys(selection).map(key => [key, []]));
    const pending = [];
    for (const job of jobs) {
      const existing = read(job.name);
      if (existing) {
        verifyGrowthEvidence(existing, job.seeds, job.selectedCells);
        fixed96[job.key].push(compact(existing));
      } else {
        job.parts = job.name + '-seeds';
        mkdirSync(join(directory, job.parts), { recursive: true });
        pending.push(job);
      }
    }
    // Group branches by seed so the worker can reuse the same verified route.
    const remaining = new Map(pending.map(job => [job, additionalSeeds.length]));
    await forSeeds(additionalSeeds, async (worker, seed) => {
      for (const job of pending) {
        const part = job.parts + '/' + seed;
        if (!read(part)) save(part, await simulate(worker, seed, job));
        const left = remaining.get(job) - 1;
        remaining.set(job, left);
        if (!left) {
          const evidence = additionalSeeds.map(value => read(job.parts + '/' + value));
          fixed96[job.key].push(compact(summarize(job, evidence)));
          save('fixed96-summary', fixed96);
        }
      }
    });
    save('fixed96-summary', fixed96);
  };
  try {
    if (soloFinalD) {
      const result = await run('fixed96', Number(soloScale), 100, ['D/zero']);
      save('fixed96-summary', { D: [compact(result)] });
      return;
    }
    if (stage5) {
      const selection = await runStage5(run, runFixed, compact, save);
      if (stage6) {
        const d = read('fixed96-summary').D;
        if (d?.every(row => row.cells.every(cell => cell.n === 0))) {
          save('solo-status', { status: 'UNREACHED', scale: selection.D[0].scale, reason: 'No eligible D boss checkpoint' });
        }
        mkdirSync(join(directory, 'first-wolf'), { recursive: true });
        const seeds = [...trainingSeeds, ...holdoutSeeds];
        await forSeeds(seeds, async (worker, seed) => {
          const path = 'first-wolf/' + seed;
          if (!read(path)) save(path, await simulate(worker, seed, { growth: { version }, firstWolf: true }));
        });
        const evidence = seeds.map(seed => read('first-wolf/' + seed));
        if (evidence.some(row => row.trials.some(trial => !trial.startReplay || !trial.endReplay ||
            !['VICTORY', 'DEFEAT', 'RETREAT'].includes(trial.outcome)))) throw new Error('First wolf integrity failed');
        save('first-wolf-summary', Object.fromEntries(['spam', 'skill', 'reactive'].map(policy => {
          const trials = evidence.flatMap(row => row.trials.filter(trial => trial.policy === policy));
          const wins = trials.filter(row => row.outcome === 'VICTORY');
          const heroDamage = trials.map(row => row.metrics.heroDamage);
          const telegraphs = trials.flatMap(row => row.instrumentation.telegraphs);
          return [policy, { wins: wins.length, n: trials.length, interval: openingBalanceWinRateInterval(wins.length, trials.length),
            winCtb: distribution(wins.map(row => row.metrics.ctb)),
            telegraphs: telegraphs.length, landed: telegraphs.filter(intent => intent.reason === 'landed').length,
            addressed: trials.reduce((sum, row) => sum + row.instrumentation.addressed, 0),
            heroDamage: { ...distribution(heroDamage), min: Math.min(...heroDamage), max: Math.max(...heroDamage),
              zero: heroDamage.filter(value => value === 0).length } }];
        })));
      }
      return;
    }
    if (cohort === 'stage4') {
      await runStage4(allCells, run, runFixed, compact, save);
      return;
    }
    if (cohort === 'stage3') {
      await runStage3(run, runFixed, compact, save);
      return;
    }
    const sweep = [];
    for (const scale of [1, 1.5, 2, 2.5, 3, 4, 5]) {
      sweep.push(compact(await run('axis1', scale)));
      save('axis1', sweep);
      if (scale === 4 && sweep.at(-1).cells.every(cell => cell.policy !== 'skill' || cell.rate < 1)) break;
    }
    for (let scale = 6; scale <= 100 && sweep.at(-1).cells.some(cell => cell.policy === 'skill' && cell.rate === 1); scale = Math.ceil(scale * 1.5)) {
      sweep.push(compact(await run('axis1', scale)));
      save('axis1', sweep);
    }
    const baseline = sweep[0].cells.filter(cell => cell.policy === 'skill');
    const scaledByCell = baseline.map(cell => {
      const matches = sweep.map(row => row.cells.find(other => other.area === cell.area && other.gear === cell.gear && other.policy === 'skill'));
      const firstDrop = matches.findIndex((other, i) => other.n === trainingSeeds.length && i > 0 && other.rate < cell.rate);
      return { key: cell.area + '/' + cell.gear, firstDrop };
    });
    const extra = Math.ceil(sweep.at(-1).scale * 1.5);
    if (scaledByCell.some(cell => cell.firstDrop === sweep.length - 1) && extra <= 100) {
      sweep.push(compact(await run('axis1', extra)));
      save('axis1', sweep);
    }
    let aboveBand = baseline.filter(cell => sweep.every(row => {
      const observed = row.cells.find(other => other.area === cell.area && other.gear === cell.gear && other.policy === 'skill');
      return observed.n === trainingSeeds.length && !observed.replayErrors && observed.gap > 0;
    }));
    for (let scale = Math.ceil(sweep.at(-1).scale * 1.25); scale <= 100 && aboveBand.length; scale = Math.ceil(scale * 1.5)) {
      const selectedCells = aboveBand.map(cell => cell.area + '/' + cell.gear);
      const row = compact(await run('axis1', scale, 100, selectedCells));
      sweep.push(row);
      save('axis1', sweep);
      aboveBand = row.cells.filter(cell => cell.policy === 'skill' &&
        cell.n === trainingSeeds.length && !cell.replayErrors && cell.gap > 0);
    }
    const compressionCells = new Map([[1, allCells]]);
    for (const { key, firstDrop } of scaledByCell) {
      if (firstDrop < 0) continue;
      for (const { scale } of sweep.slice(firstDrop, firstDrop + 2)) {
        const keys = compressionCells.get(scale) ?? [];
        keys.push(key);
        compressionCells.set(scale, keys);
      }
    }
    const compressionScales = [...compressionCells].sort(([a], [b]) => a - b);
    const compression = [];
    for (const coefficient of [50, 25]) {
      for (const [scale, selectedCells] of compressionScales) {
        compression.push(compact(await run('axis2', scale, coefficient, selectedCells)));
        save('axis2', compression);
      }
    }
    const candidates = [...sweep, ...compression];
    const finalists = new Map();
    for (const { area, gear } of baseline) {
      const key = area + '/' + gear;
      const ranked = candidates.map(row => ({ row, cell: row.cells.find(cell => cell.area === area && cell.gear === gear && cell.policy === 'skill') }))
        .filter(({ cell }) => cell?.n === trainingSeeds.length && !cell.replayErrors)
        .sort((a, b) => Math.abs(a.cell.gap) - Math.abs(b.cell.gap) || b.row.coefficient - a.row.coefficient || a.row.scale - b.row.scale);
      if (!ranked.length) continue;
      const best = ranked[0].row;
      const neighbors = ranked.filter(({ row }) => row.coefficient === best.coefficient)
        .sort((a, b) => a.row.scale - b.row.scale);
      const index = neighbors.findIndex(({ row }) => row === best);
      const start = Math.max(0, Math.min(index - 1, neighbors.length - 3));
      let picksForCell = neighbors.slice(start, start + 3).map(({ row }) => row);
      const below = ranked[0].cell.gap === 0 ? -1 :
        neighbors.findIndex(({ cell }, i) => i > 0 && cell.gap < 0 && neighbors[i - 1].cell.gap > 0);
      if (below > 0) {
        const [lower, upper] = neighbors.slice(below - 1, below + 1).map(({ row }) => row);
        const midpoint = Math.round((lower.scale + upper.scale) * 5000) / 10000;
        picksForCell = [lower, { scale: midpoint, coefficient: best.coefficient }, upper];
      }
      for (const row of picksForCell) {
        const id = row.scale + '/' + row.coefficient;
        const picks = finalists.get(id) ?? [];
        picks.push(key);
        finalists.set(id, picks);
      }
    }
    const holdout = [];
    for (const [id, selectedCells] of finalists) {
      const [scale, coefficient] = id.split('/').map(Number);
      holdout.push(compact(await run('axis3', scale, coefficient, selectedCells)));
      save('axis3', holdout);
    }
  } finally {
    await Promise.all(workers.map(worker => worker.terminate()));
  }
}

function verifyGrowthEvidence(record, seeds, selectedCells) {
  if ((singleUndead && (!record.singleUndead || record.evidence.some(row =>
        row.routes.some(route => !route.endReplay || !route.battleDeployments?.length ||
          route.battleDeployments.some(battle => battle.undead.length > 1)) ||
        row.trials.some(trial => trial.deployed > 1)))) ||
      record.evidence.length !== seeds.length ||
      record.cells.length !== selectedCells.length * 3 ||
      record.evidence.some((row, index) => row.seed !== seeds[index] || row.routes.length !== 2)) {
    throw new Error('Growth evidence has unexpected seeds, routes, replays, or cells');
  }
}

async function runStage3(run, runFixed, compact, save) {
  const starts = {
    'A/zero': [[2], [3]],
    'B/zero': [[9]],
    'B/budget-max': [[7.5], [9]],
    'C/zero': [[12]],
    'C/budget-max': [[12], [9, 25], [9, 50]],
    'D/zero': [[10.5], [12]],
    'D/budget-max': [[9]],
  };
  const holdout = {};
  for (const [key, points] of Object.entries(starts)) {
    const rows = [];
    const measure = async (scale, coefficient = 100) => {
      rows.push(compact(await run('holdout', scale, coefficient, [key])));
    };
    for (const point of points) await measure(...point);
    const skill = row => row.cells.find(cell => cell.policy === 'skill');
    // Extend the HP-only series. Compression is compared at the requested points.
    while (rows.length < 4) {
      const hpOnly = rows.filter(row => row.coefficient === 100).sort((a, b) => a.scale - b.scale);
      if (hpOnly.some(row => skill(row).gap === 0)) break;
      const above = hpOnly.filter(row => skill(row).gap > 0).at(-1);
      const below = hpOnly.find(row => skill(row).gap < 0);
      const last = hpOnly.at(-1).scale;
      const next = below
        ? Math.round(((above?.scale ?? 1) + below.scale) * 5000) / 10000
        : last + (last < 4 ? 1 : 3);
      await measure(next);
    }
    holdout[key] = rows;
    save('holdout-summary', holdout);
  }
  const selection = Object.fromEntries(Object.entries(holdout).map(([key, rows]) => {
    const gap = row => row.cells.find(cell => cell.policy === 'skill').gap;
    const skillComplete = row => row.cells.some(cell => cell.policy === 'skill' && cell.n === holdoutSeeds.length && !cell.replayErrors);
    const ranked = [...rows].sort((a, b) =>
      Number(skillComplete(b)) - Number(skillComplete(a)) ||
      Math.round(Math.abs(gap(a) ?? 1) * 1e10) - Math.round(Math.abs(gap(b) ?? 1) * 1e10) ||
      a.scale - b.scale || b.coefficient - a.coefficient);
    const [best, next] = ranked;
    return [key, (next && gap(best) === 0 && gap(next) === 0 ? [best, next] : [best])
      .map(({ scale, coefficient }) => ({ scale, coefficient }))];
  }));
  save('fixed96-selection', selection);
  await runFixed(selection);
}

async function runStage4(allCells, run, runFixed, compact, save) {
  const skill = (row, key) => row.cells.find(cell => cell.policy === 'skill' && cell.area + '/' + cell.gear === key);
  const complete = (row, key, size) => skill(row, key).n === size && !skill(row, key).replayErrors;
  const rank = (rows, key, size) => [...rows].sort((a, b) =>
    Number(complete(b, key, size)) - Number(complete(a, key, size)) ||
    Math.abs(skill(a, key).gap ?? 1) - Math.abs(skill(b, key).gap ?? 1) || a.scale - b.scale);

  const training = [];
  const train = async scale => {
    training.push(compact(await run('training', scale, 100, allCells)));
    save('training-summary', training);
  };
  for (const scale of [1, 1.5, 2, 2.5, 3, 4, 5, 6]) await train(scale);
  for (const scale of [7, 8, 9]) {
    if (!allCells.some(key => training.every(row => skill(row, key).gap > 0))) break;
    await train(scale);
  }

  const holdout = {};
  const selection = {};
  for (const key of allCells.filter(key => key !== 'C/budget-max')) {
    const keys = key === 'C/zero' ? [key, 'C/budget-max'] : [key];
    const rows = [];
    const measure = async scale => {
      rows.push(compact(await run('holdout', scale, 100, keys)));
      for (const name of keys) holdout[name] = rows;
      save('holdout-summary', holdout);
    };
    // Carry a learning bracket into holdout when no learning point is in band.
    // C shares all four measurements, starting with one point per gear.
    for (const name of keys) {
      const best = rank(training, name, trainingSeeds.length)[0];
      const bracket = keys.length === 1 && skill(best, name).gap !== 0
        ? training.findIndex((upper, index) => index > 0 &&
          skill(training[index - 1], name).gap > 0 && skill(upper, name).gap < 0)
        : -1;
      const starts = bracket > 0 ? training.slice(bracket - 1, bracket + 1) : [best];
      for (const point of starts) {
        if (!rows.some(row => row.scale === point.scale)) await measure(point.scale);
      }
    }
    for (let pass = 0; rows.length < 4; pass++) {
      const open = keys.filter(name => !rows.some(row => skill(row, name).gap === 0 ||
        (row.scale === 1 && skill(row, name).gap < 0)));
      if (!open.length) break;
      const name = open[pass % open.length];
      const ordered = [...rows].sort((a, b) => a.scale - b.scale);
      const above = ordered.filter(row => skill(row, name).gap > 0).at(-1);
      const below = ordered.find(row => row.scale > (above?.scale ?? 0) && skill(row, name).gap < 0);
      const last = ordered.at(-1).scale;
      const next = below ? Math.round(((above?.scale ?? 1) + below.scale) * 5000) / 10000
        : last + (last < 4 ? 1 : 3);
      if (rows.some(row => row.scale === next)) {
        if (open.length === 1 || pass >= 3) break;
        continue;
      }
      await measure(next);
    }
    const picks = keys.flatMap(name => {
      const [best, next] = rank(rows, name, holdoutSeeds.length);
      return keys.length === 1 && next && skill(best, name).gap === 0 && skill(next, name).gap === 0
        ? [best.scale, next.scale] : [best.scale];
    });
    selection[keys.length === 2 ? 'C' : key] = [...new Set(picks)].map(scale => ({ scale, coefficient: 100 }));
  }
  save('fixed96-selection', selection);
  await runFixed(selection);
}

function growthStage5Cells(area) {
  return area === 'A' ? ['A/zero'] : [area + '/zero', area + '/budget-max'];
}

async function runStage5(run, runFixed, compact, save) {
  const starts = stage6 ? { A: [1.5, 1], B: [3.5, 1], C: [4.5, 1], D: [4, 1] } :
    { A: [2, 1.5], B: [6.5, 5], C: [7.5, 6], D: [6.5, 5] };
  const max = stage6 ? 8 : 14;
  const zero = row => row.cells.find(cell => cell.gear === 'zero' && cell.policy === 'skill');
  const rounded = value => Number(value.toFixed(4));
  const rank = rows => [...rows].sort((a, b) =>
    Number(zero(a).rate === null) - Number(zero(b).rate === null) ||
    Math.abs(zero(a).gap) - Math.abs(zero(b).gap) ||
    Math.abs(zero(a).rate - .2) - Math.abs(zero(b).rate - .2));
  const bracket = rows => {
    const sorted = [...rows].sort((a, b) => a.scale - b.scale);
    const upper = sorted.findIndex((row, index) => index > 0 && zero(row).gap < 0 && zero(sorted[index - 1]).gap > 0);
    return upper < 0 ? [] : sorted.slice(upper - 1, upper + 1);
  };
  const training = {};
  const holdout = {};
  const selection = {};
  for (const [area, [start, prior]] of Object.entries(starts)) {
    const rows = training[area] = [];
    let scale = start;
    for (let i = 0; i < 5; i++) {
      const row = compact(await run('training', scale, 100, growthStage5Cells(area)));
      rows.push(row);
      save('training-summary', training);
      if (zero(row).rate === null || !zero(row).gap || bracket(rows).length) break;
      const higher = zero(row).gap > 0;
      scale = higher ? Math.min(max, scale + 1) : rounded((prior + scale) / 2);
      if (rows.some(point => point.scale === scale)) break;
    }
  }
  for (const [area, rows] of Object.entries(training)) {
    const measured = holdout[area] = [];
    const bounds = bracket(rows);
    const best = rank(rows)[0];
    const queue = bounds.length ? bounds.map(row => row.scale) : [best.scale];
    for (let i = 0; i < 4; i++) {
      const scale = queue.shift();
      if (scale === undefined) break;
      measured.push(compact(await run('holdout', scale, 100, growthStage5Cells(area))));
      save('holdout-summary', holdout);
      if (zero(measured.at(-1)).rate === null) break;
      if (queue.length) continue;
      const nextBounds = bracket(measured);
      const nearest = rank(measured)[0];
      const above = zero(nearest).rate >= .2;
      const neighbor = measured
        .filter(row => above ? row.scale > nearest.scale && zero(row).rate < .2 :
          row.scale < nearest.scale && zero(row).rate > .2)
        .sort((a, b) => Math.abs(a.scale - nearest.scale) - Math.abs(b.scale - nearest.scale))[0];
      const edge = above ? Math.max(...measured.map(row => row.scale)) : Math.min(...measured.map(row => row.scale));
      const next = nextBounds.length ? (nextBounds[0].scale + nextBounds[1].scale) / 2 :
        neighbor ? (nearest.scale + neighbor.scale) / 2 :
          edge + (above ? .25 : -.25);
      const point = rounded(Math.min(max, Math.max(starts[area][1], next)));
      if (!measured.some(row => row.scale === point)) queue.push(point);
    }
    const ranked = rank(measured);
    const dualBand = ranked.find(row => !zero(row).gap && row.cells.some(cell =>
      cell.gear === 'budget-max' && cell.policy === 'skill' && cell.gap === 0));
    selection[area] = [...new Set([...(dualBand ? [dualBand] : []), ...ranked])]
      .slice(0, 2).map(({ scale, coefficient }) => ({ scale, coefficient }));
  }
  save('fixed96-selection', selection);
  await runFixed(selection);
  return selection;
}

async function measureStage6b() {
  const { OPENING_GROWTH_COMPARISON_VERSION: version } = await import('@necromance/cardinal-engine');
  const { openingBalanceDistribution: distribution } = await import('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js');
  const workers = Array.from({ length: Math.min(availableParallelism(), 4) }, () =>
    new Worker(new URL('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceFullAudit.js', import.meta.url)));
  const queues = workers.map(() => Promise.resolve());
  const simulate = (worker, index, work) => {
    const next = queues[index].then(() => new Promise((resolve, reject) => {
      const onError = error => { worker.off('message', onMessage); reject(error); };
      const onMessage = result => {
        worker.off('error', onError);
        if (result.error) reject(new Error(result.error));
        else resolve(result.fragment);
      };
      worker.once('error', onError);
      worker.once('message', onMessage);
      worker.postMessage(work);
    }));
    queues[index] = next.catch(() => {});
    return next;
  };
  const cohorts = { training: trainingSeeds, holdout: holdoutSeeds, fixed96: additionalSeeds, combined40: [...trainingSeeds, ...holdoutSeeds] };
  const wolf = 'NBO_ENCOUNTER_FIRST';
  const guardian = 'NBO_ENCOUNTER_GUARDIAN';
  const encounterScales = {};
  const scale = (hp, attack = hp) => ({ hpBps: Math.round(hp * 10000), attackBps: Math.round(attack * 10000) });
  const settled = row => ['VICTORY', 'DEFEAT', 'RETREAT'].includes(row.outcome);
  const bandFor = (area, gear, policy) => {
    if (area === 'wolf') return policy === 'reactive' ? null : [.95, 1];
    if (policy !== 'skill') return null;
    if (area === 'A') return [.85, .95];
    if (area === 'soloD') return [0, .1];
    if (gear === 'zero') return [.15, .25];
    return area === 'D' ? null : [.65, .75];
  };
  const write = (path, data) => {
    const temporary = path + '.tmp';
    writeFileSync(temporary, JSON.stringify(data) + '\n');
    renameSync(temporary, path);
  };
  const measure = async (name, stage, area, { overrides = {}, bossHp = 1 } = {}) => {
    const path = join(directory, stage, name);
    mkdirSync(path, { recursive: true });
    const seeds = cohorts[stage];
    const firstWolf = area === 'wolf';
    const stopAfterA = area === 'A' || area === 'road';
    const soloFinalD = area === 'soloD';
    const gears = firstWolf || stopAfterA || soloFinalD ? ['zero'] : ['zero', 'budget-max'];
    const selectedCells = firstWolf || area === 'road' ? [] : gears.map(gear => (soloFinalD ? 'D' : area) + '/' + gear);
    const diff = {
      growth: { version, ...(bossHp !== 1 && { bossHpScaleBps: Math.round(bossHp * 10000) }) },
      shopEquipmentComparison: true, encounterScales: { ...encounterScales, ...overrides },
    };
    const inputPath = join(path, 'input.json');
    const input = { seeds, area, diff, selectedCells, firstWolf, stopAfterA, soloFinalD };
    try {
      if (readFileSync(inputPath, 'utf8') !== JSON.stringify(input) + '\n') {
        throw new Error('Existing evidence has different inputs: ' + path);
      }
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      write(inputPath, input);
    }
    const evidence = new Array(seeds.length);
    await Promise.all(workers.map(async (worker, index) => {
      for (let i = index; i < seeds.length; i += workers.length) {
        const seed = seeds[i];
        const seedFile = join(path, seed + '.json');
        try {
          evidence[i] = JSON.parse(readFileSync(seedFile, 'utf8'));
          if (evidence[i].seed !== seed) throw new Error('Wrong seed in ' + seedFile);
          continue;
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
        const fragment = await simulate(worker, index, {
          seed, diff, growth: true, optimizer: true, selectedCells, firstWolf, singleUndead: true, stopAfterA, soloFinalD,
        });
        evidence[i] = fragment;
        write(seedFile, fragment);
      }
    }));
    const trials = evidence.flatMap(row => row.trials);
    const roadBattles = evidence.flatMap(row => (row.routes ?? []).flatMap(route => route.roadBattles ?? []));
    const routes = evidence.flatMap(row => (row.routes ?? []).filter(route => !soloFinalD || route.gear === 'zero')
      .map(route => ({ seed: row.seed, gear: route.gear, failure: route.failure, completedA: route.rounds.some(round =>
        round.area === 'A' && round.round === 5 && !(route.failure?.area === 'A')), replay: route.endReplay })));
    const groups = area === 'road' ? [...new Set(roadBattles.map(row => row.id))].map(id => ({
      id, gear: 'zero', policy: 'reactive', rows: roadBattles.filter(row => row.id === id),
    })) : gears.flatMap(gear => ['spam', 'skill', 'reactive'].map(policy => ({
      gear, policy, rows: trials.filter(row => (firstWolf || row.gear === gear) && row.policy === policy),
    })));
    const cells = groups.map(({ id, gear, policy, rows }) => {
      const decisions = rows.filter(settled);
      const victories = decisions.filter(row => row.outcome === 'VICTORY');
      const n = decisions.length;
      const wins = victories.length;
      const rate = n ? wins / n : null;
      const band = bandFor(area, gear, policy);
      const telegraphs = decisions.flatMap(row => row.instrumentation.telegraphs);
      const damage = decisions.map(row => row.metrics.heroDamage);
      const single = decisions.filter(row => row.deployed === 1);
      const undead = single.reduce((sum, row) => sum + row.metrics.undeadDamageDealt, 0);
      const hero = single.reduce((sum, row) => sum + row.metrics.heroDamageDealt, 0);
      return { id, gear, policy, requested: id ? rows.length : seeds.length, reached: rows.filter(row => row.outcome !== 'UNREACHED').length,
        wins, n, rate, interval: openingBalanceWinRateInterval(wins, n), band,
        gap: band && rate !== null ? rate - Math.min(band[1], Math.max(band[0], rate)) : null,
        winCtb: distribution(victories.map(row => row.metrics.ctb)),
        telegraphs: telegraphs.length, landed: telegraphs.filter(intent => intent.reason === 'landed').length,
        addressed: decisions.reduce((sum, row) => sum + row.instrumentation.addressed, 0),
        heroDamage: { ...distribution(damage), min: n ? Math.min(...damage) : null,
          max: n ? Math.max(...damage) : null, zero: damage.filter(value => value === 0).length },
        directDamage: { n: single.length, undead, hero, share: undead + hero ? undead / (undead + hero) : null },
        replayMatched: id ? null : decisions.filter(row => row.startReplay && row.endReplay).length };
    });
    const result = { area, stage, name, diff, cells, routes };
    write(join(path, 'summary.json'), result);
    if (cells.some(cell => (cell.replayMatched !== null && cell.replayMatched !== cell.n) || cell.n !== cell.reached) ||
        routes.some(route => !route.replay || route.failure && !/^Error: Route battle ended with (DEFEAT|RETREAT) at /.test(route.failure.reason) &&
          !(route.failure.encounter && route.failure.reason.includes('RECONSTRUCTION_REQUIRED')))) {
      throw new Error('Candidate replay or execution mismatch: ' + path);
    }
    console.log(stage, name, cells.map(cell => cell.wins + '/' + cell.n).join(' '),
      JSON.stringify([...new Set(routes.flatMap(route => route.failure?.reason ?? []))]));
    return result;
  };
  const boss = (area, point, stage) => measure(area + '-' + point, stage, area, { bossHp: point });
  const measureFixed = async selections => {
    await Promise.all([
      ...selections.map(async ({ area, point }) => {
        const fixed = await boss(area, point, 'fixed96');
        write(join(directory, area + '-selection.json'), { point, fixed });
      }),
      boss('soloD', selections.find(row => row.area === 'D').point, 'fixed96'),
    ]);
  };
  try {
    if (resumeStage6b) {
      const introduction = JSON.parse(readFileSync(join(directory, 'introduction.json'), 'utf8'));
      if (!introduction.passed) throw new Error('Introduction must pass before fixed96');
      Object.assign(encounterScales, introduction.encounterScales);
      const selections = JSON.parse(readFileSync(join(directory, 'phase2-shortlist.json'), 'utf8'));
      if (selections.map(row => row.area).join(',') === 'B,C') {
        const input = JSON.parse(readFileSync(join(directory, 'fixed96', 'D-2.05', 'input.json'), 'utf8'));
        if (input.area !== 'D' || input.diff.growth.bossHpScaleBps !== 20500) {
          throw new Error('Unexpected saved D fixed96 candidate');
        }
        selections.push({ area: 'D', point: 2.05 });
      }
      if (selections.map(row => row.area).join(',') !== 'B,C,D') throw new Error('Expected B, C and D candidates');
      await measureFixed(selections);
      return;
    }
    const measureWolf = (value, stage) => measure('wolf-' + value, stage, 'wolf', { overrides: { [wolf]: scale(value) } });
    const wolfPass = row => row.cells.filter(cell => cell.band).every(cell => cell.n === cell.requested && cell.gap === 0);
    let chosenWolf;
    for (const value of [1, .8, .6, .5, .4, .3, .2, .1]) {
      if (wolfPass(await measureWolf(value, 'combined40'))) {
        chosenWolf = value;
        break;
      }
    }
    if (chosenWolf === undefined || !wolfPass(await measureWolf(chosenWolf, 'fixed96'))) return;
    encounterScales[wolf] = scale(chosenWolf);
    const weakenRoad = failures => {
      for (const id of new Set(failures.map(route => route.failure?.encounter))) {
        if (!id || id === wolf || id === guardian) throw new Error('Unexpected road failure');
        const previous = encounterScales[id]?.hpBps ?? 10000;
        const next = { 10000: .7, 7000: .5, 5000: .35, 3500: .2, 2000: .1 }[previous];
        if (!next) return false;
        encounterScales[id] = scale(next);
      }
      return true;
    };
    const roadLosses = row => row.routes.filter(route => !route.completedA && route.failure?.encounter !== guardian);
    const routeCohort = 'combined40';
    for (let attempt = 0; attempt < 20; attempt++) {
      const row = await measure('road-' + attempt, routeCohort, 'road');
      const losses = roadLosses(row);
      if (!losses.length) break;
      if (!weakenRoad(losses) || attempt === 19) return;
    }
    const skill = (row, gear = 'zero') => row.cells.find(cell => cell.gear === gear && cell.policy === 'skill');
    const spam = (row, gear = 'zero') => row.cells.find(cell => cell.gear === gear && cell.policy === 'spam');
    const guard = (hp, attack, stage, revision) => measure('guardian-' + hp + '-' + attack +
      (revision ? '-road' + revision : ''), stage, 'A', {
      overrides: { [guardian]: scale(hp, attack) },
    });
    const guardRank = row => {
      const cell = skill(row);
      return cell.n !== cell.requested ? 10 : Math.abs(cell.rate - .9) +
        Math.max(0, spam(row).wins - cell.wins) / cell.n;
    };
    const passesGuard = row => row.routes.every(route => route.completedA) &&
      skill(row).n === skill(row).requested && skill(row).gap === 0 && spam(row).wins <= skill(row).wins;
    const measureGuardian = async revision => {
      const guardCandidates = [];
      for (const attack of [1, .8, .6, .4]) {
        let low = .05;
        let high = 2;
        let hp = 1;
        for (let i = 0; i < 8; i++) {
          const row = await guard(hp, attack, 'training', revision);
          guardCandidates.push({ hp, attack, row });
          if (skill(row).rate === null) break;
          if (!skill(row).gap && spam(row).wins <= skill(row).wins) break;
          if (skill(row).rate > .9) low = hp;
          else high = hp;
          const next = Number(((low + high) / 2).toFixed(4));
          if (next === hp) break;
          hp = next;
        }
        if (guardCandidates.some(point => guardRank(point.row) <= .05)) break;
      }
      const shortlist = guardCandidates.sort((a, b) => guardRank(a.row) - guardRank(b.row)).slice(0, 4);
      if (!shortlist.length) return;
      for (const point of shortlist) point.row = await guard(point.hp, point.attack, 'holdout', revision);
      let best = shortlist.sort((a, b) => guardRank(a.row) - guardRank(b.row))[0];
      let confirmed = await guard(best.hp, best.attack, 'fixed96', revision);
      if (!passesGuard(confirmed) && !roadLosses(confirmed).length) {
        // Fixed96 is reused for any confirmation after the initial candidate misses.
        const direction = skill(confirmed).rate > .95 || spam(confirmed).wins > skill(confirmed).wins ? 1 : -1;
        for (const offset of [.05, .1, .2, .3]) {
          const hp = Number((best.hp + direction * offset).toFixed(4));
          if (hp <= 0) break;
          const learning = await guard(hp, best.attack, 'training', revision);
          if (roadLosses(learning).length || skill(learning).n !== trainingSeeds.length) break;
          const holdout = await guard(hp, best.attack, 'holdout', revision);
          if (!passesGuard(holdout)) continue;
          confirmed = await guard(hp, best.attack, 'fixed96', revision);
          if (passesGuard(confirmed)) {
            best = { hp, attack: best.attack, row: holdout };
            break;
          }
        }
      }
      return { best, confirmed };
    };
    let passed = false;
    for (let revision = 0; revision <= 5; revision++) {
      if (revision) {
        const road = await measure('road-confirm-' + revision, routeCohort, 'road');
        const losses = roadLosses(road);
        if (losses.length) {
          if (!weakenRoad(losses)) return;
          continue;
        }
      }
      const result = await measureGuardian(revision);
      if (!result) return;
      const { best, confirmed } = result;
      passed = passesGuard(confirmed);
      if (passed) encounterScales[guardian] = scale(best.hp, best.attack);
      write(join(directory, 'introduction.json'), { encounterScales, wolf: chosenWolf, guardian: confirmed, passed });
      if (passed) break;
      const losses = roadLosses(confirmed);
      if (!losses.length || !weakenRoad(losses)) return;
    }
    if (!passed) return;

    const selections = [];
    for (const [area, initial] of Object.entries({ B: 3.5, C: 4.5, D: 4 })) {
      const rank = row => row.cells.filter(cell => cell.band)
        .reduce((sum, cell) => sum + (cell.requested - cell.n) / cell.requested +
          (cell.n ? Math.abs(cell.gap) + Math.max(0, spam(row, cell.gear).wins - cell.wins) / cell.n : 0), 0);
      const tuningCell = row => skill(row).n ? skill(row) : skill(row, 'budget-max');
      const midpoint = cell => cell.band && (cell.band[0] + cell.band[1]) / 2;
      const points = [];
      let point = initial;
      let low = .1;
      let high = 8;
      for (let i = 0; i < 7; i++) {
        const row = await boss(area, point, 'training');
        points.push({ point, row });
        const cell = tuningCell(row);
        if (!cell.n || !cell.band || rank(row) === 0) break;
        if (cell.rate > midpoint(cell)) low = point;
        else high = point;
        const next = Number(((low + high) / 2).toFixed(4));
        if (next === point) break;
        point = next;
      }
      const isPaired = area !== 'D';
      const budget = row => skill(row, 'budget-max');
      if (isPaired && points.every(entry => budget(entry.row).gap > 0)) {
        let lower = Math.max(...points.map(entry => entry.point));
        let upper = 8;
        let extra = Math.min(upper, lower + 1);
        for (let i = 0; i < 4 && !points.some(entry => entry.point === extra); i++) {
          const row = await boss(area, extra, 'training');
          points.push({ point: extra, row });
          const cell = budget(row);
          if (!cell.n || cell.gap === 0) break;
          if (cell.gap > 0) lower = extra;
          else upper = extra;
          extra = Number(Math.min(lower + 1, (lower + upper) / 2).toFixed(4));
        }
      }
      const rankedTraining = [...points].sort((a, b) => rank(a.row) - rank(b.row));
      const test = rankedTraining.slice(0, 2);
      if (isPaired) {
        for (const gear of ['zero', 'budget-max']) {
          const nearestBand = [...rankedTraining].sort((a, b) =>
            Math.abs(skill(a.row, gear).gap ?? 1) - Math.abs(skill(b.row, gear).gap ?? 1))[0];
          if (!test.includes(nearestBand)) test.push(nearestBand);
        }
      }
      for (const entry of test) entry.row = await boss(area, entry.point, 'holdout');
      for (let i = 0; i < (isPaired ? 2 : 4); i++) {
        const ranked = [...test].sort((a, b) => rank(a.row) - rank(b.row));
        const best = ranked[0];
        const cell = tuningCell(best.row);
        if (!cell.n || !cell.band || rank(best.row) === 0) break;
        const above = cell.rate > midpoint(cell);
        const otherSide = ranked.find(entry => {
          const other = skill(entry.row, cell.gear);
          return other.n && (other.rate > midpoint(other)) !== above;
        });
        const measured = test.map(entry => entry.point);
        const edge = above ? Math.max(...measured) : Math.min(...measured);
        const next = Number((otherSide ? (best.point + otherSide.point) / 2 :
          Math.min(8, Math.max(.1, edge + (above ? .25 : -.25)))).toFixed(4));
        if (measured.includes(next)) break;
        test.push({ point: next, row: await boss(area, next, 'holdout') });
      }
      const nearest = test.sort((a, b) => rank(a.row) - rank(b.row))[0];
      selections.push({ area, point: nearest.point });
      write(join(directory, 'phase2-shortlist.json'), selections);
    }
    await measureFixed(selections);
  } finally {
    await Promise.all(workers.map(worker => worker.terminate()));
  }
}
