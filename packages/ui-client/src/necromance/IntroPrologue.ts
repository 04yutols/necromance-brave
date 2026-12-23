import { hasNecromanceOpeningIntroPrologue } from '@necromance/cardinal-engine';
import type { NecromanceSave } from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { scenerySvg } from './OpeningScenery.js';

export const INTRO_PROLOGUE_LINES = [
  '勇者ロリインは、魔王に殺された。',
  '親友である主人公は、その魂を無理やりネクロマンスし、自らの魂に結び付けた。',
  '二人は魔王へ向かい、魔界を下っていく。',
] as const;

export const INTRO_PROLOGUE_GUARD_MS = 350;

/**
 * Show the 3-line intro prologue only once before entering the home hub on
 * newly started saves of editions with OPENING_INTRO_PROLOGUE.
 * Never shown on legacy-started saves (unknown history) or progressed saves.
 */
export function shouldShowIntroPrologue(save: NecromanceSave | undefined): boolean {
  if (!save) return false;
  if (!hasNecromanceOpeningIntroPrologue(save.receipts.initial.rulesetVersion)) return false;
  if (save.receipts.initial.purpose) return false;
  if (save.progression.introPrologueSeen) return false;
  if (save.receipts.base) return false;
  if (save.expedition.serial > 0 || save.expedition.siteId !== 'B0') return false;
  if (save.story?.results.NBO_BEGIN || save.campaign?.active) return false;
  if (save.ownership.ownedIds.length > 0 || Object.keys(save.story?.encounters ?? {}).length > 0) return false;
  return true;
}

export function renderIntroPrologue(step: number, guarded: boolean): string {
  const clamped = Math.max(0, Math.min(INTRO_PROLOGUE_LINES.length - 1, step));
  const isFinal = clamped + 1 >= INTRO_PROLOGUE_LINES.length;
  const visibleLines = INTRO_PROLOGUE_LINES.slice(0, clamped + 1);
  const disabledAttr = guarded ? ' disabled' : '';

  return `
    <main class="nc-intro" data-intro-prologue data-intro-guarded="${guarded}" aria-labelledby="nc-intro-heading">
      <div class="nc-intro-scene" aria-hidden="true">${scenerySvg('outpost')}</div>
      <header class="nc-intro-header">
        <span class="nc-intro-eyebrow">序章</span>
        <button type="button" class="nc-intro-skip" data-intro-skip${disabledAttr}>スキップ</button>
      </header>
      <div class="nc-intro-body">
        <h1 id="nc-intro-heading" class="nb-visually-hidden" tabindex="-1">序章</h1>
        <ol class="nc-intro-lines" aria-live="polite">
          ${visibleLines.map((line, index) =>
            `<li class="nc-intro-line${index === clamped ? ' is-current' : ' is-past'}" data-intro-line="${index}">${esc(line)}</li>`
          ).join('')}
        </ol>
      </div>
      <footer class="nc-intro-footer">
        <span class="nc-intro-progress" data-intro-step="${clamped + 1}/${INTRO_PROLOGUE_LINES.length}">${clamped + 1} / ${INTRO_PROLOGUE_LINES.length}</span>
        <button type="button" class="nb-primary-btn nc-intro-next" data-intro-next${disabledAttr}>${isFinal ? '拠点へ進む' : '次へ'}</button>
      </footer>
    </main>`;
}
