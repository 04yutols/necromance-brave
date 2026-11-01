import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CardinalBattleEnvironment as Environment,SeededPRNG,battleEnvironmentSite,SPOTS,getFloorContext} from '../index.js';
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('the frozen stone hall grammar replays its material identity without a caller random stream',()=>{
 const cases=[{seed:76544,floor:1,sha256:'3d6e5cd6f21ae3ceabf1871687c616e92214e6a7a6e7fe74fa441a9b80998d83'},{seed:388291,floor:7,sha256:'57d08d0910deccc5c3abf5586926be1c085bcd74f81de0a8d50b0f2ffffac864'}];
 const caller=new SeededPRNG(76544),state=caller.getState();
 for(const {seed,floor,sha256}of cases){const a=Environment.recipe({seed,floor});assert.equal(digest(a),sha256);assert.deepEqual(JSON.parse(JSON.stringify(a)),Environment.recipe({seed,floor}));}
 assert.equal(caller.getState(),state);
});

test('authored locations resolve before broad biomes and every supported floor and spot has a reproducible site',()=>{
 assert.equal(battleEnvironmentSite(1,'SPOT_04_SUB_DUNGEON').theme,'CAVERN');assert.equal(battleEnvironmentSite(1,'SPOT_04_SUB_DUNGEON').spotName,'酸性鍾乳洞');
 assert.equal(battleEnvironmentSite(3,'SPOT_04_SUB_DUNGEON').theme,'OVERGROWN_RUINS');assert.equal(battleEnvironmentSite(3,'SPOT_04_SUB_DUNGEON').spotName,'腐食根の地下神殿');
 assert.equal(battleEnvironmentSite(21).theme,'OVERGROWN_RUINS');assert.equal(battleEnvironmentSite(31).theme,'CAVERN');assert.equal(battleEnvironmentSite(51).theme,'ASHLAR_HALL');
 for(let floor=1;floor<=100;floor++)for(const spotId of SPOTS){const site=battleEnvironmentSite(floor,spotId);assert.deepEqual(site,battleEnvironmentSite(floor,spotId));assert.ok(site.spotName);assert.ok(site.tier>=1&&site.tier<=10);}
 assert.throws(()=>battleEnvironmentSite(0));assert.throws(()=>battleEnvironmentSite(101));assert.throws(()=>battleEnvironmentSite(1,'UNKNOWN' as any));
 const context=getFloorContext(3),names={floor:3,theme:'苔むした祭殿',spots:{...context.spots,subDungeon:'根に沈む地下祭殿'}};
 const r=Environment.forFloor({seed:76544,floor:3,spotId:'SPOT_04_SUB_DUNGEON',names});assert.equal(r.site.spotName,names.spots.subDungeon);assert.equal(r.site.floorTheme,names.theme);assert.equal(context.spots.subDungeon,'腐食根の地下神殿');assert.throws(()=>Environment.forFloor({seed:76544,floor:1,names}));
});

test('the three floor recipe identities survive JSON replay and keep roots behind the fighting plane',()=>{
 const cases=[{floor:1,spotId:'SPOT_02_FIELD',sha256:'fa2b7627562c712e73b6c27ac980d5734a9f7f6d3b4aecfca01a177d8497d17c'},{floor:1,spotId:'SPOT_04_SUB_DUNGEON',sha256:'36882608d085d5953804e35ea777a6d9c3d284138365b921fe7132e2ac9154e0'},{floor:3,spotId:'SPOT_04_SUB_DUNGEON',sha256:'2514c099fa29eba8565857993fbe64400f43b3f2c88aa2d39b9941330194616a'}] as const;
 for(const {sha256,...site}of cases){const r=Environment.forFloor({seed:76544,...site});assert.equal(r.version,'battle-environment-2');assert.equal(digest(r),sha256);assert.deepEqual(JSON.parse(JSON.stringify(r)),Environment.forFloor({seed:76544,...site}));assert.ok(r.roots.every(root=>root.points.every(([x,y])=>(x<=114||x>=270)&&y<=270)));}
});

test('floor identity varies materials while preserving the quiet framing grammar',()=>{
 const hashes=new Set<string>();for(let floor=1;floor<=100;floor++){
  const r=Environment.recipe({seed:76544,floor});hashes.add(digest(r));assert.equal(r.theme,'ASHLAR_HALL');assert.ok(r.pillars.every(x=>x<40||x>344));assert.ok(r.lamps.every(x=>x<56||x>328));assert.ok(r.wall.every(s=>s.width>0&&s.height>0&&s.tone>=0&&s.tone<r.palette.wall.length));assert.ok(r.paving.every(s=>s.tone>=0&&s.tone<r.palette.floor.length));assert.deepEqual(r.light.direction,[6,3]);
 }
 assert.equal(hashes.size,100);assert.throws(()=>Environment.recipe({seed:NaN,floor:1}));assert.throws(()=>Environment.recipe({seed:1,floor:0}));
});
