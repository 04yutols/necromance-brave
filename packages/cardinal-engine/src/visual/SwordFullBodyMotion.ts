import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {sampleHorizontalSword,SWORD_SWEEP_DIGEST} from './SwordHorizontalMotion.js';
import {samplePolishedSwordMotion,SWORD_POLISH_DIGEST} from './SwordPolishMotion.js';
import {Q,rotation,rotate,track,quant,solveArm,type SwordPoint} from './SwordMath.js';
import type {SwordGeometry,SwordRig} from './CardinalSwordStudy.js';

export const SWORD_FULL_BODY_VERSION='sword-motion-4.0.0';
export type FullBodyCut='SWEEP'|'THRUST'|'OVERHEAD';
type Curve=readonly(readonly[number,number])[];
// Ground-plane rotation follows the pelvis, chest and head at different times.
// These are visual coordinates, independent of gameplay stats and CTB timing.
const SWEEP={
 hipX:[[0,104],[200,98],[248,98],[294,115],[320,124],[368,124],[450,133],[520,133],[620,125],[710,108],[760,104]],
 hipY:[[0,171],[200,176],[248,176],[320,170],[368,170],[450,174],[520,174],[620,172],[760,171]],
 lean:[[0,0],[200,-10],[248,-10],[290,4],[320,14],[368,14],[450,19],[520,17],[620,8],[760,0]],
 pelvis:[[0,0],[200,-48],[248,-48],[292,42],[320,75],[368,75],[430,142],[510,152],[565,152],[640,85],[720,0],[760,0]],
 chest:[[0,0],[200,-40],[248,-40],[300,28],[320,58],[368,58],[450,142],[520,154],[565,154],[650,92],[735,0],[760,0]],
 head:[[0,0],[200,-22],[248,-22],[320,18],[368,18],[460,114],[535,135],[580,135],[670,60],[740,0],[760,0]],
 handX:[[0,128],[200,104],[248,104],[282,131],[305,158],[320,168],[368,168],[410,145],[450,122],[505,108],[555,108],[650,120],[760,128]],
 handY:[[0,177],[200,159],[248,159],[290,155],[320,157],[368,157],[410,156],[450,162],[505,169],[555,169],[650,174],[760,177]],
 yaw:[[0,-145],[200,-155],[248,-155],[280,-100],[300,-48],[320,0],[368,0],[410,62],[450,115],[505,155],[555,155],[650,155],[760,160]],
 frontX:[[0,119],[200,119],[248,121],[320,151],[368,151],[565,151],[650,136],[710,119],[760,119]],
 frontY:[[0,208],[200,208],[248,202],[320,208],[565,208],[650,200],[710,208],[760,208]],
 rearX:[[0,75],[248,75],[320,81],[368,81],[390,81],[465,112],[520,112],[590,112],[680,75],[760,75]],
 rearY:[[0,208],[248,208],[320,204],[368,204],[390,202],[430,198],[465,208],[590,208],[635,200],[680,208],[760,208]]
} satisfies Record<string,Curve>;
const THRUST={hipX:[[0,0],[200,-4],[248,-4],[320,12],[368,12],[430,13],[520,8],[620,0],[760,0]],hipY:[[0,0],[200,2],[248,2],[320,1],[368,1],[450,1],[620,0],[760,0]],lean:[[0,0],[200,-4],[248,-4],[320,8],[368,8],[450,5],[620,0],[760,0]]} satisfies Record<string,Curve>;
const HEAVY={hipX:[[0,0],[200,-7],[248,-7],[320,10],[368,10],[450,14],[520,13],[620,2],[760,0]],hipY:[[0,0],[200,4],[248,4],[320,2],[368,2],[450,3],[620,0],[760,0]],lean:[[0,0],[200,-9],[248,-9],[320,7],[368,7],[450,6],[620,0],[760,0]]} satisfies Record<string,Curve>;
export const SWORD_FULL_BODY_DIGEST=sha256(canonicalJson({version:SWORD_FULL_BODY_VERSION,base:[SWORD_SWEEP_DIGEST,SWORD_POLISH_DIGEST],sweep:SWEEP,thrust:THRUST,heavy:HEAVY,turnParts:'facing-parts-1'}));
const add=(a:SwordPoint,b:SwordPoint):SwordPoint=>[quant(a[0]+b[0]),quant(a[1]+b[1])];
const connect=(g:SwordGeometry,target:SwordPoint,yaw=0)=>{const[c]=rotation(yaw);g.shoulder=add(g.hips,rotate([14*c/Q,-21],g.lean));const arm=solveArm(g.shoulder,target);g.elbow=arm.elbow;g.hand=arm.hand;};

export function sampleFullBodySword(style:FullBodyCut,elapsed:number,targetY:number,weapon:SwordRig['weapon'],contactLimit:number):SwordGeometry{
 const ended=elapsed>=760,t=ended?0:elapsed>=320&&elapsed<368?320:elapsed;
 const g=style==='SWEEP'?sampleHorizontalSword(elapsed,targetY,weapon,contactLimit):samplePolishedSwordMotion(style,elapsed,targetY,weapon);
 if(style==='SWEEP'){
  g.hips=[track(t,SWEEP.hipX),track(t,SWEEP.hipY)];g.lean=track(t,SWEEP.lean);g.bodyYaw=track(t,SWEEP.chest);g.pelvisYaw=track(t,SWEEP.pelvis);g.headYaw=track(t,SWEEP.head);
  const[c]=rotation(g.bodyYaw);g.torsoScaleX=.54+.46*Math.abs(c/Q);g.waistLean=g.lean*.3;
  connect(g,[track(t,SWEEP.handX),track(t,SWEEP.handY)],g.bodyYaw);
  const hitHips:SwordPoint=[124,170],hitShoulder=add(hitHips,rotate([14*rotation(58)[0]/Q,-21],14)),hitHand=solveArm(hitShoulder,[168,157]).hand;
  const length=weapon.pivot[1]-weapon.tip[1],pitch=targetY-hitHand[1],[cos,sin]=rotation(track(t,SWEEP.yaw)),vx=length*cos/Q,vy=pitch*cos/Q-11*sin/Q,l=Math.hypot(vx,vy),side=.72+.28*Math.abs(cos/Q);
  const projected=[-vy/l*side,vx/l*side,-vx/length,-vy/length],idle=rotation(20),basis=[idle[0]/Q,idle[1]/Q,-idle[1]/Q,idle[0]/Q],blend=t<200?track(t,[[0,0],[200,1]]):t>650?track(t,[[650,1],[760,0]]):1;
  g.bladeBasis=projected.map((v,i)=>quant(basis[i]+(v-basis[i])*blend)) as [number,number,number,number];
  const delta=Math.min(0,contactLimit-hitHand[0]-length),shift=track(t,[[0,0],[200,0],[320,delta],[368,delta],[590,delta],[680,0],[760,0]]);
  g.hips=add(g.hips,[shift,0]);g.shoulder=add(g.shoulder,[shift,0]);g.elbow=add(g.elbow,[shift,0]);g.hand=add(g.hand,[shift,0]);
  g.frontFoot=[quant(track(t,SWEEP.frontX)+shift),track(t,SWEEP.frontY)];g.rearFoot=[quant(track(t,SWEEP.rearX)+shift),track(t,SWEEP.rearY)];
  g.head=add(g.hips,rotate([2,-14],g.lean*.65));g.headAngle=g.lean*.2;g.freeArmAngle=track(t,[[0,0],[200,38],[248,38],[320,-44],[368,-44],[450,-64],[520,-54],[650,8],[760,0]]);
  g.scarfAngle=track(t,[[0,-12],[248,-30],[320,10],[368,10],[440,50],[520,40],[640,-22],[760,-12]]);g.gripAngle=track(t,[[0,9],[248,-40],[320,30],[368,30],[450,60],[520,25],[650,10],[760,9]]);
  g.weaponBehind=t>=90&&t<286||t>455&&t<620;g.handBehind=(g.bodyYaw??0)>95;
  const bp=(ratio:number):SwordPoint=>{const x=weapon.tip[0]-weapon.pivot[0],y=(weapon.tip[1]-weapon.pivot[1])*ratio,b=g.bladeBasis!;return add(g.hand,[b[0]*x+b[2]*y,b[1]*x+b[3]*y]);};g.tip=bp(1);g.inner=bp(.45);g.bladeScale=l/length;
 }else{
  const p=style==='THRUST'?THRUST:HEAVY,oldHips=g.hips;g.hips=add(oldHips,[track(t,p.hipX),track(t,p.hipY)]);g.lean+=track(t,p.lean);g.waistLean=g.lean*.4;
  const reach=style==='THRUST'?[[0,0],[248,-6],[320,1],[368,1],[450,2],[620,0],[760,0]] as const:[[0,0],[248,-4],[320,5],[368,5],[450,9],[620,0],[760,0]] as const;
  const hand=add(g.hand,[track(t,reach),style==='THRUST'?0:track(t,[[0,0],[248,-7],[320,2],[368,2],[450,2],[620,0],[760,0]])]);connect(g,hand);
  g.head=add(g.hips,rotate([style==='THRUST'?5:2,-14],g.lean*.7));g.headAngle=g.lean*.23;
  g.frontFoot=add(g.frontFoot,[track(t,[[0,0],[248,0],[320,style==='THRUST'?14:12],[368,style==='THRUST'?14:12],[510,style==='THRUST'?14:12],[620,0],[760,0]]),0]);
  g.rearFoot=add(g.rearFoot,[track(t,[[0,0],[248,0],[320,5],[368,5],[500,5],[620,0],[760,0]]),-track(t,[[0,0],[248,0],[320,style==='THRUST'?5:3],[368,style==='THRUST'?5:3],[450,0],[760,0]])]);
  const hit=samplePolishedSwordMotion(style,320,targetY,weapon),hitH=add(hit.hips,[track(320,p.hipX),track(320,p.hipY)]);hit.hips=hitH;hit.lean+=track(320,p.lean);connect(hit,add(hit.hand,[track(320,reach),style==='THRUST'?0:2]));
  const length=weapon.pivot[1]-weapon.tip[1];let aim=90,error=Infinity;for(let angle=65;angle<=110;angle+=.5){const d=Math.abs(add(hit.hand,rotate([weapon.tip[0]-weapon.pivot[0],-length],angle))[1]-targetY);if(d<error){error=d;aim=angle;}}
  const adjust=aim-samplePolishedSwordMotion(style,320,targetY,weapon).bladeAngle;g.bladeAngle+=track(t,[[0,0],[248,0],[320,adjust],[368,adjust],[450,0],[760,0]]);
  const blade=(ratio:number)=>add(g.hand,rotate([weapon.tip[0]-weapon.pivot[0],-length*(g.bladeScale??1)*ratio],g.bladeAngle));while(g.bladeAngle>90&&blade(1)[1]>206)g.bladeAngle-=.5;g.tip=blade(1);g.inner=blade(.45);
 }
 return g;
}
