import type {BattleRenderReport} from './renderer/BattleRenderProfile.js';

type Span={name:string;startMs:number;endMs:number;detail?:Record<string,string|number>};
type Command={action:string;value:string;start:number;durationMs:number;outcome:string;spans:Span[];callbacks:{startMs:number;endMs:number;intervalMs:number}[];firstCallbackMs:number|null;hidden:boolean;truncated:boolean;render:BattleRenderReport|null};

export function localCommandProfiling(location:Pick<Location,'hostname'|'search'>,progression:boolean){
 return progression&&['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).get('commandProfile')==='1';
}

/** Local diagnostic only. Async spans include waiting; nested spans overlap. */
export class CommandPhaseProfile {
 private commands:Command[]=[];
 private active?:Command;
 private raf=0;
 private previous?:number;
 constructor(){document.addEventListener('visibilitychange',()=>{if(this.active)this.active.hidden=true;this.previous=undefined;});}
 begin(action:string,value:string){
  if(this.active)throw new Error('Command diagnostic already active');
  const command:Command={action,value,start:performance.now(),durationMs:0,outcome:'RUNNING',spans:[],callbacks:[],firstCallbackMs:null,hidden:document.hidden,truncated:false,render:null};
  this.active=command;this.previous=undefined;
  const tick=()=>{if(this.active!==command)return;const now=performance.now();if(!document.hidden){command.firstCallbackMs??=now-command.start;if(this.previous!==undefined){if(command.callbacks.length<6000)command.callbacks.push({startMs:this.previous-command.start,endMs:now-command.start,intervalMs:now-this.previous});else command.truncated=true;}this.previous=now;}else this.previous=undefined;this.raf=requestAnimationFrame(tick);};
  this.raf=requestAnimationFrame(tick);
 }
 span(name:string,detail?:Span['detail']){
  const command=this.active,start=performance.now();let ended=false;
  return()=>{if(ended||!command)return;ended=true;if(command.spans.length<12000)command.spans.push({name,startMs:start-command.start,endMs:performance.now()-command.start,...(detail?{detail}:{})});else command.truncated=true;};
 }
 finish(outcome:string,render:BattleRenderReport|null){
  cancelAnimationFrame(this.raf);const command=this.active;this.active=undefined;if(!command)return;
  command.durationMs=performance.now()-command.start;command.outcome=outcome;command.render=render;this.commands.push(command);if(this.commands.length>32)this.commands.shift();
 }
 read(){return structuredClone({version:'local-command-profile-1',scope:'LOCAL_DIAGNOSTIC_ASYNC_WALL_AND_FRAME_CPU',nestedSpans:true,timerOverheadIncluded:true,physicalDeviceEvidence:false,commands:this.commands});}
}
