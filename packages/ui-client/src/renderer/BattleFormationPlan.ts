import type {BattleViewState} from '@necromance/core-runtime';

export const BATTLE_FORMATION_VERSION='battle-formation-transition-2';
/** Use observed front flags only; the display never chooses a replacement actor. */
export function automaticFormationChanged(before:BattleViewState,after:BattleViewState){
 return before.party.some(a=>a.front&&a.hp<=0&&after.party.some(b=>b.id===a.id&&!b.front))
  &&before.party.some(a=>a.hp>0&&!a.front&&after.party.some(b=>b.id===a.id&&b.front));
}
