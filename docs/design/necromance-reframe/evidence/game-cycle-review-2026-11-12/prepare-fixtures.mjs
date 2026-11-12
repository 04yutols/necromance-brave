import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {applyNecromanceCommand,encodeNecromanceSave,projectNecromanceCampaign} from '/Users/yuto/workspace/necromance-brave/packages/core-runtime/dist/index.js';
import {chooseOpeningAuditInput} from '/Users/yuto/workspace/necromance-brave/packages/cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
const out=process.env.NB_CYCLE_OUTPUT;if(!out)throw new Error('Fresh NB_CYCLE_OUTPUT required');await mkdir(out);
const input='/Users/yuto/workspace/necromance-brave/docs/design/necromance-reframe/evidence/uiux-review-2026-11-12-f957435/regression/necromance-opening-normal--f78be-sor-and-return-in-IndexedDB/redeployed-checkpoint.json';
let save=JSON.parse(await readFile(input,'utf8'));const commands=[];
function send(operation){const seq=(save.receipts.byProducer.CYCLE_REVIEW?.highWater??0)+1;const c={producerId:'CYCLE_REVIEW',actionSeq:seq,commandId:'CYCLE_REVIEW_'+seq,expectedRevision:save.revision,operation};save=applyNecromanceCommand(save,c).save;commands.push(c);}
async function checkpoint(name){await writeFile(out+'/'+name+'.json',encodeNecromanceSave(save));}
send({kind:'RETURN'});await checkpoint('normal-base');
send({kind:'RECOVER'});send({kind:'UPGRADE_EXECUTION',rulesetVersion:'NB-EQUIPMENT-1.0.0'});await checkpoint('equipment-base');
send({kind:'CAMPAIGN_ENTER'});if(projectNecromanceCampaign(save).canSurvey)send({kind:'CAMPAIGN_SURVEY'});send({kind:'CAMPAIGN_DESCEND'});await checkpoint('campaign-depth-2');
send({kind:'CAMPAIGN_HUNT'});
for(let i=0;i<150&&save.combat.phase!=='SETTLED';i++)send(chooseOpeningAuditInput(save));
await checkpoint('equipment-loot-pending');
for(const o of save.ownership.opportunities.filter(o=>o.choice===null))send({kind:'ACQUIRE',opportunityId:o.opportunityId,choice:'MATERIAL'});
send({kind:'CAMPAIGN_RETURN'});await checkpoint('equipment-loot-base');
await writeFile(out+'/fixture-provenance.json',JSON.stringify({scope:'CANONICAL_OPERATION_CHECKPOINTS_NOT_VISIBLE_UI_COMPLETION',input,commands,final:{version:save.rules.rulesetVersion,wallet:save.inventory.wallet,items:save.inventory.equipment.items.map(i=>({id:i.id,slot:i.slot,plus:i.plusLevel})),campaign:projectNecromanceCampaign(save)}},null,2));
console.log(JSON.stringify({outcome:save.combat.outcome,wallet:save.inventory.wallet,items:save.inventory.equipment.items.length}));
