import {CardinalCampaignBossRules} from '../ecosystem/CardinalCampaignBossRules.js';
import {CardinalWorldRules} from '../world/CardinalWorldRules.js';
import {CardinalFloorQuestGenerator} from '../quests/CardinalFloorQuestGenerator.js';
import { CardinalReachableCombatRules } from '../ecosystem/CardinalReachableCombatRules.js';
import { CardinalSkillMasteryRules } from '../skills/CardinalSkillMasteryRules.js';
import { CardinalEncounterRules } from '../dungeon/CardinalEncounterRules.js';
import { CardinalDungeonDAGGenerator } from '../dungeon/CardinalDungeonDAGGenerator.js';
import { CardinalQuestAndTrialGenerator } from '../quests/CardinalQuestAndTrialGenerator.js';
import { CardinalSwordSkillRules } from '../skills/CardinalSwordSkillRules.js';
import { CardinalEquipmentRules } from '../economy/CardinalEquipmentRules.js';
import { CardinalTelemetryRules } from '../skills/CardinalTelemetryRules.js';
import { CardinalAuthorityRules } from '../skills/CardinalAuthorityRules.js';
import { CardinalBossRules } from '../ecosystem/CardinalBossRules.js';
import { CardinalEconomyRules } from '../economy/CardinalEconomyRules.js';
import { CardinalTrapRules } from '../dungeon/CardinalTrapRules.js';
import { CardinalProgressionRules } from '../scaling/CardinalProgressionRules.js';
import { config, tier1 } from './masters.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
import { CardinalUniqueGenerator } from '../weapons/CardinalUniqueGenerator.js';
import { CardinalSoulRules } from '../ecosystem/CardinalSoulRules.js';

export interface MasterDataDrift { floor: number; field: string; originalMaster: unknown; scaler: unknown }

/** Numeric fields in authored masters are materialized views of the scaling rules. */
export function validateCardinalMasters(master = tier1) {
  CardinalFloorQuestGenerator.validate();CardinalCampaignBossRules.validate();CardinalWorldRules.validate();
  const drift: MasterDataDrift[] = [];
  let checkedFields = 0;
  const compare = (floor: number, field: string, actual: unknown, expected: unknown) => {
    checkedFields++;
    if (actual !== expected) drift.push({ floor, field, originalMaster: actual, scaler: expected });
  };
  compare(0, 'schemaVersion', master.schemaVersion, '1.1.0');
  compare(0, 'scalingRulesetVersion', master.scalingRulesetVersion, CardinalFloorScaler.version);
  compare(0, 'floors.length', master.floors.length, 10);
  compare(0, 'baseEnemyHpFormula', config.monsterAndSoulGenerator.baseEnemyHpFormula, CardinalFloorScaler.formulas.enemyHp);
  compare(0, 'baseEnemyAtkFormula', config.monsterAndSoulGenerator.baseEnemyAtkFormula, CardinalFloorScaler.formulas.enemyAtk);
  for (const rank of ['NORMAL', 'ELITE', 'SUB_BOSS'] as const) compare(0, `rankMultipliers.${rank}.atkMult`, config.monsterAndSoulGenerator.rankMultipliers[rank].atkMult, CardinalFloorScaler.enemyAtkMultipliers[rank]);
  const seen = new Set<number>();
  for (const row of master.floors) {
    if (!Number.isInteger(row.floor) || row.floor < 1 || row.floor > 10 || seen.has(row.floor)) {
      drift.push({ floor: row.floor, field: 'floor', originalMaster: row.floor, scaler: 'unique integer 1..10' }); continue;
    }
    seen.add(row.floor);
    const scale = CardinalFloorScaler.computeFloorSnapshot(row.floor);
    for (const [field, value] of Object.entries({ initialLevelCap: scale.levelCapInitial, maxLevelCap: scale.levelCapMax, proficiencyCap: scale.proficiencyCap, baseCol: scale.baseCol, mapFullSellRewardCol: scale.totalMapRewardCol, enemyBaseAtk: scale.enemyBaseAtk, weaponBaseAtk: scale.weaponBaseAtk })) compare(row.floor, field, row[field as keyof typeof row], value);
    compare(row.floor, 'subBoss.hp', row.subBoss.hp, scale.subBossHp);
    compare(row.floor, 'floorBoss.hp', row.floorBoss.hp, scale.floorBossHp);
    try {
      if (!row.floorBoss.attackScale) throw new Error('Missing authored attack scale');
      compare(row.floor, 'floorBoss.atk', row.floorBoss.atk, CardinalFloorScaler.getEnemyAtk(row.floor, 'FLOOR_BOSS', 1, 0, row.floorBoss.attackScale));
    }
    catch { drift.push({ floor: row.floor, field: 'floorBoss.attackScale', originalMaster: row.floorBoss.attackScale, scaler: 'positive integer numerator and denominator' }); }
    const weapon = CardinalUniqueGenerator.getFloorUniqueManifest(row.floor);
    for (const [field, value] of Object.entries({ id: weapon.uniqueItemId, weaponType: weapon.weaponType, physicalAttr: weapon.physicalAttribute, weightWT: weapon.weightWT, sockets: weapon.socketCount, maxPlusLevel: weapon.maxPlusLevel, baseAtk: weapon.baseAtk, maxAtk: weapon.maxPlus10Atk })) compare(row.floor, `uniqueWeapon.${field}`, row.uniqueWeapon[field as keyof typeof row.uniqueWeapon], value);
  }
  for (let floor = 1; floor <= 10; floor++) if (!seen.has(floor)) drift.push({ floor, field: 'floor', originalMaster: undefined, scaler: 'required floor' });
  try { CardinalProgressionRules.validate(); } catch (error) { drift.push({ floor: 0, field: 'progressionRules', originalMaster: String(error), scaler: 'valid progression configuration' }); }
  try { CardinalTrapRules.validate(); } catch (error) { drift.push({ floor: 0, field: 'trapRules', originalMaster: String(error), scaler: 'valid trap configuration' }); }
  try { CardinalEconomyRules.validate(); } catch (error) { drift.push({ floor: 0, field: 'economyRules', originalMaster: String(error), scaler: 'valid economy configuration' }); }
  try { CardinalBossRules.validate();CardinalReachableCombatRules.validate(); } catch (error) { drift.push({ floor: 0, field: 'bossRules', originalMaster: String(error), scaler: 'valid boss opcodes' }); }
  try { CardinalAuthorityRules.validate(); } catch (error) { drift.push({ floor: 0, field: 'authorityRules', originalMaster: String(error), scaler: 'valid authority rules' }); }
  try { CardinalTelemetryRules.validate(); } catch (error) { drift.push({ floor: 0, field: 'telemetryRules', originalMaster: String(error), scaler: 'valid telemetry rules' }); }
  try { CardinalEquipmentRules.validate(); } catch(error) { drift.push({floor:0,field:'equipmentRules',originalMaster:String(error),scaler:'valid equipment rules'}); }
  try { CardinalSwordSkillRules.validate();CardinalSkillMasteryRules.validate(); } catch(error) { drift.push({floor:0,field:'swordSkills',originalMaster:String(error),scaler:'complete skill execution'}); }
  try { CardinalQuestAndTrialGenerator.validate(); } catch(error) { drift.push({floor:0,field:'milestones',originalMaster:String(error),scaler:'complete milestone conditions and rewards'}); }
  try { CardinalDungeonDAGGenerator.validate(); } catch(error) { drift.push({floor:0,field:'dungeonReachability',originalMaster:String(error),scaler:'reachable milestone locations'}); }
  try { CardinalEncounterRules.validate(); } catch(error) { drift.push({floor:0,field:'encounters',originalMaster:String(error),scaler:'valid special encounter configuration'}); }
  const soulRules = CardinalSoulRules.validate(master);
  for (const error of soulRules.errors) drift.push({ floor: 0, field: 'soulRules', originalMaster: error, scaler: 'valid complete soul rules' });
  return { passed: drift.length === 0, economyRulesetVersion: CardinalEconomyRules.version, scalingRulesetVersion: CardinalFloorScaler.version, trapRulesetVersion: CardinalTrapRules.version, soulRulesetVersion: CardinalSoulRules.version, progressionRulesetVersion: CardinalProgressionRules.version, soulRules, checkedFloors: seen.size, checkedFields, drift };
}
