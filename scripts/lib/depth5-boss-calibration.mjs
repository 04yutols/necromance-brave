// Actions measure-boss #494, standard / budget-max, no job or form override.
// Pin the input edition so that a re-run never compounds its own correction.
import { computePartyEffectiveDamagePerAction, extractStandardBossDataset } from './boss-stat-estimator.mjs';

export const sourceVersion = 'NB-SUPPLY-CONTACT-1.74.0';

// Rows are area 01..07. Each tuple is [damage budget relative to old HP,
// extra DEF, attack scale]. Uncensored skill damage uses its 65th percentile.
// For wins capped by enemy HP, estimate the remaining CTB window instead.
// See docs/design/necromance-reframe/depth5-boss-calibration.md for cohorts.
const corrections = {
  NR_GHOST_CITY: [
    [0.960, 400, 1], [138 / 120, 500, 1], [140 / 120, 500, 1],
    [0.964, 400, 1], [0.96, 400, 1], [0.92, 400, 1], [138 / 121, 500, 1],
  ],
  NR_ROT_FOREST: [
    [118 / 113, 120, 1], [122 / 113, 180, 1], [124 / 113, 180, 1],
    [0.88, 0, 0.98], [0.94, 0, 0.98], [0.89, 0, 0.98], [0.859, 0, 0.98],
  ],
  NR_OBLIVION_RIDGE: [
    [118 / 114, 120, 1], [122 / 114, 180, 1], [124 / 114, 180, 1],
    [0.922, 0, 0.98], [0.95, 0, 0.98], [0.90, 0, 0.98], null,
  ],
  NR_WAILING_BASIN: [
    [118 / 98, 400, 1], [122 / 98, 470, 1], [124 / 98, 470, 1],
    [105 / 96, 240, 1], [108 / 97, 240, 1], [101 / 97, 120, 1], [122 / 96, 480, 1],
  ],
};

export function estimateDepth5Revision() {
  const overrides = {};
  for (const row of extractStandardBossDataset(5, sourceVersion)) {
    const correction = corrections[row.regionId][row.areaOrder - 1];
    if (row.role === 'depth' || correction === null) continue;
    const [budget, extraDef, attackScale] = correction;
    const { party, actual, base, bakedBps } = row;
    const damageRate = def => computePartyEffectiveDamagePerAction(
      party.heroStats, party.undeads, def, { referenceActions: 65 },
    ).partyDamagePerCtb;
    // Reprice the observed damage budget at the new DEF. Only use a ratio
    // here, since passive turns and weak-point hits are already in the sample.
    const defense = actual.def + extraDef;
    const rateRatio = damageRate(defense) / damageRate(actual.def);
    overrides[row.encounterId] = {
      bossHpBps: Math.round(bakedBps.bossHpBps * budget * rateRatio),
      ...(attackScale === 1 ? {} : { bossAttackBps: Math.round(bakedBps.bossAttackBps * attackScale) }),
      ...(extraDef === 0 ? {} : { bossDefBps: Math.round(defense * 10000 / base.def) }),
    };
  }
  return overrides;
}
