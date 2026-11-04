import {test,expect} from '@playwright/test';
import {battleFlowFixture} from '../src/BattleFlowFixture.js';
import {battlePlaybackFeedback as feedback} from '../src/renderer/BattlePlaybackFeedback.js';
const events=battleFlowFixture().batch.events;
const clip={duration:1200,clock:[[0,0],[1200,1200]] as const,impacts:[400,700],stops:[50,60]};

test('feedback keeps the chosen player command only during that action, and follows the actual actor afterwards',()=>{
 expect(feedback(events[0],clip,0,0,3,'通常攻撃')).toMatchObject({actor:'PLAYER',name:'通常攻撃',stage:'構え'});
 expect(feedback(events[1],clip,0,1,3,'通常攻撃')).toMatchObject({actor:'ALLY',name:'攻撃役の行動',description:'実行中 2 / 3 ・ 構え'});
 expect(feedback(events[2],clip,400,2,3,'通常攻撃')).toMatchObject({actor:'ENEMY',name:'敵の行動',stage:'命中'});
 expect(feedback(events[0],clip,0,3,4,'通常攻撃').name).toBe('自分の行動');
});

test('windup, hit stops, intervals, recovery and phase changes keep their own timing boundaries',()=>{
 const event=events[2];for(const[time,stage]of [[399,'構え'],[400,'命中'],[450,'命中'],[451,'連撃'],[699,'連撃'],[700,'命中'],[760,'命中'],[761,'戻り'],[1200,'戻り']] as const)expect(feedback(event,clip,time,0,1).stage).toBe(stage);
 for(const time of [0,400,1200])expect(feedback({...event,kind:'PHASE_CHANGE'},clip,time,0,1).stage).toBe('形態変化');
});
