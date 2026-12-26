import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CardinalProgressionRules, NecromanceEquipmentRules, NECROMANCE_OPENING_VERSION, NECROMANCE_OPENING_CYCLE_VERSION, NECROMANCE_OPENING_BOARD_VERSION, NECROMANCE_OPENING_FLOW_VERSION, NECROMANCE_OPENING_REQUEST_VERSION, NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION, NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION, NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION, NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION, NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION, necromanceRoadSidepathRules, necromanceSluiceEliteHuntRules, necromanceRoadEliteHuntRules, necromanceSluiceSidepathRules, NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION, NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION, NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION, NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION, NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION, NECROMANCE_CAMPAIGN_CYCLE_VERSION, NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_CAMPAIGN_REGION_G_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION, NECROMANCE_REGION_COMPLETION_VERSION, NECROMANCE_SUPPLY_CONTACT_VERSION, campaignCycleVersionFor, necromanceOpeningRequestRules as Rescue, necromanceBarracksHuntRules as Hunt, necromanceOldSluiceAreaRules as Sluice, necromanceOldSluiceAreaRulesV2 as SluiceV2, necromanceOldTownGuardhouseAreaRules as Guardhouse, necromanceBellTowerRuinsAreaRules as BellTower, necromanceBellTowerMidbossRules as BellTowerMidboss, necromanceCollapsedBarracksAreaRules as Barracks, necromanceInnerOssuaryAreaRules as Ossuary, necromanceExecutionHallAreaRules as ExecutionHall, openingBalanceRegionEfDefinition, openingBalanceRegionGDefinition,
  legacyOldSluiceAreaRules as LegacySluice, legacyOldSluiceAreaRulesV2 as LegacySluiceV2, legacyOldTownGuardhouseAreaRules as LegacyGuardhouse, legacyBellTowerRuinsAreaRules as LegacyBellTower,
  resolveOpeningGrowthReward, nextRegionUpgradeVersion, NECROMANCE_LATEST_EXECUTION_VERSION,
  NecromanceRules as F, NecromanceExecutionRules as R, NecromanceWorldRules, canonicalJson } from '@necromance/cardinal-engine';
import { actorStats, createNecromanceGame, applyNecromanceCommand, getNecromanceBellTowerRuinsStatus, getNecromanceCollapsedBarracksStatus, getNecromanceExecutionHallStatus, getNecromanceInnerOssuaryStatus, getNecromanceOldSluiceStatus, getNecromanceOldTownGuardhouseStatus, getNecromanceOpeningProgress, getNecromanceOpeningBoard, getNecromanceOpeningRequest, getNecromanceOpeningRequests, getNecromanceRegionClear, hasNecromanceOpeningBoard, inspectOpeningRequestArea, openingShopCappedRebuildCost, abilityUnavailable, encodeNecromanceSave, decodeNecromanceSave, projectNecromanceWorld,
  projectNecromanceResults, projectNecromanceStory, predictNecromanceAutonomy,
  MemoryNecromanceAdapter, NecromanceSaveStore } from '../index.js';
import type { NecromanceSave, Operation, Command } from '../index.js';
const initial = { worldId: 'OPENING_TEST', seed: 42, rulesetVersion: NECROMANCE_OPENING_VERSION };
class Run {
  s = createNecromanceGame(initial);
  command(operation: Operation): Command { const seq = (this.s.receipts.byProducer.PLAYER?.highWater ?? 0) + 1; return { producerId: 'PLAYER', actionSeq: seq, commandId: 'INPUT_' + seq, expectedRevision: this.s.revision, operation }; }
  send(operation: Operation) { const command = this.command(operation); this.s = applyNecromanceCommand(this.s, command).save; return command; }
  upgradeSupplyToLatest() {
    while (this.s.rules.rulesetVersion !== NECROMANCE_LATEST_EXECUTION_VERSION) {
      const rulesetVersion = nextRegionUpgradeVersion(this.s.rules.rulesetVersion);
      assert.ok(rulesetVersion, this.s.rules.rulesetVersion);
      this.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion });
    }
    assert.equal(this.s.rules.rulesetVersion, NECROMANCE_LATEST_EXECUTION_VERSION);
  }
  move(destinationId: string) { return this.send({ kind: 'OPENING_MOVE', destinationId }); }
  investigate(investigationId: string) { return this.send({ kind: 'OPENING_INVESTIGATE', investigationId }); }
  fight(definitionId: string, attackOnly = false) {
    this.send({ kind: 'OPENING_ENCOUNTER', definitionId });
    this.finishBattle(attackOnly);
  }
  finishBattle(attackOnly = false) {
    let actions = 0;
    while (this.s.combat!.phase !== 'SETTLED') {
      if (++actions > 300) throw new Error('TEST_BATTLE_NON_TERMINATION');
      const s = this.s, b = s.combat!, hero = s.identity.protagonistId, enemy = b.participants.find(p => p.role === 'ENEMY')!.id, intent = b.control!.enemyIntent;
      let abilityId = 'NRA_HERO_ATTACK', targetId = enemy;
      if (!attackOnly && intent && b.count >= b.control!.interruptImmuneUntil && !abilityUnavailable(s, hero, 'NRA_BIND', enemy)) abilityId = 'NRA_BIND';
      else if (!attackOnly && intent && !abilityUnavailable(s, hero, 'NRA_HERO_GUARD', intent.targetId)) { abilityId = 'NRA_HERO_GUARD'; targetId = intent.targetId; }
      else if (!attackOnly && !abilityUnavailable(s, hero, 'NRA_HERO_BREAK', enemy) && s.inventory.resourcesByOwner[hero].sp >= 35) abilityId = 'NRA_HERO_BREAK';
      else if (!attackOnly && intent?.targetId === hero && intent.resolveAt <= b.count + R.wait(F.ability('NRA_HERO_ATTACK').nextWait, b.participants[0].stats.agi)) { abilityId = 'NRA_HERO_DEFEND'; targetId = hero; }
      this.send(b.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : { kind: 'ACT', abilityId, targetId });
    }
  }
  begin() { this.send({ kind: 'OPENING_BEGIN' }); this.move('D1_ENTRY'); }
  first(choice: 'ACQUIRE' | 'MATERIAL' | 'PASS' = 'PASS') {
    this.begin(); this.fight('NBO_ENCOUNTER_FIRST'); assert.equal(this.s.combat!.outcome, 'VICTORY');
    return this.send({ kind: 'ACQUIRE', opportunityId: this.s.story!.firstOpportunityId!, choice });
  }
  street(choice: 'ACQUIRE' | 'MATERIAL' | 'PASS' = 'PASS') {
    this.first(choice); this.move('D1_SAFE'); this.send({ kind: 'TRAIN', lessonId: 'HERO' });
    this.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
    this.send({ kind: 'RECOVER' }); this.move('D1_STREET'); this.investigate('SURVEY_STREET');
  }
  guardian() { this.street(); this.move('D1_GATE'); this.fight('NBO_ENCOUNTER_GUARDIAN'); assert.equal(this.s.combat!.outcome, 'VICTORY'); }
}
const rejectsUnchanged = (r: Run, operation: Operation, message: RegExp) => { const before = canonicalJson(r.s); assert.throws(() => r.send(operation), message); assert.equal(canonicalJson(r.s), before); };

for (const version of [NECROMANCE_OPENING_BOARD_VERSION, NECROMANCE_OPENING_FLOW_VERSION]) test(`district entry and guardian return replay under ${version}`, () => {
  const unified = version === NECROMANCE_OPENING_FLOW_VERSION;
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, rulesetVersion: version });
  const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
  const board = () => getNecromanceOpeningBoard(r.s)!;
  const wolf = () => {
    step('wolf');
    assert.match(r.s.story!.encounters[r.s.combat!.encounterId].definitionId, /NBO_ENCOUNTER_(FIRST|WOLF_REVISIT)/);
    rejectsUnchanged(r, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' }, /COMBAT_ACTIVE/);
    r.s = decodeNecromanceSave(encodeNecromanceSave(r.s));
    r.finishBattle();
    assert.equal(r.s.combat!.outcome, 'VICTORY');
    const body = r.s.ownership.opportunities.find(op => op.choice === null)!;
    rejectsUnchanged(r, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' }, /ACQUISITION_CHOICE_REQUIRED/);
    r.send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: 'PASS' });
    step('refuge');
    r.send({ kind: 'RECOVER' });
  };
  if (unified) {
    assert.equal(getNecromanceOpeningProgress(r.s).canBegin, false);
    assert.equal(getNecromanceOpeningProgress(r.s).moves[0]?.id, 'D1_ENTRY');
    r.move('D1_ENTRY');
    assert.equal(r.s.story!.results.NBO_BEGIN.causeCommandId, r.s.story!.results.NBO_EDGE.causeCommandId);
    assert.ok(projectNecromanceStory(r.s, 'HISTORY').entries.some(entry => entry.sceneId === 'NBO_TEXT_BEGIN_AFTER'));
  } else r.begin();
  assert.deepEqual(board().next, ['wolf']);
  assert.equal(board().tiles.find(t => t.id === 'wolf')?.kind, 'UNKNOWN');
  rejectsUnchanged(r, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_FIRST' }, /OPENING_BOARD_REQUIRED/);
  wolf();
  r.send({ kind: 'TRAIN', lessonId: 'HERO' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  const tick = r.s.world!.tick;
  step('canal'); assert.ok(board().observation);
  assert.equal(r.s.world!.tick, tick);
  assert.equal(board().tiles.some(t => t.id === 'deepest'), false);
  assert.equal(board().clues.length, 1);
  rejectsUnchanged(r, { kind: 'OPENING_BOARD_STEP', tileId: 'barracks' }, /ROUTE_NOT_CONNECTED/);
  step('chapel');
  rejectsUnchanged(r, { kind: 'OPENING_BOARD_STEP', tileId: 'deepest' }, /ROUTE_NOT_CONNECTED/);
  step('exit');
  assert.equal(r.s.expedition.siteId, 'B0');
  assert.equal(board().clues.length, 1);
  r.move('D1_ENTRY'); wolf();
  assert.equal(board().tiles.find(t => t.id === 'canal')?.kind, 'UNKNOWN');
  const suppliesBefore = r.s.inventory.wallet.researchRemnants;
  const award = step('barracks');
  assert.equal(r.s.inventory.wallet.researchRemnants, suppliesBefore + 1);
  assert.equal(applyNecromanceCommand(r.s, award).save, r.s);
  assert.equal(board().unlocked, true);
  r.s = decodeNecromanceSave(encodeNecromanceSave(r.s));
  step('chapel');
  assert.deepEqual(board().next, ['exit', 'deepest']);
  step('deepest');
  assert.equal(r.s.story!.encounters[r.s.combat!.encounterId].definitionId, 'NBO_ENCOUNTER_GUARDIAN');
  r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  if (unified) {
    assert.equal(board().cleared, true);
    assert.deepEqual(board().next, ['exit']);
    assert.deepEqual(getNecromanceOpeningProgress(r.s).investigations, []);
    assert.ok(projectNecromanceStory(r.s, 'HISTORY').entries.some(entry => entry.sceneId === 'NBO_TEXT_BANDIT'));
    r.s = decodeNecromanceSave(encodeNecromanceSave(r.s));
    step('exit');
  } else {
    const afterVictory = r.s;
    r.send({ kind: 'RETURN' });
    assert.equal(getNecromanceOpeningProgress(r.s).complete, false);
    r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_FLOW_VERSION });
    assert.equal(getNecromanceOpeningProgress(r.s).complete, true);
    assert.equal(Boolean(r.s.story!.results.NBO_BANDIT), false);
    assert.deepEqual(decodeNecromanceSave(r.s), r.s);
    r.s = afterVictory;
    for (const id of ['OBSERVE_REMAINS', 'LOOK_AROUND', 'CONFIRM_PASSAGE']) r.investigate(id);
    r.send({ kind: 'RETURN' });
    r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_CYCLE_VERSION });
  }
  assert.ok(r.s.story!.results.NBO_RETURN);
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_CYCLE_VERSION);
  assert.equal(board().unlocked, true);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
  if (unified) {
    assert.equal(getNecromanceOpeningRequest(r.s)?.status, 'AVAILABLE');
    r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: Rescue.id });
    assert.equal(r.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_CYCLE_VERSION);
    assert.equal(getNecromanceOpeningRequest(decodeNecromanceSave(r.s))?.status, 'ACCEPTED');
  }
  r.send({ kind: 'CAMPAIGN_ENTER' });
  assert.equal(r.s.campaign?.active, true);
});

test('opening uses a separate schema, one body, no initial undead, and a pure known-state reader', () => {
  const r = new Run(), before = encodeNecromanceSave(r.s), view = getNecromanceOpeningProgress(r.s);
  assert.equal(r.s.schemaVersion, '1.1.0'); assert.equal(view.location.depth, null); assert.equal(view.canBegin, true);
  assert.deepEqual(view.knownResults, []); assert.deepEqual(view.moves, []); assert.deepEqual(view.investigations, []);
  assert.deepEqual(Object.keys(r.s.knowledge!.factsByViewer[r.s.identity.protagonistId]), ['NB_FACT_BOUND_FRIEND']);
  assert.equal(r.s.identity.cohabitingSoulId in r.s.inventory.resourcesByOwner, false); assert.deepEqual(r.s.ownership.ownedIds, []);
  assert.equal(encodeNecromanceSave(r.s), before); assert.equal(view.narrativePackageAvailable, false); assert.equal(r.s.progression.formLearning, null);
  assert.throws(() => createNecromanceGame({ ...initial, purpose: 'AUDIT' }), /INVALID_PURPOSE/);
});

for (const version of [NECROMANCE_OPENING_FLOW_VERSION, NECROMANCE_OPENING_REQUEST_VERSION, NECROMANCE_OPENING_RESCUE_VERSION]) test(`the canal request is one-time and replayable under ${version}`, () => {
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, rulesetVersion: version });
  const accept = { kind: 'OPENING_ACCEPT_REQUEST', requestId: Rescue.id } as const;
  const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
  const board = () => getNecromanceOpeningBoard(r.s)!;
  const request = () => getNecromanceOpeningRequest(r.s);
  const finishNormalBattle = () => {
    const { definition, depth } = r.s.combat!;
    assert.deepEqual(definition, R.encounter(depth, definition.speciesId, definition.rank));
    r.finishBattle();
    assert.equal(r.s.combat?.outcome, 'VICTORY');
    const pending = r.s.ownership.opportunities.find(body => body.choice === null)!;
    r.send({ kind: 'ACQUIRE', opportunityId: pending.opportunityId, choice: 'PASS' });
  };
  const startSortie = () => {
    r.move('D1_ENTRY'); step('wolf'); finishNormalBattle();
    step('refuge'); r.send({ kind: 'RECOVER' });
  };
  const enterCanal = () => {
    step('canal');
    if (r.s.combat && r.s.combat.phase !== 'SETTLED') finishNormalBattle();
  };
  assert.equal(request(), undefined);
  rejectsUnchanged(r, accept, /OPENING_REQUEST_UNAVAILABLE/);
  startSortie();
  assert.equal(board().tiles.some(tile => tile.request), false);
  rejectsUnchanged(r, accept, /OPENING_REQUEST_REQUIRES_BASE/);
  r.send({ kind: 'TRAIN', lessonId: 'HERO' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  step('wagon'); step('cistern'); step('exit');
  assert.equal(request()?.status, 'AVAILABLE');
  assert.equal(board().tiles.some(tile => tile.request), false);
  const accepted = r.send(accept);
  assert.equal(applyNecromanceCommand(r.s, accepted).save, r.s);
  rejectsUnchanged(r, accept, /OPENING_REQUEST_UNAVAILABLE/);
  r.s = decodeNecromanceSave(encodeNecromanceSave(r.s));

  startSortie(); enterCanal();
  assert.equal(board().tiles.find(tile => tile.id === Rescue.tileId)?.kind, 'UNKNOWN');
  assert.ok(board().next.includes(Rescue.tileId));
  const atCanal = r.s;
  step('chapel'); step('exit');
  assert.equal(request()?.status, 'ACCEPTED');

  r.s = atCanal;
  step(Rescue.tileId);
  assert.equal(r.s.combat?.control?.objective, 'RESCUE');
  const combat = r.s.combat!;
  const evacuee = combat.participants.find(actor => actor.role === 'RESCUE')!;
  const enemy = combat.participants.find(actor => actor.role === 'ENEMY')!;
  assert.ok(evacuee);
  const normal = R.encounter(combat.depth, Rescue.encounter.speciesId, Rescue.encounter.rank);
  if (version === NECROMANCE_OPENING_RESCUE_VERSION) {
    assert.deepEqual(combat.definition, { ...normal, maxHp: Math.floor(normal.maxHp * 12 / 10), atk: Math.floor(normal.atk * 11 / 10) });
    assert.equal(r.s.inventory.resourcesByOwner[enemy.id].hp, combat.definition.maxHp);
    assert.equal(enemy.stats.atk, combat.definition.atk);
    const beforeHit = r.s.inventory.resourcesByOwner[evacuee.id].hp;
    r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
    r.send({ kind: 'ADVANCE' });
    assert.equal(r.s.combat!.control!.enemyIntent?.kind, 'HEAVY');
    assert.equal(r.s.combat!.control!.enemyIntent?.targetId, evacuee.id);
    assert.equal(r.s.inventory.resourcesByOwner[evacuee.id].hp, beforeHit);
  } else assert.deepEqual(combat.definition, normal);
  r.s = decodeNecromanceSave(encodeNecromanceSave(r.s));
  r.send({ kind: 'RETREAT' }); r.send({ kind: 'RETURN' });
  assert.equal(request()?.status, 'ACCEPTED');

  startSortie(); enterCanal(); step(Rescue.tileId);
  const clueCount = board().clues.length;
  r.finishBattle();
  assert.equal(r.s.combat?.outcome, 'VICTORY');
  assert.equal(request()?.status, 'COMPLETED');
  assert.equal(board().current, Rescue.tileId);
  assert.equal(board().clues.length, clueCount);
  assert.equal(r.s.ownership.opportunities.some(body => body.encounterId === r.s.combat?.encounterId), false);
  step('exit');
  assert.deepEqual(projectNecromanceResults(r.s).journeys.at(-1)?.completedRequests, [Rescue.title]);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
  startSortie();
  assert.equal(board().tiles.some(tile => tile.request), false);
  assert.equal(r.s.events.outbox.filter(event => event.kind === 'OPENING_REQUEST_COMPLETED').length, 1);
});
test('the barracks request upgrades a returned rescue save and resolves independently', () => {
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, rulesetVersion: NECROMANCE_OPENING_RESCUE_VERSION });
  const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
  const status = (id: string) => getNecromanceOpeningRequests(r.s).find(request => request.id === id)?.status;
  const acceptHunt = { kind: 'OPENING_ACCEPT_REQUEST', requestId: Hunt.id } as const;
  const upgrade = { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_HUNT_VERSION } as const;
  const finishCombat = () => {
    r.finishBattle();
    assert.equal(r.s.combat?.outcome, 'VICTORY');
    const pending = r.s.ownership.opportunities.find(body => body.choice === null);
    if (pending) r.send({ kind: 'ACQUIRE', opportunityId: pending.opportunityId, choice: 'PASS' });
  };
  const enterBarracks = () => {
    r.move('D1_ENTRY'); step('wolf'); finishCombat(); step('refuge'); r.send({ kind: 'RECOVER' });
    step('barracks');
    if (r.s.combat && r.s.combat.phase !== 'SETTLED') finishCombat();
  };

  enterBarracks();
  rejectsUnchanged(r, upgrade, /WORLD_UPGRADE_REQUIRES_B0/);
  rejectsUnchanged(r, acceptHunt, /OPENING_REQUEST_REQUIRES_BASE/);
  step('bridge'); step('exit');
  assert.equal(status(Rescue.id), 'AVAILABLE');
  assert.equal(status(Hunt.id), undefined);
  const old = encodeNecromanceSave(r.s);
  assert.equal(encodeNecromanceSave(decodeNecromanceSave(old)), old);
  r.send(upgrade);
  assert.equal(status(Hunt.id), 'AVAILABLE');
  assert.equal(status(Rescue.id), 'AVAILABLE');
  assert.equal(getNecromanceOpeningBoard(r.s)?.tiles.some(tile => tile.id === Hunt.tileId), false);
  const accepted = r.send(acceptHunt);
  assert.equal(applyNecromanceCommand(r.s, accepted).save, r.s);
  rejectsUnchanged(r, acceptHunt, /OPENING_REQUEST_UNAVAILABLE/);
  assert.equal(status(Rescue.id), 'AVAILABLE');
  r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: Rescue.id });

  enterBarracks();
  const normal = R.encounter(1, Hunt.encounter.speciesId, Hunt.encounter.rank);
  step(Hunt.tileId);
  assert.deepEqual(r.s.combat?.definition, { ...normal, maxHp: Math.floor(normal.maxHp * 14 / 10), atk: Math.floor(normal.atk * 115 / 100) });
  assert.equal(r.s.combat?.control?.objective, 'DEFEAT');
  assert.equal(r.s.combat?.participants.some(actor => actor.role === 'RESCUE'), false);
  const enemy = r.s.combat!.participants.find(actor => actor.role === 'ENEMY')!;
  r.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id });
  r.send({ kind: 'ADVANCE' });
  assert.equal(r.s.combat?.control?.enemyIntent?.targetId, r.s.identity.protagonistId);
  r.s = decodeNecromanceSave(encodeNecromanceSave(r.s));
  r.send({ kind: 'RETREAT' }); r.send({ kind: 'RETURN' });
  assert.equal(status(Hunt.id), 'ACCEPTED');
  assert.equal(status(Rescue.id), 'ACCEPTED');

  enterBarracks(); step(Hunt.tileId); finishCombat();
  assert.equal(status(Hunt.id), 'COMPLETED');
  assert.equal(status(Rescue.id), 'ACCEPTED');
  assert.equal(getNecromanceOpeningBoard(r.s)?.observation, Hunt.completionText);
  step('exit');
  assert.deepEqual(projectNecromanceResults(r.s).journeys.at(-1)?.completedRequests, [Hunt.title]);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
  assert.equal(getNecromanceOpeningBoard(r.s)?.tiles.some(tile => tile.id === Hunt.tileId), false);
  assert.equal(getNecromanceOpeningBoard(r.s)?.tiles.some(tile => tile.id === Rescue.tileId), true);
});

test('charted districts are remembered, caches replenish on a new sortie and field medicine is usable', () => {
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, rulesetVersion: NECROMANCE_OPENING_DISCOVERY_VERSION });
  const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
  const tile = (id: string) => getNecromanceOpeningBoard(r.s)?.tiles.find(tile => tile.id === id);
  const hp = () => r.s.inventory.resourcesByOwner[r.s.identity.protagonistId].hp;
  const medicine = () => projectNecromanceWorld(r.s).contact?.medicine;
  const finish = () => {
    r.finishBattle();
    assert.equal(r.s.combat?.outcome, 'VICTORY');
    const body = r.s.ownership.opportunities.find(opportunity => opportunity.choice === null)!;
    r.send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: 'PASS' });
  };
  const startSortie = () => {
    r.move('D1_ENTRY'); step('wolf'); finish(); step('refuge');
  };
  const pickUpRemnant = () => {
    const before = r.s.inventory.wallet.researchRemnants;
    const tick = r.s.world!.tick;
    const command = step('wagon');
    assert.equal(r.s.world!.tick, tick);
    assert.equal(r.s.inventory.wallet.researchRemnants, before + 1);
    assert.equal(applyNecromanceCommand(r.s, command).save, r.s);
  };

  startSortie();
  assert.equal(tile('wagon')?.kind, 'UNKNOWN');
  assert.equal(tile('exit')?.kind, 'UNKNOWN');
  pickUpRemnant();
  assert.equal(tile('wagon')?.kind, 'SUPPLIES');
  step('cistern'); assert.equal(tile('cistern')?.kind, 'QUIET');
  step('exit');
  r.s = decodeNecromanceSave(encodeNecromanceSave(r.s));

  startSortie();
  assert.equal(tile('wagon')?.kind, 'SUPPLIES');
  assert.equal(tile('wagon')?.explored, true);
  assert.equal(tile('exit')?.kind, 'EXIT');
  pickUpRemnant(); step('cistern'); step('exit');
  assert.equal(projectNecromanceResults(r.s).journeys.at(-1)?.remnantsGained, 1);

  startSortie(); step('canal');
  const beforeChapel = hp();
  step('chapel');
  assert.ok(hp() > beforeChapel);
  assert.equal(tile('chapel')?.kind, 'RECOVERY');
  assert.equal(getNecromanceOpeningBoard(r.s)?.restoredHp, hp() - beforeChapel);
  step('exit');

  startSortie(); r.send({ kind: 'RECOVER' }); step('barracks'); finish();
  assert.equal(medicine(), 0);
  step('bridge');
  assert.equal(medicine(), 1);
  assert.equal(r.s.world?.contact?.purchased, 0);
  const beforeTreatment = hp();
  r.send({ kind: 'WORLD_USE_MEDICINE' });
  assert.equal(medicine(), 0);
  assert.ok(hp() > beforeTreatment);
  step('exit');
  const summary = projectNecromanceResults(r.s).journeys.at(-1);
  assert.equal(summary?.medicineFound, 1);
  assert.equal(summary?.medicineUsed, 1);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});

test('route gates and exact operations reject teleportation, unqualified encounters and forged story fields', () => {
  const r = new Run(); rejectsUnchanged(r, { kind: 'OPENING_MOVE', destinationId: 'D1_GATE' }, /ROUTE_NOT_CONNECTED/);
  rejectsUnchanged(r, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' }, /STORY_PREREQUISITE_REQUIRED/);
  rejectsUnchanged(r, { kind: 'ENCOUNTER', speciesId: 'NRS_SHELL', rank: 'ELITE' }, /OPENING_ROUTE_OPERATION_REQUIRED/);
  rejectsUnchanged(r, { kind: 'DEPART' }, /OPENING_ROUTE_OPERATION_REQUIRED/);
  rejectsUnchanged(r, { kind: 'OPENING_BEGIN', ownerId: 'CPU' } as any, /INVALID_SHAPE/);
  r.begin(); rejectsUnchanged(r, { kind: 'OPENING_MOVE', destinationId: 'D1_SAFE' }, /STORY_PREREQUISITE_REQUIRED/);
  rejectsUnchanged(r, { kind: 'OPENING_INVESTIGATE', investigationId: 'OBSERVE_REMAINS' }, /WRONG_STORY_LOCATION/);
  const olderRoute = new Run();
  olderRoute.street(); olderRoute.move('D1_SIDE_WISP');
  rejectsUnchanged(olderRoute, { kind: 'OPENING_ENCOUNTER', definitionId: Rescue.encounter.id }, /OPENING_REQUEST_UNAVAILABLE/);
});
test('each first-body choice has one result and reaches the preparation point without requiring an individual', () => {
  for (const choice of ['ACQUIRE', 'MATERIAL', 'PASS'] as const) {
    const r = new Run(), c = r.first(choice), hero = r.s.identity.protagonistId, hp = r.s.inventory.resourcesByOwner[hero].hp;
    const before = encodeNecromanceSave(r.s), repeated = applyNecromanceCommand(r.s, c); assert.equal(repeated.save, r.s); assert.equal(encodeNecromanceSave(repeated.save), before);
    assert.equal(r.s.ownership.ownedIds.length, choice === 'ACQUIRE' ? 1 : 0); assert.equal(r.s.inventory.wallet.researchRemnants, choice === 'MATERIAL' ? 1 : 0);
    assert.equal(Object.values(r.s.progression.rewards).length, 1); assert.equal(r.s.progression.hero.level, 2);
    assert.equal(r.s.story!.results.NBO_DECIDE.causeCommandId, c.commandId);
    r.move('D1_SAFE'); assert.equal(r.s.expedition.location, 'SAFE'); assert.equal(r.s.inventory.resourcesByOwner[hero].hp, hp);
    assert.equal(r.s.progression.highestSafeDepth, 1); assert.ok(r.s.story!.results.NBO_PREPARE);
    assert.deepEqual(decodeNecromanceSave(r.s), r.s);
  }
});
test('binding succeeds or fails once, preserving the reward, story route and combat seed', () => {
  for (const [seed, wonBinding] of [[42, true], [1, false]] as const) {
    const r = new Run();
    r.s = createNecromanceGame({ ...initial, seed, rulesetVersion: NECROMANCE_OPENING_CYCLE_VERSION });
    r.begin(); r.fight('NBO_ENCOUNTER_FIRST');
    const before = r.s, opportunityId = before.story!.firstOpportunityId!;
    assert.equal(getNecromanceOpeningProgress(before).pendingAcquisitions[0].bindingChanceBps, 8000);
    assert.equal(before.ownership.opportunities[0].bindingAttempt, undefined);
    const command = r.send({ kind: 'ACQUIRE', opportunityId, choice: 'ACQUIRE' });
    const body = r.s.ownership.opportunities[0];
    assert.equal(body.bindingAttempt!.success, wonBinding);
    assert.deepEqual(body.bindingAttempt, R.bodyBinding(seed, 1));
    assert.equal(r.s.ownership.ownedIds.length, wonBinding ? 1 : 0);
    assert.deepEqual(r.s.inventory.wallet, before.inventory.wallet);
    assert.deepEqual(r.s.progression.rewards, before.progression.rewards);
    assert.deepEqual(r.s.identity.prngStates, before.identity.prngStates);
    assert.equal(projectNecromanceResults(r.s).lastBattle?.body?.bindingAttempt?.success, wonBinding);
    assert.ok(r.s.story!.results.NBO_DECIDE);
    assert.equal(projectNecromanceStory(r.s, 'HISTORY').entries.some(entry => entry.sceneId === 'NBO_TEXT_ACQUIRED'), wonBinding);
    r.s = decodeNecromanceSave(encodeNecromanceSave(r.s));
    assert.equal(applyNecromanceCommand(r.s, command).save, r.s);
    rejectsUnchanged(r, { kind: 'ACQUIRE', opportunityId, choice: 'MATERIAL' }, /OPPORTUNITY_CONSUMED/);
    const forged = structuredClone(r.s);
    forged.ownership.opportunities[0].bindingAttempt!.success = !wonBinding;
    assert.throws(() => decodeNecromanceSave(forged), /SAVE_REPLAY_MISMATCH/);
    r.move('D1_SAFE');
    assert.ok(r.s.story!.results.NBO_PREPARE);
  }
});
test('only a depleted arrival at B0 recovers automatically and old records keep their original result', () => {
  for (const version of [NECROMANCE_SUPPLY_CONTACT_VERSION, NECROMANCE_OPENING_CYCLE_VERSION]) {
    const r = new Run();
    r.s = createNecromanceGame({ ...initial, seed: 1, rulesetVersion: version });
    r.first('ACQUIRE');
    assert.equal(r.s.ownership.ownedIds.length, version === NECROMANCE_SUPPLY_CONTACT_VERSION ? 1 : 0);
    const hero = r.s.identity.protagonistId;
    const before = r.s, maximum = actorStats(before, hero), tuning = NecromanceWorldRules.snapshot();
    const c = r.send({ kind: 'RETURN' });
    const recovered = r.s.events.outbox.filter(event => event.kind === 'BASE_RECOVERED');
    if (version === NECROMANCE_OPENING_CYCLE_VERSION) {
      assert.equal(recovered.length, 1);
      assert.deepEqual(r.s.inventory.resourcesByOwner[hero], { hp: maximum.maxHp, sp: maximum.maxSp });
      assert.equal(r.s.world!.tick, before.world!.tick + tuning.movementTicks + tuning.preparationTicks);
      assert.ok(projectNecromanceResults(r.s).journeys.at(-1)?.baseRecovery?.length);
      const atBase = r.s;
      r.move('D1_ENTRY');
      const recovery = r.s.events.outbox.find(event => event.kind === 'BASE_RECOVERED')!;
      const restored = recovery.payload.restored as { ownerId: string; after: unknown }[];
      assert.equal(restored.find(row => row.ownerId === hero)!.after, r.s.inventory.resourcesByOwner[hero]);
      assert.notEqual(recovery, recovered[0]);
      assert.notEqual(r.s.inventory.resourcesByOwner[hero], atBase.inventory.resourcesByOwner[hero]);
      r.move('B0');
      assert.equal(r.s.events.outbox.filter(event => event.kind === 'BASE_RECOVERED').length, 1);
    } else {
      assert.equal(recovered.length, 0);
      assert.deepEqual(r.s.inventory.resourcesByOwner, before.inventory.resourcesByOwner);
      assert.equal(r.s.world!.tick, before.world!.tick + tuning.movementTicks);
    }
    r.s = decodeNecromanceSave(r.s);
    assert.equal(applyNecromanceCommand(r.s, c).save, r.s);
  }
});
test('a full roster keeps the pending body and never rolls when taking the material', () => {
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, rulesetVersion: NECROMANCE_OPENING_CYCLE_VERSION });
  r.street('ACQUIRE');
  for (let i = 0; i < 24; i++) {
    r.move('D1_SAFE'); r.send({ kind: 'RECOVER' }); r.move('D1_ENTRY');
    r.fight('NBO_ENCOUNTER_WOLF_REVISIT');
    assert.equal(r.s.combat!.outcome, 'VICTORY');
    const body = r.s.ownership.opportunities.at(-1)!;
    if (r.s.ownership.ownedIds.length === 12) {
      const [pending] = getNecromanceOpeningProgress(r.s).pendingAcquisitions;
      assert.deepEqual(pending.choices, ['MATERIAL', 'PASS']);
      assert.equal(pending.bindingChanceBps, undefined);
      rejectsUnchanged(r, { kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: 'ACQUIRE' }, /OWNERSHIP_FULL/);
      r.send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: 'MATERIAL' });
      assert.equal(r.s.ownership.opportunities.at(-1)?.bindingAttempt, undefined);
      assert.equal(r.s.inventory.wallet.researchRemnants, 1);
      assert.deepEqual(decodeNecromanceSave(r.s), r.s);
      return;
    }
    r.send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: 'ACQUIRE' });
  }
  assert.fail('Expected twelve owned bodies and a new unprocessed opportunity');
});
test('the opening base upgrade archives the old save and keeps already resolved acquisitions', async () => {
  const r = new Run(), adapter = new MemoryNecromanceAdapter();
  r.s = createNecromanceGame({ ...initial, seed: 1, rulesetVersion: NECROMANCE_SUPPLY_CONTACT_VERSION });
  r.first('ACQUIRE'); r.send({ kind: 'RETURN' });
  const original = encodeNecromanceSave(r.s);
  const store = new NecromanceSaveStore(adapter);
  await store.import(original);
  await store.dispatch(r.command({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_CYCLE_VERSION }));
  const upgraded = store.snapshot();
  assert.deepEqual(upgraded.ownership, r.s.ownership);
  assert.deepEqual(upgraded.inventory, r.s.inventory);
  assert.deepEqual(upgraded.world, r.s.world);
  assert.ok((await adapter.read()).archives.some(entry => entry.raw === original));
  assert.deepEqual(decodeNecromanceSave(upgraded), upgraded);
});
test('pending body decisions and active CTB prevent movement, while acknowledgement cannot commit a result', () => {
  const r = new Run(); r.begin(); r.send({ kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_FIRST' });
  rejectsUnchanged(r, { kind: 'RETURN' }, /COMBAT_ACTIVE/); rejectsUnchanged(r, { kind: 'OPENING_MOVE', destinationId: 'B0' }, /COMBAT_ACTIVE/);
  rejectsUnchanged(r, { kind: 'OPENING_ACKNOWLEDGE', resultId: 'FAKE_RESULT' }, /UNKNOWN_VISIBLE_RESULT/);
  r.send({ kind: 'RETREAT' }); r.fight('NBO_ENCOUNTER_FIRST');
  rejectsUnchanged(r, { kind: 'RETURN' }, /ACQUISITION_CHOICE_REQUIRED/);
  assert.equal(r.s.story!.results.NBO_DECIDE, undefined);
});
test('the guardian grants normal growth once but no body, material, remnant knowledge or first contact', () => {
  const r = new Run(); r.guardian(); const encounterId = r.s.combat!.encounterId;
  assert.equal(r.s.ownership.opportunities.some(o => o.encounterId === encounterId), false);
  assert.equal(Object.values(r.s.progression.rewards).length, 2); assert.equal(r.s.inventory.wallet.researchRemnants, 0);
  assert.ok(r.s.story!.results.NBO_GUARDIAN); assert.equal(r.s.story!.results.NBO_REMNANT, undefined);
  assert.equal(r.s.story!.results.NBO_BANDIT, undefined); assert.equal('NB_FACT_REMNANT' in r.s.knowledge!.factsByViewer[r.s.identity.protagonistId], false);
  rejectsUnchanged(r, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_GUARDIAN' }, /STORY_ENCOUNTER_COMPLETE/);
  rejectsUnchanged(r, { kind: 'ACQUIRE', opportunityId: r.s.story!.encounters[encounterId].opportunityId ?? 'MISSING', choice: 'MATERIAL' }, /OPPORTUNITY_CONSUMED/);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});
test('observation, contact, passage and return require distinct personal actions and survive checkpoint replay', () => {
  const r = new Run(); r.guardian(); const before = structuredClone(r.s.inventory), growth = structuredClone(r.s.progression);
  rejectsUnchanged(r, { kind: 'OPENING_INVESTIGATE', investigationId: 'LOOK_AROUND' }, /STORY_PREREQUISITE_REQUIRED/);
  rejectsUnchanged(r, { kind: 'OPENING_INVESTIGATE', investigationId: 'CONFIRM_PASSAGE' }, /STORY_PREREQUISITE_REQUIRED/);
  assert.deepEqual(getNecromanceOpeningProgress(r.s).investigations.map(x => x.id), ['OBSERVE_REMAINS']);
  const observe = r.investigate('OBSERVE_REMAINS'); r.s = decodeNecromanceSave(encodeNecromanceSave(r.s));
  assert.equal(r.s.story!.results.NBO_BANDIT, undefined);
  const resultId = r.s.story!.results.NBO_REMNANT.resultId;
  r.send({ kind: 'OPENING_ACKNOWLEDGE', resultId }); r.send({ kind: 'OPENING_ACKNOWLEDGE', resultId });
  assert.deepEqual(r.s.presentation!.acknowledgedResultIds, [resultId]);
  const contact = r.investigate('LOOK_AROUND'); assert.notEqual(contact.commandId, observe.commandId);
  r.investigate('CONFIRM_PASSAGE'); assert.equal(getNecromanceOpeningProgress(r.s).complete, false);
  r.send({ kind: 'RETURN' }); assert.equal(getNecromanceOpeningProgress(r.s).complete, true);
  assert.equal(r.s.expedition.siteId, 'B0'); assert.deepEqual(r.s.inventory, before); assert.deepEqual(r.s.progression, growth);
  assert.equal('chapterComplete' in r.s.story!, false); assert.equal(r.s.expedition.depth, 1);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});
test('early return and retry retain knowledge and resources without inventing a completed loop or a safe-depth reward', () => {
  const r = new Run(); r.begin(); const resources = structuredClone(r.s.inventory);
  r.send({ kind: 'RETURN' }); assert.equal(getNecromanceOpeningProgress(r.s).complete, false); assert.equal(r.s.story!.results.NBO_RETURN, undefined);
  assert.equal(r.s.progression.highestSafeDepth, 0); assert.deepEqual(r.s.inventory, resources); assert.ok(r.s.story!.results.NBO_EDGE);
  r.move('D1_ENTRY'); r.fight('NBO_ENCOUNTER_FIRST', true); assert.equal(r.s.combat!.outcome, 'DEFEAT');
  assert.equal(r.s.expedition.siteId, 'B0'); assert.equal(r.s.story!.results.NBO_FIRST, undefined); assert.equal(r.s.story!.firstOpportunityId, null);
  assert.equal(r.s.inventory.resourcesByOwner[r.s.identity.protagonistId].hp, 0);
  rejectsUnchanged(r, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' }, /RECOVERY_REQUIRED/);
  r.send({ kind: 'RECOVER' }); r.move('D1_ENTRY'); r.fight('NBO_ENCOUNTER_FIRST'); assert.equal(r.s.combat!.outcome, 'VICTORY');
  assert.equal(Object.values(r.s.story!.encounters).filter(e => e.outcome === 'DEFEAT').length, 1);
});
test('repeat exploration yields distinct same-species individuals and reserve growth, without repeating the first story result', () => {
  const r = new Run(); r.street('ACQUIRE'); const first = r.s.ownership.ownedIds[0], firstResult = structuredClone(r.s.story!.results.NBO_FIRST);
  r.move('D1_SAFE'); r.send({ kind: 'RECOVER' }); r.move('D1_ENTRY'); r.fight('NBO_ENCOUNTER_WOLF_REVISIT');
  const reward = Object.values(r.s.progression.rewards).at(-1)!; assert.deepEqual(reward.preAcquisitionOwnedIds, [first]); assert.equal(reward.grants.length, 3);
  r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'ACQUIRE' });
  const ids = r.s.ownership.ownedIds; assert.equal(ids.length, 2); assert.notEqual(ids[0], ids[1]); assert.notEqual(r.s.actors.undeadById[ids[0]].coreId, r.s.actors.undeadById[ids[1]].coreId);
  assert.deepEqual(r.s.story!.results.NBO_FIRST, firstResult); r.move('D1_SAFE');
  r.send({ kind: 'PREPARE', deployedIds: [ids[1]], core: 'WARD' }); assert.deepEqual(decodeNecromanceSave(r.s).ownership.deployedIds, [ids[1]]);
});
test('codec refuses changed ownership, observations, sites, history, fields and schema even after a caller recomputes JSON', () => {
  const r = new Run(); r.guardian(); r.investigate('OBSERVE_REMAINS');
  const mutations = [
    (s: NecromanceSave) => { s.story!.results.NBO_REMNANT.ownerId = 'CPU'; },
    (s: NecromanceSave) => { s.knowledge!.factsByViewer[s.identity.protagonistId].NB_FACT_REMNANT.sourceResultId = 'FAKE'; },
    (s: NecromanceSave) => { s.expedition.siteId = 'B0'; },
    (s: NecromanceSave) => { s.receipts.commands.pop(); },
    (s: NecromanceSave) => { s.presentation!.acknowledgedResultIds.push('HIDDEN'); },
    (s: NecromanceSave) => { (s.story as any).soulLifetime = 0; },
    (s: NecromanceSave) => { s.schemaVersion = '1.0.0'; },
  ];
  for (const mutate of mutations) { const changed = structuredClone(r.s); mutate(changed); assert.throws(() => decodeNecromanceSave(canonicalJson(changed))); }
});
test('new opening version does not implicitly upgrade old executions or accept the unbaked design as a save', () => {
  for (const rulesetVersion of ['NB-ACQUISITION-1.0.0', 'NB-CTB-1.0.0', 'NB-FORM-1.0.0', 'NB-AUDIT-1.0.0']) {
    const s = createNecromanceGame({ ...initial, rulesetVersion }), r = new Run(); r.s = s;
    assert.equal(s.schemaVersion, '1.0.0'); assert.equal(s.story, undefined);
    rejectsUnchanged(r, { kind: 'OPENING_BEGIN' }, /CAPABILITY_UNAVAILABLE/);
    rejectsUnchanged(r, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_VERSION }, /UNSUPPORTED_UPGRADE/);
    assert.deepEqual(decodeNecromanceSave(s), s);
  }
  assert.throws(() => decodeNecromanceSave(JSON.parse(readFileSync(new URL('../../../../docs/specs/necromance_opening_story_design.json', import.meta.url), 'utf8'))));
});
test('opening store publishes knowledge only after durable CAS and retains old originals during restoration', async () => {
  const adapter = new MemoryNecromanceAdapter(); let observed = 0;
  const store = new NecromanceSaveStore(adapter, () => { observed++; }); await store.start(initial);
  const r = new Run(), begin = r.send({ kind: 'OPENING_BEGIN' }); await store.dispatch(begin);
  const loaded = new NecromanceSaveStore(adapter); await loaded.load(); assert.deepEqual(loaded.snapshot(), r.s); assert.equal(observed, 2);
  const raw = store.exportOriginal(); await store.restoreBackup(0); assert.equal(adapter.backend.record.archives.at(-1)!.raw, raw);
  assert.equal(store.snapshot().story!.results.NBO_BEGIN, undefined);
});
test('opening save failures and concurrent owners never publish uncommitted story results', async () => {
  const adapter = new MemoryNecromanceAdapter(), a = new NecromanceSaveStore(adapter), b = new NecromanceSaveStore(adapter); await a.start(initial); await b.load();
  const c = new Run().command({ kind: 'OPENING_BEGIN' }); await a.dispatch(c);
  await assert.rejects(b.dispatch({ ...c, commandId: 'OTHER_INPUT' }), /STORAGE_CONFLICT/); assert.equal(b.snapshot().story!.results.NBO_BEGIN, undefined);
  let observed = 0; const failing = new NecromanceSaveStore({ read: () => adapter.read(), compareAndSwap: async () => { throw new Error('QUOTA'); } }, () => observed++); await failing.load();
  const state = failing.snapshot(), operation: Operation = { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' };
  await assert.rejects(failing.dispatch({ ...c, operation, actionSeq: 2, commandId: 'NEXT_INPUT', expectedRevision: state.revision }), /QUOTA/);
  assert.deepEqual(failing.snapshot(), state); assert.equal(observed, 0); await assert.rejects(failing.dispatch(c), /STORE_STOPPED/);
});
test('reading known progress never exposes a future contact name, count or result or changes gameplay', () => {
  const r = new Run(); r.guardian(); r.investigate('OBSERVE_REMAINS'); const before = encodeNecromanceSave(r.s);
  for (let i = 0; i < 3; i++) {
    const view = getNecromanceOpeningProgress(r.s);
    assert.deepEqual(view.investigations, [{ id: 'LOOK_AROUND', label: '周囲を見渡す' }]);
    assert.doesNotMatch(JSON.stringify(view), /BANDIT|首領|盗賊/);
  }
  assert.equal(encodeNecromanceSave(r.s), before);
  r.investigate('LOOK_AROUND'); assert.ok(getNecromanceOpeningProgress(r.s).knownResults.some(r => r.eventId === 'NBO_BANDIT'));
});
test('naturally dispersed individual cannot reenter the same expedition and reconstructs with the same core at a safe point', () => {
  const r = new Run(); r.street('ACQUIRE'); r.move('D1_SAFE'); const id = r.s.ownership.ownedIds[0], coreId = r.s.actors.undeadById[id].coreId;
  r.send({ kind: 'PREPARE', deployedIds: [id], core: 'DOMINION' }); r.send({ kind: 'RECOVER' });
  r.move('D1_STREET'); r.move('D1_GATE'); r.send({ kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_GUARDIAN' });
  const expeditionId = r.s.expedition.id; let iterations = 0;
  while (!r.s.actors.undeadById[id].dispersedExpeditionId && r.s.combat!.phase !== 'SETTLED') {
    assert.ok(++iterations < 100); r.send(r.s.combat!.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : { kind: 'ACT', abilityId: 'NRA_HERO_DEFEND', targetId: r.s.identity.protagonistId });
  }
  assert.equal(r.s.actors.undeadById[id].dispersedExpeditionId, expeditionId);
  rejectsUnchanged(r, { kind: 'RECONSTRUCT', individualId: id }, /SAFE_POINT_REQUIRED/);
  while (r.s.combat!.phase === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
  r.send({ kind: 'RETREAT' }); r.move('D1_STREET'); r.move('D1_SAFE');
  assert.equal(r.s.inventory.resourcesByOwner[id].hp, 0); r.send({ kind: 'RECONSTRUCT', individualId: id });
  assert.equal(r.s.actors.undeadById[id].coreId, coreId); assert.equal(r.s.actors.undeadById[id].dispersedExpeditionId, null);
  r.move('D1_STREET'); assert.notEqual(r.s.expedition.id, expeditionId);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});

test('old sluice area opens after collapsed road return, persists discovered tiles, connects supplies/battle/boss and replays', () => {
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, worldId: 'OLD_SLUICE_NEW', rulesetVersion: NECROMANCE_OPENING_SLUICE_VERSION });
  assert.equal(getNecromanceOldSluiceStatus(r.s).available, false);
  rejectsUnchanged(r, { kind: 'OPENING_ENTER_AREA', areaId: Sluice.id }, /OPENING_AREA_UNAVAILABLE|STORY_PREREQUISITE_REQUIRED/);

  // Clear collapsed road via two clues + guardian + return
  const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
  const clearBody = (choice: 'ACQUIRE' | 'MATERIAL' | 'PASS') => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
  };
  r.move('D1_ENTRY'); step('wolf'); r.finishBattle(); clearBody('ACQUIRE');
  step('refuge'); r.send({ kind: 'TRAIN', lessonId: 'HERO' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  if (r.s.ownership.ownedIds.length) r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
  r.send({ kind: 'RECOVER' });
  step('barracks'); r.finishBattle(); clearBody('MATERIAL');
  step('bridge'); step('exit');
  r.move('D1_ENTRY'); step('wolf'); r.finishBattle(); clearBody('MATERIAL');
  step('refuge'); r.send({ kind: 'RECOVER' });
  step('wagon'); step('cistern'); step('deepest'); r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  step('exit');

  // Old sluice is now available at B0
  assert.equal(getNecromanceOldSluiceStatus(r.s).available, true);
  assert.equal(getNecromanceOldSluiceStatus(r.s).visited, false);
  assert.equal(getNecromanceOldSluiceStatus(r.s).cleared, false);

  // Sortie 1: enter old sluice, harvest remnants at warehouse and return
  for (const id of r.s.ownership.deployedIds) {
    if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
  }
  const remnantsBefore = r.s.inventory.wallet.researchRemnants;
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
  const entryBoard = getNecromanceOpeningBoard(r.s)!;
  assert.equal(entryBoard.areaId, 'OLD_SLUICE');
  assert.equal(entryBoard.current, 'sluice_entry');
  assert.deepEqual(entryBoard.next, ['sluice_warehouse', 'sluice_patrol']);
  assert.equal(entryBoard.tiles.find(t => t.id === 'sluice_warehouse')?.kind, 'UNKNOWN');
  assert.equal(entryBoard.tiles.find(t => t.id === 'sluice_patrol')?.kind, 'UNKNOWN');
  assert.equal(entryBoard.tiles.find(t => t.id === 'sluice_boss')?.kind, 'UNKNOWN');

  step('sluice_warehouse');
  assert.equal(r.s.inventory.wallet.researchRemnants, remnantsBefore + 1);
  assert.equal(getNecromanceOpeningBoard(r.s)?.pickup?.item, 'REMNANT');
  step('sluice_exit');
  assert.equal(r.s.expedition.siteId, 'B0');
  assert.equal(getNecromanceOldSluiceStatus(r.s).visited, true);
  assert.equal(getNecromanceOldSluiceStatus(r.s).cleared, false);

  // Sortie 2: discovered tiles remain known; fight wisp -> pick up medicine -> defeat boss -> return
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
  const revisitBoard = getNecromanceOpeningBoard(r.s)!;
  assert.equal(revisitBoard.sortie, 2);
  assert.equal(revisitBoard.tiles.find(t => t.id === 'sluice_warehouse')?.kind, 'SUPPLIES');
  assert.equal(revisitBoard.tiles.find(t => t.id === 'sluice_warehouse')?.pickupItem, 'REMNANT');
  assert.equal(revisitBoard.tiles.find(t => t.id === 'sluice_exit')?.kind, 'EXIT');
  assert.equal(revisitBoard.tiles.find(t => t.id === 'sluice_patrol')?.kind, 'UNKNOWN');

  step('sluice_patrol');
  assert.deepEqual(
    { maxHp: r.s.combat!.definition.maxHp, atk: r.s.combat!.definition.atk },
    { maxHp: R.encounter(1, 'NRS_WISP', 'NORMAL', Sluice.encounters.NBO_ENCOUNTER_SLUICE_WISP.combat).maxHp,
      atk: R.encounter(1, 'NRS_WISP', 'NORMAL', Sluice.encounters.NBO_ENCOUNTER_SLUICE_WISP.combat).atk },
  );
  r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  clearBody('MATERIAL');

  const medBefore = projectNecromanceWorld(r.s).contact!.medicine;
  step('sluice_cabinet');
  assert.equal(projectNecromanceWorld(r.s).contact!.medicine, medBefore + 1);
  if (projectNecromanceWorld(r.s).contact!.treatment > 0) r.send({ kind: 'WORLD_USE_MEDICINE' });

  step('sluice_boss');
  assert.deepEqual(
    { maxHp: r.s.combat!.definition.maxHp, atk: r.s.combat!.definition.atk },
    { maxHp: R.encounter(1, 'NRS_WISP', 'ELITE', LegacySluice.encounters.NBO_ENCOUNTER_SLUICE_BOSS.combat).maxHp,
      atk: R.encounter(1, 'NRS_WISP', 'ELITE', LegacySluice.encounters.NBO_ENCOUNTER_SLUICE_BOSS.combat).atk },
  );
  r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  assert.equal(getNecromanceOldSluiceStatus(r.s).cleared, true);
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.next, ['sluice_exit']);
  step('sluice_exit');
  assert.equal(r.s.expedition.siteId, 'B0');
  assert.equal(getNecromanceOldSluiceStatus(r.s).cleared, true);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});

test('already cleared collapsed road save from 1.7.0 can enter old sluice while preserving requests and campaign', () => {
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, worldId: 'OLD_SLUICE_LEGACY', rulesetVersion: NECROMANCE_OPENING_DISCOVERY_VERSION });
  const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
  const clearBody = (choice: 'ACQUIRE' | 'MATERIAL' | 'PASS') => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
  };
  r.move('D1_ENTRY'); step('wolf'); r.finishBattle(); clearBody('ACQUIRE');
  step('refuge'); r.send({ kind: 'TRAIN', lessonId: 'HERO' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  if (r.s.ownership.ownedIds.length) r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
  r.send({ kind: 'RECOVER' });
  step('barracks'); r.finishBattle(); clearBody('MATERIAL');
  step('bridge'); step('exit');
  r.move('D1_ENTRY'); step('wolf'); r.finishBattle(); clearBody('MATERIAL');
  step('refuge'); r.send({ kind: 'RECOVER' });
  step('wagon'); step('cistern'); step('deepest'); r.finishBattle();
  step('exit');

  // Legacy cleared save is already upgraded to campaign cycle version with requests available (Q1 shown as LOCKED until V2 entry)
  assert.ok(r.s.campaign);
  assert.equal(getNecromanceOpeningRequests(r.s).filter(req => req.status === 'AVAILABLE').length, 2);
  assert.equal(getNecromanceOpeningRequests(r.s).find(req => req.id === necromanceRoadSidepathRules.id)?.status, 'LOCKED');
  assert.equal(getNecromanceOldSluiceStatus(r.s).available, true);

  for (const id of r.s.ownership.deployedIds) {
    if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
  }
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
  assert.equal(getNecromanceOpeningBoard(r.s)?.areaId, 'OLD_SLUICE');
  step('sluice_warehouse');
  step('sluice_exit');
  assert.equal(r.s.expedition.siteId, 'B0');

  // Requests and campaign entry remain intact
  assert.equal(getNecromanceOpeningRequests(r.s).filter(req => req.status === 'AVAILABLE').length, 2);
  assert.equal(getNecromanceOpeningRequests(r.s).find(req => req.id === necromanceRoadSidepathRules.id)?.status, 'LOCKED');
  r.send({ kind: 'CAMPAIGN_ENTER' });
  assert.equal(r.s.campaign?.active, true);
  r.send({ kind: 'CAMPAIGN_RETURN' });
  assert.equal(r.s.expedition.siteId, 'B0');
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});

test('older opening saves without supply contact do not open old sluice until upgraded to a medicine-capable version', () => {
  const r = new Run();
  r.guardian();
  r.investigate('OBSERVE_REMAINS');
  r.investigate('LOOK_AROUND');
  r.investigate('CONFIRM_PASSAGE');
  r.send({ kind: 'RETURN' });
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_OPENING_VERSION);
  assert.ok(r.s.story?.results.NBO_RETURN);
  assert.equal(getNecromanceOldSluiceStatus(r.s).available, false);
  rejectsUnchanged(r, { kind: 'OPENING_ENTER_AREA', areaId: Sluice.id }, /OPENING_AREA_UNAVAILABLE/);
  r.move('D1_ENTRY');
  r.move('D1_SAFE');
  r.move('D1_STREET');
  r.move('D1_SIDE_WISP');
  rejectsUnchanged(r, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_SLUICE_WISP' }, /OPENING_AREA_UNAVAILABLE/);
  rejectsUnchanged(r, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_SLUICE_SHELL' }, /OPENING_AREA_UNAVAILABLE/);
  rejectsUnchanged(r, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_SLUICE_BOSS' }, /OPENING_AREA_UNAVAILABLE/);
  assert.equal(getNecromanceOldSluiceStatus(r.s).cleared, false);
});

function clearCollapsedRoad(r: Run) {
  const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
  const clearBody = (choice: 'ACQUIRE' | 'MATERIAL' | 'PASS') => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
  };
  r.move('D1_ENTRY'); step('wolf'); r.finishBattle(); clearBody('ACQUIRE');
  step('refuge'); r.send({ kind: 'TRAIN', lessonId: 'HERO' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  if (r.s.ownership.ownedIds.length) r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
  r.send({ kind: 'RECOVER' });
  step('barracks'); r.finishBattle(); clearBody('MATERIAL');
  step('bridge'); step('exit');
  r.move('D1_ENTRY'); step('wolf'); r.finishBattle(); clearBody('MATERIAL');
  step('refuge'); r.send({ kind: 'RECOVER' });
  step('wagon'); step('cistern'); step('deepest'); r.finishBattle();
  step('exit');
  for (const id of r.s.ownership.deployedIds) {
    if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
  }
}

test('old sluice v2 in 1.9.0 supports 14-tile branching, recovery, Lv.1 shell / Lv.2 wisp / boss, and full deterministic replay', () => {
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, worldId: 'OLD_SLUICE_V2_NEW', rulesetVersion: NECROMANCE_OPENING_AREA_BOARD_VERSION });
  clearCollapsedRoad(r);

  assert.equal(getNecromanceOldSluiceStatus(r.s).available, true);
  assert.equal(getNecromanceOldSluiceStatus(r.s).boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION);
  assert.equal(getNecromanceOldSluiceStatus(r.s).totalCount, 14);
  rejectsUnchanged(r, { kind: 'OPENING_ENTER_AREA', areaId: Sluice.id, boardVersion: 'NB-AREA-BOARD-99.0.0' }, /UNSUPPORTED_AREA_BOARD_VERSION/);

  // Sortie 1: safe west material collection route (4 exploration tiles -> exit)
  const remnantsBefore = r.s.inventory.wallet.researchRemnants;
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
  const entryBoard = getNecromanceOpeningBoard(r.s)!;
  assert.equal(entryBoard.areaId, 'OLD_SLUICE');
  assert.equal(entryBoard.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION);
  assert.equal(entryBoard.tiles.length, 14);
  assert.deepEqual(entryBoard.next, ['sluice_approach_west', 'sluice_approach_east']);

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_approach_west' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_warehouse' });
  assert.equal(r.s.inventory.wallet.researchRemnants, remnantsBefore + 1);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_ditch' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_valve_room' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });
  assert.equal(r.s.expedition.siteId, 'B0');
  assert.equal(getNecromanceOldSluiceStatus(r.s).exploredCount, 6);

  // Sortie 2: revisit preserves known tiles; Lv.1 shell battle -> recovery -> medicine -> sluicegate -> boss -> exit
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
  const revisitBoard = getNecromanceOpeningBoard(r.s)!;
  assert.equal(revisitBoard.tiles.find(t => t.id === 'sluice_warehouse')?.kind, 'SUPPLIES');
  assert.equal(revisitBoard.tiles.find(t => t.id === 'sluice_approach_east')?.kind, 'UNKNOWN');

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_approach_east' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_shell_nest' });
  assert.deepEqual(
    { maxHp: r.s.combat!.definition.maxHp, atk: r.s.combat!.definition.atk },
    { maxHp: R.encounter(1, 'NRS_SHELL', 'NORMAL', SluiceV2.encounters.NBO_ENCOUNTER_SLUICE_SHELL.combat).maxHp,
      atk: R.encounter(1, 'NRS_SHELL', 'NORMAL', SluiceV2.encounters.NBO_ENCOUNTER_SLUICE_SHELL.combat).atk },
  );
  r.finishBattle();
  const opp = r.s.ownership.opportunities.find(o => o.choice === null);
  if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'MATERIAL' });

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_drain_walk' });
  assert.equal(getNecromanceOpeningBoard(r.s)?.tiles.find(t => t.id === 'sluice_drain_walk')?.kind, 'RECOVERY');

  const medBefore = projectNecromanceWorld(r.s).contact!.medicine;
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_cabinet' });
  assert.equal(projectNecromanceWorld(r.s).contact!.medicine, medBefore + 1);
  if (projectNecromanceWorld(r.s).contact!.treatment > 0) r.send({ kind: 'WORLD_USE_MEDICINE' });

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_sluicegate' });
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.next, ['sluice_exit', 'sluice_boss']);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_boss' });
  r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  assert.equal(getNecromanceOldSluiceStatus(r.s).cleared, true);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });
  assert.equal(r.s.expedition.siteId, 'B0');
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});

test('existing 1.7.0 and 1.8.0 saves (unvisited, mid-sortie v1, and cleared v1) replay cleanly and transition to old sluice v2 at B0', () => {
  // Case A: 1.7.0 cleared collapsed road (campaign-connected) enters v2 at B0
  const s17 = new Run();
  s17.s = createNecromanceGame({ ...initial, worldId: 'SLUICE_MIGRATE_17', rulesetVersion: NECROMANCE_OPENING_DISCOVERY_VERSION });
  clearCollapsedRoad(s17);
  assert.ok(s17.s.campaign);
  s17.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION });
  assert.equal(getNecromanceOpeningBoard(s17.s)?.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION);
  assert.equal(getNecromanceOpeningBoard(s17.s)?.tiles.length, 14);
  s17.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_approach_west' });
  s17.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_warehouse' });
  s17.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_ditch' });
  s17.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_valve_room' });
  s17.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });
  assert.equal(getNecromanceOpeningRequests(s17.s).filter(req => req.status === 'AVAILABLE').length, 2);
  assert.equal(getNecromanceOpeningRequests(s17.s).find(req => req.id === necromanceRoadSidepathRules.id)?.status, 'LOCKED');
  assert.deepEqual(decodeNecromanceSave(s17.s), s17.s);

  // Case B: 1.8.0 save before departing to old sluice upgrades to 1.9.0 at B0
  const s18Base = new Run();
  s18Base.s = createNecromanceGame({ ...initial, worldId: 'SLUICE_UPGRADE_18', rulesetVersion: NECROMANCE_OPENING_SLUICE_VERSION });
  s18Base.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_AREA_BOARD_VERSION });
  assert.equal(s18Base.s.rules.rulesetVersion, NECROMANCE_OPENING_AREA_BOARD_VERSION);
  assert.deepEqual(decodeNecromanceSave(s18Base.s), s18Base.s);

  // Case C: 1.8.0 mid-exploration on v1 6-tile board finishes v1 sortie, then switches to v2 at B0 preserving visited tiles & inventory
  const s18Mid = new Run();
  s18Mid.s = createNecromanceGame({ ...initial, worldId: 'SLUICE_MID_18', rulesetVersion: NECROMANCE_OPENING_SLUICE_VERSION });
  clearCollapsedRoad(s18Mid);
  s18Mid.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
  s18Mid.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_warehouse' });
  assert.equal(getNecromanceOpeningBoard(s18Mid.s)?.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION);
  assert.equal(getNecromanceOpeningBoard(s18Mid.s)?.tiles.length, 6);
  // Replay mid-sortie v1 save
  const replayedMid = decodeNecromanceSave(s18Mid.s);
  assert.equal(getNecromanceOpeningBoard(replayedMid)?.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION);
  // Finish v1 sortie -> return to B0 -> enter v2
  const remnantsAfterV1 = s18Mid.s.inventory.wallet.researchRemnants;
  s18Mid.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });
  s18Mid.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION });
  const v2AfterMid = getNecromanceOpeningBoard(s18Mid.s)!;
  assert.equal(v2AfterMid.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION);
  assert.equal(v2AfterMid.tiles.length, 14);
  assert.equal(v2AfterMid.tiles.find(t => t.id === 'sluice_warehouse')?.explored, true);
  assert.equal(v2AfterMid.tiles.find(t => t.id === 'sluice_warehouse')?.kind, 'SUPPLIES');
  assert.equal(s18Mid.s.inventory.wallet.researchRemnants, remnantsAfterV1);
  assert.deepEqual(decodeNecromanceSave(s18Mid.s), s18Mid.s);

  // Case D: 1.8.0 already cleared Old Sluice v1 replays cleanly and enters v2 at B0 with cleared & visited & campaign preserved
  const s18Cleared = new Run();
  s18Cleared.s = createNecromanceGame({ ...initial, worldId: 'SLUICE_CLEARED_18', rulesetVersion: NECROMANCE_OPENING_SLUICE_VERSION });
  clearCollapsedRoad(s18Cleared);
  s18Cleared.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
  s18Cleared.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_patrol' });
  s18Cleared.finishBattle();
  const opp = s18Cleared.s.ownership.opportunities.find(o => o.choice === null);
  if (opp) s18Cleared.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'MATERIAL' });
  s18Cleared.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_cabinet' });
  s18Cleared.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_boss' });
  s18Cleared.finishBattle();
  s18Cleared.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });
  assert.equal(getNecromanceOldSluiceStatus(s18Cleared.s).cleared, true);
  s18Cleared.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION });
  const v2AfterCleared = getNecromanceOpeningBoard(s18Cleared.s)!;
  assert.equal(v2AfterCleared.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION);
  assert.equal(v2AfterCleared.cleared, true);
  assert.equal(v2AfterCleared.tiles.find(t => t.id === 'sluice_patrol')?.explored, true);
  assert.equal(v2AfterCleared.tiles.find(t => t.id === 'sluice_cabinet')?.explored, true);
  assert.equal(v2AfterCleared.tiles.find(t => t.id === 'sluice_boss')?.explored, true);
  assert.equal(getNecromanceOpeningRequests(s18Cleared.s).filter(req => req.status === 'AVAILABLE').length, 2);
  assert.equal(getNecromanceOpeningRequests(s18Cleared.s).find(req => req.id === necromanceRoadSidepathRules.id)?.status, 'LOCKED');
  assert.deepEqual(decodeNecromanceSave(s18Cleared.s), s18Cleared.s);
});

function clearOldSluiceV2(r: Run) {
  const clearBody = (choice: 'ACQUIRE' | 'MATERIAL' | 'PASS') => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
  };
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_approach_east' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_patrol' });
  r.finishBattle();
  clearBody('MATERIAL');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_drain_walk' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_cabinet' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_sluicegate' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_boss' });
  r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  assert.equal(getNecromanceOldTownGuardhouseStatus(r.s).available, false);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });
  for (const id of r.s.ownership.deployedIds) {
    if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
  }
}

test('old town guardhouse opens after old sluice boss return, supports all 3 post-battle branches, stronger depth-1 Cardinal enemies, boss clear, settlement projection and replay', () => {
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, worldId: 'GUARDHOUSE_NEW', rulesetVersion: NECROMANCE_OPENING_MONSTER_VARIETY_VERSION });
  assert.equal(getNecromanceOldTownGuardhouseStatus(r.s).available, false);
  clearCollapsedRoad(r);
  assert.equal(getNecromanceOldTownGuardhouseStatus(r.s).available, false);
  rejectsUnchanged(r, { kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id }, /OPENING_AREA_UNAVAILABLE/);

  clearOldSluiceV2(r);
  assert.equal(getNecromanceOldTownGuardhouseStatus(r.s).available, true);
  assert.equal(getNecromanceOldTownGuardhouseStatus(r.s).visited, false);
  assert.equal(getNecromanceOldTownGuardhouseStatus(r.s).cleared, false);
  assert.equal(getNecromanceOldTownGuardhouseStatus(r.s).boardVersion, NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION);
  assert.equal(getNecromanceOldTownGuardhouseStatus(r.s).totalCount, 13);
  rejectsUnchanged(r, { kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id, boardVersion: 'NB-AREA-BOARD-99.0.0' }, /UNSUPPORTED_AREA_BOARD_VERSION/);

  const clearBody = (choice: 'ACQUIRE' | 'MATERIAL' | 'PASS') => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
  };
  const reconstructDeployed = () => {
    for (const id of r.s.ownership.deployedIds) {
      if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
    }
  };

  // Verify Guardhouse enemies use Depth-1 Cardinal calculation + corrected versioned bps bands
  const sluiceShellStat = R.encounter(1, 'NRS_SHELL', 'NORMAL', SluiceV2.encounters.NBO_ENCOUNTER_SLUICE_SHELL.combat);
  const sluiceSlimeStat = R.encounter(1, 'NRS_SLIME', 'NORMAL', SluiceV2.encounters.NBO_ENCOUNTER_SLUICE_SLIME.combat);
  const sluiceBossStat = R.encounter(1, 'NRS_WISP', 'ELITE', SluiceV2.encounters.NBO_ENCOUNTER_SLUICE_BOSS.combat);
  const ghWolfStat = R.encounter(1, 'NRS_WOLF', 'NORMAL', Guardhouse.encounters.NBO_ENCOUNTER_GUARDHOUSE_WOLF.combat);
  const ghSkeletonStat = R.encounter(1, 'NRS_SKELETON', 'NORMAL', Guardhouse.encounters.NBO_ENCOUNTER_GUARDHOUSE_WISP.combat);
  const ghBossStat = R.encounter(1, 'NRS_SHELL', 'ELITE', Guardhouse.encounters.NBO_ENCOUNTER_GUARDHOUSE_BOSS.combat);
  assert.ok(ghWolfStat.atk > sluiceShellStat.atk && ghWolfStat.atk > sluiceSlimeStat.atk);
  assert.ok(ghSkeletonStat.atk > ghWolfStat.atk && ghSkeletonStat.maxHp > ghWolfStat.maxHp);
  assert.ok(ghBossStat.maxHp > sluiceBossStat.maxHp && Guardhouse.encounters.NBO_ENCOUNTER_GUARDHOUSE_BOSS.combat.hpBps > Guardhouse.encounters.NBO_ENCOUNTER_GUARDHOUSE_WOLF.combat.hpBps);

  // Sortie 1 (Left branch): entry -> tracks -> watchpost (wolf battle) -> courtyard (3-way fork) -> loading_bay (+1 remnant) -> return_slope -> exit
  const remBefore1 = r.s.inventory.wallet.researchRemnants;
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id });
  const entryBoard = getNecromanceOpeningBoard(r.s)!;
  assert.equal(entryBoard.areaId, 'OLD_TOWN_GUARDHOUSE');
  assert.equal(entryBoard.areaLabel, '旧市街の番所（仮）');
  assert.equal(entryBoard.tiles.length, 13);
  assert.deepEqual(entryBoard.next, ['guardhouse_tracks']);
  assert.equal(entryBoard.tiles.find(t => t.id === 'guardhouse_tracks')?.kind, 'UNKNOWN');

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_tracks' });
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.next, ['guardhouse_watchpost']);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_watchpost' });
  assert.deepEqual(
    { maxHp: r.s.combat!.definition.maxHp, atk: r.s.combat!.definition.atk },
    { maxHp: ghWolfStat.maxHp, atk: ghWolfStat.atk },
  );
  r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  clearBody('MATERIAL');

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_courtyard' });
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.next, [
    'guardhouse_loading_bay',
    'guardhouse_stone_bench',
    'guardhouse_narrow_alley',
  ]);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_loading_bay' });
  assert.equal(r.s.inventory.wallet.researchRemnants, remBefore1 + 2); // +1 from wolf body material, +1 from loading bay
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_return_slope' });
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.next, ['guardhouse_exit']);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_exit' });
  assert.equal(r.s.expedition.siteId, 'B0');
  const leftJourney = projectNecromanceResults(r.s).journeys.at(-1)!;
  assert.equal(leftJourney.areaId, 'OLD_TOWN_GUARDHOUSE');
  assert.equal(leftJourney.areaLabel, '旧市街の番所（仮）');
  assert.equal(leftJourney.remnantsFromBoard, 1);
  assert.equal(leftJourney.remnantsFromBattle, 1);
  assert.equal(leftJourney.bossDefeated, undefined);

  // Sortie 2 (Center branch): watchpost -> courtyard -> stone_bench (recovery) -> aid_box (+1 medicine) -> front (exit or boss) -> exit
  reconstructDeployed();
  const medBefore2 = projectNecromanceWorld(r.s).contact!.medicine;
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id });
  const revisitBoard = getNecromanceOpeningBoard(r.s)!;
  assert.equal(revisitBoard.tiles.find(t => t.id === 'guardhouse_loading_bay')?.kind, 'SUPPLIES');
  assert.equal(revisitBoard.tiles.find(t => t.id === 'guardhouse_stone_bench')?.kind, 'UNKNOWN');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_tracks' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_watchpost' });
  r.finishBattle();
  clearBody('PASS');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_courtyard' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_stone_bench' });
  assert.equal(getNecromanceOpeningBoard(r.s)?.tiles.find(t => t.id === 'guardhouse_stone_bench')?.kind, 'RECOVERY');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_aid_box' });
  assert.equal(projectNecromanceWorld(r.s).contact!.medicine, medBefore2 + 1);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_front' });
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.next, ['guardhouse_exit', 'guardhouse_boss']);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_exit' });
  const centerJourney = projectNecromanceResults(r.s).journeys.at(-1)!;
  assert.equal(centerJourney.areaId, 'OLD_TOWN_GUARDHOUSE');
  assert.equal(centerJourney.medicineFound, 1);
  assert.equal(centerJourney.bossDefeated, undefined);

  // Sortie 3 (Right branch + Boss): watchpost -> courtyard -> narrow_alley (wisp battle) -> locked_store (+2 remnants) -> front -> boss -> exit
  reconstructDeployed();
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_tracks' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_watchpost' });
  r.finishBattle();
  clearBody('MATERIAL');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_courtyard' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_narrow_alley' });
  assert.equal(r.s.combat!.definition.speciesId, 'NRS_SKELETON');
  assert.deepEqual(
    { maxHp: r.s.combat!.definition.maxHp, atk: r.s.combat!.definition.atk },
    { maxHp: ghSkeletonStat.maxHp, atk: ghSkeletonStat.atk },
  );
  r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  clearBody('MATERIAL');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_locked_store' });
  assert.equal(getNecromanceOpeningBoard(r.s)?.pickup?.quantity, 2);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_front' });
  if (projectNecromanceWorld(r.s).contact!.treatment > 0) r.send({ kind: 'WORLD_USE_MEDICINE' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_boss' });
  assert.deepEqual(
    { maxHp: r.s.combat!.definition.maxHp, atk: r.s.combat!.definition.atk },
    { maxHp: ghBossStat.maxHp, atk: ghBossStat.atk },
  );
  r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  assert.equal(getNecromanceOldTownGuardhouseStatus(r.s).cleared, true);
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.next, ['guardhouse_exit']);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_exit' });

  const bossJourney = projectNecromanceResults(r.s).journeys.at(-1)!;
  assert.equal(bossJourney.areaId, 'OLD_TOWN_GUARDHOUSE');
  assert.equal(bossJourney.areaLabel, '旧市街の番所（仮）');
  assert.equal(bossJourney.remnantsFromBoard, 2);
  assert.equal(bossJourney.remnantsFromBattle, 2);
  assert.equal(bossJourney.bossDefeated, true);
  assert.equal(bossJourney.areaFirstClear, true);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});

test('existing 1.9.0 saves (at base and with old sluice already cleared) upgrade/replay cleanly and open old town guardhouse', () => {
  // Case A: 1.9.0 save at B0 upgrades cleanly to 1.10.0
  const s19Base = new Run();
  s19Base.s = createNecromanceGame({ ...initial, worldId: 'GUARDHOUSE_UPGRADE_19', rulesetVersion: NECROMANCE_OPENING_AREA_BOARD_VERSION });
  s19Base.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_GUARDHOUSE_VERSION });
  assert.equal(s19Base.s.rules.rulesetVersion, NECROMANCE_OPENING_GUARDHOUSE_VERSION);
  assert.deepEqual(decodeNecromanceSave(s19Base.s), s19Base.s);

  // Case B: 1.9.0 save with Old Sluice already cleared stays on 1.13.0 (rejecting Guardhouse) until explicitly upgraded to 1.14.0
  const s19 = new Run();
  s19.s = createNecromanceGame({ ...initial, worldId: 'GUARDHOUSE_MIGRATE_19', rulesetVersion: NECROMANCE_OPENING_AREA_BOARD_VERSION });
  clearCollapsedRoad(s19);
  clearOldSluiceV2(s19);
  assert.equal(s19.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_CYCLE_VERSION);
  assert.equal(getNecromanceOldSluiceStatus(s19.s).cleared, true);
  assert.equal(getNecromanceOldTownGuardhouseStatus(s19.s).available, false);
  rejectsUnchanged(s19, { kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id }, /OPENING_AREA_UNAVAILABLE/);

  s19.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION });
  assert.equal(s19.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION);
  assert.notEqual(s19.s.rules.rulesDigest, R.binding(NECROMANCE_CAMPAIGN_CYCLE_VERSION).rulesDigest);
  assert.equal(getNecromanceOldTownGuardhouseStatus(s19.s).available, true);
  s19.send({ kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id });
  assert.equal(getNecromanceOpeningBoard(s19.s)?.areaId, 'OLD_TOWN_GUARDHOUSE');
  assert.equal(getNecromanceOpeningBoard(s19.s)?.tiles.length, 13);
  assert.deepEqual(decodeNecromanceSave(s19.s), s19.s);
});

function clearGuardhouse(r: Run) {
  const clearBody = () => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: r.s.ownership.ownedIds.length < 3 ? 'ACQUIRE' : 'MATERIAL' });
  };
  for (const id of r.s.ownership.deployedIds) {
    if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
  }
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_tracks' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_watchpost' });
  r.finishBattle();
  clearBody();
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_courtyard' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_stone_bench' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_aid_box' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_front' });
  if (projectNecromanceWorld(r.s).contact!.treatment > 0) r.send({ kind: 'WORLD_USE_MEDICINE' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_boss' });
  r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  assert.equal(getNecromanceOldTownGuardhouseStatus(r.s).cleared, true);
  // Before returning from Guardhouse, Bell Tower Ruins is NOT yet available
  assert.equal(getNecromanceBellTowerRuinsStatus(r.s).available, false);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_exit' });
  assert.equal(r.s.expedition.siteId, 'B0');
}

test('bell tower ruins opens after guardhouse return, enforces key-locked back entrance and 3-plaque midboss unlock across 2 sorties, connects normal CTB midboss and settlement', () => {
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, worldId: 'BELL_TOWER_FLOW', rulesetVersion: NECROMANCE_OPENING_MONSTER_VARIETY_VERSION });
  clearCollapsedRoad(r);
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION);
  assert.equal(getNecromanceBellTowerRuinsStatus(r.s).available, false);
  rejectsUnchanged(r, { kind: 'OPENING_ENTER_AREA', areaId: BellTower.id }, /OPENING_AREA_UNAVAILABLE/);

  clearOldSluiceV2(r);
  assert.equal(getNecromanceBellTowerRuinsStatus(r.s).available, false);
  rejectsUnchanged(r, { kind: 'OPENING_ENTER_AREA', areaId: BellTower.id }, /OPENING_AREA_UNAVAILABLE/);

  clearGuardhouse(r);
  const statusAfterGh = getNecromanceBellTowerRuinsStatus(r.s);
  assert.equal(statusAfterGh.available, true);
  assert.equal(statusAfterGh.visited, false);
  assert.equal(statusAfterGh.cleared, false);
  assert.equal(statusAfterGh.boardVersion, NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION);
  assert.equal(statusAfterGh.totalCount, 17);
  assert.equal(statusAfterGh.cluesCount, 0);
  assert.equal(statusAfterGh.requiredClues, 3);
  rejectsUnchanged(r, { kind: 'OPENING_ENTER_AREA', areaId: BellTower.id, boardVersion: 'NB-AREA-BOARD-99.0.0' }, /UNSUPPORTED_AREA_BOARD_VERSION/);
  rejectsUnchanged(r, { kind: 'OPENING_ENCOUNTER', definitionId: 'ENC_BELL_SHELL' }, /OPENING_BOARD_REQUIRED|OPENING_AREA_UNAVAILABLE/);
  rejectsUnchanged(r, { kind: 'OPENING_ENCOUNTER', definitionId: 'ENC_BELL_WISP' }, /OPENING_BOARD_REQUIRED|OPENING_AREA_UNAVAILABLE/);

  const clearBody = (choice: 'ACQUIRE' | 'MATERIAL' | 'PASS') => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
  };
  const reconstructDeployed = () => {
    for (const id of r.s.ownership.deployedIds) {
      if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
    }
    const undeployed = r.s.ownership.ownedIds.filter(id => r.s.actors.undeadById[id].dispersedExpeditionId === null);
    if (undeployed.length > r.s.ownership.deployedIds.length) {
      r.send({ kind: 'PREPARE', deployedIds: undeployed.slice(0, 3), core: r.s.progression.core });
    }
  };

  const bellShellStat = R.encounter(1, 'NRS_SHELL', 'NORMAL', BellTower.encounters.ENC_BELL_SHELL.combat);
  const bellArmorStat = R.encounter(1, 'NRS_ARMOR', 'NORMAL', BellTower.encounters.ENC_BELL_WISP.combat);
  const bellMidbossStat = R.encounter(1, 'NRS_WISP', 'ELITE', BellTowerMidboss.encounter.combat);

  // Sortie 1 (Early material collection + test retreat does NOT grant key):
  // First verify retreating from c_front_gate does not grant BELL_BACK_KEY
  reconstructDeployed();
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: BellTower.id });
  const entryEvent = r.s.events.outbox.at(-1)!;
  assert.equal(entryEvent.kind, 'OPENING_BOARD_ENTERED');
  assert.equal(entryEvent.payload.areaId, 'BELL_TOWER_RUINS');
  assert.equal(entryEvent.payload.boardVersion, NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION);
  const entryBoard = getNecromanceOpeningBoard(r.s)!;
  assert.equal(entryBoard.areaId, 'BELL_TOWER_RUINS');
  assert.equal(entryBoard.tiles.length, 17);
  assert.equal(entryBoard.requiredClues, 3);
  assert.equal(entryBoard.unlocked, false);
  assert.deepEqual(entryBoard.keys, []);
  assert.equal(entryBoard.tiles.find(t => t.id === 'c_back_entrance')?.locked, true);
  assert.equal(entryBoard.tiles.find(t => t.id === 'c_boss')?.locked, true);

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_approach' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_front_gate' });
  assert.deepEqual(
    { maxHp: r.s.combat!.definition.maxHp, atk: r.s.combat!.definition.atk },
    { maxHp: bellShellStat.maxHp, atk: bellShellStat.atk },
  );
  const advanceToHero = () => {
    while (r.s.combat!.phase === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
  };
  advanceToHero();
  r.send({ kind: 'RETREAT' });
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.keys, []);
  r.send({ kind: 'RETURN' });

  // Sortie 2 (Front route: plaques 1 and 3 -> c_top_front has c_boss locked at 2/3 -> exit)
  reconstructDeployed();
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: BellTower.id });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_approach' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_front_gate' });
  r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  clearBody('MATERIAL');
  const afterGate = getNecromanceOpeningBoard(r.s)!;
  assert.deepEqual(afterGate.keys, ['BELL_BACK_KEY']);
  assert.equal(afterGate.keyFound, '裏口の鍵');
  assert.equal(afterGate.tiles.find(t => t.id === 'c_back_entrance')?.locked, false);
  assert.deepEqual(afterGate.next, ['c_plaque1', 'c_aidbox', 'c_shed']);

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_plaque1' });
  assert.equal(getNecromanceOpeningBoard(r.s)?.clues.length, 1);
  assert.equal(getNecromanceOpeningBoard(r.s)?.clue, '鐘の銘板・一');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_mid_plaza' });
  // Back entrance is unlocked because BELL_BACK_KEY was obtained at c_front_gate
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.next, ['c_front_landing', 'c_back_entrance']);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_front_landing' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_plaque3' });
  assert.equal(getNecromanceOpeningBoard(r.s)?.clues.length, 2);
  assert.equal(getNecromanceOpeningBoard(r.s)?.clue, '鐘の銘板・三');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_front_store' });
  assert.equal(getNecromanceOpeningBoard(r.s)?.pickup?.quantity, 1);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_top_front' });
  const topLocked = getNecromanceOpeningBoard(r.s)!;
  assert.equal(topLocked.unlocked, false);
  assert.equal(topLocked.clues.length, 2);
  assert.deepEqual(topLocked.next, ['c_exit']);
  assert.equal(topLocked.tiles.find(t => t.id === 'c_boss')?.locked, true);
  rejectsUnchanged(r, { kind: 'OPENING_BOARD_STEP', tileId: 'c_boss' }, /ROUTE_NOT_CONNECTED/);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_exit' });
  assert.equal(r.s.expedition.siteId, 'B0');
  assert.equal(getNecromanceBellTowerRuinsStatus(r.s).cluesCount, 2);

  // Sortie 3 (Back route: verify retreating from c_back_plaque2 does NOT grant plaque 2)
  reconstructDeployed();
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: BellTower.id });
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.keys, []);
  assert.equal(getNecromanceOpeningBoard(r.s)?.clues.length, 2);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_approach' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_front_gate' });
  r.finishBattle();
  clearBody('PASS');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_aidbox' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_mid_plaza' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_entrance' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_plaque2' });
  advanceToHero();
  r.send({ kind: 'RETREAT' });
  assert.equal(getNecromanceOpeningBoard(r.s)?.clues.length, 2);
  assert.equal(getNecromanceOpeningBoard(r.s)?.unlocked, false);
  r.send({ kind: 'RETURN' });

  // Sortie 4 (Back route: win c_back_plaque2 -> 3/3 plaques unlock c_boss -> defeat NBO_ENCOUNTER_BELL_TOWER_MIDBOSS -> c_exit -> settlement)
  reconstructDeployed();
  const medBefore = projectNecromanceWorld(r.s).contact!.medicine;
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: BellTower.id });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_approach' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_front_gate' });
  r.finishBattle();
  clearBody('MATERIAL');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_aidbox' });
  assert.equal(projectNecromanceWorld(r.s).contact!.medicine, medBefore + 1);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_mid_plaza' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_entrance' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_plaque2' });
  assert.equal(r.s.combat!.definition.speciesId, 'NRS_ARMOR');
  assert.deepEqual(
    { maxHp: r.s.combat!.definition.maxHp, atk: r.s.combat!.definition.atk },
    { maxHp: bellArmorStat.maxHp, atk: bellArmorStat.atk },
  );
  r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  clearBody('MATERIAL');
  const afterPlaque2 = getNecromanceOpeningBoard(r.s)!;
  assert.equal(afterPlaque2.clues.length, 3);
  assert.equal(afterPlaque2.clue, '鐘の銘板・二');
  assert.equal(afterPlaque2.unlocked, true);
  assert.equal(afterPlaque2.allClues, true);
  assert.equal(afterPlaque2.tiles.find(t => t.id === 'c_boss')?.locked, false);

  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_ossuary' });
  assert.equal(getNecromanceOpeningBoard(r.s)?.pickup?.quantity, 2);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_top_front' });
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.next, ['c_exit', 'c_boss']);
  if (projectNecromanceWorld(r.s).contact!.treatment > 0) r.send({ kind: 'WORLD_USE_MEDICINE' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_boss' });
  assert.equal(r.s.story!.encounters[r.s.combat!.encounterId].definitionId, BellTowerMidboss.encounter.id);
  assert.deepEqual(
    { maxHp: r.s.combat!.definition.maxHp, atk: r.s.combat!.definition.atk },
    { maxHp: bellMidbossStat.maxHp, atk: bellMidbossStat.atk },
  );
  r.finishBattle();
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  assert.equal(getNecromanceBellTowerRuinsStatus(r.s).cleared, true);
  assert.equal(getNecromanceBellTowerRuinsStatus(r.s).returnedAfterClear, false);
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.next, ['c_exit']);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_exit' });
  assert.equal(r.s.expedition.siteId, 'B0');
  assert.equal(getNecromanceBellTowerRuinsStatus(r.s).cleared, true);
  assert.equal(getNecromanceBellTowerRuinsStatus(r.s).returnedAfterClear, true);

  const bossJourney = projectNecromanceResults(r.s).journeys.at(-1)!;
  assert.equal(bossJourney.areaId, 'BELL_TOWER_RUINS');
  assert.equal(bossJourney.areaLabel, '鐘楼跡（仮）');
  assert.equal(bossJourney.remnantsFromBoard, 2);
  assert.equal(bossJourney.medicineFound, 1);
  assert.equal(bossJourney.bossDefeated, true);
  assert.equal(bossJourney.areaCleared, true);
  assert.equal(bossJourney.areaFirstClear, true);
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
});

test('existing 1.10.0 / 1.14.0 guardhouse saves (at base, cleared, and mid-sortie) replay cleanly and open bell tower ruins after upgrade', () => {
  // Case A: 1.10.0 save at B0 upgrades cleanly to 1.11.0
  const s110Base = new Run();
  s110Base.s = createNecromanceGame({ ...initial, worldId: 'BELL_UPGRADE_110', rulesetVersion: NECROMANCE_OPENING_GUARDHOUSE_VERSION });
  s110Base.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_BELL_TOWER_VERSION });
  assert.equal(s110Base.s.rules.rulesetVersion, NECROMANCE_OPENING_BELL_TOWER_VERSION);
  assert.deepEqual(decodeNecromanceSave(s110Base.s), s110Base.s);

  // Case B: 1.10.0 save with Guardhouse already cleared stays on 1.14.0 until upgraded to 1.15.0, then enters Bell Tower Ruins
  const s110 = new Run();
  s110.s = createNecromanceGame({ ...initial, worldId: 'BELL_MIGRATE_110', rulesetVersion: NECROMANCE_OPENING_GUARDHOUSE_VERSION });
  clearCollapsedRoad(s110);
  clearOldSluiceV2(s110);
  clearGuardhouse(s110);
  assert.equal(s110.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION);
  assert.equal(getNecromanceOldTownGuardhouseStatus(s110.s).cleared, true);
  assert.equal(getNecromanceBellTowerRuinsStatus(s110.s).available, false);
  rejectsUnchanged(s110, { kind: 'OPENING_ENTER_AREA', areaId: BellTower.id }, /OPENING_AREA_UNAVAILABLE/);

  s110.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION });
  assert.equal(s110.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION);
  assert.notEqual(s110.s.rules.rulesDigest, R.binding(NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION).rulesDigest);
  assert.equal(getNecromanceBellTowerRuinsStatus(s110.s).available, true);
  for (const id of s110.s.ownership.deployedIds) {
    if (s110.s.actors.undeadById[id].dispersedExpeditionId !== null) s110.send({ kind: 'RECONSTRUCT', individualId: id });
  }
  s110.send({ kind: 'OPENING_ENTER_AREA', areaId: BellTower.id });
  assert.equal(getNecromanceOpeningBoard(s110.s)?.areaId, 'BELL_TOWER_RUINS');
  assert.equal(getNecromanceOpeningBoard(s110.s)?.tiles.length, 17);
  assert.deepEqual(decodeNecromanceSave(s110.s), s110.s);

  // Case C: 1.14.0 save mid-sortie inside Guardhouse (boss defeated, not yet returned) replays, exits, upgrades to 1.15.0, and unlocks Bell Tower Ruins
  const sMid = new Run();
  sMid.s = createNecromanceGame({ ...initial, worldId: 'BELL_MIGRATE_MID', rulesetVersion: NECROMANCE_OPENING_GUARDHOUSE_VERSION });
  clearCollapsedRoad(sMid);
  clearOldSluiceV2(sMid);
  sMid.send({ kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id });
  sMid.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_tracks' });
  sMid.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_watchpost' });
  sMid.finishBattle();
  const opp = sMid.s.ownership.opportunities.find(o => o.choice === null);
  if (opp) sMid.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'MATERIAL' });
  sMid.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_courtyard' });
  sMid.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_stone_bench' });
  sMid.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_aid_box' });
  sMid.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_front' });
  if (projectNecromanceWorld(sMid.s).contact!.treatment > 0) sMid.send({ kind: 'WORLD_USE_MEDICINE' });
  sMid.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_boss' });
  sMid.finishBattle();
  assert.deepEqual(decodeNecromanceSave(sMid.s), sMid.s);
  sMid.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_exit' });
  sMid.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION });
  assert.equal(getNecromanceBellTowerRuinsStatus(sMid.s).available, true);
  assert.deepEqual(decodeNecromanceSave(sMid.s), sMid.s);
});

test('monster variety phase 1 new species spawn as enemies, can be acquired and deployed, and execute their unique abilities in CTB on new execution versions', () => {
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, worldId: 'MONSTER_VARIETY_P1_CTB', seed: 77, rulesetVersion: NECROMANCE_OPENING_MONSTER_VARIETY_VERSION });
  clearCollapsedRoad(r);
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION);

  const clearBody = (choice: 'ACQUIRE' | 'MATERIAL' | 'PASS') => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
  };
  const reconstructDeployed = () => {
    for (const id of r.s.ownership.deployedIds) {
      if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
    }
  };
  const ownedBySpecies = (speciesId: string) =>
    r.s.ownership.ownedIds.find(id => r.s.actors.undeadById[id].origin.speciesId === speciesId);

  // 1. Old Sluice V2 -> NRS_SLIME
  clearOldSluiceV2(r);
  for (let attempt = 0; attempt < 12 && !ownedBySpecies('NRS_SLIME'); attempt++) {
    reconstructDeployed();
    r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_approach_east' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_patrol' });
    assert.equal(r.s.combat!.definition.speciesId, 'NRS_SLIME');
    const slimeStat = R.encounter(1, 'NRS_SLIME', 'NORMAL', SluiceV2.encounters.NBO_ENCOUNTER_SLUICE_SLIME.combat);
    assert.deepEqual({ maxHp: r.s.combat!.definition.maxHp, atk: r.s.combat!.definition.atk }, { maxHp: slimeStat.maxHp, atk: slimeStat.atk });
    r.finishBattle();
    assert.equal(r.s.combat!.outcome, 'VICTORY');
    clearBody('ACQUIRE');
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_drain_walk' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_cabinet' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });
  }
  const slimeId = ownedBySpecies('NRS_SLIME');
  assert.ok(slimeId, 'Expected to acquire NRS_SLIME in new execution version');

  // 2. Old Town Guardhouse -> NRS_SKELETON
  clearGuardhouse(r);
  for (let attempt = 0; attempt < 12 && !ownedBySpecies('NRS_SKELETON'); attempt++) {
    reconstructDeployed();
    r.send({ kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_tracks' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_watchpost' });
    r.finishBattle();
    clearBody('MATERIAL');
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_courtyard' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_narrow_alley' });
    assert.equal(r.s.combat!.definition.speciesId, 'NRS_SKELETON');
    r.finishBattle();
    assert.equal(r.s.combat!.outcome, 'VICTORY');
    clearBody('ACQUIRE');
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_locked_store' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_front' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_exit' });
  }
  const skeletonId = ownedBySpecies('NRS_SKELETON');
  assert.ok(skeletonId, 'Expected to acquire NRS_SKELETON in new execution version');

  // 3. Bell Tower Ruins -> NRS_ARMOR (unlock back corridor via key on front gate)
  for (let attempt = 0; attempt < 12 && !ownedBySpecies('NRS_ARMOR'); attempt++) {
    reconstructDeployed();
    r.send({ kind: 'OPENING_ENTER_AREA', areaId: BellTower.id });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_approach' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_front_gate' });
    r.finishBattle();
    clearBody('MATERIAL');
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_aidbox' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_mid_plaza' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_entrance' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_plaque2' });
    assert.equal(r.s.combat!.definition.speciesId, 'NRS_ARMOR');
    r.finishBattle();
    assert.equal(r.s.combat!.outcome, 'VICTORY');
    clearBody('ACQUIRE');
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_ossuary' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_top_front' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_exit' });
  }
  const armorId = ownedBySpecies('NRS_ARMOR');
  assert.ok(armorId, 'Expected to acquire NRS_ARMOR in new execution version');

  // 4. Deploy all 3 new species and verify NRA_ADHERE (BIND), NRA_BONE_STRIKE (DAMAGE), NRA_AEGIS (GUARD) in CTB
  reconstructDeployed();
  r.send({ kind: 'PREPARE', deployedIds: [slimeId, skeletonId, armorId], core: 'DOMINION' });
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_tracks' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_watchpost' });
  const enemyId = r.s.combat!.participants.find(p => p.role === 'ENEMY')!.id;
  const heroId = r.s.identity.protagonistId;

  const cases: readonly { actorId: string; abilityId: string; targetId: string }[] = [
    { actorId: slimeId, abilityId: 'NRA_ADHERE', targetId: enemyId },
    { actorId: skeletonId, abilityId: 'NRA_BONE_STRIKE', targetId: enemyId },
    { actorId: armorId, abilityId: 'NRA_AEGIS', targetId: slimeId },
  ];
  const phase = () => r.s.combat!.phase;
  for (const directive of cases) {
    while (phase() === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
    if (phase() === 'SETTLED') break;
    const seqBefore = r.s.events.nextSeq;
    r.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_DEFEND', targetId: heroId, directive, policyChanges: {} });
    let resolved = false;
    for (let step = 0; step < 20 && phase() !== 'SETTLED'; step++) {
      if (phase() === 'AUTO_PENDING') r.send({ kind: 'ADVANCE' });
      else r.send({ kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_DEFEND', targetId: heroId, directive: null, policyChanges: {} });
      const ev = r.s.events.outbox.find(e => e.seq >= seqBefore && e.kind === 'ACTION_RESOLVED' && e.payload.actorId === directive.actorId && e.payload.abilityId === directive.abilityId);
      if (ev) {
        assert.equal(ev.payload.effective, true, directive.abilityId);
        resolved = true;
        break;
      }
    }
    assert.equal(resolved, true, `Expected ${directive.abilityId} to resolve effectively`);
  }
  assert.deepEqual(decodeNecromanceSave(r.s), r.s);
  assert.equal(Sluice.encounters.NBO_ENCOUNTER_SLUICE_WISP.speciesId, 'NRS_WISP');
  assert.equal(Sluice.events.sluice_patrol.encounterId, 'NBO_ENCOUNTER_SLUICE_WISP');
});

test('all pre-monster-variety execution eras (1.8.0 sluice, 1.9.0 area board, 1.10.0 guardhouse, 1.11.0 bell tower) freeze legacy encounters and upgrade cleanly to 1.12.0/1.16.0', () => {
  const clearBody = (r: Run, choice: 'ACQUIRE' | 'MATERIAL' | 'PASS' = 'MATERIAL') => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
  };
  const legacySluiceBossStat = R.encounter(1, 'NRS_WISP', 'ELITE', LegacySluice.encounters.NBO_ENCOUNTER_SLUICE_BOSS.combat);
  const legacySluiceWispStat = R.encounter(1, 'NRS_WISP', 'NORMAL', LegacySluiceV2.encounters.NBO_ENCOUNTER_SLUICE_WISP.combat);
  const legacyGhWolfStat = R.encounter(1, 'NRS_WOLF', 'NORMAL', LegacyGuardhouse.encounters.NBO_ENCOUNTER_GUARDHOUSE_WOLF.combat);
  const legacyGhWispStat = R.encounter(1, 'NRS_WISP', 'NORMAL', LegacyGuardhouse.encounters.NBO_ENCOUNTER_GUARDHOUSE_WISP.combat);
  const legacyGhBossStat = R.encounter(1, 'NRS_SHELL', 'ELITE', LegacyGuardhouse.encounters.NBO_ENCOUNTER_GUARDHOUSE_BOSS.combat);
  const legacyBellShellStat = R.encounter(1, 'NRS_SHELL', 'NORMAL', LegacyBellTower.encounters.ENC_BELL_SHELL.combat);
  const legacyBellWispStat = R.encounter(1, 'NRS_WISP', 'NORMAL', LegacyBellTower.encounters.ENC_BELL_WISP.combat);
  const newBellArmorStat = R.encounter(1, 'NRS_ARMOR', 'NORMAL', BellTower.encounters.ENC_BELL_WISP.combat);

  // 1. Sluice V1 era (1.8.0): sluice_boss keeps attackBps 9400 (atk 204, not 244)
  const s18 = new Run();
  s18.s = createNecromanceGame({ ...initial, worldId: 'LEGACY_FREEZE_18', rulesetVersion: NECROMANCE_OPENING_SLUICE_VERSION });
  clearCollapsedRoad(s18);
  s18.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
  s18.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_patrol' });
  assert.equal(s18.s.combat!.definition.speciesId, 'NRS_WISP');
  assert.deepEqual({ maxHp: s18.s.combat!.definition.maxHp, atk: s18.s.combat!.definition.atk }, { maxHp: legacySluiceWispStat.maxHp, atk: legacySluiceWispStat.atk });
  s18.finishBattle(); clearBody(s18);
  s18.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_cabinet' });
  s18.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_boss' });
  assert.deepEqual({ maxHp: s18.s.combat!.definition.maxHp, atk: s18.s.combat!.definition.atk }, { maxHp: legacySluiceBossStat.maxHp, atk: legacySluiceBossStat.atk });
  s18.finishBattle();
  s18.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });
  assert.deepEqual(decodeNecromanceSave(s18.s), s18.s);

  // 2. Area Board V2 era (1.9.0): sluice_patrol keeps NRS_WISP (not NRS_SLIME) and boss keeps attackBps 9400
  const s19 = new Run();
  s19.s = createNecromanceGame({ ...initial, worldId: 'LEGACY_FREEZE_19', rulesetVersion: NECROMANCE_OPENING_AREA_BOARD_VERSION });
  clearCollapsedRoad(s19);
  s19.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
  s19.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_approach_east' });
  s19.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_patrol' });
  assert.equal(s19.s.combat!.definition.speciesId, 'NRS_WISP');
  assert.deepEqual({ maxHp: s19.s.combat!.definition.maxHp, atk: s19.s.combat!.definition.atk }, { maxHp: legacySluiceWispStat.maxHp, atk: legacySluiceWispStat.atk });
  s19.finishBattle(); clearBody(s19);
  s19.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_drain_walk' });
  s19.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_cabinet' });
  s19.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_sluicegate' });
  s19.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_boss' });
  assert.deepEqual({ maxHp: s19.s.combat!.definition.maxHp, atk: s19.s.combat!.definition.atk }, { maxHp: legacySluiceBossStat.maxHp, atk: legacySluiceBossStat.atk });
  s19.finishBattle();
  s19.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });
  assert.deepEqual(decodeNecromanceSave(s19.s), s19.s);

  // 3. Guardhouse era (1.10.0 / 1.14.0): guardhouse_watchpost 13500, narrow_alley NRS_WISP 12800/11200, boss 11800
  const s110 = new Run();
  s110.s = createNecromanceGame({ ...initial, worldId: 'LEGACY_FREEZE_110', rulesetVersion: NECROMANCE_OPENING_GUARDHOUSE_VERSION });
  clearCollapsedRoad(s110);
  clearOldSluiceV2(s110);
  s110.send({ kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id });
  s110.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_tracks' });
  s110.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_watchpost' });
  assert.deepEqual({ maxHp: s110.s.combat!.definition.maxHp, atk: s110.s.combat!.definition.atk }, { maxHp: legacyGhWolfStat.maxHp, atk: legacyGhWolfStat.atk });
  s110.finishBattle(); clearBody(s110);
  s110.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_courtyard' });
  s110.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_narrow_alley' });
  assert.equal(s110.s.combat!.definition.speciesId, 'NRS_WISP');
  assert.deepEqual({ maxHp: s110.s.combat!.definition.maxHp, atk: s110.s.combat!.definition.atk }, { maxHp: legacyGhWispStat.maxHp, atk: legacyGhWispStat.atk });
  s110.finishBattle(); clearBody(s110);
  s110.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_locked_store' });
  s110.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_front' });
  if (projectNecromanceWorld(s110.s).contact!.treatment > 0) s110.send({ kind: 'WORLD_USE_MEDICINE' });
  s110.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_boss' });
  assert.deepEqual({ maxHp: s110.s.combat!.definition.maxHp, atk: s110.s.combat!.definition.atk }, { maxHp: legacyGhBossStat.maxHp, atk: legacyGhBossStat.atk });
  s110.finishBattle();
  s110.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_exit' });
  assert.deepEqual(decodeNecromanceSave(s110.s), s110.s);

  // 4. Bell Tower era (1.11.0 / 1.15.0): freezes legacy foundationDigest, ENC_BELL_SHELL 12800/11200, ENC_BELL_WISP NRS_WISP 12800/11200, then upgrades to 1.16.0 cleanly
  const s111Base = new Run();
  s111Base.s = createNecromanceGame({ ...initial, worldId: 'LEGACY_UPGRADE_111', rulesetVersion: NECROMANCE_OPENING_BELL_TOWER_VERSION });
  assert.equal(s111Base.s.rules.foundationDigest, 'dd14071a868dfd363c64720367d571924bb4f9b229853fb2a7b84d8d232ec1dc');
  s111Base.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_MONSTER_VARIETY_VERSION });
  assert.equal(s111Base.s.rules.rulesetVersion, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION);
  assert.notEqual(s111Base.s.rules.foundationDigest, 'dd14071a868dfd363c64720367d571924bb4f9b229853fb2a7b84d8d232ec1dc');
  assert.deepEqual(decodeNecromanceSave(s111Base.s), s111Base.s);

  const s111 = new Run();
  s111.s = createNecromanceGame({ ...initial, worldId: 'LEGACY_FREEZE_111', rulesetVersion: NECROMANCE_OPENING_BELL_TOWER_VERSION });
  clearCollapsedRoad(s111);
  assert.equal(s111.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION);
  assert.equal(s111.s.rules.foundationDigest, 'dd14071a868dfd363c64720367d571924bb4f9b229853fb2a7b84d8d232ec1dc');
  clearOldSluiceV2(s111);
  clearGuardhouse(s111);
  for (const id of s111.s.ownership.deployedIds) {
    if (s111.s.actors.undeadById[id].dispersedExpeditionId !== null) s111.send({ kind: 'RECONSTRUCT', individualId: id });
  }
  s111.send({ kind: 'OPENING_ENTER_AREA', areaId: BellTower.id });
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_approach' });
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_front_gate' });
  assert.deepEqual({ maxHp: s111.s.combat!.definition.maxHp, atk: s111.s.combat!.definition.atk }, { maxHp: legacyBellShellStat.maxHp, atk: legacyBellShellStat.atk });
  s111.finishBattle(); clearBody(s111);
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_aidbox' });
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_mid_plaza' });
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_entrance' });
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_plaque2' });
  assert.equal(s111.s.combat!.definition.speciesId, 'NRS_WISP');
  assert.deepEqual({ maxHp: s111.s.combat!.definition.maxHp, atk: s111.s.combat!.definition.atk }, { maxHp: legacyBellWispStat.maxHp, atk: legacyBellWispStat.atk });
  s111.finishBattle(); clearBody(s111);
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_ossuary' });
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_top_front' });
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_exit' });
  assert.deepEqual(decodeNecromanceSave(s111.s), s111.s);

  // Upgrade at B0 from 1.15.0 -> 1.16.0 switches Bell Tower back corridor to NRS_ARMOR while keeping full replay valid
  s111.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION });
  assert.equal(s111.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION);
  for (const id of s111.s.ownership.deployedIds) {
    if (s111.s.actors.undeadById[id].dispersedExpeditionId !== null) s111.send({ kind: 'RECONSTRUCT', individualId: id });
  }
  s111.send({ kind: 'OPENING_ENTER_AREA', areaId: BellTower.id });
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_approach' });
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_front_gate' });
  s111.finishBattle(); clearBody(s111);
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_aidbox' });
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_mid_plaza' });
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_entrance' });
  s111.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_back_plaque2' });
  assert.equal(s111.s.combat!.definition.speciesId, 'NRS_ARMOR');
  assert.deepEqual({ maxHp: s111.s.combat!.definition.maxHp, atk: s111.s.combat!.definition.atk }, { maxHp: newBellArmorStat.maxHp, atk: newBellArmorStat.atk });
  assert.deepEqual(decodeNecromanceSave(s111.s), s111.s);
});

test('Region EF (1.16.0/1.20.0/1.9.0) enforces D->E->F progression gates, 3-lever boss stats, and rejects cross-lineage migration from 1.15.0', () => {
  // 1. Legacy 1.15.0 does not auto-migrate and cannot enter E/F or upgrade across lineage to 1.16.0
  const legacy = new Run();
  legacy.s = createNecromanceGame({ ...initial, worldId: 'LEGACY_115_EF_GUARD', rulesetVersion: NECROMANCE_OPENING_GUARDIAN_GATE_VERSION });
  assert.equal(getNecromanceCollapsedBarracksStatus(legacy.s).available, false);
  assert.equal(getNecromanceInnerOssuaryStatus(legacy.s).available, false);
  rejectsUnchanged(legacy, { kind: 'OPENING_ENTER_AREA', areaId: Barracks.id }, /OPENING_AREA_UNAVAILABLE/);
  rejectsUnchanged(legacy, { kind: 'OPENING_ENTER_AREA', areaId: Ossuary.id }, /OPENING_AREA_UNAVAILABLE/);
  rejectsUnchanged(legacy, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_REGION_EF_VERSION }, /UNSUPPORTED_UPGRADE/);
  assert.deepEqual(decodeNecromanceSave(legacy.s), legacy.s);

  // 2. Verify E & F boss 3-lever formulas via NecromanceExecutionRules (depth 1) match finalized balance values
  const eBoss = R.encounter(
    1,
    Barracks.encounters.ENC_BARRACKS_BOSS.speciesId,
    Barracks.encounters.ENC_BARRACKS_BOSS.rank,
    {
      ...Barracks.encounters.ENC_BARRACKS_BOSS.combat,
      finalHpBps: openingBalanceRegionEfDefinition.bossHpBps.ENC_BARRACKS_BOSS,
      finalAttackBps: openingBalanceRegionEfDefinition.bossAttackBps.ENC_BARRACKS_BOSS,
      finalDefBps: openingBalanceRegionEfDefinition.bossDefBps.ENC_BARRACKS_BOSS,
    },
    NECROMANCE_OPENING_REGION_EF_VERSION,
  );
  assert.deepEqual({ maxHp: eBoss.maxHp, atk: eBoss.atk, def: eBoss.def }, { maxHp: 6751, atk: 381, def: 77 });
  const fBoss = R.encounter(
    1,
    Ossuary.encounters.ENC_OSSUARY_BOSS.speciesId,
    Ossuary.encounters.ENC_OSSUARY_BOSS.rank,
    {
      ...Ossuary.encounters.ENC_OSSUARY_BOSS.combat,
      finalHpBps: openingBalanceRegionEfDefinition.bossHpBps.ENC_OSSUARY_BOSS,
      finalAttackBps: openingBalanceRegionEfDefinition.bossAttackBps.ENC_OSSUARY_BOSS,
      finalDefBps: openingBalanceRegionEfDefinition.bossDefBps.ENC_OSSUARY_BOSS,
    },
    NECROMANCE_OPENING_REGION_EF_VERSION,
  );
  assert.deepEqual({ maxHp: fBoss.maxHp, atk: fBoss.atk, def: fBoss.def }, { maxHp: 6848, atk: 352, def: 153 });

  // 3. New 1.16.0 save starts with E/F locked and upgrades cleanly within lineage (1.16.0 -> 1.20.0 -> 1.9.0)
  const fresh = new Run();
  fresh.s = createNecromanceGame({ ...initial, worldId: 'REGION_EF_STATUS', rulesetVersion: NECROMANCE_OPENING_REGION_EF_VERSION });
  assert.equal(getNecromanceCollapsedBarracksStatus(fresh.s).boardVersion, NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION);
  assert.equal(getNecromanceCollapsedBarracksStatus(fresh.s).available, false);
  assert.equal(getNecromanceInnerOssuaryStatus(fresh.s).boardVersion, NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION);
  assert.equal(getNecromanceInnerOssuaryStatus(fresh.s).available, false);
  rejectsUnchanged(fresh, { kind: 'OPENING_ENTER_AREA', areaId: Barracks.id }, /OPENING_AREA_UNAVAILABLE/);
  rejectsUnchanged(fresh, { kind: 'OPENING_ENTER_AREA', areaId: Ossuary.id }, /OPENING_AREA_UNAVAILABLE/);
  assert.equal(R.binding(NECROMANCE_OPENING_REGION_EF_VERSION).rulesetVersion, 'NB-SUPPLY-CONTACT-1.16.0');
  assert.equal(R.binding(NECROMANCE_CAMPAIGN_REGION_EF_VERSION).rulesetVersion, 'NB-CAMPAIGN-ENTRY-1.20.0');
  assert.equal(R.binding(NECROMANCE_EQUIPMENT_REGION_EF_VERSION).rulesetVersion, 'NB-EQUIPMENT-1.9.0');
  assert.deepEqual(decodeNecromanceSave(fresh.s), fresh.s);
});

test('Region G (1.17.0/1.21.0/1.10.0) isolates 1.15.0/1.16.0 lineages, unlocks G after F return, verifies enemy-only boss, enemy guard + mid-guard save/resume, and versioned region clear', () => {
  // 1. Legacy 1.15.0 and 1.16.0 do not auto-migrate, cannot enter G, and reject cross-lineage upgrades into 1.17.0
  for (const oldVer of [NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_REGION_EF_VERSION]) {
    const legacy = new Run();
    legacy.s = createNecromanceGame({ ...initial, worldId: 'LEGACY_G_GUARD_' + oldVer.replace(/\./g, '_'), rulesetVersion: oldVer });
    assert.equal(getNecromanceExecutionHallStatus(legacy.s).available, false);
    assert.equal(getNecromanceRegionClear(legacy.s), undefined);
    rejectsUnchanged(legacy, { kind: 'OPENING_ENTER_AREA', areaId: ExecutionHall.id }, /OPENING_AREA_UNAVAILABLE/);
    rejectsUnchanged(legacy, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_REGION_G_VERSION }, /UNSUPPORTED_UPGRADE/);
    assert.deepEqual(decodeNecromanceSave(legacy.s), legacy.s);
  }

  // 2. Full A -> B -> C -> D -> E -> F -> G -> Return route on 1.17.0
  const r = new Run();
  r.s = createNecromanceGame({ worldId: 'REGION_G_FULL_ROUTE', seed: 132, rulesetVersion: NECROMANCE_OPENING_REGION_G_VERSION });
  assert.equal(getNecromanceExecutionHallStatus(r.s).boardVersion, NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION);
  assert.equal(getNecromanceExecutionHallStatus(r.s).available, false);
  rejectsUnchanged(r, { kind: 'OPENING_ENTER_AREA', areaId: ExecutionHall.id }, /OPENING_AREA_UNAVAILABLE/);

  const clearBody = (choice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL') => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) {
      const pick = choice === 'ACQUIRE' && r.s.ownership.ownedIds.length < 3 ? 'ACQUIRE' : 'MATERIAL';
      r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: pick });
    }
  };
  const prepareBase = () => {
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
    if (r.s.rules.rulesetVersion === NECROMANCE_EQUIPMENT_REGION_G_VERSION && r.s.inventory.equipment) {
      const rarityRules = NecromanceEquipmentRules.snapshot().rarityRules;
      while (true) {
        const eq = r.s.inventory.equipment;
        const wallet = r.s.inventory.wallet;
        const next = Object.values(eq.equipped)
          .map(id => eq.items.find(i => i.id === id)!)
          .flatMap(item => {
            const cost = item.plusLevel < rarityRules[item.rarity].maxPlus
              ? NecromanceEquipmentRules.upgradeCost(item)
              : openingShopCappedRebuildCost(r.s, item);
            return cost && cost.col <= wallet.col && cost.remnants <= wallet.researchRemnants ? [{ item, cost }] : [];
          })
          .sort((a, b) => a.cost.remnants - b.cost.remnants || a.cost.col - b.cost.col || a.item.slot.localeCompare(b.item.slot))[0];
        if (!next) break;
        r.send({ kind: 'UPGRADE_ITEM', itemId: next.item.id });
      }
    }
  };
  const useMedicineIfNeeded = () => {
    const contact = projectNecromanceWorld(r.s).contact;
    if (contact && contact.medicine > 0 && contact.treatment > 0) r.send({ kind: 'WORLD_USE_MEDICINE' });
  };
  const stepAll = (...tiles: string[]) => { for (const tileId of tiles) r.send({ kind: 'OPENING_BOARD_STEP', tileId }); };

  // Area A (5 rounds to reach guardian + campaign connection)
  r.move('D1_ENTRY');
  stepAll('wolf'); r.finishBattle(); clearBody('ACQUIRE');
  stepAll('refuge');
  r.send({ kind: 'TRAIN', lessonId: 'HERO' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  if (r.s.ownership.ownedIds.length) r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
  r.send({ kind: 'RECOVER' });
  stepAll('barracks'); r.finishBattle(); clearBody('ACQUIRE');
  stepAll('bridge', 'exit');
  for (let round = 2; round <= 5; round++) {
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
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_REGION_G_VERSION);
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_REGION_G_VERSION });
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_REGION_G_VERSION);

  // Area B (5 rounds)
  for (let round = 1; round <= 5; round++) {
    prepareBase(); r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
    stepAll('sluice_approach_east', 'sluice_patrol'); r.finishBattle(); clearBody();
    stepAll('sluice_drain_walk', 'sluice_cabinet', 'sluice_sluicegate');
    if (round === 5) { useMedicineIfNeeded(); stepAll('sluice_boss'); r.finishBattle(); }
    stepAll('sluice_exit');
  }
  // Area C (5 rounds)
  for (let round = 1; round <= 5; round++) {
    prepareBase(); r.send({ kind: 'OPENING_ENTER_AREA', areaId: Guardhouse.id });
    stepAll('guardhouse_tracks', 'guardhouse_watchpost'); r.finishBattle(); clearBody();
    stepAll('guardhouse_courtyard');
    if (round === 1) stepAll('guardhouse_stone_bench', 'guardhouse_aid_box');
    else { stepAll('guardhouse_narrow_alley'); r.finishBattle(); clearBody(); stepAll('guardhouse_locked_store'); }
    stepAll('guardhouse_front');
    if (round === 5) { useMedicineIfNeeded(); stepAll('guardhouse_boss'); r.finishBattle(); }
    stepAll('guardhouse_exit');
  }
  // Area D (5 rounds)
  for (let round = 1; round <= 5; round++) {
    prepareBase(); r.send({ kind: 'OPENING_ENTER_AREA', areaId: BellTower.id });
    stepAll('c_approach', 'c_front_gate'); r.finishBattle(); clearBody();
    if (round === 5) {
      stepAll('c_aidbox', 'c_mid_plaza', 'c_back_entrance', 'c_back_plaque2'); r.finishBattle(); clearBody();
      stepAll('c_back_ossuary', 'c_top_front'); useMedicineIfNeeded();
      stepAll('c_boss'); r.finishBattle();
    } else {
      stepAll('c_plaque1', 'c_mid_plaza', 'c_front_landing', 'c_plaque3', 'c_front_store', 'c_top_front');
    }
    stepAll('c_exit');
  }
  // Area E (5 rounds)
  for (let round = 1; round <= 5; round++) {
    prepareBase(); r.send({ kind: 'OPENING_ENTER_AREA', areaId: Barracks.id });
    stepAll('barracks_survey', 'barracks_fight'); r.finishBattle(); clearBody();
    stepAll('barracks_trace');
    if (round === 1) stepAll('barracks_med', 'barracks_exit');
    else if (round === 3) { stepAll('barracks_direct'); r.finishBattle(); clearBody(); stepAll('barracks_banner', 'barracks_gate', 'barracks_exit'); }
    else {
      stepAll('barracks_med', 'barracks_rest', 'barracks_rear'); r.finishBattle(); clearBody();
      stepAll('barracks_gate');
      if (round === 5) { useMedicineIfNeeded(); stepAll('barracks_boss'); r.finishBattle(); }
      stepAll('barracks_exit');
    }
  }
  // Area F (5 rounds) — verify G stays locked until F boss defeat AND return to B0
  for (let round = 1; round <= 5; round++) {
    prepareBase(); r.send({ kind: 'OPENING_ENTER_AREA', areaId: Ossuary.id });
    stepAll('ossuary_survey', 'ossuary_fight'); r.finishBattle(); clearBody();
    stepAll('ossuary_trace');
    if (round === 1) stepAll('ossuary_med', 'ossuary_exit');
    else if (round === 3) { stepAll('ossuary_direct'); r.finishBattle(); clearBody(); stepAll('ossuary_ward'); r.finishBattle(); clearBody(); stepAll('ossuary_banner', 'ossuary_gate', 'ossuary_exit'); }
    else {
      stepAll('ossuary_med', 'ossuary_rest', 'ossuary_rear'); r.finishBattle(); clearBody();
      stepAll('ossuary_gate');
      if (round === 5) {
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
  const oppCountBeforeBoss = r.s.ownership.opportunities.length;
  const colBeforeBoss = r.s.inventory.wallet.col;
  const xpBeforeBoss = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
  stepAll('execution_boss');
  const battle = r.s.combat!;
  assert.equal(battle.definition.maxHp, 9270);
  assert.equal(battle.definition.atk, 416);
  assert.equal(battle.definition.def, 102);
  assert.equal(battle.definition.agi, 8);
  assert.deepEqual(battle.definition.enemyTarget, { kind: 'ENEMY_ONLY', enemyId: 'NRE_ABYSSAL_EXECUTIONER' });
  assert.ok(battle.control?.enemyGuard);
  assert.equal(battle.control?.metrics.enemyGuardPrevented, 0);

  // Verify ally guard (NRA_HERO_DEFEND) increases total metrics.prevented WITHOUT increasing metrics.enemyGuardPrevented
  {
    const branchStart = structuredClone(r.s);
    let bs = branchStart;
    let bseq = 0;
    const sendBranch = (operation: Operation) => {
      bs = applyNecromanceCommand(bs, {
        producerId: 'REGION_G_GUARD_SPLIT',
        actionSeq: ++bseq,
        commandId: 'RG_SPLIT_' + bseq,
        expectedRevision: bs.revision,
        operation,
      }).save;
    };
    let heroDefended = false;
    let observedAllyPreventedOnly = false;
    for (let step = 0; step < 30 && bs.combat?.phase !== 'SETTLED'; step++) {
      const b = bs.combat!;
      const ctrl = b.control!;
      const heroId = bs.identity.protagonistId;
      if (b.phase === 'WAITING_INPUT') {
        if (!heroDefended) {
          sendBranch({ kind: 'ACT', abilityId: 'NRA_HERO_DEFEND', targetId: heroId });
          heroDefended = true;
        } else {
          sendBranch({ kind: 'ACT', abilityId: 'NRA_HERO_DEFEND', targetId: heroId });
        }
      } else {
        const prevTotal = ctrl.metrics.prevented;
        const prevEnemyGuard = ctrl.metrics.enemyGuardPrevented ?? 0;
        const activeActor = b.participants.find(p => p.id === b.activeId)!;
        sendBranch({ kind: 'ADVANCE' });
        if (activeActor.role === 'ENEMY') {
          const nextTotal = bs.combat!.control!.metrics.prevented;
          const nextEnemyGuard = bs.combat!.control!.metrics.enemyGuardPrevented ?? 0;
          if (nextTotal > prevTotal) {
            assert.equal(nextEnemyGuard, prevEnemyGuard, 'Ally guard mitigation must not be counted in enemyGuardPrevented');
            observedAllyPreventedOnly = true;
            break;
          }
        }
      }
    }
    assert.equal(observedAllyPreventedOnly, true, 'Must observe ally guard mitigation separate from enemyGuardPrevented');
  }

  // 4. Step battle manually to observe ENEMY_GUARD activation, mid-guard save/resume, reduced damage (>0), expiry, and HEAVY windup
  const startSeq = r.s.events.nextSeq;
  let observedGuardActive = false;
  let observedMidGuardReplay = false;
  let observedGuardedHit = false;
  let observedGuardExpired = false;
  let observedPostGuardHeavy = false;
  let guardStepGuard = 0;
  while (r.s.combat!.phase !== 'SETTLED') {
    if (++guardStepGuard > 300) throw new Error('REGION_G_BOSS_NON_TERMINATION');
    const s = r.s, b = s.combat!, ctrl = b.control!, hero = s.identity.protagonistId;
    const enemy = b.participants.find(p => p.role === 'ENEMY')!;
    if (ctrl.enemyGuard?.active && !observedGuardActive) {
      observedGuardActive = true;
      assert.equal(ctrl.enemyGuard.active.reductionBps, openingBalanceRegionGDefinition.bossGuard.ENC_EXECUTION_HALL_BOSS.reductionBps);
      assert.equal(ctrl.enemyGuard.active.expiresAtCount - ctrl.enemyGuard.active.startedAtCount, openingBalanceRegionGDefinition.bossGuard.ENC_EXECUTION_HALL_BOSS.durationCounts);
      // Save & resume mid-guard must reproduce active guard, expiresAtCount, nextActionStep, and enemyIntent byte-for-byte
      const encoded = encodeNecromanceSave(s);
      const resumed = decodeNecromanceSave(encoded);
      assert.deepEqual(resumed.combat?.control?.enemyGuard, ctrl.enemyGuard);
      assert.deepEqual(resumed.combat?.control?.enemyIntent, ctrl.enemyIntent);
      observedMidGuardReplay = true;
    }
    const prevEnemyGuardPrevented = ctrl.metrics.enemyGuardPrevented ?? 0;
    const wasGuarding = Boolean(ctrl.enemyGuard?.active && ctrl.enemyGuard.active.expiresAtCount > b.count);
    const seqBefore = s.events.nextSeq;
    if (b.phase === 'AUTO_PENDING') {
      r.send({ kind: 'ADVANCE' });
    } else {
      const intent = ctrl.enemyIntent;
      let abilityId = 'NRA_HERO_ATTACK', targetId = enemy.id;
      if (intent && b.count >= ctrl.interruptImmuneUntil && !abilityUnavailable(s, hero, 'NRA_BIND', enemy.id)) abilityId = 'NRA_BIND';
      else if (intent && !abilityUnavailable(s, hero, 'NRA_HERO_GUARD', intent.targetId)) { abilityId = 'NRA_HERO_GUARD'; targetId = intent.targetId; }
      else if (!wasGuarding && !abilityUnavailable(s, hero, 'NRA_HERO_BREAK', enemy.id) && s.inventory.resourcesByOwner[hero].sp >= 35) abilityId = 'NRA_HERO_BREAK';
      r.send({ kind: 'ACT', abilityId, targetId });
    }
    const newEvents = r.s.events.outbox.filter(e => e.seq >= seqBefore);
    if (wasGuarding && (r.s.combat!.control!.metrics.enemyGuardPrevented ?? 0) > prevEnemyGuardPrevented) {
      const hitEv = newEvents.find(e => e.kind === 'ACTION_RESOLVED' && e.payload.targetId === enemy.id && typeof e.payload.damage === 'number');
      if (hitEv) {
        assert.ok((hitEv.payload.damage as number) >= 1, 'Guarded hit must still deal >= 1 damage');
        observedGuardedHit = true;
      }
    }
    if (newEvents.some(e => e.kind === 'ENEMY_GUARD_EXPIRED')) {
      observedGuardExpired = true;
      const expEv = newEvents.find(e => e.kind === 'ENEMY_GUARD_EXPIRED')!;
      assert.ok((expEv.payload.count as number) >= (expEv.payload.expiredAtCount as number));
    }
    if (observedGuardExpired && newEvents.some(e => e.kind === 'ENEMY_PREPARED' && e.payload.kind === 'HEAVY')) {
      observedPostGuardHeavy = true;
    }
  }
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  assert.equal(observedGuardActive, true, 'ENEMY_GUARD must activate');
  assert.equal(observedMidGuardReplay, true, 'Mid-guard save/resume must succeed');
  assert.equal(observedGuardedHit, true, 'Hit during ENEMY_GUARD must reduce damage while dealing >= 1');
  assert.equal(observedGuardExpired, true, 'ENEMY_GUARD must expire');
  assert.equal(observedPostGuardHeavy, true, 'HEAVY windup must begin after ENEMY_GUARD expires');
  assert.ok(r.s.events.outbox.some(e => e.seq >= startSeq && e.kind === 'ACTION_RESOLVED' && e.payload.abilityId === 'ENEMY_GUARD'));

  // 5. Verify no body opportunity, normal XP/Col settlement, depth-1 cap (<= 4500), and regionClear deferred until return
  assert.equal(r.s.ownership.opportunities.length, oppCountBeforeBoss, 'Enemy-only boss must not drop a body opportunity');
  assert.ok(r.s.inventory.wallet.col > colBeforeBoss, 'Boss must grant Col');
  const xpAfterBoss = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
  assert.equal(xpAfterBoss - xpBeforeBoss, 200, 'First kill of G boss grants 200 XP');
  assert.ok(xpAfterBoss <= 4500, `Cumulative XP ${xpAfterBoss} must fit within Depth 1 cap (4500)`);
  assert.equal(getNecromanceRegionClear(r.s), undefined, 'Region clear is recorded only upon return to base');

  // 6. Return to B0 -> versioned region clear recorded + projected in results + survives save/resume
  stepAll('execution_exit');
  assert.equal(r.s.expedition.siteId, 'B0');
  const clearRec = getNecromanceRegionClear(r.s, 'NR_FALLEN_CAPITAL');
  assert.ok(clearRec, 'Region clear must be recorded after returning from G boss defeat');
  assert.equal(clearRec.version, NECROMANCE_REGION_COMPLETION_VERSION);
  assert.equal(clearRec.regionId, 'NR_FALLEN_CAPITAL');
  assert.equal(clearRec.regionLabel, '陥没した王都');
  assert.equal(clearRec.areaId, 'EXECUTION_HALL');
  assert.equal(clearRec.bossEncounterId, 'ENC_EXECUTION_HALL_BOSS');
  assert.equal(clearRec.boardVersion, NECROMANCE_EXECUTION_HALL_BOARD_V1_VERSION);
  const returnRouteEvent = r.s.events.outbox.find(e => e.eventId === clearRec.returnEventId);
  assert.ok(returnRouteEvent, 'returnEventId must match an emitted event in outbox');
  assert.equal(returnRouteEvent.kind, 'ROUTE_REACHED');
  assert.equal(returnRouteEvent.payload.destinationId, 'B0');
  assert.notEqual(clearRec.returnEventId, returnRouteEvent.payload.resultId);
  const regionClearedEvent = r.s.events.outbox.find(e => e.kind === 'REGION_CLEARED' && e.payload.regionId === 'NR_FALLEN_CAPITAL');
  assert.ok(regionClearedEvent);
  assert.equal(regionClearedEvent.payload.returnEventId, returnRouteEvent.eventId);
  assert.equal('firstClear' in regionClearedEvent.payload, false);
  const results = projectNecromanceResults(r.s);
  const lastJourney = results.journeys.at(-1);
  assert.equal(lastJourney?.regionFirstClear, true);
  assert.equal(lastJourney?.regionCleared?.regionLabel, '陥没した王都');
  const finalDecoded = decodeNecromanceSave(encodeNecromanceSave(r.s));
  assert.deepEqual(finalDecoded, r.s);
  assert.deepEqual(getNecromanceRegionClear(finalDecoded), clearRec);
});

test('exploration stage 4: Q1-Q4 cross-area quest chain (sidepath treasure + elite hunt), sortie/previous gating, disappearing tiles, Cardinal elite scaling and save replay', () => {
  const r = new Run();
  r.s = createNecromanceGame({
    worldId: 'EXPLORATION_STAGE4_CHAIN',
    seed: 42,
    rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION,
  });
  const clearBody = (choice: 'ACQUIRE' | 'MATERIAL' | 'PASS' = 'MATERIAL') => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
  };
  const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
  const enterRoadV2 = () => r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION });
  const enterSluiceV3 = () => r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION });
  const reqById = (id: string) => getNecromanceOpeningRequests(r.s).find(req => req.id === id);

  // Sortie 1 of Area A V2: Q1 (minSortie: 2) is NOT available yet
  enterRoadV2();
  assert.equal(getNecromanceOpeningBoard(r.s)?.boardVersion, NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION);
  step('wolf'); r.finishBattle(); clearBody('ACQUIRE');
  step('refuge');
  r.send({ kind: 'TRAIN', lessonId: 'HERO' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  if (r.s.ownership.ownedIds.length) r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
  r.send({ kind: 'RECOVER' });
  step('barracks'); r.finishBattle(); clearBody('MATERIAL');
  step('bridge'); step('exit');
  assert.equal(reqById(necromanceRoadSidepathRules.id)?.status, 'LOCKED', 'Q1 must stay locked after Area A sortie 1');
  assert.equal(reqById(necromanceRoadSidepathRules.id)?.unlockConditionText, '崩落街道をあと1周すると受けられる');
  rejectsUnchanged(r, { kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceRoadSidepathRules.id }, /OPENING_REQUEST_UNAVAILABLE/);
  assert.equal(reqById(necromanceSluiceEliteHuntRules.id), undefined);
  assert.equal(reqById(necromanceRoadEliteHuntRules.id), undefined);
  assert.equal(reqById(necromanceSluiceSidepathRules.id), undefined);

  // Sortie 2 of Area A V2: complete 2nd sortie (also collect canal clue + return) -> Q1 unlocks!
  for (const id of r.s.ownership.deployedIds) {
    if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
  }
  enterRoadV2();
  step('wolf'); r.finishBattle(); clearBody('MATERIAL');
  step('refuge'); r.send({ kind: 'RECOVER' });
  step('canal'); step('chapel'); step('exit');
  assert.equal(reqById(necromanceRoadSidepathRules.id)?.status, 'AVAILABLE', 'Q1 must unlock at Area A sortie >= 2');
  assert.equal(reqById(necromanceSluiceEliteHuntRules.id), undefined, 'Q2 must remain locked before Q1 completion');

  // Accept Q1 -> enter Area A V2 (sortie 3): side-path + medicine treasure tiles appear branching from refuge
  r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceRoadSidepathRules.id });
  assert.equal(reqById(necromanceRoadSidepathRules.id)?.status, 'ACCEPTED');
  enterRoadV2();
  step('wolf'); r.finishBattle(); clearBody('MATERIAL');
  step('refuge'); r.send({ kind: 'RECOVER' });
  const boardQ1 = getNecromanceOpeningBoard(r.s)!;
  assert.ok(boardQ1.next.includes('road_side_path'), 'refuge must connect to Q1 side-path tile');
  const q1SideTile = boardQ1.tiles.find(t => t.id === 'road_side_path');
  const q1TreasureTile = boardQ1.tiles.find(t => t.id === 'road_side_treasure');
  assert.equal(q1SideTile?.request, true);
  assert.equal(q1SideTile?.requestKind, 'SIDEPATH');
  assert.equal(q1TreasureTile?.request, true);
  assert.equal(q1TreasureTile?.requestKind, 'TREASURE');
  assert.equal(q1TreasureTile?.pickupItem, 'MEDICINE');

  // Traverse Q1 side-path -> treasure (medicine +1, XP granted, Q1 completed)
  const medBeforeQ1 = projectNecromanceWorld(r.s).contact!.medicine;
  const xpBeforeQ1 = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
  step('road_side_path');
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.next, ['road_side_treasure']);
  step('road_side_treasure');
  assert.equal(projectNecromanceWorld(r.s).contact!.medicine, medBeforeQ1 + 1);
  const xpAfterQ1 = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
  assert.equal(xpAfterQ1 - xpBeforeQ1, necromanceRoadSidepathRules.rewardXp);
  assert.equal(reqById(necromanceRoadSidepathRules.id)?.status, 'COMPLETED');
  assert.equal(getNecromanceOpeningBoard(r.s)?.observation, necromanceRoadSidepathRules.completionText);
  step('exit');

  // Q2 unlocks immediately upon Q1 completion; before Old Sluice opens on the map, destinationAvailable must be false with area unlock text
  const q2BeforeSluice = reqById(necromanceSluiceEliteHuntRules.id);
  assert.equal(q2BeforeSluice?.status, 'AVAILABLE', 'Q2 must unlock after Q1 completion');
  assert.equal(q2BeforeSluice?.areaId, 'OLD_SLUICE');
  assert.equal(getNecromanceOldSluiceStatus(r.s).available, false);
  assert.equal(q2BeforeSluice?.destinationAvailable, false, 'Q2 destination must report unavailable while Old Sluice is not yet on the map');
  assert.equal(q2BeforeSluice?.destinationUnlockText, '崩落街道を突破して帰還すると行ける');
  assert.equal(reqById(necromanceRoadEliteHuntRules.id), undefined, 'Q3 must remain locked before Q2 completion');

  // Re-enter Area A V2 (sortie 4) -> Q1 tiles must be gone! Also farm/clear Guardian so Area B unlocks
  enterRoadV2();
  assert.equal(getNecromanceOpeningBoard(r.s)!.tiles.some(t => t.id === 'road_side_path' || t.id === 'road_side_treasure'), false, 'Completed Q1 tiles must disappear');
  step('wolf'); r.finishBattle(); clearBody('MATERIAL');
  step('refuge'); r.send({ kind: 'RECOVER' });
  step('wagon'); step('cistern'); step('exit');

  while (!getNecromanceOpeningBoard(r.s)?.unlocked) {
    enterRoadV2();
    step('wolf'); r.finishBattle(); clearBody('MATERIAL');
    step('refuge'); r.send({ kind: 'RECOVER' });
    step('barracks'); r.finishBattle(); clearBody('MATERIAL');
    if (getNecromanceOpeningBoard(r.s)?.unlocked) {
      step('bridge');
      step('deepest'); r.finishBattle();
      step('exit');
      break;
    }
    step('bridge'); step('exit');
  }
  if (!getNecromanceOldSluiceStatus(r.s).available) {
    enterRoadV2();
    step('wolf'); r.finishBattle(); clearBody('MATERIAL');
    step('refuge'); r.send({ kind: 'RECOVER' });
    step('wagon'); step('cistern');
    step('deepest'); r.finishBattle();
    step('exit');
  }
  assert.equal(getNecromanceOldSluiceStatus(r.s).available, true);
  assert.equal(reqById(necromanceSluiceEliteHuntRules.id)?.destinationAvailable, true, 'Q2 destination must become available once Old Sluice opens on the map');
  assert.equal(reqById(necromanceSluiceEliteHuntRules.id)?.destinationUnlockText, undefined);

  // Accept Q2 -> enter Area B V3 (sortie 1): elite slime tile appears branching from sluice_drain_walk
  for (const id of r.s.ownership.deployedIds) {
    if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
  }
  r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceSluiceEliteHuntRules.id });
  enterSluiceV3();
  assert.equal(getNecromanceOpeningBoard(r.s)?.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION);
  step('sluice_approach_east');
  step('sluice_patrol'); r.finishBattle(); clearBody('MATERIAL');
  step('sluice_drain_walk');
  const boardQ2 = getNecromanceOpeningBoard(r.s)!;
  assert.ok(boardQ2.next.includes('sluice_elite_nest'), 'sluice_drain_walk must connect to Q2 elite tile');
  const q2Tile = boardQ2.tiles.find(t => t.id === 'sluice_elite_nest');
  assert.equal(q2Tile?.request, true);
  assert.equal(q2Tile?.requestKind, 'ELITE');
  const q2Preview = getNecromanceOpeningBoard(r.s, undefined, 'sluice_elite_nest')?.stepPreview;
  assert.equal(q2Preview?.elite, true);

  // Fight Q2 elite slime -> verify exact Cardinal ELITE + quest combat tuning AND stacked combat + request XP
  const q2CombatXp = resolveOpeningGrowthReward(necromanceSluiceEliteHuntRules.encounter.id, false);
  assert.equal(q2CombatXp, 85);
  let xpBeforeQ2Win = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
  step('sluice_elite_nest');
  const expectedQ2 = R.encounter(1, 'NRS_SLIME', 'ELITE', necromanceSluiceEliteHuntRules.combat, r.s.rules.rulesetVersion);
  assert.equal(r.s.combat!.definition.speciesId, 'NRS_SLIME');
  assert.equal(r.s.combat!.definition.rank, 'ELITE');
  assert.equal(r.s.combat!.definition.maxHp, expectedQ2.maxHp);
  assert.equal(r.s.combat!.definition.atk, expectedQ2.atk);
  assert.equal(r.s.combat!.definition.xp, q2CombatXp);
  r.finishBattle(); clearBody('MATERIAL');
  if (r.s.combat!.outcome === 'VICTORY') {
    const xpAfterQ2Win = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
    assert.equal(xpAfterQ2Win - xpBeforeQ2Win, q2CombatXp + necromanceSluiceEliteHuntRules.rewardXp, 'Q2 must grant both combat XP and request completion XP');
    assert.equal(reqById(necromanceSluiceEliteHuntRules.id)?.status, 'COMPLETED');
    step('sluice_exit');
  } else {
    assert.equal(reqById(necromanceSluiceEliteHuntRules.id)?.status, 'ACCEPTED');
    for (let retry = 0; retry < 3 && reqById(necromanceSluiceEliteHuntRules.id)?.status !== 'COMPLETED'; retry++) {
      for (const id of r.s.ownership.deployedIds) {
        if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
      }
      enterSluiceV3();
      step('sluice_approach_west'); step('sluice_shell_nest'); r.finishBattle(); clearBody('MATERIAL');
      step('sluice_drain_walk');
      xpBeforeQ2Win = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
      step('sluice_elite_nest'); r.finishBattle(); clearBody('MATERIAL');
      if (reqById(necromanceSluiceEliteHuntRules.id)?.status === 'COMPLETED') {
        const xpAfterQ2Win = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
        assert.equal(xpAfterQ2Win - xpBeforeQ2Win, q2CombatXp + necromanceSluiceEliteHuntRules.rewardXp, 'Q2 must grant both combat XP and request completion XP');
        step('sluice_exit');
      }
    }
  }
  assert.equal(reqById(necromanceSluiceEliteHuntRules.id)?.status, 'COMPLETED', 'Q2 must complete on victory');
  const q2ReturnJourney = projectNecromanceResults(r.s).journeys.at(-1)!;
  assert.equal(q2ReturnJourney.status, 'RETURNED');
  const requestGrant = q2ReturnJourney.additionalGrowth?.flatMap(row => row.grants).find(g => g.track === 'HERO');
  assert.ok(requestGrant);
  const totalXp = (g: {level: number; xp: number}) => CardinalProgressionRules.cumulativeXp(g.level) + g.xp;
  assert.equal(totalXp(requestGrant.after) - totalXp(requestGrant.before) + requestGrant.discardedXp,
    necromanceSluiceEliteHuntRules.rewardXp);
  assert.equal(q2ReturnJourney.bossDefeated, undefined, 'Defeating Q2 ELITE request must not mark bossDefeated');
  assert.ok(q2ReturnJourney.completedRequests?.includes(necromanceSluiceEliteHuntRules.title));
  const guardianJourney = projectNecromanceResults(r.s).journeys.find(j => j.areaFirstClear);
  assert.equal(guardianJourney?.bossDefeated, true, 'Canonical Area A boss defeat must still mark bossDefeated');

  // Re-enter Area B V3 -> Q2 elite tile must be gone
  for (const id of r.s.ownership.deployedIds) {
    if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
  }
  enterSluiceV3();
  assert.equal(getNecromanceOpeningBoard(r.s)!.tiles.some(t => t.id === 'sluice_elite_nest'), false, 'Completed Q2 tile must disappear');
  step('sluice_approach_west'); step('sluice_warehouse'); step('sluice_ditch'); step('sluice_valve_room'); step('sluice_exit');

  // Q3 unlocks after Q2 completion + Area A sortie >= 3
  assert.equal(reqById(necromanceRoadEliteHuntRules.id)?.status, 'AVAILABLE', 'Q3 must unlock after Q2 + Area A sortie >= 3');
  assert.equal(reqById(necromanceSluiceSidepathRules.id), undefined, 'Q4 must remain locked before Q3 completion');

  // Accept Q3 -> enter Area A V2 -> elite wolf tile appears branching from wagon
  r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceRoadEliteHuntRules.id });
  enterRoadV2();
  step('wolf'); r.finishBattle(); clearBody('MATERIAL');
  step('refuge'); r.send({ kind: 'RECOVER' });
  step('wagon');
  const boardQ3 = getNecromanceOpeningBoard(r.s)!;
  assert.ok(boardQ3.next.includes('road_elite_lair'), 'wagon must connect to Q3 elite tile');
  const q3Tile = boardQ3.tiles.find(t => t.id === 'road_elite_lair');
  assert.equal(q3Tile?.request, true);
  assert.equal(q3Tile?.requestKind, 'ELITE');
  const q3CombatXp = resolveOpeningGrowthReward(necromanceRoadEliteHuntRules.encounter.id, false);
  assert.equal(q3CombatXp, 140);
  const xpBeforeQ3Win = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
  step('road_elite_lair');
  const expectedQ3 = R.encounter(1, 'NRS_WOLF', 'ELITE', necromanceRoadEliteHuntRules.combat, r.s.rules.rulesetVersion);
  assert.equal(r.s.combat!.definition.speciesId, 'NRS_WOLF');
  assert.equal(r.s.combat!.definition.rank, 'ELITE');
  assert.equal(r.s.combat!.definition.maxHp, expectedQ3.maxHp);
  assert.equal(r.s.combat!.definition.atk, expectedQ3.atk);
  assert.equal(r.s.combat!.definition.xp, q3CombatXp);
  r.finishBattle(); clearBody('MATERIAL');
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  const xpAfterQ3Win = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
  assert.equal(xpAfterQ3Win - xpBeforeQ3Win, q3CombatXp + necromanceRoadEliteHuntRules.rewardXp, 'Q3 must grant both combat XP and request completion XP');
  assert.equal(reqById(necromanceRoadEliteHuntRules.id)?.status, 'COMPLETED');
  step('exit');
  const q3ReturnJourney = projectNecromanceResults(r.s).journeys.at(-1)!;
  assert.equal(q3ReturnJourney.status, 'RETURNED');
  assert.equal(q3ReturnJourney.bossDefeated, undefined, 'Defeating Q3 ELITE request must not mark bossDefeated');
  assert.ok(q3ReturnJourney.completedRequests?.includes(necromanceRoadEliteHuntRules.title));

  // Q3 elite victory may disperse the deployed undead; reconstruct before departing again
  for (const id of r.s.ownership.deployedIds) {
    if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
  }

  // Q4 requires Q3 completed + Area B sortie >= 4: verify locked while B sortie < 4, unlocks at sortie 4
  const sluiceEntries = () => r.s.events.outbox.filter(e => e.kind === 'OPENING_BOARD_ENTERED' && e.payload.areaId === 'OLD_SLUICE' && e.payload.tileId === 'sluice_entry').length;
  while (sluiceEntries() < 4) {
    const q4Locked = reqById(necromanceSluiceSidepathRules.id);
    assert.equal(q4Locked?.status, 'LOCKED', 'Q4 must stay locked while Area B sortie < 4');
    assert.equal(q4Locked?.unlockConditionText, `旧水門跡をあと${4 - sluiceEntries()}周すると受けられる`);
    rejectsUnchanged(r, { kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceSluiceSidepathRules.id }, /OPENING_REQUEST_UNAVAILABLE/);
    enterSluiceV3();
    step('sluice_approach_west'); step('sluice_warehouse'); step('sluice_ditch'); step('sluice_valve_room'); step('sluice_exit');
  }
  assert.equal(reqById(necromanceSluiceSidepathRules.id)?.status, 'AVAILABLE', 'Q4 must unlock after Q3 + Area B sortie >= 4');

  // Accept Q4 -> enter Area B V3 -> sidepath + remnant treasure tiles appear branching from sluice_ditch
  r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceSluiceSidepathRules.id });
  enterSluiceV3();
  step('sluice_approach_west'); step('sluice_warehouse'); step('sluice_ditch');
  const boardQ4 = getNecromanceOpeningBoard(r.s)!;
  assert.ok(boardQ4.next.includes('sluice_side_path'), 'sluice_ditch must connect to Q4 side-path tile');
  const q4SideTile = boardQ4.tiles.find(t => t.id === 'sluice_side_path');
  const q4TreasureTile = boardQ4.tiles.find(t => t.id === 'sluice_side_treasure');
  assert.equal(q4SideTile?.request, true);
  assert.equal(q4SideTile?.requestKind, 'SIDEPATH');
  assert.equal(q4TreasureTile?.request, true);
  assert.equal(q4TreasureTile?.requestKind, 'TREASURE');
  assert.equal(q4TreasureTile?.pickupItem, 'REMNANT');

  const remBeforeQ4 = r.s.inventory.wallet.researchRemnants;
  const xpBeforeQ4 = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
  step('sluice_side_path');
  assert.deepEqual(getNecromanceOpeningBoard(r.s)?.next, ['sluice_side_treasure']);
  step('sluice_side_treasure');
  assert.equal(r.s.inventory.wallet.researchRemnants, remBeforeQ4 + 1);
  const xpAfterQ4 = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
  assert.equal(xpAfterQ4 - xpBeforeQ4, necromanceSluiceSidepathRules.rewardXp);
  assert.equal(reqById(necromanceSluiceSidepathRules.id)?.status, 'COMPLETED');
  step('sluice_exit');

  // Re-enter Area B V3 -> Q4 tiles must disappear
  enterSluiceV3();
  assert.equal(getNecromanceOpeningBoard(r.s)!.tiles.some(t => t.id === 'sluice_side_path' || t.id === 'sluice_side_treasure'), false, 'Completed Q4 tiles must disappear');
  step('sluice_approach_west'); step('sluice_warehouse'); step('sluice_ditch'); step('sluice_valve_room'); step('sluice_exit');

  // Full deterministic save replay matches byte-for-byte
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
});

test('exploration stage 4: legacy Area A v1 and Area B v2 saves stay on old boards without stage 4 leakage and transition cleanly at B0', () => {
  const r = new Run();
  r.s = createNecromanceGame({
    worldId: 'STAGE4_LEGACY_COMPAT',
    seed: 42,
    rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION,
  });
  const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
  const clearBody = () => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'MATERIAL' });
  };
  // Enter Area A twice WITHOUT boardVersion (legacy V1 behavior)
  r.move('D1_ENTRY');
  assert.equal(getNecromanceOpeningBoard(r.s)?.boardVersion, NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION);
  step('wolf'); r.finishBattle(); clearBody();
  step('refuge'); r.send({ kind: 'RECOVER' });
  step('wagon'); step('cistern'); step('exit');

  r.move('D1_ENTRY');
  step('wolf'); r.finishBattle(); clearBody();
  step('refuge'); r.send({ kind: 'RECOVER' });
  step('barracks'); r.finishBattle(); clearBody();
  step('bridge'); step('exit');

  // On legacy V1 board with >= 2 sorties, Q1 appears as LOCKED with actionable V2 re-entry guidance and cannot be accepted yet
  const legacyV1Reqs = getNecromanceOpeningRequests(r.s);
  assert.deepEqual(legacyV1Reqs.map(req => [req.id, req.status]), [
    [Rescue.id, 'AVAILABLE'],
    [Hunt.id, 'AVAILABLE'],
    [necromanceRoadSidepathRules.id, 'LOCKED'],
  ]);
  assert.equal(
    legacyV1Reqs.find(req => req.id === necromanceRoadSidepathRules.id)?.unlockConditionText,
    '拠点から崩落街道へ出直すと受けられる',
  );
  rejectsUnchanged(r, { kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceRoadSidepathRules.id }, /OPENING_REQUEST_UNAVAILABLE/);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);

  // Transition to Area A V2 at B0 -> preserves sortie count (now 3) and unlocks Q1 cleanly
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION });
  assert.equal(getNecromanceOpeningBoard(r.s)?.boardVersion, NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION);
  step('wolf'); r.finishBattle(); clearBody();
  step('refuge'); r.send({ kind: 'RECOVER' });
  step('wagon'); step('cistern'); step('exit');
  assert.equal(getNecromanceOpeningRequests(r.s).find(req => req.id === necromanceRoadSidepathRules.id)?.status, 'AVAILABLE');
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
});

test('exploration stage 4 review fixes: legacy pre-variety saves entering OLD_SLUICE V3 keep LegacySluiceV2 14-tile board, connect Q2, stack pre-growth combat+quest XP, and keep bossDefeated false', () => {
  for (const legacyVersion of [NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION]) {
    const r = new Run();
    r.s = createNecromanceGame({
      worldId: 'STAGE4_LEGACY_PRE_VARIETY_V3_' + legacyVersion.replaceAll('.', '_'),
      seed: 42,
      rulesetVersion: legacyVersion,
    });
    const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
    const clearBody = (choice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL') => {
      const opp = r.s.ownership.opportunities.find(o => o.choice === null);
      if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
    };

    // Clear Area A on legacy V1 board (2 sorties) to unlock Area B
    r.move('D1_ENTRY');
    step('wolf'); r.finishBattle(); clearBody('ACQUIRE');
    step('refuge');
    r.send({ kind: 'TRAIN', lessonId: 'HERO' });
    r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
    if (r.s.ownership.ownedIds.length) r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
    r.send({ kind: 'RECOVER' });
    step('barracks'); r.finishBattle(); clearBody('MATERIAL');
    step('bridge'); step('exit');

    r.move('D1_ENTRY');
    step('wolf'); r.finishBattle(); clearBody('MATERIAL');
    step('refuge'); r.send({ kind: 'RECOVER' });
    step('canal'); step('chapel');
    step('deepest'); r.finishBattle();
    step('exit');
    assert.equal(getNecromanceOldSluiceStatus(r.s).available, true);

    // UI departs to OLD_SLUICE with boardVersion V3 on legacy pre-variety save:
    // Must route to 14-tile LegacySluiceV2 (NOT 6-tile V1 LegacySluice!)
    r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION });
    const sluiceBoard = getNecromanceOpeningBoard(r.s)!;
    assert.equal(sluiceBoard.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION);
    assert.equal(sluiceBoard.tiles.length, 14, `${legacyVersion} + V3 must render 14-tile LegacySluiceV2 board, not 6-tile V1`);
    assert.ok(sluiceBoard.tiles.some(t => t.id === 'sluice_drain_walk'), 'Must include Q2 entryFrom tile sluice_drain_walk');
    assert.ok(sluiceBoard.tiles.some(t => t.id === 'sluice_ditch'), 'Must include Q4 entryFrom tile sluice_ditch');
    step('sluice_approach_east');
    step('sluice_patrol');
    assert.equal(r.s.story!.encounters[r.s.combat!.encounterId].definitionId, 'NBO_ENCOUNTER_SLUICE_WISP', 'Legacy pre-variety V3 must keep WISP on sluice_patrol');
    r.finishBattle(); clearBody('MATERIAL');
    step('sluice_drain_walk'); step('sluice_valve_room'); step('sluice_exit');

    // Complete Q1 on Area A V2 (sortie 3 >= 2) -> Q2 unlocks
    assert.equal(getNecromanceOpeningRequests(r.s).find(req => req.id === necromanceRoadSidepathRules.id)?.status, 'AVAILABLE');
    r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceRoadSidepathRules.id });
    r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION });
    step('wolf'); r.finishBattle(); clearBody('MATERIAL');
    step('refuge'); r.send({ kind: 'RECOVER' });
    step('road_side_path'); step('road_side_treasure'); step('exit');
    assert.equal(getNecromanceOpeningRequests(r.s).find(req => req.id === necromanceSluiceEliteHuntRules.id)?.status, 'AVAILABLE');

    // Accept Q2 -> enter Area B V3 -> sluice_drain_walk connects to sluice_elite_nest and completes cleanly
    for (const id of r.s.ownership.deployedIds) {
      if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
    }
    r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceSluiceEliteHuntRules.id });
    r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION });
    step('sluice_approach_east');
    step('sluice_patrol'); r.finishBattle(); clearBody('MATERIAL');
    step('sluice_drain_walk');
    const q2Board = getNecromanceOpeningBoard(r.s)!;
    assert.ok(q2Board.next.includes('sluice_elite_nest'), `${legacyVersion} + V3 must connect sluice_drain_walk -> sluice_elite_nest`);
    const xpBeforeQ2 = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
    step('sluice_elite_nest');
    assert.equal(r.s.combat!.definition.speciesId, 'NRS_WISP', 'Pre-variety legacy save substitutes NRS_WISP for Q2 elite');
    const expectedPreGrowthCombatXp = CardinalProgressionRules.enemyXp(1, 'ELITE');
    assert.equal(r.s.combat!.definition.xp, expectedPreGrowthCombatXp);
    r.finishBattle(); clearBody('MATERIAL');
    assert.equal(r.s.combat!.outcome, 'VICTORY');
    const xpAfterQ2 = CardinalProgressionRules.cumulativeXp(r.s.progression.hero.level) + r.s.progression.hero.xp;
    assert.equal(xpAfterQ2 - xpBeforeQ2, expectedPreGrowthCombatXp + necromanceSluiceEliteHuntRules.rewardXp, 'Pre-growth Q2 victory must grant both combat XP and request completion XP');
    assert.equal(getNecromanceOpeningRequests(r.s).find(req => req.id === necromanceSluiceEliteHuntRules.id)?.status, 'COMPLETED');
    step('sluice_exit');

    const journey = projectNecromanceResults(r.s).journeys.at(-1)!;
    assert.equal(journey.bossDefeated, undefined, 'Legacy Q2 elite victory must not set bossDefeated');
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
  }
});

test('stage-4 quest visibility fix: hasNecromanceOpeningBoard tracks history across campaign upgrades and V2 road rules resolve side-path/treasure/elite without legacy fallback', () => {
  const clearBody = (r: Run, choice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL') => {
    const opp = r.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) r.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
  };
  const stepIfBattle = (r: Run, tileId: string, choice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL') => {
    r.send({ kind: 'OPENING_BOARD_STEP', tileId });
    if (r.s.combat && r.s.combat.phase !== 'SETTLED') {
      r.finishBattle();
      clearBody(r, choice);
    }
  };
  const recon = (r: Run) => {
    for (const id of r.s.ownership.deployedIds) {
      if (r.s.actors.undeadById[id].dispersedExpeditionId !== null) r.send({ kind: 'RECONSTRUCT', individualId: id });
    }
  };

  // 1. Pre-board save (NB-SUPPLY-CONTACT-1.1.0): false initially and still false after upgrading directly to campaign
  const preBoard = new Run();
  preBoard.s = createNecromanceGame({ worldId: 'HAS_BOARD_PRE_1_1_0', seed: 42, rulesetVersion: NECROMANCE_OPENING_CYCLE_VERSION });
  assert.equal(hasNecromanceOpeningBoard(preBoard.s), false);
  preBoard.begin();
  preBoard.fight('NBO_ENCOUNTER_FIRST'); clearBody(preBoard, 'ACQUIRE');
  preBoard.move('D1_SAFE');
  preBoard.send({ kind: 'PREPARE', deployedIds: [preBoard.s.ownership.ownedIds[0]], core: 'DOMINION' });
  preBoard.send({ kind: 'RECOVER' });
  preBoard.move('D1_STREET'); preBoard.investigate('SURVEY_STREET');
  preBoard.move('D1_GATE'); preBoard.fight('NBO_ENCOUNTER_GUARDIAN');
  preBoard.investigate('OBSERVE_REMAINS'); preBoard.investigate('LOOK_AROUND'); preBoard.investigate('CONFIRM_PASSAGE');
  preBoard.send({ kind: 'RETURN' });
  preBoard.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: campaignCycleVersionFor(preBoard.s.rules.rulesetVersion) });
  assert.equal(preBoard.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_CYCLE_VERSION);
  assert.equal(hasNecromanceOpeningBoard(preBoard.s), false, 'Pre-board save upgraded directly to campaign must remain false');

  // 2. Bare board save (NB-SUPPLY-CONTACT-1.2.0) upgraded via UPGRADE_EXECUTION (campaignCycleVersionFor): true
  const bareBoard = new Run();
  bareBoard.s = createNecromanceGame({ worldId: 'HAS_BOARD_1_2_0_CAMPAIGN', seed: 42, rulesetVersion: NECROMANCE_OPENING_BOARD_VERSION });
  assert.equal(hasNecromanceOpeningBoard(bareBoard.s), true);
  bareBoard.send({ kind: 'OPENING_BEGIN' });
  bareBoard.move('D1_ENTRY');
  stepIfBattle(bareBoard, 'wolf', 'ACQUIRE');
  bareBoard.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  bareBoard.send({ kind: 'PREPARE', deployedIds: [bareBoard.s.ownership.ownedIds[0]], core: 'DOMINION' });
  bareBoard.send({ kind: 'RECOVER' });
  stepIfBattle(bareBoard, 'wagon'); stepIfBattle(bareBoard, 'cistern'); bareBoard.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  recon(bareBoard);
  bareBoard.move('D1_ENTRY');
  stepIfBattle(bareBoard, 'wolf');
  bareBoard.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' }); bareBoard.send({ kind: 'RECOVER' });
  stepIfBattle(bareBoard, 'canal'); stepIfBattle(bareBoard, 'chapel'); stepIfBattle(bareBoard, 'deepest');
  bareBoard.investigate('OBSERVE_REMAINS'); bareBoard.investigate('LOOK_AROUND'); bareBoard.investigate('CONFIRM_PASSAGE');
  bareBoard.send({ kind: 'RETURN' });
  bareBoard.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: campaignCycleVersionFor(bareBoard.s.rules.rulesetVersion) });
  assert.equal(bareBoard.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_CYCLE_VERSION);
  assert.equal(hasNecromanceOpeningBoard(bareBoard.s), true, 'Board save upgraded via campaignCycleVersionFor must stay true');

  // 3. Pre-board save upgraded via UPGRADE_EXECUTION to 1.4.0 then connected to campaign: true (middle UPGRADE_EXECUTION branch)
  const midUpgrade = new Run();
  midUpgrade.s = createNecromanceGame({ worldId: 'HAS_BOARD_MID_UPGRADE', seed: 42, rulesetVersion: NECROMANCE_OPENING_CYCLE_VERSION });
  midUpgrade.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_REQUEST_VERSION });
  assert.equal(hasNecromanceOpeningBoard(midUpgrade.s), true);
  midUpgrade.move('D1_ENTRY');
  stepIfBattle(midUpgrade, 'wolf', 'ACQUIRE');
  midUpgrade.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  midUpgrade.send({ kind: 'PREPARE', deployedIds: [midUpgrade.s.ownership.ownedIds[0]], core: 'DOMINION' });
  midUpgrade.send({ kind: 'RECOVER' });
  stepIfBattle(midUpgrade, 'wagon'); stepIfBattle(midUpgrade, 'cistern'); midUpgrade.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  recon(midUpgrade);
  midUpgrade.move('D1_ENTRY');
  stepIfBattle(midUpgrade, 'wolf');
  midUpgrade.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' }); midUpgrade.send({ kind: 'RECOVER' });
  stepIfBattle(midUpgrade, 'canal'); stepIfBattle(midUpgrade, 'chapel'); stepIfBattle(midUpgrade, 'deepest');
  midUpgrade.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  assert.equal(midUpgrade.s.receipts.initial.rulesetVersion, NECROMANCE_OPENING_CYCLE_VERSION);
  assert.equal(midUpgrade.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_CYCLE_VERSION);
  assert.equal(hasNecromanceOpeningBoard(midUpgrade.s), true, 'Save upgraded through board version to campaign must stay true');

  // 4. Current-build save (1.19.0) cleared on V1 -> auto-connects NB-CAMPAIGN-ENTRY-1.23.0 -> upgraded to NB-EQUIPMENT-1.12.0:
  //    entering Area A with V2 unlocks Q1 (sortie >= 2), resolves V2 side-path/treasure (Q1) and V2 elite (Q3) without legacy fallback
  const r = new Run();
  r.s = createNecromanceGame({ worldId: 'STAGE4_CAMPAIGN_V2_ROAD', seed: 42, rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION });
  assert.equal(hasNecromanceOpeningBoard(r.s), true);
  const reqById = (id: string) => getNecromanceOpeningRequests(r.s).find(req => req.id === id);

  // Clear Area A on legacy V1 (3 clues + XP gate) so NBO_RETURN auto-connects NB-CAMPAIGN-ENTRY-1.23.0
  r.move('D1_ENTRY');
  stepIfBattle(r, 'wolf', 'ACQUIRE');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'TRAIN', lessonId: 'HERO' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  if (r.s.ownership.ownedIds.length) r.send({ kind: 'PREPARE', deployedIds: [r.s.ownership.ownedIds[0]], core: 'DOMINION' });
  r.send({ kind: 'RECOVER' });
  stepIfBattle(r, 'barracks'); r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' }); r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  recon(r);
  r.move('D1_ENTRY');
  stepIfBattle(r, 'wolf');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' }); r.send({ kind: 'RECOVER' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' }); r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' }); r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  recon(r);
  r.move('D1_ENTRY');
  stepIfBattle(r, 'wolf');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' }); r.send({ kind: 'RECOVER' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' }); r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' }); r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  for (let i = 0; i < 20 && r.s.rules.rulesetVersion === NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION; i++) {
    recon(r);
    r.move('D1_ENTRY');
    stepIfBattle(r, 'wolf');
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' }); r.send({ kind: 'RECOVER' });
    stepIfBattle(r, 'barracks'); r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
    if (getNecromanceOpeningBoard(r.s)?.unlocked) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
      r.finishBattle();
      clearBody(r);
      if (r.s.combat!.outcome === 'VICTORY') r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
      else r.send({ kind: 'RETURN' });
    } else {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
    }
  }
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION);
  assert.equal(hasNecromanceOpeningBoard(r.s), true);
  assert.equal(reqById(necromanceRoadSidepathRules.id)?.status, 'LOCKED', 'Q1 must appear as LOCKED while save has only V1 entries');
  assert.equal(reqById(necromanceRoadSidepathRules.id)?.unlockConditionText, '拠点から崩落街道へ出直すと受けられる');
  rejectsUnchanged(r, { kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceRoadSidepathRules.id }, /OPENING_REQUEST_UNAVAILABLE/);

  // Upgrade to equipment campaign version too
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION });
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_STAGE2_VERSION);
  assert.equal(hasNecromanceOpeningBoard(r.s), true);

  // Enter Area A with V2 on campaign/equipment save -> Q1 becomes AVAILABLE immediately (sortie >= 2)
  recon(r);
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION });
  assert.equal(getNecromanceOpeningBoard(r.s)?.boardVersion, NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION);
  assert.equal(reqById(necromanceRoadSidepathRules.id)?.status, 'AVAILABLE', 'Q1 must become AVAILABLE on V2 entry for campaign save');
  stepIfBattle(r, 'wolf');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' }); r.send({ kind: 'RECOVER' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' }); r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' }); r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  // Accept Q1 -> enter Area A V2 -> verify V2 side-path + medicine treasure resolve and complete Q1
  r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceRoadSidepathRules.id });
  recon(r);
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION });
  stepIfBattle(r, 'wolf');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' }); r.send({ kind: 'RECOVER' });
  const q1Board = getNecromanceOpeningBoard(r.s)!;
  assert.equal(q1Board.boardVersion, NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION);
  assert.ok(q1Board.next.includes('road_side_path'), 'Campaign save V2 refuge must connect to Q1 road_side_path');
  assert.equal(q1Board.tiles.find(t => t.id === 'road_side_path')?.requestKind, 'SIDEPATH');
  assert.equal(q1Board.tiles.find(t => t.id === 'road_side_treasure')?.requestKind, 'TREASURE');
  assert.equal(q1Board.tiles.find(t => t.id === 'road_side_treasure')?.pickupItem, 'MEDICINE');
  const medBefore = projectNecromanceWorld(r.s).contact!.medicine;
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'road_side_path' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'road_side_treasure' });
  assert.equal(projectNecromanceWorld(r.s).contact!.medicine, medBefore + 1);
  assert.equal(reqById(necromanceRoadSidepathRules.id)?.status, 'COMPLETED');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  // Complete Q2 (Area B V3) so Q3 unlocks, then verify Q3 V2 elite tile on Area A resolves cleanly
  assert.equal(reqById(necromanceSluiceEliteHuntRules.id)?.status, 'AVAILABLE');
  r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceSluiceEliteHuntRules.id });
  for (let attempt = 0; attempt < 4 && reqById(necromanceSluiceEliteHuntRules.id)?.status !== 'COMPLETED'; attempt++) {
    recon(r);
    r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_approach_east' });
    stepIfBattle(r, 'sluice_patrol');
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_drain_walk' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_elite_nest' });
    r.finishBattle(); clearBody(r);
    if (r.s.combat!.outcome === 'VICTORY') r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });
  }
  assert.equal(reqById(necromanceSluiceEliteHuntRules.id)?.status, 'COMPLETED');
  assert.equal(reqById(necromanceRoadEliteHuntRules.id)?.status, 'AVAILABLE');

  r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceRoadEliteHuntRules.id });
  recon(r);
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION });
  stepIfBattle(r, 'wolf');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' }); r.send({ kind: 'RECOVER' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  const q3Board = getNecromanceOpeningBoard(r.s)!;
  assert.equal(q3Board.boardVersion, NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION);
  assert.ok(q3Board.next.includes('road_elite_lair'), 'Campaign save V2 wagon must connect to Q3 road_elite_lair');
  assert.equal(q3Board.tiles.find(t => t.id === 'road_elite_lair')?.requestKind, 'ELITE');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'road_elite_lair' });
  assert.equal(r.s.combat!.definition.speciesId, 'NRS_WOLF');
  assert.equal(r.s.combat!.definition.rank, 'ELITE');
  r.finishBattle(); clearBody(r);
  assert.equal(r.s.combat!.outcome, 'VICTORY');
  assert.equal(reqById(necromanceRoadEliteHuntRules.id)?.status, 'COMPLETED');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
});

test('quest screen redesign projection: next-tier LOCKED visibility, rewards, recommended levels, enemy info, chain links, and LOCKED accept rejection', () => {
  // 1. Fresh latest-version save: Rescue, Hunt, Q1 appear as LOCKED with unlock text; Q2-Q4 stay hidden
  const fresh = new Run();
  fresh.s = createNecromanceGame({ worldId: 'QUEST_REDESIGN_FRESH', seed: 42, rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION });
  const freshReqs = getNecromanceOpeningRequests(fresh.s);
  assert.deepEqual(freshReqs.map(r => [r.id, r.status, r.unlockConditionText]), [
    [Rescue.id, 'LOCKED', '拠点へ初めて帰ると受けられる'],
    [Hunt.id, 'LOCKED', '兵舎跡から帰ると受けられる'],
    [necromanceRoadSidepathRules.id, 'LOCKED', '崩落街道をあと2周すると受けられる'],
  ]);
  for (const locked of freshReqs) {
    rejectsUnchanged(fresh, { kind: 'OPENING_ACCEPT_REQUEST', requestId: locked.id }, /OPENING_REQUEST_UNAVAILABLE/);
  }
  const freshRescue = freshReqs.find(r => r.id === Rescue.id)!;
  const freshHunt = freshReqs.find(r => r.id === Hunt.id)!;
  const freshQ1 = freshReqs.find(r => r.id === necromanceRoadSidepathRules.id)!;
  assert.equal(freshRescue.kind, 'RESCUE');
  assert.equal(freshRescue.recommendedLevel, 2);
  assert.deepEqual(freshRescue.reward, { xp: resolveOpeningGrowthReward(Rescue.encounter.id, false), xpSource: 'BATTLE_VICTORY' });
  assert.equal(freshRescue.chain, undefined);
  assert.equal(freshHunt.kind, 'HUNT');
  assert.equal(freshHunt.recommendedLevel, 3);
  assert.deepEqual(freshHunt.reward, { xp: resolveOpeningGrowthReward(Hunt.encounter.id, false), xpSource: 'BATTLE_VICTORY' });
  assert.equal(freshHunt.chain, undefined);
  assert.equal(freshQ1.kind, 'SIDEPATH');
  assert.equal(freshQ1.recommendedLevel, 2);
  assert.deepEqual(freshQ1.reward, { xp: 30, xpSource: 'COMPLETION', supply: { item: 'MEDICINE', quantity: 1 } });
  assert.equal(freshQ1.chain?.previous, undefined);
  assert.equal(freshQ1.chain?.next?.id, necromanceSluiceEliteHuntRules.id);
  assert.equal(freshQ1.chain?.next?.unlockConditionText, '石垣の横道調査を終えると受けられる');
  assert.equal(freshQ1.chain?.isChainEnd, false);

  assert.equal(freshRescue.destinationAvailable, true);
  assert.equal(freshHunt.destinationAvailable, true);
  assert.equal(freshQ1.destinationAvailable, true);

  // 2. Pre-growth save (NECROMANCE_OPENING_HUNT_VERSION): Rescue & Hunt battle-victory reward XP must be null
  const preGrowth = new Run();
  preGrowth.s = createNecromanceGame({ worldId: 'QUEST_REDESIGN_PREGROWTH', seed: 42, rulesetVersion: NECROMANCE_OPENING_HUNT_VERSION });
  const preGrowthReqs = getNecromanceOpeningRequests(preGrowth.s);
  assert.equal(preGrowthReqs.find(r => r.id === Rescue.id)?.reward.xp, null);
  assert.equal(preGrowthReqs.find(r => r.id === Hunt.id)?.reward.xp, null);
  // Pre-sluice save must not reference Q2 in Q1's chain.next
  assert.equal(preGrowthReqs.find(r => r.id === necromanceRoadSidepathRules.id)?.chain, undefined);

  // 3. Verify all 6 recommended levels on rule definitions
  assert.equal(necromanceRoadSidepathRules.recommendedLevel, 2);
  assert.equal(necromanceSluiceEliteHuntRules.recommendedLevel, 5);
  assert.equal(necromanceRoadEliteHuntRules.recommendedLevel, 5);
  assert.equal(necromanceSluiceSidepathRules.recommendedLevel, 6);
});

test('data-driven request area projection covers Area C (guardhouse) and Area D (bell tower): labels, independent sortie counts, destination access, and upgrade-history gating', () => {
  // 1. Pre-guardhouse save (SLUICE version): Area C & D are disabled; Area B is enabled
  const preGuard = new Run();
  preGuard.s = createNecromanceGame({ worldId: 'REQ_AREA_PRE_GUARD', seed: 42, rulesetVersion: NECROMANCE_OPENING_SLUICE_VERSION });
  assert.equal(inspectOpeningRequestArea(preGuard.s, 'OLD_SLUICE').enabled, true);
  assert.equal(inspectOpeningRequestArea(preGuard.s, 'OLD_TOWN_GUARDHOUSE').enabled, false);
  assert.equal(inspectOpeningRequestArea(preGuard.s, 'BELL_TOWER_RUINS').enabled, false);

  // 2. Upgraded save (started on SLUICE -> UPGRADE_EXECUTION to GUARDHOUSE -> BELL_TOWER): startedWith enables Area C & D
  preGuard.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_GUARDHOUSE_VERSION });
  assert.equal(inspectOpeningRequestArea(preGuard.s, 'OLD_TOWN_GUARDHOUSE').enabled, true);
  assert.equal(inspectOpeningRequestArea(preGuard.s, 'BELL_TOWER_RUINS').enabled, false);
  preGuard.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_BELL_TOWER_VERSION });
  assert.equal(inspectOpeningRequestArea(preGuard.s, 'BELL_TOWER_RUINS').enabled, true);

  // 3. Fresh latest save: labels match board definitions, destinationAccess starts locked with prerequisite text
  const r = new Run();
  r.s = createNecromanceGame({ worldId: 'REQ_AREA_CD_PROJECTION', seed: 42, rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION });
  const cInit = inspectOpeningRequestArea(r.s, 'OLD_TOWN_GUARDHOUSE');
  const dInit = inspectOpeningRequestArea(r.s, 'BELL_TOWER_RUINS');
  assert.equal(cInit.label, Guardhouse.label);
  assert.equal(dInit.label, BellTower.label);
  assert.equal(cInit.sortie, 0);
  assert.equal(dInit.sortie, 0);
  assert.equal(cInit.destinationAccess.available, false);
  assert.equal(cInit.destinationAccess.unlockConditionText, '崩落街道を突破して帰還すると行ける');
  assert.equal(dInit.destinationAccess.available, false);
  assert.equal(dInit.destinationAccess.unlockConditionText, '崩落街道を突破して帰還すると行ける');

  // 4. Clear Area A -> Area B becomes available, Area C still locked waiting for Area B clear
  const winBattle = (run: Run) => { run.finishBattle(); assert.equal(run.s.combat!.outcome, 'VICTORY'); };
  const startBoard = (boardVersion?: string) => r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', ...(boardVersion ? { boardVersion } : {}) });
  startBoard(NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winBattle(r);
  r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'ACQUIRE' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'TRAIN', lessonId: 'HERO' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  r.send({ kind: 'PREPARE', deployedIds: r.s.ownership.ownedIds.slice(0, 1), core: 'DOMINION' });
  r.send({ kind: 'RECOVER' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
  winBattle(r);
  r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'MATERIAL' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  // Farm A to satisfy Guardian Gate & clear Guardian
  for (let i = 0; i < 4; i++) {
    r.send({ kind: 'PREPARE', deployedIds: r.s.ownership.ownedIds.slice(0, 1), core: 'DOMINION' });
    r.send({ kind: 'RECOVER' });
    startBoard(NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION);
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    winBattle(r);
    r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'MATERIAL' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    r.send({ kind: 'RECOVER' });
    if (i === 0) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
    } else if (i === 1) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
    } else if (i === 2) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
      winBattle(r);
      r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'MATERIAL' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
    } else {
      // Ensure cumulative XP >= guardianGate.requiredXp via barracks + wagon if needed, then clear Guardian
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
      winBattle(r);
      r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'MATERIAL' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
    }
  }
  while (!getNecromanceOpeningBoard(r.s)?.unlocked) {
    r.send({ kind: 'PREPARE', deployedIds: r.s.ownership.ownedIds.slice(0, 1), core: 'DOMINION' });
    r.send({ kind: 'RECOVER' });
    startBoard(NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION);
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    winBattle(r);
    r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'MATERIAL' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    r.send({ kind: 'RECOVER' });
    if (getNecromanceOpeningBoard(r.s)?.unlocked) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
      winBattle(r);
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
      break;
    }
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
    winBattle(r);
    r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'MATERIAL' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  }

  // After Area A clear: upgrade to EQUIPMENT_STAGE2 (campaign lineage), verify startedWith keeps Area C/D enabled
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION });
  assert.equal(inspectOpeningRequestArea(r.s, 'OLD_TOWN_GUARDHOUSE').enabled, true);
  assert.equal(inspectOpeningRequestArea(r.s, 'BELL_TOWER_RUINS').enabled, true);
  // After Area A clear: Area B available, Area C locked waiting for Old Sluice clear, Area C sortie still 0 (not Area A's sortie!)
  assert.equal(inspectOpeningRequestArea(r.s, 'OLD_SLUICE').destinationAccess.available, true);
  const cAfterA = inspectOpeningRequestArea(r.s, 'OLD_TOWN_GUARDHOUSE');
  assert.equal(cAfterA.sortie, 0);
  assert.ok(inspectOpeningRequestArea(r.s, 'COLLAPSED_ROAD').sortie >= 5);
  assert.equal(cAfterA.destinationAccess.available, false);
  assert.equal(cAfterA.destinationAccess.unlockConditionText, `${Sluice.label}を突破して帰還すると行ける`);

  // 5. Clear Area B -> Area C becomes available; enter Area C twice -> Area C sortie is 2 while Area D sortie stays 0
  r.send({ kind: 'PREPARE', deployedIds: r.s.ownership.ownedIds.slice(0, 1), core: 'DOMINION' });
  r.send({ kind: 'RECOVER' });
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'OLD_SLUICE', boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_approach_east' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_patrol' });
  winBattle(r);
  r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'MATERIAL' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_drain_walk' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_cabinet' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_sluicegate' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_boss' });
  winBattle(r);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });

  const cUnlocked = inspectOpeningRequestArea(r.s, 'OLD_TOWN_GUARDHOUSE');
  assert.equal(cUnlocked.destinationAccess.available, true);
  assert.equal(cUnlocked.sortie, 0);
  const dBeforeC = inspectOpeningRequestArea(r.s, 'BELL_TOWER_RUINS');
  assert.equal(dBeforeC.destinationAccess.available, false);
  assert.equal(dBeforeC.destinationAccess.unlockConditionText, `${Guardhouse.label}を突破して帰還すると行ける`);

  const prep = (run: Run) => {
    for (const id of run.s.ownership.ownedIds) {
      if (run.s.actors.undeadById[id].dispersedExpeditionId !== null) run.send({ kind: 'RECONSTRUCT', individualId: id });
    }
    run.send({ kind: 'PREPARE', deployedIds: run.s.ownership.ownedIds.slice(0, 1), core: 'DOMINION' });
    run.send({ kind: 'RECOVER' });
  };
  for (let sortie = 1; sortie <= 2; sortie++) {
    prep(r);
    r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'OLD_TOWN_GUARDHOUSE', boardVersion: NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_tracks' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_watchpost' });
    winBattle(r);
    r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'MATERIAL' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_courtyard' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_stone_bench' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_aid_box' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_front' });
    if (sortie === 2) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_boss' });
      winBattle(r);
    }
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_exit' });
    assert.equal(inspectOpeningRequestArea(r.s, 'OLD_TOWN_GUARDHOUSE').sortie, sortie);
    assert.equal(inspectOpeningRequestArea(r.s, 'BELL_TOWER_RUINS').sortie, 0);
  }

  // 6. After Area C clear -> Area D becomes available; enter Area D once -> Area D sortie is 1
  assert.equal(inspectOpeningRequestArea(r.s, 'BELL_TOWER_RUINS').destinationAccess.available, true);
  prep(r);
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'BELL_TOWER_RUINS', boardVersion: NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_approach' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_front_gate' });
  winBattle(r);
  r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'MATERIAL' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_shed' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_slope' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'c_exit' });
  assert.equal(inspectOpeningRequestArea(r.s, 'BELL_TOWER_RUINS').sortie, 1);
  assert.equal(inspectOpeningRequestArea(r.s, 'OLD_TOWN_GUARDHOUSE').sortie, 2);
});

test('per-area seenBoardMajor isolation: 1.19.0 save + campaign upgrade + Area A V2 keeps Q1-Q4 identical and guardhouse V1-only saves never leak V2+ requests', () => {
  const clearBody = (run: Run, choice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL') => {
    const opp = run.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) run.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
  };
  const stepIfBattle = (run: Run, tileId: string, choice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL') => {
    run.send({ kind: 'OPENING_BOARD_STEP', tileId });
    if (run.s.combat && run.s.combat.phase !== 'SETTLED') {
      run.finishBattle();
      clearBody(run, choice);
    }
  };
  const prep = (run: Run) => {
    for (const id of run.s.ownership.ownedIds) {
      if (run.s.actors.undeadById[id].dispersedExpeditionId !== null) run.send({ kind: 'RECONSTRUCT', individualId: id });
    }
    run.send({ kind: 'PREPARE', deployedIds: run.s.ownership.ownedIds.slice(0, 1), core: 'DOMINION' });
    run.send({ kind: 'RECOVER' });
  };

  // Start on 1.19.0 (NB-SUPPLY-CONTACT-1.19.0)
  const r = new Run();
  r.s = createNecromanceGame({ worldId: 'PER_AREA_SEEN_BOARD_1_19', seed: 42, rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION });
  assert.equal(inspectOpeningRequestArea(r.s, 'COLLAPSED_ROAD').seenBoardMajor, 0);
  assert.equal(inspectOpeningRequestArea(r.s, 'OLD_SLUICE').seenBoardMajor, 0);
  assert.equal(inspectOpeningRequestArea(r.s, 'OLD_TOWN_GUARDHOUSE').seenBoardMajor, 0);

  // Enter Area A on V2, clear Area A to auto-connect campaign, then upgrade to NB-EQUIPMENT-1.12.0
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION });
  stepIfBattle(r, 'wolf', 'ACQUIRE');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'TRAIN', lessonId: 'HERO' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  prep(r);
  stepIfBattle(r, 'barracks');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  for (let i = 0; i < 12 && r.s.rules.rulesetVersion === NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION; i++) {
    prep(r);
    r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION });
    stepIfBattle(r, 'wolf');
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    r.send({ kind: 'RECOVER' });
    if (i === 0) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
    } else if (i === 1) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
    } else {
      stepIfBattle(r, 'barracks');
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
    }
    if (getNecromanceOpeningBoard(r.s)?.unlocked) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
      r.finishBattle();
      clearBody(r);
      if (r.s.combat!.outcome === 'VICTORY') r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
      else r.send({ kind: 'RETURN' });
    } else {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
    }
  }
  assert.equal(r.s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION);
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION });

  // Q1 is AVAILABLE after Area A V2 seen + campaign upgrade
  assert.equal(inspectOpeningRequestArea(r.s, 'COLLAPSED_ROAD').seenBoardMajor, 2);
  assert.equal(getNecromanceOpeningRequests(r.s).find(req => req.id === necromanceRoadSidepathRules.id)?.status, 'AVAILABLE');

  // Complete Q1 -> Q2 becomes AVAILABLE
  r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceRoadSidepathRules.id });
  prep(r);
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION });
  stepIfBattle(r, 'wolf');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'RECOVER' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'road_side_path' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'road_side_treasure' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  assert.equal(getNecromanceOpeningRequests(r.s).find(req => req.id === necromanceRoadSidepathRules.id)?.status, 'COMPLETED');
  assert.equal(getNecromanceOpeningRequests(r.s).find(req => req.id === necromanceSluiceEliteHuntRules.id)?.status, 'AVAILABLE');

  // Clear Area B on V3 (complete Q2 + boss) so Guardhouse opens, then visit Guardhouse on V1 only
  r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceSluiceEliteHuntRules.id });
  for (let attempt = 0; attempt < 4 && getNecromanceOpeningRequests(r.s).find(req => req.id === necromanceSluiceEliteHuntRules.id)?.status !== 'COMPLETED'; attempt++) {
    prep(r);
    r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_approach_east' });
    stepIfBattle(r, 'sluice_patrol');
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_drain_walk' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_elite_nest' });
    r.finishBattle(); clearBody(r);
    if (r.s.combat!.outcome === 'VICTORY') r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });
  }
  assert.equal(inspectOpeningRequestArea(r.s, 'OLD_SLUICE').seenBoardMajor, 3);
  assert.equal(getNecromanceOpeningRequests(r.s).find(req => req.id === necromanceSluiceEliteHuntRules.id)?.status, 'COMPLETED');
  assert.equal(getNecromanceOpeningRequests(r.s).find(req => req.id === necromanceRoadEliteHuntRules.id)?.status, 'AVAILABLE');

  // Clear Sluice boss to unlock Guardhouse
  for (let attempt = 0; attempt < 4 && !getNecromanceOldTownGuardhouseStatus(r.s).available; attempt++) {
    prep(r);
    r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_approach_east' });
    stepIfBattle(r, 'sluice_patrol');
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_drain_walk' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_cabinet' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_sluicegate' });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_boss' });
    r.finishBattle(); clearBody(r);
    if (r.s.combat!.outcome === 'VICTORY') r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });
  }
  assert.equal(getNecromanceOldTownGuardhouseStatus(r.s).available, true);

  // Enter Guardhouse WITHOUT boardVersion (V1 default) -> seenBoardMajor.OLD_TOWN_GUARDHOUSE stays 1
  prep(r);
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: 'OLD_TOWN_GUARDHOUSE' });
  assert.equal(getNecromanceOpeningBoard(r.s)?.boardVersion, NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION);
  assert.equal(inspectOpeningRequestArea(r.s, 'OLD_TOWN_GUARDHOUSE').seenBoardMajor, 1);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_tracks' });
  stepIfBattle(r, 'guardhouse_watchpost');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_courtyard' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_loading_bay' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_return_slope' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'guardhouse_exit' });

  // No Area C V2+ request leaks on V1-only Guardhouse save, and replay roundtrip preserves exact state
  const reqs = getNecromanceOpeningRequests(r.s);
  assert.equal(reqs.some(req => req.areaId === 'OLD_TOWN_GUARDHOUSE'), false);
  const replayed = decodeNecromanceSave(encodeNecromanceSave(r.s));
  assert.deepEqual(replayed, r.s);
  assert.equal(inspectOpeningRequestArea(replayed, 'OLD_TOWN_GUARDHOUSE').seenBoardMajor, 1);
  assert.equal(getNecromanceOpeningRequests(replayed).some(req => req.areaId === 'OLD_TOWN_GUARDHOUSE'), false);
});

test('H3 old-save replay regression: pre-fix HEAD (b63e0393) command sequence (1.19.0 -> campaign -> Old Sluice V3 -> omitted re-entry -> Collapsed Road omitted) reproduces bit-for-bit identical digest', () => {
  const clearBody = (run: Run, choice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL') => {
    const opp = run.s.ownership.opportunities.find(o => o.choice === null);
    if (opp) run.send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice });
  };
  const stepIfBattle = (run: Run, tileId: string, choice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL') => {
    run.send({ kind: 'OPENING_BOARD_STEP', tileId });
    if (run.s.combat && run.s.combat.phase !== 'SETTLED') {
      run.finishBattle();
      clearBody(run, choice);
    }
  };
  const prep = (run: Run) => {
    for (const id of run.s.ownership.ownedIds) {
      if (run.s.actors.undeadById[id].dispersedExpeditionId !== null) run.send({ kind: 'RECONSTRUCT', individualId: id });
    }
    run.send({ kind: 'PREPARE', deployedIds: run.s.ownership.ownedIds.slice(0, 1), core: 'DOMINION' });
    run.send({ kind: 'RECOVER' });
  };

  // Exact command sequence executed on pre-fix HEAD commit b63e0393
  const r = new Run();
  r.s = createNecromanceGame({
    worldId: 'LEGACY_OMITTED_SLUICE_REPLAY_1_19',
    seed: 42,
    rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION,
  });

  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION });
  stepIfBattle(r, 'wolf', 'ACQUIRE');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'TRAIN', lessonId: 'HERO' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  prep(r);
  stepIfBattle(r, 'barracks');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  for (let i = 0; i < 12 && r.s.rules.rulesetVersion === NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION; i++) {
    prep(r);
    r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY', boardVersion: NECROMANCE_COLLAPSED_ROAD_BOARD_V2_VERSION });
    stepIfBattle(r, 'wolf');
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    r.send({ kind: 'RECOVER' });
    if (i === 0) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
    } else if (i === 1) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
    } else {
      stepIfBattle(r, 'barracks');
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
    }
    if (getNecromanceOpeningBoard(r.s)?.unlocked) {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
      r.finishBattle();
      clearBody(r);
      if (r.s.combat!.outcome === 'VICTORY') r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
      else r.send({ kind: 'RETURN' });
    } else {
      r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
    }
  }

  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION });

  // 1. Explicit Old Sluice V3 entry -> exit
  prep(r);
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id, boardVersion: NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION });
  assert.equal(getNecromanceOpeningBoard(r.s)?.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V3_VERSION);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_approach_west' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_warehouse' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_ditch' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_valve_room' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });

  // 2. Omitted boardVersion re-entry to Old Sluice -> MUST stay V2 (identical to pre-fix HEAD)
  prep(r);
  r.send({ kind: 'OPENING_ENTER_AREA', areaId: Sluice.id });
  assert.equal(getNecromanceOpeningBoard(r.s)?.boardVersion, NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION);
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_approach_west' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_warehouse' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_ditch' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_valve_room' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'sluice_exit' });

  // 3. Omitted boardVersion re-entry to Collapsed Road -> MUST stay V1 (identical to pre-fix HEAD)
  prep(r);
  r.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  assert.equal(getNecromanceOpeningBoard(r.s)?.boardVersion, NECROMANCE_COLLAPSED_ROAD_BOARD_V1_VERSION);
  stepIfBattle(r, 'wolf');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'RECOVER' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  const encoded = encodeNecromanceSave(r.s);
  const digest = createHash('sha256').update(encoded, 'utf8').digest('hex');
  assert.equal(r.s.receipts.commands.length, 238);
  assert.equal(
    digest,
    '0b2615522f3bf8a9d901113ce3fa2c992e80be08cc755506e24cc0cdba8411b4',
    'Replayed save digest must match pre-fix HEAD (b63e0393) bit-for-bit',
  );
  assert.deepEqual(decodeNecromanceSave(encoded), r.s);
});



test('first binding, refuge recovery and per-undead presets preserve the command history', () => {
  const r = new Run();
  const begin = (rulesetVersion: string, seed: number) => {
    r.s = createNecromanceGame({ ...initial, rulesetVersion, seed });
    r.move('D1_ENTRY');
    step('wolf');
    r.finishBattle(true);
    assert.equal(r.s.combat!.outcome, 'VICTORY');
  };
  const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
  const choose = (choice: 'ACQUIRE' | 'MATERIAL' | 'PASS') =>
    r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice });
  const chance = () => getNecromanceOpeningProgress(r.s).pendingAcquisitions[0].bindingChanceBps;
  const prepare = (individualId: string) => ({ kind: 'PREPARE_FIRST_UNDEAD', individualId } as const);

  assert.equal(R.bodyBinding(1, 1).success, false);
  begin(NECROMANCE_LATEST_EXECUTION_VERSION, 1);
  assert.equal(chance(), 10000);
  choose('ACQUIRE');
  const [id] = r.s.ownership.ownedIds;
  assert.ok(id);
  assert.equal(r.s.ownership.opportunities.at(-1)?.bindingAttempt?.success, true);
  rejectsUnchanged(r, prepare(id), /SAFE_POINT_REQUIRED/);
  step('refuge');
  const wallet = structuredClone(r.s.inventory.wallet);
  r.send(prepare(id));
  assert.deepEqual(r.s.ownership.deployedIds, [id]);
  assert.deepEqual(r.s.inventory.wallet, wallet);
  for (const actorId of [r.s.identity.protagonistId, id]) {
    const { maxHp, maxSp } = actorStats(r.s, actorId);
    assert.deepEqual(r.s.inventory.resourcesByOwner[actorId], { hp: maxHp, sp: maxSp });
  }
  rejectsUnchanged(r, prepare(id), /INVALID_FORMATION/);
  const refuge = decodeNecromanceSave(encodeNecromanceSave(r.s));

  for (const preset of ['AGGRESSIVE', 'SAVE_SP'] as const) {
    r.s = refuge;
    r.send({ kind: 'SET_OPENING_TACTIC_PRESET', individualId: id, preset });
    step('barracks');
    assert.equal(predictNecromanceAutonomy(r.s, id).abilityId, F.species(r.s.actors.undeadById[id].origin.speciesId).abilityId);
    r.finishBattle(true);
    assert.equal(r.s.combat!.outcome, 'VICTORY');
    assert.ok(r.s.events.outbox.some(event => event.kind === 'ACTION_RESOLVED' && event.payload.reason ===
      (preset === 'AGGRESSIVE' ? 'TACTIC_AGGRESSIVE' : 'TACTIC_SP_AVAILABLE')));
    assert.equal(chance(), 8000);
    choose('ACQUIRE');
    assert.deepEqual(r.s.ownership.opportunities.at(-1)?.bindingAttempt, R.bodyBinding(1, 2));
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
  }

  for (const choice of ['MATERIAL', 'PASS'] as const) {
    begin(NECROMANCE_LATEST_EXECUTION_VERSION, 1);
    choose(choice);
    assert.equal(r.s.ownership.opportunities.at(-1)?.bindingAttempt, undefined);
    step('refuge'); r.send({ kind: 'RECOVER' }); step('barracks'); r.finishBattle(true);
    assert.equal(chance(), 10000);
  }

  begin('NB-SUPPLY-CONTACT-1.34.0', 42);
  assert.equal(chance(), 8000);
  choose('ACQUIRE');
  const [legacyId] = r.s.ownership.ownedIds;
  step('refuge');
  r.send({ kind: 'PREPARE', deployedIds: [legacyId], core: r.s.progression.core });
  step('canal'); step('chapel'); step('exit');
  const custom = [{ abilityId: 'NRA_UNDEAD_GUARD', condition: 'SELF_HALF_HP' }] as const;
  r.send({ kind: 'SET_UNDEAD_TACTICS', individualId: legacyId, rows: [...custom] });
  const prior = decodeNecromanceSave(encodeNecromanceSave(r.s));
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-SUPPLY-CONTACT-1.35.0' });
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-SUPPLY-CONTACT-1.36.0' });
  r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-SUPPLY-CONTACT-1.37.0' });
  r.upgradeSupplyToLatest();
  assert.deepEqual(r.s.ownership, prior.ownership);
  assert.deepEqual(r.s.actors, prior.actors);
  assert.deepEqual(r.s.progression, {
    ...prior.progression,
    jobs: { current: 'WARRIOR', firstGroups: [], gate: 1, points: {}, recentReplay: {} },
  });
  assert.deepEqual(r.s.story, prior.story);
  for (const preset of ['SAVE_SP', 'AGGRESSIVE', 'CUSTOM'] as const) {
    r.send({ kind: 'SET_OPENING_TACTIC_PRESET', individualId: legacyId, preset });
    assert.deepEqual(r.s.actors.undeadById[legacyId].tactics, custom);
    assert.deepEqual(r.s.ownership, prior.ownership);
  }
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
  r.move('D1_ENTRY'); step('wolf'); step('refuge'); step('barracks'); r.finishBattle(true);
  assert.equal(chance(), 8000);
});

test('the two presets finish a controlled barracks fight with different SP', t => {
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION });
  r.move('D1_ENTRY');
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  r.finishBattle(true);
  r.send({ kind: 'ACQUIRE', opportunityId: r.s.ownership.opportunities.at(-1)!.opportunityId, choice: 'ACQUIRE' });
  const [id] = r.s.ownership.ownedIds;
  r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  r.send({ kind: 'PREPARE_FIRST_UNDEAD', individualId: id });
  const prepared = r.s;
  const cost = F.ability(F.species(r.s.actors.undeadById[id].origin.speciesId).abilityId).spCost;
  // Below two full uses: with the shell rule lengthening this fight, starting at
  // exactly two uses lets both presets reach a third use and end on the same SP.
  const startSp = cost * 2 - 6;
  for (const { preset, basicReason, signatureUses, endSp } of [
    { preset: 'AGGRESSIVE', basicReason: 'TACTIC_INSUFFICIENT_SP', signatureUses: 3, endSp: 0 },
    { preset: 'SAVE_SP', basicReason: 'TACTIC_SAVE_SP', signatureUses: 2, endSp: 24 },
  ] as const) {
    r.s = prepared;
    r.send({ kind: 'SET_OPENING_TACTIC_PRESET', individualId: id, preset });
    r.send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
    r.s.inventory.resourcesByOwner[id].sp = startSp;
    assert.equal(predictNecromanceAutonomy(r.s, id).reason,
      preset === 'AGGRESSIVE' ? 'TACTIC_AGGRESSIVE' : 'TACTIC_SAVE_SP');
    r.finishBattle(true);
    assert.equal(r.s.combat!.outcome, 'VICTORY');
    const actions = r.s.events.outbox.filter(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === id);
    assert.equal(actions.filter(e => e.payload.spCost === cost).length, signatureUses);
    assert.ok(actions.some(e => e.payload.abilityId === 'NRA_UNDEAD_ATTACK' && e.payload.reason === basicReason));
    assert.equal(r.s.inventory.resourcesByOwner[id].sp, endSp);
    t.diagnostic(`${preset}: SP ${startSp} -> ${endSp}. ${signatureUses} uses of the signature skill.`);
  }
});

for (const previousVersion of [undefined, 'NB-SUPPLY-CONTACT-1.35.0']) {
  test(`collapsed road opens on the third clue below the old XP threshold (${previousVersion ?? 'fresh'})`, () => {
    const r = new Run();
    r.s = createNecromanceGame({ ...initial, rulesetVersion: previousVersion ?? NECROMANCE_LATEST_EXECUTION_VERSION });
    const step = (tileId: string) => r.send({ kind: 'OPENING_BOARD_STEP', tileId });
    const board = () => getNecromanceOpeningBoard(r.s)!;
    const win = (acquire = false) => {
      r.finishBattle();
      assert.equal(r.s.combat!.outcome, 'VICTORY');
      const body = r.s.ownership.opportunities.find(op => op.choice === null);
      if (body) r.send({ kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: acquire ? 'ACQUIRE' : 'PASS' });
    };
    const depart = (first = false) => {
      r.move('D1_ENTRY');
      step('wolf');
      if (first || previousVersion) {
        win(first);
      } else {
        assert.equal(r.s.combat, null);
      }
      step('refuge');
      r.send({ kind: 'RECOVER' });
    };
    depart(true);
    r.send({ kind: 'PREPARE', deployedIds: r.s.ownership.ownedIds.slice(0, 1), core: 'DOMINION' });
    step('barracks');
    win();
    step('bridge');
    rejectsUnchanged(r, { kind: 'OPENING_BOARD_STEP', tileId: 'deepest' }, /ROUTE_NOT_CONNECTED/);
    step('exit');

    r.send({ kind: 'OPENING_ACCEPT_REQUEST', requestId: Rescue.id });
    depart();
    const canal = board().tiles.find(tile => tile.id === 'canal');
    if (!previousVersion) assert.ok(canal && 'branchPurpose' in canal && canal.branchPurpose === 'RESCUE');
    step('canal');
    step('chapel');
    assert.equal(board().unlocked, false);
    const withTwoClues = board();
    if (!previousVersion) assert.deepEqual('missingClueBranches' in withTwoClues && withTwoClues.missingClueBranches, ['荷車置場']);
    step('exit');

    depart();
    step('wagon');
    step('cistern');
    assert.equal(board().clues.length, 3);
    const hero = r.s.progression.hero;
    assert.ok(CardinalProgressionRules.cumulativeXp(hero.level) + hero.xp < 820);
    assert.equal(board().unlocked, !previousVersion);
    if (previousVersion) {
      rejectsUnchanged(r, { kind: 'OPENING_BOARD_STEP', tileId: 'deepest' }, /ROUTE_NOT_CONNECTED/);
      step('exit');
      const before = decodeNecromanceSave(encodeNecromanceSave(r.s));
      const explored = board().tiles.filter(tile => tile.explored).map(tile => tile.id);
      r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-SUPPLY-CONTACT-1.36.0' });
      assert.equal(board().unlocked, true);
      r.send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: 'NB-SUPPLY-CONTACT-1.37.0' });
      r.upgradeSupplyToLatest();
      assert.equal(board().unlocked, true);
      assert.deepEqual(board().tiles.filter(tile => tile.explored && tile.id !== 'deepest').map(tile => tile.id), explored);
      assert.deepEqual(r.s.inventory.wallet, before.inventory.wallet);
      assert.deepEqual(r.s.ownership, before.ownership);
      assert.equal(getNecromanceOpeningRequest(r.s)?.status, 'ACCEPTED');
    } else {
      assert.equal(board().sortie, 3);
      assert.ok(board().next.includes('deepest'));
      step('deepest');
      assert.equal(r.s.story!.encounters[r.s.combat!.encounterId].definitionId, 'NBO_ENCOUNTER_GUARDIAN');
    }
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(r.s)), r.s);
  });
}

test('replay verifies both continuous and JSON-resumed base recovery without accepting edited HP', () => {
  const r = new Run();
  r.s = createNecromanceGame({ ...initial, seed: 1, rulesetVersion: NECROMANCE_OPENING_CYCLE_VERSION });
  r.first();
  r.send({ kind: 'RETURN' });
  r.send({ kind: 'PREPARE_TACTICS', loadout: r.s.progression.training!.loadout, policies: {} });
  const atBase = r.s;
  const resume = (s: NecromanceSave) => {
    r.s = s;
    r.send({ kind: 'PREPARE', deployedIds: [], core: 'BINDING' });
    r.move('D1_ENTRY');
    r.fight('NBO_ENCOUNTER_WOLF_REVISIT');
    return r.s;
  };
  const continuous = resume(atBase);
  const detached = resume(JSON.parse(JSON.stringify(atBase)));
  assert.notDeepEqual(continuous.events, detached.events);
  for (const save of [continuous, detached]) assert.deepEqual(decodeNecromanceSave(save), save);
  const recovery = detached.events.outbox.find(event => event.kind === 'BASE_RECOVERED')!;
  const rows = recovery.payload.restored as { after: { hp: number } }[];
  rows[0].after.hp++;
  assert.throws(() => decodeNecromanceSave(detached), /SAVE_REPLAY_MISMATCH/);
});
