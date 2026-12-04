import { withOpeningBalanceCommand } from '../necromance/NecromanceOpeningBalanceCandidate.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION,
  NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION, NECROMANCE_EQUIPMENT_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION, OPENING_GROWTH_COMPARISON_VERSION, NECROMANCE_OPENING_GROWTH_VERSION,
  openingBalanceEquipmentStage1Definition, canonicalJson, sha256,
  resolveOpeningGrowthComparison, openingEncounterDefinition, enemyTargetFromEncounterRef,
  NECROMANCE_EQUIPMENT_SLOTS,
  NECROMANCE_CAMPAIGN_COMMANDER_VERSION,
  campaignFortRules,
  campaignFinaleRules,
  NecromanceEquipmentRules,
  necromanceEquipmentTuning,
  NecromanceExecutionRules,
  NecromanceRules,
  type NecromanceEquipmentItem,
} from '@necromance/cardinal-engine';
import {
  createNecromanceGame,
  applyNecromanceCommand,
  actorStats,
  actorStats18, openingEncounterCombatRules, OpeningBalanceCandidate,
  hasEquipmentSystem, decodeNecromanceSave, necromanceDeploymentLimit,
  predictNecromanceAutonomy,
  abilityUnavailable,
} from '../index.js';
import type { NecromanceSave, Operation, Command } from '../index.js';

function send(s: NecromanceSave, operation: Operation, candidate?: OpeningBalanceCandidate): NecromanceSave {
  const actionSeq = (s.receipts.byProducer.EQUIP_TEST?.highWater ?? 0) + 1;
  const command: Command = {
    producerId: 'EQUIP_TEST',
    actionSeq,
    expectedRevision: s.revision,
    commandId: 'EQUIP_CMD_' + actionSeq,
    operation,
  };
  return applyNecromanceCommand(s, command, candidate).save;
}

test('upgrading campaign save to NB-EQUIPMENT-1.0.0 initializes 5-slot equipment, link points and 18-stats', () => {
  const game = createNecromanceGame({
    worldId: 'UPGRADE_TEST_WORLD',
    seed: 42,
    rulesetVersion: NECROMANCE_CAMPAIGN_COMMANDER_VERSION,
  });
  assert.equal(hasEquipmentSystem(game), false);
  assert.equal(game.inventory.equipment, undefined);

  const s = send(game, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_VERSION });

  assert.equal(hasEquipmentSystem(s), true);
  assert.ok(s.inventory.equipment);
  assert.equal(s.inventory.equipment.items.length, 5);
  const eq = s.inventory.equipment!;
  for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
    const equippedId = eq.equipped[slot];
    assert.ok(equippedId);
    const item: NecromanceEquipmentItem | undefined = eq.items.find((elem: NecromanceEquipmentItem) => elem.id === equippedId);
    assert.ok(item);
    assert.equal(item.slot, slot);
  }

  const heroId = s.identity.protagonistId;
  const s18 = actorStats18(s, heroId);
  assert.ok(s18.maxHp > 0);
  assert.ok(s18.patk > 0);
  assert.ok(s18.pdef > 0);
  assert.ok(s18.guardBps >= 10000);

  const heroStats = actorStats(s, heroId);
  assert.equal(heroStats.maxHp, s18.maxHp);
  assert.equal(heroStats.maxSp, s18.maxSp);
  assert.equal(heroStats.def, s18.pdef);
});

test('equipment operations: EQUIP_ITEM, UPGRADE_ITEM, DISMANTLE_ITEM, ALLOCATE_LINK_POINTS and CAMPAIGN_REFIT', () => {
  let s = createNecromanceGame({
    worldId: 'OPS_TEST_WORLD',
    seed: 99,
    rulesetVersion: NECROMANCE_EQUIPMENT_VERSION,
  });
  assert.equal(hasEquipmentSystem(s), true);
  const heroId = s.identity.protagonistId;
  const eq = s.inventory.equipment!;

  // 1. EQUIP_ITEM
  const customBody = NecromanceEquipmentRules.buildItem({
    id: 'CUSTOM_BODY_1',
    slot: 'BODY',
    archetype: 'AEGIS',
    rarity: 'RARE',
    depth: 10,
    plusLevel: 0,
  });
  eq.items.push(customBody);
  s = send(s, { kind: 'EQUIP_ITEM', itemId: 'CUSTOM_BODY_1' });
  assert.equal(s.inventory.equipment!.equipped.BODY, 'CUSTOM_BODY_1');

  // 2. UPGRADE_ITEM
  s.inventory.wallet.col += 100000;
  s.inventory.wallet.researchRemnants += 10;
  const colBefore = s.inventory.wallet.col;
  const remnantsBefore = s.inventory.wallet.researchRemnants;
  s = send(s, { kind: 'UPGRADE_ITEM', itemId: 'CUSTOM_BODY_1' });
  const upgraded = s.inventory.equipment!.items.find(i => i.id === 'CUSTOM_BODY_1')!;
  assert.equal(upgraded.plusLevel, 1);
  assert.ok(s.inventory.wallet.col < colBefore);
  assert.ok(s.inventory.wallet.researchRemnants < remnantsBefore);

  // 3. DISMANTLE_ITEM
  const junkItem = NecromanceEquipmentRules.buildItem({
    id: 'JUNK_ARM_1',
    slot: 'ARM',
    archetype: 'BASTION',
    rarity: 'COMMON',
    depth: 5,
    plusLevel: 0,
  });
  s.inventory.equipment!.items.push(junkItem);
  assert.throws(() => send(s, { kind: 'DISMANTLE_ITEM', itemId: 'CUSTOM_BODY_1' }), /EQUIPMENT_EQUIPPED_PROTECTED/);

  const colBeforeDismantle = s.inventory.wallet.col;
  const remnantsBeforeDismantle = s.inventory.wallet.researchRemnants;
  s = send(s, { kind: 'DISMANTLE_ITEM', itemId: 'JUNK_ARM_1' });
  assert.equal(s.inventory.equipment!.items.some(i => i.id === 'JUNK_ARM_1'), false);
  assert.ok(s.inventory.wallet.col > colBeforeDismantle);
  assert.ok(s.inventory.wallet.researchRemnants > remnantsBeforeDismantle);

  // 4. ALLOCATE_LINK_POINTS
  s.progression.necromancy.level = 20;
  const totalPoints = NecromanceEquipmentRules.availableLinkPoints(20);
  assert.equal(totalPoints, 57);
  s = send(s, { kind: 'ALLOCATE_LINK_POINTS', hpPoints: 20, atkPoints: 20, defPoints: 17 });
  assert.deepEqual(s.progression.linkAllocation, { hpPoints: 20, atkPoints: 20, defPoints: 17 });

  // 5. CAMPAIGN_REFIT across all 5 slots
  s.campaign!.active = true;
  s.campaign!.depth = campaignFortRules.campDepth; // depth 25
  s.expedition.depth = campaignFortRules.campDepth;
  s.expedition.location = 'SAFE';
  for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
    const cur = s.inventory.equipment!.items.find(i => i.id === s.inventory.equipment!.equipped[slot])!;
    cur.depth = 1;
  }
  s.inventory.weapon.depth = 1;
  s.inventory.resourcesByOwner[heroId].hp = 10;

  s = send(s, { kind: 'CAMPAIGN_REFIT' });
  for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
    const refittedId = s.inventory.equipment!.equipped[slot];
    const refittedItem = s.inventory.equipment!.items.find(i => i.id === refittedId)!;
    assert.equal(refittedItem.depth, 25);
    assert.equal(refittedItem.rarity, 'COMMON');
  }
  assert.equal(s.inventory.weapon.depth, 25);
  const heroRefitStats = actorStats(s, heroId);
  assert.equal(s.inventory.resourcesByOwner[heroId].hp, heroRefitStats.maxHp);
  assert.equal(s.inventory.resourcesByOwner[heroId].sp, heroRefitStats.maxSp);
});

test('Monarch combat at depth 100 under NB-EQUIPMENT-1.0.0 survives HEAVY strike and settles VICTORY across tactics', () => {
  const setupMonarchBattle = (tacticsMode: 'ATTACK' | 'BREAK' | 'GUARD' | 'AUTONOMY') => {
    let s = createNecromanceGame({
      worldId: 'MONARCH_TEST_WORLD_' + tacticsMode,
      seed: 42,
      rulesetVersion: NECROMANCE_EQUIPMENT_VERSION,
    });

    const heroId = s.identity.protagonistId;
    s.progression.hero = { level: 99, xp: 0 };
    s.progression.necromancy = { level: 99, xp: 0 };

    // Acquire 3 undead of different species
    const speciesList = ['NRS_SHELL', 'NRS_WISP', 'NRS_WOLF'] as const;
    const policies = {
      NRS_SHELL: 'GUARD',
      NRS_WISP: 'ASSAULT',
      NRS_WOLF: 'ASSAULT',
    } as const;
    const undeadIds: string[] = [];

    for (let i = 0; i < speciesList.length; i++) {
      const spId = speciesList[i];
      const uId = `UND_${spId}_${i}`;
      s.actors.undeadById[uId] = {
        individualId: uId,
        coreId: 'DOMINION',
        name: `Servant_${spId}`,
        origin: {
          kind: 'ECOLOGICAL_MONSTER',
          speciesId: spId,
          encounterId: 'enc_' + i,
          bodyId: 'body_' + i,
          opportunityId: 'opp_' + i,
          victoryResultId: 'vic_' + i,
        },
        growth: { level: 99, xp: 0 },
        policy: policies[spId],
        favorite: false,
        dispersedExpeditionId: null,
      };
      s.ownership.ownedIds.push(uId);
      undeadIds.push(uId);
      const uStats = actorStats(s, uId);
      s.inventory.resourcesByOwner[uId] = { hp: uStats.maxHp, sp: uStats.maxSp };
    }

    // Prepare party with 3 undead and DOMINION core
    s = send(s, { kind: 'PREPARE', deployedIds: undeadIds, core: 'DOMINION' });

    // Starter items scaled to depth 100
    const starter100 = NecromanceEquipmentRules.starterSet(s.worldId, 100);
    s.inventory.equipment = {
      items: starter100.items,
      equipped: starter100.equipped,
      lottery: { unlockedDepth: 100, cachedBaseUniqueRate: 100000, uniquePityPoints: 0 },
    };
    s.inventory.weapon = { id: starter100.equipped.WEAPON, depth: 100 };
    s.progression.linkAllocation = NecromanceEquipmentRules.defaultLinkAllocation(99);

    // Refresh resources to full Lv.99 / Depth 100 stats
    const heroStats = actorStats(s, heroId);
    s.inventory.resourcesByOwner[heroId] = { hp: heroStats.maxHp, sp: heroStats.maxSp };
    for (const uId of undeadIds) {
      const uStats = actorStats(s, uId);
      s.inventory.resourcesByOwner[uId] = { hp: uStats.maxHp, sp: uStats.maxSp };
    }

    // Teach and equip required abilities
    s.progression.training = {
      learned: ['NRA_HERO_ATTACK', 'NRA_HERO_DEFEND', 'NRA_HERO_GUARD', 'NRA_HERO_BREAK', 'NRA_BIND', 'NRA_DOMINION'],
      lessonResults: [],
      loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null },
    };

    // Campaign prerequisites for Monarch confront at depth 100
    s.campaign!.active = true;
    s.campaign!.depth = campaignFinaleRules.depth; // depth 100
    s.expedition.depth = campaignFinaleRules.depth; // depth 100
    s.campaign!.throneApproachResultId = 'result_throne_approach';
    s.knowledge!.factsByViewer[heroId]['NB_FACT_THRONE_APPROACHED'] = {
      sourceResultId: 'result_throne_approach',
      observationId: 'fact_throne',
      observedByCommandId: 'setup_cmd',
      observedAtRevision: 1,
    };
    s.expedition.location = 'FIELD';

    // Start confrontation
    s = send(s, { kind: 'CAMPAIGN_CONFRONT' });
    assert.ok(s.combat);
    assert.equal(s.combat.storyActor?.label, '魔王');

    const b = s.combat;
    const enemyActor = b.participants.find(p => p.role === 'ENEMY')!;
    assert.equal(enemyActor.stats.maxHp, 1985126);

    let turns = 0;
    let sawIntentStrike = false;
    let sawPreventedDamage = false;

    while (s.combat && s.combat.phase !== 'SETTLED' && turns < 250) {
      turns++;
      if (s.combat.phase === 'AUTO_PENDING') {
        if (s.combat.control?.enemyIntent) {
          sawIntentStrike = true;
        }
        s = send(s, { kind: 'ADVANCE' });
        continue;
      }

      const activeCombat = s.combat;
      const ctrl = activeCombat.control!;
      const intent = ctrl.enemyIntent;
      const heroActor = activeCombat.participants.find(p => p.id === heroId)!;
      const enemyId = enemyActor.id;

      if (intent) {
        sawIntentStrike = true;
      }

      let op: Operation;
      if (tacticsMode === 'ATTACK') {
        op = { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemyId, directive: null, policyChanges: {} };
      } else if (tacticsMode === 'BREAK') {
        const canBreak = !abilityUnavailable(s, heroId, 'NRA_HERO_BREAK', enemyId) && s.inventory.resourcesByOwner[heroId].sp >= 35;
        const abilityId = canBreak ? 'NRA_HERO_BREAK' : 'NRA_HERO_ATTACK';
        op = { kind: 'ACT_TACTICAL', abilityId, targetId: enemyId, directive: null, policyChanges: {} };
      } else if (tacticsMode === 'GUARD') {
        const guardWindow = intent !== null && activeCombat.count + NecromanceExecutionRules.wait(NecromanceRules.ability('NRA_HERO_ATTACK').nextWait, heroActor.stats.agi) >= intent.resolveAt;
        if (intent && guardWindow && !ctrl.effects.some(e => e.kind === 'GUARD' && e.targetId === intent.targetId) && !abilityUnavailable(s, heroId, 'NRA_HERO_GUARD', intent.targetId)) {
          op = { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_GUARD', targetId: intent.targetId, directive: null, policyChanges: {} };
        } else if (intent) {
          op = { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_DEFEND', targetId: heroId, directive: null, policyChanges: {} };
        } else {
          op = { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemyId, directive: null, policyChanges: {} };
        }
      } else {
        // AUTONOMY: Hero defends during enemy windup so autonomous NRS_SHELL casts NRA_CARAPACE in the guard window; otherwise attacks/breaks
        if (intent) {
          op = { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_DEFEND', targetId: heroId, directive: null, policyChanges: {} };
        } else if (!abilityUnavailable(s, heroId, 'NRA_HERO_BREAK', enemyId) && s.inventory.resourcesByOwner[heroId].sp >= 35) {
          op = { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_BREAK', targetId: enemyId, directive: null, policyChanges: {} };
        } else {
          op = { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemyId, directive: null, policyChanges: {} };
        }
      }

      s = send(s, op);
      if (s.combat && s.combat.control && s.combat.control.metrics.prevented > 0) {
        sawPreventedDamage = true;
      }
    }

    assert.ok(s.combat);
    assert.equal(s.combat.outcome, 'VICTORY');
    assert.ok(sawIntentStrike, 'Expected Monarch to prepare intent strike');
    assert.ok(s.inventory.resourcesByOwner[heroId].hp > 0, 'Protagonist must survive');

    return {
      turns,
      sawIntentStrike,
      sawPreventedDamage,
      prevented: s.combat.control?.metrics.prevented ?? 0,
      heroDamage: s.combat.control?.metrics.heroDamage ?? 0,
      undeadDamage: s.combat.control?.metrics.undeadDamage ?? 0,
    };
  };

  const attackResult = setupMonarchBattle('ATTACK');
  const breakResult = setupMonarchBattle('BREAK');
  const guardResult = setupMonarchBattle('GUARD');
  const autonomyResult = setupMonarchBattle('AUTONOMY');

  // Verify that GUARD and AUTONOMY tactics successfully prevented damage with guard
  assert.ok(guardResult.sawPreventedDamage, 'Guard tactic must record prevented damage');
  assert.ok(guardResult.prevented > 0, 'Prevented metric must be > 0');
  assert.ok(autonomyResult.sawPreventedDamage, 'Autonomy tactic must record prevented damage');
  assert.ok(autonomyResult.prevented > 0, 'Prevented metric must be > 0');

  // All 4 tactics settle VICTORY against the Monarch
  assert.ok(attackResult.turns > 0);
  assert.ok(breakResult.turns > 0);
  assert.ok(guardResult.turns > 0);
  assert.ok(autonomyResult.turns > 0);
});

test('P1 compresses only level increments and separates individual and link attack', () => {
  const growth = { hero: { level: 7, xp: 0 }, necromancy: { level: 7, xp: 0 } };
  const equipment = NecromanceEquipmentRules.starterSet('P1_TEST').items;
  const version = OPENING_GROWTH_COMPARISON_VERSION;
  const full = NecromanceEquipmentRules.heroStats18(growth, equipment);
  const lv1 = NecromanceEquipmentRules.heroStats18({ ...growth, hero: { level: 1, xp: 0 } }, equipment);
  const hp = NecromanceEquipmentRules.heroStats18(growth, equipment, undefined, { version, heroHp: true });
  const patk = NecromanceEquipmentRules.heroStats18(growth, equipment, undefined, { version, heroPatk: true });
  assert.deepEqual(hp, { ...full, maxHp: lv1.maxHp + Math.floor((full.maxHp - lv1.maxHp) * .75) });
  assert.deepEqual(patk, { ...full, patk: lv1.patk + Math.floor((full.patk - lv1.patk) * .75) });
  const allocation = { hpPoints: 0, atkPoints: NecromanceEquipmentRules.availableLinkPoints(7), defPoints: 0 };
  const linked = NecromanceEquipmentRules.heroStats18(growth, equipment, allocation);
  const link = NecromanceEquipmentRules.heroStats18(growth, equipment, allocation, { version, linkAtk: true });
  const gearLink = equipment.reduce((sum, item) => sum + item.stats.linkAtkBps, 0);
  assert.deepEqual(link, { ...linked, linkAtkBps: gearLink + Math.floor((linked.linkAtkBps - gearLink) * .75) });
  const fullUndead = NecromanceEquipmentRules.undeadStats18('NRS_WOLF', 7, 7, linked);
  const base = NecromanceEquipmentRules.undeadStats18('NRS_WOLF', 1, 7, linked).base;
  const individual = NecromanceEquipmentRules.undeadStats18('NRS_WOLF', 7, 7, linked, { version, undeadPatk: true });
  const compressed = base.atk + Math.floor((fullUndead.base.atk - base.atk) * .75);
  assert.equal(individual.stats18.patk, Math.floor(compressed * (10000 + linked.linkAtkBps) / 10000));
  assert.equal(individual.stats18.matk, fullUndead.stats18.matk);
  assert.deepEqual(individual.linkBps, fullUndead.linkBps);
});

test('P1 encounter curves are strictly monotonic after Cardinal rounding, with a bounded bell bonus', () => {
  const version = OPENING_GROWTH_COMPARISON_VERSION;
  const save = createNecromanceGame({ rulesetVersion: NECROMANCE_OPENING_GROWTH_VERSION, worldId: 'P1_CURVE', seed: 42 });
  const areas = ['COLLAPSED_ROAD', 'OLD_SLUICE', 'OLD_TOWN_GUARDHOUSE', 'BELL_TOWER_RUINS'] as const;
  const stats = (id: string) => {
    const encounter = openingEncounterDefinition(id);
    return NecromanceExecutionRules.encounter(1, enemyTargetFromEncounterRef(encounter), encounter.rank, openingEncounterCombatRules(save, id), save.rules.rulesetVersion);
  };
  const first = stats('NBO_ENCOUNTER_FIRST');
  const slots = areas.map(area => resolveOpeningGrowthComparison(area).slots);
  const baseline = slots.map(ids => ids.map(stats));
  for (const curve of ['anchored', 'floor'] as const) {
    for (const bellBonus of [undefined, true] as const) {
      const candidate = new OpeningBalanceCandidate({ growth: { version, curve, ...(bellBonus && { bellBonus }) } });
      withOpeningBalanceCommand(save, candidate, () => {
        assert.deepEqual(stats('NBO_ENCOUNTER_FIRST'), first);
        for (const [index, ids] of slots.entries()) {
          for (const [slot, id] of ids.entries()) {
            const actual = stats(id), before = baseline[index][slot];
            assert.deepEqual({ ...actual, maxHp: before.maxHp, atk: before.atk }, before);
            if (index > 0) {
              const prior = stats(slots[index - 1][slot]);
              assert.ok(actual.maxHp > prior.maxHp);
              assert.ok(actual.atk > prior.atk);
            }
            if (curve === 'floor') {
              assert.ok(actual.maxHp >= before.maxHp);
              assert.ok(actual.atk >= before.atk);
            }
          }
        }
      });
    }
    const bell = () => stats(slots[3][2]);
    let without = bell();
    let withBonus = bell();
    withOpeningBalanceCommand(save, new OpeningBalanceCandidate({ growth: { version, curve } }), () => { without = bell(); });
    withOpeningBalanceCommand(save, new OpeningBalanceCandidate({ growth: { version, curve, bellBonus: true } }), () => { withBonus = bell(); });
    assert.equal(withBonus.maxHp, Math.floor(without.maxHp * 10300 / 10000));
    assert.equal(withBonus.atk, Math.floor(without.atk * 10300 / 10000));
  }
});

test('shop ladder rebuilds starter gear only after its boss victory and leaves loot coefficients alone', () => {
  const growth = { version: OPENING_GROWTH_COMPARISON_VERSION } as const;
  const ladder = { shopScaleBps: 8500 } as const;
  assert.throws(() => new OpeningBalanceCandidate({ growth, shopLadder: ladder }), /Invalid shop ladder/);
  assert.throws(() => new OpeningBalanceCandidate({
    growth, shopEquipmentComparison: true, shopLadder: { ...ladder, commonStepBps: 500 } as typeof ladder,
  }), /Invalid shop ladder/);
  const candidate = new OpeningBalanceCandidate({ growth, shopEquipmentComparison: true, shopLadder: ladder });
  const otherUnlocks = { WEAPON: 'B', BODY: 'A', HEAD: 'B', ARM: 'B', ACCESSORY: 'C' } as const;
  const delayedWeapon = new OpeningBalanceCandidate({
    growth, shopEquipmentComparison: true, shopLadder: { ...ladder, unlockAfter: otherUnlocks },
  });
  assert.notEqual(delayedWeapon.id, candidate.id);
  let save = createNecromanceGame({
    rulesetVersion: NECROMANCE_OPENING_GROWTH_VERSION, worldId: 'SHOP_LADDER', seed: 42,
  }, candidate);
  save.expedition.siteId = 'B0';
  save.story!.results.NBO_RETURN = {
    resultId: 'NBO_RETURN', definitionId: 'NBO_RETURN', instanceId: 'RETURN_FIXTURE',
    scope: 'PERSONAL_STORY', ownerId: save.identity.protagonistId, occurrence: 1,
    participants: [save.identity.protagonistId], causeCommandId: 'RETURN_FIXTURE', causalResultIds: [],
  };
  save = send(save, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_GROWTH_VERSION }, candidate);
  const firstEquipment = save.inventory.equipment!;
  const loot = NecromanceEquipmentRules.buildItem({
    id: 'SHOP_LADDER_LOOT', slot: 'BODY', archetype: 'AEGIS', rarity: 'RARE', depth: 1,
  });
  firstEquipment.items.push(loot);
  save.inventory.wallet.col = 100000;
  save.inventory.wallet.researchRemnants = 1000;

  const record = (definitionId: string, outcome: 'VICTORY' | 'DEFEAT') => {
    save.story!.encounters[definitionId] = {
      definitionId, outcome, instanceId: definitionId, scope: 'PERSONAL_STORY',
      ownerId: save.identity.protagonistId, occurrence: 1, siteId: 'D1_GATE', resultId: null, opportunityId: null,
    };
  };
  const upgradeSlots = (unlocked: readonly string[]) => {
    for (const original of firstEquipment.items.filter(item => item.id !== loot.id)) {
      const current = save.inventory.equipment!.items.find(item => item.id === original.id)!;
      const worn = !unlocked.includes(current.slot);
      save = send(save, { kind: 'UPGRADE_ITEM', itemId: current.id }, candidate);
      const expected = NecromanceEquipmentRules.buildItem({
        ...current, plusLevel: Math.min(current.plusLevel + 1, maxPlus), baseScaleBps: worn ? 1250 : ladder.shopScaleBps, worn,
      }, undefined, true);
      assert.deepEqual(save.inventory.equipment!.items.find(item => item.id === current.id), expected);
    }
  };
  const maxPlus = NecromanceEquipmentRules.snapshot().rarityRules.COMMON.maxPlus;
  record('NBO_ENCOUNTER_GUARDIAN', 'DEFEAT');
  upgradeSlots([]);
  record('NBO_ENCOUNTER_GUARDIAN', 'VICTORY');
  const weapon = { kind: 'UPGRADE_ITEM', itemId: firstEquipment.equipped.WEAPON } as const;
  const delayed = send(save, weapon, delayedWeapon).inventory.equipment!.items.find(item => item.id === weapon.itemId)!;
  assert.match(delayed.name, /^型落ち・/);
  upgradeSlots(['WEAPON', 'BODY']);
  record('NBO_ENCOUNTER_SLUICE_BOSS', 'VICTORY');
  upgradeSlots(['WEAPON', 'BODY', 'HEAD', 'ARM']);
  const accessory = { kind: 'UPGRADE_ITEM', itemId: firstEquipment.equipped.ACCESSORY } as const;
  for (let plus = 3; plus < maxPlus; plus++) save = send(save, accessory, candidate);
  assert.throws(() => send(save, accessory, candidate), /EQUIPMENT_MAX_PLUS/);
  record('NBO_ENCOUNTER_GUARDHOUSE_BOSS', 'VICTORY');
  const wallet = { ...save.inventory.wallet };
  const capped = save.inventory.equipment!.items.find(i => i.id === accessory.itemId)!;
  const rebuild = NecromanceEquipmentRules.upgradeCost({ ...capped, plusLevel: maxPlus - 1 });
  const otherCosts = save.inventory.equipment!.items
    .filter(i => i.id !== loot.id && i.id !== accessory.itemId).map(i => NecromanceEquipmentRules.upgradeCost(i));
  upgradeSlots(NECROMANCE_EQUIPMENT_SLOTS);
  assert.equal(save.inventory.wallet.col, wallet.col - rebuild.col - otherCosts.reduce((sum, cost) => sum + cost.col, 0));
  assert.throws(() => send(save, accessory, candidate), /EQUIPMENT_MAX_PLUS/);
  save = send(save, { kind: 'UPGRADE_ITEM', itemId: loot.id }, candidate);
  assert.deepEqual(save.inventory.equipment!.items.find(item => item.id === loot.id),
    NecromanceEquipmentRules.buildItem({ ...loot, plusLevel: 1 }));
});

test('balanced opening starts with worn gear and enforces the deployment cap independently of ownership', () => {
  const input = { worldId: 'BALANCED_OPENING', seed: 132 };
  const balanced = createNecromanceGame({ ...input, rulesetVersion: NECROMANCE_OPENING_BALANCED_VERSION });
  const growth = createNecromanceGame({ ...input, rulesetVersion: NECROMANCE_OPENING_GROWTH_VERSION });
  assert.equal(growth.inventory.equipment, undefined);
  const benchmark = NecromanceEquipmentRules.starterSet(input.worldId, 1, true);
  assert.deepEqual(balanced.inventory.equipment?.items.map(({ equipmentClass, ...item }) => {
    assert.equal(equipmentClass, 'WORN');
    return item;
  }), benchmark.items);
  assert.equal(necromanceDeploymentLimit(balanced), 1);
  assert.equal(necromanceDeploymentLimit(growth), 3);
  const two = { kind: 'PREPARE', deployedIds: ['FIRST', 'SECOND'], core: 'DOMINION' } as const;
  const prepare: Operation = { ...two, deployedIds: [...two.deployedIds] };
  assert.throws(() => send(balanced, prepare), /INVALID_FORMATION/);
  assert.throws(() => send(growth, prepare), /NOT_OWNED/);
  assert.throws(() => send(growth, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_BALANCED_VERSION }), /UNSUPPORTED_UPGRADE/);
  assert.deepEqual(decodeNecromanceSave(balanced), balanced);
});

test('Stage 1 runtime enforces growth-type upgrade caps, area cap bonuses, over-cap preservation, and lineage isolation', () => {
  const legacyG = createNecromanceGame({ worldId: 'STAGE1_ISOLATION', seed: 132, rulesetVersion: NECROMANCE_OPENING_REGION_G_VERSION });
  assert.throws(() => send(legacyG, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION }), /UNSUPPORTED_UPGRADE/);

  let s = createNecromanceGame({ worldId: 'STAGE1_OPS', seed: 132, rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION });
  const heroId = s.identity.protagonistId;
  const starterWeapon = s.inventory.equipment!.items.find(i => i.id === s.inventory.equipment!.equipped.WEAPON)!;
  assert.equal(starterWeapon.equipmentClass, 'WORN');
  assert.equal(starterWeapon.stats.patk, 11);

  // Add EARLY COMMON (GALE, cap 1+0=+1), EARLY RARE (GALE, cap 1+2=+3), LATE COMMON (EXECUTIONER, cap 10+0=+10),
  // LATE EPIC (EXECUTIONER, cap 10+3=+13), and UNIQUE (ASSASSIN, cap 10+5=+15) items
  s.inventory.wallet.col = 100000;
  s.inventory.wallet.researchRemnants = 1000;
  const earlyCommonItem = NecromanceEquipmentRules.buildItem({
    id: 'S1_EARLY_GALE_COMMON', slot: 'WEAPON', archetype: 'GALE', rarity: 'COMMON', depth: 1, plusLevel: 0,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  const earlyItem = NecromanceEquipmentRules.buildItem({
    id: 'S1_EARLY_GALE', slot: 'WEAPON', archetype: 'GALE', rarity: 'RARE', depth: 1, plusLevel: 0,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  const lateItem = NecromanceEquipmentRules.buildItem({
    id: 'S1_LATE_EXEC', slot: 'BODY', archetype: 'EXECUTIONER', rarity: 'COMMON', depth: 1, plusLevel: 0,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  const lateEpicItem = NecromanceEquipmentRules.buildItem({
    id: 'S1_LATE_EXEC_EPIC', slot: 'BODY', archetype: 'EXECUTIONER', rarity: 'EPIC', depth: 1, plusLevel: 12,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  const uniqueItem = NecromanceEquipmentRules.buildItem({
    id: 'S1_UNIQUE_ASSASSIN', slot: 'HEAD', archetype: 'ASSASSIN', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 14,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  const overCapItem = NecromanceEquipmentRules.buildItem({
    id: 'S1_OVERCAP_OLD', slot: 'ARM', archetype: 'BASTION', rarity: 'RARE', depth: 1, plusLevel: 7,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  overCapItem.plusLevel = 12; // Simulate carried over-cap item (> BASE cap 5 + 2 = 7)

  s.inventory.equipment!.items.push(earlyCommonItem, earlyItem, lateItem, lateEpicItem, uniqueItem, overCapItem);

  // EARLY COMMON upgrades to +1 (1 + 0) then stops
  s = send(s, { kind: 'UPGRADE_ITEM', itemId: 'S1_EARLY_GALE_COMMON' });
  assert.equal(s.inventory.equipment!.items.find(i => i.id === 'S1_EARLY_GALE_COMMON')!.plusLevel, 1);
  assert.throws(() => send(s, { kind: 'UPGRADE_ITEM', itemId: 'S1_EARLY_GALE_COMMON' }), /EQUIPMENT_MAX_PLUS/);

  // EARLY RARE upgrades to +3 (1 + 2) then stops
  for (let i = 0; i < 3; i++) s = send(s, { kind: 'UPGRADE_ITEM', itemId: 'S1_EARLY_GALE' });
  assert.equal(s.inventory.equipment!.items.find(i => i.id === 'S1_EARLY_GALE')!.plusLevel, 3);
  assert.throws(() => send(s, { kind: 'UPGRADE_ITEM', itemId: 'S1_EARLY_GALE' }), /EQUIPMENT_MAX_PLUS/);

  // LATE COMMON upgrades all the way to +10 (10 + 0, not stopped at old COMMON cap +5) then stops
  for (let i = 0; i < 10; i++) s = send(s, { kind: 'UPGRADE_ITEM', itemId: 'S1_LATE_EXEC' });
  assert.equal(s.inventory.equipment!.items.find(i => i.id === 'S1_LATE_EXEC')!.plusLevel, 10);
  assert.throws(() => send(s, { kind: 'UPGRADE_ITEM', itemId: 'S1_LATE_EXEC' }), /EQUIPMENT_MAX_PLUS/);

  // LATE EPIC upgrades +12 -> +13 (10 + 3) then stops
  s = send(s, { kind: 'UPGRADE_ITEM', itemId: 'S1_LATE_EXEC_EPIC' });
  assert.equal(s.inventory.equipment!.items.find(i => i.id === 'S1_LATE_EXEC_EPIC')!.plusLevel, 13);
  assert.throws(() => send(s, { kind: 'UPGRADE_ITEM', itemId: 'S1_LATE_EXEC_EPIC' }), /EQUIPMENT_MAX_PLUS/);

  // UNIQUE ASSASSIN upgrades +14 -> +15 (LATE 10 + UNIQUE 5) then stops
  s = send(s, { kind: 'UPGRADE_ITEM', itemId: 'S1_UNIQUE_ASSASSIN' });
  assert.equal(s.inventory.equipment!.items.find(i => i.id === 'S1_UNIQUE_ASSASSIN')!.plusLevel, 15);
  assert.throws(() => send(s, { kind: 'UPGRADE_ITEM', itemId: 'S1_UNIQUE_ASSASSIN' }), /EQUIPMENT_MAX_PLUS/);

  // Over-cap item keeps its stats and plusLevel, can be equipped, and refuses further upgrade
  s = send(s, { kind: 'EQUIP_ITEM', itemId: 'S1_OVERCAP_OLD' });
  const equippedOverCap = s.inventory.equipment!.items.find(i => i.id === 'S1_OVERCAP_OLD')!;
  assert.equal(equippedOverCap.plusLevel, 12);
  assert.deepEqual(equippedOverCap.stats, overCapItem.stats);
  assert.throws(() => send(s, { kind: 'UPGRADE_ITEM', itemId: 'S1_OVERCAP_OLD' }), /EQUIPMENT_MAX_PLUS/);

  // Passive effects apply once in actorStats18 (equipping GALE_CHAIN weapon gives +10% agi)
  const beforeGale = actorStats18(s, heroId);
  s = send(s, { kind: 'EQUIP_ITEM', itemId: 'S1_EARLY_GALE' });
  const afterGale = actorStats18(s, heroId);
  const rawGaleNoPassive = NecromanceEquipmentRules.heroStats18(
    { hero: s.progression.hero, necromancy: s.progression.necromancy },
    NECROMANCE_EQUIPMENT_SLOTS.map(slot => s.inventory.equipment!.items.find(i => i.id === s.inventory.equipment!.equipped[slot])!),
    s.progression.linkAllocation,
  );
  assert.equal(afterGale.agi, rawGaleNoPassive.agi + Math.floor(rawGaleNoPassive.agi * 1000 / 10000));
  assert.ok(afterGale.agi > beforeGale.agi);

  // Equipping a second GALE_CHAIN item does not stack the passive twice
  const secondGale = NecromanceEquipmentRules.buildItem({
    id: 'S1_EARLY_GALE_2', slot: 'ACCESSORY', archetype: 'GALE', rarity: 'EPIC', depth: 1, plusLevel: 0,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  });
  s.inventory.equipment!.items.push(secondGale);
  s = send(s, { kind: 'EQUIP_ITEM', itemId: 'S1_EARLY_GALE_2' });
  const afterTwoGales = actorStats18(s, heroId);
  const rawTwoGalesNoPassive = NecromanceEquipmentRules.heroStats18(
    { hero: s.progression.hero, necromancy: s.progression.necromancy },
    NECROMANCE_EQUIPMENT_SLOTS.map(slot => s.inventory.equipment!.items.find(i => i.id === s.inventory.equipment!.equipped[slot])!),
    s.progression.linkAllocation,
  );
  assert.equal(afterTwoGales.agi, rawTwoGalesNoPassive.agi + Math.floor(rawTwoGalesNoPassive.agi * 1000 / 10000));
});

test('Stage 1 victory drop never auto-dismantles FLOOR_UNIQUE even when inventory is at or above cap 25', () => {
  // Find a deterministic (worldId, encounterSerial=1) where Stage 1 rollBattleDrop produces FLOOR_UNIQUE, and one that produces non-unique
  let uniqueWorldId = '';
  let nonUniqueWorldId = '';
  for (let i = 0; i < 200000 && (!uniqueWorldId || !nonUniqueWorldId); i++) {
    const worldId = `UNIQUE_CAP_TEST_${i}`;
    const encounterId = 'N_encounter_' + sha256(canonicalJson([worldId, 1])).slice(0, 32);
    const dropSeed = parseInt(sha256(canonicalJson(['NB-EQUIPMENT-DROP-STAGE1', worldId, encounterId])).slice(0, 8), 16);
    const rolled = NecromanceEquipmentRules.rollBattleDrop({
      worldId,
      encounterId,
      depth: 1,
      rank: 'NORMAL',
      rngState: dropSeed,
      lottery: { unlockedDepth: 1, cachedBaseUniqueRate: 1000, uniquePityPoints: 0 },
      rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
    });
    if (!uniqueWorldId && rolled.item.rarity === 'FLOOR_UNIQUE') uniqueWorldId = worldId;
    if (!nonUniqueWorldId && rolled.item.rarity !== 'FLOOR_UNIQUE') nonUniqueWorldId = worldId;
  }
  assert.ok(uniqueWorldId, 'Must find a deterministic worldId yielding FLOOR_UNIQUE');
  assert.ok(nonUniqueWorldId, 'Must find a deterministic worldId yielding non-unique');

  const runWinAtFullInventory = (worldId: string) => {
    let s = createNecromanceGame({ worldId, seed: 42, rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION });
    // Fill inventory to maxInventoryItems (25)
    while (s.inventory.equipment!.items.length < necromanceEquipmentTuning.maxInventoryItems) {
      const idx = s.inventory.equipment!.items.length;
      s.inventory.equipment!.items.push(NecromanceEquipmentRules.buildItem({
        id: `FILLER_${idx}`, slot: 'WEAPON', archetype: 'BASTION', rarity: 'COMMON', depth: 1, plusLevel: 0,
        rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION,
      }));
    }
    assert.equal(s.inventory.equipment!.items.length, necromanceEquipmentTuning.maxInventoryItems);
    // Boost hero so battle wins cleanly on turn 1
    s.progression.hero = { level: 50, xp: 0 };
    const heroId = s.identity.protagonistId;
    const stats = actorStats(s, heroId);
    s.inventory.resourcesByOwner[heroId] = { hp: stats.maxHp, sp: stats.maxSp };
    s = send(s, { kind: 'OPENING_BEGIN' });
    s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    s = send(s, { kind: 'OPENING_ENCOUNTER', definitionId: 'NBO_ENCOUNTER_FIRST' });
    const enemy = s.combat!.participants.find(p => p.role === 'ENEMY')!;
    let guard = 0;
    while (s.combat && s.combat.phase !== 'SETTLED' && guard++ < 50) {
      if (s.combat.phase === 'AUTO_PENDING') s = send(s, { kind: 'ADVANCE' });
      else s = send(s, { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id, directive: null, policyChanges: {} });
    }
    assert.equal(s.combat!.outcome, 'VICTORY');
    const dropEvent = [...s.events.outbox].reverse().find(e => e.kind === 'EQUIPMENT_DROPPED')!;
    return { save: s, dropEvent };
  };

  const uniqueRun = runWinAtFullInventory(uniqueWorldId);
  assert.equal((uniqueRun.dropEvent.payload.item as NecromanceEquipmentItem).rarity, 'FLOOR_UNIQUE');
  assert.equal(uniqueRun.dropEvent.payload.autoDismantled, false);
  assert.equal(uniqueRun.save.inventory.equipment!.items.length, necromanceEquipmentTuning.maxInventoryItems + 1);
  assert.match((uniqueRun.dropEvent.payload.item as NecromanceEquipmentItem).name, /^第1層ユニーク・/);

  const normalRun = runWinAtFullInventory(nonUniqueWorldId);
  assert.notEqual((normalRun.dropEvent.payload.item as NecromanceEquipmentItem).rarity, 'FLOOR_UNIQUE');
  assert.equal(normalRun.dropEvent.payload.autoDismantled, true);
  assert.equal(normalRun.save.inventory.equipment!.items.length, necromanceEquipmentTuning.maxInventoryItems);
});

test('Stage 1 runtime applies B..G tuned boss stats while keeping Region G (1.3.0) and Guardian A unchanged', () => {
  const s14 = createNecromanceGame({ worldId: 'STAGE1_BOSS_STATS', seed: 42, rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION });
  const s13 = createNecromanceGame({ worldId: 'REGION_G_BOSS_STATS', seed: 42, rulesetVersion: NECROMANCE_EQUIPMENT_REGION_G_VERSION });

  // Guardian A remains identical between 1.3.0 and 1.4.0.
  assert.deepEqual(
    openingEncounterCombatRules(s14, 'NBO_ENCOUNTER_GUARDIAN'),
    openingEncounterCombatRules(s13, 'NBO_ENCOUNTER_GUARDIAN'),
  );

  const cases = [
    { id: 'NBO_ENCOUNTER_SLUICE_BOSS', s14: { maxHp: 3315, atk: 249, def: 12 }, s13: { maxHp: 3169, atk: 244, def: 12 }, legacyHasAtkDef: false },
    { id: 'NBO_ENCOUNTER_GUARDHOUSE_BOSS', s14: { maxHp: 9842, atk: 214, def: 19 }, s13: { maxHp: 9620, atk: 209, def: 18 }, legacyHasAtkDef: false },
    { id: 'NBO_ENCOUNTER_BELL_TOWER_MIDBOSS', s14: { maxHp: 8338, atk: 245, def: 13 }, s13: { maxHp: 8115, atk: 239, def: 12 }, legacyHasAtkDef: false },
    { id: 'ENC_BARRACKS_BOSS', s14: { maxHp: 7144, atk: 388, def: 79 }, s13: { maxHp: 6751, atk: 381, def: 77 }, legacyHasAtkDef: true },
    { id: 'ENC_OSSUARY_BOSS', s14: { maxHp: 7190, atk: 363, def: 157 }, s13: { maxHp: 6848, atk: 352, def: 153 }, legacyHasAtkDef: true },
    { id: 'ENC_EXECUTION_HALL_BOSS', s14: { maxHp: 9472, atk: 422, def: 104 }, s13: { maxHp: 9270, atk: 416, def: 102 }, legacyHasAtkDef: true },
  ];

  for (const c of cases) {
    const def = openingEncounterDefinition(c.id);
    const target = enemyTargetFromEncounterRef(def);
    const tuning14 = openingEncounterCombatRules(s14, c.id)!;
    const tuning13 = openingEncounterCombatRules(s13, c.id)!;

    assert.equal(tuning14.finalHpBps, openingBalanceEquipmentStage1Definition.bossHpBps[c.id]);
    assert.equal(tuning14.finalAttackBps, openingBalanceEquipmentStage1Definition.bossAttackBps[c.id]);
    assert.equal(tuning14.finalDefBps, openingBalanceEquipmentStage1Definition.bossDefBps[c.id]);
    if (!c.legacyHasAtkDef) {
      assert.equal(tuning13.finalAttackBps, undefined, `${c.id} 1.3.0 must not override finalAttackBps`);
      assert.equal(tuning13.finalDefBps, undefined, `${c.id} 1.3.0 must not override finalDefBps`);
    }

    const enc14 = NecromanceExecutionRules.encounter(1, target, def.rank, tuning14, s14.rules.rulesetVersion);
    const enc13 = NecromanceExecutionRules.encounter(1, target, def.rank, tuning13, s13.rules.rulesetVersion);
    assert.deepEqual({ maxHp: enc14.maxHp, atk: enc14.atk, def: enc14.def }, c.s14, `${c.id} 1.4.0 stats`);
    assert.deepEqual({ maxHp: enc13.maxHp, atk: enc13.atk, def: enc13.def }, c.s13, `${c.id} 1.3.0 stats`);
  }

  // G boss guard tuning remains identical between 1.3.0 and 1.4.0.
  assert.deepEqual(
    openingEncounterCombatRules(s14, 'ENC_EXECUTION_HALL_BOSS')?.enemyGuard,
    openingEncounterCombatRules(s13, 'ENC_EXECUTION_HALL_BOSS')?.enemyGuard,
  );
});
