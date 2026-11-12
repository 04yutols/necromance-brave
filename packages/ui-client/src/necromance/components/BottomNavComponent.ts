/**
 * Necromance Brave - Global Bottom Navigation Component
 * Document Contract: NB-UIUX-ZERO-BASE-2.0.0
 * Ergonomic 5-Tab Navigation Bar locked in Natural Thumb Zone.
 * Zero Emojis Policy Enforced.
 */

import { bottomNavIconSvg, NavTabKind } from '../ZeroBaseArt.js';

export interface BottomNavOptions {
  activeTab: NavTabKind;
  onTabChange: (tab: NavTabKind) => void;
  badgeMap?: Partial<Record<NavTabKind, number | boolean>>;
}

export class BottomNavComponent {
  private container: HTMLElement;
  private activeTab: NavTabKind;
  private onTabChange: (tab: NavTabKind) => void;
  private badgeMap: Partial<Record<NavTabKind, number | boolean>>;

  private static readonly TAB_DEFS: Array<{ kind: NavTabKind; label: string; subLabel: string }> = [
    { kind: 'stronghold', label: '拠点', subLabel: 'アジト' },
    { kind: 'descent', label: '出撃', subLabel: '深淵' },
    { kind: 'formation', label: '編成', subLabel: '陣形' },
    { kind: 'forge', label: '鍛造', subLabel: '工房' },
    { kind: 'crypt', label: '死霊庫', subLabel: '所持' },
  ];

  constructor(options: BottomNavOptions) {
    this.activeTab = options.activeTab;
    this.onTabChange = options.onTabChange;
    this.badgeMap = options.badgeMap ?? {};
    this.container = document.createElement('nav');
    this.container.className = 'nb-bottom-nav';
    this.container.setAttribute('aria-label', 'Global Navigation');
    this.render();
  }

  public getElement(): HTMLElement {
    return this.container;
  }

  public setActiveTab(tab: NavTabKind): void {
    if (this.activeTab === tab) return;
    this.activeTab = tab;
    this.render();
  }

  public setBadge(tab: NavTabKind, badge: number | boolean | undefined): void {
    if (badge === undefined) {
      delete this.badgeMap[tab];
    } else {
      this.badgeMap[tab] = badge;
    }
    this.render();
  }

  private triggerHaptic(): void {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // Safe fallback
      }
    }
  }

  public render(): void {
    this.container.innerHTML = `
      <div class="nb-bottom-nav-inner">
        ${BottomNavComponent.TAB_DEFS.map(tab => {
          const isActive = tab.kind === this.activeTab;
          const hasBadge = !!this.badgeMap[tab.kind];
          const badgeCount = typeof this.badgeMap[tab.kind] === 'number' ? this.badgeMap[tab.kind] : null;

          return `
            <button
              type="button"
              class="nb-bottom-nav-item ${isActive ? 'is-active' : ''}"
              data-nav-tab="${tab.kind}"
              aria-selected="${isActive}"
            >
              <div class="nb-nav-icon-wrapper">
                ${bottomNavIconSvg(tab.kind, 22, isActive)}
                ${hasBadge ? `<span class="nb-nav-badge">${badgeCount !== null ? badgeCount : ''}</span>` : ''}
              </div>
              <span class="nb-nav-label">${tab.label}</span>
              <span class="nb-nav-sublabel">${tab.subLabel}</span>
              ${isActive ? '<span class="nb-nav-active-pip"></span>' : ''}
            </button>
          `;
        }).join('')}
      </div>
    `;

    this.container.querySelectorAll<HTMLButtonElement>('[data-nav-tab]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const tab = btn.getAttribute('data-nav-tab') as NavTabKind;
        if (tab && tab !== this.activeTab) {
          this.triggerHaptic();
          this.setActiveTab(tab);
          this.onTabChange(tab);
        }
      });
    });
  }
}

