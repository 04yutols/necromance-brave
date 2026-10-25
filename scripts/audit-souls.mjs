import { writeFile } from 'node:fs/promises';
import { requireMasterIntegrity } from './lib/require-master-integrity.mjs';
import { CardinalMonsterAndSoulGenerator as G, CardinalTownEconomyGenerator as Town, CardinalFloorScaler as Scale, CardinalSoulRules as Souls, MASTER_PROVENANCE, CardinalTrapRules, CardinalProgressionRules, config } from '../packages/cardinal-engine/dist/index.js';
import { CombatSession, SoulEquipmentResolver } from '../packages/core-runtime/dist/index.js';
import { MonteCarloCTBSimulator } from '../packages/cardinal-mcp/dist/index.js';
import { SeededPRNG } from '../packages/cardinal-engine/dist/index.js';

requireMasterIntegrity();
const results = [], errors = [], covered = new Set();
let replays = 0;
for (let floor = 1; floor <= 100; floor++) {
  let wins = 0;
  const boss = G.generateFloorEcosystem(floor, 42).monsters[7];
  for (let trial = 0; trial < 10; trial++) {
    try {
      const code = config.monsterAndSoulGenerator.speciesSkeletons[(floor + trial - 1) % 14].code;
      covered.add(code);
      const selected = { fieldMobs: [code, code], subDungeonMob: code, labyrinthMob: code, eliteA: code, eliteB: code, subBoss: code, floorBoss: code };
      const ecosystem = G.generateFloorEcosystem(floor, 42, selected);
      const souls = [0, 4, 7].map(slot => ({ ...structuredClone(ecosystem.souls[slot]), rank: trial % 5 + 1 }));
      const stock = Town.generateTownMarketAndRecipes(floor, 0, 42).stock;
      const party = MonteCarloCTBSimulator.expectedParty(floor);
      for (const actor of party) {
        const weapon = structuredClone(stock.find(w => w.weaponType === actor.weaponType && w.rarity === 'COMMON'));
        weapon.sockets = souls.map(s => s.id);
        SoulEquipmentResolver.apply(actor, weapon, souls);
        actor.hp = actor.maxHp; actor.sp = actor.maxSp;
      }
      const session = new CombatSession(party, boss, trial % 2 ? 2 : 0, new SeededPRNG(SeededPRNG.computeDeterministicSeed(2026, floor, trial)));
      let replay;
      if (trial === 0) {
        for (let i = 0; i < 3 && !session.finished; i++) session.step();
        replay = CombatSession.restore(structuredClone(session.snapshot()));
      }
      const result = session.run(); wins += Number(result.won);
      if (replay) {
        const resumed = replay.run();
        if (JSON.stringify(result) !== JSON.stringify(resumed) || JSON.stringify(session.party) !== JSON.stringify(replay.party)) throw new Error('Soul combat snapshot diverged');
        replays++;
      }
      for (const actor of party) if (![actor.atk, actor.def, actor.hp, actor.sp, actor.maxHp, actor.maxSp, ...Object.values(actor.stats)].every(Number.isFinite) || actor.hp < 0 || actor.hp > actor.maxHp || actor.sp < 0 || actor.sp > actor.maxSp) throw new Error('Invalid soul-derived actor state');
    } catch (error) { errors.push({ floor, trial, error: String(error) }); }
  }
  results.push({ floor, trials: 10, wins });
}
const report = { trapRulesetVersion: CardinalTrapRules.version, progressionRulesetVersion: CardinalProgressionRules.version, soulRulesetVersion: Souls.version, scalingRulesetVersion: Scale.version, masterDataDigest: MASTER_PROVENANCE.masterDataDigest, equipmentProfile: 'THREE_SOULS_RANK_1_TO_5_COMMON_WEAPONS', trials: 1000, restoredReplays: replays, skeletons: [...covered].sort(), fixedBossSouls: 10, soulRulesIntegrity: Souls.validate(), errors, passed: errors.length === 0 && replays === 100 && covered.size === 14, results };
await writeFile('docs/verification/spec02-soul-audit.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ trials: report.trials, restoredReplays: replays, skeletons: covered.size, errors: errors.length, passed: report.passed }));
if (!report.passed) process.exitCode = 1;
