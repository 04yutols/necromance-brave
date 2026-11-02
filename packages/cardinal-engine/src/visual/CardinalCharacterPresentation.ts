import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import type {WeaponCategory} from '../weapons/CardinalUniqueGenerator.js';
import type {WeaponRarity} from '../scaling/CardinalFloorScaler.js';
import {CardinalVisualGenerator,type VisualEquipment} from './CardinalVisualGenerator.js';
import {CardinalCombatPresentation,type CombatPresentationRecipe,type CombatPresentationOptions} from './CardinalCombatPresentation.js';
import {CardinalSwordStudy,type SwordRig} from './CardinalSwordStudy.js';
import {createCombatRig} from './CardinalCombatRigFactory.js';
import {CardinalPixelStudio,type StudioCatalog,STUDIO_POSES} from './CardinalPixelStudio.js';
import {PIXEL_WEAPONS,type PixelWeapon} from './CardinalPixelPilot.js';
import {CardinalSkillDirector,type SignatureSkill} from './CardinalSkillDirector.js';
import {characterEquipment,healerParts,CHARACTER_WEAPONS,CHARACTER_PARTS_VERSION,CHARACTER_READABLE_PARTS_VERSION} from './CharacterEquipmentParts.js';

export type CharacterRole='PLAYER'|'DPS'|'TANK'|'HEAL';
export type CharacterPresentationVersion='character-presentation-1'|'character-presentation-2'|'character-presentation-3';
const AXE_REST={version:'weapon-rest-1' as const,turn:28};
const SECONDARY_POSES={AXE_2H:{angle:-64,grip:{version:'secondary-grip-1' as const,offset:[-28,6] as [number,number]}},SCYTHE:{angle:-84,grip:{version:'secondary-grip-1' as const,offset:[-22,6] as [number,number]}}};
export interface CharacterPresentationInput {
 seed:number;actor:CharacterRole;weapon:WeaponCategory;subEquipment?:VisualEquipment;
 subjectId:string;itemId:string;subItemId?:string;floor?:number;subFloor?:number;rarity?:WeaponRarity;subRarity?:WeaponRarity;
 enemy:string;enemyId:string;
}
export interface CharacterPresentationRecipe extends CombatPresentationRecipe {
 characterVersion:CharacterPresentationVersion;character:CharacterPresentationInput;characterDigest:string;
}
const twoHand=(w:WeaponCategory)=>['AXE_2H','SCYTHE','MACE_2H'].includes(w);
const slot=(w:WeaponCategory):PixelWeapon=>w==='SCYTHE'?'SCYTHE':twoHand(w)?'AXE_2H':'SWORD_1H';

/** One loadout contract for preparation, return reports and live combat. */
export class CardinalCharacterPresentation {
 public static readonly version='character-presentation-3' as const;
 private readonly source:StudioCatalog;
 private readonly previous=new Map<CharacterPresentationVersion,CardinalCharacterPresentation>();
 private readonly catalog:StudioCatalog;
 private readonly template:SwordRig;
 private readonly studio:CardinalPixelStudio;
 private readonly reference:CardinalSkillDirector;
 private readonly entries=new Map<string,{director:CardinalCombatPresentation;rig:SwordRig;studies:Map<string,CardinalSwordStudy>}>();
 public readonly digest:string;
 public constructor(catalog:StudioCatalog,template:SwordRig,public readonly version:CharacterPresentationVersion=CardinalCharacterPresentation.version){
  if(!['character-presentation-1','character-presentation-2','character-presentation-3'].includes(version))throw new RangeError('Unsupported character version');
  // Validate original materials before building any derived compatibility slots.
  new CardinalPixelStudio(catalog);this.source=structuredClone(catalog);this.catalog=structuredClone(catalog);this.template=structuredClone(template);
  this.catalog.actors.HEAL={...structuredClone(catalog.actors.DPS),role:'HEAL'};
  for(const a of Object.values(this.catalog.actors)){
   if(!a.rigs.ONE_HAND){const one=structuredClone(a.rigs.TWO_HAND!);for(const p of STUDIO_POSES){one[p].grips=one[p].grips.slice(0,1);one[p].overlays=one[p].overlays.slice(0,1);}a.rigs.ONE_HAND=one;}
   if(!a.rigs.TWO_HAND){const two=structuredClone(a.rigs.ONE_HAND);for(const p of STUDIO_POSES){two[p].grips.push([...two[p].grips[0]]);two[p].overlays.push([...two[p].overlays[0]]);}a.rigs.TWO_HAND=two;}
   a.weapons=[...PIXEL_WEAPONS];
  }
  this.studio=new CardinalPixelStudio(this.catalog);this.reference=new CardinalSkillDirector(this.catalog,template);this.digest=sha256(canonicalJson({catalog,template,parts:this.partsVersion,version,...(version!=='character-presentation-1'?{axeRest:AXE_REST}:{}),...(version==='character-presentation-3'?{secondaryPoses:SECONDARY_POSES}:{})}));
 }
 private get partsVersion(){return this.version==='character-presentation-3'?CHARACTER_READABLE_PARTS_VERSION:CHARACTER_PARTS_VERSION;}
 public static supports(actor:string,weapon:string,sub:string='EMPTY'):boolean{return['PLAYER','DPS','TANK','HEAL'].includes(actor)&&CHARACTER_WEAPONS.includes(weapon as WeaponCategory)&&(sub==='EMPTY'||sub==='SHIELD'||CHARACTER_WEAPONS.includes(sub as WeaponCategory));}
 public skills(actor:string,weapon:WeaponCategory):SignatureSkill[]{if(!CardinalCharacterPresentation.supports(actor,weapon))return[];return twoHand(weapon)&&weapon!=='SCYTHE'?['HEAVY_CLEAVE']:weapon==='SCYTHE'?['FIRE_SWEEP']:['FIRE_SWEEP','THUNDER_THRUST','HEAVY_CLEAVE'];}
 private normalized(i:CharacterPresentationInput):CharacterPresentationInput{
  if(!CardinalCharacterPresentation.supports(i.actor,i.weapon,i.subEquipment))throw new RangeError('Unsupported character loadout');
  const out={seed:i.seed,actor:i.actor,weapon:i.weapon,subEquipment:i.subEquipment??'EMPTY',subjectId:i.subjectId,itemId:i.itemId,floor:i.floor??1,rarity:i.rarity??'COMMON',enemy:i.enemy,enemyId:i.enemyId};
  CardinalVisualGenerator.weapon(i.weapon,out.floor,i.seed,i.itemId,out.rarity);
  if(out.subEquipment==='EMPTY')return out;
  const subItemId=i.subItemId??`${i.subjectId}/${out.subEquipment}`,subFloor=i.subFloor??out.floor,subRarity=i.subRarity??'COMMON';
  CardinalVisualGenerator.weapon(out.subEquipment,subFloor,i.seed,subItemId,subRarity);return{...out,subItemId,subFloor,subRarity};
 }
 private entry(i:CharacterPresentationInput){
  const key=canonicalJson({actor:i.actor,weapon:i.weapon,sub:i.subEquipment,seed:i.seed,item:i.itemId,subItem:i.subItemId,floor:i.floor,subFloor:i.subFloor,rarity:i.rarity,subRarity:i.subRarity});let e=this.entries.get(key);if(e)return e;
  const weapon=slot(i.weapon),rig=createCombatRig(this.catalog,this.template,i.actor==='HEAL'?'DPS':i.actor,weapon);rig.binding={actor:i.actor,weapon};
  if(i.actor==='HEAL')healerParts(rig);
  const visual=CardinalVisualGenerator.weapon(i.weapon,i.floor!,i.seed,i.itemId,i.rarity);
  rig.weapon=characterEquipment(i.weapon,this.catalog,this.template,visual,this.partsVersion);
  if(this.version!=='character-presentation-1'&&i.weapon==='AXE_2H')rig.restingBlade={...AXE_REST};
  if(twoHand(i.weapon)){rig.offhand=[rig.weapon.pivot[0],rig.weapon.pivot[1]+10];}else delete rig.offhand;
  if(i.subEquipment!=='EMPTY'){
   const sub=CardinalVisualGenerator.weapon(i.subEquipment!,i.subFloor!,i.seed,i.subItemId!,i.subRarity);
   const part=characterEquipment(i.subEquipment!,this.catalog,this.template,sub,this.partsVersion);
   part.palette=part.palette.map(c=>{const[r,g,b,a]=c;if(!a||!sub.cloth||g<=r*1.4||b<=r*1.4)return c;return sub.cloth===1?[g,Math.round(g*.60),Math.round(g*.34),a]:[Math.round(g*.75),Math.round(g*.56),g,a];});
   const pose=this.version==='character-presentation-3'&&(i.subEquipment==='AXE_2H'||i.subEquipment==='SCYTHE')?structuredClone(SECONDARY_POSES[i.subEquipment]):{angle:i.subEquipment==='SHIELD'?0:-28};
   rig.secondaryWeapon={part,...pose};delete rig.offhand;
  }
  e={director:new CardinalCombatPresentation(this.catalog,this.template,()=>structuredClone(rig),{studio:this.studio,reference:this.reference}),rig,studies:new Map()};
  if(this.entries.size>=12)this.entries.delete(this.entries.keys().next().value!);this.entries.set(key,e);return e;
 }
 private scene(i:CharacterPresentationInput){return{seed:i.seed,actor:i.actor,weapon:slot(i.weapon),subjectId:i.subjectId,itemId:i.itemId,enemy:i.enemy,enemyId:i.enemyId};}
 public recipe(input:CharacterPresentationInput,skill:SignatureSkill,tier:1|2|3=2):CharacterPresentationRecipe{
  const character=this.normalized(input);if(!this.skills(character.actor,character.weapon).includes(skill))throw new RangeError('Unsupported character skill');
  return{...this.entry(character).director.recipe(this.scene(character),skill,tier),characterVersion:this.version,character,characterDigest:this.digest};
 }
 private core(r:CharacterPresentationRecipe){
  const {characterVersion,character,characterDigest,...core}=r;
  if(characterVersion!==this.version||characterDigest!==this.digest||canonicalJson(character)!==canonicalJson(this.normalized(character))||!this.skills(character.actor,character.weapon).includes(core.skill)||canonicalJson(core.scene)!==canonicalJson(this.studio.recipe(this.scene(character))))throw new Error('Character recipe does not match');
  return{core,entry:this.entry(character)};
 }
 private replay(r:CharacterPresentationRecipe){
  if(this.version==='character-presentation-3'&&['character-presentation-1','character-presentation-2'].includes(r.characterVersion)||this.version==='character-presentation-2'&&r.characterVersion==='character-presentation-1'){
   let renderer=this.previous.get(r.characterVersion);if(!renderer){renderer=new CardinalCharacterPresentation(this.source,this.template,r.characterVersion);this.previous.set(r.characterVersion,renderer);}return renderer;
  }return this;
 }
 public renderFrame(r:CharacterPresentationRecipe,time:number,options:CombatPresentationOptions={}):ReturnType<CardinalCombatPresentation['renderFrame']>{const renderer=this.replay(r);if(renderer!==this)return renderer.renderFrame(r,time,options);const {core,entry}=this.core(r);return entry.director.renderFrame(core,time,options);}
 public renderLayers(r:CharacterPresentationRecipe,time:number,options:CombatPresentationOptions={}):ReturnType<CardinalCombatPresentation['renderLayers']>{const renderer=this.replay(r);if(renderer!==this)return renderer.renderLayers(r,time,options);const {core,entry}=this.core(r);return entry.director.renderLayers(core,time,options);}
 public impactReference(r:CharacterPresentationRecipe):ReturnType<CardinalCombatPresentation['impactReference']>{const renderer=this.replay(r);if(renderer!==this)return renderer.impactReference(r);const {core,entry}=this.core(r);return entry.director.impactReference(core);}
 public stage(r:CharacterPresentationRecipe,time:number):ReturnType<CardinalCombatPresentation['stage']>{const renderer=this.replay(r);if(renderer!==this)return renderer.stage(r,time);const{core,entry}=this.core(r);return entry.director.stage(core,time);}
 public renderEffects(r:CharacterPresentationRecipe,time:number):ReturnType<CardinalSwordStudy['renderEffects']>{
  const renderer=this.replay(r);if(renderer!==this)return renderer.renderEffects(r,time);
  return this.study(r).study.renderEffects(r.motion,time);
 }
 public renderAttachments(r:CharacterPresentationRecipe,time:number):ReturnType<CardinalSwordStudy['renderAttachments']>{
  const renderer=this.replay(r);if(renderer!==this)return renderer.renderAttachments(r,time);
  const{core,entry,study}=this.study(r);return study.renderAttachments(r.motion,entry.director.baseTime(core,time));
 }
 private study(r:CharacterPresentationRecipe){
  const{core,entry}=this.core(r);entry.director.baseTime(core,0);let study=entry.studies.get(r.skill);if(!study){const style=r.motion.motion!.style;study=new CardinalSwordStudy(this.catalog,entry.rig,style,style==='SWEEP'?'HORIZONTAL':'POLISHED',true,r.motion.accent?.style,this.studio);entry.studies.set(r.skill,study);}return{core,entry,study};
 }
 public generationBrief(){return{version:this.version,weapons:[...CHARACTER_WEAPONS],roles:['PLAYER','DPS','TANK','HEAL'],parts:this.partsVersion,...(this.version!=='character-presentation-1'?{restingBlade:{...AXE_REST},restingReadability:'Keep the idle axe head outside the reviewed face silhouette by turning around the visible main grip. Blend back to the authored windup before native time 200; preserve the strike, feet, body and face. Return to the same clear rest pose after recovery. Solve the second hand on the actual shaft.'}:{}),...(this.version==='character-presentation-3'?{secondaryPoses:structuredClone(SECONDARY_POSES),equipmentReadability:'Separate large secondary cutting edges from the hair outline with a reachable supporting arm. Keep the main grip, feet, body and impact unchanged. Rapier and katana use a continuous dark edge, a broader steel plane and a narrow highlight, preserving their original tip, pivot and identity. Review at native size and reduced combat scale on all three backgrounds.'}:{}),identity:'Keep subjectId and seed stable across every screen. Main and secondary equipment retain separate item IDs, floors and rarity. Compatibility slots select motion only; draw the actual weapon silhouette.',attachment:'Main weapon pivot meets the visible hand. Empty offhand on a two-handed weapon uses shaft IK; equipped offhand uses its own IK chain and hand overlay. Keep both feet at the shared ground anchor.',readability:'Use a stepped dark outline, one steel highlight and one small accent. Keep secondary equipment below or beside the face. HEAL has a sage hood, ivory cloth and the reviewed forward gaze; never use an idle or hurt face as a substitute.'};}
}
