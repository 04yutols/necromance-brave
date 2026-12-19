import {uiEscape as esc} from '../../UIPrimitives.js';
import type {NecromanceEquipmentItem} from '@necromance/cardinal-engine';
import {
  equipmentNameWithType,
  EQUIPMENT_RARITY_LABELS,
  areEquipmentPassivesActive,
  displayEquipmentItemStats,
  formatEquipmentPassiveForVersion,
} from '../EquipmentPresentation.js';

const legacyRarityLabels: Record<'common' | 'rare' | 'relic' | 'unique', string> = {
  common: '通常',
  rare: 'レア',
  relic: 'エピック',
  unique: 'ユニーク',
};

/**
 * Necromance Brave - Loot & Equipment Comparison Component
 * Document Contract: NB-UIUX-ZERO-BASE-2.0.0
 * Side-by-side comparison cards (Buriedbornes pattern) for frictionless loot handling.
 * Green/Red diff badges, zero dropdowns, 1-tap commit (Equip / Dismantle / Keep).
 * Zero Emojis Policy Enforced.
 */

export interface EquipmentStatDiff {
  label: string;
  currentValue: number | string;
  newValue: number | string;
  diffNumeric?: number; // e.g. +65 or -20
}

export interface EquipmentComparisonData {
  currentEquip: {
    id: string;
    name: string;
    rarity: 'common' | 'rare' | 'relic' | 'unique';
    stats: EquipmentStatDiff[];
    perkText?: string;
  };
  newDrop: {
    id: string;
    name: string;
    rarity: 'common' | 'rare' | 'relic' | 'unique';
    stats: EquipmentStatDiff[];
    perkText?: string;
    dismantleSouls?: number;
  };
}

export interface ItemComparisonOptions {
  data: EquipmentComparisonData;
  onEquip: (dropId: string) => void;
  onDismantle: (dropId: string) => void;
  onKeep: (dropId: string) => void;
}

export class ItemComparisonComponent {
  /** A committed item is already owned. This view offers no grant or field equip. */
  static readOnly(current:NecromanceEquipmentItem|undefined,candidate:NecromanceEquipmentItem,rulesetVersion?:string) {
    const rows=[['maxHp','HP'],['patk','物理攻撃'],['pdef','物理防御'],['matk','術式攻撃'],['mdef','術式防御'],['agi','素早さ']] as const;
    const currentStats = current ? displayEquipmentItemStats(current, rulesetVersion) : undefined;
    const candidateStats = displayEquipmentItemStats(candidate, rulesetVersion);
    const rarityLabel = EQUIPMENT_RARITY_LABELS[candidate.rarity];
    const passivesActive = Boolean(rulesetVersion && areEquipmentPassivesActive(rulesetVersion));
    const passiveLine = candidate.signaturePassive
      ? `<p data-gear-passive="${candidate.signaturePassive}" data-gear-passive-active="${passivesActive}">固有特性：${esc(formatEquipmentPassiveForVersion(candidate.signaturePassive, rulesetVersion))}</p>`
      : '';
    return `<section class="nc-item-comparison" aria-label="獲得武具の比較"><h3>${esc(equipmentNameWithType(candidate))} <span class="nc-rarity-badge" data-rarity="${candidate.rarity}">${rarityLabel}</span></h3>
      <p>現在装着：${esc(current ? equipmentNameWithType(current) : '装着なし')} / 武具単体の能力を比較します。</p>
      ${passiveLine}
      <table><thead><tr><th>能力</th><th>現在装着</th><th>獲得時</th></tr></thead><tbody>${rows.map(([key,label])=>
        `<tr><th scope="row">${label}</th><td>${currentStats?.[key]??'—'}</td><td>${candidateStats[key]}</td></tr>`).join('')}</tbody></table>
      <p>装着・強化・分解は、安全点の武具画面で確認できます。</p></section>`;
  }
  private container: HTMLElement;
  private options: ItemComparisonOptions;

  constructor(options: ItemComparisonOptions) {
    this.options = options;
    this.container = document.createElement('section');
    this.container.className = 'nb-item-comparison';
    this.container.setAttribute('aria-label', '戦利品比較');
    this.render();
  }

  public getElement(): HTMLElement {
    return this.container;
  }

  public updateData(data: EquipmentComparisonData): void {
    this.options.data = data;
    this.render();
  }

  private triggerHaptic(duration: number = 16): void {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(duration);
      } catch {
        // Safe fallback
      }
    }
  }

  private render(): void {
    const { currentEquip, newDrop } = this.options.data;

    this.container.innerHTML = `
      <div class="nb-comparison-grid">
        <!-- Current Equipment Card (Left) -->
        <article class="nb-comparison-card is-current">
          <header class="nb-comp-header">
            <span class="nb-comp-tag">現在装備</span>
            <h3 class="nb-comp-name">${currentEquip.name}</h3>
            <span class="nb-comp-rarity rarity-${currentEquip.rarity}">${legacyRarityLabels[currentEquip.rarity]}</span>
          </header>
          <div class="nb-comp-stats">
            ${currentEquip.stats.map(s => `
              <div class="nb-comp-stat-row">
                <span class="nb-stat-label">${s.label}</span>
                <span class="nb-stat-val">${s.currentValue}</span>
              </div>
            `).join('')}
          </div>
          ${currentEquip.perkText ? `<div class="nb-comp-perk">${currentEquip.perkText}</div>` : ''}
        </article>

        <!-- New Drop Card (Right) -->
        <article class="nb-comparison-card is-new rarity-${newDrop.rarity}">
          <header class="nb-comp-header">
            <span class="nb-comp-tag is-highlight">新規ドロップ</span>
            <h3 class="nb-comp-name">${newDrop.name}</h3>
            <span class="nb-comp-rarity rarity-${newDrop.rarity}">${legacyRarityLabels[newDrop.rarity]}</span>
          </header>
          <div class="nb-comp-stats">
            ${newDrop.stats.map(s => {
              const diff = s.diffNumeric ?? 0;
              const isPositive = diff > 0;
              const isNegative = diff < 0;
              const diffClass = isPositive ? 'diff-positive' : (isNegative ? 'diff-negative' : 'diff-neutral');
              const sign = isPositive ? '+' : '';

              return `
                <div class="nb-comp-stat-row">
                  <span class="nb-stat-label">${s.label}</span>
                  <span class="nb-stat-val">
                    ${s.newValue}
                    ${diff !== 0 ? `<span class="nb-stat-diff ${diffClass}">(${sign}${diff})</span>` : ''}
                  </span>
                </div>
              `;
            }).join('')}
          </div>
          ${newDrop.perkText ? `<div class="nb-comp-perk is-new-perk">${newDrop.perkText}</div>` : ''}
        </article>
      </div>

      <!-- Action Buttons Deck (Thumb Zone) -->
      <footer class="nb-comparison-actions">
        <div class="nb-comp-button-row">
          <button type="button" class="nb-comp-btn is-equip" data-comp-action="equip">
            <span class="nb-btn-title">装備を交換する</span>
            <span class="nb-btn-sub">ワンタップで即時換装</span>
          </button>
          <button type="button" class="nb-comp-btn is-dismantle" data-comp-action="dismantle">
            <span class="nb-btn-title">分解して魂石化</span>
            <span class="nb-btn-sub">${newDrop.dismantleSouls===undefined?'分解結果は準備画面で確認':esc('+'+newDrop.dismantleSouls+' Col')}</span>
          </button>
        </div>
        <button type="button" class="nb-comp-btn is-keep" data-comp-action="keep">
          そのままキープして次へ前進
        </button>
      </footer>
    `;

    // Attach Click Handlers
    this.container.querySelector('[data-comp-action="equip"]')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.triggerHaptic(20);
      this.options.onEquip(newDrop.id);
    });

    this.container.querySelector('[data-comp-action="dismantle"]')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.triggerHaptic(16);
      this.options.onDismantle(newDrop.id);
    });

    this.container.querySelector('[data-comp-action="keep"]')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.triggerHaptic(12);
      this.options.onKeep(newDrop.id);
    });
  }
}

