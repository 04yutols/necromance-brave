#!/usr/bin/env node
/**
 * Shardable parallel Stage 2 measurement runner for Wedge / Break / Job Balance Redesign v0.1:
 *   - Supports direct shard execution (--shard-index / --shard-total) and GitHub Actions matrix orchestration:
 *       plan      : emits shard matrix JSON (and writes to $GITHUB_OUTPUT if set)
 *       run-shard : executes assigned shard work units and writes shard-results.json + shard-summary.csv
 *       merge     : merges shard-results.json files into exact aggregated summary.json + summary.csv
 *   - Phases / modes:
 *       round2 : 6 representative bosses x 4 jobs x new_off/new_job x 24 seeds x skill/reactive (2,304 battles)
 *                + Healer (45/65%) & Marshal (+50/90%, 2x45%) candidate cells (isolated per job)
 *                + optional Breaker (20/15%) candidate cells
 *                + guard / spam / wedge_spam controls on 3 representative bosses (ag01, ag07, d4boss)
 *       round3 : 96-seed confirmation (default common seeds 132..227) for specified target cells
 *   - Does NOT re-run completed Round 0/1 or struct-fix 1,296-battle sweeps unless explicitly requested.
 */

import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

import {
  NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_VERSION,
  NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_FIX_VERSION,
  NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS,
  NecromanceExecutionRules,
  necromanceDemonFormJobSkillSpec,
  necromanceFormTuningForVersion,
  wedgeRedesignForVersion,
} from '../packages/cardinal-engine/dist/index.js';
import {
  evaluateOpeningBalanceBattle,
  openingBalanceDistribution,
  openingBalanceWinRateInterval,
} from '../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js';
import { buildDirectStandardBossStart } from './lib/compare-boss-policies.mjs';

export const SIX_REPRESENTATIVE_BOSSES = Object.freeze([
  Object.freeze({
    id: 'ag01',
    label: '職人の墓場01',
    role: '深度3入口（骸骨）',
    depth: 3,
    encounterId: 'ENC_ARTISAN_GRAVEYARD_AREA_01_BOSS',
    band: Object.freeze({ min: 0.30, max: 0.40, label: '一般・地域 30-40%' }),
  }),
  Object.freeze({
    id: 'ag02',
    label: '職人の墓場02',
    role: '深度3通常（高防鎧）',
    depth: 3,
    encounterId: 'ENC_ARTISAN_GRAVEYARD_AREA_02_BOSS',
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
    id: 'da07',
    label: '魔神の祭壇07',
    role: '深度3終盤地域ボス',
    depth: 3,
    encounterId: 'ENC_DEMON_ALTAR_AREA_07_BOSS',
    band: Object.freeze({ min: 0.30, max: 0.40, label: '一般・地域 30-40%' }),
  }),
  Object.freeze({
    id: 'd3boss',
    label: '深度3深度ボス「継承者」',
    role: '深度3深度ボス',
    depth: 3,
    encounterId: 'ENC_DA_DEPTH_3_SUCCESSOR',
    band: Object.freeze({ min: 0.10, max: 0.25, label: '深度ボス 10-25%' }),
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

export const BOSS_BY_ID = Object.fromEntries(SIX_REPRESENTATIVE_BOSSES.map(b => [b.id, b]));
export const ALL_FOUR_JOBS = Object.freeze(['WEDGE', 'BREAKER_KNIGHT', 'HEALER', 'SOUL_MARSHAL']);
export const ALL_THIRTEEN_JOBS = Object.freeze([
  'WARRIOR', 'MAGE', 'WARDEN',
  'BREAKER_KNIGHT', 'SOUL_MARSHAL', 'WEDGE', 'HEALER',
  'RIFT_KNIGHT', 'GHOST_GENERAL', 'TIME_WARDEN', 'SANCTUARY', 'SOUL_MASTER', 'OATH_HERO',
]);
export const CONTROL_BOSS_IDS = Object.freeze(['ag01', 'ag07', 'd4boss']);

export const EDITION_CATALOG = Object.freeze({
  cand_b: Object.freeze({ id: 'cand_b', label: '候補B単独 (1.72.0)', ruleset: NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_VERSION }),
  cand_b_fix: Object.freeze({ id: 'cand_b_fix', label: '候補B+構造修正 (1.74.0)', ruleset: NECROMANCE_OPENING_WEDGE_REDESIGN_CANDIDATE_B_FIX_VERSION }),
  stage2_base: Object.freeze({ id: 'stage2_base', label: 'Stage2基準 (1.75.0: B+Fix/治癒55/冥将+70/破陣25)', ruleset: NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.base }),
  prc_all13: Object.freeze({ id: 'prc_all13', label: 'PR C 全13職仮数値 (1.83.0: stage2_base + 9職展開)', ruleset: NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION }),
  healer_45: Object.freeze({ id: 'healer_45', label: '治癒45% (1.76.0)', ruleset: NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.healer_45 }),
  healer_55: Object.freeze({ id: 'healer_55', label: '治癒55% (1.75.0)', ruleset: NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.healer_55 }),
  healer_65: Object.freeze({ id: 'healer_65', label: '治癒65% (1.77.0)', ruleset: NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.healer_65 }),
  marshal_50: Object.freeze({ id: 'marshal_50', label: '冥将+50% (1.78.0)', ruleset: NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.marshal_50 }),
  marshal_70: Object.freeze({ id: 'marshal_70', label: '冥将+70% (1.75.0)', ruleset: NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.marshal_70 }),
  marshal_90: Object.freeze({ id: 'marshal_90', label: '冥将+90% (1.79.0)', ruleset: NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.marshal_90 }),
  marshal_2x45: Object.freeze({ id: 'marshal_2x45', label: '冥将2体x45% (1.80.0)', ruleset: NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.marshal_2x45 }),
  breaker_25: Object.freeze({ id: 'breaker_25', label: '破陣25% (1.75.0)', ruleset: NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.breaker_25 }),
  breaker_20: Object.freeze({ id: 'breaker_20', label: '破陣20% (1.81.0)', ruleset: NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.breaker_20 }),
  breaker_15: Object.freeze({ id: 'breaker_15', label: '破陣15% (1.82.0)', ruleset: NECROMANCE_WEDGE_REDESIGN_STAGE2_VERSIONS.breaker_15 }),
});

export const MODE_SPECS = Object.freeze({
  new_off: Object.freeze({ id: 'new_off', label: '発動なし(見送り)', demonFormMode: 'pass' }),
  new_job: Object.freeze({ id: 'new_job', label: '割込+職別技', demonFormMode: 'auto' }),
  wedge_spam: Object.freeze({ id: 'wedge_spam', label: '楔連打ストレス', demonFormMode: 'wedge-spam' }),
});

function resolveEdition(idOrRuleset) {
  if (Object.hasOwn(EDITION_CATALOG, idOrRuleset)) return EDITION_CATALOG[idOrRuleset];
  const byRuleset = Object.values(EDITION_CATALOG).find(e => e.ruleset === idOrRuleset);
  if (byRuleset) return byRuleset;
  throw new Error(`Unknown editionId or ruleset: ${idOrRuleset}`);
}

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
    abilityId === 'NRA_DEMON_JOB_CHRONO_CHAINS' ||
    abilityId === 'NRA_BIND' ||
    abilityId === 'NRA_BINDING' ||
    abilityId === 'NRA_COUNTER_ORDER' ||
    abilityId === 'NRA_DISRUPT' ||
    abilityId === 'NRA_ADHERE' ||
    abilityId.endsWith('_WEDGE');
}

export function analyzeBattleTrial(bossStart, policy, demonFormMode, policyExtras = undefined, includeOmenDetails = false) {
  const { end, outcome, error, metrics } = evaluateOpeningBalanceBattle(
    bossStart,
    policy,
    undefined,
    false,
    false,
    { demonFormMode, ...(policyExtras ?? {}) },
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
  let totalGaugeFromDamage = 0;
  let delayCappedTotal = 0;
  let wedgeOnlyBreaks = 0;
  let omenBrokenCount = 0;
  let omenResolvedCount = 0;
  let omenEndedWithBattleCount = 0;
  let extraAllyAttacksAfterW = 0;
  let skipRestoredCount = 0;
  let totalHealed = 0;
  let totalOverhealed = 0;
  let aegisOmenBoundCount = 0;
  let aegisMitigatedTotal = 0;
  let aegisOmenTriggeredCount = 0;
  let decreeTriggeredCount = 0;
  let riftFollowUpGrantedCount = 0;
  let riftFollowUpTriggeredCount = 0;
  let brokenByHeroCount = 0;
  let brokenByUndeadCount = 0;
  const invariantViolations = [];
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
        initialResolveAt: p.initialResolveAt ?? p.resolveAt,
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
        skipRestored: false,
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
      if (p.sourceActorId === heroId) brokenByHeroCount++;
      else brokenByUndeadCount++;
      if (typeof p.skipRestoredFrom === 'number') {
        skipRestoredCount++;
        curOmen.skipRestored = true;
      }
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
        if (typeof p.aegisOmenMitigated === 'number' && p.aegisOmenMitigated > 0) {
          aegisMitigatedTotal += p.aegisOmenMitigated;
          aegisOmenTriggeredCount++;
        }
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
        if (typeof p.healed === 'number') totalHealed += p.healed;
        if (typeof p.overhealed === 'number') totalOverhealed += p.overhealed;
        if (p.aegisOmenBound === true) aegisOmenBoundCount++;
        if (typeof p.decreeTriggeredBps === 'number' && p.decreeTriggeredBps > 0) decreeTriggeredCount++;
        if (p.riftFollowUpGranted === true) riftFollowUpGrantedCount++;
        if (typeof p.followUpTriggeredBps === 'number' && p.followUpTriggeredBps > 0) riftFollowUpTriggeredCount++;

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
              if (curOmen.disruptions.length > wr.sharedOmenDisruptionCap) {
                invariantViolations.push(`OMEN_CAP_EXCEEDED:${curOmen.omenId}:count=${curOmen.disruptions.length}`);
              }
              const jobBindSpec = !isEclipse ? necromanceDemonFormJobSkillSpec(ruleset, p.abilityId) : undefined;
              const isJobBind = Boolean(jobBindSpec && jobBindSpec.effect === 'BIND' && jobBindSpec.delayCounts !== undefined);
              const maxWDelay = isEclipse
                ? Math.min(Math.floor(curOmen.initialW * wr.eclipseWedge.maxDelayWindupRatioBps / 10000), wr.eclipseWedge.maxDelayCounts)
                : isJobBind
                  ? Math.min(Math.floor(curOmen.initialW * (jobBindSpec.delayWindupRatioBps ?? wr.eclipseWedge.maxDelayWindupRatioBps) / 10000), jobBindSpec.delayCounts)
                  : Math.min(Math.floor(curOmen.initialW * wr.normalWedge.maxDelayWindupRatioBps / 10000), wr.normalWedge.maxDelayCounts);
              if (delayApplied > maxWDelay) {
                invariantViolations.push(`DELAY_CAP_EXCEEDED:${p.abilityId}:${delayApplied}>${maxWDelay}`);
              }
              const maxG = isEclipse
                ? Math.floor(curOmen.initialG * wr.eclipseWedge.gaugeRatioBps / 10000)
                : isJobBind
                  ? Math.floor(curOmen.initialG * (jobBindSpec.breakBonusBps ?? 0) / 10000)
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
          totalGaugeFromDamage += p.damage ?? 0;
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
    brokenByHeroCount,
    brokenByUndeadCount,
    skipRestoredCount,
    wedgeOnlyBreaks,
    extraAllyAttacksAfterW,
    totalDelayApplied,
    totalGaugeFromWedge,
    totalGaugeFromDamage,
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
    totalHealed,
    totalOverhealed,
    aegisOmenBoundCount,
    aegisOmenTriggeredCount,
    aegisMitigatedTotal,
    decreeTriggeredCount,
    riftFollowUpGrantedCount,
    riftFollowUpTriggeredCount,
    activations,
    eclipseWedgeUses: abilityCounts.NRA_DEMON_JOB_ECLIPSE_WEDGE ?? 0,
    riftGreatswordUses: abilityCounts.NRA_DEMON_JOB_RIFT_GREATSWORD ?? 0,
    aegisWardUses: abilityCounts.NRA_DEMON_JOB_AEGIS_WARD ?? 0,
    decreeUses: abilityCounts.NRA_DEMON_JOB_NETHER_DECREE ?? 0,
    soulBoltUses: abilityCounts.NRA_DEMON_JOB_SOUL_BOLT ?? 0,
    jobDemonSkillUses: Object.entries(abilityCounts)
      .filter(([id]) => id.startsWith('NRA_DEMON_JOB_'))
      .reduce((sum, [, count]) => sum + count, 0),
    invariantViolations,
    ...(includeOmenDetails ? { omens } : {}),
  };
}

export function summarizeTrials(trials) {
  const n = trials.length;
  const wins = trials.filter(t => t.outcome === 'VICTORY').length;
  const victories = trials.filter(t => t.outcome === 'VICTORY');
  const wilson = openingBalanceWinRateInterval(wins, n);
  const totalOmens = trials.reduce((s, t) => s + t.omensStarted, 0);
  const totalBroken = trials.reduce((s, t) => s + t.omenBrokenCount, 0);
  const totalResolved = trials.reduce((s, t) => s + t.omenResolvedCount, 0);
  const totalEnded = trials.reduce((s, t) => s + t.omenEndedWithBattleCount, 0);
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
    brokenByHeroTotal: trials.reduce((s, t) => s + t.brokenByHeroCount, 0),
    brokenByUndeadTotal: trials.reduce((s, t) => s + t.brokenByUndeadCount, 0),
    skipRestoredTotal: trials.reduce((s, t) => s + t.skipRestoredCount, 0),
    wedgeOnlyBreaks: trials.reduce((s, t) => s + t.wedgeOnlyBreaks, 0),
    delayAppliedMean: meanOf(trials.map(t => t.totalDelayApplied)),
    wedgeGaugeMean: meanOf(trials.map(t => t.totalGaugeFromWedge)),
    damageGaugeMean: meanOf(trials.map(t => t.totalGaugeFromDamage)),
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
    healedMean: meanOf(trials.map(t => t.totalHealed)),
    overhealedMean: meanOf(trials.map(t => t.totalOverhealed)),
    preventedMean: meanOf(trials.map(t => t.preventedDamage)),
    aegisMitigatedMean: meanOf(trials.map(t => t.aegisMitigatedTotal)),
    aegisOmenBoundTotal: trials.reduce((s, t) => s + t.aegisOmenBoundCount, 0),
    aegisOmenTriggeredTotal: trials.reduce((s, t) => s + t.aegisOmenTriggeredCount, 0),
    decreeUsesMean: meanOf(trials.map(t => t.decreeUses)),
    decreeTriggeredMean: meanOf(trials.map(t => t.decreeTriggeredCount)),
    soulBoltUsesMean: meanOf(trials.map(t => t.soulBoltUses)),
    aegisWardUsesMean: meanOf(trials.map(t => t.aegisWardUses)),
    riftGreatswordMean: meanOf(trials.map(t => t.riftGreatswordUses)),
    riftFollowUpGrantedTotal: trials.reduce((s, t) => s + t.riftFollowUpGrantedCount, 0),
    riftFollowUpTriggeredTotal: trials.reduce((s, t) => s + t.riftFollowUpTriggeredCount, 0),
    eclipseWedgeMean: meanOf(trials.map(t => t.eclipseWedgeUses)),
    victoryTurnsMedian: medianOf(victories.map(t => t.heroTurns)),
    victoryTurnsP90: p90Of(victories.map(t => t.heroTurns)),
    victoryCtbMedian: medianOf(victories.map(t => t.ctb)),
    allTurnsMean: meanOf(trials.map(t => t.heroTurns)),
    allTurnsMedian: medianOf(trials.map(t => t.heroTurns)),
    allTurnsP90: p90Of(trials.map(t => t.heroTurns)),
    allCtbMedian: medianOf(trials.map(t => t.ctb)),
    frenzyRatePct: n ? `${((100 * trials.filter(t => t.frenzyMaxStage > 0).length) / n).toFixed(1)}%` : 'N/A',
    dispersedMean: meanOf(trials.map(t => t.dispersed)),
    heroEndHpMedian: medianOf(trials.map(t => t.heroEndHp)),
    heroEndSpMedian: medianOf(trials.map(t => t.heroEndSp)),
    activationsMean: meanOf(trials.map(t => t.activations)),
    nonOmenWedgeTotal: trials.reduce((s, t) => s + t.nonOmenWedgeCount, 0),
    delayCappedTotal: trials.reduce((s, t) => s + t.delayCappedTotal, 0),
    invariantViolationCount: violations.length,
    sampleViolations: violations.slice(0, 10),
  };
}

function cellKeyHash(cell) {
  return createHash('sha256')
    .update(JSON.stringify({
      boss: cell.bossId,
      jobId: cell.jobId,
      edition: cell.editionId,
      ruleset: cell.ruleset,
      modeId: cell.modeId,
      policy: cell.policy,
      stars: cell.stars,
    }))
    .digest('hex')
    .slice(0, 16);
}

/**
 * Build the canonical cell list for round2 or round3.
 * configJson (optional):
 *   {
 *     baseEdition?: 'stage2_base' | ...,
 *     bosses?: ['ag01', ...],
 *     jobs?: ['WEDGE', ...],
 *     modes?: ['new_off', 'new_job'],
 *     policies?: ['skill', 'reactive'],
 *     healerCandidates?: ['healer_45', 'healer_65'],
 *     marshalCandidates?: ['marshal_50', 'marshal_90', 'marshal_2x45'],
 *     breakerCandidates?: [], // e.g. ['breaker_20', 'breaker_15']
 *     includeControls?: true,
 *     controlBosses?: ['ag01', 'ag07', 'd4boss'],
 *     cells?: [{ group?, bossId, jobId, editionId, modeId, policy }], // explicit cells (primarily for round3)
 *     seedChunkSize?: 24
 *   }
 */
export function buildMeasurementCells(mode, config = {}, stars = 2) {
  if (Array.isArray(config.cells) && config.cells.length > 0) {
    return config.cells.map((c, idx) => {
      const boss = BOSS_BY_ID[c.bossId];
      if (!boss) throw new Error(`Unknown bossId in cells[${idx}]: ${c.bossId}`);
      const edition = resolveEdition(c.editionId ?? config.baseEdition ?? 'stage2_base');
      const modeId = c.modeId ?? 'new_job';
      if (!MODE_SPECS[modeId]) throw new Error(`Unknown modeId in cells[${idx}]: ${modeId}`);
      const policy = c.policy ?? 'reactive';
      const jobId = c.jobId;
      if (!ALL_FOUR_JOBS.includes(jobId)) throw new Error(`Unknown jobId in cells[${idx}]: ${jobId}`);
      const cell = {
        group: c.group ?? mode,
        bossId: boss.id,
        encounterId: boss.encounterId,
        jobId,
        editionId: edition.id,
        ruleset: edition.ruleset,
        modeId,
        policy,
        stars,
      };
      return { ...cell, cellKey: cellKeyHash(cell) };
    });
  }

  const baseEdition = resolveEdition(config.baseEdition ?? 'stage2_base');
  const cells = [];
  const seen = new Set();
  const pushCell = (group, bossId, jobId, editionId, modeId, policy) => {
    const boss = BOSS_BY_ID[bossId];
    if (!boss) throw new Error(`Unknown bossId: ${bossId}`);
    const edition = resolveEdition(editionId);
    if (!MODE_SPECS[modeId]) throw new Error(`Unknown modeId: ${modeId}`);
    const cell = {
      group,
      bossId: boss.id,
      encounterId: boss.encounterId,
      jobId,
      editionId: edition.id,
      ruleset: edition.ruleset,
      modeId,
      policy,
      stars,
    };
    const key = cellKeyHash(cell);
    if (seen.has(key)) return;
    seen.add(key);
    cells.push({ ...cell, cellKey: key });
  };

  if (mode === 'round2') {
    const bosses = config.bosses ?? SIX_REPRESENTATIVE_BOSSES.map(b => b.id);
    const jobs = config.jobs === 'all13' ? [...ALL_THIRTEEN_JOBS] : (config.jobs ?? [...ALL_FOUR_JOBS]);
    const modes = config.modes ?? ['new_off', 'new_job'];
    const policies = config.policies ?? ['skill', 'reactive'];
    // 1. Main Round 2 grid: 6 bosses x 4 jobs x new_off/new_job x skill/reactive = 96 cells (2,304 battles @ 24 seeds)
    for (const bossId of bosses) {
      for (const jobId of jobs) {
        for (const modeId of modes) {
          for (const policy of policies) {
            pushCell('round2_main', bossId, jobId, baseEdition.id, modeId, policy);
          }
        }
      }
    }
    // 2. Healer candidate cells (only HEALER x new_job x skill/reactive; NOT cross-multiplied with Marshal)
    const healerCandidates = config.healerCandidates ?? ['healer_45', 'healer_65'];
    for (const edId of healerCandidates) {
      for (const bossId of bosses) {
        for (const policy of policies) {
          pushCell('healer_cand', bossId, 'HEALER', edId, 'new_job', policy);
        }
      }
    }
    // 3. Soul Marshal candidate cells (only SOUL_MARSHAL x new_job x skill/reactive)
    const marshalCandidates = config.marshalCandidates ?? ['marshal_50', 'marshal_90', 'marshal_2x45'];
    for (const edId of marshalCandidates) {
      for (const bossId of bosses) {
        for (const policy of policies) {
          pushCell('marshal_cand', bossId, 'SOUL_MARSHAL', edId, 'new_job', policy);
        }
      }
    }
    // 4. Optional Breaker Knight candidate cells (default empty; enable with breakerCandidates: ['breaker_20', 'breaker_15'])
    const breakerCandidates = config.breakerCandidates ?? [];
    for (const edId of breakerCandidates) {
      for (const bossId of bosses) {
        for (const policy of policies) {
          pushCell('breaker_cand', bossId, 'BREAKER_KNIGHT', edId, 'new_job', policy);
        }
      }
    }
    // 5. Controls: guard / spam / wedge_spam on 3 representative bosses (ag01, ag07, d4boss)
    if (config.includeControls !== false) {
      const controlBosses = config.controlBosses ?? [...CONTROL_BOSS_IDS];
      for (const bossId of controlBosses) {
        for (const jobId of jobs) {
          pushCell('control_guard', bossId, jobId, baseEdition.id, 'new_job', 'guard');
          pushCell('control_spam', bossId, jobId, baseEdition.id, 'new_off', 'spam');
        }
        pushCell('control_wedge_spam', bossId, 'WEDGE', baseEdition.id, 'wedge_spam', 'reactive');
        if (jobs.includes('TIME_WARDEN')) {
          pushCell('control_wedge_spam', bossId, 'TIME_WARDEN', baseEdition.id, 'wedge_spam', 'reactive');
        }
      }
    }
  } else if (mode === 'round3') {
    const bosses = config.bosses ?? ['ag01', 'ag07', 'd3boss', 'd4boss'];
    const jobs = config.jobs === 'all13' ? [...ALL_THIRTEEN_JOBS] : (config.jobs ?? [...ALL_FOUR_JOBS]);
    const modes = config.modes ?? ['new_job'];
    const policies = config.policies ?? ['skill', 'reactive'];
    const editions = config.editions ?? [baseEdition.id];
    for (const edId of editions) {
      for (const bossId of bosses) {
        for (const jobId of jobs) {
          for (const modeId of modes) {
            for (const policy of policies) {
              pushCell('round3_confirm', bossId, jobId, edId, modeId, policy);
            }
          }
        }
      }
    }
  } else {
    throw new Error(`Unsupported mode: ${mode}. Use round2 or round3.`);
  }
  return cells;
}

export function buildWorkUnits(cells, seedStart, seedCount, seedChunkSize = 24) {
  const chunk = Math.max(1, seedChunkSize);
  const units = [];
  for (const cell of cells) {
    for (let offset = 0; offset < seedCount; offset += chunk) {
      const count = Math.min(chunk, seedCount - offset);
      const start = seedStart + offset;
      const seeds = Array.from({ length: count }, (_, i) => start + i);
      units.push({ cell, seedStart: start, seedCount: count, seeds });
    }
  }
  return units;
}

export function selectShardUnits(allUnits, shardIndex, shardTotal) {
  if (!Number.isInteger(shardTotal) || shardTotal < 1) throw new Error(`Invalid shardTotal: ${shardTotal}`);
  if (!Number.isInteger(shardIndex) || shardIndex < 0 || shardIndex >= shardTotal) {
    throw new Error(`Invalid shardIndex ${shardIndex} for shardTotal ${shardTotal}`);
  }
  return allUnits.filter((_, idx) => idx % shardTotal === shardIndex);
}

function evaluateWorkUnit(unit) {
  const { cell, seeds } = unit;
  const boss = BOSS_BY_ID[cell.bossId];
  const mode = MODE_SPECS[cell.modeId];
  const trials = [];
  let meta = null;
  for (const seed of seeds) {
    const { save: bossStart, standard, equipmentVersion } = buildDirectStandardBossStart(
      boss.encounterId,
      cell.ruleset,
      seed,
      { id: cell.jobId, stars: cell.stars, demon: true },
    );
    if (!meta) {
      const hero = bossStart.combat.participants.find(p => p.role === 'PROTAGONIST');
      const enemy = bossStart.combat.participants.find(p => p.role === 'ENEMY');
      meta = {
        level: standard.level,
        equipmentVersion,
        loadout: standard.loadout,
        rulesDigest: NecromanceExecutionRules.binding(cell.ruleset).rulesDigest,
        enemyStats: { maxHp: enemy.stats.maxHp, atk: enemy.stats.atk, def: enemy.stats.def, agi: enemy.stats.agi },
        heroHp: hero.stats.maxHp,
      };
    }
    trials.push({ seed, ...analyzeBattleTrial(bossStart, cell.policy, mode.demonFormMode, undefined, false) });
  }
  return {
    ...cell,
    seedStart: unit.seedStart,
    seedCount: unit.seedCount,
    meta,
    summary: summarizeTrials(trials),
    trials,
  };
}

async function runUnitsInParallel(units, workers, tag) {
  const actualWorkers = Math.max(1, Math.min(workers, units.length));
  if (actualWorkers <= 1) return units.map(evaluateWorkUnit);
  const results = new Array(units.length);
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
        if (nextIdx >= units.length) {
          child.send({ type: 'exit' });
          return;
        }
        const idx = nextIdx++;
        child.send({ type: 'unit', idx, unit: units[idx] });
      };
      child.on('message', msg => {
        if (msg.type === 'result') {
          results[msg.idx] = msg.result;
          done++;
          if (done % 4 === 0 || done === units.length) {
            process.stderr.write(`[${tag}] ${done}/${units.length} units done\n`);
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

const CSV_HEADER = [
  'group', 'bossId', 'jobId', 'editionId', 'ruleset', 'modeId', 'policy', 'n', 'wins', 'winRatePct',
  'ciLower', 'ciUpper', 'breakRatePct', 'totalOmens', 'totalBroken', 'totalResolved', 'skipRestoredTotal',
  'delayAppliedMean', 'wedgeGaugeMean', 'extraAllyAtkAfterWMean', 'directHitsMean', 'directHeroDmgMean',
  'heavyHitsMean', 'heroDmgMedian', 'heroDmgP90', 'heroZeroDmgCount', 'partyDmgMedian',
  'healedMean', 'overhealedMean', 'aegisOmenBoundTotal', 'aegisOmenTriggeredTotal', 'aegisMitigatedMean',
  'decreeUsesMean', 'decreeTriggeredMean', 'soulBoltUsesMean', 'riftGreatswordMean',
  'victoryTurnsMedian', 'frenzyRatePct', 'invariantViolations', 'cellKey',
];

function rowsToCsv(rows) {
  const lines = [CSV_HEADER.join(',')];
  for (const r of rows) {
    const s = r.summary;
    lines.push([
      r.group, r.bossId, r.jobId, r.editionId, r.ruleset, r.modeId, r.policy, s.n, s.wins, s.winRatePct,
      s.wilson95 ? `${(s.wilson95.lower * 100).toFixed(1)}%` : '',
      s.wilson95 ? `${(s.wilson95.upper * 100).toFixed(1)}%` : '',
      s.breakRatePct, s.totalOmens, s.totalBroken, s.totalResolved, s.skipRestoredTotal,
      s.delayAppliedMean ?? '', s.wedgeGaugeMean ?? '', s.extraAllyAttacksAfterWMean ?? '',
      s.directHitsMean ?? '', s.directHeroDmgMean ?? '', s.heavyHitsMean ?? '',
      s.heroDmgMedian ?? '', s.heroDmgP90 ?? '', s.heroZeroDmgCount, s.partyDmgMedian ?? '',
      s.healedMean ?? '', s.overhealedMean ?? '', s.aegisOmenBoundTotal ?? 0, s.aegisOmenTriggeredTotal ?? 0,
      s.aegisMitigatedMean ?? '', s.decreeUsesMean ?? '', s.decreeTriggeredMean ?? '',
      s.soulBoltUsesMean ?? '', s.riftGreatswordMean ?? '',
      s.victoryTurnsMedian ?? '', s.frenzyRatePct, s.invariantViolationCount, r.cellKey,
    ].join(','));
  }
  return lines.join('\n') + '\n';
}

function collectShardJsonFiles(dir) {
  const found = [];
  const walk = cur => {
    for (const name of readdirSync(cur)) {
      const full = join(cur, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (name === 'shard-results.json') found.push(full);
    }
  };
  if (existsSync(dir)) walk(dir);
  return found.sort();
}

function parseJsonArg(raw, label) {
  if (!raw || !raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid JSON for ${label}: ${err.message}`);
  }
}

function resolveWorkers(raw) {
  if (!raw || raw === 'auto') return Math.max(1, availableParallelism());
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new Error(`Invalid workers value: ${raw}`);
  return n;
}

function writeGithubOutput(kv) {
  const outPath = process.env.GITHUB_OUTPUT;
  if (!outPath) return;
  for (const [k, v] of Object.entries(kv)) {
    appendFileSync(outPath, `${k}=${v}\n`);
  }
}

if (process.argv.includes('--worker') && process.send) {
  process.on('message', msg => {
    if (msg.type === 'exit') process.exit(0);
    if (msg.type === 'unit') {
      try {
        process.send({ type: 'result', idx: msg.idx, result: evaluateWorkUnit(msg.unit) });
      } catch (err) {
        process.send({ type: 'error', error: err?.stack ?? String(err) });
      }
    }
  });
} else if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2);
  const subcommand = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'run-shard';
  const args = argv[0] && !argv[0].startsWith('--') ? argv.slice(1) : argv;
  const flag = (name, def = '') => {
    const idx = args.indexOf(`--${name}`);
    return idx >= 0 && args[idx + 1] !== undefined ? args[idx + 1] : def;
  };

  if (subcommand === 'plan') {
    const mode = flag('mode', 'round2');
    const seedStart = Number(flag('seed-start', '132'));
    const seedCount = Number(flag('seed-count', mode === 'round3' ? '96' : '24'));
    const stars = Number(flag('stars', '2'));
    const requestedShards = Number(flag('shards', '8'));
    const configRaw = flag('config-json', process.env.CONFIG_JSON ?? '');
    const config = parseJsonArg(configRaw, 'config-json');
    const cells = buildMeasurementCells(mode, config, stars);
    const seedChunkSize = Number(config.seedChunkSize ?? (mode === 'round3' ? 24 : seedCount));
    const units = buildWorkUnits(cells, seedStart, seedCount, seedChunkSize);
    const shardTotal = Math.max(1, Math.min(requestedShards, units.length));
    const matrix = {
      include: Array.from({ length: shardTotal }, (_, shardIndex) => {
        const assigned = selectShardUnits(units, shardIndex, shardTotal);
        return {
          shardIndex,
          shardTotal,
          unitCount: assigned.length,
          battleCount: assigned.reduce((s, u) => s + u.seedCount, 0),
        };
      }),
    };
    const planPayload = {
      schemaVersion: '1.0.0',
      mode,
      seedStart,
      seedCount,
      seedChunkSize,
      stars,
      cellCount: cells.length,
      unitCount: units.length,
      totalBattles: units.reduce((s, u) => s + u.seedCount, 0),
      shardTotal,
      config,
    };
    writeGithubOutput({
      matrix: JSON.stringify(matrix),
      plan_json: JSON.stringify(planPayload),
      shard_total: String(shardTotal),
      total_battles: String(planPayload.totalBattles),
    });
    console.log(JSON.stringify({ plan: planPayload, matrix }, null, 2));
  } else if (subcommand === 'run-shard') {
    const mode = flag('mode', flag('phase', 'round2'));
    const seedStart = Number(flag('seed-start', '132'));
    const seedCount = Number(flag('seed-count', mode === 'round3' ? '96' : '24'));
    const stars = Number(flag('stars', '2'));
    const shardIndex = Number(flag('shard-index', '0'));
    const shardTotal = Number(flag('shard-total', '1'));
    const workers = resolveWorkers(flag('workers', 'auto'));
    const outDir = resolve(flag('output', `dist/necromance-verification/wedge-redesign-${mode}-shard-${shardIndex}`));
    const configRaw = flag('config-json', process.env.CONFIG_JSON ?? '');
    const config = parseJsonArg(configRaw, 'config-json');

    const cells = buildMeasurementCells(mode, config, stars);
    const seedChunkSize = Number(config.seedChunkSize ?? (mode === 'round3' ? 24 : seedCount));
    const allUnits = buildWorkUnits(cells, seedStart, seedCount, seedChunkSize);
    const shardUnits = selectShardUnits(allUnits, shardIndex, shardTotal);

    mkdirSync(outDir, { recursive: true });
    const started = performance.now();
    const totalBattles = shardUnits.reduce((s, u) => s + u.seedCount, 0);
    process.stderr.write(`[${mode} shard ${shardIndex + 1}/${shardTotal}] Running ${shardUnits.length} units (${totalBattles} battles) on ${workers} workers...\n`);
    const unitResults = await runUnitsInParallel(shardUnits, workers, `${mode}:s${shardIndex}`);
    const elapsedMs = Math.round(performance.now() - started);

    writeFileSync(resolve(outDir, 'shard-results.json'), JSON.stringify({
      schemaVersion: '1.0.0',
      mode,
      measuredAt: new Date().toISOString(),
      elapsedMs,
      workers,
      stars,
      shardIndex,
      shardTotal,
      seeds: { start: seedStart, count: seedCount, end: seedStart + seedCount - 1, chunkSize: seedChunkSize },
      config,
      units: unitResults,
    }, null, 2) + '\n');

    writeFileSync(resolve(outDir, 'shard-summary.csv'), rowsToCsv(unitResults));

    const totalErrors = unitResults.reduce((s, r) => s + r.summary.errors, 0);
    const totalAborts = unitResults.reduce((s, r) => s + r.summary.aborts, 0);
    const totalViolations = unitResults.reduce((s, r) => s + r.summary.invariantViolationCount, 0);
    console.log(JSON.stringify({
      mode,
      shardIndex,
      shardTotal,
      outDir,
      elapsedMs,
      workers,
      unitCount: shardUnits.length,
      totalBattles,
      totalErrors,
      totalAborts,
      totalViolations,
    }, null, 2));
  } else if (subcommand === 'merge') {
    const inputDir = resolve(flag('input-dir', 'shards'));
    const outDir = resolve(flag('output', 'merged-out'));
    mkdirSync(outDir, { recursive: true });
    const files = collectShardJsonFiles(inputDir);
    if (!files.length) throw new Error(`No shard-results.json files found under ${inputDir}`);

    const shards = files.map(f => JSON.parse(readFileSync(f, 'utf8')));
    const byCellKey = new Map();
    const cellOrder = [];
    for (const shard of shards) {
      for (const unit of shard.units ?? []) {
        let entry = byCellKey.get(unit.cellKey);
        if (!entry) {
          entry = {
            group: unit.group,
            cellKey: unit.cellKey,
            bossId: unit.bossId,
            encounterId: unit.encounterId,
            jobId: unit.jobId,
            editionId: unit.editionId,
            ruleset: unit.ruleset,
            modeId: unit.modeId,
            policy: unit.policy,
            stars: unit.stars,
            meta: unit.meta,
            trialsBySeed: new Map(),
          };
          byCellKey.set(unit.cellKey, entry);
          cellOrder.push(unit.cellKey);
        }
        for (const trial of unit.trials ?? []) {
          entry.trialsBySeed.set(trial.seed, trial);
        }
      }
    }

    const mergedResults = cellOrder.map(key => {
      const entry = byCellKey.get(key);
      const trials = [...entry.trialsBySeed.values()].sort((a, b) => a.seed - b.seed);
      return {
        group: entry.group,
        cellKey: entry.cellKey,
        bossId: entry.bossId,
        encounterId: entry.encounterId,
        jobId: entry.jobId,
        editionId: entry.editionId,
        ruleset: entry.ruleset,
        modeId: entry.modeId,
        policy: entry.policy,
        stars: entry.stars,
        seeds: trials.length ? { start: trials[0].seed, end: trials[trials.length - 1].seed, count: trials.length } : null,
        meta: entry.meta,
        summary: summarizeTrials(trials),
      };
    });

    const totalBattles = mergedResults.reduce((s, r) => s + r.summary.n, 0);
    const totalErrors = mergedResults.reduce((s, r) => s + r.summary.errors, 0);
    const totalAborts = mergedResults.reduce((s, r) => s + r.summary.aborts, 0);
    const totalViolations = mergedResults.reduce((s, r) => s + r.summary.invariantViolationCount, 0);
    const totalElapsedMs = shards.reduce((s, sh) => s + (sh.elapsedMs ?? 0), 0);
    const maxShardElapsedMs = shards.reduce((m, sh) => Math.max(m, sh.elapsedMs ?? 0), 0);

    const summaryPayload = {
      schemaVersion: '1.0.0',
      mode: shards[0].mode,
      mergedAt: new Date().toISOString(),
      shardCount: shards.length,
      totalCells: mergedResults.length,
      totalBattles,
      totalErrors,
      totalAborts,
      totalViolations,
      totalShardCpuMs: totalElapsedMs,
      maxShardWallMs: maxShardElapsedMs,
      config: shards[0].config ?? {},
      results: mergedResults,
    };

    writeFileSync(resolve(outDir, 'summary.json'), JSON.stringify(summaryPayload, null, 2) + '\n');
    writeFileSync(resolve(outDir, 'summary.csv'), rowsToCsv(mergedResults));

    console.log(JSON.stringify({
      mode: summaryPayload.mode,
      outDir,
      shardCount: shards.length,
      totalCells: mergedResults.length,
      totalBattles,
      totalErrors,
      totalAborts,
      totalViolations,
      maxShardWallMs: maxShardElapsedMs,
    }, null, 2));
  } else {
    throw new Error(`Unknown subcommand: ${subcommand}. Expected plan, run-shard, or merge.`);
  }
}
