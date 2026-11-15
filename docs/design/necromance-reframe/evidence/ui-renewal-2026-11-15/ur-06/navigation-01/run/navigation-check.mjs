import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {resolve,relative} from 'node:path';
import {createPrototypeNavigation} from '../../../../../ui-renewal/prototype-navigation.mjs';

const fixture=JSON.parse(await readFile(process.argv[2],'utf8')),out=resolve(process.argv[3]);
if(!relative(resolve('dist/necromance-verification'),out)||relative(resolve('dist/necromance-verification'),out).startsWith('..'))throw Error('FRESH_VERIFICATION_OUTPUT_REQUIRED');
await mkdir(out);const checks=[],test=(id,fn)=>{fn();checks.push({id,passed:true});};
const nav=createPrototypeNavigation(fixture),initial=nav.snapshot(),original=JSON.stringify(fixture);
test('normal-save-and-authoring-packs-are-not-prototype-state',()=>{
 for(const sample of [{kind:'NECROMANCE'}, {...fixture,rulesetVersion:'NB-NARRATIVE-1.0.0'}, {...fixture,scope:'AUTHORING_ONLY_NOT_SAVE'}])assert.throws(()=>createPrototypeNavigation(sample),/DISPLAY_FIXTURE_REQUIRED/);
});
test('browsing-preparation-and-item-comparison-preserves-destination-and-item',()=>{
 nav.dispatch({kind:'OPEN_MAP'});nav.dispatch({kind:'SELECT_SITE',siteId:'D1_ENTRY'});nav.dispatch({kind:'OPEN_PREPARATION'});nav.dispatch({kind:'OPEN_ITEM_COMPARE',itemId:fixture.candidate.id});assert.equal(nav.snapshot().selectedSiteId,'D1_ENTRY');
 nav.dispatch({kind:'BACK'});assert.equal(nav.snapshot().view,'PREPARATION');assert.equal(nav.snapshot().selectedItemId,fixture.candidate.id);nav.dispatch({kind:'BACK'});assert.equal(nav.snapshot().view,'MAP');assert.equal(nav.snapshot().selectedSiteId,'D1_ENTRY');
});
test('unseen-or-disconnected-sites-do-not-start-an-expedition-or-consume-an-input',()=>{
 const before=nav.snapshot();assert.throws(()=>nav.dispatch({kind:'SELECT_SITE',siteId:'D1_SIDE_SHELL'}),/SITE_NOT_VISIBLE/);assert.deepEqual(nav.snapshot(),before);
 nav.dispatch({kind:'SELECT_SITE',siteId:'B0'});const self=nav.snapshot();assert.throws(()=>nav.dispatch({kind:'OPEN_PREPARATION'}),/DESTINATION_NOT_CONNECTED/);assert.deepEqual(nav.snapshot(),self);
});
test('item-disappearance-and-game-operations-are-rejected-without-partial-state',()=>{
 nav.dispatch({kind:'SELECT_SITE',siteId:'D1_ENTRY'});nav.dispatch({kind:'OPEN_PREPARATION'});const before=nav.snapshot();assert.throws(()=>nav.dispatch({kind:'OPEN_ITEM_COMPARE',itemId:'REMOVED_ITEM'}),/ITEM_NOT_PRESENT/);assert.throws(()=>nav.dispatch({kind:'DEPART'}),/PROTOTYPE_NAVIGATION_ONLY/);assert.deepEqual(nav.snapshot(),before);
});
test('navigation-keeps-resources-ownership-and-input-fixture-unchanged',()=>{
 const after=nav.snapshot();for(const key of ['resources','wallet','ownedIds'])assert.deepEqual(after[key],initial[key]);assert.equal(JSON.stringify(fixture),original);const copy=nav.snapshot();copy.wallet.col=0;assert.deepEqual(nav.snapshot().wallet,initial.wallet);
});
test('input-log-is-sequential-isolated-and-not-a-command-receipt',()=>{
 const inputs=nav.inputs();assert(inputs.every((x,i)=>x.seq===i+1));assert.equal(inputs.length,nav.snapshot().inputSeq);inputs.length=0;assert(nav.inputs().length>0);assert.equal(nav.snapshot().commandExecution,false);assert.equal(nav.snapshot().normalSaveCreated,false);assert.equal(nav.snapshot().rulesetVersion,null);
});
await writeFile(out+'/navigation-check.json',JSON.stringify({scope:'ISOLATED_NAVIGATION_NOT_COMPLETE_GAME_CYCLE_OR_RUNTIME_PASS',passed:true,checks,inputs:nav.inputs(),final:nav.snapshot(),gameRuntimeExecuted:false,normalSaveCreated:false,qualityScore:null},null,2)+'\n');
console.log(JSON.stringify({passed:true,checks:checks.length,inputs:nav.inputs().length}));
