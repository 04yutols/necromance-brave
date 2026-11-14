import {uiEscape as esc} from '../../UIPrimitives.js';
import {undeadArtworkSvg} from '../BattleArtwork.js';
export interface RosterBinderProps {
  count:number; max:number; deployed:number; limit:number; page:number; pages:number;
  slots:{id?:string;name?:string;dispersed?:boolean}[];
  cards:{id:string;name:string;species:string;level:number;hp:number;maxHp:number;sp:number;maxSp:number;policy:string;
    selected:boolean;dispersed:boolean;deployed:boolean;reason:string;speciesId:string}[];
  filtersHtml:string;detailHtml:string;
}
export class RosterBinderComponent {
  static render(p:RosterBinderProps) {
    return `<section class="nc-roster" aria-label="死霊の編成">
      <h2>主人公と死霊の編成</h2><p>所持 ${p.count} / ${p.max}体。主人公＋死霊 ${p.deployed} / ${p.limit}体。</p>
      <div class="nc-roster-slots" aria-label="出撃3枠">${p.slots.map((s,i)=>`<div><small>死霊枠 ${i+1}</small>${s.id?`<button type="button" data-roster-inspect="${esc(s.id)}">${esc(s.name??'')}${s.dispersed?' / 離散':''}</button>`:`<button type="button" data-roster-pick="${i+1}">待機個体から選ぶ</button>`}</div>`).join('')}</div>
      ${p.filtersHtml}
      <div class="nc-roster-cards" aria-label="個体の一覧">${p.cards.map(c=>`<article data-roster-card="${esc(c.id)}" data-selected="${c.selected}">
        <div class="nc-roster-art" aria-hidden="true">${undeadArtworkSvg(c.speciesId,c.dispersed?'dispersed':c.deployed?'deployed':'reserve')}</div>
        <span data-individual-state="${c.dispersed?'DISPERSED':c.deployed?'DEPLOYED':'RESERVE'}">${c.dispersed?'離散中':c.deployed?'出撃中':'待機中'}</span><strong>${esc(c.name)} <small>#${esc(c.id.slice(-6))}</small></strong><p>${esc(c.species)} / Lv.${c.level} / ${esc(c.policy)}${c.dispersed?' / 離散':''}</p>
        <p>HP ${c.hp}/${c.maxHp} / SP ${c.sp}/${c.maxSp}</p>
        <button type="button" data-roster-inspect="${esc(c.id)}">詳細と方針を確認</button>
        <button type="button" data-roster-action="${c.deployed?'remove':'add'}" data-actor-id="${esc(c.id)}" ${c.reason?'disabled aria-description="'+esc(c.reason)+'"':''}>${c.deployed?'出撃から外す':'出撃に加える'}</button>
        ${c.reason?'<small>'+esc(c.reason)+'</small>':''}</article>`).join('')||'<p>この一覧に該当する個体はいません。</p>'}</div>
      <div class="nc-roster-pager"><button type="button" data-roster-page="prev" ${p.page<=0?'disabled':''}>前の個体へ</button><span>${p.page+1} / ${p.pages}</span><button type="button" data-roster-page="next" ${p.page+1>=p.pages?'disabled':''}>次の個体へ</button></div>
      ${p.detailHtml}
    </section>`;
  }
}
