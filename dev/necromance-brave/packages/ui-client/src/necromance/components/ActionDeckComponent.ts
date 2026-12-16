import { adoptedSkillIconImg } from '../SkillIconCatalog.js';
import {uiEscape as esc} from '../../UIPrimitives.js';

export type ActionCardKind = 'normal' | 'spell' | 'tactic' | 'demon';
export interface ActionCardItem {
  id: string; commandId: string; title: string; costLabel?: string;
  kind: ActionCardKind; selected?: boolean; disabled?: boolean; reason?: string; spCost?: number;
  description?: string; shortDescription?: string; targetLabel?: string; waitLabel?: string;
  chooseTarget?: boolean; reserved?: boolean; tierLabel?: string; basisLabel?: string;
}
export interface ActionDeckProps {
  isCommandStop: boolean; isDemonAwakened?: boolean; canDemonAwaken?: boolean;
  cards: ActionCardItem[];
  primaryCta?: {id:string; label:string; commandId?:string; disabled?:boolean; reason?:string; kind?:'attack'|'confirm'|'advance'};
  cueText?: string; retreatAvailable?: boolean; detailHtml?: string; commandHelp?: string;
  showNotes?: boolean; compact?: boolean;
}

/** Commands execute their registered Operation; navigation never commits a turn. */
export class ActionDeckComponent {
  static render(props:ActionDeckProps) {
    const primary=props.primaryCta;
    return `<section class="nc-command-deck" aria-label="戦闘の操作" data-command-stop="${props.isCommandStop}">
      ${props.detailHtml ?? `${props.compact ? '' : `<p class="nc-command-help">${esc(props.commandHelp??'技を押すと実行します。敵と死霊の手番は自動で進みます。')}</p>`}
        <div class="nc-command-cards" aria-label="主人公の行動">${props.cards.map(c=>`
          <button type="button" class="nb-action-card nc-command-card" data-skill-kind="${c.kind}" ${c.chooseTarget ? `data-battle-target-skill="${esc(c.id)}"` : `data-command="${esc(c.commandId)}"`}
            ${c.reserved ? 'data-interrupt-reserved="true"' : ''} ${c.disabled?'disabled aria-description="'+esc(c.reason??'使用不可')+'"':''}>
            <strong>${adoptedSkillIconImg(c.id)}${esc(c.title)}</strong>${c.reserved ? '<span class="nc-interrupt-reserved">割り込み予約中</span>' : ''}${c.tierLabel ? `<span class="nc-command-tier" data-skill-tier="${esc(c.tierLabel)}">${esc(c.tierLabel)}</span>` : ''}<span>${esc(c.costLabel??'SP '+(c.spCost??0))} / ${esc(c.targetLabel??'')}</span>
            ${c.reason?'<small class="nc-command-reason">'+esc(c.reason)+'</small>':''}${props.compact ? c.shortDescription ? `<small class="nc-command-description">${esc(c.shortDescription)}</small>` : '' : `<small>${esc(c.waitLabel??'')}</small>`}
          </button>`).join('')}</div>${props.showNotes === false ? '' : `<details class="nc-technique-notes"><summary>技の効果を詳しく読む</summary>${props.cards.map(c=>'<section><h3>'+esc(c.title)+'</h3>'+(c.tierLabel||c.basisLabel?'<p>'+esc([c.tierLabel,c.basisLabel].filter(Boolean).join(' · '))+'</p>':'')+'<p>'+esc(c.description??'')+'</p><p>'+esc(c.costLabel??'')+' / '+esc(c.targetLabel??'')+' / '+esc(c.waitLabel??'')+'</p></section>').join('')}</details>`}`}
      ${primary?`<button type="button" class="nb-primary-cta nc-battle-primary" data-primary-action="${esc(primary.id)}"
        ${primary.commandId?'data-command="'+esc(primary.commandId)+'"':''}
        ${primary.disabled?'disabled aria-description="'+esc(primary.reason??'')+'"':''}>${esc(primary.label)}</button>`:''}
      ${props.retreatAvailable?'<button type="button" class="nc-retreat" data-command="retreat">戦闘から撤退する</button>':''}
    </section>`;
  }
}
