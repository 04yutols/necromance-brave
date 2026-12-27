import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION,
  NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION,
} from '../../packages/cardinal-engine/dist/index.js';
import {
  evaluateOpeningBalanceBattle,
} from '../../packages/cardinal-mcp/dist/simulator/NecromanceOpeningBalanceAuditor.js';
import { buildDirectStandardBossStart } from '../lib/compare-boss-policies.mjs';
import {
  LEGACY_VERSION,
  TRIAL_VERSION,
  extractBattleTrialRecord,
} from '../measure-demon-rework-p0.mjs';
import {
  ALL_THIRTEEN_JOBS,
  analyzeBattleTrial,
  buildMeasurementCells,
} from '../measure-wedge-redesign-stage2.mjs';

test('FORM_WINDOW auto-play supports both pass (new_off) and activate (new_job) across all 4 tier-2 jobs without errors', () => {
  const jobs = ['BREAKER_KNIGHT', 'HEALER', 'WEDGE', 'SOUL_MARSHAL'];
  for (const jobId of jobs) {
    const { save: legacyOff } = buildDirectStandardBossStart(
      'ENC_ARTISAN_GRAVEYARD_AREA_01_BOSS',
      LEGACY_VERSION,
      132,
      { id: jobId, stars: 2, demon: false },
    );
    const { save: newStart } = buildDirectStandardBossStart(
      'ENC_ARTISAN_GRAVEYARD_AREA_01_BOSS',
      TRIAL_VERSION,
      132,
      { id: jobId, stars: 2, demon: true },
    );

    const legacyRec = extractBattleTrialRecord(legacyOff, 'skill', 'auto');
    const passRec = extractBattleTrialRecord(newStart, 'skill', 'pass');
    const activeRec = extractBattleTrialRecord(newStart, 'skill', 'auto');
    const spamRec = extractBattleTrialRecord(newStart, 'spam', 'auto');

    assert.equal(legacyRec.error, undefined);
    assert.equal(passRec.error, undefined);
    assert.equal(activeRec.error, undefined);
    assert.equal(spamRec.error, undefined);

    // Passing all FORM_WINDOWs must match demon:false (no activation, identical battle outcome/CTB/damage)
    assert.equal(passRec.formActivations, 0);
    assert.ok(passRec.formWindowsPassed > 0, `${jobId} should encounter and pass FORM_WINDOW`);
    assert.equal(passRec.outcome, legacyRec.outcome);
    assert.equal(passRec.ctb, legacyRec.ctb);
    assert.equal(passRec.heroDamage, legacyRec.heroDamage);

    // Spam policy must also cleanly pass FORM_WINDOW without activating
    assert.equal(spamRec.formActivations, 0);

    // Active mode must activate Demon Form and use the job-specific skill
    assert.ok(activeRec.formActivations > 0, `${jobId} should activate demon form`);
    const usedJobSkill = Object.keys(activeRec.demonSkillUses).some(id => id.startsWith('NRA_DEMON_JOB_'));
    assert.ok(usedJobSkill, `${jobId} should use its job-specific demon skill (used: ${JSON.stringify(activeRec.demonSkillUses)})`);
  }
});

test('buildDirectStandardBossStart supports Depth 3 and Depth 4 depth bosses on 1.70.0', () => {
  for (const encounterId of ['ENC_DA_DEPTH_3_SUCCESSOR', 'ENC_NG_DEPTH_4_ASH_PILGRIM']) {
    const { save } = buildDirectStandardBossStart(
      encounterId,
      NECROMANCE_OPENING_DEMON_FORM_INTERRUPT_TRIAL_VERSION,
      132,
      { id: 'BREAKER_KNIGHT', stars: 2, demon: true },
    );
    assert.equal(save.story?.encounters[save.combat.encounterId]?.definitionId, encounterId);
    const res = evaluateOpeningBalanceBattle(save, 'skill', undefined, false, false, { demonFormMode: 'auto' });
    assert.equal(res.error, undefined);
    assert.ok(['VICTORY', 'DEFEAT', 'ABORT'].includes(res.outcome ?? ''));
  }
});

test('Stage 2 measurement runner supports PR C all-13-jobs edition (1.83.0) with zero errors and zero invariant violations', () => {
  const cells = buildMeasurementCells('round2', {
    baseEdition: 'prc_all13',
    bosses: ['ag01'],
    jobs: 'all13',
    modes: ['new_job'],
    policies: ['skill'],
    healerCandidates: [],
    marshalCandidates: [],
    breakerCandidates: [],
    includeControls: false,
  });
  assert.equal(cells.length, 13);
  assert.deepEqual(cells.map(c => c.jobId), [...ALL_THIRTEEN_JOBS]);

  for (const jobId of ALL_THIRTEEN_JOBS) {
    const { save } = buildDirectStandardBossStart(
      'ENC_ARTISAN_GRAVEYARD_AREA_01_BOSS',
      NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION,
      132,
      { id: jobId, stars: 2, demon: true },
    );
    const rec = analyzeBattleTrial(save, 'skill', 'auto');
    assert.equal(rec.error, undefined, `${jobId} battle errored: ${rec.error}`);
    assert.ok(rec.outcome === 'VICTORY' || rec.outcome === 'DEFEAT', `${jobId} unexpected outcome: ${rec.outcome}`);
    assert.deepEqual(rec.invariantViolations, [], `${jobId} invariant violations: ${JSON.stringify(rec.invariantViolations)}`);
    assert.ok(rec.activations > 0, `${jobId} should activate demon form`);
    assert.ok(rec.jobDemonSkillUses > 0, `${jobId} should cast its job-specific demon skill`);
  }
});
