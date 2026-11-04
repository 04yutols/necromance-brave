import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {samplePolishedSwordMotion,SWORD_POLISH_DIGEST,POLISHED_IMPACTS} from './SwordPolishMotion.js';
import {Q,rotation,rotate,track,mix,quant,solveArm,clamp,type SwordPoint} from './SwordMath.js';
import type {SwordCut} from './SwordMotionTemplates.js';
import type {SwordGeometry,SwordRig} from './CardinalSwordStudy.js';

export type SwordImpactStyle=SwordCut|'SWEEP';
export const SWORD_SWEEP_VERSION='sword-motion-3.0.0';
export const SWEEP_IMPACT={duration:780,impactAt:340,stop:34,angle:0,spread:72,sparks:9,tilt:7,squash:.99,recoil:[10,0] as SwordPoint};
const HIP_X=[[0,104],[90,103],[200,101],[248,101],[294,108],[320,112],[368,112],[450,114],[620,108],[760,104]] as const;
const HIP_Y=[[0,171],[90,173],[200,174],[248,174],[320,171],[368,171],[450,175],[620,173],[760,171]] as const;
const LEAN=[[0,0],[200,-4],[248,-4],[286,3],[320,9],[368,9],[450,5],[620,-1],[760,0]] as const;
const TORSO=[[0,1],[200,.79],[248,.78],[290,.88],[320,.98],[368,.98],[450,.8],[620,.9],[760,1]] as const;
const HAND_X=[[0,128],[90,120],[200,112],[248,112],[280,132],[300,151],[320,161],[368,161],[450,141],[520,122],[620,126],[760,128]] as const;
const HAND_Y=[[0,177],[90,168],[200,161],[248,161],[280,163],[320,159],[368,159],[450,168],[520,173],[620,177],[760,177]] as const;
const YAW=[[0,-145],[200,-145],[248,-145],[280,-88],[300,-42],[320,0],[368,0],[450,100],[520,150],[620,160],[760,160]] as const;
const GRIP=[[0,9],[200,-36],[248,-36],[280,-12],[300,20],[320,42],[368,42],[450,68],[520,44],[620,12],[760,9]] as const;
const FRONT_X=[[0,119],[200,119],[248,121],[320,141],[368,141],[470,141],[530,141],[640,119],[760,119]] as const;
const FRONT_Y=[[0,208],[200,208],[248,204],[320,208],[368,208],[530,208],[585,201],[640,208],[760,208]] as const;
const DEPTH=9;
export const SWORD_SWEEP_DIGEST=sha256(canonicalJson({version:SWORD_SWEEP_VERSION,baseMotionDigest:SWORD_POLISH_DIGEST,hipX:HIP_X,hipY:HIP_Y,lean:LEAN,torso:TORSO,handX:HAND_X,handY:HAND_Y,yaw:YAW,grip:GRIP,frontX:FRONT_X,frontY:FRONT_Y,depth:DEPTH,impact:SWEEP_IMPACT}));
export const swordImpactProfile=(style:SwordImpactStyle)=>style==='SWEEP'?SWEEP_IMPACT:POLISHED_IMPACTS[style];
type Basis=[number,number,number,number];
const add=(a:SwordPoint,b:SwordPoint):SwordPoint=>[quant(a[0]+b[0]),quant(a[1]+b[1])];
const idleBasis=():Basis=>{const[c,s]=rotation(20);return[c/Q,s/Q,-s/Q,c/Q];};

/** A projected sweep in the ground plane. The blade stays attached to its grip. */
export function sampleHorizontalSword(elapsed:number,targetY:number,weapon:SwordRig['weapon'],contactLimit:number):SwordGeometry{
 const ended=elapsed>=760,t=ended?0:elapsed>=320&&elapsed<368?320:elapsed,g=samplePolishedSwordMotion('CROSSCUT',t,targetY,weapon);
 const hips:SwordPoint=[track(t,HIP_X),track(t,HIP_Y)],lean=track(t,LEAN),torsoScaleX=track(t,TORSO),shoulder=add(hips,rotate([14*torsoScaleX,-21],lean)),target:SwordPoint=[track(t,HAND_X),track(t,HAND_Y)],arm=solveArm(shoulder,target);
 const impactHips:SwordPoint=[112,171],impactShoulder=add(impactHips,rotate([14*.98,-21],9)),impactHand=solveArm(impactShoulder,[161,159]).hand;
 const length=weapon.pivot[1]-weapon.tip[1],offset=weapon.tip[0]-weapon.pivot[0],targetPitch=targetY-impactHand[1];let pitch=targetPitch;if(offset){let lo=-128,hi=128;for(let n=0;n<16;n++){const mid=(lo+hi)/2;if(mid+length/Math.hypot(length,mid)*offset<targetPitch)lo=mid;else hi=mid;}pitch=(lo+hi)/2;}const[cos,sin]=rotation(track(t,YAW)),vx=length*cos/Q,vy=pitch*cos/Q-DEPTH*sin/Q,projectedLength=Math.hypot(vx,vy),side=clamp(.72+.28*Math.abs(cos/Q),.72,1);
 const projected:Basis=[-vy/projectedLength*side,vx/projectedLength*side,-vx/length,-vy/length],idle=idleBasis();
 const blend=t<200?track(t,[[0,0],[200,1]]):t>620?track(t,[[620,1],[760,0]]):1,basis=projected.map((v,i)=>quant(mix(idle[i],v,blend))) as Basis;
 const advance=Math.min(0,contactLimit-(impactHand[0]+length)),shift=track(t,[[0,0],[200,0],[320,advance],[368,advance],[530,advance],[640,0],[760,0]]);
 g.hips=add(hips,[shift,0]);g.lean=lean;g.waistLean=track(t,[[0,0],[200,-5],[248,-5],[286,3],[320,5],[368,5],[450,8],[620,0],[760,0]]);g.torsoScaleX=torsoScaleX;
 g.shoulder=add(shoulder,[shift,0]);g.elbow=add(arm.elbow,[shift,0]);g.hand=add(arm.hand,[shift,0]);
 const secondary=t<368?t:t-48*Math.max(0,1-(t-368)/200),head=samplePolishedSwordMotion('CROSSCUT',Math.max(0,secondary-16),targetY,weapon);
 g.head=add(g.hips,[head.head[0]-head.hips[0],head.head[1]-head.hips[1]]);g.headAngle=head.headAngle;g.freeArmAngle=track(t,[[0,0],[200,32],[248,32],[320,-30],[368,-30],[450,-38],[620,4],[760,0]]);
 g.rearFoot=[75,208];g.frontFoot=[quant(track(t,FRONT_X)+shift),track(t,FRONT_Y)];g.bladeBasis=basis;g.gripAngle=track(t,GRIP);g.weaponBehind=t>=90&&t<284;g.handBehind=false;g.sweepRibbon=true;
 const bladePoint=(ratio:number):SwordPoint=>{const x=weapon.tip[0]-weapon.pivot[0],y=(weapon.tip[1]-weapon.pivot[1])*ratio;return add(g.hand,[basis[0]*x+basis[2]*y,basis[1]*x+basis[3]*y]);};
 g.tip=bladePoint(1);g.inner=bladePoint(.45);g.bladeScale=projectedLength/length;g.bladeAngle=g.tip[0]>=g.hand[0]?90:-90;
 g.time=elapsed;g.effectiveTime=t;g.impactAge=elapsed-320;g.duration=760;g.impactAt=320;g.ended=ended;g.phase=ended?'IDLE':g.phase;g.strikeMotion='SWEEP';g.swingTime=elapsed;g.reaction=[...SWEEP_IMPACT.recoil];return g;
}

export function horizontalTimeline(family:string){
 const factor=family==='FIRE'?1.12:family==='LIGHTNING'?.76:family==='POWER'?1.28:1,charge=family==='FIRE'?70:family==='POWER'?120:0,p=SWEEP_IMPACT,duration=Math.round(p.duration*factor+charge),impactAt=Math.round(p.impactAt*factor+charge),stop=Math.round(p.stop*factor);
 return{duration,impactAt,hits:[{at:impactAt,native:320,stop,style:'SWEEP' as const}],knots:[[0,0],[Math.round(impactAt*.2),90],[impactAt-Math.round(110*factor),200],[impactAt-Math.round(72*factor),248],[impactAt,320],[impactAt+stop,368],[impactAt+stop+Math.round(115*factor),450],[duration-Math.round(110*factor),620],[duration,760]] as const};
}
