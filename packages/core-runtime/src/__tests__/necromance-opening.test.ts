import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NECROMANCE_OPENING_VERSION, NECROMANCE_OPENING_CYCLE_VERSION, NECROMANCE_OPENING_BOARD_VERSION, NECROMANCE_OPENING_FLOW_VERSION, NECROMANCE_OPENING_REQUEST_VERSION, NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_OPENING_GUARDIAN_GATE_VERSION, NECROMANCE_OPENING_REGION_EF_VERSION, NECROMANCE_OLD_SLUICE_BOARD_V1_VERSION, NECROMANCE_OLD_SLUICE_BOARD_V2_VERSION, NECROMANCE_OLD_TOWN_GUARDHOUSE_BOARD_V1_VERSION, NECROMANCE_BELL_TOWER_RUINS_BOARD_V1_VERSION, NECROMANCE_COLLAPSED_BARRACKS_BOARD_V1_VERSION, NECROMANCE_INNER_OSSUARY_BOARD_V1_VERSION, NECROMANCE_CAMPAIGN_CYCLE_VERSION, NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION, NECROMANCE_CAMPAIGN_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_REGION_EF_VERSION, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, NECROMANCE_SUPPLY_CONTACT_VERSION, necromanceOpeningRequestRules as Rescue, necromanceBarracksHuntRules as Hunt, necromanceOldSluiceAreaRules as Sluice, necromanceOldSluiceAreaRulesV2 as SluiceV2, necromanceOldTownGuardhouseAreaRules as Guardhouse, necromanceBellTowerRuinsAreaRules as BellTower, necromanceBellTowerMidbossRules as BellTowerMidboss, necromanceCollapsedBarracksAreaRules as Barracks, necromanceInnerOssuaryAreaRules as Ossuary, openingBalanceRegionEfDefinition,
  legacyOldSluiceAreaRules as LegacySluice, legacyOldSluiceAreaRulesV2 as LegacySluiceV2, legacyOldTownGuardhouseAreaRules as LegacyGuardhouse, legacyBellTowerRuinsAreaRules as LegacyBellTower,
  NecromanceRules as F, NecromanceExecutionRules as R, NecromanceWorldRules, canonicalJson } from '@necromance/cardinal-engine';
import { actorStats, createNecromanceGame, applyNecromanceCommand, getNecromanceBellTowerRuinsStatus, getNecromanceCollapsedBarracksStatus, getNecromanceInnerOssuaryStatus, getNecromanceOldSluiceStatus, getNecromanceOldTownGuardhouseStatus, getNecromanceOpeningProgress, getNecromanceOpeningBoard, getNecromanceOpeningRequest, getNecromanceOpeningRequests, abilityUnavailable, encodeNecromanceSave, decodeNecromanceSave, projectNecromanceWorld,
  projectNecromanceResults, projectNecromanceStory,
  MemoryNecromanceAdapter, NecromanceSaveStore } from '../index.js';
import type { NecromanceSave, Operation, Command } from '../index.js';
const initial = { worldId: 'OPENING_TEST', seed: 42, rulesetVersion: NECROMANCE_OPENING_VERSION };
class Run {
  s = createNecromanceGame(initial);
  command(operation: Operation): Command { const seq = (this.s.receipts.byProducer.PLAYER?.highWater ?? 0) + 1; return { producerId: 'PLAYER', actionSeq: seq, commandId: 'INPUT_' + seq, expectedRevision: this.s.revision, operation }; }
  send(operation: Operation) { const command = this.command(operation); this.s = applyNecromanceCommand(this.s, command).save; return command; }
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
      r.move('D1_ENTRY'); r.move('B0');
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

  // Legacy cleared save is already upgraded to campaign cycle version with requests available
  assert.ok(r.s.campaign);
  assert.equal(getNecromanceOpeningRequests(r.s).length, 2);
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
  assert.equal(getNecromanceOpeningRequests(r.s).length, 2);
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
  assert.equal(getNecromanceOpeningRequests(s17.s).length, 2);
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
  assert.equal(getNecromanceOpeningRequests(s18Cleared.s).length, 2);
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

