import {CardinalWorldRules as Rules,SeededPRNG,SPOTS,SPOT_DEPTHS,canonicalJson,sha256,CardinalEconomyRules as Economy} from '@necromance/cardinal-engine';
import {GameRuntime} from '../GameRuntime.js';
import {PartyQuestManager} from '../dungeon/PartyQuestManager.js';
import {BlacksmithAndSoulLabEngine as Forge} from '../town/BlacksmithAndSoulLabEngine.js';
import {AssetTransaction as Assets} from '../town/AssetTransaction.js';
import {PartyDomainContext} from './PartyDomainContext.js';
import {CpuExpeditionPlanner} from './CpuExpeditionPlanner.js';
import {validateWorldSave} from './WorldSaveCodec.js';
import {validateWorldCommand} from './WorldCommandValidation.js';
export {validateWorldCommand} from './WorldCommandValidation.js';
import {WorldRuntimeError,worldInteger,type WorldSaveV3,type WorldParty,type WorldAction,type WorldCommand,type InternalCommand,type WorldEnvelope,type WorldReceipt,type WorldPauseReason,type WorldEvent} from './WorldTypes.js';

const phaseOrder={SETTLEMENT:0,ARRIVAL:1,COMMAND:2,DECISION:3};
const order=(a:WorldAction,b:WorldAction)=>phaseOrder[a.phase]-phaseOrder[b.phase]||(a.id<b.id?-1:a.id>b.id?1:0);
const reject:(code:string)=>never=(code)=>{throw new WorldRuntimeError(code);};
interface TickWork { save:WorldSaveV3; events:WorldAction[]; cursor:number; arrivals:WorldAction[] }

export class WorldRuntime {
  private current:WorldSaveV3;
  private serial:Promise<unknown>=Promise.resolve();
  private work?:TickWork;
  private failed?:WorldSaveV3;
  private pauses=new Set<WorldPauseReason>();
  public fault?:{actionId:string;message:string};
  constructor(save:WorldSaveV3,private readonly persistWorld?:(save:WorldSaveV3)=>Promise<void>){validateWorldSave(save,true);this.current=structuredClone(save);}
  public snapshot(){return structuredClone(this.current);}
  public get tick(){return this.current.world.tick;}
  public get requestedTick(){return this.current.world.requestedTick;}
  public get revision(){return this.current.revision;}
  public get worldId(){return this.current.world.id;}
  public get paused(){return this.pauses.size>0;}
  public get pauseReasons(){return [...this.pauses].sort();}
  public get catchingUp(){return !!this.work||this.tick<this.requestedTick;}
  public pause(reason:WorldPauseReason){this.pauses.add(reason);}
  public resume(reason:WorldPauseReason){if(['SAVE_FAILED','SAVE_CONFLICT','SIMULATION_FAULT'].includes(reason))return;this.pauses.delete(reason);}
  public discardUncommittedSlice(){this.work=undefined;}
  private enqueue<T>(run:()=>Promise<T>):Promise<T>{const task=this.serial.then(run);this.serial=task.catch(()=>{});return task;}
  private async commit(candidate:WorldSaveV3){
    candidate.revision=this.current.revision+1;worldInteger(candidate.revision);validateWorldSave(candidate);
    try{await this.persistWorld?.(structuredClone(candidate));}catch(error){this.failed=candidate;this.pauses.add((error as{code?:string})?.code==='CONFLICT'?'SAVE_CONFLICT':'SAVE_FAILED');throw error;}
    this.current=candidate;
  }
  public retrySave(){return this.enqueue(async()=>{if(this.pauses.has('SAVE_CONFLICT'))reject('SAVE_CONFLICT');if(this.failed){const saved=this.failed;await this.commit(saved);this.failed=undefined;this.work=undefined;this.pauses.delete('SAVE_FAILED');}});}
  private domain(save:WorldSaveV3,p:WorldParty){
    const context=new PartyDomainContext(save,p),g=new GameRuntime(context.save,undefined,{bossCleared:f=>save.world.bosses[f].state==='DEFEATED',bossSealed:f=>save.world.bosses[f].sealed});return{context,g};
  }
  /** Read models operate on a party copy and cannot mutate the committed world. */
  public getPartyView(id=this.current.humanPartyId){const p=this.current.parties[id];if(!p)reject('UNKNOWN_PARTY');const copy=structuredClone(p),save={...this.current,world:structuredClone(this.current.world),floorDefinitions:structuredClone(this.current.floorDefinitions),parties:{[id]:copy}};return{party:copy,runtime:this.domain(save,copy).g};}
  public dispatch(envelope:WorldEnvelope){return this.enqueue(async()=>{
    if(!envelope||envelope.worldId!==this.worldId)reject('UNKNOWN_WORLD');
    const p=this.current.parties[envelope.partyId];if(!p||p.controller!=='HUMAN')reject('UNKNOWN_PARTY');
    if(typeof envelope.clientCommandId!=='string'||!/^[A-Za-z0-9_/-]{1,128}$/.test(envelope.clientCommandId))reject('INVALID_COMMAND');
    const prior=p.recentReceipts.find(r=>r.clientCommandId===envelope.clientCommandId);if(prior)return structuredClone(prior);
    worldInteger(envelope.expectedRevision);worldInteger(envelope.expectedPartyActionSeq);
    if(envelope.expectedRevision>this.revision||envelope.expectedPartyActionSeq!==p.actionSeq)reject('STALE_PARTY_ACTION');
    if(this.failed||this.pauses.has('SIMULATION_FAULT')||this.pauses.has('SAVE_CONFLICT'))reject('SAVE_FAILED');
    if(this.work||this.catchingUp||p.pending)reject('BUSY');
    validateWorldCommand(envelope.command);
    const candidate=structuredClone(this.current),party=candidate.parties[p.id],{context,g}=this.domain(candidate,party);
    this.check(candidate,party,g,envelope.command);
    const immediate=['ACCEPT_QUEST','ALLOCATE_STAT'].includes(envelope.command.kind);
    const action=this.action(candidate,party,envelope.command,immediate?0:this.duration(envelope.command),envelope.clientCommandId);
    if(immediate){this.perform(candidate,party,g,envelope.command,action);context.synchronize();this.settle(party,action);}
    await this.commit(candidate);
    return structuredClone(this.current.parties[p.id].recentReceipts.find(r=>r.clientCommandId===envelope.clientCommandId)!);
  });}
  public advanceForeground(deltaMs:number){return this.enqueue(async()=>{
    worldInteger(deltaMs);if(this.paused)return;
    if(this.catchingUp){await this.drain();return;}
    if(deltaMs>Rules.rules.world.maxHeartbeatGapMs)return;
    if(deltaMs===0)return;
    const copy=structuredClone(this.current),total=copy.world.foregroundRemainderMs+deltaMs;
    copy.world.requestedTick+=Math.floor(total/Rules.rules.world.tickMs);copy.world.foregroundRemainderMs=total%Rules.rules.world.tickMs;
    await this.commit(copy);await this.drain();
  });}
  public drainSlice(){return this.enqueue(async()=>{if(!this.paused)await this.drain();});}
  /** Headless simulation clock. The browser uses foreground elapsed milliseconds instead. */
  public advanceTicks(ticks:number){return this.enqueue(async()=>{worldInteger(ticks,0,10000000);if(this.paused)return;while(this.catchingUp&&!this.paused)await this.drain();const copy=structuredClone(this.current);copy.world.requestedTick+=ticks;await this.commit(copy);while(this.catchingUp&&!this.paused)await this.drain();});}
  private duration(c:InternalCommand){const r=Rules.rules.world;switch(c.kind){case'CPU_DECIDE':return r.decisionTicks;case'START_SPOT':case'RETURN_TOWN':case'BEGIN_BOSS':case'MOVE_FLOOR':return r.travelTicks;case'SELECT_NODE':case'COOK':case'RESOLVE_CHEST':return r.nodeTicks;case'CLAIM_QUEST':return r.reportTicks;case'COMBAT_OPERATION':case'SWITCH':case'RETREAT_BOSS':return r.combatOperationTicks;case'WAIT':return c.ticks;default:return r.townBatchTicks;}}
  private action(save:WorldSaveV3,p:WorldParty,command:InternalCommand,ticks=this.duration(command),clientCommandId?:string){
    if(p.pending)reject('BUSY');worldInteger(p.actionSeq+1);
    const seq=++p.actionSeq,action:WorldAction={id:`${save.world.id}/${p.id}/${seq}`,partyId:p.id,seq,due:save.world.tick+ticks,phase:command.kind==='CPU_DECIDE'?'DECISION':command.kind==='BEGIN_BOSS'?'ARRIVAL':['COMBAT_OPERATION','SWITCH','RETREAT_BOSS'].includes(command.kind)?'SETTLEMENT':'COMMAND',command:structuredClone(command)};
    if(clientCommandId){p.recentReceipts.push({clientCommandId,actionSeq:seq,status:ticks?'SCHEDULED':'SETTLED'});p.recentReceipts=p.recentReceipts.slice(-Rules.rules.world.maxRecentReceipts);}
    if(ticks){p.pending=action;p.status='BUSY';save.world.commandQueue.push(action);}return action;
  }
  private settle(p:WorldParty,a:WorldAction,code?:string){p.lastSettledActionSeq=a.seq;p.pending=undefined;p.status='IDLE';const r=p.recentReceipts.find(r=>r.actionSeq===a.seq);if(r){r.status=code?'REJECTED':'SETTLED';r.settledAt=a.due;if(code)r.code=code;}}
  private event(save:WorldSaveV3,p:WorldParty,kind:WorldEvent['kind'],a:WorldAction){const w=save.world,seq=++w.eventSeq,e={id:`${w.id}/EVENT/${seq}`,seq,tick:w.tick,partyId:p.id,floor:p.profile.currentActiveFloor,kind,causeActionId:a.id};w.recentEvents.push(e);w.recentEvents=w.recentEvents.slice(-Rules.rules.world.maxRecentEvents);return e;}
  private check(save:WorldSaveV3,p:WorldParty,g:GameRuntime,c:WorldCommand){
    const town=()=>{if(!g.atTown||g.combat)reject('NOT_IN_TOWN');};
    if(g.combat&&!['COMBAT_OPERATION','SWITCH','RETREAT_BOSS'].includes(c.kind))reject('BUSY');
    switch(c.kind){
      case'ACCEPT_QUEST':town();if(p.quests.instances[c.id])reject('QUEST_ALREADY_ACCEPTED');if(Object.values(p.quests.instances).filter(q=>q.status==='ACCEPTED').length>=Rules.rules.world.maxActiveQuests)reject('QUEST_LIMIT');if(!g.quests.views().find(q=>q.id===c.id)?.unlocked)reject('QUEST_NOT_OFFERED');break;
      case'CLAIM_QUEST':town();if(!g.quests.views().find(q=>q.id===c.id)?.ready)reject('QUEST_NOT_READY');break;
      case'START_SPOT':town();if(!g.progression.unlocked(SPOTS[c.spot])||c.depth!==undefined&&c.depth!==1&&!(c.spot===5&&(c.depth===8&&g.state.milestoneFlags&128||c.depth===15&&g.state.milestoneFlags&256)))reject('TARGET_UNAVAILABLE');break;
      case'SELECT_NODE':if(g.atTown||!g.routeCards().some(card=>card.node.id===c.nodeId))reject('TARGET_UNAVAILABLE');break;
      case'RETURN_TOWN':if(g.atTown||g.save.run.isAntiCrystalLocked)reject('TARGET_UNAVAILABLE');break;
      case'BEGIN_BOSS':if(save.world.bosses[g.floor].state!=='AVAILABLE')reject(save.world.bosses[g.floor].state==='ENGAGED'?'BOSS_BUSY':'TARGET_UNAVAILABLE');if(!(g.state.milestoneFlags&256)||g.quests.missingForBoss().length||g.save.run.pendingChest||g.save.run.pendingCamp||!g.atTown&&g.save.run.activeSpotId!==SPOTS[5])reject('PARTY_GATE_INCOMPLETE');break;
      case'MOVE_FLOOR':town();if(c.floor>p.profile.highestFloorReached&&(c.floor!==g.floor+1||c.floor>save.world.globalMaxOpenFloor||!(g.state.milestoneFlags&256)||g.quests.missingForBoss().length))reject('PARTY_GATE_INCOMPLETE');break;
      case'COMBAT_OPERATION':if(!g.combat)reject('TARGET_UNAVAILABLE');if(c.action){if(g.combat.nextActor()?.role!=='PLAYER'&&!(c.action.kind==='PARRY'&&g.combat.canPlayerParry))reject('NOT_PLAYER_TURN');if(c.action.kind==='PARRY'&&!g.combat.canPlayerParry)reject('TARGET_UNAVAILABLE');if(c.action.skillId&&!g.combat.canUseSkill(g.save.inventory.player,c.action.skillId,c.action.targetRow))reject('TARGET_UNAVAILABLE');}else if(p.controller==='HUMAN'&&p.mode==='STANDARD'&&g.combat.nextActor()?.role==='PLAYER')reject('MANUAL_ACTION_REQUIRED');break;
      case'SWITCH':if(!g.combat||g.combat.formation.switchCooldown||!g.combat.party.some(a=>g.combat!.formation.isFront(a)&&a.activePostDelay>0&&!!g.combat!.formation.responder(a,g.combat!.enemy)))reject('TARGET_UNAVAILABLE');break;
      case'RETREAT_BOSS':if(!g.combat||g.combat.enemy.definition.rank!=='FLOOR_BOSS'||g.combat.nextActor()?.role!=='PLAYER'||g.combat.finished)reject('TARGET_UNAVAILABLE');break;
      case'TOWN_BATCH':town();if(p.lastProcessedTownVisitSeq===p.townVisitSeq)reject('ALREADY_APPLIED');break;
      case'BUY_POTION':town();if(g.save.inventory.player.potions[c.potion]>=99||!Assets.afford(g.save.inventory.playerWallet,{col:Economy.col(g.floor,Economy.rules.potions[c.potion])}))reject('INSUFFICIENT_ASSETS');break;
      case'BUY_WEAPON':town();{const quote=g.market.stock.find(w=>w.id===c.id);if(!quote||!Assets.afford(g.save.inventory.playerWallet,{col:quote.price}))reject('INSUFFICIENT_ASSETS');}break;
      case'FORGE':town();{const w=g.ownedPlayerWeapons().find(w=>w.id===c.id);if(!w||w.plusLevel>=w.maxPlusLevel)reject('TARGET_UNAVAILABLE');const cost=Forge.getUpgradeRequirement(w.floor,w.plusLevel);if(!Assets.afford(g.save.inventory.playerWallet,{col:cost.col,[cost.oreType]:cost.oreCount}))reject('INSUFFICIENT_ASSETS');}break;
      case'EQUIP_WEAPON':town();if(!g.save.inventory.playerWeaponArsenal.some(w=>w.id===c.id))reject('TARGET_UNAVAILABLE');break;
      case'SELL_WEAPON':town();if(!g.save.inventory.playerWeaponArsenal.some(w=>w.id===c.id&&!w.sockets.some(Boolean)))reject('TARGET_UNAVAILABLE');break;
      case'ALLOCATE_STAT':town();if(p.profile.unallocatedStatPoints<1)reject('INSUFFICIENT_ASSETS');break;
      case'COOK':if(!p.run.pendingCamp||!Object.entries(Economy.meal(c.grade).cost).every(([k,v])=>(p.inventory.playerIngredients??Economy.emptyIngredients())[k as 'meat'|'herb'|'rabbit']>=v))reject('INSUFFICIENT_ASSETS');break;
      case'RESOLVE_CHEST':if(!p.run.pendingChest)reject('TARGET_UNAVAILABLE');break;
    }
  }
  private perform(save:WorldSaveV3,p:WorldParty,g:GameRuntime,c:WorldCommand,a:WorldAction){
    const beforeCombat=g.combat,beforeSpot=p.run.activeSpotId,beforeTown=g.atTown,beforeSealed=!!(g.state.milestoneFlags&2),beforeSerial=p.run.combatSerial;
    if(!beforeCombat)g.random.restoreState(Rules.seedFor(save.world.seed,c.kind==='RETURN_TOWN'||c.kind==='TOWN_BATCH'?'TOWN':'ENCOUNTER',p.id,g.floor,a.seq));
    switch(c.kind){
      case'ACCEPT_QUEST':new PartyQuestManager(g.save,f=>save.world.bosses[f].state==='DEFEATED').accept(c.id,save.world.tick*Rules.rules.world.tickMs);break;
      case'CLAIM_QUEST':g.claimQuest(c.id);this.event(save,p,'QUEST_CLAIMED',a);break;
      case'START_SPOT':g.startSpot(SPOTS[c.spot],c.depth);break;
      case'SELECT_NODE':g.chooseNode(g.routeCards().find(card=>card.node.id===c.nodeId)!.node.lane);break;
      case'RETURN_TOWN':g.returnToTown();break;
      case'TOWN_BATCH':g.returnToTown();p.lastProcessedTownVisitSeq=p.townVisitSeq;break;
      case'COMBAT_OPERATION':g.advanceOperation(c.action,!c.action&&(p.controller==='CPU'||p.mode==='STORY'));if(p.battleDriver)p.battleDriver.operationCount++;break;
      case'SWITCH':g.switch();if(p.battleDriver)p.battleDriver.operationCount++;break;
      case'RETREAT_BOSS':g.retreatBoss();break;
      case'MOVE_FLOOR':{
        const context=new PartyDomainContext(save,p);context.getFloor(c.floor);g.save.floors[c.floor-1]=p.floors[c.floor];
        p.profile.highestFloorReached=Math.max(p.profile.highestFloorReached,c.floor);g.moveFloor(c.floor);p.knowledge.knownFloors=[...new Set([...p.knowledge.knownFloors,c.floor])];this.event(save,p,'PARTY_ENTERED_FLOOR',a);break;
      }
      case'BUY_POTION':g.purchasePotion(c.potion);break;
      case'BUY_WEAPON':g.purchase(g.market.stock.find(w=>w.id===c.id)!);break;
      case'EQUIP_WEAPON':g.equip(c.id);break;
      case'SELL_WEAPON':g.sellWeapon(c.id);break;
      case'FORGE':{const w=g.ownedPlayerWeapons().find(w=>w.id===c.id)!;if(w.plusLevel>=5)p.planner.riskyForgeAttempts++;Forge.upgrade(w,p.inventory.playerWallet,g.random);g.refreshEquipment();break;}
      case'ALLOCATE_STAT':g.allocateStat(c.stat);p.planner.allocationCursor++;break;
      case'COOK':g.cook(c.grade);break;
      case'RESOLVE_CHEST':g.resolveChest(c.choice);break;
      case'WAIT':break;
      case'BEGIN_BOSS':reject('INTERNAL_BOSS_ARRIVAL_REQUIRED');
    }
    if(!beforeSealed&&g.state.milestoneFlags&2&&!save.world.bosses[g.floor].sealed){const boss=save.world.bosses[g.floor],e=this.event(save,p,'BOSS_SEALED',a);boss.sealed=true;boss.sealRecord={eventId:e.id,partyId:p.id,tick:save.world.tick};}
    if(beforeCombat&&beforeCombat!==g.combat){
      const won=beforeCombat.won&&p.inventory.player.hp>0,observation=p.knowledge.monsterObservations[`${g.floor}/${SPOTS.indexOf(beforeSpot)}`]??={wins:0,losses:0};if(c.kind!=='RETREAT_BOSS')observation[won?'wins':'losses']++;
      if(p.battleDriver?.boss){const boss=save.world.bosses[g.floor];if(boss.state!=='ENGAGED'||boss.partyId!==p.id||boss.encounterId!==p.battleDriver.encounterId)reject('INVALID_BOSS_OWNER');
        if(won){boss.state='DEFEATED';boss.defeatedAt=save.world.tick;boss.eventId=this.event(save,p,'BOSS_DEFEATED',a).id;save.world.globalMaxOpenFloor=Math.max(save.world.globalMaxOpenFloor,Math.min(100,g.floor+1));}
        else{boss.state='AVAILABLE';delete boss.partyId;delete boss.encounterId;delete boss.compiledDigest;}
      }
      delete p.battleDriver;
    }
    if(!beforeTown&&g.atTown){p.townVisitSeq++;p.lastProcessedTownVisitSeq=p.townVisitSeq;p.planner.riskyForgeAttempts=0;this.event(save,p,'PARTY_RETURNED',a);}
    this.namespaceAssets(save,p,a);
    if(g.combat&&(!p.battleDriver||p.run.combatSerial!==beforeSerial))p.battleDriver={encounterId:`${save.world.id}/${p.id}/${a.seq}/COMBAT/${p.run.combatSerial}`,operationCount:0,boss:g.combat.enemy.definition.rank==='FLOOR_BOSS'};
    g.checkpoint();
    if(g.atTown)for(const other of Object.values(save.parties))if(other!==p&&other.run.activeSpotId===SPOTS[0]&&other.profile.currentActiveFloor===p.profile.currentActiveFloor){
      for(const [observer,subject]of [[p,other],[other,p]])(observer.knowledge.knownParties??={})[subject.id]={observedAt:save.world.tick,floor:subject.profile.currentActiveFloor,name:subject.profile.playerName,level:subject.profile.playerLevel,weaponName:subject.inventory.playerEquippedWeapon.name,weaponPlus:subject.inventory.playerEquippedWeapon.plusLevel};
    }
    if(p.controller==='CPU'){p.journal=p.journal.slice(-64);for(const ally of p.inventory.allies)ally.actionDigestLog=ally.actionDigestLog.slice(-64);}
  }
  private namespaceAssets(save:WorldSaveV3,p:WorldParty,a:WorldAction){
    const weapons=[p.inventory.playerEquippedWeapon,...p.inventory.playerWeaponArsenal,...p.run.unappraisedLoot,...(p.inventory.playerOffHand?[p.inventory.playerOffHand]:[]),...(p.inventory.playerShieldArsenal??[]),...p.inventory.allies.flatMap(v=>[v.equippedWeapon,...v.pendingLoot]),...(p.inventory.recoveryParcels??[]).flatMap(v=>v.items)];
    const souls=[...p.inventory.playerSoulInventory,...p.inventory.allies.flatMap(v=>v.souls)],map=new Map<string,string>(),prefix=`${save.world.id}/${p.id}/`;
    [...weapons,...souls].forEach((v,i)=>{if(!v.id.startsWith(prefix)){const next=`${a.id}/ASSET/${i}`;map.set(v.id,next);v.id=next;}});
    for(const w of weapons)if('sockets'in w)w.sockets=w.sockets.map(id=>id?map.get(id)??id:null);
    if(p.profile.narrative)for(const [id,value]of Object.entries(p.profile.narrative.weaponLore))if(map.has(id)){p.profile.narrative.weaponLore[map.get(id)!]=value;delete p.profile.narrative.weaponLore[id];}
  }
  private continuation(save:WorldSaveV3,p:WorldParty,g:GameRuntime){
    if(p.pending)return;
    if(g.combat){
      if((p.battleDriver?.operationCount??0)>=Rules.rules.world.maxCombatOperationsPerEncounter)reject('SIMULATION_FAULT');
      if(p.controller==='CPU')this.action(save,p,{kind:'CPU_DECIDE'});
      else if(p.mode==='STORY')this.action(save,p,{kind:'COMBAT_OPERATION'});
      else if(g.combat.pauseAtCounterWindow()||g.combat.nextActor()?.role==='PLAYER')p.status='WAITING_INPUT';
      else this.action(save,p,{kind:'COMBAT_OPERATION'});
      g.checkpoint();
    }else if(p.controller==='CPU')this.action(save,p,{kind:'CPU_DECIDE'});
  }
  private async drain(){
    if(!this.work){
      const due=Math.min(...this.current.world.commandQueue.map(a=>a.due));
      if(due>this.requestedTick){if(this.tick<this.requestedTick){const copy=structuredClone(this.current);copy.world.tick=copy.world.requestedTick;await this.commit(copy);}return;}
      const copy=structuredClone(this.current);copy.world.tick=due;
      this.work={save:copy,events:copy.world.commandQueue.filter(a=>a.due===due).sort(order),cursor:0,arrivals:[]};
    }
    const work=this.work,save=work.save;let budget=Rules.rules.world.maxEventsPerSlice;
    while(work.cursor<work.events.length&&budget-->0){
      const a=work.events[work.cursor++],p=save.parties[a.partyId];
      save.world.commandQueue=save.world.commandQueue.filter(q=>q.id!==a.id);this.settle(p,a);
      const{context,g}=this.domain(save,p);
      try{
        if(a.command.kind==='CPU_DECIDE'){
          const c=CpuExpeditionPlanner.choose(save,p,g);this.check(save,p,g,c);
          if(['ACCEPT_QUEST','ALLOCATE_STAT'].includes(c.kind)){this.perform(save,p,g,c,a);this.continuation(save,p,g);}
          else this.action(save,p,c);
        }else if(a.command.kind==='BEGIN_BOSS')work.arrivals.push(a);
        else{this.check(save,p,g,a.command);this.perform(save,p,g,a.command,a);this.continuation(save,p,g);}
        context.synchronize();
      }catch(error){
        if(error instanceof WorldRuntimeError&&error.code!=='SIMULATION_FAULT'&&!error.code.startsWith('INVALID_')){
          p.planner.lastDiagnostic=error.code;const receipt=p.recentReceipts.find(r=>r.actionSeq===a.seq);if(receipt){receipt.status='REJECTED';receipt.code=error.code;}
          if(!p.pending&&p.controller==='CPU')this.action(save,p,{kind:'CPU_DECIDE'});
        }else{this.work=undefined;this.fault={actionId:a.id,message:error instanceof Error?error.message:String(error)};this.pauses.add('SIMULATION_FAULT');throw error;}
      }
    }
    if(work.cursor<work.events.length)return;
    this.resolveArrivals(save,work.arrivals);
    await this.commit(save);this.work=undefined;
  }
  private resolveArrivals(save:WorldSaveV3,arrivals:WorldAction[]){
    const groups=new Map<number,WorldAction[]>();for(const a of arrivals){const f=save.parties[a.partyId].profile.currentActiveFloor;groups.set(f,[...(groups.get(f)??[]),a]);}
    for(const [floor,actions]of groups){
      // Losing the contention consumes the journey and leaves the party at the door.
      for(const a of actions){const p=save.parties[a.partyId];if(p.run.activeSpotId===SPOTS[0])p.run.safeLootCount=p.run.unappraisedLoot.length;p.run.activeSpotId=SPOTS[5];p.run.currentDepth=SPOT_DEPTHS[5];}
      const boss=save.world.bosses[floor],eligible=actions.filter(a=>{const p=save.parties[a.partyId],{g}=this.domain(save,p);return boss.state==='AVAILABLE'&&!!(g.state.milestoneFlags&256)&&!g.quests.missingForBoss().length;}).sort((a,b)=>a.partyId.localeCompare(b.partyId));
      if(eligible.length){
        const seed=parseInt(sha256(canonicalJson([save.world.seed,floor,save.world.tick,boss.attemptSeq,eligible.map(a=>a.partyId)])).slice(0,8),16),winner=eligible[new SeededPRNG(seed).nextInt(0,eligible.length-1)],p=save.parties[winner.partyId],{context,g}=this.domain(save,p);
        boss.attemptSeq++;boss.lastContention={tick:save.world.tick,candidates:eligible.map(a=>a.partyId),winner:p.id,seed};
        g.random.restoreState(Rules.seedFor(save.world.seed,'ENCOUNTER',p.id,floor,winner.seq));g.startBoss();
        boss.state='ENGAGED';boss.partyId=p.id;boss.encounterId=`${winner.id}/BOSS/${boss.attemptSeq}`;boss.compiledDigest=sha256(canonicalJson(g.combat!.enemy.definition));p.battleDriver={encounterId:boss.encounterId,operationCount:0,boss:true};
        g.checkpoint();this.continuation(save,p,g);context.synchronize();
      }
      for(const a of actions)if(a.partyId!==boss.partyId){const p=save.parties[a.partyId],r=p.recentReceipts.find(r=>r.actionSeq===a.seq);if(r){r.status='REJECTED';r.code=boss.state==='DEFEATED'?'TARGET_UNAVAILABLE':'BOSS_BUSY';}if(p.controller==='CPU')this.action(save,p,{kind:'CPU_DECIDE'});}
    }
  }
}
