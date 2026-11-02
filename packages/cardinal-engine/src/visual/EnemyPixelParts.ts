import {APEX_ENEMY_ASSETS,createApexRigs,drawApex,isApexAsset} from './EnemyApexParts.js';
import {COMBATANT_ENEMY_ASSETS,createCombatantRigs,drawCombatant,isCombatantAsset} from './EnemyCombatantParts.js';
import {canonicalJson,sha256} from '../floors/CanonicalDigest.js';
import {rotation,Q,rotate,solveArm,type SwordPoint as Point} from './SwordMath.js';
import {combatSurface,pixel,type CombatSurface} from './CombatPixels.js';

export const ENEMY_PARTS_VERSION='enemy-parts-1';
export const NEW_ENEMY_ASSETS=['KOBOLD','INSECT','WYVERN','KOBOLD_LARGE','INSECT_LARGE','WYVERN_LARGE','SKELETON','WRAITH','PLANT','SKELETON_LARGE','WRAITH_LARGE','PLANT_LARGE',...COMBATANT_ENEMY_ASSETS,...APEX_ENEMY_ASSETS] as const;
export type EnemyPartAsset=typeof NEW_ENEMY_ASSETS[number];
type Patch=[number,Point[]];
interface Part {width:number;height:number;pivot:Point;pixels:number[]}
interface Rig {palette:number[][];tintIndices:number[];parts:Record<string,Part>}
export interface EnemyGeometry {load:number;strike:number;recover:number;dx:number;dy:number;lean:number;head:number;wing:number;collapse:number;feint?:number;jaw?:number;cast?:number;castHurt?:number;castCancel?:number;castDrag?:number;skillLoad?:number;skillRelease?:number;skillFollow?:number}
const inside=(x:number,y:number,points:Point[])=>{let hit=false;for(let a=0,b=points.length-1;a<points.length;b=a++){const p=points[a],q=points[b];if((p[1]>y)!==(q[1]>y)&&x<(q[0]-p[0])*(y-p[1])/(q[1]-p[1])+p[0])hit=!hit;}return hit;};
function part(width:number,height:number,pivot:Point,outer:Point[],base:number,patches:Patch[]=[],lines:[number,Point,Point][]=[],dots:[number,number,number][]=[]):Part{
 const pixels=Array<number>(width*height).fill(0),mask=new Set<number>();
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++)if(inside(x+.5,y+.5,outer))mask.add(y*width+x);
 for(const n of mask)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const x=n%width+dx,y=Math.floor(n/width)+dy;if(x>=0&&y>=0&&x<width&&y<height)pixels[y*width+x]=1;}
 for(const n of mask)pixels[n]=base;
 for(const [color,points]of patches)for(const n of mask)if(inside(n%width+.5,Math.floor(n/width)+.5,points))pixels[n]=color;
 const dot=(x:number,y:number,c:number)=>{if(mask.has(y*width+x))pixels[y*width+x]=c;};
 for(const[c,a,b]of lines){let x=a[0],y=a[1];const dx=Math.abs(b[0]-x),dy=-Math.abs(b[1]-y),sx=x<b[0]?1:-1,sy=y<b[1]?1:-1;let error=dx+dy;for(;;){dot(x,y,c);if(x===b[0]&&y===b[1])break;const e=2*error;if(e>=dy){error+=dy;x+=sx;}if(e<=dx){error+=dx;y+=sy;}}}
 for(const[x,y,c]of dots)dot(x,y,c);return{width,height,pivot,pixels};
}
const fur=[[0,0,0,0],[25,25,32,255],[60,40,42,255],[112,64,50,255],[170,103,65,255],[216,155,94,255],[146,122,97,255],[235,209,162,255],[36,46,52,255],[61,81,85,255],[103,132,123,255],[61,78,91,255],[115,145,156,255],[208,222,208,255],[157,110,60,255],[228,182,99,255],[249,224,136,255],[38,22,29,255],[172,65,61,255]];
const shell=[[0,0,0,0],[19,29,35,255],[27,51,58,255],[41,81,84,255],[65,116,112,255],[112,165,144,255],[113,113,84,255],[219,210,156,255],[37,42,48,255],[65,68,71,255],[117,126,111,255],[48,72,83,255],[99,139,145,255],[184,213,189,255],[137,100,58,255],[210,165,88,255],[248,195,108,255],[31,24,30,255],[173,80,64,255]];
const dragon=[[0,0,0,0],[23,27,38,255],[36,48,64,255],[53,78,92,255],[77,114,119,255],[128,162,146,255],[137,131,111,255],[224,211,163,255],[44,39,57,255],[79,56,78,255],[128,85,99,255],[61,79,91,255],[114,143,147,255],[200,218,194,255],[139,103,68,255],[218,175,111,255],[255,199,112,255],[40,24,35,255],[180,84,69,255]];
const kobold:Record<string,Part>={
 HEAD:part(54,49,[34,42],[[7,29],[12,21],[12,8],[24,18],[34,7],[39,21],[48,26],[48,38],[38,45],[22,43],[17,39],[5,37],[3,32]],3,[[2,[[23,23],[39,19],[48,26],[48,38],[37,44],[22,41]]],[4,[[11,23],[19,20],[32,23],[29,32],[17,33],[8,30]]],[5,[[15,23],[21,22],[24,25],[19,27],[12,27]]],[7,[[5,31],[14,29],[24,34],[23,39],[13,39],[7,36]]],[6,[[23,34],[33,33],[36,40],[25,41]]],[4,[[36,25],[42,26],[42,36],[36,39],[33,33]]],[18,[[14,11],[18,23],[13,22]]],[18,[[34,11],[35,23],[29,23]]],[8,[[23,27],[32,27],[30,31],[23,31]]],[16,[[23,28],[29,28],[27,30],[24,30]]],[17,[[24,27],[25,27],[25,31],[24,31]]]],[[1,[5,32],[10,32]],[2,[14,37],[22,38]],[7,[31,24],[34,23]],[5,[37,28],[39,30]]],[[5,31,17],[24,28,13],[38,28,5],[39,35,4],[19,34,7]]),
 TORSO:part(45,41,[23,33],[[10,7],[23,3],[36,9],[40,21],[35,35],[25,39],[10,34],[5,21]],8,[[9,[[9,11],[20,8],[23,29],[11,31],[7,20]]],[10,[[10,12],[17,10],[19,18],[10,19]]],[3,[[21,6],[30,6],[35,11],[31,20],[23,21]]],[4,[[23,7],[28,8],[30,13],[24,15]]],[14,[[7,27],[37,29],[36,34],[9,32]]],[15,[[10,28],[33,30],[32,31],[10,30]]],[11,[[29,11],[36,14],[36,26],[31,27]]],[12,[[30,12],[34,14],[34,20],[31,21]]]],[[6,[19,12],[25,27]],[15,[20,29],[24,29]]],[[21,29,13],[13,23,6],[32,23,13]]),
 HIP:part(43,25,[21,10],[[8,3],[34,4],[38,20],[26,21],[21,16],[17,22],[5,19]],6,[[3,[[9,4],[18,4],[16,19],[7,18]]],[2,[[23,5],[32,5],[35,19],[26,18]]],[14,[[8,3],[34,4],[34,8],[8,7]]],[15,[[10,3],[28,4],[27,5],[11,5]]]],[[5,[10,9],[9,16]],[7,[23,7],[22,12]]]),
 LIMB:part(25,15,[3,7],[[2,4],[13,2],[22,4],[23,10],[16,13],[3,11]],3,[[4,[[3,4],[12,3],[19,5],[17,8],[4,7]]],[6,[[14,7],[22,6],[21,10],[14,11]]]],[[5,[5,4],[10,4]]]),
 BOOT:part(27,16,[15,14],[[11,2],[21,3],[21,10],[25,11],[24,14],[3,14],[3,11],[9,8]],2,[[3,[[12,3],[19,4],[19,10],[11,10]]],[6,[[6,11],[15,10],[20,12],[6,13]]],[7,[[10,4],[18,5],[18,7],[11,6]]]]),
 HAND:part(17,17,[8,8],[[4,3],[11,2],[14,7],[13,12],[7,14],[3,10]],3,[[5,[[5,4],[10,4],[11,7],[5,8]]],[4,[[8,8],[13,8],[12,12],[8,12]]]],[[7,[4,8],[6,9]]]),
 BLADE:part(31,70,[21,57],[[8,3],[19,9],[17,41],[26,46],[25,50],[23,50],[24,65],[18,66],[17,51],[7,48],[7,44],[11,43],[10,21],[4,16]],11,[[12,[[8,4],[15,10],[14,42],[11,43],[11,22],[5,16]]],[13,[[8,4],[10,6],[8,15],[6,15]]],[13,[[5,15],[10,19],[12,42],[10,42],[9,21]]],[14,[[8,45],[24,46],[24,48],[8,47]]],[6,[[19,52],[22,52],[22,62],[19,62]]],[15,[[18,63],[23,63],[23,65],[18,65]]]],[[1,[13,13],[14,30]],[12,[16,34],[15,38]],[7,[19,54],[21,54]],[7,[19,59],[21,59]]]),
 TAIL:part(41,28,[5,7],[[3,4],[14,4],[25,12],[32,9],[38,11],[34,19],[24,22],[15,14],[4,11]],2,[[3,[[5,5],[14,5],[23,13],[30,13],[27,18],[20,16],[13,11],[5,9]]],[4,[[22,14],[26,14],[27,16],[24,17]]]]),
 ARMOR:part(35,25,[16,13],[[3,11],[9,3],[23,3],[31,10],[30,21],[19,23],[7,20]],11,[[12,[[7,11],[12,5],[22,5],[28,11],[27,17],[19,18],[8,16]]],[13,[[12,5],[22,5],[24,7],[11,8]]],[14,[[8,16],[28,17],[27,20],[9,19]]]],[[13,[8,10],[10,9]],[13,[24,11],[25,14]],[1,[15,10],[16,15]]],[[10,15,15],[25,16,15]]),
 CREST:part(35,31,[18,24],[[8,25],[6,13],[11,16],[14,3],[21,10],[24,6],[26,24]],14,[[15,[[13,20],[14,5],[19,11],[20,22]]],[18,[[15,8],[17,11],[16,18],[14,19]]],[12,[[9,22],[24,21],[24,25],[9,26]]]]),
};
const insect:Record<string,Part>={
 SHELL:part(86,62,[43,38],[[4,32],[12,16],[29,7],[48,4],[66,11],[78,25],[81,42],[69,53],[48,58],[25,52],[9,45]],3,[[2,[[44,6],[63,10],[77,26],[79,42],[65,51],[46,55],[43,35]]],[4,[[10,30],[17,18],[30,11],[43,8],[43,35],[27,43],[12,40]]],[5,[[18,24],[24,17],[34,13],[39,13],[37,18],[26,21]]],[4,[[49,13],[59,15],[66,21],[69,29],[62,25],[54,24]]],[12,[[40,8],[45,7],[47,48],[43,54],[40,32]]],[13,[[41,11],[43,10],[43,30],[41,30]]],[6,[[13,41],[27,46],[47,51],[65,46],[73,39],[72,46],[64,51],[47,56],[25,50],[12,45]]]],[[2,[14,29],[37,25]],[2,[17,39],[37,35]],[2,[51,30],[72,32]],[5,[16,31],[26,29]],[5,[21,41],[28,41]],[12,[53,15],[60,18]],[2,[48,42],[66,43]]],[[31,15,13],[23,28,12],[59,28,5],[64,40,4],[32,47,4],[54,49,3]]),
 HEAD:part(46,35,[31,19],[[6,14],[16,6],[32,5],[40,12],[39,25],[28,31],[12,27],[3,21]],3,[[4,[[7,15],[16,8],[29,7],[30,17],[14,19]]],[5,[[12,13],[18,10],[25,10],[22,13]]],[2,[[28,8],[37,13],[36,24],[27,28],[21,23]]],[6,[[5,20],[15,19],[22,25],[16,27],[8,24]]],[16,[[11,17],[19,16],[18,20],[12,21]]],[17,[[12,18],[14,18],[14,21],[12,21]]]],[[12,[24,8],[27,12]],[1,[6,22],[11,23]]],[[15,17,13],[32,17,12]]),
 JAW:part(37,29,[30,11],[[29,5],[32,14],[23,23],[9,24],[3,17],[8,20],[17,18],[20,8]],6,[[7,[[23,8],[27,8],[26,15],[20,20],[10,21],[17,17]]],[3,[[27,16],[24,22],[10,23],[15,21],[22,18]]]],[[13,[20,12],[19,15]]]),
 LEG:part(29,13,[3,6],[[2,4],[13,2],[25,4],[26,8],[13,11],[3,9]],2,[[3,[[3,4],[14,3],[23,5],[23,7],[13,7],[4,7]]],[4,[[6,4],[12,4],[13,5],[6,6]]]],[[12,[19,5],[23,5]]]),
 FOOT:part(20,14,[10,12],[[9,2],[14,3],[12,9],[18,11],[18,12],[4,12],[4,10]],2,[[6,[[10,4],[12,4],[10,10],[6,11],[7,9]]],[7,[[10,5],[11,5],[10,8],[9,8]]]]),
 HORN:part(37,38,[28,31],[[25,31],[13,26],[7,15],[9,4],[12,15],[22,19],[31,23],[32,30]],2,[[6,[[11,10],[12,16],[22,21],[28,23],[27,27],[15,23],[10,17]]],[7,[[11,10],[13,17],[22,22],[22,23],[12,19]]]]),
 RIDGE:part(48,33,[23,27],[[5,27],[11,13],[17,19],[23,3],[30,16],[37,10],[43,28]],2,[[4,[[9,26],[13,17],[18,22],[23,7],[26,24]]],[6,[[23,7],[29,19],[36,14],[38,26],[25,27]]],[7,[[24,10],[26,17],[25,22],[23,18]]]]),
};
const wyvern:Record<string,Part>={
 BODY:part(78,71,[36,58],[[8,28],[16,13],[34,6],[55,11],[69,26],[72,46],[62,62],[42,67],[20,60],[8,47]],3,[[2,[[39,10],[55,13],[68,27],[70,44],[61,59],[41,63],[38,39]]],[4,[[14,28],[22,17],[32,13],[40,17],[39,40],[23,46],[13,39]]],[5,[[23,19],[29,16],[34,17],[30,23],[21,25]]],[6,[[15,40],[25,43],[39,40],[43,61],[25,57],[15,49]]],[7,[[18,43],[24,45],[36,43],[37,47],[24,48],[19,46]]],[7,[[23,51],[37,50],[39,54],[27,55]]]],[[2,[45,20],[54,23]],[2,[51,29],[61,31]],[2,[50,40],[62,42]],[12,[21,30],[26,28]],[4,[47,50],[53,48]]],[[28,34,5],[34,30,4],[58,24,4]]),
 NECK:part(44,70,[31,61],[[14,6],[26,8],[25,28],[33,36],[39,50],[36,63],[26,65],[17,48],[9,36],[7,22]],3,[[4,[[13,9],[19,11],[17,27],[22,42],[24,52],[20,48],[12,34],[10,23]]],[6,[[20,11],[25,12],[23,28],[30,39],[34,53],[30,58],[23,43],[16,30]]],[7,[[19,14],[23,16],[21,22],[18,21]]],[7,[[19,28],[23,31],[24,35],[20,34]]],[7,[[25,40],[28,42],[30,47],[26,45]]]],[[5,[13,15],[12,23]],[2,[28,47],[31,52]]]),
 HEAD:part(62,48,[43,34],[[7,24],[17,19],[22,10],[36,7],[46,16],[52,23],[52,35],[43,42],[28,40],[21,36],[6,35],[3,30]],3,[[4,[[9,25],[20,21],[24,13],[34,11],[41,17],[35,23],[22,29],[8,29]]],[5,[[23,16],[27,12],[33,12],[30,16]]],[2,[[39,17],[48,24],[49,34],[41,39],[30,37],[27,31]]],[6,[[6,30],[20,30],[26,35],[22,38],[9,34]]],[7,[[12,31],[15,31],[14,35],[12,34]]],[7,[[19,32],[22,33],[21,36],[19,35]]],[8,[[25,22],[37,20],[36,25],[26,26]]],[16,[[27,23],[35,22],[33,25],[28,25]]],[17,[[28,22],[29,22],[30,26],[28,26]]]],[[1,[5,30],[10,30]],[1,[12,33],[22,35]],[4,[41,24],[44,27]],[12,[37,14],[42,17]]],[[30,23,13],[9,27,1],[44,31,4],[45,34,5]]),
 WING:part(91,101,[13,84],[[10,84],[14,44],[31,8],[38,4],[46,37],[69,25],[77,29],[86,61],[76,55],[60,63],[58,80],[42,72],[26,93]],8,[[9,[[17,73],[19,46],[34,15],[38,43],[30,62],[23,82]]],[10,[[21,48],[33,20],[32,37],[25,57]]],[9,[[35,61],[42,46],[67,33],[72,35],[64,48],[47,64]]],[9,[[47,64],[65,57],[78,55],[79,59],[59,67],[56,75]]],[3,[[12,83],[15,46],[33,7],[38,7],[36,14],[19,48],[17,83]]],[4,[[16,45],[33,8],[35,8],[20,45]]],[3,[[17,82],[35,60],[42,40],[45,39],[39,62],[25,86]]],[4,[[35,61],[44,39],[45,40],[39,63]]],[3,[[37,61],[69,27],[74,28],[76,33],[70,32],[42,64]]],[12,[[70,27],[75,28],[77,32],[73,31]]]],[[2,[21,73],[29,58]],[2,[45,58],[60,42]],[2,[49,67],[55,67]],[5,[22,36],[26,28]]]),
 TAIL:part(76,53,[7,12],[[4,8],[19,6],[30,17],[44,29],[58,30],[65,19],[71,19],[70,34],[59,43],[44,41],[29,31],[16,22],[4,19]],2,[[3,[[8,10],[18,9],[29,20],[43,33],[57,35],[64,31],[62,37],[55,39],[43,38],[27,27],[16,18],[7,17]]],[4,[[16,9],[21,13],[21,17],[15,14]]],[6,[[32,26],[44,35],[54,38],[48,39],[39,34]]]],[[4,[30,24],[35,28]],[4,[48,34],[54,35]]]),
 LEG:part(32,20,[4,10],[[3,5],[17,3],[27,7],[28,14],[17,18],[3,15]],3,[[4,[[5,6],[15,4],[22,7],[19,11],[5,10]]],[6,[[18,11],[25,9],[26,13],[19,16]]]],[[5,[9,6],[14,6]]]),
 FOOT:part(33,20,[21,17],[[19,3],[25,4],[25,11],[29,14],[28,17],[4,17],[4,14],[12,10],[17,10]],2,[[3,[[19,5],[23,5],[22,13],[17,14],[13,13]]],[7,[[5,14],[10,12],[10,16],[5,16]]],[7,[[13,14],[16,12],[17,16],[13,16]]],[7,[[21,14],[24,13],[25,16],[21,16]]]]),
 HORN:part(39,39,[29,31],[[27,31],[18,25],[10,10],[11,3],[17,13],[28,21],[33,28]],6,[[7,[[12,6],[18,15],[27,23],[28,27],[21,23],[15,15]]],[14,[[22,22],[29,25],[31,29],[27,30],[24,27]]]]),
 SPINE:part(47,36,[23,29],[[4,29],[9,17],[17,20],[22,3],[29,18],[37,12],[42,29]],2,[[4,[[9,27],[12,20],[18,24],[22,8],[25,27]]],[6,[[23,8],[28,22],[36,16],[38,28],[26,29]]],[7,[[23,9],[25,19],[24,23],[22,19]]]]),
};
// Small authored clusters describe fur, stitching, shell seams and scales.
// Material detail stays attached to the part throughout the animation.
function details(p:Part,lines:[number,Point,Point][],dots:[number,number,number][]=[]){
 const put=(x:number,y:number,c:number)=>{if(x>=0&&y>=0&&x<p.width&&y<p.height&&p.pixels[y*p.width+x]>1)p.pixels[y*p.width+x]=c;};
 for(const[c,a,b]of lines){let x=a[0],y=a[1];const dx=Math.abs(b[0]-x),dy=-Math.abs(b[1]-y),sx=x<b[0]?1:-1,sy=y<b[1]?1:-1;let e=dx+dy;for(;;){put(x,y,c);if(x===b[0]&&y===b[1])break;const t=e*2;if(t>=dy){e+=dy;x+=sx;}if(t<=dx){e+=dx;y+=sy;}}}for(const[x,y,c]of dots)put(x,y,c);
}
details(kobold.HEAD,[[5,[33,19],[35,22]],[4,[39,22],[41,24]],[5,[34,28],[35,30]],[2,[40,32],[38,34]],[4,[30,36],[31,39]],[7,[10,34],[13,34]],[5,[16,25],[18,24]]],[[35,33,5],[38,38,4],[28,34,6],[19,31,5]]);
details(kobold.TORSO,[[10,[10,21],[12,22]],[6,[11,24],[12,25]],[10,[14,22],[16,23]],[6,[16,25],[17,26]],[2,[26,17],[29,18]],[5,[24,10],[25,12]],[12,[32,22],[33,23]],[14,[12,33],[15,34]]],[[9,18,13],[32,17,13],[30,25,14],[20,30,15]]);
details(kobold.BOOT,[[5,[12,4],[14,4]],[4,[14,8],[16,8]],[7,[9,11],[11,11]],[1,[20,12],[22,12]]]);
details(kobold.BLADE,[[13,[15,15],[15,19]],[11,[12,24],[14,25]],[13,[13,35],[13,38]],[1,[17,11],[17,14]]]);
details(insect.SHELL,[[5,[13,31],[17,29]],[12,[20,23],[24,21]],[2,[29,23],[35,21]],[5,[28,37],[31,36]],[2,[52,21],[57,22]],[4,[54,33],[59,34]],[2,[57,38],[64,39]],[12,[31,44],[34,44]],[5,[49,46],[52,45]],[7,[18,45],[20,46]]],[[36,17,13],[39,32,5],[48,16,4],[69,34,4],[25,48,6]]);
details(insect.HEAD,[[12,[23,11],[25,13]],[5,[32,20],[34,19]],[2,[27,23],[30,24]],[7,[8,23],[10,24]]]);
details(wyvern.BODY,[[2,[42,23],[46,25]],[4,[43,22],[45,22]],[2,[52,25],[56,27]],[4,[52,24],[54,24]],[2,[45,31],[49,33]],[4,[45,30],[47,30]],[2,[56,33],[60,35]],[4,[56,32],[58,32]],[2,[42,40],[46,42]],[4,[42,39],[44,39]],[2,[52,43],[56,45]],[4,[52,42],[54,42]],[4,[23,33],[25,32]],[5,[21,28],[23,28]],[7,[25,53],[28,54]]]);
details(wyvern.HEAD,[[5,[24,17],[26,17]],[2,[37,29],[40,31]],[4,[37,28],[39,28]],[4,[43,23],[45,25]],[12,[19,23],[21,22]],[7,[8,32],[10,32]]],[[36,34,4],[43,32,5],[27,34,6]]);
details(wyvern.WING,[[10,[21,53],[26,42]],[8,[26,58],[31,45]],[10,[40,57],[47,47]],[8,[47,58],[55,45]],[10,[50,63],[60,58]],[2,[16,72],[17,63]],[5,[20,43],[22,39]],[4,[35,60],[37,55]],[12,[37,11],[38,17]],[2,[56,68],[55,72]]]);
details(wyvern.TAIL,[[4,[26,22],[28,23]],[2,[33,31],[37,34]],[4,[43,33],[46,34]],[4,[57,34],[59,32]],[6,[63,30],[64,27]]]);
// Bone, spectral cloth and botanical materials use separate ramps and anatomy.
const ivory=[[0,0,0,0],[26,28,35,255],[74,69,65,255],[132,119,96,255],[193,179,140,255],[237,222,178,255],[106,102,84,255],[244,233,201,255],[39,38,51,255],[72,58,74,255],[123,83,94,255],[54,66,77,255],[107,132,142,255],[201,219,215,255],[125,96,60,255],[206,165,99,255],[231,171,107,255],[25,22,31,255],[153,62,65,255]];
const spectral=[[0,0,0,0],[24,29,44,255],[37,45,65,255],[59,66,89,255],[91,105,123,255],[143,167,172,255],[104,133,137,255],[201,220,207,255],[33,32,51,255],[56,45,74,255],[91,71,105,255],[50,83,94,255],[99,149,153,255],[178,215,202,255],[114,105,91,255],[182,165,126,255],[221,213,160,255],[21,24,37,255],[133,93,113,255]];
const botanical=[[0,0,0,0],[24,31,33,255],[36,57,48,255],[58,88,59,255],[99,127,75,255],[160,171,102,255],[156,143,101,255],[230,218,166,255],[58,35,43,255],[112,52,56,255],[172,86,67,255],[46,75,63,255],[98,138,99,255],[191,205,145,255],[112,86,57,255],[184,144,76,255],[242,188,98,255],[33,22,32,255],[210,124,80,255]];
const skeleton:Record<string,Part>={
 SKULL:part(43,43,[27,33],[[8,12],[15,5],[28,4],[36,11],[36,23],[30,30],[29,38],[14,38],[12,32],[5,30],[4,23],[8,21]],3,[[4,[[10,13],[16,7],[26,6],[30,10],[28,20],[13,24],[7,24]]],[5,[[13,12],[17,8],[23,8],[24,11],[17,13]]],[2,[[29,10],[34,14],[33,23],[28,27],[25,20]]],[8,[[11,19],[21,17],[21,24],[13,26],[10,23]]],[17,[[12,21],[18,20],[18,24],[12,24]]],[16,[[13,21],[17,20],[16,23],[13,23]]],[7,[[14,31],[28,30],[27,35],[15,35]]],[4,[[7,26],[12,26],[14,30],[8,29]]]],[[1,[8,28],[10,28]],[2,[17,32],[17,35]],[2,[22,32],[22,35]],[2,[27,31],[26,34]],[2,[25,8],[24,13]],[5,[32,15],[32,18]]],[[24,25,1],[25,26,1],[18,21,13],[21,12,7]]),
 RIBS:part(37,38,[19,31],[[9,4],[24,3],[32,9],[32,24],[24,34],[12,32],[5,23],[5,11]],2,[[4,[[10,6],[22,5],[24,9],[9,11]]],[4,[[7,14],[27,11],[28,15],[8,18]]],[4,[[8,21],[28,18],[27,22],[11,25]]],[4,[[12,28],[25,24],[25,28],[16,31]]],[5,[[9,7],[18,6],[18,8],[8,10]]],[5,[[8,14],[18,13],[18,15],[8,17]]],[3,[[27,7],[31,11],[29,24],[25,29],[24,23]]],[7,[[19,5],[22,5],[23,29],[20,30]]]],[[2,[13,12],[13,13]],[2,[14,19],[14,20]],[6,[27,17],[28,16]]]),
 PELVIS:part(32,21,[16,8],[[4,5],[10,3],[16,7],[22,3],[28,6],[26,15],[20,18],[16,13],[11,18],[5,14]],3,[[5,[[6,6],[10,5],[13,9],[10,12],[6,11]]],[4,[[21,6],[25,7],[24,12],[21,13]]],[2,[[12,11],[14,13],[11,16],[8,13]]]]),
 BONE:part(24,11,[3,5],[[2,3],[6,2],[9,4],[17,3],[20,2],[22,4],[22,7],[18,9],[15,7],[8,7],[5,9],[2,7]],3,[[5,[[3,4],[7,4],[10,5],[18,4],[20,4],[19,6],[9,6],[4,6]]]],[[7,[11,4],[16,4]]]),
 FOOT:part(28,13,[18,11],[[15,2],[21,3],[22,8],[25,9],[25,11],[4,11],[4,8],[12,7]],3,[[5,[[16,3],[20,4],[19,8],[13,9],[6,9],[8,8]]]],[[2,[10,9],[10,10]],[2,[15,9],[15,10]],[7,[17,4],[18,5]]]),
 HAND:part(17,16,[9,7],[[4,3],[11,3],[14,7],[12,12],[5,13],[3,9]],3,[[5,[[5,4],[10,4],[11,7],[5,8]]],[4,[[6,10],[12,9],[11,11],[6,12]]]],[[2,[5,6],[5,9]],[2,[8,6],[8,9]]]),
 SWORD:part(23,81,[12,67],[[9,3],[13,8],[14,55],[20,58],[20,61],[14,61],[15,76],[10,78],[8,74],[9,62],[3,62],[3,58],[8,56]],11,[[12,[[9,5],[11,10],[11,56],[8,57]]],[13,[[9,8],[10,11],[10,52],[9,54]]],[14,[[4,59],[19,58],[19,60],[4,61]]],[15,[[8,59],[15,59],[15,60],[8,60]]],[6,[[10,64],[12,64],[12,73],[10,73]]],[15,[[10,75],[13,75],[13,77],[10,77]]]],[[1,[12,33],[13,39]],[13,[12,44],[12,49]]]),
 CLOAK:part(39,43,[18,13],[[5,11],[14,5],[25,6],[33,16],[32,36],[27,31],[24,40],[19,32],[15,36],[12,27],[5,30]],8,[[9,[[7,12],[15,7],[22,8],[20,24],[15,30],[12,24],[7,26]]],[10,[[11,12],[15,9],[18,9],[17,15],[12,17]]],[9,[[24,10],[30,17],[29,31],[24,28]]]],[[3,[17,6],[22,7]],[18,[8,21],[9,24]],[2,[25,21],[26,27]]]),
 HELM:part(43,32,[27,26],[[5,20],[9,10],[21,4],[32,7],[37,17],[36,26],[26,27],[22,21],[10,24]],11,[[12,[[9,17],[13,11],[23,7],[29,9],[27,17],[12,21]]],[13,[[14,11],[23,8],[25,9],[17,12]]],[14,[[9,21],[23,18],[34,20],[34,23],[25,21],[11,24]]]],[[1,[29,10],[31,16]],[15,[12,21],[17,20]]]),
};
const wraith:Record<string,Part>={
 ROBE:part(72,92,[33,20],[[18,6],[35,3],[51,13],[56,33],[51,49],[63,68],[54,65],[62,84],[48,77],[44,87],[34,73],[27,84],[23,69],[10,77],[16,59],[7,62],[15,42],[11,24]],2,[[3,[[20,10],[31,7],[34,34],[28,62],[24,69],[19,57],[20,35],[15,26]]],[4,[[21,16],[25,11],[27,27],[24,41],[21,47],[22,29]]],[8,[[36,7],[47,15],[51,33],[43,51],[54,72],[46,68],[40,76],[34,62],[39,38]]],[9,[[41,20],[47,27],[45,40],[38,56],[38,65],[33,60],[36,39]]],[3,[[25,45],[30,48],[32,61],[29,72],[27,67]]],[11,[[15,56],[19,49],[19,60],[15,68],[13,68]]],[12,[[18,53],[19,51],[18,58],[16,60]]]],[[4,[18,27],[17,33]],[3,[41,52],[44,59]],[5,[24,20],[24,24]],[10,[40,26],[39,33]]]),
 HOOD:part(51,57,[31,42],[[7,25],[16,8],[30,4],[40,13],[45,29],[42,45],[34,52],[25,46],[14,47],[7,39]],3,[[4,[[10,25],[18,11],[29,7],[32,13],[22,21],[16,38],[10,39]]],[5,[[18,17],[23,11],[27,10],[25,14],[21,17]]],[8,[[30,12],[37,17],[41,30],[38,43],[31,45],[27,37]]],[17,[[17,25],[24,19],[29,22],[32,35],[26,42],[16,40],[12,35]]],[11,[[15,30],[22,27],[22,32],[15,34]]],[13,[[15,30],[20,29],[20,31],[15,32]]],[7,[[16,30],[18,30],[18,31],[16,31]]],[6,[[16,38],[21,37],[22,39],[17,40]]]],[[12,[12,26],[14,23]],[4,[35,27],[37,31]],[10,[33,39],[34,42]]]),
 SLEEVE:part(34,24,[4,10],[[3,6],[13,3],[26,7],[30,14],[24,20],[20,15],[12,19],[4,15]],2,[[3,[[5,7],[12,5],[23,8],[23,13],[13,14],[6,12]]],[4,[[8,7],[12,6],[17,8],[17,10],[8,9]]],[8,[[16,12],[25,11],[26,14],[23,17],[19,14]]]]),
 CLAW:part(28,27,[20,14],[[17,6],[23,9],[24,18],[16,22],[6,21],[3,17],[10,18],[15,16],[8,14],[3,10],[5,8],[12,11],[16,11],[12,7],[11,3],[14,4]],11,[[12,[[18,8],[21,10],[21,16],[16,19],[8,19],[15,17],[17,14]]],[13,[[5,9],[11,12],[15,12],[14,14],[10,13]]],[7,[[5,9],[7,10],[7,11],[5,10]]],[6,[[13,6],[16,8],[17,11],[15,10]]]]),
 WISP:part(40,28,[26,18],[[30,6],[35,12],[29,20],[18,23],[6,19],[3,13],[8,17],[18,18],[23,14],[23,9]],2,[[11,[[27,9],[30,9],[31,13],[25,18],[17,20],[10,18],[19,18],[24,14]]],[12,[[27,11],[28,11],[27,14],[23,16],[23,15]]]]),
 CROWN:part(50,35,[29,28],[[7,23],[9,11],[17,18],[22,4],[28,15],[37,6],[39,23],[43,27],[15,31]],14,[[15,[[11,16],[17,23],[23,9],[25,23],[36,12],[35,25],[16,28]]],[7,[[21,17],[23,12],[24,17],[23,22]]],[12,[[12,26],[35,23],[36,26],[14,29]]]],[[1,[29,20],[31,23]]]),
};
const plant:Record<string,Part>={
 STEM:part(28,19,[3,9],[[2,5],[12,3],[24,5],[25,13],[15,16],[3,13]],2,[[3,[[3,5],[12,4],[23,6],[22,10],[12,11],[3,10]]],[4,[[5,5],[13,4],[20,6],[19,7],[7,7]]]],[[12,[9,8],[15,8]]]),
 ROOT:part(46,23,[33,7],[[29,3],[38,6],[33,12],[24,16],[16,16],[12,21],[4,21],[10,15],[20,11]],2,[[3,[[30,5],[34,7],[28,11],[19,13],[12,17],[13,14],[23,10]]],[4,[[29,5],[32,6],[25,9],[22,9]]],[6,[[13,17],[16,16],[14,19],[10,20]]]]),
 LEAF:part(57,35,[46,26],[[44,26],[26,29],[10,24],[4,10],[18,11],[16,4],[31,11],[45,20]],2,[[3,[[10,13],[23,17],[34,22],[44,24],[30,26],[14,22]]],[4,[[19,7],[31,13],[40,21],[33,19],[24,15]]],[12,[[12,15],[26,20],[33,22],[30,23],[18,20]]]],[[2,[21,19],[25,23]],[5,[20,10],[23,12]]]),
 COROLLA:part(72,69,[43,37],[[4,28],[16,22],[10,10],[30,16],[35,4],[45,15],[58,7],[57,23],[68,29],[58,38],[64,55],[48,51],[40,64],[31,49],[15,53],[18,38]],8,[[9,[[17,14],[31,20],[36,9],[42,24],[26,31],[15,28],[23,24]]],[10,[[20,17],[30,21],[31,24],[26,23]]],[9,[[48,21],[56,13],[54,28],[62,30],[52,36],[44,32]]],[18,[[50,24],[54,19],[53,27],[49,29]]],[9,[[48,39],[56,48],[47,46],[40,58],[35,46],[39,38]]],[10,[[43,44],[46,44],[41,53],[40,52]]],[3,[[21,39],[26,36],[31,43],[19,48]]]],[[8,[33,18],[35,24]],[8,[52,33],[56,32]],[18,[37,12],[39,16]]]),
 UPPER:part(63,38,[49,28],[[5,22],[14,11],[28,6],[45,9],[56,21],[54,31],[44,33],[34,28],[25,29],[17,26],[6,28]],9,[[10,[[8,21],[17,13],[29,9],[42,12],[47,20],[33,19],[20,22]]],[18,[[18,14],[27,10],[33,11],[28,14],[21,16]]],[8,[[43,13],[53,22],[50,29],[43,28],[38,23]]],[7,[[10,24],[15,23],[15,30],[12,29]]],[7,[[23,24],[28,23],[27,31],[24,29]]],[7,[[36,25],[41,25],[39,33],[36,30]]],[17,[[27,17],[39,17],[38,22],[29,23]]],[16,[[28,18],[36,18],[34,21],[29,21]]]],[[1,[6,24],[9,23]],[18,[46,21],[47,23]]],[[30,18,13],[31,18,7]]),
 LOWER:part(61,30,[47,8],[[6,9],[19,10],[29,7],[42,6],[54,9],[52,19],[40,25],[24,24],[12,19]],8,[[9,[[10,13],[24,15],[40,12],[50,11],[47,18],[38,22],[25,21],[14,17]]],[10,[[18,16],[28,18],[38,17],[40,19],[27,21],[19,19]]],[7,[[14,12],[17,6],[19,13]]],[7,[[29,11],[32,4],[34,11]]],[7,[[42,9],[45,3],[46,10]]]],[[18,[20,19],[26,20]],[2,[44,20],[47,18]]]),
 THORN:part(40,30,[28,22],[[6,22],[15,16],[17,4],[23,16],[33,19],[34,25],[18,27]],2,[[4,[[16,18],[18,7],[21,18],[30,21],[29,23],[18,24],[11,22]]],[5,[[18,10],[20,17],[18,20],[17,18]]]]),
};
const legacyRigs:Record<string,Rig>={KOBOLD:{palette:fur,tintIndices:[3,4,5,9,10],parts:kobold},INSECT:{palette:shell,tintIndices:[3,4,5,12],parts:insect},WYVERN:{palette:dragon,tintIndices:[3,4,5,9,10],parts:wyvern}};
const establishedRigs:Record<string,Rig>={...legacyRigs,SKELETON:{palette:ivory,tintIndices:[9,10],parts:skeleton},WRAITH:{palette:spectral,tintIndices:[3,4,5,9,10],parts:wraith},PLANT:{palette:botanical,tintIndices:[3,4,5,9,10],parts:plant}};
const combatantRigs=createCombatantRigs(part),apexRigs=createApexRigs(part),rigs:Record<string,Rig>={...establishedRigs,...combatantRigs,...apexRigs};
const legacyDigest=sha256(canonicalJson({version:ENEMY_PARTS_VERSION,rigs:legacyRigs}));
const establishedDigest=sha256(canonicalJson({version:ENEMY_PARTS_VERSION,rigs:establishedRigs}));
const combatantDigests=Object.fromEntries(Object.entries(combatantRigs).map(([family,rig])=>[family,sha256(canonicalJson({version:'combatant-parts-1',family,rig,anatomy:'planted-feet-two-grip-spear-two-daggers-1'}))]));
const apexDigests=Object.fromEntries(Object.entries(apexRigs).map(([family,rig])=>[family,sha256(canonicalJson({version:'apex-parts-1',family,rig,anatomy:'quadruped-crystal-drake-horned-hoof-executioner-1'}))]));
export const ENEMY_PARTS_DIGEST=sha256(canonicalJson({version:ENEMY_PARTS_VERSION,rigs}));
export const enemyPartsDigest=(asset:EnemyPartAsset)=>Object.hasOwn(legacyRigs,asset.replace('_LARGE',''))?legacyDigest:Object.hasOwn(establishedRigs,asset.replace('_LARGE',''))?establishedDigest:combatantDigests[asset.replace('_LARGE','')]??apexDigests[asset.replace('_LARGE','')];
export const enemyLocomotion=(asset:EnemyPartAsset):'WALK'|'FLOAT'|'ROOTED'=>asset.startsWith('WRAITH')?'FLOAT':asset.startsWith('PLANT')?'ROOTED':'WALK';
export const isEnemyPartAsset=(asset:string):asset is EnemyPartAsset=>(NEW_ENEMY_ASSETS as readonly string[]).includes(asset);
export function enemyRig(asset:EnemyPartAsset){return rigs[asset.replace('_LARGE','')];}
const plus=(a:Point,b:Point):Point=>[a[0]+b[0],a[1]+b[1]];
const origins=new WeakMap<CombatSurface,Point>();
function stamp(out:CombatSurface,p:Part,palette:number[][],origin:Point,angle=0,sx=1,sy=1){
 const shift=origins.get(out);if(shift)origin=plus(origin,shift);
 const[c,s]=rotation(angle),a=c/Q*sx,b=s/Q*sx,d=c/Q*sy,e=-s/Q*sy,det=a*d-b*e;
 const corners=[[0,0],[p.width,0],[p.width,p.height],[0,p.height]].map(([x,y])=>[origin[0]+a*(x-p.pivot[0])+e*(y-p.pivot[1]),origin[1]+b*(x-p.pivot[0])+d*(y-p.pivot[1])]);
 for(let y=Math.max(0,Math.floor(Math.min(...corners.map(p=>p[1])))-1);y<=Math.min(out.height-1,Math.ceil(Math.max(...corners.map(p=>p[1])))+1);y++)for(let x=Math.max(0,Math.floor(Math.min(...corners.map(p=>p[0])))-1);x<=Math.min(out.width-1,Math.ceil(Math.max(...corners.map(p=>p[0])))+1);x++){
  const dx=x-origin[0],dy=y-origin[1],xx=Math.round((d*dx-e*dy)/det+p.pivot[0]),yy=Math.round((-b*dx+a*dy)/det+p.pivot[1]);if(xx>=0&&yy>=0&&xx<p.width&&yy<p.height)pixel(out,x,y,palette[p.pixels[yy*p.width+xx]]);
 }
}
function bone(out:CombatSurface,p:Part,palette:number[][],a:Point,b:Point,length:number,thickness=1){const dx=b[0]-a[0],dy=b[1]-a[1],distance=Math.hypot(dx,dy);stamp(out,p,palette,a,Math.atan2(dy,dx)*180/Math.PI,distance/length,thickness);}
export function renderEnemyParts(asset:EnemyPartAsset,g:EnemyGeometry,tone=0,options?:{rootOffset:Point}){
 const large=asset.endsWith('_LARGE'),rig=enemyRig(asset),palette=rig.palette.map((c,i)=>{if(!tone||!rig.tintIndices.includes(i))return c;const[,v,b,a]=c;return tone===1?[Math.round(v*.82),Math.round(v*.76),Math.round(b*.62),a]:[Math.round(v*.78),Math.round(v*.70),Math.round(Math.max(v,b)*.95),a];}),offset=options?.rootOffset??[0,0],origin:Point=[Math.max(0,Math.ceil(-offset[0])),Math.max(0,Math.ceil(-offset[1]))],out=combatSurface(256+Math.ceil(Math.abs(offset[0])),224+Math.ceil(Math.abs(offset[1]))),p=rig.parts,at=(x:number,y:number):Point=>[x+g.dx,y+g.dy],draw=(name:string,origin:Point,angle=0,sx=1,sy=1)=>stamp(out,p[name],palette,origin,angle,sx,sy);
 if(options)origins.set(out,origin);
 if(isApexAsset(asset)){const pose=drawApex(asset,g,{draw,bone:(name,a,b,length,thickness=1)=>bone(out,p[name],palette,a,b,length,thickness)});return{pixels:out.pixels,origin,width:out.width,height:out.height,...pose,faceAnchor:pose.face,locomotion:'WALK' as const,shadow:[(pose.feet[0][0]+pose.feet[pose.feet.length-1][0])/2,208,asset.startsWith('DRAKE')?66:46] as [number,number,number]};}
 if(isCombatantAsset(asset)){const pose=drawCombatant(asset,g,{draw,bone:(name,a,b,length,thickness=1)=>bone(out,p[name],palette,a,b,length,thickness)});return{pixels:out.pixels,origin,width:out.width,height:out.height,...pose,faceAnchor:pose.face,emitter:undefined as Point|undefined,locomotion:'WALK' as const,shadow:[(pose.feet[0][0]+pose.feet[1][0])/2,208,42] as [number,number,number]};}
 // A number-placement landmark; the legacy effect-facing face field stays unchanged.
 let contact:Point,faceAnchor:Point;
 if(asset.startsWith('KOBOLD')){
  const hips=at(143,180),head=plus(hips,[-10-g.load*3+g.strike*3,-35+g.head]),shoulder=plus(hips,[-13,-24]),arm=solveArm(shoulder,plus(hips,[-27+g.load*19-g.strike*13,-12-g.load*20-g.strike*7]));
  draw('TAIL',plus(hips,[13,1]),-8+g.load*12-g.strike*15+g.collapse*35);
  const rear:Point=[164,208],front:Point=[118-g.strike*9,208];bone(out,p.LIMB,palette,plus(hips,[7,5]),[159,195],18);bone(out,p.LIMB,palette,[159,195],[164,202],18);draw('BOOT',plus(rear,[0,-1]));
  draw('BLADE',arm.hand,22+g.load*83-g.strike*106);
  bone(out,p.LIMB,palette,plus(hips,[-8,4]),[129+g.dx,193],18);bone(out,p.LIMB,palette,[129+g.dx,193],[front[0]+1,202],18);draw('BOOT',plus(front,[0,-1]));
  draw('TORSO',hips,g.lean);draw('HIP',plus(hips,[0,6]),g.lean*.4);draw('HEAD',head,g.lean*.4-g.load*8+g.strike*10+g.collapse*35);
  bone(out,p.LIMB,palette,shoulder,arm.elbow,18);bone(out,p.LIMB,palette,arm.elbow,arm.hand,18);draw('HAND',arm.hand);
  if(large){draw('ARMOR',plus(hips,[13,-22]),g.lean+8);draw('CREST',plus(head,[0,-23]),g.lean*.4);}
  faceAnchor=plus(head,rotate([-10,-11],g.lean*.4-g.load*8+g.strike*10+g.collapse*35));
  contact=plus(arm.hand,rotate([-13,-54],22+g.load*83-g.strike*106));
 }else if(asset.startsWith('INSECT')){
  const center=at(158,173),head=plus(center,[-48-g.strike*8,-2+g.head]);
  for(const far of [true,false]){
   if(!far){draw('SHELL',center,-g.load*4+g.strike*4+g.collapse*12,large?1.15:1,large?1.12:1);draw('HEAD',head,g.load*7-g.strike*10+g.collapse*24);draw('JAW',plus(head,[-17,7]),-12-g.load*12+g.strike*30);draw('JAW',plus(head,[-13,1]),12+g.load*14-g.strike*28,1,-1);if(large){draw('RIDGE',plus(center,[3,-27]),-g.load*4);draw('HORN',plus(head,[-9,-4]),-10-g.strike*8);}}
   for(let n=0;n<3;n++){const shift=far?10:0,hip=plus(center,[-24+n*19,-2+n*2+(far?-5:2)]),knee=at(99+n*47+shift,187+(far?-5:3)),foot:Point=[85+n*58+shift-(n===0?g.strike*12:0),208-(far?5:0)];bone(out,p.LEG,palette,hip,knee,22);bone(out,p.LEG,palette,knee,plus(foot,[0,-4]),22);draw('FOOT',plus(foot,[0,-1]));}
  }
  faceAnchor=plus(head,rotate([-11,-7],g.load*7-g.strike*10+g.collapse*24));
  contact=plus(plus(head,[-17,7]),rotate([-27,6],-12-g.load*12+g.strike*30));
 }else if(asset.startsWith('WYVERN')){
  const hips=at(153,177),neck=plus(hips,[-13,-10]),head=plus(hips,[-43-g.strike*11,-48+g.head+g.load*4+g.strike*17]);
  draw('TAIL',plus(hips,[26,-4]),-20+g.load*4-g.strike*8-g.collapse*12);
  draw('WING',plus(hips,[-7,-43]),-27-g.wing*.7, -.78,large?1.12:1);
  const rear:Point=[183,208],front:Point=[137-g.strike*12,208];bone(out,p.LEG,palette,plus(hips,[18,5]),at(179,195),23);bone(out,p.LEG,palette,at(179,195),plus(rear,[0,-5]),23,.55);draw('FOOT',plus(rear,[0,-1]));
  draw('BODY',hips,g.lean,large?1.1:1,1);draw('NECK',neck,g.lean*.5-g.load*5+g.strike*12);
  bone(out,p.LEG,palette,plus(hips,[-4,8]),at(139,195),23);bone(out,p.LEG,palette,at(139,195),plus(front,[0,-5]),23,.55);draw('FOOT',plus(front,[0,-1]));
  draw('WING',plus(hips,[7,-38]),12+g.wing,large?1.08:1,large?1.12:1);
  draw('HEAD',head,-g.load*13+g.strike*11+g.collapse*28);draw('HORN',plus(head,[0,-20]),-12-g.load*4+g.collapse*22);
  if(large){draw('SPINE',plus(hips,[8,-58]),g.lean);draw('HORN',plus(head,[10,-14]),8);draw('SPINE',plus(hips,[40,-2]),55, .68,.68);}
  faceAnchor=plus(head,rotate([-12,-12],-g.load*13+g.strike*11+g.collapse*28));
  contact=plus(head,rotate([-39,-6],-g.load*13+g.strike*11+g.collapse*28));
 }else if(asset.startsWith('SKELETON')){
  const c=g.collapse,hips=at(145,180+c*12),head=plus(hips,[-9-g.load*3+g.strike*2,-41+g.head+c*30]),shoulder=plus(hips,[-10,-23]),arm=solveArm(shoulder,plus(hips,[-23+g.load*16-g.strike*10,-15-g.load*12-g.strike*2]));
  const rear:Point=[164,208],front:Point=[121-g.strike*7,208];
  bone(out,p.BONE,palette,plus(hips,[7,4]),[157+c*10,195],18);bone(out,p.BONE,palette,[157+c*10,195],[164,203],18);draw('FOOT',plus(rear,[0,-1]));
  draw('CLOAK',plus(hips,[9,-28]),g.lean+c*35);
  draw('SWORD',plus(arm.hand,[c*15,c*9]),-8+g.load*68-g.strike*106-c*25);
  bone(out,p.BONE,palette,plus(hips,[-8,5]),[132-c*12,195],18);bone(out,p.BONE,palette,[132-c*12,195],[front[0],203],18);draw('FOOT',plus(front,[0,-1]));
  draw('RIBS',plus(hips,[0,-6+c*3]),g.lean-c*47);draw('PELVIS',plus(hips,[0,6]),c*25);draw('SKULL',head,g.lean*.4-g.load*5+g.strike*7-c*65);
  bone(out,p.BONE,palette,shoulder,arm.elbow,18);bone(out,p.BONE,palette,arm.elbow,arm.hand,18);draw('HAND',arm.hand);
  const spare=plus(hips,[16+c*12,-5+c*8]);bone(out,p.BONE,palette,plus(hips,[12,-22]),spare,18);draw('HAND',spare,30);
  if(large)draw('HELM',plus(head,[0,-9]),g.lean*.4-c*65);
  faceAnchor=plus(head,rotate([-7,-12],g.lean*.4-g.load*5+g.strike*7-c*65));
  contact=plus(arm.hand,rotate([-3,-63],-8+g.load*68-g.strike*106));
 }else if(asset.startsWith('WRAITH')){
  const c=g.collapse,body=at(147,124-c*9),head=plus(body,[-8-g.load*3-g.strike*28,-15+g.head-g.strike*8-c*16]),shoulder=plus(body,[-13,-1]),hand=plus(body,[-32+g.load*12-g.strike*27-c*13,12-g.load*11+g.strike*3-c*18]);
  draw('WISP',plus(body,[26+c*17,40-c*23]),-14-g.wing*.4-c*25,.8,.8);
  draw('SLEEVE',plus(body,[13,-1]),24-g.load*13+c*34,1,1);draw('CLAW',plus(body,[36,18-c*16]),30+c*55,.8,.8);
  draw('ROBE',plus(body,[-g.strike*20,-g.strike*5]),g.lean*.6-c*14,large?1.12:1,(large?1.08:1)*(1-c*.42));
  draw('WISP',plus(body,[-15-c*18,55-c*14]),-8+g.wing*.3+c*30);
  bone(out,p.SLEEVE,palette,shoulder,plus(hand,[9,-1]),24);draw('CLAW',hand,-g.load*14+g.strike*9-c*40);
  draw('HOOD',head,g.lean*.5-g.load*6+g.strike*5-c*18);
  if(large){draw('CROWN',plus(head,[0,-24]),g.lean*.5-c*18);draw('WISP',plus(body,[27,30-c*30]),-28-c*25,1.2,1.1);}
  faceAnchor=plus(head,rotate([-7,-9],g.lean*.5-g.load*6+g.strike*5-c*18));
  contact=plus(hand,rotate([-15,-5],-g.load*14+g.strike*9));
 }else{
  const c=g.collapse,offset=options?.rootOffset??[0,0],root:Point=[150+offset[0],197+offset[1]],bend:Point=[151+g.dx*.4+g.load*10-g.strike*8+offset[0]*.48,175+g.dy+c*8+offset[1]*.48],head:Point=[139+g.dx+g.load*9-g.strike*16,139+g.dy+g.head-g.load*7+g.strike*13+c*32],angle=-g.load*10+g.strike*7+c*42;
  for(const dx of [-26,21])bone(out,p.STEM,palette,root,[root[0]+dx,root[1]-5],21,.72);
  for(const [x,flip]of [[190,-1],[145,1],[100,1]])draw('ROOT',[x+(flip===1?26:-26)+offset[0],193+offset[1]],0,flip,1);
  draw('LEAF',[171+offset[0],189+offset[1]],-19+g.wing*.16+c*9,-.8,.8);
  bone(out,p.STEM,palette,root,bend,21,1.15);bone(out,p.STEM,palette,bend,plus(head,[9,3]),21,large?1.4:1.2);
  draw('LEAF',plus(bend,[-3,-1]),14+g.load*10-g.strike*15+c*23);
  draw('COROLLA',plus(head,[7,-7]),angle,large?1.18:1,large?1.15:1);
  draw('LOWER',plus(head,[-2,2]),angle-7-g.load*24+g.strike*7);
  draw('UPPER',head,angle+g.load*12,large?1.08:1,large?1.08:1);
  if(large){draw('THORN',plus(bend,[17,0]),-34,-1,1);draw('THORN',[169+offset[0],190+offset[1]],20,-1,.8);}
  faceAnchor=plus(head,rotate([-13,-12],angle+g.load*12));
  contact=plus(head,rotate([(large?1.08:1)*-43,0],angle+g.load*12));

 }
 return{pixels:out.pixels,origin,width:out.width,height:out.height,contact,faceAnchor,grips:[] as Point[],gripTargets:[] as Point[],face:undefined as Point|undefined,emitter:undefined as Point|undefined,locomotion:enemyLocomotion(asset),shadow:[145+(options?.rootOffset[0]??0),208+(options?.rootOffset[1]??0),asset.startsWith('WRAITH')?24:asset.startsWith('PLANT')?49:42] as [number,number,number],feet:asset.startsWith('WRAITH')?[] as Point[]:asset.startsWith('PLANT')?[[100,208],[145,208],[190,208]].map(([x,y])=>[x+(options?.rootOffset[0]??0),y+(options?.rootOffset[1]??0)] as Point):asset.startsWith('SKELETON')?[[121-g.strike*7,208],[164,208]] as Point[]:asset.startsWith('INSECT')?[[85-g.strike*12,208],[143,208],[201,208]] as Point[]:asset.startsWith('KOBOLD')?[[118-g.strike*9,208],[164,208]] as Point[]:[[137-g.strike*12,208],[183,208]] as Point[]};
}

// Shared indexed-part drawing primitives; exporting them does not change existing rigs.
export {part as createEnemyPart,stamp as drawEnemyPart,bone as drawEnemyBone};
export type {Part as EnemyPixelPart};
