import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NECROMANCE_EQUIPMENT_VERSION,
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
  actorStats18,
  hasEquipmentSystem,
  predictNecromanceAutonomy,
  abilityUnavailable,
} from '../index.js';
import type { NecromanceSave, Operation, Command } from '../index.js';

function send(s: NecromanceSave, operation: Operation): NecromanceSave {
  const actionSeq = (s.receipts.byProducer.EQUIP_TEST?.highWater ?? 0) + 1;
  const command: Command = {
    producerId: 'EQUIP_TEST',
    actionSeq,
    expectedRevision: s.revision,
    commandId: 'EQUIP_CMD_' + actionSeq,
    operation,
  };
  return applyNecromanceCommand(s, command).save;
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
