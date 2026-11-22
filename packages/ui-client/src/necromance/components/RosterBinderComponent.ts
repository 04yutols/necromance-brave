import {uiEscape as esc} from '../../UIPrimitives.js';
import {undeadArtworkSvg} from '../BattleArtwork.js';

type State = 'DEPLOYED' | 'RESERVE' | 'DISPERSED';
export const rosterStateLabel: Record<State, string> = { DEPLOYED: '出撃中', RESERVE: '待機中', DISPERSED: '離散中' };

export interface RosterBinderProps {
  count: number;
  max: number;
  deployed: number;
  limit: number;
  page: number;
  pages: number;
  slots: ({ id: string; name: string; number: string; dispersed: boolean } | null)[];
  cards: {
    id: string; number: string; name: string; species: string; speciesId: string; level: number;
    policy: string; selected: boolean; state: State; deployed: boolean; reason: string;
  }[];
  emptyText: string;
  filtersHtml: string;
  detailHtml: string;
}
export class RosterBinderComponent {
  static render(p: RosterBinderProps) {
    return `<section class="nc-roster" aria-label="死霊の編成">
      <div class="nc-roster-line"><h2>出撃編成</h2><p>主人公 ＋ 死霊 <b>${p.deployed} / ${p.limit}</b>体</p></div>
      <div class="nc-roster-slots" role="group" aria-label="死霊の出撃枠">
        ${p.slots.map((slot,i)=>slot ?
          `<button type="button" data-roster-slot="${esc(slot.id)}" data-slot-state="${slot.dispersed?'dispersed':'filled'}">
            <small>枠 ${i+1} · ${slot.dispersed?'離散中':slot.number}</small><strong>${esc(slot.name)}</strong></button>` :
          `<button type="button" data-roster-pick="${i+1}" data-slot-state="empty" aria-label="出撃枠${i+1}の候補を見る">
            <small>枠 ${i+1}</small><strong>空き</strong></button>`).join('')}
      </div>
      <div class="nc-roster-line"><h2>所持している死霊</h2><p><b>${p.count} / ${p.max}</b>体</p></div>
      <div class="nc-roster-tools">
        ${p.filtersHtml}
        ${p.pages>1?`<div class="nc-roster-pager" aria-label="一覧のページ">
          <button type="button" data-roster-page="prev" data-roster-goto="${p.page-1}" ${p.page<=0?'disabled':''}>前へ</button>
          <span aria-live="polite">${p.page+1} / ${p.pages}</span>
          <button type="button" data-roster-page="next" data-roster-goto="${p.page+1}" ${p.page+1>=p.pages?'disabled':''}>次へ</button>
        </div>`:''}
      </div>
      <div class="nc-roster-cards" aria-label="個体の一覧">${p.cards.map(card=>`
        <article data-roster-card="${esc(card.id)}" data-selected="${card.selected}">
          <button type="button" class="nc-roster-entry" data-roster-inspect="${esc(card.id)}"
            aria-label="${esc(card.name)}、個体 ${card.number}の詳細と方針" aria-controls="nc-roster-individual">
            <span class="nc-roster-art" aria-hidden="true">${undeadArtworkSvg(card.speciesId,card.state.toLowerCase() as Lowercase<State>)}</span>
            <span class="nc-roster-entry-text">
              <strong>${esc(card.name)} <small>${card.number}</small></strong>
              <small>${esc(card.species)} · Lv.${card.level}</small>
              <small><span data-individual-state="${card.state}">${rosterStateLabel[card.state]}</span> · ${esc(card.policy)}</small>
            </span>
          </button>
          <button type="button" data-roster-action="${card.deployed?'remove':'add'}" data-actor-id="${esc(card.id)}"${card.reason?
            ' disabled aria-describedby="nc-roster-block-'+esc(card.id)+'"':''}>${card.deployed?'出撃から外す':'出撃に加える'}</button>
          ${card.reason?`<small class="nc-roster-block" id="nc-roster-block-${esc(card.id)}">${esc(card.reason)}</small>`:''}
        </article>`).join('')||`<p class="nc-roster-empty">${esc(p.emptyText)}</p>`}</div>
      ${p.detailHtml}
    </section>`;
  }
}
