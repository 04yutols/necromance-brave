import type { OffHandItem } from '@necromance/cardinal-engine';
import { AuthorityEquipmentResolver } from './AuthorityEquipmentResolver.js';
import { TelemetryEffectResolver } from './TelemetryEffectResolver.js';
import type { CombatSession } from './CombatSession.js';
import { CardinalTelemetrySynthesizer as Gates, CardinalTelemetryRules as Rules, CardinalUniqueSkillSynthesizer, SynthesizedTier2Authority, CardinalAuthorityRules, CardinalEconomyRules, SeededPRNG, WeaponCategory, TelemetryUnique } from '@necromance/cardinal-engine';
import type { GameSave } from '../store/GameSaveStore.js';
import type { CombatActor } from './types.js';
import { AssetTransaction } from '../town/AssetTransaction.js';
export interface TrialBattleCheckpoint { combatSnapshot?:ReturnType<CombatSession['snapshot']>; mode: 'SOLO_MIRROR'; authority: SynthesizedTier2Authority; tier1Skills: TelemetryUnique[]; telemetryContext: { trial: true; rank5SoulCount: number }; trialId: string; authorityUid: string; party: CombatActor[]; mirror: CombatActor; randomState: number }
export interface AuthorityTrialState { rulesetVersion: string; status: 'PREPARED'|'ACTIVE'|'FAILED'|'GRANTED'; sub: WeaponCategory|'SHIELD'|'EMPTY'; fingerprint: string; subItemId?:string; candidate: SynthesizedTier2Authority; battle?: TrialBattleCheckpoint; initial?: TrialBattleCheckpoint }
/** Durable isolated solo-mirror trial contract. */
export class AuthorityTrialManager {
 public static eligibility(save: GameSave, sub: AuthorityTrialState['sub']) {
  const p=save.profile;
  return Gates.trySynthesizeAuthority({floor:p.currentActiveFloor,level:p.playerLevel,stats:save.inventory.player.baseStats??p.playerBaseStats,proficiencies:p.proficiencyMap as Record<WeaponCategory,number>,main:save.inventory.playerEquippedWeapon.weaponType,sub,tier1Count:new Set(p.synthesizedTier1Skills.map(s=>Rules.slot(s.skillUid)).filter(Boolean)).size,flawlessLateWins:p.flawlessLateWins??0,soloMirrorWon:false,telemetry:p.combatTelemetry,souls:save.inventory.playerSoulInventory});
 }
 public static subItem(save:GameSave,sub:AuthorityTrialState['sub'],id?:string):OffHandItem|undefined{
  if(sub==='EMPTY')return undefined;
  const items=[...save.inventory.playerWeaponArsenal,...(save.inventory.playerShieldArsenal??[]),...(save.inventory.playerOffHand?[save.inventory.playerOffHand]:[])];
  const item=items.find(w=>w.weaponType===sub&&(!id||w.id===id));if(!item)throw new Error('Selected off-hand item is not owned');return item;
 }
 private static fingerprint(save: GameSave, sub: AuthorityTrialState['sub'],subItemId?:string) {
  const p=save.profile;
  return JSON.stringify({floor:p.currentActiveFloor,level:p.playerLevel,stats:save.inventory.player.baseStats??p.playerBaseStats,proficiencies:Object.entries(p.proficiencyMap).sort(),main:save.inventory.playerEquippedWeapon,skillMastery:save.inventory.player.skillMastery,skillMasteryVersion:save.inventory.player.skillMasteryRulesetVersion,sub,subItem:this.subItem(save,sub,subItemId),souls:[...save.inventory.playerSoulInventory].sort((a,b)=>a.id.localeCompare(b.id)),known:p.synthesizedTier1Skills.map(s=>s.skillUid).sort(),telemetry:Object.entries(p.combatTelemetry).sort(),lateWins:p.flawlessLateWins??0});
 }
 private static town(save: GameSave) { if(save.run.activeSpotId!=='SPOT_01_TOWN'||save.run.combatSnapshot)throw new Error('Prepare authority trial in town'); }
 private static state(save: GameSave) {const s=save.profile.authorityTrial;if(!s||s.rulesetVersion!==Rules.version||s.candidate.rulesetVersion!==CardinalAuthorityRules.version)throw new Error('Invalid authority trial rules');return s;}
 private static current(save: GameSave,s: AuthorityTrialState) {if(s.fingerprint!==this.fingerprint(save,s.sub,s.subItemId))throw new Error('Authority trial build changed; prepare again');const expected=this.eligibility(save,s.sub).preview;if(!expected||JSON.stringify(expected)!==JSON.stringify(s.candidate))throw new Error('Authority trial candidate is stale');}
 public static prepare(save: GameSave, sub: AuthorityTrialState['sub'],subItemId?:string) {
  this.town(save);if(save.profile.authority||save.profile.authorityTrial?.status==='ACTIVE')throw new Error('Authority trial already granted or active');
  const candidate=this.eligibility(save,sub).preview;if(!candidate)throw new Error('Authority gates one through five are not satisfied');
  const item=this.subItem(save,sub,subItemId);const state:AuthorityTrialState={subItemId:item?.id,rulesetVersion:Rules.version,status:'PREPARED',sub,fingerprint:this.fingerprint(save,sub,item?.id),candidate:structuredClone(candidate)};
  save.profile.authorityTrial=state;return structuredClone(state);
 }
 public static purchaseMap(save: GameSave) {
  this.town(save);const s=this.state(save);if(s.status!=='PREPARED'||save.profile.hiddenTrialMapPurchased)throw new Error('Hidden trial map unavailable or owned');this.current(save,s);
  AssetTransaction.spend(save.inventory.playerWallet,{col:CardinalEconomyRules.col(save.profile.currentActiveFloor,Rules.rules.trialIntelColMultiplier)});save.profile.hiddenTrialMapPurchased=true;
 }
 public static begin(save: GameSave) {
  this.town(save);const s=this.state(save);
  if(s.status==='ACTIVE'){this.current(save,s);return structuredClone(s.battle!);}
  if(!['PREPARED','FAILED'].includes(s.status)||!save.profile.hiddenTrialMapPurchased||save.profile.authority)throw new Error('Trial cannot begin');this.current(save,s);
  const attempt=(save.profile.authorityTrialAttemptSerial??0)+1;if(!Number.isSafeInteger(attempt))throw new RangeError('Trial attempt overflow');
  const player=structuredClone(save.inventory.player);AuthorityEquipmentResolver.apply(player,save.inventory.playerEquippedWeapon,save.inventory.playerSoulInventory,this.subItem(save,s.sub,s.subItemId),s.candidate,save.profile.combatTelemetry);TelemetryEffectResolver.freeze(player,save.profile.synthesizedTier1Skills);player.hp=player.maxHp;player.sp=player.maxSp;player.ailments={};player.buffs=[];player.shieldHp=0;player.shieldRemaining=0;player.superArmorRemaining=0;player.signatureCharge=false;player.authorityOpening=true;player.authorityParryRemaining=0;delete player.nextBaseDelayMultiplier;delete player.nextPostDelayMultiplier;player.waitCount=0;player.activePostDelay=0;player.damageTaken=0;delete player.trapConditions;
  const mirror=structuredClone(player);mirror.id=`MIRROR_TRIAL_${attempt}`;mirror.role='ENEMY';
  const battle:TrialBattleCheckpoint={mode:'SOLO_MIRROR',authority:structuredClone(s.candidate),tier1Skills:structuredClone(save.profile.synthesizedTier1Skills),telemetryContext:{trial:true,rank5SoulCount:save.inventory.playerSoulInventory.filter(s=>s.rank===5).length},trialId:`TRIAL_${save.profile.accountId}_${attempt}`,authorityUid:s.candidate.skillUid,party:[player],mirror,randomState:SeededPRNG.computeDeterministicSeed(save.profile.masterSeed,save.profile.currentActiveFloor,attempt)};
  save.profile.authorityTrialAttemptSerial=attempt;s.initial=structuredClone(battle);s.battle=structuredClone(battle);s.status='ACTIVE';return structuredClone(battle);
 }
 public static checkpoint(save: GameSave,battle: TrialBattleCheckpoint) {
  const s=this.state(save);if(s.status!=='ACTIVE'||!s.initial||battle.trialId!==s.battle?.trialId||battle.authorityUid!==s.candidate.skillUid||battle.party.length!==1||!Number.isInteger(battle.randomState)||battle.randomState<0||battle.randomState>0xffffffff)throw new Error('Invalid solo-mirror checkpoint');
  for (const key of ['mode','authority','tier1Skills','telemetryContext'] as const) if(JSON.stringify(battle[key])!==JSON.stringify(s.initial[key]))throw new Error('Trial definitions must remain frozen');
  const actors=[battle.party[0],battle.mirror],initial=[s.initial.party[0],s.initial.mirror];
  if(battle.combatSnapshot&&(battle.combatSnapshot.mirrorMode!==true||JSON.stringify(battle.combatSnapshot.party)!==JSON.stringify(battle.party)||JSON.stringify(battle.combatSnapshot.enemy)!==JSON.stringify(battle.mirror)||battle.combatSnapshot.randomState!==battle.randomState))throw new Error('Trial combat checkpoint is inconsistent');
  actors.forEach((a,i)=>{
    if(a.id!==initial[i].id||a.role!==initial[i].role||!Number.isSafeInteger(a.hp)||a.hp<0||a.hp>a.maxHp||!Number.isSafeInteger(a.sp)||a.sp<0||a.sp>a.maxSp||!Number.isInteger(a.waitCount)||a.waitCount<0)throw new Error('Invalid trial actor state');
    for(const key of ['level','maxHp','maxSp','atk','def','stats','baseStats','weaponType','physicalAttr','element','totalWT','soulEffects','soulBurst','equipmentEffects','signature','signatures','authority','tier1Skills','tier1RulesetVersion'] as const)if(JSON.stringify(a[key])!==JSON.stringify(initial[i][key]))throw new Error('Mirror build must remain frozen');
  });s.battle=structuredClone(battle);
 }
 public static settle(save: GameSave) {
  const s=this.state(save);if(s.status==='GRANTED'||s.status==='FAILED')return false;if(s.status!=='ACTIVE'||!s.battle)throw new Error('No active trial');this.current(save,s);
  const b=s.battle;if(b.party[0].hp>0&&b.mirror.hp>0)throw new Error('Mirror battle is unfinished');
  if(b.party[0].hp<=0){s.status='FAILED';return false;}
  if(save.profile.authority)throw new Error('Authority already granted');
  const sub=this.subItem(save,s.sub,s.subItemId);
  // The trial changes only the grant and its selected off-hand item; body HP and resources remain isolated.
  if(sub){if(sub.weaponType==='SHIELD')save.inventory.playerShieldArsenal=(save.inventory.playerShieldArsenal??[]).filter(w=>w.id!==sub.id);else save.inventory.playerWeaponArsenal=save.inventory.playerWeaponArsenal.filter(w=>w.id!==sub.id);save.inventory.playerOffHand=sub;}
  save.profile.authority=structuredClone(s.candidate);s.status='GRANTED';return true;
 }
 public static cancel(save:GameSave){const s=this.state(save);if(s.status!=='ACTIVE')throw new Error('No active trial');s.status='FAILED';}
}
