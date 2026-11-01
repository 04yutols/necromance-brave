import {SeededPRNG} from '../prng/SeededPRNG.js';

export interface BattleStone {
 x:number;y:number;width:number;height:number;tone:number;chip:number;grain:readonly number[];
}
export interface BattleFloorStone {row:number;column:number;tone:number;chip:number;grain:readonly number[]}
export interface BattleEnvironmentRecipe {
 version:'battle-environment-1';seed:number;floor:number;theme:'ASHLAR_HALL';
 palette:{void:string;mortar:string;floorMortar:string;wall:readonly string[];floor:readonly string[];edge:string;wear:string;moss:string;cloth:string;light:string};
 arch:{center:number;width:number;crown:number};
 pillars:readonly number[];lamps:readonly number[];
 light:{direction:readonly [number,number];color:string;strength:number};
 wall:readonly BattleStone[];paving:readonly BattleFloorStone[];
}

/** Presentation-only grammar. It never receives or advances a runtime random stream. */
export class CardinalBattleEnvironment {
 static readonly version='battle-environment-1' as const;
 static recipe(input:{seed:number;floor:number}):BattleEnvironmentRecipe {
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
  return{version:this.version,seed,floor:input.floor,theme:'ASHLAR_HALL',palette,arch:{center:rng.nextInt(182,206),width:rng.nextInt(133,147),crown:rng.nextInt(48,61)},pillars:[26,358],lamps:[48,336],light:{direction:[6,3],color:palette.light,strength:.14},wall,paving};
 }
 static generationBrief(){return{version:this.version,theme:'ASHLAR_HALL',parts:['chipped ashlar','recessed arch','framing piers','staggered paving','iron sconces','weathered cloth'],composition:'Keep strong contours and warm light at the sides. Use broad, quiet stone faces behind combatants; no central seal, floor grid, foreground debris or bright seams across their silhouettes.',grounding:'One upper-left light direction, diffuse cast shadow and narrow foot contact. Floating bodies keep a weaker ground shadow and no false foot contact.',identity:'Seed and floor select the material recipe. Viewport and party grounding determine projection only. Never use the combat PRNG.'};}
}
