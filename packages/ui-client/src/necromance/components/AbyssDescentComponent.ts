/**
 * Necromance Brave - AbyssDescentComponent (Exploration Screen)
 * Document Contract: NB-UIUX-ZERO-BASE-1.0.0
 * Zero Emojis Policy Enforced: 100% Vector SVG & Geometric Shapes. Zero Unicode Emojis.
 *
 * Responsibilities:
 * - Abyss 100-floor vertical descent chain indicator (abyssChainSvg)
 * - Quick deployment dock (Hero + 3 undead minion slots swappable on the spot)
 * - Two-choice route decision cards (Main Path vs Detour)
 * - Extra-large primary departure CTA button
 */

import { abyssChainSvg } from '../ZeroBaseArt.js';
import { undeadArtworkSvg } from '../BattleArtwork.js';

/* ==========================================================================
   Type Definitions
   ========================================================================== */

export interface DockHeroData {
  name: string;
  level: number;
  weaponName?: string;
}

export interface DockUndeadSlot {
  slot: number; // 1, 2, 3
  actorId?: string;
  name?: string;
  level?: number;
  speciesId?: string;
  policyLabel?: string;
  empty?: boolean;
}

export interface RouteChoiceItem {
  id: string;
  runCommandId: string;
  title: string;
  type: 'main' | 'side';
  threatLabel: string;
  rewardNote: string;
  selected?: boolean;
}

export interface AbyssDescentProps {
  currentFloor: number; // 1 to 100
  safeReturnFloor: number;
  floorTitle: string;
  hero: DockHeroData;
  deployedUndead: DockUndeadSlot[];
  routes: [RouteChoiceItem, RouteChoiceItem]; // Main and Side route cards
  canDepart: boolean;
  departReason?: string;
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
   AbyssDescentComponent
   ========================================================================== */

export class AbyssDescentComponent {
  public static render(props: AbyssDescentProps): string {
    const floor = Math.max(1, Math.min(100, props.currentFloor));
    const chainVisual = abyssChainSvg(floor, 100, { height: 110 });

    // Quick Deployment Dock (Hero + 3 slots)
    const heroSlotHtml = `
      <div class="nb-dock-slot nb-dock-slot-hero" aria-label="主人公">
        <span class="nb-dock-slot-title" style="color: var(--nb-hero-gold-bright);">${sanitize(props.hero.name)} Lv.${props.hero.level}</span>
        <span class="nb-dock-slot-sub">${sanitize(props.hero.weaponName ?? '黒鉄剣')}</span>
      </div>
    `;

    const undeadSlotsHtml = [1, 2, 3].map(slotNum => {
      const minion = props.deployedUndead.find(u => u.slot === slotNum);
      if (minion && !minion.empty && minion.actorId) {
        return `
          <div class="nb-dock-slot nb-dock-slot-undead"
               data-quick-slot="${slotNum}"
               data-actor-id="${sanitize(minion.actorId)}"
               title="タップで死霊庫から入替">
            <span class="nb-dock-slot-title">${sanitize(minion.name ?? '死霊')}</span>
            <span class="nb-dock-slot-sub">Lv.${minion.level ?? 1} / ${sanitize(minion.policyLabel ?? '通常')}</span>
          </div>
        `;
      }
      return `
        <div class="nb-dock-slot"
             data-quick-slot="${slotNum}"
             data-empty="true"
             title="タップで召喚・配置">
          <span class="nb-dock-slot-title">+ 召喚</span>
          <span class="nb-dock-slot-sub">空き枠</span>
        </div>
      `;
    }).join('');

    // Two Route Cards
    const routeCardsHtml = props.routes.map(route => {
      const selectedAttr = route.selected ? 'data-selected="true"' : 'data-selected="false"';
      const typeBadge = route.type === 'main' ? '本筋ルート' : '寄り道';
      const typeBadgeColor = route.type === 'main' ? 'var(--nb-hero-gold-bright)' : 'var(--nb-demon-crimson)';

      return `
        <div class="nb-route-card"
             data-run="${sanitize(route.runCommandId)}"
             data-route-id="${sanitize(route.id)}"
             ${selectedAttr}
             role="button"
             tabindex="0">
          <div>
            <span style="font-size: 0.58rem; color: ${typeBadgeColor}; font-weight: 700; letter-spacing: 0.05em;">${typeBadge}</span>
            <h4 class="nb-route-card-title">${sanitize(route.title)}</h4>
          </div>
          <div>
            <div class="nb-route-card-threat">敵: ${sanitize(route.threatLabel)}</div>
            <div class="nb-route-card-note">${sanitize(route.rewardNote)}</div>
          </div>
        </div>
      `;
    }).join('');

    const departDisabled = !props.canDepart;
    const departDisabledAttr = departDisabled ? `disabled aria-description="${sanitize(props.departReason ?? '出撃不可')}"` : '';
    const actionId = props.primaryActionId ?? 'explore';
    const actionLabel = props.primaryActionLabel ?? '魔界深淵へ出撃';

    return `
      <section class="nb-abyss-descent" data-tab="explore" data-opening-stage="explore">
        <!-- Top: Quick Deployment Dock -->
        <div>
          <div class="nb-quick-dock" aria-label="クイック出撃ドック">
            ${heroSlotHtml}
            ${undeadSlotsHtml}
          </div>
        </div>

        <!-- Center: Abyss 100-Floor Descent Elevator & Chains -->
        <div class="nb-descent-stage">
          <div class="nb-depth-hud-card">
            <div>
              <span class="nb-depth-badge">深度 B${floor}</span>
              <span style="margin-inline: 0.4rem; color: var(--nb-relic-muted);">${sanitize(props.floorTitle)}</span>
            </div>
            <span class="nb-safe-return-pill">安全点 B${props.safeReturnFloor}</span>
          </div>

          <!-- Chain Vertical SVG Visual -->
          <div class="nb-chain-visual-box" aria-hidden="true">
            ${chainVisual}
          </div>

          <!-- Route Selection (2 Large Cards) -->
          <div class="nb-route-grid" aria-label="探索進路の選択">
            ${routeCardsHtml}
          </div>
        </div>

        <!-- Bottom: Primary Extra-Large Departure CTA -->
        <div style="width: 100%; padding-top: 0.3rem;">
          <button type="button"
                  class="nb-primary-cta"
                  style="width: 100%; min-height: 52px; font-size: 1.05rem;"
                  data-primary-action="${sanitize(actionId)}"
                  ${departDisabledAttr}>
            <span>${sanitize(actionLabel)}</span>
          </button>
        </div>
      </section>
    `.trim();
  }
}
