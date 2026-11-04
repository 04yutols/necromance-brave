import {test,expect} from '@playwright/test';
import {isBattleStudyLocation} from '../src/renderer/BattleStudyNavigation.js';
const requested='https://probe.example/battle-flow-lab.html?probe=1&enemy=SKEL_WRAITH';
test('canonical study URLs accept html removal, trailing slashes and normalized defaults',()=>{
 for(const path of ['/battle-flow-lab.html?probe=1','/battle-flow-lab?probe=1','/battle-flow-lab/?probe=1'])expect(isBattleStudyLocation(requested,'https://probe.example'+path)).toBe(true);
});
test('study URL acceptance preserves origin, path and opt-in boundaries',()=>{
 for(const url of ['https://other.example/battle-flow-lab?probe=1','http://probe.example/battle-flow-lab?probe=1','https://probe.example/?probe=1','https://probe.example/battle-flow-lab','https://probe.example/battle-flow-lab-other?probe=1','https://probe.example/battle-flow-lab?probe=1&enemy=SKEL_DRAKE','https://probe.example/battle-flow-lab?probe=1&response=BREAK'])expect(isBattleStudyLocation(requested,url)).toBe(false);
});
test('release paths keep their identity and diagnostic mode through canonical redirects',()=>{
 const target='https://probe.example/battle-flow-012345abcdef.html?probe=1&profile=1';
 expect(isBattleStudyLocation(target,'https://probe.example/battle-flow-012345abcdef/?probe=1&profile=1')).toBe(true);
 for(const path of ['/battle-flow-012345abcdee?probe=1&profile=1','/battle-flow-012345abcdef?probe=1','/battle-flow-012345abcdef?probe=1&profile=0'])expect(isBattleStudyLocation(target,'https://probe.example'+path)).toBe(false);
});
