import {CardinalWorldRules as Rules,MASTER_PROVENANCE,AuthoredFloorResolver,canonicalJson,sha256} from '@necromance/cardinal-engine';
import {assertJsonData} from '../cloud/CloudCheckpoint.js';
import {decodeLocalSave} from '../store/LocalSaveCodec.js';
import {emptyFloorProgress} from '../store/GameSaveStore.js';
import {PartyDomainContext} from './PartyDomainContext.js';
import {validateWorldCommand} from './WorldCommandValidation.js';
import {AssetTransaction} from '../town/AssetTransaction.js';
import {WorldRuntimeError,worldInteger,type WorldSaveV3,type WorldCheckpointV2} from './WorldTypes.js';


export function validateWorldSave(save:WorldSaveV3,full=false):void{
  if(!save||save.version!==3||save.kind!=='COMPETITIVE')throw new WorldRuntimeError('UNKNOWN_RULESET');
  if(Object.keys(save).some(k=>!['version','kind','revision','accountId','humanPartyId','floorDefinitions','world','parties'].includes(k)))throw new WorldRuntimeError('UNKNOWN_RULESET');
  const w=save.world;if(!w||w.rulesDigest!==Rules.digest||w.masterDataDigest!==MASTER_PROVENANCE.masterDataDigest)throw new WorldRuntimeError('UNKNOWN_RULESET');
  worldInteger(save.accountId);worldInteger(save.revision);Rules.assertSeed(w.seed);
  if(!/^[A-Za-z0-9_-]{1,64}$/.test(w.id))throw new WorldRuntimeError('INVALID_STATE');
  for(const n of [w.tick,w.requestedTick,w.foregroundRemainderMs,w.eventSeq])worldInteger(n);
  if(w.tick>w.requestedTick||w.foregroundRemainderMs>=Rules.rules.world.tickMs)throw new WorldRuntimeError('INVALID_CLOCK');
  worldInteger(w.globalMaxOpenFloor,1,100);
  if(!save.parties||!Array.isArray(w.commandQueue)||!Array.isArray(w.recentEvents)||w.recentEvents.length>Rules.rules.world.maxRecentEvents)throw new WorldRuntimeError('INVALID_STATE');
  const parties=Object.values(save.parties);Rules.assertPopulation(parties.length-1);
  if(save.humanPartyId!=='P0000'||parties.filter(p=>p.controller==='HUMAN').length!==1||save.parties.P0000?.controller!=='HUMAN')throw new WorldRuntimeError('INVALID_OWNER');
  const eventKinds=['BOSS_SEALED','BOSS_DEFEATED','PARTY_RETURNED','QUEST_CLAIMED','PARTY_ENTERED_FLOOR'];
  for(const e of w.recentEvents){
    if(!e||!save.parties[e.partyId]||!eventKinds.includes(e.kind)||e.id!==`${w.id}/EVENT/${e.seq}`||typeof e.causeActionId!=='string'||!e.causeActionId.startsWith(`${w.id}/${e.partyId}/`))throw new WorldRuntimeError('INVALID_EVENT');
    worldInteger(e.seq,1,w.eventSeq);worldInteger(e.tick,0,w.tick);worldInteger(e.floor,1,100);
  }
  AuthoredFloorResolver.validate(save.floorDefinitions);
  const queued=new Map(w.commandQueue.map(a=>[a.partyId,a]));if(queued.size!==w.commandQueue.length||queued.size>parties.length||[...queued.keys()].some(id=>!save.parties[id]))throw new WorldRuntimeError('INVALID_QUEUE');
  const actors=new Set<string>(),assets=new Set<string>();
  for(const [id,p] of Object.entries(save.parties)){
    if(p.id!==id||!/^P\d{4}$/.test(id)||!['HUMAN','CPU'].includes(p.controller)||!Object.hasOwn(Rules.rules.policies,p.policyId))throw new WorldRuntimeError('INVALID_PARTY');Rules.assertMode(p.mode);
    if(p.controller==='CPU'&&p.mode!=='STANDARD'||p.quests.partyId!==id||p.quests.mode!==p.mode||p.quests.worldId!==w.id)throw new WorldRuntimeError('INVALID_OWNER');
    worldInteger(p.actionSeq);worldInteger(p.lastSettledActionSeq);worldInteger(p.townVisitSeq);worldInteger(p.lastProcessedTownVisitSeq,-1,p.townVisitSeq);worldInteger(p.planner.allocationCursor);worldInteger(p.planner.riskyForgeAttempts);
    if(!p.knowledge||!Array.isArray(p.knowledge.knownFloors)||new Set(p.knowledge.knownFloors).size!==p.knowledge.knownFloors.length||!p.knowledge.monsterObservations||Array.isArray(p.knowledge.monsterObservations)||Object.keys(p.knowledge.monsterObservations).length>600)throw new WorldRuntimeError('INVALID_KNOWLEDGE');
    p.knowledge.knownFloors.forEach(f=>worldInteger(f,1,p.profile.highestFloorReached));
    for(const [key,o]of Object.entries(p.knowledge.monsterObservations)){if(!/^\d{1,3}\/[0-5]$/.test(key)||!o)throw new WorldRuntimeError('INVALID_KNOWLEDGE');worldInteger(o.wins);worldInteger(o.losses);}
    if(p.knowledge.knownParties!==undefined){
      if(!p.knowledge.knownParties||Array.isArray(p.knowledge.knownParties)||Object.keys(p.knowledge.knownParties).length>=parties.length)throw new WorldRuntimeError('INVALID_KNOWLEDGE');
      for(const [subject,r]of Object.entries(p.knowledge.knownParties)){if(!save.parties[subject]||subject===p.id||!r||typeof r.name!=='string'||typeof r.weaponName!=='string'||r.name.length>64||r.weaponName.length>512)throw new WorldRuntimeError('INVALID_KNOWLEDGE');worldInteger(r.observedAt,0,w.tick);worldInteger(r.floor,1,100);worldInteger(r.level,1,1000);worldInteger(r.weaponPlus,0,15);}
    }
    if(p.lastSettledActionSeq>p.actionSeq||!Array.isArray(p.recentReceipts)||p.recentReceipts.length>Rules.rules.world.maxRecentReceipts)throw new WorldRuntimeError('INVALID_RECEIPT');
    if(!['IDLE','BUSY','WAITING_INPUT'].includes(p.status)||new Set(p.recentReceipts.map(r=>r?.clientCommandId)).size!==p.recentReceipts.length)throw new WorldRuntimeError('INVALID_RECEIPT');
    for(const r of p.recentReceipts){if(!r||typeof r.clientCommandId!=='string'||!/^[A-Za-z0-9_/-]{1,128}$/.test(r.clientCommandId)||!['SCHEDULED','SETTLED','REJECTED'].includes(r.status))throw new WorldRuntimeError('INVALID_RECEIPT');worldInteger(r.actionSeq,1,p.actionSeq);if(r.settledAt!==undefined)worldInteger(r.settledAt,0,w.tick);if(r.status==='SCHEDULED'&&p.pending?.seq!==r.actionSeq)throw new WorldRuntimeError('INVALID_RECEIPT');}
    const q=queued.get(id);if(!!q!==!!p.pending||q&&canonicalJson(q)!==canonicalJson(p.pending))throw new WorldRuntimeError('INVALID_QUEUE');
    if(q){
      if(q.id!==`${w.id}/${id}/${q.seq}`||q.seq!==p.actionSeq||q.seq<=p.lastSettledActionSeq||q.partyId!==id||p.status!=='BUSY')throw new WorldRuntimeError('INVALID_QUEUE');worldInteger(q.due,w.tick+1,w.tick+60);
      if(q.command.kind==='CPU_DECIDE'){if(p.controller!=='CPU')throw new WorldRuntimeError('INVALID_QUEUE');}else validateWorldCommand(q.command);
      const phase=q.command.kind==='CPU_DECIDE'?'DECISION':q.command.kind==='BEGIN_BOSS'?'ARRIVAL':['COMBAT_OPERATION','SWITCH','RETREAT_BOSS'].includes(q.command.kind)?'SETTLEMENT':'COMMAND';if(q.phase!==phase)throw new WorldRuntimeError('INVALID_QUEUE');
    }
    else if(p.status==='BUSY'||p.lastSettledActionSeq!==p.actionSeq)throw new WorldRuntimeError('INVALID_QUEUE');
    if(!p.floors||!p.floors[p.profile.currentActiveFloor]||Object.keys(p.floors).length>100||p.profile.highestFloorReached>w.globalMaxOpenFloor)throw new WorldRuntimeError('INVALID_FLOORS');
    for(const [key,f] of Object.entries(p.floors)){
      worldInteger(f.floorNumber,1,p.profile.highestFloorReached);if(key!==String(f.floorNumber)||f.spotExplorePct.length!==6||f.spotExplorePct.some(v=>!Number.isFinite(v)||v<0||v>100)||f.floorNumber>p.profile.highestFloorReached)throw new WorldRuntimeError('INVALID_FLOORS');
      worldInteger(f.milestoneFlags,0,1023);for(const v of Object.values(f.counters))worldInteger(v);
    }
    const members=[p.inventory.player,...p.inventory.allies.map(a=>a.actor)];if(members.length!==4)throw new WorldRuntimeError('INVALID_OWNER');
    for(const a of members){if(!a.id.startsWith(`${id}/`)||actors.has(a.id))throw new WorldRuntimeError('INVALID_OWNER');actors.add(a.id);}
    [p.inventory.playerWallet,...p.inventory.allies.map(a=>a.wallet)].forEach(wallet=>AssetTransaction.assertWallet(wallet));
    const items=[p.inventory.playerEquippedWeapon,...p.inventory.playerWeaponArsenal,...p.run.unappraisedLoot,...(p.inventory.playerShieldArsenal??[]),...(p.inventory.playerOffHand?[p.inventory.playerOffHand]:[]),...p.inventory.playerSoulInventory,...p.inventory.allies.flatMap(a=>[a.equippedWeapon,...a.pendingLoot,...a.souls]),...(p.inventory.recoveryParcels??[]).flatMap(p=>p.items)];
    for(const a of items){if(typeof a.id!=='string'||!a.id.startsWith(`${w.id}/${id}/`)||assets.has(a.id))throw new WorldRuntimeError('INVALID_ASSET_OWNER');assets.add(a.id);}
    const s=p.run.combatSnapshot;
    if(!!s!==!!p.battleDriver||s&&(canonicalJson(s.party)!==canonicalJson(members)||p.battleDriver!.boss!==(s.enemy.definition.rank==='FLOOR_BOSS')))throw new WorldRuntimeError('INVALID_COMBAT_BINDING');
    if(p.battleDriver){worldInteger(p.battleDriver.operationCount,0,Rules.rules.world.maxCombatOperationsPerEncounter);if(!p.battleDriver.encounterId.startsWith(`${w.id}/${id}/`))throw new WorldRuntimeError('INVALID_COMBAT_BINDING');}
    if(full){
      const context=new PartyDomainContext(save,p),view=structuredClone(context.save);
      // Reuse the complete legacy inventory and combat validators on a disposable view.
      // These unvisited defaults are never installed in the world or stored per CPU.
      view.floors=Array.from({length:100},(_,i)=>view.floors[i]??emptyFloorProgress(i+1));
      decodeLocalSave(view);
    }
  }
  if(Object.keys(w.bosses).length!==100)throw new WorldRuntimeError('INVALID_BOSS');
  let open=1;
  for(let floor=1;floor<=100;floor++){
    const b=w.bosses[floor];if(!b||!['AVAILABLE','ENGAGED','DEFEATED'].includes(b.state)||typeof b.sealed!=='boolean')throw new WorldRuntimeError('INVALID_BOSS');worldInteger(b.attemptSeq);
    if(b.sealed!==!!b.sealRecord)throw new WorldRuntimeError('INVALID_BOSS');
    if(b.sealRecord&&(!save.parties[b.sealRecord.partyId]||!(save.parties[b.sealRecord.partyId].floors[floor]?.milestoneFlags&2)))throw new WorldRuntimeError('INVALID_BOSS');
    if(b.state!=='AVAILABLE'){
      const p=save.parties[b.partyId??''];if(!p||!b.encounterId||!b.compiledDigest)throw new WorldRuntimeError('INVALID_BOSS_OWNER');
      if(b.state==='ENGAGED'&&(p.battleDriver?.encounterId!==b.encounterId||!p.battleDriver.boss||p.profile.currentActiveFloor!==floor||!p.run.combatSnapshot||sha256(canonicalJson(p.run.combatSnapshot.enemy.definition))!==b.compiledDigest))throw new WorldRuntimeError('INVALID_BOSS_OWNER');
      if(b.state==='DEFEATED'){if(p.floors[floor]?.bossRoomState!==2||!b.eventId)throw new WorldRuntimeError('INVALID_BOSS_OWNER');worldInteger(b.defeatedAt,0,w.tick);open=Math.max(open,Math.min(100,floor+1));}
    }
    if(floor>open&&b.state!=='AVAILABLE')throw new WorldRuntimeError('INVALID_WORLD_GATE');
  }
  if(open!==w.globalMaxOpenFloor)throw new WorldRuntimeError('INVALID_WORLD_GATE');
  for(const p of parties)if(p.battleDriver?.boss&&w.bosses[p.profile.currentActiveFloor].encounterId!==p.battleDriver.encounterId)throw new WorldRuntimeError('INVALID_BOSS_OWNER');
}
export function decodeWorldSave(input:unknown):{save:WorldSaveV3;migrated:false;notes:string[]}{
  const bytes=new TextEncoder().encode(JSON.stringify(input)).byteLength;if(bytes>Rules.rules.world.maxLocalBytes)throw new WorldRuntimeError('SAVE_TOO_LARGE');
  assertJsonData(JSON.parse(JSON.stringify(input)),0,{nodes:0},{maxNodes:2000000,maxDepth:50,maxStringLength:8*1024*1024});
  const save=structuredClone(input) as WorldSaveV3;validateWorldSave(save,true);return{save,migrated:false,notes:[]};
}
export function createWorldCheckpoint(save:WorldSaveV3):WorldCheckpointV2{const result=decodeWorldSave(save).save;return{schemaVersion:2,saveVersion:3,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,worldRulesDigest:Rules.digest,save:result};}
export function restoreWorldCheckpoint(input:WorldCheckpointV2){if(input.schemaVersion!==2||input.saveVersion!==3||input.masterDataDigest!==MASTER_PROVENANCE.masterDataDigest||input.worldRulesDigest!==Rules.digest)throw new WorldRuntimeError('UNKNOWN_RULESET');return decodeWorldSave(input.save).save;}
