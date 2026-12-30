import {
  NecromanceOpeningRules,
  getRegisteredQuest,
  hasNecromanceRtrQuests,
  isRegisteredDefinitionBossEncounterId,
  necromanceBellTowerMidbossRules,
  necromanceCollapsedBarracksAreaRules,
  necromanceExecutionHallAreaRules,
  necromanceInnerOssuaryAreaRules,
  necromanceOldSluiceAreaRules,
  necromanceOldTownGuardhouseAreaRules,
  openingBoardRequests,
} from '@necromance/cardinal-engine';
import type {NecromanceEquipmentItem} from '@necromance/cardinal-engine';
import type {JobProgression,NecromanceJobId} from "./NecromanceJobProgression.js";
import {necromanceEffectiveLevelCap,checkpointOrigin,applyNecromanceCommand,actorStats,necromanceDeploymentLimit} from './NecromanceRuntime.js';
import type {NecromanceSave,Command,GrowthReceipt,Opportunity,Resource} from './NecromanceState.js';
import {projectNecromanceWorld} from '../world/NecromanceWorldRuntime.js';
import {projectNecromanceCampaign} from '../narrative/NecromanceCampaignRuntime.js';
import {getActiveDefinitionRegionArea,getNecromanceBellTowerRuinsStatus,getNecromanceCollapsedBarracksStatus,getNecromanceExecutionHallStatus,getNecromanceInnerOssuaryStatus,getNecromanceOldSluiceStatus,getNecromanceOldTownGuardhouseStatus,hasNecromanceOpeningFlow} from '../narrative/NecromanceOpeningRuntime.js';

export interface NecromanceBattleResult {
  id:string; encounterId:string; outcome:'VICTORY'|'DEFEAT'|'RETREAT'; col:number; xp:number;
  grants:GrowthReceipt[]; spSpent:number; actions:number; count:number;
  mastery?: { points: number; stars: number; jobId?: NecromanceJobId; before?: number; after?: number; first?: boolean; group?: string };
  body:Opportunity|null;
  drops:{item:NecromanceEquipmentItem; autoDismantled:boolean; colGained:number; remnantsGained:number}[];
}
export interface NecromanceResultResource {
  ownerId:string; name:string; before:Resource|null; after:Resource; maxHp:number; maxSp:number; dispersed:boolean;
}
export interface NecromanceJourneyInventory {
  col:{before:number;after:number};
  remnants:{before:number;after:number};
  medicine:{before:number;after:number};
}
// Optional for checkpoints folded before growth history was available.
function growthSnapshot(save: NecromanceSave) {
  const {hero, jobs} = save.progression;
  return {
    level: hero.level, xp: hero.xp, cap: necromanceEffectiveLevelCap(save),
    ...(jobs ? {jobs: {current: jobs.current, gate: jobs.gate, points: {...jobs.points}} as Pick<JobProgression, 'current'|'gate'|'points'>} : {}),
  };
}
export interface NecromanceJourneyResult {
  additionalGrowth?: {afterBattles: number; grants: GrowthReceipt[]}[];
  growth?: { before: ReturnType<typeof growthSnapshot>; after: ReturnType<typeof growthSnapshot> };
  /** The departure's existing command ID identifies this derived view, not a new reward. */
  id:string; startRevision:number; endRevision:number; status:'IN_PROGRESS'|'RETURNED'|'DEFEAT';
  from:string; location:string; highestDepth:number; startTick:number|null; endTick:number|null;
  areaId?:string; areaLabel?:string; bossDefeated?:boolean; areaCleared?:boolean; areaFirstClear?:boolean;
  regionCleared?:{regionId:string; regionLabel:string}; regionFirstClear?:boolean;
  deploymentUnlocked?:number;
  jobTierUnlocked?:number;
  awakeningUnlocked?:boolean;
  awakeningGains?:{id:string;name:string;points:number;ready:boolean}[];
  colGained:number; colSpent:number; remnantsGained:number; remnantsSpent:number;
  remnantsFromBoard?:number; remnantsFromBattle?:number; colFromBoard?:number; colFromBattle?:number;
  medicineUsed:number; recoveries:number; resources:NecromanceResultResource[];
  inventory?:NecromanceJourneyInventory;
  baseRecovery?: {ownerId:string; before:Resource; after:Resource}[];
  medicineFound?:number;
  storyResults:{resultId:string; definitionId:string}[]; openingComplete:boolean;
  completedRequests?:string[];
  battles:NecromanceBattleResult[];
}
export interface NecromanceResults {
  scope:'COMMITTED_HISTORY_PROJECTION_NOT_REWARD';
  journeys:NecromanceJourneyResult[]; lastBattle:NecromanceBattleResult|null;
}
const CANONICAL_BOSS_ENCOUNTER_IDS = new Set<string>([
  'NBO_ENCOUNTER_GUARDIAN',
  necromanceOldSluiceAreaRules.encounters.NBO_ENCOUNTER_SLUICE_BOSS.id,
  necromanceOldTownGuardhouseAreaRules.encounters.NBO_ENCOUNTER_GUARDHOUSE_BOSS.id,
  necromanceBellTowerMidbossRules.encounter.id,
  necromanceCollapsedBarracksAreaRules.encounters.ENC_BARRACKS_BOSS.id,
  necromanceInnerOssuaryAreaRules.encounters.ENC_OSSUARY_BOSS.id,
  necromanceExecutionHallAreaRules.encounters.ENC_EXECUTION_HALL_BOSS.id,
]);
const location=(s:NecromanceSave)=>s.campaign?.active?projectNecromanceCampaign(s).label:
  getActiveDefinitionRegionArea(s)?.label??
  (getNecromanceOldSluiceStatus(s).active?'旧水門跡':
  getNecromanceOldTownGuardhouseStatus(s).active?'旧市街の番所（仮）':
  getNecromanceBellTowerRuinsStatus(s).active?'鐘楼跡（仮）':
  getNecromanceCollapsedBarracksStatus(s).active?'崩れた兵舎':
  getNecromanceInnerOssuaryStatus(s).active?'王都内郭の納骨路':
  getNecromanceExecutionHallStatus(s).active?'執行の間':
  s.expedition.siteId?NecromanceOpeningRules.site(s.expedition.siteId).label:'深度 '+s.expedition.depth);
const areaInfo=(s:NecromanceSave):{id:string;label:string}=>{
  if(s.campaign?.active)return {id:'CAMPAIGN_D'+s.campaign.depth,label:projectNecromanceCampaign(s).label};
  const activeDef=getActiveDefinitionRegionArea(s);
  if(activeDef)return {id:activeDef.areaId,label:activeDef.label};
  return getNecromanceOldSluiceStatus(s).active?{id:'OLD_SLUICE',label:'旧水門跡'}:
  getNecromanceOldTownGuardhouseStatus(s).active?{id:'OLD_TOWN_GUARDHOUSE',label:'旧市街の番所（仮）'}:
  getNecromanceBellTowerRuinsStatus(s).active?{id:'BELL_TOWER_RUINS',label:'鐘楼跡（仮）'}:
  getNecromanceCollapsedBarracksStatus(s).active?{id:'COLLAPSED_BARRACKS',label:'崩れた兵舎'}:
  getNecromanceInnerOssuaryStatus(s).active?{id:'INNER_OSSUARY',label:'王都内郭の納骨路'}:
  getNecromanceExecutionHallStatus(s).active?{id:'EXECUTION_HALL',label:'執行の間'}:
  hasNecromanceOpeningFlow(s)&&s.expedition.siteId!=='B0'?{id:'COLLAPSED_ROAD',label:'崩落街道'}:
  {id:s.expedition.siteId??'DEPTH_'+s.expedition.depth,label:location(s)};
};
const medicine=(s:NecromanceSave)=>s.world?projectNecromanceWorld(s).contact?.medicine??0:0;
const atBase=(s:NecromanceSave)=>s.expedition.siteId==='B0'&&!s.campaign?.active;

// During first migration reuse the verified prefix before the last battle's
// sortie. Upgrade commands append to the same immutable command objects.
const verifiedOrigins = new WeakMap<Command, NecromanceSave>();
export function rememberResultsOrigin(save: NecromanceSave, origin: NecromanceSave) {
  verifiedOrigins.set(save.receipts.commands.at(-1)!, origin);
}
export function checkpointResults(save: NecromanceSave) {
  const projector = new NecromanceResultsProjector();
  if (!save.receipts.base) {
    for (let i = save.receipts.commands.length - 1; i >= 0; i--) {
      const origin = verifiedOrigins.get(save.receipts.commands[i]);
      if (origin) return projector.read(save, origin);
    }
  }
  return projector.read(save);
}

export class NecromanceResultsProjector {
  private state?:NecromanceSave;
  private data:NecromanceResults={scope:'COMMITTED_HISTORY_PROJECTION_NOT_REWARD',journeys:[],lastBattle:null};
  private startingResources:Record<string,Resource>={};

  read(save:NecromanceSave, origin?:NecromanceSave):NecromanceResults {
    if(this.state!==save){
      this.data={scope:'COMMITTED_HISTORY_PROJECTION_NOT_REWARD',journeys:[],lastBattle:null};
      this.startingResources={};
      let before=origin ?? checkpointOrigin(save);
      if(before.lastResults)this.data=structuredClone(before.lastResults);
      for(const command of save.receipts.commands.slice(before.receipts.commands.length)){
        const after=applyNecromanceCommand(before,command).save;
        this.append(before,after,command);before=after;
      }
      this.state=save;
    }
    return structuredClone(this.data);
  }

  /** Consume a committed transition to avoid replaying the history on every UI render. */
  observe(before:NecromanceSave,after:NecromanceSave):void {
    if(before===after||before.revision===after.revision)return;
    const command=after.receipts.commands.at(-1);
    if(this.state!==before||before.worldId!==after.worldId||after.revision!==before.revision+1||
      after.receipts.commands.length!==before.receipts.commands.length+1||command?.expectedRevision!==before.revision){this.read(after);return;}
    this.append(before,after,command);this.state=after;
  }

  private append(before:NecromanceSave,after:NecromanceSave,command:Command) {
    const events=after.events.outbox.slice(before.events.outbox.length);
    let journey=this.data.journeys.at(-1);
    const departing=command.operation.kind==='CAMPAIGN_ENTER'||
      before.expedition.location==='SAFE'&&after.expedition.location==='FIELD';
    if(departing&&journey?.status!=='IN_PROGRESS'){
      const area=areaInfo(after);
      journey={id:command.commandId,startRevision:before.revision,endRevision:after.revision,status:'IN_PROGRESS',
        growth:{before:growthSnapshot(before),after:growthSnapshot(after)},
        from:location(before),location:location(after),highestDepth:after.expedition.depth,
        startTick:before.world?.tick??null,endTick:after.world?.tick??null,
        areaId:area.id,areaLabel:area.label,
        colGained:0,colSpent:0,remnantsGained:0,remnantsSpent:0,medicineUsed:0,recoveries:0,
        resources:[],
        inventory:{
          col:{before:before.inventory.wallet.col,after:after.inventory.wallet.col},
          remnants:{before:before.inventory.wallet.researchRemnants,after:after.inventory.wallet.researchRemnants},
          medicine:{before:medicine(before),after:medicine(after)},
        },
        storyResults:[],openingComplete:Boolean(after.story?.results.NBO_RETURN),battles:[]};
      this.startingResources=structuredClone(before.inventory.resourcesByOwner);this.data.journeys.push(journey);
    }
    const settled=events.find(e=>e.kind==='COMBAT_SETTLED');
    const growthEvents = events.filter(e => e.kind === 'GROWTH_GRANTED');
    let battle:NecromanceBattleResult|undefined;
    if(settled&&after.combat?.phase==='SETTLED'&&after.combat.outcome){
      const growth=growthEvents[0];
      const reward=growth&&after.progression.rewards[String(growth.payload.rewardId)];
      const mastery = events.find(e => e.kind === 'JOB_MASTERY_EARNED')?.payload;
      battle={...(mastery ? { mastery: { points: Number(mastery.points), stars: Number(mastery.stars),
        jobId: mastery.jobId as NecromanceJobId, first: mastery.first as boolean, group: mastery.group as string,
        before: mastery.before as number, after: mastery.after as number } } : {}),
        id:settled.eventId,encounterId:after.combat.encounterId,outcome:after.combat.outcome,
        col:after.combat.outcome==='VICTORY'?after.inventory.wallet.col-before.inventory.wallet.col:0,
        xp:reward?after.combat.definition.xp:0,grants:reward?structuredClone(reward.grants):[],
        spSpent:after.combat.control?.metrics.spSpent??0,actions:after.combat.actionCount,count:after.combat.count,
        body:structuredClone(after.ownership.opportunities.find(o=>o.encounterId===after.combat!.encounterId)??null),
        drops:events.filter(e=>e.kind==='EQUIPMENT_DROPPED').map(e=>({item:structuredClone(e.payload.item as NecromanceEquipmentItem),
          autoDismantled:e.payload.autoDismantled===true,colGained:Number(e.payload.colGained??0),remnantsGained:Number(e.payload.remnantsGained??0)}))};
      this.data.lastBattle=battle;
    }
    if(journey?.status!=='IN_PROGRESS')return;
    if(journey.growth) journey.growth.after=growthSnapshot(after);
    if(battle){
      journey.battles.push(battle);
      const encounterDefId = after.story?.encounters[battle.encounterId]?.definitionId;
      const isCanonicalBoss = Boolean(after.combat?.storyActor) ||
        (encounterDefId !== undefined && (CANONICAL_BOSS_ENCOUNTER_IDS.has(encounterDefId) || isRegisteredDefinitionBossEncounterId(encounterDefId)));
      if(battle.outcome==='VICTORY'&&isCanonicalBoss)journey.bossDefeated=true;
    }
    // Request completion can grant a second receipt on the same victory, or grant outside combat.
    for (const event of growthEvents.slice(battle ? 1 : 0)) {
      const reward = after.progression.rewards[String(event.payload.rewardId)];
      if (reward) (journey.additionalGrowth ??= []).push({
        afterBattles: journey.battles.length, grants: structuredClone(reward.grants),
      });
    }
    let boardRemnants = 0, boardCol = 0;
    for (const event of events) {
      if (event.kind === 'OPENING_REQUEST_COMPLETED') {
        const requestId = typeof event.payload.requestId === 'string' ? event.payload.requestId : '';
        const request = openingBoardRequests.find(candidate => candidate.id === requestId);
        // Definition quests (Q8 onward) are not in openingBoardRequests; resolve
        // their title from the registry when the applied version enables them.
        const title = request?.title
          ?? getRegisteredQuest(requestId, after.rules.rulesetVersion)?.quest.title;
        if (title) (journey.completedRequests ??= []).push(title);
      } else if (event.kind === 'OPENING_AREA_CLEARED') {
        journey.areaCleared = true;
        journey.bossDefeated = true;
        const clearedAreaId = typeof event.payload.areaId === 'string' ? event.payload.areaId : undefined;
        if (clearedAreaId) journey.areaId = clearedAreaId;
        if (!(before.openingProgress?.clearedAreas.includes(String(event.payload.areaId)) ?? before.events.outbox.some(e => e.kind === 'OPENING_AREA_CLEARED' && e.payload.areaId === event.payload.areaId))) {
          journey.areaFirstClear = true;
        }
      } else if (event.kind === 'REGION_CLEARED') {
        const regionId = typeof event.payload.regionId === 'string' ? event.payload.regionId : '';
        const regionLabel = typeof event.payload.regionLabel === 'string' ? event.payload.regionLabel : '';
        if (regionId) {
          journey.regionCleared = { regionId, regionLabel };
          journey.regionFirstClear = true;
        }
      } else if (event.kind === 'OPENING_BOARD_SUPPLY_FOUND') {
        if (event.payload.item === 'MEDICINE') {
          journey.medicineFound = (journey.medicineFound ?? 0) + Number(event.payload.quantity);
        } else if (event.payload.item === 'COL') {
          boardCol += Number(event.payload.quantity);
        } else if (event.payload.item === 'REMNANT' || event.payload.item === undefined) {
          boardRemnants += Number(event.payload.quantity);
        }
      } else if (event.kind === 'OPENING_BOARD_TREATED' && Number(event.payload.restored) > 0) journey.recoveries++;
    }
    if (!before.story?.results.NBO_RETURN && Boolean(after.story?.results.NBO_RETURN)) {
      journey.areaCleared = true;
      journey.areaFirstClear = true;
    }
    for(const b of journey.battles)if(b.body){
      const current=after.ownership.opportunities.find(o=>o.opportunityId===b.body!.opportunityId);
      if(current)b.body=structuredClone(current);
    }
    // Keep the compact last-battle view in sync after the exclusive body choice.
    const last=journey.battles.at(-1);if(last&&this.data.lastBattle?.id===last.id)this.data.lastBattle=last;
    const col=after.inventory.wallet.col-before.inventory.wallet.col,remnants=after.inventory.wallet.researchRemnants-before.inventory.wallet.researchRemnants;
    journey.colGained+=Math.max(0,col);journey.colSpent+=Math.max(0,-col);
    journey.remnantsGained+=Math.max(0,remnants);journey.remnantsSpent+=Math.max(0,-remnants);
    if(boardRemnants>0)journey.remnantsFromBoard=(journey.remnantsFromBoard??0)+boardRemnants;
    const battleRemnants=Math.max(0,Math.max(0,remnants)-boardRemnants);
    if(battleRemnants>0)journey.remnantsFromBattle=(journey.remnantsFromBattle??0)+battleRemnants;
    if(boardCol>0)journey.colFromBoard=(journey.colFromBoard??0)+boardCol;
    const battleCol=Math.max(0,Math.max(0,col)-boardCol);
    if(battleCol>0&&(battle||command.operation.kind==='ACQUIRE'))journey.colFromBattle=(journey.colFromBattle??0)+battleCol;
    if(command.operation.kind==='WORLD_USE_MEDICINE')journey.medicineUsed+=medicine(before)-medicine(after);
    if(command.operation.kind==='RECOVER'||command.operation.kind==='PREPARE_FIRST_UNDEAD')journey.recoveries++;
    if(!atBase(after)){
      const area=areaInfo(after);
      journey.areaId=area.id;
      journey.areaLabel=area.label;
    }
    if(journey.inventory){
      journey.inventory.col.after=after.inventory.wallet.col;
      journey.inventory.remnants.after=after.inventory.wallet.researchRemnants;
      journey.inventory.medicine.after=medicine(after);
    }
    const baseRecovery=events.find(e=>e.kind==='BASE_RECOVERED');
    if(baseRecovery)journey.baseRecovery=structuredClone(baseRecovery.payload.restored) as NonNullable<NecromanceJourneyResult['baseRecovery']>;
    journey.endRevision=after.revision;journey.endTick=after.world?.tick??null;journey.location=location(after);
    journey.highestDepth=Math.max(journey.highestDepth,after.expedition.depth);
    journey.openingComplete=Boolean(after.story?.results.NBO_RETURN);
    journey.storyResults.push(...Object.values(after.story?.results??{}).filter(r=>r.ownerId===after.identity.protagonistId&&!before.story?.results[r.definitionId])
      .map(r=>({resultId:r.resultId,definitionId:r.definitionId})));
    journey.resources=[after.identity.protagonistId,...after.ownership.ownedIds].map(ownerId=>{
      const stats=actorStats(after,ownerId),u=after.actors.undeadById[ownerId];
      return {ownerId,name:u?.name??after.identity.name,before:structuredClone(this.startingResources[ownerId]??null),
        after:structuredClone(after.inventory.resourcesByOwner[ownerId]),maxHp:stats.maxHp,maxSp:stats.maxSp,
        dispersed:Boolean(u&&u.dispersedExpeditionId!==null)};
    });
    if(events.some(e=>e.kind==='ROUTE_REACHED'&&e.payload.destinationId==='B0')){
      const limitBefore=necromanceDeploymentLimit(before),limitAfter=necromanceDeploymentLimit(after);
      if(limitAfter>limitBefore)journey.deploymentUnlocked=limitAfter;
    }
    if (events.some(e=>e.kind==='UNDEAD_UNLOCKED')) journey.awakeningUnlocked = true;
    const points = events.find(e=>e.kind==='UNDEAD_POINTS');
    if (points) journey.awakeningGains = structuredClone(points.payload.gains as NecromanceJourneyResult['awakeningGains']);
    const unlocked = events.find(e => e.kind === 'JOB_TIER_UNLOCKED');
    if (unlocked) journey.jobTierUnlocked = Number(unlocked.payload.tier);
    if(battle?.outcome==='DEFEAT')journey.status='DEFEAT';
    else if(atBase(after)&&!atBase(before))journey.status='RETURNED';
  }
}
export const projectNecromanceResults=(save:NecromanceSave)=>new NecromanceResultsProjector().read(save);

export function firstDepthBossVictory(save: NecromanceSave, definitionId: string) {
  let first: { occurrence: number; instanceId: string } | undefined;
  for (const encounter of Object.values(save.story?.encounters ?? {})) {
    if (encounter.definitionId === definitionId && encounter.outcome === 'VICTORY' &&
        (!first || encounter.occurrence < first.occurrence)) first = encounter;
  }
  return first;
}

/**
 * A first victory is pending until its first return. Checkpoints are folded
 * only at base, so a victory outside the retained outbox is already consumed.
 * Missing evidence in older saves must never trigger a second notice.
 */
export function hasPendingDepthNotice(save: NecromanceSave, definitionId: string): boolean {
  const first = firstDepthBossVictory(save, definitionId);
  if (!first) return false;
  for (let i = save.events.outbox.length - 1; i >= 0; i--) {
    const event = save.events.outbox[i];
    if (event.kind === 'BASE_RECOVERED') return false;
    if (event.kind === 'COMBAT_SETTLED' && event.payload.encounterId === first.instanceId &&
        event.payload.outcome === 'VICTORY') return true;
  }
  return false;
}
