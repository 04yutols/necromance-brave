import { writeFile } from 'node:fs/promises';
import { requireMasterIntegrity } from './lib/require-master-integrity.mjs';
import { CardinalEconomyRules as E, CardinalFloorScaler as S, CardinalMonsterAndSoulGenerator as G, CardinalTownEconomyGenerator as Town, SeededPRNG, MASTER_PROVENANCE } from '../packages/cardinal-engine/dist/index.js';
import { CardinalOreDropResolver as Ores, CombatSession, createGameSave, BlacksmithAndSoulLabEngine as Forge } from '../packages/core-runtime/dist/index.js';
import { MonteCarloCTBSimulator, callCardinalTool } from '../packages/cardinal-mcp/dist/index.js';
requireMasterIntegrity();
const seeds = [42,2026], rows = [], errors = [], rareBattles = [];
const workload = { NORMAL:200, ELITE:20, SUB_BOSS:5, FLOOR_BOSS:1, SAFE_GATHER:10 }, rareCandidates = 200, assumedRareKillChance = .5;
let replays = 0, mcpTerminationBattles = 0;
for (let floor = 1; floor <= 100; floor++) {
  try {
    const rabbit = E.rareRabbit(floor, 42), mcp = await callCardinalTool('cardinal_audit_combat_simulation', { floor, trials:5, masterSeed:42, bossDefinition:rabbit });
    if (mcp.errors || mcp.oneShotRiskDetected) throw new Error('Rare definition CTB errors or one-shot risk');
    mcpTerminationBattles += 10;
    let wins = 0, escapes = 0;
    for (let trial = 0; trial < 10; trial++) {
      const party = MonteCarloCTBSimulator.expectedParty(floor), session = new CombatSession(party, rabbit, 0, new SeededPRNG(SeededPRNG.computeDeterministicSeed(2026, floor, trial)), undefined, 'RULE_D_TREASURE_HUNT');
      if (trial === 0) {
        session.step(); const restored = CombatSession.restore(structuredClone(session.snapshot()));
        const a = session.run(), b = restored.run(); if (JSON.stringify(a) !== JSON.stringify(b) || JSON.stringify(session.party) !== JSON.stringify(restored.party)) throw new Error('Rare replay diverged');
        replays++; wins += Number(a.won);
      } else wins += Number(session.run().won);
      escapes += Number(session.rules.state.escaped);
    }
    rareBattles.push({floor, trials:10, wins, escapes});
    for (const seed of seeds) {
      const rng = new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed, floor, 0)), ecosystem = G.generateFloorEcosystem(floor, seed);
      const wallet = { col:0, lowOre:0, midOre:0, highOre:0, soulDust:0 }, ingredients = E.emptyIngredients(), souls = { common:0, elite:0 };
      for (const [source,count] of Object.entries(workload)) {
        const enemy = ecosystem.monsters[source === 'NORMAL' ? 0 : source === 'ELITE' ? 4 : source === 'SUB_BOSS' ? 6 : 7];
        for (let i = 0; i < count; i++) {
          const drop = Ores.rollMaterialDrops(floor, source, rng), food = E.rollIngredients(source, rng);
          for (const k of ['col','lowOre','midOre','highOre']) wallet[k] += drop[k];
          for (const k of ['meat','herb','rabbit']) ingredients[k] += food[k];
          if (source !== 'SAFE_GATHER' && source !== 'FLOOR_BOSS' && rng.nextFloat() < enemy.soulDropRate) souls[source === 'NORMAL' ? 'common' : 'elite']++;
        }
      }
      let rareAppearances = 0, rareKills = 0;
      for (let i = 0; i < rareCandidates; i++) if (rng.nextFloat() < E.rules.rareRabbitNodeChance) { rareAppearances++; if (rng.nextFloat() < assumedRareKillChance) { rareKills++; ingredients.rabbit++; } }
      const incomeCol = wallet.col;
      const common = structuredClone(Town.generateTownMarketAndRecipes(floor,0,seed).stock[0]), initial = structuredClone(wallet);
      wallet.col -= common.price;
      for (let i = 0; i < 5; i++) Forge.upgrade(common, wallet, rng);
      const soul = structuredClone(ecosystem.souls[0]), fusionAvailable = souls.common >= 16;
      let fusionCol = 0;
      if (fusionAvailable) for (let stage = 0; stage < 4; stage++) fusionCol += 2 ** (3-stage) * E.col(floor,E.rules.fusionColMultipliers[stage]);
      const usableDust = (souls.common - (fusionAvailable ? 16 : 0)) * E.rules.salvageDust.COMMON_SOUL + souls.elite * E.rules.salvageDust.ELITE_SOUL;
      const intelCol = E.rules.intel.reduce((sum,i)=>sum+E.intel(floor,i.id).col,0), potionCol = 30 * E.col(floor,E.rules.potions.hp), recoveryCol = E.recovery(floor,3);
      const bossDust = E.rules.bossDust.reduce((a,b)=>a+b,0), bossColReserve = 4 * E.col(floor,E.rules.bossColMultiplier);
      wallet.col -= fusionCol + intelCol + potionCol + recoveryCol + bossColReserve;
      if (wallet.col < 0 || wallet.lowOre < 0 || ingredients.meat < 20 || ingredients.herb < 10) throw new Error(`Supply model cannot fund baseline floor ${floor} seed ${seed}`);
      const normalDustExpectation = ecosystem.monsters[0].soulDropRate * E.rules.salvageDust.COMMON_SOUL;
      rows.push({floor,seed,baseCol:S.getBaseCol(floor),incomeCol,initialOres:{lowOre:initial.lowOre,midOre:initial.midOre,highOre:initial.highOre},commonWeaponAndPlus5Col:incomeCol-wallet.col-fusionCol-intelCol-potionCol-recoveryCol-bossColReserve,fusionAvailable,ordinarySoulCounts:souls,fusionCol,intelCol,potionCol,recoveryCol,bossColReserve,remainingCol:wallet.col,ingredients,midMealsSupported:Math.min(Math.floor(ingredients.meat/E.rules.meals.MID.cost.meat),Math.floor(ingredients.herb/E.rules.meals.MID.cost.herb)),rareAppearances,rareKills,premiumMealsSupported:ingredients.rabbit,usableDust,bossRank5Dust:bossDust,additionalNormalVictoriesExpectedForDust:Math.ceil(Math.max(0,bossDust-usableDust)/normalDustExpectation)});
    }
  } catch (error) { errors.push({floor,error:String(error)}); }
}
const report = { schemaVersion:'1.0.0', economyRulesetVersion:E.version, scalingRulesetVersion:S.version, masterDataDigest:MASTER_PROVENANCE.masterDataDigest, model:'VICTORIES_AND_RARE_KILL_CHANCE_AS_INPUT_NOT_COMPLETE_GAMEPLAY', seeds, workloadPerFloorPerOwner:workload, rareCandidatesPerFloor:rareCandidates, assumedRareKillChance, assumptions:['Repeatable requested victories are supplied; no travel or defeat time is inferred','One owner only; no pooling of ally resources, no map, quest, weapon sales or passive loot bonuses in income','One common +5 weapon, up to one same-monster rank-five fusion if sixteen souls are owned, all three intel products, thirty potions, three-item recovery and four boss Col fees per floor','Boss Col is reserved, not spent until dust is available; salvage dust excludes the sixteen fusion souls; boss souls are protected','Rare candidates and their assumed kills are separate from supplied normal victories; rare Col, XP, regular souls and ores are conservatively excluded','No cross-floor savings or ore carryover is needed by this per-floor budget'], suppliedVictoryProfiles:rows.length, mcpTerminationBattles, rareRuleDBattles:rareBattles.reduce((n,r)=>n+r.trials,0), restoredRareReplays:replays, bossWinBandsApplicableToRare:false, rareCombatProfile:'EXPECTED_PARTY_NO_SOULS_NO_MEAL', midMealsMinimum:rows.length ? Math.min(...rows.map(r=>r.midMealsSupported)) : 0, remainingColMinimum:rows.length ? Math.min(...rows.map(r=>r.remainingCol)) : 0, ordinaryRankFiveAvailableProfiles:rows.filter(r=>r.fusionAvailable).length, extraNormalVictoriesForBossDustRange:rows.length ? [Math.min(...rows.map(r=>r.additionalNormalVictoriesExpectedForDust)),Math.max(...rows.map(r=>r.additionalNormalVictoriesExpectedForDust))] : [], errors, passed:errors.length===0&&rows.length===200&&replays===100, rows, rareBattles };
await writeFile('docs/verification/spec05-economy-audit.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({profiles:rows.length,rareRuleDBattles:report.rareRuleDBattles,mcpTerminationBattles,replays,midMealsMinimum:report.midMealsMinimum,remainingColMinimum:report.remainingColMinimum,extraNormalVictoriesForBossDustRange:report.extraNormalVictoriesForBossDustRange,errors,passed:report.passed}));
if(!report.passed)process.exitCode=1;
