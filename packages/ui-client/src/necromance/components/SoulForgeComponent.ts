import {uiEscape as esc} from '../../UIPrimitives.js';
import type {NecromanceEquipmentSlot} from '@necromance/cardinal-engine';

export interface SoulForgeProps {
  selectedSlot: NecromanceEquipmentSlot;
  slots: { id: NecromanceEquipmentSlot; label: string; name: string }[];
  selectedId: string;
  items: { id: string; name: string; equipped: boolean; plus: number }[];
  comparisonHtml: string;
  workbenchHtml: string;
}
/** Choosing a slot or a candidate is read-only. The caller registers the equipment operations. */
export class SoulForgeComponent {
  static render(p: SoulForgeProps) {
    return `<section class="nc-forge" aria-label="武具と鍛冶">
      <div class="nc-forge-slots" role="group" aria-label="確認する装備枠">${p.slots.map(slot =>
        `<button type="button" data-slot-switch="${slot.id}" aria-pressed="${slot.id === p.selectedSlot}" title="${esc(slot.name)}">${esc(slot.label)}</button>`).join('')}</div>
      <label class="nc-gear-picker">比較する武具 <small>${p.items.length}点</small>
        <select data-select="forgeItem" aria-label="比較する武具">${p.selectedId ? '' : '<option value="" selected disabled>武具を選ぶ</option>'}${p.items.map(item =>
          `<option value="${esc(item.id)}" ${item.id === p.selectedId ? 'selected' : ''}>${esc(item.name)} +${item.plus}${item.equipped ? '（装着中）' : ''}</option>`).join('')}</select></label>
      ${p.comparisonHtml}
      ${p.workbenchHtml}
    </section>`;
  }
}
