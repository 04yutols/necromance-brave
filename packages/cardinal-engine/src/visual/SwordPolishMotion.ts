import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {SWORD_MOTION_DIGEST,sampleSwordMotion,type SwordCut,type SwordMotion} from './SwordMotionTemplates.js';
import {clamp,mix,quant,rotate,solveArm,track,type SwordPoint} from './SwordMath.js';
import type {SwordGeometry,SwordRig} from './CardinalSwordStudy.js';

export type SwordEdition='CLASSIC'|'POLISHED'|'HORIZONTAL'|'FULL_BODY';
export const SWORD_POLISH_VERSION='sword-motion-2.0.0';
const HIP_CLOCK=[[0,0],[180,195],[220,250],[280,298],[320,320],[368,368],[450,466],[620,604],[760,760]] as const;
const CHEST_CLOCK=[[0,0],[200,200],[228,235],[280,284],[320,320],[368,368],[450,438],[620,598],[760,760]] as const;
const HAND_CLOCK=[[0,0],[200,200],[248,248],[264,254],[280,267],[304,300],[320,320],[368,368],[450,424],[620,610],[760,760]] as const;
const CROWN=[[0,0],[190,-1],[248,-3],[300,3],[320,5],[368,5],[410,-4],[470,2],[540,-1],[640,0],[760,0]] as const;
const BACK=[[0,0],[190,1],[248,3],[300,-3],[320,-5],[368,-5],[410,4],[470,-2],[550,1],[660,0],[760,0]] as const;
export const POLISHED_IMPACTS:Readonly<Record<SwordCut,{duration:number;impactAt:number;stop:number;angle:number;spread:number;sparks:number;tilt:number;squash:number;recoil:SwordPoint}>>={
 THRUST:{duration:600,impactAt:230,stop:22,angle:0,spread:42,sparks:7,tilt:3,squash:1,recoil:[9,0]},
 CROSSCUT:{duration:820,impactAt:330,stop:38,angle:28,spread:92,sparks:9,tilt:7,squash:1,recoil:[10,-1]},
 OVERHEAD:{duration:1180,impactAt:480,stop:76,angle:65,spread:116,sparks:12,tilt:3,squash:.94,recoil:[5,0]}
};
export const COMBO_HITS=[280,650,1060] as const;
export const COMBO_END=1600;
const COMBO_STOPS=[22,38,76] as const;
const COMBO_CLOCKS=[[[0,0],[95,90],[208,248],[280,320],[302,368],[390,450]],[[530,248],[650,320],[688,368],[768,450]],[[940,248],[1060,320],[1136,368],[1310,450],[1460,620],[1600,760]]] as const;
export const SWORD_POLISH_DIGEST=sha256(canonicalJson({version:SWORD_POLISH_VERSION,baseMotionDigest:SWORD_MOTION_DIGEST,hipClock:HIP_CLOCK,chestClock:CHEST_CLOCK,handClock:HAND_CLOCK,crown:CROWN,back:BACK,impacts:POLISHED_IMPACTS,comboHits:COMBO_HITS,comboEnd:COMBO_END,comboStops:COMBO_STOPS,comboClocks:COMBO_CLOCKS}));
const linear=(time:number,keys:readonly(readonly[number,number])[])=>{let i=0;while(i<keys.length-2&&time>keys[i+1][0])i++;const[a,b]=keys[i],[c,d]=keys[i+1];return quant(mix(b,d,clamp((time-a)/(c-a),0,1)));};
const add=(a:SwordPoint,b:SwordPoint):SwordPoint=>[quant(a[0]+b[0]),quant(a[1]+b[1])];
const blendPoint=(a:SwordPoint,b:SwordPoint,u:number):SwordPoint=>[quant(mix(a[0],b[0],u)),quant(mix(a[1],b[1],u))];

function blade(g:SwordGeometry,weapon:SwordRig['weapon']):void{
 const point=(ratio:number):SwordPoint=>add(g.hand,rotate([weapon.tip[0]-weapon.pivot[0],(weapon.tip[1]-weapon.pivot[1])*(g.bladeScale??1)*ratio],g.bladeAngle));
 while(g.bladeAngle>90&&point(1)[1]>206)g.bladeAngle-=.5;
 g.tip=point(1);g.inner=point(.45);
}
function connect(g:SwordGeometry,target:SwordPoint):void{
 const offset=rotate([14*(g.torsoScaleX??1),-21],g.lean);g.shoulder=add(g.hips,offset);const arm=solveArm(g.shoulder,target);g.elbow=arm.elbow;g.hand=arm.hand;
}
function single(style:SwordCut,elapsed:number,targetY:number,weapon:SwordRig['weapon']):SwordGeometry{
 const ended=elapsed>=760,t=ended?0:elapsed>=320&&elapsed<368?320:elapsed;
 const sample=(time:number)=>sampleSwordMotion(style,quant(time),targetY,weapon),g=sample(t),hip=sample(track(t,HIP_CLOCK)),chest=sample(track(t,CHEST_CLOCK)),hand=sample(linear(t,HAND_CLOCK)),secondary=t<368?t:t-48*Math.max(0,1-(t-368)/200),head=sample(Math.max(0,secondary-18));
 g.hips=hip.hips;g.lean=chest.lean;g.torsoScaleX=chest.torsoScaleX;g.waistLean=hip.lean*.3;
 if(style==='OVERHEAD')g.hips[1]+=track(t,[[0,0],[368,0],[430,2],[510,1],[620,0],[760,0]]);
 connect(g,hand.hand);g.bladeAngle=hand.bladeAngle;g.bladeScale=hand.bladeScale;
 g.head=add(g.hips,[head.head[0]-head.hips[0],head.head[1]-head.hips[1]]);g.headAngle=head.headAngle;
 g.scarfAngle=sample(Math.max(0,secondary-38)).scarfAngle;g.freeArmAngle=sample(Math.max(0,t-12)).freeArmAngle;
 g.hairCrown=track(secondary,CROWN)*(style==='OVERHEAD'?1:.7);g.hairBack=track(secondary,BACK)*(style==='OVERHEAD'?1:.7);
 g.time=elapsed;g.effectiveTime=t;g.ended=ended;g.impactAge=elapsed-320;g.stopDuration=48;g.strikeIndex=0;g.strikeMotion=style;g.swingTime=elapsed;g.reaction=[...POLISHED_IMPACTS[style].recoil];
 blade(g,weapon);return g;
}
function shift(g:SwordGeometry,x:number):SwordGeometry{
 for(const key of ['hips','head','shoulder','elbow','hand','rearFoot','frontFoot','tip','inner'] as const)g[key]=add(g[key],[x,0]);return g;
}
function comboPose(index:number,native:number,targetY:number,weapon:SwordRig['weapon'],contactX:number):SwordGeometry{
 const style=(['THRUST','CROSSCUT','OVERHEAD'] as const)[index],g=single(style,native,targetY,weapon),hit=single(style,320,targetY,weapon),advance=contactX-hit.tip[0];
 let x=advance;if(index===0)x=track(native,[[0,0],[200,0],[320,advance],[760,advance]]);if(index===2)x=track(native,[[0,advance],[620,advance],[760,0]]);
 shift(g,x);if(index===0)g.rearFoot=[75,208];
 if(index===2){
  const planted=75+(contactX-single('CROSSCUT',320,targetY,weapon).tip[0]);
  g.rearFoot=[track(native,[[0,planted],[700,planted],[760,75]]),208-track(native,[[0,0],[700,0],[730,4],[760,0]])];
  if(native>=450)g.frontFoot=[track(native,[[450,144+advance],[520,144+advance],[700,119],[760,119]]),208-track(native,[[450,0],[520,0],[600,7],[700,0],[760,0]])];
 }
 return g;
}
function bridge(a:SwordGeometry,b:SwordGeometry,time:number,start:number,end:number,liftRear:boolean,weapon:SwordRig['weapon']):SwordGeometry{
 const u=clamp((time-start)/(end-start),0,1),ease=u*u*(3-2*u),g=structuredClone(a);
 for(const key of ['hips','head','shoulder','elbow','hand','rearFoot','frontFoot'] as const)g[key]=blendPoint(a[key],b[key],ease);
 for(const key of ['lean','headAngle','waistLean','scarfAngle','freeArmAngle','bladeAngle','bladeScale','torsoScaleX','hairCrown','hairBack'] as const)g[key]=quant(mix(a[key]??0,b[key]??0,ease));
 const foot=liftRear?g.rearFoot:g.frontFoot;foot[1]-=quant(4*u*(1-u)*(liftRear?5:7));
 connect(g,g.hand);blade(g,weapon);g.weaponBehind=true;g.handBehind=true;g.phase='ANTICIPATE';g.swingTime=500;return g;
}
export function samplePolishedSwordMotion(style:Exclude<SwordMotion,'REFERENCE'|'SWEEP'>,elapsed:number,targetY:number,weapon:SwordRig['weapon'],contactX=242):SwordGeometry{
 if(style!=='TRIPLE')return single(style,elapsed,targetY,weapon);
 if(elapsed>=COMBO_END){const g=single('THRUST',760,targetY,weapon);return{...g,time:elapsed,effectiveTime:0,duration:COMBO_END,impactAt:COMBO_HITS[2],impactAge:elapsed-COMBO_HITS[2],strikeIndex:2,ended:true};}
 let g:SwordGeometry,index:number,native:number;
 if(elapsed<=390){index=0;native=linear(elapsed,COMBO_CLOCKS[0]);g=comboPose(index,native,targetY,weapon,contactX);}
 else if(elapsed<530){index=0;native=500;g=bridge(comboPose(0,450,targetY,weapon,contactX),comboPose(1,248,targetY,weapon,contactX),elapsed,390,530,true,weapon);}
 else if(elapsed<=768){index=1;native=linear(elapsed,COMBO_CLOCKS[1]);g=comboPose(index,native,targetY,weapon,contactX);}
 else if(elapsed<940){index=1;native=500;g=bridge(comboPose(1,450,targetY,weapon,contactX),comboPose(2,248,targetY,weapon,contactX),elapsed,768,940,false,weapon);}
 else{index=2;native=linear(elapsed,COMBO_CLOCKS[2]);g=comboPose(index,native,targetY,weapon,contactX);}
 const hitIndex=elapsed<COMBO_HITS[1]?0:elapsed<COMBO_HITS[2]?1:2,age=elapsed-COMBO_HITS[hitIndex],hold=age>=0&&age<COMBO_STOPS[hitIndex],motion=(['THRUST','CROSSCUT','OVERHEAD'] as const)[index];
 return{...g,time:elapsed,effectiveTime:hold?COMBO_HITS[hitIndex]:elapsed,duration:COMBO_END,impactAt:COMBO_HITS[hitIndex],impactAge:age,stopDuration:COMBO_STOPS[hitIndex],strikeIndex:hitIndex,swingIndex:index,strikeMotion:motion,swingTime:native,trailStart:[208,530,940][index],phase:hold?'STRIKE':g.phase,ended:false};
}

export function polishedTimeline(style:Exclude<SwordMotion,'REFERENCE'|'SWEEP'>,family:string):{duration:number;impactAt:number;knots:readonly (readonly[number,number])[];hits:{at:number;native:number;stop:number;style:SwordCut}[]}{
 const factor=family==='FIRE'?1.12:family==='LIGHTNING'?.76:family==='POWER'?1.28:1,charge=family==='FIRE'?70:family==='POWER'?120:0;
 if(style==='TRIPLE'){
  const hits=COMBO_HITS.map((native,i)=>({at:Math.round(native*factor+charge),native,stop:Math.round(COMBO_STOPS[i]*factor),style:(['THRUST','CROSSCUT','OVERHEAD'] as const)[i]}));
  const knots:[[number,number],...[number,number][]]=[[0,0]];if(charge)knots.push([charge,0]);knots.push([Math.round(COMBO_END*factor+charge),COMBO_END]);return{duration:Math.round(COMBO_END*factor+charge),impactAt:hits[0].at,hits,knots};
 }
 const p=POLISHED_IMPACTS[style],duration=Math.round(p.duration*factor+charge),impactAt=Math.round(p.impactAt*factor+charge),stop=Math.round(p.stop*factor),follow=impactAt+stop+Math.round((style==='OVERHEAD'?160:90)*factor);
 return{duration,impactAt,hits:[{at:impactAt,native:320,stop,style}],knots:[[0,0],[Math.round(impactAt*.2),90],[impactAt-Math.round(96*factor),200],[impactAt-Math.round(72*factor),248],[impactAt,320],[impactAt+stop,368],[follow,450],[duration-Math.round(110*factor),620],[duration,760]]};
}
