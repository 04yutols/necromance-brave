import {PartyQuestManager} from './PartyQuestManager.js';
import {savedFloorDefinition,savedFloorEcosystem} from '../store/ResolvedFloor.js';
import {CampaignQuestManager} from './CampaignQuestManager.js';
import type { CombatSession } from '../combat/CombatSession.js';
import { AssetTransaction } from '../town/AssetTransaction.js';
import { CardinalFloorScaler, CardinalQuestAndTrialGenerator, CardinalMonsterAndSoulGenerator, CardinalDungeonDAGGenerator, SeededPRNG, DungeonNode, SpotType, SPOTS, SPOT_DEPTHS } from '@necromance/cardinal-engine';
import { GameSave } from '../store/GameSaveStore.js';
import { DropRateManager } from '../loot/CardinalLootResolver.js';
import { GlobalEventBus } from '../events/GlobalEventBus.js';
export class FloorProgressionAndReconManager {
  constructor(public readonly save: GameSave, private readonly events = new GlobalEventBus(),private readonly competitive=false) {}
  public get state() { return this.save.floors[this.save.profile.currentActiveFloor - 1]; }
  public unlocked(spot: SpotType): boolean {
    const f = this.state;
    return spot === SPOTS[0] || spot === SPOTS[1] || spot === SPOTS[2] && f.spotExplorePct[1] >= 50 || spot === SPOTS[3] && !!((f.milestoneFlags & 1) || (f.purchasedIntelFlags & 1)) || spot === SPOTS[5] && !!(f.milestoneFlags & 1) || spot === SPOTS[4] && (f.spotExplorePct[1] >= 80 || !!(f.purchasedIntelFlags & 6));
  }
  public start(spot: SpotType, depth = 1): void {
    const max = SPOT_DEPTHS[SPOTS.indexOf(spot)];
    if (!this.unlocked(spot) || !Number.isInteger(depth) || depth < 1 || depth > max) throw new Error('Spot or depth unavailable');
    if (depth !== 1 && !(spot === SPOTS[5] && (depth === 8 && !!(this.state.milestoneFlags & 128) || depth === 15 && !!(this.state.milestoneFlags & 256)))) throw new Error('Shortcut unavailable');
    this.save.run.activeSpotId = spot; this.save.run.currentDepth = depth;
  }
  private questCache?:{key:string;quests:ReturnType<typeof CardinalQuestAndTrialGenerator.generateFloorMilestones>};
  public milestones(){const key=`${this.state.floorNumber}/${this.save.profile.masterSeed}/${savedFloorDefinition(this.save)?.definitionId??"DEFAULT"}`;if(this.questCache?.key!==key)this.questCache={key,quests:CardinalQuestAndTrialGenerator.generateFloorMilestones(this.state.floorNumber,savedFloorEcosystem(this.save))};return this.questCache.quests;}
  public conditionSatisfied(index:number,counters=this.state.counters):boolean{
    if(!Number.isInteger(index)||index<0||index>9)throw new RangeError('Invalid milestone');
    const q=this.milestones()[index],c=q.condition;
    if(index===0)return(counters.outpostDefenseDepth??0)>=c.required;
    if(c.kind==='KILL')return(counters[`KILL_${c.targetId}`]??0)>=c.required;
    if(['PARRY_COUNT','SWITCH_COUNT','WEAK_BREAK_COUNT'].includes(c.kind))return(counters[c.kind]??0)>=c.required;
    if(c.kind==='VIP_SURVIVED')return(counters.vipSurvived??0)>=c.required;
    if(c.kind==='MONOLITH')return(counters.monoliths??0)>=c.required;
    if(c.kind.startsWith('LABYRINTH_MAP'))return this.state.spotExplorePct[5]>=c.required&&(counters.labyrinthDepth??0)>=(c.depthRequired??0);
    return c.kind==='FLOOR_MAP'&&this.state.exploreProgressPct>=c.required&&(this.state.milestoneFlags&0x1ff)===0x1ff;
  }
  private grant(indices:number[],counters=this.state.counters):number[]{
    const quests=this.milestones(),pending=indices.filter(i=>!(this.state.milestoneFlags&(1<<i))),flags=pending.reduce((n,i)=>n|(1<<i),this.state.milestoneFlags);
    if(this.state.exploreProgressPct>=100&&(flags&0x1ff)===0x1ff&&!(flags&512)&&!pending.includes(9))pending.push(9);
    const total=pending.reduce((r,i)=>{for(const key of Object.keys(r)as(keyof typeof r)[])r[key]+=quests[i].rewards[key];return r;},{col:0,lowOre:0,midOre:0,highOre:0,soulDust:0,cleanse:0});
    const run=this.save.run,inv=this.save.inventory;AssetTransaction.assertWallet(inv.playerWallet);
    const col=run.collectedCol+total.col,ores={lowOre:run.collectedOres.lowOre+total.lowOre,midOre:run.collectedOres.midOre+total.midOre,highOre:run.collectedOres.highOre+total.highOre},dust=inv.playerWallet.soulDust+total.soulDust;
    const available=Math.max(0,99-inv.player.potions.cleanse),received=Math.min(available,total.cleanse),reserve=(inv.milestonePotionReserve??0)+total.cleanse-received;
    for(const value of [col,...Object.values(ores),dust,reserve,inv.player.potions.cleanse+received,...Object.values(counters)])if(!Number.isSafeInteger(value)||value<0)throw new Error('Invalid milestone settlement');
    run.collectedCol=col;run.collectedOres=ores;inv.playerWallet.soulDust=dust;inv.player.potions.cleanse+=received;if(reserve||inv.milestonePotionReserve!==undefined)inv.milestonePotionReserve=reserve;this.state.counters=counters;
    for(const index of pending){DropRateManager.onMilestoneCleared(this.state,index);if(index===8&&this.state.bossRoomState===0)this.state.bossRoomState=1;}
    for(const index of pending)this.events.emit('ON_MILESTONE_UPDATED',{floor:this.state.floorNumber,milestoneIdx:index,rewards:quests[index].rewards});
    return pending;
  }
  public clearMilestone(index:number):boolean{if(!this.conditionSatisfied(index))return false;return this.grant([index]).includes(index);}
  public evaluateMilestones():number[]{return this.grant(this.milestones().filter(q=>this.conditionSatisfied(q.bit)).map(q=>q.bit));}
  public onCombatResolved(combat:CombatSession):number[]{
    if(!combat.finished||!combat.won||combat.telemetryContext.trial)return[];
    const serial=this.save.run.combatSerial;if(!Number.isSafeInteger(serial)||serial!<1)throw new Error('Missing milestone combat identity');
    if(serial!<=(this.state.counters.milestoneCombatSerial??0))return[];
    const enemy=combat.enemy.definition;if(enemy.floor!==this.state.floorNumber)throw new Error('Milestone enemy floor mismatch');
    const pendingNode=this.save.run.pendingNode;if(pendingNode&&(!CardinalDungeonDAGGenerator.matches(pendingNode,this.state.floorNumber,this.save.run.activeSpotId,this.save.profile.masterSeed,!!this.save.profile.campaignRulesetVersion)||pendingNode.depth!==this.save.run.currentDepth))throw new Error('Milestone route checkpoint is invalid');
    const counters:Record<string,number>={...this.state.counters,milestoneCombatSerial:serial!},node=this.save.run.pendingNode,spot=this.save.run.activeSpotId,quests=this.milestones();
    const add=(key:string,n=1)=>{if(!Number.isSafeInteger(n)||n<0)throw new Error('Invalid milestone count');counters[key]=(counters[key]??0)+n;};
    if(!enemy.encounterKind&&combat.rules?.state.rule!=='RULE_E_MIRROR_DUEL'&&combat.rules?.state.rule!=='RULE_A_SEAL_CORE'){
      if(spot===SPOTS[2]&&node?.terminal&&node.depth>=quests[0].condition.required)counters.outpostDefenseDepth=Math.max(counters.outpostDefenseDepth??0,node.depth);

      if(spot===SPOTS[1]&&enemy.id===quests[3].condition.targetId||spot===SPOTS[5]&&enemy.id===quests[4].condition.targetId)add(`KILL_${enemy.id}`);
    }
    if(!enemy.encounterKind&&spot===SPOTS[3]&&node?.terminal&&node.depth>=(quests[1].condition.depthRequired??10)&&enemy.id===quests[1].condition.targetId)add(`KILL_${enemy.id}`);
    if(enemy.rank==='NORMAL'&&!enemy.encounterKind)add('QUEST_NORMAL_WINS');
    if(!enemy.encounterKind&&(enemy.id!==quests[3].condition.targetId||spot===SPOTS[1])&&(enemy.id!==quests[4].condition.targetId||spot===SPOTS[5]))add(`QUEST_KILL_${enemy.id}`);
    add('QUEST_TACTICS',(combat.telemetry.counts.PARRY_MASTER??0)+(combat.telemetry.counts.SWITCH_CHAIN??0)+combat.playerWeakBreaks);
    if(spot===SPOTS[4]){add('PARRY_COUNT',combat.telemetry.counts.PARRY_MASTER??0);add('SWITCH_COUNT',combat.telemetry.counts.SWITCH_CHAIN??0);add('WEAK_BREAK_COUNT',combat.playerWeakBreaks);}
    if(node?.type==='NODE_06_VIP_RESCUE'&&combat.rules?.state.rule==='RULE_C_VIP_RESCUE'&&(combat.rules.state.vip?.hp??0)>0)add('vipSurvived');
    return this.grant(quests.filter(q=>this.conditionSatisfied(q.bit,counters)).map(q=>q.bit),counters);
  }
  public claimMilestoneSupplies():number{
    if(this.save.run.activeSpotId!==SPOTS[0]||this.save.run.combatSnapshot)throw new Error('Claim quest supplies in town');
    const inv=this.save.inventory,reserve=inv.milestonePotionReserve??0,amount=Math.min(reserve,Math.max(0,99-inv.player.potions.cleanse));if(!Number.isSafeInteger(amount)||amount<0)throw new Error('Invalid quest supply reserve');inv.player.potions.cleanse+=amount;inv.milestonePotionReserve=reserve-amount;return amount;
  }
  public resolve(node: DungeonNode): void {
    const run = this.save.run;
    if(node.depth!==run.currentDepth||!CardinalDungeonDAGGenerator.matches(node,this.state.floorNumber,run.activeSpotId,this.save.profile.masterSeed,!!this.save.profile.campaignRulesetVersion))throw new Error('Node is not in the current route');
    const s = SPOTS.indexOf(run.activeSpotId);
    // Repeated farming remains possible; map credit belongs to each depth and lane once.
    this.state.decodedMonolithIds??=SPOTS.slice(1).flatMap(spot=>CardinalDungeonDAGGenerator.legacyGenerate(this.state.floorNumber,spot,this.save.profile.masterSeed).flat().filter(n=>n.type==='NODE_08_MONOLITH'&&this.state.resolvedNodes.includes(n.id)).map(n=>n.id));
    const firstVisit = !this.state.resolvedNodes.includes(node.id);
    if (firstVisit) {
      this.state.resolvedNodes.push(node.id); this.state.spotExplorePct[s] = Math.min(100, this.state.spotExplorePct[s] + node.progress);
    }
    const coverage=CardinalDungeonDAGGenerator.generate(this.state.floorNumber,run.activeSpotId,this.save.profile.masterSeed,!!this.save.profile.campaignRulesetVersion).flat();if(coverage.every(n=>this.state.resolvedNodes.includes(n.id)))this.state.spotExplorePct[s]=100;
    this.state.exploreProgressPct = Math.floor(this.state.spotExplorePct.slice(1).reduce((sum, pct, i) => sum + pct * [20, 10, 25, 10, 35][i], 0) / 100);
    if(s===5)this.state.counters.labyrinthDepth=Math.max(this.state.counters.labyrinthDepth??0,node.depth);
    if(node.type==='NODE_08_MONOLITH'&&!this.state.decodedMonolithIds.includes(node.id)){this.state.decodedMonolithIds.push(node.id);this.state.counters.monoliths=(this.state.counters.monoliths??0)+1;}
    this.evaluateMilestones();
    run.currentDepth++;
    this.events.emit('ON_NODE_RESOLVED', { floor: this.state.floorNumber, spotId: run.activeSpotId, nodeType: node.type });
  }
  public scout(node: DungeonNode, rng: SeededPRNG): boolean { return rng.nextFloat() < CardinalDungeonDAGGenerator.scoutChance(this.state.floorNumber, this.save.inventory.player.stats.DEX, !!(this.state.purchasedIntelFlags & 4)); }
  public sellMap(): number {
    let col = 0;
    for (const stage of CardinalFloorScaler.getMapSaleRewards(this.state.floorNumber)) if (this.state.exploreProgressPct >= stage.threshold && this.state.soldMapMilestonePct < stage.threshold) { col += stage.rewardCol; this.state.soldMapMilestonePct = stage.threshold; }
    this.save.inventory.playerWallet.col += col; return col;
  }
  public beginBoss(): void {
    if (!(this.state.milestoneFlags & 256) || this.state.bossRoomState === 2) throw new Error('Boss room is unavailable');
    if((this.save.profile.partyQuests?new PartyQuestManager(this.save):new CampaignQuestManager(this.save)).missingForBoss().length)throw new Error('Complete the floor campaign quests before the boss');
    this.state.bossRoomState = 1; this.events.emit('ON_BOSS_BATTLE_INIT', { floor: this.state.floorNumber });
  }
  public bossVictory(): void {
    if (this.state.bossRoomState !== 1) throw new Error('Boss is not being challenged');
    this.state.bossRoomState = 2;
    if(!this.competitive)this.save.profile.highestFloorReached = Math.max(this.save.profile.highestFloorReached, Math.min(100, this.state.floorNumber + 1));
    this.events.emit('ON_FLOOR_BOSS_VICTORY', { floor: this.state.floorNumber });
  }
}
