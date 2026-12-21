import { withOpeningBalanceCommand } from '../necromance/NecromanceOpeningBalanceCandidate.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, hasNecromanceBattleRedesignStage1,
  NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION, NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE1_VERSION, NECROMANCE_EQUIPMENT_STAGE1_VERSION,
  NECROMANCE_OPENING_REGION_G_VERSION, NECROMANCE_EQUIPMENT_REGION_G_VERSION,
  NECROMANCE_OPENING_BALANCED_VERSION, NECROMANCE_EQUIPMENT_BALANCED_VERSION, NECROMANCE_EQUIPMENT_VERSION, NECROMANCE_EQUIPMENT_GROWTH_VERSION, OPENING_GROWTH_COMPARISON_VERSION, NECROMANCE_OPENING_GROWTH_VERSION,
  openingBalanceEquipmentStage1Definition, openingBalanceEquipmentStage2Definition, canonicalJson, sha256,
  resolveOpeningGrowthComparison, openingEncounterDefinition, enemyTargetFromEncounterRef,
  NECROMANCE_EQUIPMENT_SLOTS, NECROMANCE_EQUIPMENT_ARCHETYPES,
  NECROMANCE_CAMPAIGN_COMMANDER_VERSION,
  necromanceOpeningRequestRules,
  necromanceBarracksHuntRules,
  campaignEntryRules,
  campaignFortRules,
  campaignFinaleRules,
  NecromanceEquipmentRules,
  necromanceEquipmentTuning,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  necromanceEquipmentInventoryLimit,
  hasNecromanceEquipmentInventory500,
  isNecromanceEquipmentAutoDismantleProtected,
  necromanceGuardMembraneRefreshRules,
  necromanceAuditedCombatTuning,
  NecromanceExecutionRules,
  NecromanceRules,
  type NecromanceEquipmentItem,
} from '@necromance/cardinal-engine';
import {
  createNecromanceGame,
  applyNecromanceCommand,
  actorStats,
  actorStats18, openingEncounterCombatRules, OpeningBalanceCandidate,
  hasEquipmentSystem, decodeNecromanceSave, encodeNecromanceSave, necromanceDeploymentLimit,
  predictNecromanceAutonomy,
  abilityUnavailable,
  equippedHeroAbilities,
  learnedHeroAbilities,
  migrateLoadoutToStage2,
  previewNecromanceCombatOrder,
} from '../index.js';
import type { LegacyLoadout, NecromanceSave, Operation, Command } from '../index.js';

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

test('equipment inventory 500 edition protects MAGIC and above, auto-dismantles only COMMON at cap', () => {
  assert.equal(hasNecromanceEquipmentInventory500(NECROMANCE_LATEST_EXECUTION_VERSION), true);
  assert.equal(hasNecromanceEquipmentInventory500('NB-SUPPLY-CONTACT-1.54.0'), false);
  assert.equal(necromanceEquipmentInventoryLimit(NECROMANCE_LATEST_EXECUTION_VERSION), 500);
  assert.equal(necromanceEquipmentInventoryLimit('NB-SUPPLY-CONTACT-1.54.0'), 25);
  assert.equal(isNecromanceEquipmentAutoDismantleProtected(NECROMANCE_LATEST_EXECUTION_VERSION, 'COMMON'), false);
  for (const rarity of ['MAGIC', 'RARE', 'EPIC', 'FLOOR_UNIQUE'] as const) {
    assert.equal(isNecromanceEquipmentAutoDismantleProtected(NECROMANCE_LATEST_EXECUTION_VERSION, rarity), true, rarity);
  }
  const snapshot = NecromanceEquipmentRules.snapshotForVersion(NECROMANCE_LATEST_EXECUTION_VERSION) as { tuning: { maxInventoryItems: number } };
  assert.equal(snapshot.tuning.maxInventoryItems, 500);
  const legacySnapshot = NecromanceEquipmentRules.snapshotForVersion('NB-SUPPLY-CONTACT-1.54.0') as { tuning: { maxInventoryItems: number } };
  assert.equal(legacySnapshot.tuning.maxInventoryItems, 25);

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

test('Stage 2 BUY_ITEM enforces unlock ladder, Col, inventory cap, depth scaling, all 35 combinations, and no auto-equip', () => {
  // Lineage isolation and capability gating
  const s1Opening = createNecromanceGame({ worldId: 'S2_ISO_1', seed: 132, rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE1_VERSION });
  assert.throws(() => send(s1Opening, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION }), /UNSUPPORTED_UPGRADE/);

  const s1Equip = createNecromanceGame({ worldId: 'S2_ISO_2', seed: 132, rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION });
  s1Equip.inventory.wallet.col = 5000;
  assert.throws(() => send(s1Equip, { kind: 'BUY_ITEM', slot: 'WEAPON', archetype: 'BASTION' }), /CAPABILITY_UNAVAILABLE/);

  const s2Opening = createNecromanceGame({ worldId: 'S2_ISO_3', seed: 132, rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION });
  assert.throws(() => send(s2Opening, { kind: 'BUY_ITEM', slot: 'WEAPON', archetype: 'BASTION' }), /CAPABILITY_UNAVAILABLE/);

  const s2Campaign = createNecromanceGame({ worldId: 'S2_ISO_4', seed: 132, rulesetVersion: NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION });
  assert.throws(() => send(s2Campaign, { kind: 'BUY_ITEM', slot: 'WEAPON', archetype: 'BASTION' }), /CAPABILITY_UNAVAILABLE/);

  let s = createNecromanceGame({ worldId: 'S2_SHOP_TEST', seed: 132, rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION });
  const initialWeaponId = s.inventory.equipment!.equipped.WEAPON;

  // Before any boss victory, all 5 slots are locked.
  for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
    assert.throws(() => send(s, { kind: 'BUY_ITEM', slot, archetype: 'BASTION' }), /SHOP_SLOT_LOCKED/, `${slot} should be locked initially`);
  }

  // Record Guardian victory -> unlocks WEAPON and BODY, while HEAD/ARM/ACCESSORY stay locked.
  const grantVictory = (save: NecromanceSave, definitionId: string) => {
    save.story!.encounters[`TEST_${definitionId}`] = {
      definitionId,
      instanceId: `INST_${definitionId}`,
      scope: 'REPEATABLE_EXPLORATION',
      ownerId: save.identity.protagonistId,
      occurrence: 1,
      siteId: 'B0',
      outcome: 'VICTORY',
      resultId: null,
      opportunityId: null,
    };
  };
  grantVictory(s, 'NBO_ENCOUNTER_GUARDIAN');
  // Insufficient Col (0 < 140)
  assert.throws(() => send(s, { kind: 'BUY_ITEM', slot: 'WEAPON', archetype: 'EXECUTIONER' }), /INSUFFICIENT_COL/);
  for (const lockedSlot of ['HEAD', 'ARM', 'ACCESSORY'] as const) {
    assert.throws(() => send(s, { kind: 'BUY_ITEM', slot: lockedSlot, archetype: 'BASTION' }), /SHOP_SLOT_LOCKED/);
  }

  // Exact Col 140 succeeds for depth 1, adds COMMON +0 SHOP item without auto-equipping
  s.inventory.wallet.col = 140;
  s = send(s, { kind: 'BUY_ITEM', slot: 'WEAPON', archetype: 'EXECUTIONER' });
  assert.equal(s.inventory.wallet.col, 0);
  assert.equal(s.inventory.equipment!.equipped.WEAPON, initialWeaponId);
  assert.equal(s.inventory.equipment!.items.length, 6);
  const boughtWeapon = s.inventory.equipment!.items[5];
  const expectedWeapon = NecromanceEquipmentRules.buildItem({
    id: boughtWeapon.id,
    slot: 'WEAPON',
    archetype: 'EXECUTIONER',
    rarity: 'COMMON',
    depth: 1,
    plusLevel: 0,
    equipmentClass: 'SHOP',
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  });
  assert.deepEqual(boughtWeapon, expectedWeapon);
  assert.equal(boughtWeapon.equipmentClass, 'SHOP');
  assert.equal(boughtWeapon.rarity, 'COMMON');
  assert.equal(boughtWeapon.plusLevel, 0);
  assert.equal(boughtWeapon.depth, 1);

  // Unlock B boss -> HEAD & ARM unlock, ACCESSORY still locked
  grantVictory(s, 'NBO_ENCOUNTER_SLUICE_BOSS');
  s.inventory.wallet.col = 1000;
  assert.throws(() => send(s, { kind: 'BUY_ITEM', slot: 'ACCESSORY', archetype: 'GALE' }), /SHOP_SLOT_LOCKED/);
  s = send(s, { kind: 'BUY_ITEM', slot: 'HEAD', archetype: 'GALE' });
  s = send(s, { kind: 'BUY_ITEM', slot: 'ARM', archetype: 'AEGIS' });
  assert.equal(s.inventory.wallet.col, 1000 - 280);

  // Unlock C boss -> ACCESSORY unlocks; test depth following highestSafeDepth (depth 5)
  grantVictory(s, 'NBO_ENCOUNTER_GUARDHOUSE_BOSS');
  s.progression.highestSafeDepth = 5;
  const priceDepth5 = NecromanceEquipmentRules.shopPrice(5);
  assert.equal(priceDepth5, 272);
  s.inventory.wallet.col = priceDepth5;
  s = send(s, { kind: 'BUY_ITEM', slot: 'ACCESSORY', archetype: 'HEXBINDER' });
  const boughtAcc = s.inventory.equipment!.items.at(-1)!;
  assert.equal(boughtAcc.depth, 5);
  assert.equal(s.inventory.wallet.col, 0);
  assert.deepEqual(boughtAcc, NecromanceEquipmentRules.buildItem({
    id: boughtAcc.id,
    slot: 'ACCESSORY',
    archetype: 'HEXBINDER',
    rarity: 'COMMON',
    depth: 5,
    plusLevel: 0,
    equipmentClass: 'SHOP',
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  }));

  // Inventory full (25 items) blocks purchase without auto-dismantling
  s.progression.highestSafeDepth = 1;
  s.inventory.wallet.col = 10000;
  while (s.inventory.equipment!.items.length < necromanceEquipmentTuning.maxInventoryItems) {
    s = send(s, { kind: 'BUY_ITEM', slot: 'BODY', archetype: 'WARDEN' });
  }
  assert.equal(s.inventory.equipment!.items.length, necromanceEquipmentTuning.maxInventoryItems);
  const colAtFull = s.inventory.wallet.col;
  assert.throws(() => send(s, { kind: 'BUY_ITEM', slot: 'BODY', archetype: 'WARDEN' }), /EQUIPMENT_INVENTORY_FULL/);
  assert.equal(s.inventory.wallet.col, colAtFull);

  // Verify all 5 slots x 7 archetypes produce exact COMMON +0 SHOP stats
  for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
    for (const archetype of NECROMANCE_EQUIPMENT_ARCHETYPES) {
      let fresh = createNecromanceGame({ worldId: `S2_ALL_${slot}_${archetype}`, seed: 7, rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION });
      grantVictory(fresh, 'NBO_ENCOUNTER_GUARDIAN');
      grantVictory(fresh, 'NBO_ENCOUNTER_SLUICE_BOSS');
      grantVictory(fresh, 'NBO_ENCOUNTER_GUARDHOUSE_BOSS');
      fresh.inventory.wallet.col = 140;
      fresh = send(fresh, { kind: 'BUY_ITEM', slot, archetype });
      const item = fresh.inventory.equipment!.items.at(-1)!;
      assert.deepEqual(item, NecromanceEquipmentRules.buildItem({
        id: item.id,
        slot,
        archetype,
        rarity: 'COMMON',
        depth: 1,
        plusLevel: 0,
        equipmentClass: 'SHOP',
        rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
      }));
    }
  }
});

test('Stage 2 disables WORN->SHOP rebuild on upgrade while Stage 1 preserves legacy rebuild behavior', () => {
  const setupUnlocked = (rulesetVersion: string, worldId: string) => {
    const s = createNecromanceGame({ worldId, seed: 132, rulesetVersion });
    s.inventory.wallet.col = 100000;
    s.inventory.wallet.researchRemnants = 1000;
    s.story!.encounters.TEST_GUARDIAN = {
      definitionId: 'NBO_ENCOUNTER_GUARDIAN',
      instanceId: 'INST_GUARDIAN',
      scope: 'REPEATABLE_EXPLORATION',
      ownerId: s.identity.protagonistId,
      occurrence: 1,
      siteId: 'B0',
      outcome: 'VICTORY',
      resultId: null,
      opportunityId: null,
    };
    return s;
  };

  // Stage 2: WORN stays WORN through +1..+5 and stops with EQUIPMENT_MAX_PLUS (no capped rebuild)
  let s2 = setupUnlocked(NECROMANCE_EQUIPMENT_STAGE2_VERSION, 'S2_NO_REBUILD');
  const s2WeaponId = s2.inventory.equipment!.equipped.WEAPON;
  for (let plus = 1; plus <= 5; plus++) {
    s2 = send(s2, { kind: 'UPGRADE_ITEM', itemId: s2WeaponId });
    const w = s2.inventory.equipment!.items.find(i => i.id === s2WeaponId)!;
    assert.equal(w.plusLevel, plus);
    assert.equal(w.equipmentClass, 'WORN', `Stage 2 WORN must remain WORN at +${plus}`);
    assert.match(w.name, /^型落ち・/);
  }
  assert.equal(s2.inventory.equipment!.items.find(i => i.id === s2WeaponId)!.stats.patk, 13);
  assert.throws(() => send(s2, { kind: 'UPGRADE_ITEM', itemId: s2WeaponId }), /EQUIPMENT_MAX_PLUS/);

  // Stage 1 (legacy): WORN converts to SHOP on upgrade after Guardian victory, and capped rebuild works at +5
  let s1 = setupUnlocked(NECROMANCE_EQUIPMENT_STAGE1_VERSION, 'S1_LEGACY_REBUILD');
  const s1WeaponId = s1.inventory.equipment!.equipped.WEAPON;
  s1 = send(s1, { kind: 'UPGRADE_ITEM', itemId: s1WeaponId });
  const s1Weapon = s1.inventory.equipment!.items.find(i => i.id === s1WeaponId)!;
  assert.equal(s1Weapon.plusLevel, 1);
  assert.equal(s1Weapon.equipmentClass, 'SHOP');
  assert.doesNotMatch(s1Weapon.name, /^型落ち・/);

  // Also test capped rebuild at +5 in Stage 1 (upgrade WORN HEAD to +5 BEFORE B boss, then unlock B boss, then upgrade again -> converts to SHOP +5)
  const s1HeadId = s1.inventory.equipment!.equipped.HEAD;
  for (let plus = 1; plus <= 5; plus++) {
    s1 = send(s1, { kind: 'UPGRADE_ITEM', itemId: s1HeadId });
  }
  assert.equal(s1.inventory.equipment!.items.find(i => i.id === s1HeadId)!.equipmentClass, 'WORN');
  s1.story!.encounters.TEST_SLUICE = {
    definitionId: 'NBO_ENCOUNTER_SLUICE_BOSS',
    instanceId: 'INST_SLUICE',
    scope: 'REPEATABLE_EXPLORATION',
    ownerId: s1.identity.protagonistId,
    occurrence: 1,
    siteId: 'B0',
    outcome: 'VICTORY',
    resultId: null,
    opportunityId: null,
  };
  s1 = send(s1, { kind: 'UPGRADE_ITEM', itemId: s1HeadId });
  const s1RebuiltHead = s1.inventory.equipment!.items.find(i => i.id === s1HeadId)!;
  assert.equal(s1RebuiltHead.plusLevel, 5);
  assert.equal(s1RebuiltHead.equipmentClass, 'SHOP');

  // Verify Stage 2 tunes only B boss (NBO_ENCOUNTER_SLUICE_BOSS -> HP 3547 / ATK 259 / DEF 13) while keeping Guardian A and C..G identical to Stage 1 (1.4.0)
  const s2Boss = createNecromanceGame({ worldId: 'S2_BOSS_MATCH', seed: 42, rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION });
  const s1Boss = createNecromanceGame({ worldId: 'S1_BOSS_MATCH', seed: 42, rulesetVersion: NECROMANCE_EQUIPMENT_STAGE1_VERSION });
  assert.deepEqual(
    openingEncounterCombatRules(s2Boss, 'NBO_ENCOUNTER_GUARDIAN'),
    openingEncounterCombatRules(s1Boss, 'NBO_ENCOUNTER_GUARDIAN'),
    'Guardian A combat rules match 1.4.0',
  );
  const bDef = openingEncounterDefinition('NBO_ENCOUNTER_SLUICE_BOSS');
  const bTarget = enemyTargetFromEncounterRef(bDef);
  const bTuningS2 = openingEncounterCombatRules(s2Boss, 'NBO_ENCOUNTER_SLUICE_BOSS')!;
  const bTuningS1 = openingEncounterCombatRules(s1Boss, 'NBO_ENCOUNTER_SLUICE_BOSS')!;
  assert.equal(bTuningS2.finalHpBps, 30500);
  assert.equal(bTuningS2.finalAttackBps, 10600);
  assert.equal(bTuningS2.finalDefBps, 10800);
  assert.equal(bTuningS1.finalHpBps, 28500);
  assert.equal(bTuningS1.finalAttackBps, 10200);
  assert.equal(bTuningS1.finalDefBps, 10400);
  const bDerivedS2 = NecromanceExecutionRules.encounter(1, bTarget, bDef.rank, bTuningS2, s2Boss.rules.rulesetVersion);
  const bDerivedS1 = NecromanceExecutionRules.encounter(1, bTarget, bDef.rank, bTuningS1, s1Boss.rules.rulesetVersion);
  assert.deepEqual({ maxHp: bDerivedS2.maxHp, atk: bDerivedS2.atk, def: bDerivedS2.def }, { maxHp: 3547, atk: 259, def: 13 });
  assert.deepEqual({ maxHp: bDerivedS1.maxHp, atk: bDerivedS1.atk, def: bDerivedS1.def }, { maxHp: 3315, atk: 249, def: 12 });
  for (const id of Object.keys(openingBalanceEquipmentStage2Definition.bossHpBps)) {
    if (id === 'NBO_ENCOUNTER_SLUICE_BOSS') continue;
    assert.deepEqual(openingEncounterCombatRules(s2Boss, id), openingEncounterCombatRules(s1Boss, id), `${id} combat rules match 1.4.0`);
  }
});

test('Stage 2 BUY_ITEM is restricted to base and rejects safe points outside base in both opening and campaign routes', () => {
  const grantGuardianVictory = (save: NecromanceSave) => {
    save.story!.encounters.TEST_GUARDIAN = {
      definitionId: 'NBO_ENCOUNTER_GUARDIAN',
      instanceId: 'INST_GUARDIAN',
      scope: 'REPEATABLE_EXPLORATION',
      ownerId: save.identity.protagonistId,
      occurrence: 1,
      siteId: 'B0',
      outcome: 'VICTORY',
      resultId: null,
      opportunityId: null,
    };
  };

  // Opening route mid-depth safe point (D1_SAFE with location === 'SAFE')
  const openingSafe = createNecromanceGame({ worldId: 'S2_OPENING_SAFE', seed: 132, rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION });
  grantGuardianVictory(openingSafe);
  openingSafe.inventory.wallet.col = 500;
  openingSafe.expedition.siteId = 'D1_SAFE';
  openingSafe.expedition.location = 'SAFE';
  assert.throws(() => send(openingSafe, { kind: 'BUY_ITEM', slot: 'WEAPON', archetype: 'BASTION' }), /SHOP_REQUIRES_BASE/);

  // Campaign route mid-depth safe point (depth 25 camp with location === 'SAFE' and campaign.active === true)
  let campaignSafe = createNecromanceGame({ worldId: 'S2_CAMPAIGN_SAFE', seed: 132, rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION });
  grantGuardianVictory(campaignSafe);
  campaignSafe.inventory.wallet.col = 5000;
  campaignSafe.campaign!.active = true;
  campaignSafe.campaign!.depth = campaignFortRules.campDepth;
  campaignSafe.campaign!.connectedThrough = campaignFortRules.campDepth;
  campaignSafe.expedition.depth = campaignFortRules.campDepth;
  campaignSafe.expedition.location = 'SAFE';
  assert.equal(campaignSafe.expedition.siteId, 'B0');
  assert.throws(() => send(campaignSafe, { kind: 'BUY_ITEM', slot: 'WEAPON', archetype: 'BASTION' }), /SHOP_REQUIRES_BASE/);

  // Returning from campaign to base restores BUY_ITEM availability
  campaignSafe = send(campaignSafe, { kind: 'CAMPAIGN_RETURN' });
  assert.equal(campaignSafe.campaign!.active, false);
  assert.equal(campaignSafe.expedition.siteId, 'B0');
  const afterBuy = send(campaignSafe, { kind: 'BUY_ITEM', slot: 'WEAPON', archetype: 'BASTION' });
  assert.equal(afterBuy.inventory.equipment!.items.at(-1)!.equipmentClass, 'SHOP');
  assert.equal(afterBuy.inventory.equipment!.items.at(-1)!.depth, campaignFortRules.campDepth);
});

test('Stage 2 legal opening + BUY_ITEM + mid-depth safe-point rejection + campaign depth-9 safe-point rejection + decodeNecromanceSave replay match', () => {
  let s = createNecromanceGame({ worldId: 'S2_LEGAL_REPLAY', seed: 132, rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION });

  const clearCombat = (acquireChoice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL') => {
    let respondedTo: string | undefined;
    for (let step = 0; step < 300; step++) {
      const battle = s.combat;
      if (!battle || battle.phase === 'SETTLED') break;
      if (battle.phase === 'AUTO_PENDING') {
        s = send(s, { kind: 'ADVANCE' });
        continue;
      }
      const control = battle.control!;
      const enemy = battle.participants.find(p => p.role === 'ENEMY' && s.inventory.resourcesByOwner[p.id].hp > 0)!;
      const hero = battle.participants.find(p => p.role === 'PROTAGONIST')!;
      const legal = (abilityId: string, targetId = enemy.id) => !abilityUnavailable(s, hero.id, abilityId, targetId);
      const intent = control.enemyIntent;
      let abilityId = 'NRA_HERO_ATTACK';
      let targetId = enemy.id;
      if (intent && intent.resolveAt >= battle.count) {
        const key = JSON.stringify(intent);
        if (key !== respondedTo) {
          if (battle.count >= control.interruptImmuneUntil && legal('NRA_BIND')) {
            respondedTo = key;
            abilityId = 'NRA_BIND';
          } else {
            const defense = intent.targetId === hero.id ? 'NRA_HERO_DEFEND' : 'NRA_HERO_GUARD';
            if (!control.effects.some(e => e.kind === 'GUARD' && e.targetId === intent.targetId) && legal(defense, intent.targetId)) {
              respondedTo = key;
              abilityId = defense;
              targetId = intent.targetId;
            }
          }
        }
      } else if (legal('NRA_HERO_BREAK')) {
        abilityId = 'NRA_HERO_BREAK';
      }
      s = send(s, { kind: 'ACT', abilityId, targetId });
    }
    assert.equal(s.combat?.outcome, 'VICTORY');
    const body = s.ownership.opportunities.find(o => o.choice === null);
    if (body) s = send(s, { kind: 'ACQUIRE', opportunityId: body.opportunityId, choice: acquireChoice });
  };

  const prepareAtBase = () => {
    for (const id of s.ownership.ownedIds) {
      if (s.actors.undeadById[id].dispersedExpeditionId !== null) s = send(s, { kind: 'RECONSTRUCT', individualId: id });
    }
    s = send(s, { kind: 'PREPARE', deployedIds: s.ownership.ownedIds.slice(0, 3), core: 'DOMINION' });
    s = send(s, { kind: 'RECOVER' });
  };

  const stepTiles = (...tiles: string[]) => {
    for (const tileId of tiles) s = send(s, { kind: 'OPENING_BOARD_STEP', tileId });
  };

  // Run 1: collapsed road entry -> wolf -> refuge setup -> barracks -> bridge -> exit
  s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  stepTiles('wolf');
  clearCombat('ACQUIRE');
  stepTiles('refuge');
  s = send(s, { kind: 'TRAIN', lessonId: 'HERO' });
  s = send(s, { kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null }, policies: {} });
  prepareAtBase();
  stepTiles('barracks');
  clearCombat('ACQUIRE');
  stepTiles('bridge', 'exit');

  // Run 2: wagon + cistern -> exit (progress toward guardian gate)
  prepareAtBase();
  s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  stepTiles('wolf');
  clearCombat();
  stepTiles('refuge');
  s = send(s, { kind: 'RECOVER' });
  stepTiles('wagon', 'cistern', 'exit');

  // Run 3: canal rescue request -> exit
  s = send(s, { kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceOpeningRequestRules.id });
  prepareAtBase();
  s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  stepTiles('wolf');
  clearCombat();
  stepTiles('refuge');
  s = send(s, { kind: 'RECOVER' });
  stepTiles(necromanceOpeningRequestRules.entryFrom, necromanceOpeningRequestRules.tileId);
  clearCombat();
  stepTiles('exit');

  // Run 4: barracks hunt request -> exit
  s = send(s, { kind: 'OPENING_ACCEPT_REQUEST', requestId: necromanceBarracksHuntRules.id });
  prepareAtBase();
  s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  stepTiles('wolf');
  clearCombat();
  stepTiles('refuge');
  s = send(s, { kind: 'RECOVER' });
  stepTiles(necromanceBarracksHuntRules.entryFrom);
  clearCombat();
  stepTiles(necromanceBarracksHuntRules.tileId);
  clearCombat();
  stepTiles('exit');

  // Run 5: defeat Guardian boss and return to base -> auto-connects NB-CAMPAIGN-ENTRY-1.23.0
  prepareAtBase();
  s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  stepTiles('wolf');
  clearCombat();
  stepTiles('refuge');
  s = send(s, { kind: 'RECOVER' });
  stepTiles('wagon', 'cistern', 'deepest');
  clearCombat();
  stepTiles('exit');
  assert.equal(s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_EQUIPMENT_STAGE2_VERSION);
  assert.equal(s.expedition.siteId, 'B0');

  // Enable Stage 2 equipment/shop at base
  s = send(s, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION });
  assert.equal(s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_STAGE2_VERSION);

  // Legal BUY_ITEM -> EQUIP_ITEM -> UPGRADE_ITEM at base
  const prevItemCount = s.inventory.equipment!.items.length;
  s = send(s, { kind: 'BUY_ITEM', slot: 'WEAPON', archetype: 'EXECUTIONER' });
  assert.equal(s.inventory.equipment!.items.length, prevItemCount + 1);
  const boughtWeapon = s.inventory.equipment!.items.at(-1)!;
  assert.equal(boughtWeapon.equipmentClass, 'SHOP');
  assert.equal(boughtWeapon.depth, 1);
  s = send(s, { kind: 'EQUIP_ITEM', itemId: boughtWeapon.id });
  s = send(s, { kind: 'UPGRADE_ITEM', itemId: boughtWeapon.id });

  // Regression assertion: encode -> decodeNecromanceSave replays BUY_ITEM identically
  const encodedAfterBuy = encodeNecromanceSave(s);
  const replayedAfterBuy = decodeNecromanceSave(encodedAfterBuy);
  assert.equal(canonicalJson(replayedAfterBuy), canonicalJson(s));
  assert.ok(replayedAfterBuy.receipts.commands.some(c => c.operation.kind === 'BUY_ITEM'));

  // Re-enter opening route to D1_SAFE (safe point outside base): BUY_ITEM must fail with SHOP_REQUIRES_BASE
  prepareAtBase();
  s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  stepTiles('wolf');
  clearCombat();
  stepTiles('refuge');
  assert.equal(s.expedition.siteId, 'D1_SAFE');
  assert.equal(s.expedition.location, 'SAFE');
  assert.throws(() => send(s, { kind: 'BUY_ITEM', slot: 'BODY', archetype: 'BASTION' }), /SHOP_REQUIRES_BASE/);
  s = send(s, { kind: 'RETURN' });
  assert.equal(s.expedition.siteId, 'B0');

  // Enter campaign and descend legally to depth 9 safe point: BUY_ITEM must fail with SHOP_REQUIRES_BASE
  prepareAtBase();
  s = send(s, { kind: 'CAMPAIGN_ENTER' });
  while (s.campaign!.depth < campaignEntryRules.reachableDepth) {
    if (!s.campaign!.surveyed.includes(s.campaign!.depth)) {
      s = send(s, { kind: 'CAMPAIGN_SURVEY' });
    }
    s = send(s, { kind: 'CAMPAIGN_DESCEND' });
  }
  assert.equal(s.campaign!.active, true);
  assert.equal(s.campaign!.depth, campaignEntryRules.reachableDepth);
  assert.equal(s.expedition.location, 'SAFE');
  assert.throws(() => send(s, { kind: 'BUY_ITEM', slot: 'BODY', archetype: 'BASTION' }), /SHOP_REQUIRES_BASE/);

  // Return to base from depth 9 -> BUY_ITEM succeeds at depth 9 price and replays identically
  s = send(s, { kind: 'CAMPAIGN_RETURN' });
  assert.equal(s.campaign!.active, false);
  assert.equal(s.expedition.siteId, 'B0');
  const expectedDepth9Price = NecromanceEquipmentRules.shopPrice(campaignEntryRules.reachableDepth);
  const colBeforeDepth9Buy = s.inventory.wallet.col;
  s = send(s, { kind: 'BUY_ITEM', slot: 'BODY', archetype: 'WARDEN' });
  const boughtBody = s.inventory.equipment!.items.at(-1)!;
  assert.equal(boughtBody.depth, campaignEntryRules.reachableDepth);
  assert.equal(colBeforeDepth9Buy - s.inventory.wallet.col, expectedDepth9Price);

  const encodedFinal = encodeNecromanceSave(s);
  const replayedFinal = decodeNecromanceSave(encodedFinal);
  assert.equal(canonicalJson(replayedFinal), canonicalJson(s));
  assert.equal(replayedFinal.receipts.commands.filter(c => c.operation.kind === 'BUY_ITEM').length, 2);
});

test('Battle Redesign Stage 1 caps GUARD absorption at 70% while legacy Stage 2 remains uncapped', () => {
  function runGuardedHit(rulesetVersion: string, label: string) {
    let seq = 0;
    let s = createNecromanceGame({ worldId: `GUARD_CAP_${label}`, seed: 132, rulesetVersion });
    const send = (operation: Parameters<typeof applyNecromanceCommand>[1]['operation']) => {
      seq++;
      s = applyNecromanceCommand(s, {
        producerId: 'PLAYER',
        actionSeq: seq,
        commandId: `CMD_${seq}`,
        expectedRevision: s.revision,
        operation,
      }).save;
    };
    send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    const heroId = s.identity.protagonistId;
    const isStage1 = hasNecromanceBattleRedesignStage1(rulesetVersion);
    if (isStage1) {
      s.progression.training!.learned = [...new Set([...s.progression.training!.learned, 'NRA_HERO_GUARD'])];
      (s.progression.training!.loadout as LegacyLoadout).hero = ['NRA_HERO_GUARD'];
    }
    const guardAbility = isStage1 ? 'NRA_HERO_GUARD' : 'NRA_HERO_DEFEND';
    const maxHp = s.inventory.resourcesByOwner[heroId].hp;
    // Defend on hero's turn, then advance until the enemy lands a guarded hit on the hero
    let guardedDamage = 0;
    let preventedDuringHit = 0;
    for (let step = 0; step < 30 && s.combat && s.combat.phase !== 'SETTLED'; step++) {
      if (s.combat.phase === 'WAITING_INPUT') {
        send({ kind: 'ACT', abilityId: guardAbility, targetId: heroId });
      } else {
        const hpBefore = s.inventory.resourcesByOwner[heroId].hp;
        const preventedBefore = s.combat.control!.metrics.prevented;
        send({ kind: 'ADVANCE' });
        const hpAfter = s.inventory.resourcesByOwner[heroId].hp;
        const preventedAfter = s.combat!.control!.metrics.prevented;
        if (hpAfter < hpBefore && preventedAfter > preventedBefore) {
          guardedDamage = hpBefore - hpAfter;
          preventedDuringHit = preventedAfter - preventedBefore;
          break;
        }
      }
    }
    assert.ok(maxHp > 0);
    assert.ok(guardedDamage > 0, `${rulesetVersion}: expected hero to take a guarded hit`);
    assert.ok(preventedDuringHit > 0, `${rulesetVersion}: expected GUARD to prevent some damage`);
    return { guardedDamage, preventedDuringHit };
  }

  const legacy = runGuardedHit(NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, 'STAGE2');
  const redesigned = runGuardedHit(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, 'BR1');

  // In 1.19.0 (uncapped), guard pool absorbs the hit down to 1 damage.
  assert.equal(legacy.guardedDamage, 1);
  // In 1.20.0 (70% cap), hero takes >= 30% of raw damage instead of sticking to 1.
  const rawDamage = redesigned.guardedDamage + redesigned.preventedDuringHit;
  const expectedCap = Math.floor(rawDamage * 7000 / 10000);
  assert.equal(redesigned.preventedDuringHit, expectedCap);
  assert.equal(redesigned.guardedDamage, Math.max(1, rawDamage - expectedCap));
  assert.ok(redesigned.guardedDamage > 1, `expected guardedDamage > 1, got ${redesigned.guardedDamage}`);

  // Direct upgrade from 1.19.0 to 1.20.0 is blocked; 1.20.0 cannot downgrade to 1.19.0.
  let s19 = createNecromanceGame({ worldId: 'GUARD_CAP_NO_CROSS_UPGRADE', seed: 132, rulesetVersion: NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION });
  assert.throws(
    () => applyNecromanceCommand(s19, {
      producerId: 'PLAYER', actionSeq: 1, commandId: 'UP_19_20', expectedRevision: s19.revision,
      operation: { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION },
    }),
    /UNSUPPORTED_UPGRADE/,
  );
  // Campaign upgrade path on 1.20.0 -> 1.24.0 -> 1.13.0 works cleanly
  assert.equal(
    NecromanceExecutionRules.binding(NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION).rulesetVersion,
    'NB-CAMPAIGN-ENTRY-1.24.0',
  );
  assert.equal(
    NecromanceExecutionRules.binding(NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION).rulesetVersion,
    'NB-EQUIPMENT-1.13.0',
  );
});

test('Battle Redesign Stage 1: boss/elite intent crush cap (2), 3+ delay-only, hit-to-weaken (3 hits), normal mob unchanged, legacy unchanged', () => {
  function setupBattle(rulesetVersion: string, worldId: string, rank: 'ELITE' | 'NORMAL') {
    let s = createNecromanceGame({ worldId, seed: 204, rulesetVersion });
    let seq = 1;
    const send = (operation: Operation) => {
      s = applyNecromanceCommand(s, {
        producerId: 'TEST', actionSeq: seq++, commandId: `${worldId}_${seq}`, expectedRevision: s.revision, operation,
      }).save;
      return s;
    };
    const heroId = s.identity.protagonistId;
    s = {
      ...s,
      progression: {
        ...s.progression,
        hero: { level: 10, xp: 0 },
        necromancy: { level: 10, xp: 0 },
      },
      inventory: {
        ...s.inventory,
        resourcesByOwner: {
          ...s.inventory.resourcesByOwner,
          [heroId]: { hp: 5000, sp: 500 },
        },
      },
    };
    send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    s.combat!.definition.rank = rank;
    // Keep enemy alive through multiple intents
    const enemy = s.combat!.participants.find(p => p.role === 'ENEMY')!;
    s = {
      ...s,
      inventory: {
        ...s.inventory,
        resourcesByOwner: {
          ...s.inventory.resourcesByOwner,
          [enemy.id]: { hp: 50000, sp: 500 },
        },
      },
    };
    const isStage1 = hasNecromanceBattleRedesignStage1(rulesetVersion);
    const stepUntilIntent = (minCount = 0) => {
      for (let i = 0; i < 60 && s.combat && s.combat.phase !== 'SETTLED'; i++) {
        if (s.combat.phase === 'AUTO_PENDING') {
          send({ kind: 'ADVANCE' });
        } else if (s.combat.control!.enemyIntent && s.combat.count >= minCount) {
          return true;
        } else {
          send({
            kind: 'ACT',
            abilityId: isStage1 ? 'NRA_HERO_ATTACK' : 'NRA_HERO_DEFEND',
            targetId: isStage1 ? enemy.id : heroId,
          });
        }
      }
      return false;
    };
    return { get s() { return s; }, set s(v) { s = v; }, send, heroId, enemyId: enemy.id, stepUntilIntent };
  }

  // 1. New version (1.20.0) ELITE: 2 crushes allowed, 3rd+ delays only without clearing intent
  {
    const ctx = setupBattle(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, 'BR1_CRUSH_CAP', 'ELITE');
    assert.equal(ctx.stepUntilIntent(0), true);
    ctx.send({ kind: 'ACT', abilityId: 'NRA_BIND', targetId: ctx.enemyId });
    assert.equal(ctx.s.combat!.control!.enemyIntent, null);
    assert.equal(ctx.s.combat!.control!.intentCrushes, 1);
    assert.equal(ctx.s.combat!.control!.metrics.interrupts, 1);

    assert.equal(ctx.stepUntilIntent(ctx.s.combat!.control!.interruptImmuneUntil), true);
    ctx.send({ kind: 'ACT', abilityId: 'NRA_BIND', targetId: ctx.enemyId });
    assert.equal(ctx.s.combat!.control!.enemyIntent, null);
    assert.equal(ctx.s.combat!.control!.intentCrushes, 2);
    assert.equal(ctx.s.combat!.control!.metrics.interrupts, 2);

    assert.equal(ctx.stepUntilIntent(ctx.s.combat!.control!.interruptImmuneUntil), true);
    const resolveAtBefore3rd = ctx.s.combat!.control!.enemyIntent!.resolveAt;
    const nextAtBefore3rd = ctx.s.combat!.participants.find(p => p.id === ctx.enemyId)!.nextAt;
    ctx.send({ kind: 'ACT', abilityId: 'NRA_BIND', targetId: ctx.enemyId });
    assert.notEqual(ctx.s.combat!.control!.enemyIntent, null, '3rd bind must NOT clear enemyIntent');
    assert.equal(ctx.s.combat!.control!.intentCrushes, 2, 'intentCrushes stays at cap 2');
    assert.equal(ctx.s.combat!.control!.metrics.interrupts, 2, 'interrupts does not increment on delay-only');
    assert.ok(ctx.s.combat!.control!.enemyIntent!.resolveAt > resolveAtBefore3rd, 'resolveAt must be delayed');
    assert.equal(ctx.s.combat!.participants.find(p => p.id === ctx.enemyId)!.nextAt, ctx.s.combat!.control!.enemyIntent!.resolveAt);
    assert.ok(ctx.s.combat!.participants.find(p => p.id === ctx.enemyId)!.nextAt > nextAtBefore3rd);
    assert.ok(ctx.s.combat!.control!.interruptImmuneUntil > ctx.s.combat!.count, 'delay-only must still trigger immunity to prevent stunlock');
  }

  // 2. New version (1.20.0) ELITE: 3 hits weaken HEAVY intent to ENEMY_ATTACK
  {
    const ctx = setupBattle(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, 'BR1_WEAKEN_HIT', 'ELITE');
    assert.equal(ctx.stepUntilIntent(0), true);
    // Push enemy resolveAt out far enough or boost hero AGI so hero can land 3 hits before intent resolves
    const enemy = ctx.s.combat!.participants.find(p => p.id === ctx.enemyId)!;
    const hero = ctx.s.combat!.participants.find(p => p.id === ctx.heroId)!;
    enemy.nextAt = ctx.s.combat!.count + 100;
    ctx.s.combat!.control!.enemyIntent!.resolveAt = enemy.nextAt;
    hero.stats.agi = 200;

    for (let h = 1; h <= 3; h++) {
      while (ctx.s.combat!.phase === 'AUTO_PENDING') ctx.send({ kind: 'ADVANCE' });
      ctx.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: ctx.enemyId });
      assert.equal(ctx.s.combat!.control!.enemyIntent!.hitCount, h);
      assert.equal(Boolean(ctx.s.combat!.control!.enemyIntent!.weakened), h >= 3);
    }
    const eventsBeforeResolve = ctx.s.events.outbox.length;
    while (ctx.s.combat!.control!.enemyIntent) {
      if (ctx.s.combat!.phase === 'AUTO_PENDING') ctx.send({ kind: 'ADVANCE' });
      else ctx.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: ctx.enemyId });
    }
    const resolved = ctx.s.events.outbox.slice(eventsBeforeResolve).find(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === ctx.enemyId);
    assert.ok(resolved);
    assert.equal(resolved!.payload.abilityId, 'ENEMY_ATTACK');
    assert.equal(resolved!.payload.weakenedFrom, 'HEAVY');
  }

  // 3. New version (1.20.0) NORMAL mob: no crush cap, no hit-to-weaken
  {
    const ctx = setupBattle(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, 'BR1_NORMAL_MOB', 'NORMAL');
    assert.equal(ctx.stepUntilIntent(0), true);
    const enemy = ctx.s.combat!.participants.find(p => p.id === ctx.enemyId)!;
    const hero = ctx.s.combat!.participants.find(p => p.id === ctx.heroId)!;
    enemy.nextAt = ctx.s.combat!.count + 100;
    ctx.s.combat!.control!.enemyIntent!.resolveAt = enemy.nextAt;
    hero.stats.agi = 200;
    for (let h = 0; h < 3; h++) {
      while (ctx.s.combat!.phase === 'AUTO_PENDING') ctx.send({ kind: 'ADVANCE' });
      ctx.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: ctx.enemyId });
    }
    assert.equal(ctx.s.combat!.control!.enemyIntent!.hitCount, undefined);
    assert.equal(ctx.s.combat!.control!.enemyIntent!.weakened, undefined);
  }

  // 4. Legacy version (1.19.0) ELITE: 3rd bind still clears intent, 3 hits do not weaken
  {
    const ctx = setupBattle(NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, 'LEGACY_NO_CAP', 'ELITE');
    for (let k = 1; k <= 3; k++) {
      assert.equal(ctx.stepUntilIntent(ctx.s.combat!.control!.interruptImmuneUntil), true);
      ctx.send({ kind: 'ACT', abilityId: 'NRA_BIND', targetId: ctx.enemyId });
      assert.equal(ctx.s.combat!.control!.enemyIntent, null, `legacy bind #${k} must still clear intent`);
      assert.equal(ctx.s.combat!.control!.intentCrushes, undefined);
      assert.equal(ctx.s.combat!.control!.metrics.interrupts, k);
    }
    assert.equal(ctx.stepUntilIntent(ctx.s.combat!.control!.interruptImmuneUntil), true);
    const enemy = ctx.s.combat!.participants.find(p => p.id === ctx.enemyId)!;
    const hero = ctx.s.combat!.participants.find(p => p.id === ctx.heroId)!;
    enemy.nextAt = ctx.s.combat!.count + 100;
    ctx.s.combat!.control!.enemyIntent!.resolveAt = enemy.nextAt;
    hero.stats.agi = 200;
    for (let h = 0; h < 3; h++) {
      while (ctx.s.combat!.phase === 'AUTO_PENDING') ctx.send({ kind: 'ADVANCE' });
      ctx.send({ kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: ctx.enemyId });
    }
    assert.equal(ctx.s.combat!.control!.enemyIntent!.hitCount, undefined);
    assert.equal(ctx.s.combat!.control!.enemyIntent!.weakened, undefined);
  }
});

test('Battle Redesign Stage 1 caps GUARD absorption at 50% on HEAVY while keeping 70% on normal attacks and uncapped on legacy 1.19.0', () => {
  function runGuardedHeavy(rulesetVersion: string, worldId: string) {
    let s = createNecromanceGame({ worldId, seed: 305, rulesetVersion });
    let seq = 1;
    const send = (operation: Operation) => {
      s = applyNecromanceCommand(s, {
        producerId: 'TEST', actionSeq: seq++, commandId: `${worldId}_${seq}`, expectedRevision: s.revision, operation,
      }).save;
      return s;
    };
    send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    const heroId = s.identity.protagonistId;
    const isStage1 = hasNecromanceBattleRedesignStage1(rulesetVersion);
    if (isStage1) {
      s.progression.training!.learned = [...new Set([...s.progression.training!.learned, 'NRA_HERO_GUARD'])];
      (s.progression.training!.loadout as LegacyLoadout).hero = ['NRA_HERO_GUARD'];
    }
    const guardAbility = isStage1 ? 'NRA_HERO_GUARD' : 'NRA_HERO_DEFEND';
    const hero = s.combat!.participants.find(p => p.id === heroId)!;
    const enemy = s.combat!.participants.find(p => p.role === 'ENEMY')!;
    s.combat!.definition.rank = 'ELITE';
    enemy.stats.atk = 60;
    hero.stats.maxHp = 500;
    s.inventory.resourcesByOwner[heroId].hp = 500;
    if (isStage1) {
      s.inventory.resourcesByOwner[heroId].sp = 500;
    }

    // Step until enemy prepares HEAVY intent
    for (let i = 0; i < 40 && s.combat && s.combat.phase !== 'SETTLED'; i++) {
      if (s.combat.control!.enemyIntent?.kind === 'HEAVY') break;
      if (s.combat.phase === 'AUTO_PENDING') send({ kind: 'ADVANCE' });
      else send({ kind: 'ACT', abilityId: guardAbility, targetId: heroId });
    }
    assert.equal(s.combat!.control!.enemyIntent?.kind, 'HEAVY');
    // Ensure hero has an active GUARD with ample pool so the cap (not pool size) governs absorption
    if (s.combat!.phase === 'WAITING_INPUT') {
      send({ kind: 'ACT', abilityId: guardAbility, targetId: heroId });
    }
    const guardEffect = s.combat!.control!.effects.find(e => e.kind === 'GUARD' && e.targetId === heroId);
    if (guardEffect) {
      guardEffect.power = 5000;
      if (guardEffect.remainingPool !== undefined) guardEffect.remainingPool = 5000;
    } else {
      s.combat!.control!.effects.push({
        id: 'TEST_GUARD_POOL', kind: 'GUARD', ownerId: heroId, targetId: heroId,
        power: 5000, remainingPool: 5000, expiresAtOpportunity: 100, scope: 'SKILL_DEADLINE',
        sourceActionId: 'TEST_GUARD', sourceAbilityId: guardAbility,
      });
    }

    let heavyDamage = 0;
    let heavyPrevented = 0;
    for (let i = 0; i < 40 && s.combat && s.combat.phase !== 'SETTLED'; i++) {
      if (s.combat.phase === 'WAITING_INPUT') {
        send({ kind: 'ACT', abilityId: guardAbility, targetId: heroId });
      } else {
        const hpBefore = s.inventory.resourcesByOwner[heroId].hp;
        const preventedBefore = s.combat.control!.metrics.prevented;
        const outboxBefore = s.events.outbox.length;
        send({ kind: 'ADVANCE' });
        const resolved = s.events.outbox.slice(outboxBefore).find(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === enemy.id);
        if (resolved?.payload.abilityId === 'HEAVY') {
          heavyDamage = hpBefore - s.inventory.resourcesByOwner[heroId].hp;
          heavyPrevented = s.combat!.control!.metrics.prevented - preventedBefore;
          break;
        }
      }
    }
    assert.ok(heavyDamage > 0, `${rulesetVersion}: expected HEAVY damage > 0`);
    assert.ok(heavyPrevented > 0, `${rulesetVersion}: expected GUARD to prevent some HEAVY damage`);
    return { heavyDamage, heavyPrevented };
  }

  const br1Heavy = runGuardedHeavy(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, 'BR1_HEAVY_CAP');
  const rawHeavy = br1Heavy.heavyDamage + br1Heavy.heavyPrevented;
  const expectedHeavyCap = Math.floor(rawHeavy * 5000 / 10000);
  assert.equal(br1Heavy.heavyPrevented, expectedHeavyCap, '1.20.0 HEAVY must cap GUARD absorption at 50%');
  assert.equal(br1Heavy.heavyDamage, Math.max(1, rawHeavy - expectedHeavyCap));

  const legacyHeavy = runGuardedHeavy(NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, 'LEGACY_HEAVY_CAP');
  assert.equal(legacyHeavy.heavyDamage, 1, '1.19.0 HEAVY must remain uncapped');
});

test('Battle Redesign Stage 1: protagonist interrupt reservation fires before enemy turn, consumes reservation, shares single reservation slot, increments intent hitCount, and legacy rejects it', () => {
  function setupBattle(rulesetVersion: string, worldId: string, withUndead = false) {
    let s = createNecromanceGame({ worldId, seed: 407, rulesetVersion });
    let seq = 1;
    const send = (operation: Operation) => {
      s = applyNecromanceCommand(s, {
        producerId: 'TEST', actionSeq: seq, commandId: `${worldId}_${seq + 1}`, expectedRevision: s.revision, operation,
      }).save;
      seq++;
      return s;
    };
    if (withUndead) {
      const uId = 'undead_slot_test';
      s.actors.undeadById[uId] = {
        individualId: uId,
        coreId: 'DOMINION',
        name: 'Servant_Wolf',
        origin: {
          kind: 'ECOLOGICAL_MONSTER',
          speciesId: 'NRS_WOLF',
          encounterId: 'enc_slot',
          bodyId: 'body_slot',
          opportunityId: 'opp_slot',
          victoryResultId: 'vic_slot',
        },
        growth: { level: 1, xp: 0 },
        policy: 'ASSAULT',
        favorite: false,
        dispersedExpeditionId: null,
      };
      s.ownership.ownedIds.push(uId);
      const uStats = actorStats(s, uId);
      s.inventory.resourcesByOwner[uId] = { hp: uStats.maxHp, sp: uStats.maxSp };
      send({ kind: 'PREPARE', deployedIds: [uId], core: 'DOMINION' });
    }
    send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    if (hasNecromanceBattleRedesignStage1(rulesetVersion)) {
      s.progression.training!.learned = [...new Set([...s.progression.training!.learned, 'NRA_HERO_GUARD'])];
      (s.progression.training!.loadout as LegacyLoadout).hero = ['NRA_HERO_GUARD'];
      s.inventory.resourcesByOwner[s.identity.protagonistId].sp = 500;
    }
    return { get s() { return s; }, send };
  }

  // 1. New version (1.20.0): interrupt reservation executes right before enemy turn and is consumed
  {
    const ctx = setupBattle(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, 'BR1_HERO_INTERRUPT');
    const heroId = ctx.s.identity.protagonistId;
    const enemy = ctx.s.combat!.participants.find(p => p.role === 'ENEMY')!;
    enemy.stats.maxHp = 500;
    ctx.s.inventory.resourcesByOwner[enemy.id].hp = 500;

    // Reserve hero interrupt (NRA_HERO_ATTACK) while acting on hero's turn
    ctx.send({
      kind: 'ACT_TACTICAL',
      abilityId: 'NRA_HERO_GUARD',
      targetId: heroId,
      directive: { actorId: heroId, abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id },
      policyChanges: {},
    });
    assert.equal(ctx.s.combat!.control!.pendingDirective?.actorId, heroId);
    assert.equal(ctx.s.combat!.control!.pendingDirective?.abilityId, 'NRA_HERO_ATTACK');

    // Step until enemy turn resolves
    let interruptResolvedIdx = -1;
    let enemyResolvedIdx = -1;
    for (let i = 0; i < 20 && ctx.s.combat && ctx.s.combat.phase !== 'SETTLED'; i++) {
      if (ctx.s.combat.phase === 'WAITING_INPUT') {
        ctx.send({ kind: 'ACT', abilityId: 'NRA_HERO_GUARD', targetId: heroId });
      } else {
        const beforeLen = ctx.s.events.outbox.length;
        const wasEnemy = ctx.s.combat.activeId === enemy.id;
        ctx.send({ kind: 'ADVANCE' });
        if (wasEnemy) {
          const newEvents = ctx.s.events.outbox.slice(beforeLen);
          const intEv = newEvents.findIndex(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === heroId && e.payload.reason === 'INTERRUPT_RESERVATION');
          const enmEv = newEvents.findIndex(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === enemy.id || e.kind === 'ENEMY_PREPARED' && e.payload.actorId === enemy.id);
          if (intEv >= 0) interruptResolvedIdx = beforeLen + intEv;
          if (enmEv >= 0) enemyResolvedIdx = beforeLen + enmEv;
          break;
        }
      }
    }
    assert.ok(interruptResolvedIdx >= 0, 'Hero interrupt must resolve on enemy turn');
    assert.ok(enemyResolvedIdx > interruptResolvedIdx, 'Hero interrupt must resolve before enemy action');
    assert.equal(ctx.s.combat!.control!.pendingDirective, null, 'Interrupt reservation must be consumed after firing');
  }

  // 2. Single reservation slot: guard directive and hero interrupt cannot coexist; later replaces earlier
  {
    const ctx = setupBattle(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, 'BR1_SINGLE_SLOT', true);
    const heroId = ctx.s.identity.protagonistId;
    const undeadId = ctx.s.ownership.deployedIds[0];
    const enemy = ctx.s.combat!.participants.find(p => p.role === 'ENEMY')!;
    assert.ok(undeadId, 'Expected at least 1 deployed undead');

    const undeadParticipant = ctx.s.combat!.participants.find(p => p.id === undeadId)!;
    undeadParticipant.nextAt = 9999;

    ctx.send({
      kind: 'ACT_TACTICAL',
      abilityId: 'NRA_HERO_GUARD',
      targetId: heroId,
      directive: { actorId: undeadId, abilityId: 'NRA_UNDEAD_GUARD', targetId: undeadId },
      policyChanges: {},
    });
    assert.equal(ctx.s.combat!.control!.pendingDirective?.actorId, undeadId);

    // Advance to next hero turn (undead is delayed at 9999), then reserve hero interrupt -> replaces undead guard
    for (let i = 0; i < 15 && ctx.s.combat && ctx.s.combat.phase === 'AUTO_PENDING'; i++) {
      ctx.send({ kind: 'ADVANCE' });
    }
    assert.equal(ctx.s.combat!.phase, 'WAITING_INPUT');
    const beforeExpired = ctx.s.combat!.control!.metrics.expiredDirectives;
    ctx.send({
      kind: 'ACT_TACTICAL',
      abilityId: 'NRA_HERO_GUARD',
      targetId: heroId,
      directive: { actorId: heroId, abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id },
      policyChanges: {},
    });
    assert.equal(ctx.s.combat!.control!.pendingDirective?.actorId, heroId);
    assert.equal(ctx.s.combat!.control!.metrics.expiredDirectives, beforeExpired + 1);
  }

  // 3. Interrupt hit increments boss/elite intent hitCount and weakens HEAVY when reaching threshold (3)
  {
    const ctx = setupBattle(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, 'BR1_INTERRUPT_WEAKEN');
    const heroId = ctx.s.identity.protagonistId;
    const enemy = ctx.s.combat!.participants.find(p => p.role === 'ENEMY')!;
    ctx.s.combat!.definition.rank = 'ELITE';
    enemy.stats.maxHp = 1000;
    ctx.s.inventory.resourcesByOwner[enemy.id].hp = 1000;

    // Step until enemy prepares HEAVY intent
    for (let i = 0; i < 30 && ctx.s.combat && ctx.s.combat.phase !== 'SETTLED'; i++) {
      if (ctx.s.combat.control!.enemyIntent?.kind === 'HEAVY') break;
      if (ctx.s.combat.phase === 'AUTO_PENDING') ctx.send({ kind: 'ADVANCE' });
      else ctx.send({ kind: 'ACT', abilityId: 'NRA_HERO_GUARD', targetId: heroId });
    }
    assert.equal(ctx.s.combat!.control!.enemyIntent?.kind, 'HEAVY');
    ctx.s.combat!.control!.enemyIntent!.hitCount = 2;

    // Wait for hero input, reserve hero interrupt attack right before enemy resolves HEAVY
    for (let i = 0; i < 15 && ctx.s.combat && ctx.s.combat.phase === 'AUTO_PENDING'; i++) {
      ctx.send({ kind: 'ADVANCE' });
    }
    assert.equal(ctx.s.combat!.phase, 'WAITING_INPUT');
    ctx.send({
      kind: 'ACT_TACTICAL',
      abilityId: 'NRA_HERO_GUARD',
      targetId: heroId,
      directive: { actorId: heroId, abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id },
      policyChanges: {},
    });

    let enemyAbilityResolved = '';
    for (let i = 0; i < 20 && ctx.s.combat && ctx.s.combat.outcome === null; i++) {
      if (ctx.s.combat.phase === 'WAITING_INPUT') {
        ctx.send({ kind: 'ACT', abilityId: 'NRA_HERO_GUARD', targetId: heroId });
      } else {
        const beforeLen = ctx.s.events.outbox.length;
        ctx.send({ kind: 'ADVANCE' });
        const ev = ctx.s.events.outbox.slice(beforeLen).find(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === enemy.id);
        if (ev) {
          enemyAbilityResolved = String(ev.payload.abilityId);
          assert.equal(ev.payload.weakenedFrom, 'HEAVY');
          break;
        }
      }
    }
    assert.equal(enemyAbilityResolved, 'ENEMY_ATTACK', '3rd hit from hero interrupt must weaken HEAVY to ENEMY_ATTACK');
  }

  // 4. Legacy version (1.19.0): protagonist cannot be set as directive.actorId
  {
    const ctx = setupBattle(NECROMANCE_OPENING_EQUIPMENT_STAGE2_VERSION, 'LEGACY_NO_HERO_INTERRUPT');
    const heroId = ctx.s.identity.protagonistId;
    const enemy = ctx.s.combat!.participants.find(p => p.role === 'ENEMY')!;
    assert.throws(() => {
      ctx.send({
        kind: 'ACT_TACTICAL',
        abilityId: 'NRA_HERO_DEFEND',
        targetId: heroId,
        directive: { actorId: heroId, abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id },
        policyChanges: {},
      });
    }, /DIRECTIVE_NOT_DEPLOYED/);
  }

  // 5. Lethal interrupt kills enemy before enemy acts
  {
    const ctx = setupBattle(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, 'BR1_LETHAL_INTERRUPT');
    const heroId = ctx.s.identity.protagonistId;
    const enemy = ctx.s.combat!.participants.find(p => p.role === 'ENEMY')!;
    ctx.s.inventory.resourcesByOwner[enemy.id].hp = 1;
    ctx.send({
      kind: 'ACT_TACTICAL',
      abilityId: 'NRA_HERO_GUARD',
      targetId: heroId,
      directive: { actorId: heroId, abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id },
      policyChanges: {},
    });
    const beforeLen = ctx.s.events.outbox.length;
    for (let i = 0; i < 15 && ctx.s.combat && ctx.s.combat.outcome === null; i++) {
      if (ctx.s.combat.phase === 'AUTO_PENDING') ctx.send({ kind: 'ADVANCE' });
      else ctx.send({ kind: 'ACT', abilityId: 'NRA_HERO_GUARD', targetId: heroId });
    }
    const newEvents = ctx.s.events.outbox.slice(beforeLen);
    assert.equal(ctx.s.combat!.outcome, 'VICTORY');
    assert.equal(newEvents.some(e => e.payload.actorId === enemy.id && e.kind === 'ACTION_RESOLVED'), false, 'Killed enemy must not act');
  }

  // 6. Timeline preview reorders by action interval without mutating combat state
  {
    const ctx = setupBattle(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, 'BR1_TIMELINE_PREVIEW', true);
    const heroId = ctx.s.identity.protagonistId;
    const undeadId = ctx.s.ownership.deployedIds[0];
    const enemy = ctx.s.combat!.participants.find(p => p.role === 'ENEMY')!;
    const hero = ctx.s.combat!.participants.find(p => p.id === heroId)!;
    const undead = ctx.s.combat!.participants.find(p => p.id === undeadId)!;
    assert.equal(ctx.s.combat!.phase, 'WAITING_INPUT');

    const removedAbility = 'NRA_HERO_DEFEND';
    assert.throws(() => ctx.send({ kind: 'ACT', abilityId: removedAbility, targetId: heroId }), /NOT_LEARNED/);
    assert.throws(() => ctx.send({
      kind: 'ACT_TACTICAL',
      abilityId: 'NRA_HERO_ATTACK',
      targetId: enemy.id,
      directive: { actorId: heroId, abilityId: removedAbility, targetId: heroId },
      policyChanges: {},
    }), /NOT_LEARNED/);

    const currentOrder = previewNecromanceCombatOrder(ctx.s);
    assert.deepEqual(previewNecromanceCombatOrder(ctx.s, removedAbility), currentOrder);
    assert.ok(!ctx.s.progression.training!.learned.includes('NRA_HERO_BREAK'));
    assert.deepEqual(previewNecromanceCombatOrder(ctx.s, 'NRA_HERO_BREAK'), currentOrder);
    ctx.s.progression.training!.learned.push('NRA_HERO_BREAK');
    (ctx.s.progression.training!.loadout as LegacyLoadout).hero.push('NRA_HERO_BREAK');

    const lightWait = NecromanceExecutionRules.wait(NecromanceRules.ability('NRA_HERO_ATTACK').nextWait, hero.stats.agi);
    const heavyWait = NecromanceExecutionRules.wait(NecromanceRules.ability('NRA_HERO_BREAK').nextWait, hero.stats.agi);
    assert.ok(heavyWait > lightWait, 'Expected NRA_HERO_BREAK to have longer wait than NRA_HERO_ATTACK');

    const baseCount = ctx.s.combat!.count;
    undead.nextAt = baseCount + lightWait + 1;
    enemy.nextAt = baseCount + lightWait + 2;
    assert.ok(baseCount + heavyWait > enemy.nextAt, 'Expected heavy action to place hero after enemy');

    const snapshotBefore = canonicalJson(ctx.s);

    const normalOrder = previewNecromanceCombatOrder(ctx.s);
    assert.deepEqual(normalOrder.map(e => e.id), [heroId, undeadId, enemy.id]);
    assert.equal(normalOrder[0].active, true);
    assert.equal(normalOrder.some(e => e.previewed), false);

    const lightOrder = previewNecromanceCombatOrder(ctx.s, 'NRA_HERO_ATTACK');
    assert.deepEqual(lightOrder.map(e => e.id), [heroId, undeadId, enemy.id]);
    assert.equal(lightOrder[0].previewed, true);
    assert.equal(lightOrder[0].nextAt, baseCount + lightWait);

    const heavyOrder = previewNecromanceCombatOrder(ctx.s, 'NRA_HERO_BREAK');
    assert.deepEqual(heavyOrder.map(e => e.id), [undeadId, enemy.id, heroId]);
    assert.equal(heavyOrder[2].previewed, true);
    assert.equal(heavyOrder[2].nextAt, baseCount + heavyWait);

    const restoredOrder = previewNecromanceCombatOrder(ctx.s);
    assert.deepEqual(restoredOrder.map(e => e.id), [heroId, undeadId, enemy.id]);
    assert.equal(canonicalJson(ctx.s), snapshotBefore, 'Timeline preview must not mutate combat state');
  }
});

function tacticsWolf(version = NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION as string) {
  let s = createNecromanceGame({ worldId: 'TACTICS_WOLF', seed: 407, rulesetVersion: version });
  s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = send(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  for (let steps = 0; s.combat!.phase !== 'SETTLED' && steps < 30; steps++) {
    const enemy = s.combat!.participants.find(p => p.role === 'ENEMY')!;
    s = send(s, s.combat!.phase === 'WAITING_INPUT'
      ? { kind: 'ACT', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id } : { kind: 'ADVANCE' });
  }
  const opportunity = s.ownership.opportunities.find(o => o.choice === null)!;
  s = send(s, { kind: 'ACQUIRE', opportunityId: opportunity.opportunityId, choice: 'ACQUIRE' });
  assert.equal(s.ownership.ownedIds.length, 1);
  return send(s, { kind: 'RETURN' });
}

test('battle redesign stage 2 presets, validates and replays individual tactics including an empty list', () => {
  let s = tacticsWolf(NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION);
  const individualId = s.ownership.ownedIds[0];
  const clearRows: Operation = { kind: 'SET_UNDEAD_TACTICS', individualId, rows: [] };
  assert.equal(s.actors.undeadById[individualId].tactics, undefined);
  assert.throws(() => send(s, clearRows), /CAPABILITY_UNAVAILABLE/);
  s = send(s, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION });
  assert.deepEqual(s.actors.undeadById[individualId].tactics, [{ abilityId: 'NRA_PURSUIT', condition: 'ALWAYS' }]);
  assert.throws(() => send(s, { ...clearRows, rows: [{ abilityId: 'NRA_UNDEAD_ATTACK', condition: 'ALWAYS' }] }), /INVALID_TACTIC_ROW/);
  assert.throws(() => send(s, { ...clearRows, rows: [{ abilityId: 'NRA_PURSUIT', condition: 'SELF_HALF_HP' }] }), /INVALID_TACTIC_ROW/);
  s = send(s, clearRows);
  assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(s)).actors.undeadById[individualId].tactics, []);
});

test('battle redesign stage 2 executes the first eligible row and prioritizes a reservation', () => {
  let s = tacticsWolf();
  const individualId = s.ownership.ownedIds[0], hero = s.identity.protagonistId;
  assert.deepEqual(s.actors.undeadById[individualId].tactics, [{ abilityId: 'NRA_PURSUIT', condition: 'ALWAYS' }]);
  s = send(s, { kind: 'SET_UNDEAD_TACTICS', individualId, rows: [
    { abilityId: 'NRA_UNDEAD_GUARD', condition: 'SELF_HALF_HP' },
    { abilityId: 'NRA_PURSUIT', condition: 'ALWAYS' },
  ] });
  s = send(s, { kind: 'PREPARE', deployedIds: [individualId], core: 'DOMINION' });
  s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = send(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  const enemy = s.combat!.participants.find(p => p.role === 'ENEMY')!.id;
  assert.equal(predictNecromanceAutonomy(s, individualId).abilityId, 'NRA_PURSUIT');
  const lowSp = structuredClone(s);
  lowSp.inventory.resourcesByOwner[individualId].sp = 0;
  assert.equal(predictNecromanceAutonomy(lowSp, individualId).abilityId, 'NRA_UNDEAD_ATTACK');
  const lowHp = structuredClone(s);
  lowHp.inventory.resourcesByOwner[individualId].hp = 1;
  assert.equal(predictNecromanceAutonomy(lowHp, individualId).abilityId, 'NRA_UNDEAD_GUARD');
  const biased = send(lowHp, { kind: 'SET_TACTIC_BIAS', bias: 'OFFENSE' });
  assert.equal(biased.combat!.count, s.combat!.count);
  assert.equal(biased.combat!.activeId, hero);
  assert.equal(biased.world!.tick, s.world!.tick);
  assert.deepEqual(biased.actors.undeadById[individualId].tactics, s.actors.undeadById[individualId].tactics);
  assert.equal(predictNecromanceAutonomy(biased, individualId).abilityId, 'NRA_PURSUIT');

  function firstUndeadAction(save: NecromanceSave, directive: null | { actorId: string; abilityId: string; targetId: string }) {
    for (let steps = 0; steps < 12 && save.combat?.phase !== 'SETTLED'; steps++) {
      save = send(save, save.combat?.phase === 'WAITING_INPUT'
        ? { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy, directive, policyChanges: {} }
        : { kind: 'ADVANCE' });
      const action = save.events.outbox.find(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === individualId);
      if (action) return action.payload;
    }
    assert.fail('No undead action resolved');
  }
  // The opening encounter is a controlled fixture here so the hero cannot end it before the undead turn.
  s.inventory.resourcesByOwner[enemy].hp = 1000;
  assert.equal(firstUndeadAction(s, null).abilityId, 'NRA_PURSUIT');
  const reserved = firstUndeadAction(s, { actorId: individualId, abilityId: 'NRA_UNDEAD_GUARD', targetId: individualId });
  assert.equal(reserved.abilityId, 'NRA_UNDEAD_GUARD');
  assert.equal(reserved.reason, 'RESERVATION');
});

test('battle redesign stage 2 persists tacticBias across save/reload within a battle and resets to LIST on next battle', () => {
  let s = tacticsWolf();
  const individualId = s.ownership.ownedIds[0];
  s = send(s, { kind: 'PREPARE', deployedIds: [individualId], core: 'DOMINION' });
  s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = send(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  assert.equal(s.combat!.control!.tacticBias, 'LIST');
  s = send(s, { kind: 'SET_TACTIC_BIAS', bias: 'OFFENSE' });
  assert.equal(s.combat!.control!.tacticBias, 'OFFENSE');
  const restored = decodeNecromanceSave(encodeNecromanceSave(s));
  assert.equal(restored.combat!.control!.tacticBias, 'OFFENSE');

  // Settle the battle and start a new battle: tacticBias stays OFFENSE during the battle, then resets to LIST.
  for (let steps = 0; steps < 40 && s.combat!.phase !== 'SETTLED'; steps++) {
    assert.equal(s.combat!.control!.tacticBias, 'OFFENSE');
    const enemy = s.combat!.participants.find(p => p.role === 'ENEMY')!;
    s = send(s, s.combat!.phase === 'WAITING_INPUT'
      ? { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: enemy.id, directive: null, policyChanges: {} }
      : { kind: 'ADVANCE' });
  }
  assert.equal(s.combat!.phase, 'SETTLED');
  const opp = s.ownership.opportunities.find(o => o.choice === null);
  if (opp) s = send(s, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'MATERIAL' });
  s = send(s, { kind: 'RETURN' });
  s = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = send(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  assert.equal(s.combat!.control!.tacticBias, 'LIST');
  assert.equal(decodeNecromanceSave(encodeNecromanceSave(s)).combat!.control!.tacticBias, 'LIST');
});

test('battle redesign stage 2 first return and equipment unlock keep the battle edition', () => {
  let s = createNecromanceGame({ worldId: 'TACTICS_EQUIPMENT', seed: 42, rulesetVersion: NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION });
  s.story!.results.NBO_RETURN = {
    resultId: 'NBO_RETURN', definitionId: 'NBO_RETURN', instanceId: 'RETURN_FIXTURE',
    scope: 'PERSONAL_STORY', ownerId: s.identity.protagonistId, occurrence: 1,
    participants: [s.identity.protagonistId], causeCommandId: 'RETURN_FIXTURE', causalResultIds: [],
  };
  s = send(s, { kind: 'PREPARE', deployedIds: [], core: 'DOMINION' });
  assert.equal(s.rules.rulesetVersion, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION);
  s = send(s, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION });
  assert.equal(s.rules.rulesetVersion, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION);
  assert.equal(s.inventory.equipment?.items.length, 5);
  assert.equal(necromanceDeploymentLimit(s), 1);
});

test('battle redesign stage 2 skill refresh: level derivation, free slots, core removal, TRAIN rejection, and migration', () => {
  // 1. Fresh Stage 2 save starts with free-slot loadout ['NRA_BIND'], rejects TRAIN and legacy loadout
  let s = createNecromanceGame({ worldId: 'SKILL_REFRESH_1', seed: 42, rulesetVersion: NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION });
  assert.deepEqual(s.progression.training!.loadout, { skills: ['NRA_BIND'] });
  assert.deepEqual(learnedHeroAbilities(s), ['NRA_HERO_ATTACK', 'NRA_BIND']);
  assert.throws(() => send(s, { kind: 'TRAIN', lessonId: 'HERO' }), /CAPABILITY_UNAVAILABLE/);
  assert.throws(() => send(s, { kind: 'PREPARE_TACTICS', loadout: { hero: [], necromancy: 'NRA_BIND', free: null }, policies: {} }), /INVALID_SHAPE|UNEXPECTED_KEYS/);

  // 2. Unlearned skill cannot be equipped or executed; always-available weapon attack cannot occupy a slot
  assert.throws(() => send(s, { kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_BIND', 'NRA_HERO_BREAK'] }, policies: {} }), /NOT_LEARNED/);
  assert.throws(() => send(s, { kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_HERO_ATTACK'] }, policies: {} }), /INELIGIBLE_LOADOUT/);
  assert.throws(() => send(s, { kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_BIND', 'NRA_BIND'] }, policies: {} }), /DUPLICATE_LOADOUT/);

  // Enter battle at Lv.1: NRA_HERO_ATTACK and NRA_BIND are usable; Lv.2 NRA_HERO_BREAK is NOT_LEARNED
  let battleSave = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  battleSave = send(battleSave, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  const heroId = battleSave.identity.protagonistId;
  const enemyId = battleSave.combat!.participants.find(p => p.role === 'ENEMY')!.id;
  assert.equal(abilityUnavailable(battleSave, heroId, 'NRA_HERO_ATTACK', enemyId), null);
  assert.equal(abilityUnavailable(battleSave, heroId, 'NRA_BIND', enemyId), null);
  assert.equal(abilityUnavailable(battleSave, heroId, 'NRA_HERO_BREAK', enemyId), 'NOT_LEARNED');

  // 3. Level up unlocks skills and increases free slot cap (Lv.2=2, Lv.3=3, Lv.6=4)
  s.progression.hero.level = 2;
  assert.throws(() => send(s, { kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_BIND', 'NRA_HERO_BREAK', 'NRA_DOMINION'] }, policies: {} }), /INVALID_LOADOUT/);
  s = send(s, { kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_HERO_BREAK', 'NRA_DOMINION'] }, policies: {} });
  assert.deepEqual(equippedHeroAbilities(s.progression.training!.loadout), ['NRA_HERO_BREAK', 'NRA_DOMINION']);
  assert.throws(() => send(s, { kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_HERO_GUARD'] }, policies: {} }), /NOT_LEARNED/);

  // 4. Core mismatch restriction is removed on Stage 2 (DOMINION / WARD / BINDING all equippable & usable under any core)
  s.progression.hero.level = 5;
  s = send(s, { kind: 'PREPARE', deployedIds: [], core: 'DOMINION' });
  // Equip WARD + BINDING + DOMINION together (3 slots at Lv.5, despite core='DOMINION')
  s = send(s, { kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_WARD', 'NRA_BINDING', 'NRA_DOMINION'] }, policies: {} });
  assert.deepEqual(equippedHeroAbilities(s.progression.training!.loadout), ['NRA_WARD', 'NRA_BINDING', 'NRA_DOMINION']);
  assert.throws(() => send(s, { kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_WARD', 'NRA_BINDING', 'NRA_DOMINION', 'NRA_BIND'] }, policies: {} }), /INVALID_LOADOUT/);

  // Verify execution works without WRONG_CORE in battle
  let coreBattle = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  coreBattle = send(coreBattle, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  const coreEnemyId = coreBattle.combat!.participants.find(p => p.role === 'ENEMY')!.id;
  assert.equal(abilityUnavailable(coreBattle, heroId, 'NRA_WARD', heroId), null);
  assert.equal(abilityUnavailable(coreBattle, heroId, 'NRA_BINDING', coreEnemyId), null);
  coreBattle = send(coreBattle, { kind: 'ACT_TACTICAL', abilityId: 'NRA_WARD', targetId: heroId, directive: null, policyChanges: {} });
  assert.ok(coreBattle.events.outbox.some(e => e.kind === 'ACTION_RESOLVED' && e.payload.abilityId === 'NRA_WARD'));

  // At Lv.6: 4 slots open, NRA_RESONANCE still NOT_LEARNED until Lv.7
  s.progression.hero.level = 6;
  assert.throws(() => send(s, { kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_RESONANCE'] }, policies: {} }), /NOT_LEARNED/);
  s = send(s, { kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD', 'NRA_WARD', 'NRA_BINDING'] }, policies: {} });
  assert.equal(equippedHeroAbilities(s.progression.training!.loadout).length, 4);

  // At Lv.7: NRA_RESONANCE becomes equippable
  s.progression.hero.level = 7;
  s = send(s, { kind: 'PREPARE_TACTICS', loadout: { skills: ['NRA_RESONANCE', 'NRA_HERO_GUARD', 'NRA_WARD', 'NRA_BINDING'] }, policies: {} });
  assert.ok(equippedHeroAbilities(s.progression.training!.loadout).includes('NRA_RESONANCE'));

  // 5. Migration unit checks: hero -> necromancy -> free order, unlearned dropped, excess truncated from back, duplicates collapsed
  assert.deepEqual(
    migrateLoadoutToStage2({ hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: 'NRA_RESONANCE' }, 2),
    { skills: ['NRA_HERO_BREAK', 'NRA_BIND'] },
  );
  assert.deepEqual(
    migrateLoadoutToStage2({ hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: 'NRA_RESONANCE' }, 3),
    { skills: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD', 'NRA_BIND'] },
  );
  assert.deepEqual(
    migrateLoadoutToStage2({ hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: 'NRA_WEAPON_APPLICATION' }, 4),
    { skills: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD', 'NRA_BIND'] },
  );
  assert.deepEqual(
    migrateLoadoutToStage2({ hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: 'NRA_WEAPON_APPLICATION' }, 6),
    { skills: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD', 'NRA_BIND', 'NRA_WEAPON_APPLICATION'] },
  );

  // 6. Full Stage 1 -> Stage 2 upgrade migration with deterministic replay (decodeNecromanceSave)
  let legacy = createNecromanceGame({ worldId: 'SKILL_MIGRATE_REPLAY', seed: 42, rulesetVersion: NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION });
  legacy = send(legacy, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  legacy = send(legacy, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  // Win first wolf battle to reach Lv.2
  for (let i = 0; i < 40 && legacy.combat && legacy.combat.phase !== 'SETTLED'; i++) {
    const b = legacy.combat;
    const eId = b.participants.find(p => p.role === 'ENEMY')!.id;
    legacy = send(legacy, b.phase === 'AUTO_PENDING'
      ? { kind: 'ADVANCE' }
      : { kind: 'ACT_TACTICAL', abilityId: 'NRA_HERO_ATTACK', targetId: eId, directive: null, policyChanges: {} });
  }
  const opp = legacy.ownership.opportunities.find(o => o.choice === null);
  if (opp) legacy = send(legacy, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: 'MATERIAL' });
  legacy = send(legacy, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  // Stage 1: TRAIN still works, core restriction still active, legacy 4-slot loadout works at Lv.2
  legacy = send(legacy, { kind: 'TRAIN', lessonId: 'HERO' });
  legacy = send(legacy, { kind: 'TRAIN', lessonId: 'RESONANCE' });
  legacy = send(legacy, { kind: 'TRAIN', lessonId: 'CORE' });
  // Core mismatch rejected on Stage 1
  assert.throws(() => send(legacy, { kind: 'PREPARE_TACTICS', loadout: { hero: [], necromancy: 'NRA_WARD', free: null }, policies: {} }), /INELIGIBLE_LOADOUT/);
  legacy = send(legacy, { kind: 'PREPARE_TACTICS', loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: 'NRA_RESONANCE' }, policies: {} });
  // Return to B0 and upgrade Stage 1 -> Stage 2
  legacy = send(legacy, { kind: 'RETURN' });
  const levelBeforeUpgrade = legacy.progression.hero.level;
  assert.equal(levelBeforeUpgrade, 2);
  const upgraded = send(legacy, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION });
  // At Lv.2: NRA_HERO_GUARD (Lv.3) and NRA_RESONANCE (Lv.7) are dropped; NRA_HERO_BREAK + NRA_BIND kept within 2 slots
  assert.deepEqual(upgraded.progression.training!.loadout, { skills: ['NRA_HERO_BREAK', 'NRA_BIND'] });
  assert.throws(() => send(upgraded, { kind: 'TRAIN', lessonId: 'WEAPON' }), /CAPABILITY_UNAVAILABLE/);
  // Deterministic replay passes cleanly
  const replayed = decodeNecromanceSave(encodeNecromanceSave(upgraded));
  assert.deepEqual(replayed.progression.training!.loadout, { skills: ['NRA_HERO_BREAK', 'NRA_BIND'] });
});

test('battle redesign stage 2 guard membrane refresh: ARM conversion, SOUL_AEGIS +5%, defense-only reference, NRA_WARD mdef, undead parity, and legacy isolation', () => {
  const scale = necromanceAuditedCombatTuning.guardPowerScale;
  const heroGuardPotency = NecromanceRules.ability('NRA_HERO_GUARD').potencyBps;
  const wardPotency = NecromanceRules.ability('NRA_WARD').potencyBps;
  const undeadGuardPotency = NecromanceRules.ability('NRA_UNDEAD_GUARD').potencyBps;

  // Build Stage 1 and Stage 2 saves with equipment enabled via legitimate UPGRADE_EXECUTION
  const makeEquippedSave = (worldId: string, openingVersion: string, equipmentVersion: string) => {
    let s = createNecromanceGame({ worldId, seed: 77, rulesetVersion: openingVersion });
    s.story!.results.NBO_RETURN = {
      resultId: 'NBO_RETURN', definitionId: 'NBO_RETURN', instanceId: 'RETURN_FIXTURE',
      scope: 'PERSONAL_STORY', ownerId: s.identity.protagonistId, occurrence: 1,
      participants: [s.identity.protagonistId], causeCommandId: 'RETURN_FIXTURE', causalResultIds: [],
    };
    s = send(s, { kind: 'UPGRADE_EXECUTION', rulesetVersion: equipmentVersion });
    s.progression.hero.level = 5;
    s.progression.necromancy.level = 5;
    return s;
  };

  const s1 = makeEquippedSave('MEMBRANE_LEGACY_S1', NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION);
  const s2 = makeEquippedSave('MEMBRANE_NEW_S2', NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION);

  const arm1 = s1.inventory.equipment!.items.find(i => i.id === s1.inventory.equipment!.equipped.ARM)!;
  const arm2 = s2.inventory.equipment!.items.find(i => i.id === s2.inventory.equipment!.equipped.ARM)!;
  assert.equal(arm1.stats.guardBps, arm2.stats.guardBps);
  assert.ok(arm2.stats.guardBps > 0);

  // 1 & 2. Stage 2 excludes ARM guardBps from guardBps and converts floor(guardBps / 200) -> pdef, floor(guardBps / 400) -> mdef
  const stats1 = actorStats18(s1, s1.identity.protagonistId);
  const stats2 = actorStats18(s2, s2.identity.protagonistId);
  assert.equal(stats1.guardBps, 10000 + arm1.stats.guardBps);
  assert.equal(stats2.guardBps, 10000);
  assert.equal(stats2.pdef, stats1.pdef + Math.floor(arm2.stats.guardBps / necromanceGuardMembraneRefreshRules.armGuardToPdefDivisor));
  assert.equal(stats2.mdef, stats1.mdef + Math.floor(arm2.stats.guardBps / necromanceGuardMembraneRefreshRules.armGuardToMdefDivisor));

  // Existing Stage 1 save migrated to Stage 2 receives conversion automatically without mutating saved item stats
  const migrated = send(s1, { kind: 'UPGRADE_EXECUTION', rulesetVersion: NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION });
  const migratedArm = migrated.inventory.equipment!.items.find(i => i.id === migrated.inventory.equipment!.equipped.ARM)!;
  assert.equal(migratedArm.stats.guardBps, arm1.stats.guardBps);
  const migratedStats = actorStats18(migrated, migrated.identity.protagonistId);
  assert.equal(migratedStats.guardBps, 10000);
  assert.equal(migratedStats.pdef, stats2.pdef);
  assert.equal(migratedStats.mdef, stats2.mdef);

  // Helper to run one hero guard action and return the created GUARD effect power
  const measureHeroGuard = (baseSave: NecromanceSave, abilityId: 'NRA_HERO_GUARD' | 'NRA_WARD') => {
    const s = structuredClone(baseSave);
    if (s.rules.rulesetVersion === NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION) {
      s.progression.training!.loadout = { skills: ['NRA_HERO_GUARD', 'NRA_WARD', 'NRA_BIND'] };
    } else {
      s.progression.core = 'WARD';
      s.progression.training!.learned = [...new Set([...s.progression.training!.learned, 'NRA_HERO_GUARD', 'NRA_WARD'])];
      s.progression.training!.loadout = { hero: ['NRA_HERO_GUARD'], necromancy: 'NRA_WARD', free: 'NRA_BIND' };
    }
    let battle = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    battle = send(battle, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    const heroId = battle.identity.protagonistId;
    const heroPart = battle.combat!.participants.find(p => p.id === heroId)!;
    const after = send(battle, { kind: 'ACT_TACTICAL', abilityId, targetId: heroId, directive: null, policyChanges: {} });
    const effect = after.combat!.control!.effects.find(e => e.kind === 'GUARD' && e.sourceAbilityId === abilityId && e.targetId === heroId)!;
    return { effectPower: effect.power, stats18: heroPart.stats18! };
  };

  // Base comparison: Stage 2 NRA_HERO_GUARD uses pdef * potency * scale * 10000 / 10000; Stage 1 includes ARM guardBps
  const g1 = measureHeroGuard(s1, 'NRA_HERO_GUARD');
  const g2 = measureHeroGuard(s2, 'NRA_HERO_GUARD');
  assert.equal(g1.effectPower, Math.floor(Math.floor(Math.max(g1.stats18.pdef, Math.floor(g1.stats18.patk * 0.6)) * heroGuardPotency / 10000) * scale * g1.stats18.guardBps / 10000));
  assert.equal(g2.effectPower, Math.floor(Math.floor(g2.stats18.pdef * heroGuardPotency / 10000) * scale * 10000 / 10000));
  assert.ok(g2.effectPower < g1.effectPower, 'Stage 2 guard membrane must be thinner than Stage 1 with ARM equipped');

  // 3. SOUL_AEGIS gives +5% membrane bonus (guardBps = 10500) on Stage 2
  const aegisArm = NecromanceEquipmentRules.buildItem({
    id: 'N_runtime_aegis_arm',
    slot: 'ARM',
    archetype: 'AEGIS',
    rarity: 'RARE',
    depth: 1,
    plusLevel: 7,
    rulesetVersion: NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  });
  const s2NoAegis = structuredClone(s2);
  const plainSameStatsArm = { ...structuredClone(aegisArm), id: 'N_runtime_plain_arm', signaturePassive: null };
  s2NoAegis.inventory.equipment!.items.push(plainSameStatsArm);
  s2NoAegis.inventory.equipment!.equipped.ARM = plainSameStatsArm.id;

  const s2WithAegis = structuredClone(s2);
  s2WithAegis.inventory.equipment!.items.push(aegisArm);
  s2WithAegis.inventory.equipment!.equipped.ARM = aegisArm.id;

  const g2Plain = measureHeroGuard(s2NoAegis, 'NRA_HERO_GUARD');
  const g2Aegis = measureHeroGuard(s2WithAegis, 'NRA_HERO_GUARD');
  assert.equal(g2Plain.stats18.guardBps, 10000);
  assert.equal(g2Aegis.stats18.guardBps, 10500);
  assert.equal(g2Aegis.stats18.pdef, g2Plain.stats18.pdef);
  assert.equal(
    g2Aegis.effectPower,
    Math.floor(Math.floor(g2Aegis.stats18.pdef * heroGuardPotency / 10000) * scale * 10500 / 10000),
  );
  assert.ok(g2Aegis.effectPower > g2Plain.effectPower);

  // 5. NRA_WARD continues to reference mdef on Stage 2 (with distinct pdef and mdef)
  const w2 = measureHeroGuard(s2WithAegis, 'NRA_WARD');
  assert.notEqual(w2.stats18.mdef, w2.stats18.pdef);
  assert.equal(
    w2.effectPower,
    Math.floor(Math.floor(w2.stats18.mdef * wardPotency / 10000) * scale * 10500 / 10000),
  );

  // 4 & 6. High-PATK scenario (floor(patk * 0.6) > pdef): Stage 2 uses pdef only, Stage 1 uses max(pdef, floor(patk * 0.6))
  const highPatkWeapon = NecromanceEquipmentRules.buildItem({
    id: 'N_runtime_high_patk_weapon',
    slot: 'WEAPON',
    archetype: 'EXECUTIONER',
    rarity: 'FLOOR_UNIQUE',
    depth: 5,
    plusLevel: 10,
    rulesetVersion: NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  });
  const s1HighAtk = structuredClone(s1);
  s1HighAtk.inventory.equipment!.items.push(structuredClone(highPatkWeapon));
  s1HighAtk.inventory.equipment!.equipped.WEAPON = highPatkWeapon.id;

  const s2HighAtk = structuredClone(s2);
  s2HighAtk.inventory.equipment!.items.push(structuredClone(highPatkWeapon));
  s2HighAtk.inventory.equipment!.equipped.WEAPON = highPatkWeapon.id;

  const g1HighAtk = measureHeroGuard(s1HighAtk, 'NRA_HERO_GUARD');
  const g2HighAtk = measureHeroGuard(s2HighAtk, 'NRA_HERO_GUARD');
  assert.ok(Math.floor(g1HighAtk.stats18.patk * 0.6) > g1HighAtk.stats18.pdef, 'test precondition: patk*0.6 > pdef on S1');
  assert.ok(Math.floor(g2HighAtk.stats18.patk * 0.6) > g2HighAtk.stats18.pdef, 'test precondition: patk*0.6 > pdef on S2');
  // Stage 1 takes floor(patk * 0.6)
  assert.equal(
    g1HighAtk.effectPower,
    Math.floor(Math.floor(Math.floor(g1HighAtk.stats18.patk * 0.6) * heroGuardPotency / 10000) * scale * g1HighAtk.stats18.guardBps / 10000),
  );
  // Stage 2 ignores patk * 0.6 and uses pdef only
  assert.equal(
    g2HighAtk.effectPower,
    Math.floor(Math.floor(g2HighAtk.stats18.pdef * heroGuardPotency / 10000) * scale * 10000 / 10000),
  );

  // Undead (NRS_WOLF: patk * 0.6 > pdef) follows the same defense-only rule on Stage 2 and max(pdef, patk * 0.6) on Stage 1
  const measureWolfGuard = (baseSave: NecromanceSave) => {
    const s = structuredClone(baseSave);
    const wolfId = 'N_test_wolf_membrane';
    s.actors.undeadById[wolfId] = {
      individualId: wolfId,
      coreId: 'N_test_wolf_core',
      name: 'テスト狼',
      origin: { kind: 'ECOLOGICAL_MONSTER', speciesId: 'NRS_WOLF', encounterId: 'TEST_ENC', bodyId: 'TEST_BODY', opportunityId: 'TEST_OPP', victoryResultId: 'TEST_VIC' },
      growth: { level: 5, xp: 0 },
      policy: 'GUARD',
      favorite: false,
      tactics: [{ abilityId: 'NRA_UNDEAD_GUARD', condition: 'ALWAYS' }],
      dispersedExpeditionId: null,
    };
    s.ownership.ownedIds.push(wolfId);
    s.ownership.deployedIds = [wolfId];
    const uStats = actorStats(s, wolfId);
    s.inventory.resourcesByOwner[wolfId] = { hp: uStats.maxHp, sp: uStats.maxSp };
    let battle = send(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    battle = send(battle, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    const wolfPart = battle.combat!.participants.find(p => p.id === wolfId)!;
    const enemyId = battle.combat!.participants.find(p => p.role === 'ENEMY')!.id;
    let cur = battle;
    let guardPower: number | null = null;
    for (let i = 0; i < 12 && guardPower === null && cur.combat?.phase !== 'SETTLED'; i++) {
      if (cur.combat!.phase === 'WAITING_INPUT') {
        cur = send(cur, {
          kind: 'ACT_TACTICAL',
          abilityId: 'NRA_HERO_ATTACK',
          targetId: enemyId,
          directive: { actorId: wolfId, abilityId: 'NRA_UNDEAD_GUARD', targetId: wolfId },
          policyChanges: {},
        });
      } else {
        cur = send(cur, { kind: 'ADVANCE' });
      }
      const eff = cur.combat?.control?.effects.find(e => e.kind === 'GUARD' && e.ownerId === wolfId && e.sourceAbilityId === 'NRA_UNDEAD_GUARD');
      if (eff) guardPower = eff.power;
    }
    assert.ok(guardPower !== null, 'wolf should cast NRA_UNDEAD_GUARD');
    return { effectPower: guardPower!, stats18: wolfPart.stats18! };
  };

  const wolf1 = measureWolfGuard(s1);
  const wolf2 = measureWolfGuard(s2);
  assert.ok(Math.floor(wolf1.stats18.patk * 0.6) > wolf1.stats18.pdef, 'wolf precondition: patk*0.6 > pdef');
  assert.equal(
    wolf1.effectPower,
    Math.floor(Math.floor(Math.floor(wolf1.stats18.patk * 0.6) * undeadGuardPotency / 10000) * scale * 10000 / 10000),
  );
  assert.equal(
    wolf2.effectPower,
    Math.floor(Math.floor(wolf2.stats18.pdef * undeadGuardPotency / 10000) * scale * 10000 / 10000),
  );
  assert.ok(wolf2.effectPower < wolf1.effectPower);
});
