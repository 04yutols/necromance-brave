import {CardinalAdventurerGenerator,CardinalWorldRules as Rules,MASTER_PROVENANCE,SeededPRNG,CardinalTownEconomyGenerator,WEAPON_ROTATION_TABLE,type AuthoredFloorDefinition,type WorldMode} from '@necromance/cardinal-engine';
import {createGameSave} from '../store/GameSaveStore.js';
import {PartyQuestManager} from '../dungeon/PartyQuestManager.js';
import {GameRuntime} from '../GameRuntime.js';
import {PartyDomainContext} from './PartyDomainContext.js';
import type{WorldSaveV3,WorldParty} from './WorldTypes.js';

export function createWorldSave(accountId:number,options:{cpuParties?:number;mode?:WorldMode;floorDefinitions?:AuthoredFloorDefinition[];worldId?:string}={}):WorldSaveV3{
  const seed=SeededPRNG.computeDeterministicSeed(accountId,1,0),roster=CardinalAdventurerGenerator.generate(seed,options.cpuParties,options.mode);
  const id=options.worldId??crypto.randomUUID();if(!/^[A-Za-z0-9_-]{1,64}$/.test(id))throw new Error('Invalid world identity');
  const save:WorldSaveV3={version:3,kind:'COMPETITIVE',revision:0,accountId,humanPartyId:'P0000',floorDefinitions:structuredClone(options.floorDefinitions??[]),parties:{},world:{id,seed,rulesDigest:Rules.digest,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,tick:0,requestedTick:0,foregroundRemainderMs:0,globalMaxOpenFloor:1,eventSeq:0,recentEvents:[],bosses:Object.fromEntries(Array.from({length:100},(_,i)=>[String(i+1),{state:'AVAILABLE' as const,sealed:false,attemptSeq:0}])),commandQueue:[]}};
  for(const entry of roster.parties){
    const initial=createGameSave(accountId,entry.members[0].name,{campaign:true,initialFloors:[1]});
    const {accountId:_,masterSeed:__,floorDefinitions:___,partyQuests:____,...profile}=initial.profile;
    const party:WorldParty={id:entry.id,controller:entry.controller,mode:entry.mode,policyId:entry.policyId,profile,inventory:initial.inventory,run:initial.run,journal:[],floors:{'1':initial.floors[0]},quests:PartyQuestManager.initialize(entry.id,entry.mode,id),actionSeq:0,lastSettledActionSeq:0,status:'IDLE',recentReceipts:[],townVisitSeq:0,lastProcessedTownVisitSeq:-1,planner:{riskyForgeAttempts:0,allocationCursor:0},knowledge:{monsterObservations:{},knownFloors:[1]}};
    const stock=CardinalTownEconomyGenerator.generateTownMarketAndRecipes(1,0,seed).stock;
    party.inventory.playerEquippedWeapon=structuredClone(stock.find(w=>w.rarity==='COMMON'&&w.weaponType===entry.initialWeaponType)!);
    [party.inventory.player,...party.inventory.allies.map(a=>a.actor)].forEach((a,i)=>{a.id=entry.members[i].id;a.name=entry.members[i].name;});
    party.profile.playerName=entry.members[0].name;
    const stance={CAUTIOUS:'DEFENSE_HEAL',EXPLORER:'ACTIVE_SWITCH',BUILDER:'HATE_DIVERT',CHALLENGER:'FOCUS_ASSAULT'} as const;
    if(party.controller==='CPU')party.profile.currentTacticsStance=stance[party.policyId];
    party.run.formationSlots=[party.inventory.player.id,party.inventory.allies[1].actor.id,party.inventory.allies[0].actor.id,party.inventory.allies[2].actor.id];
    const weapons=[party.inventory.playerEquippedWeapon,...party.inventory.allies.map(a=>a.equippedWeapon)];
    weapons.forEach((w,i)=>{w.id=`${id}/${entry.id}/INITIAL/WEAPON/${i}`;});
    save.parties[entry.id]=party;
    const context=new PartyDomainContext(save,party),runtime=new GameRuntime(context.save);
    runtime.refreshEquipment();context.synchronize();
    if(entry.controller==='CPU'){
      const action={id:`${id}/${entry.id}/1`,partyId:entry.id,seq:1,due:Rules.rules.world.decisionTicks+entry.initialDecisionOffset,phase:'DECISION' as const,command:{kind:'CPU_DECIDE' as const}};
      party.actionSeq=1;party.pending=action;party.status='BUSY';save.world.commandQueue.push(action);
    }
  }
  for(const p of Object.values(save.parties))p.knowledge.knownParties=Object.fromEntries(Object.values(save.parties).filter(other=>other!==p).map(other=>[other.id,{observedAt:0,floor:1,name:other.profile.playerName,level:1,weaponName:other.inventory.playerEquippedWeapon.name,weaponPlus:0}]));
  return save;
}
