import {CardinalSwordSkillRules as Skills} from '@necromance/cardinal-engine';
import type {GameRuntime} from '@necromance/core-runtime';
type PreferenceStorage=Pick<Storage,'getItem'|'setItem'>;

/** Local UI preferences, kept separate from CTB, RNG and durable game progress. */
export class BattleQuickSkills {
 private profiles=new Map<number,Record<string,string[]>>();
 public saved=true;
 public constructor(private readonly storage?:PreferenceStorage){}
 private profile(g:GameRuntime){
  const seed=g.save.profile.masterSeed;if(!this.profiles.has(seed)){
   let value:Record<string,string[]>={};try{const raw=JSON.parse(this.storage?.getItem(`necromance-quick-skills-v1:${seed}`)??'{}');if(raw&&typeof raw==='object'&&!Array.isArray(raw))for(const [weapon,ids]of Object.entries(raw)){if(Array.isArray(ids)&&ids.length<=3&&ids.every(id=>typeof id==='string'&&Skills.find(id)?.weaponType===weapon)&&new Set(ids).size===ids.length)value[weapon]=ids;}}catch{}
   this.profiles.set(seed,value);
  }return this.profiles.get(seed)!;
 }
 private player(g:GameRuntime){return(g.combat?.party??g.party).find(a=>a.role==='PLAYER')!;}
 public available(g:GameRuntime){const p=this.player(g);return Skills.forWeapon(p.weaponType,g.combat?.skillRulesetVersion??Skills.version).filter(s=>s.unlockProf<=p.proficiency);}
 public slots(g:GameRuntime):(string|undefined)[]{
  const p=this.player(g),allowed=this.available(g).map(s=>s.skillId),stored=this.profile(g)[p.weaponType]??[],ids=stored.filter(id=>allowed.includes(id));for(const id of allowed)if(ids.length<3&&!ids.includes(id))ids.push(id);return Array.from({length:3},(_,i)=>ids[i]);
 }
 public assign(g:GameRuntime,slot:number,id:string){
  if(!Number.isInteger(slot)||slot<0||slot>2||!this.available(g).some(s=>s.skillId===id))return false;
  const p=this.player(g),slots=this.slots(g),other=slots.indexOf(id),previous=slots[slot];if(other>=0)slots[other]=previous;slots[slot]=id;this.profile(g)[p.weaponType]=slots.filter((id):id is string=>!!id);
  try{if(!this.storage)throw Error('Preference storage unavailable');this.storage.setItem(`necromance-quick-skills-v1:${g.save.profile.masterSeed}`,JSON.stringify(this.profile(g)));this.saved=true;}catch{this.saved=false;}return true;
 }
}
