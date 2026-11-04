import type {PixelWeapon} from './CardinalPixelPilot.js';
import {accentSword,SWORD_ACCENT_DIGEST,SWORD_SKILL_ACCENTS,type SwordSkillAccent} from './SwordSkillAccent.js';
import {SWORD_SWEEP_VERSION,SWORD_SWEEP_DIGEST,sampleHorizontalSword,swordImpactProfile,type SwordImpactStyle} from './SwordHorizontalMotion.js';
import {SWORD_POLISH_VERSION,SWORD_POLISH_DIGEST,samplePolishedSwordMotion,POLISHED_IMPACTS,COMBO_HITS,COMBO_END,type SwordEdition} from './SwordPolishMotion.js';
import {ALL_SWORD_MOTIONS,POLISHED_SWORD_MOTIONS,SWORD_MOTIONS,SWORD_MOTION_VERSION,SWORD_MOTION_DIGEST,sampleSwordMotion,type SwordMotion} from './SwordMotionTemplates.js';
import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {SeededPRNG} from '../prng/SeededPRNG.js';
import {CardinalPixelStudio,type StudioCatalog,type StudioRecipe,type StudioPose} from './CardinalPixelStudio.js';
import {Q,rotation,rotate,track,quant,mix,clamp,solveArm,type SwordPoint} from './SwordMath.js';

export const SWORD_IMPACT=320;
export const SWORD_DURATION=760;
export const SWORD_HITSTOP_END=368;
export const SWORD_PHASE_TIMES:Readonly<Record<StudioPose,number>>={IDLE:0,ANTICIPATE:145,WINDUP:240,RELEASE:300,STRIKE:320,FOLLOWTHROUGH:409,RECOVER:535,SETTLE:690,GUARD:0,HURT:0};
const PHASES:readonly StudioPose[]=['IDLE','ANTICIPATE','WINDUP','RELEASE','STRIKE','FOLLOWTHROUGH','RECOVER','SETTLE'];
const BOUNDS=[0,90,200,248,320,368,450,620,760] as const;
const PARTS=['TORSO','HIPS','REAR_LEG','FRONT_LEG','UPPER_ARM','FOREARM','HAND','FREE_ARM','SCARF','HEAD'] as const;
type PartName=typeof PARTS[number];
export interface SwordPart {width:number;height:number;pivot:SwordPoint;palette:'MAIN'|'HEAD';pixels:number[];clothPixels:number[]}
export interface SwordRig {
 version:'sword-rig-assets-1';width:256;height:224;ground:208;palette:number[][];headPalette:number[][];
 parts:Record<PartName,SwordPart>;
 secondary?:Record<'CROWN'|'BACK',{part:SwordPart;headPivot:SwordPoint}>;
 binding?:{actor:string;weapon:PixelWeapon};offhand?:SwordPoint;
 secondaryWeapon?:{part:SwordRig['weapon'];angle:number;grip?:{version:'secondary-grip-1';offset:SwordPoint}};
 restingBlade?:{version:'weapon-rest-1';turn:number};
 weapon:{width:number;height:number;pixels:number[];pivot:SwordPoint;tip:SwordPoint;palette:number[][]};
}
export interface SwordStudyRecipe {version:'sword-study-1.0.0';rigDigest:string;scene:StudioRecipe;layout?:'FIT_SCENE_1';accent?:{version:'sword-skill-accent-1';style:SwordSkillAccent;digest:string};motion?:{version:typeof SWORD_MOTION_VERSION|typeof SWORD_POLISH_VERSION|typeof SWORD_SWEEP_VERSION;style:Exclude<SwordMotion,'REFERENCE'>;digest:string}}
export interface SwordGeometry {
 time:number;effectiveTime:number;phase:StudioPose;index:number;duration:number;impactAt:number;impactAge:number;ended:boolean;
 hips:SwordPoint;head:SwordPoint;shoulder:SwordPoint;elbow:SwordPoint;hand:SwordPoint;
 rearFoot:SwordPoint;frontFoot:SwordPoint;lean:number;scarfAngle:number;freeArmAngle:number;bladeAngle:number;
 tip:SwordPoint;inner:SwordPoint;headAngle?:number;bladeScale?:number;torsoScaleX?:number;reaction?:SwordPoint;waistLean?:number;hairCrown?:number;hairBack?:number;weaponBehind?:boolean;handBehind?:boolean;strikeIndex?:number;swingIndex?:number;strikeMotion?:string;swingTime?:number;trailStart?:number;stopDuration?:number;bladeBasis?:[number,number,number,number];gripAngle?:number;sweepRibbon?:boolean;offShoulder?:SwordPoint;offElbow?:SwordPoint;offHand?:SwordPoint;offGripAngle?:number;
}
type Surface={width:number;height:number;pixels:Uint8ClampedArray};
const surface=(width=256,height=224):Surface=>({width,height,pixels:new Uint8ClampedArray(width*height*4)});
const put=(out:Surface,x:number,y:number,color:ArrayLike<number>)=>{if(x>=0&&y>=0&&x<out.width&&y<out.height&&color[3])out.pixels.set(color,(y*out.width+x)*4);};
const blit=(out:Surface,pixels:Uint8ClampedArray,width:number,x:number,y:number)=>{for(let n=0;n<pixels.length/4;n++)if(pixels[n*4+3])put(out,n%width+x,Math.floor(n/width)+y,pixels.subarray(n*4,n*4+4));};
const point=(x:number,y:number):SwordPoint=>[quant(x),quant(y)];
const plus=(a:SwordPoint,b:SwordPoint):SwordPoint=>point(a[0]+b[0],a[1]+b[1]);
const lerpPoint=(a:SwordPoint,b:SwordPoint,u:number):SwordPoint=>point(mix(a[0],b[0],u),mix(a[1],b[1],u));
const validTime=(n:number)=>Number.isSafeInteger(n)&&n>=0;

/** One reference attack: fixed artwork, connected limbs and a trail swept by the actual blade. */
export class CardinalSwordStudy {
 public static readonly version='sword-study-1.0.0' as const;
 public readonly digest:string;
 private readonly rig:SwordRig;
 private readonly enemies:Record<string,{poses:Record<'IDLE'|'HURT'|'RECOVER',{x:number;y:number;width:number;height:number;fronts:number[]}>}>;
 private readonly baseline:CardinalPixelStudio;
 private readonly actorCache=new Map<string,Uint8ClampedArray>();
 private readonly clothMasks=new Map<PartName,Set<number>>();
 private readonly colors=new Map<string,number[][]>();
 private backdrop?:Uint8ClampedArray;

 public constructor(catalog:StudioCatalog,rig:SwordRig,public readonly motion:SwordMotion='REFERENCE',public readonly edition:SwordEdition=motion==='SWEEP'?'HORIZONTAL':motion==='TRIPLE'?'POLISHED':'CLASSIC',public readonly fitScene=false,public readonly accent?:SwordSkillAccent,baseline?:CardinalPixelStudio){
  if(accent!==undefined&&!SWORD_SKILL_ACCENTS.includes(accent)||accent!==undefined&&!['SWEEP','THRUST','OVERHEAD'].includes(motion)||typeof fitScene!=='boolean'||fitScene&&motion==='TRIPLE'||!ALL_SWORD_MOTIONS.includes(motion)||!['CLASSIC','POLISHED','HORIZONTAL'].includes(edition)||motion==='TRIPLE'&&edition!=='POLISHED'||motion==='SWEEP'&&edition!=='HORIZONTAL'||edition==='HORIZONTAL'&&motion!=='SWEEP')throw new RangeError('Unsupported sword motion');
  this.baseline=baseline??new CardinalPixelStudio(catalog);this.rig=structuredClone(rig);
  // Geometry needs dimensions and the first opaque pixel in each row, not a
  // second copy of every actor, weapon and enemy pixel. Keep an isolated snapshot.
  this.enemies=Object.fromEntries(Object.entries(catalog.enemies).map(([id,enemy])=>[id,{poses:Object.fromEntries((['IDLE','HURT','RECOVER'] as const).map(name=>{
   const pose=enemy.poses[name],fronts=Array.from({length:pose.height},(_,y)=>{
    for(let x=0;x<pose.width;x++)if(enemy.palette[pose.pixels[y*pose.width+x]][3])return x;
    return -1;
   });
   return[name,{x:pose.x,y:pose.y,width:pose.width,height:pose.height,fronts}];
  })) as Record<'IDLE'|'HURT'|'RECOVER',{x:number;y:number;width:number;height:number;fronts:number[]}>}]));
  if(rig.version!=='sword-rig-assets-1'||rig.width!==256||rig.height!==224||rig.ground!==208)throw new Error('Unsupported sword rig');
  if(rig.restingBlade&&(rig.restingBlade.version!=='weapon-rest-1'||!Number.isFinite(rig.restingBlade.turn)||Math.abs(rig.restingBlade.turn)>45))throw new Error('Invalid resting blade policy');
  const grip=rig.secondaryWeapon?.grip;if(grip&&(grip.version!=='secondary-grip-1'||grip.offset.length!==2||grip.offset.some(v=>!Number.isFinite(v)||Math.abs(v)>40)))throw new Error('Invalid secondary grip policy');
  const palette=(p:number[][])=>{if(!Array.isArray(p)||p.length<2||p.length>256||p[0].some(v=>v!==0)||p.some(c=>c.length!==4||c.some(v=>!Number.isInteger(v)||v<0||v>255)||(c[3]!==0&&c[3]!==255)))throw new Error('Invalid sword palette');};
  palette(rig.palette);palette(rig.headPalette);palette(rig.weapon.palette);
  for(const name of PARTS){
   const p=rig.parts[name];if(!p||!['MAIN','HEAD'].includes(p.palette)||!Number.isInteger(p.width)||!Number.isInteger(p.height)||p.width<1||p.width>80||p.height<1||p.height>80||p.pixels.length!==p.width*p.height||p.pixels.some(i=>!Number.isInteger(i)||i<0||i>=(p.palette==='HEAD'?rig.headPalette:rig.palette).length)||p.pivot.length!==2||!p.pivot.every(Number.isFinite)||p.pivot[0]<0||p.pivot[0]>=p.width||p.pivot[1]<0||p.pivot[1]>=p.height||p.clothPixels.some(i=>!Number.isInteger(i)||i<0||i>=p.pixels.length))throw new Error('Invalid sword rig part');
   this.clothMasks.set(name,new Set(p.clothPixels));
  }
  if(rig.secondary)for(const name of ['CROWN','BACK'] as const){const h=rig.secondary[name],p=h?.part;if(!p||p.palette!=='HEAD'||!Number.isInteger(p.width)||!Number.isInteger(p.height)||p.width<1||p.width>80||p.height<1||p.height>80||p.pixels.length!==p.width*p.height||p.pixels.some(i=>!Number.isInteger(i)||i<0||i>=rig.headPalette.length)||p.pivot.length!==2||p.pivot.some((v,i)=>!Number.isFinite(v)||v<0||v>=(i?p.height:p.width))||h.headPivot.length!==2||h.headPivot.some(v=>!Number.isFinite(v)))throw new Error('Invalid secondary hair part');}
  const w=rig.weapon;if(w.pixels.length!==w.width*w.height||w.pixels.some(i=>!Number.isInteger(i)||i<0||i>=w.palette.length)||w.tip[1]>=w.pivot[1]||w.pivot.some(v=>!Number.isFinite(v)))throw new Error('Invalid sword blade');
  if(rig.offhand&&(rig.offhand.length!==2||rig.offhand.some((v,i)=>!Number.isInteger(v)||v<0||v>=(i?w.height:w.width))||!w.palette[w.pixels[rig.offhand[1]*w.width+rig.offhand[0]]][3]))throw new Error('Offhand grip must lie on the weapon shaft');
  if(rig.secondaryWeapon){const s=rig.secondaryWeapon;palette(s.part.palette);if(!Number.isFinite(s.angle)||s.part.width<1||s.part.height<1||s.part.pixels.length!==s.part.width*s.part.height||s.part.pixels.some(i=>!Number.isInteger(i)||i<0||i>=s.part.palette.length)||s.part.pivot.some((v,i)=>!Number.isInteger(v)||v<0||v>=(i?s.part.height:s.part.width))||!s.part.palette[s.part.pixels[s.part.pivot[1]*s.part.width+s.part.pivot[0]]][3])throw new Error('Invalid secondary equipment');}
  this.digest=sha256(canonicalJson(this.rig));
 }
 public recipe(input:Parameters<CardinalPixelStudio['recipe']>[0]):SwordStudyRecipe{
  if(input.actor!==(this.rig.binding?.actor??'PLAYER')||input.weapon!==(this.rig.binding?.weapon??'SWORD_1H'))throw new RangeError('Sword study supports PLAYER with SWORD_1H');
  return{version:CardinalSwordStudy.version,rigDigest:this.digest,scene:this.baseline.recipe(input),...(this.accent?{accent:{version:'sword-skill-accent-1' as const,style:this.accent,digest:SWORD_ACCENT_DIGEST}}:{}),...(this.fitScene?{layout:'FIT_SCENE_1' as const}:{}),...(this.motion==='REFERENCE'?{}:{motion:{version:this.motion==='SWEEP'?SWORD_SWEEP_VERSION:this.polished?SWORD_POLISH_VERSION:SWORD_MOTION_VERSION,style:this.motion,digest:this.motion==='SWEEP'?SWORD_SWEEP_DIGEST:this.polished?SWORD_POLISH_DIGEST:SWORD_MOTION_DIGEST}})};
 }
 public get polished():boolean{return this.edition!=='CLASSIC'&&this.motion!=='REFERENCE';}
 public get nativeDuration():number{return this.motion==='TRIPLE'?COMBO_END:760;}
 public get impactTimes():readonly number[]{return this.motion==='TRIPLE'?COMBO_HITS:[320];}
 private validate(r:SwordStudyRecipe):void{if(canonicalJson(r)!==canonicalJson(this.recipe(r.scene)))throw new Error('Sword recipe version, asset digest or selections do not match');}

 private bladePoint(hand:SwordPoint,angle:number,local:SwordPoint):SwordPoint{
  return plus(hand,rotate([local[0]-this.rig.weapon.pivot[0],local[1]-this.rig.weapon.pivot[1]],angle));
 }
 private aim(enemy:string):number{
  const e=this.enemies[enemy].poses.IDLE,target=clamp(e.y+e.height*.45,145,177),w=this.rig.weapon;let best=90,error=Infinity;
  for(let angle=60;angle<=110;angle+=.5){const tip=this.bladePoint([158,153],angle,w.tip),distance=Math.abs(tip[1]-target);if(distance<error){best=angle;error=distance;}}
  return best;
 }
 public sample(recipe:SwordStudyRecipe,elapsed:number):SwordGeometry{this.validate(recipe);if(!validTime(elapsed))throw new RangeError('Invalid sword time');return this.geometry(recipe,elapsed);}
 private geometry(r:SwordStudyRecipe,elapsed:number):SwordGeometry{
  const raw=this.rawGeometry(r,elapsed),g=this.restingGeometry(this.accent?accentSword(raw,this.rig.weapon,this.accent):raw);if(!this.fitScene)return this.offhandGeometry(g);
  const hit=elapsed===320?g:this.accent?accentSword(this.rawGeometry(r,320),this.rig.weapon,this.accent):this.rawGeometry(r,320),enemy=this.enemies[r.scene.enemy],right=Math.max(...(['IDLE','HURT','RECOVER'] as const).map(p=>enemy.poses[p].x+enemy.poses[p].width-1)),front=this.frontAt(r,'IDLE',Math.round(hit.tip[1])),limit=370-(right-front),delta=Math.min(0,limit-hit.tip[0]);
  if(delta){const shift=delta*track(g.effectiveTime,[[0,0],[200,0],[320,1],[368,1],[500,1],[620,0],[760,0]]);for(const key of ['hips','head','shoulder','elbow','hand','frontFoot','tip','inner'] as const)g[key]=point(g[key][0]+shift,g[key][1]);}return this.offhandGeometry(g);
 }
 private restingGeometry(g:SwordGeometry):SwordGeometry{
  const policy=this.rig.restingBlade;if(!policy)return g;
  const turn=policy.turn*track(g.effectiveTime,[[0,1],[90,1],[200,0],[620,0],[760,1]]);if(!turn)return g;
  // Rotate around the accepted grip. The strike, body, face and supporting feet stay authored.
  const [c,s]=rotation(g.bladeAngle),b=g.bladeBasis??[c/Q,s/Q,-s/Q*(g.bladeScale??1),c/Q*(g.bladeScale??1)],[rc,rs]=rotation(turn);
  const basis:[number,number,number,number]=[(rc*b[0]-rs*b[1])/Q,(rs*b[0]+rc*b[1])/Q,(rc*b[2]-rs*b[3])/Q,(rs*b[2]+rc*b[3])/Q];
  g.gripAngle=(g.gripAngle??g.bladeAngle*.45)+turn*.45;g.bladeAngle+=turn;g.bladeBasis=basis;
  const w=this.rig.weapon,at=(p:SwordPoint):SwordPoint=>{const x=p[0]-w.pivot[0],y=p[1]-w.pivot[1];return point(g.hand[0]+basis[0]*x+basis[2]*y,g.hand[1]+basis[1]*x+basis[3]*y);};
  g.tip=at(w.tip);g.inner=at([w.tip[0],w.pivot[1]+(w.tip[1]-w.pivot[1])*.45]);return g;
 }
 private offhandGeometry(g:SwordGeometry):SwordGeometry{
  if(this.rig.secondaryWeapon){g.offShoulder=plus(g.hips,rotate([-17,-20],g.lean));const grip=this.rig.secondaryWeapon.grip;g.offHand=plus(g.hips,rotate(grip?.offset??[-22,10],g.lean*.4));const arm=solveArm(g.offShoulder,g.offHand);g.offElbow=arm.elbow;if(grip){g.offHand=arm.hand;g.offGripAngle=(this.rig.secondaryWeapon.angle+g.lean*.4)*.45;}return g;}
  if(!this.rig.offhand)return g;const w=this.rig.weapon,[c,s]=rotation(g.bladeAngle),b=g.bladeBasis??[c/Q,s/Q,-s/Q*(g.bladeScale??1),c/Q*(g.bladeScale??1)],x=this.rig.offhand[0]-w.pivot[0],y=this.rig.offhand[1]-w.pivot[1];
  g.offShoulder=plus(g.hips,rotate([8,-16],g.lean));g.offHand=plus(g.hand,[b[0]*x+b[2]*y,b[1]*x+b[3]*y]);const dx=g.offHand[0]-g.offShoulder[0],dy=g.offHand[1]-g.offShoulder[1],distance=Math.hypot(dx,dy);if(distance>34.8)g.offShoulder=plus(g.offShoulder,[dx/distance*(distance-34.8),dy/distance*(distance-34.8)]);const arm=solveArm(g.offShoulder,g.offHand);g.offElbow=arm.elbow;return g;
 }
 private rawGeometry(r:SwordStudyRecipe,elapsed:number):SwordGeometry{
  if(this.motion!=='REFERENCE'){const e=this.enemies[r.scene.enemy].poses.IDLE,target=clamp(e.y+e.height*.45,145,177);if(this.motion==='SWEEP')return sampleHorizontalSword(elapsed,target,this.rig.weapon,Math.min(242,368-(e.x+e.width-1-this.frontAt(r,'IDLE',Math.round(target)))));return this.polished?samplePolishedSwordMotion(this.motion,elapsed,target,this.rig.weapon,Math.min(242,368-(e.x+e.width-1-this.frontAt(r,'IDLE',Math.round(target))))):sampleSwordMotion(this.motion as 'THRUST'|'CROSSCUT'|'OVERHEAD',elapsed,target,this.rig.weapon);}
  const ended=elapsed>=760,t=ended?0:elapsed>=320&&elapsed<368?320:elapsed,aim=this.aim(r.scene.enemy);
  let index=0;while(index<7&&elapsed>=BOUNDS[index+1])index++;
  const hips: SwordPoint=[track(t,[[0,104],[90,102],[200,100],[248,100],[320,107],[368,107],[450,110],[620,102],[760,104]]),track(t,[[0,171],[90,172],[200,173],[248,173],[320,170],[368,170],[450,174],[620,172],[760,171]])];
  const lean=track(t,[[0,0],[90,-5],[200,-11],[248,-11],[320,10],[368,10],[450,6],[620,-2],[760,0]]);
  const head:SwordPoint=[track(t,[[0,106],[90,104],[200,100],[248,100],[320,115],[368,115],[450,116],[620,108],[760,106]]),track(t,[[0,159],[90,160],[200,161],[248,161],[320,157],[368,157],[450,160],[620,160],[760,159]])];
  const shoulder=plus(hips,rotate([14,-21],lean));
  let target:SwordPoint;
  if(t>=248&&t<=320){const u=((t-248)/72)**2,a=lerpPoint([132,123],[138,116],u),b=lerpPoint([138,116],[158,137],u),c=lerpPoint([158,137],[158,153],u);target=lerpPoint(lerpPoint(a,b,u),lerpPoint(b,c,u),u);}
  else target=[track(t,[[0,128],[90,130],[200,132],[248,132],[320,158],[368,158],[450,155],[620,128],[760,128]]),track(t,[[0,177],[90,165],[200,123],[248,123],[320,153],[368,153],[450,179],[620,176],[760,177]])];
  const{elbow,hand}=solveArm(shoulder,target);
  let bladeAngle=t>=248&&t<=320?mix(-65,aim,((t-248)/72)**2):track(t,[[0,20],[90,5],[200,-65],[248,-65],[320,aim],[368,aim],[450,109],[550,65],[620,30],[760,20]]);
  const length=this.rig.weapon.pivot[1]-this.rig.weapon.tip[1];
  while(bladeAngle>90&&this.bladePoint(hand,bladeAngle,this.rig.weapon.tip)[1]>206)bladeAngle-=.5;
  const tip=this.bladePoint(hand,bladeAngle,this.rig.weapon.tip),inner=this.bladePoint(hand,bladeAngle,[this.rig.weapon.tip[0],this.rig.weapon.tip[1]+length*.55]);
  return{time:elapsed,effectiveTime:t,phase:ended?'IDLE':PHASES[index],index:ended?0:index,duration:760,impactAt:320,impactAge:elapsed-320,ended,hips,head,shoulder,elbow,hand,lean,
   scarfAngle:track(t,[[0,-12],[90,-18],[200,-5],[248,15],[320,8],[368,8],[450,30],[620,-16],[760,-12]]),freeArmAngle:track(t,[[0,0],[90,10],[200,28],[248,28],[320,-22],[368,-22],[450,-15],[620,5],[760,0]]),bladeAngle,
   rearFoot:[75,208],frontFoot:[track(t,[[0,119],[200,119],[248,121],[320,137],[368,137],[500,137],[560,131],[620,119],[760,119]]),track(t,[[0,208],[200,208],[248,204],[320,208],[368,208],[500,208],[560,205],[620,208],[760,208]])],tip,inner};
 }

 private palette(name:PartName,variant:number):number[][]{
  const part=this.rig.parts[name];if(part.palette==='HEAD')return this.rig.headPalette;
  const key=`cloth/${variant}`;let palette=this.colors.get(key);if(palette)return palette;
  palette=this.rig.palette.map(c=>{const[r,g,b,a]=c;if(!a||!variant||!(g>r*1.35&&b>r*1.25))return [...c];const l=Math.max(r,g,b);return variant===1?[Math.round(l*.76),Math.round(l*.86),Math.round(l*.62),255]:[Math.round(l*.64),Math.round(l*.72),Math.round(l*.9),255];});this.colors.set(key,palette);return palette;
 }
 private weaponPalette(variant:number):number[][]{
  const key=`gem/${variant}`;let palette=this.colors.get(key);if(palette)return palette;
  palette=this.rig.weapon.palette.map(c=>{const[r,g,b,a]=c;if(!a||!variant||!(g>r*1.4&&b>r*1.4))return [...c];return variant===1?[g,Math.round(g*.60),Math.round(g*.34),255]:[Math.round(g*.75),Math.round(g*.56),g,255];});this.colors.set(key,palette);return palette;
 }
 private affine(out:Surface,part:SwordPart,palette:number[][],anchor:SwordPoint,origin:SwordPoint,matrix:readonly number[],startY=0,endY=part.height,mask?:Set<number>):void{
  const[a,b,c,d]=matrix,det=a*d-b*c;if(Math.abs(det)<.0001)return;
  const corners=[[0,startY],[part.width,startY],[0,endY],[part.width,endY]].map(([x,y])=>[origin[0]+a*(x-anchor[0])+c*(y-anchor[1]),origin[1]+b*(x-anchor[0])+d*(y-anchor[1])]);
  const left=Math.max(0,Math.floor(Math.min(...corners.map(p=>p[0])))-1),right=Math.min(out.width-1,Math.ceil(Math.max(...corners.map(p=>p[0])))+1),top=Math.max(0,Math.floor(Math.min(...corners.map(p=>p[1])))-1),bottom=Math.min(out.height-1,Math.ceil(Math.max(...corners.map(p=>p[1])))+1);
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
   const dx=x-origin[0],dy=y-origin[1],sx=Math.round((d*dx-c*dy)/det+anchor[0]),sy=Math.round((-b*dx+a*dy)/det+anchor[1]);if(sx<0||sy<startY||sx>=part.width||sy>=endY)continue;
   const n=sy*part.width+sx,index=part.pixels[n],color=mask&&!mask.has(n)?this.rig.palette[index]:palette[index];put(out,x,y,color);
  }
 }
 private stamp(out:Surface,name:PartName,origin:SwordPoint,angle:number,variant:number,scaleX=1):void{const p=this.rig.parts[name],[c,s]=rotation(angle);this.affine(out,p,this.palette(name,variant),p.pivot,origin,[c/Q*scaleX,s/Q*scaleX,-s/Q,c/Q],0,p.height,p.palette==='MAIN'?this.clothMasks.get(name):undefined);}
 private segment(out:Surface,name:PartName,from:SwordPoint,to:SwordPoint,sourceFrom:SwordPoint,sourceTo:SwordPoint,variant:number,startY=0,endY=this.rig.parts[name].height):void{
  const p=this.rig.parts[name],sx=sourceTo[0]-sourceFrom[0],sy=sourceTo[1]-sourceFrom[1],sl=Math.hypot(sx,sy),dx=to[0]-from[0],dy=to[1]-from[1],dl=Math.hypot(dx,dy)||1,ux=sx/sl,uy=sy/sl,vx=-uy,vy=ux,ax=dx/sl,ay=dy/sl,bx=-dy/dl,by=dx/dl;
  this.affine(out,p,this.palette(name,variant),sourceFrom,from,[ax*ux+bx*vx,ay*ux+by*vx,ax*uy+bx*vy,ay*uy+by*vy].map(v=>Math.round(v*Q)/Q),startY,endY,this.clothMasks.get(name));
 }
 private leg(out:Surface,name:'REAR_LEG'|'FRONT_LEG',hip:SwordPoint,foot:SwordPoint,variant:number):void{
  const p=this.rig.parts[name],ankle:SwordPoint=[foot[0],foot[1]-10],sourceHip:SwordPoint=[name==='REAR_LEG'?12:9,2],sourceAnkle:SwordPoint=[10,26];
  this.segment(out,name,hip,ankle,sourceHip,sourceAnkle,variant,0,28);
  this.affine(out,p,this.palette(name,variant),[10,36],foot,[1,0,0,1],26,36,this.clothMasks.get(name));
 }
 private paintSecondary(out:Surface,g:SwordGeometry):void{
  if(this.rig.secondaryWeapon&&g.offHand){const {part:w,angle}=this.rig.secondaryWeapon,[c,s]=rotation(angle+g.lean*.4);this.affine(out,{...w,palette:'MAIN',clothPixels:[]},w.palette,w.pivot,g.offHand,[c/Q,s/Q,-s/Q,c/Q]);}
 }
 private paintMain(out:Surface,r:SwordStudyRecipe,g:SwordGeometry):void{
  const w=this.rig.weapon,[c,s]=rotation(g.bladeAngle),p:SwordPart={...w,palette:'MAIN',clothPixels:[]};this.affine(out,p,this.weaponPalette(r.scene.gem),w.pivot,g.hand,g.bladeBasis??[c/Q,s/Q,-s/Q*(g.bladeScale??1),c/Q*(g.bladeScale??1)]);
 }
 private paintHead(out:Surface,g:SwordGeometry,variant:number):void{
  const hair=(name:'CROWN'|'BACK',angle:number)=>{const h=this.rig.secondary?.[name];if(!h||!this.polished)return;const local:SwordPoint=[h.headPivot[0]-this.rig.parts.HEAD.pivot[0],h.headPivot[1]-this.rig.parts.HEAD.pivot[1]],origin=plus(g.head,rotate(local,g.headAngle??0)),[c,s]=rotation((g.headAngle??0)+angle);this.affine(out,h.part,this.rig.headPalette,h.part.pivot,origin,[c/Q,s/Q,-s/Q,c/Q]);};
  hair('BACK',g.hairBack??0);this.stamp(out,'HEAD',g.head,g.headAngle??0,variant);hair('CROWN',g.hairCrown??0);
 }
 /** Unoccluded authored layers for silhouette audits; uses the exact actor transforms. */
 public renderAttachments(recipe:SwordStudyRecipe,time:number){
  const g=this.sample(recipe,time),head=surface(),secondary=surface(),main=surface();this.paintHead(head,g,recipe.scene.cloth);this.paintSecondary(secondary,g);this.paintMain(main,recipe,g);return{head:head.pixels,secondary:secondary.pixels,main:main.pixels,width:256 as const,height:224 as const};
 }
 private actorPixels(r:SwordStudyRecipe,g:SwordGeometry):Uint8ClampedArray{
  const key=`${r.scene.cloth}/${r.scene.gem}/${r.scene.enemy}/${g.effectiveTime}`,cached=this.actorCache.get(key);if(cached)return cached;
  const out=surface(),variant=r.scene.cloth,hips=g.hips,behind=g.weaponBehind??g.bladeAngle<0;
  this.leg(out,'REAR_LEG',[hips[0]-10,hips[1]+4],g.rearFoot,variant);
  const freeShoulder=plus(hips,rotate([-17,-20],g.lean));if(g.offShoulder&&g.offElbow&&g.offHand){this.segment(out,'UPPER_ARM',g.offShoulder,g.offElbow,[2,5],[16,5],variant);this.segment(out,'FOREARM',g.offElbow,g.offHand,[2,5],[15,5],variant);}else this.stamp(out,'FREE_ARM',freeShoulder,g.freeArmAngle,variant);
  this.stamp(out,'SCARF',[g.head[0]-15,g.head[1]-6],g.scarfAngle,variant);
  const weapon=()=>this.paintMain(out,r,g);
  if(behind)weapon();
  this.leg(out,'FRONT_LEG',[hips[0]+9,hips[1]+4],g.frontFoot,variant);
  this.stamp(out,'TORSO',hips,g.lean,variant,g.torsoScaleX??1);this.stamp(out,'HIPS',[hips[0],hips[1]+4],g.waistLean??g.lean*.35,variant);
  this.paintSecondary(out,g);
  const direction: SwordPoint=[g.hand[0]-g.elbow[0],g.hand[1]-g.elbow[1]],length=Math.hypot(...direction),wrist:SwordPoint=[g.hand[0]-direction[0]/length*3,g.hand[1]-direction[1]/length*3];
  const arms=()=>{this.segment(out,'UPPER_ARM',g.shoulder,g.elbow,[2,5],[16,5],variant);this.segment(out,'FOREARM',g.elbow,wrist,[2,5],[15,5],variant);};
  if(behind)arms();
  if(g.handBehind)this.stamp(out,'HAND',g.hand,g.gripAngle??g.bladeAngle*.45,variant);
  this.paintHead(out,g,variant);
  if(!behind)arms();
  if(!behind)weapon();
  if(!g.handBehind)this.stamp(out,'HAND',g.hand,g.gripAngle??g.bladeAngle*.45,variant);if(g.offHand)this.stamp(out,'HAND',g.offHand,g.offGripAngle??g.gripAngle??g.bladeAngle*.45,variant);
  if(this.actorCache.size>=96)this.actorCache.delete(this.actorCache.keys().next().value!);this.actorCache.set(key,out.pixels);return out.pixels;
 }
 public renderActor(recipe:SwordStudyRecipe,time:number):Uint8ClampedArray{const g=this.sample(recipe,time);return new Uint8ClampedArray(this.actorPixels(recipe,g));}
 public poseTime(pose:StudioPose):number{return this.motion==='TRIPLE'?({IDLE:0,ANTICIPATE:95,WINDUP:208,RELEASE:260,STRIKE:280,FOLLOWTHROUGH:350,RECOVER:1310,SETTLE:1500,GUARD:0,HURT:0} as const)[pose]:SWORD_PHASE_TIMES[pose];}
 public renderPose(recipe:SwordStudyRecipe,pose:StudioPose):Uint8ClampedArray{
  this.validate(recipe);if(!Object.hasOwn(SWORD_PHASE_TIMES,pose))throw new RangeError('Unsupported sword pose');if(pose==='GUARD'||pose==='HURT')return this.baseline.renderActor(recipe.scene,pose);return this.renderActor(recipe,this.poseTime(pose));
 }

 private triangle(out:Surface,a:SwordPoint,b:SwordPoint,c:SwordPoint,color:number[]):void{
  const edge=(p:SwordPoint,q:SwordPoint,x:number,y:number)=>(q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(x-p[0]);
  if(Math.abs(edge(a,b,...c))<.05)return;if(edge(a,b,...c)<0)[b,c]=[c,b];
  for(let y=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));y<=Math.min(out.height-1,Math.ceil(Math.max(a[1],b[1],c[1])));y++)for(let x=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])));x<=Math.min(out.width-1,Math.ceil(Math.max(a[0],b[0],c[0])));x++)if(edge(a,b,x+.5,y+.5)>=0&&edge(b,c,x+.5,y+.5)>=0&&edge(c,a,x+.5,y+.5)>=0)put(out,x,y,color);
 }
 public renderSweepTrail(recipe:SwordStudyRecipe,time:number,colors:readonly[number[],number[]]=[[111,183,192,255],[255,248,217,255]],widthScale=1):Uint8ClampedArray{
  this.validate(recipe);if(this.motion!=='SWEEP'||!validTime(time)||!Number.isFinite(widthScale)||widthScale<.25||widthScale>3)throw new RangeError('Invalid horizontal trail');
  const out=surface(),g=this.geometry(recipe,time),swing=g.swingTime??time;if(g.ended||swing<254||swing>445)return out.pixels;
  const t=g.effectiveTime,fade=swing>=320&&swing<368?Math.max(.15,1-(swing-320)/58):swing>405?Math.max(0,(445-swing)/40):1,points=Array.from({length:11},(_,i)=>this.geometry(recipe,Math.max(248,t-40+i*4)).tip),weights=[0,.15,.4,.7,.9,1,1,.85,.6,.3,0];
  for(const [fraction,color]of [[1,colors[0]],[.25,colors[1]]] as const){
   const top:SwordPoint[]=[],bottom:SwordPoint[]=[];
   for(let i=0;i<points.length;i++){const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1,width=(3+Math.min(2,length/12))*weights[i]*fade*widthScale*fraction,n:SwordPoint=[-dy/length*width,dx/length*width];top.push([points[i][0]+n[0],points[i][1]+n[1]]);bottom.push([points[i][0]-n[0],points[i][1]-n[1]]);}
   for(let i=0;i<10;i++){this.triangle(out,top[i],top[i+1],bottom[i+1],color);this.triangle(out,top[i],bottom[i+1],bottom[i],color);}
  }return out.pixels;
 }
 private ribbon(r:SwordStudyRecipe,elapsed:number):Uint8ClampedArray{
  if(this.motion==='SWEEP')return this.renderSweepTrail(r,elapsed);
  const out=surface(),current=this.geometry(r,elapsed),swing=current.swingTime??elapsed;if(swing<254||swing>445||current.ended)return out.pixels;
  const time=this.polished?current.effectiveTime:elapsed>=320&&elapsed<368?320:elapsed,g=this.geometry(r,time),old=this.geometry(r,Math.max(g.trailStart??248,time-8)),speed=Math.hypot(g.tip[0]-old.tip[0],g.tip[1]-old.tip[1])/8,thickness=clamp(2+speed*3,2,12),weights=[0,.35,.8,1,.8,.4,.08];
  if((g.strikeMotion??this.motion)==='THRUST'){
   const previous=this.geometry(r,Math.max(g.trailStart??248,time-32)).tip,dx=g.tip[0]-previous[0],dy=g.tip[1]-previous[1],length=Math.hypot(dx,dy)||1,fade=swing>=320&&swing<368?Math.max(0,1-(swing-320)/48):swing>390?Math.max(0,(445-swing)/55):1,width=Math.min(4,1+speed*2)*fade;
   if(length>.5){const n:SwordPoint=[-dy/length*width,dx/length*width];this.triangle(out,previous,[g.tip[0]+n[0],g.tip[1]+n[1]],[g.tip[0]-n[0],g.tip[1]-n[1]],[111,183,192,255]);this.triangle(out,previous,[g.tip[0]+n[0]*.3,g.tip[1]+n[1]*.3],[g.tip[0]-n[0]*.3,g.tip[1]-n[1]*.3],[255,248,217,255]);}return out.pixels;
  }
  const fade=swing>=320&&swing<368?1-(swing-320)/65:swing>410?clamp((445-swing)/35,0,1):1,outer:SwordPoint[]=[],inner:SwordPoint[]=[],core:SwordPoint[]=[];
  for(let i=0;i<7;i++){
   const sample=this.geometry(r,Math.max(g.trailStart??248,time-24+i*4)),dx=sample.tip[0]-sample.hand[0],dy=sample.tip[1]-sample.hand[1],length=Math.hypot(dx,dy),width=thickness*weights[i]*fade;
   outer.push(sample.tip);inner.push(point(sample.tip[0]-dx/length*width,sample.tip[1]-dy/length*width));core.push(point(sample.tip[0]-dx/length*Math.min(width,2.5*fade),sample.tip[1]-dy/length*Math.min(width,2.5*fade)));
  }
  const main=fade>.5?[111,183,192,255]:[58,112,128,255],hot=fade>.75?[255,248,217,255]:[174,217,215,255];
  for(let i=0;i<6;i++){this.triangle(out,outer[i],outer[i+1],inner[i+1],main);this.triangle(out,outer[i],inner[i+1],inner[i],main);this.triangle(out,outer[i],outer[i+1],core[i+1],hot);this.triangle(out,outer[i],core[i+1],core[i],hot);}
  return out.pixels;
 }
 private frontAt(r:SwordStudyRecipe,pose:'IDLE'|'HURT'|'RECOVER',y:number):number{
  const p=this.enemies[r.scene.enemy].poses[pose],row=Math.round(y)-p.y;
  for(let delta=0;delta<12;delta++)for(const yy of delta?[row-delta,row+delta]:[row]){if(yy<0||yy>=p.height)continue;const x=p.fronts[yy];if(x>=0)return p.x+x;}
  return p.x;
 }
 public contact(recipe:SwordStudyRecipe,index=0):SwordPoint{if(!Number.isInteger(index)||index<0||index>=this.impactTimes.length)throw new RangeError('Invalid strike index');const g=this.sample(recipe,this.impactTimes[index]);return[Math.round(g.tip[0]),Math.round(g.tip[1])];}
 private impact(r:SwordStudyRecipe,time:number):Uint8ClampedArray{
  const out=surface(this.polished?384:256,224),current=this.geometry(r,time),age=current.impactAge;if(age<0||age>(this.polished?220:160))return out.pixels;const g=this.geometry(r,current.impactAt),origin:SwordPoint=[Math.round(g.tip[0]),Math.round(g.tip[1])],random=new SeededPRNG(r.scene.sparkSeed^(this.polished?(current.strikeIndex??0)*997:0)),warm=[255,245,211,255],steel=[149,207,210,255],dark=[68,111,126,255];
  const line=(a:SwordPoint,b:SwordPoint,color:number[])=>{let x=Math.round(a[0]),y=Math.round(a[1]);const xx=Math.round(b[0]),yy=Math.round(b[1]),dx=Math.abs(xx-x),dy=-Math.abs(yy-y),sx=x<xx?1:-1,sy=y<yy?1:-1;let error=dx+dy;while(true){put(out,x,y,color);if(x===xx&&y===yy)break;const e=2*error;if(e>=dy){error+=dy;x+=sx;}if(e<=dx){error+=dx;y+=sy;}}};
  if(this.polished){
   const style=(g.strikeMotion??'OVERHEAD') as SwordImpactStyle,profile=swordImpactProfile(style),direction=rotation(profile.angle),dx=direction[0]/Q,dy=direction[1]/Q;
   if(age<32){const size=age<10?9:age<20?6:3,along=style==='THRUST'?1.8:1.2,side=style==='THRUST'?.35:.7,a:SwordPoint=[origin[0]-dx*size*along,origin[1]-dy*size*along],b:SwordPoint=[origin[0]+dx*size*along,origin[1]+dy*size*along],c:SwordPoint=[origin[0]-dy*size*side,origin[1]+dx*size*side],d:SwordPoint=[origin[0]+dy*size*side,origin[1]-dx*size*side];this.triangle(out,a,c,b,warm);this.triangle(out,a,b,d,warm);}
   for(let i=0;i<profile.sparks;i++){
    const angle=profile.angle-profile.spread/2+i*profile.spread/(profile.sparks-1)+random.nextInt(-8,8),[c,s]=rotation(angle),vx=c/Q,vy=s/Q,velocity=random.nextInt(17,31)/10,distance=age/11*velocity/(1+age/85),x=origin[0]+vx*distance;let y=origin[1]+vy*distance+age*age*(style==='OVERHEAD'?.0009:.00035);if(y>207)y=207-(y-207)*.35;
    if(age>170&&i%2)continue;const tail=Math.max(1,5-age/38);line([x-vx*tail,y-vy*tail],[x,y],age<24?warm:age<115?steel:dark);
   }
   if(style==='OVERHEAD'&&age>35&&age<190)for(let i=0;i<6;i++){const side=i%2?1:-1,distance=(age-35)/8*(1+i*.16),height=Math.max(0,8-(age-35)/20),x=origin[0]+side*distance,y=207-height*(i%3+1)/3;line([x-side*2,y],[x,y-1],age<95?steel:dark);}
   return out.pixels;
  }
  if(age<48){const size=age<12?7:age<24?5:3;this.triangle(out,[origin[0]-size,origin[1]],[origin[0],origin[1]-size],[origin[0]+size,origin[1]],warm);this.triangle(out,[origin[0]-size,origin[1]],[origin[0]+size,origin[1]],[origin[0],origin[1]+size],warm);line([origin[0]-size-2,origin[1]-size-2],[origin[0]+size+2,origin[1]+size+2],warm);line([origin[0]-size-2,origin[1]+size+2],[origin[0]+size+2,origin[1]-size-2],warm);}
  const directions:SwordPoint[]=[[1,-.6],[.8,.8],[-.4,-1],[.3,-1],[-.6,.5],[1,.2]];
  for(const[dx,dy]of directions){const velocity=random.nextInt(17,31)/10,distance=age/12*velocity/(1+age/90),end:SwordPoint=[origin[0]+dx*distance,origin[1]+dy*distance+age*age*.00045],tail=Math.max(1,5-age/45);if(age>130&&dx<0)continue;line([end[0]-dx*tail,end[1]-dy*tail],end,age<32?warm:age<110?steel:dark);}
  return out.pixels;
 }
 public renderEffects(recipe:SwordStudyRecipe,time:number):Uint8ClampedArray{this.sample(recipe,time);const out=surface();blit(out,this.ribbon(recipe,time),256,0,0);blit(out,this.impact(recipe,time),this.polished?384:256,0,0);return out.pixels;}
 private enemyReaction(pixels:Uint8ClampedArray,angle:number,scaleY:number):Uint8ClampedArray{
  const out=new Uint8ClampedArray(pixels.length),[c,s]=rotation(angle),cos=c/Q,sin=s/Q;
  for(let y=0;y<224;y++)for(let x=0;x<256;x++){const dx=x-128,dy=y-208,sx=Math.round(dx*cos+dy*sin+128),sy=Math.round((-dx*sin+dy*cos)/scaleY+208);if(sx<0||sy<0||sx>=256||sy>=224)continue;const n=(sy*256+sx)*4;if(pixels[n+3])out.set(pixels.subarray(n,n+4),(y*256+x)*4);}return out;
 }
 private background():Uint8ClampedArray{
  if(this.backdrop)return this.backdrop;const out=surface(384,256);for(let y=0;y<256;y++)for(let x=0;x<384;x++){const floor=y>207,edge=floor&&(y%16===0||(x+Math.floor(y/16)%2*24)%48===0);put(out,x,y,floor?edge?[37,46,47,255]:[47,57,57,255]:y<96?[22,31,35,255]:[27,38,41,255]);}this.backdrop=out.pixels;return out.pixels;
 }
 public renderFrame(recipe:SwordStudyRecipe,time:number,effects=true,poseOverride?:StudioPose):{pixels:Uint8ClampedArray;actor:Uint8ClampedArray;geometry:SwordGeometry;contact:SwordPoint;enemyOffset:SwordPoint;enemyPose:'IDLE'|'HURT'|'RECOVER';enemyBounds?:{left:number;right:number;top:number;bottom:number}}{
  this.validate(recipe);if(!validTime(time))throw new RangeError('Invalid sword time');
  if(poseOverride&&(poseOverride==='GUARD'||poseOverride==='HURT')){const frame=this.baseline.renderScene(recipe.scene,0,false,poseOverride);return{pixels:frame.pixels,actor:this.baseline.renderActor(recipe.scene,poseOverride),geometry:this.geometry(recipe,0),contact:this.contact(recipe),enemyOffset:[152,32],enemyPose:'IDLE'};}
  if(poseOverride&&!Object.hasOwn(SWORD_PHASE_TIMES,poseOverride))throw new RangeError('Unsupported sword pose');
  const actualTime=poseOverride?this.poseTime(poseOverride):time,g=this.geometry(recipe,actualTime),out=surface(384,256);out.pixels.set(this.background());
  const hit=this.geometry(recipe,g.impactAt),contact:SwordPoint=[Math.round(hit.tip[0]),Math.round(hit.tip[1])],age=poseOverride?-1:g.impactAge,enemyPose=this.polished?(age>=(g.stopDuration??48)&&age<(g.stopDuration??48)+120?'HURT':age>=(g.stopDuration??48)+120&&age<(g.stopDuration??48)+240?'RECOVER':'IDLE'):age>=16&&age<120?'HURT':age>=120&&age<240?'RECOVER':'IDLE',enemy=this.baseline.renderEnemy(recipe.scene,this.motion==='SWEEP'?'IDLE':enemyPose);
  const reactionAge=this.polished?age-(g.stopDuration??48):age,recoil=reactionAge<0?0:reactionAge<48?mix(0,4,reactionAge/48):reactionAge<160?mix(4,0,(reactionAge-48)/112):0,reactionScale=this.motion==='SWEEP'?Math.min(1,96/this.enemies[recipe.scene.enemy].poses.IDLE.width):1,force=(hit.reaction??[4,0]).map(v=>v*reactionScale),enemyX=contact[0]-this.frontAt(recipe,'IDLE',contact[1])+Math.round(recoil*force[0]/4),enemyY=32+Math.round(recoil*force[1]/4);
  for(const[cx,rx]of [[(g.rearFoot[0]+g.frontFoot[0])/2,43],[128+enemyX,36]])for(let y=234;y<=244;y++)for(let x=Math.floor(cx-rx);x<=cx+rx;x++)if((x-cx)**2/rx**2+(y-239)**2/25<1)put(out,x,y,[29,39,40,255]);
  if(effects&&age>=0&&age<16)for(let i=0;i<enemy.length;i+=4)if(enemy[i+3])for(let j=0;j<3;j++)enemy[i+j]=Math.round(enemy[i+j]*.7+255*.3);
  const reaction=this.polished?swordImpactProfile((hit.strikeMotion??'OVERHEAD') as SwordImpactStyle):null,reacted=reaction?this.enemyReaction(enemy,reaction.tilt*recoil/4*reactionScale,1+(reaction.squash-1)*recoil/4):enemy;
  let enemyBounds:{left:number;right:number;top:number;bottom:number}|undefined;
  if(this.polished){enemyBounds={left:999,right:-999,top:999,bottom:-999};for(let n=0;n<reacted.length/4;n++)if(reacted[n*4+3]){const x=n%256+enemyX,y=Math.floor(n/256)+enemyY;enemyBounds.left=Math.min(enemyBounds.left,x);enemyBounds.right=Math.max(enemyBounds.right,x);enemyBounds.top=Math.min(enemyBounds.top,y);enemyBounds.bottom=Math.max(enemyBounds.bottom,y);}}
  blit(out,reacted,256,enemyX,enemyY);if(effects&&!poseOverride)blit(out,this.ribbon(recipe,time),256,0,32);
  const actor=this.actorPixels(recipe,g);blit(out,actor,256,0,32);if(effects&&!poseOverride)blit(out,this.impact(recipe,time),this.polished?384:256,0,32);
  return{pixels:out.pixels,actor:new Uint8ClampedArray(actor),geometry:g,contact,enemyOffset:[enemyX,enemyY],enemyPose,...(enemyBounds?{enemyBounds}:{})};
 }
}
