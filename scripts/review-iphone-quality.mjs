import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {assertLoadTiming} from './lib/review-load-timing.mjs';

// Audit submitted records without changing the original measurement files.
const root = new URL(process.argv[2] ? `../${process.argv[2].replace(/\/$/, '')}/` : '../docs/design/device-quality/iphone-first/', import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, root), 'utf8'));
const manifest = await read('INPUTS.json');
const summarize = samples => {
  const values = samples.map(s => s.interval).sort((a, b) => a - b);
  const count = values.length;
  return {count, meanMs: count ? values.reduce((a, b) => a + b, 0) / count : null,
    p50Ms: count ? values[Math.ceil(count * .5) - 1] : null,
    p95Ms: count ? values[Math.ceil(count * .95) - 1] : null,
    maxMs: count ? values.at(-1) : null, over50: values.filter(v => v > 50).length};
};
const rows = [];
for (const input of manifest.records) {
  const bytes = await readFile(new URL(input.file, root));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), input.sha256);
  const data = JSON.parse(bytes);
  assert.equal(data.version, 'battle-device-report-1');
  assert.equal(data.scope, 'ISOLATED_BATTLE_REPLAY');
  assert.equal(data.device.kind, 'IPHONE_SAFARI');
  assert.equal(data.status, 'COMPLETE');
  if (manifest.requireLoadTiming) assertLoadTiming(data);
  assert.equal(data.code.commit, manifest.sourceCommit);
  assert.equal(data.code.dirty, false);
  if (data.sceneCode) assert.deepEqual(data.sceneCode, data.code);
  if (manifest.requireMatchedBuilds) {
    assert.equal(data.expectedCommit, manifest.expectedSourceCommit);
    assert.deepEqual(data.sceneCode, data.code);
    assert.equal(data.config.profile, !!manifest.diagnostic);
  }
  assert.equal(data.config.speed, manifest.speed ?? 'NORMAL');
  assert(['NORMAL', 'FAST', 'SKIP'].includes(data.config.speed));
  const skipped = data.config.speed === 'SKIP';
  if (skipped) {
    assert.equal(data.study.actorPresentationPlan, null);
    assert.equal(data.study.clocks, null);
  }
  const repeat = manifest.repeat ?? 1;
  assert(Number.isSafeInteger(repeat) && repeat >= 1 && repeat <= 60);
  assert.equal(data.config.repeat, repeat);
  assert.equal(data.trials.length, repeat);
  for (const [position, trial] of data.trials.entries()) {
    assert.equal(trial.index, position + 1);
    assert.equal(trial.status, 'COMPLETE');
    assert.equal(trial.truncated, false);
    assert.equal(trial.outcomeMatches, true);
    assert.equal(trial.cleanup, true);
    if (manifest.requireMatchedBuilds) {
      if (!manifest.diagnostic) assert.equal(trial.renderProfile, null);
      assert(Number.isFinite(trial.samplerMs) && trial.samplerMs >= 0);
    }
    if (skipped) {
      assert.deepEqual(trial.samples, []);
      assert.equal(trial.requestToFirstSampleMs, null);
    } else assert(trial.samples.length > 0);
    for (const [i, sample] of trial.samples.entries()) {
      assert(Number.isFinite(sample.at) && Number.isFinite(sample.interval) && sample.interval > 0);
      if (i) assert(sample.at > trial.samples[i - 1].at);
      if (manifest.requireMatchedBuilds) {
        assert(Number.isInteger(sample.index) && sample.index >= 0 && typeof sample.actorId === 'string' && sample.actorId.length > 0 && Number.isFinite(sample.time) && sample.time >= 0);
        if (i) assert(Math.abs(sample.at - trial.samples[i - 1].at - sample.interval) < 1e-6);
      }
    }
    const metrics = summarize(trial.samples);
    assert.deepEqual(metrics, trial.metrics);
    const {batch, snapshot} = data.study;
    assert.equal(snapshot.enemy.hp, batch.after.enemy.hp);
    assert.equal(snapshot.count, batch.after.count);
    for (const actor of batch.after.party) {
      const saved = snapshot.party.find(a => a.id === actor.id);
      assert(saved);
      assert.equal(saved.hp, actor.hp);
      assert.equal(saved.sp, actor.sp);
    }
    const phaseRows = [...new Set(trial.samples.map(s => s.phase))].map(phase => ({phase,
      ...summarize(trial.samples.filter(s => s.phase === phase))}));
    const actions = [...new Set(trial.samples.filter(s => Number.isInteger(s.index) && s.actorId).map(s => JSON.stringify([s.index, s.actorId])))].map(key => {
      const [index, actorId] = JSON.parse(key), samples = trial.samples.filter(s => s.index === index && s.actorId === actorId);
      return {index, actorId, role: batch.before.party.find(a => a.id === actorId)?.role ?? (batch.before.enemy.id === actorId ? 'ENEMY' : 'UNKNOWN'), ...summarize(samples)};
    });
    let renderProfile = null;
    if (manifest.diagnostic) {
      const p = trial.renderProfile;
      assert.equal(p.version, 'battle-render-profile-1');assert.equal(p.scope, 'DIAGNOSTIC_CPU');assert.equal(p.truncated, false);assert.equal(p.nestedSpans, true);
      assert(p.samples.length > 0 && p.samples.length <= 6000);
      for (const s of p.samples) {
        assert(Number.isInteger(s.index) && s.index >= 0 && typeof s.actorId === 'string' && s.actorId.length > 0);
        for (const n of [s.time, s.totalMs, s.bookkeepingMs, ...Object.values(s.work)]) assert(Number.isFinite(n) && n >= 0);
        for (const n of Object.values(s.calls)) assert(Number.isSafeInteger(n) && n >= 0);
      }
      renderProfile = {count: p.samples.length, nestedSpans: true, actions: [...new Set(p.samples.map(s => s.index))].map(index => {
        const ss = p.samples.filter(s => s.index === index), total = summarize(ss.map((s,n) => ({at:n,interval:s.totalMs})));
        return {index, actorId: ss[0].actorId, count: ss.length, meanTotalMs: total.meanMs, p95TotalMs: total.p95Ms, maxTotalMs: total.maxMs,
          work: Object.fromEntries([...new Set(ss.flatMap(s => Object.keys(s.work)))].map(key => {
            const time = ss.reduce((n,s) => n+(s.work[key]??0),0), calls = ss.reduce((n,s) => n+(s.calls[key]??0),0);
            return [key, {totalMs:time,calls,meanPerFrameMs:time/ss.length,meanPerCallMs:calls?time/calls:null}];
          })), bookkeepingMs: ss.reduce((n,s) => n+s.bookkeepingMs,0)};
      })};
    }
    const baselineStudies = [];
    for (const file of manifest.baselineStudies ?? []) {
      const baseline = await read(file);
      assert.deepEqual(data.study, baseline.study);
      baselineStudies.push({file, sameStudy: true});
    }
    for (const file of manifest.baselineBattleStudies ?? []) {
      assert(skipped, 'Battle-only comparison is reserved for omitted SKIP presentation');
      const baseline = await read(file);
      const {actorPresentationPlan, clocks, ...battle} = data.study;
      const {actorPresentationPlan: priorRecipes, clocks: priorClocks, ...priorBattle} = baseline.study;
      assert.deepEqual(battle, priorBattle);
      assert.notEqual(priorRecipes, null);assert.notEqual(priorClocks, null);
      baselineStudies.push({file, sameStudy: false, sameBattleAndSnapshot: true, visualRecipesAndClocksCompared: false});
    }
    rows.push({file: input.file, trialIndex: trial.index, sha256: input.sha256, startedAt: data.startedAt,
      enemy: data.config.enemy, code: data.code, sceneCode: data.sceneCode ?? null, device: data.device, config: data.config,
      status: data.status, loadToReadyMs: data.loadToReadyMs,
      requestToFirstSampleMs: trial.requestToFirstSampleMs, elapsedMs: trial.elapsedMs,
      ...metrics, over50Percent: metrics.count ? metrics.over50 / metrics.count * 100 : null,
      provisionalP95Within33Ms: metrics.p95Ms === null ? null : metrics.p95Ms <= 33,
      reportedOutcomeMatches: trial.outcomeMatches, reportedCleanup: trial.cleanup,
      snapshotHpSpMatches: true, heapBytes: trial.heapBytes, samplerMs: trial.samplerMs ?? null,
      viewportStart: trial.viewportStart, viewportEnd: trial.viewportEnd, phases: phaseRows, actions, renderProfile, baselineStudies});
    if (manifest.requireLoadTiming) rows.at(-1).loading = data.loading;
  }
}
rows.sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.trialIndex - b.trialIndex);
const deviceModelsAsEntered = [...new Set(rows.map(r => r.device.model))];
const p95EvaluatedTrials = rows.filter(r => r.p95Ms !== null).length;
const review = {version: manifest.reviewVersion ?? 'iphone-first-review-1', date: manifest.receivedOn ?? '2026-11-02',
  expectedSourceCommit: manifest.expectedSourceCommit ?? manifest.sourceCommit,
  measuredSourceMatchesExpected: rows.every(r => r.code.commit === (manifest.expectedSourceCommit ?? manifest.sourceCommit)),
  source: 'USER_SUBMITTED_PHYSICAL_DEVICE_REPORTS', records: manifest.records.length,
  deviceAsEntered: deviceModelsAsEntered.length === 1 ? deviceModelsAsEntered[0] : 'MIXED', deviceModelsAsEntered, successfulTrials: rows.length,
  provisionalP95TargetMs: 33, p95EvaluatedTrials,
  targetMet: p95EvaluatedTrials ? rows.filter(r => r.provisionalP95Within33Ms).length : null,
  performanceAccepted: false, q5Complete: false, rows,
  limits: [
    ...(manifest.speed === 'SKIP' ? ['SKIP omits playback samples, native presentation recipes and display clocks. Null P95 is not a zero-ms performance pass.'] : []),
    (manifest.repeat ?? 1) > 1 ? 'Repeated isolated replay of one fixed battle; not a streak of real campaign battles. FAST, SKIP and recovery require separate records.' : 'One NORMAL replay per enemy; no repeated trials, FAST, SKIP, or sustained real battles.',
    'Device model and environment are user-entered, not independently attested.',
    'User-entered OS/browser and recorded UA are retained independently. The UA may expose different or fewer version details; actual OS is not independently confirmed.',
    `Viewport conditions differ between runs; ${rows.filter(r => JSON.stringify(r.viewportStart) !== JSON.stringify(r.viewportEnd)).length} runs change viewport during playback. Do not treat these as controlled enemy performance comparisons.`,
    ...(rows.some(r => r.code.commit !== (manifest.expectedSourceCommit ?? manifest.sourceCommit)) ? ['Reported build does not match the requested revision. Do not attribute differences to the rendering optimization.'] : []),
    ...(rows.some(r => !r.sceneCode) ? ['No separate child battle build is recorded; matching parent and child revisions cannot be attested.'] : []),
    ...(rows.some(r => r.actions.length) ? ['Action groups use metadata visible when the callback was sampled. They locate observed gaps, not individual CPU costs or definitive causes.'] : []),
    ...(manifest.diagnostic ? ['Diagnostic timings contain profiler overhead and nested spans. Do not compare their callback gaps as an optimization result against an uninstrumented run.'] : []),
    'Intervals are requestAnimationFrame callback gaps, not presented-frame FPS or touch latency. Histograms alone cannot identify CPU, raster, layout, or collection overhead.',
    'Load-to-ready includes iframe navigation and artwork preparation; network-only and cold/warm loading are not isolated.',
    'Reported outcome and cleanup checks and exported HP/SP consistency pass; this is not an independent audit of full gameplay saves.',
    'Safari heap readings are unavailable (null). No memory stability or heat conclusion is supported.'
  ]};
await writeFile(new URL('REVIEW.json', root), JSON.stringify(review, null, 2) + '\n');
console.log(JSON.stringify({records: manifest.records.length, successfulTrials: rows.length,
  expectedSourceCommit: review.expectedSourceCommit, measuredSourceMatchesExpected: review.measuredSourceMatchesExpected,
  p95EvaluatedTrials, targetMet: review.targetMet, performanceAccepted: false,
  rows: rows.map(({trialIndex, enemy, p95Ms, maxMs, over50, loadToReadyMs}) => ({trialIndex, enemy, p95Ms, maxMs, over50, loadToReadyMs}))}, null, 2));
