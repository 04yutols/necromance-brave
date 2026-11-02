import {test,expect} from '@playwright/test';
import {BattleRenderProfile} from '../src/renderer/BattleRenderProfile.js';
import {EnemyCastScene} from '../src/renderer/EnemyCastScene.js';
import {battleFlowFixture} from '../src/BattleFlowFixture.js';
import {groupObservedEnemyEvents} from '../src/renderer/ObservedEnemyAction.js';

test('diagnostic samples bound memory, preserve thrown errors, and reset between trials',()=>{
 const p=new BattleRenderProfile();p.begin(0,undefined,16);
 expect(()=>p.measure('hud',()=>{throw new Error('test');})).toThrow('test');p.end();
 const first=p.read();expect(first.samples[0].calls.hud).toBe(1);expect(first.samples[0].time).toBe(16);
 first.samples.length=0;expect(p.read().samples).toHaveLength(1);
 for(let n=0;n<6001;n++){p.begin(0,undefined,n);p.end();}
 expect(p.read().samples).toHaveLength(6000);expect(p.read().truncated).toBe(true);
 p.reset();expect(p.read().samples).toEqual([]);expect(p.read().truncated).toBe(false);
});

test('incoming contact cache changes with projection and resets for each battle without mutating records',()=>{
 const f=battleFlowFixture('SKEL_WYVERN'),before=JSON.stringify(f),events=groupObservedEnemyEvents(f.batch.before,f.batch.events,e=>!!e.enemyAction),e=events[0],p=new BattleRenderProfile(),scene=new EnemyCastScene(76544,p),fresh=new EnemyCastScene(76544);
 scene.begin(f.batch.before,events);fresh.begin(f.batch.before,events);p.begin(0,e,0);
 const pose={x:100,width:100},a=scene.contactAdjustment(e,[240,430],294,495,.9,pose);
 expect(a).toBeTruthy();expect(scene.contactAdjustment(e,[240,430],294,495,.9,pose)).toEqual(a);
 expect(scene.contactAdjustment(e,[241,432],290,480,.7,pose)).toEqual(fresh.contactAdjustment(e,[241,432],290,480,.7,pose));
 scene.begin(f.batch.before,events);expect(scene.contactAdjustment(e,[240,430],294,495,.9,pose)).toEqual(a);p.end();
 expect(p.read().samples[0].calls.enemyContact).toBe(3);expect(JSON.stringify(f)).toBe(before);
});
