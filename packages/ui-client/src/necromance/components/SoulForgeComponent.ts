import {uiEscape as esc} from '../../UIPrimitives.js';
import type {NecromanceEquipmentSlot} from '@necromance/cardinal-engine';

export interface SoulForgeProps {
  name:string; hp:number; maxHp:number; sp:number; maxSp:number; col:number; remnants:number;
  selectedSlot:NecromanceEquipmentSlot;
  slots:{id:NecromanceEquipmentSlot;label:string;name:string}[];
  selectedId:string;
  items:{id:string;name:string;equipped:boolean;plus:number}[];
  detailHtml:string;
}
/** Selection is read-only; registered buttons in detailHtml commit canonical operations. */
export class SoulForgeComponent {
  static render(p:SoulForgeProps) {
    return `<section class="nc-forge" aria-label="武具と鍛冶">
      <h2>武具と鍛冶</h2><p>${esc(p.name)} / HP ${p.hp}/${p.maxHp} / SP ${p.sp}/${p.maxSp}</p>
      <p data-forge-wallet>所持 ${p.col} Col / 研究残滓 ${p.remnants}</p>
      <div class="nc-forge-slots" role="group" aria-label="確認する装備枠">${p.slots.map(s=>`<button type="button" data-slot-switch="${s.id}" aria-pressed="${s.id===p.selectedSlot}">${esc(s.label)}<small>${esc(s.name)}</small></button>`).join('')}</div>
      <p>部位と武具を選んで比較します。選択だけでは装着・強化・分解されません。</p>
      <label>比較する武具<select data-select="forgeItem" aria-label="比較する武具">${p.items.map(i=>`<option value="${esc(i.id)}" ${i.id===p.selectedId?'selected':''}>${esc(i.name)} / 強化 +${i.plus} / ${i.equipped?'装着中':'所持品'}</option>`).join('')}</select></label>
      <details><summary>この部位の所持品（${p.items.length}点）</summary><div class="nc-forge-items">${p.items.map(i=>`<button type="button" data-forge-item="${esc(i.id)}" aria-pressed="${i.id===p.selectedId}">${esc(i.name)} / 強化 +${i.plus}<small>${i.equipped?'装着中':'所持品'}</small></button>`).join('')}</div></details>
      ${p.detailHtml}
    </section>`;
  }
}
