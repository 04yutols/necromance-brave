#!/usr/bin/env node
/**
 * Parallel representative battle measurement for Demon Form Rework P0 (Stage 3).
 *
 * Compares on identical seed, equipment, level, mastery, and boss:
 *   - legacy_off: 1.69.0, demon: false (no demon form)
 *   - legacy_on:  1.69.0, demon: true  (common demon skills, own-turn activation)
 *   - new_off:    1.70.0, demon: true, demonFormMode='pass' (FORM_WINDOW pass / no activation)
 *   - new_job:    1.70.0, demon: true, demonFormMode='auto' (interrupt + job-specific skills)
 *   - new_common: 1.70.0, demon: true, demonFormMode='common-only' (interrupt + common demon skills)
 *   - new_wedge_spam (optional): 1.70.0, demon: true, demonFormMode='wedge-spam' (delay-cap stress check)
 *
 * Records: win rate, victory turns/actions/CTB, damage taken, SP, break rate,
 * activation frequency, demon interrupt count, and job-skill telemetry.
 */

import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

import {
  NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION,
  necromanceFormTuningForVersion,
} from '../packages/cardinal-engine/dist/index.js';
import {
  evaluateOpeningBalanceBattle,
  openingBalanceDistribution,
  openingBalanceWinRateInterval,
} from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js';
import { buildDirectStandardBossStart } from './lib/compare-boss-policies.mjs';

export const LEGACY_VERSION = 'NB-SUPPLY-CONTACT-1.69.0';
export const TRIAL_VERSION = NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION;

export const REPRESENTATIVE_BOSSES = Object.freeze([
  Object.freeze({
    id: 'ag01',
    label: '職人の墓場01',
    role: '深度3入口（骸骨）',
    depth: 3,
    encounterId: 'ENC_ARTISAN_GRAVEYARD_AREA_01_BOSS',
    band: Object.freeze({ min: 0.30, max: 0.40, label: '技能型 30-40%' }),
  }),
  Object.freeze({
    id: 'ag02',
    label: '職人の墓場02',
    role: '深度3通常（高防鎧）',
    depth: 3,
    encounterId: 'ENC_ARTISAN_GRAVEYARD_AREA_02_BOSS',
    band: Object.freeze({ min: 0.30, max: 0.40, label: '技能型 30-40%' }),
  }),
  Object.freeze({
    id: 'ag07',
    label: '職人の墓場07',
    role: '深度3地域ボス（親方）',
    depth: 3,
    encounterId: 'ENC_ARTISAN_GRAVEYARD_AREA_07_BOSS',
    band: Object.freeze({ min: 0.30, max: 0.40, label: '技能型 30-40%' }),
  }),
  Object.freeze({
    id: 'da07',
    label: '魔神の祭壇07',
    role: '深度3終盤地域ボス（祭壇の主）',
    depth: 3,
    encounterId: 'ENC_DEMON_ALTAR_AREA_07_BOSS',
    band: Object.freeze({ min: 0.30, max: 0.40, label: '技能型 30-40%' }),
  }),
  Object.freeze({
    id: 'd3boss',
    label: '深度3深度ボス「継承者」',
    role: '深度3深度ボス',
    depth: 3,
    encounterId: 'ENC_DA_DEPTH_3_SUCCESSOR',
    band: Object.freeze({ min: 0.10, max: 0.25, label: '技能型 10-25%' }),
  }),
  Object.freeze({
    id: 'ap04',
    label: '灰の巡礼路04',
    role: '深度4中ボス（亡霊）',
    depth: 4,
    encounterId: 'ENC_ASH_PILGRIM_ROAD_AREA_04_BOSS',
    band: Object.freeze({ min: 0.30, max: 0.40, label: '技能型 30-40%' }),
  }),
  Object.freeze({
    id: 'd4boss',
    label: '深度4深度ボス「灰の巡礼者」',
    role: '深度4深度ボス',
    depth: 4,
    encounterId: 'ENC_NG_DEPTH_4_ASH_PILGRIM',
    band: Object.freeze({ min: 0.10, max: 0.25, label: '技能型 10-25%' }),
  }),
]);

export const FOUR_TRIAL_JOBS = Object.freeze([
  Object.freeze({ id: 'BREAKER_KNIGHT', label: '破陣騎士', role: '攻撃/ブレイク型' }),
  Object.freeze({ id: 'HEALER', label: '護りの治癒師', role: '耐久/回復型' }),
  Object.freeze({ id: 'WEDGE', label: '遅延楔師', role: '遅延型' }),
  Object.freeze({ id: 'SOUL_MARSHAL', label: '冥将', role: '死霊型' }),
]);

export const MODE_SPECS = Object.freeze({
  legacy_off: Object.freeze({
    id: 'legacy_off',
    label: '旧版 1.69.0 / 発動なし',
    ruleset: LEGACY_VERSION,
    demon: false,
    demonFormMode: 'auto',
  }),
  legacy_on: Object.freeze({
    id: 'legacy_on',
    label: '旧版 1.69.0 / 共通魔神技',
    ruleset: LEGACY_VERSION,
    demon: true,
    demonFormMode: 'auto',
  }),
  new_off: Object.freeze({
    id: 'new_off',
    label: '新版 1.70.0 / 見送り(発動なし)',
    ruleset: TRIAL_VERSION,
    demon: true,
    demonFormMode: 'pass',
  }),
  new_job: Object.freeze({
    id: 'new_job',
    label: '新版 1.70.0 / 割込+職別技',
    ruleset: TRIAL_VERSION,
    demon: true,
    demonFormMode: 'auto',
  }),
  new_common: Object.freeze({
    id: 'new_common',
    label: '新版 1.70.0 / 割込+旧共通技',
    ruleset: TRIAL_VERSION,
    demon: true,
    demonFormMode: 'common-only',
  }),
  new_wedge_spam: Object.freeze({
    id: 'new_wedge_spam',
    label: '新版 1.70.0 / 遅延連打検証',
    ruleset: TRIAL_VERSION,
    demon: true,
    demonFormMode: 'wedge-spam',
  }),
});

export const DEFAULT_MODES = Object.freeze(['legacy_off', 'legacy_on', 'new_off', 'new_job', 'new_common']);
export const DEFAULT_POLICIES = Object.freeze(['skill', 'reactive', 'guard', 'spam']);

function round2(v) {
  return v === null || v === undefined || !Number.isFinite(v) ? null : Number(v.toFixed(2));
}

function round4(v) {
  return v === null || v === undefined || !Number.isFinite(v) ? null : Number(v.toFixed(4));
}

function meanOf(values) {
  if (!values.length) return null;
  return round2(values.reduce((acc, v) => acc + v, 0) / values.length);
}

function medianOf(values) {
  if (!values.length) return null;
  return round2(openingBalanceDistribution(values).median);
}

export function extractBattleTrialRecord(bossStart, policy, demonFormMode) {
  const { end, outcome, error, metrics } = evaluateOpeningBalanceBattle(
    bossStart,
    policy,
    undefined,
    false,
    false,
    { demonFormMode },
  );
  const heroId = bossStart.identity.protagonistId;
  const battleEvents = end.events.outbox.filter(e => e.seq >= bossStart.events.nextSeq);
  const actionEvents = battleEvents.filter(e => e.kind === 'ACTION_RESOLVED');
  const formChanged = battleEvents.filter(e => e.kind === 'FORM_CHANGED');
  const activations = formChanged.filter(
    e => e.payload?.before?.kind === 'READY' && e.payload?.after?.kind === 'ACTIVE',
  );
  const interruptActivations = activations.filter(e => e.payload?.interrupted === true);
  const interruptOmen = interruptActivations.filter(e => e.payload?.trigger === 'OMEN_BEFORE_RESOLVE').length;
  const interruptReady = interruptActivations.filter(e => e.payload?.trigger === 'READY_BEFORE_AUTO').length;
  const ownTurnActivations = activations.length - interruptActivations.length;
  const formWindowsOpened = battleEvents.filter(e => e.kind === 'FORM_WINDOW_OPENED').length;
  const formWindowsPassed = battleEvents.filter(e => e.kind === 'FORM_WINDOW_PASSED').length;
  const brokenOmens = battleEvents.filter(e => e.kind === 'BOSS_INTENT_BROKEN').length;

  const activationSp = necromanceFormTuningForVersion(bossStart.rules.rulesetVersion).activationSp;
  let heroActionSpSpent = 0;
  let healedTotal = 0;
  let delayAppliedTotal = 0;
  let delayCappedCount = 0;
  let riftFollowUpGranted = 0;
  let followUpTriggered = 0;
  let decreeTriggered = 0;
  const demonSkillUses = {};

  for (const e of actionEvents) {
    const p = e.payload ?? {};
    if (p.actorId === heroId && typeof p.spCost === 'number') {
      heroActionSpSpent += p.spCost;
    }
    if (typeof p.abilityId === 'string' && p.abilityId.startsWith('NRA_DEMON_')) {
      demonSkillUses[p.abilityId] = (demonSkillUses[p.abilityId] ?? 0) + 1;
    }
    if (typeof p.healed === 'number' && p.healed > 0) healedTotal += p.healed;
    if (typeof p.delayApplied === 'number' && p.delayApplied > 0) delayAppliedTotal += p.delayApplied;
    if (p.delayCapped === true) delayCappedCount++;
    if (p.riftFollowUpGranted === true) riftFollowUpGranted++;
    if (typeof p.followUpBonusBps === 'number' && p.followUpBonusBps > 0 && !p.riftFollowUpGranted) {
      // handled below via followUpTriggeredBps
    }
    if (typeof p.followUpTriggeredBps === 'number' && p.followUpTriggeredBps > 0) followUpTriggered++;
    if (typeof p.decreeTriggeredBps === 'number' && p.decreeTriggeredBps > 0) decreeTriggered++;
  }

  const heroEndSp = end.inventory.resourcesByOwner[heroId]?.sp ?? 0;
  const heroSpSpent = heroActionSpSpent + activations.length * activationSp;
  const ctrlMetrics = end.combat?.control?.metrics;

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
    heroDamageDealt: metrics.heroDamageDealt,
    undeadDamageDealt: metrics.undeadDamageDealt,
    spSpent: metrics.sp,
    heroSpSpent,
    heroEndSp,
    telegraphs: metrics.telegraphs,
    brokenOmens,
    interrupts: metrics.interrupts,
    telegraphHits: metrics.telegraphHits,
    weakPointTriggers: ctrlMetrics?.weakPointTriggers ?? 0,
    frenzyMaxStage: ctrlMetrics?.frenzyMaxStage ?? 0,
    formActivations: activations.length,
    formInterrupts: interruptActivations.length,
    interruptOmen,
    interruptReady,
    ownTurnActivations,
    formWindowsOpened,
    formWindowsPassed,
    demonSkillUses,
    healedTotal,
    delayAppliedTotal,
    delayCappedCount,
    riftFollowUpGranted,
    followUpTriggered,
    decreeTriggered,
  };
}

export function summarizeCellTrials(trials) {
  const n = trials.length;
  const victories = trials.filter(t => t.outcome === 'VICTORY');
  const wins = victories.length;
  const count = outcome => trials.filter(t => t.outcome === outcome).length;
  const wilson = openingBalanceWinRateInterval(wins, n);
  const totalTelegraphs = trials.reduce((s, t) => s + t.telegraphs, 0);
  const totalBroken = trials.reduce((s, t) => s + t.brokenOmens, 0);
  const totalInterrupts = trials.reduce((s, t) => s + t.interrupts, 0);
  const totalActivations = trials.reduce((s, t) => s + t.formActivations, 0);
  const battlesWithActivation = trials.filter(t => t.formActivations > 0).length;
  const totalFormInterrupts = trials.reduce((s, t) => s + t.formInterrupts, 0);
  const totalInterruptOmen = trials.reduce((s, t) => s + t.interruptOmen, 0);
  const totalInterruptReady = trials.reduce((s, t) => s + t.interruptReady, 0);
  const totalOwnTurnAct = trials.reduce((s, t) => s + t.ownTurnActivations, 0);
  const totalWindowsOpened = trials.reduce((s, t) => s + t.formWindowsOpened, 0);
  const totalWindowsPassed = trials.reduce((s, t) => s + t.formWindowsPassed, 0);
  const demonSkillTotals = {};
  for (const t of trials) {
    for (const [abilityId, cnt] of Object.entries(t.demonSkillUses ?? {})) {
      demonSkillTotals[abilityId] = (demonSkillTotals[abilityId] ?? 0) + cnt;
    }
  }

  return {
    n,
    wins,
    defeats: count('DEFEAT'),
    aborts: count('ABORT'),
    errors: count('ERROR'),
    winRate: n ? round4(wins / n) : null,
    winRatePct: n ? `${((100 * wins) / n).toFixed(1)}%` : 'N/A',
    wilson95: wilson ? { lower: round4(wilson.lower), upper: round4(wilson.upper) } : null,
    victoryHeroTurnsMedian: medianOf(victories.map(t => t.heroTurns)),
    victoryHeroTurnsMean: meanOf(victories.map(t => t.heroTurns)),
    victoryTotalActionsMedian: medianOf(victories.map(t => t.totalActions)),
    victoryCtbMedian: medianOf(victories.map(t => t.ctb)),
    allHeroTurnsMedian: medianOf(trials.map(t => t.heroTurns)),
    heroDamageMedian: medianOf(trials.map(t => t.heroDamage)),
    heroDamageRatioMedian: round4(openingBalanceDistribution(trials.map(t => t.heroDamageRatio)).median),
    partyDamageMedian: medianOf(trials.map(t => t.partyDamage)),
    partyDamageRatioMedian: round4(openingBalanceDistribution(trials.map(t => t.partyDamageRatio)).median),
    spSpentMedian: medianOf(trials.map(t => t.spSpent)),
    heroSpSpentMedian: medianOf(trials.map(t => t.heroSpSpent)),
    heroEndSpMedian: medianOf(trials.map(t => t.heroEndSp)),
    victoryHeroEndSpMedian: medianOf(victories.map(t => t.heroEndSp)),
    totalTelegraphs,
    totalBroken,
    totalInterrupts,
    breakRate: totalTelegraphs > 0 ? round4(totalBroken / totalTelegraphs) : null,
    breakRatePct: totalTelegraphs > 0 ? `${((100 * totalBroken) / totalTelegraphs).toFixed(1)}%` : 'N/A',
    telegraphHitsMean: meanOf(trials.map(t => t.telegraphHits)),
    activationRatePct: n ? `${((100 * battlesWithActivation) / n).toFixed(1)}%` : 'N/A',
    activationsMean: n ? round2(totalActivations / n) : 0,
    totalActivations,
    formInterruptsMean: n ? round2(totalFormInterrupts / n) : 0,
    totalFormInterrupts,
    interruptOmenTotal: totalInterruptOmen,
    interruptReadyTotal: totalInterruptReady,
    ownTurnActivationsTotal: totalOwnTurnAct,
    formWindowsOpenedMean: n ? round2(totalWindowsOpened / n) : 0,
    formWindowsPassedMean: n ? round2(totalWindowsPassed / n) : 0,
    demonSkillTotals,
    healedMean: meanOf(trials.map(t => t.healedTotal)),
    delayAppliedMean: meanOf(trials.map(t => t.delayAppliedTotal)),
    delayCappedTotal: trials.reduce((s, t) => s + t.delayCappedCount, 0),
    riftFollowUpGrantedTotal: trials.reduce((s, t) => s + t.riftFollowUpGranted, 0),
    followUpTriggeredTotal: trials.reduce((s, t) => s + t.followUpTriggered, 0),
    decreeTriggeredTotal: trials.reduce((s, t) => s + t.decreeTriggered, 0),
    frenzyRatePct: n ? `${((100 * trials.filter(t => t.frenzyMaxStage > 0).length) / n).toFixed(1)}%` : 'N/A',
    heroDamageDealtMedian: medianOf(trials.map(t => t.heroDamageDealt)),
    undeadDamageDealtMedian: medianOf(trials.map(t => t.undeadDamageDealt)),
  };
}

export function evaluateTask({ boss, jobId, stars, modeId, seeds, policies }) {
  const mode = MODE_SPECS[modeId];
  const byPolicyTrials = Object.fromEntries(policies.map(p => [p, []]));
  let meta = null;

  for (const seed of seeds) {
    const { save: bossStart, standard, equipmentVersion } = buildDirectStandardBossStart(
      boss.encounterId,
      mode.ruleset,
      seed,
      { id: jobId, stars, demon: mode.demon },
    );
    if (!meta) {
      const hero = bossStart.combat.participants.find(p => p.role === 'PROTAGONIST');
      const enemy = bossStart.combat.participants.find(p => p.role === 'ENEMY');
      const undead = bossStart.combat.participants.filter(p => p.role === 'UNDEAD');
      meta = {
        level: standard.level,
        equipmentVersion,
        loadout: standard.loadout,
        heroStats18: hero.stats18,
        enemyStats18: enemy.stats18,
        undeadCount: undead.length,
        undeadSpecies: undead.map(u => bossStart.actors.undeadById[u.id].origin.speciesId),
      };
    }
    for (const policy of policies) {
      const rec = extractBattleTrialRecord(bossStart, policy, mode.demonFormMode);
      byPolicyTrials[policy].push({ seed, ...rec });
    }
  }

  const byPolicy = Object.fromEntries(
    policies.map(p => [p, summarizeCellTrials(byPolicyTrials[p])]),
  );
  return {
    bossId: boss.id,
    encounterId: boss.encounterId,
    jobId,
    stars,
    modeId,
    meta,
    byPolicy,
    trialsByPolicy: byPolicyTrials,
  };
}

function parseFlags(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    }
  }
  return flags;
}

async function runTasksInParallel(tasks, workerCount) {
  if (workerCount <= 1 || tasks.length <= 1) {
    return tasks.map(evaluateTask);
  }
  const actualWorkers = Math.min(workerCount, tasks.length);
  const results = new Array(tasks.length);
  let nextIdx = 0;
  let completed = 0;

  await new Promise((resolveAll, rejectAll) => {
    let active = 0;
    let failed = false;
    const workerPath = fileURLToPath(import.meta.url);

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
          completed++;
          if (completed % 10 === 0 || completed === tasks.length) {
            process.stderr.write(`[measure-demon-rework-p0] ${completed}/${tasks.length} tasks done\n`);
          }
          dispatch();
        } else if (msg.type === 'error') {
          failed = true;
          rejectAll(new Error(msg.error));
        }
      });
      child.on('error', err => {
        if (!failed) {
          failed = true;
          rejectAll(err);
        }
      });
      child.on('exit', code => {
        active--;
        if (code !== 0 && !failed) {
          failed = true;
          rejectAll(new Error(`Worker exited with code ${code}`));
        } else if (active === 0 && !failed) {
          resolveAll();
        }
      });
      dispatch();
    }
  });

  return results;
}

if (process.argv.includes('--worker') && process.send) {
  process.on('message', msg => {
    if (msg.type === 'exit') {
      process.exit(0);
    }
    if (msg.type === 'task') {
      try {
        const result = evaluateTask(msg.task);
        process.send({ type: 'result', idx: msg.idx, result });
      } catch (err) {
        process.send({ type: 'error', error: err?.stack ?? String(err) });
      }
    }
  });
} else if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const flags = parseFlags(process.argv.slice(2));
  const [seedStartRaw, seedCountRaw] = String(flags.seeds ?? '132:24').split(':');
  const seedStart = Number(seedStartRaw);
  const seedCount = Number(seedCountRaw);
  const seeds = Array.from({ length: seedCount }, (_, i) => seedStart + i);
  const workers = flags.workers ? Number(flags.workers) : Math.max(1, availableParallelism());
  const stars = flags.stars ? Number(flags.stars) : 2;
  const bossFilter = flags.bosses ? String(flags.bosses).split(',').map(s => s.trim()).filter(Boolean) : null;
  const jobFilter = flags.jobs ? String(flags.jobs).split(',').map(s => s.trim()).filter(Boolean) : null;
  const modes = flags.modes ? String(flags.modes).split(',').map(s => s.trim()).filter(Boolean) : [...DEFAULT_MODES];
  const policies = flags.policies ? String(flags.policies).split(',').map(s => s.trim()).filter(Boolean) : [...DEFAULT_POLICIES];
  const outDir = resolve(flags.output ?? 'dist/necromance-verification/demon-rework-p0');

  const bosses = bossFilter
    ? REPRESENTATIVE_BOSSES.filter(b => bossFilter.includes(b.id) || bossFilter.includes(b.encounterId))
    : [...REPRESENTATIVE_BOSSES];
  const jobs = jobFilter
    ? FOUR_TRIAL_JOBS.filter(j => jobFilter.includes(j.id))
    : [...FOUR_TRIAL_JOBS];

  const tasks = [];
  for (const boss of bosses) {
    for (const job of jobs) {
      for (const modeId of modes) {
        if (modeId === 'new_wedge_spam' && job.id !== 'WEDGE') continue;
        tasks.push({ boss, jobId: job.id, stars, modeId, seeds, policies });
      }
    }
  }

  const started = performance.now();
  process.stderr.write(
    `[measure-demon-rework-p0] Running ${tasks.length} tasks (${bosses.length} bosses x ${jobs.length} jobs x ${modes.length} modes x ${seeds.length} seeds x ${policies.length} policies) on ${workers} workers...\n`,
  );
  const results = await runTasksInParallel(tasks, workers);
  const elapsedMs = Math.round(performance.now() - started);

  // Strip raw per-seed arrays for compact summary, save both summary.json and trials.json
  const compact = results.map(({ trialsByPolicy, ...rest }) => rest);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, 'summary.json'), JSON.stringify({
    schemaVersion: '1.0.0',
    measuredAt: new Date().toISOString(),
    elapsedMs,
    workers,
    stars,
    seeds: { start: seedStart, count: seedCount, end: seedStart + seedCount - 1 },
    bosses,
    jobs,
    modes: modes.map(m => MODE_SPECS[m]),
    policies,
    results: compact,
  }, null, 2) + '\n');
  writeFileSync(resolve(outDir, 'trials.json'), JSON.stringify({
    schemaVersion: '1.0.0',
    seeds: { start: seedStart, count: seedCount },
    results,
  }) + '\n');

  // Verify legacy_off === new_off invariance when both are present
  let invarianceChecks = 0;
  let invarianceMismatches = 0;
  const byKey = new Map(results.map(r => [`${r.bossId}:${r.jobId}:${r.modeId}`, r]));
  for (const boss of bosses) {
    for (const job of jobs) {
      const a = byKey.get(`${boss.id}:${job.id}:legacy_off`);
      const b = byKey.get(`${boss.id}:${job.id}:new_off`);
      if (!a || !b) continue;
      for (const policy of policies) {
        invarianceChecks++;
        const ta = a.trialsByPolicy[policy];
        const tb = b.trialsByPolicy[policy];
        const same = ta.every((r, i) =>
          r.outcome === tb[i].outcome &&
          r.ctb === tb[i].ctb &&
          r.heroTurns === tb[i].heroTurns &&
          r.heroDamage === tb[i].heroDamage &&
          r.partyDamage === tb[i].partyDamage,
        );
        if (!same) invarianceMismatches++;
      }
    }
  }
  console.log(JSON.stringify({
    outDir,
    elapsedMs,
    taskCount: tasks.length,
    totalBattles: tasks.length * seeds.length * policies.length,
    errors: compact.reduce((s, r) => s + policies.reduce((ps, p) => ps + r.byPolicy[p].errors, 0), 0),
    invarianceChecks,
    invarianceMismatches,
  }, null, 2));
}
