import { hasNecromanceOpeningIntroPrologue, normalizeDefinitionAreaClueId } from '@necromance/cardinal-engine';
import type { NecromanceSave } from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { gameAudio } from './GameAudio.js';

import catalog from './StoryCatalog.json' with { type: 'json' };
import { registeredAreaBackground } from './MapArtCatalog.js';
import { getDefinitionRegionAreaStatus, getNecromanceOpeningRequests } from '@necromance/core-runtime';

type Page = { speaker: string; text: string; background?: string; effect?: string; overlay?: string; sound?: string };
type Scene = {
  id: string; title: string; area: string; region: string; revision: number;
  gate: { kind: string; ref?: string | number };
  pages: Page[]; template: string; background: string; seconds: number;
  auto: boolean; replay: boolean; skip: boolean;
};
const rows: Scene[] = catalog.scenes;
const scenes: Record<string, Scene> = Object.fromEntries(rows.map(row => [row.id,row]));
const speakers: Record<string,string|null> = catalog.cast.speakers;
export const INTRO_PROLOGUE_LINES = scenes.intro.pages.map(p => p.text);

export const INTRO_PROLOGUE_GUARD_MS = 350;

/**
 * Show the configured intro prologue only once before entering the home hub on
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

  const disabledAttr = guarded ? ' disabled' : '';

  return `
    <main class="nc-intro" data-intro-prologue data-intro-guarded="${guarded}" aria-labelledby="nc-intro-heading">
      ${artwork('intro', clamped)}
      <header class="nc-intro-header">
        <span class="nc-intro-eyebrow">序章</span>
        <button type="button" class="nc-intro-skip" data-intro-skip${disabledAttr}>スキップ</button>
      </header>
      <div class="nc-intro-body">
        <h1 id="nc-intro-heading" class="nb-visually-hidden" tabindex="-1">序章</h1>
        <ol class="nc-intro-lines" aria-live="polite">
          <li class="nc-intro-line is-current" data-intro-line="${clamped}">${esc(INTRO_PROLOGUE_LINES[clamped])}</li>
        </ol>
      </div>
      <footer class="nc-intro-footer">
        <span class="nc-intro-progress" data-intro-step="${clamped + 1}/${INTRO_PROLOGUE_LINES.length}">${clamped + 1} / ${INTRO_PROLOGUE_LINES.length}</span>
        <button type="button" class="nb-primary-btn nc-intro-next" data-intro-next${disabledAttr}>${isFinal ? '拠点へ進む' : '次へ'}</button>
      </footer>
    </main>`;
}

const base = import.meta.env?.BASE_URL ?? './';
function artwork(id: string, page: number) {
  const scene = scenes[id], frame = scene.pages[page];
  const bg = frame.background ?? scene.background;
  const url = bg === '@area' ? registeredAreaBackground(scene.area)?.url : base + bg;
  const actor = scene.template === 'dialogue' && speakers[frame.speaker];
  const layer = frame.effect === 'ship' ? 'airship' : 'wolf';
  return `<div class="nb-film-art" aria-hidden="true">
    <img class="back" style="animation-duration:${scene.seconds}s" src="${esc(url ?? '')}">
    ${frame.overlay ? `<img class="${layer}" src="${esc(base + frame.overlay)}">` : ''}
    ${actor ? `<img class="actor" src="${esc(base + actor)}">` : ''}</div>`;
}

// Device-local presentation only. The save remains the sole authority for access.
type Areas = readonly {id:string; status:(s:NecromanceSave)=>{cleared:boolean}}[];

// A restored copy of the same adventure shares presentation preferences on this device.
// A different seed, starting edition or world cannot inherit them.
export function filmScope(save: NecromanceSave) {
  const initial = save.receipts.initial;
  return JSON.stringify([save.worldId, initial.seed, initial.rulesetVersion]);
}

// Read the persisted projection, including folded checkpoints, never inferred future states.
type BoardRecord = { visited?: {setValues: string[]}; clues?: {setValues: string[]} };

export function hasStoryClue(save: NecromanceSave, area: string, ref: string): boolean {
  const target = normalizeDefinitionAreaClueId(area, ref);
  const board = save.openingProgress?.board;
  if (board) {
    const records = board.definitionAreas as Record<string, BoardRecord> | undefined;
    return Boolean(records?.[area]?.clues?.setValues.some(
      id => normalizeDefinitionAreaClueId(area, id) === target,
    ));
  }
  const owner = save.identity.protagonistId;
  return save.events.outbox.some(e => e.payload.ownerId === owner && e.payload.areaId === area &&
    ['OPENING_BOARD_ENTERED', 'OPENING_BOARD_CLUE_FOUND'].includes(e.kind) &&
    typeof e.payload.clueId === 'string' &&
    normalizeDefinitionAreaClueId(area, e.payload.clueId) === target);
}
function unlocked(save: NecromanceSave, areas: Areas) {
  const narrative = save.presentation?.narrative;
  if (!narrative || narrative.packageDigest !== catalog.storyDigest) return [];
  const observed = new Set(narrative.entries.map(e => e.sceneId));
  const owner = save.identity.protagonistId;
  const first = save.ownership.opportunities.find(o => o.opportunityId === save.story?.firstOpportunityId);
  const board = save.openingProgress?.board;
  const records = board?.definitionAreas as Record<string,BoardRecord> | undefined;
  const statuses = new Map<string,ReturnType<typeof getDefinitionRegionAreaStatus>>();
  let requests: ReturnType<typeof getNecromanceOpeningRequests> | undefined;
  return rows.filter(scene => {
    const {area,region,gate:{kind,ref}} = scene;
    const status = () => {
      if (!statuses.has(area)) statuses.set(area,getDefinitionRegionAreaStatus(save,region,area));
      return statuses.get(area)!;
    };
    switch(kind) {
      case 'PROLOGUE': return true;
      case 'OBSERVED': return observed.has(String(ref));
      case 'BINDING': return ref === 'SUCCESS' ? observed.has('NBO_TEXT_ACQUIRED') :
        observed.has('NBO_TEXT_FIRST') && first?.bindingAttempt?.success === false &&
        save.story?.results.NBO_DECIDE?.ownerId === owner;
      case 'CLEAR': return save.openingProgress ? save.openingProgress.clearedAreas.includes(area) :
        (areas.find(a => a.id === area)?.status(save).cleared ?? status().cleared);
      case 'ARRIVAL': return status().visited;
      case 'RETURN': return status().returnedAfterClear;
      case 'REGION_RETURN': return save.progression.regionClears?.[region]?.areaId === area;
      case 'JOB_TIER': return (save.progression.jobs?.gate ?? 0) >= Number(ref);
      case 'VICTORY': return Object.values(save.story?.encounters ?? {}).some(e =>
        e.ownerId === owner && e.definitionId === ref && e.outcome === 'VICTORY' && e.resultId);
      case 'QUEST': return (requests ??= getNecromanceOpeningRequests(save)).some(q =>
        q.areaId === area && q.id === ref && q.status === 'COMPLETED');
      case 'DISCOVER': {
        if (board) return Boolean(records?.[area]?.visited?.setValues.includes(String(ref)));
        return save.events.outbox.some(e => e.payload.ownerId === owner && e.payload.areaId === area &&
          e.kind === 'OPENING_BOARD_ENTERED' && e.payload.tileId === ref);
      }
      case 'CLUE':
        return hasStoryClue(save, area, String(ref));
      default: return false;
    }
  });
}

export function newFilmsForCommand(before: NecromanceSave, after: NecromanceSave, areas: Areas) {
  if (filmScope(before) !== filmScope(after) || after.revision <= before.revision) return [];
  const prior = new Set(unlocked(before,areas).map(row => row.id));
  return unlocked(after,areas).filter(row => row.auto && !prior.has(row.id)).map(row => row.id);
}
export function observedFilms(save: NecromanceSave, areas: Areas) {
  return unlocked(save,areas).filter(row => row.replay).map(row => row.id);
}

export function filmBookmark(world: string, id: string, value?: number) {
  // Revision one keeps the v8 key. Corrected copy resets only the page cursor.
  // 'presented/ID' remains stable, so edits never interrupt an existing adventure.
  const revision = scenes[id]?.revision ?? 1;
  const key = 'nb-film-v8:' + world + ':' + id + (revision > 1 ? '/' + revision : '');
  try {
    if (value !== undefined) localStorage.setItem(key,String(value));
    return Number(localStorage.getItem(key)) || 0;
  } catch { return 0; }
}

export function showFilms(world: string, ids: string[], reduced: boolean, auto = false) {
  if (!ids.length) return;
  // A rollback or repeated settlement cannot silently replay an already presented cut.
  if (auto) ids = ids.filter(id => !filmBookmark(world,'presented/' + id));
  if (!ids.length) return;
  const modal = document.createElement('dialog');
  modal.className = 'nb-film';
  modal.dataset.reduced = String(reduced);
  modal.setAttribute('aria-label',catalog.cast.label);
  document.body.append(modal);
  let audio: HTMLAudioElement | undefined;
  modal.onclose = () => { audio?.pause(); modal.remove(); };
  function play(id: string, page: number) {
    const scene = scenes[id];
    modal.dataset.sceneId = id;
    if (page < 0 || !Number.isInteger(page) || page >= scene.pages.length) page = 0;
    const {text:line,sound} = scene.pages[page];
    filmBookmark(world,'presented/' + id,1);
    filmBookmark(world,id,page);
    modal.innerHTML = `${artwork(id,page)}
      <header>${esc(scene.title)}　${page + 1} / ${scene.pages.length}<button data-stop>中断</button></header>
      <article aria-live="polite">${esc(line)}</article>
      <footer><button data-skip${scene.skip ? '' : ' hidden'}>スキップ</button><button data-next>${page + 1 === scene.pages.length ? '閉じる' : '次へ'}</button></footer>`;
    const finish = (status: number) => {
      filmBookmark(world,id,status);
      if (auto && ids.length > 1) { ids.shift(); play(ids[0],0); }
      else modal.close();
    };
    modal.querySelector<HTMLButtonElement>('[data-stop]')!.onclick = () => modal.close();
    modal.querySelector<HTMLButtonElement>('[data-skip]')!.onclick = () => finish(-2);
    const next = modal.querySelector<HTMLButtonElement>('[data-next]')!;
    next.focus();
    next.onclick = event => {
      const {master,se,muted} = gameAudio.settings;
      if (event.isTrusted && sound && !muted && master && se) {
        audio?.pause();
        audio = new Audio(base + sound);
        audio.volume = Math.min(1,master * se / 10000);
        void audio.play().catch(() => {});
      }
      if (page + 1 === scene.pages.length) finish(-1);
      else play(id,page + 1);
    };
  }
  if (auto) play(ids[0],0);
  else {
    modal.innerHTML = `<header>${esc(catalog.cast.label)}<button>戻る</button></header><section></section>`;
    modal.querySelector('button')!.onclick = () => modal.close();
    for (const id of ids) {
      const b = document.createElement('button');
      const page = filmBookmark(world,id);
      b.dataset.sceneId = id;
      b.textContent = scenes[id].title + '　' + (page > 0 ? '続きから' : page === -1 ? '再生' : '読む');
      b.onclick = () => play(id,page);
      modal.querySelector('section')!.append(b);
    }
  }
  modal.showModal();
}
