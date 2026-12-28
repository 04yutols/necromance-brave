import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
  NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
  NecromanceExecutionRules,
  getRegisteredRegionArea,
  getRegisteredRegions,
  hasNecromanceBossBreakF,
  hasNecromanceBreakWeakPoint,
  openingBalanceForRegionEdition,
  regionEditionForVersion,
} from '../../packages/cardinal-engine/dist/index.js';
import {
  applyNecromanceCommand,
  createNecromanceGame,
} from '../../packages/core-runtime/dist/index.js';
import {
  evaluateOpeningBalanceBattle,
  openingBalanceWinRateInterval,
} from '../../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js';
import {
  normalizeStandardArrival,
  standardStateFor, standardJob,
} from '../measure-necromance-boss.mjs';

export const COMPARE_POLICIES_SCHEMA_VERSION = '1.0.0';

export const DEPTH2_PASSIVE_OUTPERFORMED_TARGETS = Object.freeze([
  Object.freeze({
    id: 'ic05',
    label: '逆さの墓地05',
    encounterId: 'ENC_INVERTED_CEMETERY_AREA_05_BOSS',
    areaId: 'INVERTED_CEMETERY_AREA_05',
    publishedBaseline: Object.freeze({ reactivePct: 76.0, skillPct: 74.0 }),
  }),
  Object.freeze({
    id: 'bc01',
    label: '底の裁判所01',
    encounterId: 'ENC_BOTTOM_COURT_AREA_01_BOSS',
    areaId: 'BOTTOM_COURT_AREA_01',
    publishedBaseline: Object.freeze({ reactivePct: 82.3, skillPct: 72.9 }),
  }),
  Object.freeze({
    id: 'bc03',
    label: '底の裁判所03',
    encounterId: 'ENC_BOTTOM_COURT_AREA_03_BOSS',
    areaId: 'BOTTOM_COURT_AREA_03',
    publishedBaseline: Object.freeze({ reactivePct: 81.2, skillPct: 71.9 }),
  }),
  Object.freeze({
    id: 'bc05',
    label: '底の裁判所05',
    encounterId: 'ENC_BOTTOM_COURT_AREA_05_BOSS',
    areaId: 'BOTTOM_COURT_AREA_05',
    publishedBaseline: Object.freeze({ reactivePct: 71.9, skillPct: 69.8 }),
  }),
]);

export const DEFAULT_COMPARISON_POLICIES = Object.freeze(['skill', 'mixed', 'reactive', 'guard']);

export const POLICY_LABELS = Object.freeze({
  skill: '攻める型（技能型）',
  mixed: '予兆時だけ護る混合型',
  reactive: '既存受け身型（楔+予兆護り）',
  guard: '護り中心型',
  spam: '通常攻撃のみ',
});

function round4(value) {
  return value === null || value === undefined || !Number.isFinite(value)
    ? null
    : Number(value.toFixed(4));
}

function round2(value) {
  return value === null || value === undefined || !Number.isFinite(value)
    ? null
    : Number(value.toFixed(2));
}

function quantileSorted(sorted, q) {
  if (!sorted.length) return null;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function summarizeNumericSpread(rawValues) {
  const values = rawValues.filter(v => typeof v === 'number' && Number.isFinite(v));
  const n = values.length;
  if (!n) {
    return {
      n: 0,
      mean: null,
      median: null,
      p10: null,
      p25: null,
      p75: null,
      p90: null,
      iqr: null,
      p90MinusP10: null,
      stddev: null,
      min: null,
      max: null,
    };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((acc, v) => acc + v, 0) / n;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const p10 = quantileSorted(sorted, 0.1);
  const p25 = quantileSorted(sorted, 0.25);
  const median = quantileSorted(sorted, 0.5);
  const p75 = quantileSorted(sorted, 0.75);
  const p90 = quantileSorted(sorted, 0.9);
  return {
    n,
    mean: round2(mean),
    median: round2(median),
    p10: round2(p10),
    p25: round2(p25),
    p75: round2(p75),
    p90: round2(p90),
    iqr: round2(p75 - p25),
    p90MinusP10: round2(p90 - p10),
    stddev: round2(Math.sqrt(variance)),
    min: sorted[0],
    max: sorted[n - 1],
  };
}

export function summarizePolicyTrials(trials) {
  const valid = trials.filter(t => t && t.outcome !== 'UNREACHED');
  const victories = valid.filter(t => t.outcome === 'VICTORY');
  const n = valid.length;
  const wins = victories.length;
  const count = outcome => valid.filter(t => t.outcome === outcome).length;
  const wilson = openingBalanceWinRateInterval(wins, n);
  const totalInterrupts = valid.reduce((acc, t) => acc + (t.interrupts ?? 0), 0);
  const totalTelegraphs = valid.reduce((acc, t) => acc + (t.telegraphs ?? 0), 0);
  const totalTelegraphHits = valid.reduce((acc, t) => acc + (t.telegraphHits ?? 0), 0);
  const totalWeakPointTriggers = valid.reduce((acc, t) => acc + (t.weakPointTriggers ?? 0), 0);
  const totalWeakPointBonusDamage = valid.reduce((acc, t) => acc + (t.weakPointBonusDamage ?? 0), 0);
  const totalDirectAttacks = valid.reduce((acc, t) => acc + (t.directAttacks ?? 0), 0);
  const frenzyActivations = valid.filter(t => (t.frenzyMaxStage ?? 0) > 0).length;
  const totalFrenzyTickDamage = valid.reduce((acc, t) => acc + (t.frenzyTickDamage ?? 0), 0);

  return {
    requested: trials.length,
    reached: n,
    wins,
    defeats: count('DEFEAT'),
    retreats: count('RETREAT'),
    aborts: count('ABORT'),
    errors: count('ERROR'),
    winRate: n ? round4(wins / n) : null,
    winRatePct: n ? `${((100 * wins) / n).toFixed(1)}%` : 'N/A',
    wilson95: wilson
      ? {
          lower: round4(wilson.lower),
          upper: round4(wilson.upper),
          width: round4(wilson.upper - wilson.lower),
        }
      : null,
    victoryHeroTurns: summarizeNumericSpread(victories.map(t => t.heroTurns)),
    victoryCtb: summarizeNumericSpread(victories.map(t => t.ctb)),
    allHeroTurns: summarizeNumericSpread(valid.map(t => t.heroTurns)),
    allCtb: summarizeNumericSpread(valid.map(t => t.ctb)),
    interrupts: summarizeNumericSpread(valid.map(t => t.interrupts)),
    totalInterrupts,
    totalTelegraphs,
    totalTelegraphHits,
    breakRate: totalTelegraphs > 0 ? round4(totalInterrupts / totalTelegraphs) : null,
    weakPointTriggers: summarizeNumericSpread(valid.map(t => t.weakPointTriggers ?? 0)),
    totalWeakPointTriggers,
    totalWeakPointBonusDamage,
    meanWeakPointBonusDamage: n ? round2(totalWeakPointBonusDamage / n) : null,
    directAttacks: summarizeNumericSpread(valid.map(t => t.directAttacks ?? 0)),
    totalDirectAttacks,
    frenzyActivations,
    frenzyRate: n ? round4(frenzyActivations / n) : null,
    frenzyTickDamage: summarizeNumericSpread(valid.map(t => t.frenzyTickDamage ?? 0)),
    totalFrenzyTickDamage,
    meanFrenzyTickDamage: n ? round2(totalFrenzyTickDamage / n) : null,
  };
}

export function summarizePairedPolicyDelta(rows, leftPolicy, rightPolicy, gear = 'budget-max') {
  const pairs = [];
  for (const row of rows) {
    const gearData = row.byGear ? row.byGear[gear] : row;
    if (!gearData || gearData.reached === false) continue;
    const left = gearData.byPolicy?.[leftPolicy];
    const right = gearData.byPolicy?.[rightPolicy];
    if (!left || !right || left.outcome === 'UNREACHED' || right.outcome === 'UNREACHED') continue;
    pairs.push({ seed: row.seed, left, right });
  }
  const n = pairs.length;
  let leftWins = 0;
  let rightWins = 0;
  let bothWon = 0;
  let leftOnlyWon = 0;
  let rightOnlyWon = 0;
  let bothLost = 0;
  const turnDeltas = [];
  const ctbDeltas = [];
  const interruptDeltas = [];

  for (const { left, right } of pairs) {
    const lw = left.outcome === 'VICTORY';
    const rw = right.outcome === 'VICTORY';
    if (lw) leftWins++;
    if (rw) rightWins++;
    if (lw && rw) {
      bothWon++;
      if (typeof left.heroTurns === 'number' && typeof right.heroTurns === 'number') {
        turnDeltas.push(left.heroTurns - right.heroTurns);
      }
      if (typeof left.ctb === 'number' && typeof right.ctb === 'number') {
        ctbDeltas.push(left.ctb - right.ctb);
      }
    } else if (lw) {
      leftOnlyWon++;
    } else if (rw) {
      rightOnlyWon++;
    } else {
      bothLost++;
    }
    if (typeof left.interrupts === 'number' && typeof right.interrupts === 'number') {
      interruptDeltas.push(left.interrupts - right.interrupts);
    }
  }

  return {
    leftPolicy,
    rightPolicy,
    pairedSeeds: n,
    leftWins,
    rightWins,
    winRateDelta: n ? round4((leftWins - rightWins) / n) : null,
    winRateDeltaPct: n ? `${(((leftWins - rightWins) * 100) / n).toFixed(1)}pt` : 'N/A',
    bothWon,
    leftOnlyWon,
    rightOnlyWon,
    bothLost,
    victoryHeroTurnsDelta: summarizeNumericSpread(turnDeltas),
    victoryCtbDelta: summarizeNumericSpread(ctbDeltas),
    interruptsDelta: summarizeNumericSpread(interruptDeltas),
  };
}

function findDefinitionBossSpec(encounterId) {
  for (const entry of getRegisteredRegions()) {
    for (const areaId of entry.implementedAreaIds) {
      const area = entry.areasById[areaId];
      if (area.boss.encounterId === encounterId) {
        return {
          encounterId,
          areaId,
          regionId: entry.region.regionId,
          region: entry.region,
          area,
          tileId: area.bossTileId,
          depthBoss: false,
        };
      }
      if (area.depthBoss?.encounterId === encounterId) {
        return {
          encounterId,
          areaId,
          regionId: entry.region.regionId,
          region: entry.region,
          area,
          tileId: area.depthBoss.tileId,
          depthBoss: true,
        };
      }
    }
  }
  throw new Error(`Unknown definition-region boss encounterId: ${encounterId}`);
}

/**
 * Constructs an exact standard-arrival boss battle start state using the real
 * core-runtime OPENING_BOARD_STEP transition (same party, stats, gear, boss
 * multipliers, pressure, break config, and combat RNG seed as standard mode
 * in measure-necromance-boss.mjs, without walking 50+ prefix areas locally).
 */
export function buildDirectStandardBossStart(encounterId, supplyRulesetVersion, seed, job) {
  const editionEntry = regionEditionForVersion(supplyRulesetVersion);
  if (!editionEntry) {
    throw new Error(`Unsupported region edition ruleset: ${supplyRulesetVersion}`);
  }
  const equipmentVersion = editionEntry.edition.versions.equipment;
  const spec = findDefinitionBossSpec(encounterId);
  const { region, area } = getRegisteredRegionArea(spec.areaId);
  const standard = standardStateFor({ areaId: spec.areaId }, supplyRulesetVersion);

  if (job != null) standard.job = standardJob(job, supplyRulesetVersion);
  const initial = createNecromanceGame({
    seed,
    worldId: 'OPENING_GROWTH_' + seed,
    rulesetVersion: equipmentVersion,
  });
  const normalized = normalizeStandardArrival(initial, {
    target: { areaId: spec.areaId },
    route: { standard },
  });

  // Position the save on the ante-chamber tile right before the boss tile so
  // the real OPENING_BOARD_STEP command invokes startOpeningEncounter.
  const preBossTile = area.tiles.find(tile => tile.next.includes(spec.tileId))
    ?? (spec.depthBoss ? area.tiles.find(tile => tile.id === area.bossTileId) : undefined);
  if (!preBossTile) {
    throw new Error(`Could not locate predecessor tile for boss ${spec.tileId} in ${spec.areaId}`);
  }
  const allClues = [...new Set([
    ...Object.keys(area.clueLabels ?? {}),
    ...area.tiles.map(t => t.clue ?? t.clueId ?? t.grantsClue).filter(Boolean),
  ])];
  const allKeys = [...new Set([
    ...Object.keys(area.keyLabels ?? {}),
    ...area.tiles.map(t => t.key ?? t.keyId ?? t.grantsKey).filter(Boolean),
  ])];

  const requiredFacts = [...new Set([
    area.requiresFact,
    ...(area.boss?.requires ?? []),
    ...(area.depthBoss?.requires ?? []),
    'NBO_FIRST_LOOP_RETURNED',
  ].filter(Boolean))];
  const heroId = normalized.identity.protagonistId;
  if (normalized.story) {
    for (const fact of requiredFacts) {
      if (!normalized.story.facts[fact]) {
        normalized.story.facts[fact] = { ownerId: heroId, resultId: `direct_fact_${fact}` };
      }
    }
  }
  if (normalized.knowledge) {
    normalized.knowledge.factsByViewer[heroId] ??= {};
    for (const fact of requiredFacts) {
      if (!normalized.knowledge.factsByViewer[heroId][fact]) {
        normalized.knowledge.factsByViewer[heroId][fact] = {
          sourceResultId: `direct_fact_${fact}`,
          observationId: `direct_obs_${fact}`,
          observedByCommandId: null,
          observedAtRevision: 0,
        };
      }
    }
  }

  normalized.expedition.id = 'exp_standard_direct_1';
  normalized.expedition.location = 'FIELD';
  normalized.expedition.depth = region.depth;
  normalized.expedition.siteId = area.entrySiteId;
  if (!normalized.expedition.visitedSiteIds) normalized.expedition.visitedSiteIds = [];
  if (!normalized.expedition.visitedSiteIds.includes(area.entrySiteId)) {
    normalized.expedition.visitedSiteIds.push(area.entrySiteId);
  }
  const board = normalized.openingProgress.board;
  board.activeArea = spec.areaId;
  board.definitionAreas = {
    ...(board.definitionAreas ?? {}),
    [spec.areaId]: {
      sortie: 1,
      boardVersion: area.boardVersion,
      path: [preBossTile.id],
      visited: { setValues: [preBossTile.id] },
      arrival: preBossTile.id,
      cleared: Boolean(spec.depthBoss),
      returnedAfterClear: false,
      clearedResultId: undefined,
      clues: { setValues: allClues },
      keys: { setValues: allKeys },
      lastClueEvent: undefined,
      lastKeyEvent: undefined,
    },
  };

  const seq = (normalized.receipts.byProducer.PLAYER?.highWater ?? 0) + 1;
  const entered = applyNecromanceCommand(normalized, {
    producerId: 'PLAYER',
    actionSeq: seq,
    commandId: `DIRECT_BOSS_STEP_${seed}_${seq}`,
    expectedRevision: normalized.revision,
    operation: { kind: 'OPENING_BOARD_STEP', tileId: spec.tileId },
  }).save;

  if (!entered.combat || entered.story?.encounters[entered.combat.encounterId]?.definitionId !== encounterId) {
    throw new Error(`Direct standard entry failed to start ${encounterId}`);
  }
  return { save: entered, standard, equipmentVersion };
}

function withVariantCombatOverrides(rulesetVersion, variant, encounterId, fn) {
  const overrideBonusBps = variant.breakWeakPointDamageBonusBps;
  const hasWp = overrideBonusBps !== undefined && overrideBonusBps !== null;
  const hasBreakF = variant.bossActionPattern !== undefined ||
    variant.bossDirectAttackPowerBps !== undefined ||
    variant.frenzyTriggerHeroTurns !== undefined ||
    variant.frenzyStageIntervalHeroTurns !== undefined ||
    variant.frenzyMinWindupCounts !== undefined ||
    variant.frenzyStages !== undefined;
  if (!hasWp && !hasBreakF) return fn();

  const edition = regionEditionForVersion(rulesetVersion);
  const supplyBalance = openingBalanceForRegionEdition(rulesetVersion);
  const equipBalance = edition ? openingBalanceForRegionEdition(edition.edition.versions.equipment) : undefined;
  const uniqueBalances = [...new Set([supplyBalance, equipBalance].filter(Boolean))];

  const wpBalances = hasWp ? uniqueBalances.filter(b => b.breakWeakPoint) : [];
  if (hasWp && !wpBalances.length) {
    throw new Error(`Ruleset ${rulesetVersion} does not support breakWeakPoint override.`);
  }
  const bfBalances = hasBreakF ? uniqueBalances.filter(b => b.bossBreakF) : [];
  if (hasBreakF && !bfBalances.length) {
    throw new Error(`Ruleset ${rulesetVersion} does not support bossBreakF overrides.`);
  }

  const prevWp = wpBalances.map(b => b.breakWeakPoint.damageBonusBps);
  const prevBf = bfBalances.map(b => structuredClone(b.bossBreakF));
  for (const b of wpBalances) b.breakWeakPoint.damageBonusBps = overrideBonusBps;
  for (const b of bfBalances) {
    if (variant.bossActionPattern !== undefined) {
      b.bossBreakF.bossActionPattern[encounterId] = [...variant.bossActionPattern];
    }
    if (variant.bossDirectAttackPowerBps !== undefined) {
      b.bossBreakF.bossDirectAttackPowerBps[encounterId] = variant.bossDirectAttackPowerBps;
    }
    if (variant.frenzyTriggerHeroTurns !== undefined ||
        variant.frenzyStageIntervalHeroTurns !== undefined ||
        variant.frenzyMinWindupCounts !== undefined ||
        variant.frenzyStages !== undefined) {
      b.bossBreakF.bossFrenzy[encounterId] = {
        ...(b.bossBreakF.bossFrenzy[encounterId] ?? {}),
        ...(variant.frenzyTriggerHeroTurns !== undefined ? { triggerHeroTurns: variant.frenzyTriggerHeroTurns } : {}),
        ...(variant.frenzyStageIntervalHeroTurns !== undefined ? { stageIntervalHeroTurns: variant.frenzyStageIntervalHeroTurns } : {}),
        ...(variant.frenzyMinWindupCounts !== undefined ? { minWindupCounts: variant.frenzyMinWindupCounts } : {}),
        ...(variant.frenzyStages !== undefined ? { stages: structuredClone(variant.frenzyStages) } : {}),
      };
    }
  }
  try {
    return fn();
  } finally {
    wpBalances.forEach((b, idx) => { b.breakWeakPoint.damageBonusBps = prevWp[idx]; });
    bfBalances.forEach((b, idx) => { b.bossBreakF = prevBf[idx]; });
  }
}

export function evaluatePoliciesFromBossStart(bossStart, policies) {
  const byPolicy = {};
  for (const policy of policies) {
    const { end, outcome, error, metrics } = evaluateOpeningBalanceBattle(bossStart, policy, undefined, false, false);
    const totalPrevented = end.combat?.control?.metrics.prevented ?? 0;
    const enemyGuardPrevented = end.combat?.control?.metrics.enemyGuardPrevented ?? 0;
    byPolicy[policy] = {
      outcome,
      ...(error ? { error } : {}),
      ctb: metrics.ctb,
      heroTurns: end.combat?.control?.metrics.heroOpportunities ?? 0,
      totalActions: end.combat?.actionCount ?? 0,
      heroDamage: metrics.heroDamage,
      heroMaxHp: metrics.heroMaxHp,
      heroDamageDealt: metrics.heroDamageDealt,
      undeadDamageDealt: metrics.undeadDamageDealt,
      sp: metrics.sp,
      breaks: metrics.breaks,
      interrupts: metrics.interrupts,
      telegraphs: metrics.telegraphs,
      telegraphHits: metrics.telegraphHits,
      weakPointTriggers: end.combat?.control?.metrics.weakPointTriggers ?? 0,
      weakPointBonusDamage: end.combat?.control?.metrics.weakPointBonusDamage ?? 0,
      directAttacks: end.combat?.control?.metrics.directAttacks ?? 0,
      frenzyMaxStage: end.combat?.control?.metrics.frenzyMaxStage ?? 0,
      frenzyActivatedAtHeroTurn: end.combat?.control?.metrics.frenzyActivatedAtHeroTurn ?? null,
      frenzyTickDamage: end.combat?.control?.metrics.frenzyTickDamage ?? 0,
      allyGuardPrevented: totalPrevented - enemyGuardPrevented,
    };
  }
  return byPolicy;
}

export function runFastPolicyComparison({
  targets = DEPTH2_PASSIVE_OUTPERFORMED_TARGETS,
  variants = [
    { id: 'published-1.54.0', label: '公開版 1.54.0（弱点なし）', ruleset: 'NB-SUPPLY-CONTACT-1.54.0' },
    { id: 'weakpoint-1.55.0', label: '深度3向け版 1.55.0（弱点+50%）', ruleset: NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION },
  ],
  seeds = Array.from({ length: 12 }, (_, i) => 132 + i),
  policies = DEFAULT_COMPARISON_POLICIES,
} = {}) {
  const started = performance.now();
  const results = [];

  for (const target of targets) {
    const byVariant = {};
    for (const variant of variants) {
      const rows = withVariantCombatOverrides(variant.ruleset, variant, target.encounterId, () =>
        seeds.map(seed => {
          const { save: bossStart, standard, equipmentVersion } = buildDirectStandardBossStart(
            target.encounterId,
            variant.ruleset,
            seed, variant.job,
          );
          const byPolicy = evaluatePoliciesFromBossStart(bossStart, policies);
          return {
            seed,
            encounterId: target.encounterId,
            ruleset: variant.ruleset,
            equipmentVersion,
            reached: true,
            standardLevel: standard.level,
            ...(standard.job ? { job: standard.job } : {}),
            enemyMaxHp: bossStart.combat.definition.maxHp,
            enemyAtk: bossStart.combat.definition.atk,
            enemyDef: bossStart.combat.definition.def,
            byPolicy,
          };
        }),
      );

      const summaryByPolicy = Object.fromEntries(
        policies.map(policy => [
          policy,
          summarizePolicyTrials(rows.map(r => r.byPolicy[policy])),
        ]),
      );

      const pairedDeltas = {};
      if (policies.includes('skill')) {
        for (const other of policies) {
          if (other === 'skill') continue;
          pairedDeltas[`skill_vs_${other}`] = summarizePairedPolicyDelta(rows, 'skill', other);
        }
      }

      byVariant[variant.id] = {
        id: variant.id,
        label: variant.label ?? variant.id,
        ruleset: variant.ruleset,
        hasBreakWeakPoint: hasNecromanceBreakWeakPoint(variant.ruleset),
        hasBossBreakF: hasNecromanceBossBreakF(variant.ruleset),
        breakWeakPointDamageBonusBps: variant.breakWeakPointDamageBonusBps ??
          openingBalanceForRegionEdition(variant.ruleset)?.breakWeakPoint?.damageBonusBps ?? 0,
        enemy: rows[0] ? { maxHp: rows[0].enemyMaxHp, atk: rows[0].enemyAtk, def: rows[0].enemyDef } : null,
        summaryByPolicy,
        pairedDeltas,
        rows,
      };
    }

    // Compute baseline-vs-candidate delta per policy when >= 2 variants exist.
    const variantDiffs = {};
    if (variants.length >= 2) {
      const base = byVariant[variants[0].id];
      for (const candVariant of variants.slice(1)) {
        const cand = byVariant[candVariant.id];
        const perPolicy = {};
        for (const policy of policies) {
          const baseBySeed = new Map(base.rows.map(r => [r.seed, r.byPolicy[policy]]));
          const candBySeed = new Map(cand.rows.map(r => [r.seed, r.byPolicy[policy]]));
          let baseWins = 0;
          let candWins = 0;
          const turnDeltas = [];
          for (const seed of seeds) {
            const b = baseBySeed.get(seed);
            const c = candBySeed.get(seed);
            if (!b || !c) continue;
            if (b.outcome === 'VICTORY') baseWins++;
            if (c.outcome === 'VICTORY') candWins++;
            if (b.outcome === 'VICTORY' && c.outcome === 'VICTORY') {
              turnDeltas.push(c.heroTurns - b.heroTurns);
            }
          }
          perPolicy[policy] = {
            baseWins,
            candWins,
            winRateDelta: seeds.length ? round4((candWins - baseWins) / seeds.length) : null,
            winRateDeltaPct: seeds.length ? `${(((candWins - baseWins) * 100) / seeds.length).toFixed(1)}pt` : 'N/A',
            victoryHeroTurnsDelta: summarizeNumericSpread(turnDeltas),
          };
        }
        variantDiffs[`${candVariant.id}_vs_${variants[0].id}`] = perPolicy;
      }
    }

    results.push({
      target,
      byVariant,
      variantDiffs,
    });
  }

  return {
    schemaVersion: COMPARE_POLICIES_SCHEMA_VERSION,
    mode: 'direct-standard',
    seeds: {
      list: [...seeds],
      count: seeds.length,
      start: seeds[0],
      end: seeds.at(-1),
    },
    policies: [...policies],
    variants: variants.map(v => ({
      id: v.id,
      label: v.label ?? v.id,
      ruleset: v.ruleset,
      ...(v.breakWeakPointDamageBonusBps !== undefined ? { breakWeakPointDamageBonusBps: v.breakWeakPointDamageBonusBps } : {}),
    })),
    elapsedMs: Math.round(performance.now() - started),
    results,
  };
}

function collectSummaryDirs(rootDir) {
  const abs = resolve(rootDir);
  const found = [];
  const walk = (dir, depth) => {
    if (!existsSync(dir)) return;
    // A local batch also contains intermediate trial/confirm shards. Its
    // manifest names the complete results, including pruned candidates.
    const manifest = join(dir, 'batch-summary.json');
    if (existsSync(manifest)) {
      const { entries } = JSON.parse(readFileSync(manifest, 'utf8'));
      if (!Array.isArray(entries) || !entries.length) throw new Error('Invalid batch entries in ' + manifest);
      for (const { targetId, candidateId } of entries) {
        if (![targetId, candidateId].every(id => typeof id === 'string' && /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(id))) {
          throw new Error('Invalid target or candidate ID in ' + manifest);
        }
        const entry = join(dir, 'entries', targetId, candidateId);
        if (!existsSync(join(entry, 'summary.json')) || !existsSync(join(entry, 'seeds.jsonl'))) {
          throw new Error('Missing merged result for ' + entry);
        }
        found.push(entry);
      }
      return;
    }
    if (existsSync(join(dir, 'summary.json')) && existsSync(join(dir, 'seeds.jsonl'))) {
      found.push(dir);
    }
    if (depth >= 4) return;
    // Downloading all Actions artifacts places the shards beside the merged
    // batch-summary directory, not under the local batch's manifest.
    const hasMergedArtifact = existsSync(join(dir, 'batch-summary', 'batch-summary.json'));
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (hasMergedArtifact && /^(trial|confirm)-shard-/.test(entry.name)) continue;
      if (entry.isDirectory() && !entry.name.startsWith('_')) {
        walk(join(dir, entry.name), depth + 1);
      }
    }
  };
  walk(abs, 0);
  return found.sort();
}

export function compareFromMeasurementDir(rootDir, { gear = 'budget-max', policies = null } = {}) {
  const dirs = collectSummaryDirs(rootDir);
  if (!dirs.length) {
    throw new Error(`No summary.json + seeds.jsonl outputs found under ${rootDir}`);
  }
  const byEncounter = new Map();
  for (const dir of dirs) {
    const summary = JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8'));
    const rows = readFileSync(join(dir, 'seeds.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(line => JSON.parse(line));
    if (rows.length !== summary.seeds.count || new Set(rows.map(r => r.seed)).size !== rows.length ||
        (summary.seeds.contiguous && rows.some((row, i) => row.seed !== summary.seeds.start + i))) {
      throw new Error('Incomplete or duplicate measurement seeds in ' + dir);
    }
    const encounterId = summary.target.encounterId;
    const usedPolicies = policies ?? summary.policies;
    const summaryByPolicy = Object.fromEntries(
      usedPolicies.map(policy => [
        policy,
        summarizePolicyTrials(rows.map(r => r.byGear?.[gear]?.byPolicy?.[policy])),
      ]),
    );
    const pairedDeltas = {};
    if (usedPolicies.includes('skill')) {
      for (const other of usedPolicies) {
        if (other === 'skill') continue;
        pairedDeltas[`skill_vs_${other}`] = summarizePairedPolicyDelta(rows, 'skill', other, gear);
      }
    }
    const variantKey = `${summary.version.rulesetVersion}${summary.tuning?.effectiveBreakWeakPoint ? `:wp${summary.tuning.effectiveBreakWeakPoint.damageBonusBps}` : ''}`;
    const job = summary.route?.standard?.job;
    const jobLabel = job ? ` / ${job.id} 星${job.stars} 魔神化${job.demon ? 'あり' : 'なし'}` : '';
    const noReachedSeeds = rows.length > 0 && rows.every(r => r.byGear?.[gear]?.reached === false);
    if (!byEncounter.has(encounterId)) byEncounter.set(encounterId, []);
    byEncounter.get(encounterId).push({
      id: variantKey,
      label: variantKey + jobLabel,
      ...(job ? { job } : {}),
      ...(summary.tuning?.effectiveBps ? { effectiveBps: summary.tuning.effectiveBps } : {}),
      noReachedSeeds,
      ruleset: summary.version.rulesetVersion,
      sourceDir: dir,
      seeds: summary.seeds,
      summaryByPolicy,
      pairedDeltas,
    });
  }
  return {
    schemaVersion: COMPARE_POLICIES_SCHEMA_VERSION,
    mode: 'from-measurement-dir',
    gear,
    results: [...byEncounter.entries()].map(([encounterId, variants]) => {
      // Keep existing keys for unambiguous reports. Jobs and HP/ATK sweeps
      // may share the same edition and weak point bonus.
      const counts = new Map();
      for (const { id } of variants) counts.set(id, (counts.get(id) ?? 0) + 1);
      const byVariant = Object.create(null);
      for (const variant of variants) {
        if (counts.get(variant.id) > 1) {
          const source = relative(rootDir, variant.sourceDir).split(sep).join('/');
          variant.id += '@' + encodeURIComponent(source);
          variant.label += ' / ' + source.replace(/[|\r\n]/g, ' ');
        }
        if (Object.hasOwn(byVariant, variant.id)) throw new Error('Duplicate measurement: ' + variant.id);
        if (variant.noReachedSeeds) variant.label += ' (到達ゼロ)';
        byVariant[variant.id] = variant;
      }
      const known = DEPTH2_PASSIVE_OUTPERFORMED_TARGETS.find(t => t.encounterId === encounterId);
      return {
        target: known ?? { id: encounterId, label: encounterId, encounterId },
        byVariant,
        variantDiffs: {},
      };
    }),
  };
}

export function buildGitHubActionsBatchSpec({
  ruleset = NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
  seedStart = 132,
  trialCount = 96,
  confirmCount = 96,
  stageMode = 'single',
  policies = DEFAULT_COMPARISON_POLICIES,
  weakPointCandidates = null,
  targets = DEPTH2_PASSIVE_OUTPERFORMED_TARGETS,
} = {}) {
  const editionEntry = regionEditionForVersion(ruleset);
  if (!editionEntry) {
    throw new Error(`Unknown region edition ruleset for batch spec: ${ruleset}`);
  }
  const { versions, balanceVersion } = editionEntry.edition;
  const planVersions = {
    supply: versions.supply,
    campaign: versions.campaign,
    equipment: versions.equipment,
    balance: balanceVersion,
  };
  const canOverrideWeakPoint = hasNecromanceBreakWeakPoint(ruleset);
  const candidates = Array.isArray(weakPointCandidates) && weakPointCandidates.length
    ? weakPointCandidates.map(bps => {
        if (!canOverrideWeakPoint) {
          throw new Error(`weakPointCandidates requires a ruleset with breakWeakPoint (got ${ruleset}).`);
        }
        return {
          id: `wp_${bps}`,
          overrides: { breakWeakPointDamageBonusBps: bps },
        };
      })
    : [{ id: 'canonical' }];

  return {
    defaults: {
      ruleset,
      planVersions,
      route: { mode: 'standard', gears: ['budget-max'] },
      policies: [...policies],
    },
    stage: {
      mode: stageMode,
      seedStart,
      trialCount,
      confirmCount,
    },
    targets: targets.map(t => ({
      id: t.id,
      encounterId: t.encounterId,
      bandPreset: 'normal',
      candidates,
    })),
  };
}

function fmtSpread(s) {
  if (!s || s.n === 0) return '-';
  return `${s.median} (平均${s.mean} / IQR ${s.iqr} / SD ${s.stddev} / ${s.min}-${s.max})`;
}

export function formatComparisonMarkdown(report) {
  const lines = [];
  lines.push('# ボス戦術比較レポート（同一到達・同一シード）');
  if (report.seeds) {
    lines.push(`- モード: ${report.mode} / シード: ${report.seeds.start}..${report.seeds.end} (${report.seeds.count}件) / 経過: ${report.elapsedMs ?? 0}ms`);
  }
  lines.push('');

  for (const entry of report.results) {
    const t = entry.target;
    const baseNote = t.publishedBaseline
      ? `（公開96シード参考: 受け身型 ${t.publishedBaseline.reactivePct}% vs 技能型 ${t.publishedBaseline.skillPct}%）`
      : '';
    lines.push(`## ${t.label} (${t.encounterId}) ${baseNote}`);
    lines.push('');
    lines.push('| 版 / 候補 | 型 | 勝率 (勝/到達) | Wilson 95% | 勝利ターン数 (中央値/平均/IQR/SD) | 予兆阻止回数 (平均/中央値/阻止率) | 弱点発動 (平均/追加ダメ平均) |');
    lines.push('| --- | --- | ---: | --- | --- | --- | --- |');
    for (const variant of Object.values(entry.byVariant)) {
      for (const [policy, stats] of Object.entries(variant.summaryByPolicy)) {
        const w = stats.wilson95
          ? `${(stats.wilson95.lower * 100).toFixed(1)}-${(stats.wilson95.upper * 100).toFixed(1)}%`
          : '-';
        const br = stats.breakRate !== null ? `${(stats.breakRate * 100).toFixed(1)}%` : '-';
        const intStr = `${stats.interrupts.mean ?? '-'} / ${stats.interrupts.median ?? '-'} (${br})`;
        const wpStr = `${stats.weakPointTriggers.mean ?? 0} / +${stats.meanWeakPointBonusDamage ?? 0}`;
        lines.push(
          `| ${variant.label} | ${policy} (${POLICY_LABELS[policy] ?? policy}) | ${stats.winRatePct} (${stats.wins}/${stats.reached}) | ${w} | ${fmtSpread(stats.victoryHeroTurns)} | ${intStr} | ${wpStr} |`,
        );
      }
    }
    lines.push('');
    lines.push('### 同一シード対比較（skill基準）');
    lines.push('');
    lines.push('| 版 / 候補 | 比較 | 勝率差 | 両勝 / skillのみ勝 / 比較のみ勝 / 両敗 | 勝利ターン差中央値 | 阻止回数差平均 |');
    lines.push('| --- | --- | ---: | --- | ---: | ---: |');
    for (const variant of Object.values(entry.byVariant)) {
      for (const delta of Object.values(variant.pairedDeltas ?? {})) {
        lines.push(
          `| ${variant.label} | ${delta.leftPolicy} vs ${delta.rightPolicy} | ${delta.winRateDeltaPct} | ${delta.bothWon} / ${delta.leftOnlyWon} / ${delta.rightOnlyWon} / ${delta.bothLost} | ${delta.victoryHeroTurnsDelta.median ?? '-'} | ${delta.interruptsDelta.mean ?? '-'} |`,
        );
      }
    }
    lines.push('');
  }
  return lines.join('\n') + '\n';
}

export function resolveEditionSummary(ruleset) {
  const entry = regionEditionForVersion(ruleset);
  if (!entry) return null;
  const { versions, balanceVersion } = entry.edition;
  return {
    supply: versions.supply,
    campaign: versions.campaign,
    equipment: versions.equipment,
    balance: balanceVersion,
    openingRulesDigest: NecromanceExecutionRules.binding(versions.supply).rulesDigest,
    equipmentRulesDigest: NecromanceExecutionRules.binding(versions.equipment).rulesDigest,
    hasBreakWeakPoint: hasNecromanceBreakWeakPoint(versions.supply),
    hasBossBreakF: hasNecromanceBossBreakF(versions.supply),
  };
}
