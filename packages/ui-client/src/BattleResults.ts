import type {GameRuntime,CombatSession} from '@necromance/core-runtime';
import {canonicalJson,sha256,CardinalProgressionRules as Progression,SPOTS} from '@necromance/cardinal-engine';

type StoragePort=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
type Growth={id:string;name:string;level:number;xp:number;proficiency:number;skills:Record<string,number>};
type Assets={col:number;lowOre:number;midOre:number;highOre:number;soulDust:number;weapons:number;souls:number;meat:number;herb:number;rabbit:number};
interface Baseline {floor:number;members:Growth[];assets:Assets[];flags:number;unlocked:boolean[];points:number;highest:number;ready:string[];quests:{id:string;title:string;values:number[]}[];partial:boolean;enemies:{serial:number;name:string;rank:string}[]}
interface Entry {version:1;at:string;serial:number;completed:boolean;base:Baseline}
export interface BattleResult {
 id:string;floor:number;enemies:Baseline['enemies'];partial:boolean;
 members:(Growth&{beforeLevel:number;gainedXp:number;proficiencyGain:number;skillGains:{id:string;before:number;after:number}[];assets:Assets})[];
 points:number;milestones:string[];places:string[];quests:{id:string;title:string;ready:boolean;progress:string[]}[];nextFloor?:number;
}
const assets=(g:GameRuntime):Assets[]=>{
 const {inventory:i,run}=g.save,food=i.playerIngredients??{meat:0,herb:0,rabbit:0};
 return[{col:run.collectedCol,lowOre:run.collectedOres.lowOre,midOre:run.collectedOres.midOre,highOre:run.collectedOres.highOre,soulDust:i.playerWallet.soulDust,weapons:run.unappraisedLoot.length,souls:i.playerSoulInventory.length,...food},...i.allies.map(a=>({...a.wallet,weapons:a.pendingLoot.length,souls:a.souls.length,...(a.ingredients??{meat:0,herb:0,rabbit:0})}))];
};
const growth=(g:GameRuntime):Growth[]=>g.party.map(a=>({id:a.id,name:a.name,level:a.level,xp:a.experience??0,proficiency:a.proficiency,skills:{...a.skillMastery}}));
export function presentationStateSignature(g:GameRuntime){
 // Match the receipt to current gameplay state without hashing long story archives.
 const s=g.save;
 return sha256(canonicalJson(JSON.parse(JSON.stringify({account:s.profile.accountId,seed:s.profile.masterSeed,floor:g.floor,definition:g.floorDefinition?.definitionId,highest:s.profile.highestFloorReached,points:s.profile.unallocatedStatPoints,proficiency:s.profile.proficiencyMap,stance:s.profile.currentTacticsStance,run:s.run,party:g.party,equipment:[s.inventory.playerEquippedWeapon,s.inventory.playerOffHand,...s.inventory.allies.map(a=>a.equippedWeapon)],assets:assets(g),wallet:s.inventory.playerWallet,weapons:s.inventory.playerWeaponArsenal.map(w=>w.id),souls:[s.inventory.playerSoulInventory.map(a=>[a.id,a.rank]),...s.inventory.allies.map(a=>a.souls.map(v=>[v.id,v.rank]))],progress:g.state,quests:g.quests.enabled?g.quests.views().map(q=>({id:q.id,ready:q.ready,claimed:q.claimed,accepted:'accepted' in q?q.accepted:true,values:q.progress.map(p=>p.value)})):[]}))));
}
function baseline(g:GameRuntime):Baseline{return{floor:g.floor,members:growth(g),assets:assets(g),flags:g.state.milestoneFlags,unlocked:SPOTS.map(s=>g.progression.unlocked(s)),points:g.save.profile.unallocatedStatPoints,highest:g.save.profile.highestFloorReached,ready:g.quests.enabled?g.quests.views().filter(q=>q.ready).map(q=>q.id):[],quests:g.quests.enabled?g.quests.views().filter(q=>q.unlocked&&!q.claimed&&(!('accepted' in q)||q.accepted)).map(q=>({id:q.id,title:q.title,values:q.progress.map(p=>p.value)})):[],partial:(g.save.run.combatSnapshot?.actions??0)>0,enemies:[]};}
function valid(raw:unknown):raw is Entry{
 if(!raw||typeof raw!=='object')return false;const e=raw as Entry,b=e.base,n=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0,s=(v:unknown)=>typeof v==='string'&&v.length<=500;
 return e.version===1&&s(e.at)&&Number.isSafeInteger(e.serial)&&e.serial>0&&typeof e.completed==='boolean'&&!!b&&Number.isInteger(b.floor)&&b.floor>=1&&b.floor<=100&&n(b.flags)&&n(b.points)&&n(b.highest)&&typeof b.partial==='boolean'&&Array.isArray(b.members)&&b.members.length===4&&b.members.every(a=>s(a.id)&&s(a.name)&&Number.isInteger(a.level)&&a.level>=1&&a.level<=1000&&n(a.xp)&&n(a.proficiency)&&a.skills&&typeof a.skills==='object'&&!Array.isArray(a.skills)&&Object.keys(a.skills).length<=100&&Object.values(a.skills).every(n))&&Array.isArray(b.assets)&&b.assets.length===4&&b.assets.every(a=>a&&['col','lowOre','midOre','highOre','soulDust','weapons','souls','meat','herb','rabbit'].every(k=>n(a[k as keyof Assets])))&&Array.isArray(b.unlocked)&&b.unlocked.length===SPOTS.length&&b.unlocked.every(v=>typeof v==='boolean')&&Array.isArray(b.ready)&&b.ready.length<=100&&b.ready.every(s)&&Array.isArray(b.quests)&&b.quests.length<=100&&b.quests.every(q=>s(q.id)&&s(q.title)&&Array.isArray(q.values)&&q.values.length<=20&&q.values.every(n))&&Array.isArray(b.enemies)&&b.enemies.length<=10&&b.enemies.every(a=>Number.isSafeInteger(a.serial)&&a.serial>0&&s(a.name)&&['NORMAL','ELITE','SUB_BOSS','FLOOR_BOSS'].includes(a.rank));
}
/** Presentation-only receipts. Neither reward settlement nor the game save is written here. */
export class BattleResults {
 private entries=new Map<string,Entry|undefined>();
 constructor(private readonly storage?:StoragePort){}
 private key(g:GameRuntime){return`necromance-battle-result-v1:${g.save.profile.accountId}:${g.save.profile.masterSeed}`;}
 private entry(g:GameRuntime){const key=this.key(g);if(!this.entries.has(key)){let entry:Entry|undefined;try{const raw=this.storage?.getItem(key);if(raw&&raw.length<200000){const parsed=JSON.parse(raw);if(valid(parsed))entry=parsed;}}catch{}this.entries.set(key,entry);}return this.entries.get(key);}
 private put(g:GameRuntime,entry?:Entry){const key=this.key(g);this.entries.set(key,entry);try{if(entry)this.storage?.setItem(key,JSON.stringify(entry));else this.storage?.removeItem(key);}catch{}}
 public sync(g:GameRuntime){
  if(g.isAuthorityTrial)return;
  const at=presentationStateSignature(g);let entry=this.entry(g);
  if(entry?.at!==at||entry.base.floor!==g.floor||!entry.base.members.every((m,i)=>m.id===g.party[i]?.id)){entry=undefined;this.put(g);}
  if(g.combat&&!entry){const serial=g.save.run.combatSerial;if(!serial)return;entry={version:1,at,serial,completed:false,base:baseline(g)};this.put(g,entry);}
  return entry;
 }
 public begin(g:GameRuntime){const entry=this.sync(g);return g.combat&&!g.isAuthorityTrial&&entry?{entry,combat:g.combat,serial:g.save.run.combatSerial!,settled:g.save.run.lastSettledCombatSerial??0}:undefined;}
 public finish(g:GameRuntime,token:ReturnType<BattleResults['begin']>){
  if(!token){this.sync(g);return;}
  const {entry,combat,serial}=token;
  if(combat.won&&token.settled<serial&&(g.save.run.lastSettledCombatSerial??0)>=serial){
   if(!entry.base.enemies.some(e=>e.serial===serial))entry.base.enemies.push({serial,name:combat.enemy.name,rank:combat.enemy.definition.rank});
   entry.serial=g.save.run.combatSerial??serial;entry.completed=!g.combat;entry.at=presentationStateSignature(g);this.put(g,entry);
  }else if(g.combat===combat){entry.at=presentationStateSignature(g);this.put(g,entry);}else this.put(g);
 }
 public pending(g:GameRuntime):BattleResult|undefined{
  if(g.combat||g.isAuthorityTrial)return;const e=this.sync(g);if(!e?.completed||!e.base.enemies.length||e.serial!==g.save.run.combatSerial||(g.save.run.lastSettledCombatSerial??0)<e.serial)return;const b=e.base,now=assets(g),current=growth(g),views=g.quests.enabled?g.quests.views():[];
  return{id:`${g.save.profile.masterSeed}/${e.serial}`,floor:b.floor,enemies:b.enemies,partial:b.partial,members:current.map((a,i)=>{const before=b.members.find(m=>m.id===a.id)!;return{...a,beforeLevel:before.level,gainedXp:Math.max(0,Progression.cumulativeXp(a.level)+a.xp-Progression.cumulativeXp(before.level)-before.xp),proficiencyGain:Math.max(0,a.proficiency-before.proficiency),skillGains:Object.entries(a.skills).filter(([id,value])=>value>(before.skills[id]??0)).map(([id,after])=>({id,before:before.skills[id]??0,after})),assets:Object.fromEntries(Object.keys(now[i]).map(k=>[k,Math.max(0,now[i][k as keyof Assets]-b.assets[i][k as keyof Assets])])) as Assets};}),points:Math.max(0,g.save.profile.unallocatedStatPoints-b.points),milestones:g.progression.milestones().filter((q,i)=>(g.state.milestoneFlags&(1<<i))&&!(b.flags&(1<<i))).map(q=>q.name),places:SPOTS.flatMap((s,i)=>!b.unlocked[i]&&g.progression.unlocked(s)?[Object.values(g.ecosystem.context.spots)[i]]:[]),quests:views.flatMap(q=>{const old=b.quests.find(p=>p.id===q.id);if(!old||q.claimed||!q.progress.some((p,i)=>p.value>(old.values[i]??0))&&(!q.ready||b.ready.includes(q.id)))return[];return[{id:q.id,title:q.title,ready:q.ready,progress:q.progress.map(p=>`${p.label} ${Math.min(p.value,p.required)} / ${p.required}`)}];}),nextFloor:g.save.profile.highestFloorReached>b.highest?g.save.profile.highestFloorReached:undefined};
 }
 public dismiss(g:GameRuntime){this.put(g);}
}
