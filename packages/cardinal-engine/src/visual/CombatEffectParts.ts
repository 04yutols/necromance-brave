import {SeededPRNG} from '../prng/SeededPRNG.js';
import {rotation,Q,type SwordPoint} from './SwordMath.js';
import {combatSurface,composite,pixel,stroke,triangle,polygon,type CombatSurface} from './CombatPixels.js';
import type {SignatureSkill} from './CardinalSkillDirector.js';
import type {CardinalSwordStudy,SwordGeometry,SwordStudyRecipe} from './CardinalSwordStudy.js';
export const COMBAT_EFFECT_COLORS={FIRE_SWEEP:[[94,32,35,255],[203,58,31,255],[255,142,37,255],[255,238,174,255]],THUNDER_THRUST:[[39,49,95,255],[79,108,181,255],[150,211,248,255],[250,253,223,255]],HEAVY_CLEAVE:[[49,67,75,255],[105,135,146,255],[200,199,169,255],[255,246,214,255]]} as const;
export const COMBAT_EFFECT_VERSION='combat-effects-1';
export interface CombatEffectInput {skill:SignatureSkill;tier:1|2|3;seed:number;time:number;release:number;impactAt:number;stop:number;end:number;native:number;geometry:SwordGeometry;contact:SwordPoint;study:CardinalSwordStudy;motion:SwordStudyRecipe;secondary:boolean}
const scene=(p:SwordPoint):SwordPoint=>[p[0],p[1]+32];
function flame(s:CombatSurface,p:SwordPoint,h:number,colors:typeof COMBAT_EFFECT_COLORS[SignatureSkill],width=5){const[x,y]=p;polygon(s,[[x-width,y+2],[x-width-1,y-h*.35],[x-2,y-h*.58],[x+1,y-h],[x+4,y-h*.48],[x+width,y-2],[x+2,y+2]],colors[1]);polygon(s,[[x-2,y+1],[x-3,y-h*.28],[x,y-h*.65],[x+2,y-h*.33],[x+3,y]],colors[2]);stroke(s,[x,y],[x,y-3],colors[3]);}
function bolt(s:CombatSurface,points:SwordPoint[],colors:typeof COMBAT_EFFECT_COLORS[SignatureSkill],primary:boolean){for(let i=0;i<points.length-1;i++){if(primary)stroke(s,points[i],points[i+1],colors[1],2);stroke(s,points[i],points[i+1],colors[primary?2:1],primary?1:0);if(primary)stroke(s,points[i],points[i+1],colors[3]);}}
/** One dominant silhouette per family, with bounded secondary marks. */
export function renderCombatEffects(i:CombatEffectInput){
 const back=combatSurface(),front=combatSurface(),colors=COMBAT_EFFECT_COLORS[i.skill],g=i.geometry,hand=scene(g.hand),tip=scene(g.tip),contact=i.contact,dx=tip[0]-hand[0],dy=tip[1]-hand[1],l=Math.hypot(dx,dy)||1,age=i.time-i.impactAt,random=new SeededPRNG(i.seed),secondary=i.secondary;
 if(i.time>=i.end)return{back:back.pixels,front:front.pixels};
 if(i.time>=60&&i.time<i.impactAt+i.stop+30&&!secondary){
  const charge=Math.min(1,(i.time-60)/Math.max(1,i.release-60));
  if(i.skill==='FIRE_SWEEP')for(let n=0;n<3;n++){const u=.32+n*.25,p:SwordPoint=[hand[0]+dx*u,hand[1]+dy*u],pulse=.8+((Math.floor(i.time/48)+n)%3)*.1;flame(back,p,(n===2?13:n===1?8:5)*pulse*charge*Math.min(1,l/45),colors,n===2?5:3);}
  else if(i.skill==='THUNDER_THRUST'){const u=.22;bolt(back,[[hand[0]+dx*u,hand[1]+dy*u],[hand[0]+dx*.45,hand[1]+dy*.45-3],[hand[0]+dx*.65,hand[1]+dy*.65+2],tip],colors,false);}
  else{for(let n=0;n<3;n++){const x=g.frontFoot[0]-10+n*9,y=238-((i.time/28+n*3)%10);stroke(back,[x,y],[x+1,y-2],colors[0]);}if(i.time>i.release-120)stroke(back,[tip[0]-2,tip[1]],[tip[0]+2,tip[1]],colors[2]);}
 }
 if(i.time>=i.release&&i.time<i.impactAt+i.stop+95){
  if(i.skill==='FIRE_SWEEP'){composite(back,i.study.renderSweepTrail(i.motion,i.native,[[...colors[1]],[...colors[3]]],secondary?.8:1.65),256,0,32);}
  else if(i.skill==='THUNDER_THRUST'){const old=scene(i.study.sample(i.motion,Math.max(248,g.effectiveTime-28)).tip);stroke(back,old,tip,colors[1],secondary?0:2);stroke(back,old,tip,colors[3]);if(!secondary)for(let n=0;n<2;n++)stroke(back,[g.rearFoot[0]-12-n*9,237-n*4],[g.rearFoot[0]-3-n*9,237-n*4],colors[1]);}
  else if(i.native>=254&&i.native<=445){const fade=i.native>405?(445-i.native)/40:1,points=Array.from({length:9},(_,n)=>i.study.sample(i.motion,Math.max(248,g.effectiveTime-32+n*4)));for(let n=0;n<8;n++)for(const[f,c]of [[1,colors[1]],[.45,colors[2]],[.12,colors[3]]] as const){const a=points[n],b=points[n+1],inner=(p:SwordGeometry,u:number):SwordPoint=>{const vx=p.tip[0]-p.hand[0],vy=p.tip[1]-p.hand[1],len=Math.hypot(vx,vy)||1,w=(secondary?10:18+i.tier)*f*u*fade;return[p.tip[0]-vx/len*w,p.tip[1]-vy/len*w+32];};triangle(back,scene(a.tip),scene(b.tip),inner(b,(n+1)/8),c);triangle(back,scene(a.tip),inner(b,(n+1)/8),inner(a,n/8),c);}}
 }
 if(age>=0&&age<150){
  if(age<18){const size=age<8?7:4;polygon(front,[[contact[0]-size,contact[1]],[contact[0],contact[1]-3],[contact[0]+size+3,contact[1]],[contact[0],contact[1]+3]],colors[3]);}
  const u=age/150;
  if(i.skill==='FIRE_SWEEP'){flame(front,[contact[0]+u*15,contact[1]-u*4],Math.max(2,(1-u)*(secondary?12:21)),colors,secondary?4:7);if(!secondary)flame(front,[contact[0]-4+u*6,contact[1]+5-u*9],Math.max(2,(1-u)*10),colors,3);}
  else if(i.skill==='THUNDER_THRUST'&&age<90){const bend=Math.floor(age/30)%2?2:-2,depth=secondary?30:43+i.tier*3;const main:SwordPoint[]=[contact,[contact[0]+9,contact[1]-4+bend],[contact[0]+18,contact[1]+3],[contact[0]+29,contact[1]-3],[contact[0]+depth,contact[1]+1]];bolt(front,main,colors,true);if(!secondary){bolt(front,[main[2],[contact[0]+23,contact[1]-12],[contact[0]+32,contact[1]-18]],colors,false);bolt(front,[main[3],[contact[0]+34,contact[1]+12]],colors,false);}}
  else if(i.skill==='HEAVY_CLEAVE'){const radius=(1-u)*16;for(const angle of [24,65,106]){const[c,s]=rotation(angle),end:SwordPoint=[contact[0]+c/Q*radius*1.7,contact[1]+s/Q*radius];triangle(front,[contact[0]-3,contact[1]],[contact[0]+3,contact[1]],end,colors[age<20?3:2]);}if(!secondary&&age>20&&age<130){const r=8+age/6;stroke(front,[contact[0]-r,239],[contact[0]-r*.45,236],colors[1]);stroke(front,[contact[0]+r*.45,236],[contact[0]+r,239],colors[1]);}}
 }
 if(age>35&&age<(i.skill==='FIRE_SWEEP'?300:190)){
  const end=i.skill==='FIRE_SWEEP'?300:190,u=(age-35)/(end-35),count=secondary?2:5;
  for(let n=0;n<count;n++){const vx=random.nextInt(3,26),vy=random.nextInt(-24,-8),x=contact[0]+vx*u*(n%2?1:-.3),y=(i.skill==='HEAVY_CLEAVE'?239:contact[1])+vy*u+(i.skill==='FIRE_SWEEP'?-7*u:22*u*u);if(u>.72&&n%2)continue;stroke(front,[x,y],[x+(i.skill==='HEAVY_CLEAVE'?2:0),y-1],colors[u<.35?2:0]);}
 }
 return{back:back.pixels,front:front.pixels};
}
