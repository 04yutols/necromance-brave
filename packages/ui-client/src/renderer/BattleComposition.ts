import type {BattleViewState,BattleViewActor} from '@necromance/core-runtime';

export interface BattleComposition {
 version:'battle-composition-2';top:number;bottom:number;depth:number;partyScale:number;partyGround:number;enemyScale:number;enemyX:number;enemyGround:number;
}
/** All distances are display pixels in the 384px stage. Enemy size never shrinks the party. */
export function battleComposition(input:{top:number;bottom:number;enemyWidth:number;enemyHeight:number;actorHeight:number}):BattleComposition{
 const top=Math.max(0,input.top),bottom=Math.max(top+70,input.bottom),room=bottom-top;
 const depth=Math.min(64,50+Math.max(0,room-210)*.2);
 // Preserve a frame around the formation instead of filling every available pixel.
 const formationHeight=input.actorHeight+82*depth/64;
 const partyScale=Math.max(.45,Math.min(.88,(room-20)/formationHeight));
 const partyGround=bottom-Math.max(10,(room-formationHeight*partyScale)*.4);
 const enemyGround=partyGround-20*partyScale;
 const enemyScale=Math.max(.25,Math.min(1.04,(enemyGround-top-12)/Math.max(1,input.enemyHeight),178/Math.max(1,input.enemyWidth)));
 return{version:'battle-composition-2',top,bottom,depth,partyScale,partyGround,enemyScale,enemyX:366-input.enemyWidth*enemyScale/2,enemyGround};
}
export function composedPartyPosition(c:BattleComposition,state:BattleViewState,actor:BattleViewActor):[number,number]{
 const group=state.party.filter(a=>a.front===actor.front),index=Math.max(0,group.findIndex(a=>a.id===actor.id));
 const lanes=actor.front?[[143,0],[160,-67],[143,-134],[160,-201]]:[[48,-14],[65,-82],[48,-150],[65,-218]],lane=lanes[index%lanes.length];
 return[lane[0],c.partyGround+lane[1]*c.partyScale*c.depth/64];
}
