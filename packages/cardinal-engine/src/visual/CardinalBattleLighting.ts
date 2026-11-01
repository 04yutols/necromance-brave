import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
export type BattleLightElement='FIRE'|'BOLT'|'DARK';
type Point=readonly[number,number];
export interface BattleLightInput {sourceId:string;element:BattleLightElement;style:'STANDARD'|'GRAND';duration:number;impacts:readonly number[];stops:readonly number[]}
export interface BattleLightRecipe extends BattleLightInput {version:'battle-lighting-1';digest:string;color:string;blend:'screen'|'multiply';opacity:number;lead:number;tail:number;sourceRadius:Point;targetRadius:Point;wallRadius:Point}
export interface BattleLightLayout {source:Point;ground:Point;scale:number;horizon:number;targets:readonly {ground:Point;hits:readonly number[];parried?:boolean;evaded?:boolean}[]}
export interface BattleLightPool {point:Point;radius:Point;strength:number;surface:'FLOOR'|'WALL';role:'SOURCE'|'CONTACT'}
export interface BattleLightFrame {version:'battle-lighting-1';recipeDigest:string;element:BattleLightElement;time:number;color:string;blend:'screen'|'multiply';opacity:number;pools:BattleLightPool[]}
const clamp=(n:number)=>Math.max(0,Math.min(1,n)),smooth=(n:number)=>{const t=clamp(n);return t*t*(3-2*t);};
const profiles={
 FIRE:{color:'#dc9858',blend:'screen' as const,opacity:.18,lead:180,tail:180,sourceRadius:[74,17] as Point,targetRadius:[47,11] as Point,wallRadius:[72,48] as Point},
 BOLT:{color:'#b7b3e0',blend:'screen' as const,opacity:.14,lead:95,tail:90,sourceRadius:[64,14] as Point,targetRadius:[43,10] as Point,wallRadius:[60,44] as Point},
 DARK:{color:'#59516d',blend:'multiply' as const,opacity:.14,lead:180,tail:190,sourceRadius:[69,17] as Point,targetRadius:[48,11] as Point,wallRadius:[56,36] as Point},
};
/** Native presentation time only. No damage, domain clock, random stream or accumulated frames. */
export class CardinalBattleLighting {
 static readonly version='battle-lighting-1' as const;
 private static validated=new WeakMap<BattleLightRecipe,string>();
 static supports(element:string):element is BattleLightElement{return Object.hasOwn(profiles,element);}
 static recipe(input:BattleLightInput):BattleLightRecipe {
  if(!this.supports(input.element)||!['STANDARD','GRAND'].includes(input.style)||typeof input.sourceId!=='string'||!input.sourceId.trim()||input.sourceId.length>1024||!Number.isSafeInteger(input.duration)||input.duration<=0||!Array.isArray(input.impacts)||!Array.isArray(input.stops)||!input.impacts.length||input.impacts.length>16||input.impacts.length!==input.stops.length||input.impacts.some((h,n)=>!Number.isSafeInteger(h)||!Number.isSafeInteger(input.stops[n])||h<0||n>0&&h<=input.impacts[n-1]||input.stops[n]<0||h+input.stops[n]>=(input.impacts[n+1]??input.duration)))throw new RangeError('Invalid battle lighting timing');
  const body={version:this.version,sourceId:input.sourceId,element:input.element,style:input.style,duration:input.duration,impacts:[...input.impacts],stops:[...input.stops],...profiles[input.element]},r={...body,digest:sha256(canonicalJson(body))};this.validated.set(r,canonicalJson(r));return r;
 }
 static frame(r:BattleLightRecipe,time:number,l:BattleLightLayout):BattleLightFrame {
  const signature=canonicalJson(r),known=this.validated.get(r);if(known?known!==signature:signature!==canonicalJson(this.recipe({sourceId:r.sourceId,element:r.element,style:r.style,duration:r.duration,impacts:r.impacts,stops:r.stops})))throw new Error('Battle lighting recipe does not match');this.validated.set(r,signature);
  if(!Number.isSafeInteger(time)||time<0||!Number.isFinite(l.scale)||l.scale<=0||!Number.isFinite(l.horizon)||l.horizon<0||l.targets.length>4||[...l.source,...l.ground,...l.targets.flatMap(t=>[...t.ground,...t.hits])].some(v=>!Number.isFinite(v))||l.targets.some(t=>t.hits.length>r.impacts.length||t.hits.some(h=>h<0)))throw new RangeError('Invalid battle light layout');
  const result:BattleLightFrame={version:this.version,recipeDigest:r.digest,element:r.element,time,color:r.color,blend:r.blend,opacity:r.opacity,pools:[]};if(time>=r.duration)return result;
  const contacts=r.impacts.map((hit,n)=>time<hit?0:time<=hit+r.stops[n]?1:(1-smooth((time-hit-r.stops[n])/r.tail))),release=Math.max(...r.impacts.map((hit,n)=>time<hit?smooth((time-hit+r.lead)/r.lead)*.7:contacts[n]));
  const size=l.scale*(r.style==='GRAND'?1.12:1),radius=(p:Point):Point=>[p[0]*size,p[1]*size];
  if(release>.001){result.pools.push({point:[l.source[0],l.ground[1]],radius:radius(r.sourceRadius),strength:release*.75,surface:'FLOOR',role:'SOURCE'},{point:[l.source[0],Math.max(0,l.horizon-18)],radius:radius(r.wallRadius),strength:release*.28,surface:'WALL',role:'SOURCE'});}
  for(const target of l.targets){if(target.parried||target.evaded)continue;const strength=Math.max(0,...contacts.map((v,n)=>(target.hits[n]??0)>0?v:0));if(strength>.001)result.pools.push({point:target.ground,radius:radius(r.targetRadius),strength,surface:'FLOOR',role:'CONTACT'});}
  return result;
 }
 static generationBrief(){return{version:this.version,elements:['FIRE','BOLT','DARK'],timing:'Use the accepted skill native impacts and stops. Hold reflection during the real stop; fade from absolute time. Never infer a contact before a recorded hit.',surface:'Only floor and back wall. One bounded translucent layer per action; no full-screen flash or blackout. Keep faces, HUD and numbers protected and draw bodies above the light.',outcomes:'Source emission may survive a parry or evade; damaging contact pools require a positive recorded hit. No active cast after interruption means no light. Skip and reduced motion settle without a flash.',identity:'Keep the original source ID, element and timing in the recipe. Do not attach elements to neutral attacks or choose a different element for a background.'};}
}
