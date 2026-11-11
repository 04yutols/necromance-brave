/**
 * Necromance Brave - ActionDeckComponent
 * Document Contract: NB-UIUX-ZERO-BASE-1.0.0
 * Zero Emojis Policy Enforced: 100% Vector SVG & Geometric Shapes. Zero Unicode Emojis.
 *
 * Responsibilities:
 * - Zone 3 (30%): Thumb Command Deck
 *   - Large action cards (Attack, Spell, Tactical Directive, Demon Awakening)
 *   - Primary large CTA button (Decide / ATTACK)
 *   - AUTO & 2x Speed toggles
 *   - Time stop (Command Stop) vignette effect & command palette expansion
 */

/* ==========================================================================
   Type Definitions
   ========================================================================== */

export type ActionCardKind = 'normal' | 'spell' | 'tactic' | 'demon';

export interface ActionCardItem {
  id: string;
  commandId: string;
  title: string;
  costLabel?: string;
  kind: ActionCardKind;
  selected?: boolean;
  disabled?: boolean;
  reason?: string;
  spCost?: number;
}

export interface ActionDeckProps {
  isCommandStop: boolean; // Hero turn stop
  isDemonAwakened?: boolean;
  canDemonAwaken?: boolean;
  autoEnabled?: boolean;
  speedMultiplier?: 1 | 2;
  activePanel?: 'actions' | 'skills' | 'tactics' | 'demon' | 'status' | 'directive' | 'form' | 'media';
  cards: ActionCardItem[];
  primaryCta: {
    id: string;
    label: string;
    commandId?: string;
    disabled?: boolean;
    reason?: string;
    kind?: 'attack' | 'confirm' | 'advance';
  };
  cueText?: string;
  retreatAvailable?: boolean;
  detailHtml?: string;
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

function cardIconSvg(kind: ActionCardKind): string {
  switch (kind) {
    case 'normal':
      // Crossed swords / blade icon
      return `
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
          <path d="M 6 18 L 18 6 M 15 6 H 18 V 9"/>
          <path d="M 7 15 L 4 18 M 6 20 L 9 17"/>
        </svg>
      `;
    case 'spell':
      // Arcane soul spiral / magic crest
      return `
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="var(--nb-soul-emerald-bright)" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="8" stroke-dasharray="4 3"/>
          <polygon points="12,5 14,11 20,12 14,13 12,19 10,13 4,12 10,11" fill="var(--nb-soul-emerald)" opacity="0.6"/>
        </svg>
      `;
    case 'tactic':
      // Strategic command banner / sigil
      return `
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="var(--nb-hero-gold-bright)" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
          <path d="M 4 21 V 4 L 16 9 L 4 14"/>
          <line x1="4" y1="4" x2="20" y2="4" stroke-dasharray="2 2"/>
        </svg>
      `;
    case 'demon':
      // Demon black-flame / horned crest
      return `
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="var(--nb-demon-crimson-core)" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
          <path d="M 5 6 L 8 13 L 12 8 L 16 13 L 19 6 L 17 19 H 7 Z" fill="rgba(184, 52, 70, 0.4)"/>
          <circle cx="12" cy="14" r="2" fill="#ffffff"/>
        </svg>
      `;
  }
}

/* ==========================================================================
   ActionDeckComponent
   ========================================================================== */

export class ActionDeckComponent {
  public static render(props: ActionDeckProps): string {
    const isStop = props.isCommandStop;
    const cardsHtml = props.cards.map(card => {
      const isDemon = card.kind === 'demon';
      const demonClass = isDemon ? 'nb-action-card-demon' : '';
      const selectedAttr = card.selected ? 'data-selected="true"' : 'data-selected="false"';
      const disabledAttr = card.disabled ? `disabled aria-description="${sanitize(card.reason ?? '使用不可')}"` : '';

      return `
        <button type="button"
                class="nb-action-card ${demonClass}"
                data-command="${sanitize(card.commandId)}"
                data-battle-panel="${sanitize(card.kind)}"
                ${selectedAttr}
                ${disabledAttr}>
          <div class="nb-action-card-icon">${cardIconSvg(card.kind)}</div>
          <span class="nb-action-card-title">${sanitize(card.title)}</span>
          <span class="nb-action-card-cost">${card.costLabel ? sanitize(card.costLabel) : (card.spCost ? `SP ${card.spCost}` : 'SP 0')}</span>
        </button>
      `;
    }).join('');

    const autoActive = Boolean(props.autoEnabled);
    const speed = props.speedMultiplier ?? 1;

    // Primary CTA Button
    const ctaDisabled = props.primaryCta.disabled ?? false;
    const ctaDisabledAttr = ctaDisabled ? `disabled aria-description="${sanitize(props.primaryCta.reason ?? '')}"` : '';
    const ctaCommand = props.primaryCta.commandId ? `data-command="${sanitize(props.primaryCta.commandId)}"` : '';

    return `
      <!-- Vignette Overlay for Time Stop (Command Decision) or Demon Awakening -->
      <div class="nb-demon-vignette-overlay" data-active="${isStop || Boolean(props.isDemonAwakened)}" aria-hidden="true"></div>

      <section class="nb-action-deck nb-zone-deck" data-command-stop="${isStop}">
        <!-- Top Status Bar in Zone 3 -->
        <div class="nb-action-deck-header">
          <span class="nb-action-deck-turn-pill" data-stop="${isStop}">
            <!-- Turn Indicator Vector Icon -->
            <svg viewBox="0 0 12 12" width="10" height="10" fill="currentColor" aria-hidden="true">
              <polygon points="2,1 10,6 2,11"/>
            </svg>
            ${isStop ? '手番停止 (時止め)' : '戦況自律進行中'}
          </span>
          ${props.cueText ? `<span class="nb-action-cue-text">${sanitize(props.cueText)}</span>` : ''}
          ${props.retreatAvailable ? `
            <button type="button" class="nb-utility-btn" data-command="retreat" style="min-width: 44px; min-height: 44px; padding: 0.1rem 0.4rem; font-size: 0.65rem;">
              撤退
            </button>
          ` : ''}
        </div>

        ${props.detailHtml ? `<div class="nb-deck-detail-box">${props.detailHtml}</div>` : `
        <!-- 4 Action Cards Grid (Thumb Zone Friendly) -->
        <div class="nb-action-card-grid" aria-label="行動選択パレット">
          ${cardsHtml}
        </div>
        `}

        <!-- Bottom Controls Row: AUTO / SPEED and Large Primary CTA -->
        <div class="nb-action-controls-row">
          <div class="nb-utility-group">
            <button type="button"
                    class="nb-utility-btn"
                    data-command="auto"
                    data-enabled="${autoActive}">
              AUTO ${autoActive ? 'ON' : 'OFF'}
            </button>
            <button type="button"
                    class="nb-utility-btn"
                    data-command="speed">
              ${speed}x 倍速
            </button>
          </div>

          <!-- Large Primary CTA (Attack / Confirm) -->
          <button type="button"
                  class="nb-primary-cta"
                  data-primary-action="${sanitize(props.primaryCta.id)}"
                  ${ctaCommand}
                  ${ctaDisabledAttr}>
            <span>${sanitize(props.primaryCta.label)}</span>
          </button>
        </div>
      </section>
    `.trim();
  }
}
