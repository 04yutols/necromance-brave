import {writeFile} from 'node:fs/promises';
import {CardinalFloorScaler as Scale,CardinalProgressionRules as Growth,CardinalMonsterAndSoulGenerator as Ecosystem,CardinalTownEconomyGenerator as Market,SeededPRNG,MASTER_PROVENANCE,WEAPON_ROTATION_TABLE} from '../packages/cardinal-engine/dist/index.js';
import {CombatSession,createActor,SoulEquipmentResolver,STANCES} from '../packages/core-runtime/dist/index.js';
import {requireMasterIntegrity} from './lib/require-master-integrity.mjs';
requireMasterIntegrity();
const floors=[1,2,9,10,11,20,30,50,70,75,90,100];
const seeds=[{seed:42,split:'CALIBRATION'},{seed:219,split:'VALIDATION'},{seed:17041,split:'HOLDOUT'}];
const profiles=[{id:'CURRENT_RARE_10',lag:0,souls:false},{id:'LAG_3_RARE_10',lag:3,souls:false},{id:'LAG_5_RARE_10',lag:5,souls:false},{id:'CURRENT_RARE_10_R5_SOULS',lag:0,souls:true}];
const trials=Number(process.env.AUDIT_TRIALS??100);if(!Number.isSafeInteger(trials)||trials<20||trials>1000)throw new Error('AUDIT_TRIALS must be 20..1000');
const rows=[],errors=[],replays=[];
function confidence(wins,total){const z=1.959963984540054,p=wins/total,d=1+z*z/total,c=(p+z*z/(2*total))/d,h=z*Math.sqrt(p*(1-p)/total+z*z/(4*total*total))/d;return[Math.max(0,c-h),Math.min(1,c+h)];}
function party(floor,seed,profile){
 const snapshot=Scale.computeFloorSnapshot(floor),gearFloor=Math.max(1,floor-profile.lag),stock=Market.generateTownMarketAndRecipes(gearFloor,0,seed).stock,eco=Ecosystem.generateFloorEcosystem(floor,seed);
 return ['PLAYER','DPS','TANK','HEAL'].map((role,i)=>{
  const type=['SWORD_1H','RAPIER','KATANA','DAGGER'][i],meta=WEAPON_ROTATION_TABLE.find(w=>w.code===type),weapon=structuredClone(stock.find(w=>w.weaponType===type&&w.rarity==='COMMON'));
  Object.assign(weapon,{rarity:'RARE',plusLevel:10,maxPlusLevel:15,baseAtk:Scale.getWeaponItemBaseAtk(gearFloor,'RARE',meta.typeAtkMod),atk:Scale.getWeaponAtk(gearFloor,'RARE',10,meta.typeAtkMod),sockets:[null,null,null]});
  const equippedSouls=profile.souls?eco.souls.slice(i,i+3).map(s=>({...structuredClone(s),rank:5})):[];weapon.sockets=weapon.sockets.map((_,j)=>equippedSouls[j]?.id??null);
  const actor=createActor(role,role,snapshot.levelCapMax,Growth.expectedStats(role,snapshot.levelCapMax),weapon.atk);actor.weaponType=type;actor.physicalAttr=WEAPON_ROTATION_TABLE.find(w=>w.code===type).physicalAttr;actor.proficiency=snapshot.proficiencyCap;SoulEquipmentResolver.apply(actor,weapon,equippedSouls);actor.hp=actor.maxHp;actor.sp=actor.maxSp;return actor;
 });
}
function fight(s,policy,record=false){
 let maxBurstRatio=0,maxFreezeCounts=0,steps=0;const damage=[],freeze=new Map(),base=s.status.damage.bind(s.status);
 s.status.damage=(actor,amount)=>{const hp=actor.hp;base(actor,amount);if(actor.role!=='ENEMY'&&hp>actor.hp){damage.push({id:actor.id,time:s.timeline.count,ratio:(hp-actor.hp)/actor.maxHp});while(damage.length&&damage[0].time<s.timeline.count-20)damage.shift();maxBurstRatio=Math.max(maxBurstRatio,damage.filter(e=>e.id===actor.id).reduce((n,e)=>n+e.ratio,0));}};
 const potions=s.party.reduce((n,a)=>n+a.potions.hp+a.potions.cleanse,0);
 while(!s.finished){
  if(++steps>12000)throw new Error('Battle step budget exceeded');const before=s.timeline.count,remaining=new Map(s.party.map(a=>[a.id,a.ailments.AIL_05_FREEZE?.remaining??0]));
  if(policy==='COUNTERS'&&(s.canPlayerParry||s.pauseAtCounterWindow()))s.execute(s.party[0],{kind:'PARRY'});
  else{s.step();if(policy==='COUNTERS'&&!s.finished){const outgoing=s.party.find(a=>a.hp>0&&s.formation.isFront(a)&&a.activePostDelay>=20);if(outgoing)s.switch(outgoing);}}
  const delta=s.timeline.count-before;for(const actor of s.party){const previous=freeze.get(actor.id)??0,value=remaining.get(actor.id)>0?previous+Math.min(delta,remaining.get(actor.id)):0;freeze.set(actor.id,value);maxFreezeCounts=Math.max(maxFreezeCounts,value);}
 }
 return{won:s.won,actions:s.actions,counts:s.timeline.count,parries:s.parries,switches:s.switchCount,potionsUsed:potions-s.party.reduce((n,a)=>n+a.potions.hp+a.potions.cleanse,0),knockouts:s.party.filter(a=>a.hp<=0).length,oneShot:s.oneShotRiskDetected,maxBurstRatio,maxFreezeCounts,...(record?{snapshot:s.snapshot()}: {})};
}
for(const floor of floors){
 for(const {seed,split} of seeds)for(const profile of profiles)for(const stance of STANCES)for(const policy of ['AUTO','COUNTERS'])for(const sealed of [false,true]){
  const boss=Ecosystem.generateFloorEcosystem(floor,seed).monsters[7],template=party(floor,seed,profile),result={floor,seed,split,profile:profile.id,stance,policy,sealed,trials,wins:0,errors:0,oneShots:0,potionsUsed:0,knockouts:0,actions:0,counts:0,parries:0,switches:0,maxBurstRatio20c:0,maxFreezeCounts:0};
  for(let trial=0;trial<trials;trial++)try{
   const s=new CombatSession(structuredClone(template),boss,sealed?2:0,new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed,floor,trial)));s.formation.setStance(stance);
   if(trial===0&&stance==='HATE_DIVERT'&&profile.id==='CURRENT_RARE_10'&&policy==='COUNTERS'){
    for(let i=0;i<4&&!s.finished;i++)s.step();const copy=CombatSession.restore(structuredClone(s.snapshot()));const a=fight(s,policy,true),b=fight(copy,policy,true);if(JSON.stringify(a)!==JSON.stringify(b))throw new Error('Replay differs');replays.push({floor,seed,sealed,passed:true});
    // Fresh battle below keeps the statistical sample independent of replay probes.
   }
   const current=new CombatSession(structuredClone(template),boss,sealed?2:0,new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed,floor,trial)));current.formation.setStance(stance);const out=fight(current,policy);
   result.wins+=Number(out.won);result.oneShots+=Number(out.oneShot);for(const k of ['potionsUsed','knockouts','actions','counts','parries','switches'])result[k]+=out[k];result.maxBurstRatio20c=Math.max(result.maxBurstRatio20c,out.maxBurstRatio);result.maxFreezeCounts=Math.max(result.maxFreezeCounts,out.maxFreezeCounts);
  }catch(error){result.errors++;if(errors.length<20)errors.push({floor,seed,profile:profile.id,stance,policy,sealed,trial,error:String(error)});}
  rows.push({...result,confidence95:confidence(result.wins,trials),winRate:result.wins/trials,averagePotionsUsed:result.potionsUsed/trials,averageCounts:result.counts/trials});
 }
 console.log(`Floor ${floor}: ${rows.length} scenarios recorded`);
}
const reference=rows.filter(r=>r.profile==='CURRENT_RARE_10'&&r.stance==='HATE_DIVERT'&&r.policy==='AUTO');
const outsideReferenceBands=reference.filter(r=>r.winRate<(r.sealed?.75:.15)||r.winRate>(r.sealed?.9:.3));
const report={date:new Date().toISOString(),masterDataDigest:MASTER_PROVENANCE.masterDataDigest,profile:'MAX_LEVEL_CANONICAL_EXPECTED_STATS_ACTUAL_WEAPON_TYPES_MODERN_SKILLS',scope:'REPRESENTATIVE_FLOORS_NOT_NATURAL_PROGRESSION',floors,seeds,profiles,trialsPerScenario:trials,totalBattles:rows.length*trials,replays:replays.length,errors,terminationPassed:rows.every(r=>r.errors===0),referenceBandAssessment:{reference:'CURRENT_RARE_10_HATE_DIVERT_AUTO',unsealed:[.15,.3],sealed:[.75,.9],outside:outsideReferenceBands.length,total:reference.length,statisticallyOutside:reference.filter(r=>r.confidence95[1]<(r.sealed?.75:.15)||r.confidence95[0]>(r.sealed?.9:.3)).length,passed:outsideReferenceBands.length===0},oneShotCases:rows.reduce((n,r)=>n+r.oneShots,0),maxBurstRatio20c:Math.max(...rows.map(r=>r.maxBurstRatio20c)),maxFreezeCounts:Math.max(...rows.map(r=>r.maxFreezeCounts)),rows};
await writeFile('docs/verification/val01-current-build-matrix.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({battles:report.totalBattles,replays:report.replays,terminationPassed:report.terminationPassed,outsideReferenceBands:outsideReferenceBands.length,oneShots:report.oneShotCases}));
if(!report.terminationPassed||report.oneShotCases>0||!report.referenceBandAssessment.passed)process.exitCode=1;
