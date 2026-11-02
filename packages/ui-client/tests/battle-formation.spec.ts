import {test,expect} from '@playwright/test';
import {automaticFormationChanged,BATTLE_FORMATION_VERSION} from '../src/renderer/BattleFormationPlan.js';
import {battlePlaybackFeedback} from '../src/renderer/BattlePlaybackFeedback.js';
import {recoveryBattleFixture as fixture} from './fixtures/RecoveryBattleFixture.js';

test('automatic reformation uses observed KO and replacement flags without changing the journal',()=>{
 const f=fixture('ALLY_DOWN'),last=f.batch.events.at(-1)!.after,copy=JSON.stringify(f);
 expect(automaticFormationChanged(last,f.batch.after)).toBe(true);
 expect(automaticFormationChanged(f.batch.before,last)).toBe(false);
 expect(automaticFormationChanged(f.batch.after,f.batch.after)).toBe(false);
 expect(JSON.stringify(f)).toBe(copy);expect(BATTLE_FORMATION_VERSION).toBe('battle-formation-transition-2');
 // A manual swap between living actors must retain its own existing entry motion.
 const living=structuredClone(last);living.party.forEach(a=>a.hp=a.maxHp);
 expect(automaticFormationChanged(living,f.batch.after)).toBe(false);
 const noReplacement=structuredClone(f.batch.after);noReplacement.party.find(a=>a.role==='DPS')!.front=false;
 expect(automaticFormationChanged(last,noReplacement)).toBe(false);
});

test('feedback distinguishes a fully avoided attack, full parry, and mixed actual hits',()=>{
 const event=fixture('EVADE_WOLF').batch.events[0],copy=JSON.stringify(event),clip={duration:900,clock:[[0,0],[900,900]] as const,impacts:[300],stops:[50]};
 expect(battlePlaybackFeedback(event,clip,299,0,1).stage).toBe('構え');
 expect(battlePlaybackFeedback(event,clip,300,0,1).stage).toBe('回避');
 expect(battlePlaybackFeedback(event,clip,351,0,1).stage).toBe('戻り');
 const parry=structuredClone(event);parry.enemyAction!.results.forEach(r=>{r.evaded=false;r.parried=true;});
 expect(battlePlaybackFeedback(parry,clip,300,0,1).stage).toBe('受け流し');
 const mixed=fixture('ALLY_DOWN').batch.events[0];expect(mixed.enemyAction!.results.some(r=>r.evaded)).toBe(true);
 expect(battlePlaybackFeedback(mixed,clip,300,0,1).stage).toBe('命中');expect(JSON.stringify(event)).toBe(copy);
});
