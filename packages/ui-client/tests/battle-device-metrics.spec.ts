import {test,expect} from '@playwright/test';
import {summarizeFrames} from '../src/renderer/BattleDeviceMetrics.js';

test('frame statistics use actual intervals, nearest-rank percentiles and strict slow thresholds',()=>{
 const data=[16,16,17,50,51,100].map((interval,n)=>({at:n*100,interval,phase:'HIT'})),copy=structuredClone(data),stats=summarizeFrames(data);
 expect(stats).toMatchObject({count:6,p50Ms:17,p95Ms:100,maxMs:100,over50:2});expect(stats.meanMs).toBeCloseTo(250/6);expect(data).toEqual(copy);
});
test('missing samples stay unavailable and invalid samples cannot become plausible performance scores',()=>{
 expect(summarizeFrames([])).toEqual({count:0,meanMs:null,p50Ms:null,p95Ms:null,maxMs:null,over50:0});
 for(const interval of [0,-1,NaN,Infinity])expect(()=>summarizeFrames([{at:0,interval,phase:'HIT'}])).toThrow();
 expect(()=>summarizeFrames([{at:NaN,interval:16,phase:'HIT'}])).toThrow();
});
