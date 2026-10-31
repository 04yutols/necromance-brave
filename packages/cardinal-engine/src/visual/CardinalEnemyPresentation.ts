import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {SeededPRNG} from '../prng/SeededPRNG.js';
import type {EnemyRank} from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import type {StudioCatalog,StudioEnemy,StudioEnemyPose} from './CardinalPixelStudio.js';
import {bounds} from './CombatPixels.js';
import {track} from './SwordMath.js';
import {NEW_ENEMY_ASSETS,ENEMY_PARTS_DIGEST,ENEMY_PARTS_VERSION,enemyPartsDigest,enemyLocomotion,enemyRig,renderEnemyParts,type EnemyPartAsset,type EnemyGeometry} from './EnemyPixelParts.js';
export {isEnemyPartAsset} from './EnemyPixelParts.js';
export const ENEMY_PRESENTATION_VERSION='enemy-presentation-1';
export type EnemyAction='IDLE'|'ATTACK'|'HURT'|'DEFEAT';
const LEGACY_PROFILES={KOBOLD:{duration:900,impactAt:405,stop:38,step:15,tilt:10},INSECT:{duration:1120,impactAt:504,stop:64,step:12,tilt:5},WYVERN:{duration:1320,impactAt:594,stop:76,step:20,tilt:9}};
const PROFILES={...LEGACY_PROFILES,SKELETON:{duration:1040,impactAt:468,stop:52,step:13,tilt:12},WRAITH:{duration:1400,impactAt:630,stop:46,step:8,tilt:6},PLANT:{duration:1280,impactAt:576,stop:62,step:6,tilt:7}};
export const ENEMY_PRESENTATION_DIGEST=sha256(canonicalJson({version:ENEMY_PRESENTATION_VERSION,parts:ENEMY_PARTS_DIGEST,profiles:PROFILES}));
export const enemyPresentationDigest=(asset:EnemyPartAsset)=>Object.hasOwn(LEGACY_PROFILES,family(asset))?sha256(canonicalJson({version:ENEMY_PRESENTATION_VERSION,parts:enemyPartsDigest(asset),profiles:LEGACY_PROFILES})):ENEMY_PRESENTATION_DIGEST;
export interface EnemyPresentationRecipe {version:typeof ENEMY_PRESENTATION_VERSION;partsDigest:string;seed:number;enemyId:string;skeleton:string;rank:EnemyRank;asset:EnemyPartAsset;tone:number;duration:number;impactAt:number;stop:number}
const family=(asset:EnemyPartAsset)=>asset.replace('_LARGE','') as keyof typeof PROFILES;
const tone=(seed:number,id:string)=>{let h=2166136261;for(const c of `pixel-studio-1/enemy/${id}`)h=Math.imul(h^c.codePointAt(0)!,16777619)>>>0;return new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed,1,h)).nextInt(0,2);};
export class CardinalEnemyPresentation {
 public static readonly version=ENEMY_PRESENTATION_VERSION;
 public static asset(skeleton:string,rank:EnemyRank='NORMAL'):EnemyPartAsset|undefined{const names:Record<string,string>={SKEL_KOBOLD:'KOBOLD',SKEL_INSECT:'INSECT',SKEL_WYVERN:'WYVERN',SKEL_SKELETON:'SKELETON',SKEL_WRAITH:'WRAITH',SKEL_PLANT:'PLANT'},name=Object.hasOwn(names,skeleton)?names[skeleton]:undefined;return name&&['NORMAL','ELITE','SUB_BOSS','FLOOR_BOSS'].includes(rank)?`${name}${rank==='NORMAL'?'':'_LARGE'}` as EnemyPartAsset:undefined;}
 public recipe(input:{seed:number;enemyId:string;skeleton:string;rank:EnemyRank}):EnemyPresentationRecipe{
  const{seed,enemyId,skeleton,rank}=input,asset=CardinalEnemyPresentation.asset(skeleton,rank);if(!asset||!['NORMAL','ELITE','SUB_BOSS','FLOOR_BOSS'].includes(rank)||!Number.isInteger(seed)||seed<0||seed>0xffffffff||typeof enemyId!=='string'||!enemyId.length||enemyId.length>512)throw new RangeError('Invalid enemy presentation identity');
  const p=PROFILES[family(asset)];return{version:ENEMY_PRESENTATION_VERSION,partsDigest:enemyPartsDigest(asset),seed,enemyId,skeleton,rank,asset,tone:tone(seed,enemyId),duration:p.duration,impactAt:p.impactAt,stop:p.stop};
 }
 private validate(r:EnemyPresentationRecipe){if(canonicalJson(r)!==canonicalJson(this.recipe(r)))throw new Error('Enemy recipe does not match');}
 public renderFrame(r:EnemyPresentationRecipe,action:EnemyAction,time:number,options?:{rootOffset:[number,number]}){this.validate(r);if(!['IDLE','ATTACK','HURT','DEFEAT'].includes(action)||!Number.isSafeInteger(time)||time<0)throw new RangeError('Invalid enemy presentation time');if(options&&(!r.asset.startsWith('PLANT')||options.rootOffset.length!==2||options.rootOffset.some(n=>!Number.isFinite(n)||Math.abs(n)>640)))throw new RangeError('Invalid rooted enemy placement');return renderEnemyFrame(r.asset,action,time,r.tone,options);}
 public generationBrief(skeleton:string){
  const asset=CardinalEnemyPresentation.asset(skeleton);if(!asset)throw new RangeError('Unsupported enemy skeleton');
  const shapes={KOBOLD:'One readable muzzle, two ears, cloth armor, cleaver and two planted feet',INSECT:'One broad segmented carapace, six articulated legs and two separate mandibles',WYVERN:'One long neck and muzzle, two membrane wings, two clawed feet and a hooked tail',SKELETON:'A left-facing skull with one visible socket, separated ribs, articulated bones, a narrow sword and a torn shoulder cloak',WRAITH:'A left-facing hollow hood, one visible pale eye, layered torn robes, two clawed sleeves and trailing wisps. No feet',PLANT:'A fixed root crown, a bending segmented stem, two leaves and a left-facing toothed flower with separate jaws'};
  const motions={KOBOLD:'Load shoulders, draw the cleaver back, cut left, then let the head and tail follow',INSECT:'Compress shell and legs, open the mandibles, push low and close the bite',WYVERN:'Lift the wings and neck, drive the muzzle forward and down, then fold the wings with a delayed head recovery',SKELETON:'Turn the ribs into a sword cut while the skull lags. On defeat drop and separate the skull, ribs, pelvis and sword',WRAITH:'Suspend the hem above the floor, gather the sleeves, glide and reach with the leading claw. Recoil without planted feet; separate rising cloth wisps on defeat',PLANT:'Keep all roots fixed. Bend the stem back, open the jaws and lash the flower forward. Absorb recoil in the stem; droop the flower and leaves on defeat'};
  return{version:ENEMY_PRESENTATION_VERSION,partsVersion:ENEMY_PARTS_VERSION,partsDigest:enemyPartsDigest(asset),skeleton,facing:'LEFT',locomotion:enemyLocomotion(asset),shape:shapes[family(asset)],lighting:'Indexed color ramps, dark stepped outlines, upper-left light and sparse authored highlight clusters. Keep eyes and teeth distinct from material tints.',motion:motions[family(asset)],variant:'Large variants add separate armor, a crown, horns or thorn parts. Never replace another species or describe a simple image enlargement as a new enemy.',contract:'256 by 224 native pixels; ground reference 208. WALK has planted feet, FLOAT has no feet and an elevated hem, ROOTED has fixed roots even during a lunge. Rooted battlefield placement accepts a bounded rootOffset on a larger transparent surface. Draw at placement minus the returned origin, using the returned width and height; contact, feet and shadow remain in native placement coordinates. Contact is the visible weapon, claw, mandible or muzzle at impact. Keep source digests and seed/enemyId stable. Presentation never changes CTB, damage, drops or behavior trees.'};
 }

}
const contacts=new Map<EnemyPartAsset,[number,number]>();
export function renderEnemyFrame(asset:EnemyPartAsset,action:EnemyAction,time:number,tone=0,options?:{rootOffset:[number,number]}){
 const p=PROFILES[family(asset)],g:EnemyGeometry={load:0,strike:0,recover:0,dx:0,dy:0,lean:0,head:0,wing:0,collapse:0};let opacity=1,stage='IDLE';
 if(action==='IDLE'&&family(asset)==='WRAITH'){const t=time%3200;g.dy=track(t,[[0,0],[800,-3],[1600,0],[2400,2],[3200,0]]);g.head=track(t,[[0,0],[600,-1],[1400,1],[2200,-1],[3200,0]]);g.wing=track(t,[[0,0],[1000,7],[2300,-5],[3200,0]]);}
 else if(action==='ATTACK'&&time<p.duration){
  const t=time<p.impactAt?time:time<p.impactAt+p.stop?p.impactAt:time-p.stop,hit=p.impactAt,end=p.duration-p.stop;
  g.load=track(t,[[0,0],[hit*.62,1],[hit*.82,1],[hit,0],[end,0]]);g.strike=track(t,[[0,0],[hit*.8,0],[hit,1],[hit+80,1],[end*.82,.2],[end,0]]);g.recover=track(t,[[0,0],[hit+80,0],[end*.82,1],[end,0]]);g.dx=g.load*4-g.strike*p.step;g.dy=g.load*3+g.strike*(family(asset)==='WYVERN'?-4:0);g.lean=-g.load*7+g.strike*p.tilt-g.recover*3;g.head=-g.load*2+g.strike*3+g.recover*2;g.wing=-g.load*28+g.strike*14+g.recover*9;stage=time<p.impactAt?'WINDUP':time<p.impactAt+p.stop?'HIT':'RECOVER';
 }else if(action==='HURT'&&time<360){const force=track(time,[[0,0],[42,1],[130,.6],[250,.15],[360,0]]);g.dx=force*(family(asset)==='INSECT'?3:7);g.lean=-force*9;g.head=force*3;g.wing=-force*14;g.dy=family(asset)==='INSECT'?force*2:0;stage='HURT';}
 else if(action==='DEFEAT'){g.collapse=Math.min(1,time/280);g.dy=g.collapse*5;g.lean=g.collapse*15;g.wing=g.collapse*13;g.head=g.collapse*5;opacity=Math.max(0,1-Math.max(0,time-120)/480);stage='DEFEAT';}
 const result=renderEnemyParts(asset,g,tone,options);let hit=contacts.get(asset);if(!hit){hit=renderEnemyParts(asset,{...g,load:0,strike:1,recover:0,dx:-p.step,dy:family(asset)==='WYVERN'?-4:0,lean:p.tilt,head:3,wing:14,collapse:0},tone).contact;contacts.set(asset,hit);}
 if(!opacity)result.pixels.fill(0);return{...result,impactContact:[...hit] as [number,number],geometry:g,bounds:bounds(result.pixels,result.width),opacity,stage,duration:p.duration,impactAt:p.impactAt,stop:p.stop};
}
let additions:Record<string,StudioEnemy>|undefined;
/** Adds authored part rigs in memory; the accepted three-species source catalog is unchanged. */
export function extendEnemyCatalog(catalog:StudioCatalog):StudioCatalog{
 if(!additions){const built:Record<string,StudioEnemy>={};for(const asset of NEW_ENEMY_ASSETS){const rig=enemyRig(asset),poses={} as StudioEnemy['poses'],p=PROFILES[family(asset)];
  for(const[pose,action,time]of [['IDLE','IDLE',0],['WINDUP','ATTACK',Math.round(p.impactAt*.65)],['STRIKE','ATTACK',p.impactAt],['RECOVER','ATTACK',Math.round(p.duration*.8)],['HURT','HURT',70]] as [StudioEnemyPose,EnemyAction,number][]){const frame=renderEnemyFrame(asset,action,time),b=frame.bounds;if(b.left<1||b.right>254||b.top<1||b.bottom>207)throw new Error(`Enemy parts exceed native bounds: ${asset}/${pose} ${JSON.stringify(b)}`);const width=b.right-b.left+1,height=208-b.top,pixels:number[]=[];const lookup=new Map(rig.palette.map((c,i)=>[c.join(','),i]));for(let y=b.top;y<208;y++)for(let x=b.left;x<=b.right;x++){const n=(y*256+x)*4;pixels.push(frame.pixels[n+3]?lookup.get(Array.from(frame.pixels.subarray(n,n+4)).join(','))!:0);}poses[pose]={width,height,x:b.left,y:b.top,pixels};}
  built[asset]={skeleton:`SKEL_${family(asset)}` as StudioEnemy['skeleton'],palette:structuredClone(rig.palette),tintIndices:[...rig.tintIndices],poses};
 }additions=built;}const out=structuredClone(catalog);for(const[id,asset]of Object.entries(additions))out.enemies[id]=structuredClone(asset);return out;
}
