/**
 * Necromance Brave - Zero-Base Vector SVG Art Asset Library
 * Document Contract: NB-UIUX-ZERO-BASE-1.0.0
 * Zero Emojis Policy Enforced: 100% Vector SVG & Geometric Shapes. Zero Unicode Emojis.
 */

/* ==========================================================================
   Type Definitions
   ========================================================================== */

export interface Point2D {
  x: number;
  y: number;
}

export type LivingBladeState = 'idle' | 'resonating' | 'ready';

export type CtbActorKind = 'hero' | 'undead' | 'enemy' | 'boss';

export interface CtbParticipant {
  id: string;
  name: string;
  kind: CtbActorKind;
  ct: number; // 0 - 100 (100 = action ready)
  isStopped?: boolean; // Hero turn stop
  avatarLabel?: string; // 2-3 char label e.g. "HERO", "WOLF", "BOSS"
}

export type ThreatSeverity = 'normal' | 'heavy' | 'lethal';

export interface ThreatHudEnemyData {
  id: string;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  shield: number; // Current shield points (0-5)
  maxShield?: number;
  intent?: {
    name: string;
    targetName: string;
    remainingCt: number;
    severity: ThreatSeverity;
  };
  weaknesses?: string[]; // e.g. ["SLASH", "DARK", "PIERCE"]
}

export type TacticStance = 'normal' | 'annihilate' | 'protect' | 'disrupt';

export type WeaponCategory = 'sword' | 'blade' | 'axe' | 'spear' | 'staff' | 'bow' | 'scythe';

export type ArmorSlot = 'mainWeapon' | 'helm' | 'armor' | 'gauntlet' | 'greaves';

/* ==========================================================================
   Utility Helpers
   ========================================================================== */

function sanitizeText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ==========================================================================
   1. Soul Threads SVG (霊糸: エメラルドグリーンの光線)
   ========================================================================== */

/**
 * Generates vector SVG representing Soul Threads extending from the Hero
 * to the three summoned undead companions.
 */
export function soulThreadsSvg(
  sourceX: number,
  sourceY: number,
  targetPoints: Point2D[],
  options?: {
    intensity?: number;
    animated?: boolean;
    viewBoxWidth?: number;
    viewBoxHeight?: number;
    className?: string;
  }
): string {
  const width = options?.viewBoxWidth ?? 360;
  const height = options?.viewBoxHeight ?? 180;
  const intensity = options?.intensity ?? 1.0;
  const animated = options?.animated ?? true;
  const className = options?.className ?? 'nb-soul-threads-svg';

  const strokeCore = `rgba(126, 224, 197, ${Math.min(1.0, 0.9 * intensity)})`;
  const strokeGlow = `rgba(78, 203, 168, ${Math.min(0.8, 0.45 * intensity)})`;
  const strokeOuter = `rgba(43, 116, 96, ${Math.min(0.5, 0.25 * intensity)})`;

  const paths = targetPoints.map((target, idx) => {
    // Generate curved Bezier paths with dynamic bowing
    const midX = (sourceX + target.x) / 2;
    const midY = (sourceY + target.y) / 2 - (idx === 1 ? -12 : (idx === 0 ? 16 : -16));
    const d = `M ${sourceX} ${sourceY} Q ${midX} ${midY} ${target.x} ${target.y}`;

    // Additional harmonic oscillation thread
    const subMidY = midY + (idx % 2 === 0 ? 6 : -6);
    const subD = `M ${sourceX} ${sourceY} Q ${midX} ${subMidY} ${target.x} ${target.y}`;

    const pulseClass = animated ? 'nb-thread-pulse' : '';

    return `
      <!-- Thread ${idx + 1} Outer Glow -->
      <path d="${d}" fill="none" stroke="${strokeOuter}" stroke-width="7" stroke-linecap="round" opacity="0.6" filter="url(#soul-thread-blur)"/>
      <!-- Thread ${idx + 1} Middle Wave -->
      <path d="${subD}" fill="none" stroke="${strokeGlow}" stroke-width="3" stroke-linecap="round" stroke-dasharray="8 4" opacity="0.8" class="${pulseClass}"/>
      <!-- Thread ${idx + 1} Inner Core -->
      <path d="${d}" fill="none" stroke="${strokeCore}" stroke-width="1.8" stroke-linecap="round"/>
      <!-- Connection Orbs -->
      <circle cx="${target.x}" cy="${target.y}" r="3.5" fill="#7ee0c5" filter="url(#soul-thread-glow)"/>
      <circle cx="${target.x}" cy="${target.y}" r="1.5" fill="#f3eee1"/>
    `;
  }).join('');

  return `
    <svg class="${className}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true" style="position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2;">
      <defs>
        <filter id="soul-thread-blur" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4"/>
        </filter>
        <filter id="soul-thread-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>
      <!-- Origin Core (Hero Soul) -->
      <circle cx="${sourceX}" cy="${sourceY}" r="5" fill="#4ecba8" filter="url(#soul-thread-glow)"/>
      <circle cx="${sourceX}" cy="${sourceY}" r="2.5" fill="#e6b170"/>
      ${paths}
    </svg>
  `.trim();
}

/* ==========================================================================
   2. Living Blade Icon SVG (親友の魂が宿る剣の常設アイコン)
   ========================================================================== */

/**
 * Generates vector SVG for the Sworn Hero's Living Blade.
 * Displays dynamic rune pulse and state reflections.
 */
export function livingBladeIconSvg(
  state: LivingBladeState = 'idle',
  options?: {
    size?: number;
    className?: string;
  }
): string {
  const size = options?.size ?? 40;
  const className = options?.className ?? 'nb-living-blade-icon';

  let bladeColor = '#8c9ea3';
  let bladeGlow = 'none';
  let runeColor = '#5f757b';
  let gemColor = '#d9984e';
  let gemGlow = 'rgba(230, 177, 112, 0.4)';
  let runeFilter = '';

  if (state === 'resonating') {
    bladeColor = '#c4b59d';
    runeColor = '#ffd494';
    gemColor = '#ffbb55';
    gemGlow = 'rgba(255, 187, 85, 0.8)';
    bladeGlow = 'drop-shadow(0 0 4px rgba(230, 177, 112, 0.6))';
    runeFilter = 'filter="url(#blade-rune-glow)"';
  } else if (state === 'ready') {
    bladeColor = '#f3eee1';
    runeColor = '#ffffff';
    gemColor = '#ffe39b';
    gemGlow = 'rgba(255, 227, 155, 1.0)';
    bladeGlow = 'drop-shadow(0 0 8px rgba(255, 212, 148, 0.95)) drop-shadow(0 0 16px rgba(230, 177, 112, 0.7))';
    runeFilter = 'filter="url(#blade-rune-bright)"';
  }

  return `
    <svg class="${className}" viewBox="0 0 48 48" width="${size}" height="${size}" aria-label="Living Blade (${state})" style="${bladeGlow !== 'none' ? `filter: ${bladeGlow};` : ''}">
      <defs>
        <linearGradient id="blade-metal-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1e262a"/>
          <stop offset="50%" stop-color="${bladeColor}"/>
          <stop offset="100%" stop-color="#101619"/>
        </linearGradient>
        <filter id="blade-rune-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="1.5" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
        <filter id="blade-rune-bright" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>

      <!-- Blade Scabbard / Guard Base Aura -->
      <circle cx="24" cy="24" rx="20" ry="20" fill="none" stroke="${gemGlow}" stroke-width="0.7" opacity="0.3"/>

      <!-- Crossguard (鍔) -->
      <path d="M 16 31 L 24 33 L 32 31 L 34 33 L 24 35 L 14 33 Z" fill="#2d3a3f" stroke="#425459" stroke-width="0.8"/>
      <!-- Hilt / Grip (柄) -->
      <path d="M 22.5 35 L 25.5 35 L 25 41 L 23 41 Z" fill="#182024" stroke="#425459" stroke-width="0.6"/>
      <!-- Pommel & Soul Gem (柄頭: 親友の魂の宝珠) -->
      <circle cx="24" cy="43.5" r="3" fill="#131b1f" stroke="#e6b170" stroke-width="0.8"/>
      <circle cx="24" cy="43.5" r="1.8" fill="${gemColor}" style="filter: drop-shadow(0 0 3px ${gemGlow});"/>

      <!-- Blade Body (刀身) -->
      <path d="M 21.5 31 L 24 5 L 26.5 31 L 24 32.5 Z" fill="url(#blade-metal-grad)" stroke="#425459" stroke-width="0.7"/>

      <!-- Fuller / Groove (血溝) -->
      <line x1="24" y1="10" x2="24" y2="28" stroke="#101619" stroke-width="1.2"/>

      <!-- Ancient Inscribed Runes (古代ルーン銘文) -->
      <g ${runeFilter} stroke="${runeColor}" stroke-width="0.8" fill="none" stroke-linecap="round">
        <!-- Rune 1 -->
        <path d="M 23 13 L 25 15 M 25 13 L 23 15"/>
        <!-- Rune 2 -->
        <path d="M 24 18 L 22.5 20 L 25.5 20"/>
        <!-- Rune 3 -->
        <path d="M 22.5 23 L 24 25 L 25.5 23"/>
      </g>

      <!-- Tip Glint Point -->
      <circle cx="24" cy="5" r="1" fill="#f3eee1" opacity="${state === 'idle' ? 0.3 : 0.9}"/>
    </svg>
  `.trim();
}

/* ==========================================================================
   3. Demon Vignette & Aura (魔神化の黒炎・深紅ビネット)
   ========================================================================== */

/**
 * Returns standalone CSS string for Demon Awakening vignette backdrop.
 */
export function demonVignetteCss(): string {
  return `
    background: radial-gradient(ellipse at 50% 50%, transparent 35%, rgba(184, 52, 70, 0.35) 75%, rgba(16, 8, 10, 0.95) 100%),
                linear-gradient(180deg, rgba(184, 52, 70, 0.22) 0%, transparent 30%, transparent 70%, rgba(184, 52, 70, 0.3) 100%);
    box-shadow: inset 0 0 60px rgba(184, 52, 70, 0.6), inset 0 0 120px rgba(0, 0, 0, 0.9);
  `.trim();
}

/**
 * Generates vector SVG representing the dark flame aura when Demon Awakening triggers.
 */
export function demonAuraSvg(options?: {
  active?: boolean;
  width?: number;
  height?: number;
  className?: string;
}): string {
  const width = options?.width ?? 390;
  const height = options?.height ?? 844;
  const className = options?.className ?? 'nb-demon-aura-svg';
  const active = options?.active ?? true;

  if (!active) {
    return '';
  }

  return `
    <svg class="${className}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true" style="position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 50; mix-blend-mode: screen;">
      <defs>
        <radialGradient id="demon-core-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#b83446" stop-opacity="0.3"/>
          <stop offset="70%" stop-color="#160c0d" stop-opacity="0.6"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0.95"/>
        </radialGradient>
        <filter id="demon-flame-blur">
          <feGaussianBlur stdDeviation="8"/>
        </filter>
      </defs>

      <!-- Corner Crimson Flares -->
      <path d="M 0 0 L 100 0 C 70 60, 40 80, 0 100 Z" fill="#b83446" opacity="0.35" filter="url(#demon-flame-blur)"/>
      <path d="M ${width} 0 L ${width - 100} 0 C ${width - 70} 60, ${width - 40} 80, ${width} 100 Z" fill="#b83446" opacity="0.35" filter="url(#demon-flame-blur)"/>
      <path d="M 0 ${height} L 120 ${height} C 80 ${height - 80}, 40 ${height - 60}, 0 ${height - 110} Z" fill="#b83446" opacity="0.4" filter="url(#demon-flame-blur)"/>
      <path d="M ${width} ${height} L ${width - 120} ${height} C ${width - 80} ${height - 80}, ${width - 40} ${height - 60}, ${width} ${height - 110} Z" fill="#b83446" opacity="0.4" filter="url(#demon-flame-blur)"/>

      <!-- Rising Black Flames Geometric Silhouettes -->
      <g fill="#100608" opacity="0.75">
        <path d="M ${width * 0.15} ${height} Q ${width * 0.18} ${height - 50} ${width * 0.2} ${height} Z"/>
        <path d="M ${width * 0.35} ${height} Q ${width * 0.38} ${height - 70} ${width * 0.42} ${height} Z"/>
        <path d="M ${width * 0.60} ${height} Q ${width * 0.63} ${height - 65} ${width * 0.66} ${height} Z"/>
        <path d="M ${width * 0.82} ${height} Q ${width * 0.85} ${height - 45} ${width * 0.88} ${height} Z"/>
      </g>
    </svg>
  `.trim();
}

/* ==========================================================================
   4. CTB Rail Gauge SVG (左右フロータイムラインゲージ)
   ========================================================================== */

/**
 * Generates vector SVG for the horizontal Continuous Turn Battle (CTB) rail.
 * Zero Emojis Policy: Star icons rendered as pure geometric 8-point stars.
 */
export function ctbRailGaugeSvg(
  participants: CtbParticipant[],
  activeActorId?: string,
  options?: {
    width?: number;
    height?: number;
    className?: string;
  }
): string {
  const width = options?.width ?? 360;
  const height = options?.height ?? 36;
  const className = options?.className ?? 'nb-ctb-rail-svg';

  const railY = height / 2;
  const paddingX = 24;
  const trackWidth = width - paddingX * 2;

  // Render tick marks along the rail
  const ticks: string[] = [];
  for (let i = 0; i <= 10; i++) {
    const tx = paddingX + (trackWidth / 10) * i;
    const isMajor = i === 0 || i === 5 || i === 10;
    const tHeight = isMajor ? 8 : 4;
    ticks.push(`<line x1="${tx}" y1="${railY - tHeight / 2}" x2="${tx}" y2="${railY + tHeight / 2}" stroke="${isMajor ? '#5f757b' : '#2d3a3f'}" stroke-width="${isMajor ? 1.2 : 0.8}"/>`);
  }

  // Render participant markers
  const markers = participants.map((p) => {
    const rawPos = Math.min(100, Math.max(0, p.ct));
    const posX = paddingX + (rawPos / 100) * trackWidth;
    const isActive = p.id === activeActorId;
    const isHero = p.kind === 'hero';
    const isBoss = p.kind === 'boss';
    const isEnemy = p.kind === 'enemy' || isBoss;
    const isUndead = p.kind === 'undead';

    let markerColor = '#8c9ea3';
    let borderColor = '#425459';
    let glowColor = 'none';

    if (isHero) {
      markerColor = '#e6b170';
      borderColor = '#ffd494';
      glowColor = p.isStopped ? 'rgba(230, 177, 112, 0.9)' : 'rgba(230, 177, 112, 0.4)';
    } else if (isUndead) {
      markerColor = '#4ecba8';
      borderColor = '#7ee0c5';
      glowColor = 'rgba(78, 203, 168, 0.5)';
    } else if (isEnemy) {
      markerColor = isBoss ? '#e63950' : '#b83446';
      borderColor = '#ff8292';
      glowColor = 'rgba(184, 52, 70, 0.6)';
    }

    const label = p.avatarLabel ?? (isHero ? 'H' : isUndead ? 'U' : isBoss ? 'B' : 'E');

    // Turn Stop Geometric Octagram (Hero Special Indicator - Zero Emojis)
    const turnStopSymbol = (isHero && p.isStopped)
      ? `<path d="M ${posX} ${railY - 14} L ${posX + 2.5} ${railY - 10} L ${posX + 6} ${railY - 10} L ${posX + 3.5} ${railY - 7.5} L ${posX + 5} ${railY - 4} L ${posX} ${railY - 6.5} L ${posX - 5} ${railY - 4} L ${posX - 3.5} ${railY - 7.5} L ${posX - 6} ${railY - 10} L ${posX - 2.5} ${railY - 10} Z" fill="#ffd494" stroke="#e6b170" stroke-width="0.7"/>`
      : '';

    return `
      <!-- Participant ${sanitizeText(p.id)} -->
      <g transform="translate(0, 0)" style="cursor: pointer;">
        ${turnStopSymbol}
        <!-- Halo Ring for Active / Ready -->
        ${(isActive || (isHero && p.isStopped)) ? `
          <circle cx="${posX}" cy="${railY}" r="11" fill="none" stroke="${borderColor}" stroke-width="1.5" stroke-dasharray="3 2" style="filter: drop-shadow(0 0 4px ${glowColor});"/>
        ` : ''}
        <!-- Main Marker Base -->
        <circle cx="${posX}" cy="${railY}" r="8.5" fill="#131b1f" stroke="${borderColor}" stroke-width="1.2"/>
        <circle cx="${posX}" cy="${railY}" r="6.5" fill="${markerColor}" opacity="0.3"/>
        <!-- Text Label -->
        <text x="${posX}" y="${railY + 3.5}" text-anchor="middle" font-family="'Consolas', 'Courier New', monospace" font-size="8.5" font-weight="700" fill="#f3eee1">${sanitizeText(label)}</text>
      </g>
    `;
  }).join('');

  return `
    <svg class="${className}" viewBox="0 0 ${width} ${height}" width="100%" height="${height}" aria-label="CTB Rail Gauge">
      <!-- Rail Track Base -->
      <line x1="${paddingX}" y1="${railY}" x2="${width - paddingX}" y2="${railY}" stroke="#263135" stroke-width="4" stroke-linecap="round"/>
      <line x1="${paddingX}" y1="${railY}" x2="${width - paddingX}" y2="${railY}" stroke="#101619" stroke-width="2" stroke-linecap="round"/>

      <!-- Ticks -->
      ${ticks.join('')}

      <!-- Flow Arrow Head at the right end (ACTION READY) -->
      <path d="M ${width - paddingX + 2} ${railY - 5} L ${width - paddingX + 8} ${railY} L ${width - paddingX + 2} ${railY + 5} Z" fill="#e6b170"/>

      <!-- Markers -->
      ${markers}
    </svg>
  `.trim();
}

/* ==========================================================================
   5. Enemy Threat HUD SVG (敵頭上HPバー、シールドポイント、構え警告ピル)
   ========================================================================== */

/**
 * Generates vector SVG for Enemy Overhead Threat HUD.
 * Pins HP bar, shield points, and stance warning directly over the enemy graphic.
 */
export function enemyThreatHudSvg(
  enemy: ThreatHudEnemyData,
  options?: {
    width?: number;
    height?: number;
    className?: string;
  }
): string {
  const width = options?.width ?? 280;
  const height = options?.height ?? 64;
  const className = options?.className ?? 'nb-enemy-threat-hud-svg';

  const hpRatio = Math.max(0, Math.min(1.0, enemy.hp / Math.max(1, enemy.maxHp)));
  const barWidth = 190;
  const barHeight = 8;
  const barX = (width - barWidth) / 2;
  const barY = 22;

  // Render Shield Hexagons/Diamonds (Max 5)
  const maxShield = enemy.maxShield ?? 5;
  const shieldIcons: string[] = [];
  const shieldSpacing = 11;
  const shieldStartX = barX + barWidth - (maxShield * shieldSpacing);

  for (let s = 0; s < maxShield; s++) {
    const sx = shieldStartX + s * shieldSpacing;
    const sy = barY - 7;
    const isFilled = s < enemy.shield;
    shieldIcons.push(`
      <polygon points="${sx},${sy - 4} ${sx + 4},${sy} ${sx},${sy + 4} ${sx - 4},${sy}"
               fill="${isFilled ? '#4ecba8' : '#1d262b'}"
               stroke="${isFilled ? '#7ee0c5' : '#425459'}"
               stroke-width="0.8"
               ${isFilled ? 'style="filter: drop-shadow(0 0 2px rgba(78, 203, 168, 0.7));"' : ''}/>
    `);
  }

  // Intent Stance Warning Pill
  let intentSnippet = '';
  if (enemy.intent) {
    const sev = enemy.intent.severity;
    const pillColor = sev === 'lethal' ? '#b83446' : (sev === 'heavy' ? '#e6b170' : '#425459');
    const pillBg = sev === 'lethal' ? 'rgba(184, 52, 70, 0.25)' : (sev === 'heavy' ? 'rgba(230, 177, 112, 0.2)' : 'rgba(24, 32, 36, 0.7)');
    const warningText = `${enemy.intent.name} -> ${enemy.intent.targetName} (${enemy.intent.remainingCt}ct)`;

    // Geometric Alert Triangle (Zero Emojis)
    const alertIcon = `
      <polygon points="12,4 18,14 6,14" fill="${pillColor}" stroke="#f3eee1" stroke-width="0.5"/>
      <line x1="12" y1="8" x2="12" y2="10.5" stroke="#101619" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="12" cy="12.5" r="0.6" fill="#101619"/>
    `;

    intentSnippet = `
      <!-- Warning Pill -->
      <g transform="translate(${barX}, ${barY + 14})">
        <rect x="0" y="0" width="${barWidth}" height="18" rx="4" fill="${pillBg}" stroke="${pillColor}" stroke-width="0.8"/>
        <g transform="translate(4, 0)">${alertIcon}</g>
        <text x="28" y="12.5" font-family="'Consolas', 'Yu Gothic', sans-serif" font-size="9" font-weight="600" fill="#f3eee1">${sanitizeText(warningText)}</text>
      </g>
    `;
  }

  return `
    <svg class="${className}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-label="Enemy HUD: ${sanitizeText(enemy.name)}">
      <defs>
        <linearGradient id="enemy-hp-grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#b83446"/>
          <stop offset="60%" stop-color="#e63950"/>
          <stop offset="100%" stop-color="#ff7588"/>
        </linearGradient>
      </defs>

      <!-- Boss/Enemy Name & Level -->
      <text x="${barX}" y="${barY - 5}" font-family="'Hiragino Mincho ProN', 'Yu Mincho', serif" font-size="11" font-weight="700" fill="#f3eee1">
        ${sanitizeText(enemy.name)} <tspan font-family="'Consolas', monospace" font-size="9.5" fill="#e6b170">Lv.${enemy.level}</tspan>
      </text>

      <!-- Shield Points -->
      ${shieldIcons.join('')}

      <!-- HP Bar Background -->
      <rect x="${barX}" y="${barY}" width="${barWidth}" height="${barHeight}" rx="2" fill="#101619" stroke="#425459" stroke-width="0.8"/>

      <!-- HP Bar Fill -->
      <rect x="${barX}" y="${barY}" width="${barWidth * hpRatio}" height="${barHeight}" rx="2" fill="url(#enemy-hp-grad)"/>

      <!-- HP Numeric Text -->
      <text x="${barX + barWidth - 4}" y="${barY - 4}" text-anchor="end" font-family="'Consolas', monospace" font-size="8.5" fill="#c8c0b0">
        ${enemy.hp} / ${enemy.maxHp}
      </text>

      <!-- Stance / Intent Pill -->
      ${intentSnippet}
    </svg>
  `.trim();
}

/* ==========================================================================
   6. Abyss Chain Indicator SVG (魔界100層下降の垂直鎖インジケーター)
   ========================================================================== */

/**
 * Generates vector SVG for the 100-Floor Abyss Descent vertical chain indicator.
 */
export function abyssChainSvg(
  depth: number,
  maxDepth: number = 100,
  options?: {
    width?: number;
    height?: number;
    className?: string;
  }
): string {
  const width = options?.width ?? 48;
  const height = options?.height ?? 240;
  const className = options?.className ?? 'nb-abyss-chain-svg';

  const clampedDepth = Math.max(1, Math.min(maxDepth, depth));
  const progress = clampedDepth / maxDepth;
  const chainX = width / 2;

  // Generate interlinked iron chain oval links along vertical line
  const linkCount = 14;
  const linkStep = height / linkCount;
  const chainLinks: string[] = [];

  for (let i = 0; i < linkCount; i++) {
    const ly = i * linkStep + linkStep / 2;
    const isEven = i % 2 === 0;
    if (isEven) {
      // Front-facing link
      chainLinks.push(`
        <ellipse cx="${chainX}" cy="${ly}" rx="4.5" ry="7.5" fill="none" stroke="#425459" stroke-width="1.8"/>
        <ellipse cx="${chainX}" cy="${ly}" rx="2" ry="4.5" fill="#101619"/>
      `);
    } else {
      // Side-profile link
      chainLinks.push(`
        <line x1="${chainX}" y1="${ly - 5}" x2="${chainX}" y2="${ly + 5}" stroke="#263135" stroke-width="2.6" stroke-linecap="round"/>
      `);
    }
  }

  // Descent Marker Position (Elevator / Soul Lantern)
  const markerY = 16 + progress * (height - 32);

  // Depth color shift: Emerald in shallow levels -> Crimson in deepest levels
  const depthHue = progress < 0.5 ? '#4ecba8' : (progress < 0.8 ? '#e6b170' : '#b83446');

  return `
    <svg class="${className}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-label="Abyss Descent Depth B${clampedDepth}">
      <!-- Heavy Iron Chain -->
      <g>
        ${chainLinks.join('')}
      </g>

      <!-- Depth Checkpoints (every 25% marks) -->
      <line x1="${chainX - 8}" y1="${height * 0.25}" x2="${chainX + 8}" y2="${height * 0.25}" stroke="#5f757b" stroke-width="1"/>
      <line x1="${chainX - 8}" y1="${height * 0.50}" x2="${chainX + 8}" y2="${height * 0.50}" stroke="#5f757b" stroke-width="1"/>
      <line x1="${chainX - 8}" y1="${height * 0.75}" x2="${chainX + 8}" y2="${height * 0.75}" stroke="#5f757b" stroke-width="1"/>

      <!-- Current Depth Marker (Soul Lantern Cage) -->
      <g transform="translate(0, 0)">
        <!-- Outer Glow -->
        <circle cx="${chainX}" cy="${markerY}" r="9" fill="${depthHue}" opacity="0.25" style="filter: drop-shadow(0 0 6px ${depthHue});"/>
        <!-- Lantern Hexagon Cage -->
        <polygon points="${chainX},${markerY - 7} ${chainX + 6},${markerY - 3} ${chainX + 6},${markerY + 3} ${chainX},${markerY + 7} ${chainX - 6},${markerY + 3} ${chainX - 6},${markerY - 3}"
                 fill="#101619" stroke="${depthHue}" stroke-width="1.2"/>
        <!-- Internal Glowing Core -->
        <circle cx="${chainX}" cy="${markerY}" r="2.5" fill="#f3eee1"/>
      </g>

      <!-- Current Depth Tag -->
      <rect x="2" y="${Math.min(height - 18, Math.max(2, markerY - 9))}" width="44" height="16" rx="3" fill="#101619" stroke="#425459" stroke-width="0.8" opacity="0.9"/>
      <text x="${chainX}" y="${Math.min(height - 18, Math.max(2, markerY - 9)) + 11.5}" text-anchor="middle" font-family="'Consolas', monospace" font-size="9" font-weight="700" fill="#f3eee1">
        B${clampedDepth}
      </text>
    </svg>
  `.trim();
}

/* ==========================================================================
   7. Additional Vector Support Icons (Stance, Weapon, Armor - Zero Emojis)
   ========================================================================== */

/**
 * Generates vector SVG for tactical stance switches (通常自律, 殲滅, 守護, 妨害).
 */
export function tacticStanceIconSvg(stance: TacticStance, size: number = 20): string {
  switch (stance) {
    case 'annihilate':
      // Two crossed blades (殲滅)
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Stance: Annihilate">
          <path d="M 4 4 L 20 20 M 16 20 L 20 20 L 20 16 M 20 4 L 4 20 M 8 20 L 4 20 L 4 16" fill="none" stroke="#b83446" stroke-width="2" stroke-linecap="round"/>
        </svg>
      `.trim();
    case 'protect':
      // Tower Shield (守護)
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Stance: Protect">
          <path d="M 12 3 L 19 6 V 12 C 19 17 15 20.5 12 22 C 9 20.5 5 17 5 12 V 6 Z" fill="none" stroke="#4ecba8" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M 12 7 V 17 M 8 11 H 16" stroke="#4ecba8" stroke-width="1.2"/>
        </svg>
      `.trim();
    case 'disrupt':
      // Interlocking Rings / Shackles (妨害)
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Stance: Disrupt">
          <circle cx="9" cy="12" r="5" fill="none" stroke="#e6b170" stroke-width="1.8"/>
          <circle cx="15" cy="12" r="5" fill="none" stroke="#e6b170" stroke-width="1.8"/>
        </svg>
      `.trim();
    case 'normal':
    default:
      // Balanced Diamond (通常自律)
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Stance: Normal">
          <polygon points="12,4 20,12 12,20 4,12" fill="none" stroke="#8c9ea3" stroke-width="1.8"/>
          <circle cx="12" cy="12" r="2" fill="#8c9ea3"/>
        </svg>
      `.trim();
  }
}

/**
 * Generates vector SVG for paper-doll equipment slots (主武器, 兜, 鎧, 小手, 具足).
 */
export function armorSlotIconSvg(slot: ArmorSlot, size: number = 24): string {
  switch (slot) {
    case 'mainWeapon':
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Slot: Weapon">
          <path d="M 6 18 L 18 6 M 15 5 L 19 5 L 19 9 M 4 20 L 7 17 M 3 21 L 5 19" stroke="#e6b170" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
      `.trim();
    case 'helm':
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Slot: Helm">
          <path d="M 5 15 C 5 8, 19 8, 19 15 L 17 18 H 7 Z M 8 13 H 16" fill="none" stroke="#8c9ea3" stroke-width="1.6" stroke-linejoin="round"/>
        </svg>
      `.trim();
    case 'armor':
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Slot: Armor">
          <path d="M 7 4 L 12 7 L 17 4 L 20 8 L 18 20 H 6 L 4 8 Z" fill="none" stroke="#8c9ea3" stroke-width="1.6" stroke-linejoin="round"/>
        </svg>
      `.trim();
    case 'gauntlet':
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Slot: Gauntlet">
          <path d="M 6 18 V 10 L 9 5 L 15 5 L 18 10 V 18 Z M 6 12 H 18" fill="none" stroke="#8c9ea3" stroke-width="1.6"/>
        </svg>
      `.trim();
    case 'greaves':
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Slot: Greaves">
          <path d="M 7 4 H 11 L 10 19 L 6 20 Z M 13 4 H 17 L 18 20 L 14 19 Z" fill="none" stroke="#8c9ea3" stroke-width="1.6" stroke-linejoin="round"/>
        </svg>
      `.trim();
  }
}

/* ==========================================================================
   7. Global Bottom Navigation Icons (全画面ボトムナビ用幾何SVG)
   ========================================================================== */

export type NavTabKind = 'stronghold' | 'descent' | 'formation' | 'forge' | 'crypt';

/**
 * Generates vector SVG for the 5 global bottom navigation tabs.
 */
export function bottomNavIconSvg(tab: NavTabKind, size: number = 24, isActive: boolean = false): string {
  const strokeColor = isActive ? '#e6b170' : '#8c9ea3';
  const fillColor = isActive ? 'rgba(230, 177, 112, 0.15)' : 'none';

  switch (tab) {
    case 'stronghold':
      // Fortress / Throne icon
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Nav: Stronghold">
          <path d="M 4 21 V 9 L 12 3 L 20 9 V 21 H 15 V 14 H 9 V 21 Z" fill="${fillColor}" stroke="${strokeColor}" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M 12 8 V 11" stroke="${strokeColor}" stroke-width="1.5"/>
        </svg>
      `.trim();
    case 'descent':
      // Downward Abyss Gate / Descent Arrows
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Nav: Descent">
          <path d="M 4 5 H 20 M 6 10 L 12 16 L 18 10 M 12 5 V 19" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      `.trim();
    case 'formation':
      // 3-Slot Undead Triangle Formation
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Nav: Formation">
          <circle cx="12" cy="6" r="3" fill="${fillColor}" stroke="${strokeColor}" stroke-width="1.8"/>
          <circle cx="6" cy="18" r="3" fill="${fillColor}" stroke="${strokeColor}" stroke-width="1.8"/>
          <circle cx="18" cy="18" r="3" fill="${fillColor}" stroke="${strokeColor}" stroke-width="1.8"/>
          <path d="M 12 9 L 6 15 M 12 9 L 18 15" stroke="${strokeColor}" stroke-width="1.2" stroke-dasharray="2 2"/>
        </svg>
      `.trim();
    case 'forge':
      // Anvil & Living Blade Hammer
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Nav: Forge">
          <path d="M 4 15 H 20 L 18 20 H 6 Z M 7 9 L 14 3 L 17 6 L 10 12 Z" fill="${fillColor}" stroke="${strokeColor}" stroke-width="1.8" stroke-linejoin="round"/>
        </svg>
      `.trim();
    case 'crypt':
      // Soul Urn / Crypt Tombstone
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Nav: Crypt">
          <path d="M 6 21 V 9 C 6 5, 18 5, 18 9 V 21 Z M 9 12 H 15 M 12 9 V 16" fill="${fillColor}" stroke="${strokeColor}" stroke-width="1.8" stroke-linejoin="round"/>
        </svg>
      `.trim();
  }
}

/* ==========================================================================
   8. Route & Exploration Symbols (Slay the Spire / Buriedbornes 式シンボル)
   ========================================================================== */

export type RouteSymbolKind = 'enemy' | 'elite' | 'treasure' | 'event' | 'rest';

/**
 * Generates vector SVG for exploration nodes and route cards.
 */
export function routeSymbolSvg(kind: RouteSymbolKind, size: number = 28): string {
  switch (kind) {
    case 'enemy':
      // Crossed Scythes / Horned Skull outline
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Route: Enemy">
          <path d="M 5 6 C 5 3, 9 3, 10 6 C 11 9, 13 9, 14 6 C 15 3, 19 3, 19 6 C 19 12, 17 18, 12 21 C 7 18, 5 12, 5 6 Z" fill="none" stroke="#b83446" stroke-width="1.8"/>
          <circle cx="9" cy="11" r="1.5" fill="#b83446"/>
          <circle cx="15" cy="11" r="1.5" fill="#b83446"/>
          <path d="M 10 16 H 14" stroke="#b83446" stroke-width="1.5"/>
        </svg>
      `.trim();
    case 'elite':
      // Crowned Demon Skull
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Route: Elite Enemy">
          <path d="M 4 8 L 8 4 L 12 8 L 16 4 L 20 8 V 14 C 20 18, 12 22, 12 22 C 12 22, 4 18, 4 14 Z" fill="none" stroke="#e6b170" stroke-width="2" stroke-linejoin="round"/>
          <circle cx="9" cy="12" r="1.5" fill="#e6b170"/>
          <circle cx="15" cy="12" r="1.5" fill="#e6b170"/>
          <path d="M 10 17 H 14" stroke="#e6b170" stroke-width="1.5"/>
        </svg>
      `.trim();
    case 'treasure':
      // Ornate Iron Relic Chest
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Route: Treasure">
          <path d="M 3 10 C 3 7, 21 7, 21 10 V 20 H 3 Z M 3 10 H 21" fill="none" stroke="#4ecba8" stroke-width="1.8"/>
          <rect x="10.5" y="9" width="3" height="4" fill="#4ecba8"/>
          <path d="M 7 10 V 20 M 17 10 V 20" stroke="#4ecba8" stroke-width="1.2"/>
        </svg>
      `.trim();
    case 'event':
      // Mystical Soul Eye / Shroud
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Route: Event">
          <path d="M 3 12 C 7 6, 17 6, 21 12 C 17 18, 7 18, 3 12 Z" fill="none" stroke="#8c9ea3" stroke-width="1.8"/>
          <circle cx="12" cy="12" r="3" fill="#8c9ea3"/>
          <path d="M 12 3 V 5 M 12 19 V 21" stroke="#8c9ea3" stroke-width="1.5"/>
        </svg>
      `.trim();
    case 'rest':
      // Pale Soul Bonfire
      return `
        <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-label="Route: Rest">
          <path d="M 5 20 L 19 20 M 7 18 L 17 18" stroke="#8c9ea3" stroke-width="2" stroke-linecap="round"/>
          <path d="M 12 3 C 14 8, 18 11, 16 16 C 14 18, 10 18, 8 16 C 6 12, 10 9, 12 3 Z" fill="none" stroke="#4ecba8" stroke-width="1.8"/>
          <path d="M 12 10 C 13 12, 14 14, 13 15 C 12 16, 11 16, 10 15 C 9 14, 11 12, 12 10 Z" fill="#4ecba8"/>
        </svg>
      `.trim();
  }
}

/* ==========================================================================
   9. Stronghold Backdrop SVG (黒鉄のアジト空間・玉座と篝火)
   ========================================================================== */

/**
 * Generates vector SVG for the Stronghold backdrop (Black Iron Throne & Soul Brazier).
 */
export function strongholdBackdropSvg(width: number = 360, height: number = 240): string {
  return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" height="100%" class="nb-stronghold-backdrop-svg" preserveAspectRatio="xMidYMid meet" aria-label="Stronghold Throne Room">
      <defs>
        <linearGradient id="nb-throne-bg" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#180e10" stop-opacity="0.9"/>
          <stop offset="50%" stop-color="#101619" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="#080a0c" stop-opacity="1.0"/>
        </linearGradient>
        <radialGradient id="nb-brazier-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#4ecba8" stop-opacity="0.4"/>
          <stop offset="60%" stop-color="#241517" stop-opacity="0.1"/>
          <stop offset="100%" stop-color="#101619" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#nb-throne-bg)"/>

      <!-- Ambient brazier light cones -->
      <circle cx="${width * 0.2}" cy="${height * 0.6}" r="60" fill="url(#nb-brazier-glow)"/>
      <circle cx="${width * 0.8}" cy="${height * 0.6}" r="60" fill="url(#nb-brazier-glow)"/>

      <!-- Arched Crypt Pillars -->
      <path d="M ${width * 0.1} ${height} V ${height * 0.25} C ${width * 0.1} ${height * 0.15}, ${width * 0.3} ${height * 0.15}, ${width * 0.3} ${height * 0.25} V ${height}" fill="none" stroke="#253238" stroke-width="2"/>
      <path d="M ${width * 0.7} ${height} V ${height * 0.25} C ${width * 0.7} ${height * 0.15}, ${width * 0.9} ${height * 0.15}, ${width * 0.9} ${height * 0.25} V ${height}" fill="none" stroke="#253238" stroke-width="2"/>

      <!-- Central Black Iron Throne Silhouettes -->
      <path d="M ${width * 0.38} ${height * 0.75} L ${width * 0.42} ${height * 0.3} L ${width * 0.46} ${height * 0.38} L ${width * 0.5} ${height * 0.24} L ${width * 0.54} ${height * 0.38} L ${width * 0.58} ${height * 0.3} L ${width * 0.62} ${height * 0.75} Z" fill="#151d21" stroke="#425459" stroke-width="1.5"/>
      <rect x="${width * 0.35}" y="${height * 0.75}" width="${width * 0.3}" height="${height * 0.15}" fill="#101619" stroke="#425459" stroke-width="1.5"/>

      <!-- Left Soul Brazier -->
      <path d="M ${width * 0.18} ${height * 0.8} L ${width * 0.22} ${height * 0.8} L ${width * 0.21} ${height * 0.65} L ${width * 0.23} ${height * 0.62} H ${width * 0.17} L ${width * 0.19} ${height * 0.65} Z" fill="#1c2529" stroke="#4ecba8" stroke-width="1.2"/>
      <path d="M ${width * 0.2} ${height * 0.56} C ${width * 0.22} ${height * 0.59}, ${width * 0.21} ${height * 0.62}, ${width * 0.2} ${height * 0.62} C ${width * 0.19} ${height * 0.62}, ${width * 0.18} ${height * 0.59}, ${width * 0.2} ${height * 0.56} Z" fill="#4ecba8"/>

      <!-- Right Soul Brazier -->
      <path d="M ${width * 0.78} ${height * 0.8} L ${width * 0.82} ${height * 0.8} L ${width * 0.81} ${height * 0.65} L ${width * 0.83} ${height * 0.62} H ${width * 0.77} L ${width * 0.79} ${height * 0.65} Z" fill="#1c2529" stroke="#4ecba8" stroke-width="1.2"/>
      <path d="M ${width * 0.8} ${height * 0.56} C ${width * 0.82} ${height * 0.59}, ${width * 0.81} ${height * 0.62}, ${width * 0.8} ${height * 0.62} C ${width * 0.79} ${height * 0.62}, ${width * 0.78} ${height * 0.59}, ${width * 0.8} ${height * 0.56} Z" fill="#4ecba8"/>
    </svg>
  `.trim();
}
