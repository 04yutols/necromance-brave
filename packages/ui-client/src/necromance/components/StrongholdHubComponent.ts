/**
 * Necromance Brave - Stronghold Hub Component (HOME)
 * Document Contract: NB-UIUX-ZERO-BASE-2.0.0
 * Immersive stronghold hub featuring Black Iron Throne, Living Blade dialogue,
 * and the 1-Tap Quick Descent Primary CTA bubble.
 * Zero Emojis Policy Enforced.
 */

import { strongholdBackdropSvg } from '../ZeroBaseArt.js';

export interface StrongholdHubOptions {
  depthLabel: string;
  depthSubLabel?: string;
  bladeDialogue: string;
  soulCount: number;
  magicStoneCount: number;
  onDescentClick: () => void;
  onOpenMenuClick: () => void;
}

export class StrongholdHubComponent {
  private container: HTMLElement;
  private options: StrongholdHubOptions;

  constructor(options: StrongholdHubOptions) {
    this.options = options;
    this.container = document.createElement('main');
    this.container.className = 'nb-stronghold-hub';
    this.container.setAttribute('aria-label', '魔王軍前線アジト');
    this.render();
  }

  public getElement(): HTMLElement {
    return this.container;
  }

  public static renderHtml(props: {
    depthLabel: string;
    depthSubLabel?: string;
    bladeDialogue: string;
    soulCount: number;
    magicStoneCount: number;
    destinationTab?: string;
  }): string {
    return `
      <section class="nb-stronghold-hub" aria-label="魔王軍前線アジト">
        <!-- Top Resource Header (6%) -->
        <header class="nb-hub-header">
          <div class="nb-hub-location">
            <span class="nb-location-dot"></span>
            <span class="nb-location-title">魔王軍前線アジト</span>
          </div>
          <div class="nb-hub-resources">
            <div class="nb-res-item">
              <span class="nb-res-label">魂石</span>
              <span class="nb-res-val">${props.soulCount.toLocaleString()}</span>
            </div>
            <div class="nb-res-item">
              <span class="nb-res-label">魔晶石</span>
              <span class="nb-res-val is-magic">${props.magicStoneCount}</span>
            </div>
          </div>
        </header>

        <!-- Center Stage: Throne Room & Living Blade (80%) -->
        <section class="nb-hub-stage">
          <div class="nb-hub-backdrop-wrapper">
            ${strongholdBackdropSvg(360, 260)}
          </div>

          <!-- Living Blade Speech Bubble -->
          <aside class="nb-blade-speech-bubble" aria-live="polite">
            <div class="nb-bubble-speaker">
              <span class="nb-speaker-badge">宿る親友の魂</span>
              <span class="nb-speaker-name">黒鉄の生きた剣</span>
            </div>
            <p class="nb-bubble-text">${props.bladeDialogue}</p>
          </aside>

          <!-- 1-Tap Quick Descent Primary CTA Bubble -->
          <div class="nb-quick-descent-container">
            <button type="button" class="nb-quick-descent-btn" data-tab="${props.destinationTab ?? 'explore'}" data-hub-action="descent">
              <div class="nb-descent-badge">次の出撃目標</div>
              <div class="nb-descent-info">
                <span class="nb-descent-icon">
                  <svg viewBox="0 0 24 24" width="22" height="22">
                    <path d="M 12 4 V 20 M 5 13 L 12 20 L 19 13" fill="none" stroke="#101619" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </span>
                <div class="nb-descent-titles">
                  <span class="nb-descent-main">${props.depthLabel}</span>
                  ${props.depthSubLabel ? `<span class="nb-descent-sub">${props.depthSubLabel}</span>` : ''}
                </div>
              </div>
              <span class="nb-descent-hint">タップで即座に深淵へ降下開始</span>
            </button>
          </div>
        </section>
      </section>
    `.trim();
  }

  public updateOptions(options: Partial<StrongholdHubOptions>): void {
    this.options = { ...this.options, ...options };
    this.render();
  }

  private triggerHaptic(duration: number = 14): void {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(duration);
      } catch {
        // Safe fallback
      }
    }
  }

  private render(): void {
    this.container.innerHTML = `
      <!-- Top Resource Header (6%) -->
      <header class="nb-hub-header">
        <div class="nb-hub-location">
          <span class="nb-location-dot"></span>
          <span class="nb-location-title">魔王軍前線アジト</span>
        </div>
        <div class="nb-hub-resources">
          <div class="nb-res-item">
            <span class="nb-res-label">魂石</span>
            <span class="nb-res-val">${this.options.soulCount.toLocaleString()}</span>
          </div>
          <div class="nb-res-item">
            <span class="nb-res-label">魔晶石</span>
            <span class="nb-res-val is-magic">${this.options.magicStoneCount}</span>
          </div>
          <button type="button" class="nb-hub-menu-btn" data-hub-action="menu" aria-label="システムメニュー">
            <svg viewBox="0 0 24 24" width="18" height="18">
              <path d="M 4 6 H 20 M 4 12 H 20 M 4 18 H 20" stroke="#8c9ea3" stroke-width="2" stroke-linecap="round"/>
            </svg>
          </button>
        </div>
      </header>

      <!-- Center Stage: Throne Room & Living Blade (80%) -->
      <section class="nb-hub-stage">
        <div class="nb-hub-backdrop-wrapper">
          ${strongholdBackdropSvg(360, 260)}
        </div>

        <!-- Living Blade Speech Bubble -->
        <aside class="nb-blade-speech-bubble" aria-live="polite">
          <div class="nb-bubble-speaker">
            <span class="nb-speaker-badge">宿る親友の魂</span>
            <span class="nb-speaker-name">黒鉄の生きた剣</span>
          </div>
          <p class="nb-bubble-text">${this.options.bladeDialogue}</p>
        </aside>

        <!-- 1-Tap Quick Descent Primary CTA Bubble -->
        <div class="nb-quick-descent-container">
          <button type="button" class="nb-quick-descent-btn" data-hub-action="descent">
            <div class="nb-descent-badge">次の出撃目標</div>
            <div class="nb-descent-info">
              <span class="nb-descent-icon">
                <svg viewBox="0 0 24 24" width="22" height="22">
                  <path d="M 12 4 V 20 M 5 13 L 12 20 L 19 13" fill="none" stroke="#101619" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </span>
              <div class="nb-descent-titles">
                <span class="nb-descent-main">${this.options.depthLabel}</span>
                ${this.options.depthSubLabel ? `<span class="nb-descent-sub">${this.options.depthSubLabel}</span>` : ''}
              </div>
            </div>
            <span class="nb-descent-hint">タップで即座に深淵へ降下開始</span>
          </button>
        </div>
      </section>
    `;

    this.container.querySelector('[data-hub-action="descent"]')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.triggerHaptic(18);
      this.options.onDescentClick();
    });

    this.container.querySelector('[data-hub-action="menu"]')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.triggerHaptic(10);
      this.options.onOpenMenuClick();
    });
  }
}
