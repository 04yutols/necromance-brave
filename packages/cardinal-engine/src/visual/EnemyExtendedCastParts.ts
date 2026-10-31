import {enemyRig,drawEnemyPart,drawEnemyBone,type EnemyPartAsset} from './EnemyPixelParts.js';
import {combatSurface} from './CombatPixels.js';
import {rotate,type SwordPoint as Point} from './SwordMath.js';
export interface ExtendedCastPose {load:number;release:number;follow:number}
const plus=(a:Point,b:Point):Point=>[a[0]+b[0],a[1]+b[1]];
/** Separate cast poses reuse indexed source parts without rewriting accepted normal attack rigs. */
export function renderExtendedEnemyCast(asset:EnemyPartAsset,g:ExtendedCastPose,tone:number){
 const rig=enemyRig(asset),large=asset.endsWith('_LARGE'),p=rig.parts,palette=rig.palette.map((c,i)=>{if(!tone||!rig.tintIndices.includes(i))return c;const[,v,b,a]=c;return tone===1?[Math.round(v*.82),Math.round(v*.76),Math.round(b*.62),a]:[Math.round(v*.78),Math.round(v*.70),Math.round(Math.max(v,b)*.95),a];}),out=combatSurface(256,224),draw=(name:string,at:Point,angle=0,sx=1,sy=1)=>drawEnemyPart(out,p[name],palette,at,angle,sx,sy),bone=(name:string,a:Point,b:Point,length:number,thickness=1)=>drawEnemyBone(out,p[name],palette,a,b,length,thickness),{load,release,follow}=g;
 let emitter:Point,face:Point,feet:Point[],locomotion:'WALK'|'FLOAT'|'ROOTED',shadow:[number,number,number];
 if(asset.startsWith('WRAITH')){
  const body:Point=[147+load*2-release*3,124-load*4-release*2],head=plus(body,[-8-load*3-release*4,-15+follow*2]),hand=plus(body,[-32-load*5-release*16,12-load*22-release*8]),rear=plus(body,[36-load*11-release*15,18-load*17-release*5]),angle=-load*4+release*5;
  draw('WISP',plus(body,[26,40]),-14+load*8-follow*17,.8,.8);bone('SLEEVE',plus(body,[13,-1]),plus(rear,[1,2]),24,.9);draw('CLAW',rear,28-load*19+release*5,.8,.8);draw('ROBE',body,angle,large?1.12:1,large?1.08:1);draw('WISP',plus(body,[-15,55]),-8-load*7+follow*20);
  bone('SLEEVE',plus(body,[-13,-1]),plus(hand,[2,2]),24);draw('CLAW',hand,-load*25+release*9+follow*6);draw('HOOD',head,angle*.6-load*3+follow*3);
  if(large){draw('CROWN',plus(head,[0,-24]),angle*.6);draw('WISP',plus(body,[27,30]),-28+follow*22,1.2,1.1);}
  emitter=plus(hand,rotate([-11,-4],-load*25+release*9+follow*6));face=plus(head,[-13,-12]);feet=[];locomotion='FLOAT';shadow=[145,208,24];
 }else if(asset.startsWith('PLANT')){
  const root:Point=[150,197],bend:Point=[151+load*11-release*9,175-load*2+release*4],head:Point=[139+load*10-release*19,139-load*10+release*5+follow*3],angle=-load*12+release*9+follow*3;
  for(const dx of [-26,21])bone('STEM',root,[root[0]+dx,root[1]-5],21,.72);for(const[x,flip]of [[190,-1],[145,1],[100,1]])draw('ROOT',[x+(flip===1?26:-26),193],0,flip,1);draw('LEAF',[171,189],-19+load*4-follow*7,-.8,.8);
  bone('STEM',root,bend,21,1.15);bone('STEM',bend,plus(head,[9,3]),21,large?1.4:1.2);draw('LEAF',plus(bend,[-3,-1]),14+load*14-release*13+follow*7);draw('COROLLA',plus(head,[7,-7]),angle,large?1.18:1,large?1.15:1);draw('LOWER',plus(head,[-2,2]),angle-7-load*20-release*6);draw('UPPER',head,angle+load*8,large?1.08:1,large?1.08:1);
  if(large){draw('THORN',plus(bend,[17,0]),-34,-1,1);draw('THORN',[169,190],20,-1,.8);}
  emitter=plus(head,rotate([(large?1.08:1)*-39,-3],angle+load*8));face=plus(head,rotate([-18,-10],angle+load*8));feet=[[100,208],[145,208],[190,208]];locomotion='ROOTED';shadow=[145,208,49];
 }else if(asset.startsWith('WYVERN')){
  const hips:Point=[153,177+load*3+release],head:Point=[110+load*6-release*12,129-load*10+release*5+follow*2],headAngle=-load*10+release*6+follow*3,wing=-load*22+release*8+follow*8,neck=plus(hips,[-13,-10]),target=plus(head,[10,4]),dx=target[0]-neck[0],dy=target[1]-neck[1],neckAngle=(Math.atan2(dy,dx)-Math.atan2(-46,-12))*180/Math.PI,neckScale=Math.hypot(dx,dy)/Math.hypot(12,46);
  draw('TAIL',plus(hips,[26,-4]),-20+load*5-release*8+follow*9);draw('WING',plus(hips,[-7,-43]),-27-wing*.7,-.78,large?1.12:1);bone('LEG',plus(hips,[18,5]),[179,195],23);bone('LEG',[179,195],[183,203],23,.55);draw('FOOT',[183,207]);draw('BODY',hips,-load*5+release*7,large?1.1:1,1);draw('NECK',neck,neckAngle,neckScale,neckScale);
  bone('LEG',plus(hips,[-4,8]),[139,195],23);bone('LEG',[139,195],[137,203],23,.55);draw('FOOT',[137,207]);draw('WING',plus(hips,[7,-38]),12+wing,large?1.08:1,large?1.12:1);draw('HEAD',head,headAngle);draw('HORN',plus(head,[0,-20]),-12+headAngle*.5);if(large){draw('SPINE',plus(hips,[8,-58]),-load*5+release*7);draw('HORN',plus(head,[10,-14]),8+headAngle*.5);draw('SPINE',plus(hips,[40,-2]),55,.68,.68);}
  emitter=plus(head,rotate([-36,-4],headAngle));face=plus(head,rotate([-13,-11],headAngle));feet=[[137,208],[183,208]];locomotion='WALK';shadow=[145,208,42];
 }else throw new RangeError('Unsupported extended cast body');
 return{pixels:out.pixels,width:256,height:224,origin:[0,0] as Point,contact:emitter,emitter,face,feet,grips:[] as Point[],gripTargets:[] as Point[],locomotion,shadow};
}
