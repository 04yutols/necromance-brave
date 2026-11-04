import {SWORD_SWEEP_DIGEST,horizontalTimeline,swordImpactProfile,type SwordImpactStyle} from './SwordHorizontalMotion.js';
import {SWORD_POLISH_DIGEST,polishedTimeline,POLISHED_IMPACTS} from './SwordPolishMotion.js';
import {type SwordCut,SWORD_MOTION_DIGEST,swordMotionDuration} from './SwordMotionTemplates.js';
import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {SeededPRNG} from '../prng/SeededPRNG.js';
import {CardinalSwordStudy,type SwordStudyRecipe} from './CardinalSwordStudy.js';
import {rotation,Q,type SwordPoint} from './SwordMath.js';
import type {StudioPose} from './CardinalPixelStudio.js';

export const VFX_FAMILIES=['NORMAL','FIRE','LIGHTNING','POWER'] as const;
export type VfxFamily=typeof VFX_FAMILIES[number];
type Element=Exclude<VfxFamily,'NORMAL'>;
type Role='AURA'|'SWEEP'|'IMPACT'|'RESIDUE';
export interface VfxPart {id:string;family:Element;role:Role;anchor:'BLADE'|'BLADE_PATH'|'TARGET'|'GROUND';layer:'BEHIND_ACTOR'|'FRONT';nativeSize:readonly[number,number];pivot:readonly[number,number];orientation:'RIGHT';frames:4;frameMs:number}
const ROLES:Role[]=['AURA','SWEEP','IMPACT','RESIDUE'];
const DEFINITIONS={AURA:{anchor:'BLADE',layer:'BEHIND_ACTOR',nativeSize:[24,24],pivot:[12,20],frameMs:48},SWEEP:{anchor:'BLADE_PATH',layer:'BEHIND_ACTOR',nativeSize:[64,48],pivot:[0,24],frameMs:24},IMPACT:{anchor:'TARGET',layer:'FRONT',nativeSize:[48,48],pivot:[24,24],frameMs:32},RESIDUE:{anchor:'GROUND',layer:'FRONT',nativeSize:[64,24],pivot:[32,20],frameMs:48}} as const;
export const VFX_PARTS:readonly VfxPart[]=(['FIRE','LIGHTNING','POWER'] as const).flatMap(family=>ROLES.map(role=>({id:`${family}/${role}/1`,family,role,...DEFINITIONS[role],...(role==='RESIDUE'&&family!=='POWER'?{anchor:'TARGET' as const}:{}),orientation:'RIGHT' as const,frames:4 as const})));
const COLORS:Record<Element,number[][]>={FIRE:[[124,38,36,255],[228,77,33,255],[255,169,58,255],[255,239,171,255]],LIGHTNING:[[73,58,133,255],[99,122,220,255],[188,220,255,255],[255,253,225,255]],POWER:[[47,78,93,255],[92,139,157,255],[213,203,164,255],[255,248,219,255]]};
// Visual timing only. These values never enter damage or CTB calculations.
const TIMING:Record<VfxFamily,{duration:number;impactAt:number;knots:readonly (readonly[number,number])[]}>={
 NORMAL:{duration:760,impactAt:320,knots:[[0,0],[760,760]]},
 FIRE:{duration:960,impactAt:412,knots:[[0,0],[160,90],[340,248],[412,320],[460,368],[600,450],[820,620],[960,760]]},
 LIGHTNING:{duration:520,impactAt:194,knots:[[0,0],[60,90],[150,248],[194,320],[226,368],[280,450],[420,620],[520,760]]},
 POWER:{duration:1220,impactAt:540,knots:[[0,0],[180,90],[460,248],[540,320],[588,368],[760,450],[1060,620],[1220,760]]}
};
export interface SkillVfxRecipe {version:'skill-vfx-1.0.0';libraryDigest:string;sword:SwordStudyRecipe;family:VfxFamily;intensity:1|2|3;duration:number;impactAt:number;hits?:{at:number;native:number;stop:number;style:SwordImpactStyle}[];parts:{id:string;start:number;end:number;seed:number;hit?:number}[]}
type Surface={pixels:Uint8ClampedArray;width:number;height:number};
const surface=():Surface=>({pixels:new Uint8ClampedArray(384*256*4),width:384,height:256});
const put=(s:Surface,x:number,y:number,c:number[])=>{x=Math.round(x);y=Math.round(y);if(x>=0&&y>=0&&x<s.width&&y<s.height)s.pixels.set(c,(y*s.width+x)*4);};
const line=(s:Surface,a:SwordPoint,b:SwordPoint,c:number[],radius=0)=>{let x=Math.round(a[0]),y=Math.round(a[1]);const xx=Math.round(b[0]),yy=Math.round(b[1]),dx=Math.abs(xx-x),dy=-Math.abs(yy-y),sx=x<xx?1:-1,sy=y<yy?1:-1;let e=dx+dy;for(;;){for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++)if(Math.abs(i)+Math.abs(j)<=radius)put(s,x+i,y+j,c);if(x===xx&&y===yy)break;const t=2*e;if(t>=dy){e+=dy;x+=sx;}if(t<=dx){e+=dx;y+=sy;}}};
const triangle=(s:Surface,a:SwordPoint,b:SwordPoint,c:SwordPoint,color:number[])=>{const cross=(p:SwordPoint,q:SwordPoint,x:number,y:number)=>(q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(x-p[0]);if(Math.abs(cross(a,b,...c))<.05)return;if(cross(a,b,...c)<0)[b,c]=[c,b];for(let y=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));y<=Math.min(255,Math.ceil(Math.max(a[1],b[1],c[1])));y++)for(let x=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])));x<=Math.min(383,Math.ceil(Math.max(a[0],b[0],c[0])));x++)if(cross(a,b,x+.5,y+.5)>=0&&cross(b,c,x+.5,y+.5)>=0&&cross(c,a,x+.5,y+.5)>=0)put(s,x,y,color);};
const over=(s:Surface,p:Uint8ClampedArray,width=384,dy=0)=>{for(let n=0;n<p.length/4;n++)if(p[n*4+3])put(s,n%width,Math.floor(n/width)+dy,Array.from(p.subarray(n*4,n*4+4)));};

/** Curated part grammar: family, attachment and lifespan are pinned in the recipe. */
export class CardinalSkillVfx {
 public static readonly version='skill-vfx-1.0.0' as const;
 public readonly libraryDigest:string;
 public constructor(public readonly study:CardinalSwordStudy){this.libraryDigest=sha256(canonicalJson({version:CardinalSkillVfx.version,parts:VFX_PARTS,colors:COLORS,timing:TIMING,...(study.motion==='REFERENCE'?{}:{motionDigest:study.motion==='SWEEP'?SWORD_SWEEP_DIGEST:study.polished?SWORD_POLISH_DIGEST:SWORD_MOTION_DIGEST,motion:study.motion})}));}
 private timing(family:VfxFamily):{duration:number;impactAt:number;knots:readonly(readonly[number,number])[];hits?:{at:number;native:number;stop:number;style:SwordImpactStyle}[]}{if(this.study.motion==='SWEEP')return horizontalTimeline(family);if(this.study.polished&&this.study.motion!=='REFERENCE')return polishedTimeline(this.study.motion,family);const base=TIMING[family],scale=swordMotionDuration(this.study.motion)/760;return{duration:Math.round(base.duration*scale),impactAt:Math.round(base.impactAt*scale),knots:base.knots.map(([t,v])=>[Math.round(t*scale),v] as const)};}
 public recipe(sword:SwordStudyRecipe,family:VfxFamily='NORMAL',intensity:1|2|3=2):SkillVfxRecipe{
  this.study.sample(sword,0);if(!VFX_FAMILIES.includes(family)||![1,2,3].includes(intensity))throw new RangeError('Unsupported VFX selection');
  const timing=this.timing(family),random=new SeededPRNG(sword.scene.sparkSeed^0x56465831);
  const parts:SkillVfxRecipe['parts']=[];
  if(family!=='NORMAL')for(const p of VFX_PARTS.filter(p=>p.family===family)){
   const hits=timing.hits??[{at:timing.impactAt}];
   for(let index=0;index<(p.role==='AURA'?1:hits.length);index++){
    const at=hits[index].at,last=hits[hits.length-1].at;
    parts.push({id:p.id,start:p.role==='AURA'?40:p.role==='SWEEP'?at-72:at,end:p.role==='AURA'?last+96:p.role==='SWEEP'?at+144:p.role==='IMPACT'?at+128:at+240,seed:random.nextInt(0,0xffffffff),...(timing.hits?{hit:index}:{})});
   }
  }
  return{version:CardinalSkillVfx.version,libraryDigest:this.libraryDigest,sword,family,intensity,duration:timing.duration,impactAt:timing.impactAt,...(timing.hits?{hits:timing.hits}:{}),parts};
 }
 private validate(r:SkillVfxRecipe){if(canonicalJson(r)!==canonicalJson(this.recipe(r.sword,r.family,r.intensity)))throw new Error('Skill VFX recipe or library digest does not match');}
 public baseTime(r:SkillVfxRecipe,time:number):number{
  this.validate(r);if(!Number.isSafeInteger(time)||time<0)throw new RangeError('Invalid VFX time');const knots=this.timing(r.family).knots,end=this.study.nativeDuration;if(time>=r.duration)return end;
  for(let i=1;i<knots.length;i++)if(time<=knots[i][0]){
   const[a,b]=knots[i-1],[c,d]=knots[i];let value=Math.round(b+(d-b)*(time-a)/(c-a));
   if(r.hits)for(const hit of r.hits){
    const nativeStop=this.study.motion==='TRIPLE'?swordImpactProfile(hit.style).stop:48;
    if(time<hit.at)value=Math.min(value,hit.native-1);
    else if(time===hit.at)value=hit.native;
    else if(time<hit.at+hit.stop)value=Math.max(hit.native,Math.min(hit.native+nativeStop-1,value));
    else value=Math.max(hit.native+nativeStop,value);
   }else value=time<r.impactAt?Math.min(value,319):Math.max(value,320);
   return Math.max(0,Math.min(end-1,value));
  }return end;
 }
 public generationBrief(family:Element,role:Role):{part:VfxPart;prompt:string}{
  const part=VFX_PARTS.find(p=>p.family===family&&p.role===role);if(!part)throw new RangeError('Unsupported part');
  const palette=COLORS[family].map(c=>'#'+c.slice(0,3).map(n=>n.toString(16).padStart(2,'0')).join('')).join(', ');
  return{part:structuredClone(part),prompt:`Create ${part.id}: Japanese fantasy RPG pixel art, ${family} ${role}. Four lifetime frames in one horizontal strip; each frame ${part.nativeSize.join('x')} native pixels. Right-facing local orientation, pivot ${part.pivot.join(',')}, attachment ${part.anchor}. Palette ${palette}. True transparent background, binary alpha, clustered pixels, no bloom, text, character or weapon. Keep pivot and silhouette continuity across frames. The compositor controls movement and attachment; do not bake camera motion into the sheet.`};
 }
 public renderFrame(r:SkillVfxRecipe,time:number,effects=true,pose?:StudioPose){
  const baseTime=this.baseTime(r,time),frame=this.study.renderFrame(r.sword,baseTime,effects&&r.family==='NORMAL',pose);
  if(!effects||r.family==='NORMAL'||pose)return{...frame,baseTime,duration:r.duration,impactAt:r.impactAt};
  const back=surface(),front=surface(),family=r.family,colors=COLORS[family],g=frame.geometry,at=(p:SwordPoint):SwordPoint=>[p[0],p[1]+32];
  for(const instance of r.parts){
   if(time<instance.start||time>=instance.end)continue;const part=VFX_PARTS.find(p=>p.id===instance.id)!,random=new SeededPRNG(instance.seed),local=time-instance.start,tick=Math.floor(local/part.frameMs)%part.frames,scale=r.intensity,hit=at(this.study.contact(r.sword,instance.hit??0)),impactStyle=r.hits?.[instance.hit??0]?.style;
   if(part.role==='AURA'){
    // Weapon attachments are evaluated in the live blade coordinate system.
    const hand=at(g.hand),tip=at(g.tip),dx=tip[0]-hand[0],dy=tip[1]-hand[1],length=Math.hypot(dx,dy),nx=-dy/length,ny=dx/length;
    for(let i=0;i<7;i++){
     const u=.22+i*.105,root:SwordPoint=[hand[0]+dx*u,hand[1]+dy*u],jitter=(random.nextInt(0,5)+tick+i)%6;
     if(family==='FIRE'){const h=5+jitter+scale,side=i%2?1:-1,p:SwordPoint=[root[0]+nx*h*side-dx/length*3,root[1]+ny*h*side-dy/length*3];triangle(back,[root[0]-dx/length*5,root[1]-dy/length*5],[root[0]+dx/length*4,root[1]+dy/length*4],p,colors[1]);triangle(back,root,[root[0]+dx/length*3,root[1]+dy/length*3],[root[0]+nx*h*side*.65,root[1]+ny*h*side*.65],colors[2]);put(back,...root,colors[3]);}
     else if(family==='LIGHTNING'){const next:SwordPoint=[root[0]+dx*.10,root[1]+dy*.10],knot:SwordPoint=[root[0]+dx*.05+nx*(jitter-2)*2,root[1]+dy*.05+ny*(jitter-2)*2];line(back,root,knot,colors[1],1);line(back,knot,next,colors[2]);put(back,...root,colors[3]);}
     else if(time>r.impactAt-200){line(back,[root[0]-nx*2,root[1]-ny*2],[root[0]+nx*2,root[1]+ny*2],colors[2]);}
    }
   }else if(part.role==='SWEEP'){
    // The ribbon is swept by the actual blade, including the shared hitstop.
    const swing=g.swingTime??baseTime;if(swing<254||swing>445||r.hits&&instance.hit!==(g.swingIndex??0)||g.ended)continue;const t=this.study.polished?g.effectiveTime:baseTime>=320&&baseTime<368?320:baseTime,fade=swing>410?(445-swing)/35:1;
    if(g.sweepRibbon){over(back,this.study.renderSweepTrail(r.sword,baseTime,[colors[1],colors[3]],family==='POWER'?1.6:1),256,32);continue;}
    const points=Array.from({length:9},(_,i)=>this.study.sample(r.sword,Math.max(g.trailStart??248,t-32+i*4))),width=(family==='POWER'?15+scale*3:6+scale*2)*fade;
    if((g.strikeMotion??this.study.motion)==='THRUST'){
     const a=at(points[0].tip),b=at(points[8].tip),dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1,n:SwordPoint=[-dy/length*width*.3,dx/length*width*.3];
     triangle(back,a,[b[0]+n[0],b[1]+n[1]],[b[0]-n[0],b[1]-n[1]],colors[1]);line(back,a,b,colors[3]);continue;
    }
    for(let i=0;i<8;i++)for(const [fraction,color]of [[1,colors[1]],[.55,colors[2]],[.15,colors[3]]] as const){const a=points[i],b=points[i+1],inner=(p:typeof a,u:number):SwordPoint=>{const dx=p.tip[0]-p.hand[0],dy=p.tip[1]-p.hand[1],l=Math.hypot(dx,dy),w=width*fraction*u;return[p.tip[0]-dx/l*w,p.tip[1]-dy/l*w+32];},aa=at(a.tip),bb=at(b.tip),ai=inner(a,i/8),bi=inner(b,(i+1)/8);triangle(back,aa,bb,bi,color);triangle(back,aa,bi,ai,color);}
   }else if(part.role==='IMPACT'){
    const u=local/(instance.end-instance.start),size=(1-u)*(8+scale*3);
    if(family==='LIGHTNING'){
     let previous:SwordPoint=[hit[0]-22,hit[1]-68];for(let i=1;i<=6;i++){const next:SwordPoint=i===6?hit:[hit[0]-22+i*22/6+random.nextInt(-9,9),hit[1]-68+i*68/6];line(front,previous,next,colors[0],2);line(front,previous,next,colors[2],1);line(front,previous,next,colors[3]);if(i===3)line(front,next,[next[0]+22,next[1]-14],colors[1]);previous=next;}
    }
    const rays=family==='POWER'?6:8;for(let i=0;i<rays;i++){const[c,s]=rotation((impactStyle?swordImpactProfile(impactStyle).angle-swordImpactProfile(impactStyle).spread/2+i*swordImpactProfile(impactStyle).spread/(rays-1):i*360/rays)+random.nextInt(-9,9)),length=size*(family==='POWER'&&i%3===0?2.5:1.3),end:SwordPoint=[hit[0]+c/Q*length,hit[1]+s/Q*length],side:SwordPoint=[-s/Q*size*.2,c/Q*size*.2];triangle(front,[hit[0]+side[0],hit[1]+side[1]],[hit[0]-side[0],hit[1]-side[1]],end,colors[u<.3?3:2]);}
   }else{
    for(let i=0;i<7+scale;i++){const dx=random.nextInt(-20,30),dy=random.nextInt(-30,-5),u=local/240,origin:SwordPoint=family==='POWER'?[hit[0]-15,239]:hit,end:SwordPoint=[origin[0]+dx*u*2,origin[1]+dy*u+24*u*u];if(u>.75&&i%2)continue;line(front,[end[0]-dx*.06,end[1]-dy*.06],end,colors[u<.4?2:0]);}
   }
  }
  const out=surface();out.pixels.set(frame.pixels);over(out,back.pixels);over(out,frame.actor,256,32);over(out,front.pixels);
  return{...frame,pixels:out.pixels,baseTime,duration:r.duration,impactAt:r.impactAt};
 }
}
