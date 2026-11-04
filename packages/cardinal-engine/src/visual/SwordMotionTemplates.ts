import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {clamp,mix,quant,rotate,solveArm,track,type SwordPoint} from './SwordMath.js';
import type {SwordGeometry,SwordRig} from './CardinalSwordStudy.js';
import type {StudioPose} from './CardinalPixelStudio.js';

export const SWORD_MOTIONS=['REFERENCE','THRUST','CROSSCUT','OVERHEAD'] as const;
export type SwordCut=Exclude<typeof SWORD_MOTIONS[number],'REFERENCE'>;
export type SwordMotion=typeof SWORD_MOTIONS[number]|'TRIPLE'|'SWEEP';
export const POLISHED_SWORD_MOTIONS=[...SWORD_MOTIONS,'TRIPLE'] as const;
export const ALL_SWORD_MOTIONS=[...POLISHED_SWORD_MOTIONS,'SWEEP'] as const;
export const SWORD_MOTION_VERSION='sword-motion-1.0.0';
const TIMES=[0,90,200,248,320,368,450,620,760] as const;
type Keys=readonly number[];
interface MotionTemplate {
 duration:number;hips:readonly SwordPoint[];head:readonly SwordPoint[];hand:readonly SwordPoint[];
 lean:Keys;headAngle:Keys;scarf:Keys;freeArm:Keys;blade:Keys;bladeScale:Keys;torsoScale:Keys;frontX:Keys;frontY:Keys;reaction:SwordPoint;
}
// Hand-authored visual poses. No damage, CTB values or gameplay randomness are used.
const TEMPLATES:Record<SwordCut,MotionTemplate>={
 THRUST:{duration:620,
  hips:[[104,171],[102,173],[99,174],[99,174],[116,172],[116,172],[118,173],[108,172],[104,171]],
  head:[[106,159],[103,160],[99,161],[99,161],[121,158],[121,158],[123,159],[112,159],[106,159]],
  hand:[[128,177],[125,165],[121,158],[121,158],[168,154],[168,154],[168,157],[133,171],[128,177]],
  lean:[0,-3,-8,-8,16,16,12,3,0],headAngle:[0,-1,-3,-3,2,2,3,1,0],scarf:[-12,-16,-24,-24,14,25,36,1,-12],freeArm:[0,8,19,19,-31,-31,-22,4,0],
  blade:[20,58,87,87,0,0,99,48,20],bladeScale:[1,1,1,1,1,1,1,1,1],torsoScale:[1,.98,.91,.91,.95,.95,.94,.99,1],frontX:[119,119,119,121,148,148,148,123,119],frontY:[208,208,208,204,208,208,208,206,208],reaction:[8,-1]},
 CROSSCUT:{duration:820,
  hips:[[104,171],[102,173],[99,175],[99,175],[112,171],[112,171],[116,176],[106,173],[104,171]],
  head:[[106,159],[104,161],[100,162],[100,162],[118,158],[118,158],[122,162],[110,160],[106,159]],
  hand:[[128,177],[120,176],[112,170],[112,170],[162,159],[162,159],[148,178],[130,177],[128,177]],
  lean:[0,-3,-12,-12,12,12,17,1,0],headAngle:[0,-1,-4,-4,3,3,5,1,0],scarf:[-12,-17,-29,-29,12,29,42,-2,-12],freeArm:[0,11,27,27,-28,-28,-36,-2,0],
  blade:[20,-25,-103,-103,0,0,121,49,20],bladeScale:[1,.85,.65,.65,1,1,.7,.94,1],torsoScale:[1,.96,.82,.82,.97,.97,.85,.98,1],frontX:[119,119,119,123,141,141,141,124,119],frontY:[208,208,208,203,208,208,208,205,208],reaction:[9,-2]},
 OVERHEAD:{duration:1120,
  hips:[[104,171],[102,175],[99,180],[99,180],[111,175],[111,175],[116,182],[108,175],[104,171]],
  head:[[106,159],[103,162],[97,167],[97,167],[116,158],[116,158],[122,167],[113,162],[106,159]],
  hand:[[128,177],[127,159],[120,130],[120,130],[153,170],[153,170],[148,184],[131,178],[128,177]],
  lean:[0,-5,-15,-15,14,14,20,4,0],headAngle:[0,-2,-6,-6,3,3,7,2,0],scarf:[-12,-18,-28,-28,18,31,44,-6,-12],freeArm:[0,8,32,32,-23,-23,-39,-4,0],
  blade:[20,4,-25,-25,0,0,124,63,20],bladeScale:[1,1,1,1,1,1,1,1,1],torsoScale:[1,.98,.95,.95,.98,.98,.96,1,1],frontX:[119,119,119,122,144,144,144,126,119],frontY:[208,208,208,202,208,208,208,205,208],reaction:[5,-4]}
};
export const SWORD_MOTION_DIGEST=sha256(canonicalJson({version:SWORD_MOTION_VERSION,times:TIMES,templates:TEMPLATES}));
export const swordMotionDuration=(style:SwordMotion):number=>style==='REFERENCE'?760:style==='TRIPLE'?1600:style==='SWEEP'?780:TEMPLATES[style].duration;
const scalar=(values:Keys,t:number)=>track(t,TIMES.map((time,i)=>[time,values[i]] as const));
const position=(values:readonly SwordPoint[],t:number):SwordPoint=>[scalar(values.map(p=>p[0]),t),scalar(values.map(p=>p[1]),t)];

export function sampleSwordMotion(style:SwordCut,elapsed:number,targetY:number,weapon:SwordRig['weapon']):SwordGeometry{
 const p=TEMPLATES[style],ended=elapsed>=760,t=ended?0:elapsed>=320&&elapsed<368?320:elapsed;
 const hips=position(p.hips,t),lean=scalar(p.lean,t),torsoScaleX=scalar(p.torsoScale,t),offset=rotate([14*torsoScaleX,-21],lean),shoulder:SwordPoint=[quant(hips[0]+offset[0]),quant(hips[1]+offset[1])];
 let target=position(p.hand,t);
 // Acceleration into contact, then a held pose. Thrust and cut use different arcs.
 if(t>=248&&t<=320){const u=((t-248)/72)**(style==='THRUST'?1.65:2),a=p.hand[3],b=p.hand[4];target=[quant(mix(a[0],b[0],u)),quant(mix(a[1],b[1],u)+(style==='THRUST'?0:-8)*4*u*(1-u))];}
 const {elbow,hand}=solveArm(shoulder,target),impactLean=p.lean[4],impactHips=p.hips[4],impactOffset=rotate([14*p.torsoScale[4],-21],impactLean),impactShoulder:SwordPoint=[impactHips[0]+impactOffset[0],impactHips[1]+impactOffset[1]],impactHand=solveArm(impactShoulder,p.hand[4]).hand;
 const bladePoint=(h:SwordPoint,angle:number,scale:number,ratio=1):SwordPoint=>{const local:SwordPoint=[weapon.tip[0]-weapon.pivot[0],(weapon.tip[1]-weapon.pivot[1])*scale*ratio],v=rotate(local,angle);return[quant(h[0]+v[0]),quant(h[1]+v[1])];};
 let aim=90,error=Infinity;for(let a=65;a<=110;a+=.5){const e=Math.abs(bladePoint(impactHand,a,1)[1]-targetY);if(e<error){error=e;aim=a;}}
 const angles=p.blade.map((v,i)=>i===4||i===5?aim:v);let bladeAngle=scalar(angles,t),bladeScale=scalar(p.bladeScale,t);
 if(t>=248&&t<=320){const u=(t-248)/72;if(style==='CROSSCUT'){bladeAngle=mix(p.blade[3],aim,u*u);bladeScale=track(t,[[248,.65],[280,.24],[320,1]]);}else bladeAngle=mix(p.blade[3],aim,u*u);}
 while(bladeAngle>90&&bladePoint(hand,bladeAngle,bladeScale)[1]>206)bladeAngle-=.5;
 const phaseIndex=TIMES.findIndex((time,i)=>i<8&&elapsed>=time&&elapsed<TIMES[i+1]),index=ended?0:Math.max(0,phaseIndex),phases:StudioPose[]=['IDLE','ANTICIPATE','WINDUP','RELEASE','STRIKE','FOLLOWTHROUGH','RECOVER','SETTLE'];
 // Secondary motion uses delayed authored curves, so seeking and replay remain exact.
 const secondaryTime=ended?0:Math.max(0,t-24),headAngle=scalar(p.headAngle,secondaryTime),scarfAngle=scalar(p.scarf,ended?0:Math.max(0,t-36));
 return{time:elapsed,effectiveTime:t,phase:ended?'IDLE':phases[index],index,duration:760,impactAt:320,impactAge:elapsed-320,ended,hips,head:position(p.head,t),shoulder,elbow,hand,lean,headAngle,scarfAngle,freeArmAngle:scalar(p.freeArm,t),bladeAngle,bladeScale,torsoScaleX,reaction:[...p.reaction],
  rearFoot:[75,208],frontFoot:[scalar(p.frontX,t),clamp(scalar(p.frontY,t),0,208)],tip:bladePoint(hand,bladeAngle,bladeScale),inner:bladePoint(hand,bladeAngle,bladeScale,.45)};
}
