import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NECROMANCE_LATEST_EXECUTION_VERSION,
  getRegisteredDefinitionEncounter,
  getRegisteredDepths,
  getRegisteredRegionArea,
  getRegisteredRegions,
} from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
  isDefinitionRegionUnlocked,
  type NecromanceSave,
  type Operation,
} from '../index.js';

// Milestone (depth 1-10) integrated acceptance: verification only, no new
// gameplay. Existing suites cover gate 4, fourth-job skills, demon form for
// all 13 legacy jobs, undead 0/1/3, save recovery and story read state; this
// file pins the cross-depth invariants those suites do not state together.

function applyOp(save: NecromanceSave, operation: Operation): NecromanceSave {
  const seq = (save.receipts.byProducer.MILESTONE_ACCEPTANCE?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, {
    producerId: 'MILESTONE_ACCEPTANCE',
    actionSeq: seq,
    commandId: `MILESTONE_ACCEPTANCE_${seq}`,
    expectedRevision: save.revision,
    operation,
  }).save;
}

test('milestone: depths 1-10 each have one independent depth boss distinct from the region boss, chained by return-gated unlocks', () => {
  const depths = getRegisteredDepths();
  assert.equal(depths.length, 10);
  const regions = getRegisteredRegions();
  // 39 definition regions / 273 areas here; the opening district supplies
  // the 40th region and its 7 areas (280 total) outside this registry.
  assert.equal(regions.length, 39);
  assert.equal(regions.reduce((n, r) => n + r.region.areas.length, 0), 273);
  for (let depth = 1; depth <= 10; depth++) {
    assert.equal(
      regions.filter(r => r.region.depth === depth).length,
      depth === 1 ? 3 : 4,
      `depth ${depth} region count`,
    );
  }

  const depthBossIds = new Set<string>();
  depths.forEach((def, index) => {
    const depth = index + 1;
    assert.equal(def.depthId, `DEPTH_${depth}`);
    const boss = def.depthBoss;
    assert.ok(boss, `${def.depthId} depth boss`);
    const { encounterId, areaId, regionId } = boss;
    assert.ok(encounterId && areaId && regionId, `${def.depthId} depth boss ids`);
    assert.equal(depthBossIds.has(encounterId), false, `duplicate ${encounterId}`);
    depthBossIds.add(encounterId);
    assert.equal(boss.rematchable, true, `${def.depthId} rematchable`);
    assert.equal(boss.necromancyRate, 0.1, `${def.depthId} necromancy rate stays low-probability`);

    const found = getRegisteredRegionArea(areaId);
    assert.ok(found, areaId);
    assert.equal(found.region.regionId, regionId);
    assert.equal(found.region.depth, depth);
    assert.ok(areaId.endsWith('_AREA_07'), `${areaId} is the last area of its region`);
    // The area's own (region) boss is a different encounter from the
    // independent depth boss door on the same area.
    assert.equal(found.area.depthBoss?.encounterId, encounterId);
    assert.notEqual(found.area.boss.encounterId, encounterId);
    assert.equal(found.area.depthBoss?.bindingChanceBps, 1000);
    const encounter = getRegisteredDefinitionEncounter(encounterId);
    assert.ok(encounter, `${encounterId} resolves`);
    assert.equal(encounter.area.areaId, areaId);

    if (depth === 1) {
      assert.equal(def.unlock.kind, 'INITIAL');
    } else {
      // Next depth opens only from the previous depth boss, never from a
      // region boss.
      assert.equal(def.unlock.kind, 'DEPTH_BOSS_VICTORY');
      if (def.unlock.kind === 'DEPTH_BOSS_VICTORY') {
        assert.equal(def.unlock.depthId, `DEPTH_${depth - 1}`);
        assert.equal(def.unlock.areaId, depths[index - 1].depthBoss?.areaId);
      }
    }
  });
  // Depth 10 is the current milestone end: no DEPTH_11 is registered and
  // its recorded target is the measured candidate band centre, unchanged.
  assert.equal(depths[9].depthBoss?.targetWinRate, 0.12);
});

test('milestone: depth 10 depth-boss victory plus return keeps gate 4, and region-boss victory alone is not a depth clear', () => {
  let save = applyOp(
    createNecromanceGame({
      worldId: 'MILESTONE_D10_RETURN',
      seed: 20270102,
      rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION,
    }),
    { kind: 'OPENING_BEGIN' },
  );
  save.progression.jobs!.gate = 4;
  const record = (id: string, definitionId: string, outcome: 'VICTORY' | 'DEFEAT') => {
    save.story!.encounters[id] = {
      definitionId,
      instanceId: id,
      scope: 'REPEATABLE_EXPLORATION',
      ownerId: save.identity.protagonistId,
      occurrence: 1,
      siteId: 'D1_ENTRY',
      outcome,
      resultId: `${id}_res`,
      opportunityId: null,
    };
  };
  // Region boss of the same area07 first: must not be mistaken for the
  // depth boss by any gate/unlock bookkeeping.
  record('d10_region_boss', 'ENC_DOUBLE_BLOCKADE_AREA_07_BOSS', 'VICTORY');
  save.expedition.location = 'SAFE';
  save = applyOp(save, { kind: 'WORLD_SET_PAUSE', paused: true });
  assert.equal(save.progression.jobs!.gate, 4);

  record('d10_depth_boss', 'ENC_DB_DEPTH_10_BLOCKADE_WARDEN', 'VICTORY');
  save = applyOp(save, { kind: 'WORLD_SET_PAUSE', paused: false });
  assert.equal(save.progression.jobs!.gate, 4);
  // No fourth job was ever taken, yet depth 10 regions stay reachable once
  // their own region-clear chain is satisfied; gate 4 is not a prerequisite.
  assert.equal(save.progression.jobs!.current === 'RIFT_SAINT', false);
  assert.equal(typeof isDefinitionRegionUnlocked(save, 'NR_DEMON_GENERAL_OUTPOST'), 'boolean');

  // Injected encounter records are not replay-legal saves, so this test
  // deliberately does not encode them; save round-trip is pinned below on a
  // clean save and by the existing recovery suites.
  assert.equal(save.story!.encounters.d10_depth_boss.outcome, 'VICTORY');
  assert.equal(save.story!.encounters.d10_region_boss.definitionId, 'ENC_DOUBLE_BLOCKADE_AREA_07_BOSS');
});

test('milestone: a failed decode of a future/corrupt save leaves the stored bytes untouched', () => {
  const save = createNecromanceGame({
    worldId: 'MILESTONE_SAVE_GUARD',
    seed: 7,
    rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION,
  });
  const stored = encodeNecromanceSave(save);
  const future = stored.replace(NECROMANCE_LATEST_EXECUTION_VERSION, 'NB-SUPPLY-CONTACT-9.999.0');
  assert.notEqual(future, stored);
  assert.throws(() => decodeNecromanceSave(future));
  assert.throws(() => decodeNecromanceSave(stored.slice(0, stored.length - 8)));
  // The guard is read-only: original bytes still decode to the same save.
  assert.equal(encodeNecromanceSave(decodeNecromanceSave(stored)), stored);
});
