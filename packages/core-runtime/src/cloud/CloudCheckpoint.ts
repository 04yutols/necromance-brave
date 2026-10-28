import {PartyQuestManager} from '../dungeon/PartyQuestManager.js';
import {NarrativeRuntime} from '../narrative/NarrativeRuntime.js';
import {CampaignQuestManager} from '../dungeon/CampaignQuestManager.js';
import { SkillMasteryManager } from '../combat/SkillMasteryManager.js';
import {config, CardinalFloorScaler, MASTER_PROVENANCE, CardinalSoulRules, CardinalEquipmentRules, WEAPON_ROTATION_TABLE, SPOTS, SyllableNameGenerator, type WeaponItem, type ShieldItem, type SoulItem } from '@necromance/cardinal-engine';
import { createActor, STANCES, type CombatActor, type Role } from '../combat/types.js';
import { AuthorityEquipmentResolver } from '../combat/AuthorityEquipmentResolver.js';
import { SoulEquipmentResolver } from '../combat/SoulEquipmentResolver.js';
import type { GameSave } from '../store/GameSaveStore.js';

export type CheckpointKind = 'ON_TOWN_ENTER' | 'ON_FLOOR_BOSS_VICTORY';
export interface CloudCheckpoint {
  schemaVersion: 1;
  saveVersion: 2;
  masterDataDigest:string;
  profile: GameSave['profile'];
  inventory: GameSave['inventory'];
  floors: GameSave['floors'];
  journal: string[];
  combatSerialHighWater: number;
}
export function assertJsonData(value: unknown, depth = 0, budget = { nodes: 0 },limits={maxNodes:400000,maxDepth:40,maxStringLength:100000}): void {
  if (++budget.nodes > limits.maxNodes || depth > limits.maxDepth) throw new Error('Cloud data limit exceeded');
  if (value === null || typeof value === 'boolean') return;
  if (typeof value === 'number' && Number.isFinite(value)) return;
  if (typeof value === 'string' && value.length <= limits.maxStringLength) return;
  if (Array.isArray(value)) { for (const item of value) assertJsonData(item,depth+1,budget,limits); return; }
  if (typeof value !== 'object' || !value || Object.getPrototypeOf(value) !== Object.prototype) throw new Error('Invalid cloud JSON');
  for (const [key,item] of Object.entries(value)) {
    if (['__proto__','constructor','prototype'].includes(key)) throw new Error('Unsafe cloud key');
    assertJsonData(item,depth+1,budget,limits);
  }
}
function integer(value: unknown, min=0, max=Number.MAX_SAFE_INTEGER): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number)<min || (value as number)>max) throw new Error('Invalid cloud integer');
}
function text(value:unknown,max=256):asserts value is string {if(typeof value!=='string'||!value||value.length>max)throw new Error('Invalid cloud text');}
function weapon(value:WeaponItem|ShieldItem){
  if(!value)throw new Error('Missing cloud weapon');text(value.id,128);text(value.name);integer(value.floor,1,100);integer(value.price);integer(value.plusLevel,0,30);
  if(!Number.isFinite(value.weightWT)||value.weightWT<0||value.weightWT>1000)throw new Error('Invalid cloud weight');
  if(value.weaponType==='SHIELD'){integer(value.def,1);if(!['COMMON','MAGIC','RARE'].includes(value.rarity))throw new Error('Invalid shield rarity');return;}
  if(!WEAPON_ROTATION_TABLE.some(w=>w.code===value.weaponType)||!['COMMON','MAGIC','RARE','EPIC','FLOOR_UNIQUE'].includes(value.rarity))throw new Error('Invalid cloud weapon type');
  integer(value.baseAtk,1);integer(value.atk,1);integer(value.maxPlusLevel,value.plusLevel,30);
  if(!Array.isArray(value.affixes)||value.affixes.length>20||!Array.isArray(value.sockets)||value.sockets.length>3||value.sockets.some(v=>v!==null&&typeof v!=='string'))throw new Error('Invalid cloud weapon slots');
  CardinalEquipmentRules.resolve(value);
}
function souls(values:SoulItem[]){
  if(!Array.isArray(values)||values.length>10000||new Set(values.map(s=>s.id)).size!==values.length)throw new Error('Invalid cloud souls');
  for(const s of values){text(s.id,128);text(s.monsterId,128);text(s.name);integer(s.floor,1,100);integer(s.rank,1,5);if(!['COMMON_SOUL','ELITE_SOUL','BOSS_UNIQUE_SOUL'].includes(s.grade)||!['FIRE','ICE','BOLT','DARK'].includes(s.element))throw new Error('Invalid cloud soul');CardinalSoulRules.resolve(s);}
}
function ingredients(value:GameSave['inventory']['playerIngredients']){if(value)for(const k of ['meat','herb','rabbit'] as const)integer(value[k]);}
function actor(source: CombatActor, role: Role, weapon: WeaponItem): CombatActor {
  if (!source || source.role!==role || typeof source.id!=='string' || !source.id || source.id.length>128 || typeof source.name!=='string' || !SyllableNameGenerator.isNameAllowed(source.name)&&source.name!==role) throw new Error('Invalid cloud actor');
  integer(source.level,1,1000);
  const stats=source.baseStats??source.stats;
  for (const k of ['STR','VIT','AGI','DEX'] as const) integer(stats?.[k],0,10000000);
  if(!Number.isFinite(source.proficiency)||source.proficiency<0||source.proficiency>1000)throw new Error('Invalid actor proficiency'); integer(source.experience??0);
  const clean=createActor(source.id,role,source.level,stats,weapon.atk,source.name);
  clean.baseStats={...stats}; clean.proficiency=source.proficiency; clean.experience=source.experience??0;
  if(source.progressionRulesetVersion) clean.progressionRulesetVersion=source.progressionRulesetVersion;
  for (const k of ['hp','cleanse'] as const) integer(source.potions?.[k],0,99);
  SkillMasteryManager.validate(source);if(source.skillMasteryRulesetVersion){clean.skillMasteryRulesetVersion=source.skillMasteryRulesetVersion;clean.skillMastery={...source.skillMastery};}
  clean.potions={...source.potions};
  return clean;
}
function normalize(checkpoint: CloudCheckpoint): GameSave {
  assertJsonData(checkpoint);
  if(checkpoint.schemaVersion!==1 || checkpoint.saveVersion!==2 || Object.keys(checkpoint).some(k=>!['schemaVersion','saveVersion','masterDataDigest','profile','inventory','floors','journal','combatSerialHighWater'].includes(k))) throw new Error('Unsupported cloud checkpoint');
  if(typeof checkpoint.masterDataDigest!=='string'||! /^[0-9a-f]{64}$/.test(checkpoint.masterDataDigest))throw new Error('Invalid cloud master digest');
  const c=structuredClone(checkpoint), p=c.profile, inv=c.inventory;
  integer(p.accountId);integer(p.masterSeed,0,0xffffffff);integer(p.playerLevel,1,1000);integer(p.unallocatedStatPoints);integer(p.highestFloorReached,1,100);integer(p.currentActiveFloor,1,p.highestFloorReached);
  NarrativeRuntime.validate(p.narrative);
  if(p.counterSupport!==undefined&&typeof p.counterSupport!=='boolean')throw new Error('Invalid counter support order');
  if(typeof p.playerName!=='string'||!SyllableNameGenerator.isNameAllowed(p.playerName)||!STANCES.includes(p.currentTacticsStance))throw new Error('Invalid cloud profile');
  if(p.authorityTrial)throw new Error('Trial checkpoints are local only');
  if(!Array.isArray(c.floors)||c.floors.length!==100||!Array.isArray(inv.allies)||inv.allies.length!==3||!Array.isArray(c.journal)||c.journal.some(v=>typeof v!=='string'))throw new Error('Invalid cloud collections');
  c.floors.forEach((f,i)=>{
    integer(f.floorNumber,i+1,i+1);integer(f.milestoneFlags,0,1023);integer(f.bossRoomState,0,2);integer(f.uniquePityPoints);integer(f.purchasedIntelFlags,0,255);integer(f.cachedBaseUniqueRate,0,config.questAndTrialGenerator.standardMilestones.reduce((n,m)=>n+m.uniqueRateAddPphm,0));if(typeof f.isPityActive!=='boolean'||f.resolvedNodes.some(v=>typeof v!=='string')||f.decodedMonolithIds?.some(v=>typeof v!=='string'))throw new Error('Invalid cloud floor flags');
    if(!Array.isArray(f.spotExplorePct)||f.spotExplorePct.length!==6||[...f.spotExplorePct,f.exploreProgressPct,f.soldMapMilestonePct].some(v=>!Number.isFinite(v)||v<0||v>100)||typeof f.counters!=='object'||!f.counters||!Array.isArray(f.resolvedNodes))throw new Error('Invalid cloud progress');
    for(const n of Object.values(f.counters))integer(n);
  });
  CampaignQuestManager.validate({profile:p,floors:c.floors}); PartyQuestManager.validate({profile:p,floors:c.floors});
  for(const k of ['STR','VIT','AGI','DEX'] as const)integer(p.playerBaseStats?.[k],0,10000000);
  if(!Array.isArray(p.unlockedSkillIds)||p.unlockedSkillIds.some(v=>typeof v!=='string')||!Array.isArray(p.synthesizedTier1Skills)||!Array.isArray(p.recentTextRingBuffer))throw new Error('Invalid cloud profile lists');
  if(!Array.isArray(inv.playerWeaponArsenal)||inv.playerWeaponArsenal.length>10000||inv.playerShieldArsenal&&!Array.isArray(inv.playerShieldArsenal)||inv.recoveryParcels&&!Array.isArray(inv.recoveryParcels))throw new Error('Invalid cloud inventory');
  [inv.playerEquippedWeapon,...inv.playerWeaponArsenal,...(inv.playerShieldArsenal??[]),...(inv.playerOffHand?[inv.playerOffHand]:[])].forEach(weapon);souls(inv.playerSoulInventory);ingredients(inv.playerIngredients);integer(inv.milestonePotionReserve??0);integer(inv.oreTier,1,10);
  for(const parcel of inv.recoveryParcels??[]){text(parcel.id,128);integer(parcel.floor,1,100);if(!Array.isArray(parcel.items))throw new Error('Invalid recovery parcel');parcel.items.forEach(weapon);}
  for(const ally of inv.allies){weapon(ally.equippedWeapon);souls(ally.souls);ingredients(ally.ingredients);if(!Array.isArray(ally.pendingLoot)||!Array.isArray(ally.actionDigestLog)||ally.actionDigestLog.some(v=>typeof v!=='string'))throw new Error('Invalid ally inventory');}
  for (const wallet of [inv.playerWallet,...inv.allies.map(a=>a.wallet)]) for(const key of ['col','lowOre','midOre','highOre','soulDust'] as const)integer(wallet?.[key]);
  for(const value of Object.values(p.proficiencyMap))if(!Number.isFinite(value)||value<0||value>1000)throw new Error('Invalid cloud proficiency');
  for(const value of Object.values(p.combatTelemetry))integer(value);
  integer(c.combatSerialHighWater);integer(p.authorityTrialAttemptSerial??0);
  const highWater=Math.max(c.combatSerialHighWater,...c.floors.map(f=>f.counters.milestoneCombatSerial??0));
  inv.player=actor(inv.player,'PLAYER',inv.playerEquippedWeapon);
  inv.player.baseStats={...p.playerBaseStats};
  for(const v of Object.values(inv.player.baseStats))integer(v,0,10000000);
  if(inv.player.level!==p.playerLevel)throw new Error('Cloud player level mismatch');
  AuthorityEquipmentResolver.apply(inv.player,inv.playerEquippedWeapon,inv.playerSoulInventory,inv.playerOffHand,p.authority,p.combatTelemetry);
  const roles=['DPS','TANK','HEAL'] as const;
  if(new Set(inv.allies.map(a=>a.actor.role)).size!==3||inv.allies.some(a=>!roles.includes(a.actor.role as typeof roles[number])))throw new Error('Invalid cloud party');
  for(const ally of inv.allies){
    if(ally.pendingLoot.length)throw new Error('Unappraised loot is local only');
    ally.actor=actor(ally.actor,ally.actor.role as Role,ally.equippedWeapon);SoulEquipmentResolver.apply(ally.actor,ally.equippedWeapon,ally.souls);
  }
  const party=[inv.player,...inv.allies.map(a=>a.actor)];
  if(new Set(party.map(a=>a.id)).size!==4)throw new Error('Duplicate cloud actors');
  party.forEach(a=>{a.hp=a.maxHp;a.sp=a.maxSp;});
  CardinalFloorScaler.assertFloor(p.currentActiveFloor);
  return {version:2,profile:p,inventory:inv,floors:c.floors,journal:c.journal,run:{activeSpotId:SPOTS[0],currentDepth:1,formationSlots:[inv.player.id,inv.allies.find(a=>a.actor.role==='TANK')!.actor.id,inv.allies.find(a=>a.actor.role==='DPS')!.actor.id,inv.allies.find(a=>a.actor.role==='HEAL')!.actor.id],isAntiCrystalLocked:false,antiCrystalWaves:0,unappraisedLoot:[],collectedOres:{lowOre:0,midOre:0,highOre:0},collectedCol:0,safeLootCount:0,combatSerial:highWater,lastSettledCombatSerial:highWater}};
}
export function createCloudCheckpoint(save: GameSave): CloudCheckpoint {
  const profile=structuredClone(save.profile);delete profile.authorityTrial;
  const inventory=structuredClone(save.inventory);inventory.allies.forEach(a=>{a.pendingLoot=[];});
  const c:CloudCheckpoint={schemaVersion:1,saveVersion:2,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,profile,inventory,floors:structuredClone(save.floors),journal:[...save.journal],combatSerialHighWater:Math.max(save.run.combatSerial??0,save.run.lastSettledCombatSerial??0,...save.floors.map(f=>f.counters.milestoneCombatSerial??0))};
  const town=normalize(JSON.parse(JSON.stringify(c)));
  return JSON.parse(JSON.stringify({...c,inventory:town.inventory,combatSerialHighWater:town.run.combatSerial!}));
}
export function restoreCloudCheckpoint(value: unknown): GameSave {return normalize(value as CloudCheckpoint);}
export function validateCloudCheckpoint(value: unknown): asserts value is CloudCheckpoint {normalize(value as CloudCheckpoint);}
