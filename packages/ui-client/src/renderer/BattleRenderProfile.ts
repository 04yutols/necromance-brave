import type {BattleVisualEvent} from '@necromance/core-runtime';

export type RenderWork='actorPixels'|'actorReference'|'actorEffects'|'enemyContact'|'enemyPixels'|'enemyEffects'|'canvasTransfer'|'hud'|'layout';
export interface RenderSample {index:number;actorId:string;kind:string;time:number;totalMs:number;work:Partial<Record<RenderWork,number>>;calls:Partial<Record<RenderWork,number>>;bookkeepingMs:number}
/** Diagnostic CPU timings only. Nested spans overlap; these are not presentation FPS. */
export class BattleRenderProfile {
 private samples:RenderSample[]=[];
 private current?:RenderSample;
 private start=0;
 private truncated=false;
 public reset(){this.samples=[];this.current=undefined;this.truncated=false;}
 public begin(index:number,event:BattleVisualEvent|undefined,time:number){this.start=performance.now();this.current={index,actorId:event?.actorId??'',kind:event?.kind??'FORMATION',time,totalMs:0,work:{},calls:{},bookkeepingMs:0};}
 public measure<T>(name:RenderWork,run:()=>T):T {
  const sample=this.current;if(!sample)return run();const start=performance.now();
  try{return run();}finally{const end=performance.now();sample.work[name]=(sample.work[name]??0)+end-start;sample.calls[name]=(sample.calls[name]??0)+1;sample.bookkeepingMs+=performance.now()-end;}
 }
 public end(){if(!this.current)return;const end=performance.now();this.current.totalMs=end-this.start;if(this.samples.length<6000)this.samples.push(this.current);else this.truncated=true;this.current=undefined;}
 public read(){return structuredClone({version:'battle-render-profile-1' as const,scope:'DIAGNOSTIC_CPU' as const,nestedSpans:true,timerOverheadIncluded:true,truncated:this.truncated,samples:this.samples});}
}
export type BattleRenderReport=ReturnType<BattleRenderProfile['read']>;
