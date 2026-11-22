import { uiEscape as esc } from '../../UIPrimitives.js';

export interface BottomSheetOptions {
  title: string;
  subtitle?: string;
  contentHtml: string;
  footerHtml?: string;
  onClose?: () => void;
  maxHeightVh?: number;
  dismissible?: boolean;
}

/** Native modal sheet. The caller supplies already-escaped content and owns any confirmed action. */
export class BottomSheetComponent {
  private readonly sheet = document.createElement('dialog');
  private opener: HTMLElement | null = null;
  private scrollContainer: HTMLElement | null = null;
  private scrollTop = 0;
  private restoreFocus = true;

  constructor(private readonly options: BottomSheetOptions) {
    this.sheet.className = 'nb-bottom-sheet';
    this.sheet.setAttribute('aria-label', options.title);
    if (options.maxHeightVh) this.sheet.style.maxHeight = `${options.maxHeightVh}dvh`;
    this.sheet.innerHTML = `
      <header class="nb-sheet-header">
        <div>
          <h2 class="nb-sheet-title">${esc(options.title)}</h2>
          ${options.subtitle ? `<span class="nb-sheet-subtitle">${esc(options.subtitle)}</span>` : ''}
        </div>
        ${options.dismissible === false ? '' : '<button type="button" class="nb-sheet-close-btn" autofocus>閉じる</button>'}
      </header>
      <div class="nb-sheet-body">${options.contentHtml}</div>
      ${options.footerHtml ? `<footer class="nb-sheet-footer">${options.footerHtml}</footer>` : ''}`;
    this.sheet.querySelector('.nb-sheet-close-btn')?.addEventListener('click', () => {
      if (!this.sheet.hasAttribute('aria-busy')) this.close();
    });
    this.sheet.addEventListener('cancel', event => {
      if (options.dismissible === false || this.sheet.hasAttribute('aria-busy')) event.preventDefault();
    });
    this.sheet.addEventListener('click', event => {
      if (options.dismissible === false || this.sheet.hasAttribute('aria-busy') || event.target !== this.sheet) return;
      const bounds = this.sheet.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) this.close();
    });
    this.sheet.addEventListener('close', () => {
      if (this.sheet.open) return;
      this.sheet.remove();
      if (this.restoreFocus) {
        if (this.scrollContainer?.isConnected) this.scrollContainer.scrollTop = this.scrollTop;
        if (this.opener?.isConnected) this.opener.focus({ preventScroll: true });
      }
      this.options.onClose?.();
    });
  }

  public getElement(): HTMLDialogElement {
    return this.sheet;
  }

  public lock(): void {
    this.sheet.setAttribute('aria-busy', 'true');
    this.sheet.querySelectorAll('button').forEach(button => { button.disabled = true; });
    this.sheet.querySelector('[data-sheet-busy]')?.removeAttribute('hidden');
  }

  public open(host = document.body, opener: HTMLElement | null = null, scrollContainer: HTMLElement | null = null): void {
    if (this.sheet.open) return;
    this.opener = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    this.scrollContainer = scrollContainer;
    this.scrollTop = scrollContainer?.scrollTop ?? 0;
    this.restoreFocus = true;
    host.append(this.sheet);
    this.sheet.showModal();
  }

  public close(restoreFocus = true): void {
    if (!this.sheet.open) return;
    this.restoreFocus = restoreFocus;
    this.sheet.close();
  }

  public setContent(contentHtml: string): void {
    const body = this.sheet.querySelector('.nb-sheet-body');
    if (body) body.innerHTML = contentHtml;
  }
}
