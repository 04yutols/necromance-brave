import { CardinalWorldRules as Rules, CPU_POLICIES, type WorldMode } from './CardinalWorldRules.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
import { SyllableNameGenerator } from '../naming/SyllableNameGenerator.js';
import { CardinalTownEconomyGenerator } from '../economy/CardinalTownEconomyGenerator.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';

export class CardinalAdventurerGenerator {
  public static generate(seed: number, cpuParties: number = Rules.rules.world.cpuParties, mode: WorldMode = 'STANDARD') {
    Rules.assertSeed(seed); Rules.assertPopulation(cpuParties); Rules.assertMode(mode);
    const names: string[] = [];
    const parties = Array.from({ length: cpuParties + 1 }, (_, slot) => {
      const id = `P${String(slot).padStart(4, '0')}`;
      const rng = new SeededPRNG(Rules.seedFor(seed, 'ROSTER', slot));
      const members = (['PLAYER', 'DPS', 'TANK', 'HEAL'] as const).map(role => {
        const name = SyllableNameGenerator.generateCharacterName(rng, role === 'PLAYER' ? undefined : role, names);
        names.push(name);
        return { id: `${id}/${role === 'PLAYER' ? 'LEADER' : role}`, role, name };
      });
      const stock = CardinalTownEconomyGenerator.generateTownMarketAndRecipes(1, 0, Rules.seedFor(seed, 'INITIAL_EQUIPMENT', slot)).stock.filter(w => w.rarity === 'COMMON');
      const weapon = stock[rng.nextInt(0, stock.length - 1)];
      return { id, controller: slot === 0 ? 'HUMAN' as const : 'CPU' as const, mode: slot === 0 ? mode : 'STANDARD' as WorldMode, policyId: CPU_POLICIES[Math.max(0, slot - 1) % CPU_POLICIES.length], members, initialWeaponType: weapon.weaponType, initialDecisionOffset: new SeededPRNG(Rules.seedFor(seed, 'CPU_INITIAL_SCHEDULE', slot)).nextInt(0, 7) };
    });
    return { version: Rules.version, rulesDigest: Rules.digest, seed, parties, digest: sha256(canonicalJson(parties)) };
  }
}
