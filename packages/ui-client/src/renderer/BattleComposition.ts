import type {BattleViewState,BattleViewActor} from '@necromance/core-runtime';

export interface BattleComposition {
 version:'battle-composition-1';top:number;bottom:number;depth:number;partyScale:number;enemyScale:number;enemyX:number;enemyGround:number;
}
/** All distances are display pixels in the 384px stage. Enemy size never shrinks the party. */
export function battleComposition(input:{top:number;bottom:number;enemyWidth:number;enemyHeight:number;actorHeight:number}):BattleComposition{
 const top=Math.max(0,input.top),bottom=Math.max(top+70,input.bottom),room=bottom-top;
 const depth=Math.min(64,50+Math.max(0,room-210)*.2);
 const partyScale=Math.max(.55,Math.min(1.28,(room-12)/(input.actorHeight+depth+2)));
 const enemyScale=Math.max(.3,Math.min(1.18,(room-22*partyScale-10)/Math.max(1,input.enemyHeight),210/Math.max(1,input.enemyWidth)));
 return{version:'battle-composition-1',top,bottom,depth,partyScale,enemyScale,enemyX:376-input.enemyWidth*enemyScale/2,enemyGround:bottom-22*partyScale};
}
export function composedPartyPosition(c:BattleComposition,state:BattleViewState,actor:BattleViewActor):[number,number]{
 const group=state.party.filter(a=>a.front===actor.front),index=Math.max(0,group.findIndex(a=>a.id===actor.id));
 const lanes=actor.front?[[155,0],[166,-58],[143,-108],[181,-158]]:[[57,-5],[64,-64],[51,-116],[68,-168]],lane=lanes[index%lanes.length];
 const spacing=actor.front?Math.max(0,c.partyScale-.8)*42:0;
 return[lane[0]-spacing,c.bottom+lane[1]*c.partyScale*c.depth/64];
}
