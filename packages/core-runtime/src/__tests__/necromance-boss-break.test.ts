import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION,
  NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
  NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_EXECUTION_REGISTRY,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_BOSS_BREAK_VERSION,
  NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION,
  NecromanceEquipmentRules,
  NecromanceExecutionRules,
  NecromanceRules,
  hasNecromanceBossBreak,
  necromanceAbilityDescriptionOverride,
  necromanceBattleCues,
  necromanceBindBreakGaugeAdvance,
  necromanceBossBreakBindDelay,
  necromanceBossBreakRules,
  necromanceBossBreakThreshold,
  necromanceBreakGaugeStage,
  necromanceBreakGaugeStageLabel,
  necromanceEffectiveAbilityTarget,
  necromancePotencyTierLabel,
  necromanceSkillBasisLabel,
  necromanceTacticOptionForVersion,
  openingBalanceBossBreakDefinition,
} from '@necromance/cardinal-engine';
import {
  abilityUnavailable,
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  openingEncounterCombatRules,
  predictNecromanceAutonomy,
  previewNecromanceCombatOrder,
  previewNecromanceTacticalAction,
  necromanceIntentBreakRemaining,
  necromanceOpeningShellState,
} from '../index.js';
import type { NecromanceSave, Operation } from '../index.js';

function createRunner(rulesetVersion: string, worldId: string, seed = 42) {
  let s = createNecromanceGame({ worldId, seed, rulesetVersion });
  let seq = 0;
  const send = (operation: Operation) => {
    seq++;
    const res = applyNecromanceCommand(s, {
      producerId: 'boss_break_test',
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

function clearCollapsedRoadAndReturn(rulesetVersion: string, worldId: string, seed = 42) {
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
    assert.equal(r.s.combat?.outcome, 'VICTORY', 'expected combat victory');
    while (r.s.ownership.opportunities.some(o => o.choice === null)) {
      const opp = r.s.ownership.opportunities.find(o => o.choice === null)!;
      r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: r.s.ownership.ownedIds.length === 0 ? 'ACQUIRE' : 'MATERIAL' });
    }
  };
  // Sortie 1: wagon clue
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  if (r.s.ownership.ownedIds.length > 0 && r.s.ownership.deployedIds.length === 0) {
    r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
  }
  // Sortie 2: barracks clue
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  // Sortie 3: canal clue; Sorties 4-5: barracks combat XP for guardian gate
  for (let i = 0; i < 3; i++) {
    r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    if (i === 0) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
      winCombat();
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
    } else {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
      winCombat();
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
    }
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  }
  // Sortie 6: defeat guardian boss and return
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  return r;
}

function advanceUntil(r: ReturnType<typeof createRunner>, predicate: (s: NecromanceSave) => boolean, limit = 80) {
  let guard = 0;
  while (r.s.combat && r.s.combat.phase !== 'SETTLED' && !predicate(r.s) && ++guard < limit) {
    if (r.s.combat.phase === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      const enemy = r.s.combat.participants.find(p => p.role === 'ENEMY')!;
      r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
    }
  }
}

test('1.67 retains both opportunities to interrupt the first wolf, including after the first heavy hit', () => {
  for (const seed of [1, 7, 42, 99]) {
    for (const allowFirstHit of [false, true]) {
      const r = createRunner('NB-SUPPLY-CONTACT-1.67.0', 'P0_WOLF', seed);
      r.send({ kind: 'OPENING_BEGIN' });
      r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
      const hero = r.s.identity.protagonistId;
      const enemy = r.s.combat!.participants.find(actor => actor.role === 'ENEMY')!;
      let heavyHits = 0;
      let interruptions = 0;
      for (let step = 0; step < 60 && r.s.combat!.phase !== 'SETTLED'; step++) {
        const battle = r.s.combat!;
        const firstEvent = r.s.events.nextSeq;
        if (battle.phase === 'AUTO_PENDING') {
          r.send({ kind: 'ADVANCE' });
        } else {
          const bind = battle.control!.enemyIntent && (!allowFirstHit || heavyHits > 0) &&
            battle.count >= battle.control!.interruptImmuneUntil && !abilityUnavailable(r.s, hero, 'NRA_BIND', enemy.id);
          const action = { kind: 'ACT_TACTICAL', abilityId: bind ? 'NRA_BIND' : 'NRA_HERO_ATTACK', targetId: enemy.id,
            directive: null, policyChanges: {} } as const;
          if (bind) {
            const preview = previewNecromanceTacticalAction(r.s, action)!;
            assert.equal(preview.interrupted, true);
            assert.equal(preview.intent, null);
          }
          r.send(action);
          if (bind) {
            assert.equal(r.s.combat!.control!.enemyIntent, null);
            interruptions++;
          }
        }
        heavyHits += r.s.events.outbox.filter(event => event.seq >= firstEvent &&
          event.kind === 'ACTION_RESOLVED' && event.payload.abilityId === 'HEAVY').length;
      }
      assert.equal(r.s.combat!.outcome, 'VICTORY', `seed ${seed}, allowFirstHit=${allowFirstHit}`);
      assert.equal(heavyHits, Number(allowFirstHit));
      assert.ok(interruptions >= 1);
    }
  }
});

test('boss break pure rules and presentation helpers match design constants', () => {
  assert.equal(necromanceBossBreakThreshold(1000), 51);
  assert.equal(necromanceBossBreakThreshold(10), 1);
  assert.equal(necromanceBossBreakThreshold(1000, 500), 50);

  assert.equal(necromanceBossBreakRules.bindGaugeRatioBps, 0);
  assert.equal(necromanceBossBreakRules.guardAbsorbCapBps, 3000);
  assert.equal(necromanceBossBreakRules.guardAbsorbCapHeavyBps, 2000);
  assert.equal(necromanceBossBreakRules.guardPowerScale, 6);

  // Default bind gauge advance is DEX-scaled and independent of break threshold (no proportional bonus)
  assert.equal(necromanceBindBreakGaugeAdvance(100, 10000, undefined, 20), 20);
  assert.equal(necromanceBindBreakGaugeAdvance(1000, 10000, undefined, 20), 20);
  assert.equal(necromanceBindBreakGaugeAdvance(100, 12500, undefined, 20), 25);
  assert.equal(necromanceBindBreakGaugeAdvance(100, 11000, undefined, 20), 22);
  assert.equal(necromanceBindBreakGaugeAdvance(100, 10000, 0, 20, 0), 0);
  assert.equal(necromanceBindBreakGaugeAdvance(100, 10000, 1500, 0, 0), 15);

  // Tightened bind delay on Boss Break
  assert.equal(necromanceBossBreakBindDelay(10000, 0, 20), 8);
  assert.equal(necromanceBossBreakBindDelay(10000, 40, 20), 12);
  assert.equal(necromanceBossBreakBindDelay(12500, 40, 20), 14);

  assert.equal(necromanceBreakGaugeStage(0, 100), 'LOW');
  assert.equal(necromanceBreakGaugeStage(49, 100), 'LOW');
  assert.equal(necromanceBreakGaugeStage(50, 100), 'HALF');
  assert.equal(necromanceBreakGaugeStage(74, 100), 'HALF');
  assert.equal(necromanceBreakGaugeStage(75, 100), 'NEAR');
  assert.equal(necromanceBreakGaugeStage(99, 100), 'NEAR');
  assert.equal(necromanceBreakGaugeStage(100, 100), 'BROKEN');
  assert.equal(necromanceBreakGaugeStageLabel('BROKEN'), '大技を止めた');
  assert.equal(necromanceBreakGaugeStageLabel('NEAR'), 'あと少しで止まる');
  assert.equal(necromanceBreakGaugeStageLabel('HALF'), '半分以上削った');
  assert.equal(necromanceBreakGaugeStageLabel('LOW'), '攻撃で削って止める');

  const guardAbility = NecromanceRules.ability('NRA_HERO_GUARD');
  assert.equal(necromanceEffectiveAbilityTarget(guardAbility, NECROMANCE_OPENING_BOSS_BREAK_VERSION), 'ALLY');
  assert.equal(necromanceEffectiveAbilityTarget(guardAbility, NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION), 'ALLY');

  assert.ok(necromanceAbilityDescriptionOverride('NRA_HERO_GUARD', NECROMANCE_OPENING_BOSS_BREAK_VERSION)?.includes('ブレイクゲージは削れない'));
  assert.ok(necromanceAbilityDescriptionOverride('NRA_WARD', NECROMANCE_OPENING_BOSS_BREAK_VERSION)?.includes('ブレイクゲージは削れない'));
  assert.equal(necromanceAbilityDescriptionOverride('NRA_HERO_GUARD', NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION), undefined);

  assert.ok(necromanceTacticOptionForVersion('NRA_CARAPACE', NECROMANCE_OPENING_BOSS_BREAK_VERSION)?.description.includes('防護'));
  assert.ok(necromanceTacticOptionForVersion('NRA_CARAPACE', NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION)?.description.includes('防護'));

  assert.equal(necromancePotencyTierLabel('GUARD', 5000, NECROMANCE_OPENING_BOSS_BREAK_VERSION), '護り 中');
  assert.equal(necromancePotencyTierLabel('GUARD', 6500, NECROMANCE_OPENING_BOSS_BREAK_VERSION), '護り 大');
  assert.equal(necromancePotencyTierLabel('GUARD', 5000, NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION), '護り 中');

  assert.equal(necromanceSkillBasisLabel(NecromanceRules.ability('NRA_HERO_GUARD'), true, NECROMANCE_OPENING_BOSS_BREAK_VERSION), '物理防御をもとに味方を護る');
  assert.equal(necromanceSkillBasisLabel(NecromanceRules.ability('NRA_WARD'), true, NECROMANCE_OPENING_BOSS_BREAK_VERSION), '術防御をもとに味方を護る');
  assert.equal(necromanceSkillBasisLabel(NecromanceRules.ability('NRA_HERO_GUARD'), true, NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION), '物理防御をもとに味方を護る');
});

test('boss break version registry, capabilities, upgrade chain, and boss-only combat rules', () => {
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, 'NB-SUPPLY-CONTACT-1.100.0');
  assert.equal(hasNecromanceBossBreak(NECROMANCE_OPENING_BOSS_BREAK_VERSION), true);
  assert.equal(hasNecromanceBossBreak(NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION), true);
  assert.equal(hasNecromanceBossBreak(NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION), true);
  assert.equal(hasNecromanceBossBreak(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION), false);
  assert.equal(hasNecromanceBossBreak(NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION), false);
  assert.equal(hasNecromanceBossBreak(NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION), false);

  for (const version of [
    NECROMANCE_OPENING_BOSS_BREAK_VERSION,
    NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION,
    NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
  ] as const) {
    const caps = NECROMANCE_EXECUTION_REGISTRY[version] as readonly string[];
    assert.ok(caps.includes('BOSS_BREAK_REDESIGN'), `${version} includes BOSS_BREAK_REDESIGN`);
    assert.ok(NecromanceExecutionRules.binding(version).rulesDigest.length === 64);
  }

  // Upgrade chain: opening 1.26.0 -> 1.27.0
  const rOpen = createRunner(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, 'BB_UPGRADE_OPEN');
  rOpen.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_BOSS_BREAK_VERSION });
  assert.equal(rOpen.s.rules.rulesetVersion, NECROMANCE_OPENING_BOSS_BREAK_VERSION);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rOpen.s)), rOpen.s);

  // Upgrade chain: campaign 1.30.0 -> 1.31.0 -> equipment 1.20.0
  const rCamp = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, 'BB_UPGRADE_CAMP');
  assert.equal(rCamp.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION);
  rCamp.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION });
  assert.equal(rCamp.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rCamp.s)), rCamp.s);
  rCamp.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION });
  assert.equal(rCamp.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(rCamp.s)), rCamp.s);

  // Boss encounters receive bossBreak tuning; non-boss elites and normal encounters do NOT
  const bossSave = createNecromanceGame({ worldId: 'BB_RULES_CHECK', seed: 1, rulesetVersion: NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION });
  for (const bossId of [
    ...necromanceBossBreakRules.openingBossEncounterIds,
    'ENC_RTR01_BOSS',
    'ENC_RTR07_BOSS',
  ]) {
    assert.deepEqual(
      openingEncounterCombatRules(bossSave, bossId)?.bossBreak,
      openingBalanceBossBreakDefinition.bossBreak,
      `${bossId} should have bossBreak tuning`,
    );
  }
  for (const nonBossId of [
    'NBO_ENCOUNTER_FIRST',
    'NBO_ENCOUNTER_ROAD_ELITE',
    'NBO_ENCOUNTER_SLUICE_ELITE',
    'ENC_RTR02_QUEST_SLIME',
  ]) {
    assert.equal(
      openingEncounterCombatRules(bossSave, nonBossId)?.bossBreak,
      undefined,
      `${nonBossId} should NOT have bossBreak tuning`,
    );
  }
  const legacySave = createNecromanceGame({ worldId: 'BB_LEGACY_CHECK', seed: 1, rulesetVersion: NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION });
  assert.equal(openingEncounterCombatRules(legacySave, 'NBO_ENCOUNTER_GUARDIAN')?.bossBreak, undefined);
  assert.equal(openingEncounterCombatRules(legacySave, 'ENC_RTR01_BOSS')?.bossBreak, undefined);
});

test('SOUL_AEGIS passive shifts to +5% pdef/mdef on Boss Break and preserves +500 guardBps on legacy', () => {
  const growth = {
    hero: { level: 5, xp: 0 },
    necromancy: { level: 5, xp: 0 },
  };
  const aegisArm = NecromanceEquipmentRules.buildItem({
    id: 'N_test_bb_aegis_arm',
    slot: 'ARM',
    archetype: 'AEGIS',
    rarity: 'RARE',
    depth: 2,
    plusLevel: 7,
    rulesetVersion: NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
  });
  assert.equal(aegisArm.signaturePassive, 'SOUL_AEGIS');
  const armNoPassive = { ...aegisArm, signaturePassive: null };

  const bbWith = NecromanceEquipmentRules.heroStats18(growth, [aegisArm], undefined, undefined, NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION);
  const bbWithout = NecromanceEquipmentRules.heroStats18(growth, [armNoPassive], undefined, undefined, NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION);
  assert.equal(bbWith.guardBps, bbWithout.guardBps, 'Boss Break SOUL_AEGIS does not boost guardBps');
  assert.equal(bbWith.pdef, bbWithout.pdef + Math.floor(bbWithout.pdef * necromanceBossBreakRules.soulAegisDefBonusBps / 10000));
  assert.equal(bbWith.mdef, bbWithout.mdef + Math.floor(bbWithout.mdef * necromanceBossBreakRules.soulAegisDefBonusBps / 10000));

  const legWith = NecromanceEquipmentRules.heroStats18(growth, [aegisArm], undefined, undefined, NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION);
  const legWithout = NecromanceEquipmentRules.heroStats18(growth, [armNoPassive], undefined, undefined, NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION);
  assert.equal(legWith.guardBps, legWithout.guardBps + 500, 'Legacy SOUL_AEGIS preserves +500 guardBps');
  assert.equal(legWith.pdef, legWithout.pdef);
  assert.equal(legWith.mdef, legWithout.mdef);
});

function enterGuardianBoss(r: ReturnType<typeof createRunner>) {
  const winCombat = () => {
    if (!r.s.combat) return;
    let guard = 0;
    while (r.s.combat && r.s.combat.phase !== 'SETTLED' && ++guard < 250) {
      if (r.s.combat.phase === 'AUTO_PENDING') {
        r.send({ kind: 'ADVANCE' });
      } else {
        const enemy = r.s.combat.participants.find(p => p.role === 'ENEMY')!;
        r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
      }
    }
    while (r.s.ownership.opportunities.some(o => o.choice === null)) {
      const opp = r.s.ownership.opportunities.find(o => o.choice === null)!;
      r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'MATERIAL' });
    }
  };
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
}

test('Boss Break keeps GUARD skills as tight defensive attenuation (no gauge change), uses DEX-scaled bind nudge, and breaks boss telegraphs', () => {
  const r = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_BOSS_BREAK_VERSION, 'BB_COMBAT_LIFECYCLE', 42);
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION });

  // Ensure hero is at least Lv5 to equip NRA_HERO_GUARD, NRA_WARD, NRA_BIND
  r.s.progression.hero.level = Math.max(r.s.progression.hero.level, 5);
  r.s.progression.necromancy.level = Math.max(r.s.progression.necromancy.level, 5);
  r.send({ kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_HERO_GUARD', 'NRA_WARD', 'NRA_BIND'] }, policies: {} });

  // Enter real Guardian boss battle on Boss Break version
  enterGuardianBoss(r);
  const heroId = r.s.identity.protagonistId;
  const hero = r.s.combat!.participants.find(p => p.id === heroId)!;
  const enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;

  // Give boss plenty of HP so break threshold is meaningful (2500 -> threshold 100)
  enemy.stats.maxHp = 2500;
  if (enemy.stats18) enemy.stats18.maxHp = 2500;
  r.s.inventory.resourcesByOwner[enemy.id].hp = 2500;
  hero.stats.maxHp = Math.max(hero.stats.maxHp, 2000);
  if (hero.stats18) hero.stats18.maxHp = hero.stats.maxHp;
  r.s.inventory.resourcesByOwner[heroId].hp = hero.stats.maxHp;
  r.s.inventory.resourcesByOwner[heroId].sp = hero.stats.maxSp;

  // Step until boss prepares a telegraph and hero has turn
  advanceUntil(r, s => Boolean(s.combat?.control?.enemyIntent) && s.combat?.phase === 'WAITING_INPUT');
  const intentStart = r.s.combat!.control!.enemyIntent!;
  assert.ok(intentStart, 'boss should prepare a telegraph');
  assert.equal(intentStart.breakThreshold, necromanceBossBreakThreshold(2500));
  assert.equal(intentStart.breakGauge, 0);
  assert.equal(intentStart.broken, false);

  // GUARD skills must accept ally/self targets and reject enemy target on Boss Break
  assert.equal(abilityUnavailable(r.s, heroId, 'NRA_HERO_GUARD', heroId), null);
  assert.equal(abilityUnavailable(r.s, heroId, 'NRA_HERO_GUARD', enemy.id), 'INVALID_TARGET');
  assert.equal(abilityUnavailable(r.s, heroId, 'NRA_WARD', heroId), null);
  assert.equal(abilityUnavailable(r.s, heroId, 'NRA_WARD', enemy.id), 'INVALID_TARGET');

  // Undead tactics with GUARD skill (NRA_UNDEAD_GUARD) target self under Boss Break
  const deployedUndeadId = r.s.ownership.deployedIds[0];
  if (deployedUndeadId) {
    r.s.actors.undeadById[deployedUndeadId].tactics = [{ abilityId: 'NRA_UNDEAD_GUARD', condition: 'ALWAYS' }];
    const prediction = predictNecromanceAutonomy(r.s, deployedUndeadId);
    assert.equal(prediction.abilityId, 'NRA_UNDEAD_GUARD');
    assert.equal(prediction.targetId, deployedUndeadId);
    delete r.s.actors.undeadById[deployedUndeadId].tactics;
  }

  // 1) Use NRA_BIND: delays resolveAt by tightened Boss Break delay and advances breakGauge by DEX-scaled non-proportional value
  const resolveBeforeBind = intentStart.resolveAt;
  const seqBeforeBind = r.s.events.nextSeq;
  const heroDex = hero.stats18?.dex ?? hero.stats.dex;
  const expectedDelay = necromanceBossBreakBindDelay(10000, heroDex, enemy.stats18?.poise ?? 20);
  const bind = { kind: 'ACT_TACTICAL', abilityId: 'NRA_BIND', targetId: enemy.id, directive: null, policyChanges: {} } as const;
  const beforePreview = structuredClone(r.s);
  const preview = previewNecromanceTacticalAction(r.s, bind)!;
  assert.deepEqual(r.s, beforePreview, 'preview preserves save, event history and RNG');
  assert.equal(preview.interrupted, false);
  assert.ok(preview.breakRemaining! > 0);
  const late = structuredClone(r.s);
  late.combat!.control!.interruptImmuneUntil = intentStart.resolveAt + 1;
  const latePreview = previewNecromanceTacticalAction(late, bind)!;
  assert.equal(latePreview.effectTooLate, true);
  assert.equal(latePreview.breakRemoved, 0);
  assert.equal(latePreview.intent?.resolveAt, intentStart.resolveAt);
  r.send(bind);
  assert.deepEqual(preview.order.map(({ id, nextAt }) => ({ id, nextAt })),
    previewNecromanceCombatOrder(r.s).map(({ id, nextAt }) => ({ id, nextAt })));
  assert.equal(preview.spAfter, r.s.inventory.resourcesByOwner[heroId].sp);
  const afterBindIntent = r.s.combat!.control!.enemyIntent!;
  assert.ok(afterBindIntent, 'NRA_BIND must NOT instantly clear boss telegraph');
  assert.deepEqual(preview.intent, afterBindIntent);
  assert.equal(preview.breakRemaining, necromanceIntentBreakRemaining(afterBindIntent));
  assert.equal(afterBindIntent.resolveAt, resolveBeforeBind + expectedDelay, 'NRA_BIND delays boss telegraph by Boss Break delay');
  assert.equal(afterBindIntent.breakGauge, necromanceBindBreakGaugeAdvance(intentStart.breakThreshold!, 10000, 0, heroDex));
  assert.equal(afterBindIntent.broken, false);
  assert.equal(r.s.events.outbox.filter(e => e.seq >= seqBeforeBind && e.kind === 'BOSS_INTENT_BROKEN').length, 0);

  // Advance to next hero turn
  advanceUntil(r, s => s.combat?.phase === 'WAITING_INPUT');

  // 2) Use NRA_HERO_GUARD on hero: creates defensive GUARD effect, deals 0 damage, does NOT change breakGauge
  const enemyHpBeforeGuard = r.s.inventory.resourcesByOwner[enemy.id].hp;
  const gaugeBeforeGuard = r.s.combat!.control!.enemyIntent!.breakGauge!;
  r.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_GUARD', targetId: heroId, directive: null, policyChanges: {} });
  assert.equal(r.s.inventory.resourcesByOwner[enemy.id].hp, enemyHpBeforeGuard, 'NRA_HERO_GUARD deals 0 damage to enemy');
  const heroGuardEffect = r.s.combat!.control!.effects.find(e => e.kind === 'GUARD' && e.targetId === heroId);
  assert.ok(heroGuardEffect, 'defensive GUARD effect created on target ally');
  assert.equal(r.s.combat!.control!.enemyIntent!.breakGauge, gaugeBeforeGuard, 'NRA_HERO_GUARD does not add or subtract break gauge');

  // 3) Advance to a fresh telegraph to verify NRA_WARD (0 damage, defensive GUARD effect, 0 break gauge change) and breaking via attacks
  advanceUntil(r, s => s.combat?.control?.enemyIntent === null);
  r.s.inventory.resourcesByOwner[heroId].hp = hero.stats.maxHp;
  r.s.inventory.resourcesByOwner[heroId].sp = hero.stats.maxSp;
  advanceUntil(r, s => Boolean(s.combat?.control?.enemyIntent) && s.combat?.phase === 'WAITING_INPUT');
  const secondIntent = r.s.combat!.control!.enemyIntent!;
  const gaugeBeforeWard = secondIntent.breakGauge!;
  const enemyHpBeforeWard = r.s.inventory.resourcesByOwner[enemy.id].hp;
  r.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_WARD', targetId: heroId, directive: null, policyChanges: {} });
  assert.equal(r.s.inventory.resourcesByOwner[enemy.id].hp, enemyHpBeforeWard, 'NRA_WARD deals 0 damage to enemy');
  assert.ok(r.s.combat!.control!.effects.some(e => e.kind === 'GUARD' && e.targetId === heroId), 'NRA_WARD creates defensive GUARD effect');
  assert.equal(r.s.combat!.control!.enemyIntent!.breakGauge, gaugeBeforeWard, 'NRA_WARD does not change break gauge');

  // Keep attacking until the telegraph breaks
  const seqBeforeBreak = r.s.events.nextSeq;
  let breakEvents = r.s.events.outbox.filter(e => e.seq >= seqBeforeBreak && e.kind === 'BOSS_INTENT_BROKEN');
  let safety = 0;
  while (breakEvents.length === 0 && r.s.combat?.control?.enemyIntent && ++safety < 30) {
    if (r.s.combat.phase === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      const attack = { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id,
        directive: null, policyChanges: {} } as const;
      const forecast = previewNecromanceTacticalAction(r.s, attack)!;
      r.send(attack);
      assert.equal(forecast.breakRemaining, necromanceIntentBreakRemaining(r.s.combat!.control!.enemyIntent));
      assert.equal(forecast.interrupted, r.s.combat!.control!.enemyIntent?.broken);
    }
    breakEvents = r.s.events.outbox.filter(e => e.seq >= seqBeforeBreak && e.kind === 'BOSS_INTENT_BROKEN');
  }
  assert.equal(breakEvents.length, 1, 'BOSS_INTENT_BROKEN event should fire once gauge fills');
  assert.equal(r.s.combat!.control!.enemyIntent?.broken, true, 'intent is marked broken until boss turn');
  assert.equal(r.s.combat!.control!.enemyIntent?.breakGauge, secondIntent.breakThreshold);
  assert.ok(r.s.combat!.control!.metrics.interrupts >= 1, 'breaking boss increments interrupts metric');

  const breakCues = necromanceBattleCues(breakEvents, heroId);
  assert.equal(breakCues.length, 1);
  assert.equal(breakCues[0].kind, 'interrupt');
  assert.equal(breakCues[0].detail, 'BOSS_INTENT_BROKEN');

  // Step until boss reaches resolveAt: broken telegraph skips with 0 damage and projects BOSS_BROKEN cue
  const heroHpBeforeBossTurn = r.s.inventory.resourcesByOwner[heroId].hp;
  const seqBeforeResolve = r.s.events.nextSeq;
  let resolveSafety = 0;
  while (r.s.combat?.control?.enemyIntent?.broken && ++resolveSafety < 40) {
    if (r.s.combat.phase === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      r.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id, directive: null, policyChanges: {} });
    }
  }
  assert.equal(r.s.combat!.control!.enemyIntent, null, 'broken intent cleared when boss turn resolves');
  assert.equal(r.s.inventory.resourcesByOwner[heroId].hp, heroHpBeforeBossTurn, 'broken telegraph deals 0 damage');
  const skipEvent = r.s.events.outbox.find(e => e.seq >= seqBeforeResolve && e.kind === 'ACTION_RESOLVED' && e.payload.abilityId === 'SKIP' && e.payload.brokenFrom === 'HEAVY');
  assert.ok(skipEvent, 'boss emits SKIP action with brokenFrom when broken telegraph resolves');
  const skipCues = necromanceBattleCues([skipEvent!], heroId);
  assert.equal(skipCues[0].kind, 'skip');
  assert.equal(skipCues[0].detail, 'BOSS_BROKEN');
});

test('legacy RTR_QUESTS_FULL preserves guard membrane targeting ally and does not activate Boss Break', () => {
  const r = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, 'BB_LEGACY_ISO', 42);
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION });
  r.s.progression.hero.level = Math.max(r.s.progression.hero.level, 4);
  r.send({ kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_HERO_GUARD', 'NRA_BIND'] }, policies: {} });
  enterGuardianBoss(r);

  const heroId = r.s.identity.protagonistId;
  const enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  r.s.inventory.resourcesByOwner[heroId].sp = r.s.combat!.participants.find(p => p.id === heroId)!.stats.maxSp;
  advanceUntil(r, s => Boolean(s.combat?.control?.enemyIntent) && s.combat?.phase === 'WAITING_INPUT');

  assert.equal(r.s.combat!.control!.enemyIntent?.breakThreshold, undefined, 'legacy has no breakThreshold');
  assert.equal(abilityUnavailable(r.s, heroId, 'NRA_HERO_GUARD', heroId), null, 'legacy NRA_HERO_GUARD targets ally/self');
  assert.equal(abilityUnavailable(r.s, heroId, 'NRA_HERO_GUARD', enemy.id), 'INVALID_TARGET', 'legacy NRA_HERO_GUARD rejects enemy');

  r.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_GUARD', targetId: heroId, directive: null, policyChanges: {} });
  assert.equal(r.s.combat!.control!.effects.some(e => e.kind === 'GUARD' && e.targetId === heroId), true, 'legacy creates guard membrane');
});

test('Boss Break tightens defensive GUARD attenuation to 20% cap on boss HEAVY when telegraph is not broken', () => {
  const r = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_BOSS_BREAK_VERSION, 'BB_TIGHT_GUARD_CAP', 42);
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION });
  r.s.progression.hero.level = Math.max(r.s.progression.hero.level, 5);
  r.s.progression.necromancy.level = Math.max(r.s.progression.necromancy.level, 5);
  r.send({ kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_HERO_GUARD', 'NRA_WARD', 'NRA_BIND'] }, policies: {} });
  enterGuardianBoss(r);

  const heroId = r.s.identity.protagonistId;
  const hero = r.s.combat!.participants.find(p => p.id === heroId)!;
  const enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  // Make threshold unreachable during this test and give hero plenty of HP so HEAVY does not kill
  enemy.stats.maxHp = 50000;
  if (enemy.stats18) enemy.stats18.maxHp = 50000;
  r.s.inventory.resourcesByOwner[enemy.id].hp = 50000;
  hero.stats.maxHp = 5000;
  if (hero.stats18) {
    hero.stats18.maxHp = 5000;
    hero.stats18.pdef = 200; // High pdef so guardPool exceeds 20% cap and tests the cap cleanly
  }
  r.s.inventory.resourcesByOwner[heroId].hp = 5000;
  r.s.inventory.resourcesByOwner[heroId].sp = hero.stats.maxSp;

  advanceUntil(r, s => Boolean(s.combat?.control?.enemyIntent) && s.combat?.phase === 'WAITING_INPUT');
  const intent = r.s.combat!.control!.enemyIntent!;
  intent.targetId = heroId;
  intent.kind = 'HEAVY';

  // Wait until hero's turn right before resolveAt, then cast NRA_HERO_GUARD and let HEAVY land
  const preventedBefore = r.s.combat!.control!.metrics.prevented;
  const heroHpBefore = r.s.inventory.resourcesByOwner[heroId].hp;
  let guardCast = false;
  let safety = 0;
  while (r.s.combat?.control?.enemyIntent && ++safety < 60) {
    if (r.s.combat.phase === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      r.s.inventory.resourcesByOwner[heroId].sp = hero.stats.maxSp;
      r.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_GUARD', targetId: heroId, directive: null, policyChanges: {} });
      guardCast = true;
    }
  }
  assert.equal(guardCast, true, 'hero should have cast NRA_HERO_GUARD');
  const prevented = r.s.combat!.control!.metrics.prevented - preventedBefore;
  const taken = heroHpBefore - r.s.inventory.resourcesByOwner[heroId].hp;
  assert.ok(taken > 0, 'HEAVY should deal damage');
  assert.ok(prevented > 0, 'NRA_HERO_GUARD should attenuate HEAVY damage');
  const rawIncoming = taken + prevented;
  assert.equal(
    prevented,
    Math.floor(rawIncoming * necromanceBossBreakRules.guardAbsorbCapHeavyBps / 10000),
    'prevented damage on boss HEAVY must be tightly capped at 20% (guardAbsorbCapHeavyBps = 2000)',
  );
});

test('full deterministic replay (decodeNecromanceSave) succeeds across real Guardian boss encounter on BOSS_BREAK', () => {
  const r = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_BOSS_BREAK_VERSION, 'BB_REPLAY_GUARDIAN', 123);
  const encoded = encodeNecromanceSave(r.s);
  const decoded = decodeNecromanceSave(encoded);
  assert.deepEqual(decoded, r.s);
});

test('opening shell mitigation follows the actual windup and old Guardian histories replay under their original rules', t => {
  const oldVersion = 'NB-SUPPLY-CONTACT-1.36.0';
  const old = clearCollapsedRoadAndReturn(oldVersion, 'P1_SHELL', 42);
  const latest = clearCollapsedRoadAndReturn(NECROMANCE_LATEST_EXECUTION_VERSION, 'P1_SHELL', 42);
  const oldAtBase = structuredClone(old.s);
  const upgraded = applyNecromanceCommand(oldAtBase, {
    producerId: 'shell_upgrade', actionSeq: 1, commandId: 'P1_SHELL_UPGRADE', expectedRevision: oldAtBase.revision,
    operation: { kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-CAMPAIGN-ENTRY-1.41.0' },
  }).save;
  assert.deepEqual(upgraded.progression.training, oldAtBase.progression.training);
  assert.deepEqual(upgraded.actors.undeadById, oldAtBase.actors.undeadById);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(upgraded)), upgraded);

  enterGuardianBoss(old);
  latest.send({ kind: 'PREPARE', deployedIds: [], core: latest.s.progression.core });
  latest.send({ kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_BIND', 'NRA_HERO_BREAK', 'NRA_HERO_GUARD'] }, policies: {} });
  enterGuardianBoss(latest);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(old.s)), old.s);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(latest.s)), latest.s);
  assert.equal(necromanceOpeningShellState(old.s), undefined);
  advanceUntil(latest, s => s.combat?.phase === 'WAITING_INPUT' && Boolean(s.combat.control!.enemyIntent));
  assert.equal(necromanceOpeningShellState(latest.s)?.open, true);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(latest.s)), latest.s);

  // Replay the same hero attack and RNG in both shell states to isolate mitigation.
  const open = structuredClone(latest.s);
  const closed = structuredClone(open);
  closed.combat!.control!.enemyIntent = null;
  assert.equal(necromanceOpeningShellState(closed)?.open, false);
  const enemy = open.combat!.participants.find(actor => actor.role === 'ENEMY')!;
  const attack = (state: NecromanceSave) => applyNecromanceCommand(state, {
    producerId: 'shell_measure', actionSeq: 1, commandId: 'P1_SHELL_HIT', expectedRevision: state.revision,
    operation: { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id, directive: null, policyChanges: {} },
  }).save.combat!.control!.metrics.heroDamage - state.combat!.control!.metrics.heroDamage;
  const openDamage = attack(open);
  const closedDamage = attack(closed);
  assert.ok(closedDamage < openDamage);
  assert.equal(closedDamage, Math.floor(openDamage * 0.9));
  t.diagnostic(`Guardian seed 42, same attack and RNG: open ${openDamage}, closed ${closedDamage}`);
  assert.equal(openingEncounterCombatRules(latest.s, 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS')?.intentLabel, '鐘撃');
  assert.ok(openingEncounterCombatRules(latest.s, 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS')?.bossBreak);

  // A solo hero using only guard cannot damage the enemy or advance the gauge.
  const hero = latest.s.identity.protagonistId;
  const guard = { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_GUARD', targetId: hero, directive: null, policyChanges: {} } as const;
  const initialEnemyHp = latest.s.inventory.resourcesByOwner[enemy.id].hp;
  let guardUses = 0;
  for (let step = 0; step < 100 && latest.s.combat!.phase !== 'SETTLED'; step++) {
    if (latest.s.combat!.phase === 'AUTO_PENDING') {
      latest.send({ kind: 'ADVANCE' });
    } else {
      if (abilityUnavailable(latest.s, hero, guard.abilityId, hero) === 'INSUFFICIENT_OWN_SP') break;
      latest.send(guard);
      guardUses++;
    }
    assert.equal(latest.s.inventory.resourcesByOwner[enemy.id].hp, initialEnemyHp);
    assert.equal(latest.s.combat!.control!.enemyIntent?.breakGauge ?? 0, 0);
  }
  assert.ok(guardUses > 0);
  assert.ok(latest.s.combat!.outcome === 'DEFEAT' ||
    abilityUnavailable(latest.s, hero, guard.abilityId, hero) === 'INSUFFICIENT_OWN_SP');
});

test('first gate wolf offers a break and keeps ordinary attacks viable across saves', t => {
  const legacy = createRunner('NB-SUPPLY-CONTACT-1.67.0', 'FIRST_GATE');
  legacy.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  legacy.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  assert.equal(legacy.s.combat!.definition.maxHp, 217);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(legacy.s)), legacy.s);
  for (const bind of [false, true]) {
    const r = createRunner(NECROMANCE_LATEST_EXECUTION_VERSION, 'FIRST_GATE');
    const hero = r.s.identity.protagonistId;
    const startHp = r.s.inventory.resourcesByOwner[hero].hp;
    for (const id of ['NBO_ENCOUNTER_WOLF_REVISIT', 'NBO_ENCOUNTER_GUARDIAN']) {
      assert.deepEqual(openingEncounterCombatRules(r.s, id), openingEncounterCombatRules(legacy.s, id));
    }
    r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    let turns = 0, omens = 0, steps = 0;
    while (r.s.combat!.phase !== 'SETTLED') {
      const battle = r.s.combat!;
      assert.ok(++steps < 40);
      if (battle.phase === 'AUTO_PENDING') {
        r.send({ kind: 'ADVANCE' });
        continue;
      }
      turns++;
      const intent = battle.control!.enemyIntent;
      if (intent && !intent.broken) omens++;
      const abilityId = bind && intent && !r.s.progression.firstBreakSucceeded ? 'NRA_BIND' : 'NRA_HERO_ATTACK';
      r.send({ kind: 'ACT', abilityId, targetId: battle.participants.find(p => p.role === 'ENEMY')!.id });
      if (abilityId === 'NRA_BIND') assert.equal(r.s.progression.firstBreakSucceeded, true);
    }
    const hp = r.s.inventory.resourcesByOwner[hero].hp;
    t.diagnostic(JSON.stringify({ seed: 42, bind, turns, startHp, hp, omens }));
    assert.equal(r.s.combat!.outcome, 'VICTORY');
    assert.ok(omens >= 1 && hp * 2 >= startHp);
    if (!bind) assert.ok(turns === 5 || turns === 6);
    assert.equal(Boolean(decodeNecromanceSave(encodeNecromanceSave(r.s)).progression.firstBreakSucceeded), bind);
  }
});
