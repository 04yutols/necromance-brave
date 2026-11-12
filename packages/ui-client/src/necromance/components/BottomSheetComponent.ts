/**
 * Necromance Brave - Bottom Sheet / Half-Modal Component
 * Document Contract: NB-UIUX-ZERO-BASE-2.0.0
 * Non-intrusive half-modal that slides up from the thumb zone,
 * preserving background game context and preventing user disorientation.
 * Zero Emojis Policy Enforced.
 */

export interface BottomSheetOptions {
  title: string;
  subtitle?: string;
  contentHtml: string;
  onClose?: () => void;
  maxHeightVh?: number; // Defaults to 65vh
}

export class BottomSheetComponent {
  private backdrop: HTMLElement;
  private sheet: HTMLElement;
  private isOpen: boolean = false;
  private onClose?: () => void;

  constructor(options: BottomSheetOptions) {
    this.onClose = options.onClose;

    // Dimmed Backdrop
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'nb-bottom-sheet-backdrop';
    this.backdrop.setAttribute('aria-hidden', 'true');

    // Slide-up Sheet Container
    this.sheet = document.createElement('div');
    this.sheet.className = 'nb-bottom-sheet';
    this.sheet.setAttribute('role', 'dialog');
    this.sheet.setAttribute('aria-modal', 'true');
    this.sheet.setAttribute('aria-label', options.title);

    if (options.maxHeightVh) {
      this.sheet.style.maxHeight = `${options.maxHeightVh}vh`;
    }

    this.render(options);
    this.attachEvents();
  }

  public getElement(): HTMLElement {
    return this.backdrop;
  }

  public open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    document.body.appendChild(this.backdrop);
    // Trigger animation next tick
    requestAnimationFrame(() => {
      this.backdrop.classList.add('is-open');
      this.sheet.classList.add('is-open');
    });
    this.triggerHaptic(10);
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.backdrop.classList.remove('is-open');
    this.sheet.classList.remove('is-open');

    setTimeout(() => {
      if (this.backdrop.parentElement) {
        this.backdrop.parentElement.removeChild(this.backdrop);
      }
      this.onClose?.();
    }, 250);
  }

  private triggerHaptic(duration: number = 10): void {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(duration);
      } catch {
        // Safe fallback
      }
    }
  }

  private attachEvents(): void {
    // Backdrop click closes sheet
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) {
        e.preventDefault();
        this.close();
      }
    });

    // Close button
    const closeBtn = this.sheet.querySelector('.nb-sheet-close-btn');
    closeBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      this.close();
    });

    // Pull-down handle swipe detection
    let startY = 0;
    let currentY = 0;
    const handle = this.sheet.querySelector('.nb-sheet-drag-handle');

    handle?.addEventListener('touchstart', (e: any) => {
      startY = e.touches[0].clientY;
    }, { passive: true });

    handle?.addEventListener('touchmove', (e: any) => {
      currentY = e.touches[0].clientY;
      const diffY = currentY - startY;
      if (diffY > 0) {
        this.sheet.style.transform = `translateY(${diffY}px)`;
      }
    }, { passive: true });

    handle?.addEventListener('touchend', () => {
      const diffY = currentY - startY;
      if (diffY > 80) {
        this.close();
      } else {
        this.sheet.style.transform = '';
      }
      startY = 0;
      currentY = 0;
    });
  }

  public setContent(contentHtml: string): void {
    const bodyEl = this.sheet.querySelector('.nb-sheet-body');
    if (bodyEl) {
      bodyEl.innerHTML = contentHtml;
    }
  }

  private render(options: BottomSheetOptions): void {
    this.sheet.innerHTML = `
      <div class="nb-sheet-drag-handle" aria-label="Swipe down to close">
        <span class="nb-sheet-drag-pill"></span>
      </div>
      <header class="nb-sheet-header">
        <div class="nb-sheet-title-group">
          <h2 class="nb-sheet-title">${options.title}</h2>
          ${options.subtitle ? `<span class="nb-sheet-subtitle">${options.subtitle}</span>` : ''}
        </div>
        <button type="button" class="nb-sheet-close-btn" aria-label="閉じる">
          <svg viewBox="0 0 24 24" width="20" height="20">
            <path d="M 6 6 L 18 18 M 18 6 L 6 18" stroke="#8c9ea3" stroke-width="2" stroke-linecap="round"/>
          </svg>
        </button>
      </header>
      <div class="nb-sheet-body">
        ${options.contentHtml}
      </div>
    `;

    this.backdrop.appendChild(this.sheet);
  }
}

