import {isBossAsset,renderBossFrame,BOSS_PRESENTATION_DIGEST} from './CardinalBossPresentation.js';
import {isEnemyPartAsset,renderEnemyFrame,enemyPresentationDigest} from './CardinalEnemyPresentation.js';
import {COMBAT_HEAD_DIGEST} from './CombatHeadParts.js';
import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {CardinalPixelStudio,type StudioCatalog,type StudioRecipe} from './CardinalPixelStudio.js';
import {CardinalSwordStudy,type SwordRig} from './CardinalSwordStudy.js';
import {CardinalSkillDirector,SIGNATURE_SKILLS,type SignatureSkill,type SkillStage} from './CardinalSkillDirector.js';
import {createCombatRig,COMBAT_LOADOUTS} from './CardinalCombatRigFactory.js';
import {SWORD_ACCENT_DIGEST,type SwordSkillAccent} from './SwordSkillAccent.js';
import {COMBAT_EFFECT_COLORS,COMBAT_EFFECT_VERSION,renderCombatEffects} from './CombatEffectParts.js';
import {combatSurface,combatBackground,composite,pixel,stroke,bounds} from './CombatPixels.js';
import {Q,rotation,track,clamp,type SwordPoint} from './SwordMath.js';
import {studioEnemyFaceAnchor} from './StudioEnemyReadability.js';
import type {PixelWeapon} from './CardinalPixelPilot.js';

// Presentation timings and bounded impulses; none are gameplay stats.
const POLICIES={
 FIRE_SWEEP:{accent:'FIRE_FINISH',duration:1180,impactAt:500,stop:52,release:410,settle:1000,push:9,tilt:6,squash:.99,shake:1,clock:[[0,0],[100,90],[250,200],[410,248],[500,320],[552,368],[700,450],[820,520],[1000,620],[1180,760]]},
 THUNDER_THRUST:{accent:'THUNDER_STEP',duration:800,impactAt:280,stop:18,release:215,settle:650,push:8,tilt:3,squash:1,shake:1,clock:[[0,0],[60,90],[155,200],[215,248],[280,320],[298,368],[365,450],[650,620],[800,760]]},
 HEAVY_CLEAVE:{accent:'HEAVY_LOAD',duration:1580,impactAt:760,stop:88,release:650,settle:1400,push:5,tilt:4,squash:.94,shake:2,clock:[[0,0],[160,90],[430,200],[650,248],[760,320],[848,368],[1080,450],[1260,520],[1400,620],[1580,760]]}
} as const;
export const COMBAT_PRESENTATION_VERSION='combat-presentation-1.0.1';
const LIBRARY=sha256(canonicalJson({version:COMBAT_PRESENTATION_VERSION,policies:POLICIES,colors:COMBAT_EFFECT_COLORS,effects:COMBAT_EFFECT_VERSION,accents:SWORD_ACCENT_DIGEST,loadouts:COMBAT_LOADOUTS,budget:'focus-and-face-mask-1',rig:'catalog-head-and-two-grip-1',heads:COMBAT_HEAD_DIGEST,encounterLayout:{width:384,height:448,pitch:142,offset:-108}}));
const enemyLibrary=(asset:Parameters<typeof enemyPresentationDigest>[0])=>sha256(canonicalJson({base:LIBRARY,enemy:enemyPresentationDigest(asset)}));
export interface CombatPresentationRecipe {
 version:typeof COMBAT_PRESENTATION_VERSION;libraryDigest:string;scene:StudioRecipe;skill:SignatureSkill;tier:1|2|3;
 motion:ReturnType<CardinalSwordStudy['recipe']>;duration:number;impactAt:number;stop:number;clock:readonly(readonly[number,number])[];
 cues:{role:'TELL'|'COAT'|'TRAIL'|'CONTACT'|'RESIDUE';start:number;end:number;seed:number;limit:number}[];
}
export interface CombatPresentationOptions {effects?:boolean;shake?:boolean;secondary?:boolean}
export interface CombatCast {id:string;start:number;lane:0|1|2;recipe:CombatPresentationRecipe}
export interface CombatEncounter {version:'combat-encounter-1';libraryDigest:string;focus:string;casts:CombatCast[];duration:number}

/** Accepted artwork and facing, role/weapon retargeting, and shared visual budgets. */
export class CardinalCombatPresentation {
 public static readonly version=COMBAT_PRESENTATION_VERSION;
 public readonly libraryDigest=LIBRARY;
 private readonly studio:CardinalPixelStudio;
 private readonly reference:CardinalSkillDirector;
 private readonly catalog:StudioCatalog;
 private readonly rig:SwordRig;
 private readonly studies=new Map<string,CardinalSwordStudy>();
 public constructor(catalog:StudioCatalog,rig:SwordRig,private readonly rigFactory:typeof createCombatRig=createCombatRig,materials?:{studio:CardinalPixelStudio;reference:CardinalSkillDirector}){this.catalog=structuredClone(catalog);this.rig=structuredClone(rig);this.studio=materials?.studio??new CardinalPixelStudio(catalog);this.reference=materials?.reference??new CardinalSkillDirector(catalog,rig);}
 public skills(actor:string,weapon:PixelWeapon):SignatureSkill[]{if(!this.studio.supportedWeapons(actor).includes(weapon))return[];return weapon==='AXE_2H'?['HEAVY_CLEAVE']:weapon==='SCYTHE'?['FIRE_SWEEP']:[...SIGNATURE_SKILLS];}
 private study(actor:string,weapon:PixelWeapon,skill:SignatureSkill){const key=`${actor}/${weapon}/${skill}`;let s=this.studies.get(key);if(!s){const style=skill==='FIRE_SWEEP'?'SWEEP':skill==='THUNDER_THRUST'?'THRUST':'OVERHEAD';s=new CardinalSwordStudy(this.catalog,this.rigFactory(this.catalog,this.rig,actor,weapon),style,style==='SWEEP'?'HORIZONTAL':'POLISHED',true,POLICIES[skill].accent as SwordSkillAccent,this.studio);this.studies.set(key,s);}return s;}
 public recipe(input:Parameters<CardinalPixelStudio['recipe']>[0],skill:SignatureSkill,tier:1|2|3=2):CombatPresentationRecipe{
  const scene=this.studio.recipe(input);if(!this.skills(input.actor,input.weapon).includes(skill)||![1,2,3].includes(tier))throw new RangeError('Unsupported skill and weapon pairing');
  const p=POLICIES[skill],motion=this.study(input.actor,input.weapon,skill).recipe(scene),base=this.reference.recipe({...input,actor:'PLAYER',weapon:'SWORD_1H'},skill,tier);
  const ranges=[[0,p.release],[80,p.impactAt+p.stop+30],[p.release,p.impactAt+p.stop+95],[p.impactAt,p.impactAt+150],[p.impactAt+35,p.impactAt+(skill==='FIRE_SWEEP'?300:190)]];
  return{version:COMBAT_PRESENTATION_VERSION,libraryDigest:isBossAsset(scene.enemy)?sha256(canonicalJson({base:LIBRARY,boss:BOSS_PRESENTATION_DIGEST})):isEnemyPartAsset(scene.enemy)?enemyLibrary(scene.enemy):LIBRARY,scene,skill,tier,motion,duration:p.duration,impactAt:p.impactAt,stop:p.stop,clock:structuredClone(p.clock),cues:base.cues.map((c,n)=>({role:c.role,start:ranges[n][0],end:ranges[n][1],seed:c.seed,limit:c.role==='RESIDUE'?5:c.role==='CONTACT'?3:c.role==='COAT'?3:2}))};
 }
 private validate(r:CombatPresentationRecipe){if(canonicalJson(r)!==canonicalJson(this.recipe(r.scene,r.skill,r.tier)))throw new Error('Combat presentation recipe does not match');}
 public baseTime(r:CombatPresentationRecipe,time:number){this.validate(r);if(!Number.isSafeInteger(time)||time<0)throw new RangeError('Invalid presentation time');if(time>=r.duration)return 760;let n=0;while(n<r.clock.length-2&&time>r.clock[n+1][0])n++;const[a,b]=r.clock[n],[c,d]=r.clock[n+1];let t=Math.round(b+(d-b)*(time-a)/(c-a));if(time<r.impactAt)t=Math.min(319,t);else if(time<r.impactAt+r.stop)t=clamp(t,320,367);else t=Math.max(368,t);return clamp(t,0,759);}
 public stage(r:CombatPresentationRecipe,time:number):SkillStage{this.baseTime(r,time);const p=POLICIES[r.skill];return time>=r.duration?'DONE':time>=p.settle?'SETTLE':time>=r.impactAt+r.stop?'AFTERMATH':time>=r.impactAt?'HIT':time>=p.release?'RELEASE':time>=80?'CHARGE':'TELL';}
 /** Native sword milliseconds, matching the authored normal-attack effects. */
 public renderNativeEffects(r:CombatPresentationRecipe,time:number){this.baseTime(r,0);return this.study(r.scene.actor,r.scene.weapon,r.skill).renderEffects(r.motion,time);}
 /** Presentation milliseconds mapped through the accepted combat clock. */
 public renderAttachments(r:CombatPresentationRecipe,time:number){const native=this.baseTime(r,time);return this.study(r.scene.actor,r.scene.weapon,r.skill).renderAttachments(r.motion,native);}
 public generationBrief(skill:SignatureSkill){if(!SIGNATURE_SKILLS.includes(skill))throw new RangeError('Unsupported presentation');return{skill,motion:POLICIES[skill].accent,dominantShape:skill==='FIRE_SWEEP'?'One large flame tongue and a tapered horizontal trail':skill==='THUNDER_THRUST'?'One bright horizontal bolt with two thin, dark branches':'One broad cut, a narrow bright edge and a compact downward impact',secondaryLimit:2,residueLimit:5,crowdPolicy:'Protect all actor faces and the focused target. Keep full effects on the focused cast; reduce other coating, branches and debris. Apply one camera impulse for the whole scene.',rigContract:'Fixed part dimensions and palettes. DPS and TANK heads use reviewed right-facing STRIKE artwork with open eyes; never fall back to IDLE or HURT expressions. The character head is sourced from its own catalog. Two-handed weapons require a second visible shaft grip and a reachable offhand IK chain. Validate contact, ground, silhouette bounds and source digests for every loadout.'};}
 private contactLayout(r:CombatPresentationRecipe,study:CardinalSwordStudy){
  const hit=study.sample(r.motion,320),contact:SwordPoint=[Math.round(hit.tip[0]),Math.round(hit.tip[1])+32];
  const e=this.catalog.enemies[r.scene.enemy],pose=e.poses.IDLE,row=contact[1]-32-pose.y;let front=Infinity;for(let x=0;x<pose.width;x++)if(row>=0&&row<pose.height&&e.palette[pose.pixels[row*pose.width+x]][3]){front=pose.x+x;break;}if(!Number.isFinite(front))throw new Error('Cutting edge does not intersect the target silhouette');
  return{contact,pose,front};
 }
 private target(r:CombatPresentationRecipe,after:number){
  const partEnemy=isEnemyPartAsset(r.scene.enemy)||isBossAsset(r.scene.enemy),partFrame=isBossAsset(r.scene.enemy)?renderBossFrame(r.scene.enemy,after>=0?'HURT':'IDLE',Math.max(0,after),r.scene.enemyTone):isEnemyPartAsset(r.scene.enemy)?renderEnemyFrame(r.scene.enemy,after>=0?'HURT':'IDLE',Math.max(0,after),r.scene.enemyTone):undefined;
  return{partEnemy,enemy:partFrame?.pixels??this.studio.renderEnemy(r.scene,'IDLE'),face:partFrame?('faceAnchor' in partFrame?partFrame.faceAnchor:partFrame.face):studioEnemyFaceAnchor(r.scene.enemy)};
 }
 private projectEnemy(contact:SwordPoint,front:number,right:number,push:number){return Math.min(contact[0]-front+push,378-right);}
 /** The impact reference precedes recoil because every accepted recipe has a positive stop. */
 public impactReference(r:CombatPresentationRecipe){
  this.baseTime(r,r.impactAt);const {contact,front}=this.contactLayout(r,this.study(r.scene.actor,r.scene.weapon,r.skill)),{enemy}=this.target(r,-r.stop),eb=bounds(enemy,256);
  return{contact,enemyOffset:[this.projectEnemy(contact,front,eb.right,0),32] as SwordPoint};
 }
 public renderActorPose(r:CombatPresentationRecipe,time:number){
  const native=this.baseTime(r,time),study=this.study(r.scene.actor,r.scene.weapon,r.skill);
  return{actor:study.renderActor(r.motion,native),geometry:study.sample(r.motion,native)};
 }
 public renderFrame(r:CombatPresentationRecipe,time:number,options:CombatPresentationOptions={}){
  const frame=this.renderLayers(r,time,options),foreground=combatSurface(),background=combatBackground();
  for(const layer of [frame.layers.shadow,frame.layers.enemy,frame.layers.back,frame.layers.actor,frame.layers.front])composite(foreground,layer);
  composite(background,foreground.pixels,384,...frame.camera);
  return{pixels:background.pixels,...frame,layers:{foreground:foreground.pixels,...frame.layers}};
 }
 /** Native layers and geometry for a scene which already owns its backdrop and composition. */
 public renderLayers(r:CombatPresentationRecipe,time:number,options:CombatPresentationOptions={}){
  const native=this.baseTime(r,time),study=this.study(r.scene.actor,r.scene.weapon,r.skill),g=study.sample(r.motion,native),actor=study.renderActor(r.motion,native),{contact,pose,front}=this.contactLayout(r,study),p=POLICIES[r.skill],age=time-r.impactAt,after=age-r.stop,target=this.target(r,after),{partEnemy,enemy}=target;let face=target.face;
  const weight=Math.min(1,96/pose.width),amount=after<0||time>=r.duration?0:track(after,[[0,0],[r.skill==='THUNDER_THRUST'?22:42,1],[r.skill==='HEAVY_CLEAVE'?210:155,0],[260,0]]),angle=p.tilt*amount*weight,[cos,sin]=rotation(angle),squash=1+(p.squash-1)*amount,reacted=combatSurface(256,224);
  if(!amount||partEnemy)reacted.pixels.set(enemy);else for(let y=Math.max(0,pose.y-16);y<224;y++)for(let x=Math.max(0,pose.x-18);x<Math.min(256,pose.x+pose.width+18);x++){const dx=x-128,dy=y-208,sx=Math.round(dx*cos/Q+dy*sin/Q+128),sy=Math.round((-dx*sin/Q+dy*cos/Q)/squash+208);if(sx<0||sy<0||sx>=256||sy>=224)continue;const n=(sy*256+sx)*4;if(enemy[n+3])pixel(reacted,x,y,enemy.subarray(n,n+4));}
  // Invert the raster sampler so the landmark follows the same recoil and squash.
  if(face&&!partEnemy&&amount){const ax=face[0]-128,ay=(face[1]-208)*squash,denominator=(cos*cos+sin*sin)/Q;face=[128+(cos*ax-sin*ay)/denominator,208+(sin*ax+cos*ay)/denominator];}
  const eb=bounds(reacted.pixels,256),x=this.projectEnemy(contact,front,eb.right,Math.round((partEnemy&&r.scene.enemy.startsWith('PLANT')?0:p.push)*amount*weight)),enemyLayer=combatSurface(),actorLayer=combatSurface(),shadow=combatSurface();
  composite(enemyLayer,reacted.pixels,256,x,32);composite(actorLayer,actor,256,0,32);
  const effects=options.effects??true,parts=effects?renderCombatEffects({skill:r.skill,tier:r.tier,seed:r.scene.sparkSeed,time,release:p.release,impactAt:r.impactAt,stop:r.stop,end:r.duration,native,geometry:g,contact,study,motion:r.motion,secondary:options.secondary??false}):{back:combatSurface().pixels,front:combatSurface().pixels};
  // Opaque actor pixels always win over front particles; the face is never a glow mask.
  for(let n=0;n<actorLayer.pixels.length;n+=4)if(actorLayer.pixels[n+3]){parts.back.fill(0,n,n+4);parts.front.fill(0,n,n+4);}
  if(effects&&age>=0&&age<12)for(let n=0;n<enemyLayer.pixels.length;n+=4)if(enemyLayer.pixels[n+3])for(let c=0;c<3;c++)enemyLayer.pixels[n+c]=Math.round(enemyLayer.pixels[n+c]*.82+COMBAT_EFFECT_COLORS[r.skill][3][c]*.18);
  for(const[cx,rx]of [[(g.rearFoot[0]+g.frontFoot[0])/2,36],[x+128,Math.min(44,pose.width*.35)]])for(let yy=235;yy<=242;yy++)for(let xx=Math.floor(cx-rx);xx<=cx+rx;xx++)if((xx-cx)**2/rx**2+(yy-239)**2/12<1)pixel(shadow,xx,yy,[26,36,38,255]);
  const shake=effects&&(options.shake??true)&&age>=0&&age<64?Math.round(p.shake*(1-age/64)):0,camera:SwordPoint=[shake?shake*(Math.floor(age/12)%2?-1:1):0,r.skill==='HEAVY_CLEAVE'&&shake>0?Math.floor(shake/2):0];
  return{actor,geometry:g,contact,enemyOffset:[x,32] as SwordPoint,...(face?{enemyFace:[x+face[0],32+face[1]] as SwordPoint}:{}),enemyPose:after>=0&&after<120?'HURT':after>=120&&after<260?'RECOVER':'IDLE',enemyBounds:{left:eb.left+x,right:eb.right+x,top:eb.top+32,bottom:eb.bottom+32},stage:this.stage(r,time),duration:r.duration,impactAt:r.impactAt,baseTime:native,camera,cues:effects?r.cues.filter(c=>time>=c.start&&time<c.end).map(c=>c.role):[],layers:{shadow:shadow.pixels,actor:actorLayer.pixels,enemy:enemyLayer.pixels,back:parts.back,front:parts.front}};
 }
 public encounter(casts:CombatCast[],focus:string):CombatEncounter{
  if(!casts.length||casts.length>6||new Set(casts.map(c=>c.id)).size!==casts.length||!casts.some(c=>c.id===focus))throw new RangeError('Invalid encounter cast or focus');
  for(const c of casts){this.validate(c.recipe);if(!c.id||!Number.isSafeInteger(c.start)||c.start<0||![0,1,2].includes(c.lane))throw new RangeError('Invalid encounter timing or lane');}
  for(let lane=0;lane<3;lane++){const sorted=casts.filter(c=>c.lane===lane).sort((a,b)=>a.start-b.start);for(let n=1;n<sorted.length;n++)if(sorted[n].start<sorted[n-1].start+sorted[n-1].recipe.duration)throw new RangeError('A lane cannot overlap its own unfinished cast');}
  return{version:'combat-encounter-1',libraryDigest:LIBRARY,focus,casts:structuredClone(casts),duration:Math.max(...casts.map(c=>c.start+c.recipe.duration))+200};
 }
 public renderEncounter(r:CombatEncounter,time:number,options:CombatPresentationOptions={}){
  if(!Number.isSafeInteger(time)||time<0||canonicalJson(r)!==canonicalJson(this.encounter(r.casts,r.focus)))throw new Error('Encounter recipe does not match');
  const out=combatBackground(384,448,56),layers:{cast:CombatCast;frame:ReturnType<CardinalCombatPresentation['renderFrame']>;dy:number}[]=[],protectedPixels=new Uint8Array(384*448),targetPixels=new Uint8Array(384*448),focusLane=r.casts.find(c=>c.id===r.focus)!.lane;let camera:SwordPoint=[0,0];
  for(let lane=0;lane<3;lane++){const candidates=r.casts.filter(c=>c.lane===lane).sort((a,b)=>a.start-b.start),cast=candidates.filter(c=>c.start<=time).at(-1)??candidates[0];if(!cast)continue;const local=time<cast.start?0:time-cast.start,frame=this.renderFrame(cast.recipe,local,{effects:(options.effects??true)&&time>=cast.start,shake:false,secondary:cast.lane!==r.casts.find(c=>c.id===r.focus)!.lane}),dy=lane*142-108;layers.push({cast,frame,dy});const a=frame.layers.actor;for(let n=0;n<a.length/4;n++)if(a[n*4+3]){const x=n%384,y=Math.floor(n/384)+dy;if(y>=0&&y<448)protectedPixels[y*384+x]=1;}
   if(cast.lane===focusLane)for(let n=0;n<frame.layers.enemy.length/4;n++)if(frame.layers.enemy[n*4+3]){const x=n%384,y=Math.floor(n/384)+dy;if(y>=0&&y<448)targetPixels[y*384+x]=1;}
   if(options.shake!==false&&options.effects!==false&&local>=cast.recipe.impactAt&&local<cast.recipe.impactAt+64){const force=POLICIES[cast.recipe.skill].shake-Math.floor((local-cast.recipe.impactAt)/32);if(force>Math.abs(camera[0]))camera=[force*(Math.floor(time/12)%2?-1:1),0];}
  }
  const scene=combatSurface(384,448);let hiddenEffectPixels=0;
  for(const l of layers){const{frame,dy,cast}=l;const front=new Uint8ClampedArray(frame.layers.front),back=new Uint8ClampedArray(frame.layers.back);for(let n=0;n<front.length/4;n++){const y=Math.floor(n/384)+dy,x=n%384;if(y<0||y>=448||!protectedPixels[y*384+x]&&!(cast.lane!==focusLane&&targetPixels[y*384+x]))continue;if(front[n*4+3]||back[n*4+3])hiddenEffectPixels++;front.fill(0,n*4,n*4+4);back.fill(0,n*4,n*4+4);}
   composite(scene,frame.layers.shadow,384,0,dy);composite(scene,frame.layers.enemy,384,0,dy);composite(scene,back,384,0,dy);composite(scene,frame.layers.actor,384,0,dy);composite(scene,front,384,0,dy);
   if(cast.lane===r.casts.find(c=>c.id===r.focus)!.lane){const b=frame.enemyBounds,y=b.bottom+dy+4;stroke(scene,[b.left+5,y],[Math.min(b.right-5,b.left+34),y],[170,153,105,255]);stroke(scene,[b.left+5,y],[b.left+5,y-3],[170,153,105,255]);}
  }
  // Redraw all actors after every effect, preventing cross-lane particle occlusion.
  for(const l of layers)composite(scene,l.frame.layers.actor,384,0,l.dy);composite(out,scene.pixels,384,...camera);
  return{pixels:out.pixels,width:384,height:448,camera,hiddenEffectPixels,focus:r.focus,activeCasts:layers.filter(l=>time>=l.cast.start&&time<l.cast.start+l.cast.recipe.duration).map(l=>({id:l.cast.id,secondary:l.cast.lane!==r.casts.find(c=>c.id===r.focus)!.lane})),layers};
 }
}
