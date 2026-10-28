import { CardinalFloorScaler,canonicalJson } from '@necromance/cardinal-engine';
import { emptyFloorProgress, type GameSave, type FloorProgress } from '../store/GameSaveStore.js';
import type { WorldParty, WorldSaveV3 } from './WorldTypes.js';

/** A live domain view, not a copied legacy save. Only visited floors have array entries. */
export class PartyDomainContext {
  public readonly save:GameSave;
  private profileView!:GameSave['profile'];
  private floorView:FloorProgress[]=new Array(100);
  constructor(public readonly world:WorldSaveV3,public readonly party:WorldParty){
    this.rebuildProfile();this.rebuildFloors();this.getFloor(party.profile.currentActiveFloor);
    const context=this;
    this.save={version:2,
      get profile(){return context.profileView;},set profile(value){const {accountId,masterSeed,floorDefinitions,partyQuests,...profile}=value;context.party.profile=profile;if(partyQuests)context.party.quests=partyQuests;context.rebuildProfile();},
      get inventory(){return party.inventory;},set inventory(value){party.inventory=value;},
      get run(){return party.run;},set run(value){party.run=value;},
      get journal(){return party.journal;},set journal(value){party.journal=value;},
      get floors(){return context.floorView;},set floors(value){party.floors=Object.fromEntries(value.filter(Boolean).map(f=>[String(f.floorNumber),f]));context.rebuildFloors();},
    };
  }
  private rebuildProfile(){
    const view={} as GameSave['profile'];
    const optional=['narrative','counterSupport','campaignRulesetVersion','authority','authorityTrial','authorityTrialAttemptSerial','hiddenTrialMapPurchased','telemetryRulesetVersion','flawlessLateWins'];
    for(const key of new Set([...Object.keys(this.party.profile),...optional]))Object.defineProperty(view,key,{enumerable:true,configurable:true,get:()=>Reflect.get(this.party.profile,key),set:value=>Reflect.set(this.party.profile,key,value)});
    Object.defineProperties(view,{
      accountId:{enumerable:true,get:()=>this.world.accountId,set:value=>{if(value!==this.world.accountId)throw new Error('World account is immutable');}},masterSeed:{enumerable:true,get:()=>this.world.world.seed,set:value=>{if(value!==this.world.world.seed)throw new Error('World seed is immutable');}},
      floorDefinitions:{enumerable:true,get:()=>this.world.floorDefinitions,set:value=>{if(canonicalJson(value)!==canonicalJson(this.world.floorDefinitions))throw new Error('World floor definitions are immutable');}},
      partyQuests:{enumerable:true,get:()=>this.party.quests,set:value=>{this.party.quests=value;}},
    });this.profileView=view;
  }
  private rebuildFloors(){this.floorView=new Array(100);for(const f of Object.values(this.party.floors))this.floorView[f.floorNumber-1]=f;}
  public getFloor(floor:number){CardinalFloorScaler.assertFloor(floor);const value=this.party.floors[floor]??=emptyFloorProgress(floor);this.floorView[floor-1]=value;return value;}
  public getFloorDefinition(floor:number){return this.world.floorDefinitions.find(d=>d.floor===floor);}
  public synchronize(){
    for(const key of Object.keys(this.party.profile))if(!Object.hasOwn(this.profileView,key))Reflect.deleteProperty(this.party.profile,key);
    for(const key of Object.keys(this.profileView))if(!['accountId','masterSeed','floorDefinitions','partyQuests'].includes(key))Reflect.set(this.party.profile,key,Reflect.get(this.profileView,key));
  }
}
