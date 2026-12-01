import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { parseArgs } from 'node:util';
import { BUILT_GRAPH_DIRECTORY, buildGraph } from './lib/necromance-provenance.mjs';

const { values } = parseArgs({ options: {
  config: { type: 'string' }, output: { type: 'string' }, replay: { type: 'string' }, seed: { type: 'string' },
} });
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const graph = await buildGraph(process.cwd());
if (graph.digest !== read(join(BUILT_GRAPH_DIRECTORY, 'provenance.json')).digest) {
  throw new Error('Optimizer source provenance differs from dist. Run npm run build.');
}
if (values.replay) {
  if (values.config || values.output || !/^\d+$/.test(values.seed ?? '')) throw new Error('Expected --replay CANDIDATE_JSON --seed SEED');
  const { OpeningBalanceCandidate } = await import('../packages/core-runtime/dist/index.js');
  const { auditOpeningBalance } = await import('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js');
  const recorded = read(values.replay);
  const candidate = new OpeningBalanceCandidate(recorded.diff);
  if (candidate.id !== recorded.id) throw new Error('Candidate ID does not match the baseline and stored diff');
  const seed = Number(values.seed);
  const expected = [...recorded.train.trials, ...(recorded.holdout?.trials ?? [])].filter(trial => trial.seed === seed);
  if (!expected.length) throw new Error('Seed is absent from candidate evidence');
  const { trials, summary } = auditOpeningBalance([seed], candidate);
  if (summary.checks.find(gate => gate.id === 'integrity').status !== 'PASS' ||
      !expected.every(trial => trials.some(actual => actual.cell === trial.cell && actual.policy === trial.policy &&
        actual.startDigest === trial.startDigest && actual.endDigest === trial.endDigest))) throw new Error('Candidate replay mismatch');
  console.log(JSON.stringify({ candidate: candidate.id, seed, verified: expected.length }));
  process.exit(0);
}
if (values.seed || !values.output) throw new Error('Expected --output DIRECTORY [--config FILE]');
const { optimizeOpeningBalance, validateOpeningBalanceOptimizerConfig } =
  await import('../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceOptimizer.js');
const config = validateOpeningBalanceOptimizerConfig(read(values.config ?? 'docs/design/necromance-reframe/opening-balance-optimizer.json'));
const directory = resolve(values.output);
mkdirSync(dirname(directory), { recursive: true });
mkdirSync(directory);
const write = (name, content) => {
  const path = join(directory, name);
  writeFileSync(path + '.tmp', content);
  renameSync(path + '.tmp', path);
};
const json = (name, data) => write(name, JSON.stringify(data, null, 2) + '\n');
const start = performance.now();
const stageTimings = [];
json('config.json', config);
const result = await optimizeOpeningBalance(config, (stage, report) => {
  json(stage + '.json', report);
  const elapsedMs = performance.now() - start;
  stageTimings.push({ stage, elapsedMs, durationMs: elapsedMs - (stageTimings.at(-1)?.elapsedMs ?? 0) });
  console.log(stage + ' ' + Math.round(elapsedMs / 1000) + 's');
});
json('ranked-candidates.json', { ...result, provenanceDigest: graph.digest, stageTimings, wallTimeMs: performance.now() - start });
const code = String.fromCharCode(96);
const jsonInline = value => code + JSON.stringify(value) + code;
const show = ['# 序章バランス Phase A', '', '全適用ゲート合格候補 ' + (result.anyPass ? 'あり' : 'なし'), ''];
for (const [target, rows] of Object.entries(result.ranked)) {
  show.push('## ' + target, '', '| 順位 | 候補 | 未達（ホールドアウト） | Aの回帰 |', '| --- | --- | --- | --- |');
  rows.forEach((row, index) => show.push('| ' + [index + 1, row.id, row.unmet.join(', ') || 'なし', row.regressions.join(', ') || 'なし'].join(' | ') + ' |'));
  show.push('');
}
for (const row of result.ranked.full) {
  const name = 'candidate-' + row.id;
  json(name + '.json', row);
  const path = join(directory, name + '.json');
  const shellQuote = value => "'" + value.replaceAll("'", "'\\''") + "'";
  const changes = Object.fromEntries(Object.entries(row.diff).map(([group, diff]) => [group,
    typeof diff === 'number' ? [result.baseline[group], diff] :
      Object.fromEntries(Object.entries(diff).map(([key, value]) => [key, [result.baseline[group][key], value]]))]));
  const lines = ['# 候補 ' + row.id, '', '現行値と候補値 ' + jsonInline(changes), '',
    '各試行の予兆、最小残存HP、SP不足機会、被ダメージ分布、強化購入履歴は同名のJSONに収録。', ''];
  for (const evidence of [row.train, row.holdout]) {
    lines.push('## ' + evidence.label, '', '| ゲート | 判定 | 観測 | 閾値 | 不足 |', '| --- | --- | --- | --- | --- |');
    for (const { id, status, observed, threshold, shortfalls, pairedOutcomes, pairedValueStatus } of evidence.gates) {
      if (status === 'NOT_APPLICABLE') continue;
      const { pairs, replay, invalid, ...measurements } = observed;
      lines.push('| ' + [id, status + (pairedValueStatus && pairedValueStatus !== status ? ' / ペア効果 ' + pairedValueStatus : ''),
        jsonInline({ ...measurements, ...(pairedOutcomes && { pairedOutcomes }) }), jsonInline(threshold), jsonInline(shortfalls)].join(' | ') + ' |');
    }
    lines.push('', '| セル | 方針 | 勝利数 / 到達数 | Wilson 95%区間 |', '| --- | --- | --- | --- |');
    for (const { cell, policy, wins, reached, winRateInterval } of evidence.winRates) {
      const percent = value => (100 * value).toFixed(2) + '%';
      const interval = winRateInterval ? percent(winRateInterval.lower) + ' ～ ' + percent(winRateInterval.upper) : '欠測';
      lines.push('| ' + [cell, policy, wins + ' / ' + reached, interval].join(' | ') + ' |');
    }
    lines.push('');
  }
  if (row.inactiveSegments.length) {
    lines.push('## 丸めで同値になった差分', '');
    for (const { target, field, seed } of row.inactiveSegments) lines.push('- ' + target + '/' + field + '（seed ' + seed + '）');
    lines.push('');
  }
  lines.push('## 再生', '', code.repeat(3) + 'sh');
  for (const seed of new Set([row.train.trials[0]?.seed, row.holdout.trials[0]?.seed])) {
    lines.push('npm run optimize:necromance:opening-balance -- --replay ' + shellQuote(path) + ' --seed ' + seed);
  }
  lines.push(code.repeat(3), '');
  write(name + '.md', lines.join('\n'));
}
write('summary.md', show.join('\n'));
console.log(directory);
