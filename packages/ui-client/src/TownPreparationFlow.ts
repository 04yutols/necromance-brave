import type {GameRuntime} from '@necromance/core-runtime';
import {uiEscape as esc,uiIcon} from './UIPrimitives.js';

export interface EquipmentReceipt {weaponId:string;beforeName:string;afterName:string}
const n=(value:number)=>value.toLocaleString('ja-JP',{maximumFractionDigits:1});
export function returnRecordButton(id='flow-return-link',label='帰還の記録'){return `<button type="button" class="ui-button" id="${id}" data-town-return>${uiIcon('log')}<span>${label}</span></button>`;}
export function departureButton(id='flow-depart',primary=true){return `<button type="button" class="ui-button ${primary?'ui-button-primary':''}" id="${id}" data-town-depart>${uiIcon('chevron')}<span>探索先を選ぶ</span></button>`;}
export function preparationContinuation(g:GameRuntime,selectedId?:string,hasReport=false,showDeparture=true){
 const inv=g.save.inventory,w=inv.playerEquippedWeapon,selected=g.ownedPlayerWeapons().find(w=>w.id===selectedId),stored=selected&&selected.id!==w.id&&selected.id!==inv.playerOffHand?.id;
 return `<section class="town-flow ui-surface" aria-label="出撃の支度"><h2>次の探索へ</h2><p><span>装備中の主武器</span><b>${esc(w.name)} +${w.plusLevel}</b></p>${stored?`<p class="town-flow-note">${esc(selected.name)}は収納中です。持ち替える場合は、装備画面で確定してください。</p>`:''}<div>${showDeparture?departureButton():''}${hasReport?returnRecordButton():''}</div></section>`;
}
export function equipmentReceipt(g:GameRuntime,receipt:EquipmentReceipt){if(receipt.weaponId!==g.save.inventory.playerEquippedWeapon.id)return '';return `<section class="equipment-receipt" role="status" tabindex="-1"><h2>主武器を変更しました</h2><p>${esc(receipt.beforeName)} <span>→</span> <b>${esc(receipt.afterName)}</b></p>${departureButton('flow-equipped-depart')}</section>`;}
export function departureLoadout(g:GameRuntime,selectedId?:string){
 const inv=g.save.inventory,w=inv.playerEquippedWeapon,selected=g.ownedPlayerWeapons().find(w=>w.id===selectedId),stored=selected&&selected.id!==w.id&&selected.id!==inv.playerOffHand?.id;
 return `<details class="departure-loadout" ${selectedId?'open':''}><summary>出撃する装備と補給<span>現在の構成</span></summary><dl><div><dt>主武器</dt><dd>${esc(w.name)} +${w.plusLevel}</dd></div>${inv.playerOffHand?`<div><dt>副装備</dt><dd>${esc(inv.playerOffHand.name)} +${inv.playerOffHand.plusLevel}</dd></div>`:''}<div><dt>回復薬</dt><dd>${inv.player.potions.hp}個</dd></div><div><dt>万能薬</dt><dd>${inv.player.potions.cleanse}個</dd></div></dl>${stored?`<p class="town-flow-note">選択中の${esc(selected.name)}は収納中です。出撃する主武器は${esc(w.name)}です。</p>`:''}<div class="departure-party">${g.party.map(a=>`<div><b>${esc(a.name)}</b><span>HP ${n(a.hp)} / ${n(a.maxHp)}</span><small>SP ${n(a.sp)} / ${n(a.maxSp)}</small></div>`).join('')}</div><p class="ui-note">行き先を確認し、画面下の「ここへ出発」で出撃します。</p></details>`;
}
