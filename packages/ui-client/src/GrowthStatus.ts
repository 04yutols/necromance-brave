import type {GameSave} from '@necromance/core-runtime';
import {CardinalProgressionRules as Rules} from '@necromance/cardinal-engine';

export function growthStatus(save:GameSave){
 const floor=save.profile.currentActiveFloor,sealed=!!(save.floors[floor-1].milestoneFlags&2),cap=Rules.levelCap(floor,sealed),expandedCap=Rules.levelCap(floor,true);
 return{floor,cap,expandedCap,sealed,members:[save.inventory.player,...save.inventory.allies.map(a=>a.actor)].map(a=>({id:a.id,level:a.level,xp:a.experience??0,requiredXp:Rules.requiredXp(a.level),atCap:a.level>=cap}))};
}
export function growthLimitText(status:ReturnType<typeof growthStatus>,level:number){
 if(level<status.cap)return`現在のレベル上限 Lv.${status.cap}`;
 if(level===Rules.rules.maxLevel)return'最高レベルに到達しました。経験値は増えません。';
 return`現在のレベル上限 Lv.${status.cap}。${!status.sealed?`この層の中ボスを討伐するとLv.${status.expandedCap}まで解放。`:'次の層へ進むと上限が上がります。'}経験値は次のレベルの必要量の直前まで保持し、超えた分は加算されません。`;
}
