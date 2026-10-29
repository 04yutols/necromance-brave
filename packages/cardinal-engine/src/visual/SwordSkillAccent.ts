import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {Q,rotation,rotate,track,quant,solveArm,type SwordPoint} from './SwordMath.js';
import type {SwordGeometry,SwordRig} from './CardinalSwordStudy.js';
export type SwordSkillAccent='FIRE_FINISH'|'THUNDER_STEP'|'HEAVY_LOAD';
export const SWORD_SKILL_ACCENTS=['FIRE_FINISH','THUNDER_STEP','HEAVY_LOAD'] as const;
const CURVES={
 FIRE_FINISH:{x:[[0,0],[368,0],[450,3],[520,3],[620,0],[760,0]],y:[[0,0],[368,0],[450,1],[520,1],[620,0],[760,0]],lean:[[0,0],[368,0],[450,4],[520,4],[620,0],[760,0]],handX:[[0,0],[368,0],[450,-4],[520,-4],[620,0],[760,0]],handY:[[0,0],[368,0],[450,3],[520,3],[620,0],[760,0]],foot:0},
 THUNDER_STEP:{x:[[0,0],[200,-1],[248,-1],[320,4],[368,4],[450,3],[620,0],[760,0]],y:[[0,0],[760,0]],lean:[[0,0],[248,0],[320,3],[368,3],[450,1],[620,0],[760,0]],handX:[[0,0],[248,0],[320,2],[368,2],[450,1],[620,0],[760,0]],handY:[[0,0],[760,0]],foot:4},
 HEAVY_LOAD:{x:[[0,0],[200,-2],[248,-2],[320,1],[368,1],[450,2],[620,0],[760,0]],y:[[0,0],[200,3],[248,3],[320,0],[368,0],[450,2],[620,0],[760,0]],lean:[[0,0],[200,-3],[248,-3],[320,0],[368,0],[450,2],[620,0],[760,0]],handX:[[0,0],[760,0]],handY:[[0,0],[200,-3],[248,-3],[320,0],[368,0],[450,1],[620,0],[760,0]],foot:0}
} as const;
export const SWORD_ACCENT_DIGEST=sha256(canonicalJson({version:'sword-skill-accent-1',curves:CURVES}));
const add=(a:SwordPoint,b:SwordPoint):SwordPoint=>[quant(a[0]+b[0]),quant(a[1]+b[1])];
/** Small accents preserve the accepted facing, artwork and supporting rear foot. */
export function accentSword(g:SwordGeometry,weapon:SwordRig['weapon'],accent:SwordSkillAccent):SwordGeometry{
 const p=CURVES[accent],t=g.effectiveTime,delta:SwordPoint=[track(t,p.x),track(t,p.y)],lean=track(t,p.lean),target=add(g.hand,[track(t,p.handX),track(t,p.handY)]);
 g.hips=add(g.hips,delta);g.head=add(g.head,delta);g.lean+=lean;g.headAngle=(g.headAngle??0)+lean*.25;g.waistLean=(g.waistLean??0)+lean*.3;
 g.shoulder=add(g.hips,rotate([14*(g.torsoScaleX??1),-21],g.lean));const arm=solveArm(g.shoulder,target);g.elbow=arm.elbow;g.hand=arm.hand;
 if(p.foot)g.frontFoot=add(g.frontFoot,[track(t,[[0,0],[248,0],[320,p.foot],[368,p.foot],[450,p.foot],[620,0],[760,0]]),0]);
 const [c,s]=rotation(g.bladeAngle),b=g.bladeBasis??[c/Q,s/Q,-s/Q*(g.bladeScale??1),c/Q*(g.bladeScale??1)],point=(ratio:number)=>{const x=weapon.tip[0]-weapon.pivot[0],y=(weapon.tip[1]-weapon.pivot[1])*ratio;return add(g.hand,[b[0]*x+b[2]*y,b[1]*x+b[3]*y]);};g.tip=point(1);g.inner=point(.45);return g;
}
