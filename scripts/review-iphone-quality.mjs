import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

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
  assert.equal(data.code.commit, manifest.sourceCommit);
  assert.equal(data.code.dirty, false);
  if (data.sceneCode) assert.deepEqual(data.sceneCode, data.code);
  if (manifest.requireMatchedBuilds) {
    assert.equal(data.expectedCommit, manifest.expectedSourceCommit);
    assert.deepEqual(data.sceneCode, data.code);
    assert.equal(data.config.profile, false);
  }
  assert.equal(data.config.speed, 'NORMAL');
  assert.equal(data.config.repeat, 1);
  assert.equal(data.trials.length, 1);
  const trial = data.trials[0];
  assert.equal(trial.status, 'COMPLETE');
  assert.equal(trial.truncated, false);
  assert.equal(trial.outcomeMatches, true);
  assert.equal(trial.cleanup, true);
  if (manifest.requireMatchedBuilds) {
    assert.equal(trial.renderProfile, null);
    assert(Number.isFinite(trial.samplerMs) && trial.samplerMs >= 0);
  }
  assert(trial.samples.length > 0);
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
  const baselineStudies = [];
  for (const file of manifest.baselineStudies ?? []) {
    const baseline = await read(file);
    assert.deepEqual(data.study, baseline.study);
    baselineStudies.push({file, sameStudy: true});
  }
  rows.push({file: input.file, sha256: input.sha256, startedAt: data.startedAt,
    enemy: data.config.enemy, code: data.code, sceneCode: data.sceneCode ?? null, device: data.device, config: data.config,
    status: data.status, loadToReadyMs: data.loadToReadyMs,
    requestToFirstSampleMs: trial.requestToFirstSampleMs, elapsedMs: trial.elapsedMs,
    ...metrics, over50Percent: metrics.over50 / metrics.count * 100,
    provisionalP95Within33Ms: metrics.p95Ms <= 33,
    reportedOutcomeMatches: trial.outcomeMatches, reportedCleanup: trial.cleanup,
    snapshotHpSpMatches: true, heapBytes: trial.heapBytes, samplerMs: trial.samplerMs ?? null,
    viewportStart: trial.viewportStart, viewportEnd: trial.viewportEnd, phases: phaseRows, actions, baselineStudies});
}
rows.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
const review = {version: manifest.reviewVersion ?? 'iphone-first-review-1', date: '2026-11-02',
  expectedSourceCommit: manifest.expectedSourceCommit ?? manifest.sourceCommit,
  measuredSourceMatchesExpected: rows.every(r => r.code.commit === (manifest.expectedSourceCommit ?? manifest.sourceCommit)),
  source: 'USER_SUBMITTED_PHYSICAL_DEVICE_REPORTS', records: rows.length,
  deviceAsEntered: 'iPhone13pro', successfulTrials: rows.length,
  provisionalP95TargetMs: 33, targetMet: rows.filter(r => r.provisionalP95Within33Ms).length,
  performanceAccepted: false, q5Complete: false, rows,
  limits: [
    'One NORMAL replay per enemy; no repeated trials, FAST, SKIP, or sustained real battles.',
    'Device model and environment are user-entered, not independently attested.',
    'Entered OS is 27.0.1; UA reports iPhone OS 18_7 and Safari Version/27.0.1. Retain both; actual OS remains unconfirmed.',
    `Viewport conditions differ between runs; ${rows.filter(r => JSON.stringify(r.viewportStart) !== JSON.stringify(r.viewportEnd)).length} runs change viewport during playback. Do not treat these as controlled enemy performance comparisons.`,
    ...(rows.some(r => r.code.commit !== (manifest.expectedSourceCommit ?? manifest.sourceCommit)) ? ['Reported build does not match the requested revision. Do not attribute differences to the rendering optimization.'] : []),
    ...(rows.some(r => !r.sceneCode) ? ['No separate child battle build is recorded; matching parent and child revisions cannot be attested.'] : []),
    ...(rows.some(r => r.actions.length) ? ['Action groups use metadata visible when the callback was sampled. They locate observed gaps, not individual CPU costs or definitive causes.'] : []),
    'Intervals are requestAnimationFrame callback gaps, not presented-frame FPS or touch latency. Histograms alone cannot identify CPU, raster, layout, or collection overhead.',
    'Load-to-ready includes iframe navigation and artwork preparation; network-only and cold/warm loading are not isolated.',
    'Reported outcome and cleanup checks and exported HP/SP consistency pass; this is not an independent audit of full gameplay saves.',
    'Safari heap readings are unavailable (null). No memory stability or heat conclusion is supported.'
  ]};
await writeFile(new URL('REVIEW.json', root), JSON.stringify(review, null, 2) + '\n');
console.log(JSON.stringify({records: rows.length, successfulTrials: rows.length,
  expectedSourceCommit: review.expectedSourceCommit, measuredSourceMatchesExpected: review.measuredSourceMatchesExpected,
  targetMet: review.targetMet, performanceAccepted: false,
  rows: rows.map(({enemy, p95Ms, maxMs, over50, loadToReadyMs}) => ({enemy, p95Ms, maxMs, over50, loadToReadyMs}))}, null, 2));
