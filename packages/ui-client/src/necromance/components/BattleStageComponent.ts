/**
 * Compatibility layout only. Canonical CTB uses TacticalBattle/BattleArtwork and the shared pixel canvas.
 * Necromance Brave - BattleStageComponent
 * Document Contract: NB-UIUX-ZERO-BASE-1.0.0
 * Zero Emojis Policy Enforced: 100% Vector SVG & Geometric Shapes. Zero Unicode Emojis.
 *
 * Responsibilities:
 * - Zone 1 (42%): Threat & Visual Stage
 *   - Enemy graphic visual
 *   - Enemy threat overhead HUD (HP bar, shield points, intent warning pill via enemyThreatHudSvg)
 * - Zone 2 (28%): Party Formation & Battle Bridge
 *   - Hero (center) + 3 Undead Minions formation
 *   - Soul Threads (soulThreadsSvg) connecting Hero to all 3 undead
 *   - Sworn Hero's Living Blade (livingBladeIconSvg)
 *   - CTB Timeline Rail Gauge (ctbRailGaugeSvg)
 */

import {
  type Point2D,
  type LivingBladeState,
  type CtbParticipant,
  type ThreatHudEnemyData,
  type TacticStance,
  soulThreadsSvg,
  livingBladeIconSvg,
  ctbRailGaugeSvg,
  enemyThreatHudSvg,
  tacticStanceIconSvg,
} from '../ZeroBaseArt.js';
import { undeadArtworkSvg } from '../BattleArtwork.js';

/* ==========================================================================
   Type Definitions
   ========================================================================== */

export interface BattleHeroUnit {
  id: string;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  isTurnStop?: boolean;
}

export interface BattleUndeadUnit {
  id: string;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  speciesId: string;
  policy?: string;
  stance?: TacticStance;
  slot: number; // 1, 2, or 3
  isDispersed?: boolean;
}

export interface BattleStageProps {
  enemy: ThreatHudEnemyData;
  enemyGraphicSvg?: string;
  hero: BattleHeroUnit;
  undeads: BattleUndeadUnit[];
  livingBladeState?: LivingBladeState;
  ctbParticipants: CtbParticipant[];
  activeId?: string;
  duelProgressHtml?: string;
  monarchBattle?: boolean;
  cueText?: string;
}

/* ==========================================================================
   Helper Functions
   ========================================================================== */

function sanitize(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Fallback procedural enemy silhouette when custom graphic is omitted.
 */
function defaultEnemySvg(isBoss: boolean = false): string {
  const color = isBoss ? '#b83446' : '#7c959c';
  const glow = isBoss ? '#e63950' : '#4ecba8';
  return `
    <svg class="nb-enemy-graphic-svg" viewBox="0 0 160 140" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="enemy-aura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${glow}" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="${glow}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <circle cx="80" cy="70" r="60" fill="url(#enemy-aura)"/>
      <!-- Monster Silhouette Geometric Paths -->
      <path d="M 80 18 L 104 46 L 126 38 L 118 72 L 138 92 L 112 108 L 96 128 L 80 114 L 64 128 L 48 108 L 22 92 L 42 72 L 34 38 L 56 46 Z"
            fill="#101619" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>
      <!-- Horns / Spikes -->
      <path d="M 46 44 L 28 20 L 52 32 M 114 44 L 132 20 L 108 32" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>
      <!-- Glowing Core / Eyes -->
      <circle cx="68" cy="62" r="3" fill="${glow}"/>
      <circle cx="92" cy="62" r="3" fill="${glow}"/>
      <polygon points="80,78 74,88 86,88" fill="${glow}" opacity="0.8"/>
    </svg>
  `.trim();
}

/* ==========================================================================
   BattleStageComponent
   ========================================================================== */

export class BattleStageComponent {
  /**
   * Renders Zone 1 & Zone 2 inside the stage container.
   */
  public static render(props: BattleStageProps): string {
    const enemyHud = enemyThreatHudSvg(props.enemy, {
      width: 320,
      height: 70,
      className: 'nb-threat-hud-svg',
    });

    const enemyArt = props.enemyGraphicSvg ?? defaultEnemySvg(props.enemy.level >= 10);
    const ctbRail = ctbRailGaugeSvg(props.ctbParticipants, props.activeId, {
      width: 340,
      height: 40,
    });

    // Positions for Soul Threads: Source is Hero (column 2 of 4), targets are undead 1, 2, 3
    // Coordinate space: 360 x 140
    const heroSource: Point2D = { x: 135, y: 70 };
    const undeadTargets: Point2D[] = [
      { x: 45, y: 70 },  // Slot 1 (Left of Hero)
      { x: 225, y: 70 }, // Slot 2 (Right of Hero)
      { x: 315, y: 70 }, // Slot 3 (Far Right)
    ];

    const soulThreads = soulThreadsSvg(heroSource.x, heroSource.y, undeadTargets, {
      viewBoxWidth: 360,
      viewBoxHeight: 140,
      intensity: props.hero.isTurnStop ? 1.3 : 0.9,
    });

    const bladeIcon = livingBladeIconSvg(
      props.livingBladeState ?? (props.hero.isTurnStop ? 'ready' : 'resonating'),
      { size: 34 }
    );

    // Render 3 undead slots
    const undeadSlotsHtml = [1, 2, 3].map(slotNum => {
      const minion = props.undeads.find(u => u.slot === slotNum);
      if (minion) {
        const isDispersed = minion.isDispersed || minion.hp <= 0;
        const art = undeadArtworkSvg(minion.speciesId, isDispersed ? 'dispersed' : 'deployed');
        const stanceIcon = minion.stance ? tacticStanceIconSvg(minion.stance, 14) : '';
        return `
          <div class="nb-formation-unit nb-formation-undead" data-slot="${slotNum}" data-actor-id="${sanitize(minion.id)}" data-active="${props.activeId === minion.id}">
            <div class="nb-unit-art-box">${art}</div>
            <span class="nb-unit-name">${sanitize(minion.name)}</span>
            <div class="nb-unit-vitals">
              <span class="hp-val">HP ${minion.hp}/${minion.maxHp}</span>
            </div>
            ${stanceIcon ? `<div class="nb-unit-stance" aria-hidden="true">${stanceIcon}</div>` : ''}
          </div>
        `;
      }
      return `
        <div class="nb-formation-unit nb-formation-empty" data-slot="${slotNum}">
          <div class="nb-unit-art-box">
            <svg viewBox="0 0 40 40" width="28" height="28" stroke="var(--nb-slate-border)" fill="none" aria-hidden="true">
              <rect x="8" y="8" width="24" height="24" rx="4" stroke-dasharray="3 3"/>
              <path d="M 20 14 V 26 M 14 20 H 26" stroke-width="1.5"/>
            </svg>
          </div>
          <span class="nb-unit-name" style="color: var(--nb-relic-dim);">未配備</span>
        </div>
      `;
    });

    // Hero Unit
    const heroTurnStop = props.hero.isTurnStop ?? false;
    const heroUnitHtml = `
      <div class="nb-formation-unit nb-formation-unit-hero" data-actor-id="${sanitize(props.hero.id)}" data-turn-stop="${heroTurnStop}" data-active="${props.activeId === props.hero.id}">
        <div class="nb-living-blade-slot" title="親友の剣">${bladeIcon}</div>
        <div class="nb-unit-art-box">
          <!-- Hero Crest / Helm Emblem Vector SVG -->
          <svg viewBox="0 0 48 48" width="42" height="42" fill="none" aria-hidden="true">
            <circle cx="24" cy="24" r="20" stroke="var(--nb-hero-gold-dim)" stroke-width="1.2" fill="#131b1f"/>
            <polygon points="24,8 36,36 24,30 12,36" fill="var(--nb-hero-gold)" opacity="0.85"/>
            <circle cx="24" cy="24" r="3" fill="#ffffff"/>
          </svg>
        </div>
        <span class="nb-unit-name" style="color: var(--nb-hero-gold-bright);">${sanitize(props.hero.name)}</span>
        <div class="nb-unit-vitals">
          <span class="hp-val">HP ${props.hero.hp}/${props.hero.maxHp}</span>
          <span class="sp-val">SP ${props.hero.sp}/${props.hero.maxSp}</span>
        </div>
      </div>
    `;

    return `
      <section class="nb-battle-stage" data-opening-stage="battle">
        <!-- Zone 1: Threat Stage (42%) -->
        <div class="nb-battle-threat-stage nb-zone-threat">
          <div class="nb-zone-threat-backdrop" aria-hidden="true"></div>
          ${props.duelProgressHtml ? `<div class="nb-duel-progress-bar">${props.duelProgressHtml}</div>` : ''}
          <div class="nb-threat-hud-wrapper" aria-label="敵頭上情報">
            ${enemyHud}
          </div>
          <div class="nb-enemy-graphic-container" data-actor-id="${sanitize(props.enemy.id)}" aria-label="敵グラフィック">
            ${enemyArt}
          </div>
        </div>

        <!-- Zone 2: Party Formation & Battle Bridge (28%) -->
        <div class="nb-battle-bridge-stage nb-zone-bridge">
          <div class="nb-ctb-rail-wrapper" aria-label="CTBタイムラインレール">
            ${ctbRail}
          </div>
          <div class="nb-formation-arena" aria-label="味方陣形">
            <!-- Soul Threads Overlay SVG -->
            ${soulThreads}
            ${undeadSlotsHtml[0]}
            ${heroUnitHtml}
            ${undeadSlotsHtml[1]}
            ${undeadSlotsHtml[2]}
          </div>
        </div>
      </section>
    `.trim();
  }
}
