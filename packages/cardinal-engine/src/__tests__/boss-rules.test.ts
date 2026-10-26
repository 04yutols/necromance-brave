import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalBossRules as Rules, CardinalMonsterAndSoulGenerator as G, tier1 } from '../index.js';
import { readFile } from 'node:fs/promises';
test('boss generators preserve canonical stats and attach exact typed attacks, names and aura opcodes',()=>{
 Rules.validate();
 for(const row of tier1.floors){const b=G.generateFloorEcosystem(row.floor,42).monsters[7];assert.equal(b.hp,row.floorBoss.hp);assert.equal(b.atk,row.floorBoss.atk);assert.equal(b.def,row.floorBoss.def);assert.deepEqual(b.environmentalAura!.opcodes,row.floorBoss.gimmick.opcodes);assert.deepEqual(b.behaviorNodes.find(n=>n.execution)!.execution,row.floorBoss.phase2Ultimate.execution);assert.ok(b.behaviorNodes.some(n=>n.name===row.floorBoss.phase1Skills[1]));for(const n of b.behaviorNodes.filter(n=>n.isTelegraphedSkill))assert.ok(n.telegraphCounts>=6&&n.telegraphCounts<=8);}
});
test('boss opcode table rejects drift and repeated markers',async()=>{
 const {assertBossTable,renderBossTable}=await import(new URL('../../../../scripts/lib/boss-tables.mjs',import.meta.url).href);const spec=await readFile(new URL('../../../../docs/specs/spec06_boss_effects_and_resolution_spec.md',import.meta.url),'utf8');assert.doesNotThrow(()=>assertBossTable(spec,tier1));assert.throws(()=>assertBossTable(spec.replace(renderBossTable(tier1),'stale'),tier1));assert.throws(()=>assertBossTable(spec+'\n<!-- BEGIN CARDINAL BOSS effects -->',tier1));
});
