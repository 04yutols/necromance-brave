import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {tier1} from '../data/masters.js';
import type {MonsterDef,BehaviorNode} from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import type {StudioCatalog,StudioEnemy,StudioEnemyPose} from './CardinalPixelStudio.js';
import {SeededPRNG} from '../prng/SeededPRNG.js';
import {track} from './SwordMath.js';
import {bounds} from './CombatPixels.js';
import {BOSS_ASSETS,BOSS_PARTS_DIGEST,BOSS_PARTS_VERSION,BOSS_PALETTE,BOSS_TINTS,renderBossParts,type BossAsset,type BossGeometry} from './BossPixelParts.js';
export {BOSS_ASSETS,isBossAsset,type BossAsset} from './BossPixelParts.js';

export const BOSS_PRESENTATION_VERSION='boss-presentation-1';
export type BossMotion='CLEAVE'|'STAMP'|'HEAVY'|'FOUR_CUT';
export type BossAction='IDLE'|'CHARGE'|'ATTACK'|'HURT'|'DEFEAT'|'TRANSITION';
const identity=tier1.floors.find(f=>f.floor===1)!.floorBoss;
const POLICIES={CLEAVE:{duration:1120,impacts:[504],stops:[48],angles:[-104]},STAMP:{duration:1040,impacts:[468],stops:[44],angles:[-65]},HEAVY:{duration:1540,impacts:[690],stops:[76],angles:[-112]},FOUR_CUT:{duration:2180,impacts:[620,960,1300,1670],stops:[48,38,52,86],angles:[-106,31,-116,-101],turn:[[0,0],[440,-9],[620,13],[668,13],[820,6],[960,-9],[998,-9],[1140,-10],[1300,15],[1352,15],[1510,-9],[1670,18],[1756,18],[2010,-4],[2180,0]],root:[[0,0],[440,3],[620,-10],[668,-10],[820,-2],[960,-4],[998,-4],[1140,2],[1300,-13],[1352,-13],[1510,-1],[1670,-16],[1756,-16],[2050,0],[2180,0]]}};
export const BOSS_PRESENTATION_DIGEST=sha256(canonicalJson({version:BOSS_PRESENTATION_VERSION,identity:identity.id,parts:BOSS_PARTS_DIGEST,policies:POLICIES,rig:'two-phase-indexed-executioner-1',clock:'observed-ctb-intent-and-actual-hit-ledger-1'}));
export interface BossPresentationRecipe {version:typeof BOSS_PRESENTATION_VERSION;libraryDigest:string;partsDigest:string;profile:'FLOOR_1_EXECUTIONER';seed:number;enemyId:string;phase:1|2;asset:BossAsset;tone:number}
const tone=(seed:number,id:string)=>{let h=2166136261;for(const c of `pixel-studio-1/enemy/${id}`)h=Math.imul(h^c.codePointAt(0)!,16777619)>>>0;return new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed,1,h)).nextInt(0,2);};
export class CardinalBossPresentation {
 public static readonly version=BOSS_PRESENTATION_VERSION;
 public static profile(definition:Pick<MonsterDef,'id'|'floor'|'rank'|'name'|'encounterKind'|'phase2Concept'>):'FLOOR_1_EXECUTIONER'|undefined{return definition.rank==='FLOOR_BOSS'&&definition.floor===1&&definition.id==='ENEMY_F001_7'&&definition.name===identity.name&&definition.phase2Concept===identity.phase2Transition&&!definition.encounterKind?'FLOOR_1_EXECUTIONER':undefined;}
 public static asset(definition:Parameters<typeof CardinalBossPresentation.profile>[0],phase2=false):BossAsset|undefined{return this.profile(definition)?BOSS_ASSETS[phase2?1:0]:undefined;}
 public recipe(input:{profile:'FLOOR_1_EXECUTIONER';seed:number;enemyId:string;phase:1|2}):BossPresentationRecipe{
  const{profile,seed,enemyId,phase}=input;if(profile!=='FLOOR_1_EXECUTIONER'||!Number.isInteger(seed)||seed<0||seed>0xffffffff||typeof enemyId!=='string'||!enemyId.length||enemyId.length>512||![1,2].includes(phase))throw new RangeError('Invalid boss presentation identity');
  return{version:BOSS_PRESENTATION_VERSION,libraryDigest:BOSS_PRESENTATION_DIGEST,partsDigest:BOSS_PARTS_DIGEST,profile,seed,enemyId,phase,asset:BOSS_ASSETS[phase-1],tone:tone(seed,enemyId)};
 }
 public motion(node:Pick<BehaviorNode,'id'|'execution'|'targetRule'>):BossMotion|undefined{
  const prefix='ENEMY_F001_7_';if(!node.id.startsWith(prefix))return;
  const id=node.id.slice(prefix.length);return id==='ULT'&&node.execution?.hitCount===4&&node.targetRule==='ALL'?'FOUR_CUT':id==='HEAVY'?'HEAVY':id==='PHASE1'?'STAMP':id==='NORMAL'?'CLEAVE':undefined;
 }
 public timing(motion:BossMotion){const p=POLICIES[motion];if(!p)throw new RangeError('Unsupported boss motion');return structuredClone(p);}
 public renderFrame(r:BossPresentationRecipe,action:BossAction,time:number,options:{motion?:BossMotion;progress?:number}={}){
  if(canonicalJson(r)!==canonicalJson(this.recipe(r)))throw new Error('Boss recipe does not match');if(!['IDLE','CHARGE','ATTACK','HURT','DEFEAT','TRANSITION'].includes(action)||!Number.isSafeInteger(time)||time<0||options.progress!==undefined&&(!Number.isFinite(options.progress)||options.progress<0||options.progress>1)||options.motion!==undefined&&!Object.hasOwn(POLICIES,options.motion))throw new RangeError('Invalid boss presentation frame');
  return renderBossFrame(r.asset,action,time,r.tone,options.motion??'CLEAVE',options.progress??0);
 }
 public generationBrief(){return{version:BOSS_PRESENTATION_VERSION,partsVersion:BOSS_PARTS_VERSION,partsDigest:BOSS_PARTS_DIGEST,profile:'FLOOR_1_EXECUTIONER',source:identity.id,name:identity.name,facing:'LEFT',shape:'Armored beast executioner, one visible side eye, pale muzzle, iron brow and crown, broad segmented cuirass, asymmetrical pauldrons, two planted armored boots and a following tail.',phases:['A bone-crested greatshield and an executioner cleaver','Discard the shield, expose the leading arm and hold a long curved blade with two reachable grips'],motion:'The shield form strikes with the shield edge for its guard stamp. Load hips and shoulders, hold a readable telegraph, then alternate descending, returning, descending and finishing cuts. Delay the head and tail, hold each true impact, and return through a weighted recovery.',effects:'One tapered ivory crescent per cut, a dark outside edge, a restrained vermilion secondary line and small contact sparks. No flame, lightning or full-screen white flash. Protect all party faces.',contract:'Native pixels 256 by 224, ground 208. Fixed authored boss appearance overrides the random baseline skeleton only for this identified floor boss; never change stats, behavior, target choice or RNG. Telegraph time is remaining CTB counts, not a wall-clock countdown. Show group targets from ALL or FRONT; never guess a future random HATE target. Animate only the recorded hit ledger, one parry response per actual parry, and no damage to a target after its recorded last hit. Keep source and recipe digests stable.'};}
}
function pulses(t:number,p:typeof POLICIES[BossMotion],field:'strike'|'load'){
 const keys:[number,number][]=[[0,0]];for(let n=0;n<p.impacts.length;n++){const hit=p.impacts[n],stop=p.stops[n],previous=n?p.impacts[n-1]+p.stops[n-1]:0;keys.push([Math.max(previous+1,hit-(field==='load'?220:120)),field==='load'?1:0],[hit-70,field==='load'?1:.25],[hit,field==='load'?0:1],[hit+stop,field==='load'?0:1]);}keys.push([p.duration-70,0],[p.duration,0]);return track(t,keys);
}
export function renderBossFrame(asset:BossAsset,action:BossAction,time:number,toneValue=0,motion:BossMotion='CLEAVE',progress=0){
 const p=POLICIES[motion],blade=asset==='KOBOLD_LORD_BLADE',idle=blade?12:30,g:BossGeometry={load:0,strike:0,recover:0,dx:0,dy:0,lean:0,head:0,tail:-10,angle:idle,collapse:0,bash:0};let opacity=1,stage='IDLE',beat=-1,renderAsset=asset,discard:number|undefined;
 if(action==='TRANSITION'){const t=Math.min(760,time);renderAsset=t<180?'KOBOLD_LORD_SHIELD':'KOBOLD_LORD_BLADE';g.load=track(t,[[0,0],[160,.8],[420,.6],[760,0]]);g.lean=-g.load*6;g.head=-g.load*2;g.angle=track(t,[[0,30],[180,55],[400,55],[760,12]]);discard=t<180?undefined:(t-180)/580;stage='TRANSITION';}
 else if(action==='CHARGE'){g.load=.78+progress*.22;g.dy=g.load*3;g.lean=-g.load*8;g.head=track(time%1600,[[0,0],[800,-1],[1600,0]]);g.angle=blade?55:78;stage='CHARGE';}
 else if(action==='ATTACK'&&time<p.duration){
  let t=time;for(let n=0;n<p.impacts.length;n++)if(time>=p.impacts[n]){beat=n;if(time<p.impacts[n]+p.stops[n])t=p.impacts[n];}
  g.load=pulses(t,p,'load');g.strike=pulses(t,p,'strike');g.recover=track(t,[[0,0],[p.impacts.at(-1)!+p.stops.at(-1)!,0],[p.duration-180,1],[p.duration,0]]);g.dx=g.load*3-g.strike*(motion==='HEAVY'?13:10);g.dy=g.load*3;g.lean=-g.load*8+g.strike*(motion==='HEAVY'?15:11)-g.recover*4;g.head=-g.load*3+pulses(Math.max(0,t-45),p,'strike')*3+g.recover*2;g.tail=-10+g.load*18-pulses(Math.max(0,t-60),p,'strike')*23;
  const angles:[number,number][]=[[0,idle]];for(let n=0;n<p.impacts.length;n++){const hit=p.impacts[n],previous=n?p.impacts[n-1]+p.stops[n-1]:0;angles.push([Math.max(previous+1,hit-180),n===1?-88:blade?55:78],[hit-100,n===1?-88:blade?55:78],[hit,p.angles[n]],[hit+p.stops[n],p.angles[n]]);}angles.push([p.duration-50,idle],[p.duration,idle]);g.angle=track(t,angles);if(motion==='FOUR_CUT'){g.lean=track(t,POLICIES.FOUR_CUT.turn as [number,number][]);g.dx=track(t,POLICIES.FOUR_CUT.root as [number,number][]);}if(motion==='STAMP'&&!blade){g.bash=g.strike;g.angle=idle+g.load*14;}stage=beat>=0&&time<p.impacts[beat]+p.stops[beat]?'HIT':beat===p.impacts.length-1?'RECOVER':'WINDUP';
 }else if(action==='HURT'&&time<360){const force=track(time,[[0,0],[42,1],[160,.55],[360,0]]);g.dx=force*4;g.lean=-force*7;g.head=force*3;g.tail=-10-force*14;stage='HURT';}
 else if(action==='DEFEAT'){g.collapse=Math.min(1,time/300);g.dy=g.collapse*5;g.lean=g.collapse*18;g.head=g.collapse*4;g.angle=idle+(-100-idle)*g.collapse;opacity=Math.max(0,1-Math.max(0,time-120)/480);stage='DEFEAT';}
 const frame=renderBossParts(renderAsset,g,toneValue,discard);if(!opacity)frame.pixels.fill(0);return{...frame,bounds:bounds(frame.pixels,256),opacity,stage,beat,duration:p.duration,impacts:[...p.impacts],stops:[...p.stops]};
}
let additions:Record<string,StudioEnemy>|undefined;
export function extendBossCatalog(catalog:StudioCatalog):StudioCatalog{
 if(!additions){const built:Record<string,StudioEnemy>={};for(const asset of BOSS_ASSETS){const poses={} as StudioEnemy['poses'];for(const [pose,action,time]of [['IDLE','IDLE',0],['WINDUP','CHARGE',0],['STRIKE','ATTACK',POLICIES.CLEAVE.impacts[0]],['RECOVER','ATTACK',950],['HURT','HURT',70]] as [StudioEnemyPose,BossAction,number][]){const frame=renderBossFrame(asset,action,time),b=frame.bounds;if(b.left<1||b.right>254||b.top<1||b.bottom>207)throw new Error(`Boss parts exceed native bounds: ${asset}/${pose} ${JSON.stringify(b)}`);const width=b.right-b.left+1,height=208-b.top,pixels:number[]=[],lookup=new Map(BOSS_PALETTE.map((c,i)=>[c.join(','),i]));for(let y=b.top;y<208;y++)for(let x=b.left;x<=b.right;x++){const n=(y*256+x)*4;pixels.push(frame.pixels[n+3]?lookup.get(Array.from(frame.pixels.subarray(n,n+4)).join(','))!:0);}poses[pose]={width,height,x:b.left,y:b.top,pixels};}built[asset]={skeleton:'SKEL_KOBOLD',palette:structuredClone(BOSS_PALETTE),tintIndices:[...BOSS_TINTS],poses};}additions=built;}
 const out=structuredClone(catalog);for(const[id,asset]of Object.entries(additions))out.enemies[id]=structuredClone(asset);return out;
}
