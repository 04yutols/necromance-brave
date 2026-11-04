import type {BattleVisualEvent} from '@necromance/core-runtime';
export interface BattleClipTiming {duration:number;impacts:number[];stops:number[];presentation?:'STANDARD'|'GRAND'}
export interface BattlePlaybackClip {duration:number;clock:readonly (readonly [number,number])[];impacts:number[];stops:number[]}
export const BATTLE_PLAYBACK_VERSION='battle-playback-1';
/** Display milliseconds only. Busy batches never squeeze a hit or a recovery out of existence. */
export function battlePlaybackClip(e:BattleVisualEvent,t:BattleClipTiming,speed:'NORMAL'|'FAST'='NORMAL',heavyMotion=false):BattlePlaybackClip{
 if(!Number.isFinite(t.duration)||t.duration<=0||!t.impacts.length||t.impacts.length!==t.stops.length||t.impacts.some((v,n)=>!Number.isFinite(v)||!Number.isFinite(t.stops[n])||v<0||v>=t.duration||n>0&&v<=t.impacts[n-1]||t.stops[n]<0||v+t.stops[n]>=(t.impacts[n+1]??t.duration)))throw new RangeError('Invalid battle display timing');
 const enemy=!!e.enemyAction,heavy=e.weight==='HEAVY'||heavyMotion,ordinary=e.kind==='ATTACK'&&e.weight==='NORMAL'&&!e.skillId&&!heavy,rate=speed==='FAST'?.65:1,windup=(enemy?Math.min(t.presentation==='GRAND'?800:580,t.impacts[0]):heavy?460:ordinary?190:300)*rate,recovery=(enemy?(t.presentation==='GRAND'?460:340):heavy?370:ordinary?220:280)*rate,clock:[number,number][]=[[0,0]],impacts:number[]=[],stops:number[]=[];let wall=0,native=0;
 const append=(to:number,span:number)=>{if(to===native)return;wall+=Math.round(span);native=to;clock.push([wall,native]);};
 for(let n=0;n<t.impacts.length;n++){const hit=t.impacts[n];append(hit,n===0?windup:Math.max(90,(hit-native)*.85)*rate);impacts.push(wall);const stop=t.stops[n];const hold=stop?Math.max(speed==='FAST'?28:42,Math.min(88,stop)*rate):0;append(hit+stop,hold);stops.push(hold);}
 append(t.duration,e.kind==='PHASE_CHANGE'?500*rate:recovery);return{duration:wall,clock,impacts,stops};
}
export function battlePlaybackProgress(p:BattlePlaybackClip,time:number){const t=Math.max(0,Math.min(p.duration,time));for(let n=1;n<p.clock.length;n++){const[a,x]=p.clock[n-1],[b,y]=p.clock[n];if(t<=b)return(x+(y-x)*(t-a)/(b-a))/p.clock.at(-1)![1];}return 1;}
