import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {enemyRig,createEnemyPart as part,drawEnemyPart as stamp,drawEnemyBone as bone,type EnemyPixelPart} from './EnemyPixelParts.js';
import {combatSurface} from './CombatPixels.js';
import {rotate,solveArm,type SwordPoint as Point} from './SwordMath.js';

export const BOSS_ASSETS=['KOBOLD_LORD_SHIELD','KOBOLD_LORD_BLADE'] as const;
export type BossAsset=typeof BOSS_ASSETS[number];
export const isBossAsset=(asset:string):asset is BossAsset=>(BOSS_ASSETS as readonly string[]).includes(asset);
export const BOSS_PARTS_VERSION='executioner-parts-1';
const base=enemyRig('KOBOLD_LARGE');
export const BOSS_PALETTE=structuredClone(base.palette);
BOSS_PALETTE[8]=[28,34,44,255];BOSS_PALETTE[9]=[54,65,76,255];BOSS_PALETTE[10]=[95,110,115,255];BOSS_PALETTE[11]=[50,63,78,255];BOSS_PALETTE[12]=[111,135,145,255];BOSS_PALETTE[13]=[218,226,211,255];BOSS_PALETTE[14]=[129,98,60,255];BOSS_PALETTE[15]=[216,176,106,255];BOSS_PALETTE[18]=[151,61,60,255];
export const BOSS_TINTS=[9,10];
const parts:Record<string,EnemyPixelPart>={...structuredClone(base.parts),
 CUIRASS:part(59,57,[29,45],[[13,6],[30,4],[45,12],[52,28],[47,46],[33,52],[13,46],[7,29]],11,[[12,[[14,10],[28,7],[30,31],[15,40],[10,28]]],[13,[[17,12],[26,9],[26,13],[16,16]]],[8,[[31,8],[43,15],[48,28],[43,44],[31,48]]],[14,[[11,37],[46,39],[45,44],[14,43]]],[15,[[14,38],[42,40],[42,41],[15,40]]],[18,[[25,19],[31,16],[36,22],[31,29],[26,27]]],[7,[[28,20],[31,19],[33,22],[30,25]]]],[[1,[20,23],[23,30]],[12,[37,29],[39,35]],[14,[16,31],[17,35]],[13,[16,20],[17,25]]],[[14,29,15],[43,33,15],[31,40,13]]),
 TASSET:part(56,34,[28,10],[[9,4],[46,4],[50,25],[38,27],[33,21],[26,30],[19,23],[7,27]],8,[[9,[[10,7],[23,7],[20,23],[9,24]]],[10,[[12,9],[17,8],[16,17],[12,19]]],[11,[[28,7],[43,7],[46,23],[35,22]]],[12,[[30,8],[36,8],[37,19],[32,20]]],[14,[[10,4],[45,4],[45,8],[10,8]]],[15,[[13,4],[38,4],[39,5],[13,5]]]],[[1,[24,10],[23,21]],[13,[31,11],[31,15]]]),
 PAULDRON:part(43,31,[21,18],[[4,14],[12,4],[29,5],[38,15],[36,26],[23,28],[8,24]],11,[[12,[[8,14],[15,7],[27,8],[33,15],[31,22],[21,23],[10,20]]],[13,[[15,7],[26,8],[28,10],[14,10]]],[14,[[8,21],[32,23],[32,25],[10,24]]]],[[1,[21,12],[23,18]],[15,[11,22],[15,23]]],[[28,15,15],[12,16,13]]),
 BOOT:part(35,22,[22,19],[[16,3],[27,4],[28,13],[32,16],[30,19],[4,19],[4,15],[13,12]],11,[[12,[[17,5],[24,6],[23,13],[15,14]]],[13,[[18,6],[22,6],[21,9],[18,9]]],[6,[[7,15],[18,14],[23,17],[7,18]]],[14,[[17,10],[25,11],[25,14],[17,13]]]],[[1,[26,17],[29,17]],[7,[8,16],[12,16]]]),
 HELM:part(54,37,[33,30],[[8,22],[14,11],[27,7],[42,12],[47,25],[44,31],[34,32],[28,24],[14,27]],11,[[12,[[13,22],[19,13],[28,10],[32,15],[27,20],[16,25]]],[13,[[20,13],[27,11],[29,12],[22,15]]],[14,[[13,24],[28,21],[43,25],[42,28],[29,24],[14,27]]],[15,[[16,24],[24,22],[28,22],[22,25]]]],[[1,[35,15],[38,22]],[12,[41,20],[42,23]]]),
 SHIELD:part(53,66,[28,29],[[11,6],[35,4],[45,12],[44,43],[30,59],[13,48],[6,29]],11,[[12,[[13,10],[25,8],[25,47],[16,43],[10,29]]],[8,[[29,9],[39,14],[39,40],[29,52],[27,43]]],[14,[[13,6],[35,5],[43,13],[42,42],[30,57],[14,47],[8,29],[10,13],[14,12],[12,29],[17,43],[30,52],[38,39],[39,15],[33,10],[15,11]]],[15,[[13,8],[23,7],[22,10],[13,12],[10,25],[9,24],[10,13]]],[6,[[17,25],[23,20],[32,23],[35,31],[30,40],[22,38],[17,32]]],[7,[[19,25],[24,22],[28,24],[25,29],[20,30]]],[1,[[20,29],[24,28],[24,32],[21,33]]],[1,[[29,28],[32,28],[32,32],[29,31]]],[15,[[25,35],[28,35],[28,38],[25,38]]]],[[1,[37,18],[33,28]],[13,[13,17],[13,23]],[2,[20,36],[21,38]]],[[14,14,13],[38,37,15],[29,49,13]]),
 CLEAVER:part(40,99,[24,84],[[9,5],[23,11],[29,24],[26,60],[31,68],[29,75],[25,77],[27,94],[20,96],[18,91],[20,77],[8,74],[8,69],[13,66],[12,31],[5,21]],11,[[12,[[9,7],[18,12],[22,25],[19,62],[14,65],[14,32],[7,21]]],[13,[[9,8],[12,10],[10,19],[8,19]]],[13,[[7,21],[14,29],[15,61],[13,64],[12,31]]],[14,[[9,71],[29,70],[28,73],[10,73]]],[15,[[13,71],[25,71],[25,72],[13,72]]],[6,[[21,79],[24,79],[24,90],[21,90]]],[15,[[21,92],[25,92],[25,94],[21,94]]]],[[1,[22,24],[23,35]],[12,[22,49],[21,57]],[7,[21,82],[23,82]],[7,[21,87],[23,87]]]),
 NODACHI:part(39,125,[22,108],[[11,5],[17,12],[23,33],[26,61],[23,88],[29,95],[28,99],[24,100],[25,120],[19,122],[17,119],[18,100],[8,98],[8,94],[15,91],[17,65],[16,37],[8,17]],11,[[12,[[11,7],[14,13],[19,35],[21,62],[18,88],[15,91],[17,64],[16,37],[10,18]]],[13,[[11,8],[12,13],[10,17],[9,16]]],[13,[[10,18],[17,36],[18,63],[16,88],[15,90],[16,64],[15,38]]],[14,[[9,95],[28,96],[27,98],[9,97]]],[15,[[13,95],[24,96],[24,97],[13,96]]],[6,[[19,102],[22,102],[23,117],[20,118]]],[18,[[19,105],[22,106],[22,108],[19,107]]],[18,[[20,112],[23,113],[23,115],[20,114]]],[15,[[20,119],[24,119],[24,121],[20,121]]]],[[1,[21,49],[22,56]],[12,[21,71],[20,81]]]),
};
export const BOSS_PARTS_DIGEST=sha256(canonicalJson({version:BOSS_PARTS_VERSION,palette:BOSS_PALETTE,tints:BOSS_TINTS,parts,rig:'shield-bash-discard-and-two-grip-blade-1'}));
export interface BossGeometry {load:number;strike:number;recover:number;dx:number;dy:number;lean:number;head:number;tail:number;angle:number;collapse:number;bash:number}
const plus=(a:Point,b:Point):Point=>[a[0]+b[0],a[1]+b[1]];
export function renderBossParts(asset:BossAsset,g:BossGeometry,tone=0,discard?:number){
 const blade=asset==='KOBOLD_LORD_BLADE',palette=BOSS_PALETTE.map((c,i)=>{if(!tone||!BOSS_TINTS.includes(i))return c;const[,v,b,a]=c;return tone===1?[Math.round(v*.82),Math.round(v*.76),Math.round(b*.62),a]:[Math.round(v*.78),Math.round(v*.7),Math.round(Math.max(v,b)*.95),a];}),out=combatSurface(256,224),draw=(key:string,p:Point,angle=0,sx=1,sy=1)=>stamp(out,parts[key],palette,p,angle,sx,sy),hips:Point=[153+g.dx,176+g.dy],head=plus(hips,[-16-g.load*3-g.strike*8,-44+g.head+g.collapse*29]),mainShoulder=plus(hips,[-2,-29]),offShoulder=plus(hips,[-20,-28]),main=solveArm(mainShoulder,plus(hips,[-5+g.load*8-g.strike*17,-19-g.load*16+g.strike*3+g.collapse*5])),second=solveArm(offShoulder,blade?plus(main.hand,rotate([0,12],g.angle)):plus(hips,[-35-g.load*3+g.strike*9-g.bash*22,-7-g.load*3-g.bash*2]));
 const rear:Point=[178,208],front:Point=[122-g.strike*10,208];if(discard!==undefined&&discard<1){const faded=palette.map(c=>[c[0],c[1],c[2],Math.round(c[3]*(1-Math.max(0,(discard-.55)/.45)))]);stamp(out,parts.SHIELD,faded,[113-discard*22,169+discard*14],-9+discard*86);}
 draw('TAIL',plus(hips,[18,0]),g.tail+g.collapse*25,1.15,1.1);
 bone(out,parts.LIMB,palette,plus(hips,[12,6]),[172,193],18,1.15);bone(out,parts.LIMB,palette,[172,193],[178,201],18,1.1);draw('BOOT',plus(rear,[0,-1]));
 draw(blade?'NODACHI':'CLEAVER',main.hand,g.angle);
 draw('CUIRASS',hips,g.lean);draw('TASSET',plus(hips,[0,7]),g.lean*.35);bone(out,parts.LIMB,palette,plus(hips,[-11,7]),[133+g.dx,193],18,1.15);bone(out,parts.LIMB,palette,[133+g.dx,193],[front[0],201],18,1.1);draw('BOOT',plus(front,[0,-1]));
 draw('HEAD',head,g.lean*.3-g.load*7+g.strike*7+g.collapse*35,1.08,1.08);draw('HELM',plus(head,[0,-18]),g.lean*.3-g.load*5);draw('CREST',plus(head,[-1,-37]),g.lean*.3-g.load*5,1.1,1.1);
 draw('PAULDRON',plus(hips,[15,-30]),g.lean+8,blade?.82:1,blade?.82:1);
 bone(out,parts.LIMB,palette,mainShoulder,main.elbow,18,1.06);bone(out,parts.LIMB,palette,main.elbow,main.hand,18,1.06);draw('HAND',main.hand);
 bone(out,parts.LIMB,palette,offShoulder,second.elbow,18,1.06);bone(out,parts.LIMB,palette,second.elbow,second.hand,18,1.06);
 if(!blade)draw('SHIELD',second.hand,-9+g.load*7-g.strike*12+g.collapse*20);draw('HAND',second.hand,blade?g.angle:0);
 const tip=g.bash>0?plus(second.hand,rotate([-22,0],-9+g.load*7-g.strike*12)):plus(main.hand,rotate(blade?[-11,-103]:[-15,-79],g.angle)),edge=g.bash>0?plus(second.hand,rotate([-12,0],-9+g.load*7-g.strike*12)):plus(main.hand,rotate(blade?[-5,-68]:[-7,-52],g.angle));
 return{pixels:out.pixels,width:256,height:224,origin:[0,0] as Point,contact:tip,edge,grips:blade?[main.hand,second.hand]:[main.hand],offhand:second.hand,gripTargets:blade?[main.hand,plus(main.hand,rotate([0,12],g.angle))]:[main.hand],feet:[front,rear],face:plus(head,[-15,-15]),geometry:g};
}
