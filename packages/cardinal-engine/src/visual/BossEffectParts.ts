import {combatSurface,polygon,stroke,pixel,type CombatSurface} from './CombatPixels.js';
import {rotation,Q,type SwordPoint as Point} from './SwordMath.js';
import {CardinalBossPresentation,type BossMotion} from './CardinalBossPresentation.js';
export interface BossEffectTarget {point:Point;damage:number;parried:boolean;evaded:boolean}
export interface BossEffectInput {width:number;height:number;motion:BossMotion;time:number;source:Point;targets:BossEffectTarget[];faces:readonly (readonly[number,number,number,number])[]}
const color={edge:[26,29,38,255],body:[194,190,156,230],bright:[246,231,187,255],accent:[150,66,61,210],guard:[161,214,207,255]};
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
function arc(out:CombatSurface,center:Point,radius:number,width:number,start:number,end:number,rgba:number[]){
 const outer:Point[]=[],inner:Point[]=[];for(let n=0;n<=16;n++){const[c,s]=rotation(start+(end-start)*n/16);outer.push([Math.round(center[0]+c/Q*radius),Math.round(center[1]+s/Q*radius*.42)]);const taper=Math.max(.07,rotation(n*180/16)[1]/Q);inner.push([Math.round(center[0]+c/Q*(radius-width*taper)),Math.round(center[1]+s/Q*(radius-width*taper)*.42)]);}for(let n=1;n<outer.length;n++)polygon(out,[outer[n-1],outer[n],inner[n],inner[n-1]],rgba);
}
/** One dominant crescent and bounded contact accents. Counts and targets are supplied by observed combat. */
export function renderBossEffects(i:BossEffectInput){
 if(!Number.isInteger(i.width)||!Number.isInteger(i.height)||i.width<1||i.width>1024||i.height<1||i.height>2048||!Number.isFinite(i.time)||i.time<0)throw new RangeError('Invalid boss effect surface');
 const back=combatSurface(i.width,i.height),front=combatSurface(i.width,i.height),p=new CardinalBossPresentation().timing(i.motion);let beat=-1,age=Infinity;
 for(let n=0;n<p.impacts.length;n++)if(i.time>=p.impacts[n]-110&&i.time<p.impacts[n]+p.stops[n]+170){beat=n;age=i.time-p.impacts[n];}
 if(beat>=0&&i.targets.length){
  const relevant=i.targets.filter(t=>!t.evaded),group=relevant.length?relevant:i.targets,cx=group.reduce((s,t)=>s+t.point[0],0)/group.length,cy=group.reduce((s,t)=>s+t.point[1],0)/group.length,travel=clamp((age+110)/110),fade=1-clamp((age-p.stops[beat])/170),center:Point=[i.source[0]+(cx-i.source[0])*travel,i.source[1]+(cy-i.source[1])*travel],radius=Math.min(120,46+(group.length-1)*20)*(age<0?.6+travel*.4:1+clamp(age/220)*.12),thickness=(i.motion==='HEAVY'||beat===3?21:i.motion==='FOUR_CUT'?14:8)*fade,start=beat===1?190:155,end=beat===1?355:320;
  if(fade>0){arc(back,center,radius+2,thickness+3,start,end,color.edge);arc(back,center,radius,Math.max(1,thickness),start,end,color.body);arc(back,center,radius,Math.max(1,thickness*.28),start+8,end-9,color.bright);if(age>=0)arc(back,[center[0]+4,center[1]+3],radius*.87,Math.max(1,thickness*.2),start+17,end-21,color.accent);}
  if(age>=0){for(const [index,t]of i.targets.entries()){
   const [x,y]=t.point;if(t.evaded)continue;
   if(t.parried){if(beat!==0)continue;arc(front,[x+7,y],16,2,-95,95,color.guard);stroke(front,[x-4,y-9],[x+7,y+10],color.bright);continue;}
   const held=Math.max(0,age-p.stops[beat]),power=1-clamp(held/145);if(power<=0)continue;const radius=2+Math.floor(held/28);for(let dy=-3;dy<=3;dy++)for(let dx=-2;dx<=2;dx++)if(Math.abs(dx)+Math.abs(dy)<4)pixel(front,x+dx,y+dy,held<35?color.bright:color.body);
   for(let n=0;n<4;n++){const angle=25+n*93+index*17,[c,s]=rotation(angle),a:Point=[x+c/Q*(radius+2),y+s/Q*(radius+2)],b:Point=[x+c/Q*(radius+5+power*5),y+s/Q*(radius+5+power*5)];stroke(front,a,b,n===0?color.bright:color.accent);}
  }}
 }
 for(const layer of [back,front])for(const[x,y,w,h]of i.faces)for(let yy=Math.max(0,Math.floor(y));yy<Math.min(i.height,Math.ceil(y+h));yy++)for(let xx=Math.max(0,Math.floor(x));xx<Math.min(i.width,Math.ceil(x+w));xx++)layer.pixels.fill(0,(yy*i.width+xx)*4,(yy*i.width+xx)*4+4);
 return{back:back.pixels,front:front.pixels,beat};
}
