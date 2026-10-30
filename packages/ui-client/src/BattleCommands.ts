import {CardinalSwordSkillRules as Skills} from '@necromance/cardinal-engine';
import type {CombatSession} from '@necromance/core-runtime';

/** Read-only command information; availability and costs come from the combat session. */
export function battleTarget(c:CombatSession){
 const part=c.rules?.state.targets.find(t=>t.id===c.targetId&&t.hp>0);
 return part?{id:part.id,name:part.name,row:part.row,hp:part.hp,maxHp:part.maxHp}:{id:'BODY',name:'敵本体',row:c.enemy.definition.row??'FRONT',hp:c.enemy.hp,maxHp:c.enemy.maxHp};
}
export function skillCommand(c:CombatSession,id:string,row:'FRONT'|'BACK'){
 const p=c.party.find(a=>a.role==='PLAYER')!,cost=c.skillCost(p,id),ready=c.nextActor()?.id===p.id;
 const reason=!ready?'自分の行動待ち':p.sp<cost?'SP不足':!c.canUseSkill(p,id,row)?'この対象には使えない':'';
 return{cost,sp:p.sp,usable:!reason,reason,missing:Math.max(0,cost-p.sp)};
}
export function skillAim(c:CombatSession,id:string,row:'FRONT'|'BACK'){
 const skill=Skills.find(id)!,target=battleTarget(c);
 if(skill.target==='ALL_ENEMIES')return '敵全体';
 if(['ROW_FRONT','ALL_FRONT'].includes(skill.target))return '前衛の敵全体';
 if(skill.target==='ROW_ANY')return `${row==='FRONT'?'前衛':'後衛'}の敵全体`;
 return `${target.name}（${target.row==='BACK'?'後衛':'前衛'}）`;
}
