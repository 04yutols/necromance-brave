#!/usr/bin/env node
/**
 * Parallel Round 0 / Round 1 + wedge-spam invariant measurement for
 * Wedge / Break / Job Balance Redesign v0.1 Stage 1.
 *
 * Reuses buildDirectStandardBossStart (scripts/lib/compare-boss-policies.mjs)
 * and evaluateOpeningBalanceBattle (NecromanceOpeningBalanceAuditor.js).
 */

import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

import {
  NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_A_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_C_VERSION,
  NecromanceExecutionRules,
  necromanceFormTuningForVersion,
  wedgeRedesignForVersion,
} from '../packages/cardinal-engine/dist/index.js';
import {
  evaluateOpeningBalanceBattle,
  openingBalanceDistribution,
  openingBalanceWinRateInterval,
} from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js';
import { buildDirectStandardBossStart } from './lib/compare-boss-policies.mjs';

export const ROUND1_BOSSES = Object.freeze([
  Object.freeze({
    id: 'ag01',
    label: '職人の墓場01',
    role: '深度3入口（骸骨）',
    depth: 3,
    encounterId: 'ENC_ARTISAN_GRAVEYARD_AREA_01_BOSS',
    band: Object.freeze({ min: 0.30, max: 0.40, label: '一般・地域 30-40%' }),
  }),
  Object.freeze({
    id: 'ag07',
    label: '職人の墓場07',
    role: '深度3地域ボス（親方）',
    depth: 3,
    encounterId: 'ENC_ARTISAN_GRAVEYARD_AREA_07_BOSS',
    band: Object.freeze({ min: 0.30, max: 0.40, label: '一般・地域 30-40%' }),
  }),
  Object.freeze({
    id: 'd4boss',
    label: '深度4深度ボス「灰の巡礼者」',
    role: '深度4深度ボス',
    depth: 4,
    encounterId: 'ENC_NG_DEPTH_4_ASH_PILGRIM',
    band: Object.freeze({ min: 0.10, max: 0.25, label: '深度ボス 10-25%' }),
  }),
]);

export const ROUND1_JOBS = Object.freeze([
  Object.freeze({ id: 'WEDGE', label: '遅延楔師' }),
  Object.freeze({ id: 'BREAKER_KNIGHT', label: '破陣騎士' }),
]);

export const CANDIDATE_EDITIONS = Object.freeze([
  Object.freeze({ id: 'old_p0', label: '旧P0 (1.70.0)', ruleset: NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION }),
  Object.freeze({ id: 'cand_a', label: '候補A マイルド (1.71.0)', ruleset: NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_A_VERSION }),
  Object.freeze({ id: 'cand_b', label: '候補B 役割分離 (1.72.0)', ruleset: NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_VERSION }),
  Object.freeze({ id: 'cand_c', label: '候補C 強抑制 (1.73.0)', ruleset: NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_C_VERSION }),
]);

export const MODE_SPECS = Object.freeze({
  new_off: Object.freeze({ id: 'new_off', label: '発動なし(見送り)', demonFormMode: 'pass' }),
  new_job: Object.freeze({ id: 'new_job', label: '割込+職別技', demonFormMode: 'auto' }),
  wedge_spam: Object.freeze({ id: 'wedge_spam', label: '楔連打ストレス', demonFormMode: 'wedge-spam' }),
});

function round2(v) {
  return v === null || v === undefined || !Number.isFinite(v) ? null : Number(v.toFixed(2));
}
function round4(v) {
  return v === null || v === undefined || !Number.isFinite(v) ? null : Number(v.toFixed(4));
}
function meanOf(values) {
  return values.length ? round2(values.reduce((a, b) => a + b, 0) / values.length) : null;
}
function medianOf(values) {
  return values.length ? round2(openingBalanceDistribution(values).median) : null;
}
function p90Of(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * 0.9;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  const val = lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  return round2(val);
}

function isDisruptionAbility(abilityId) {
  if (typeof abilityId !== 'string') return false;
  return abilityId === 'NRA_DEMON_JOB_ECLIPSE_WEDGE' ||
    abilityId === 'NRA_BIND' ||
    abilityId === 'NRA_BINDING' ||
    abilityId === 'NRA_COUNTER_ORDER' ||
    abilityId === 'NRA_DISRUPT' ||
    abilityId === 'NRA_ADHERE' ||
    abilityId.endsWith('_WEDGE');
}

export function analyzeBattleTrial(bossStart, policy, demonFormMode, includeOmenDetails = false) {
  const { end, outcome, error, metrics } = evaluateOpeningBalanceBattle(
    bossStart,
    policy,
    undefined,
    false,
    false,
    { demonFormMode },
  );
  const heroId = bossStart.identity.protagonistId;
  const enemyId = bossStart.combat.participants.find(p => p.role === 'ENEMY').id;
  const ruleset = bossStart.rules.rulesetVersion;
  const wr = wedgeRedesignForVersion(ruleset);
  const battleEvents = end.events.outbox.filter(e => e.seq >= bossStart.events.nextSeq);

  const omens = [];
  let curOmen = null;
  let directHitsTotal = 0;
  let directHeroHits = 0;
  let directHeroDamage = 0;
  let directUndeadHits = 0;
  let directUndeadDamage = 0;
  let heavyHitsTotal = 0;
  let heavyHeroHits = 0;
  let heavyHeroDamage = 0;
  let heavyUndeadHits = 0;
  let heavyUndeadDamage = 0;
  let nonOmenWedgeCount = 0;
  let nonOmenDelayTotal = 0;
  let totalDelayApplied = 0;
  let totalGaugeFromWedge = 0;
  let delayCappedTotal = 0;
  let wedgeOnlyBreaks = 0;
  let omenBrokenCount = 0;
  let omenResolvedCount = 0;
  let omenEndedWithBattleCount = 0;
  let extraAllyAttacksAfterW = 0;
  let invariantViolations = [];
  const abilityCounts = {};

  for (const e of battleEvents) {
    const p = e.payload ?? {};
    if (e.kind === 'ENEMY_PREPARED') {
      const initialW = typeof p.initialWindup === 'number' ? p.initialWindup : (p.resolveAt - e.encounterCount);
      const initialG = typeof p.initialBreakThreshold === 'number' ? p.initialBreakThreshold : (p.breakThreshold ?? 0);
      curOmen = {
        omenId: p.omenId ?? `omen_${omens.length + 1}`,
        startCount: e.encounterCount,
        initialW,
        initialResolveAt: p.resolveAt,
        currentResolveAt: p.resolveAt,
        initialG,
        target: p.targetId === heroId ? 'HERO' : 'UNDEAD',
        disruptions: [],
        allyAttacksBeforeW: 0,
        allyAttacksAfterW: 0,
        damageGaugeTotal: 0,
        wedgeGaugeTotal: 0,
        brokenBy: null,
        resolvedHit: null,
        status: 'ACTIVE',
      };
      omens.push(curOmen);
    } else if (e.kind === 'BOSS_INTENT_BROKEN' && curOmen) {
      curOmen.brokenBy = {
        actor: p.sourceActorId === heroId ? 'HERO' : 'UNDEAD',
        abilityId: p.abilityId,
        count: e.encounterCount,
        gauge: p.breakGauge,
      };
      curOmen.status = 'BROKEN';
      omenBrokenCount++;
      if (isDisruptionAbility(p.abilityId) && curOmen.damageGaugeTotal === 0) {
        wedgeOnlyBreaks++;
      }
    } else if (e.kind === 'ACTION_RESOLVED') {
      if (typeof p.abilityId === 'string') {
        abilityCounts[p.abilityId] = (abilityCounts[p.abilityId] ?? 0) + 1;
      }
      if (p.actorId === enemyId) {
        if (p.abilityId === 'ENEMY_ATTACK') {
          directHitsTotal++;
          if (p.targetId === heroId) {
            directHeroHits++;
            directHeroDamage += p.damage ?? 0;
          } else {
            directUndeadHits++;
            directUndeadDamage += p.damage ?? 0;
          }
        } else if (p.abilityId === 'HEAVY' || p.abilityId === 'HEX') {
          heavyHitsTotal++;
          if (p.targetId === heroId) {
            heavyHeroHits++;
            heavyHeroDamage += p.damage ?? 0;
          } else {
            heavyUndeadHits++;
            heavyUndeadDamage += p.damage ?? 0;
          }
          if (curOmen) {
            curOmen.resolvedHit = { target: p.targetId === heroId ? 'HERO' : 'UNDEAD', dmg: p.damage ?? 0, count: e.encounterCount };
            curOmen.status = 'RESOLVED';
            omenResolvedCount++;
            curOmen = null;
          }
        } else if (p.abilityId === 'SKIP' && p.brokenFrom) {
          curOmen = null;
        }
      } else {
        const delayApplied = typeof p.delayApplied === 'number' ? p.delayApplied : 0;
        const gaugeApplied = typeof p.gaugeApplied === 'number' ? p.gaugeApplied : 0;
        const nonOmenDelay = typeof p.nonOmenDelayApplied === 'number' ? p.nonOmenDelayApplied : 0;
        if (p.delayCapped === true) delayCappedTotal++;
        if (isDisruptionAbility(p.abilityId)) {
          if (curOmen && curOmen.status === 'ACTIVE') {
            const isEclipse = p.abilityId === 'NRA_DEMON_JOB_ECLIPSE_WEDGE';
            const rec = {
              count: e.encounterCount,
              actor: p.actorId === heroId ? 'HERO' : 'UNDEAD',
              abilityId: p.abilityId,
              delayApplied,
              gaugeApplied,
              frenzyDelayBlocked: p.frenzyDelayBlocked === true,
              delayCapped: p.delayCapped === true,
              effective: p.effective === true,
            };
            curOmen.disruptions.push(rec);
            curOmen.currentResolveAt += delayApplied;
            curOmen.wedgeGaugeTotal += gaugeApplied;
            totalDelayApplied += delayApplied;
            totalGaugeFromWedge += gaugeApplied;

            if (wr) {
              // Check strict redesign invariants on every disruption event
              if (curOmen.disruptions.length > wr.sharedOmenDisruptionCap) {
                invariantViolations.push(`OMEN_CAP_EXCEEDED:${curOmen.omenId}:count=${curOmen.disruptions.length}`);
              }
              const maxWDelay = isEclipse
                ? Math.min(Math.floor(curOmen.initialW * wr.eclipseWedge.maxDelayWindupRatioBps / 10000), wr.eclipseWedge.maxDelayCounts)
                : Math.min(Math.floor(curOmen.initialW * wr.normalWedge.maxDelayWindupRatioBps / 10000), wr.normalWedge.maxDelayCounts);
              if (delayApplied > maxWDelay) {
                invariantViolations.push(`DELAY_CAP_EXCEEDED:${p.abilityId}:${delayApplied}>${maxWDelay}`);
              }
              const maxG = isEclipse
                ? Math.floor(curOmen.initialG * wr.eclipseWedge.gaugeRatioBps / 10000)
                : Math.floor(curOmen.initialG * wr.normalWedge.maxGaugeRatioBps / 10000);
              if (gaugeApplied > maxG) {
                invariantViolations.push(`GAUGE_CAP_EXCEEDED:${p.abilityId}:${gaugeApplied}>${maxG}`);
              }
              if (delayApplied <= 0 && gaugeApplied <= 0) {
                invariantViolations.push(`ZERO_EFFECT_ALLOWED:${p.abilityId}`);
              }
            }
          } else {
            nonOmenWedgeCount++;
            nonOmenDelayTotal += nonOmenDelay || delayApplied;
          }
        } else if (curOmen && curOmen.status === 'ACTIVE' && (p.damage ?? 0) > 0) {
          curOmen.damageGaugeTotal += p.damage ?? 0;
          if (e.encounterCount <= curOmen.initialResolveAt) curOmen.allyAttacksBeforeW++;
          else {
            curOmen.allyAttacksAfterW++;
            extraAllyAttacksAfterW++;
          }
        }
      }
    }
  }
  if (curOmen && curOmen.status === 'ACTIVE') {
    curOmen.status = 'BATTLE_ENDED';
    omenEndedWithBattleCount++;
  }

  const ctrlMetrics = end.combat?.control?.metrics;
  const heroRes = end.inventory.resourcesByOwner[heroId];
  const heroEndHp = heroRes?.hp ?? 0;
  const heroEndSp = heroRes?.sp ?? 0;
  const activations = battleEvents.filter(
    e => e.kind === 'FORM_CHANGED' && e.payload?.before?.kind === 'READY' && e.payload?.after?.kind === 'ACTIVE',
  ).length;
  const activationSp = necromanceFormTuningForVersion(ruleset).activationSp;
  const heroActionSp = battleEvents
    .filter(e => e.kind === 'ACTION_RESOLVED' && e.payload?.actorId === heroId && typeof e.payload?.spCost === 'number')
    .reduce((sum, e) => sum + e.payload.spCost, 0);

  return {
    outcome,
    ...(error ? { error } : {}),
    ctb: metrics.ctb,
    heroTurns: ctrlMetrics?.heroOpportunities ?? 0,
    totalActions: end.combat?.actionCount ?? 0,
    heroDamage: metrics.heroDamage,
    heroMaxHp: metrics.heroMaxHp,
    heroDamageRatio: metrics.heroMaxHp > 0 ? round4(metrics.heroDamage / metrics.heroMaxHp) : 0,
    partyDamage: metrics.partyDamage,
    partyMaxHp: metrics.partyMaxHp,
    partyDamageRatio: metrics.partyMaxHp > 0 ? round4(metrics.partyDamage / metrics.partyMaxHp) : 0,
    heroEndHp,
    heroEndSp,
    heroSpSpent: heroActionSp + activations * activationSp,
    frenzyMaxStage: ctrlMetrics?.frenzyMaxStage ?? 0,
    frenzyTickDamage: ctrlMetrics?.frenzyTickDamage ?? 0,
    preventedDamage: ctrlMetrics?.prevented ?? 0,
    dispersed: ctrlMetrics?.dispersed ?? 0,
    omensStarted: omens.length,
    omenBrokenCount,
    omenResolvedCount,
    omenEndedWithBattleCount,
    wedgeOnlyBreaks,
    extraAllyAttacksAfterW,
    totalDelayApplied,
    totalGaugeFromWedge,
    delayCappedTotal,
    directHitsTotal,
    directHeroHits,
    directHeroDamage,
    directUndeadHits,
    directUndeadDamage,
    heavyHitsTotal,
    heavyHeroHits,
    heavyHeroDamage,
    heavyUndeadHits,
    heavyUndeadDamage,
    nonOmenWedgeCount,
    nonOmenDelayTotal,
    activations,
    eclipseWedgeUses: abilityCounts.NRA_DEMON_JOB_ECLIPSE_WEDGE ?? 0,
    riftGreatswordUses: abilityCounts.NRA_DEMON_JOB_RIFT_GREATSWORD ?? 0,
    invariantViolations,
    ...(includeOmenDetails ? { omens } : {}),
  };
}

function summarizeTrials(trials) {
  const n = trials.length;
  const wins = trials.filter(t => t.outcome === 'VICTORY').length;
  const victories = trials.filter(t => t.outcome === 'VICTORY');
  const wilson = openingBalanceWinRateInterval(wins, n);
  const totalOmens = trials.reduce((s, t) => s + t.omensStarted, 0);
  const totalBroken = trials.reduce((s, t) => s + t.omenBrokenCount, 0);
  const totalResolved = trials.reduce((s, t) => s + t.omenResolvedCount, 0);
  const totalEnded = trials.reduce((s, t) => s + t.omenEndedWithBattleCount, 0);
  const totalWedgeOnly = trials.reduce((s, t) => s + t.wedgeOnlyBreaks, 0);
  const violations = trials.flatMap(t => t.invariantViolations ?? []);

  return {
    n,
    wins,
    defeats: trials.filter(t => t.outcome === 'DEFEAT').length,
    aborts: trials.filter(t => t.outcome === 'ABORT').length,
    errors: trials.filter(t => t.outcome === 'ERROR').length,
    winRate: n ? round4(wins / n) : null,
    winRatePct: n ? `${((100 * wins) / n).toFixed(1)}%` : 'N/A',
    wilson95: wilson ? { lower: round4(wilson.lower), upper: round4(wilson.upper) } : null,
    totalOmens,
    totalBroken,
    totalResolved,
    totalEndedWithBattle: totalEnded,
    breakRate: totalOmens > 0 ? round4(totalBroken / totalOmens) : null,
    breakRatePct: totalOmens > 0 ? `${((100 * totalBroken) / totalOmens).toFixed(1)}%` : 'N/A',
    wedgeOnlyBreaks: totalWedgeOnly,
    delayAppliedMean: meanOf(trials.map(t => t.totalDelayApplied)),
    wedgeGaugeMean: meanOf(trials.map(t => t.totalGaugeFromWedge)),
    extraAllyAttacksAfterWMean: meanOf(trials.map(t => t.extraAllyAttacksAfterW)),
    directHitsMean: meanOf(trials.map(t => t.directHitsTotal)),
    directHeroHitsMean: meanOf(trials.map(t => t.directHeroHits)),
    directHeroDmgMean: meanOf(trials.map(t => t.directHeroDamage)),
    directUndeadDmgMean: meanOf(trials.map(t => t.directUndeadDamage)),
    heavyHitsMean: meanOf(trials.map(t => t.heavyHitsTotal)),
    heavyHeroDmgMean: meanOf(trials.map(t => t.heavyHeroDamage)),
    heroDmgMedian: medianOf(trials.map(t => t.heroDamage)),
    heroDmgP90: p90Of(trials.map(t => t.heroDamage)),
    heroDmgRatioMedian: round4(openingBalanceDistribution(trials.map(t => t.heroDamageRatio)).median),
    heroZeroDmgCount: trials.filter(t => t.heroDamage === 0).length,
    partyDmgMedian: medianOf(trials.map(t => t.partyDamage)),
    partyDmgRatioMedian: round4(openingBalanceDistribution(trials.map(t => t.partyDamageRatio)).median),
    victoryTurnsMedian: medianOf(victories.map(t => t.heroTurns)),
    victoryTurnsP90: p90Of(victories.map(t => t.heroTurns)),
    victoryCtbMedian: medianOf(victories.map(t => t.ctb)),
    allTurnsMedian: medianOf(trials.map(t => t.heroTurns)),
    allCtbMedian: medianOf(trials.map(t => t.ctb)),
    frenzyRatePct: n ? `${((100 * trials.filter(t => t.frenzyMaxStage > 0).length) / n).toFixed(1)}%` : 'N/A',
    heroEndSpMedian: medianOf(trials.map(t => t.heroEndSp)),
    activationsMean: meanOf(trials.map(t => t.activations)),
    eclipseWedgeMean: meanOf(trials.map(t => t.eclipseWedgeUses)),
    riftGreatswordMean: meanOf(trials.map(t => t.riftGreatswordUses)),
    nonOmenWedgeTotal: trials.reduce((s, t) => s + t.nonOmenWedgeCount, 0),
    delayCappedTotal: trials.reduce((s, t) => s + t.delayCappedTotal, 0),
    invariantViolationCount: violations.length,
    sampleViolations: violations.slice(0, 10),
  };
}

function evaluateTask(task) {
  const { boss, jobId, edition, modeId, policy, seeds, stars, includeOmenDetails } = task;
  const mode = MODE_SPECS[modeId];
  const trials = [];
  let meta = null;
  for (const seed of seeds) {
    const { save: bossStart, standard, equipmentVersion } = buildDirectStandardBossStart(
      boss.encounterId,
      edition.ruleset,
      seed,
      { id: jobId, stars, demon: true },
    );
    if (!meta) {
      const hero = bossStart.combat.participants.find(p => p.role === 'PROTAGONIST');
      const enemy = bossStart.combat.participants.find(p => p.role === 'ENEMY');
      meta = {
        level: standard.level,
        equipmentVersion,
        loadout: standard.loadout,
        rulesDigest: NecromanceExecutionRules.binding(edition.ruleset).rulesDigest,
        heroStats18: hero.stats18,
        enemyStats: { maxHp: enemy.stats.maxHp, atk: enemy.stats.atk, def: enemy.stats.def, agi: enemy.stats.agi },
      };
    }
    trials.push({ seed, ...analyzeBattleTrial(bossStart, policy, mode.demonFormMode, includeOmenDetails) });
  }
  const keyHash = createHash('sha256')
    .update(JSON.stringify({ boss: boss.id, jobId, edition: edition.id, ruleset: edition.ruleset, modeId, policy, seeds, stars }))
    .digest('hex')
    .slice(0, 16);
  return {
    keyHash,
    bossId: boss.id,
    encounterId: boss.encounterId,
    jobId,
    editionId: edition.id,
    ruleset: edition.ruleset,
    modeId,
    policy,
    stars,
    meta,
    summary: summarizeTrials(trials),
    trials,
  };
}

async function runTasksInParallel(tasks, workers) {
  const actualWorkers = Math.min(workers, tasks.length);
  if (actualWorkers <= 1) return tasks.map(evaluateTask);
  const results = new Array(tasks.length);
  let nextIdx = 0;
  let done = 0;
  const workerPath = fileURLToPath(import.meta.url);
  await new Promise((resolveAll, rejectAll) => {
    let active = 0;
    let failed = false;
    for (let w = 0; w < actualWorkers; w++) {
      const child = fork(workerPath, ['--worker'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
      active++;
      const dispatch = () => {
        if (failed) return;
        if (nextIdx >= tasks.length) {
          child.send({ type: 'exit' });
          return;
        }
        const idx = nextIdx++;
        child.send({ type: 'task', idx, task: tasks[idx] });
      };
      child.on('message', msg => {
        if (msg.type === 'result') {
          results[msg.idx] = msg.result;
          done++;
          if (done % 10 === 0 || done === tasks.length) {
            process.stderr.write(`[round01] ${done}/${tasks.length} tasks done\n`);
          }
          dispatch();
        } else if (msg.type === 'error') {
          failed = true;
          rejectAll(new Error(msg.error));
        }
      });
      child.on('error', err => { if (!failed) { failed = true; rejectAll(err); } });
      child.on('exit', code => {
        active--;
        if (code !== 0 && !failed) { failed = true; rejectAll(new Error(`Worker exited ${code}`)); }
        else if (active === 0 && !failed) resolveAll();
      });
      dispatch();
    }
  });
  return results;
}

if (process.argv.includes('--worker') && process.send) {
  process.on('message', msg => {
    if (msg.type === 'exit') process.exit(0);
    if (msg.type === 'task') {
      try {
        process.send({ type: 'result', idx: msg.idx, result: evaluateTask(msg.task) });
      } catch (err) {
        process.send({ type: 'error', error: err?.stack ?? String(err) });
      }
    }
  });
} else if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const flag = (name, def) => {
    const idx = args.indexOf(`--${name}`);
    return idx >= 0 && args[idx + 1] ? args[idx + 1] : def;
  };
  const outDir = resolve(flag('output', 'dist/necromance-verification/wedge-redesign-round01'));
  const workers = Number(flag('workers', String(Math.max(1, availableParallelism()))));
  const seedStart = Number(flag('seed-start', '132'));
  const seedCount = Number(flag('seed-count', '24'));
  const stars = Number(flag('stars', '2'));
  const seeds = Array.from({ length: seedCount }, (_, i) => seedStart + i);
  const round0Seeds = [seedStart, seedStart + 1, seedStart + 2];
  mkdirSync(outDir, { recursive: true });

  // Build Round 1 tasks:
  // 1) Mandatory Round 1 core: 3 bosses x 2 jobs x 2 modes (new_off/new_job) x 4 editions x 24 seeds x reactive = 1,152 battles
  // 2) Diagnostic skill reference: 3 bosses x 2 jobs x 1 mode (new_job) x 4 editions x 24 seeds x skill = 576 battles
  // 3) Wedge-spam stress test: 3 bosses x WEDGE x 1 mode (wedge_spam) x 4 editions x 24 seeds x reactive = 288 battles
  // 4) Round 0 detailed trace: ag01/d4boss x WEDGE x (new_off/new_job) x (old_p0/cand_b) x 3 seeds x (reactive/skill) = 48 battles
  const tasks = [];
  for (const boss of ROUND1_BOSSES) {
    for (const job of ROUND1_JOBS) {
      for (const edition of CANDIDATE_EDITIONS) {
        for (const modeId of ['new_off', 'new_job']) {
          tasks.push({ group: 'round1_reactive', boss, jobId: job.id, edition, modeId, policy: 'reactive', seeds, stars, includeOmenDetails: false });
        }
        tasks.push({ group: 'round1_skill_ref', boss, jobId: job.id, edition, modeId: 'new_job', policy: 'skill', seeds, stars, includeOmenDetails: false });
      }
    }
    for (const edition of CANDIDATE_EDITIONS) {
      tasks.push({ group: 'wedge_spam', boss, jobId: 'WEDGE', edition, modeId: 'wedge_spam', policy: 'reactive', seeds, stars, includeOmenDetails: false });
    }
  }
  const round0Tasks = [];
  for (const boss of ROUND1_BOSSES.filter(b => b.id === 'ag01' || b.id === 'd4boss')) {
    for (const edition of CANDIDATE_EDITIONS.filter(e => e.id === 'old_p0' || e.id === 'cand_b')) {
      for (const modeId of ['new_off', 'new_job']) {
        for (const policy of ['reactive', 'skill']) {
          round0Tasks.push({ group: 'round0', boss, jobId: 'WEDGE', edition, modeId, policy, seeds: round0Seeds, stars, includeOmenDetails: true });
        }
      }
    }
  }

  const allTasks = [...tasks, ...round0Tasks];
  const started = performance.now();
  process.stderr.write(`[round01] Running ${allTasks.length} tasks on ${workers} workers...\n`);
  const allResults = await runTasksInParallel(allTasks, workers);
  const elapsedMs = Math.round(performance.now() - started);

  const tagged = allResults.map((r, i) => ({ group: allTasks[i].group, ...r }));
  const round1Reactive = tagged.filter(r => r.group === 'round1_reactive');
  const round1SkillRef = tagged.filter(r => r.group === 'round1_skill_ref');
  const wedgeSpam = tagged.filter(r => r.group === 'wedge_spam');
  const round0 = tagged.filter(r => r.group === 'round0');

  // Write JSON artifacts
  const stripTrials = rows => rows.map(({ trials, ...rest }) => rest);
  writeFileSync(resolve(outDir, 'summary.json'), JSON.stringify({
    schemaVersion: '1.0.0',
    measuredAt: new Date().toISOString(),
    elapsedMs,
    workers,
    stars,
    seeds: { start: seedStart, count: seedCount, end: seedStart + seedCount - 1 },
    bosses: ROUND1_BOSSES,
    jobs: ROUND1_JOBS,
    editions: CANDIDATE_EDITIONS,
    round1Reactive: stripTrials(round1Reactive),
    round1SkillRef: stripTrials(round1SkillRef),
    wedgeSpam: stripTrials(wedgeSpam),
  }, null, 2) + '\n');

  writeFileSync(resolve(outDir, 'round0.json'), JSON.stringify({
    schemaVersion: '1.0.0',
    measuredAt: new Date().toISOString(),
    seeds: round0Seeds,
    results: round0,
  }, null, 2) + '\n');

  // Write CSV table for Round 1 + skill ref + wedge_spam
  const csvHeader = [
    'group', 'bossId', 'jobId', 'editionId', 'ruleset', 'modeId', 'policy', 'n', 'wins', 'winRatePct',
    'ciLower', 'ciUpper', 'breakRatePct', 'totalOmens', 'totalBroken', 'totalResolved', 'wedgeOnlyBreaks',
    'delayAppliedMean', 'wedgeGaugeMean', 'extraAllyAtkAfterWMean', 'directHitsMean', 'directHeroDmgMean',
    'directUndeadDmgMean', 'heavyHitsMean', 'heavyHeroDmgMean', 'heroDmgMedian', 'heroDmgP90',
    'heroZeroDmgCount', 'partyDmgMedian', 'victoryTurnsMedian', 'frenzyRatePct', 'invariantViolations', 'keyHash',
  ];
  const csvLines = [csvHeader.join(',')];
  for (const r of [...round1Reactive, ...round1SkillRef, ...wedgeSpam]) {
    const s = r.summary;
    csvLines.push([
      r.group, r.bossId, r.jobId, r.editionId, r.ruleset, r.modeId, r.policy, s.n, s.wins, s.winRatePct,
      s.wilson95 ? `${(s.wilson95.lower * 100).toFixed(1)}%` : '',
      s.wilson95 ? `${(s.wilson95.upper * 100).toFixed(1)}%` : '',
      s.breakRatePct, s.totalOmens, s.totalBroken, s.totalResolved, s.wedgeOnlyBreaks,
      s.delayAppliedMean ?? '', s.wedgeGaugeMean ?? '', s.extraAllyAttacksAfterWMean ?? '',
      s.directHitsMean ?? '', s.directHeroDmgMean ?? '', s.directUndeadDmgMean ?? '',
      s.heavyHitsMean ?? '', s.heavyHeroDmgMean ?? '', s.heroDmgMedian ?? '', s.heroDmgP90 ?? '',
      s.heroZeroDmgCount, s.partyDmgMedian ?? '', s.victoryTurnsMedian ?? '', s.frenzyRatePct,
      s.invariantViolationCount, r.keyHash,
    ].join(','));
  }
  writeFileSync(resolve(outDir, 'round1-summary.csv'), csvLines.join('\n') + '\n');

  const totalErrors = [...round1Reactive, ...round1SkillRef, ...wedgeSpam, ...round0].reduce((s, r) => s + r.summary.errors, 0);
  const totalAborts = [...round1Reactive, ...round1SkillRef, ...wedgeSpam, ...round0].reduce((s, r) => s + r.summary.aborts, 0);
  const totalViolations = [...round1Reactive, ...round1SkillRef, ...wedgeSpam, ...round0].reduce((s, r) => s + r.summary.invariantViolationCount, 0);
  console.log(JSON.stringify({
    outDir,
    elapsedMs,
    workers,
    round1ReactiveBattles: round1Reactive.length * seedCount,
    round1SkillRefBattles: round1SkillRef.length * seedCount,
    wedgeSpamBattles: wedgeSpam.length * seedCount,
    round0Battles: round0.length * round0Seeds.length,
    totalBattles: (round1Reactive.length + round1SkillRef.length + wedgeSpam.length) * seedCount + round0.length * round0Seeds.length,
    totalErrors,
    totalAborts,
    totalViolations,
  }, null, 2));
}
