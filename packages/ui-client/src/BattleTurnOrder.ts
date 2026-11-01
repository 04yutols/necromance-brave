import type {BattleViewActor} from '@necromance/core-runtime';

/** Only role labels enter this markup; actor names and combat counts remain in the runtime. */
export function battleTurnItems(order:readonly {role:BattleViewActor['role']}[],current:'今'|'次'='次'){
 const labels={PLAYER:'自分',DPS:'DPS',TANK:'TANK',HEAL:'HEAL',ENEMY:'敵'} as const;
 return order.map((a,n)=>`<li class="${a.role==='ENEMY'?'enemy-turn':''} ${n===0?'current':''}" ${n===0?'aria-current="step"':''}><span>${n===0?current:n+1}</span><b>${labels[a.role]}</b></li>`).join('');
}
