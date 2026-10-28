import {AuthoredFloorResolver} from '@necromance/cardinal-engine';
import {savedFloorDefinition,savedFloorEcosystem} from '../store/ResolvedFloor.js';
import {CardinalFloorQuestGenerator as Quests,FloorQuestDef,FloorQuestObjective,bindText} from '@necromance/cardinal-engine';
import type {GameSave} from '../store/GameSaveStore.js';
import {CardinalTextContextBuilder} from '../store/CardinalTextContextBuilder.js';
import {AssetTransaction} from '../town/AssetTransaction.js';
export class CampaignQuestManager {
 constructor(private readonly save:GameSave){}
 public get enabled(){return this.save.profile.campaignRulesetVersion===Quests.version;}
 public definitions(){return Quests.generate(this.save.profile.currentActiveFloor,this.save.profile.masterSeed,savedFloorDefinition(this.save)?savedFloorEcosystem(this.save):undefined);}
 private get state(){return this.save.floors[this.save.profile.currentActiveFloor-1];}
 public static validate(save:Pick<GameSave,'profile'|'floors'>){
  AuthoredFloorResolver.validate(save.profile.floorDefinitions);
  const v=save.profile.campaignRulesetVersion;if(v!==undefined&&v!==Quests.version)throw new Error('Unsupported campaign quest version');
  for(const floor of save.floors){if(!floor)continue;const ids=floor.questClaims;if(ids===undefined)continue;if(!Array.isArray(ids)||ids.length>20||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'))throw new Error('Invalid campaign quest claims');const allowed=new Set(Quests.generate(floor.floorNumber,save.profile.masterSeed).map(q=>q.id));if(ids.some(id=>!allowed.has(id)))throw new Error('Unknown campaign quest claim');}
 }
 public progress(objective:FloorQuestObjective){
  if(objective.kind==='COUNTER')return{value:this.state.counters[objective.key]??0,required:objective.required,label:objective.label??(objective.key.startsWith('QUEST_KILL_')?'対象の討伐':objective.key==='QUEST_NORMAL_WINS'?'通常種の巡回討伐':objective.key==='QUEST_TACTICS'?'本人のパリィ・交代・弱点BREAK':objective.key==='QUEST_MEALS'?'野営料理':objective.key==='monoliths'?'石碑の解読':'調査隊の救援')};
  if(objective.kind==='EXPLORE')return{value:this.state.spotExplorePct[objective.spot],required:objective.required,label:['街','フィールド','前線','封印機構','古祠','迷宮'][objective.spot]+'の開拓%'};
  if(objective.kind==='BOSS')return{value:this.state.bossRoomState,required:objective.required,label:'階層主の討伐'};
  if(objective.kind==='WEAPON'){
   const inv=this.save.inventory,floor=this.state.floorNumber,candidates=[inv.playerEquippedWeapon,...inv.playerWeaponArsenal,...(inv.playerOffHand&&inv.playerOffHand.weaponType!=='SHIELD'?[inv.playerOffHand]:[])].filter(w=>w.floor>=Math.max(1,floor-(w.rarity==='FLOOR_UNIQUE'?Quests.rules.weaponLife.unique:Quests.rules.weaponLife.normal)));
   return{value:Math.max(0,...candidates.map(w=>w.plusLevel)),required:objective.required,label:'現役の所持武器の強化値'};
  }
  const wallet=this.save.inventory.playerWallet;return{value:Number(wallet.col>=objective.col&&wallet.lowOre>=objective.lowOre&&wallet.midOre>=objective.midOre),required:1,label:`納品 ${objective.col} Col / 下級鉱石 ${objective.lowOre} / 中級鉱石 ${objective.midOre}`};
 }
 public views(){const claimed=new Set(this.state.questClaims??[]);return this.definitions().map(q=>({...q,claimed:claimed.has(q.id),unlocked:!q.prerequisite||claimed.has(q.prerequisite),progress:q.objectives.map(o=>this.progress(o)),ready:!claimed.has(q.id)&&(!q.prerequisite||claimed.has(q.prerequisite))&&q.objectives.every(o=>{const p=this.progress(o);return p.value>=p.required;})}));}
 public missingForBoss(){if(!this.enabled||this.state.bossRoomState===2)return[];const claimed=new Set(this.state.questClaims??[]);return this.definitions().filter(q=>q.requiredForBoss&&!claimed.has(q.id));}
 public claim(id:string){
  if(!this.enabled)throw new Error('Enable the campaign before reporting quests');
  if(this.save.run.activeSpotId!=='SPOT_01_TOWN'||this.save.run.combatSnapshot||this.save.profile.authorityTrial?.status==='ACTIVE')throw new Error('Report quests in town');
  CampaignQuestManager.validate(this.save);const q=this.views().find(q=>q.id===id);if(!q||!q.ready)throw new Error('Quest prerequisites or objectives are incomplete');
  const wallet={...this.save.inventory.playerWallet};AssetTransaction.assertWallet(wallet);
  for(const o of q.objectives)if(o.kind==='DELIVERY')AssetTransaction.spend(wallet,{col:o.col,lowOre:o.lowOre,midOre:o.midOre});
  for(const key of Object.keys(q.reward)as(keyof typeof q.reward)[])wallet[key]+=q.reward[key];AssetTransaction.assertWallet(wallet);
  const text=bindText(q.completion,CardinalTextContextBuilder.buildSnapshot(this.save));
  Object.assign(this.save.inventory.playerWallet,wallet);(this.state.questClaims??=[]).push(q.id);this.save.journal.push(q.title,text);return{quest:q as FloorQuestDef,text};
 }
}
