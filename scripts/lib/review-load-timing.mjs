import assert from 'node:assert/strict';
const navigationFields=['startTime','duration','workerStart','fetchStart','requestStart','responseStart','responseEnd','domInteractive','domContentLoadedEventEnd','loadEventEnd'];
const resourceFields=['startTime','duration','workerStart','responseStart','responseEnd','transferSize','encodedBodySize','decodedBodySize'];
export function assertLoadTiming(report){
 const load=report.loading;assert.equal(load?.version,'battle-load-timing-1');
 for(const value of [report.loadToReadyMs,load.frameNavigationMs,load.postLoadReadyMs,load.collectionMs])assert(typeof value==='number'&&Number.isFinite(value)&&value>=0);
 assert(Math.abs(load.frameNavigationMs+load.postLoadReadyMs-report.loadToReadyMs)<1e-6);
 const entry=(value,fields)=>{assert(value&&typeof value==='object');assert(typeof value.path==='string'&&value.path.startsWith('/')&&!value.path.includes('?')&&!value.path.includes('#'));for(const key of fields)assert(value[key]===null||typeof value[key]==='number'&&Number.isFinite(value[key])&&value[key]>=0);};
 if(load.navigation!==null)entry(load.navigation,navigationFields);
 if(load.resources===null){assert.equal(load.resourceCount,null);assert.equal(load.resourcesTruncated,null);}
 else{
  assert(Array.isArray(load.resources)&&load.resources.length<=50);assert(Number.isSafeInteger(load.resourceCount)&&load.resourceCount>=load.resources.length);assert.equal(load.resourcesTruncated,load.resourceCount>50);assert.equal(load.resources.length,Math.min(load.resourceCount,50));
  for(const resource of load.resources){entry(resource,resourceFields);assert(resource.initiatorType===null||typeof resource.initiatorType==='string');}
 }
 return load;
}
