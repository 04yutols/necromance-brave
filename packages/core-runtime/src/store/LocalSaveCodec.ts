import{CardinalFloorScaler,CardinalDungeonDAGGenerator,CardinalTelemetryRules,CardinalProgressionRules,CardinalSoulRules,CardinalEquipmentRules,CardinalSkillMasteryRules,CardinalAuthorityRules,WEAPON_ROTATION_TABLE,SPOTS,SPOT_DEPTHS}from'@necromance/cardinal-engine';
import{assertJsonData,createCloudCheckpoint}from'../cloud/CloudCheckpoint.js';
import{GameRuntime}from'../GameRuntime.js';
import{AuthorityTrialManager}from'../combat/AuthorityTrialManager.js';
import{TelemetryEffectResolver}from'../combat/TelemetryEffectResolver.js';
import{LocalSaveError}from'./LocalSaveStorage.js';
import type{GameSave}from'./GameSaveStore.js';
import type{CombatActor}from'../combat/types.js';

function integer(v:unknown,min=0,max=Number.MAX_SAFE_INTEGER){if(!Number.isSafeInteger(v)||(v as number)<min||(v as number)>max)throw new Error('Invalid local integer');}
function finite(v:unknown,min=0){if(typeof v!=='number'||!Number.isFinite(v)||v<min)throw new Error('Invalid local number');}
function actor(a:CombatActor){
 if(!a||typeof a.id!=='string'||!a.id||!['PLAYER','DPS','TANK','HEAL','ENEMY'].includes(a.role))throw new Error('Invalid local actor');
 for(const[key,expected]of Object.entries({progressionRulesetVersion:CardinalProgressionRules.version,soulRulesetVersion:CardinalSoulRules.version,equipmentRulesetVersion:CardinalEquipmentRules.version,skillMasteryRulesetVersion:CardinalSkillMasteryRules.version,tier1RulesetVersion:CardinalTelemetryRules.rules.execution.version})){const stored=(a as unknown as Record<string,unknown>)[key];if(stored!==undefined&&stored!==expected)throw new LocalSaveError('UNSUPPORTED','保存の成長・装備・技能の規則版に対応していません');}
 if(a.authority&&a.authority.rulesetVersion!==CardinalAuthorityRules.version)throw new LocalSaveError('UNSUPPORTED','保存の権能版に対応していません');
 integer(a.level,1,1000);for(const k of['hp','maxHp','sp','maxSp','waitCount','activePostDelay','damageTaken']as const)integer(a[k]);
 if(a.maxHp<1||a.hp>a.maxHp||a.sp>a.maxSp)throw new Error('Invalid local resources');
 if(a.tier1Front!==undefined&&typeof a.tier1Front!=='boolean')throw new Error('Invalid frozen formation cache');
 for(const k of['atk','def','totalWT','proficiency']as const)finite(a[k]);for(const k of['STR','VIT','AGI','DEX']as const)finite(a.stats?.[k]);
 if(!Array.isArray(a.buffs)||!a.ailments||!a.potions)throw new Error('Invalid local actor state');
 for(const b of a.buffs){if(typeof b.potency!=='number'||!Number.isFinite(b.potency)||!['ATK','DEF','WAIT','AGI','EVA','RES'].includes(b.stat)||!['B','C'].includes(b.bucket))throw new Error('Invalid local buff');finite(b.remaining);if(b.turns!==undefined)integer(b.turns);}
 for(const[key,status]of Object.entries(a.ailments)){if(!['AIL_01_POISON','AIL_02_BURN','AIL_03_BLEED','AIL_04_PARALYSIS','AIL_05_FREEZE','AIL_06_CURSE'].includes(key)||!status)throw new Error('Invalid local ailment');integer(status.stacks,1,5);finite(status.remaining);finite(status.sourceAtk);finite(status.tickProgress);}
 for(const k of['hp','cleanse']as const)integer(a.potions[k],0,99);
}
/** Validation never projects the local game to a healed town checkpoint. */
export function decodeLocalSave(input:unknown):{save:GameSave;migrated:boolean;notes:string[]}{
 try{
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Missing local game');
  if(Object.keys(input).some(k=>!['version','profile','inventory','floors','run','journal'].includes(k)))throw new LocalSaveError('UNSUPPORTED','保存に未対応の項目が含まれています');
  const value=input as GameSave,version=(value as{version:unknown}).version;
  if(version!==1&&version!==2)throw new LocalSaveError('UNSUPPORTED','このアプリでは保存データの版を読み込めません');
  // Optional undefined properties are valid structured-clone data; JSON validation also rejects unsafe keys.
  assertJsonData(JSON.parse(JSON.stringify(input)),0,{nodes:0},{maxNodes:400000,maxDepth:40,maxStringLength:8*1024*1024});const save=structuredClone(value),notes:string[]=[];
  if(version===1){save.version=2;notes.push('旧版1の保存を版2へ移行しました');if(save.inventory.oreTier===undefined)save.inventory.oreTier=CardinalFloorScaler.getTier(save.profile.currentActiveFloor);}
  const p=save.profile,run=save.run;if(!p||!run||!save.inventory||!Array.isArray(save.floors))throw new Error('Missing local sections');
  if(!p.proficiencyMap||Array.isArray(p.proficiencyMap)||!p.combatTelemetry||Array.isArray(p.combatTelemetry))throw new Error('Invalid local growth maps');
  for(const w of WEAPON_ROTATION_TABLE){finite(p.proficiencyMap[w.code]);if(p.proficiencyMap[w.code]>1000)throw new Error('Invalid local proficiency');}
  for(const key of Object.keys(p.proficiencyMap))if(!WEAPON_ROTATION_TABLE.some(w=>w.code===key))throw new LocalSaveError('UNSUPPORTED','保存に未対応の武器種が含まれています');
  for(const[key,count]of Object.entries(p.combatTelemetry)){CardinalTelemetryRules.assertTrigger(key);integer(count);}integer(p.flawlessLateWins??0);
  if(!Array.isArray(p.synthesizedTier1Skills))throw new Error('Invalid local telemetry skills');TelemetryEffectResolver.select(p.synthesizedTier1Skills);
  const trial=p.authorityTrial;
  if(trial?.status==='ACTIVE'&&!trial.battle?.combatSnapshot){
   if(p.authority||run.activeSpotId!==SPOTS[0]||run.combatSnapshot||run.pendingNode)throw new Error('Ambiguous legacy trial');
   delete p.authorityTrial;notes.push('実戦記録のない旧試練を中断しました。道標を保持して街で候補を準備し直してください');
  }
  if(p.authorityTrial){const t=p.authorityTrial;if(!['PREPARED','ACTIVE','FAILED','GRANTED'].includes(t.status)||!t.candidate||typeof t.candidate.skillUid!=='string'||typeof t.candidate.displayName!=='string')throw new Error('Invalid local trial metadata');if(t.rulesetVersion!==CardinalTelemetryRules.version)throw new LocalSaveError('UNSUPPORTED','保存の試練規則版に対応していません');if(t.status==='GRANTED'&&(!p.authority||p.authority.skillUid!==t.candidate.skillUid))throw new Error('Invalid local authority grant');}
  if(!SPOTS.includes(run.activeSpotId)||!Array.isArray(run.formationSlots)||run.formationSlots.length!==4||new Set(run.formationSlots).size!==4)throw new Error('Invalid local route');
  integer(run.currentDepth,1,SPOT_DEPTHS[SPOTS.indexOf(run.activeSpotId)]+1);integer(run.collectedCol);integer(run.safeLootCount);integer(run.antiCrystalWaves,0,3);
  if(typeof run.isAntiCrystalLocked!=='boolean'||!run.collectedOres||!Array.isArray(run.unappraisedLoot)||run.activeSpotId!==SPOTS[0]&&run.safeLootCount>run.unappraisedLoot.length)throw new Error('Invalid local collected assets');
  for(const k of['lowOre','midOre','highOre']as const)integer(run.collectedOres[k]);if(run.randomState!==undefined)integer(run.randomState,0,0xffffffff);
  if(run.isAntiCrystalLocked&&(!run.combatSnapshot||run.antiCrystalWaves<1))throw new Error('Invalid locked encounter');
  for(const v of[run.combatSerial,run.lastSettledCombatSerial])if(v!==undefined)integer(v);
  const ids=[save.inventory.player,...save.inventory.allies.map(a=>a.actor)].map(a=>a.id);if(run.formationSlots.some(id=>!ids.includes(id)))throw new Error('Unknown local formation actor');
  if(run.pendingNode&&(run.pendingNode.depth!==run.currentDepth||!CardinalDungeonDAGGenerator.matches(run.pendingNode,p.currentActiveFloor,run.activeSpotId,p.masterSeed,!!p.campaignRulesetVersion)))throw new Error('Invalid pending local route');
  if(run.combatSnapshot){
   const s=run.combatSnapshot;
   const body=[save.inventory.player,...save.inventory.allies.map(a=>a.actor)];
   if(!Array.isArray(s.party)||s.party.length!==4||new Set(s.party.map(a=>a.role)).size!==4||s.party.some(a=>body.find(b=>b.role===a.role)?.id!==a.id)||!Array.isArray(s.slots)||s.slots.length!==4||new Set(s.slots).size!==4||s.slots.some(id=>!ids.includes(id))||s.enemy?.definition?.floor!==p.currentActiveFloor||s.telemetryContext?.trial)throw new Error('Invalid exploration combat identity');
   [...s.party,s.enemy].forEach(actor);integer(s.randomState,0,0xffffffff);integer(s.count);integer(s.actions);
   if(!Array.isArray(s.enemy.definition.behaviorNodes)||!s.enemy.definition.behaviorNodes.length||s.enemy.definition.behaviorNodes.reduce((n,b)=>n+b.weight,0)<=0)throw new Error('Invalid local behavior tree');
   for(const n of s.enemy.definition.behaviorNodes){for(const k of['weight','damageMult','baseDelay','postDelay','telegraphCounts','cooldown']as const)finite(n[k]);if(typeof n.isTelegraphedSkill!=='boolean'||![1,2].includes(n.phase))throw new Error('Invalid local move');}
   if(run.combatSerial===undefined){
    if(s.enemy.hp===0||s.party.some(a=>a.role==='PLAYER'&&a.hp===0))throw new Error('Legacy completed combat has no settlement identity');
    const high=Math.max(run.lastSettledCombatSerial??0,...save.floors.map(f=>f.counters.milestoneCombatSerial??0));integer(high);run.combatSerial=high+1;run.lastSettledCombatSerial=high;
    run.telemetryCursor={rulesetVersion:'1.0.0',combatSerial:run.combatSerial,counts:{...(s.telemetry?.counts??{})},completionSettled:false};notes.push('旧戦闘に精算識別子を付けました。過去の戦績は再加算しません');
   }
   if((run.lastSettledCombatSerial??0)>run.combatSerial!)throw new Error('Local settlement identity regressed');
  }
  // Use the established inventory/profile validators on a disposable projection, including staged loot.
  const projected=structuredClone(save);projected.inventory.playerWeaponArsenal.push(...run.unappraisedLoot,...save.inventory.allies.flatMap(a=>a.pendingLoot));createCloudCheckpoint(projected);
  [save.inventory.player,...save.inventory.allies.map(a=>a.actor)].forEach(actor);
  if(p.authorityTrial?.status==='ACTIVE'){
   const trialCopy=structuredClone(save),battle=trialCopy.profile.authorityTrial!.battle!;
   if(!battle||!Array.isArray(battle.party)||battle.party.length!==1)throw new Error('Invalid local trial party');
   [...battle.party,battle.mirror].forEach(actor);integer(battle.randomState,0,0xffffffff);
   AuthorityTrialManager.begin(trialCopy);AuthorityTrialManager.checkpoint(trialCopy,battle);
  }
  new GameRuntime(structuredClone(save));
  return{save,migrated:notes.length>0,notes};
 }catch(error){if(error instanceof LocalSaveError)throw error;if(error instanceof Error&&/Unsupported/.test(error.message))throw new LocalSaveError('UNSUPPORTED',`保存の規則版に対応していません: ${error.message}`);throw new LocalSaveError('CORRUPT',`端末保存を検証できません: ${error instanceof Error?error.message:'形式が不正です'}`);}
}
