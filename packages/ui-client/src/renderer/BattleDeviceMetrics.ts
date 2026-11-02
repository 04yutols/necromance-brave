export const BATTLE_DEVICE_REPORT_VERSION='battle-device-report-1';
export type ProbeSpeed='NORMAL'|'FAST'|'SKIP';
export interface FrameSample {at:number;interval:number;phase:string;index?:number;actorId?:string;time?:number}
export function summarizeFrames(samples:FrameSample[]){
 if(samples.some(s=>!Number.isFinite(s.at)||!Number.isFinite(s.interval)||s.interval<=0))throw new RangeError('Invalid frame sample');
 const sorted=samples.map(s=>s.interval).sort((a,b)=>a-b),count=sorted.length;
 if(!count)return{count:0,meanMs:null,p50Ms:null,p95Ms:null,maxMs:null,over50:0};
 const rank=(p:number)=>sorted[Math.max(0,Math.ceil(count*p)-1)];
 return{count,meanMs:sorted.reduce((a,b)=>a+b,0)/count,p50Ms:rank(.5),p95Ms:rank(.95),maxMs:sorted.at(-1)!,over50:sorted.filter(v=>v>50).length};
}
