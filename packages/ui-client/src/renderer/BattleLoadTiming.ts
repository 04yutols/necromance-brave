export const BATTLE_LOAD_TIMING_VERSION='battle-load-timing-1' as const;
export const MAX_LOAD_RESOURCES=50;
type TimingSource={getEntriesByType(type:string):readonly unknown[]};
type Fields<T extends readonly string[]>={[K in T[number]]:number|null};
const navigationFields=['startTime','duration','workerStart','fetchStart','requestStart','responseStart','responseEnd','domInteractive','domContentLoadedEventEnd','loadEventEnd'] as const;
const resourceFields=['startTime','duration','workerStart','responseStart','responseEnd','transferSize','encodedBodySize','decodedBodySize'] as const;
export type LoadNavigationTiming={path:string}&Fields<typeof navigationFields>;
export type LoadResourceTiming={path:string;initiatorType:string|null}&Fields<typeof resourceFields>;
export interface BattleLoadTiming {
 version:typeof BATTLE_LOAD_TIMING_VERSION;frameNavigationMs:number|null;postLoadReadyMs:number|null;collectionMs:number|null;
 navigation:LoadNavigationTiming|null;resources:LoadResourceTiming[]|null;resourceCount:number|null;resourcesTruncated:boolean|null;
}
export const emptyLoadTiming=():BattleLoadTiming=>({version:BATTLE_LOAD_TIMING_VERSION,frameNavigationMs:null,postLoadReadyMs:null,collectionMs:null,navigation:null,resources:null,resourceCount:null,resourcesTruncated:null});
const object=(value:unknown):Record<string,unknown>=>value!==null&&typeof value==='object'?value as Record<string,unknown>:{};
const numbers=<T extends readonly string[]>(entry:Record<string,unknown>,fields:T)=>Object.fromEntries(fields.map(key=>{const value=entry[key];return[key,typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null];})) as Fields<T>;
function assetPath(value:unknown,origin:string){
 if(typeof value!=='string')return null;
 try{const url=new URL(value);return url.origin===origin&&(url.pathname.startsWith('/assets/')||url.pathname.startsWith('/pixel-studio/')||/^\/battle-flow(?:-lab\.html|-lab|-[0-9a-f]{12})\/?$/.test(url.pathname))?url.pathname:null;}catch{return null;}
}
/** Optional, read-only browser telemetry. Zero transfer bytes never imply a cache hit. */
export function readLoadPerformance(performance:TimingSource|undefined,origin:string){
 const result:Pick<BattleLoadTiming,'navigation'|'resources'|'resourceCount'|'resourcesTruncated'>={navigation:null,resources:null,resourceCount:null,resourcesTruncated:null};
 try{const entry=object(performance?.getEntriesByType('navigation')[0]),path=assetPath(entry.name,origin);if(path)result.navigation={path,...numbers(entry,navigationFields)};}catch{}
 try{
  if(!performance)return result;
  const entries=performance.getEntriesByType('resource').map(object).map(entry=>({entry,path:assetPath(entry.name,origin)})).filter(row=>row.path!==null);
  result.resourceCount=entries.length;result.resourcesTruncated=entries.length>MAX_LOAD_RESOURCES;
  result.resources=entries.slice(0,MAX_LOAD_RESOURCES).map(({entry,path})=>({path:path!,initiatorType:typeof entry.initiatorType==='string'&&entry.initiatorType?entry.initiatorType:null,...numbers(entry,resourceFields)}));
 }catch{result.resources=null;result.resourceCount=null;result.resourcesTruncated=null;}
 return result;
}
