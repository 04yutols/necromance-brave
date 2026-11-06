import { NecromanceExecutionRules, executionTuning } from '../execution/NecromanceExecutionRules.js';
import { NecromanceOpeningRules } from '../execution/NecromanceOpeningRules.js';
import { NECROMANCE_NARRATIVE_VERSION } from '../story/NecromanceStoryContract.js';
import { NecromanceRules, necromanceInteger } from '../necromance/NecromanceRules.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { SyllableNameGenerator } from '../naming/SyllableNameGenerator.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';

export const NECROMANCE_SUPPLY_VERSION = 'NB-SUPPLY-1.0.0';
export const NECROMANCE_SUPPLY_SITE = 'D1_SALVAGE_YARD';

const contract = {
  jobId: 'NBJ_B0_SALVAGE', objectiveId: 'NBO_OPTIONAL_SALVAGE', factionRole: '回収・補給隊',
  origin: 'B0', junction: 'D1_ENTRY', yard: NECROMANCE_SUPPLY_SITE, depth: 1,
  durations: { preparation: 1, route: 3, survey: 2, yard: 2, collecting: 2, trade: 1 },
  maxHorizon: 4096, maxCommands: 512, maxBattleActions: 128, ctbPerTick: 12,
  reserveRations: 2, vendorRations: 9, vendorMedicines: 4, medicineHealDivisor: 3, treatmentWait: 18,
  medicineAtHpBps: 3500, retreatAtHpBps: 2800, priceDivisor: 10, salvagePriceDivisor: 5, treasuryUnits: 8,
  initialBudgetUnits: [1, 2, 3, 4], optionalStock: [2, 3, 4], yardAccess: ['PASSABLE', 'PASSABLE', 'PASSABLE', 'BLOCKED'], expeditionRoster: [
    { role: 'ESCORT', levels: [1, 2, 3], weaponDepth: 1, attackWait: 12, carrying: 2 },
    { role: 'CARRIER', levels: [1, 2], weaponDepth: null, attackWait: 16, carrying: 1 },
  ],
  guards: [
    { speciesId: 'NRS_WOLF', rank: 'NORMAL' },
    { speciesId: 'NRS_SHELL', rank: 'NORMAL' },
    { speciesId: 'NRS_SHELL', rank: 'ELITE' },
  ],
} as const;

function domainSeed(seed: number, worldId: string, domain: string) {
  return Number.parseInt(sha256(canonicalJson([NECROMANCE_SUPPLY_VERSION, seed, worldId, domain])).slice(0, 8), 16);
}
const baseCol = () => CardinalFloorScaler.getBaseCol(contract.depth);

export class NecromanceSupplyRules {
  static snapshot() { return structuredClone(contract); }

  static binding() {
    const opening = NecromanceExecutionRules.binding(NECROMANCE_NARRATIVE_VERSION);
    return { version: NECROMANCE_SUPPLY_VERSION, openingVersion: opening.rulesetVersion,
      openingDigest: opening.rulesDigest, foundationDigest: opening.foundationDigest, scalingVersion: opening.scalingVersion,
      digest: sha256(canonicalJson({ contract, executionTuning, opening: opening.rulesDigest })) };
  }

  static generate(seed: number, worldId: string) {
    necromanceInteger(seed, 0, 0xffffffff, 'supply.seed');
    const rng = new SeededPRNG(domainSeed(seed, worldId, 'crew'));
    const names: string[] = [];
    const crew = contract.expeditionRoster.map(member => {
      const name = SyllableNameGenerator.generateCharacterName(rng, undefined, names);
      names.push(name);
      const level = rng.pick(member.levels);
      const stats = NecromanceRules.heroStats(level, member.weaponDepth ?? contract.depth);
      if (member.weaponDepth === null) stats.atk -= CardinalFloorScaler.getWeaponBaseAtk(contract.depth);
      return { ...member, level, name, stats };
    });
    const field = new SeededPRNG(domainSeed(seed, worldId, 'field'));
    const { speciesId, rank } = field.pick(contract.guards);
    return {
      crew, wallet: this.provisionPrice() * rng.pick(contract.initialBudgetUnits),
      treasury: this.salvagePrice() * contract.treasuryUnits,
      optionalStock: field.pick(contract.optionalStock), yardAccess: field.pick(contract.yardAccess),
      encounter: NecromanceExecutionRules.encounter(contract.depth, speciesId, rank),
      combatSeed: domainSeed(seed, worldId, 'combat'),
      origin: NecromanceOpeningRules.site(contract.origin).id, junction: NecromanceOpeningRules.site(contract.junction).id,
    };
  }

  static provisionPrice() { return Math.floor(baseCol() / contract.priceDivisor); }
  static salvagePrice() { return Math.floor(baseCol() / contract.salvagePriceDivisor); }

  static ctbElapsed(from: number, through: number, carry: number) {
    necromanceInteger(from, 0, contract.maxHorizon * contract.ctbPerTick, 'supply.ctb.from');
    necromanceInteger(through, from, contract.maxHorizon * contract.ctbPerTick, 'supply.ctb.through');
    necromanceInteger(carry, 0, contract.ctbPerTick - 1, 'supply.ctb.carry');
    const elapsed = through - from + carry;
    return { ticks: Math.floor(elapsed / contract.ctbPerTick), carry: elapsed % contract.ctbPerTick };
  }
}
