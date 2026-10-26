import { writeFile } from 'node:fs/promises';
import { requireMasterIntegrity } from './lib/require-master-integrity.mjs';
import { CardinalProgressionRules as R, CardinalFloorScaler as S, CardinalMonsterAndSoulGenerator as G, CardinalTownEconomyGenerator as Town, SeededPRNG, MASTER_PROVENANCE, CardinalTrapRules, skills } from '../packages/cardinal-engine/dist/index.js';
import { createGameSave, GameRuntime, ExperienceProgressionManager as XP, WeaponProficiencyManager as Prof, CardinalOreDropResolver as Drops, BlacksmithAndSoulLabEngine as Forge } from '../packages/core-runtime/dist/index.js';
requireMasterIntegrity();
const save = createGameSave(305), game = new GameRuntime(save), rng = new SeededPRNG(2026), rows = [];
let victories = 0, gate;
const pay = enemy => {
  save.run.combatSerial = (save.run.combatSerial ?? 0) + 1;
  XP.settleVictory(save, enemy); victories++;
  const loot = Drops.rollMaterialDrops(enemy.floor, enemy.rank, rng);
  for (const key of ['col', 'lowOre', 'midOre', 'highOre']) save.inventory.playerWallet[key] += loot[key];
};
for (let floor = 1; floor <= 100; floor++) {
  save.profile.currentActiveFloor = floor;
  const tier = S.getTier(floor);
  Forge.convertTier(save.inventory.playerWallet, save.inventory.oreTier, tier); save.inventory.oreTier = tier;
  const enemies = G.generateFloorEcosystem(floor, 42).monsters;
  const before = victories;
  while (save.inventory.player.level < R.levelCap(floor, false)) pay(enemies[0]);
  game.state.counters[`KILL_${enemies[6].id}`]=1;game.progression.clearMilestone(1); pay(enemies[6]);
  while (save.inventory.player.level < R.levelCap(floor, true)) pay(enemies[0]);
  pay(enemies[7]);
  save.inventory.playerWallet.col += save.run.collectedCol; save.run.collectedCol = 0;for(const key of['lowOre','midOre','highOre']){save.inventory.playerWallet[key]+=save.run.collectedOres[key];save.run.collectedOres[key]=0;}
  const stock = Town.generateTownMarketAndRecipes(floor, 0, 42).stock;
  const purchases = floor === 76 ? ['SWORD_1H', 'RAPIER', 'DAGGER'].map(type => stock.find(w => w.rarity === 'COMMON' && w.weaponType === type)) : [stock.find(w => w.rarity === 'COMMON')];
  for (const weapon of purchases) { game.purchase(weapon); }
  game.equip(save.inventory.playerWeaponArsenal[save.inventory.playerWeaponArsenal.length - 1].id);
  while (save.profile.unallocatedStatPoints > 0) game.allocateStat(['STR', 'VIT', 'AGI'][(save.profile.unallocatedStatPoints - 1) % 3]);
  if (floor === 76) {
    const training = [];
    for (const [type, target] of [['SWORD_1H', 800], ['RAPIER', 600], ['DAGGER', 400]]) {
      let value = 0, actions = 0, sp = 100;
      const skill = skills.weaponArchetypes.find(w => w.weaponType === type).skills.find(s => s.tier === 1);
      while (value < target) {
        const normal = sp < skill.spCost;
        value = Prof.gain(floor, type, value, normal ? 'NORMAL_ATTACK' : 'SWORD_SKILL_TIER1').proficiency;
        sp = normal ? Math.min(100, sp + 15) : sp - skill.spCost; actions++;
        if (actions > 10000) throw new Error('Training did not reach target');
      }
      save.profile.proficiencyMap[type] = value; training.push({ weapon: type, target, proficiency: value, actions });
    }
    gate = { floor, level: save.inventory.player.level, baseStats: { ...save.profile.playerBaseStats }, freePointsGrantedSinceLevel1: (save.profile.playerLevel - 1) * R.rules.playerPointsPerLevel, training, numericalGateReached: training.every(t => t.proficiency >= t.target) && save.profile.playerLevel >= 750 && Object.values(save.profile.playerBaseStats).sort((a,b)=>b-a)[0] >= 850 && Object.values(save.profile.playerBaseStats).sort((a,b)=>b-a)[1] >= 700 };
  }
  rows.push({ floor, level: save.inventory.player.level, xp: save.inventory.player.experience, victories: victories - before, walletCol: save.inventory.playerWallet.col });
}
if (!gate?.numericalGateReached || rows.some(r => r.level !== r.floor * 10 || r.walletCol < 0)) throw new Error('Progression reachability failed');
const report = { schemaVersion: '1.0.0', trapRulesetVersion: CardinalTrapRules.version, progressionRulesetVersion: R.version, scalingRulesetVersion: S.version, masterDataDigest: MASTER_PROVENANCE.masterDataDigest, model: 'VICTORIES_AS_INPUT_NOT_FULL_GAMEPLAY', assumptions: ['All requested victories are supplied to the runtime XP settlement', 'One repeatable normal enemy, one sub-boss and one floor boss per floor; M02 reward is included', 'Only earned player Col funds one common weapon per floor and three training weapons at floor 76', 'Training records sustainable SP action budgets via canonical mastery gains; complete CTB training is outside this model'], totalVictories: victories, assumedSecondsPerVictory: R.rules.planningSecondsPerVictory, plannedVictoryHours: victories * R.rules.planningSecondsPerVictory / 3600, excludesFromTime: ['travel', 'defeats', 'menus', 'additional proficiency training'], gate, finalLevel: save.profile.playerLevel, passed: true, rows };
await writeFile('docs/verification/spec03-progression-audit.json', JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({ victories, plannedVictoryHours: report.plannedVictoryHours, numericalGate: gate.numericalGateReached, finalLevel: report.finalLevel, passed: true }));
