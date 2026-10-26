import{readFile,writeFile}from'node:fs/promises';
import{CardinalFloorScaler as Scale,CardinalProgressionRules as Growth,CardinalMonsterAndSoulGenerator as G,CardinalTownEconomyGenerator as Market,CardinalSwordSkillRules as Skills,WEAPON_ROTATION_TABLE,SeededPRNG,MASTER_PROVENANCE}from'../packages/cardinal-engine/dist/index.js';
import{CombatSession,createActor,SoulEquipmentResolver,STANCES}from'../packages/core-runtime/dist/index.js';
import{combatDiagnostics as fight}from'./lib/combat-diagnostics.mjs';
import{requireMasterIntegrity}from'./lib/require-master-integrity.mjs';
requireMasterIntegrity();
const floors=process.env.VAL01_FLOORS?process.env.VAL01_FLOORS.split(',').map(Number):[1,10,11,30,50,70,75,90,100],seeds=[731,2081,9209],trials=Number(process.env.VAL01_TRIALS??20);
if(!Number.isInteger(trials)||trials<1||trials>1000||new Set(floors).size!==floors.length)throw new Error('Invalid matrix arguments');floors.forEach(f=>Scale.assertFloor(f));
const cohorts=[{id:'UNDERTRAINED',level:.6,proficiency:.4,mastery:0,lag:5,plus:0,soulRank:0,meal:undefined},{id:'DEVELOPING',level:.85,proficiency:.7,mastery:.4,lag:3,plus:5,soulRank:1,meal:'BASIC'},{id:'INVESTED',level:1,proficiency:1,mastery:.85,lag:0,plus:10,soulRank:5,meal:'PREMIUM'}],rows=[],failures=[];let encounters=0,replays=0;
function template(floor,seed,weapon,cohort,sealed){
 const cap=Scale.computeFloorSnapshot(floor),level=Math.max(1,Math.floor((sealed?cap.levelCapMax:cap.levelCapInitial)*cohort.level)),gearFloor=Math.max(1,floor-cohort.lag),stock=Market.generateTownMarketAndRecipes(gearFloor,0,seed).stock,eco=G.generateFloorEcosystem(gearFloor,seed);
 return ['PLAYER','DPS','TANK','HEAL'].map((role,i)=>{
  const type=i?['','RAPIER','MACE_2H','DAGGER'][i]:weapon,meta=WEAPON_ROTATION_TABLE.find(w=>w.code===type),item=structuredClone(stock.find(w=>w.weaponType===type&&w.rarity==='COMMON'));
  Object.assign(item,{rarity:'RARE',plusLevel:cohort.plus,maxPlusLevel:15,baseAtk:Scale.getWeaponItemBaseAtk(gearFloor,'RARE',meta.typeAtkMod),atk:Scale.getWeaponAtk(gearFloor,'RARE',cohort.plus,meta.typeAtkMod),sockets:[null,null,null]});
  const souls=cohort.soulRank?eco.souls.slice(i,i+3).map(s=>({...structuredClone(s),rank:cohort.soulRank})):[];item.sockets=item.sockets.map((_,j)=>souls[j]?.id??null);
  const actor=createActor(role,role,level,Growth.expectedStats(role,level),item.atk);actor.weaponType=type;actor.proficiency=Math.floor(cap.proficiencyCap*cohort.proficiency*10)/10;actor.skillMasteryRulesetVersion='1.0.0';actor.skillMastery=Object.fromEntries(Skills.forWeapon(type).filter(s=>s.unlockProf<=actor.proficiency).map(s=>[s.skillId,Math.floor(cap.proficiencyCap*cohort.mastery*10)/10]));actor.mealGrade=cohort.meal;
  SoulEquipmentResolver.apply(actor,item,souls);actor.hp=actor.maxHp;actor.sp=actor.maxSp;return actor;
 });
}
for(const floor of floors){for(const seed of seeds)for(const weapon of WEAPON_ROTATION_TABLE.map(w=>w.code))for(const cohort of cohorts)for(const stance of STANCES)for(const policy of['AUTO','COUNTERS'])for(const sealed of[false,true])for(const route of['FRESH','ATTRITED']){
 const row={floor,seed,weapon,cohort:cohort.id,stance,policy,sealed,route,trials,wins:0,errors:0,attritionDefeats:0,oneShots:0,knockouts:0,potionsUsed:0,actions:0,counts:0,maxBurstRatio20c:0,maxFreezeCounts:0},base=template(floor,seed,weapon,cohort,sealed),ecosystem=G.generateFloorEcosystem(floor,seed);
 for(let trial=0;trial<trials;trial++)try{
  const party=structuredClone(base),rng=new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed,floor,trial));let lost=false;
  if(route==='ATTRITED')for(const enemy of[ecosystem.monsters[0],ecosystem.monsters[4]]){const field=new CombatSession(party,enemy,0,rng);field.formation.setStance(stance);const result=fight(field,policy);encounters++;row.potionsUsed+=result.potionsUsed;if(!result.won){row.attritionDefeats++;lost=true;break;}}
  if(lost)continue;
  let session=new CombatSession(party,ecosystem.monsters[7],sealed?2:0,rng);session.formation.setStance(stance);
  if(trial===0&&weapon==='SWORD_1H'&&stance==='HATE_DIVERT'&&policy==='COUNTERS'&&route==='FRESH'){
   for(let i=0;i<4&&!session.finished;i++)session.step();const saved=structuredClone(session.snapshot()),copy=CombatSession.restore(saved);const a=fight(session,policy),b=fight(copy,policy);if(JSON.stringify(a)!==JSON.stringify(b)||JSON.stringify(session.snapshot())!==JSON.stringify(copy.snapshot()))throw new Error('Exact checkpoint replay differs');replays++; 
   const fresh=new CombatSession(structuredClone(base),ecosystem.monsters[7],sealed?2:0,new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed,floor,trial)));fresh.formation.setStance(stance);session=fresh;
  }
  const result=fight(session,policy);encounters++;row.wins+=Number(result.won);row.oneShots+=Number(result.oneShot);for(const k of['knockouts','potionsUsed','actions','counts'])row[k]+=result[k];row.maxBurstRatio20c=Math.max(row.maxBurstRatio20c,result.maxBurstRatio20c);row.maxFreezeCounts=Math.max(row.maxFreezeCounts,result.maxFreezeCounts);
 }catch(error){row.errors++;if(failures.length<20)failures.push({floor,seed,weapon,cohort:cohort.id,stance,policy,sealed,route,trial,error:String(error)});}
 rows.push({...row,winRate:row.wins/trials});
 }console.log(JSON.stringify({floor,scenarios:rows.length,encounters,errors:failures.length}));}
const report={date:new Date().toISOString(),masterDataDigest:MASTER_PROVENANCE.masterDataDigest,profile:'SYNTHETIC_ABSOLUTE_GROWTH_STRESS_NOT_NATURAL_REACHABILITY',acceptance:'TERMINATION_AND_EXACT_REPLAY_DIAGNOSTICS',floors,seeds,cohorts,trials,scenarios:rows.length,attemptedBossScenarios:rows.length*trials,encounters,replays,errors:rows.reduce((n,r)=>n+r.errors,0),failures,oneShotPolicy:'DIAGNOSTIC_ONLY_FRONT_TANK_EXPECTED',passed:rows.every(r=>r.errors===0),rows};
await writeFile('docs/verification/val01-expanded-matrix.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:report.passed,scenarios:report.scenarios,encounters,replays,errors:report.errors}));if(!report.passed)process.exitCode=1;
