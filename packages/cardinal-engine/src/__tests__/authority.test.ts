import test from 'node:test';
import assert from 'node:assert/strict';
import { CardinalAuthorityRules as R, CardinalUniqueSkillSynthesizer as Synth, CardinalTelemetrySynthesizer as Gates, CardinalFloorScaler as Scale, CardinalMonsterAndSoulGenerator as G, WeaponCategory } from '../index.js';
import{readFile}from'node:fs/promises';
const weapons=[...R.rules.oneHand,...R.rules.heavy] as WeaponCategory[];
test('all 252 equipment and dominant-stat queries resolve to exactly 74 eligible authority vectors',()=>{
 let queries=0,eligible=0,rejected=0;
 for(const main of weapons)for(const sub of [...weapons,'SHIELD','EMPTY'] as const)for(const dominant of ['STR','AGI','DEX','VIT'] as const){queries++;const stats={STR:700,VIT:700,AGI:700,DEX:700};stats[dominant]=900;
  if(R.rules.oneHand.includes(main)&&R.rules.heavy.includes(sub)){assert.throws(()=>Synth.synthesizeTier2Authority(main,sub as WeaponCategory,stats));rejected++;continue;}
  const a=Synth.synthesizeTier2Authority(main,sub,stats);assert.deepEqual(a,Synth.synthesizeTier2Authority(main,sub,stats));assert.ok(a.ultimate.hitCount>=5&&a.ultimate.hitCount<=24);
  const result=Gates.trySynthesizeAuthority({floor:100,level:1000,stats,proficiencies:Object.fromEntries(weapons.map(w=>[w,1000])) as Record<WeaponCategory,number>,main,sub,tier1Count:6,flawlessLateWins:30,soloMirrorWon:true,telemetry:{FRONT_TANK:3000}});if(result.gates.every(Boolean))eligible++;
 }
 assert.equal(queries,252);assert.equal(rejected,48);assert.equal(eligible,74);
});
test('every five through twenty-four hit distribution sums exactly to its rational total',()=>{
 for(let count=5;count<=24;count++){const u=R.ultimate('TOPOLOGY_TITAN',{STR:17,VIT:10,AGI:(count-3)*120,DEX:1});assert.equal(u.hitCount,count);
  const sum=u.hitFractions.reduce((n,f)=>n+BigInt(f.numerator),0n),den=BigInt(u.hitFractions[0].denominator);assert.equal(sum*BigInt(u.totalDamageDenominator),BigInt(u.totalDamageUnits)*den);assert.ok(u.hitFractions.at(-1)!.numerator>u.hitFractions[0].numerator);
 }
 const precise=R.ultimate('TOPOLOGY_DUAL',{STR:1,VIT:0,AGI:0,DEX:0});assert.equal(precise.totalDamageMult,6.0005);
 const huge=R.ultimate('TOPOLOGY_IAI',{STR:Number.MAX_SAFE_INTEGER,VIT:0,AGI:Number.MAX_SAFE_INTEGER,DEX:Number.MAX_SAFE_INTEGER});assert.equal(huge.hitCount,24);assert.equal(huge.totalDamageMult,7.5);
});
test('all ten authority passive coefficients have explicit integer boundaries and a separate growth cap',()=>{
 for(const p of R.rules.passives){assert.equal(R.passiveBonus(p.trigger,249).bonusBps,500);assert.equal(R.passiveBonus(p.trigger,250).bonusBps,550);assert.equal(R.passiveBonus(p.trigger,2500).bonusBps,1000);assert.equal(R.passiveBonus(p.trigger,10000).bonusBps,2500);assert.equal(R.passiveBonus(p.trigger,Number.MAX_SAFE_INTEGER).bonusBps,2500);}
 assert.equal(R.passive({PARRY_MASTER:2500,CLUTCH_HP10:2500}).trigger,'CLUTCH_HP10');assert.equal(R.stats({STR:1,AGI:1,DEX:1,VIT:1})[0],'STR');assert.throws(()=>R.passiveBonus('bad',1));assert.throws(()=>R.passive({PARRY_MASTER:-1}));
});
test('element ties, canonical overrides and all one hundred floor shields follow the same rules',()=>{
 const souls=G.generateFloorEcosystem(1,42).souls.slice(0,2).map((s,i)=>({...structuredClone(s),id:`${i}`,rank:5,element:i?'ICE' as const:'FIRE' as const}));assert.equal(R.element(souls),'FIRE');assert.equal(R.element([]),'NONE');
 const s=Synth.synthesizeTier2Authority('KATANA','DAGGER',{STR:10,VIT:0,AGI:850,DEX:700},{PARRY_MASTER:2500},souls);assert.match(s.displayName,/二天一流/);assert.equal(s.element,'FIRE');assert.equal(s.passive.bonusBps,1000);
 for(let floor=1;floor<=100;floor++)assert.equal(R.shieldDef(floor),Math.floor(Scale.getWeaponAtk(floor,'RARE',0)*.65));
 assert.throws(()=>R.ultimate('TOPOLOGY_DUAL',{STR:NaN,VIT:0,AGI:0,DEX:0}));assert.throws(()=>R.topology('bad' as any,'EMPTY'));
});
test('authority reference tables reject stale coefficients and duplicate sections',async()=>{
 const{assertAuthorityTables,renderAuthorityTables}=await import(new URL('../../../../scripts/lib/authority-tables.mjs',import.meta.url).href);const spec=await readFile(new URL('../../../../docs/specs/spec07_authority_coefficients_spec.md',import.meta.url),'utf8');assert.doesNotThrow(()=>assertAuthorityTables(spec,R));assert.throws(()=>assertAuthorityTables(spec.replace(renderAuthorityTables(R).hits,'stale'),R));assert.throws(()=>assertAuthorityTables(spec+'\n<!-- BEGIN CARDINAL AUTHORITY passives -->',R));R.validate();
});
