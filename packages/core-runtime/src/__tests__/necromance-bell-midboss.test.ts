import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION,
  NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION,
  NECROMANCE_OPENING_GUARDHOUSE_VERSION,
  NecromanceExecutionRules,
  necromanceBellTowerMidbossRules,
} from '@necromance/cardinal-engine';
import {
  MemoryNecromanceAdapter,
  NecromanceSaveStore,
  applyNecromanceCommand,
  createNecromanceGame,
  decodeNecromanceSave,
  encodeNecromanceSave,
} from '../index.js';
import type { NecromanceSave, Operation } from '../index.js';

function cmd(save: NecromanceSave, op: Operation) {
  return applyNecromanceCommand(save, {
    commandId: `cmd_${save.revision + 1}`,
    producerId: 'bell_midboss_test',
    actionSeq: save.revision + 1,
    expectedRevision: save.revision,
    operation: op,
  }).save;
}

function finishBattle(save: NecromanceSave, options?: { drainSp?: boolean }): NecromanceSave {
  let s = save;
  for (let i = 0; i < 160 && s.combat && s.combat.phase !== 'SETTLED'; i++) {
    const b = s.combat;
    if (b.phase === 'AUTO_PENDING') {
      s = cmd(s, { kind: 'ADVANCE' });
      continue;
    }
    const enemy = b.participants.find(p => p.role === 'ENEMY')!;
    const heroId = s.identity.protagonistId;
    const heroRes = s.inventory.resourcesByOwner[heroId];
    const intent = b.control?.enemyIntent;
    const immune = (b.control?.interruptImmuneUntil ?? 0) > b.count;
    let abilityId: 'NRA_BIND' | 'NRA_HERO_DEFEND' | 'NRA_HERO_ATTACK' = 'NRA_HERO_ATTACK';
    if (options?.drainSp && heroRes.sp >= 12) {
      abilityId = 'NRA_BIND';
    } else if (intent && intent.targetId === heroId && !immune && heroRes.sp >= 12) {
      abilityId = 'NRA_BIND';
    } else if (intent && intent.targetId === heroId && intent.resolveAt <= b.count + 12) {
      abilityId = 'NRA_HERO_DEFEND';
    }
    const targetId = abilityId === 'NRA_HERO_DEFEND' ? heroId : enemy.id;
    s = cmd(s, b.control?.form
      ? { kind: 'ACT_FORM', abilityId, targetId, mode: 'NONE', directive: null, policyChanges: {}, strikeBinding: 'KEEP' }
      : { kind: 'ACT_TACTICAL', abilityId, targetId, directive: null, policyChanges: {} });
  }
  while (s.ownership.opportunities.some(o => o.choice === null)) {
    const pending = s.ownership.opportunities.find(o => o.choice === null)!;
    const choice = s.ownership.ownedIds.length < 3 ? 'ACQUIRE' : 'MATERIAL';
    s = cmd(s, { kind: 'ACQUIRE', opportunityId: pending.opportunityId, choice });
  }
  return s;
}

function advanceToHeroTurn(save: NecromanceSave): NecromanceSave {
  let s = save;
  for (let i = 0; i < 16 && s.combat && s.combat.phase === 'AUTO_PENDING'; i++) {
    s = cmd(s, { kind: 'ADVANCE' });
  }
  return s;
}

function heroAct(save: NecromanceSave, abilityId: 'NRA_BIND' | 'NRA_HERO_DEFEND' | 'NRA_HERO_ATTACK'): NecromanceSave {
  const b = save.combat!;
  const heroId = save.identity.protagonistId;
  const enemyId = b.participants.find(p => p.role === 'ENEMY')!.id;
  const targetId = abilityId === 'NRA_HERO_DEFEND' ? heroId : enemyId;
  const op: Operation = b.control?.form
    ? { kind: 'ACT_FORM', abilityId, targetId, mode: 'NONE', directive: null, policyChanges: {}, strikeBinding: 'KEEP' }
    : { kind: 'ACT_TACTICAL', abilityId, targetId, directive: null, policyChanges: {} };
  return cmd(save, op);
}

function reconstructDispersed(save: NecromanceSave): NecromanceSave {
  let s = save;
  for (const id of s.ownership.ownedIds) {
    if (s.actors.undeadById[id].dispersedExpeditionId !== null) {
      s = cmd(s, { kind: 'RECONSTRUCT', individualId: id });
    }
  }
  return s;
}

function buildArea3ClearBase(rulesetVersion: string, purpose: 'TRIAL' | undefined = 'TRIAL') {
  let s = createNecromanceGame({
    seed: 42,
    worldId: `test_bell_${rulesetVersion.replace(/[^A-Za-z0-9_-]/g, '_')}`,
    rulesetVersion,
    ...(purpose ? { purpose } : {}),
  });

  // Clear Area 1 (Collapsed Road)
  s = cmd(s, { kind: 'OPENING_BEGIN' });
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = finishBattle(cmd(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_FIRST' }));
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_SAFE' });
  s = cmd(s, { kind: 'RECOVER' });
  if (s.ownership.ownedIds.length > 0) {
    s = cmd(s, { kind: 'PREPARE', deployedIds: s.ownership.ownedIds.slice(0, 3), core: s.progression.core });
  }
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_STREET' });
  s = cmd(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'SURVEY_STREET' });
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_SIDE_SHELL' });
  s = finishBattle(cmd(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_SHELL' }));
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_STREET' });
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_SIDE_WISP' });
  s = finishBattle(cmd(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_WISP' }));
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_STREET' });
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_GATE' });
  s = finishBattle(cmd(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_GUARDIAN' }));
  s = cmd(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'OBSERVE_REMAINS' });
  s = cmd(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'LOOK_AROUND' });
  s = cmd(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'CONFIRM_PASSAGE' });
  s = cmd(s, { kind: 'RETURN' });

  s = reconstructDispersed(s);
  if (s.ownership.ownedIds.length > 0) {
    s = cmd(s, { kind: 'PREPARE', deployedIds: s.ownership.ownedIds.slice(0, 3), core: s.progression.core });
  }

  // Clear Area 2 (Old Sluice)
  s = cmd(s, { kind: 'OPENING_ENTER_AREA', areaId: 'OLD_SLUICE', boardVersion: 'NB-AREA-BOARD-2.0.0' });
  for (const tileId of ['sluice_approach_east', 'sluice_patrol', 'sluice_drain_walk', 'sluice_cabinet', 'sluice_sluicegate', 'sluice_boss', 'sluice_exit']) {
    s = finishBattle(cmd(s, { kind: 'OPENING_BOARD_STEP', tileId }));
  }
  s = reconstructDispersed(s);
  if (s.ownership.ownedIds.length < 3) {
    s = cmd(s, { kind: 'OPENING_ENTER_AREA', areaId: 'OLD_SLUICE', boardVersion: 'NB-AREA-BOARD-2.0.0' });
    for (const tileId of ['sluice_approach_west', 'sluice_shell_nest', 'sluice_ditch', 'sluice_valve_room', 'sluice_exit']) {
      s = finishBattle(cmd(s, { kind: 'OPENING_BOARD_STEP', tileId }));
    }
    s = reconstructDispersed(s);
  }

  // Wounded / low-SP branch: clear Area 3 boss solo without returning to B0, draining SP during the boss fight
  let woundedLowSp = cmd(s, { kind: 'PREPARE', deployedIds: [], core: s.progression.core });
  woundedLowSp = cmd(woundedLowSp, { kind: 'OPENING_ENTER_AREA', areaId: 'OLD_TOWN_GUARDHOUSE' });
  for (const tileId of ['guardhouse_tracks', 'guardhouse_watchpost', 'guardhouse_courtyard', 'guardhouse_stone_bench', 'guardhouse_aid_box', 'guardhouse_front', 'guardhouse_boss']) {
    woundedLowSp = finishBattle(cmd(woundedLowSp, { kind: 'OPENING_BOARD_STEP', tileId }), { drainSp: tileId === 'guardhouse_boss' });
  }

  // Normal branch: clear Area 3 boss and return to B0
  let returned = cmd(s, { kind: 'OPENING_ENTER_AREA', areaId: 'OLD_TOWN_GUARDHOUSE' });
  for (const tileId of ['guardhouse_tracks', 'guardhouse_watchpost', 'guardhouse_courtyard', 'guardhouse_stone_bench', 'guardhouse_aid_box', 'guardhouse_front', 'guardhouse_boss', 'guardhouse_exit']) {
    returned = finishBattle(cmd(returned, { kind: 'OPENING_BOARD_STEP', tileId }));
  }
  returned = reconstructDispersed(returned);

  return { returned, woundedLowSp };
}

function startBellTrial(base: NecromanceSave, undeadCount: number, equipBind = true): NecromanceSave {
  let s = structuredClone(base);
  if (s.expedition.location === 'SAFE') {
    s = cmd(s, { kind: 'PREPARE', deployedIds: s.ownership.ownedIds.slice(0, undeadCount), core: s.progression.core });
    if (!equipBind) {
      const policies = Object.fromEntries(s.ownership.ownedIds.map(id => [id, s.actors.undeadById[id].policy]));
      s = cmd(s, { kind: 'PREPARE_TACTICS', loadout: { hero: [], necromancy: null, free: null }, policies });
    }
  }
  s = cmd(s, { kind: 'OPENING_ENCOUNTER', definitionId: necromanceBellTowerMidbossRules.encounter.id });
  return advanceToHeroTurn(s);
}

test('Bell Tower mid-boss: identical-start comparison (bind vs defend vs direct hit) and 3-phase cycle across geared & ungeared Area-3-clear builds', () => {
  const expectedBoss = NecromanceExecutionRules.encounter(
    1,
    necromanceBellTowerMidbossRules.encounter.speciesId,
    necromanceBellTowerMidbossRules.encounter.rank,
    necromanceBellTowerMidbossRules.encounter.combat,
  );
  assert.equal(expectedBoss.maxHp, 1489);
  assert.equal(expectedBoss.atk, 239);

  for (const rulesetVersion of [NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION]) {
    const { returned } = buildArea3ClearBase(rulesetVersion);
    const start = startBellTrial(returned, 0, true);
    const heroId = start.identity.protagonistId;
    const startHero = start.combat!.participants.find(p => p.role === 'PROTAGONIST')!;
    const startEnemy = start.combat!.participants.find(p => p.role === 'ENEMY')!;

    assert.equal(startEnemy.stats.maxHp, expectedBoss.maxHp);
    assert.equal(startEnemy.stats.atk, expectedBoss.atk);
    assert.equal(start.combat!.phase, 'WAITING_INPUT');
    assert.equal(start.combat!.activeId, heroId);
    assert.equal(start.combat!.control!.enemyIntent?.kind, 'HEAVY');
    assert.equal(start.combat!.control!.enemyIntent?.targetId, heroId);
    assert.equal(start.combat!.control!.enemyIntent?.resolveAt, 14);
    assert.equal(start.combat!.count, 12);

    const startHp = start.inventory.resourcesByOwner[heroId].hp;
    const startSp = start.inventory.resourcesByOwner[heroId].sp;

    // Option A: Bind 1st Bell Strike -> cancels intent, starts interrupt immunity, 2nd Bell Strike arrives during immunity -> Defend blocks it -> 3rd Bell Strike arrives after immunity ends -> Bind stops it again!
    let bound = heroAct(start, 'NRA_BIND');
    assert.equal(bound.combat!.control!.enemyIntent, null);
    assert.equal(bound.combat!.control!.metrics.interrupts, 1);
    assert.equal(bound.combat!.control!.interruptImmuneUntil, 60);
    assert.equal(bound.inventory.resourcesByOwner[heroId].sp, startSp - 12);

    // Advance until 2nd Bell Strike is telegraphed during interruptImmuneUntil
    let secondIntentSeen = false;
    for (let i = 0; i < 6; i++) {
      bound = advanceToHeroTurn(bound);
      const ctrl = bound.combat!.control!;
      if (ctrl.enemyIntent?.kind === 'HEAVY' && ctrl.interruptImmuneUntil > bound.combat!.count) {
        secondIntentSeen = true;
        break;
      }
      bound = heroAct(bound, 'NRA_HERO_ATTACK');
    }
    assert.ok(secondIntentSeen, `${rulesetVersion}: 2nd Bell Strike must arrive during interruptImmuneUntil`);
    assert.ok(bound.combat!.control!.enemyIntent!.resolveAt > bound.combat!.count);
    assert.ok(bound.combat!.control!.enemyIntent!.resolveAt < bound.combat!.count + 12, 'Hero defend must cover 2nd Bell Strike before expiring');

    // Verify mid-battle save/resume preserves intent, CTB count, and interruptImmuneUntil
    const resumed = decodeNecromanceSave(encodeNecromanceSave(bound));
    assert.equal(resumed.combat!.count, bound.combat!.count);
    assert.deepEqual(resumed.combat!.control!.enemyIntent, bound.combat!.control!.enemyIntent);
    assert.equal(resumed.combat!.control!.interruptImmuneUntil, bound.combat!.control!.interruptImmuneUntil);

    // Defend against 2nd Bell Strike during immunity
    const hpBefore2nd = resumed.inventory.resourcesByOwner[heroId].hp;
    const spBefore2nd = resumed.inventory.resourcesByOwner[heroId].sp;
    const prevBefore2nd = resumed.combat!.control!.metrics.prevented;
    let after2ndDefend = advanceToHeroTurn(heroAct(resumed, 'NRA_HERO_DEFEND'));
    const prevented2nd = after2ndDefend.combat!.control!.metrics.prevented - prevBefore2nd;
    assert.ok(prevented2nd > 0, `${rulesetVersion}: Defend must prevent damage on 2nd Bell Strike`);
    assert.ok(after2ndDefend.inventory.resourcesByOwner[heroId].hp > 0);
    assert.ok(after2ndDefend.inventory.resourcesByOwner[heroId].hp < hpBefore2nd);
    assert.ok(after2ndDefend.inventory.resourcesByOwner[heroId].sp >= spBefore2nd, 'Defend must not spend SP');

    // Advance until 3rd Bell Strike arrives after interruptImmuneUntil expires, then Bind stops it again
    let thirdIntentSeen = false;
    let cursor = after2ndDefend;
    for (let i = 0; i < 12; i++) {
      cursor = advanceToHeroTurn(cursor);
      if (!cursor.combat || cursor.combat.phase === 'SETTLED') break;
      const ctrl = cursor.combat.control!;
      if (ctrl.enemyIntent?.kind === 'HEAVY' && cursor.combat.count >= ctrl.interruptImmuneUntil) {
        thirdIntentSeen = true;
        break;
      }
      cursor = heroAct(cursor, 'NRA_HERO_ATTACK');
    }
    assert.ok(thirdIntentSeen, `${rulesetVersion}: 3rd Bell Strike must arrive after interrupt immunity expires`);
    const after3rdBind = heroAct(cursor, 'NRA_BIND');
    assert.equal(after3rdBind.combat!.control!.enemyIntent, null);
    assert.equal(after3rdBind.combat!.control!.metrics.interrupts, 2);

    // Option B: Defend 1st Bell Strike (0 SP)
    const defended = advanceToHeroTurn(heroAct(start, 'NRA_HERO_DEFEND'));
    const defendDamage = startHp - defended.inventory.resourcesByOwner[heroId].hp;
    const defendPrevented = defended.combat!.control!.metrics.prevented;
    assert.ok(defendPrevented > 0);
    assert.equal(defended.inventory.resourcesByOwner[heroId].sp, startSp);

    // Option C: Direct unguarded hit (Hero attacks instead of binding or defending)
    const unguarded = advanceToHeroTurn(heroAct(start, 'NRA_HERO_ATTACK'));
    const directDamage = startHp - unguarded.inventory.resourcesByOwner[heroId].hp;
    assert.equal(unguarded.combat!.control!.metrics.prevented, 0);
    assert.ok(directDamage > defendDamage, `${rulesetVersion}: direct damage (${directDamage}) must exceed defended damage (${defendDamage})`);

    console.log(JSON.stringify({
      rulesetVersion,
      heroMaxHp: startHero.stats.maxHp,
      heroMaxSp: startHero.stats.maxSp,
      bossMaxHp: startEnemy.stats.maxHp,
      bossAtk: startEnemy.stats.atk,
      firstBellBind: { hp: bound.inventory.resourcesByOwner[heroId].hp, spAfterBind: startSp - 12, immuneUntil: 60 },
      firstBellDefend: { damage: defendDamage, prevented: defendPrevented, hpAfter: defended.inventory.resourcesByOwner[heroId].hp, spAfter: defended.inventory.resourcesByOwner[heroId].sp, nextHeroTurn: defended.combat!.count },
      firstBellDirect: { damage: directDamage, hpAfter: unguarded.inventory.resourcesByOwner[heroId].hp, spAfter: unguarded.inventory.resourcesByOwner[heroId].sp, nextHeroTurn: unguarded.combat!.count },
      secondBellDuringImmunity: { count: resumed.combat!.count, resolveAt: resumed.combat!.control!.enemyIntent!.resolveAt, immuneUntil: resumed.combat!.control!.interruptImmuneUntil, prevented: prevented2nd },
      thirdBellPostImmunity: { count: cursor.combat!.count, resolveAt: cursor.combat!.control!.enemyIntent!.resolveAt, interruptsAfterBind: after3rdBind.combat!.control!.metrics.interrupts },
    }));
  }
});

test('Bell Tower mid-boss: 1 to 3 undead parties, no-bind loadout, and wounded/low-SP Area-3-clear state', () => {
  const { returned } = buildArea3ClearBase(NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION);
  assert.ok(returned.ownership.ownedIds.length >= 3, 'Natural progression should own at least 3 undead');

  for (const undeadCount of [1, 2, 3]) {
    const start = startBellTrial(returned, undeadCount, true);
    const heroId = start.identity.protagonistId;
    assert.equal(start.combat!.participants.filter(p => p.role === 'UNDEAD').length, undeadCount);
    assert.equal(start.combat!.control!.enemyIntent?.targetId, heroId, `First Bell Strike must target hero with ${undeadCount} undead`);
    const defended = advanceToHeroTurn(heroAct(start, 'NRA_HERO_DEFEND'));
    assert.ok(defended.combat!.control!.metrics.prevented > 0, `Defend must prevent damage with ${undeadCount} undead`);
  }

  // No-bind loadout can still defend at 0 SP
  const noBind = startBellTrial(returned, 0, false);
  const noBindDefended = advanceToHeroTurn(heroAct(noBind, 'NRA_HERO_DEFEND'));
  assert.ok(noBindDefended.combat!.control!.metrics.prevented > 0);
  assert.ok(noBindDefended.inventory.resourcesByOwner[noBind.identity.protagonistId].hp > 0);

  // Wounded / low-SP state right after Area 3 boss without returning to B0
  const { woundedLowSp } = buildArea3ClearBase(NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION);
  const heroId = woundedLowSp.identity.protagonistId;
  const startWounded = startBellTrial(woundedLowSp, 0, true);
  const hpBefore = startWounded.inventory.resourcesByOwner[heroId].hp;
  const spBefore = startWounded.inventory.resourcesByOwner[heroId].sp;
  assert.ok(hpBefore < startWounded.combat!.participants.find(p => p.role === 'PROTAGONIST')!.stats.maxHp, 'Wounded preset must start below max HP');
  assert.ok(spBefore < 12, `Low-SP preset must start with SP < 12 (actual: ${spBefore})`);
  const defendedWounded = advanceToHeroTurn(heroAct(startWounded, 'NRA_HERO_DEFEND'));
  assert.ok(defendedWounded.combat!.control!.metrics.prevented > 0);
  assert.ok(defendedWounded.inventory.resourcesByOwner[heroId].hp > 0, 'Wounded low-SP Hero must survive 1st Bell Strike by defending');
  assert.ok(defendedWounded.inventory.resourcesByOwner[heroId].sp > spBefore, 'Defending must recover SP');

  // Verify existing published Area 3 execution version bindings remain intact
  assert.ok(NecromanceExecutionRules.binding(NECROMANCE_OPENING_GUARDHOUSE_VERSION).rulesDigest.length > 0);
  assert.ok(NecromanceExecutionRules.binding(NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION).rulesDigest.length > 0);
  assert.ok(NecromanceExecutionRules.binding(NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION).rulesDigest.length > 0);
});

function clearArea1(save: NecromanceSave): NecromanceSave {
  let s = cmd(save, { kind: 'OPENING_BEGIN' });
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = finishBattle(cmd(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_FIRST' }));
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_SAFE' });
  s = cmd(s, { kind: 'RECOVER' });
  if (s.ownership.ownedIds.length > 0) {
    s = cmd(s, { kind: 'PREPARE', deployedIds: s.ownership.ownedIds.slice(0, 3), core: s.progression.core });
  }
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_STREET' });
  s = cmd(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'SURVEY_STREET' });
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_SIDE_SHELL' });
  s = finishBattle(cmd(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_SHELL' }));
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_STREET' });
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_SIDE_WISP' });
  s = finishBattle(cmd(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_WISP' }));
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_STREET' });
  s = cmd(s, { kind: 'OPENING_MOVE', destinationId: 'D1_GATE' });
  s = finishBattle(cmd(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_GUARDIAN' }));
  s = cmd(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'OBSERVE_REMAINS' });
  s = cmd(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'LOOK_AROUND' });
  s = cmd(s, { kind: 'OPENING_INVESTIGATE', investigationId: 'CONFIRM_PASSAGE' });
  return reconstructDispersed(cmd(s, { kind: 'RETURN' }));
}

test('Bell Tower mid-boss is isolated from normal play, pre-guardhouse progression, and normal save store', async () => {
  // 1. Normal play after Area 1 return cannot start Bell Tower mid-boss
  const normal = clearArea1(createNecromanceGame({
    seed: 42,
    worldId: 'normal_isolation_check',
    rulesetVersion: NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION,
  }));

  assert.throws(
    () => cmd(normal, { kind: 'OPENING_ENCOUNTER', definitionId: necromanceBellTowerMidbossRules.encounter.id }),
    /TRIAL_SCOPE_REQUIRED/,
  );

  // 2. Normal play inside Old Sluice also cannot start Bell Tower mid-boss
  const normalInSluice = cmd(normal, { kind: 'OPENING_ENTER_AREA', areaId: 'OLD_SLUICE', boardVersion: 'NB-AREA-BOARD-2.0.0' });
  assert.throws(
    () => cmd(normalInSluice, { kind: 'OPENING_ENCOUNTER', definitionId: necromanceBellTowerMidbossRules.encounter.id }),
    /TRIAL_SCOPE_REQUIRED/,
  );

  // 3. Even a TRIAL save cannot start Bell Tower mid-boss right after Area 1 return or inside Old Sluice before clearing Area 3
  const trialEarly = clearArea1(createNecromanceGame({
    seed: 42,
    worldId: 'trial_early_isolation_check',
    rulesetVersion: NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION,
    purpose: 'TRIAL',
  }));

  assert.throws(
    () => cmd(trialEarly, { kind: 'OPENING_ENCOUNTER', definitionId: necromanceBellTowerMidbossRules.encounter.id }),
    /TRIAL_PREREQUISITE_REQUIRED/,
  );
  const trialInSluice = cmd(trialEarly, { kind: 'OPENING_ENTER_AREA', areaId: 'OLD_SLUICE', boardVersion: 'NB-AREA-BOARD-2.0.0' });
  assert.throws(
    () => cmd(trialInSluice, { kind: 'OPENING_ENCOUNTER', definitionId: necromanceBellTowerMidbossRules.encounter.id }),
    /TRIAL_PREREQUISITE_REQUIRED/,
  );

  // 4. Normal save store rejects TRIAL saves
  const store = new NecromanceSaveStore(new MemoryNecromanceAdapter());
  await assert.rejects(
    () => store.import(encodeNecromanceSave(trialEarly)),
    /TRIAL_NOT_NORMAL_SAVE/,
  );
});
