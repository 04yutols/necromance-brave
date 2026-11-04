import type {GameRuntime} from '@necromance/core-runtime';
import {SPOTS} from '@necromance/cardinal-engine';
import {presentationStateSignature} from './BattleResults.js';

type StoragePort=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
interface Journey {floor:number;progress:number[];unlocked:boolean[];highest:number;partial:boolean}
interface AllyBefore {id:string;name:string;weaponId:string;weaponName:string;plus:number;sockets:string;hpPotions:number;cleanse:number}
interface BeforeReturn {col:number;ores:{lowOre:number;midOre:number;highOre:number};loot:string[];allies:AllyBefore[];parcels:string[]}
export interface ReturnReport {id:string;floor:number;emergency:boolean;partial:boolean;col:number;ores:BeforeReturn['ores'];loot:string[];allies:(AllyBefore&{changedWeapon:boolean;changedPlus:boolean;changedSouls:boolean;hpRefilled:number;cleanseRefilled:number})[];progress:{spot:number;before:number;after:number}[];places:number[];nextFloor?:number;unrecovered:number}
interface Entry {version:1;at:string;journey:Journey;report?:ReturnReport}
const nonnegative=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const string=(v:unknown)=>typeof v==='string'&&v.length<=1000;
const strings=(v:unknown):v is string[]=>Array.isArray(v)&&v.length<=10000&&v.every(string);
const allyValid=(a:AllyBefore)=>a&&[a.id,a.name,a.weaponId,a.weaponName,a.sockets].every(string)&&[a.plus,a.hpPotions,a.cleanse].every(nonnegative);
function valid(raw:unknown):raw is Entry{
 if(!raw||typeof raw!=='object')return false;const e=raw as Entry,j=e.journey,r=e.report;
 return e.version===1&&string(e.at)&&j&&Number.isInteger(j.floor)&&j.floor>=1&&j.floor<=100&&Array.isArray(j.progress)&&j.progress.length===SPOTS.length&&j.progress.every(v=>nonnegative(v)&&v<=100)&&Array.isArray(j.unlocked)&&j.unlocked.length===SPOTS.length&&j.unlocked.every(v=>typeof v==='boolean')&&Number.isInteger(j.highest)&&j.highest>=1&&j.highest<=100&&typeof j.partial==='boolean'&&(!r||string(r.id)&&r.floor===j.floor&&typeof r.emergency==='boolean'&&typeof r.partial==='boolean'&&nonnegative(r.col)&&r.ores&&Object.values(r.ores).every(nonnegative)&&['lowOre','midOre','highOre'].every(k=>nonnegative(r.ores[k as keyof typeof r.ores]))&&strings(r.loot)&&Array.isArray(r.allies)&&r.allies.length===3&&r.allies.every(a=>allyValid(a)&&typeof a.changedWeapon==='boolean'&&typeof a.changedPlus==='boolean'&&typeof a.changedSouls==='boolean'&&nonnegative(a.hpRefilled)&&nonnegative(a.cleanseRefilled))&&Array.isArray(r.progress)&&r.progress.length<=SPOTS.length&&r.progress.every(p=>p&&Number.isInteger(p.spot)&&p.spot>0&&p.spot<SPOTS.length&&nonnegative(p.before)&&p.before<=100&&nonnegative(p.after)&&p.after<=100)&&Array.isArray(r.places)&&r.places.length<=SPOTS.length&&r.places.every(p=>Number.isInteger(p)&&p>=0&&p<SPOTS.length)&&nonnegative(r.unrecovered)&&(r.nextFloor===undefined||Number.isInteger(r.nextFloor)&&r.nextFloor>r.floor&&r.nextFloor<=100));
}
function journey(g:GameRuntime,partial:boolean):Journey{return{floor:g.floor,progress:[...g.state.spotExplorePct],unlocked:SPOTS.map(s=>g.progression.unlocked(s)),highest:g.save.profile.highestFloorReached,partial};}
function allies(g:GameRuntime):AllyBefore[]{return g.save.inventory.allies.map(a=>({id:a.actor.id,name:a.actor.name,weaponId:a.equippedWeapon.id,weaponName:a.equippedWeapon.name,plus:a.equippedWeapon.plusLevel,sockets:JSON.stringify(a.equippedWeapon.sockets.map(id=>id?[id,a.souls.find(s=>s.id===id)?.rank??0]:null)),hpPotions:a.actor.potions.hp,cleanse:a.actor.potions.cleanse}));}
function beforeReturn(g:GameRuntime):BeforeReturn{return{col:g.save.run.collectedCol,ores:{...g.save.run.collectedOres},loot:g.save.run.unappraisedLoot.map(w=>w.id),allies:allies(g),parcels:(g.save.inventory.recoveryParcels??[]).map(p=>p.id)};}
/** Read-only presentation of the existing town transaction and the recorded expedition. */
export class ReturnReports {
 private entries=new Map<string,Entry|undefined>();
 constructor(private readonly storage?:StoragePort){}
 private key(g:GameRuntime){return`necromance-return-report-v1:${g.save.profile.accountId}:${g.save.profile.masterSeed}`;}
 private entry(g:GameRuntime){const key=this.key(g);if(!this.entries.has(key)){let entry:Entry|undefined;try{const text=this.storage?.getItem(key);if(text&&text.length<=300000){const parsed=JSON.parse(text);if(valid(parsed))entry=parsed;}}catch{}this.entries.set(key,entry);}return this.entries.get(key);}
 private put(g:GameRuntime,entry?:Entry){this.entries.set(this.key(g),entry);try{if(entry)this.storage?.setItem(this.key(g),JSON.stringify(entry));else this.storage?.removeItem(this.key(g));}catch{}}
 public sync(g:GameRuntime){
  if(g.isAuthorityTrial)return;const at=presentationStateSignature(g);let e=this.entry(g);
  if(e&&(e.at!==at||e.journey.floor!==g.floor||e.report&&!e.report.allies.every((a,i)=>a.id===g.save.inventory.allies[i]?.actor.id))){e=undefined;this.put(g);}
  if(!e&&!g.atTown){e={version:1,at,journey:journey(g,true)};this.put(g,e);}return e;
 }
 public begin(g:GameRuntime,action:string){
  if(g.isAuthorityTrial)return;let e=this.sync(g);
  if(e?.report&&['navigate','town-tab','next-floor'].includes(action)){this.dismiss(g);e=undefined;}
  return{journey:e?.journey??journey(g,!g.atTown),before:g.atTown?undefined:beforeReturn(g),manual:action==='return'};
 }
 public finish(g:GameRuntime,token:ReturnType<ReturnReports['begin']>){
  if(g.isAuthorityTrial)return;
  if(token?.before&&g.atTown&&!g.combat){
   const b=token.before,j=token.journey,current=allies(g),ids=new Set(g.save.inventory.playerWeaponArsenal.map(w=>w.id));
   const report:ReturnReport={id:`${g.save.profile.masterSeed}/${g.save.run.combatSerial??0}/${g.save.run.randomState??0}`,floor:g.floor,emergency:!token.manual,partial:j.partial,col:b.col,ores:b.ores,loot:b.loot.filter(id=>ids.has(id)),allies:current.map((a,i)=>({...b.allies[i],changedWeapon:a.weaponId!==b.allies[i].weaponId,changedPlus:a.plus!==b.allies[i].plus,changedSouls:a.sockets!==b.allies[i].sockets,hpRefilled:Math.max(0,a.hpPotions-b.allies[i].hpPotions),cleanseRefilled:Math.max(0,a.cleanse-b.allies[i].cleanse)})),progress:g.state.spotExplorePct.flatMap((value,spot)=>spot>0&&value!==j.progress[spot]?[{spot,before:j.progress[spot],after:value}]:[]),places:SPOTS.flatMap((s,i)=>!j.unlocked[i]&&g.progression.unlocked(s)?[i]:[]),nextFloor:g.save.profile.highestFloorReached>j.highest?g.save.profile.highestFloorReached:undefined,unrecovered:(g.save.inventory.recoveryParcels??[]).filter(p=>!b.parcels.includes(p.id)).reduce((n,p)=>n+p.items.length,0)};
   this.put(g,{version:1,at:presentationStateSignature(g),journey:j,report});return;
  }
  if(token&&!g.atTown){this.put(g,{version:1,at:presentationStateSignature(g),journey:token.journey});return;}
  this.sync(g);
 }
 public pending(g:GameRuntime){if(!g.atTown||g.combat||g.isAuthorityTrial)return;return this.sync(g)?.report;}
 public dismiss(g:GameRuntime){this.put(g);}
}
