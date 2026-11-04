import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewSubmittedSwitches} from '../lib/review-submitted-switches.mjs';
const report=JSON.parse(await readFile(new URL('../../docs/design/device-quality/iphone-switch-entry-first/raw/progression-device-report-8.json',import.meta.url),'utf8'));
const miss=report.records.find(r=>r.kind==='ACTION_END'&&r.action==='switch'&&r.battleObservation.resolution.switchEntries.some(e=>e.hits===0));
test('submitted zero-damage entry has actual formation, completed playback, released input and a subsequent command',()=>{const r=reviewSubmittedSwitches(report.records);assert.equal(r.verifiedCount,7);assert.equal(r.verifiedZeroDamage.length,1);assert.equal(r.verifiedZeroDamage[0].serial,99);assert.equal(r.verifiedZeroDamage[0].nextActionWhenIdle,true);});
test('accepted commands with skipped, hidden, unavailable, failed or omitted playback are not verified',()=>{for(const status of ['SKIPPED','INTERRUPTED','UNAVAILABLE','ERROR','NO_EVENTS']){const m=structuredClone(miss);m.battleObservation.playback.status=status;assert.equal(reviewSubmittedSwitches([m]).verifiedZeroDamage.length,0);}const m=structuredClone(miss);m.battleObservation.resolution.omittedEvents=1;assert.equal(reviewSubmittedSwitches([m]).verifiedCount,0);});
test('missing old observations, incorrect formation or an input lock cannot certify a completed switch',()=>{for(const change of [m=>{delete m.battleObservation.resolution.switchEntries;},m=>{m.battleObservation.resolution.switchEntries[0].frontIds=['PLAYER','TANK'];},m=>{m.after.busy=true;},m=>{m.after.save.actors.find(a=>a.id==='DPS').sp++;}]){const m=structuredClone(miss);change(m);assert.equal(reviewSubmittedSwitches([m]).verifiedCount,0);}});
