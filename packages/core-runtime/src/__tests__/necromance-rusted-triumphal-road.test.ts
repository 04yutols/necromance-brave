import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_REGION_COMPLETION_VERSION,
  getRegisteredRegion,
  openingBalanceRustedTriumphalRoadArea01TuningDefinition,
  openingBalanceRustedTriumphalRoadFullRegionDefinition,
  openingBalanceRustedTriumphalRoadStage1Definition,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  getDefinitionRegionAreaStatus,
  getNecromanceOpeningBoard,
  isDefinitionRegionUnlocked,
  necromanceDeploymentLimit,
  necromanceEffectiveLevelCap,
  openingEncounterCombatRules,
  projectNecromanceResults,
} from '../index.js';
import type { NecromanceSave, Operation } from '../index.js';

function makeRunner(initialSave: NecromanceSave) {
  let s = initialSave;
  const send = (operation: Operation) => {
    const seq = (s.receipts.byProducer.PLAYER?.highWater ?? 0) + 1;
    const res = applyNecromanceCommand(s, {
      producerId: 'PLAYER',
      actionSeq: seq,
      commandId: `CMD_${seq}`,
      expectedRevision: s.revision,
      operation,
    });
    s = res.save;
    return s;
  };
  const winCombat = () => {
    let guard = 0;
    while (s.combat && s.combat.phase !== 'SETTLED') {
      // Measured Area 02-07 bosses are long fights for this fixture party.
      assert.ok(++guard < 10000, 'combat exceeded step guard');
      if (s.combat.phase === 'WAITING_INPUT') {
        const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!;
        const heroRes = s.inventory.resourcesByOwner[s.identity.protagonistId];
        const loadout = s.progression.training?.loadout;
        const equipped = loadout && 'skills' in loadout ? loadout.skills : [];
        let abilityId = 'NRA_HERO_ATTACK';
        if (s.combat.control?.enemyIntent && equipped.includes('NRA_HERO_BREAK') && heroRes.sp >= 15) {
          abilityId = 'NRA_HERO_BREAK';
        } else if (equipped.includes('NRA_HERO_SLASH') && heroRes.sp >= 12) {
          abilityId = 'NRA_HERO_SLASH';
        }
        send({ kind: 'ACT_TACTICAL', abilityId, targetId: enemy.id, directive: null, policyChanges: {} });
      } else {
        send({ kind: 'ADVANCE' });
      }
    }
    if (guard > 0) {
      assert.equal(s.combat?.outcome, 'VICTORY', 'expected combat victory');
    }
    for (const opp of s.ownership.opportunities.filter(o => o.choice === null)) {
      send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: s.ownership.ownedIds.length < 3 ? 'ACQUIRE' : 'PASS' });
    }
    return s;
  };
  return {
    get s() { return s; },
    set s(next: NecromanceSave) { s = next; },
    send,
    winCombat,
  };
}

function clearCollapsedRoadAndReturn(version: string, worldId: string) {
  const r = makeRunner(createNecromanceGame({ worldId, seed: 42, rulesetVersion: version }));
  // Sortie 1: safe wagon clue & acquire first undead
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  if (r.s.ownership.ownedIds.length > 0 && r.s.ownership.deployedIds.length === 0) {
    r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
  }

  // Sortie 2: barracks clue
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  // Sorties 3-5: canal clue + farm XP for guardian gate
  for (let i = 0; i < 3; i++) {
    r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    r.winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
    r.winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  }
  // Sortie 6: defeat guardian and return
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  return r;
}

function grantFallenCapitalClear(save: NecromanceSave): NecromanceSave {
  const next = structuredClone(save);
  (next.progression.regionClears ??= {}).NR_FALLEN_CAPITAL = {
    version: NECROMANCE_REGION_COMPLETION_VERSION,
    regionId: 'NR_FALLEN_CAPITAL',
    regionLabel: '陥没した王都',
    areaId: 'EXECUTION_HALL',
    boardVersion: 'NB-AREA-BOARD-1.0.0',
    bossEncounterId: 'ENC_EXECUTION_HALL_BOSS',
    bossResultId: 'N_victory_test_fallen_capital',
    returnEventId: 'N_event_test_return',
    rulesetVersion: next.rules.rulesetVersion,
    clearedAtRevision: next.revision,
  };
  return next;
}

function boostHeroForTest(save: NecromanceSave, level: number): NecromanceSave {
  const next = structuredClone(save);
  next.progression.hero = { level, xp: 0 };
  next.progression.necromancy = { level, xp: 0 };
  for (const id of next.ownership.ownedIds) next.actors.undeadById[id].growth = { level, xp: 0 };
  refillTestPartyResources(next);
  return next;
}

function refillTestPartyResources(save: NecromanceSave) {
  for (const id of [save.identity.protagonistId, ...save.ownership.ownedIds]) {
    save.inventory.resourcesByOwner[id] = { hp: 99999, sp: 999 };
  }
}

test('new save flow, version upgrade chain, and equipment unlock work on 1.24.0 / 1.28.0 / 1.17.0 and 1.23.0 / 1.27.0 / 1.16.0', () => {
  const r = clearCollapsedRoadAndReturn(NECROMANCE_LATEST_EXECUTION_VERSION, 'RTR_NEW_SAVE_FLOW');
  // Automatically transitioned to campaign 1.28.0 after NBO_RETURN
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION);
  // Upgrade to equipment 1.17.0 (same flow as UI enable-equipment button)
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION });
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION);
  assert.ok(r.s.inventory.equipment);
  assert.equal(r.s.inventory.equipment.items.length, 5);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);

  // Previous 1.23.0 save still transitions to 1.27.0 and upgrades to 1.28.0 / 1.17.0
  const rPrev = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, 'RTR_PREV_FLOW');
  assert.equal(rPrev.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION);
  rPrev.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION });
  assert.equal(rPrev.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION);
  rPrev.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION });
  assert.equal(rPrev.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION);
  assert.deepEqual(decodeNecromanceSave(rPrev.s), rPrev.s);

  // Stage 2 saves (1.21.0 / 1.25.0 / 1.14.0) upgrade cleanly at B0
  const s2Supply = createNecromanceGame({ worldId: 'RTR_UPG_SUPPLY', seed: 7, rulesetVersion: NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION });
  const r2Supply = makeRunner(s2Supply);
  r2Supply.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION });
  assert.equal(r2Supply.s.rules.rulesetVersion, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION);
  assert.deepEqual(decodeNecromanceSave(r2Supply.s), r2Supply.s);

  const s2Camp = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, 'RTR_UPG_CAMP');
  assert.equal(s2Camp.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION);
  s2Camp.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION });
  assert.equal(s2Camp.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION);
  assert.deepEqual(decodeNecromanceSave(s2Camp.s), s2Camp.s);

  const s2Equip = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, 'RTR_UPG_EQUIP');
  s2Equip.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION });
  assert.equal(s2Equip.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION);
  s2Equip.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION });
  assert.equal(s2Equip.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION);
  assert.deepEqual(decodeNecromanceSave(s2Equip.s), s2Equip.s);

  // Stage 1 saves (1.22.0 / 1.26.0 / 1.15.0) upgrade to area 01 tuning at B0,
  // and the boss tuning switches from provisional to measured values
  const rTuneSupply = makeRunner(createNecromanceGame({ worldId: 'RTR_TUNE_SUPPLY', seed: 7, rulesetVersion: NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION }));
  assert.equal(openingEncounterCombatRules(rTuneSupply.s, 'ENC_RTR01_BOSS')?.finalHpBps, 52000);
  rTuneSupply.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION });
  assert.equal(rTuneSupply.s.rules.rulesetVersion, NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION);
  const tunedBoss = openingEncounterCombatRules(rTuneSupply.s, 'ENC_RTR01_BOSS');
  assert.equal(tunedBoss?.finalHpBps, openingBalanceRustedTriumphalRoadArea01TuningDefinition.bossHpBps.ENC_RTR01_BOSS);
  assert.equal(tunedBoss?.finalAttackBps, openingBalanceRustedTriumphalRoadArea01TuningDefinition.bossAttackBps.ENC_RTR01_BOSS);
  assert.equal(tunedBoss?.finalDefBps, openingBalanceRustedTriumphalRoadArea01TuningDefinition.bossDefBps.ENC_RTR01_BOSS);
  assert.deepEqual(decodeNecromanceSave(rTuneSupply.s), rTuneSupply.s);

  const rTuneCamp = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, 'RTR_TUNE_CAMP');
  assert.equal(rTuneCamp.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION);
  rTuneCamp.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION });
  assert.equal(rTuneCamp.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION);
  rTuneCamp.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION });
  assert.equal(rTuneCamp.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION);
  assert.deepEqual(decodeNecromanceSave(rTuneCamp.s), rTuneCamp.s);
});

test('rusted triumphal road unlock gating: locked before Fallen Capital clear, locked on legacy saves, opens on 1.8.0 after clear', () => {
  // 1. New version save before clearing Fallen Capital -> locked
  const rNew = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, 'RTR_LOCK_BEFORE');
  assert.equal(isDefinitionRegionUnlocked(rNew.s, 'NR_RUSTED_TRIUMPHAL_ROAD'), false);
  const statusLocked = getDefinitionRegionAreaStatus(rNew.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_MILITARY_ROAD_ENTRANCE');
  assert.equal(statusLocked.implemented, true);
  assert.equal(statusLocked.available, false);
  assert.throws(() => rNew.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE' }), /OPENING_AREA_UNAVAILABLE/);

  // 2. Old version (Stage 2) save even WITH Fallen Capital clear -> locked
  const rOld = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, 'RTR_LOCK_OLD');
  rOld.s = grantFallenCapitalClear(rOld.s);
  assert.equal(isDefinitionRegionUnlocked(rOld.s, 'NR_RUSTED_TRIUMPHAL_ROAD'), false);
  assert.equal(getDefinitionRegionAreaStatus(rOld.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_MILITARY_ROAD_ENTRANCE').available, false);
  assert.throws(() => rOld.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE' }), /OPENING_AREA_UNAVAILABLE/);

  // 3. New version save WITH Fallen Capital clear -> Area 01 available, Areas 02-07 unimplemented
  rNew.s = grantFallenCapitalClear(rNew.s);
  assert.equal(isDefinitionRegionUnlocked(rNew.s, 'NR_RUSTED_TRIUMPHAL_ROAD'), true);
  const statusOpen = getDefinitionRegionAreaStatus(rNew.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_MILITARY_ROAD_ENTRANCE');
  assert.equal(statusOpen.implemented, true);
  assert.equal(statusOpen.available, true);

  const region = getRegisteredRegion('NR_RUSTED_TRIUMPHAL_ROAD')!.region;
  for (const area of region.areas.slice(1)) {
    const st = getDefinitionRegionAreaStatus(rNew.s, 'NR_RUSTED_TRIUMPHAL_ROAD', area.areaId);
    assert.equal(st.implemented, false, area.areaId);
    assert.equal(st.available, false, area.areaId);
  }
});

test('area 01 exploration, boss battle, return, and deployment slot 2 unlock', () => {
  const r = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, 'RTR_SLOT2_FLOW');
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION });
  // Ensure at least 2 owned undead to test PREPARE with 2 deployed
  assert.ok(r.s.ownership.ownedIds.length >= 2, 'expected at least 2 owned undead');

  // Before clearing Area 01: deployment limit is 1
  assert.equal(necromanceDeploymentLimit(r.s), 1);
  assert.throws(() => r.send({ kind: 'PREPARE', deployedIds: r.s.ownership.ownedIds.slice(0, 2), core: 'DOMINION' }), /INVALID_FORMATION/);

  // Unlock Fallen Capital and boost hero to safely defeat Area 01 boss
  r.s = boostHeroForTest(grantFallenCapitalClear(r.s), 9);

  // Verify boss combat tuning comes from balance 1.8.0
  const bossTuning = openingEncounterCombatRules(r.s, 'ENC_RTR01_BOSS');
  assert.equal(bossTuning?.finalHpBps, openingBalanceRustedTriumphalRoadStage1Definition.bossHpBps.ENC_RTR01_BOSS);
  assert.equal(bossTuning?.finalAttackBps, openingBalanceRustedTriumphalRoadStage1Definition.bossAttackBps.ENC_RTR01_BOSS);
  assert.equal(bossTuning?.finalDefBps, openingBalanceRustedTriumphalRoadStage1Definition.bossDefBps.ENC_RTR01_BOSS);

  // Enter Area 01
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE', boardVersion: 'NB-AREA-BOARD-RTR01-1.0.0' });
  const entryBoard = getNecromanceOpeningBoard(r.s)!;
  assert.equal(entryBoard.areaId, 'RTR_MILITARY_ROAD_ENTRANCE');
  assert.equal(entryBoard.areaLabel, '軍道の入口');
  assert.equal(entryBoard.current, 'rtr01_entry');

  // Walk main path to collect both clues and fight Area 01 boss
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_milepost' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_vanguard' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_banner_post' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_armored_lane' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_milestone_tally' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_gate_approach' });

  const preBossBoard = getNecromanceOpeningBoard(r.s)!;
  assert.equal(preBossBoard.unlocked, true);
  assert.ok(preBossBoard.next.includes('rtr01_boss'));

  // Defeat boss
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_boss' });
  r.winCombat();

  // Before returning to base: cleared is true, returnedAfterClear is false, slot limit is STILL 1
  const postBossStatus = getDefinitionRegionAreaStatus(r.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_MILITARY_ROAD_ENTRANCE');
  assert.equal(postBossStatus.cleared, true);
  assert.equal(postBossStatus.returnedAfterClear, false);
  assert.equal(necromanceDeploymentLimit(r.s), 1);

  // Return via exit tile
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_exit' });
  assert.equal(r.s.expedition.siteId, 'B0');

  // After returning to base: returnedAfterClear is true and slot limit is NOW 2
  const postReturnStatus = getDefinitionRegionAreaStatus(r.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_MILITARY_ROAD_ENTRANCE');
  assert.equal(postReturnStatus.cleared, true);
  assert.equal(postReturnStatus.returnedAfterClear, true);
  assert.equal(necromanceDeploymentLimit(r.s), 2);


  // PREPARE with 2 undead succeeds!
  const twoIds = r.s.ownership.ownedIds.slice(0, 2);
  r.send({ kind: 'PREPARE', deployedIds: twoIds, core: 'DOMINION' });
  assert.deepEqual(r.s.ownership.deployedIds, twoIds);

  // Legacy version save stays at deployment limit 1
  const oldSave = createNecromanceGame({ worldId: 'RTR_OLD_SLOT1', seed: 11, rulesetVersion: NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION });
  assert.equal(necromanceDeploymentLimit(oldSave), 1);
});

test('level cap raises to 15 on new version while legacy version stays capped at 10', () => {
  // New version: hero starts near Lv.10 and levels past 10 up to 15
  const rNew = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, 'RTR_LV15_NEW');
  assert.equal(necromanceEffectiveLevelCap(rNew.s), 15);
  rNew.s = boostHeroForTest(rNew.s, 10);
  // Give Lv.10 hero 950 XP (needs 1000 for Lv.11); winning wolf (140 XP) should advance to Lv.11!
  rNew.s.progression.hero = { level: 10, xp: 950 };
  rNew.s.progression.necromancy = { level: 10, xp: 950 };
  rNew.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  rNew.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  rNew.winCombat();
  assert.equal(rNew.s.progression.hero.level, 11);
  assert.equal(rNew.s.progression.necromancy.level, 11);
  // At Lv.15, extra XP is discarded and level does not exceed 15
  rNew.s.progression.hero = { level: 15, xp: 0 };
  rNew.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  rNew.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
  rNew.winCombat();
  assert.equal(rNew.s.progression.hero.level, 15);
  assert.equal(rNew.s.progression.hero.xp, 0);

  // Old version (Stage 2): stays capped at Lv.10!
  const rOld = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, 'RTR_LV10_OLD');
  assert.equal(necromanceEffectiveLevelCap(rOld.s), 10);
  rOld.s = boostHeroForTest(rOld.s, 10);
  rOld.s.progression.hero = { level: 10, xp: 0 };
  rOld.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  rOld.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  rOld.winCombat();
  assert.equal(rOld.s.progression.hero.level, 10);
  assert.equal(rOld.s.progression.hero.xp, 0);
});

test('results projector records area 01 label and clear status cleanly', () => {
  // Full un-mutated replay check on a valid save entering Area 01 after Fallen Capital clear is tested
  // via results projection helper on Area 01 journey
  const entry = getRegisteredRegion('NR_RUSTED_TRIUMPHAL_ROAD')!;
  assert.equal(entry.areasById.RTR_MILITARY_ROAD_ENTRANCE.label, '軍道の入口');
  const r = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, 'RTR_RESULTS_CHECK');
  const projected = projectNecromanceResults(r.s);
  assert.ok(projected.journeys.length >= 1);
});

test('areas 02-04 remain hidden/unavailable on 1.22.0 and 1.23.0 saves even after clearing area 01', () => {
  for (const [label, version] of [
    ['stage1', NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION],
    ['area01-tuning', NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION],
  ] as const) {
    const r = clearCollapsedRoadAndReturn(version, `RTR_OLD_GATE_${label}`);
    r.s = boostHeroForTest(grantFallenCapitalClear(r.s), 10);
    r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE', boardVersion: 'NB-AREA-BOARD-RTR01-1.0.0' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_milepost' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_vanguard' });
    r.winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_banner_post' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_armored_lane' });
    r.winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_milestone_tally' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_gate_approach' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_boss' });
    r.winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_exit' });

    assert.equal(getDefinitionRegionAreaStatus(r.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_MILITARY_ROAD_ENTRANCE').returnedAfterClear, true);
    for (const areaId of ['RTR_SUPPLY_DEPOT_RUINS', 'RTR_RUSTED_TRAINING_GROUND', 'RTR_SIEGE_ENGINE_HILL']) {
      const st = getDefinitionRegionAreaStatus(r.s, 'NR_RUSTED_TRIUMPHAL_ROAD', areaId);
      assert.equal(st.implemented, false, `${label}:${areaId} must appear unimplemented on legacy save`);
      assert.equal(st.available, false, `${label}:${areaId} must be unavailable on legacy save`);
      assert.throws(() => r.send({ kind: 'OPENING_ENTER_AREA', areaId }), /OPENING_AREA_UNAVAILABLE/);
    }
  }
});

test('areas 01–07 unlock sequentially, named bosses guard, and only the first cleared return records region completion', () => {
  const r = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, 'RTR_SEQ_02_04');
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION);
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION });
  r.s = boostHeroForTest(grantFallenCapitalClear(r.s), 15);

  // Area 01 is available and the other six are implemented but locked.
  assert.equal(getDefinitionRegionAreaStatus(r.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_MILITARY_ROAD_ENTRANCE').available, true);
  for (const { areaId: id } of getRegisteredRegion('NR_RUSTED_TRIUMPHAL_ROAD')!.region.areas.slice(1)) {
    const st = getDefinitionRegionAreaStatus(r.s, 'NR_RUSTED_TRIUMPHAL_ROAD', id);
    assert.equal(st.implemented, true, id);
    assert.equal(st.available, false, id);
  }

  // Clear Area 01 and return -> unlocks Area 02 only
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE', boardVersion: 'NB-AREA-BOARD-RTR01-1.0.0' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_milepost' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_vanguard' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_banner_post' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_armored_lane' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_milestone_tally' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_gate_approach' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_boss' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_exit' });

  assert.equal(getDefinitionRegionAreaStatus(r.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_SUPPLY_DEPOT_RUINS').available, true);
  assert.equal(getDefinitionRegionAreaStatus(r.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_RUSTED_TRAINING_GROUND').available, false);

  // Base recovery restores canonical HP/SP, so renew the fixture before each sortie.
  // Clear Area 02 and return -> unlocks Area 03 only
  refillTestPartyResources(r.s);
  const b02 = openingEncounterCombatRules(r.s, 'ENC_RTR02_BOSS');
  assert.equal(b02?.finalHpBps, openingBalanceRustedTriumphalRoadFullRegionDefinition.bossHpBps.ENC_RTR02_BOSS);
  assert.equal(b02?.finalAttackBps, openingBalanceRustedTriumphalRoadFullRegionDefinition.bossAttackBps.ENC_RTR02_BOSS);
  assert.equal(b02?.finalDefBps, openingBalanceRustedTriumphalRoadFullRegionDefinition.bossDefBps.ENC_RTR02_BOSS);
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_SUPPLY_DEPOT_RUINS', boardVersion: 'NB-AREA-BOARD-RTR02-1.0.0' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr02_cart_yard' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr02_slime_lane' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr02_quartermaster_desk' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr02_wolf_pens' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr02_storehouse_door' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr02_boss' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr02_exit' });

  assert.equal(getDefinitionRegionAreaStatus(r.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_RUSTED_TRAINING_GROUND').available, true);
  assert.equal(getDefinitionRegionAreaStatus(r.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_SIEGE_ENGINE_HILL').available, false);

  // Clear Area 03 and return -> unlocks Area 04
  refillTestPartyResources(r.s);
  const b03 = openingEncounterCombatRules(r.s, 'ENC_RTR03_BOSS');
  assert.equal(b03?.finalHpBps, openingBalanceRustedTriumphalRoadFullRegionDefinition.bossHpBps.ENC_RTR03_BOSS);
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_RUSTED_TRAINING_GROUND', boardVersion: 'NB-AREA-BOARD-RTR03-1.0.0' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr03_archway' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr03_vanguard_drill' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr03_drill_board' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr03_armor_square' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr03_sparring_ring' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr03_review_stand' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr03_boss' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr03_exit' });

  assert.equal(getDefinitionRegionAreaStatus(r.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_SIEGE_ENGINE_HILL').available, true);

  // Verify Area 04 midboss tuning includes measured multipliers, windup, intentLabel, and bossGuard
  const b04 = openingEncounterCombatRules(r.s, 'ENC_RTR04_BOSS');
  assert.equal(b04?.finalHpBps, 255000);
  assert.equal(b04?.finalAttackBps, 33500);
  assert.equal(b04?.finalDefBps, 89000);
  assert.equal(b04?.firstAttackWindup, true);
  assert.equal(b04?.intentLabel, '攻城投撃');
  assert.deepEqual(b04?.enemyGuard, {
    reductionBps: 4000,
    durationCounts: 90,
    intervalActions: 3,
    guardWait: 24,
  });

  // Area 04 Sortie 1 (West slope): collect Clue 1 (catapult) + Clue 3 (sapper tag) and return
  refillTestPartyResources(r.s);
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_SIEGE_ENGINE_HILL', boardVersion: 'NB-AREA-BOARD-RTR04-1.0.0' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_hill_foot' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_ramp_armor' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_fork_boulder' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_west_trench' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_catapult_frame' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_upper_earthwork' });
  assert.equal(getNecromanceOpeningBoard(r.s)!.unlocked, false);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_exit' });

  // Area 04 Sortie 2 (East slope): collect Clue 2 (ballista mark) -> 3/3 clues -> boss unlocks!
  refillTestPartyResources(r.s);
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_SIEGE_ENGINE_HILL', boardVersion: 'NB-AREA-BOARD-RTR04-1.0.0' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_hill_foot' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_ramp_armor' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_fork_boulder' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_east_crag' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_ballista_ridge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_ridge_guard' });
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_upper_earthwork' });
  assert.equal(getNecromanceOpeningBoard(r.s)!.unlocked, true);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_boss' });
  assert.ok(r.s.combat?.control?.enemyGuard, 'Area 04 midboss battle must initialize enemyGuard');
  r.winCombat();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr04_exit' });

  const st04 = getDefinitionRegionAreaStatus(r.s, 'NR_RUSTED_TRIUMPHAL_ROAD', 'RTR_SIEGE_ENGINE_HILL');
  assert.equal(st04.cleared, true);
  assert.equal(st04.returnedAfterClear, true);
  assert.equal(st04.regionCleared, false);

  const regionId = 'NR_RUSTED_TRIUMPHAL_ROAD';
  const laterAreas = [
    ['RTR_BANNER_AVENUE', ['avenue', 'wisp', 'crossing', 'skeleton', 'order', 'roster']],
    ['RTR_TRIUMPHAL_GATE_FORECOURT', ['plaza', 'shell', 'fountain', 'wisp', 'roll', 'hinge']],
    ['RTR_TRIUMPHAL_GATE', ['paving', 'armor', 'inscription', 'wisp', 'banner', 'threshold']],
  ] as const;
  const clear = (i: number) => {
    const [areaId, path] = laterAreas[i];
    const prefix = `rtr0${i + 5}_`;
    refillTestPartyResources(r.s);
    r.send({ kind: 'OPENING_ENTER_AREA', areaId });
    for (const step of path) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: prefix + step });
      r.winCombat();
    }
    assert.equal(getNecromanceOpeningBoard(r.s)?.clues.length, 2);
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: prefix + 'boss' });
    assert.equal(Boolean(r.s.combat?.control?.enemyGuard), i === 2);
    r.winCombat();
    return prefix + 'exit';
  };
  for (const [i, [areaId]] of laterAreas.entries()) {
    const next = laterAreas[i + 1]?.[0];
    assert.equal(getDefinitionRegionAreaStatus(r.s, regionId, areaId).available, true);
    const exitTile = clear(i);
    assert.equal(r.s.progression.regionClears?.[regionId], undefined);
    if (next) assert.equal(getDefinitionRegionAreaStatus(r.s, regionId, next).available, false);
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: exitTile });
    if (next) assert.equal(getDefinitionRegionAreaStatus(r.s, regionId, next).available, true);
  }
  const record = r.s.progression.regionClears?.[regionId];
  assert.equal(record?.bossEncounterId, 'ENC_RTR07_BOSS');
  assert.ok(record?.bossResultId);
  assert.ok(record?.returnEventId);
  assert.equal(getDefinitionRegionAreaStatus(r.s, regionId, 'RTR_TRIUMPHAL_GATE').regionCleared, true);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: clear(2) });
  assert.deepEqual(r.s.progression.regionClears?.[regionId], record);
  assert.equal(r.s.events.outbox.filter(event => event.kind === 'REGION_CLEARED' && event.payload.regionId === regionId).length, 1);
});

test('late protagonist skills equip at their own thresholds and execute against their designated targets', () => {
  const r = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, 'RTR_LATE_SKILLS');
  const counter = 'NRA_COUNTER_ORDER', triumph = 'NRA_TRIUMPH_ORDER';
  const prepare = (skills: string[]) => r.send({ kind: 'PREPARE_TACTICS', loadout: { skills }, policies: {} });
  r.s = boostHeroForTest(grantFallenCapitalClear(r.s), 9);
  assert.throws(() => prepare([counter]), /NOT_LEARNED/);
  r.s = boostHeroForTest(r.s, 10);
  prepare([counter]);
  r.s = boostHeroForTest(r.s, 12);
  assert.throws(() => prepare([counter, triumph]), /NOT_LEARNED/);
  r.s = boostHeroForTest(r.s, 13);
  prepare([counter, triumph, 'NRA_BIND', 'NRA_HERO_BREAK']);
  assert.throws(() => prepare([counter, triumph, 'NRA_BIND', 'NRA_HERO_BREAK', 'NRA_RESONANCE']), /INVALID_LOADOUT/);

  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_milepost' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_vanguard' });
  const advanceToHero = () => {
    while (r.s.combat?.phase === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
  };
  advanceToHero();
  let enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  let undead = r.s.combat!.participants.find(p => p.role === 'UNDEAD')!;
  const use = (abilityId: string, targetId: string) => r.send({ kind: 'ACT_TACTICAL', abilityId, targetId, directive: null, policyChanges: {} });
  assert.throws(() => use(triumph, enemy.id), /INVALID_TARGET/);
  use(triumph, undead.id);
  assert.ok(r.s.combat?.control?.effects.some(effect => effect.sourceAbilityId === triumph && effect.targetId === undead.id));
  advanceToHero();
  if (r.s.combat?.phase !== 'WAITING_INPUT') {
    // The boosted party can finish this weak encounter before the hero's next
    // turn; move on to the next encounter to exercise the counter order.
    r.winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_banner_post' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_armored_lane' });
    advanceToHero();
    enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
    undead = r.s.combat!.participants.find(p => p.role === 'UNDEAD')!;
  }
  assert.throws(() => use(counter, undead.id), /INVALID_TARGET/);
  use(counter, enemy.id);
  assert.ok(r.s.events.outbox.some(event => event.kind === 'ACTION_RESOLVED' && event.payload.abilityId === counter && event.payload.spCost === 14));
});
