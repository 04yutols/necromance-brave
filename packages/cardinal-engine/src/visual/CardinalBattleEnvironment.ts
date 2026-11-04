import {SeededPRNG} from '../prng/SeededPRNG.js';
import type {SpotType} from '../dungeon/CardinalDungeonDAGGenerator.js';
import {battleEnvironmentSite,type BattleEnvironmentTheme,type BattleEnvironmentSite,type BattleEnvironmentNames} from './BattleEnvironmentSite.js';

export interface BattleStone {
 x:number;y:number;width:number;height:number;tone:number;chip:number;grain:readonly number[];
}
export interface BattleFloorStone {row:number;column:number;tone:number;chip:number;grain:readonly number[]}
export interface LegacyBattleEnvironmentRecipe {
 version:'battle-environment-1';seed:number;floor:number;theme:'ASHLAR_HALL';
 palette:{void:string;mortar:string;floorMortar:string;wall:readonly string[];floor:readonly string[];edge:string;wear:string;moss:string;cloth:string;light:string};
 arch:{center:number;width:number;crown:number};
 pillars:readonly number[];lamps:readonly number[];
 light:{direction:readonly [number,number];color:string;strength:number};
 wall:readonly BattleStone[];paving:readonly BattleFloorStone[];
}
export interface BattleRockFacet {points:readonly (readonly[number,number])[];tone:number;edge:readonly (readonly[number,number])[]}
export interface BattleRoot {points:readonly (readonly[number,number])[];width:number;leaves:readonly (readonly[number,number,number])[]}
export interface FloorBattleEnvironmentRecipe extends Omit<LegacyBattleEnvironmentRecipe,'version'|'theme'> {
 version:'battle-environment-2';theme:BattleEnvironmentTheme;site:BattleEnvironmentSite;
 rocks:readonly BattleRockFacet[];roots:readonly BattleRoot[];
}
export type BattleEnvironmentRecipe=LegacyBattleEnvironmentRecipe|FloorBattleEnvironmentRecipe;

/** Presentation-only grammar. It never receives or advances a runtime random stream. */
export class CardinalBattleEnvironment {
 static readonly version='battle-environment-2' as const;
 /** Version 1 remains an exact material replay path for archived stone halls. */
 static recipe(input:{seed:number;floor:number}):LegacyBattleEnvironmentRecipe {
  if(!Number.isSafeInteger(input.seed)||!Number.isSafeInteger(input.floor)||input.floor<1)throw new RangeError('Invalid environment identity');
  const seed=input.seed>>>0,rng=new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed,input.floor,941));
  const palette=rng.pick([
   {void:'#11191e',mortar:'#1b2428',floorMortar:'#30383b',wall:['#303a3c','#354041','#394244','#2d373b'],floor:['#343c3e','#384041','#3a4242','#323b3e'],edge:'#5b635e',wear:'#74776a',moss:'#4c5b48',cloth:'#573b37',light:'#d7ae68'},
   {void:'#121b20',mortar:'#1b2529',floorMortar:'#343c3c',wall:['#343d3d','#394241','#3c4443','#30393b'],floor:['#37403f','#3b4341','#3d4542','#343e3d'],edge:'#60665b',wear:'#7a7c69',moss:'#4e5e49',cloth:'#59423a',light:'#d9b271'},
  ]);
  const grain=()=>[rng.nextInt(12,78)/100,rng.nextInt(20,75)/100,rng.nextInt(5,17)/100] as const;
  const wall:BattleStone[]=[];
  for(let row=0;row<9;row++){
   let x=-rng.nextInt(8,52);
   while(x<384){const width=rng.nextInt(47,73);wall.push({x,y:row*30,width,height:30,tone:rng.nextInt(0,3),chip:rng.nextInt(1,5),grain:grain()});x+=width;}
  }
  const paving:BattleFloorStone[]=[];
  for(let row=0;row<9;row++)for(let column=-28;column<=28;column++)paving.push({row,column,tone:rng.nextInt(0,3),chip:rng.nextInt(0,5),grain:grain()});
  return{version:'battle-environment-1',seed,floor:input.floor,theme:'ASHLAR_HALL',palette,arch:{center:rng.nextInt(182,206),width:rng.nextInt(133,147),crown:rng.nextInt(48,61)},pillars:[26,358],lamps:[48,336],light:{direction:[6,3],color:palette.light,strength:.14},wall,paving};
 }
 static forFloor(input:{seed:number;floor:number;spotId?:SpotType;names?:BattleEnvironmentNames}):FloorBattleEnvironmentRecipe {
  const site=battleEnvironmentSite(input.floor,input.spotId,input.names),base=this.recipe(input),rng=new SeededPRNG(SeededPRNG.computeDeterministicSeed(base.seed,input.floor,947));
  const rocks:BattleRockFacet[]=[],roots:BattleRoot[]=[];
  for(const side of [-1,1]){
   for(let row=0;row<6;row++){
    const x=side<0?rng.nextInt(9,30):rng.nextInt(354,375),y=row*49-9+rng.nextInt(-8,8),w=rng.nextInt(44,59),h=rng.nextInt(31,41);
    const points:readonly[number,number][]=[[x-w,y-h*.35],[x-w*.45,y-h],[x+w*.43,y-h*.82],[x+w,y-h*.12],[x+w*.85,y+h*.58],[x+w*.23,y+h],[x-w*.67,y+h*.73],[x-w,y+h*.1]];
    rocks.push({points,tone:rng.nextInt(0,3),edge:points.slice(0,4)});
   }
   for(let branch=0;branch<3;branch++){
    const mirror=(x:number)=>side<0?x:384-x,jitter=rng.nextInt(-5,5);
    const shape=branch===0?[[27,0],[14,52],[34,112],[21,182],[30,251]]:branch===1?[[17,53],[42,88],[51,141],[77,194],[68,253]]:[[33,112],[59,133],[81,166],[88,203],[108,236]];
    const points=shape.map(([x,y])=>[mirror(x+jitter),y] as const);
    const leaves=points.slice(1).map(([x,y],i)=>[x+side*rng.nextInt(-3,3),y-8,side*(i%2?1:-1)] as const);
    roots.push({points,width:branch===0?9:branch===1?5:3,leaves});
   }
  }
  let palette=base.palette;
  if(site.theme==='CAVERN')palette=site.element==='FIRE'?{...palette,void:'#171b20',mortar:'#262a2d',floorMortar:'#343b3b',wall:['#353d40','#404649','#424748','#30383e'],floor:['#3b4242','#394142','#414646','#363e41'],edge:'#646960',wear:'#76776b',moss:'#4a5750',light:'#b5a080'}:{...palette,void:'#111c23',mortar:'#203039',floorMortar:'#303d42',wall:['#2a3a43','#34434a','#39494f','#263640'],floor:['#35434a','#39474c','#3b494d','#324249'],edge:'#61746f',wear:'#718077',moss:'#465e55',light:'#85afb5'};
  if(site.theme==='OVERGROWN_RUINS')palette={...palette,void:'#111d1c',mortar:'#1c2a28',floorMortar:'#303d36',wall:['#303f38','#39483e','#3d4b40','#2b3a35'],floor:['#36443c','#3a483e','#3d4a3e','#334238'],edge:'#66735b',wear:'#7d8269',moss:'#566c47',cloth:'#464335',light:'#c4bd86'};
  return{...base,version:this.version,theme:site.theme,site,palette,light:{...base.light,color:palette.light},rocks,roots};
 }
 static generationBrief(){return{version:this.version,themes:{ASHLAR_HALL:['chipped ashlar','recessed arch','framing piers','staggered paving','iron sconces','weathered cloth'],CAVERN:['layered rock cavity','angular side outcrops','irregular bedrock','cool mineral bounce'],OVERGROWN_RUINS:['broken ashlar','exposed root trunks','hanging vines','moss pockets','weathered steps']},composition:'Keep strong contours and light at the sides. Keep the central combat plane quiet. Roots end at the back wall; no foreground branches or glowing seams across faces.',grounding:'One upper-left light direction, diffuse cast shadow and narrow foot contact. Floating bodies keep a weaker ground shadow and no false foot contact.',identity:'Resolve authored spot identity before the broad tier biome. Preserve seed, floor and spot in the recipe. Viewport determines projection only. Never use the combat PRNG.'};}
}
