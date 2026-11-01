import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CardinalBattleEnvironment as Environment,SeededPRNG} from '../index.js';
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('the frozen stone hall grammar replays its material identity without a caller random stream',()=>{
 const cases=[{seed:76544,floor:1,sha256:'3d6e5cd6f21ae3ceabf1871687c616e92214e6a7a6e7fe74fa441a9b80998d83'},{seed:388291,floor:7,sha256:'57d08d0910deccc5c3abf5586926be1c085bcd74f81de0a8d50b0f2ffffac864'}];
 const caller=new SeededPRNG(76544),state=caller.getState();
 for(const {seed,floor,sha256}of cases){const a=Environment.recipe({seed,floor});assert.equal(digest(a),sha256);assert.deepEqual(JSON.parse(JSON.stringify(a)),Environment.recipe({seed,floor}));}
 assert.equal(caller.getState(),state);
});

test('floor identity varies materials while preserving the quiet framing grammar',()=>{
 const hashes=new Set<string>();for(let floor=1;floor<=100;floor++){
  const r=Environment.recipe({seed:76544,floor});hashes.add(digest(r));assert.equal(r.theme,'ASHLAR_HALL');assert.ok(r.pillars.every(x=>x<40||x>344));assert.ok(r.lamps.every(x=>x<56||x>328));assert.ok(r.wall.every(s=>s.width>0&&s.height>0&&s.tone>=0&&s.tone<r.palette.wall.length));assert.ok(r.paving.every(s=>s.tone>=0&&s.tone<r.palette.floor.length));assert.deepEqual(r.light.direction,[6,3]);
 }
 assert.equal(hashes.size,100);assert.throws(()=>Environment.recipe({seed:NaN,floor:1}));assert.throws(()=>Environment.recipe({seed:1,floor:0}));
});
