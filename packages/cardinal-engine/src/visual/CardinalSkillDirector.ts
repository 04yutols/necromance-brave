import {SWORD_FULL_BODY_DIGEST} from './SwordFullBodyMotion.js';
import {SWORD_FACING_DIGEST} from './SwordFacingParts.js';
import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {SeededPRNG} from '../prng/SeededPRNG.js';
import {CardinalPixelStudio,type StudioCatalog} from './CardinalPixelStudio.js';
import {CardinalSwordStudy,type SwordRig,type SwordStudyRecipe} from './CardinalSwordStudy.js';
import {SWORD_SWEEP_DIGEST} from './SwordHorizontalMotion.js';
import {SWORD_POLISH_DIGEST} from './SwordPolishMotion.js';
import {rotation,Q,clamp,track,type SwordPoint} from './SwordMath.js';

export const SIGNATURE_SKILLS=['FIRE_SWEEP','THUNDER_THRUST','HEAVY_CLEAVE'] as const;
export type SignatureSkill=typeof SIGNATURE_SKILLS[number];
export type SkillStage='TELL'|'CHARGE'|'RELEASE'|'HIT'|'AFTERMATH'|'SETTLE'|'DONE';
export type SkillRole='TELL'|'COAT'|'TRAIL'|'CONTACT'|'RESIDUE';
export interface SkillCue {id:string;role:SkillRole;anchor:'BLADE'|'BLADE_PATH'|'TARGET'|'GROUND'|'FRONT_FOOT';layer:'BEHIND_ACTOR'|'FRONT';start:number;end:number;seed:number;limit:number}
const ROLES:SkillRole[]=['TELL','COAT','TRAIL','CONTACT','RESIDUE'];
const DEFINITIONS={
 FIRE_SWEEP:{motion:'SWEEP',family:'FIRE',duration:1120,impactAt:500,stop:48,flash:14,release:420,charge:100,settle:950,residueEnd:860,clock:[[0,0],[100,90],[240,200],[420,248],[500,320],[548,368],[720,450],[950,620],[1120,760]],palette:[[101,35,36,255],[204,60,34,255],[255,143,43,255],[255,238,177,255]]},
 THUNDER_THRUST:{motion:'THRUST',layout:'FIT_SCENE_1',family:'LIGHTNING',duration:760,impactAt:280,stop:20,flash:12,release:210,charge:60,settle:600,residueEnd:440,clock:[[0,0],[60,90],[150,200],[210,248],[280,320],[300,368],[390,450],[600,620],[760,760]],palette:[[45,62,112,255],[88,124,205,255],[170,220,252,255],[253,252,225,255]]},
 HEAVY_CLEAVE:{motion:'OVERHEAD',family:'POWER',duration:1480,impactAt:700,stop:100,flash:20,release:600,charge:160,settle:1320,residueEnd:1100,clock:[[0,0],[160,90],[430,200],[600,248],[700,320],[800,368],[1060,450],[1320,620],[1480,760]],palette:[[52,70,79,255],[111,141,152,255],[200,196,164,255],[255,246,213,255]]}
} as const;
export const SIGNATURE_SKILL_VERSION='skill-director-2.0.0';
export type SignatureEdition='ORIGINAL'|'FULL_BODY';
const LIMITS={TELL:8,COAT:7,TRAIL:2,CONTACT:9,RESIDUE:10} as const;
const ORIGINAL_LIBRARY=sha256(canonicalJson({version:'skill-director-1.0.0',definitions:DEFINITIONS,roles:ROLES,limits:LIMITS,motions:[SWORD_SWEEP_DIGEST,SWORD_POLISH_DIGEST]}));
const LIBRARY=sha256(canonicalJson({version:SIGNATURE_SKILL_VERSION,original:ORIGINAL_LIBRARY,motion:SWORD_FULL_BODY_DIGEST,facing:SWORD_FACING_DIGEST}));
export interface SignatureRecipe {version:typeof SIGNATURE_SKILL_VERSION|'skill-director-1.0.0';libraryDigest:string;skill:SignatureSkill;tier:1|2|3;motion:SwordStudyRecipe;duration:number;impactAt:number;stop:number;clock:readonly(readonly[number,number])[];cues:SkillCue[]}
const surface=()=>({pixels:new Uint8ClampedArray(384*256*4),width:384,height:256});
type Surface=ReturnType<typeof surface>;
const put=(s:Surface,x:number,y:number,c:ArrayLike<number>)=>{x=Math.round(x);y=Math.round(y);if(x>=0&&y>=0&&x<384&&y<256&&c[3])s.pixels.set(c,(y*384+x)*4);};
const over=(s:Surface,p:Uint8ClampedArray,width=384,dy=0)=>{for(let n=0;n<p.length/4;n++)if(p[n*4+3])put(s,n%width,Math.floor(n/width)+dy,p.subarray(n*4,n*4+4));};
const line=(s:Surface,a:SwordPoint,b:SwordPoint,c:readonly number[],radius=0)=>{let x=Math.round(a[0]),y=Math.round(a[1]);const xx=Math.round(b[0]),yy=Math.round(b[1]),dx=Math.abs(xx-x),dy=-Math.abs(yy-y),sx=x<xx?1:-1,sy=y<yy?1:-1;let error=dx+dy;for(;;){for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++)if(Math.abs(i)+Math.abs(j)<=radius)put(s,x+i,y+j,c);if(x===xx&&y===yy)break;const e=2*error;if(e>=dy){error+=dy;x+=sx;}if(e<=dx){error+=dx;y+=sy;}}};
const triangle=(s:Surface,a:SwordPoint,b:SwordPoint,c:SwordPoint,color:readonly number[])=>{const edge=(p:SwordPoint,q:SwordPoint,x:number,y:number)=>(q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(x-p[0]);if(Math.abs(edge(a,b,...c))<.05)return;if(edge(a,b,...c)<0)[b,c]=[c,b];for(let y=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));y<=Math.min(255,Math.ceil(Math.max(a[1],b[1],c[1])));y++)for(let x=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])));x<=Math.min(383,Math.ceil(Math.max(a[0],b[0],c[0])));x++)if(edge(a,b,x+.5,y+.5)>=0&&edge(b,c,x+.5,y+.5)>=0&&edge(c,a,x+.5,y+.5)>=0)put(s,x,y,color);};
const polygon=(s:Surface,points:SwordPoint[],color:readonly number[])=>{for(let i=1;i<points.length-1;i++)triangle(s,points[0],points[i],points[i+1],color);};

/** Accepted motion plus a curated sequence of tell, coating, trail, contact and residue. */
export class CardinalSkillDirector {
 public static readonly version=SIGNATURE_SKILL_VERSION;
 public readonly libraryDigest:string;
 private readonly baseline:CardinalPixelStudio;
 private readonly studies:Record<SignatureSkill,CardinalSwordStudy>;
 public constructor(catalog:StudioCatalog,rig:SwordRig,public readonly edition:SignatureEdition='FULL_BODY'){
  if(!['FULL_BODY','ORIGINAL'].includes(edition))throw new RangeError('Unsupported signature edition');this.libraryDigest=edition==='FULL_BODY'?LIBRARY:ORIGINAL_LIBRARY;
  this.baseline=new CardinalPixelStudio(catalog);this.studies={FIRE_SWEEP:new CardinalSwordStudy(catalog,rig,'SWEEP',edition==='FULL_BODY'?'FULL_BODY':'HORIZONTAL'),THUNDER_THRUST:new CardinalSwordStudy(catalog,rig,'THRUST',edition==='FULL_BODY'?'FULL_BODY':'POLISHED',true),HEAVY_CLEAVE:new CardinalSwordStudy(catalog,rig,'OVERHEAD',edition==='FULL_BODY'?'FULL_BODY':'POLISHED')};
 }
 public recipe(input:Parameters<CardinalPixelStudio['recipe']>[0],skill:SignatureSkill,tier:1|2|3=2):SignatureRecipe{
  if(!SIGNATURE_SKILLS.includes(skill)||![1,2,3].includes(tier))throw new RangeError('Unsupported signature skill');
  const scene=this.baseline.recipe(input),d=DEFINITIONS[skill],motion=this.studies[skill].recipe(scene),random=new SeededPRNG(scene.sparkSeed^0x534b4c31);
  const ranges={TELL:[0,d.charge+80],COAT:[d.charge,d.impactAt+d.stop+60],TRAIL:[d.release,d.impactAt+d.stop+100],CONTACT:[d.impactAt,d.impactAt+(skill==='THUNDER_THRUST'?120:180)],RESIDUE:[d.impactAt+20,d.residueEnd]} as const;
  const cues=ROLES.map(role=>({id:`${skill}/${role}/1`,role,anchor:role==='TELL'?(skill==='HEAVY_CLEAVE'?'FRONT_FOOT':'BLADE'):role==='COAT'?'BLADE':role==='TRAIL'?'BLADE_PATH':role==='RESIDUE'&&skill==='HEAVY_CLEAVE'?'GROUND':'TARGET',layer:role==='CONTACT'||role==='RESIDUE'?'FRONT':'BEHIND_ACTOR',start:ranges[role][0],end:ranges[role][1],seed:random.nextInt(0,0xffffffff),limit:LIMITS[role]}) as SkillCue);
  return{version:this.edition==='FULL_BODY'?SIGNATURE_SKILL_VERSION:'skill-director-1.0.0',libraryDigest:this.libraryDigest,skill,tier,motion,duration:d.duration,impactAt:d.impactAt,stop:d.stop,clock:structuredClone(d.clock),cues};
 }
 private validate(r:SignatureRecipe){if(canonicalJson(r)!==canonicalJson(this.recipe(r.motion.scene,r.skill,r.tier)))throw new Error('Signature recipe, timing or library digest does not match');}
 private clock(r:SignatureRecipe,time:number):number{
  if(time>=r.duration)return 760;let i=0;while(i<r.clock.length-2&&time>r.clock[i+1][0])i++;const[a,b]=r.clock[i],[c,d]=r.clock[i+1];let native=Math.round(b+(d-b)*(time-a)/(c-a));
  if(time<r.impactAt)native=Math.min(319,native);else if(time===r.impactAt)native=320;else if(time<r.impactAt+r.stop)native=Math.max(320,Math.min(367,native));else native=Math.max(368,native);return clamp(native,0,759);
 }
 public baseTime(r:SignatureRecipe,time:number):number{this.validate(r);if(!Number.isSafeInteger(time)||time<0)throw new RangeError('Invalid signature time');return this.clock(r,time);}
 public stage(r:SignatureRecipe,time:number):SkillStage{this.baseTime(r,time);const d=DEFINITIONS[r.skill];return time>=r.duration?'DONE':time>=d.settle?'SETTLE':time>=r.impactAt+r.stop?'AFTERMATH':time>=r.impactAt?'HIT':time>=d.release?'RELEASE':time>=d.charge?'CHARGE':'TELL';}
 public generationBrief(skill:SignatureSkill,role:SkillRole){
  if(!SIGNATURE_SKILLS.includes(skill)||!ROLES.includes(role))throw new RangeError('Unsupported signature part');
  const d=DEFINITIONS[skill],colors=d.palette.map(c=>'#'+c.slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join('')).join(',');
  const nativeSize=role==='TRAIL'?[64,32]:[48,48],pivot=role==='TRAIL'?[0,16]:role==='TELL'&&skill==='HEAVY_CLEAVE'?[24,42]:[24,24],anchor=role==='TELL'?(skill==='HEAVY_CLEAVE'?'FRONT_FOOT':'BLADE'):role==='COAT'?'BLADE':role==='TRAIL'?'BLADE_PATH':role==='RESIDUE'&&skill==='HEAVY_CLEAVE'?'GROUND':'TARGET';
  return{id:`${skill}/${role}/1`,role,frames:4,nativeSize,pivot,anchor,layer:role==='CONTACT'||role==='RESIDUE'?'FRONT':'BEHIND_ACTOR',maxInstances:LIMITS[role],prompt:`Japanese fantasy RPG pixel effect for ${skill}, role ${role}. Four lifetime frames in one strip; each ${nativeSize.join('x')} native pixels, fixed pivot ${pivot.join(',')}, right-facing local orientation, attachment ${anchor}. True transparent background, binary alpha, palette ${colors}, crisp clustered pixels. No character, weapon, text, soft glow or camera motion. The recipe controls attachment and time. Separate the tell, release, contact and residue silhouettes.`,motion:d.motion};
 }
 public motionBrief(skill:SignatureSkill){
  if(!SIGNATURE_SKILLS.includes(skill))throw new RangeError('Unsupported signature motion');
  return{skill,edition:this.edition,motionVersion:this.edition==='FULL_BODY'?'sword-motion-4.0.0':skill==='FIRE_SWEEP'?'sword-motion-3.0.0':'sword-motion-2.0.0',
   facingParts:skill==='FIRE_SWEEP'?['FRONT','SIDE','BACK']:['FRONT'],
   pivots:['HIPS','SHOULDER','ELBOW','WRIST','HEAD','REAR_FOOT','FRONT_FOOT'],
   action:skill==='FIRE_SWEEP'?'Lead with the pelvis, turn the chest and then the head. Plant the front foot through contact. Step the rear foot through the turn. Finish with the back toward the viewer and the blade across the far hip. Hold the advanced stance before lifting the feet to recover.':skill==='THUNDER_THRUST'?'Load the rear leg. Drive the hips forward into a long low front step. Keep the blade on the target line. Let the head and scarf follow the chest. Recover the front foot after the recoil.':'Sink into the windup, lift the blade above the crown, and drive from the hips. Compress the whole body through the downward cut. Hold the low follow-through before recovering.',
   constraints:['Preserve character proportions, costume palette and pixel clusters in every facing.','Use rear hair and back costume seams in the back view; do not mirror the face or front buckle.','Keep the weapon pivot at the wrist and each arm segment connected.','Keep planted feet fixed during impact and lift them before recovery.','Do not reset the torso to the initial pose at contact. Effects follow the actual blade history.']};
 }
 private flame(out:Surface,root:SwordPoint,height:number,palette:readonly(readonly number[])[],lean:number){
  const[x,y]=root;polygon(out,[[x-3,y+2],[x-4,y-3],[x+lean-1,y-height],[x+lean+1,y-height*.42],[x+4,y-2],[x+2,y+2]],palette[1]);polygon(out,[[x-2,y+1],[x-2,y-2],[x+lean*.6,y-height*.68],[x+2,y-1],[x+1,y+1]],palette[2]);line(out,[x,y],[x,y-2],palette[3]);
 }
 private arc(out:Surface,a:SwordPoint,b:SwordPoint,seed:number,color:readonly(readonly number[])[],tick:number){
  const random=new SeededPRNG(seed),points:SwordPoint[]=[a];for(let i=1;i<5;i++)points.push([a[0]+(b[0]-a[0])*i/5+random.nextInt(-4,4)*(i%2?1:-1),a[1]+(b[1]-a[1])*i/5+((random.nextInt(0,6)+tick)%7-3)]);points.push(b);
  for(let i=0;i<points.length-1;i++){line(out,points[i],points[i+1],color[1],1);line(out,points[i],points[i+1],color[3]);}
 }
 public renderFrame(r:SignatureRecipe,time:number,effects=true){
  const baseTime=this.baseTime(r,time),study=this.studies[r.skill],frame=study.renderFrame(r.motion,baseTime,false),d=DEFINITIONS[r.skill],colors=d.palette,g=frame.geometry,back=surface(),front=surface(),at=(p:SwordPoint):SwordPoint=>[p[0],p[1]+32],hand=at(g.hand),tip=at(g.tip),contact=at(frame.contact),dx=tip[0]-hand[0],dy=tip[1]-hand[1],length=Math.hypot(dx,dy)||1,age=time-r.impactAt;
  if(effects&&time<r.duration)for(const cue of r.cues){
   if(time<cue.start||time>=cue.end)continue;const local=time-cue.start,random=new SeededPRNG(cue.seed),tick=Math.floor(local/36),tier=r.tier;
   if(cue.role==='TELL'){
    const center:SwordPoint=r.skill==='HEAVY_CLEAVE'?[g.frontFoot[0],239]:[hand[0]+dx*.35,hand[1]+dy*.35],u=local/(cue.end-cue.start),radius=12*(1-u)+3;
    for(let i=0;i<Math.min(cue.limit,4+tier);i++){const[c,s]=rotation(i*360/(4+tier)+random.nextInt(-12,12)),p:SwordPoint=[center[0]+c/Q*radius,center[1]+s/Q*radius*.65];line(back,p,[p[0]-c/Q*2,p[1]-s/Q*2],colors[1]);}
   }else if(cue.role==='COAT'){
    const count=r.skill==='FIRE_SWEEP'?Math.min(cue.limit,Math.max(2,Math.floor(length/12))):5;
    for(let i=0;i<count;i++){const u=.22+i*.65/Math.max(1,count-1),root:SwordPoint=[hand[0]+dx*u,hand[1]+dy*u],pulse=track((local+random.nextInt(0,120))%160,[[0,.45],[40,.9],[80,1],[120,.6],[160,.45]]);
     if(r.skill==='FIRE_SWEEP')this.flame(back,root,(8+tier*3)*pulse*Math.max(.55,length/72),colors,-3+pulse*3);
     else if(r.skill==='THUNDER_THRUST'){const v=(tick+i)%3-1;this.arc(back,[root[0]-dx*.05,root[1]-dy*.05],[root[0]+dx*.09,root[1]+dy*.09+v*3],cue.seed+i,colors,tick);}
     else{const nx=-dy/length,ny=dx/length;line(back,[root[0]-nx*2,root[1]-ny*2],[root[0]+nx*2,root[1]+ny*2],colors[local%120<60?2:1]);}
    }
    if(r.skill==='HEAVY_CLEAVE'&&time<d.release)for(let i=0;i<4;i++){const x=g.frontFoot[0]+random.nextInt(-16,16),y=239-((local/22+i*3)%12);line(back,[x,y],[x+1,y-1],colors[0]);}
   }else if(cue.role==='TRAIL'){
    if(r.skill==='FIRE_SWEEP')over(back,study.renderSweepTrail(r.motion,baseTime,[[...colors[1]],[...colors[3]]],1.3),256,32);
    else if(r.skill==='THUNDER_THRUST'){
     if(time<r.impactAt+r.stop){for(const delta of [44,24]){const old=study.renderActor(r.motion,this.clock(r,Math.max(d.release,time-delta)));for(let y=145;y<224;y++)for(let x=1;x<255;x++){const n=(y*256+x)*4;if(old[n+3]&&(!old[n-4+3]||!old[n+4+3]||!old[n-256*4+3])&&(x+y+delta)%2===0)put(back,x,y+32,colors[0]);}}
      const oldTip=at(study.sample(r.motion,this.clock(r,Math.max(d.release,time-32))).tip);line(back,oldTip,tip,colors[2],1);line(back,oldTip,tip,colors[3]);
     }
     for(let i=0;i<3;i++){const x=g.rearFoot[0]-4-i*8;line(back,[x-8,238-i*3],[x,238-i*3],colors[1]);}
    }else{
     if(baseTime>=254&&baseTime<=445){const t=g.effectiveTime,points=Array.from({length:9},(_,i)=>study.sample(r.motion,Math.max(248,t-32+i*4))),fade=baseTime>405?Math.max(0,(445-baseTime)/40):1;
      for(let i=0;i<8;i++)for(const[f,color]of [[1,colors[1]],[.5,colors[2]],[.12,colors[3]]] as const){const a=points[i],b=points[i+1],inner=(p:typeof a,k:number):SwordPoint=>{const vx=p.tip[0]-p.hand[0],vy=p.tip[1]-p.hand[1],l=Math.hypot(vx,vy)||1,w=(15+tier*2)*f*k*fade;return[p.tip[0]-vx/l*w,p.tip[1]-vy/l*w+32];},aa=at(a.tip),bb=at(b.tip),ai=inner(a,i/8),bi=inner(b,(i+1)/8);triangle(back,aa,bb,bi,color);triangle(back,aa,bi,ai,color);}
     }
    }
   }else if(cue.role==='CONTACT'){
    const span=cue.end-cue.start,u=local/span;
    if(local<24){const size=local<12?8:5;polygon(front,[[contact[0]-size*1.5,contact[1]],[contact[0],contact[1]-size*.5],[contact[0]+size*1.5,contact[1]],[contact[0],contact[1]+size*.5]],colors[3]);}
    if(r.skill==='FIRE_SWEEP'){
     for(let i=0;i<5;i++){const[c,s]=rotation(-110+i*48),radius=(4+u*17),root:SwordPoint=[contact[0]+c/Q*radius,contact[1]+s/Q*radius*.7];this.flame(front,root,Math.max(2,(1-u)*(11+tier*2)),colors,-3);}
    }else if(r.skill==='THUNDER_THRUST'){
     if(local<100)for(let i=0;i<Math.min(4,1+tier);i++){const end:SwordPoint=[contact[0]+22+i*8+(tier-1)*3,contact[1]-14+i*13];this.arc(front,contact,end,cue.seed+i,colors,Math.floor(local/24));if(i===1)this.arc(front,[end[0]-12,end[1]],[end[0]-5,end[1]-12],cue.seed+11,colors,0);}
    }else{
     for(let i=0;i<7;i++){const[c,s]=rotation(-40+i*26),distance=(1-u)*(12+tier*3),end:SwordPoint=[contact[0]+c/Q*distance,contact[1]+s/Q*distance];line(front,contact,end,local<30?colors[3]:colors[2]);}
     const radius=8+local/7,fade=1-u;if(local<140){const y=239;line(front,[contact[0]-radius,y],[contact[0]-radius*.4,y-3*fade],colors[1]);line(front,[contact[0]+radius*.4,y-3*fade],[contact[0]+radius,y],colors[1]);}
    }
   }else{
    const u=local/(cue.end-cue.start),count=Math.min(cue.limit,5+tier*2);
    for(let i=0;i<count;i++){const vx=random.nextInt(-20,30),vy=random.nextInt(-28,-8),origin:SwordPoint=r.skill==='HEAVY_CLEAVE'?[contact[0],239]:contact,x=origin[0]+vx*u*1.5;let y=origin[1]+vy*u+(r.skill==='FIRE_SWEEP'?-12*u:24*u*u);if(y>239)y=239-(y-239)*.3;if(u>.7&&i%2)continue;
     if(r.skill==='THUNDER_THRUST'){if(local>115)continue;line(front,[x-2,y],[x,y],colors[1]);}else line(front,[x-(r.skill==='HEAVY_CLEAVE'?2:0),y],[x,y-1],colors[u<.4?2:0]);
    }
   }
  }
  const out=surface();out.pixels.set(frame.pixels);if(effects){
   if(age>=0&&age<d.flash){const enemy=this.baseline.renderEnemy(r.motion.scene,'IDLE');for(let n=0;n<enemy.length/4;n++)if(enemy[n*4+3]){const x=n%256+frame.enemyOffset[0],y=Math.floor(n/256)+frame.enemyOffset[1];if(x<0||y<0||x>=384||y>=256)continue;const index=(y*384+x)*4;put(out,x,y,[0,1,2].map(c=>Math.round(out.pixels[index+c]*.72+colors[3][c]*.28)).concat(255));}}
   over(out,back.pixels);over(out,frame.actor,256,32);over(out,front.pixels);}
  return{...frame,pixels:out.pixels,baseTime,duration:r.duration,impactAt:r.impactAt,stage:this.stage(r,time),cues:effects?r.cues.filter(c=>time>=c.start&&time<c.end).map(c=>c.id):[]};
 }
}
