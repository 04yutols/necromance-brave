import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NECROMANCE_CAMPAIGN_DEMON_FORM_STAGE1_VERSION,
  NECROMANCE_EQUIPMENT_DEMON_FORM_STAGE1_VERSION,
  NECROMANCE_EXECUTION_REGISTRY,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION,
  NecromanceExecutionRules,
  demonFormStage1ForVersion,
  enabledDefinitionAreaIdsForVersion,
  enabledDefinitionQuestIdsForVersion,
  hasNecromanceBossBreakF,
  hasNecromanceDemonFormStage1,
  necromanceFormTuningForVersion,
  openingBalanceForRegionEdition,
  validateNecromanceFormStateForVersion,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  necromanceJobEdition,
  type NecromanceSave,
  type Operation,
} from '../index.js';

const LEGACY_SUPPLY = 'NB-SUPPLY-CONTACT-1.61.0';
const LEGACY_CAMPAIGN = 'NB-CAMPAIGN-ENTRY-1.65.0';
const LEGACY_EQUIPMENT = 'NB-EQUIPMENT-1.54.0';

function createRunner(rulesetVersion: string, worldId: string, seed = 20261222) {
  let s = createNecromanceGame({ worldId, seed, rulesetVersion });
  const send = (operation: Operation) => {
    const seq = s.revision + 1;
    const res = applyNecromanceCommand(s, {
      producerId: 'DEMON_STAGE1_TEST',
      actionSeq: seq,
      commandId: `${worldId}_${seq}`,
      expectedRevision: s.revision,
      operation,
    });
    s = res.save;
    return res;
  };
  const auto = () => {
    let guard = 0;
    while (s.combat && s.combat.phase === 'AUTO_PENDING') {
      assert.ok(++guard < 250, 'auto advance exceeded guard');
      send({ kind: 'ADVANCE' });
    }
  };
  return {
    get s() { return s; },
    set s(v: NecromanceSave) { s = v; },
    send,
    auto,
    heroId: () => s.identity.protagonistId,
    enemyId: () => s.combat!.participants.find(p => p.role === 'ENEMY')!.id,
    form: () => s.combat!.control!.form!.state,
  };
}

/**
 * Enters a real Guardian boss encounter with bossBreak enabled, Demon Form learned,
 * and a live unbroken boss telegraph so 1.61.0 and 1.62.0 can be compared under
 * identical stats, seed, and command sequence.
 */
function enterGuardianReadyOnTelegraph(rulesetVersion: string, worldId: string) {
  const r = createRunner(rulesetVersion, worldId, 42);
  const winCombat = () => {
    let guard = 0;
    while (r.s.combat && r.s.combat.phase !== 'SETTLED' && ++guard < 250) {
      if (r.s.combat.phase === 'AUTO_PENDING') {
        r.send({ kind: 'ADVANCE' });
      } else {
        const enemy = r.enemyId();
        const heroSp = r.s.inventory.resourcesByOwner[r.heroId()].sp;
        const loadout = r.s.progression.training?.loadout;
        const equipped = loadout && 'skills' in loadout ? loadout.skills : [];
        const useBreak = equipped.includes('NRA_HERO_BREAK') && heroSp >= 15;
        r.send({ kind: 'ACT', abilityId: useBreak ? 'NRA_HERO_BREAK' : 'NRA_HERO_ATTACK', targetId: enemy });
      }
    }
    assert.equal(r.s.combat?.outcome, 'VICTORY');
    while (r.s.ownership.opportunities.some(o => o.choice === null)) {
      const opp = r.s.ownership.opportunities.find(o => o.choice === null)!;
      r.send({
        kind: 'ACQUIRE',
        opportunityId: opp.opportunityId,
        choice: r.s.ownership.ownedIds.length === 0 ? 'ACQUIRE' : 'MATERIAL',
      });
    }
  };
  // Collect opening clues so the Guardian boss tile (deepest) is unlocked, then enter Guardian.
  const sorties: readonly string[][] = [
    ['wolf', 'refuge', 'wagon', 'cistern', 'exit'],
    ['wolf', 'refuge', 'barracks', 'bridge', 'exit'],
    ['wolf', 'refuge', 'canal', 'chapel', 'exit'],
  ];
  for (const steps of sorties) {
    for (const id of r.s.ownership.ownedIds) {
      if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) {
        r.send({ kind: 'RECONSTRUCT', individualId: id });
      }
    }
    if (r.s.ownership.ownedIds.length > 0 && r.s.ownership.deployedIds.length === 0) {
      r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
    }
    r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    for (const tileId of steps) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId });
      if (r.s.combat && r.s.combat.phase !== 'SETTLED') winCombat();
    }
  }
  const heroId = r.heroId();
  // Grant Demon Form learning and solo loadout before entering Guardian (mirrors standard measurement setup).
  r.send({ kind: 'PREPARE', deployedIds: [], core: 'DOMINION' });
  r.s.progression.hero = { level: 10, xp: 0 };
  r.s.progression.necromancy = { level: 10, xp: 0 };
  r.s.progression.formLearning = { sourceResultId: 'STANDARD_JOB_FORM', scope: 'AUDIT_NOT_STORY_PROGRESS' };
  r.s.progression.training = {
    learned: [],
    lessonResults: [],
    loadout: { skills: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD', 'NRA_BIND'] },
  };
  r.send({ kind: 'RECOVER' });
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  for (const tileId of ['wolf', 'refuge', 'wagon', 'cistern']) {
    r.send({ kind: 'OPENING_BOARD_STEP', tileId });
    if (r.s.combat && r.s.combat.phase !== 'SETTLED') winCombat();
  }
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
  r.auto();
  const enemy = r.enemyId();
  // Inflate Guardian HP + break threshold proportionally so it survives all 4 Demon Strikes + recovery.
  const enemyPart = r.s.combat!.participants.find(p => p.id === enemy)!;
  enemyPart.stats.maxHp = 40000;
  if (enemyPart.stats18) enemyPart.stats18.maxHp = 40000;
  r.s.inventory.resourcesByOwner[enemy].hp = 40000;
  if (r.s.combat!.control!.enemyIntent?.breakThreshold !== undefined) {
    r.s.combat!.control!.enemyIntent.breakThreshold = 2072;
    r.s.combat!.control!.enemyIntent.breakGauge = 0;
  }

  // Prepare Demon Form: 1 HERO action + 1 NECROMANCY action.
  r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy });
  r.auto();
  r.send({ kind: 'ACT', abilityId: 'NRA_BIND', targetId: enemy });
  r.auto();
  assert.equal(r.form().kind, 'READY');

  // Advance until the boss has a fresh unbroken telegraph.
  let guard = 0;
  while (
    r.s.combat!.phase !== 'SETTLED' &&
    !(r.s.combat!.control!.enemyIntent && !r.s.combat!.control!.enemyIntent.broken &&
      r.s.combat!.control!.enemyIntent.breakThreshold !== undefined) &&
    ++guard < 40
  ) {
    r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy });
    r.auto();
  }
  assert.equal(r.s.combat!.phase, 'WAITING_INPUT');
  const intent = r.s.combat!.control!.enemyIntent;
  assert.ok(intent && !intent.broken && intent.breakThreshold !== undefined, 'expected active boss break telegraph');
  // Top up hero HP/SP so both versions can execute consecutive Demon Strikes and recovery actions.
  const heroPart = r.s.combat!.participants.find(p => p.id === heroId)!;
  r.s.inventory.resourcesByOwner[heroId].hp = heroPart.stats.maxHp;
  r.s.inventory.resourcesByOwner[heroId].sp = heroPart.stats.maxSp;
  return r;
}

test('demonFormStage1 edition promotes 1.62.0 to latest while preserving 1.61.0 lineage', () => {
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION);
  assert.equal(NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION, 'NB-SUPPLY-CONTACT-1.62.0');
  assert.equal(NECROMANCE_CAMPAIGN_DEMON_FORM_STAGE1_VERSION, 'NB-CAMPAIGN-ENTRY-1.66.0');
  assert.equal(NECROMANCE_EQUIPMENT_DEMON_FORM_STAGE1_VERSION, 'NB-EQUIPMENT-1.55.0');

  const newVersions = [
    NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION,
    NECROMANCE_CAMPAIGN_DEMON_FORM_STAGE1_VERSION,
    NECROMANCE_EQUIPMENT_DEMON_FORM_STAGE1_VERSION,
  ] as const;
  const legacyVersions = [LEGACY_SUPPLY, LEGACY_CAMPAIGN, LEGACY_EQUIPMENT, 'NB-FORM-1.0.0'] as const;

  for (const v of legacyVersions) {
    assert.equal(hasNecromanceDemonFormStage1(v), false, v);
    assert.equal(demonFormStage1ForVersion(v), undefined, v);
    assert.deepEqual(necromanceFormTuningForVersion(v), {
      opportunities: 3,
      recoveryNormalActions: 2,
      activationSp: 20,
      strikeBreakBonusBps: 0,
    });
    assert.equal(NECROMANCE_EXECUTION_REGISTRY[v].includes('DEMON_FORM_STAGE1'), false, v);
  }

  for (const v of newVersions) {
    assert.equal(hasNecromanceDemonFormStage1(v), true, v);
    assert.equal(hasNecromanceBossBreakF(v), true, v);
    assert.deepEqual(demonFormStage1ForVersion(v), {
      opportunities: 4,
      recoveryNormalActions: 3,
      strikeBreakBonusBps: 1000,
    });
    assert.deepEqual(necromanceFormTuningForVersion(v), {
      opportunities: 4,
      recoveryNormalActions: 3,
      activationSp: 20,
      strikeBreakBonusBps: 1000,
    });
    assert.equal(NECROMANCE_EXECUTION_REGISTRY[v].includes('DEMON_FORM_STAGE1'), true, v);
  }

  // Distinct digest, identical areas, quests, and boss balance vs 1.61.0.
  assert.notEqual(
    NecromanceExecutionRules.binding(NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION).rulesDigest,
    NecromanceExecutionRules.binding(LEGACY_SUPPLY).rulesDigest,
  );
  assert.deepEqual(
    [...enabledDefinitionAreaIdsForVersion(NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION)].sort(),
    [...enabledDefinitionAreaIdsForVersion(LEGACY_SUPPLY)].sort(),
  );
  assert.deepEqual(
    [...enabledDefinitionQuestIdsForVersion(NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION)].sort(),
    [...enabledDefinitionQuestIdsForVersion(LEGACY_SUPPLY)].sort(),
  );
  assert.deepEqual(
    openingBalanceForRegionEdition(NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION),
    openingBalanceForRegionEdition(LEGACY_SUPPLY),
  );
  assert.ok(necromanceJobEdition(NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION));

  // Explicit upgrade from decoded 1.61.0 save -> 1.62.0 replays identically while keeping 1.61.0 save immutable.
  const rUpgrade = createRunner(LEGACY_SUPPLY, 'DF_UPGRADE_TEST', 7);
  rUpgrade.send({ kind: 'OPENING_BEGIN' });
  const beforeBytes = encodeNecromanceSave(rUpgrade.s);
  const decodedLegacy = decodeNecromanceSave(beforeBytes);
  assert.equal(decodedLegacy.rules.rulesetVersion, LEGACY_SUPPLY);
  assert.equal(hasNecromanceDemonFormStage1(decodedLegacy.rules.rulesetVersion), false);
  rUpgrade.s = decodedLegacy;
  rUpgrade.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION });
  assert.equal(rUpgrade.s.rules.rulesetVersion, NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION);
  assert.equal(hasNecromanceDemonFormStage1(rUpgrade.s.rules.rulesetVersion), true);
  assert.equal(necromanceFormTuningForVersion(rUpgrade.s.rules.rulesetVersion).opportunities, 4);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rUpgrade.s)), rUpgrade.s);
  assert.equal(decodeNecromanceSave(beforeBytes).rules.rulesetVersion, LEGACY_SUPPLY);
});

test('validateNecromanceFormStateForVersion enforces 3/2 bounds on 1.61.0 and 4/3 bounds on 1.62.0', () => {
  assert.deepEqual(
    validateNecromanceFormStateForVersion({ kind: 'ACTIVE', activationResultId: 'A1', remainingOpportunities: 3 }, LEGACY_SUPPLY),
    { kind: 'ACTIVE', activationResultId: 'A1', remainingOpportunities: 3 },
  );
  assert.throws(() =>
    validateNecromanceFormStateForVersion({ kind: 'ACTIVE', activationResultId: 'A1', remainingOpportunities: 4 }, LEGACY_SUPPLY),
  );
  assert.deepEqual(
    validateNecromanceFormStateForVersion({ kind: 'RECOVERING', remainingNormalActions: 2 }, LEGACY_SUPPLY),
    { kind: 'RECOVERING', remainingNormalActions: 2 },
  );
  assert.throws(() =>
    validateNecromanceFormStateForVersion({ kind: 'RECOVERING', remainingNormalActions: 3 }, LEGACY_SUPPLY),
  );

  assert.deepEqual(
    validateNecromanceFormStateForVersion(
      { kind: 'ACTIVE', activationResultId: 'A1', remainingOpportunities: 4 },
      NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION,
    ),
    { kind: 'ACTIVE', activationResultId: 'A1', remainingOpportunities: 4 },
  );
  assert.throws(() =>
    validateNecromanceFormStateForVersion(
      { kind: 'ACTIVE', activationResultId: 'A1', remainingOpportunities: 5 },
      NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION,
    ),
  );
  assert.deepEqual(
    validateNecromanceFormStateForVersion(
      { kind: 'RECOVERING', remainingNormalActions: 3 },
      NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION,
    ),
    { kind: 'RECOVERING', remainingNormalActions: 3 },
  );
  assert.throws(() =>
    validateNecromanceFormStateForVersion(
      { kind: 'RECOVERING', remainingNormalActions: 4 },
      NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION,
    ),
  );
});

test('1.62.0 grants 4 active opportunities, 3 recovery actions, and +10% threshold break gauge per Demon Strike while 1.61.0 stays 3/2/+0', () => {
  const rOld = enterGuardianReadyOnTelegraph(LEGACY_SUPPLY, 'DF_CMP_SHARED');
  const rNew = enterGuardianReadyOnTelegraph(NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION, 'DF_CMP_SHARED');

  const enemyOld = rOld.enemyId();
  const enemyNew = rNew.enemyId();
  const intentOldBefore = structuredClone(rOld.s.combat!.control!.enemyIntent!);
  const intentNewBefore = structuredClone(rNew.s.combat!.control!.enemyIntent!);
  assert.equal(intentOldBefore.breakThreshold, intentNewBefore.breakThreshold);
  assert.equal(intentOldBefore.breakGauge, intentNewBefore.breakGauge);

  // Hand 1 (ACTIVATE + NRA_DEMON_STRIKE)
  const hpOldBefore1 = rOld.s.inventory.resourcesByOwner[enemyOld].hp;
  const hpNewBefore1 = rNew.s.inventory.resourcesByOwner[enemyNew].hp;
  rOld.send({
    kind: 'ACT_FORM', mode: 'ACTIVATE', abilityId: 'NRA_DEMON_STRIKE',
    targetId: enemyOld, strikeBinding: 'KEEP', directive: null, policyChanges: {},
  });
  rNew.send({
    kind: 'ACT_FORM', mode: 'ACTIVATE', abilityId: 'NRA_DEMON_STRIKE',
    targetId: enemyNew, strikeBinding: 'KEEP', directive: null, policyChanges: {},
  });

  const dmgOld1 = hpOldBefore1 - rOld.s.inventory.resourcesByOwner[enemyOld].hp;
  const dmgNew1 = hpNewBefore1 - rNew.s.inventory.resourcesByOwner[enemyNew].hp;
  assert.equal(dmgOld1, dmgNew1);

  // Duration after 1st hand: 2 left on 1.61.0 (total 3), 3 left on 1.62.0 (total 4).
  assert.equal(rOld.form().kind, 'ACTIVE');
  assert.equal(rNew.form().kind, 'ACTIVE');
  if (rOld.form().kind === 'ACTIVE') assert.equal((rOld.form() as { remainingOpportunities: number }).remainingOpportunities, 2);
  if (rNew.form().kind === 'ACTIVE') assert.equal((rNew.form() as { remainingOpportunities: number }).remainingOpportunities, 3);

  // Break gauge progression on 1st Demon Strike:
  // 1.61.0 advances by actual damage only; 1.62.0 adds floor(threshold * 1000 / 10000).
  const expectedBonus = Math.floor(intentNewBefore.breakThreshold! * 1000 / 10000);
  assert.ok(expectedBonus > 0);
  const oldGauge1 = rOld.s.combat!.control!.enemyIntent!.breakGauge!;
  const newGauge1 = rNew.s.combat!.control!.enemyIntent!.breakGauge!;
  assert.equal(oldGauge1, Math.min(intentOldBefore.breakThreshold!, (intentOldBefore.breakGauge ?? 0) + dmgOld1));
  assert.equal(newGauge1, Math.min(intentNewBefore.breakThreshold!, (intentNewBefore.breakGauge ?? 0) + dmgNew1 + expectedBonus));
  assert.equal(newGauge1 - oldGauge1, expectedBonus);

  // Hand 2 (NONE + NRA_DEMON_STRIKE) also receives the break bonus on 1.62.0 while telegraph stays open.
  rOld.auto();
  rNew.auto();
  const intentOldBefore2 = structuredClone(rOld.s.combat!.control!.enemyIntent!);
  const intentNewBefore2 = structuredClone(rNew.s.combat!.control!.enemyIntent!);
  assert.equal(intentNewBefore2.broken, false);
  const hpOldBefore2 = rOld.s.inventory.resourcesByOwner[enemyOld].hp;
  const hpNewBefore2 = rNew.s.inventory.resourcesByOwner[enemyNew].hp;
  rOld.send({
    kind: 'ACT_FORM', mode: 'NONE', abilityId: 'NRA_DEMON_STRIKE',
    targetId: enemyOld, strikeBinding: 'KEEP', directive: null, policyChanges: {},
  });
  rNew.send({
    kind: 'ACT_FORM', mode: 'NONE', abilityId: 'NRA_DEMON_STRIKE',
    targetId: enemyNew, strikeBinding: 'KEEP', directive: null, policyChanges: {},
  });
  const dmgOld2 = hpOldBefore2 - rOld.s.inventory.resourcesByOwner[enemyOld].hp;
  const dmgNew2 = hpNewBefore2 - rNew.s.inventory.resourcesByOwner[enemyNew].hp;
  assert.equal(dmgOld2, dmgNew2);
  assert.equal(
    rOld.s.combat!.control!.enemyIntent!.breakGauge,
    Math.min(intentOldBefore2.breakThreshold!, (intentOldBefore2.breakGauge ?? 0) + dmgOld2),
  );
  assert.equal(
    rNew.s.combat!.control!.enemyIntent!.breakGauge,
    Math.min(intentNewBefore2.breakThreshold!, (intentNewBefore2.breakGauge ?? 0) + dmgNew2 + expectedBonus),
  );
  assert.equal(rOld.form().kind, 'ACTIVE');
  assert.equal(rNew.form().kind, 'ACTIVE');
  if (rOld.form().kind === 'ACTIVE') assert.equal((rOld.form() as { remainingOpportunities: number }).remainingOpportunities, 1);
  if (rNew.form().kind === 'ACTIVE') assert.equal((rNew.form() as { remainingOpportunities: number }).remainingOpportunities, 2);

  // Hand 3: 1.61.0 expires into RECOVERING(2); 1.62.0 stays ACTIVE(1).
  rOld.auto();
  rNew.auto();
  rOld.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemyOld });
  rNew.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemyNew });
  assert.deepEqual(rOld.form(), { kind: 'RECOVERING', remainingNormalActions: 2 });
  assert.equal(rNew.form().kind, 'ACTIVE');
  if (rNew.form().kind === 'ACTIVE') assert.equal((rNew.form() as { remainingOpportunities: number }).remainingOpportunities, 1);

  // Hand 4 on 1.62.0: expires into RECOVERING(3).
  rNew.auto();
  rNew.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemyNew });
  assert.deepEqual(rNew.form(), { kind: 'RECOVERING', remainingNormalActions: 3 });

  // Recovery countdown on 1.61.0: 2 normal actions -> PREPARING.
  rOld.auto();
  rOld.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemyOld });
  assert.deepEqual(rOld.form(), { kind: 'RECOVERING', remainingNormalActions: 1 });
  rOld.auto();
  rOld.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemyOld });
  assert.equal(rOld.form().kind, 'PREPARING');

  // Recovery countdown on 1.62.0: 3 normal actions -> PREPARING.
  rNew.auto();
  rNew.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemyNew });
  assert.deepEqual(rNew.form(), { kind: 'RECOVERING', remainingNormalActions: 2 });
  rNew.auto();
  rNew.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemyNew });
  assert.deepEqual(rNew.form(), { kind: 'RECOVERING', remainingNormalActions: 1 });
  rNew.auto();
  rNew.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemyNew });
  assert.equal(rNew.form().kind, 'PREPARING');
});

test('1.62.0 voluntary DISMISS enters RECOVERING(3) and non-Demon-Strike attacks receive no break bonus', () => {
  const r = enterGuardianReadyOnTelegraph(NECROMANCE_OPENING_DEMON_FORM_STAGE1_VERSION, 'DF_DISMISS_NEW');
  const enemy = r.enemyId();
  const hero = r.heroId();
  r.send({
    kind: 'ACT_FORM', mode: 'ACTIVATE', abilityId: 'NRA_DEMON_GUARD',
    targetId: hero, strikeBinding: 'KEEP', directive: null, policyChanges: {},
  });
  assert.equal(r.form().kind, 'ACTIVE');
  if (r.form().kind === 'ACTIVE') assert.equal((r.form() as { remainingOpportunities: number }).remainingOpportunities, 3);
  r.auto();

  const intentBefore = structuredClone(r.s.combat!.control!.enemyIntent!);
  assert.equal(intentBefore.broken, false);
  const hpBefore = r.s.inventory.resourcesByOwner[enemy].hp;
  r.send({
    kind: 'ACT_FORM', mode: 'DISMISS', abilityId: 'NRA_HERO_ATTACK',
    targetId: enemy, strikeBinding: 'KEEP', directive: null, policyChanges: {},
  });
  const dmg = hpBefore - r.s.inventory.resourcesByOwner[enemy].hp;
  // Normal attack during dismiss must NOT get strikeBreakBonusBps.
  assert.equal(
    r.s.combat!.control!.enemyIntent!.breakGauge,
    Math.min(intentBefore.breakThreshold!, (intentBefore.breakGauge ?? 0) + dmg),
  );
  assert.deepEqual(r.form(), { kind: 'RECOVERING', remainingNormalActions: 3 });

  // Requires exactly 3 subsequent normal actions to return to PREPARING.
  r.auto();
  r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy });
  assert.deepEqual(r.form(), { kind: 'RECOVERING', remainingNormalActions: 2 });
  r.auto();
  r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy });
  assert.deepEqual(r.form(), { kind: 'RECOVERING', remainingNormalActions: 1 });
  r.auto();
  r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy });
  assert.equal(r.form().kind, 'PREPARING');
});
