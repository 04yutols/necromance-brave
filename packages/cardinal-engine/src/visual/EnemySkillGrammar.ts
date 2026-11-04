import type {EnemyCastRecipe, EnemyCastEffectsInput, EnemyCastTarget} from './CardinalEnemyCastPresentation.js';
import {enemyCastPalette} from './CardinalEnemyCastPresentation.js';
import {combatSurface, polygon, stroke, pixel, type CombatSurface} from './CombatPixels.js';
import {rotation, Q, type SwordPoint as Point} from './SwordMath.js';

export interface EnemySkillGrammar {
 signature:'PRESSURE_STREAM'|'RUNE_LANCE'|'WISP_PROCESSION'|'SEED_BLOOM'|'WING_CRESCENT';
 scope:'SINGLE'|'FRONT'|'ALL';
 cadence:'ONCE'|'CHAIN';
 travelMs:number;
 recoil:readonly [number,number,number];
}
const SIGNATURES={BREATH:'PRESSURE_STREAM',SIGIL:'RUNE_LANCE',WRAITH_RITE:'WISP_PROCESSION',ROOT_BURST:'SEED_BLOOM',WING_BREATH:'WING_CRESCENT'} as const;
/** Display distances and milliseconds only; never derive combat strength from damage. */
export function enemySkillGrammar(r:EnemyCastRecipe):EnemySkillGrammar {
 const recoil={BREATH:[-4,0,220],SIGIL:[-2,2,180],WRAITH_RITE:[-2,-1,270],ROOT_BURST:[-2,-2,190],WING_BREATH:[-5,0,210]} as const;
 return {signature:SIGNATURES[r.kind],scope:r.targetRule==='ALL'?'ALL':r.targetRule==='FRONT'?'FRONT':'SINGLE',cadence:r.hitCount>1?'CHAIN':'ONCE',travelMs:r.kind==='ROOT_BURST'?260:r.kind==='WRAITH_RITE'?240:180,recoil:recoil[r.kind]};
}
type Palette=ReturnType<typeof enemyCastPalette>;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const fade=(c:number[],a:number)=>[c[0],c[1],c[2],Math.round(c[3]*clamp(a))];
const mix=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const floorPoint=(t:EnemyCastTarget):Point=>t.ground??[t.point[0],t.point[1]+28];
function ring(s:CombatSurface,p:Point,r:number,sy:number,color:number[],start=0,end=360){
 for(let a=start;a<end;a+=15){const[c,d]=rotation(a),[e,f]=rotation(Math.min(a+15,end));stroke(s,[p[0]+c/Q*r,p[1]+d/Q*r*sy],[p[0]+e/Q*r,p[1]+f/Q*r*sy],color);}
}
function orb(s:CombatSurface,p:Point,r:number,c:Palette,alpha=1){
 polygon(s,[[p[0]-r,p[1]],[p[0]-r*.3,p[1]-r],[p[0]+r*.7,p[1]-r*.65],[p[0]+r,p[1]+r*.4],[p[0],p[1]+r]],fade(c.edge,alpha));
 polygon(s,[[p[0]-r*.65,p[1]],[p[0],p[1]-r*.65],[p[0]+r*.65,p[1]],[p[0],p[1]+r*.6]],fade(c.body,alpha));
 stroke(s,[p[0]-r*.35,p[1]-1],[p[0],p[1]-r*.4],fade(c.light,alpha));
}
function rune(s:CombatSurface,p:Point,r:number,c:Palette,alpha:number,phase=0){
 ring(s,p,r,.35,fade(c.body,alpha));ring(s,p,r*.72,.35,fade(c.light,alpha));
 for(let n=0;n<4;n++){const[a,b]=rotation(45+n*90+phase),q:Point=[p[0]+a/Q*r,p[1]+b/Q*r*.35];stroke(s,q,[q[0]+a/Q*4,q[1]+b/Q*3],fade(c.light,alpha));}
 for(let n=0;n<3;n++){const[a,b]=rotation(n*120+phase),[d,e]=rotation((n+1)*120+phase);stroke(s,[p[0]+a/Q*r*.57,p[1]+b/Q*r*.2],[p[0]+d/Q*r*.57,p[1]+e/Q*r*.2],fade(c.edge,alpha));}
}
function wisp(s:CombatSurface,p:Point,r:number,c:Palette,alpha:number,drift:number){
 polygon(s,[[p[0]-r,p[1]],[p[0]-r*.25,p[1]-r*.8],[p[0]+r*.65,p[1]-r*.5],[p[0]+r*1.2,p[1]+r*.4],[p[0]+r*2.8,p[1]+drift],[p[0]+r*1.4,p[1]+r*.9],[p[0],p[1]+r*.6]],fade(c.edge,alpha));
 stroke(s,[p[0]-r*.4,p[1]],[p[0]+r*.9,p[1]+r*.15],fade(c.light,alpha),1);pixel(s,p[0]-r*.3,p[1]-1,fade(c.core,alpha));
}
function seed(s:CombatSurface,p:Point,r:number,c:Palette,alpha:number){
 polygon(s,[[p[0]-r,p[1]-2],[p[0]-r*.2,p[1]-r],[p[0]+r,p[1]],[p[0]+r*.1,p[1]+r]],fade(c.edge,alpha));
 polygon(s,[[p[0]-r*.5,p[1]-2],[p[0],p[1]-r*.6],[p[0]+r*.6,p[1]],[p[0],p[1]+r*.5]],fade(c.body,alpha));stroke(s,[p[0]-2,p[1]],[p[0]+1,p[1]-3],fade(c.light,alpha));
}
function elementAccent(s:CombatSurface,p:Point,d:Point,n:Point,c:Palette,element:EnemyCastRecipe['element'],size:number,phase:number,alpha:number){
 if(element==='FIRE'){
  polygon(s,[[p[0]-d[0]*size,p[1]-d[1]*size],[p[0]+n[0]*size*.7,p[1]+n[1]*size*.7],[p[0]+d[0]*size*1.5+n[0]*2,p[1]+d[1]*size*1.5+n[1]*2],[p[0]-n[0]*size*.45,p[1]-n[1]*size*.45]],fade(c.body,alpha));
  stroke(s,p,[p[0]+d[0]*size,p[1]+d[1]*size],fade(c.light,alpha));
 }else if(element==='ICE'){
  polygon(s,[[p[0]-n[0]*size,p[1]-n[1]*size],[p[0]+d[0]*size*.6,p[1]+d[1]*size*.6],[p[0]+n[0]*size,p[1]+n[1]*size],[p[0]-d[0]*size*.45,p[1]-d[1]*size*.45]],fade(c.light,alpha));stroke(s,[p[0]-n[0]*size*.75,p[1]-n[1]*size*.75],p,fade(c.core,alpha));
 }else if(element==='BOLT'){
  const q:Point=[p[0]+n[0]*size,p[1]+n[1]*size];stroke(s,[p[0]-d[0]*size,p[1]-d[1]*size],q,fade(c.light,alpha));stroke(s,q,[p[0]+d[0]*size,p[1]+d[1]*size],fade(c.core,alpha));
 }else {ring(s,p,size,.65,fade(c.body,alpha),phase,phase+250);stroke(s,p,[p[0]+d[0]*size,p[1]+d[1]*size],fade(c.light,alpha*.7));}
}
/** One lead silhouette per species. Contact and recoil are gated by the actual hit ledger. */
export function renderSkillGrammar(r:EnemyCastRecipe,g:EnemySkillGrammar,time:number,impacts:number[],stops:number[],grand:boolean,i:EnemyCastEffectsInput){
 if(!Number.isInteger(i.width)||!Number.isInteger(i.height)||i.width<1||i.width>1024||i.height<1||i.height>2048||i.targets.length>4||[...i.source,...i.targets.flatMap(t=>[...t.point,...(t.ground??[]),...t.hits]),...i.protectedRects.flat()].some(n=>!Number.isFinite(n))||i.targets.some(t=>t.hits.length>r.hitCount||t.hits.some(h=>h<0)||t.parried&&t.evaded))throw new RangeError('Invalid enemy skill surface');
 const back=combatSurface(i.width,i.height),front=combatSurface(i.width,i.height),c=enemyCastPalette(r.element),first=impacts[0],source=i.source,load=clamp(time/(first-240)),size=grand?1:.72;
 // The source gathers its own kind of power even when no victim is known yet.
 if(time>0&&time<first){const a=.3+load*.65,radius=(7+load*9)*size;
  if(g.signature==='RUNE_LANCE')rune(back,source,radius*1.4,c,a,Math.floor(time/100)*5);
  else if(g.signature==='WISP_PROCESSION'){for(let n=0;n<3;n++){const[x,y]=rotation(n*120+Math.floor(time/50)*7);wisp(back,[source[0]+x/Q*radius,source[1]+y/Q*radius*.7],3*size,c,a,y/Q*3);}}
  else if(g.signature==='SEED_BLOOM'){for(let n=0;n<3;n++){const[x,y]=rotation(n*120-35);seed(back,[source[0]+x/Q*radius*.65,source[1]+y/Q*radius*.65],4*size,c,a);}}
  else{orb(back,source,(3+load*4)*size,c,a);for(const side of [-1,1])ring(back,source,radius,.8,fade(c.light,a*.7),side===1?120:-60,side===1?235:55);}
 }
 // Scope marks are non-damaging and only use recorded action targets, never inferred threat.
 if(time<first&&i.targets.length){const alpha=clamp((time-(first-600))/350)*.65;
  for(const t of i.targets){const ground=floorPoint(t),rad=g.scope==='SINGLE'?13:18;
   ring(back,ground,rad,.28,fade(c.light,alpha),15,155);ring(back,ground,rad,.28,fade(c.light,alpha),195,335);
   if(g.cadence==='CHAIN')for(let n=0;n<Math.min(4,impacts.length);n++)stroke(back,[ground[0]-6+n*4,ground[1]+7],[ground[0]-6+n*4,ground[1]+9],fade(c.light,alpha));
  }
 }
 let beat=-1;for(let n=0;n<impacts.length;n++)if(time>=impacts[n])beat=n;
 // Each recorded beat gets its own travelling part; a chain is never one frozen beam.
 for(let n=0;n<impacts.length;n++){
  const hit=impacts[n],age=time-hit,previous=impacts[n-1],travelMs=n?Math.min(g.travelMs,Math.max(60,hit-previous-stops[n-1])):g.travelMs;
  if(age< -travelMs||age>stops[n]+220)continue;
  const travel=clamp((age+travelMs)/travelMs),hold=Math.max(0,age-stops[n]),alpha=1-clamp(hold/210),chainScale=g.cadence==='CHAIN'?(n===impacts.length-1?1:.8):1,size=(grand?1:.72)*chainScale;
  if(!i.targets.length)continue;
  const center:Point=[i.targets.reduce((s,t)=>s+t.point[0],0)/i.targets.length,i.targets.reduce((s,t)=>s+t.point[1],0)/i.targets.length],dx=center[0]-source[0],dy=center[1]-source[1],length=Math.max(1,Math.hypot(dx,dy)),direction:Point=[dx/length,dy/length],normal:Point=[-direction[1],direction[0]];
  if(g.signature==='PRESSURE_STREAM'){
   const reach=Math.max(0,...i.targets.map(t=>Math.abs((t.point[0]-center[0])*normal[0]+(t.point[1]-center[1])*normal[1]))),far=mix(source,center,travel),spread=(g.scope==='SINGLE'?8:Math.min(70,Math.max(23,reach+9)))*chainScale*alpha;
   polygon(back,[[source[0]+normal[0]*3,source[1]+normal[1]*3],[far[0]+normal[0]*spread,far[1]+normal[1]*spread],[far[0]-normal[0]*spread,far[1]-normal[1]*spread],[source[0]-normal[0]*3,source[1]-normal[1]*3]],fade(c.edge,alpha*.22));
   const edges:Point[][]=[[],[]];for(let j=0;j<=9;j++){const t=j/9,p=mix(source,far,t),wave=rotation(Math.floor(time/45)*19+j*61)[1]/Q,half=(2+spread*t*.54)*(j===9?.12:j%3===1?.55:1);for(const[k,side]of[-1,1].entries())edges[k].push([p[0]+normal[0]*(side*half+wave*spread*t*.21),p[1]+normal[1]*(side*half+wave*spread*t*.21)]);}for(let j=0;j<9;j++)polygon(back,[edges[0][j],edges[0][j+1],edges[1][j+1],edges[1][j]],fade(c.body,alpha));
   for(let j=0;j<5;j++){const t=(j+.7)/6,p=mix(source,far,t),wave=rotation(Math.floor(time/35)*31+j*77)[1]/Q;elementAccent(back,[p[0]+normal[0]*wave*spread*t*.45,p[1]+normal[1]*wave*spread*t*.45],direction,normal,c,r.element,(2+t*5)*(j%2?.7:1)*size,j*29,alpha);}
   for(const t of i.targets){const branch=mix(source,far,.62),end=mix(source,t.point,travel);stroke(back,branch,end,fade(c.body,alpha*.65));}stroke(back,source,far,fade(c.light,alpha*.8));
  }else if(g.signature==='RUNE_LANCE'){
   rune(back,source,(grand?20:13)*alpha,c,alpha,n*17);
   for(const t of i.targets){const ground=floorPoint(t);rune(back,ground,(grand?21:14)*size,c,alpha*.9,n*17);
    if(age<0){const p=mix(source,t.point,travel);orb(back,p,4*size,c,alpha);stroke(back,p,mix(source,t.point,Math.max(0,travel-.12)),fade(c.light,alpha));}
    else if(!t.parried&&!t.evaded&&t.hits[n]!==undefined){const p:Point=[ground[0]+19,ground[1]],h=(grand?112:86)*alpha*chainScale;polygon(back,[[p[0]-9*size,p[1]],[p[0]-5*size,p[1]-h*.7],[p[0]+4,p[1]-h],[p[0]+10*size,p[1]]],fade(c.edge,alpha));polygon(back,[[p[0]-4,p[1]],[p[0]+4,p[1]-h],[p[0]+5,p[1]]],fade(c.body,alpha));stroke(back,[p[0]+1,p[1]-4],[p[0]+4,p[1]-h+5],fade(c.light,alpha));elementAccent(back,[p[0]+12,p[1]-36],[0,-1],[1,0],c,r.element,10*size,n*13,alpha);}
   }
  }else if(g.signature==='WISP_PROCESSION'){
   if(age<80)for(const [index,t]of i.targets.entries())for(let j=0;j<(grand?3:2);j++){const progress=clamp((age+travelMs-j*48)/travelMs),p=mix(source,t.point,progress),[x,y]=rotation(progress*220+j*100+index*30+n*40),radius=(1-progress)*18;wisp(back,[p[0]+x/Q*radius,p[1]+y/Q*radius*.6],(j===0?7:4.5)*size,c,alpha,j%2?3:-3);}
   if(age>=0)for(const t of i.targets)if(!t.parried&&!t.evaded&&t.hits[n]!==undefined){const p=t.point;for(let j=0;j<3;j++){const angle=j*120+hold*.2,[x,y]=rotation(angle);wisp(back,[p[0]+x/Q*(26+hold*.04)*chainScale,p[1]+y/Q*(29+hold*.02)*chainScale],(j?5:8)*size,c,alpha,y/Q*5);}ring(back,floorPoint(t),20*size,.32,fade(c.body,alpha));}
  }else if(g.signature==='SEED_BLOOM'){
   for(const[index,t]of i.targets.entries()){const p=mix(source,t.point,travel);p[1]-=rotation(travel*180)[1]/Q*(24+index*5);
    if(age<0){seed(back,p,(grand?6:4)*size,c,alpha);seed(back,[p[0]+7,p[1]+5],2.5*size,c,alpha*.7);}
    else if(!t.parried&&!t.evaded&&t.hits[n]!==undefined){const at=t.point,open=clamp((Math.max(0,age)+50)/140),base=floorPoint(t);
     for(const side of [-1,1]){const stalk:Point=[base[0]+side*24,base[1]],bud:Point=[stalk[0]+side*5,stalk[1]-(grand?40:29)*open*chainScale];stroke(back,stalk,bud,fade(c.edge,alpha),2);stroke(back,stalk,bud,fade(c.body,alpha));for(let j=0;j<3;j++){const[a,b]=rotation(-160+j*65),tip:Point=[bud[0]+a/Q*14*open,bud[1]+b/Q*19*open];polygon(back,[[bud[0]-2,bud[1]+5],[tip[0]-3,tip[1]+3],tip,[tip[0]+3,tip[1]+4],[bud[0]+2,bud[1]+5]],fade(c.body,alpha));stroke(back,bud,tip,fade(j===1?c.light:c.edge,alpha));}seed(back,bud,4*size,c,alpha);}
     seed(back,[at[0],at[1]+16],5*size,c,alpha);
    }
   }
  }else{
   // The wyvern releases a moving, wing-shaped front rather than another straight hose.
   const reach=Math.max(0,...i.targets.map(t=>Math.abs((t.point[0]-center[0])*normal[0]+(t.point[1]-center[1])*normal[1]))),head=mix(source,center,travel),radius=(g.scope==='SINGLE'?15:Math.min(72,Math.max(29,reach+12)))*chainScale*alpha;
   for(let j=-3;j<3;j++){const a=j/3,b=(j+1)/3,p:Point=[head[0]+normal[0]*radius*a-direction[0]*radius*a*a*.5,head[1]+normal[1]*radius*a-direction[1]*radius*a*a*.5],q:Point=[head[0]+normal[0]*radius*b-direction[0]*radius*b*b*.5,head[1]+normal[1]*radius*b-direction[1]*radius*b*b*.5];stroke(back,p,q,fade(c.edge,alpha),3);stroke(back,p,q,fade(c.body,alpha),2);stroke(back,p,q,fade(c.light,alpha));if(j%2===0)elementAccent(back,p,direction,normal,c,r.element,4*size,j*37,alpha);}
   const echo:Point=[head[0]-direction[0]*22,head[1]-direction[1]*22];for(let j=-2;j<2;j++){const a=j/2,b=(j+1)/2;stroke(back,[echo[0]+normal[0]*radius*a*.75-direction[0]*radius*a*a*.4,echo[1]+normal[1]*radius*a*.75-direction[1]*radius*a*a*.4],[echo[0]+normal[0]*radius*b*.75-direction[0]*radius*b*b*.4,echo[1]+normal[1]*radius*b*.75-direction[1]*radius*b*b*.4],fade(c.body,alpha*.6));}const tail=mix(source,head,Math.max(0,1-.25*alpha));stroke(back,tail,head,fade(c.body,alpha*.65),1);
  }
 }
 if(beat>=0){const held=Math.max(0,time-impacts[beat]-stops[beat]),alpha=1-clamp(held/160);
  if(alpha>0)for(const t of i.targets){const p=t.point;if(t.evaded)continue;if(t.parried){if(beat===0){ring(front,[p[0]+6,p[1]],12,.85,[164,220,204,Math.round(255*alpha)],-80,85);stroke(front,[p[0]+3,p[1]-7],[p[0]+7,p[1]+7],fade(c.core,alpha));}continue;}if(t.hits[beat]===undefined)continue;
   // Two short front accents keep the body silhouette open; the main mass stays behind actors.
   const radius=(grand?13:9)+held*.04;
   for(const side of [-1,1]){const a:Point=[p[0]+side*radius,p[1]+10];stroke(front,a,[a[0]+side*6*alpha,a[1]-4*alpha],fade(c.light,alpha));}
   pixel(front,p[0],p[1],fade(c.core,alpha));
  }
 }
 for(const s of [back,front])for(const[x,y,w,h]of i.protectedRects)for(let yy=Math.max(0,Math.floor(y));yy<Math.min(i.height,Math.ceil(y+h));yy++)for(let xx=Math.max(0,Math.floor(x));xx<Math.min(i.width,Math.ceil(x+w));xx++)s.pixels.fill(0,(yy*i.width+xx)*4,(yy*i.width+xx)*4+4);
 return{back:back.pixels,front:front.pixels,beat};
}

export function skillImpactOffset(g:EnemySkillGrammar,impacts:number[],stops:number[],time:number,target:Pick<EnemyCastTarget,'hits'|'parried'|'evaded'>):Point{
 if(target.parried||target.evaded)return[0,0];let x=0,y=0;
 for(let n=0;n<impacts.length;n++){if(target.hits[n]===undefined||target.hits[n]<=0)continue;const age=time-impacts[n]-stops[n];if(age<0||age>g.recoil[2])continue;const pulse=rotation(age/g.recoil[2]*180)[1]/Q;x+=g.recoil[0]*pulse;y+=g.recoil[1]*pulse;}
 return[Math.max(-6,Math.min(6,x)),Math.max(-3,Math.min(3,y))];
}
