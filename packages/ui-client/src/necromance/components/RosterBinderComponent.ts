/**
 * Necromance Brave - RosterBinderComponent (Undead Crypt Screen)
 * Document Contract: NB-UIUX-ZERO-BASE-1.0.0
 * Zero Emojis Policy Enforced: 100% Vector SVG & Geometric Shapes. Zero Unicode Emojis.
 *
 * Responsibilities:
 * - Deployed 3-slot HUD (Active roster status, tactics toggle, quick remove)
 * - Reserve undead card binder (Horizontal carousel / pager: strict non-scroll)
 * - One-tap deployment / removal / tactic toggle actions
 * - Backward-compatible Playwright attributes
 */

import { tacticStanceIconSvg, type TacticStance } from '../ZeroBaseArt.js';
import { undeadArtworkSvg } from '../BattleArtwork.js';

/* ==========================================================================
   Type Definitions
   ========================================================================== */

export interface DeployedRosterSlot {
  slot: number; // 1, 2, 3
  actorId?: string;
  name?: string;
  level?: number;
  speciesId?: string;
  policy?: string;
  policyLabel?: string;
  tacticsStance?: TacticStance;
  empty?: boolean;
}

export interface ReserveMinionCard {
  actorId: string;
  name: string;
  level: number;
  speciesId: string;
  speciesName?: string;
  atk: number;
  def: number;
  agi?: number;
  policyLabel?: string;
  isDispersed?: boolean;
}

export interface RosterBinderProps {
  currentCapacity: number; // e.g. 8
  maxCapacity: number;     // e.g. 12
  deployedSlots: DeployedRosterSlot[]; // Always 3 slots
  reserveMinions: ReserveMinionCard[];
  currentPage?: number;
  totalPages?: number;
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

/* ==========================================================================
   RosterBinderComponent
   ========================================================================== */

export class RosterBinderComponent {
  public static render(props: RosterBinderProps): string {
    const page = props.currentPage ?? 1;
    const totalPages = Math.max(1, props.totalPages ?? 1);

    // 1. Deployed 3-Slot HUD
    const deployedSlotsHtml = [1, 2, 3].map(slotNum => {
      const minion = props.deployedSlots.find(s => s.slot === slotNum);
      if (minion && !minion.empty && minion.actorId) {
        const art = undeadArtworkSvg(minion.speciesId ?? 'unknown', 'deployed');
        const stanceIcon = minion.tacticsStance ? tacticStanceIconSvg(minion.tacticsStance, 14) : '';

        return `
          <div class="nb-roster-slot-card" data-slot="${slotNum}" data-deployed="true" data-actor-id="${sanitize(minion.actorId)}">
            <span class="nb-roster-slot-idx-tag">枠${slotNum}</span>
            <div class="nb-roster-slot-art" aria-hidden="true">${art}</div>
            <div class="nb-roster-slot-meta">
              <span style="font-size: 0.68rem; font-weight: 700; color: var(--nb-relic-paper);">${sanitize(minion.name ?? '')}</span>
              <span style="font-size: 0.58rem; color: var(--nb-relic-muted);">Lv.${minion.level ?? 1}</span>
              <button type="button"
                      class="nb-roster-policy-btn"
                      data-roster-action="toggle-policy"
                      data-actor-id="${sanitize(minion.actorId)}"
                      title="方針切替">
                ${stanceIcon}
                <span>${sanitize(minion.policyLabel ?? '通常')}</span>
              </button>
              <button type="button"
                      class="nb-roster-remove-btn"
                      data-roster-action="remove"
                      data-actor-id="${sanitize(minion.actorId)}">
                外す
              </button>
            </div>
          </div>
        `;
      }
      return `
        <div class="nb-roster-slot-card" data-slot="${slotNum}" data-deployed="false" style="border-style: dashed;">
          <span class="nb-roster-slot-idx-tag">枠${slotNum}</span>
          <div class="nb-roster-slot-art" style="opacity: 0.35;">
            <svg viewBox="0 0 32 32" width="28" height="28" stroke="currentColor" fill="none" aria-hidden="true">
              <circle cx="16" cy="16" r="14" stroke-dasharray="3 3"/>
              <line x1="16" y1="10" x2="16" y2="22"/>
              <line x1="10" y1="16" x2="22" y2="16"/>
            </svg>
          </div>
          <div class="nb-roster-slot-meta">
            <span style="font-size: 0.65rem; color: var(--nb-relic-dim);">未配備</span>
            <span style="font-size: 0.58rem; color: var(--nb-hero-gold);">(+ 配置)</span>
          </div>
        </div>
      `;
    }).join('');

    // 2. Reserve Undead Cards (Horizontal layout for the current page, e.g. 3 cards per page)
    const reserveCardsHtml = props.reserveMinions.map(minion => {
      const art = undeadArtworkSvg(minion.speciesId, minion.isDispersed ? 'dispersed' : 'reserve');
      return `
        <div class="nb-reserve-card" data-actor-id="${sanitize(minion.actorId)}">
          <span class="nb-reserve-name">${sanitize(minion.name)}</span>
          <div style="width: 36px; height: 36px;" aria-hidden="true">${art}</div>
          <div class="nb-reserve-stats">
            <div>Lv.${minion.level} ${sanitize(minion.speciesName ?? '')}</div>
            <div>攻 ${minion.atk} / 防 ${minion.def}</div>
          </div>
          <button type="button"
                  class="nb-reserve-deploy-btn"
                  data-roster-action="add"
                  data-actor-id="${sanitize(minion.actorId)}">
            出撃スロットへ
          </button>
        </div>
      `;
    }).join('');

    const actionId = props.primaryActionId ?? 'confirm_roster';
    const actionLabel = props.primaryActionLabel ?? '編成完了 / 探索へ戻る';

    return `
      <section class="nb-roster-binder" data-tab="roster" data-opening-stage="roster">
        <!-- Top Title & Capacity Info -->
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
          <span style="font-family: var(--nb-font-display); font-size: 0.8rem; font-weight: 700; color: var(--nb-hero-gold-bright);">死霊庫 (Undead Crypt)</span>
          <span style="font-size: 0.68rem; color: var(--nb-relic-muted);">所持: ${props.currentCapacity} / ${props.maxCapacity} 体</span>
        </div>

        <!-- Section 1: Active 3-Slot HUD -->
        <div class="nb-roster-slots-hud" aria-label="出撃3枠スロット">
          ${deployedSlotsHtml}
        </div>

        <!-- Section 2: Reserve Minions Binder (Carousel / Pager) -->
        <div class="nb-binder-container" aria-label="控え死霊バインダー">
          <div class="nb-binder-header">
            <span>控え死霊一覧</span>
            <span style="font-size: 0.62rem; color: var(--nb-relic-dim);">ワンタップで出撃枠へ配備</span>
          </div>

          <div class="nb-binder-card-row">
            ${reserveCardsHtml || '<div style="grid-column: 1/-1; text-align: center; color: var(--nb-relic-dim); font-size: 0.7rem; padding: 1rem;">控え死霊はいません</div>'}
          </div>

          <!-- Pager Controls -->
          <div class="nb-binder-pager">
            <button type="button" class="nb-pager-btn" data-binder-page="prev" ${page <= 1 ? 'disabled' : ''}>&lt; 前</button>
            <span>[ ${page} / ${totalPages} ページ ]</span>
            <button type="button" class="nb-pager-btn" data-binder-page="next" ${page >= totalPages ? 'disabled' : ''}>次 &gt;</button>
          </div>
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
