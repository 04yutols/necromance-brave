import {CardinalFloorScaler as Scale,CardinalProgressionRules as Growth,CardinalSwordSkillRules as Skills,WEAPON_ROTATION_TABLE,config} from '../../packages/cardinal-engine/dist/index.js';
import {createActor} from '../../packages/core-runtime/dist/index.js';
export function growthReadiness(floor,sealed,party){
 const rules=config.reachableCombatRules.auditGrowthWeights,cap=Scale.computeFloorSnapshot(floor),levelCap=sealed?cap.levelCapMax:cap.levelCapInitial;
 if(!Array.isArray(party)||party.length!==4)throw new Error('Growth scoring requires four actors');
 const mean=fn=>party.reduce((n,a)=>n+fn(a),0)/party.length;
 const parts={
  level:mean(a=>Math.min(1,a.level/levelCap)),
  attack:mean(a=>{const meta=WEAPON_ROTATION_TABLE.find(w=>w.code===a.weaponType);if(!meta)throw new Error('Unknown audit weapon');const ref=createActor(a.role,a.role,levelCap,Growth.expectedStats(a.role,levelCap),Scale.getWeaponAtk(floor,'RARE',rules.referenceWeaponPlus,meta.typeAtkMod));return Math.min(2,a.atk/ref.atk);}),
  weaponProficiency:mean(a=>Math.min(1,a.proficiency/cap.proficiencyCap)),
  skillMastery:mean(a=>{const values=Skills.forWeapon(a.weaponType).filter(s=>s.unlockProf<=a.proficiency).map(s=>a.skillMastery?.[s.skillId]??0).sort((a,b)=>b-a).slice(0,3);return values.reduce((n,v)=>n+v,0)/(3*cap.proficiencyCap);}),
  tankVitality:(()=>{const a=party.find(a=>a.role==='TANK');if(!a)throw new Error('Growth scoring requires a tank');return Math.min(2,a.stats.VIT/Growth.expectedStats('TANK',levelCap).VIT);})(),
 };
 if(Object.values(parts).some(v=>!Number.isFinite(v)||v<0))throw new Error('Invalid growth score');
 const score=Object.entries(rules.scoreWeightsBps).reduce((n,[key,bps])=>n+parts[key]*bps/10000,0);
 return{score,parts};
}
export function weightedGrowthProfiles(floor,sealed,inputs){
 if(!Array.isArray(inputs)||![1,3].includes(inputs.length)||new Set(inputs.map(p=>p.account)).size!==inputs.length)throw new Error('Expected one diagnostic party or three distinct growth parties');
 const sorted=inputs.map(p=>({account:p.account,...growthReadiness(floor,sealed,p.party)})).sort((a,b)=>a.score-b.score||a.account-b.account);
 const rules=config.reachableCombatRules.auditGrowthWeights,grades=['LOWER','MIDDLE','UPPER'];
 const rows=sorted.map((p,i)=>({...p,grade:sorted.length===1?'SINGLE':grades[i],weight:sorted.length===1?1:rules.cohortWeightsBps[grades[i]]/10000}));
 // Equal scores receive equal shares of their combined rank weight.
 for(let first=0;first<rows.length;){let end=first+1;while(end<rows.length&&Math.abs(rows[end].score-rows[first].score)<1e-9)end++;if(end-first>1){const weight=rows.slice(first,end).reduce((n,r)=>n+r.weight,0)/(end-first);for(let i=first;i<end;i++){rows[i].weight=weight;rows[i].grade='TIED';}}first=end;}
 return rows;
}
