/**
 * Necromance Brave - SoulForgeComponent (Equipment & Soul Forge Screen)
 * Document Contract: NB-UIUX-ZERO-BASE-1.0.0
 * Zero Emojis Policy Enforced: 100% Vector SVG & Geometric Shapes. Zero Unicode Emojis.
 *
 * Responsibilities:
 * - Hero Paper Doll center display surrounded by 5 armor slot buttons (Weapon, Helm, Armor, Gauntlet, Greaves)
 * - Real-time stat difference comparison card (current equipped vs candidate item with +/- diff badges)
 * - One-tap instant equipment commit
 * - Backward-compatible Playwright attributes
 */

import { armorSlotIconSvg, type ArmorSlot } from '../ZeroBaseArt.js';

/* ==========================================================================
   Type Definitions
   ========================================================================== */

export interface SoulForgeHeroStats {
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  atk: number;
  def: number;
  agi: number;
  dex: number;
}

export interface SoulForgeHeroData {
  name: string;
  heroLevel: number;
  necromancyLevel: number;
  depth: number;
  stats: SoulForgeHeroStats;
}

export interface EquippedSlotItem {
  itemId?: string;
  name: string;
  plusLevel?: number;
  rarity?: string;
  atkBonus?: number;
  defBonus?: number;
}

export interface CandidateItemDiff {
  atk?: number; // e.g. +18 or -4
  def?: number;
  agi?: number;
  dex?: number;
  hp?: number;
}

export interface CandidateEquipmentItem {
  itemId: string;
  name: string;
  plusLevel?: number;
  rarity?: string;
  category?: string;
  isEquipped?: boolean;
  diffs: CandidateItemDiff;
  skillName?: string;
  skillCostSp?: number;
}

export interface SoulForgeProps {
  hero: SoulForgeHeroData;
  paperDollSvg?: string;
  selectedSlot: ArmorSlot;
  slots: Record<ArmorSlot, EquippedSlotItem>;
  candidates: CandidateEquipmentItem[];
  primaryActionId?: string;
  primaryActionLabel?: string;
}

/* ==========================================================================
   Utility Functions
   ========================================================================== */

function sanitize(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const slotDisplayNames: Record<ArmorSlot, string> = {
  mainWeapon: '主武器',
  helm: '兜',
  armor: '鎧',
  gauntlet: '小手',
  greaves: '具足',
};

const slotCssClasses: Record<ArmorSlot, string> = {
  mainWeapon: 'nb-slot-weapon',
  helm: 'nb-slot-helm',
  armor: 'nb-slot-armor',
  gauntlet: 'nb-slot-gauntlet',
  greaves: 'nb-slot-greaves',
};

/* ==========================================================================
   SoulForgeComponent
   ========================================================================== */

export class SoulForgeComponent {
  public static render(props: SoulForgeProps): string {
    const allSlots: ArmorSlot[] = ['mainWeapon', 'helm', 'armor', 'gauntlet', 'greaves'];

    // Render 5 Armor Slot Buttons
    const slotButtonsHtml = allSlots.map(slotKey => {
      const item = props.slots[slotKey];
      const isSelected = props.selectedSlot === slotKey;
      const icon = armorSlotIconSvg(slotKey, 20);
      const plus = item?.plusLevel && item.plusLevel > 0 ? ` +${item.plusLevel}` : '';
      const name = item ? `${item.name}${plus}` : 'なし';

      return `
        <button type="button"
                class="nb-armor-slot-btn ${slotCssClasses[slotKey]}"
                data-slot-switch="${slotKey}"
                data-selected="${isSelected}"
                title="${slotDisplayNames[slotKey]}">
          <div style="opacity: ${isSelected ? '1' : '0.75'};" aria-hidden="true">${icon}</div>
          <span class="nb-slot-label">${slotDisplayNames[slotKey]}</span>
          <span class="nb-slot-item-name">${sanitize(name)}</span>
        </button>
      `;
    }).join('');

    // Fallback Paper Doll SVG
    const dollArt = props.paperDollSvg ?? `
      <svg viewBox="0 0 100 140" width="84" height="118" fill="none" aria-hidden="true">
        <!-- Hero Silhouette Geometric Placeholder -->
        <circle cx="50" cy="24" r="14" fill="#182226" stroke="var(--nb-hero-gold-dim)" stroke-width="1.5"/>
        <path d="M 32 42 L 68 42 L 74 88 L 26 88 Z" fill="#131b1f" stroke="var(--nb-slate-border)" stroke-width="1.5"/>
        <path d="M 36 88 L 32 132 M 64 88 L 68 132" stroke="var(--nb-slate-border)" stroke-width="2" stroke-linecap="round"/>
        <path d="M 28 46 L 14 78 M 72 46 L 86 78" stroke="var(--nb-slate-border)" stroke-width="2" stroke-linecap="round"/>
        <circle cx="50" cy="54" r="4" fill="var(--nb-soul-emerald)"/>
      </svg>
    `;

    // Render Candidate Comparison Cards
    const candidateCardsHtml = props.candidates.map(candidate => {
      const plus = candidate.plusLevel && candidate.plusLevel > 0 ? ` +${candidate.plusLevel}` : '';
      const isCurrent = candidate.isEquipped ?? false;

      // Badges for diffs (+18 / -4)
      const diffBadges: string[] = [];
      const statsList: Array<{ key: keyof CandidateItemDiff; label: string }> = [
        { key: 'atk', label: '物攻' },
        { key: 'def', label: '物防' },
        { key: 'agi', label: '速度' },
        { key: 'dex', label: '技量' },
        { key: 'hp', label: 'HP' },
      ];

      for (const stat of statsList) {
        const val = candidate.diffs[stat.key];
        if (val !== undefined && val !== 0) {
          const isUp = val > 0;
          const sign = isUp ? `+${val}` : `${val}`;
          diffBadges.push(`
            <span class="nb-diff-badge" data-direction="${isUp ? 'up' : 'down'}">
              ${stat.label} ${sign}
            </span>
          `);
        }
      }

      return `
        <div class="nb-candidate-card" data-candidate-id="${sanitize(candidate.itemId)}">
          <div class="nb-candidate-header">
            <span class="nb-candidate-title">${sanitize(candidate.name)}${plus}</span>
            <span style="font-size: 0.62rem; color: var(--nb-relic-dim);">
              ${isCurrent ? '<b style="color: var(--nb-hero-gold-bright);">[装備中]</b>' : sanitize(candidate.category ?? '')}
            </span>
          </div>

          <!-- Stat Diff Badges -->
          <div class="nb-diff-badges-row">
            ${diffBadges.length > 0 ? diffBadges.join('') : '<span style="font-size: 0.62rem; color: var(--nb-relic-muted);">能力変動なし</span>'}
          </div>

          ${candidate.skillName ? `
            <div style="font-size: 0.62rem; color: var(--nb-hero-gold);">
              固有技: ${sanitize(candidate.skillName)} ${candidate.skillCostSp ? `(SP ${candidate.skillCostSp})` : ''}
            </div>
          ` : ''}

          ${!isCurrent ? `
            <button type="button"
                    class="nb-candidate-equip-btn"
                    data-equip-item-id="${sanitize(candidate.itemId)}">
              1タップで装備する
            </button>
          ` : ''}
        </div>
      `;
    }).join('');

    const actionId = props.primaryActionId ?? 'confirm_prep';
    const actionLabel = props.primaryActionLabel ?? '準備完了';

    // 候補の中から最もステータス上昇値が高いアイテムを特定
    const bestCandidate = props.candidates.find(c => !c.isEquipped && ((c.diffs.atk ?? 0) > 0 || (c.diffs.def ?? 0) > 0));

    return `
      <section class="nb-soul-forge" data-tab="prep" data-opening-stage="prep">
        <!-- Top Status Bar & Quick Auto-Equip -->
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.2rem;">
          <span style="font-family: var(--nb-font-display); font-size: 0.8rem; font-weight: 700; color: var(--nb-hero-gold-bright);">魂の鍛冶場 (Soul Forge)</span>
          ${bestCandidate ? `
            <button type="button"
                    class="nb-quick-equip-pill"
                    data-equip-item-id="${sanitize(bestCandidate.itemId)}">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#101619" stroke-width="2.5">
                <polygon points="13,2 3,14 12,14 11,22 21,10 12,10"/>
              </svg>
              <span>上位武具を装着 (+${Math.max(bestCandidate.diffs.atk ?? 0, bestCandidate.diffs.def ?? 0)})</span>
            </button>
          ` : `
            <span style="font-size: 0.65rem; color: var(--nb-relic-muted);">勇者 Lv.${props.hero.heroLevel} / 死霊術 Lv.${props.hero.necromancyLevel}</span>
          `}
        </div>

        <!-- Center Stage: Hero Paper Doll with Cross 5-Slot Layout -->
        <div class="nb-forge-stage" aria-label="主人公装備スロット">
          <div class="nb-forge-doll-center" aria-label="ペーパードール">
            ${dollArt}
          </div>
          ${slotButtonsHtml}
        </div>

        <!-- Bottom: Candidate Weapon / Armor Comparison Card -->
        <div class="nb-forge-candidate-deck" aria-label="選択部位の候補武具">
          <div style="font-size: 0.65rem; color: var(--nb-hero-gold); margin-bottom: 0.2rem; font-weight: 600;">
            部位: ${slotDisplayNames[props.selectedSlot]} (所持: ${props.candidates.length} 件)
          </div>
          ${candidateCardsHtml || '<div style="font-size: 0.68rem; color: var(--nb-relic-dim); text-align: center; padding: 0.5rem;">付け替え可能な装備品がありません</div>'}
        </div>

        <!-- Bottom: Primary CTA -->
        <div style="width: 100%; padding-top: 0.3rem;">
          <button type="button"
                  class="nb-primary-cta"
                  style="width: 100%; min-height: 48px;"
                  data-primary-action="${sanitize(actionId)}">
            <span>${sanitize(actionLabel)}</span>
          </button>
        </div>
      </section>
    `.trim();
  }
}
