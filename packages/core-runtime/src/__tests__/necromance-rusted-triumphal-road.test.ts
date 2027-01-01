import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceOpeningProgress } from '../narrative/NecromanceOpeningRuntime.js';
import {
  CardinalProgressionRules,
  NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION,
  NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
  NECROMANCE_OPENING_BOSS_BREAK_VERSION,
  NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION,
  NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_OPENING_RTR_QUESTS_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_REGION_COMPLETION_VERSION,
  NecromanceEquipmentRules,
  getRegisteredRegion,
  necromanceBarracksHuntRules as Hunt,
  necromanceBellTowerRuinsAreaRules as BellTower,
  necromanceCollapsedBarracksAreaRules as Barracks,
  necromanceExecutionHallAreaRules as ExecutionHall,
  necromanceInnerOssuaryAreaRules as Ossuary,
  necromanceOldSluiceAreaRules as Sluice,
  necromanceOldTownGuardhouseAreaRules as Guardhouse,
  necromanceOpeningRequestRules as Rescue,
  openingBalanceRustedTriumphalRoadArea01TuningDefinition,
  openingBalanceRustedTriumphalRoadFullRegionDefinition,
  openingBalanceRustedTriumphalRoadStage1Definition,
  openingBalanceRtrQuestsDefinition,
  openingBalanceRtrQuestsFullDefinition,
} from '@necromance/cardinal-engine';
import {
  abilityUnavailable,
  actorStats,
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  getDefinitionRegionAreaStatus,
  getNecromanceOpeningBoard,
  getNecromanceOpeningRequests,
  isDefinitionRegionUnlocked,
  necromanceDeploymentLimit,
  necromanceEffectiveLevelCap,
  getNecromanceExecutionHallStatus,
  getNecromanceInnerOssuaryStatus,
  openingEncounterCombatRules,
  openingShopCappedRebuildCost,
  resolveNecromanceUpgradeAreaId,
  projectNecromanceResults,
  projectNecromanceWorld,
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
  // Reactive policy (bind/guard the telegraphed intent once, otherwise break),
  // mirroring the measurement route policy for legitimate-history playthroughs.
  const finishBattle = () => {
    let actions = 0;
    let respondedTo: string | undefined;
    while (s.combat && s.combat.phase !== 'SETTLED') {
      assert.ok(++actions < 10000, 'combat exceeded step guard');
      const b = s.combat;
      const hero = s.identity.protagonistId;
      const enemy = b.participants.find(participant => participant.role === 'ENEMY')!;
      const intent = b.control?.enemyIntent;
      const loadout = s.progression.training?.loadout;
      const equipped = loadout && 'skills' in loadout ? loadout.skills : [];
      const legal = (abilityId: string, targetId: string = enemy.id) =>
        equipped.includes(abilityId) && !abilityUnavailable(s, hero, abilityId, targetId);
      let abilityId = 'NRA_HERO_ATTACK';
      let targetId = enemy.id;
      if (intent && intent.resolveAt >= b.count) {
        const key = JSON.stringify(intent);
        if (key !== respondedTo) {
          if (b.count >= (b.control?.interruptImmuneUntil ?? 0) && legal('NRA_BIND')) {
            abilityId = 'NRA_BIND';
            respondedTo = key;
          } else if (legal('NRA_HERO_GUARD', intent.targetId)
            && !b.control?.effects.some(effect => effect.kind === 'GUARD' && effect.targetId === intent.targetId)) {
            abilityId = 'NRA_HERO_GUARD';
            targetId = intent.targetId;
            respondedTo = key;
          }
        }
      }
      if (abilityId === 'NRA_HERO_ATTACK' && legal('NRA_HERO_BREAK')) abilityId = 'NRA_HERO_BREAK';
      send(b.phase === 'AUTO_PENDING'
        ? { kind: 'ADVANCE' }
        : { kind: 'ACT_TACTICAL', abilityId, targetId, directive: null, policyChanges: {} });
    }
    assert.equal(s.combat?.outcome, 'VICTORY', 'expected combat victory');
    return s;
  };
  return {
    get s() { return s; },
    set s(next: NecromanceSave) { s = next; },
    send,
    winCombat,
    finishBattle,
    move: (destinationId: string) => send({ kind: 'OPENING_MOVE', destinationId }),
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

  // Sortie 3: canal clue; Sorties 4-5: barracks combat XP for guardian gate
  for (let i = 0; i < 3; i++) {
    r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    r.winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    if (i === 0) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
      r.winCombat();
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
    } else {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
      r.winCombat();
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
    }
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

test('latest save flow and equipment unlock preserve the older Rusted Triumphal Road upgrade chains', () => {
  assert.equal(NECROMANCE_LATEST_EXECUTION_VERSION, 'NB-SUPPLY-CONTACT-1.141.0');
  const r = clearCollapsedRoadAndReturn(NECROMANCE_LATEST_EXECUTION_VERSION, 'RTR_NEW_SAVE_FLOW');
  assert.equal(r.s.rules.rulesetVersion, 'NB-CAMPAIGN-ENTRY-1.145.0');
  // Same edition equipment unlock as the UI.
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-EQUIPMENT-1.134.0' });
  assert.equal(r.s.rules.rulesetVersion, 'NB-EQUIPMENT-1.134.0');
  assert.ok(r.s.inventory.equipment);
  assert.equal(r.s.inventory.equipment.items.length, 5);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);

  // Replay a pre-P0 return before advancing both registered upgrade lineages.
  const legacy = clearCollapsedRoadAndReturn('NB-SUPPLY-CONTACT-1.34.0', 'RTR_PRE_P0');
  assert.equal(legacy.s.rules.rulesetVersion, 'NB-CAMPAIGN-ENTRY-1.38.0');
  assert.deepEqual(decodeNecromanceSave(legacy.s), legacy.s);

  const campaign = makeRunner(decodeNecromanceSave(legacy.s));
  for (const rulesetVersion of ['NB-CAMPAIGN-ENTRY-1.39.0', 'NB-CAMPAIGN-ENTRY-1.40.0', 'NB-CAMPAIGN-ENTRY-1.41.0', 'NB-CAMPAIGN-ENTRY-1.42.0', 'NB-CAMPAIGN-ENTRY-1.43.0', 'NB-CAMPAIGN-ENTRY-1.44.0', 'NB-CAMPAIGN-ENTRY-1.45.0', 'NB-EQUIPMENT-1.34.0']) {
    campaign.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion });
    assert.equal(campaign.s.rules.rulesetVersion, rulesetVersion);
    assert.deepEqual(decodeNecromanceSave(campaign.s), campaign.s);
  }
  for (const rulesetVersion of ['NB-EQUIPMENT-1.27.0', 'NB-EQUIPMENT-1.28.0', 'NB-EQUIPMENT-1.29.0', 'NB-EQUIPMENT-1.30.0', 'NB-EQUIPMENT-1.31.0', 'NB-EQUIPMENT-1.32.0', 'NB-EQUIPMENT-1.33.0', 'NB-EQUIPMENT-1.34.0']) {
    legacy.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion });
    assert.equal(legacy.s.rules.rulesetVersion, rulesetVersion);
    assert.deepEqual(decodeNecromanceSave(legacy.s), legacy.s);
  }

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

test('RTR_QUESTS stage 1: Q8 lifecycle (locked -> available right after Area 01 first clear & return -> accept -> overlay -> complete with 1-time reward)', () => {
  // Older FULL_REGION version does not expose Q8
  const rOld = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, 'RTR_Q8_OLD');
  rOld.s = grantFallenCapitalClear(rOld.s);
  assert.equal(getNecromanceOpeningRequests(rOld.s).some(q => q.id === 'NBQ_RTR01_SIDEPATH_1'), false);
  assert.throws(() => rOld.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: 'NBQ_RTR01_SIDEPATH_1' }), /OPENING_REQUEST_UNAVAILABLE/);

  // New RTR_QUESTS version
  const r = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RTR_QUESTS_VERSION, 'RTR_Q8_FLOW');
  const legacyCountBefore = getNecromanceOpeningRequests(r.s).filter(q => q.areaId === 'COLLAPSED_ROAD' || q.areaId === 'OLD_SLUICE' || q.areaId === 'OLD_TOWN_GUARDHOUSE' || q.areaId === 'BELL_TOWER_RUINS').length;
  // Only requests whose board version has been seen are listed; at this
  // progress (collapsed road cleared) three legacy requests are visible.
  assert.equal(legacyCountBefore, 3, 'legacy Wangdu requests visible at this progress remain present');

  // Before Fallen Capital clear, Q8 is not visible yet
  assert.equal(getNecromanceOpeningRequests(r.s).some(q => q.id === 'NBQ_RTR01_SIDEPATH_1'), false);

  // After Fallen Capital clear, Q8 is LOCKED until Area 01 first clear + return
  r.s = boostHeroForTest(grantFallenCapitalClear(r.s), 9);
  const q8Locked1 = getNecromanceOpeningRequests(r.s).find(q => q.id === 'NBQ_RTR01_SIDEPATH_1');
  assert.equal(q8Locked1?.status, 'LOCKED');
  assert.throws(() => r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: 'NBQ_RTR01_SIDEPATH_1' }), /OPENING_REQUEST_UNAVAILABLE/);

  // Sortie 1: clear Area 01 and return
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE' });
  for (const step of ['rtr01_milepost', 'rtr01_vanguard', 'rtr01_banner_post', 'rtr01_armored_lane', 'rtr01_milestone_tally', 'rtr01_gate_approach', 'rtr01_boss']) {
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: step });
    r.winCombat();
  }
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_exit' });

  // Design: minSortie 2 means playable from the second sortie, so Q8 is
  // AVAILABLE immediately after the first boss clear and return.
  const q8Available = getNecromanceOpeningRequests(r.s).find(q => q.id === 'NBQ_RTR01_SIDEPATH_1');
  assert.equal(q8Available?.status, 'AVAILABLE');
  assert.equal(q8Available?.reward.xp, 60);
  assert.deepEqual(q8Available?.reward.supply, { item: 'MEDICINE', quantity: 1 });

  // Accept Q8 before the second sortie
  r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: 'NBQ_RTR01_SIDEPATH_1' });
  assert.equal(getNecromanceOpeningRequests(r.s).find(q => q.id === 'NBQ_RTR01_SIDEPATH_1')?.status, 'ACCEPTED');

  // Sortie 2: overlay tiles appear on Area 01 board
  refillTestPartyResources(r.s);
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE' });
  const boardWithQuest = getNecromanceOpeningBoard(r.s)!;
  const messengerTile = boardWithQuest.tiles.find(t => t.id === 'rtr01_side_messenger');
  const dispatchTile = boardWithQuest.tiles.find(t => t.id === 'rtr01_side_dispatch');
  assert.equal(messengerTile?.request, true);
  assert.equal(messengerTile?.requestKind, 'SIDEPATH');
  assert.equal(dispatchTile?.request, true);
  assert.equal(dispatchTile?.requestKind, 'TREASURE');
  assert.equal(dispatchTile?.pickupItem, 'MEDICINE');

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_milepost' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_wagon_side' });
  assert.ok(getNecromanceOpeningBoard(r.s)!.next.includes('rtr01_side_messenger'));

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_side_messenger' });
  assert.ok(getNecromanceOpeningBoard(r.s)!.next.includes('rtr01_side_dispatch'));

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_side_dispatch' });
  const completedBoard = getNecromanceOpeningBoard(r.s)!;
  assert.equal(completedBoard.supplies, true);
  assert.deepEqual(completedBoard.pickup, { item: 'MEDICINE', quantity: 1 });
  assert.ok(completedBoard.next.includes('rtr01_exit'));

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_exit' });
  assert.equal(getNecromanceOpeningRequests(r.s).find(q => q.id === 'NBQ_RTR01_SIDEPATH_1')?.status, 'COMPLETED');
  assert.equal(r.s.events.outbox.filter(e => e.kind === 'OPENING_REQUEST_COMPLETED' && e.payload.requestId === 'NBQ_RTR01_SIDEPATH_1').length, 1);

  // The return settlement journey title is asserted in the legitimate-history
  // replay test below (projectNecromanceResults replays commands, so it cannot
  // run on this directly mutated save).

  // Completed definition quests cannot be accepted again.
  assert.throws(() => r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: 'NBQ_RTR01_SIDEPATH_1' }), /OPENING_REQUEST_UNAVAILABLE/);

  // Sortie 3: quest tiles are no longer overlaid after completion, and the
  // supply / XP rewards stay granted exactly once.
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE' });
  const boardAfter = getNecromanceOpeningBoard(r.s)!;
  assert.equal(boardAfter.tiles.some(t => t.id === 'rtr01_side_messenger' || t.id === 'rtr01_side_dispatch'), false);
  assert.equal(r.s.events.outbox.filter(e => e.kind === 'OPENING_BOARD_SUPPLY_FOUND' && e.payload.tileId === 'rtr01_side_dispatch').length, 1);
  assert.equal(
    Object.keys(r.s.progression.rewards).filter(id => id.startsWith('N_request_reward_')).length,
    1,
  );
  // No decodeNecromanceSave round-trip here: this save was mutated directly
  // (grantFallenCapitalClear / boostHeroForTest), so replay cannot reproduce it.
});

test('RTR_QUESTS stage 1: legitimate-history replay (old version route -> migration -> Q8 accept/treasure -> save replay)', () => {
  // Full legitimate command history: start on the published full-region
  // version, walk Fallen Capital A-G, migrate at base to the quest version,
  // then clear RTR area 01 and complete Q8. No direct save mutation, so
  // decodeNecromanceSave replay and projectNecromanceResults both apply.
  const r = makeRunner(createNecromanceGame({
    worldId: 'Q8_REPLAY_EXP',
    seed: 136,
    rulesetVersion: NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  }));
  const clearBody = (choice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL') => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) {
      const pick = choice === 'ACQUIRE' && r.s.ownership.ownedIds.length < 3 ? 'ACQUIRE' : 'MATERIAL';
      r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: pick });
    }
  };
  const prepareBase = () => {
    if (r.s.expedition.location === 'SAFE') {
      for (let i = 0; i < 5; i++) {
        try { r.send({ kind: 'WORLD_BUY_MEDICINE' }); } catch { break; }
      }
      const lv = r.s.progression.hero.level;
      const skills = ['NRA_BIND', ...(lv >= 2 ? ['NRA_HERO_BREAK'] : []), ...(lv >= 3 ? ['NRA_HERO_GUARD'] : []), ...(lv >= 6 ? ['NRA_BINDING'] : [])];
      try { r.send({ kind: 'PREPARE_TACTICS', loadout: { skills }, policies: {} }); } catch { /* loadout already matches */ }
    }
    if (r.s.expedition.location === 'SAFE' && r.s.ownership.deployedIds.length === 0 && r.s.ownership.ownedIds.length > 0) {
      r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
    }
    for (const id of r.s.ownership.deployedIds) {
      if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
    }
    if (r.s.expedition.location === 'SAFE') {
      const hero = r.s.identity.protagonistId;
      const res = r.s.inventory.resourcesByOwner[hero];
      const stats = actorStats(r.s, hero);
      if (res.hp < stats.maxHp || res.sp < stats.maxSp) r.send({ kind: 'RECOVER' });
    }
    if (r.s.rules.rulesetVersion.startsWith('NB-EQUIPMENT') && r.s.inventory.equipment) {
      for (const slot of ['WEAPON', 'HEAD', 'BODY', 'ARM', 'ACCESSORY'] as const) {
        const eq = r.s.inventory.equipment;
        const current = eq.items.find(i => i.id === eq.equipped[slot]);
        if (!current || current.equipmentClass !== 'WORN') continue;
        const prevIds = new Set(eq.items.map(i => i.id));
        try { r.send({ kind: 'BUY_ITEM', slot, archetype: 'BASTION' }); } catch { continue; }
        const bought = r.s.inventory.equipment!.items.find(i => !prevIds.has(i.id));
        if (bought) {
          try { r.send({ kind: 'EQUIP_ITEM', itemId: bought.id }); } catch { /* keep current */ }
        }
      }
      const rarityRank: Record<string, number> = { COMMON: 0, MAGIC: 1, RARE: 2, EPIC: 3, FLOOR_UNIQUE: 4 };
      for (const slot of ['WEAPON', 'HEAD', 'BODY', 'ARM', 'ACCESSORY'] as const) {
        const items = r.s.inventory.equipment!.items.filter(i => i.slot === slot);
        const best = [...items].sort((a, b) => (rarityRank[b.rarity] * 10 + b.plusLevel) - (rarityRank[a.rarity] * 10 + a.plusLevel))[0];
        if (best && r.s.inventory.equipment!.equipped[slot] !== best.id) {
          try { r.send({ kind: 'EQUIP_ITEM', itemId: best.id }); } catch { /* keep current */ }
        }
      }
      for (const item of [...r.s.inventory.equipment!.items]) {
        if (!Object.values(r.s.inventory.equipment!.equipped).includes(item.id)) {
          try { r.send({ kind: 'DISMANTLE_ITEM', itemId: item.id }); } catch { /* keep item */ }
        }
      }
    }
    if (r.s.rules.rulesetVersion.startsWith('NB-EQUIPMENT') && r.s.inventory.equipment) {
      const rarityRules = NecromanceEquipmentRules.snapshot().rarityRules;
      while (true) {
        const eq = r.s.inventory.equipment;
        const wallet = r.s.inventory.wallet;
        const next = Object.values(eq.equipped)
          .map(id => eq.items.find(i => i.id === id)!)
          .flatMap(item => {
            let cost;
            try {
              cost = item.plusLevel < rarityRules[item.rarity].maxPlus
                ? NecromanceEquipmentRules.upgradeCost(item)
                : openingShopCappedRebuildCost(r.s, item);
            } catch { return []; }
            return cost && cost.col <= wallet.col && cost.remnants <= wallet.researchRemnants ? [{ item, cost }] : [];
          })
          .sort((a, b) => a.cost.remnants - b.cost.remnants || a.cost.col - b.cost.col || a.item.slot.localeCompare(b.item.slot))[0];
        if (!next) break;
        try {
          r.send({ kind: 'UPGRADE_ITEM', itemId: next.item.id });
        } catch { break; }
      }
    }
  };
  const useMedicineIfNeeded = () => {
    const contact = projectNecromanceWorld(r.s).contact;
    let guard = 0;
    while (guard++ < 5) {
      const c = projectNecromanceWorld(r.s).contact;
      if (c && c.medicine > 0 && c.treatment > 0) r.send({ kind: 'WORLD_USE_MEDICINE' });
      else break;
    }
  };
  const stepAll = (...tiles: string[]) => { for (const tileId of tiles) r.send({ kind: 'OPENING_BOARD_STEP', tileId }); };

  // Area A (5 rounds to reach guardian + campaign connection)
  r.move('D1_ENTRY');
  stepAll('wolf'); r.finishBattle(); clearBody('ACQUIRE');
  stepAll('refuge');
  if (r.s.ownership.ownedIds.length) r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
  r.send({ kind: 'RECOVER' });
  stepAll('barracks'); r.finishBattle(); clearBody('ACQUIRE');
  stepAll('bridge', 'exit');
  for (let round = 2; round <= 12; round++) {
    prepareBase();
    if (round === 3) r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: Rescue.id });
    if (round === 4) r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: Hunt.id });
    r.move('D1_ENTRY');
    stepAll('wolf'); r.finishBattle(); clearBody();
    stepAll('refuge'); r.send({ kind: 'RECOVER' });
    if (round === 3) { stepAll(Rescue.entryFrom, Rescue.tileId); r.finishBattle(); clearBody(); stepAll('exit'); }
    else if (round === 4) { stepAll(Hunt.entryFrom); r.finishBattle(); clearBody(); stepAll(Hunt.tileId); r.finishBattle(); clearBody(); stepAll('exit'); }
    else if (round === 5) { stepAll('wagon', 'cistern', 'deepest'); r.finishBattle(); clearBody(); stepAll('exit'); }
    else { stepAll('wagon', 'cistern', 'exit'); }
  }
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION);
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION });
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION);

  // Area B (5 rounds)
  for (let round = 1; round <= 12; round++) {
    prepareBase(); r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
    stepAll('sluice_approach_east', 'sluice_patrol'); r.finishBattle(); clearBody();
    stepAll('sluice_drain_walk', 'sluice_cabinet', 'sluice_sluicegate');
    if (round === 12) { useMedicineIfNeeded(); stepAll('sluice_boss'); r.finishBattle(); }
    stepAll('sluice_exit');
  }
  // Area C (5 rounds)
  for (let round = 1; round <= 12; round++) {
    prepareBase(); r.send({ kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id });
    stepAll('guardhouse_tracks', 'guardhouse_watchpost'); r.finishBattle(); clearBody();
    stepAll('guardhouse_courtyard');
    if (round === 1) stepAll('guardhouse_stone_bench', 'guardhouse_aid_box');
    else { stepAll('guardhouse_narrow_alley'); r.finishBattle(); clearBody(); stepAll('guardhouse_locked_store'); }
    stepAll('guardhouse_front');
    if (round === 12) { useMedicineIfNeeded(); stepAll('guardhouse_boss'); r.finishBattle(); }
    stepAll('guardhouse_exit');
  }
  // Area D (5 rounds)
  for (let round = 1; round <= 12; round++) {
    prepareBase(); r.send({ kind: 'OPENING_ENTER_AREA', areaId: BellTower.id });
    stepAll('c_approach', 'c_front_gate'); r.finishBattle(); clearBody();
    if (round === 12) {
      stepAll('c_aidbox', 'c_mid_plaza', 'c_back_entrance', 'c_back_plaque2'); r.finishBattle(); clearBody();
      stepAll('c_back_ossuary', 'c_top_front'); useMedicineIfNeeded();
      stepAll('c_boss'); r.finishBattle();
    } else {
      stepAll('c_plaque1', 'c_mid_plaza', 'c_front_landing', 'c_plaque3', 'c_front_store', 'c_top_front');
    }
    stepAll('c_exit');
  }
  // Area E (5 rounds)
  for (let round = 1; round <= 12; round++) {
    prepareBase(); r.send({ kind: 'OPENING_ENTER_AREA', areaId: Barracks.id });
    stepAll('barracks_survey', 'barracks_fight'); r.finishBattle(); clearBody();
    stepAll('barracks_trace');
    if (round === 1) stepAll('barracks_med', 'barracks_exit');
    else if (round === 3) { stepAll('barracks_direct'); r.finishBattle(); clearBody(); stepAll('barracks_banner', 'barracks_gate', 'barracks_exit'); }
    else {
      stepAll('barracks_med', 'barracks_rest', 'barracks_rear'); r.finishBattle(); clearBody();
      stepAll('barracks_gate');
      if (round === 12) { useMedicineIfNeeded(); stepAll('barracks_boss'); r.finishBattle(); }
      stepAll('barracks_exit');
    }
  }
  // Area F (5 rounds) — verify G stays locked until F boss defeat AND return to B0
  for (let round = 1; round <= 12; round++) {
    prepareBase(); r.send({ kind: 'OPENING_ENTER_AREA', areaId: Ossuary.id });
    stepAll('ossuary_survey', 'ossuary_fight'); r.finishBattle(); clearBody();
    stepAll('ossuary_trace');
    if (round === 1) stepAll('ossuary_med', 'ossuary_exit');
    else if (round === 3) { stepAll('ossuary_direct'); r.finishBattle(); clearBody(); stepAll('ossuary_ward'); r.finishBattle(); clearBody(); stepAll('ossuary_banner', 'ossuary_gate', 'ossuary_exit'); }
    else {
      stepAll('ossuary_med', 'ossuary_rest', 'ossuary_rear'); r.finishBattle(); clearBody();
      stepAll('ossuary_gate');
      if (round === 12) {
        useMedicineIfNeeded();
        stepAll('ossuary_boss'); r.finishBattle();
        // Defeated F boss, still inside F -> G must still be unavailable until returnedAfterClear
        assert.equal(getNecromanceExecutionHallStatus(r.s).available, false);
      }
      stepAll('ossuary_exit');
    }
  }
  assert.equal(getNecromanceInnerOssuaryStatus(r.s).returnedAfterClear, true);
  assert.equal(getNecromanceExecutionHallStatus(r.s).available, true);

  // 3. Enter Area G (EXECUTION_HALL), visit optional archive + medicine + recovery branches, obtain key, then fight boss
  prepareBase();
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: ExecutionHall.id });
  const boardG = getNecromanceOpeningBoard(r.s)!;
  assert.equal(boardG.areaId, 'EXECUTION_HALL');
  assert.equal(boardG.tiles.length, 12);
  stepAll('execution_survey', 'execution_gallery', 'execution_archive', 'execution_seal', 'execution_stairs', 'execution_threshold');
  assert.equal(getNecromanceOpeningBoard(r.s)!.tiles.find(t => t.id === 'execution_boss')?.locked, false);
  assert.ok(getNecromanceOpeningBoard(r.s)!.next.includes('execution_boss'));

  // Enter Boss Encounter (ENC_EXECUTION_HALL_BOSS -> NRE_ABYSSAL_EXECUTIONER / SKEL_DEMON)
  stepAll('execution_boss'); r.finishBattle(); clearBody();
  stepAll('execution_exit');
  assert.ok(r.s.progression.regionClears?.NR_FALLEN_CAPITAL, 'capital clear recorded on return');

  // Migrate at base from the published full-region equipment version.
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION });
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION);
  assert.equal(getNecromanceOpeningRequests(r.s).find(q => q.id === 'NBQ_RTR01_SIDEPATH_1')?.status, 'LOCKED');

  // Area 01 first clear and return: Q8 becomes available immediately
  // (minSortie 2 = playable from the second sortie).
  prepareBase();
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE' });
  for (const step of ['rtr01_milepost', 'rtr01_vanguard', 'rtr01_banner_post', 'rtr01_armored_lane', 'rtr01_milestone_tally', 'rtr01_gate_approach', 'rtr01_boss']) {
    stepAll(step);
    if (r.s.combat && r.s.combat.phase !== 'SETTLED') r.finishBattle();
    clearBody();
  }
  stepAll('rtr01_exit');
  assert.equal(getNecromanceOpeningRequests(r.s).find(q => q.id === 'NBQ_RTR01_SIDEPATH_1')?.status, 'AVAILABLE');

  r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: 'NBQ_RTR01_SIDEPATH_1' });
  const replayedAfterAccept = decodeNecromanceSave(encodeNecromanceSave(r.s));
  assert.deepEqual(replayedAfterAccept, r.s);
  assert.equal(
    getNecromanceOpeningRequests(replayedAfterAccept)
      .find(q => q.id === 'NBQ_RTR01_SIDEPATH_1')?.status,
    'ACCEPTED',
  );

  // Second sortie: treasure tile grants medicine and XP immediately, once.
  prepareBase();
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE' });
  stepAll('rtr01_milepost', 'rtr01_wagon_side', 'rtr01_side_messenger', 'rtr01_side_dispatch');
  const replayedAfterTreasure = decodeNecromanceSave(encodeNecromanceSave(r.s));
  assert.deepEqual(replayedAfterTreasure, r.s);
  stepAll('rtr01_exit');
  assert.equal(getNecromanceOpeningRequests(r.s).find(q => q.id === 'NBQ_RTR01_SIDEPATH_1')?.status, 'COMPLETED');

  // Return settlement journeys record both capital and definition quest titles.
  const journeys = projectNecromanceResults(r.s).journeys;
  assert.deepEqual(journeys.at(-1)?.completedRequests, ['帰還予定日の空白']);
  const capitalTitles = journeys.flatMap(journey => journey.completedRequests ?? []);
  assert.ok(capitalTitles.includes(Rescue.title), 'capital rescue title recorded');
  assert.ok(capitalTitles.includes(Hunt.title), 'capital hunt title recorded');

  // No re-acceptance, and supply/XP stay granted exactly once after replay.
  assert.throws(
    () => r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: 'NBQ_RTR01_SIDEPATH_1' }),
    /OPENING_REQUEST_UNAVAILABLE/,
  );
  assert.equal(
    r.s.events.outbox.filter(e => e.kind === 'OPENING_BOARD_SUPPLY_FOUND' && e.payload.tileId === 'rtr01_side_dispatch').length,
    1,
  );
  assert.equal(
    r.s.events.outbox.filter(e => e.kind === 'OPENING_REQUEST_COMPLETED' && e.payload.requestId === 'NBQ_RTR01_SIDEPATH_1').length,
    1,
  );
  assert.equal(
    Object.keys(r.s.progression.rewards).filter(id => id.startsWith('N_request_reward_')).length,
    1,
    'Q8 completion XP reward granted exactly once',
  );
});

test('RTR_QUESTS stage 1 saves migrate to RTR_QUESTS_FULL at base on all three lineages', () => {
  // Opening lineage: 1.25.0 -> 1.26.0 at B0, balance 1.12.0 values apply.
  const rSupply = makeRunner(createNecromanceGame({ worldId: 'RTR_FULL_UPG_SUPPLY', seed: 7, rulesetVersion: NECROMANCE_OPENING_RTR_QUESTS_VERSION }));
  assert.equal(
    openingEncounterCombatRules(rSupply.s, 'ENC_RTR01_BOSS')?.finalHpBps,
    openingBalanceRtrQuestsDefinition.bossHpBps.ENC_RTR01_BOSS,
  );
  rSupply.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION });
  assert.equal(rSupply.s.rules.rulesetVersion, NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION);
  assert.equal(
    openingEncounterCombatRules(rSupply.s, 'ENC_RTR01_BOSS')?.finalHpBps,
    openingBalanceRtrQuestsFullDefinition.bossHpBps.ENC_RTR01_BOSS,
  );
  assert.deepEqual(decodeNecromanceSave(rSupply.s), rSupply.s);
  // Downgrade back to stage 1 is rejected.
  assert.throws(
    () => rSupply.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_RTR_QUESTS_VERSION }),
    /UNSUPPORTED_UPGRADE/,
  );

  // Campaign lineage: opening 1.25.0 connects to campaign 1.29.0, then 1.30.0, then equipment 1.19.0.
  const rCamp = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RTR_QUESTS_VERSION, 'RTR_FULL_UPG_CAMP');
  assert.equal(rCamp.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION);
  rCamp.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION });
  assert.equal(rCamp.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION);
  rCamp.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION });
  assert.equal(rCamp.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION);
  assert.ok(rCamp.s.inventory.equipment);
  assert.deepEqual(decodeNecromanceSave(rCamp.s), rCamp.s);

  // Equipment lineage: 1.18.0 -> 1.19.0 at B0.
  const rEquip = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RTR_QUESTS_VERSION, 'RTR_FULL_UPG_EQUIP');
  rEquip.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION });
  assert.equal(rEquip.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION);
  rEquip.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION });
  assert.equal(rEquip.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION);
  assert.ok(rEquip.s.inventory.equipment);
  assert.deepEqual(decodeNecromanceSave(rEquip.s), rEquip.s);
});

test('RTR_QUESTS_FULL: Q8-Q13 chain visibility, stage 1 version hides Q9-Q13', () => {
  const chainIds = [
    'NBQ_RTR01_SIDEPATH_1',
    'NBQ_RTR02_ELITE_HUNT_1',
    'NBQ_RTR03_SIDEPATH_1',
    'NBQ_RTR04_ELITE_HUNT_1',
    'NBQ_RTR05_SIDEPATH_1',
    'NBQ_RTR06_ELITE_HUNT_1',
  ];
  const completeQuest = (save: NecromanceSave, requestId: string) => {
    const seq = save.events.nextSeq++;
    save.events.outbox.push({
      eventId: `test-quest-completed-${seq}`,
      seq,
      causeCommandId: 'test-quest-complete',
      kind: 'OPENING_REQUEST_COMPLETED',
      payload: { requestId, ownerId: save.identity.protagonistId },
      encounterCount: null,
    });
  };

  const r = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, 'RTR_Q13_CHAIN');
  r.s = grantFallenCapitalClear(r.s);
  const visible = () => getNecromanceOpeningRequests(r.s).filter(q => chainIds.includes(q.id));
  // Only Q8 is visible (locked until area 01 clear); Q9-Q13 stay hidden
  // until their previous quest completes, and Q8's chain link names Q9.
  assert.deepEqual(visible().map(q => q.id), [chainIds[0]]);
  assert.equal(visible()[0]?.status, 'LOCKED');
  assert.equal(visible()[0]?.chain?.next?.id, chainIds[1]);

  // Completing each quest reveals exactly the next one. Hunts (Q9/Q11/Q13)
  // have no minSortie, so they are available immediately; sidepaths
  // (Q10/Q12) stay locked until the second sortie of their area.
  const expectedAfterComplete = ['AVAILABLE', 'LOCKED', 'AVAILABLE', 'LOCKED', 'AVAILABLE'];
  for (let i = 0; i < chainIds.length - 1; i++) {
    completeQuest(r.s, chainIds[i]);
    const next = visible().find(q => q.id === chainIds[i + 1]);
    assert.ok(next, `${chainIds[i + 1]} visible after completing ${chainIds[i]}`);
    assert.equal(next.status, expectedAfterComplete[i], chainIds[i + 1]);
    assert.equal(next.chain?.previous?.id, chainIds[i]);
    if (i + 2 < chainIds.length) {
      assert.equal(visible().some(q => q.id === chainIds[i + 2]), false, `${chainIds[i + 2]} still hidden`);
    }
  }
  completeQuest(r.s, chainIds[5]);
  assert.deepEqual(
    visible().map(q => q.status),
    ['COMPLETED', 'COMPLETED', 'COMPLETED', 'COMPLETED', 'COMPLETED', 'COMPLETED'],
  );

  // Stage 1 version set only ever exposes Q8, even with Q8 completed.
  const rOld = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RTR_QUESTS_VERSION, 'RTR_Q13_CHAIN_OLD');
  rOld.s = grantFallenCapitalClear(rOld.s);
  completeQuest(rOld.s, chainIds[0]);
  assert.deepEqual(
    getNecromanceOpeningRequests(rOld.s).filter(q => chainIds.includes(q.id)).map(q => q.id),
    [chainIds[0]],
  );
  assert.throws(
    () => rOld.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: chainIds[1] }),
    /OPENING_REQUEST_UNAVAILABLE/,
  );
});

test('RTR_QUESTS_FULL: Q8-Q13 official-command playthrough, one-time rewards, no re-obtain on re-sortie', () => {
  // Boosted fixture party (capital clear granted directly, as in the Q8
  // lifecycle test) so boss/hunt fights are deterministic; every quest step
  // itself goes through official commands: accept at base, walk the overlaid
  // board, complete, return, and re-sortie to confirm nothing re-grants.
  // Save encode/decode replay of a legitimate history is covered by the
  // stage 1 replay test and the stage1 -> full migration test above.
  const r = clearCollapsedRoadAndReturn(NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, 'RTR_Q13_PLAY');
  r.s = boostHeroForTest(grantFallenCapitalClear(r.s), 15);
  const step = (tileId: string) => {
    r.send({ kind: 'OPENING_BOARD_STEP', tileId });
    r.winCombat();
  };
  const walk = (areaId: string, tiles: readonly string[]) => {
    refillTestPartyResources(r.s);
    r.send({ kind: 'OPENING_ENTER_AREA', areaId });
    for (const tileId of tiles) step(tileId);
  };
  const status = (id: string) => getNecromanceOpeningRequests(r.s).find(q => q.id === id)?.status;
  const completedCount = (id: string) =>
    r.s.events.outbox.filter(e => e.kind === 'OPENING_REQUEST_COMPLETED' && e.payload.requestId === id).length;
  const requestRewardCount = () =>
    Object.keys(r.s.progression.rewards).filter(id => id.startsWith('N_request_reward_')).length;
  const supplyCount = (tileId: string) =>
    r.s.events.outbox.filter(e => e.kind === 'OPENING_BOARD_SUPPLY_FOUND' && e.payload.tileId === tileId).length;

  const quests = [
    {
      id: 'NBQ_RTR01_SIDEPATH_1', areaId: 'RTR_MILITARY_ROAD_ENTRANCE',
      clear: ['rtr01_milepost', 'rtr01_vanguard', 'rtr01_banner_post', 'rtr01_armored_lane', 'rtr01_milestone_tally', 'rtr01_gate_approach', 'rtr01_boss', 'rtr01_exit'],
      quest: ['rtr01_milepost', 'rtr01_wagon_side', 'rtr01_side_messenger', 'rtr01_side_dispatch', 'rtr01_exit'],
      questTiles: ['rtr01_side_messenger', 'rtr01_side_dispatch'], supplyTile: 'rtr01_side_dispatch',
    },
    {
      id: 'NBQ_RTR02_ELITE_HUNT_1', areaId: 'RTR_SUPPLY_DEPOT_RUINS',
      clear: ['rtr02_cart_yard', 'rtr02_slime_lane', 'rtr02_quartermaster_desk', 'rtr02_wolf_pens', 'rtr02_storehouse_door', 'rtr02_boss', 'rtr02_exit'],
      quest: ['rtr02_cart_yard', 'rtr02_slime_lane', 'rtr02_quartermaster_desk', 'rtr02_wolf_pens', 'rtr02_storehouse_door', 'rtr02_quest_storeroom', 'rtr02_exit'],
      questTiles: ['rtr02_quest_storeroom'], supplyTile: null,
    },
    {
      id: 'NBQ_RTR03_SIDEPATH_1', areaId: 'RTR_RUSTED_TRAINING_GROUND',
      clear: ['rtr03_archway', 'rtr03_vanguard_drill', 'rtr03_drill_board', 'rtr03_armor_square', 'rtr03_sparring_ring', 'rtr03_review_stand', 'rtr03_boss', 'rtr03_exit'],
      quest: ['rtr03_archway', 'rtr03_vanguard_drill', 'rtr03_drill_board', 'rtr03_side_command', 'rtr03_side_tally', 'rtr03_exit'],
      questTiles: ['rtr03_side_command', 'rtr03_side_tally'], supplyTile: 'rtr03_side_tally',
    },
    {
      id: 'NBQ_RTR04_ELITE_HUNT_1', areaId: 'RTR_SIEGE_ENGINE_HILL',
      clear: null, // two-sortie clue route below
      quest: ['rtr04_hill_foot', 'rtr04_ramp_armor', 'rtr04_fork_boulder', 'rtr04_west_trench', 'rtr04_catapult_frame', 'rtr04_upper_earthwork', 'rtr04_quest_test_range', 'rtr04_exit'],
      questTiles: ['rtr04_quest_test_range'], supplyTile: null,
    },
    {
      id: 'NBQ_RTR05_SIDEPATH_1', areaId: 'RTR_BANNER_AVENUE',
      clear: ['rtr05_avenue', 'rtr05_wisp', 'rtr05_crossing', 'rtr05_skeleton', 'rtr05_order', 'rtr05_roster', 'rtr05_boss', 'rtr05_exit'],
      quest: ['rtr05_avenue', 'rtr05_wisp', 'rtr05_crossing', 'rtr05_side_banner', 'rtr05_side_cache', 'rtr05_exit'],
      questTiles: ['rtr05_side_banner', 'rtr05_side_cache'], supplyTile: 'rtr05_side_cache',
    },
    {
      id: 'NBQ_RTR06_ELITE_HUNT_1', areaId: 'RTR_TRIUMPHAL_GATE_FORECOURT',
      clear: ['rtr06_plaza', 'rtr06_shell', 'rtr06_fountain', 'rtr06_wisp', 'rtr06_roll', 'rtr06_hinge', 'rtr06_boss', 'rtr06_exit'],
      quest: ['rtr06_plaza', 'rtr06_shell', 'rtr06_fountain', 'rtr06_wisp', 'rtr06_roll', 'rtr06_hinge', 'rtr06_quest_shell_nest', 'rtr06_exit'],
      questTiles: ['rtr06_quest_shell_nest'], supplyTile: null,
    },
  ] as const;

  for (const quest of quests) {
    if (quest.clear) {
      walk(quest.areaId, quest.clear);
    } else {
      walk(quest.areaId, ['rtr04_hill_foot', 'rtr04_ramp_armor', 'rtr04_fork_boulder', 'rtr04_west_trench', 'rtr04_catapult_frame', 'rtr04_upper_earthwork', 'rtr04_exit']);
      walk(quest.areaId, ['rtr04_hill_foot', 'rtr04_ramp_armor', 'rtr04_fork_boulder', 'rtr04_east_crag', 'rtr04_ballista_ridge', 'rtr04_ridge_guard', 'rtr04_upper_earthwork', 'rtr04_boss', 'rtr04_exit']);
    }
    assert.equal(status(quest.id), 'AVAILABLE', `${quest.id} available after area clear and return`);
    const rewardsBefore = requestRewardCount();
    r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: quest.id });
    assert.equal(status(quest.id), 'ACCEPTED', quest.id);
    walk(quest.areaId, quest.quest);
    assert.equal(status(quest.id), 'COMPLETED', quest.id);
    assert.equal(completedCount(quest.id), 1, `${quest.id} completed exactly once`);
    assert.equal(requestRewardCount(), rewardsBefore + 1, `${quest.id} completion XP granted exactly once`);
    if (quest.supplyTile) assert.equal(supplyCount(quest.supplyTile), 1, `${quest.id} supply granted exactly once`);
    assert.throws(
      () => r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: quest.id }),
      /OPENING_REQUEST_UNAVAILABLE/,
      `${quest.id} cannot be re-accepted`,
    );
    // Re-sortie: quest tiles are gone and nothing re-grants.
    refillTestPartyResources(r.s);
    r.send({ kind: 'OPENING_ENTER_AREA', areaId: quest.areaId });
    const board = getNecromanceOpeningBoard(r.s)!;
    for (const tileId of quest.questTiles) {
      assert.equal(board.tiles.some(t => t.id === tileId), false, `${tileId} not overlaid after completion`);
    }
    const reSortieRoute = quest.clear ?? quest.quest.filter(t => !quest.questTiles.includes(t as never));
    for (const tileId of reSortieRoute) step(tileId);
    assert.equal(completedCount(quest.id), 1, `${quest.id} still completed exactly once after re-sortie`);
    assert.equal(requestRewardCount(), rewardsBefore + 1, `${quest.id} reward still granted exactly once after re-sortie`);
    if (quest.supplyTile) assert.equal(supplyCount(quest.supplyTile), 1, `${quest.id} supply still once after re-sortie`);
  }

  // Arrival-level check (design section 3.3): total quest XP (completion +
  // first battle rewards) on top of the region XP budgets must not push the
  // arrival level past the standard-state target (level cap 15 at region end).
  const registered = getRegisteredRegion('NR_RUSTED_TRIUMPHAL_ROAD')!;
  const questXp = registered.quests.reduce(
    (sum, q) => sum + (q.rewardXp ?? 0) + (q.battleReward?.first ?? 0),
    0,
  );
  const budgetXp = registered.region.areas
    .filter(area => area.order <= 6)
    .reduce((sum, area) => sum + area.xpBudget, 0);
  const entryXp = CardinalProgressionRules.cumulativeXp(registered.region.levelBand.entryLevel);
  const capXp = CardinalProgressionRules.cumulativeXp(registered.region.levelBand.levelCap);
  assert.equal(questXp, 1020);
  assert.ok(
    entryXp + budgetXp + questXp < capXp,
    `arrival XP ${entryXp + budgetXp + questXp} stays below level cap XP ${capXp}`,
  );
});

test('the third slot requires a foundry area 04 clear, base return and edition visibility', () => {
  for (const [rulesetVersion, expectedFinalLimit] of [
    [NECROMANCE_OPENING_BOSS_BREAK_VERSION, 2],
    ['NB-SUPPLY-CONTACT-1.28.0', 3],
    ['NB-SUPPLY-CONTACT-1.31.0', 3],
  ] as const) {
    const save = createNecromanceGame({ seed: 132, worldId: 'FOUNDRY_DEPLOYMENT', rulesetVersion });
    const append = (kind: string, payload: Record<string, unknown>) => {
      const seq = save.events.nextSeq++;
      save.events.outbox.push({
        eventId: `FIXTURE_${seq}`, seq, causeCommandId: 'FIXTURE', kind, payload, encounterCount: null,
      });
    };
    append('OPENING_AREA_CLEARED', { areaId: 'RTR_MILITARY_ROAD_ENTRANCE' });
    append('ROUTE_REACHED', { destinationId: 'B0' });
    assert.equal(necromanceDeploymentLimit(save), 2);
    append('OPENING_AREA_CLEARED', { areaId: 'UNCOOLING_FOUNDRY_AREA_04' });
    assert.equal(necromanceDeploymentLimit(save), 2);
    append('ROUTE_REACHED', { destinationId: 'B0' });
    assert.equal(necromanceDeploymentLimit(save), expectedFinalLimit);
  }
});

test('foundry skills survive the edition upgrade path and use the existing CTB effects', () => {
  const parent = 'NB-SUPPLY-CONTACT-1.30.0';
  const version = 'NB-CAMPAIGN-ENTRY-1.35.0';
  const wedge = 'NRA_FOUNDRY_WEDGE', aegis = 'NRA_FOUNDRY_AEGIS';
  const r = clearCollapsedRoadAndReturn(parent, 'FOUNDRY_SKILLS');
  const prepare = (skills: string[]) => r.send({ kind: 'PREPARE_TACTICS', loadout: { skills }, policies: {} });
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
  const oldSave = r.s;
  r.s = boostHeroForTest(oldSave, 22);
  assert.throws(() => prepare([wedge, aegis]), /NOT_LEARNED|UNKNOWN_ABILITY/);
  r.s = oldSave;
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: version });
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);

  r.s = boostHeroForTest(grantFallenCapitalClear(r.s), 16);
  assert.throws(() => prepare([wedge]), /NOT_LEARNED/);
  r.s = boostHeroForTest(r.s, 17);
  prepare([wedge]);
  assert.throws(() => prepare([aegis]), /NOT_LEARNED/);
  r.s = boostHeroForTest(r.s, 20);
  prepare([wedge, aegis]);
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'RTR_MILITARY_ROAD_ENTRANCE' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_milepost' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_vanguard' });
  const advanceToHero = () => {
    while (r.s.combat?.phase === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
  };
  advanceToHero();
  const enemy = r.s.combat!.participants.find(p => p.role === 'ENEMY')!;
  r.send({ kind: 'ACT_TACTICAL', abilityId: wedge, targetId: enemy.id, directive: null, policyChanges: {} });
  assert.equal(r.s.combat!.control!.binding?.targetId, enemy.id);
  advanceToHero();
  if (r.s.combat?.phase !== 'WAITING_INPUT') {
    r.winCombat();
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_banner_post' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'rtr01_armored_lane' });
    advanceToHero();
  }
  const heroId = r.s.identity.protagonistId;
  r.send({ kind: 'ACT_TACTICAL', abilityId: aegis, targetId: heroId, directive: null, policyChanges: {} });
  assert.ok(r.s.combat!.control!.effects.some(effect =>
    effect.kind === 'GUARD' && effect.sourceAbilityId === aegis && effect.targetId === heroId && effect.power > 0,
  ));
});

test('the foundry area 05 unlock extends the forge cap by one in base', () => {
  const rulesetVersion = 'NB-EQUIPMENT-1.24.0';
  const r = clearCollapsedRoadAndReturn('NB-SUPPLY-CONTACT-1.31.0', 'FOUNDRY_FORGE');
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion });
  const clears = grantFallenCapitalClear(r.s).progression.regionClears!;
  r.s.progression.regionClears = { NR_RUSTED_TRIUMPHAL_ROAD: {
    ...clears.NR_FALLEN_CAPITAL, regionId: 'NR_RUSTED_TRIUMPHAL_ROAD', areaId: 'RTR_TRIUMPHAL_GATE',
  }};
  r.s.inventory.wallet = { col: 1000000, researchRemnants: 1000000 };
  const itemId = r.s.inventory.equipment!.equipped.WEAPON;
  const item = r.s.inventory.equipment!.items.find(entry => entry.id === itemId)!;
  const baseCap = NecromanceEquipmentRules.maxPlusFor(item, rulesetVersion, 'BASE');
  for (let i = 0; i < baseCap; i++) r.send({ kind: 'UPGRADE_ITEM', itemId });
  const append = (kind: string, payload: Record<string, unknown>) => {
    const seq = r.s.events.nextSeq++;
    r.s.events.outbox.push({ eventId: `FIXTURE_${seq}`, seq, causeCommandId: 'FIXTURE', kind, payload, encounterCount: null });
  };
  append('OPENING_AREA_CLEARED', { areaId: 'UNCOOLING_FOUNDRY_AREA_04' });
  assert.equal(resolveNecromanceUpgradeAreaId(r.s), 'BASE');
  assert.throws(() => r.send({ kind: 'UPGRADE_ITEM', itemId }), /EQUIPMENT_MAX_PLUS/);
  append('ROUTE_REACHED', { destinationId: 'B0' });
  assert.equal(resolveNecromanceUpgradeAreaId(r.s), 'UNCOOLING_FOUNDRY_AREA_05');
  r.send({ kind: 'UPGRADE_ITEM', itemId });
  assert.equal(r.s.inventory.equipment!.items.find(entry => entry.id === itemId)!.plusLevel, baseCap + 1);
  assert.throws(() => r.send({ kind: 'UPGRADE_ITEM', itemId }), /EQUIPMENT_MAX_PLUS/);
});

test('normal start applies foundry elite quest tuning only in the new edition', () => {
  const current = createNecromanceGame({ worldId: 'FOUNDRY_TUNING', seed: 7, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION });
  const previous = createNecromanceGame({
    worldId: 'FOUNDRY_TUNING', seed: 7, rulesetVersion: 'NB-SUPPLY-CONTACT-1.31.0',
  });
  assert.equal(current.rules.rulesetVersion, 'NB-SUPPLY-CONTACT-1.141.0');
  for (const [id, hpBps, attackBps] of [
    ['ENC_UF02_QUEST_ELITE', 525000, 63000],
    ['ENC_UF04_QUEST_ELITE', 525000, 66000],
    ['ENC_UF06_QUEST_ELITE', 770000, 82500],
  ] as const) {
    const oldTuning = openingEncounterCombatRules(previous, id)!;
    const newTuning = openingEncounterCombatRules(current, id)!;
    assert.equal(oldTuning.hpBps, 280000);
    assert.equal(oldTuning.attackBps, 44000);
    assert.deepEqual(newTuning, { ...oldTuning, hpBps, attackBps });
  }
});

test('clue gate edition preserves a previously unlocked and cleared collapsed road', () => {
  const r = clearCollapsedRoadAndReturn('NB-SUPPLY-CONTACT-1.35.0', 'CLEARED_ROAD_CLUE_GATE_UPGRADE');
  const before = decodeNecromanceSave(r.s);
  assert.equal(before.rules.rulesetVersion, 'NB-CAMPAIGN-ENTRY-1.39.0');
  const oldBoard = getNecromanceOpeningBoard(before)!;
  assert.equal(oldBoard.unlocked, true);
  assert.equal(oldBoard.cleared, true);
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-CAMPAIGN-ENTRY-1.40.0' });
  const board = getNecromanceOpeningBoard(r.s)!;
  assert.equal(board.unlocked, true);
  assert.equal(board.cleared, true);
  assert.deepEqual(board.clues, oldBoard.clues);
  assert.deepEqual(board.tiles.filter(tile => tile.explored).map(tile => tile.id),
    oldBoard.tiles.filter(tile => tile.explored).map(tile => tile.id));
  assert.deepEqual(r.s.inventory, before.inventory);
  assert.deepEqual(r.s.story, before.story);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});

test('funeral procession opens the forge and the repeatable depth door only after their milestones', () => {
  const r = clearCollapsedRoadAndReturn('NB-SUPPLY-CONTACT-1.41.0', 'FUNERAL_DOOR');
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-EQUIPMENT-1.34.0' });
  assert.equal(necromanceEffectiveLevelCap(r.s), 29);
  const region = getRegisteredRegion('NR_STOPPED_FUNERAL_PROCESSION')!;
  const area = region.areasById[region.region.clearAreaId];
  const door = area.depthBoss!;
  assert.equal(isDefinitionRegionUnlocked(r.s, region.region.regionId), false);
  const clears = grantFallenCapitalClear(r.s).progression.regionClears!;
  r.s.progression.regionClears = { NR_UNCOOLING_FOUNDRY: {
    ...clears.NR_FALLEN_CAPITAL, regionId: 'NR_UNCOOLING_FOUNDRY', areaId: 'UNCOOLING_FOUNDRY_AREA_07',
  }};
  const append = (kind: string, payload: Record<string, unknown>) => {
    const seq = r.s.events.nextSeq++;
    r.s.events.outbox.push({ eventId: `FIXTURE_${seq}`, seq, causeCommandId: 'FIXTURE', kind, payload, encounterCount: null });
    advanceOpeningProgress(r.s, r.s.events.outbox.at(-1)!);
  };
  append('OPENING_AREA_CLEARED', { areaId: 'RTR_MILITARY_ROAD_ENTRANCE' });
  append('OPENING_AREA_CLEARED', { areaId: 'UNCOOLING_FOUNDRY_AREA_04' });
  append('ROUTE_REACHED', { destinationId: 'B0' });
  assert.equal(necromanceDeploymentLimit(r.s), 3);
  r.send({ kind: 'PREPARE', deployedIds: r.s.ownership.ownedIds.slice(0, 3), core: 'DOMINION' });
  assert.equal(resolveNecromanceUpgradeAreaId(r.s), region.region.areas[0].areaId);
  for (const part of region.region.areas.slice(0, 6)) {
    append('OPENING_AREA_CLEARED', { areaId: part.areaId });
    append('ROUTE_REACHED', { destinationId: 'B0' });
  }
  assert.equal(resolveNecromanceUpgradeAreaId(r.s), region.region.areas[3].areaId);
  r.s.inventory.wallet = { col: 1000000, researchRemnants: 1000000 };
  const itemId = r.s.inventory.equipment!.equipped.WEAPON;
  const item = r.s.inventory.equipment!.items.find(entry => entry.id === itemId)!;
  const cap = NecromanceEquipmentRules.maxPlusFor(item, r.s.rules.rulesetVersion, 'BASE') + 2;
  for (let i = 0; i < cap; i++) r.send({ kind: 'UPGRADE_ITEM', itemId });
  assert.throws(() => r.send({ kind: 'UPGRADE_ITEM', itemId }), /EQUIPMENT_MAX_PLUS/);
  r.s = boostHeroForTest(r.s, 29);
  r.send({ kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_FUNERAL_ORDER', 'NRA_EMBER_WEDGE'] }, policies: {} });
  const enter = () => r.send({ kind: 'OPENING_ENTER_AREA', areaId: area.areaId, boardVersion: area.boardVersion });
  const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
  enter();
  assert.ok(!getNecromanceOpeningBoard(r.s)!.tiles.some(t => t.id === door.tileId));
  assert.throws(() => step(door.tileId), /OPENING_BOARD_TILE_UNAVAILABLE/);
  append('OPENING_AREA_CLEARED', { areaId: area.areaId });
  assert.ok(getNecromanceOpeningBoard(r.s)!.next.includes(door.tileId));
  step(door.tileId);
  const battle = r.s.combat!;
  assert.equal(r.s.story!.encounters[battle.encounterId].definitionId, door.encounterId);
  while (r.s.combat?.phase === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
  const allies = r.s.ownership.deployedIds;
  assert.equal(allies.length, 3);
  r.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_FUNERAL_ORDER', targetId: allies[0], directive: null, policyChanges: {} });
  assert.deepEqual(r.s.combat!.control!.effects.filter(e => e.sourceAbilityId === 'NRA_FUNERAL_ORDER')
    .map(e => e.targetId).sort(), [...allies].sort());
  r.s.inventory.resourcesByOwner[battle.participants.find(p => p.role === 'ENEMY')!.id].hp = 1;
  while (r.s.combat?.phase !== 'SETTLED') {
    r.send((r.s as NecromanceSave).combat?.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : {
      kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: battle.participants.find(p => p.role === 'ENEMY')!.id,
      directive: null, policyChanges: {},
    });
  }
  const opportunityId = r.s.ownership.opportunities.find(o => o.encounterId === battle.encounterId)!.opportunityId;
  r.send({ kind: 'ACQUIRE', opportunityId, choice: 'ACQUIRE' });
  const body = r.s.ownership.opportunities.find(o => o.encounterId === battle.encounterId)!;
  assert.equal(body.speciesId, 'NRS_SHELL');
  assert.equal(body.bindingAttempt?.chanceBps, 1000);
  step(area.exitTileId);
  enter();
  assert.ok(getNecromanceOpeningBoard(r.s)!.next.includes(door.tileId));
});

test('depth two requires the gate victory, links all four regions and keeps the final door separate', () => {
  const r = clearCollapsedRoadAndReturn('NB-SUPPLY-CONTACT-1.55.0', 'DEPTH_TWO');
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-EQUIPMENT-1.48.0' });
  assert.equal(necromanceEffectiveLevelCap(r.s), 57);
  const clear = grantFallenCapitalClear(r.s).progression.regionClears!.NR_FALLEN_CAPITAL;
  const grant = (regionId: string) => {
    const areaId = getRegisteredRegion(regionId)!.region.clearAreaId;
    (r.s.progression.regionClears ??= {})[regionId] = { ...clear, regionId, areaId };
  };
  grant('NR_STOPPED_FUNERAL_PROCESSION');
  assert.equal(isDefinitionRegionUnlocked(r.s, 'NR_BOTTOMLESS_WELL_TOWN'), false);
  const victory = Object.values(r.s.story!.encounters).find(e => e.outcome === 'VICTORY')!;
  r.s.story!.encounters.gate = { ...victory, definitionId: 'ENC_FP_DEPTH_1_GATEKEEPER' };
  const regions = ['NR_BOTTOMLESS_WELL_TOWN', 'NR_NAME_MARKET_INN', 'NR_INVERTED_CEMETERY', 'NR_BOTTOM_COURT'];
  for (const [i, id] of regions.entries()) {
    assert.equal(isDefinitionRegionUnlocked(r.s, id), true);
    if (i + 1 < regions.length) {
      assert.equal(isDefinitionRegionUnlocked(r.s, regions[i + 1]), false);
      grant(id);
    }
  }
  const court = getRegisteredRegion('NR_BOTTOM_COURT')!;
  const area = court.areasById[court.region.clearAreaId];
  const append = (kind: string, payload: Record<string, unknown>) => {
    const seq = r.s.events.nextSeq++;
    r.s.events.outbox.push({ eventId: 'FIXTURE_' + seq, seq, causeCommandId: 'FIXTURE', kind, payload, encounterCount: null });
    advanceOpeningProgress(r.s, r.s.events.outbox.at(-1)!);
  };
  for (const part of court.region.areas.slice(0, 6)) {
    append('OPENING_AREA_CLEARED', { areaId: part.areaId });
    append('ROUTE_REACHED', { destinationId: 'B0' });
  }
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: area.areaId, boardVersion: area.boardVersion });
  const tileId = area.depthBoss!.tileId;
  assert.equal(getNecromanceOpeningBoard(r.s)!.next.includes(tileId), false);
  append('OPENING_AREA_CLEARED', { areaId: area.areaId });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId });
  assert.equal(r.s.combat!.depth, 2);
  assert.equal(r.s.story!.encounters[r.s.combat!.encounterId].definitionId, 'ENC_BC_DEPTH_2_JUDGE');
});
