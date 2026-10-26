import{writeFile}from'node:fs/promises';
import{CardinalSwordSkillRules as Rules,CardinalMonsterAndSoulGenerator as G,SeededPRNG,MASTER_PROVENANCE,CardinalSkillMasteryRules as MasteryRules}from'../packages/cardinal-engine/dist/index.js';
import{CombatSession,SkillMasteryManager as Mastery}from'../packages/core-runtime/dist/index.js';
import{MonteCarloCTBSimulator as Sim}from'../packages/cardinal-mcp/dist/index.js';
const errors=[];let replays=0;const skills=Rules.all(),used=new Set();
for(let i=0;i<1000;i++)try{
 const floor=i%100+1,party=Sim.expectedParty(floor),skill=skills[i%skills.length];
 for(const a of party){delete a.skillPolicy;a.proficiency=1000;Mastery.initialize(a);}party[0].weaponType=skill.weaponType;party[0].sp=party[0].maxSp=1000;party[0].skillMastery[skill.skillId]=Math.round(MasteryRules.cap(floor)*(i%5)/4*10)/10;
 const enemy=structuredClone(G.generateFloorEcosystem(floor,42).monsters[7]);if(skill.target==='SINGLE_BACK')enemy.row='BACK';
 const s=new CombatSession(party,enemy,2,new SeededPRNG(i+2026));
 s.execute(party[0],{kind:'SKILL',skillId:skill.skillId});used.add(skill.skillId);
 const copy=i%10===0?CombatSession.restore(structuredClone(s.snapshot())):undefined,result=s.run();
 if(copy){if(JSON.stringify(result)!==JSON.stringify(copy.run())||JSON.stringify(s.party)!==JSON.stringify(copy.party))throw new Error('Replay divergence');replays++;}
}catch(error){errors.push({trial:i,error:String(error)});}
const result={date:'2026-10-26',rulesetVersion:Rules.version,masteryRulesetVersion:MasteryRules.version,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,profile:'ALL_84_EXPLICIT_SKILLS_SYNTHETIC_MASTERY_AND_MODERN_AI',acceptance:'TERMINATION_AND_EXACT_REPLAY_NOT_DIFFICULTY_TARGET',trials:1000,skills:used.size,replays,errors,passed:errors.length===0&&used.size===skills.length&&replays===100};
await writeFile('docs/verification/skill-expansion-audit.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));if(!result.passed)process.exitCode=1;
