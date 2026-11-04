import {writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {GameRuntime,createGameSave,CombatSession,CombatPresentationJournal} from '../packages/core-runtime/dist/index.js';
import {SeededPRNG} from '../packages/cardinal-engine/dist/index.js';
const beforeCommit='43ee9771e79bc4b43cf3057ff6bba94df62dd7c2',oldSource=execFileSync('git',['show',`${beforeCommit}:packages/core-runtime/src/combat/CombatPresentationJournal.ts`],{encoding:'utf8'}),js=ts.transpileModule(oldSource,{compilerOptions:{target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext}}).outputText,{CombatPresentationJournal:OldJournal}=await import(`data:text/javascript,${encodeURIComponent(js)}`);
let misses=0,hits=0;
for(let seed=1;seed<=1000;seed++){
 const g=new GameRuntime(createGameSave(76544));g.refreshEquipment();const c=new CombatSession(g.party,g.ecosystem.monsters[0],0,new SeededPRNG(seed),g.events);c.party[0].activePostDelay=15;c.party.forEach(a=>a.waitCount=100);c.enemy.waitCount=200;
 const old=CombatSession.restore(c.snapshot()),plain=CombatSession.restore(c.snapshot()),j=new CombatPresentationJournal(c.events),o=new OldJournal(old.events);j.begin(c);o.begin(old);const hp=c.enemy.hp;assert(c.switch(c.party[0]));assert(old.switch(old.party[0]));assert(plain.switch(plain.party[0]));const b=j.finish(),before=o.finish();assert.deepEqual(c.snapshot(),old.snapshot());assert.deepEqual(c.snapshot(),plain.snapshot());assert.equal(b.events.length,1);
 if(c.enemy.hp===hp){misses++;assert.equal(before,undefined);assert.equal(b.events[0].hits,0);}else{hits++;assert.deepEqual(b,before);}
 assert.deepEqual(c.run(),plain.run());assert.deepEqual(c.snapshot(),plain.snapshot());assert.equal(c.events.takeDeliveryErrors().length,0);j.dispose();o.dispose();
}
const folder=process.argv[2]??'docs/design/device-quality/switch-entry-observation';await mkdir(folder,{recursive:true});const review={beforeCommit,trials:1000,errors:0,misses,hits,observedAndUnobservedFullSnapshotsEqual:true,previousAndCurrentSwitchOutcomesEqual:true,landedVisualBatchesUnchanged:true,remainingHeadlessBattlesComplete:true,scope:'CONTROLLED_SWITCH_FIXTURES_NOT_WIN_RATE_CALIBRATION'};await writeFile(`${folder}/HEADLESS.json`,JSON.stringify(review,null,2)+'\n');console.log(JSON.stringify(review));
