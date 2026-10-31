import type {BehaviorNode,MonsterDef} from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {CardinalEnemyPresentation,type EnemyPresentationRecipe} from './CardinalEnemyPresentation.js';
import {renderEnemyParts,type EnemyGeometry} from './EnemyPixelParts.js';
import {combatSurface,polygon,stroke,pixel,type CombatSurface} from './CombatPixels.js';
import {rotation,Q,track,type SwordPoint as Point} from './SwordMath.js';
export type EnemyCastKind='BREATH'|'SIGIL';
export type EnemyCastElement='FIRE'|'ICE'|'BOLT'|'DARK';
export interface EnemyCastRecipe {version:'enemy-cast-1';libraryDigest:string;body:EnemyPresentationRecipe;kind:EnemyCastKind;element:EnemyCastElement;nodeId:string;name:string;targetRule:BehaviorNode['targetRule'];hitCount:number;duration:number;impacts:number[];stops:number[]}
export interface EnemyCastTarget {id:string;point:Point;hits:number[];parried:boolean;evaded:boolean}
export interface EnemyCastEffectsInput {width:number;height:number;source:Point;targets:EnemyCastTarget[];protectedRects:readonly (readonly[number,number,number,number])[]}
const VERSION='enemy-cast-1',POLICY={BREATH:{first:720,spacing:220,stop:64,tail:620},SIGIL:{first:800,spacing:240,stop:72,tail:620}},PALETTES={FIRE:{edge:[62,30,35,230],body:[204,73,44,235],light:[244,155,65,255],core:[255,220,148,255]},ICE:{edge:[35,59,80,230],body:[74,132,167,235],light:[148,211,222,255],core:[225,243,224,255]},BOLT:{edge:[43,41,75,230],body:[105,91,166,235],light:[192,177,237,255],core:[250,234,181,255]},DARK:{edge:[25,25,37,240],body:[75,49,91,235],light:[157,89,137,255],core:[229,172,189,255]}};
const DIGEST=sha256(canonicalJson({version:VERSION,policy:POLICY,palettes:PALETTES,parts:'tapered-stream-tongue-crystal-branch-sigil-orb-pillar-2',motion:'fixed-floor-open-jaw-raised-hand-2'}));
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
function disc(s:CombatSurface,p:Point,r:number,color:number[]){for(let y=-Math.ceil(r);y<=r;y++)for(let x=-Math.ceil(r);x<=r;x++)if(x*x+y*y<=r*r)pixel(s,p[0]+x,p[1]+y,color);}
function ring(s:CombatSurface,p:Point,r:number,sy:number,c:number[],phase=0){for(let n=0;n<24;n++){const a=rotation(n*15+phase),b=rotation((n+1)*15+phase);stroke(s,[p[0]+a[0]/Q*r,p[1]+a[1]/Q*r*sy],[p[0]+b[0]/Q*r,p[1]+b[1]/Q*r*sy],c);}}
function crystal(s:CombatSurface,p:Point,r:number,c:typeof PALETTES.ICE){polygon(s,[[p[0],p[1]-r*2],[p[0]+r*.7,p[1]-r*.3],[p[0]+r*.35,p[1]+r*.6],[p[0]-r*.65,p[1]+r*.5],[p[0]-r*.8,p[1]-r*.5]],c.edge);polygon(s,[[p[0],p[1]-r*1.8],[p[0]+r*.5,p[1]-r*.25],[p[0]+r*.2,p[1]+r*.4],[p[0],p[1]+r*.25]],c.light);stroke(s,[p[0],p[1]-r*1.5],[p[0]-r*.4,p[1]+r*.2],c.core);}
/** Visual recipes observe existing enemy actions. They never choose targets or calculate damage. */
export class CardinalEnemyCastPresentation {
 public static readonly version=VERSION;
 public static supports(d:Pick<MonsterDef,'skeleton'|'encounterKind'>){return !d.encounterKind&&['SKEL_DRAKE','SKEL_DEMON'].includes(d.skeleton);}
 public static kind(d:Pick<MonsterDef,'skeleton'|'encounterKind'>,node:BehaviorNode):EnemyCastKind|undefined{return this.supports(d)&&node.isTelegraphedSkill&&Number.isInteger(node.execution?.hitCount??1)&&(node.execution?.hitCount??1)>=1&&(node.execution?.hitCount??1)<=16?(d.skeleton==='SKEL_DRAKE'?'BREATH':'SIGIL'):undefined;}
 public recipe(input:{seed:number;definition:Pick<MonsterDef,'id'|'skeleton'|'rank'|'element'|'encounterKind'>;node:BehaviorNode}):EnemyCastRecipe{
  const {definition:d,node}=input,kind=CardinalEnemyCastPresentation.kind(d,node);if(!kind||!node.id||!node.name||node.id.length>512||node.name.length>256||!['FIRE','ICE','BOLT','DARK'].includes(d.element)||!['HATE','SNIPE_DELAY','ALL','FRONT'].includes(node.targetRule))throw new RangeError('Unsupported enemy cast');
  const hitCount=node.execution?.hitCount??1,p=POLICY[kind],impacts=Array.from({length:hitCount},(_,n)=>p.first+n*p.spacing);
  return{version:VERSION,libraryDigest:DIGEST,body:new CardinalEnemyPresentation().recipe({seed:input.seed,enemyId:d.id,skeleton:d.skeleton,rank:d.rank}),kind,element:d.element,nodeId:node.id,name:node.name,targetRule:node.targetRule,hitCount,duration:impacts.at(-1)!+p.tail,impacts,stops:impacts.map(()=>p.stop)};
 }
 private validate(r:EnemyCastRecipe){const node={id:r.nodeId,name:r.name,targetRule:r.targetRule,isTelegraphedSkill:true,execution:{hitCount:r.hitCount}} as BehaviorNode;if(canonicalJson(r)!==canonicalJson(this.recipe({seed:r.body.seed,definition:{id:r.body.enemyId,skeleton:r.body.skeleton,rank:r.body.rank,element:r.element},node})))throw new Error('Enemy cast recipe does not match');}
 public beat(r:EnemyCastRecipe,time:number){this.validate(r);if(!Number.isSafeInteger(time)||time<0)throw new RangeError('Invalid cast time');return r.impacts.reduce((n,t,index)=>time>=t?index:n,-1);}
 public renderFrame(r:EnemyCastRecipe,time:number,charge=false,prepared=false){
  this.beat(r,time);const first=r.impacts[0],last=r.impacts.at(-1)!,load=charge?1:prepared?track(time,[[0,1],[last+120,1],[r.duration,0]]):track(time,[[0,0],[first-260,1],[last+120,1],[r.duration,0]]),release=charge?0:track(time,[[0,0],[first-180,0],[first,1],[last+120,1],[r.duration,0]]),g:EnemyGeometry={load:load*.55,strike:0,recover:0,dx:load*2,dy:load*3,lean:-load*5+release*5,head:-load*2,wing:-load*10+release*9,collapse:0,jaw:r.kind==='BREATH'?load:0,cast:r.kind==='SIGIL'?load:0};
  const frame=renderEnemyParts(r.body.asset,g,r.body.tone);return{...frame,stage:charge?'CHARGE':time<first?'WINDUP':time<=last+r.stops.at(-1)!?'RELEASE':time<r.duration?'RECOVER':'IDLE',beat:this.beat(r,time),opacity:1};
 }
 public renderEffects(r:EnemyCastRecipe,time:number,i:EnemyCastEffectsInput){
  const beat=this.beat(r,time);if(!Number.isInteger(i.width)||!Number.isInteger(i.height)||i.width<1||i.width>1024||i.height<1||i.height>2048||i.targets.length>4||[...i.source,...i.targets.flatMap(t=>[...t.point,...t.hits])].some(n=>!Number.isFinite(n))||i.targets.some(t=>t.hits.length>r.hitCount||t.hits.some(h=>h<0)||t.parried&&t.evaded))throw new RangeError('Invalid enemy cast surface');
  const back=combatSurface(i.width,i.height),front=combatSurface(i.width,i.height),c=PALETTES[r.element],first=r.impacts[0],last=r.impacts.at(-1)!,end=last+260,load=clamp(time/(first-180)),fade=1-clamp((time-last-80)/180),source=i.source;
  if(time<first&&load>0){ring(back,source,5+load*10,r.kind==='SIGIL'?.55:1,c.light,Math.floor(time/40)*7);if(r.kind==='SIGIL'){ring(back,source,9+load*11,.55,c.edge);for(let n=0;n<3;n++){const[a,b]=rotation(n*120+Math.floor(time/80)*5);disc(back,[source[0]+a/Q*16,source[1]+b/Q*9],1,c.core);}}else disc(back,source,2+load*3,c.body);}
  if(time>=first-180&&time<end&&i.targets.length){
   const travel=clamp((time-first+180)/180),cx=i.targets.reduce((n,t)=>n+t.point[0],0)/i.targets.length,cy=i.targets.reduce((n,t)=>n+t.point[1],0)/i.targets.length;
   if(r.kind==='BREATH'){
    const to:Point=[source[0]+(cx-source[0])*travel,source[1]+(cy-source[1])*travel],vx=to[0]-source[0],vy=to[1]-source[1],length=Math.max(1,Math.hypot(vx,vy)),normal:Point=[-vy/length,vx/length],width=(6+Math.min(3,i.targets.length)*3)*fade;
    polygon(back,[[source[0]+normal[0]*2,source[1]+normal[1]*2],[to[0]+normal[0]*width,to[1]+normal[1]*width],[to[0]-normal[0]*width,to[1]-normal[1]*width],[source[0]-normal[0]*2,source[1]-normal[1]*2]],c.edge);
    stroke(back,source,to,c.body,Math.max(1,Math.floor(width*.35)));stroke(back,source,to,c.light,1);
    if(i.targets.length>1){const split:Point=[source[0]+vx*.6,source[1]+vy*.6];for(const target of i.targets){const end:Point=[source[0]+(target.point[0]-source[0])*travel,source[1]+(target.point[1]-source[1])*travel];stroke(back,split,end,c.body,2);stroke(back,split,end,c.light);}}
    for(let n=0;n<7;n++){const t=(n+1)/8,p:Point=[source[0]+vx*t,source[1]+vy*t],wave=rotation(Math.floor(time/36)*37+n*79)[1]/Q;
     if(r.element==='FIRE'){const spread=(3+t*6)*fade;polygon(back,[[p[0]-vx/length*8,p[1]-vy/length*8],[p[0]+normal[0]*spread,p[1]+normal[1]*spread],[p[0]+vx/length*10+normal[0]*wave*3,p[1]+vy/length*10+normal[1]*wave*3],[p[0]-normal[0]*spread,p[1]-normal[1]*spread]],c.body);stroke(back,[p[0]-vx/length*4,p[1]-vy/length*4],[p[0]+vx/length*5+normal[0]*wave*2,p[1]+vy/length*5+normal[1]*wave*2],n===3?c.core:c.light,1);}
     else if(r.element==='ICE')crystal(back,[p[0]+normal[0]*wave*6,p[1]+normal[1]*wave*6],(3+n%2)*fade,c);
     else if(r.element==='BOLT'){const q:Point=[p[0]+normal[0]*wave*(8+n),p[1]+normal[1]*wave*(8+n)];stroke(back,p,q,c.light,1);stroke(back,q,[q[0]+vx/length*8,q[1]+vy/length*8],c.core);}
     else {disc(back,[p[0]+normal[0]*wave*4,p[1]+normal[1]*wave*4],(4+n%3)*fade,c.body);ring(back,p,(3+n%3)*fade,.6,c.light,n*19);}
    }
   }else{const p:Point=[source[0]+(cx-source[0])*travel,source[1]+(cy-source[1])*travel];if(time<first){disc(back,p,7,c.edge);disc(back,p,5,c.body);disc(back,[p[0]-1,p[1]-1],2,c.core);stroke(back,[p[0]+8,p[1]], [p[0]+17,p[1]+3],c.light);}ring(back,source,11*fade,.6,c.light);}
   if(beat>=0)for(const t of i.targets){const age=time-r.impacts[beat],held=Math.max(0,age-r.stops[beat]),power=1-clamp(held/160),p=t.point;if(t.evaded)continue;if(t.parried){if(beat===0&&power>0){ring(front,[p[0]+6,p[1]],13,.9,[164,220,204,255]);stroke(front,[p[0]-4,p[1]-8],[p[0]+6,p[1]+8],c.core);}continue;}if(t.hits[beat]===undefined||power<=0)continue;
    if(r.kind==='SIGIL'){ring(back,[p[0],p[1]+27],(24+held*.025)*power,.32,c.light);if(r.element==='ICE'){crystal(back,[p[0],p[1]+14],13*power,c);for(const side of [-1,1])crystal(back,[p[0]+side*27,p[1]+13],10*power,c);}else if(r.element==='BOLT'){const a:Point=[p[0]+27,p[1]-58],b:Point=[p[0]+15,p[1]-22];stroke(back,a,b,c.edge,2);stroke(back,a,b,c.light,1);stroke(back,b,p,c.core,1);stroke(back,b,[p[0]+13,p[1]-7],c.light);}
    else if(r.element==='FIRE'){polygon(back,[[p[0]-12*power,p[1]+22],[p[0]-9*power,p[1]-11*power],[p[0]-2,p[1]-5],[p[0]+3,p[1]-30*power],[p[0]+11*power,p[1]+1],[p[0]+12*power,p[1]+22]],c.body);polygon(back,[[p[0]-5,p[1]+20],[p[0],p[1]-14*power],[p[0]+6,p[1]+18]],c.light);for(const side of [-1,1]){const x=p[0]+side*25;polygon(back,[[x-6*power,p[1]+22],[x-5*power,p[1]-5],[x+2,p[1]-34*power],[x+7*power,p[1]+10],[x+5,p[1]+22]],c.body);stroke(back,[x,p[1]+17],[x+1,p[1]-15*power],c.light,1);}}
    else{for(let n=0;n<3;n++){const x=p[0]+(n-1)*25;polygon(back,[[x-4*power,p[1]+24],[x,p[1]-(n===1?35:43)*power],[x+4*power,p[1]+24]],c.body);stroke(back,[x,p[1]+18],[x,p[1]-(n===1?33:40)*power],c.light);}}}
    if(r.kind==='SIGIL'){ring(front,[p[0],p[1]+26],19*power,.25,c.body);stroke(front,[p[0]-12,p[1]+14],[p[0]-7,p[1]+18],c.light);stroke(front,[p[0]+9,p[1]+12],[p[0]+14,p[1]+16],c.light);}
    disc(front,p,2,c.core);for(let n=0;n<3;n++){const [x,y]=rotation(35+n*117),distance=4+held*.05;stroke(front,[p[0]+x/Q*distance,p[1]+y/Q*distance],[p[0]+x/Q*(distance+5*power),p[1]+y/Q*(distance+5*power)],n?c.light:c.core);}
   }
  }
  for(const s of [back,front])for(const[x,y,w,h]of i.protectedRects)for(let yy=Math.max(0,Math.floor(y));yy<Math.min(i.height,Math.ceil(y+h));yy++)for(let xx=Math.max(0,Math.floor(x));xx<Math.min(i.width,Math.ceil(x+w));xx++)s.pixels.fill(0,(yy*i.width+xx)*4,(yy*i.width+xx)*4+4);
  return{back:back.pixels,front:front.pixels,beat};
 }
 public generationBrief(){return{version:VERSION,libraryDigest:DIGEST,parts:['gathering ring','tapered stream','flame tongue','ice crystal','lightning branch','dark orb','ground sigil','eruption','contact spark','parry ring'],motion:'Plant all feet. Drakes hold the jaw open and drive the neck into the stream. Demons raise the supporting hand while keeping the blade gripped. Recover after the final observed hit.',contract:'Choose BREATH for telegraphed drake skills and SIGIL for telegraphed demon skills. Use the existing creature element as visual palette; do not add elemental damage rules or ailments. Preserve the real node name, target rule and hit count. Only observed victims receive contact effects, only recorded hits reduce displayed HP, and parry/evasion never gain damaging bursts. Mask faces and fixed HUD rectangles. Never mutate CTB, RNG, saves or rewards.'};}
}
