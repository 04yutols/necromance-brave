import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameSave} from '../../packages/core-runtime/dist/index.js';
import {weightedGrowthProfiles,growthReadiness} from '../lib/reachable-growth-weights.mjs';
function samples(){const s=createGameSave(99007),base=[s.inventory.player,...s.inventory.allies.map(a=>a.actor)];return [1,2,3].map(account=>({account,party:base.map(a=>({...structuredClone(a),atk:a.atk*account}))}));}
test('growth ranking weights the middle cohort and is independent of input order or battle outcomes',()=>{
 const source=samples(),before=structuredClone(source),rows=weightedGrowthProfiles(1,true,source);
 assert.deepEqual(rows.map(r=>[r.account,r.grade,r.weight]),[[1,'LOWER',.2],[2,'MIDDLE',.6],[3,'UPPER',.2]]);
 assert.equal(rows.reduce((n,r)=>n+r.weight,0),1);assert.deepEqual(weightedGrowthProfiles(1,true,[source[2],source[0],source[1]]),rows);assert.deepEqual(source,before);
 for(const s of source)for(const a of s.party){a.hp=0;a.damageTaken=1e6;}
 assert.deepEqual(weightedGrowthProfiles(1,true,source),rows);
});
test('ties share cohort mass and growth scoring includes actual skill investment and tank vitality',()=>{
 const source=samples();source[1].party=structuredClone(source[0].party);source[2].party=structuredClone(source[0].party);
 const rows=weightedGrowthProfiles(1,true,source);assert.ok(rows.every(r=>r.grade==='TIED'&&r.weight===1/3));
 const before=growthReadiness(1,true,source[0].party);source[0].party[0].skillMastery={SK_SW1_01:100};assert.ok(growthReadiness(1,true,source[0].party).score>before.score);
 const tank=source[0].party.find(a=>a.role==='TANK');tank.stats.VIT*=1.5;assert.ok(growthReadiness(1,true,source[0].party).parts.tankVitality>before.parts.tankVitality);
 assert.throws(()=>weightedGrowthProfiles(1,true,[source[0],source[0],source[2]]));
});
