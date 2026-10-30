import {skills,type WeaponItem,type SoulItem} from '@necromance/cardinal-engine';
import type {GameRuntime} from '@necromance/core-runtime';
import {uiEscape as esc,uiIcon} from './UIPrimitives.js';

const rarities={COMMON:'標準',MAGIC:'魔法',RARE:'希少',EPIC:'至高',FLOOR_UNIQUE:'階層固有'};
const grades={COMMON_SOUL:'通常',ELITE_SOUL:'精鋭',BOSS_UNIQUE_SOUL:'階層主'};
const elements={FIRE:'炎',ICE:'氷',BOLT:'雷',DARK:'闇'};
export interface WeaponView {type:string;rarity:string;sockets:string;sort:string}
export interface SoulView {grade:string;element:string;mount:string;sort:string}
export const defaultWeaponView=():WeaponView=>({type:'ALL',rarity:'ALL',sockets:'ALL',sort:'owned'});
export const defaultSoulView=():SoulView=>({grade:'ALL',element:'ALL',mount:'ALL',sort:'owned'});
const weaponFields={type:[['ALL','すべて'],...skills.weaponArchetypes.map(w=>[w.weaponType,w.nameJa])],rarity:[['ALL','すべて'],...Object.entries(rarities)],sockets:[['ALL','すべて'],['occupied','ソウルあり'],['empty','ソウルなし'],['available','空き枠あり']],sort:[['owned','所持順'],['attack','攻撃力が高い順'],['weight','重量が軽い順'],['floor','階層が高い順'],['plus','強化値が高い順'],['name','名前順']]};
const soulFields={grade:[['ALL','すべて'],...Object.entries(grades)],element:[['ALL','すべて'],...Object.entries(elements)],mount:[['ALL','すべて'],['mounted','憑依中'],['unmounted','未憑依']],sort:[['owned','所持順'],['rank','ランクが高い順'],['floor','階層が高い順'],['grade','等級が高い順'],['name','名前順']]};
const collator=new Intl.Collator('ja');
export function updateWeaponView(state:WeaponView,field:string,value:string):WeaponView|undefined{if(Object.hasOwn(weaponFields,field)&&weaponFields[field as keyof WeaponView].some(([id])=>id===value))return{...state,[field]:value};}
export function updateSoulView(state:SoulView,field:string,value:string):SoulView|undefined{if(Object.hasOwn(soulFields,field)&&soulFields[field as keyof SoulView].some(([id])=>id===value))return{...state,[field]:value};}
export function weaponViewActive(state:WeaponView){return state.type!=='ALL'||state.rarity!=='ALL'||state.sockets!=='ALL'||state.sort!=='owned';}
export function soulViewActive(state:SoulView){return state.grade!=='ALL'||state.element!=='ALL'||state.mount!=='ALL'||state.sort!=='owned';}
function ordered<T>(items:readonly T[],compare:(a:T,b:T)=>number){return items.map((item,index)=>({item,index})).sort((a,b)=>compare(a.item,b.item)||a.index-b.index).map(entry=>entry.item);}
/** Filter and order a new array. The source order and selected object are unchanged. */
export function weaponCollection(g:GameRuntime,state:WeaponView,id?:string,source:readonly WeaponItem[]=g.ownedPlayerWeapons()){
 const matches=source.filter(w=>(state.type==='ALL'||w.weaponType===state.type)&&(state.rarity==='ALL'||w.rarity===state.rarity)&&(state.sockets==='ALL'||state.sockets==='occupied'&&w.sockets.some(Boolean)||state.sockets==='empty'&&!w.sockets.some(Boolean)||state.sockets==='available'&&w.sockets.includes(null)));
 const items=ordered(matches,(a,b)=>state.sort==='attack'?b.atk-a.atk:state.sort==='weight'?a.weightWT-b.weightWT:state.sort==='floor'?b.floor-a.floor:state.sort==='plus'?b.plusLevel-a.plusLevel:state.sort==='name'?collator.compare(a.name,b.name):0),selected=source.find(w=>w.id===id),outside=!!selected&&!items.some(w=>w.id===id);
 return{items,entries:outside?[selected!,...items]:items,outside,total:source.length};
}
export function soulCollection(g:GameRuntime,state:SoulView,id?:string){
 const source=g.save.inventory.playerSoulInventory,mounted=new Set(g.ownedPlayerWeapons().flatMap(w=>w.sockets.filter((id):id is string=>!!id))),gradeOrder=Object.keys(grades);
 const matches=source.filter(s=>(state.grade==='ALL'||s.grade===state.grade)&&(state.element==='ALL'||s.element===state.element)&&(state.mount==='ALL'||state.mount==='mounted'&&mounted.has(s.id)||state.mount==='unmounted'&&!mounted.has(s.id)));
 const items=ordered(matches,(a,b)=>state.sort==='rank'?b.rank-a.rank:state.sort==='floor'?b.floor-a.floor:state.sort==='grade'?gradeOrder.indexOf(b.grade)-gradeOrder.indexOf(a.grade):state.sort==='name'?collator.compare(a.name,b.name):0),selected=source.find(s=>s.id===id),outside=!!selected&&!items.some(s=>s.id===id);
 return{items,entries:outside?[selected!,...items]:items,outside,total:source.length};
}
export function inventoryToggle(context:string,kind:'weapons'|'souls',active:boolean){return `<button type="button" class="ui-button inventory-toggle" id="${context}-toggle" data-inventory-toggle="${context}-filters" data-active="${active}" aria-expanded="false" aria-controls="${context}-filters" aria-label="${kind==='weapons'?'武器':'ソウル'}の絞り込み・並べ替え">${uiIcon('tactics')}</button>`;}
export function inventoryPanel(context:string,kind:'weapons'|'souls',state:WeaponView|SoulView){
 const fields=kind==='weapons'?weaponFields:soulFields,labels:Record<string,string>=kind==='weapons'?{type:'武器種',rarity:'希少度',sockets:'憑依枠',sort:'並べ替え'}:{grade:'等級',element:'属性',mount:'憑依状態',sort:'並べ替え'};
 return `<section class="inventory-panel" id="${context}-filters" data-inventory-panel hidden aria-label="${kind==='weapons'?'武器':'ソウル'}の一覧条件"><div class="inventory-fields">${Object.entries(fields).map(([field,options])=>`<label class="ui-field" for="${context}-${field}">${labels[field]}<select id="${context}-${field}" data-inventory-kind="${kind}" data-inventory-field="${field}">${options.map(([id,label])=>`<option value="${esc(id)}" ${state[field as keyof typeof state]===id?'selected':''}>${esc(label)}</option>`).join('')}</select></label>`).join('')}</div><button type="button" class="ui-button" id="${context}-reset" data-inventory-reset="${kind}">条件と並び順をリセット</button></section>`;
}
export function inventoryStatus(kind:'weapons'|'souls',count:number,total:number,outside:boolean,showCount=true){if(!showCount&&!outside&&count)return '';const name=kind==='weapons'?'武器':'ソウル',unit=kind==='weapons'?'本':'個';return `<p class="inventory-status" role="status" data-inventory-status="${kind}">${showCount?`<span>一致 ${count} / ${total}${unit}</span>`:''}${outside?`<strong>選択中の${name}は条件外です。絞り込みでは選択を変えません。</strong>`:''}${!count?`<small>条件に一致する${name}はありません。条件を変更するか、リセットしてください。</small>`:''}</p>`;}
