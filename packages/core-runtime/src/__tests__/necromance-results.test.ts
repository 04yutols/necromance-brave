import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonicalJson} from '@necromance/cardinal-engine';
import {decodeNecromanceSave,createNecromanceGame,applyNecromanceCommand,projectNecromanceResults,NecromanceResultsProjector} from '../index.js';
import type {NecromanceSave,Operation} from '../index.js';
const directory='../../../../docs/design/necromance-reframe/evidence/game-cycle-review-2026-11-12/preparation-fixtures-02/';
const fixture=(name:string)=>decodeNecromanceSave(JSON.parse(readFileSync(new URL(directory+name+'.json',import.meta.url),'utf8')));
function apply(s:NecromanceSave,operation:Operation){const seq=(s.receipts.byProducer.RESULTS_TEST?.highWater??0)+1;
  return applyNecromanceCommand(s,{producerId:'RESULTS_TEST',actionSeq:seq,commandId:'RESULTS_TEST_'+seq,expectedRevision:s.revision,operation}).save;}

test('cold and incremental result readers agree through safe points, body choices and return without modifying the save',()=>{
  const s=fixture('normal-base'),original=canonicalJson(s),reader=new NecromanceResultsProjector();
  let before=createNecromanceGame(s.receipts.initial);reader.read(before);
  const states=new Map([[0,before]]);
  for(const c of s.receipts.commands){const after=applyNecromanceCommand(before,c).save;reader.observe(before,after);states.set(after.revision,after);before=after;}
  const incremental=reader.read(before),cold=projectNecromanceResults(s);assert.deepEqual(incremental,cold);
  assert.equal(canonicalJson(s),original);assert.deepEqual(reader.read(before),incremental);
  const main=cold.journeys.find(j=>j.battles.length===3)!;assert.ok(main);assert.equal(main.status,'RETURNED');assert.equal(main.openingComplete,true);
  assert.equal(main.battles.filter(b=>b.body?.choice==='ACQUIRE').length,2);
  for(const journey of cold.journeys){
    const start=states.get(journey.startRevision)!,end=states.get(journey.endRevision)!;
    for(const [point,state] of [[journey.growth!.before,start],[journey.growth!.after,end]] as const){
      assert.equal(point.level,state.progression.hero.level);
      assert.equal(point.xp,state.progression.hero.xp);
    }
    assert.equal(journey.colGained-journey.colSpent,end.inventory.wallet.col-start.inventory.wallet.col);
    assert.equal(journey.remnantsGained-journey.remnantsSpent,end.inventory.wallet.researchRemnants-start.inventory.wallet.researchRemnants);
    for(const resource of journey.resources)assert.deepEqual(resource.after,end.inventory.resourcesByOwner[resource.ownerId]);
  }
});
test('result inspection, existing acknowledgements, reload and duplicate transitions do not regrant rewards',()=>{
  const save=fixture('normal-base'),view=projectNecromanceResults(save),before=canonicalJson(save.inventory);
  const resultId=save.story!.results.NBO_RETURN.resultId,ack=apply(save,{kind:'OPENING_ACKNOWLEDGE',resultId});
  assert.deepEqual(projectNecromanceResults(ack),view);assert.equal(canonicalJson(ack.inventory),before);
  const reader=new NecromanceResultsProjector();reader.read(save);reader.observe(save,save);assert.deepEqual(reader.read(save),view);
  assert.deepEqual(projectNecromanceResults(decodeNecromanceSave(canonicalJson(save))),view);
  const recovered=apply(save,{kind:'RECOVER'});assert.deepEqual(projectNecromanceResults(recovered),view);
});
test('confirmed equipment drops and ledger growth survive later equipment changes as historical results',()=>{
  const save=fixture('equipment-loot-base'),view=projectNecromanceResults(save),battle=view.lastBattle!;
  assert.equal(battle.outcome,'VICTORY');assert.equal(battle.drops.length,1);
  const dropped=battle.drops[0].item;assert.ok(save.inventory.equipment!.items.some(i=>i.id===dropped.id));
  const ledger=Object.values(save.progression.rewards).find(r=>canonicalJson(r.grants)===canonicalJson(battle.grants));assert.ok(ledger);
  assert.ok(battle.grants.some(g=>g.track==='HERO'));assert.ok(battle.grants.some(g=>g.track==='NECROMANCY'));
  const updated=apply(save,{kind:'UPGRADE_ITEM',itemId:dropped.id});
  assert.deepEqual(projectNecromanceResults(updated),view);
  assert.notDeepEqual(updated.inventory.equipment!.items.find(i=>i.id===dropped.id),dropped);
});
test('new departures create separate records and never import the preceding adventure rewards',()=>{
  const save=fixture('normal-base'),old=projectNecromanceResults(save),reader=new NecromanceResultsProjector();reader.read(save);
  const after=apply(save,{kind:'OPENING_MOVE',destinationId:'D1_ENTRY'});reader.observe(save,after);
  const view=reader.read(after);assert.equal(view.journeys.length,old.journeys.length+1);
  const current=view.journeys.at(-1)!;assert.equal(current.status,'IN_PROGRESS');assert.equal(current.colGained,0);assert.deepEqual(current.battles,[]);
  assert.deepEqual(view.journeys.slice(0,-1),old.journeys);
});
