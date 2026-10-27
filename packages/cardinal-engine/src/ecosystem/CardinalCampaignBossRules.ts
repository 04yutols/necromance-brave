import {config} from '../data/masters.js';
import {CardinalFloorQuestGenerator} from '../quests/CardinalFloorQuestGenerator.js';
import {CardinalFloorScaler} from '../scaling/CardinalFloorScaler.js';
import {CardinalReachableCombatRules as Reachable,type ReachableCombatProfile} from './CardinalReachableCombatRules.js';
import type {MonsterDef} from './CardinalMonsterAndSoulGenerator.js';
export type CampaignBossDifficulty='STANDARD'|'MILESTONE';
/** Fixed chapter profiles, paired with the same floor's standard profile in audits. */
export class CardinalCampaignBossRules {
 public static readonly rules=config.campaignCombatRules;
 public static readonly version=this.rules.version;
 public static reductionRange(floor:number):readonly[number,number]{const kind=CardinalFloorQuestGenerator.floorKind(floor);return kind==='NORMAL'?[0,0]:CardinalFloorQuestGenerator.rules.bossReductionBps[kind] as [number,number];}
 public static profile(floor:number,sealed:boolean,difficulty:CampaignBossDifficulty='MILESTONE'):ReachableCombatProfile{
  CardinalFloorScaler.assertFloor(floor);if(!['STANDARD','MILESTONE'].includes(difficulty))throw new Error('Unknown campaign boss difficulty');
  const table=difficulty==='MILESTONE'&&floor%5===0?this.rules.milestoneProfiles:this.rules.baselineProfiles,row=table.find(r=>r.floor===floor);if(!row)throw new Error('Missing campaign boss profile');return{...(sealed?row.sealed:row.unsealed)};
 }
 public static apply(definition:MonsterDef,sealed:boolean,difficulty:CampaignBossDifficulty='MILESTONE'):MonsterDef{
  if(definition.rank!=='FLOOR_BOSS')return structuredClone(definition);
  if(definition.campaignCombat){this.assertCompiled(definition);return structuredClone(definition);}
  if(definition.reachableCombat)throw new Error('Compile campaign bosses from the original definition');
  const result=Reachable.apply(definition,sealed,this.profile(definition.floor,sealed,difficulty));result.campaignCombat={rulesetVersion:this.version,difficulty,kind:CardinalFloorQuestGenerator.floorKind(definition.floor)};return result;
 }
 public static assertCompiled(definition:MonsterDef){
  const metadata=definition.campaignCombat;if(!metadata)return;
  if(metadata.rulesetVersion!==this.version||definition.rank!=='FLOOR_BOSS'||!['STANDARD','MILESTONE'].includes(metadata.difficulty)||metadata.kind!==CardinalFloorQuestGenerator.floorKind(definition.floor)||!definition.reachableCombat)throw new Error('Invalid campaign combat checkpoint');
  Reachable.assertProfile(definition.reachableCombat);
 }
 public static validate(){
  const r=this.rules;if(r.version!=='1.0.0'||r.baselineProfiles.length!==100||r.milestoneProfiles.length!==20||new Set(r.baselineProfiles.map(p=>p.floor)).size!==100||new Set(r.milestoneProfiles.map(p=>p.floor)).size!==20||!/^[0-9a-f]{64}$/.test(r.referenceSourceSha256))throw new Error('Invalid campaign combat catalog');
  if(/^0+$/.test(r.referenceSourceSha256)||r.referenceSources.length!==3||new Set(r.referenceSources.map(s=>s.account)).size!==3||r.referenceSources.some(s=>![123,404,2026].includes(s.account)||s.path!==`docs/verification/reachable-party-checkpoints-${s.account}-campaign.json`||!/^[0-9a-f]{64}$/.test(s.sha256)||/^0+$/.test(s.sha256)))throw new Error('Missing frozen campaign references');
  for(const [index,rows]of [r.baselineProfiles,r.milestoneProfiles].entries())for(const row of rows){CardinalFloorScaler.assertFloor(row.floor);if(index===1&&row.floor%5!==0)throw new Error('Milestone profiles must be multiples of five');Reachable.assertProfile(row.sealed);Reachable.assertProfile(row.unsealed);}
 }
}
