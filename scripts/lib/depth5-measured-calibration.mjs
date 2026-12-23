// Offline recalibration from measure-boss #495. Never invokes the simulator.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractStandardBossDataset } from './boss-stat-estimator.mjs';

export const measuredVersion = 'NB-SUPPLY-CONTACT-1.75.0';
const snapshot = new URL('./depth5-measure-495.json', import.meta.url);

function percentile(values, fraction) {
  return values.sort((a, b) => a - b)[Math.round((values.length - 1) * fraction)];
}

// Keep sufficient statistics only. The public batch summary omits per-seed
// damage, and confirmed runs append 72 seeds to the initial 24.
export function summarize495(root) {
  const { entries } = JSON.parse(readFileSync(join(root, 'batch-summary/batch-summary.json'), 'utf8'));
  const samples = new Map();
  for (const { targetId, encounterId, stage, summary } of entries) {
    const cell = summary.cells.find(c => c.gear === 'budget-max' && c.policy === 'skill');
    const seeds = new Map();
    for (const phase of stage === 'confirmed' ? ['trial', 'confirm'] : ['trial']) {
      const path = join(root, `${phase}-shard-${targetId}__s0`, targetId, 'canonical/seeds.jsonl');
      for (const line of readFileSync(path, 'utf8').trim().split('\n')) {
        const { seed, byGear } = JSON.parse(line);
        seeds.set(seed, byGear['budget-max']);
      }
    }
    const rows = [...seeds.values()].map(r => r.byPolicy.skill);
    const wins = rows.filter(r => r.outcome === 'VICTORY').length;
    if (summary.version.rulesetVersion !== measuredVersion || cell.reached !== rows.length ||
        cell.wins !== wins || cell.defeats !== rows.length - wins || samples.has(encounterId)) {
      throw new Error(`Inconsistent #495 sample: ${encounterId}`);
    }
    samples.set(encounterId, { rows, wins, hp: seeds.values().next().value.enemy.maxHp });
  }
  // Three-interrupt references near the band. Use a typical time window,
  // not the most favorable tail of the survival distribution.
  const referenceCtb = percentile(['ENC_OBLIVION_RIDGE_AREA_07_BOSS', 'ENC_WAILING_BASIN_AREA_01_BOSS']
    .flatMap(id => samples.get(id).rows.map(r => r.ctb)), 0.5);
  const result = {};
  for (const [id, { rows, wins, hp }] of samples) {
    const total = r => r.heroDamageDealt + r.undeadDamageDealt;
    const n = rows.length;
    const stats = { hp, n, wins };
    if (wins === n) {
      // Extend sustained damage only. A weak-point proc is a discrete bonus.
      stats.projectedP65 = Math.round(percentile(rows.map(r =>
        (total(r) - r.weakPointBonusDamage) * referenceCtb / r.ctb + r.weakPointBonusDamage), 0.65));
    } else if (wins / n > 0.4) {
      stats.nearMisses = rows.filter(r => r.outcome === 'DEFEAT' && total(r) >= hp * 0.95).length;
    } else {
      stats.damageP65 = percentile(rows.map(total), 0.65);
    }
    result[id] = stats;
  }
  return { referenceCtb, result };
}

export function estimateMeasuredRevision({ result } = JSON.parse(readFileSync(snapshot, 'utf8'))) {
  const overrides = {};
  const rows = extractStandardBossDataset(5, measuredVersion);
  if (Object.keys(result).length !== rows.length) throw new Error('Incomplete #495 dataset');
  for (const { encounterId, actual, bakedBps, role } of rows) {
    const sample = result[encounterId];
    if (sample?.hp !== actual.maxHp) throw new Error(`Stale #495 HP: ${encounterId}`);
    const { n, wins, projectedP65, nearMisses, damageP65 } = sample;
    const rate = wins / n;
    if (role === 'depth' || (rate >= 0.3 && rate <= 0.4)) continue;
    // Extrapolate the local defeat density across the HP ceiling for small
    // overshoots. A victory records exactly HP, never its possible overkill.
    const ratio = wins === n ? projectedP65 / actual.maxHp
      : rate > 0.4 ? 1 + 0.05 * (wins - 0.35 * n) / nearMisses
      : damageP65 / actual.maxHp;
    if (!Number.isFinite(ratio) || ratio <= 0) throw new Error(`Invalid #495 ratio: ${encounterId}`);
    overrides[encounterId] = { bossHpBps: Math.round(bakedBps.bossHpBps * ratio) };
  }
  return overrides;
}
