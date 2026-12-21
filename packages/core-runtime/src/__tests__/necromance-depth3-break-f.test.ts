import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NECROMANCE_CAMPAIGN_DEPTH3_BREAK_F_VERSION,
  NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
  NECROMANCE_EXECUTION_REGISTRY,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
  NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
  NecromanceExecutionRules,
  bossBreakFForVersion,
  breakWeakPointForVersion,
  getRegisteredRegionArea,
  hasNecromanceBossBreakF,
  necromanceApplyBreakWeakPointDamage,
  necromanceApplyDirectAttackPower,
  necromanceBossBreakFRules,
  necromanceBreakWeakPointRules,
  necromanceBossFrenzyDirectPowerBps,
  necromanceBossFrenzyStage,
  necromanceBossFrenzyWindupCounts,
  openingBalanceForRegionEdition,
  validateAreaDefinitionShape,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  necromanceBossFrenzyState,
} from '../index.js';
import type { NecromanceSave, Operation } from '../index.js';

function createRunner(rulesetVersion: string, worldId: string, seed = 42) {
  let s = createNecromanceGame({ worldId, seed, rulesetVersion });
  let seq = 0;
  const send = (operation: Operation) => {
    seq++;
    const res = applyNecromanceCommand(s, {
      producerId: 'break_f_test',
      actionSeq: seq,
      commandId: `${worldId}_${seq}`,
      expectedRevision: s.revision,
      operation,
    });
    s = res.save;
    return res;
  };
  return {
    get s() { return s; },
    set s(v: NecromanceSave) { s = v; },
    send,
  };
}

function enterGuardianSoloBoss(rulesetVersion: string, equipmentVersion: string, worldId: string, seed = 42) {
  const r = createRunner(rulesetVersion, worldId, seed);
  const winCombat = () => {
    if (!r.s.combat) return;
    let guard = 0;
    while (r.s.combat && r.s.combat.phase !== 'SETTLED' && ++guard < 250) {
      if (r.s.combat.phase === 'AUTO_PENDING') {
        r.send({ kind: 'ADVANCE' });
      } else {
        const enemy = r.s.combat.participants.find(p => p.role === 'ENEMY')!;
        const heroId = r.s.identity.protagonistId;
        const heroSp = r.s.inventory.resourcesByOwner[heroId].sp;
        const loadout = r.s.progression.training?.loadout;
        const equipped = loadout && 'skills' in loadout ? loadout.skills : [];
        const useBreak = equipped.includes('NRA_HERO_BREAK') && heroSp >= 15;
        r.send({ kind: 'ACT', abilityId: useBreak ? 'NRA_HERO_BREAK' : 'NRA_HERO_ATTACK', targetId: enemy.id });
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
  // Collect clues and clear guardian once, then upgrade to equipment version
  const sorties: readonly string[][] = [
    ['wolf', 'refuge', 'wagon', 'cistern', 'exit'],
    ['wolf', 'refuge', 'barracks', 'bridge', 'exit'],
    ['wolf', 'refuge', 'canal', 'chapel', 'exit'],
    ['wolf', 'refuge', 'canal', 'chapel', 'exit'],
    ['wolf', 'refuge', 'canal', 'chapel', 'exit'],
    ['wolf', 'refuge', 'wagon', 'cistern', 'deepest', 'exit'],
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
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: equipmentVersion });
  r.send({ kind: 'PREPARE', deployedIds: [], core: r.s.progression.core });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD', 'NRA_BIND'] }, policies: {} });
  // Re-enter Guardian boss solo
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  for (const tileId of ['wolf', 'refuge', 'wagon', 'cistern', 'deepest']) {
    r.send({ kind: 'OPENING_BOARD_STEP', tileId });
    if (tileId !== 'deepest' && r.s.combat && r.s.combat.phase !== 'SETTLED') winCombat();
  }
  assert.equal(r.s.story?.encounters[r.s.combat!.encounterId]?.definitionId, 'NBO_ENCOUNTER_GUARDIAN');
  return r;
}

function withBreakFOverride(
  version: string,
  mutate: (cfg: NonNullable<ReturnType<typeof openingBalanceForRegionEdition>>['bossBreakF']) => void,
  fn: () => void,
) {
  const balance = openingBalanceForRegionEdition(version)!;
  assert.ok(balance?.bossBreakF, `Expected bossBreakF balance for ${version}`);
  const snapshot = structuredClone(balance.bossBreakF);
  mutate(balance.bossBreakF);
  try {
    fn();
  } finally {
    balance.bossBreakF = snapshot;
  }
}

function collectBossDecisions(
  r: ReturnType<typeof createRunner>,
  targetDecisionCount: number,
  heroSkill: 'NRA_HERO_GUARD' | 'NRA_HERO_ATTACK' = 'NRA_HERO_GUARD',
) {
  const heroId = r.s.identity.protagonistId;
  const hero = r.s.combat!.participants.find(p => p.id === heroId)!;
  const enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  // High HP so battle runs cleanly through all decisions without dying
  hero.stats.maxHp = 50000;
  if (hero.stats18) hero.stats18.maxHp = 50000;
  r.s.inventory.resourcesByOwner[heroId].hp = 50000;
  enemy.stats.maxHp = 200000;
  if (enemy.stats18) enemy.stats18.maxHp = 200000;
  r.s.inventory.resourcesByOwner[enemy.id].hp = 200000;

  const decisions: Array<{ kind: 'HEAVY' | 'ATTACK'; damage?: number; powerBps?: number }> = [];
  let guard = 0;
  while (decisions.length < targetDecisionCount && r.s.combat && r.s.combat.phase !== 'SETTLED' && ++guard < 400) {
    const prevLen = r.s.events.outbox.length;
    if (r.s.combat.phase === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      const sp = r.s.inventory.resourcesByOwner[heroId].sp;
      if (heroSkill === 'NRA_HERO_GUARD' && sp >= 10) {
        r.send({ kind: 'ACT', abilityId: 'NRA_HERO_GUARD', targetId: heroId });
      } else {
        r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
      }
    }
    const added = r.s.events.outbox.slice(prevLen);
    for (const ev of added) {
      if (ev.kind === 'ENEMY_PREPARED') {
        decisions.push({ kind: 'HEAVY' });
      } else if (ev.kind === 'ACTION_RESOLVED' && ev.payload.abilityId === 'ENEMY_ATTACK' && !ev.payload.weakenedFrom) {
        decisions.push({
          kind: 'ATTACK',
          damage: Number(ev.payload.damage),
          powerBps: typeof ev.payload.directAttackPowerBps === 'number' ? ev.payload.directAttackPowerBps : undefined,
        });
      }
    }
  }
  return decisions;
}

test('Depth 3 F-plan edition 1.56.0 is strictly version-gated while latest stays 1.55.0', () => {
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, 'NB-SUPPLY-CONTACT-1.55.0');
  assert.equal(NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION, 'NB-SUPPLY-CONTACT-1.56.0');
  assert.equal(NECROMANCE_CAMPAIGN_DEPTH3_BREAK_F_VERSION, 'NB-CAMPAIGN-ENTRY-1.60.0');
  assert.equal(NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION, 'NB-EQUIPMENT-1.49.0');

  for (const legacy of [
    'NB-SUPPLY-CONTACT-1.54.0',
    'NB-SUPPLY-CONTACT-1.55.0',
    'NB-CAMPAIGN-ENTRY-1.59.0',
    'NB-EQUIPMENT-1.48.0',
  ]) {
    assert.equal(hasNecromanceBossBreakF(legacy), false, `${legacy} must not activate bossBreakF`);
    assert.equal(bossBreakFForVersion(legacy), undefined);
    assert.equal(NECROMANCE_EXECUTION_REGISTRY[legacy].includes('BOSS_BREAK_F'), false);
  }

  for (const next of [
    NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
    NECROMANCE_CAMPAIGN_DEPTH3_BREAK_F_VERSION,
    NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
  ]) {
    assert.equal(hasNecromanceBossBreakF(next), true, `${next} must activate bossBreakF`);
    assert.deepEqual(bossBreakFForVersion(next), {
      defaultActionPattern: necromanceBossBreakFRules.defaultActionPattern,
      defaultDirectAttackPowerBps: necromanceBossBreakFRules.defaultDirectAttackPowerBps,
      decisionIndexedPattern: true,
      frenzy: necromanceBossBreakFRules.defaultFrenzy,
    });
    assert.equal(NECROMANCE_EXECUTION_REGISTRY[next].includes('BOSS_BREAK_F'), true);
  }

  assert.notEqual(
    NecromanceExecutionRules.binding(NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION).rulesDigest,
    NecromanceExecutionRules.binding(NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION).rulesDigest,
  );
  assert.equal(necromanceApplyDirectAttackPower(1000, 10000), 1000);
  assert.equal(necromanceApplyDirectAttackPower(1000, 7000), 700);
  assert.equal(necromanceApplyDirectAttackPower(1000, 15000), 1500);
  assert.equal(necromanceApplyDirectAttackPower(1, 1), 1);

  // Old save upgrade chain 1.54.0 -> 1.55.0 -> 1.56.0 round-trips cleanly
  const r = createRunner('NB-SUPPLY-CONTACT-1.54.0', 'BREAK_F_UPGRADE', 11);
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-SUPPLY-CONTACT-1.55.0' });
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION });
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
});

test('1.56.0 advances actionPattern by decision count (1:1, 2:1, 1:2) and preserves opening telegraph', () => {
  // Default 1:1 pattern: HEAVY, ATTACK, HEAVY, ATTACK, HEAVY, ATTACK
  const r11 = enterGuardianSoloBoss(
    NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
    NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
    'BREAK_F_PAT_11',
    42,
  );
  const seq11 = collectBossDecisions(r11, 6);
  assert.deepEqual(seq11.map(d => d.kind), ['HEAVY', 'ATTACK', 'HEAVY', 'ATTACK', 'HEAVY', 'ATTACK']);
  assert.equal(r11.s.combat!.control!.enemyDecisionSeq, 6);
  assert.equal(r11.s.combat!.control!.metrics.directAttacks, 3);

  // 2:1 pattern: HEAVY, HEAVY, ATTACK, HEAVY, HEAVY, ATTACK
  withBreakFOverride(
    NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
    cfg => { cfg!.bossActionPattern.NBO_ENCOUNTER_GUARDIAN = ['HEAVY', 'HEAVY', 'ATTACK']; },
    () => {
      const r21 = enterGuardianSoloBoss(
        NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
        NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
        'BREAK_F_PAT_21',
        42,
      );
      const seq21 = collectBossDecisions(r21, 6);
      assert.deepEqual(seq21.map(d => d.kind), ['HEAVY', 'HEAVY', 'ATTACK', 'HEAVY', 'HEAVY', 'ATTACK']);
    },
  );

  // 1:2 pattern: HEAVY, ATTACK, ATTACK, HEAVY, ATTACK, ATTACK
  withBreakFOverride(
    NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
    cfg => { cfg!.bossActionPattern.NBO_ENCOUNTER_GUARDIAN = ['HEAVY', 'ATTACK', 'ATTACK']; },
    () => {
      const r12 = enterGuardianSoloBoss(
        NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
        NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
        'BREAK_F_PAT_12',
        42,
      );
      const seq12 = collectBossDecisions(r12, 6);
      assert.deepEqual(seq12.map(d => d.kind), ['HEAVY', 'ATTACK', 'ATTACK', 'HEAVY', 'ATTACK', 'ATTACK']);
    },
  );

  // Opening telegraph is preserved even if pattern starts with ATTACK (firstAttackWindup: true)
  withBreakFOverride(
    NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
    cfg => { cfg!.bossActionPattern.NBO_ENCOUNTER_GUARDIAN = ['ATTACK', 'HEAVY']; },
    () => {
      const rOpen = enterGuardianSoloBoss(
        NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
        NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
        'BREAK_F_OPEN_WINDUP',
        42,
      );
      const seqOpen = collectBossDecisions(rOpen, 4);
      assert.equal(seqOpen[0].kind, 'HEAVY', 'first boss decision must keep opening telegraph');
      assert.deepEqual(seqOpen.map(d => d.kind), ['HEAVY', 'HEAVY', 'ATTACK', 'HEAVY']);
    },
  );
});

test('1.55.0 legacy boss keeps all-HEAVY behavior and does not add Break-F state keys', () => {
  const rLegacy = enterGuardianSoloBoss(
    NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
    'NB-EQUIPMENT-1.48.0',
    'BREAK_F_LEGACY_155',
    42,
  );
  const seq = collectBossDecisions(rLegacy, 4);
  assert.deepEqual(seq.map(d => d.kind), ['HEAVY', 'HEAVY', 'HEAVY', 'HEAVY']);
  assert.equal('enemyDecisionSeq' in rLegacy.s.combat!.control!, false);
  assert.equal('directAttacks' in rLegacy.s.combat!.control!.metrics, false);
});

test('directAttackPowerBps scales direct ENEMY_ATTACK damage without altering HEAVY damage', () => {
  const measureDirectAndHeavy = (directBps: number, worldId: string) => {
    let directDamage = 0;
    let heavyDamage = 0;
    withBreakFOverride(
      NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
      cfg => { cfg!.bossDirectAttackPowerBps.NBO_ENCOUNTER_GUARDIAN = directBps; },
      () => {
        const r = enterGuardianSoloBoss(
          NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
          NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
          worldId,
          77,
        );
        const heroId = r.s.identity.protagonistId;
        const hero = r.s.combat!.participants.find(p => p.id === heroId)!;
        const enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
        hero.stats.maxHp = 50000;
        if (hero.stats18) hero.stats18.maxHp = 50000;
        r.s.inventory.resourcesByOwner[heroId].hp = 50000;
        enemy.stats.maxHp = 200000;
        if (enemy.stats18) enemy.stats18.maxHp = 200000;
        r.s.inventory.resourcesByOwner[enemy.id].hp = 200000;
        // Raise enemy ATK so defense subtraction doesn't floor damage to 1
        enemy.stats.atk = 500;
        if (enemy.stats18) enemy.stats18.patk = 500;

        let guard = 0;
        while ((heavyDamage === 0 || directDamage === 0) && r.s.combat && r.s.combat.phase !== 'SETTLED' && ++guard < 200) {
          const prevLen = r.s.events.outbox.length;
          if (r.s.combat.phase === 'AUTO_PENDING') {
            r.send({ kind: 'ADVANCE' });
          } else {
            r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
          }
          for (const ev of r.s.events.outbox.slice(prevLen)) {
            if (ev.kind === 'ACTION_RESOLVED' && ev.payload.abilityId === 'HEAVY' && heavyDamage === 0) {
              heavyDamage = Number(ev.payload.damage);
            }
            if (ev.kind === 'ACTION_RESOLVED' && ev.payload.abilityId === 'ENEMY_ATTACK' && !ev.payload.weakenedFrom && directDamage === 0) {
              directDamage = Number(ev.payload.damage);
              assert.equal(ev.payload.directAttack, true);
              assert.equal(ev.payload.directAttackPowerBps, directBps);
            }
          }
        }
      },
    );
    return { directDamage, heavyDamage };
  };

  const base = measureDirectAndHeavy(10000, 'BREAK_F_PWR_100');
  const half = measureDirectAndHeavy(5000, 'BREAK_F_PWR_50');
  const strong = measureDirectAndHeavy(15000, 'BREAK_F_PWR_150');

  assert.ok(base.heavyDamage > 0 && base.directDamage > 0);
  assert.equal(half.heavyDamage, base.heavyDamage, 'HEAVY damage must not change when directAttackPowerBps changes');
  assert.equal(strong.heavyDamage, base.heavyDamage, 'HEAVY damage must not change when directAttackPowerBps changes');
  assert.ok(half.directDamage < base.directDamage, `expected 50% direct (${half.directDamage}) < 100% (${base.directDamage})`);
  assert.ok(strong.directDamage > base.directDamage, `expected 150% direct (${strong.directDamage}) > 100% (${base.directDamage})`);
});

test('region area definition validation accepts and validates Depth 3 boss direct-attack fields', () => {
  const found = getRegisteredRegionArea('BOTTOM_COURT_AREA_01')!;
  const region = found.region;
  const area = structuredClone(found.area);
  const bossEnc = area.encounters.find(e => e.id === area.boss.encounterId)!;

  (bossEnc.combat as Record<string, unknown>).actionPattern = ['HEAVY', 'ATTACK'];
  (bossEnc.combat as Record<string, unknown>).directAttackPowerBps = 7500;
  (bossEnc.combat as Record<string, unknown>).directAttackLabel = '断罪の薙ぎ払い';
  (bossEnc.combat as Record<string, unknown>).directAttackEffect = 'slash';
  (bossEnc.combat as Record<string, unknown>).frenzy = { triggerHeroTurns: 45, stageIntervalHeroTurns: 4 };
  const valid = validateAreaDefinitionShape(area, region, NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION);
  assert.equal(valid.valid, true, valid.errors.join('; '));

  const badFrenzy = structuredClone(area);
  (badFrenzy.encounters.find(e => e.id === area.boss.encounterId)!.combat as Record<string, unknown>).frenzy = { triggerHeroTurns: -1 };
  assert.equal(validateAreaDefinitionShape(badFrenzy, region, NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION).valid, false);

  const badPattern = structuredClone(area);
  (badPattern.encounters.find(e => e.id === area.boss.encounterId)!.combat as Record<string, unknown>).actionPattern = [];
  assert.equal(validateAreaDefinitionShape(badPattern, region, NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION).valid, false);

  const badPower = structuredClone(area);
  (badPower.encounters.find(e => e.id === area.boss.encounterId)!.combat as Record<string, unknown>).directAttackPowerBps = 0;
  assert.equal(validateAreaDefinitionShape(badPower, region, NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION).valid, false);
});

test('1.56.0 boss battle with direct attacks passes deterministic save/replay round-trip', () => {
  const r = enterGuardianSoloBoss(
    NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
    NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
    'BREAK_F_REPLAY',
    99,
  );
  // Run until at least one direct attack has occurred in natural battle (no state tampering)
  let sawDirect = false;
  let guard = 0;
  while (!sawDirect && r.s.combat && r.s.combat.phase !== 'SETTLED' && ++guard < 120) {
    if (r.s.combat.phase === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      const heroId = r.s.identity.protagonistId;
      const enemy = r.s.combat.participants.find(p => p.role === 'ENEMY')!;
      const sp = r.s.inventory.resourcesByOwner[heroId].sp;
      r.send({
        kind: 'ACT',
        abilityId: sp >= 10 ? 'NRA_HERO_GUARD' : 'NRA_HERO_ATTACK',
        targetId: sp >= 10 ? heroId : enemy.id,
      });
    }
    if ((r.s.combat?.control?.metrics.directAttacks ?? 0) > 0) sawDirect = true;
  }
  assert.equal(sawDirect, true, 'must observe at least one direct attack in 1.56.0 boss battle');
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
});

test('frenzy pure helpers default to 59 turns and accept external trigger/stage overrides (e.g. 45 turns)', () => {
  const def = necromanceBossBreakFRules.defaultFrenzy;
  assert.equal(def.triggerHeroTurns, 59);
  assert.equal(necromanceBossFrenzyStage(58, def), 0);
  assert.equal(necromanceBossFrenzyStage(59, def), 1);
  assert.equal(necromanceBossFrenzyStage(63, def), 1);
  assert.equal(necromanceBossFrenzyStage(64, def), 2);
  assert.equal(necromanceBossFrenzyStage(69, def), 3);
  assert.equal(necromanceBossFrenzyStage(120, def), 3);

  const early = { ...def, triggerHeroTurns: 45, stageIntervalHeroTurns: 4 };
  assert.equal(necromanceBossFrenzyStage(44, early), 0);
  assert.equal(necromanceBossFrenzyStage(45, early), 1);
  assert.equal(necromanceBossFrenzyStage(49, early), 2);
  assert.equal(necromanceBossFrenzyStage(53, early), 3);

  assert.equal(necromanceBossFrenzyStage(100, { ...def, triggerHeroTurns: 0 }), 0);
  assert.equal(necromanceBossFrenzyDirectPowerBps(7000, def.stages[0]), 10500);
  assert.equal(necromanceBossFrenzyDirectPowerBps(7000, def.stages[1]), 14000);
  assert.equal(necromanceBossFrenzyWindupCounts(36, def.stages[0], def.minWindupCounts), 28);
  assert.equal(necromanceBossFrenzyWindupCounts(36, def.stages[1], def.minWindupCounts), 24);
  assert.equal(necromanceBossFrenzyWindupCounts(36, def.stages[2], def.minWindupCounts), 20);
  assert.equal(necromanceBossFrenzyWindupCounts(12, def.stages[2], def.minWindupCounts), 8);
});

test('1.56.0 boss frenzy activates at configured hero turn, escalates staged pressure (power/pattern/windup), and continues combat', () => {
  withBreakFOverride(
    NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
    cfg => {
      cfg!.bossFrenzy.NBO_ENCOUNTER_GUARDIAN = {
        triggerHeroTurns: 6,
        stageIntervalHeroTurns: 10,
        minWindupCounts: 8,
        stages: [
          { directAttackPowerBonusBps: 5000, actionPattern: ['ATTACK', 'ATTACK', 'HEAVY'], windupReductionCounts: 10 },
          { directAttackPowerBonusBps: 12000, actionPattern: ['ATTACK', 'ATTACK', 'ATTACK', 'HEAVY'], windupReductionCounts: 18 },
        ],
      };
    },
    () => {
      const r = enterGuardianSoloBoss(
        NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
        NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
        'BREAK_F_FRENZY_STAGED',
        55,
      );
      const heroId = r.s.identity.protagonistId;
      const hero = r.s.combat!.participants.find(p => p.id === heroId)!;
      const enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
      hero.stats.maxHp = 80000;
      if (hero.stats18) hero.stats18.maxHp = 80000;
      r.s.inventory.resourcesByOwner[heroId].hp = 80000;
      enemy.stats.maxHp = 400000;
      if (enemy.stats18) enemy.stats18.maxHp = 400000;
      r.s.inventory.resourcesByOwner[enemy.id].hp = 400000;
      enemy.stats.atk = 600;
      if (enemy.stats18) enemy.stats18.patk = 600;

      const directPowerByStage = new Map<number, number[]>();
      const windupByStage = new Map<number, number[]>();
      const decisionsByStage = new Map<number, string[]>();
      const frenzyEvents: Array<{ stage: number; heroTurn: number }> = [];

      let guard = 0;
      while ((r.s.combat!.control!.metrics.heroOpportunities < 30) && r.s.combat!.phase !== 'SETTLED' && ++guard < 500) {
        const prevLen = r.s.events.outbox.length;
        const stageBefore = necromanceBossFrenzyState(r.s)?.stage ?? 0;
        const countBefore = r.s.combat!.count;
        if (r.s.combat!.phase === 'AUTO_PENDING') {
          r.send({ kind: 'ADVANCE' });
        } else {
          r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
        }
        for (const ev of r.s.events.outbox.slice(prevLen)) {
          if (ev.kind === 'BOSS_FRENZY_CHANGED') {
            frenzyEvents.push({ stage: Number(ev.payload.stage), heroTurn: Number(ev.payload.heroTurn) });
          } else if (ev.kind === 'ENEMY_PREPARED') {
            const windup = Number(ev.payload.resolveAt) - (ev.encounterCount ?? countBefore);
            windupByStage.set(stageBefore, [...(windupByStage.get(stageBefore) ?? []), windup]);
            decisionsByStage.set(stageBefore, [...(decisionsByStage.get(stageBefore) ?? []), 'HEAVY']);
          } else if (ev.kind === 'ACTION_RESOLVED' && ev.payload.abilityId === 'ENEMY_ATTACK' && !ev.payload.weakenedFrom) {
            directPowerByStage.set(stageBefore, [...(directPowerByStage.get(stageBefore) ?? []), Number(ev.payload.directAttackPowerBps)]);
            decisionsByStage.set(stageBefore, [...(decisionsByStage.get(stageBefore) ?? []), 'ATTACK']);
          }
        }
      }

      // Battle continues after frenzy activates (not a hard timeout)
      assert.equal(r.s.combat!.phase !== 'SETTLED', true, 'frenzy must apply staged pressure without hard-aborting battle');
      assert.deepEqual(frenzyEvents, [
        { stage: 1, heroTurn: 6 },
        { stage: 2, heroTurn: 16 },
      ]);
      assert.equal(necromanceBossFrenzyState(r.s)?.stage, 2);
      assert.equal(r.s.combat!.control!.metrics.frenzyMaxStage, 2);
      assert.equal(r.s.combat!.control!.metrics.frenzyActivatedAtHeroTurn, 6);

      // Direct attack power scales strictly across stages
      assert.ok((directPowerByStage.get(0) ?? []).every(bps => bps === 10000));
      assert.ok((directPowerByStage.get(1) ?? []).length > 0 && (directPowerByStage.get(1) ?? []).every(bps => bps === 15000));
      assert.ok((directPowerByStage.get(2) ?? []).length > 0 && (directPowerByStage.get(2) ?? []).every(bps => bps === 22000));

      // Windup counts shorten across stages (36 -> 26 -> 18)
      assert.ok((windupByStage.get(0) ?? []).includes(36), `stage 0 windup should be 36, got ${JSON.stringify(windupByStage.get(0))}`);
      assert.ok((windupByStage.get(1) ?? []).includes(26), `stage 1 windup should be 26, got ${JSON.stringify(windupByStage.get(1))}`);
      assert.ok((windupByStage.get(2) ?? []).includes(18), `stage 2 windup should be 18, got ${JSON.stringify(windupByStage.get(2))}`);

      // Stage 2 direct-leaning pattern produces more ATTACKs than HEAVYs
      const st2Decs = decisionsByStage.get(2) ?? [];
      const st2Attacks = st2Decs.filter(k => k === 'ATTACK').length;
      const st2Heavies = st2Decs.filter(k => k === 'HEAVY').length;
      assert.ok(st2Attacks > st2Heavies, `expected direct-leaning decisions in stage 2, got ${JSON.stringify(st2Decs)}`);
    },
  );
});

test('1.56.0 boss frenzy save/replay round-trip succeeds and legacy 1.55.0 never activates frenzy', () => {
  // Natural battle on 1.56.0 with low triggerHeroTurns (4) via edition override cannot replay if mutated outside edition,
  // so verify replay with default 59-turn trigger by testing both 1.55.0 non-activation and 1.56.0 default frenzy activation.
  const rOld = enterGuardianSoloBoss(
    NECROMANCE_OPENING_BREAK_WEAK_POINT_VERSION,
    'NB-EQUIPMENT-1.48.0',
    'BREAK_F_NO_FRENZY_155',
    42,
  );
  const oldHero = rOld.s.combat!.participants.find(p => p.id === rOld.s.identity.protagonistId)!;
  const oldEnemy = rOld.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  oldHero.stats.maxHp = 80000;
  if (oldHero.stats18) oldHero.stats18.maxHp = 80000;
  rOld.s.inventory.resourcesByOwner[oldHero.id].hp = 80000;
  oldEnemy.stats.maxHp = 500000;
  if (oldEnemy.stats18) oldEnemy.stats18.maxHp = 500000;
  rOld.s.inventory.resourcesByOwner[oldEnemy.id].hp = 500000;
  let guard = 0;
  while (rOld.s.combat!.control!.metrics.heroOpportunities < 62 && rOld.s.combat!.phase !== 'SETTLED' && ++guard < 400) {
    if (rOld.s.combat!.phase === 'AUTO_PENDING') rOld.send({ kind: 'ADVANCE' });
    else {
      const sp = rOld.s.inventory.resourcesByOwner[oldHero.id].sp;
      rOld.send({
        kind: 'ACT',
        abilityId: sp >= 10 ? 'NRA_HERO_GUARD' : 'NRA_HERO_ATTACK',
        targetId: sp >= 10 ? oldHero.id : oldEnemy.id,
      });
    }
  }
  assert.ok(rOld.s.combat!.control!.metrics.heroOpportunities >= 62);
  assert.equal(necromanceBossFrenzyState(rOld.s), undefined);
  assert.equal('bossFrenzy' in rOld.s.combat!.control!, false);
  assert.equal('frenzyMaxStage' in rOld.s.combat!.control!.metrics, false);

  // 1.56.0 battle that activates frenzy replays bit-for-bit through decodeNecromanceSave
  withBreakFOverride(
    NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
    cfg => { cfg!.bossFrenzy.NBO_ENCOUNTER_GUARDIAN = { triggerHeroTurns: 3, stageIntervalHeroTurns: 3 }; },
    () => {
      const rNew = createRunner(NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION, 'BREAK_F_FRENZY_REPLAY', 42);
      const clearNormal = () => {
        let g = 0;
        while (rNew.s.combat && rNew.s.combat.phase !== 'SETTLED' && ++g < 200) {
          if (rNew.s.combat.phase === 'AUTO_PENDING') rNew.send({ kind: 'ADVANCE' });
          else {
            const en = rNew.s.combat.participants.find(p => p.role === 'ENEMY')!;
            rNew.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: en.id });
          }
        }
        while (rNew.s.ownership.opportunities.some(o => o.choice === null)) {
          const opp = rNew.s.ownership.opportunities.find(o => o.choice === null)!;
          rNew.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: rNew.s.ownership.ownedIds.length === 0 ? 'ACQUIRE' : 'MATERIAL' });
        }
      };
      for (const steps of [
        ['wolf', 'refuge', 'wagon', 'cistern', 'exit'],
        ['wolf', 'refuge', 'barracks', 'bridge', 'exit'],
        ['wolf', 'refuge', 'canal', 'chapel', 'exit'],
        ['wolf', 'refuge', 'canal', 'chapel', 'exit'],
        ['wolf', 'refuge', 'canal', 'chapel', 'exit'],
      ]) {
        if (rNew.s.ownership.ownedIds.length > 0 && rNew.s.ownership.deployedIds.length === 0) {
          rNew.send({ kind: 'PREPARE', deployedIds: [rNew.s.ownership.ownedIds[0]], core: 'DOMINION' });
        }
        rNew.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
        for (const tileId of steps) {
          rNew.send({ kind: 'OPENING_BOARD_STEP', tileId });
          if (rNew.s.combat && rNew.s.combat.phase !== 'SETTLED') clearNormal();
        }
      }
      // Enter Guardian boss on Sortie 6 directly (sorties 1-5 only fought normal enemies)
      rNew.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
      for (const tileId of ['wolf', 'refuge', 'wagon', 'cistern', 'deepest']) {
        rNew.send({ kind: 'OPENING_BOARD_STEP', tileId });
        if (tileId !== 'deepest' && rNew.s.combat && rNew.s.combat.phase !== 'SETTLED') clearNormal();
      }
      const enemyId = rNew.s.combat!.participants.find(p => p.role === 'ENEMY')!.id;
      let stepGuard = 0;
      while (rNew.s.combat && rNew.s.combat.phase !== 'SETTLED' && (necromanceBossFrenzyState(rNew.s)?.stage ?? 0) < 1 && ++stepGuard < 160) {
        if (rNew.s.combat.phase === 'AUTO_PENDING') rNew.send({ kind: 'ADVANCE' });
        else rNew.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemyId });
      }
      assert.ok((necromanceBossFrenzyState(rNew.s)?.stage ?? 0) >= 1, 'must reach frenzy stage >= 1 before replay');
      assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rNew.s)), rNew.s);
    },
  );
});

test('weak-point bonus is configurable per edition (+500% on 1.56.0, +50% on 1.55.0) and applies strictly to the next ally action', () => {
  assert.equal(breakWeakPointForVersion('NB-SUPPLY-CONTACT-1.54.0'), undefined);
  assert.deepEqual(breakWeakPointForVersion('NB-SUPPLY-CONTACT-1.55.0'), {
    damageBonusBps: necromanceBreakWeakPointRules.defaultDamageBonusBps,
  });
  for (const ver of [
    NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
    NECROMANCE_CAMPAIGN_DEPTH3_BREAK_F_VERSION,
    NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
  ]) {
    assert.deepEqual(breakWeakPointForVersion(ver), {
      damageBonusBps: necromanceBreakWeakPointRules.depth3DefaultDamageBonusBps,
    });
  }
  assert.equal(necromanceApplyBreakWeakPointDamage(100, 50000), 600);

  // Real 1.56.0 boss battle: break telegraph -> next ally action gets +500% (6x) -> following action returns to normal
  const r = enterGuardianSoloBoss(
    NECROMANCE_OPENING_DEPTH3_BREAK_F_VERSION,
    NECROMANCE_EQUIPMENT_DEPTH3_BREAK_F_VERSION,
    'BREAK_F_WEAK_POINT_500',
    42,
  );
  const heroId = r.s.identity.protagonistId;
  const hero = r.s.combat!.participants.find(p => p.id === heroId)!;
  const enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  hero.stats.maxHp = 50000;
  if (hero.stats18) hero.stats18.maxHp = 50000;
  r.s.inventory.resourcesByOwner[heroId].hp = 50000;
  enemy.stats.maxHp = 50000;
  if (enemy.stats18) enemy.stats18.maxHp = 50000;
  r.s.inventory.resourcesByOwner[enemy.id].hp = 50000;

  // Wait for opening telegraph to appear
  let guard = 0;
  while (!r.s.combat!.control!.enemyIntent && ++guard < 40) {
    if (r.s.combat!.phase === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
    else r.send({ kind: 'ACT', abilityId: 'NRA_HERO_GUARD', targetId: heroId });
  }
  assert.ok(r.s.combat!.control!.enemyIntent, 'boss must prepare opening telegraph');
  // Set breakGauge just below threshold so next hero attack breaks it cleanly
  const intent = r.s.combat!.control!.enemyIntent!;
  intent.breakGauge = intent.breakThreshold! - 1;
  while (r.s.combat!.phase !== 'WAITING_INPUT' && ++guard < 60) r.send({ kind: 'ADVANCE' });
  r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
  assert.equal(r.s.combat!.control!.enemyIntent?.broken, true);
  assert.equal(r.s.combat!.control!.breakWeakPoint?.damageBonusBps, 50000);

  // Advance to the next hero action (survives boss SKIP turn if boss goes first)
  while (r.s.combat!.phase !== 'WAITING_INPUT' && ++guard < 80) r.send({ kind: 'ADVANCE' });
  assert.equal(r.s.combat!.control!.breakWeakPoint?.damageBonusBps, 50000, 'weak point must survive until next ally action');

  // Action 1 after break: receives +500% weak point bonus (6x)
  const beforeWpLen = r.s.events.outbox.length;
  r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
  const wpEvent = r.s.events.outbox.slice(beforeWpLen).find(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === heroId)!;
  assert.equal(wpEvent.payload.weakPointTriggered, true);
  assert.equal(wpEvent.payload.weakPointBonusBps, 50000);
  const wpDamage = Number(wpEvent.payload.damage);
  assert.equal(r.s.combat!.control!.breakWeakPoint, null, 'weak point must close immediately after 1 ally action');

  // Action 2 after break: normal damage (no weak point bonus)
  while (r.s.combat!.phase !== 'WAITING_INPUT' && ++guard < 120) r.send({ kind: 'ADVANCE' });
  const beforeNormalLen = r.s.events.outbox.length;
  r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
  const normalEvent = r.s.events.outbox.slice(beforeNormalLen).find(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === heroId)!;
  assert.equal(normalEvent.payload.weakPointTriggered, undefined);
  const normalDamage = Number(normalEvent.payload.damage);
  assert.ok(wpDamage >= normalDamage * 4, `expected +500% weak-point hit (${wpDamage}) to far exceed normal hit (${normalDamage})`);
});
