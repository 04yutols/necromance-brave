import { config } from '../data/masters.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { CardinalProgressionRules } from '../scaling/CardinalProgressionRules.js';
import type { GrowthStats } from '../scaling/CardinalProgressionRules.js';
import { NecromanceContractError } from './NecromanceTypes.js';
import type { NecromanceAbility, NecromanceGrowth, NecromanceStats, NecromanceCore, NecromanceFormState } from './NecromanceTypes.js';

export const NECROMANCE_FOUNDATION_VERSION = '1.0.0';
// Foundation calculations only. These coefficients require live balance review in NB2.
const tuning = {
  party: { owned: 12, deployed: 3, pendingDirectives: 1 },
  heroGains: { STR: 2, VIT: 2, AGI: 2, DEX: 1 },
  maxSp: 100, hpFlat: 250, hpPerLevel: 35, hpPerVit: 18,
  attackNumerator: 5, attackDenominator: 2, defenseNumerator: 9, defenseDenominator: 5,
  linkPerLevelBps: { maxHp: 3, maxSp: 0, atk: 3, def: 3, agi: 0, dex: 0 },
  linkCapBps: { maxHp: 3000, maxSp: 0, atk: 3000, def: 3000, agi: 0, dex: 0 },
  form: { opportunities: 3, recoveryNormalActions: 2, activationSp: 20 },
} as const;
const species = [
  { id: 'NRS_WOLF', skeleton: 'SKEL_WOLF', gains: { STR: 3, VIT: 1, AGI: 2, DEX: 1 }, abilityId: 'NRA_PURSUIT' },
  { id: 'NRS_SHELL', skeleton: 'SKEL_INSECT', gains: { STR: 2, VIT: 3, AGI: 1, DEX: 1 }, abilityId: 'NRA_CARAPACE' },
  { id: 'NRS_WISP', skeleton: 'SKEL_WRAITH', gains: { STR: 1, VIT: 2, AGI: 1, DEX: 3 }, abilityId: 'NRA_DISRUPT' },
  { id: 'NRS_SLIME', skeleton: 'SKEL_SLIME', gains: { STR: 1, VIT: 4, AGI: 1, DEX: 1 }, abilityId: 'NRA_ADHERE' },
  { id: 'NRS_SKELETON', skeleton: 'SKEL_SKELETON', gains: { STR: 3, VIT: 2, AGI: 1, DEX: 1 }, abilityId: 'NRA_BONE_STRIKE' },
  { id: 'NRS_ARMOR', skeleton: 'SKEL_ARMOR', gains: { STR: 2, VIT: 4, AGI: 0, DEX: 1 }, abilityId: 'NRA_AEGIS' },
] as const;
const action = (id: string, source: NecromanceAbility['source'], effect: NecromanceAbility['effect'], spCost: number, nextWait: number, potencyBps: number,
  target: NecromanceAbility['target'] = 'ENEMY', requiredCore: NecromanceCore | null = null): NecromanceAbility => ({
  id, source, user: source === 'UNDEAD' ? 'UNDEAD' : 'PROTAGONIST', target, effect, spCost, nextWait, potencyBps,
  duration: effect === 'DAMAGE' || effect === 'INTERRUPT' ? { unit: 'ACTION_RESOLUTION' } : { unit: 'ACTOR_OPPORTUNITY', owner: 'USER', opportunities: 1, expiresAt: 'FUTURE_OPPORTUNITY_START' },
  requiredCore, requiredForm: source === 'DEMON_FORM' ? 'ACTIVE' : 'ANY',
  preparationSource: source === 'HERO' ? 'HERO' : source === 'UNDEAD' || source === 'NECROMANCY' ? 'NECROMANCY' : null,
});
const abilities: NecromanceAbility[] = [
  action('NRA_WEAPON_APPLICATION', 'WEAPON', 'DAMAGE', 10, 16, 12000),
  action('NRA_HERO_ATTACK', 'HERO', 'DAMAGE', 0, 12, 10000),
  action('NRA_HERO_DEFEND', 'HERO', 'GUARD', 0, 12, 5000, 'SELF'),
  action('NRA_HERO_BREAK', 'HERO', 'DAMAGE', 15, 18, 15000),
  action('NRA_HERO_GUARD', 'HERO', 'GUARD', 10, 14, 5000, 'ALLY'),
  action('NRA_UNDEAD_ATTACK', 'UNDEAD', 'DAMAGE', 0, 14, 10000),
  action('NRA_UNDEAD_GUARD', 'UNDEAD', 'GUARD', 0, 14, 5000, 'SELF'),
  action('NRA_PURSUIT', 'UNDEAD', 'DAMAGE', 12, 16, 12500),
  action('NRA_CARAPACE', 'UNDEAD', 'GUARD', 12, 18, 6500, 'ALLY'),
  action('NRA_DISRUPT', 'UNDEAD', 'INTERRUPT', 12, 18, 10000),
  action('NRA_ADHERE', 'UNDEAD', 'BIND', 14, 18, 10000),
  action('NRA_BONE_STRIKE', 'UNDEAD', 'DAMAGE', 14, 18, 14000),
  action('NRA_AEGIS', 'UNDEAD', 'GUARD', 16, 20, 8000, 'ALLY'),
  action('NRA_BIND', 'NECROMANCY', 'BIND', 12, 16, 10000),
  action('NRA_DOMINION', 'NECROMANCY', 'SUPPORT', 12, 16, 12000, 'DEPLOYED_UNDEAD', 'DOMINION'),
  action('NRA_BINDING', 'NECROMANCY', 'BIND', 15, 18, 12500, 'ENEMY', 'BINDING'),
  action('NRA_WARD', 'NECROMANCY', 'GUARD', 12, 16, 6500, 'ALLY', 'WARD'),
  action('NRA_RESONANCE', 'RESONANCE', 'DAMAGE', 20, 20, 17500),
  action('NRA_DEMON_STRIKE', 'DEMON_FORM', 'DAMAGE', 20, 18, 18000),
  action('NRA_DEMON_GUARD', 'DEMON_FORM', 'GUARD', 20, 18, 8000, 'ALLY'),
  action('NRA_DEMON_SUPPORT', 'DEMON_FORM', 'SUPPORT', 20, 18, 14000, 'DEPLOYED_UNDEAD'),
];
const heroSkillsLv10To13 = [
  action('NRA_COUNTER_ORDER', 'NECROMANCY', 'INTERRUPT', 14, 16, 11000),
  action('NRA_TRIUMPH_ORDER', 'NECROMANCY', 'SUPPORT', 16, 18, 15000, 'DEPLOYED_UNDEAD'),
];

const depthTwoSpecies = [
  { ...species[5], id: 'NRS_WELL_LORD' },
  { ...species[2], id: 'NRS_INN_MASTER' },
  { ...species[4], id: 'NRS_GRAVEDIGGER' },
  { ...species[5], id: 'NRS_COURT_JUDGE' },
  { ...species[1], id: 'NRS_BOTTOM_JUDGE' },
];
const depthTwoSkills = [
  action('NRA_ECHO_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 17500),
  action('NRA_HAUL_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 17000, 'DEPLOYED_UNDEAD'),
  action('NRA_NAME_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 19500),
  action('NRA_NAME_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 18000, 'DEPLOYED_UNDEAD'),
  action('NRA_GRAVE_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 21500),
  action('NRA_BURIAL_GUARD', 'HERO', 'GUARD', 16, 18, 8500, 'ALLY'),
  action('NRA_VERDICT_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 23500),
  action('NRA_ALL_NAMES_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 20000, 'DEPLOYED_UNDEAD'),
];

const depthThreeSpecies = [
  { ...species[5], id: 'NRS_ARTISAN_GRAVEYARD_LORD' },
  { ...species[2], id: 'NRS_MERCENARY_LODGE_LORD' },
  { ...species[4], id: 'NRS_TRIAL_CORRIDOR_LORD' },
  { ...species[5], id: 'NRS_DEMON_ALTAR_LORD' },
  { ...species[1], id: 'NRS_SUCCESSOR' },
];
const depthThreeSkills = [
  action('NRA_FINISH_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 25500),
  action('NRA_ARTISAN_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 21000, 'DEPLOYED_UNDEAD'),
  action('NRA_CONTRACT_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 27500),
  action('NRA_EMPLOYER_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 22000, 'DEPLOYED_UNDEAD'),
  action('NRA_GRADE_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 29500),
  action('NRA_SUCCESSOR_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 23000, 'DEPLOYED_UNDEAD'),
  action('NRA_DEBT_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 31500),
  action('NRA_ALL_JOBS_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 24000, 'DEPLOYED_UNDEAD'),
];

const depthFourSpecies = [
  { ...species[5], id: 'NRS_ASH_PILGRIM_ROAD_LORD' },
  { ...species[2], id: 'NRS_EMBER_HAMLET_LORD' },
  { ...species[4], id: 'NRS_REVERSE_STYX_LORD' },
  { ...species[5], id: 'NRS_NAMELESS_GRAVE_HILL_LORD' },
  { ...species[1], id: 'NRS_ASH_PILGRIM' },
];
const depthFourSkills = [
  action('NRA_ASH_CLEAR_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 33500),
  action('NRA_PILGRIM_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 25000, 'DEPLOYED_UNDEAD'),
  action('NRA_SHARED_FIRE_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 35500),
  action('NRA_HAMLET_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 26000, 'DEPLOYED_UNDEAD'),
  action('NRA_CURRENT_CUT_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 37500),
  action('NRA_FERRY_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 27000, 'DEPLOYED_UNDEAD'),
  action('NRA_ENGRAVE_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 39500),
  action('NRA_GRAVEKEEPER_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 28000, 'DEPLOYED_UNDEAD'),
];

const depthFiveSpecies = [
  { ...species[5], id: 'NRS_GHOST_CITY_LORD' },
  { ...species[2], id: 'NRS_ROT_FOREST_LORD' },
  { ...species[4], id: 'NRS_OBLIVION_RIDGE_LORD' },
  { ...species[5], id: 'NRS_WAILING_BASIN_LORD' },
  { ...species[1], id: 'NRS_GATEKEEPER' },
];
const depthFiveSkills = [
  action('NRA_SILENCE_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 41500),
  action('NRA_CITY_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 29000, 'DEPLOYED_UNDEAD'),
  action('NRA_ROT_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 43500),
  action('NRA_FOREST_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 30000, 'DEPLOYED_UNDEAD'),
  action('NRA_OBLIVION_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 45500),
  action('NRA_RIDGE_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 31000, 'DEPLOYED_UNDEAD'),
  action('NRA_WAILING_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 47500),
  action('NRA_BASIN_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 32000, 'DEPLOYED_UNDEAD'),
];

const depthSixSpecies = [
  { ...species[5], id: 'NRS_DIRECT_DOMAIN_GATE_LORD' },
  { ...species[2], id: 'NRS_LEDGER_CORRIDOR_LORD' },
  { ...species[4], id: 'NRS_RATION_STOREHOUSE_LORD' },
  { ...species[5], id: 'NRS_ROSTER_GRAVEYARD_LORD' },
  { ...species[1], id: 'NRS_REGISTRAR' },
];
// Depth 6 skills trade SP, wait and potency instead of simply outscaling Depth 5:
// light/fast, heavy, SP-efficient but slow, and a same-spec capstone per family.
const depthSixSkills = [
  action('NRA_INSPECTION_WEDGE', 'NECROMANCY', 'BIND', 12, 14, 30000),
  action('NRA_GATE_ORDER', 'NECROMANCY', 'SUPPORT', 14, 14, 24000, 'DEPLOYED_UNDEAD'),
  action('NRA_LEDGER_WEDGE', 'NECROMANCY', 'BIND', 24, 22, 54000),
  action('NRA_CORRIDOR_ORDER', 'NECROMANCY', 'SUPPORT', 24, 20, 38000, 'DEPLOYED_UNDEAD'),
  action('NRA_RATION_WEDGE', 'NECROMANCY', 'BIND', 16, 24, 44000),
  action('NRA_STOREHOUSE_ORDER', 'NECROMANCY', 'SUPPORT', 16, 24, 30000, 'DEPLOYED_UNDEAD'),
  action('NRA_ROSTER_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 47500),
  action('NRA_GRAVEYARD_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 32000, 'DEPLOYED_UNDEAD'),
];

const depthSevenSpecies = [
  { ...species[5], id: 'NRS_BONE_SEEDBED_LORD' },
  { ...species[2], id: 'NRS_PACK_PLAIN_LORD' },
  { ...species[4], id: 'NRS_DEVOURING_SWAMP_LORD' },
  { ...species[5], id: 'NRS_COCOON_NEST_LORD' },
  { ...species[1], id: 'NRS_OUTSIDE_MOTHER' },
];
// Depth 7 skills follow the same SP/wait/potency trade-off profiles as Depth 6.
const depthSevenSkills = [
  action('NRA_SPROUT_WEDGE', 'NECROMANCY', 'BIND', 12, 14, 30000),
  action('NRA_SEEDBED_ORDER', 'NECROMANCY', 'SUPPORT', 14, 14, 24000, 'DEPLOYED_UNDEAD'),
  action('NRA_PACK_SCATTER_WEDGE', 'NECROMANCY', 'BIND', 24, 22, 54000),
  action('NRA_PACK_ORDER', 'NECROMANCY', 'SUPPORT', 24, 20, 38000, 'DEPLOYED_UNDEAD'),
  action('NRA_JAW_WEDGE', 'NECROMANCY', 'BIND', 16, 24, 44000),
  action('NRA_SWAMP_ORDER', 'NECROMANCY', 'SUPPORT', 16, 24, 30000, 'DEPLOYED_UNDEAD'),
  action('NRA_COCOON_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 47500),
  action('NRA_NEST_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 32000, 'DEPLOYED_UNDEAD'),
];

const depthEightSpecies = [
  { ...species[5], id: 'NRS_LEVY_SQUARE_LORD' },
  { ...species[2], id: 'NRS_DEAD_WORKSHOP_LORD' },
  { ...species[4], id: 'NRS_WORN_MINE_LORD' },
  { ...species[5], id: 'NRS_DISCARD_VALLEY_LORD' },
  { ...species[1], id: 'NRS_REQUISITION_OFFICER' },
];
// Depth 8 skills vary SP, wait and potency within existing wedge/order caps.
const depthEightSkills = [
  action('NRA_LEVY_ROPE_WEDGE', 'NECROMANCY', 'BIND', 10, 18, 29000),
  action('NRA_LEVY_ORDER', 'NECROMANCY', 'SUPPORT', 12, 18, 23000, 'DEPLOYED_UNDEAD'),
  action('NRA_HAMMER_BEAT_WEDGE', 'NECROMANCY', 'BIND', 26, 18, 52000),
  action('NRA_GEAR_ORDER', 'NECROMANCY', 'SUPPORT', 26, 16, 37000, 'DEPLOYED_UNDEAD'),
  action('NRA_PROP_WEDGE', 'NECROMANCY', 'BIND', 17, 16, 36000),
  action('NRA_MINE_CART_ORDER', 'NECROMANCY', 'SUPPORT', 17, 21, 29000, 'DEPLOYED_UNDEAD'),
  action('NRA_SHIFT_END_WEDGE', 'NECROMANCY', 'BIND', 20, 20, 49000),
  action('NRA_VALLEY_ORDER', 'NECROMANCY', 'SUPPORT', 19, 15, 31000, 'DEPLOYED_UNDEAD'),
];

const depthNineSpecies = [
  { ...species[5], id: 'NRS_RETREAT_ROAD_LORD' },
  { ...species[2], id: 'NRS_HERO_STATUE_PLAZA_LORD' },
  { ...species[4], id: 'NRS_REWRITE_LIBRARY_LORD' },
  { ...species[5], id: 'NRS_EMPTY_COFFIN_CHAPEL_LORD' },
  { ...species[1], id: 'NRS_SHADOW_KEEPER' },
];
// Depth 9 skills vary SP, wait and potency within existing wedge/order caps.
const depthNineSkills = [
  action('NRA_SIGNPOST_WEDGE', 'NECROMANCY', 'BIND', 11, 13, 26000),
  action('NRA_RETREAT_ROAD_ORDER', 'NECROMANCY', 'SUPPORT', 13, 13, 22000, 'DEPLOYED_UNDEAD'),
  action('NRA_STATUE_PEDESTAL_WEDGE', 'NECROMANCY', 'BIND', 22, 25, 53000),
  action('NRA_PLAZA_ORDER', 'NECROMANCY', 'SUPPORT', 22, 25, 38000, 'DEPLOYED_UNDEAD'),
  action('NRA_REWRITE_WEDGE', 'NECROMANCY', 'BIND', 15, 19, 39500),
  action('NRA_PAGE_ORDER', 'NECROMANCY', 'SUPPORT', 15, 22, 28000, 'DEPLOYED_UNDEAD'),
  action('NRA_COFFIN_SEAL_WEDGE', 'NECROMANCY', 'BIND', 21, 17, 45000),
  action('NRA_MOURNING_ORDER', 'NECROMANCY', 'SUPPORT', 21, 15, 33000, 'DEPLOYED_UNDEAD'),
];

const depthTenSpecies = [
  { ...species[5], id: 'NRS_DEMON_GENERAL_OUTPOST_LORD' },
  { ...species[4], id: 'NRS_SUPPLY_ROUTE_LORD' },
  { ...species[2], id: 'NRS_BINDING_VAULT_LORD' },
  { ...species[5], id: 'NRS_DOUBLE_BLOCKADE_LORD' },
  { ...species[1], id: 'NRS_BLOCKADE_WARDEN' },
];
// Depth 10 skills vary SP, wait and potency within existing wedge/order caps.
const depthTenSkills = [
  action('NRA_SHIELD_WALL_WEDGE', 'NECROMANCY', 'BIND', 10, 15, 27000),
  action('NRA_OUTPOST_ORDER', 'NECROMANCY', 'SUPPORT', 12, 16, 22000, 'DEPLOYED_UNDEAD'),
  action('NRA_PULLEY_WEDGE', 'NECROMANCY', 'BIND', 25, 19, 53000),
  action('NRA_SUPPLY_ORDER', 'NECROMANCY', 'SUPPORT', 22, 23, 37000, 'DEPLOYED_UNDEAD'),
  action('NRA_BINDING_KNOT_WEDGE', 'NECROMANCY', 'BIND', 17, 18, 41000),
  action('NRA_VAULT_ORDER', 'NECROMANCY', 'SUPPORT', 16, 21, 29000, 'DEPLOYED_UNDEAD'),
  action('NRA_BLOCKADE_STAKE_WEDGE', 'NECROMANCY', 'BIND', 20, 21, 50000),
  action('NRA_BLOCKADE_ORDER', 'NECROMANCY', 'SUPPORT', 21, 16, 34000, 'DEPLOYED_UNDEAD'),
];

const funeralSkills = [
  action('NRA_FUNERAL_ORDER', 'NECROMANCY', 'SUPPORT', 20, 18, 16000, 'DEPLOYED_UNDEAD'),
  action('NRA_EMBER_WEDGE', 'NECROMANCY', 'BIND', 19, 18, 15500),
];

const heroSkillsLv17To20 = [
  action('NRA_FOUNDRY_WEDGE', 'NECROMANCY', 'BIND', 17, 18, 13500),
  action('NRA_FOUNDRY_AEGIS', 'HERO', 'GUARD', 16, 18, 8500, 'ALLY'),
];

export function necromanceFail(code: string, path: string, ruleId: string, message: string): never {
  throw new NecromanceContractError({ code, severity: 'ERROR', path, ruleId, relatedIds: [], message, repairHint: 'Use the foundation contract and canonical catalog; do not coerce legacy data.' });
}
export function necromanceInteger(value: number, min: number, max: number, path: string): void {
  if (!Number.isSafeInteger(value) || value < min || value > max) necromanceFail('INVALID_INTEGER', path, 'GOV-02', `Expected safe integer ${min}..${max}`);
}
const statsKeys = ['maxHp', 'maxSp', 'atk', 'def', 'agi', 'dex'] as const;
const skeletonScale = (value: number, multiplier: number) => {
  const bps = multiplier * 10000;
  necromanceInteger(bps, 1, 100000, 'skeleton.multiplierBps');
  return Math.floor(value * bps / 10000);
};
const derive = (level: number, gains: GrowthStats): NecromanceStats => {
  CardinalProgressionRules.assertLevel(level);
  const attrs = { ...config.progressionRules.initialStats };
  for (const key of ['STR', 'VIT', 'AGI', 'DEX'] as const) attrs[key] += (level - 1) * gains[key];
  return { maxHp: tuning.hpFlat + level * tuning.hpPerLevel + attrs.VIT * tuning.hpPerVit, maxSp: tuning.maxSp,
    atk: Math.floor(attrs.STR * tuning.attackNumerator / tuning.attackDenominator), def: Math.floor(attrs.VIT * tuning.defenseNumerator / tuning.defenseDenominator), agi: attrs.AGI, dex: attrs.DEX };
};

export class NecromanceRules {
  static depthTen() {
    return structuredClone({ species: depthTenSpecies, abilities: depthTenSkills, equipmentBaseBps: 74508 });
  }
  static depthNine() {
    return structuredClone({ species: depthNineSpecies, abilities: depthNineSkills, equipmentBaseBps: 59606 });
  }
  static depthEight() {
    return structuredClone({ species: depthEightSpecies, abilities: depthEightSkills, equipmentBaseBps: 47685 });
  }
  static depthSeven() {
    return structuredClone({ species: depthSevenSpecies, abilities: depthSevenSkills, equipmentBaseBps: 38148 });
  }
  static depthSix() {
    return structuredClone({ species: depthSixSpecies, abilities: depthSixSkills, equipmentBaseBps: 30518 });
  }
  static depthFive() {
    return structuredClone({ species: depthFiveSpecies, abilities: depthFiveSkills, equipmentBaseBps: 24414 });
  }
  static depthFour() {
    return structuredClone({ species: depthFourSpecies, abilities: depthFourSkills, equipmentBaseBps: 19531 });
  }
  static depthThree() {
    return structuredClone({ species: depthThreeSpecies, abilities: depthThreeSkills, equipmentBaseBps: 15625 });
  }
  static depthTwo() {
    return structuredClone({ species: depthTwoSpecies, abilities: depthTwoSkills, equipmentBaseBps: 12500 });
  }
  static readonly version = NECROMANCE_FOUNDATION_VERSION;
  static snapshot(includeHeroSkillsLv10To13 = false, includeHeroSkillsLv17To20 = false, includeFuneral = false) {
    return structuredClone({
      foundationVersion: this.version, tuning, species,
      abilities: [...abilities,
        ...(includeHeroSkillsLv10To13 ? heroSkillsLv10To13 : []),
        ...(includeFuneral ? funeralSkills : []),
        ...(includeHeroSkillsLv17To20 ? heroSkillsLv17To20 : []),
      ],
    });
  }
  static species(id: string) {
    const found = species.find(s => s.id === id) ?? depthTenSpecies.find(s => s.id === id) ?? depthNineSpecies.find(s => s.id === id) ?? depthEightSpecies.find(s => s.id === id) ?? depthSevenSpecies.find(s => s.id === id) ?? depthSixSpecies.find(s => s.id === id) ?? depthFiveSpecies.find(s => s.id === id) ?? depthFourSpecies.find(s => s.id === id) ?? depthThreeSpecies.find(s => s.id === id) ?? depthTwoSpecies.find(s => s.id === id);
    if (!found) necromanceFail('UNKNOWN_SPECIES', 'speciesId', 'HERO-04', 'Species has no explicit ecological eligibility');
    const skeleton = config.monsterAndSoulGenerator.speciesSkeletons.find(s => s.code === found.skeleton)!;
    return { ...structuredClone(found), skeletonDefinition: structuredClone(skeleton) };
  }
  static ability(id: string): NecromanceAbility {
    const found = depthTenSkills.find(a => a.id === id) ?? depthNineSkills.find(a => a.id === id) ?? depthEightSkills.find(a => a.id === id) ?? depthSevenSkills.find(a => a.id === id) ?? depthSixSkills.find(a => a.id === id) ?? depthFiveSkills.find(a => a.id === id) ?? depthFourSkills.find(a => a.id === id) ?? depthThreeSkills.find(a => a.id === id) ?? depthTwoSkills.find(a => a.id === id) ?? abilities.find(a => a.id === id) ?? heroSkillsLv10To13.find(a => a.id === id) ?? funeralSkills.find(a => a.id === id) ?? heroSkillsLv17To20.find(a => a.id === id);
    if (!found) necromanceFail('UNKNOWN_ABILITY', 'abilityId', 'SKILL-03', 'Unknown foundation ability');
    return structuredClone(found);
  }
  static levelCap(highestSafeDepth: number) {
    necromanceInteger(highestSafeDepth, 0, 100, 'highestSafeDepth');
    return CardinalFloorScaler.computeFloorSnapshot(Math.max(1, highestSafeDepth)).levelCapMax;
  }
  static assertGrowth(growth: NecromanceGrowth, path = 'growth') {
    if (!growth || typeof growth !== 'object' || Object.keys(growth).sort().join(',') !== 'level,xp') necromanceFail('INVALID_GROWTH', path, 'GROWTH-03', 'Expected level and xp');
    necromanceInteger(growth.level, 1, 1000, path + '.level');
    necromanceInteger(growth.xp, 0, Math.max(0, CardinalProgressionRules.requiredXp(growth.level) - 1), path + '.xp');
  }
  static grantGrowth(growth: NecromanceGrowth, reward: number, highestSafeDepth: number) {
    this.assertGrowth(growth); necromanceInteger(reward, 0, Number.MAX_SAFE_INTEGER, 'reward');
    const cap = this.levelCap(highestSafeDepth);
    let { level, xp } = growth;
    necromanceInteger(xp + reward, 0, Number.MAX_SAFE_INTEGER, 'growth.xp+reward');
    xp += reward;
    while (level < cap && xp >= CardinalProgressionRules.requiredXp(level)) { xp -= CardinalProgressionRules.requiredXp(level); level++; }
    const discardedXp = level >= cap ? xp : 0;
    if (level >= cap) xp = 0;
    return { growth: { level, xp }, discardedXp, cap };
  }
  static heroStats(heroLevel: number, depth: number) {
    CardinalFloorScaler.assertFloor(depth);
    const stats = derive(heroLevel, tuning.heroGains);
    return { ...stats, atk: stats.atk + CardinalFloorScaler.getWeaponBaseAtk(depth) };
  }
  static undeadStats(speciesId: string, individualLevel: number, necromancyLevel: number) {
    CardinalProgressionRules.assertLevel(necromancyLevel);
    const s = this.species(speciesId), skeleton = s.skeletonDefinition;
    const raw = derive(individualLevel, s.gains);
    const base = { ...raw, maxHp: skeletonScale(raw.maxHp, skeleton.hpMod), atk: skeletonScale(raw.atk, skeleton.atkMod), def: skeletonScale(raw.def, skeleton.defMod), agi: Math.max(1, skeletonScale(raw.agi, skeleton.agiMod)) };
    const linkBps = { ...tuning.linkPerLevelBps } as Record<keyof NecromanceStats, number>;
    const effective = { ...base };
    for (const key of statsKeys) {
      linkBps[key] = Math.min(tuning.linkCapBps[key], (necromancyLevel - 1) * tuning.linkPerLevelBps[key]);
      effective[key] = Math.floor(base[key] * (10000 + linkBps[key]) / 10000);
    }
    return { base, linkBps, effective };
  }
  static calculateAbility(id: string, growth: { hero: NecromanceGrowth; necromancy: NecromanceGrowth }, depth: number, undead?: { speciesId: string; level: number }) {
    this.assertGrowth(growth.hero, 'growth.hero'); this.assertGrowth(growth.necromancy, 'growth.necromancy');
    CardinalFloorScaler.assertFloor(depth);
    const ability = this.ability(id);
    let basis: NecromanceStats, sourceLevel: number;
    if (ability.user === 'UNDEAD') {
      if (!undead) necromanceFail('MISSING_USER', 'ability.user', 'SKILL-03', 'Undead ability requires its own species and growth');
      const species = this.species(undead.speciesId);
      if (!['NRA_UNDEAD_ATTACK', 'NRA_UNDEAD_GUARD', species.abilityId].includes(id)) necromanceFail('INELIGIBLE_ABILITY', 'ability.id', 'SKILL-03', 'Ability does not belong to this species');
      basis = this.undeadStats(undead.speciesId, undead.level, growth.necromancy.level).effective; sourceLevel = undead.level;
    } else if (ability.source === 'NECROMANCY') {
      sourceLevel = growth.necromancy.level; basis = derive(sourceLevel, tuning.heroGains);
    } else {
      sourceLevel = ability.source === 'RESONANCE' ? Math.min(growth.hero.level, growth.necromancy.level) : growth.hero.level;
      basis = this.heroStats(sourceLevel, depth);
    }
    const basisStat = ability.effect === 'GUARD' ? 'def' : ability.effect === 'BIND' || ability.effect === 'SUPPORT' || ability.id === 'NRA_COUNTER_ORDER' ? 'dex' : 'atk';
    return { ...ability, resourceOwner: ability.user, sourceLevel, basisStat, rawPower: Math.floor(basis[basisStat] * ability.potencyBps / 10000) };
  }
  static validateFormState(value: NecromanceFormState) {
    const shape: Record<NecromanceFormState['kind'], string[]> = { UNLEARNED: ['kind'], PREPARING: ['kind', 'periodId', 'heroActionId', 'necromancyActionId'], READY: ['kind', 'periodId', 'heroActionId', 'necromancyActionId'], ACTIVE: ['kind', 'activationResultId', 'remainingOpportunities'], RECOVERING: ['kind', 'remainingNormalActions'] };
    if (!value || !Object.hasOwn(shape, value.kind) || Object.keys(value).sort().join(',') !== [...shape[value.kind]].sort().join(',')) necromanceFail('INVALID_FORM', 'form', 'FORM-01', 'Unknown or inconsistent form state');
    const id = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(v);
    if ((value.kind === 'PREPARING' || value.kind === 'READY') && (!id(value.periodId) || ![value.heroActionId, value.necromancyActionId].every(v => v === null && value.kind === 'PREPARING' || id(v)) || value.heroActionId !== null && value.heroActionId === value.necromancyActionId || value.kind === 'PREPARING' && value.heroActionId !== null && value.necromancyActionId !== null)) necromanceFail('INVALID_PREPARATION', 'form', 'FORM-01', 'Preparation requires different result sources in one period');
    if (value.kind === 'ACTIVE') { if (!id(value.activationResultId)) necromanceFail('INVALID_FORM', 'form.activationResultId', 'FORM-02', 'Activation result required'); necromanceInteger(value.remainingOpportunities, 1, tuning.form.opportunities, 'form.remainingOpportunities'); }
    if (value.kind === 'RECOVERING') necromanceInteger(value.remainingNormalActions, 1, tuning.form.recoveryNormalActions, 'form.remainingNormalActions');
    return structuredClone(value);
  }
  static validate(includeHeroSkillsLv10To13 = false) {
    const { abilities } = this.snapshot(includeHeroSkillsLv10To13);
    for (const s of species) { this.species(s.id); if (this.ability(s.abilityId).user !== 'UNDEAD') throw new Error('Invalid species ability'); }
    if (new Set(abilities.map(a => a.id)).size !== abilities.length) throw new Error('Duplicate foundation ability');
    for (const a of abilities) {
      necromanceInteger(a.spCost, 0, tuning.maxSp, a.id + '.spCost'); necromanceInteger(a.nextWait, 1, 1000, a.id + '.nextWait');
      necromanceInteger(a.potencyBps, 1, 100000, a.id + '.potencyBps');
    }
    return { passed: true, species: species.length, abilities: abilities.length };
  }
}
