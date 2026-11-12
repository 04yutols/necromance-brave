import { readFile,writeFile } from 'node:fs/promises';
import {applyNecromanceCommand,encodeNecromanceSave} from '/Users/yuto/workspace/necromance-brave/packages/core-runtime/dist/index.js';
const out=process.env.NB_REVIEW_OUTPUT;
if(!out||!process.env.NB_REVIEW_INPUT)throw new Error('Fresh NB_REVIEW_OUTPUT and NB_REVIEW_INPUT are required');
const {mkdir}=await import('node:fs/promises');
await mkdir(out,{recursive:false});
let save=JSON.parse(await readFile(process.env.NB_REVIEW_INPUT,'utf8'));
const ops=[];
function send(operation){const seq=(save.receipts.byProducer.REVIEW?.highWater??0)+1;save=applyNecromanceCommand(save,{producerId:'REVIEW',actionSeq:seq,expectedRevision:save.revision,commandId:'REVIEW_'+seq,operation}).save;ops.push(operation);}
send({kind:'ACT_FORM',mode:'NONE',abilityId:'NRA_HERO_DEFEND',targetId:save.identity.protagonistId,directive:null,policyChanges:{},strikeBinding:'KEEP'});
for(let i=0;i<70&&save.combat.phase!=='SETTLED';i++){
 if(save.combat.phase==='AUTO_PENDING')send({kind:'ADVANCE'});
 else send({kind:'ACT_FORM',mode:'NONE',abilityId:'NRA_HERO_ATTACK',targetId:save.combat.participants.find(p=>p.role==='ENEMY').id,directive:null,policyChanges:{},strikeBinding:'KEEP'});
}
for(const o of save.ownership.opportunities.filter(o=>o.choice===null))send({kind:'ACQUIRE',opportunityId:o.opportunityId,choice:'ACQUIRE'});
const hero=save.identity.protagonistId;
const before={location:save.expedition.location,siteId:save.expedition.siteId,resources:structuredClone(save.inventory.resourcesByOwner[hero])};
send({kind:'RETURN'});
const after={location:save.expedition.location,siteId:save.expedition.siteId,resources:structuredClone(save.inventory.resourcesByOwner[hero])};
await writeFile(out+'/recovery-probe.json',JSON.stringify({ruleset:save.rules.rulesetVersion,outcome:save.combat.outcome,before,after,operations:ops},null,2));
await writeFile(out+'/returned-save.json',encodeNecromanceSave(save));
console.log(JSON.stringify({before,after,outcome:save.combat.outcome}));
