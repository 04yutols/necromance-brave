import { expect, test } from '@playwright/test';
import {
  NecromanceEquipmentRules, NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  type NecromanceCue, type NecromanceEquipmentItem,
} from '@necromance/cardinal-engine';
import { acquiredDropItems, featuredDrop, finalBattleEffects, finalBattleTimings, finalDropCards, finalDropTimings, type FinalDrop } from '../src/necromance/FinalVfx.js';
import { applyNecromanceCommand, createNecromanceGame, encodeNecromanceSave, type NecromanceSave, type Operation } from '@necromance/core-runtime';
import { chooseOpeningAuditInput } from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
import { battleCommandSelector, commit, raw, restoreRecord } from './cycle-test-driver.js';

test('major VFX are selected independently of ordinary hit, dismiss, and unrelated interrupt cues', () => {
  const cue = (kind: NecromanceCue['kind'], detail?: string): NecromanceCue =>
    ({ eventId: kind+detail, actorId:'hero', targetId:'enemy', abilityId:null, kind, detail });
  expect(finalBattleEffects([
    cue('hit'), cue('interrupt','ORDINARY'), cue('form','DISMISSED'),
    cue('interrupt','BOSS_INTENT_BROKEN'), cue('form','ACTIVE'), cue('interrupt','BOSS_INTENT_BROKEN'),
  ])).toEqual(['break','demon']);
  expect(finalBattleEffects([cue('hit'),cue('form','READY'),cue('interrupt','ORDINARY')])).toEqual([]);
  expect(finalBattleTimings.break.unlock).toBe(710);
  expect(finalBattleTimings.demon.unlock).toBe(1535);
});

test('drop presentation ranks acquired equipment only, preserves every real item, and has no common lock', () => {
  const drop = (rarity: NecromanceEquipmentItem['rarity'], autoDismantled = false): FinalDrop => ({
    item:NecromanceEquipmentRules.buildItem({
      id:'F_'+rarity, slot:'WEAPON', archetype:'BASTION', rarity, depth:1,
      plusLevel:0, rulesetVersion:NECROMANCE_EQUIPMENT_STAGE2_VERSION,
    }), autoDismantled, colGained:0, remnantsGained:0,
  });
  const actual=[drop('COMMON'),drop('RARE'),drop('EPIC'),drop('FLOOR_UNIQUE',true)];
  expect(featuredDrop(actual)?.item.rarity).toBe('EPIC');
  expect(acquiredDropItems(actual)).toHaveLength(3);
  expect(finalDropCards(actual)).toContain('data-acquired-drop="F_COMMON"');
  expect(finalDropCards(actual)).toContain('data-acquired-drop="F_RARE"');
  expect(finalDropCards(actual)).not.toContain('F_FLOOR_UNIQUE');
  expect(finalDropTimings.COMMON.unlock).toBe(0);
  expect(Object.values(finalDropTimings).map(x=>x.unlock)).toEqual([0,210,420,750,1490]);
});

/** Find a real committed unique drop using the known canonical seed used by the
 * existing stage-3 equipment review. Restore the exact pre-drop checkpoint, then
 * finish via the regular browser entry point rather than injecting UI effects. */
function preUnique() {
  let save=createNecromanceGame({worldId:'STAGE2_UNIQUE_UI_46707',seed:42,rulesetVersion:NECROMANCE_EQUIPMENT_STAGE2_VERSION});
  let checkpoint: { save:NecromanceSave; op:Operation; id:string } | undefined;
  const send=(operation:Operation)=>{
    const previous=save;
    const seq=(save.receipts.byProducer.STAGE3_UI_FIXTURE?.highWater??0)+1;
    save=applyNecromanceCommand(save,{producerId:'STAGE3_UI_FIXTURE',actionSeq:seq,commandId:'STAGE3_UI_FIXTURE_'+seq,expectedRevision:save.revision,operation}).save;
    const event=save.events.outbox.find(event=>event.seq>=previous.events.nextSeq&&event.kind==='EQUIPMENT_DROPPED'&&
      (event.payload.item as {rarity?:string})?.rarity==='FLOOR_UNIQUE'&&!event.payload.autoDismantled);
    if(event&&!checkpoint)checkpoint={save:previous,op:operation,id:(event.payload.item as {id:string}).id};
  };
  const fight=(definitionId:string)=>{
    send({kind:'OPENING_ENCOUNTER',definitionId});
    for(let i=0;i<300&&save.combat&&save.combat.phase!=='SETTLED';i++)send(save.combat.phase==='AUTO_PENDING'?{kind:'ADVANCE'}:chooseOpeningAuditInput(save));
    expect(save.combat?.outcome).toBe('VICTORY');
  };
  send({kind:'OPENING_BEGIN'});
  send({kind:'OPENING_MOVE',destinationId:'D1_ENTRY'});
  fight('NBO_ENCOUNTER_FIRST');
  send({kind:'ACQUIRE',opportunityId:save.ownership.opportunities.find(o=>o.choice===null)!.opportunityId,choice:'ACQUIRE'});
  send({kind:'OPENING_MOVE',destinationId:'D1_SAFE'});
  send({kind:'RECOVER'});send({kind:'TRAIN',lessonId:'HERO'});
  send({kind:'PREPARE_TACTICS',policies:{},loadout:{hero:['NRA_HERO_BREAK','NRA_HERO_GUARD'],necromancy:'NRA_BIND',free:null}});
  send({kind:'OPENING_MOVE',destinationId:'D1_STREET'});
  send({kind:'OPENING_INVESTIGATE',investigationId:'SURVEY_STREET'});
  send({kind:'OPENING_MOVE',destinationId:'D1_GATE'});fight('NBO_ENCOUNTER_GUARDIAN');
  for(const id of ['OBSERVE_REMAINS','LOOK_AROUND','CONFIRM_PASSAGE'])send({kind:'OPENING_INVESTIGATE',investigationId:id});
  send({kind:'RETURN'});
  for(let i=0;i<6&&!checkpoint;i++){
    send({kind:'RECOVER'});send({kind:'OPENING_MOVE',destinationId:'D1_ENTRY'});fight('NBO_ENCOUNTER_WOLF_REVISIT');
    send({kind:'ACQUIRE',opportunityId:save.ownership.opportunities.find(o=>o.choice===null)!.opportunityId,choice:'MATERIAL'});send({kind:'RETURN'});
  }
  if(!checkpoint)throw new Error('Expected real unique-drop checkpoint');
  return checkpoint;
}

for(const reducedMotion of ['no-preference','reduce'] as const) {
  test(`real unique drop is presented from save settlement (${reducedMotion})`,async({page})=>{
    test.setTimeout(90_000);
    const cp=preUnique(), errors:string[]=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.emulateMedia({reducedMotion});
    await page.addInitScript(()=>{
      const phases:string[]=[];
      Object.defineProperty(window,'__finalVfxPhases',{value:phases});
      new MutationObserver(()=>{
        const root=document.querySelector('#nb-opening');
        const overlay=root?.querySelector<HTMLElement>('[data-final-vfx]');
        if(overlay){const phase=overlay.dataset.finalVfx+':'+(overlay.dataset.finalVfxPhase??'start');if(!phases.includes(phase))phases.push(phase);}
      }).observe(document,{childList:true,subtree:true,attributes:true});
    });
    await page.goto('/necromance-opening.html?legacyCampaign=1');
    await restoreRecord(page,{current:encodeNecromanceSave(cp.save),generation:cp.save.revision,backups:[],archives:[]});
    await page.reload();
    if(cp.op.kind==='ACT_TACTICAL'||cp.op.kind==='ACT'){
      await commit(page,await battleCommandSelector(page,cp.op.abilityId,cp.op.targetId));
    }
    await expect.poll(async()=>JSON.parse(await raw(page)).combat?.phase).toBe('SETTLED');
    await expect(page.locator('[data-acquired-drop][data-rarity="FLOOR_UNIQUE"]')).toBeVisible();
    await expect(page.locator('#nb-opening')).not.toHaveAttribute('data-final-vfx-locked','drop');
    const after=JSON.parse(await raw(page));
    expect(after.inventory.equipment.items.some((i:NecromanceEquipmentItem)=>i.rarity==='FLOOR_UNIQUE')).toBe(true);
    const phases=await page.evaluate(()=>Reflect.get(window,'__finalVfxPhases') as string[]);
    expect(phases.includes('drop:revealed')).toBe(reducedMotion==='no-preference');
    // Reload must keep the actual drop but never replay a committed effect.
    await page.reload();
    await expect(page.locator('[data-acquired-drop][data-rarity="FLOOR_UNIQUE"]')).toBeVisible();
    expect(await page.evaluate(()=>Reflect.get(window,'__finalVfxPhases'))).toEqual([]);
    expect(errors).toEqual([]);
  });
}
