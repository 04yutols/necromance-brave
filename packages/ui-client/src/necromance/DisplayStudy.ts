import { createDisplayFixture, dispatchDisplayCommand, displayCases } from './DisplayFixtures.js';
import type { DisplayCase } from './DisplayFixtures.js';
import { displayOperation, projectDisplayBattle, renderDisplayBattle } from './DisplayBattle.js';
import './display.css';

const root = document.querySelector<HTMLDivElement>('#nb-display')!;
const requested = new URLSearchParams(location.search).get('case');
let selected: DisplayCase = requested && Object.hasOwn(displayCases, requested) ? requested as DisplayCase : 'normal';
let save = createDisplayFixture(selected);
let resumed = selected === 'resumed';
const initialBattle = renderDisplayBattle(projectDisplayBattle(save), resumed);

root.innerHTML = `<header class="nb-frame-header"><b>ネクロマンスブレイブ</b><span>画面基準</span></header>
  <div data-display-stage>${initialBattle}</div><footer class="nb-frame-footer"><label for="nb-case">表示状態</label><select id="nb-case">${Object.entries(displayCases).map(([key, title]) => `<option value="${key}">${title}</option>`).join('')}</select><button type="button" data-display-reset>基準に戻す</button></footer>
  <p role="status" class="nb-sr-only" data-display-status></p>`;

const stage = root.querySelector<HTMLDivElement>('[data-display-stage]')!;
const selector = root.querySelector<HTMLSelectElement>('#nb-case')!;
const status = root.querySelector<HTMLParagraphElement>('[data-display-status]')!;

function render() {
  stage.innerHTML = renderDisplayBattle(projectDisplayBattle(save), resumed);
  selector.value = selected;
}

selector.addEventListener('change', () => {
  selected = selector.value as DisplayCase;
  save = createDisplayFixture(selected);
  resumed = selected === 'resumed';
  render();
});

root.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!button || button.disabled) return;
  if (button.hasAttribute('data-display-reset')) {
    save = createDisplayFixture(selected);
    resumed = selected === 'resumed';
    render();
    return;
  }
  const op = displayOperation(projectDisplayBattle(save), button.dataset.command ?? '');
  if (!op) return;
  save = dispatchDisplayCommand(save, op);
  resumed = false;
  render();
  status.textContent = projectDisplayBattle(save).decision;
  const preferred = stage.querySelector<HTMLButtonElement>(`[data-command="${button.dataset.command}"]:not(:disabled)`);
  (preferred ?? stage.querySelector<HTMLButtonElement>('button:not(:disabled)') ?? selector).focus();
});

selector.value = selected;
