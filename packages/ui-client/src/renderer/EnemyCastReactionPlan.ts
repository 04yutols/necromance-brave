import {CardinalEnemyCastPresentation,CardinalEnemyCastTransitions,type EnemyCastRecipe,type EnemyCastTransitionRecipe} from '@necromance/cardinal-engine';
import type {BattleViewState,BattleVisualEvent} from '@necromance/core-runtime';
export interface CastReaction {cast:EnemyCastRecipe;transition:EnemyCastTransitionRecipe;reason:'HELD'|'BREAK'|'PHASE_CHANGE'|'CLEARED'|'DEFEATED';before:BattleViewState['enemy']}
/** Read-only display classification. Released enemy actions and parries never become canceled casts. */
export function planEnemyCastReactions(before:BattleViewState,events:BattleVisualEvent[],seed:number){const out=new Map<BattleVisualEvent,CastReaction>(),casts=new CardinalEnemyCastPresentation(),transitions=new CardinalEnemyCastTransitions();let prior=before;
 for(const e of events){const intent=prior.enemy.intent,eligible=!prior.enemy.mirror&&intent&&CardinalEnemyCastPresentation.kind(prior.enemy.definition,intent.node)&&(e.kind==='ATTACK'&&prior.party.some(a=>a.id===e.actorId)||e.kind==='PHASE_CHANGE');if(eligible){const cast=casts.recipe({seed,definition:prior.enemy.definition,node:intent.node});if(CardinalEnemyCastTransitions.supports(cast)){const reason=e.after.enemy.hp<=0?'DEFEATED':e.after.enemy.intent?.node.id===intent.node.id?'HELD':(e.after.enemy.breakRemaining??0)>0?'BREAK':e.after.enemy.phase2!==prior.enemy.phase2?'PHASE_CHANGE':'CLEARED',mode=reason==='DEFEATED'?'DEFEAT':reason==='HELD'?'HOLD':'CANCEL';out.set(e,{cast,transition:transitions.recipe(cast,mode),reason,before:structuredClone(prior.enemy)});}}
  prior=e.after;
 }return out;
}
