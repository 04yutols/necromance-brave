import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sha256,canonicalJson,AuthoredFloorResolver,CardinalFloorPackage as Pack,CardinalMonsterAndSoulGenerator as G,TIER1_STORIES} from '../index.js';
function fixture(){const m=G.generateFloorEcosystem(1,42).monsters;return Pack.bakeFloorPackage(1,TIER1_STORIES[0],42,{floor:1,masterSeed:42,storyThemeTitle:'接続の確認',spotNames:['検証の街','検証の外縁','検証の前線','検証の封印機構','検証の祠','検証の迷宮'],selectedSkeletons:{fieldMobs:[m[0].skeleton,m[1].skeleton],subDungeonMob:m[2].skeleton,labyrinthMob:m[3].skeleton,eliteA:'SKEL_WOLF',eliteB:m[5].skeleton,subBoss:m[6].skeleton,floorBoss:m[7].skeleton},subDungeonCombatRule:'RULE_C_VIP_RESCUE',bossPhase2Concept:'守護者は次の構えへ移る'});}
test('portable SHA-256 matches Node for UTF-8, padding boundaries and large inputs; canonical identities ignore key order',()=>{
 for(const text of ['', 'abc', '階層の定義', ...[55,56,63,64,65,100000].map(n=>'x'.repeat(n))])assert.equal(sha256(text),createHash('sha256').update(text).digest('hex'));
 assert.equal(canonicalJson({b:2,a:1}),canonicalJson({a:1,b:2}));assert.throws(()=>canonicalJson({x:NaN}));const cycle:any={};cycle.self=cycle;assert.throws(()=>canonicalJson(cycle));
});
test('semantic settings survive canonical packaging and resolve with each account seed',()=>{
 const p=fixture(),d=AuthoredFloorResolver.fromPackage(JSON.parse(JSON.stringify(p)));assert.equal(d.intent!.subDungeonCombatRule,'RULE_C_VIP_RESCUE');assert.equal(p.masterSeed,42);
 for(const seed of [1,404,2026]){const e=AuthoredFloorResolver.ecosystem(1,seed,d);assert.equal(e.context.spots.town,'検証の街');assert.equal(e.monsters[4].skeleton,'SKEL_WOLF');assert.equal(e.monsters[7].phase2Concept,d.intent!.bossPhase2Concept);assert.deepEqual(e,Pack.compileSemanticIntent({...d.intent!,masterSeed:seed}).ecosystem);}
});
test('package import rejects changed numeric data, identity, provenance, future schema and lost semantic data',()=>{
 for(const mutate of [(p:any)=>p.ecosystem.monsters[7].hp++,(p:any)=>p.economy.stock[0].atk++,(p:any)=>p.swordSkills[0].spCost++,(p:any)=>p.floorDefinition.masterDataDigest='0'.repeat(64),(p:any)=>p.floorDefinition.definitionId='0'.repeat(64),(p:any)=>p.schemaVersion='FUTURE',(p:any)=>delete p.intent]){const p=structuredClone(fixture());mutate(p);assert.throws(()=>AuthoredFloorResolver.fromPackage(p));}
 const d=fixture().floorDefinition;assert.throws(()=>AuthoredFloorResolver.validate([d,d]));
});
