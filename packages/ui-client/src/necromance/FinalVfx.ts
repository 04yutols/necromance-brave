import type { NecromanceCue, NecromanceEquipmentItem } from '@necromance/cardinal-engine';
import type { NecromanceBattleResult } from '@necromance/core-runtime';
import { resolveAdoptedEquipmentIcon } from './EquipmentIconCatalog.js';
import { equipmentNameWithType } from './EquipmentPresentation.js';
import { gameAudio, type EffectName } from './GameAudio.js';
import { uiEscape as esc } from '../UIPrimitives.js';

export type FinalBattleEffect = 'break' | 'demon';
export type FinalDrop = NecromanceBattleResult['drops'][number];
type Rarity = NecromanceEquipmentItem['rarity'];

/** v1.0: the adopted preview's reveal, audio onset and operation-recovery anchors (ms). */
export const finalBattleTimings = {
  break: { audio: 410, impact: 450, unlock: 710 },
  demon: { audio: 310, impact: 990, unlock: 1535 },
} as const;
export const finalDropTimings = {
  COMMON: { audio: 0, impact: 0, unlock: 0 },
  MAGIC: { audio: 0, impact: 60, unlock: 210 },
  RARE: { audio: 65, impact: 205, unlock: 420 },
  EPIC: { audio: 140, impact: 420, unlock: 750 },
  FLOOR_UNIQUE: { audio: 340, impact: 1020, unlock: 1490 },
} as const satisfies Record<Rarity, { audio: number; impact: number; unlock: number }>;
const dropRank: Record<Rarity, number> = { COMMON: 0, MAGIC: 1, RARE: 2, EPIC: 3, FLOOR_UNIQUE: 4 };
const grade: Record<Rarity, string> = { COMMON: 'COMMON', MAGIC: 'MAGIC', RARE: 'RARE', EPIC: 'EPIC', FLOOR_UNIQUE: 'UNIQUE' };
const dropSound: Record<Exclude<Rarity, 'COMMON'>, EffectName> = {
  MAGIC: 'drop-magic', RARE: 'drop-rare', EPIC: 'drop-epic', FLOOR_UNIQUE: 'drop-unique',
};

export function finalBattleEffects(cues: readonly NecromanceCue[]): FinalBattleEffect[] {
  // Preserve committed order and dedupe each major effect, without mistaking a hit,
  // ordinary interrupt, or form dismissal for an awakening/boss break.
  const effects: FinalBattleEffect[] = [];
  for (const cue of cues) {
    const effect = cue.kind === 'interrupt' && cue.detail === 'BOSS_INTENT_BROKEN' ? 'break'
      : cue.kind === 'form' && cue.detail === 'ACTIVE' ? 'demon' : undefined;
    if (effect && !effects.includes(effect)) effects.push(effect);
  }
  return effects;
}

export function acquiredDropItems(drops: readonly FinalDrop[]) {
  return drops.filter(drop => !drop.autoDismantled);
}

export function featuredDropEffect(drops: readonly FinalDrop[]): EffectName | undefined {
  const rarity = featuredDrop(drops)?.item.rarity;
  return rarity && rarity !== 'COMMON' ? dropSound[rarity] : undefined;
}

export function featuredDrop(drops: readonly FinalDrop[]): FinalDrop | undefined {
  return acquiredDropItems(drops).reduce<FinalDrop | undefined>((best, next) =>
    !best || dropRank[next.item.rarity] > dropRank[best.item.rarity] ? next : best, undefined);
}

/** Always visible in the actual settlement, even with motion disabled, or after a reload. */
export function finalDropCards(drops: readonly FinalDrop[]): string {
  return acquiredDropItems(drops).map(({ item }) => {
    const asset = resolveAdoptedEquipmentIcon(item);
    return `<article class="nc-final-drop-card" data-rarity="${item.rarity}" data-acquired-drop="${esc(item.id)}">
      <img src="${asset.url}" alt="" width="48" height="48">
      <div><strong>${grade[item.rarity]}</strong><span>${esc(equipmentNameWithType(item))}</span></div>
    </article>`;
  }).join('');
}

const canAnimate = () => !document.hidden && typeof HTMLElement.prototype.animate === 'function'
  && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

type AnimationOptions = KeyframeAnimationOptions;

/** Presentation only. Owns all its timers, animations and DOM. Replacing the screen
 * or hiding the page never replays a committed event or leaves input locked. */
class Sequence {
  readonly overlay: HTMLDivElement;
  cleanup?: () => void;
  private timers: number[] = [];
  private animations: Animation[] = [];
  private released = false;
  private disposed = false;

  constructor(readonly root: HTMLElement, kind: string, private done: () => void) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'nc-final-vfx';
    this.overlay.dataset.finalVfx = kind;
    this.overlay.setAttribute('aria-hidden', 'true');
    this.root.append(this.overlay);
    this.root.dataset.finalVfxLocked = kind;
  }
  get locked() { return !this.released; }
  layer(cls: string, markup = '') {
    const e = document.createElement('div');
    e.className = cls;
    e.innerHTML = markup;
    this.overlay.append(e);
    return e;
  }
  animate(e: Element, frames: Keyframe[], duration: number, options: AnimationOptions = {}) {
    this.animations.push(e.animate(frames, { duration, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'forwards', ...options }));
  }
  timed(cls: string, frames: Keyframe[], duration: number, markup = '') {
    const e = this.layer(cls, markup);
    this.animate(e, frames, duration);
    this.later(duration + 20, () => e.remove());
    return e;
  }
  later(duration: number, action: () => void) {
    this.timers.push(window.setTimeout(() => {
      if (!this.disposed) {
        // A replaced render must never leave an orphan lock or throw from detached art.
        if (!this.overlay.isConnected) this.clear();
        else {
          try { action(); } catch { this.clear(); }
        }
      }
    }, Math.max(0, duration)));
  }
  release() {
    if (this.released) return;
    this.released = true;
    this.overlay.classList.add('nc-vfx-released');
    delete this.root.dataset.finalVfxLocked;
    this.done();
  }
  complete(unlock: number, tail: number) {
    this.later(unlock, () => this.release());
    this.later(unlock + tail, () => this.clear());
  }
  clear() {
    if (this.disposed) return;
    this.disposed = true;
    this.timers.forEach(clearTimeout);
    this.animations.forEach(animation => animation.cancel());
    this.cleanup?.();
    this.overlay.remove();
    this.release();
  }
}

function shake(sequence: Sequence, kind: FinalBattleEffect | 'rare' | 'epic' | 'unique') {
  const scale = { break: 1, demon: 1.15, rare: .25, epic: .5, unique: .85 }[kind];
  const amp = 22 * scale, duration = 320 * { break: 1, demon: 1.15, rare: .5, epic: .7, unique: .9 }[kind];
  const offsets = [[0,0], [1,-.25], [-.78,.45], [.55,-.3], [-.3,.15], [.16,-.06], [-.06,.03], [0,0]];
  // Shake the live battlefield artwork without moving the HUD or its hit targets.
  const surface = sequence.root.querySelector('[data-live-battle] .nc-battle-art .nb-tableau') ?? sequence.root;
  sequence.animate(surface, offsets.map(([x,y]) => ({
    transform: `translate(${x*amp}px,${y*amp}px) scale(${x === 0 ? 1 : 1+.02*scale*Math.abs(x)})`,
  })), duration, { easing: 'linear', fill: 'none' });
}

function title(sequence: Sequence, heading: string, sub: string) {
  const e = sequence.layer('nc-vfx-title');
  e.textContent = heading;
  const small = document.createElement('small');
  small.textContent = sub;
  e.append(small);
  sequence.animate(e, [{opacity:0,transform:'scale(1.42)'},{opacity:1,transform:'scale(1.03)',offset:.12},{opacity:1,offset:.73},{opacity:0,transform:'scale(.97)'}], 700);
  return e;
}

const crackEdges = [
  [[50,43],[40,33],[45,22],[25,11],[0,0]], [[50,43],[53,29],[50,16],[52,0]],
  [[50,43],[68,35],[74,19],[91,12],[100,0]], [[50,43],[62,48],[76,42],[84,44],[100,44]],
  [[50,43],[61,60],[83,70],[79,82],[100,100]], [[50,43],[43,62],[56,72],[48,86],[53,100]],
  [[50,43],[29,64],[18,70],[16,83],[0,100]], [[50,43],[31,38],[21,48],[9,41],[0,45]],
];
function breakMarkup() {
  const branches = [
    [[40,33],[25,26],[15,12]], [[53,29],[61,16],[58,5]], [[68,35],[79,37],[93,28]],
    [[62,48],[72,61],[90,44]], [[43,62],[29,64],[18,83]], [[56,72],[60,85],[65,100]],
  ];
  const paths = [...crackEdges, ...branches].map(p => `<polyline points="${p.map(n=>n.join(',')).join(' ')}"/>`).join('');
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#141110" stroke-width="1.9">${paths}</g><g stroke="#fff0ba" stroke-width=".75">${paths}</g></g></svg>`;
}

/** Snapshot actual painted artwork, not buttons or live data selectors, into inert glass panes.
 * CSS and SVG source images already belong to this battle. No screenshot service or canvas readback. */
function snapshotBattle(root: HTMLElement): HTMLDivElement {
  const snapshot = document.createElement('div');
  snapshot.className = 'nc-vfx-snapshot';
  const bounds = root.getBoundingClientRect();
  const target = root.querySelector('.nc-battle-art');
  if (!target || bounds.width <= 0 || bounds.height <= 0) return snapshot;
  const rect = target.getBoundingClientRect();
  const field = document.createElement('div');
  field.style.cssText = `position:absolute;left:${rect.left-bounds.left}px;top:${rect.top-bounds.top}px;width:${rect.width}px;height:${rect.height}px;background:${getComputedStyle(target).background};overflow:hidden`;
  snapshot.append(field);
  for (const node of Array.from(target.querySelectorAll<HTMLElement | SVGElement>('img,svg,canvas'))) {
    if (node.closest('button') || node.parentElement?.closest('svg')) continue;
    const box = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    if (!box.width || !box.height || style.opacity === '0' || style.visibility === 'hidden' || style.display === 'none') continue;
    let clone: Element;
    if (node instanceof HTMLCanvasElement) {
      // Canvas is not used by the opening's adopted art. Keep the underlying frame
      // when a legacy renderer supplies one, rather than read/copy mutable pixels.
      continue;
    } else clone = node.cloneNode(true) as Element;
    if (clone instanceof HTMLElement || clone instanceof SVGElement) {
      clone.removeAttribute('class');
      clone.removeAttribute('id');
      clone.querySelectorAll('[id]').forEach(child => child.removeAttribute('id'));
      for (const item of [clone, ...Array.from(clone.querySelectorAll('*'))]) {
        for (const attr of Array.from(item.attributes)) if (attr.name.startsWith('data-') || attr.name.startsWith('aria-')) item.removeAttribute(attr.name);
      }
      clone.style.cssText = `position:absolute;left:${box.left-rect.left}px;top:${box.top-rect.top}px;width:${box.width}px;height:${box.height}px;margin:0;object-fit:${style.objectFit};opacity:${style.opacity};filter:${style.filter};pointer-events:none`;
    }
    field.append(clone);
  }
  return snapshot;
}

function playBreak(sequence: Sequence, onImpact: () => void) {
  const { impact, unlock, audio } = finalBattleTimings.break;
  void gameAudio.playEffect('break-success', audio / 1000);
  const shade = sequence.layer('nc-vfx-break-shade');
  sequence.animate(shade, [{opacity:0},{opacity:.5}], 160, {delay:110});
  const crack = sequence.layer('nc-vfx-crack', breakMarkup());
  crack.style.opacity = '0';
  sequence.later(110, () => {
    crack.style.opacity = '1';
    crack.querySelectorAll<SVGPolylineElement>('polyline').forEach((p,i) => {
      const len = p.getTotalLength();
      p.style.strokeDasharray = String(len);
      sequence.animate(p,[{strokeDashoffset:String(len)},{strokeDashoffset:'0'}], i%14<8?125:85,{delay:(i%14<8?i%14*9:85+(i%14-8)*6),easing:'ease-out'});
    });
  });
  sequence.later(impact, () => {
    shade.remove(); crack.remove();
    const snapshot = snapshotBattle(sequence.root);
    const black = sequence.layer('nc-vfx-black');
    sequence.animate(black,[{opacity:1},{opacity:1,offset:.35},{opacity:0}],760);
    crackEdges.forEach((edge,i) => {
      const next = crackEdges[(i+1)%crackEdges.length];
      const polygon = [...edge, ...next.slice(1).reverse()];
      const pane = sequence.layer('nc-vfx-glass');
      pane.style.clipPath = `polygon(${polygon.map(([x,y])=>x+'% '+y+'%').join(',')})`;
      pane.append(snapshot.cloneNode(true));
      const outline = document.createElement('div');
      outline.className = 'nc-vfx-glass-edge';
      outline.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${polygon.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#fff0ba" stroke-width="1.3" stroke-linejoin="round"/></svg>`;
      pane.append(outline);
      const [x,y] = edge.at(-1)!;
      const [nx,ny] = next.at(-1)!;
      const dx = ((x+nx)/2-50)*1.4, dy = ((y+ny)/2-43)*1.4;
      const a = (i%2?-1:1)*(5+i%3*2);
      sequence.animate(pane,[{opacity:1,transform:'none'},{opacity:1,transform:`translate(${dx*.67}px,${dy*.67}px) rotate(${a}deg)`,offset:.18},{opacity:.94,transform:`translate(${dx*.95}px,${dy*.95+5}px) rotate(${a*1.3}deg) scale(.94)`,offset:.48},{opacity:0,transform:`translate(${dx*2}px,${dy*1.75+90}px) rotate(${a*3}deg) scale(.72)`}],760,{easing:'linear'});
    });
    // The visual cue is decorative only; the gauge and HP are already rendered from the committed state.
    shake(sequence,'break'); onImpact();
    sequence.timed('nc-vfx-ring',[{opacity:.95,transform:'scale(.25)'},{opacity:.7,transform:'scale(.9)',offset:.25},{opacity:0,transform:'scale(1.7)'}],570);
    sequence.later(125,()=>title(sequence,'BREAK','大技中断'));
  });
  sequence.complete(unlock, 500);
}

function igniteHeartMarkup() {
// Two curved, gilt bindings close over the stone without crossing the soul.
 const ribs = [0,1,2].map(i => `<g transform="translate(${i*8} ${i*20}) rotate(${-i*7} 107 202)">
   <path d="M46 125Q55 167 114 175L115 193Q57 176 46 125" fill="url(#ih-metal)" stroke="#160e18" stroke-width="2"/>
   <path d="M49 137Q66 167 110 176" fill="none" stroke="#ffecbc" stroke-width="1.6"/>
   <path d="M60 159Q85 180 107 181" fill="none" stroke="#442535" stroke-width="2"/>
 </g>`).join('');
 const seal = Array.from({length:24}, (_,i) => `<path transform="rotate(${15*i} 157 178)"
    d="M154 124L157 ${i%3 ? 116 : 105} 160 124 157 129Z" fill="url(#ih-metal)" stroke="#170c21"/>`).join('');
 const filigree = `<g>${ribs}<g transform="translate(314 0) scale(-1 1)">${ribs}</g>${seal}
 <path d="M120 246 Q148 267 157 319 Q167 259 217 232 L174 256 157 231 145 254Z" fill="url(#ih-metal)" stroke="#25111c" stroke-width="2"/>
 <path d="M157 245l7 15-7 30-6-30Z" fill="#180a25" stroke="#ffe6a9"/>
 <path d="M102 94Q148 108 157 131 Q178 99 213 86 L174 99 157 66 144 103Z" fill="url(#ih-metal)" stroke="#2e1623" stroke-width="2"/>
 <path d="M157 85l6 20-6 9-6-9Z" fill="#2c102f" stroke="#ffe6a9"/></g>`;

 return `<svg viewBox="0 0 320 360" aria-hidden="true"><defs>
 <linearGradient id="ih-metal" x1="0" y1="0" x2="1" y2=".9"><stop stop-color="#e6c78b"/><stop offset=".17" stop-color="#a48655"/><stop offset=".35" stop-color="#574333"/><stop offset=".56" stop-color="#c3a371"/><stop offset=".72" stop-color="#65523a"/><stop offset="1" stop-color="#312a27"/></linearGradient>
 <linearGradient id="ih-edge" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#b7a2bc"/><stop offset=".33" stop-color="#483255"/><stop offset=".7" stop-color="#110a19"/><stop offset="1" stop-color="#08090e"/></linearGradient>
 <radialGradient id="ih-stone" cx=".39" cy=".3" r=".85"><stop stop-color="#55505c"/><stop offset=".35" stop-color="#2d2b37"/><stop offset=".75" stop-color="#171720"/><stop offset="1" stop-color="#09090d"/></radialGradient>
 <radialGradient id="ih-jewel" cx=".47" cy=".46" r=".54"><stop stop-color="#fffcee"/><stop offset=".24" stop-color="#f79e4b"/><stop offset=".54" stop-color="#932876"/><stop offset=".82" stop-color="#30093e"/><stop offset="1" stop-color="#0d031a"/></radialGradient>
 <radialGradient id="ih-glow"><stop stop-color="#e9c1ff"/><stop offset=".22" stop-color="#b26cf6a0"/><stop offset="1" stop-color="#a145eb00"/></radialGradient>
 <clipPath id="ih-outline"><path d="M128 306C101 277 80 250 59 213 40 184 34 146 49 117 65 89 85 87 109 91 109 70 98 55 100 36L117 15 137 30 140 60 152 83C155 50 165 26 184 20L205 29 202 48 190 61 187 83 221 57 249 77 247 103 270 121C291 150 284 186 266 219 245 256 207 302 168 335L144 346Z"/></clipPath>
 </defs>
 <path d="M128 306C101 277 80 250 59 213 40 184 34 146 49 117 65 89 85 87 109 91 109 70 98 55 100 36L117 15 137 30 140 60 152 83C155 50 165 26 184 20L205 29 202 48 190 61 187 83 221 57 249 77 247 103 270 121C291 150 284 186 266 219 245 256 207 302 168 335L144 346Z" fill="url(#ih-stone)" stroke="#0a0910" stroke-width="12" stroke-linejoin="round"/>
 <g clip-path="url(#ih-outline)">
 <path d="M105 30 118 24 132 39 132 73 153 101 129 125 109 91 109 70Z" fill="url(#ih-edge)" stroke="#0f1018" stroke-width="3"/>
 <path d="M154 83 167 46 185 28 201 32 191 49 178 82 172 115 150 133 140 113Z" fill="url(#ih-edge)" stroke="#14131a" stroke-width="3"/>
 <path d="M188 82 218 64 242 81 230 105 202 132 170 115Z" fill="url(#ih-edge)" stroke="#14131a" stroke-width="3"/>
 <path d="M45 121Q68 88 109 99L131 129 99 158 74 199 56 181 43 159Z" fill="url(#ih-edge)" stroke="#17151e" stroke-width="3"/>
 <path d="M131 127Q150 109 178 122L196 151 175 202 140 219 101 184 99 158Z" fill="url(#ih-edge)" stroke="#15131b" stroke-width="3"/>
 <path d="M196 151 207 122 242 109 269 132 277 158 254 180 230 217 175 202Z" fill="url(#ih-edge)" stroke="#17151e" stroke-width="3"/>
 <path d="M75 199 99 180 139 219 122 264 89 250 61 211Z" fill="url(#ih-edge)" stroke="#16141d" stroke-width="3"/>
 <path d="M139 219 175 202 230 217 208 259 167 302 143 338 121 264Z" fill="#20212b" stroke="#15131b" stroke-width="3"/>
 <path d="M230 217 254 180 277 158Q283 194 264 219L230 263 167 335 167 302 208 259Z" fill="#131720" stroke="#11111a" stroke-width="3"/>
 <g stroke="#81747a" stroke-width="1.5" fill="none" opacity=".66"><path d="M66 122 89 111 110 121 99 131M52 148 63 142 76 155M73 211 96 196 103 209M113 242 100 236 92 242M207 131l27-17 24 20M223 153l24-14 14 12M223 221l-23 13-11 22M161 280l-12 22 6 15M119 46l4 17 14 20M182 39l-9 17-4 24"/></g>
 <g fill="#15141c" opacity=".75"><path d="M66 160l13 5-12 12-9-7Z"/><path d="M110 194l18 14-4 16-16-8Z"/><path d="M234 157l13 11-15 18-7-13Z"/><path d="M157 260l13-9-2 21-11 12Z"/></g>
 <g fill="none" stroke-linecap="round" stroke-linejoin="round">
 <path d="M156 178 137 159 141 133 123 111 126 84 116 68 120 35M156 178l35-10 15-24 28-3 15-20M156 178l-12 40-25 21 14 30-3 21 25 38M144 218l40 14 10 29 27-17M137 159l-27 2-21-19-22 9-15-20" stroke="#1b102c" stroke-width="10"/>
 <path d="M156 178 137 159 141 133 123 111 126 84 116 68 120 35M156 178l35-10 15-24 28-3 15-20M156 178l-12 40-25 21 14 30-3 21 25 38M144 218l40 14 10 29 27-17M137 159l-27 2-21-19-22 9-15-20" stroke="#5c3978" stroke-width="3"/>
 <g class="vein-live"><path d="M156 178 137 159 141 133 123 111 126 84 116 68 120 35M156 178l35-10 15-24 28-3 15-20M156 178l-12 40-25 21 14 30-3 21 25 38M144 218l40 14 10 29 27-17M137 159l-27 2-21-19-22 9-15-20" stroke="#a65ce9" stroke-width="5"/><path d="M156 178 137 159 141 133 123 111 126 84 116 68 120 35M156 178l35-10 15-24 28-3 15-20M156 178l-12 40-25 21 14 30-3 21 25 38M144 218l40 14 10 29 27-17M137 159l-27 2-21-19-22 9-15-20" stroke="#f0d8ff" stroke-width="1.1"/></g></g>
 </g>
 <path d="M128 306C101 277 80 250 59 213 40 184 34 146 49 117 65 89 85 87 109 91 109 70 98 55 100 36L117 15 137 30 140 60 152 83C155 50 165 26 184 20L205 29 202 48 190 61 187 83 221 57 249 77 247 103 270 121C291 150 284 186 266 219 245 256 207 302 168 335L144 346Z" fill="none" stroke="#7f6d59" stroke-width="2.3"/>
 <!-- The binding is a sculpted gold cage: no oversized flat chain crossing the gem. -->
 <g fill="url(#ih-metal)" stroke="#211a21" stroke-width="2.5" stroke-linejoin="round">
 <path d="M51 123 59 101 78 95 91 102 81 117 71 127 72 145 59 153 50 145Z"/>
 <path d="M248 109 269 116 279 139 276 160 263 167 254 152 256 138 244 128Z"/>
 <path d="M78 213 91 202 111 222 123 244 141 260 151 304 143 320 128 307 115 271 96 246Z"/>
 <path d="M252 210 261 217 234 252 209 276 174 303 152 330 143 320 159 288 192 264 221 236Z"/>
 <path d="M102 43 105 33 123 29 134 40 133 53 123 58 110 54Z"/>
 <path d="M168 47 175 31 190 29 201 36 194 49 182 53Z"/>
 </g>
 <g stroke="#e6c891" stroke-width="1.8" fill="none" opacity=".8"><path d="M57 117 69 104 77 103M253 122l13 9 6 14M89 217l21 27 18 26M242 226l-20 24-26 21-27 28M110 40l15-2 5 7M176 40l15-4"/></g>
 <g fill="#1a1520" stroke="#9c7d55" stroke-width="1.7"><circle cx="65" cy="136" r="5"/><circle cx="267" cy="149" r="5"/><circle cx="110" cy="253" r="5"/><circle cx="211" cy="266" r="5"/></g>
 ${filigree}
 <g transform="translate(157 178)">
   <circle r="50" fill="#100819" stroke="url(#ih-metal)" stroke-width="6"/>
   <circle r="43" fill="url(#ih-jewel)" stroke="#edc17d" stroke-width="2"/>
   <path d="M-39 -11Q-25 -50 16 -36 Q-16 -30 -39 -11M38 8Q29 41 -10 39Q20 32 38 8" fill="#fff1ce" opacity=".73"/>
   <path d="M0 -44Q5 -5 32 0Q5 4 0 44Q-6 4 -32 0Q-5 -5 0 -44Z" fill="#ffca6f"/>
   <path d="M0 -28L11 0 0 30 -11 0Z" fill="#fffced"/>
   <circle r="69" fill="url(#ih-glow)" class="vein-live"/>
 </g>
 </svg>`;
}


function lootSigilMarkup(kind: string){
 const unique=kind==='unique',col=unique?'#a778cf':'#d0ad6e',edge=unique?'#6a318e':'#956332';
 const points=Array.from({length:8},(_,i)=>{let a=i*Math.PI/4;return [150+Math.sin(a)*(i%2?75:105),142-Math.cos(a)*(i%2?75:105)]});
 return '<svg viewBox="0 0 300 320" aria-hidden="true"><g fill="none" stroke-linejoin="round" stroke-linecap="round"><circle cx="150" cy="142" r="108" stroke="'+edge+'" stroke-width="4" opacity=".85"/><circle cx="150" cy="142" r="98" stroke="'+col+'" stroke-width="1.25" stroke-dasharray="5 8"/><polygon points="'+points.map(p=>p.join(',')).join(' ')+'" stroke="'+col+'" stroke-width="2.5"/><path d="M150 55 237 142 150 229 63 142Z" stroke="'+edge+'" stroke-width="2.3"/>'+Array.from({length:8},(_,i)=>'<g transform="rotate('+i*45+' 150 142)"><path d="M143 37 150 25 157 37 150 49Z" fill="'+col+'" stroke="'+edge+'" stroke-width="1.8"/><path d="M130 44Q150 32 170 44" stroke="'+edge+'" stroke-width="2"/></g>').join('')+'</g></svg>';
}

function lootRaysMarkup(kind: string){
 const col=kind==='unique'?'#9470c6':kind==='magic'?'#9fd4ea':kind==='rare'?'#a8d4bf':'#e5b66d',edge=kind==='unique'?'#2e0c4e':kind==='magic'?'#5e9eb8':kind==='rare'?'#5f8c7a':'#a46c2d';
 const n=kind==='magic'?5:kind==='rare'?7:kind==='epic'?11:13;
 return '<svg viewBox="0 0 300 320" preserveAspectRatio="none" aria-hidden="true">'+Array.from({length:n},(_,i)=>{let angle=i*360/n+((i%3)-1)*11,len=87+i%5*22,w=4+i%4*4;return '<g transform="rotate('+angle+' 150 142)"><path d="M150 142 Q'+(148-w)+' '+(142-len*.35)+' 150 '+(142-len)+' Q'+(152+w)+' '+(142-len*.38)+' 150 142Z" fill="'+col+'" opacity=".8" stroke="'+edge+'" stroke-width="1.5"/><path d="M150 142 L150 '+(142-len*.74)+'" stroke="'+(kind==='unique'?'#c79aee':kind==='magic'?'#e3f9ff':kind==='rare'?'#e4fff0':'#fff0cb')+'" stroke-width="1.2"/></g>'}).join('')+'</svg>';
}

function lootVortexMarkup(){
 return '<svg viewBox="0 0 300 320" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g transform="translate(150 142)">'+Array.from({length:9},(_,i)=>'<g transform="rotate('+i*40+')"><path d="M-15 -144 Q-81 -107 -48 -58 Q-28 -27 0 0 Q-8 -37 -18 -65 Q-28 -106 5 -144Z" fill="#08030e" stroke="#8138c2" stroke-width="1.5"/><path d="M-17 -143 Q-62 -104 -42 -63 Q-25 -24 0 0" fill="none" stroke="#b278e6" stroke-width="1.15" opacity=".85"/><path d="M-33 -103Q-48 -73 -15 -25" stroke="#48205e" stroke-width="3" fill="none"/></g>').join('')+'</g></svg>';
}

function lootAuraMarkup(){
 return '<svg viewBox="0 0 300 320" aria-hidden="true"><defs><linearGradient id="lootDarkFire" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#12031c"/><stop offset=".58" stop-color="#1a092b"/><stop offset="1" stop-color="#7530a7" stop-opacity=".4"/></linearGradient></defs><g fill="url(#lootDarkFire)" stroke="#6c2c99" stroke-width="1.5"><path d="M54 252Q8 215 44 174Q23 143 47 113Q45 140 68 156Q51 112 92 57Q70 111 99 136Q114 171 99 215Q84 247 126 270Z"/><path d="M246 249Q286 207 251 165Q279 137 253 94Q257 130 230 154Q249 111 208 63Q232 115 203 144Q185 177 199 214Q217 252 175 270Z"/><path d="M82 265Q117 246 112 220Q135 243 151 257Q173 243 192 214Q186 253 221 265Q150 285 82 265Z"/></g><ellipse cx="150" cy="266" rx="94" ry="14" fill="#220831" opacity=".85" stroke="#aa64cf" stroke-width="1.3"/></svg>';
}

const demonBeats = { arrive: 505, white: 772, pulse: 897, ...finalBattleTimings.demon };
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const turn = 2 * Math.PI;

/** All geometry is in a 390-wide field, with the soul gem as origin.
 * Use absolute time so a missed frame never extends a phase or the lock. */
function demonField(canvas: HTMLCanvasElement, root: HTMLElement) {
  const rect = canvas.getBoundingClientRect();
  const density = Math.min(devicePixelRatio || 1, 2, 800 / rect.width, 1660 / rect.height);
  canvas.width = Math.round(rect.width * density);
  canvas.height = Math.round(rect.height * density);
  const ctx = canvas.getContext('2d')!;
  const scale = canvas.width / 390, height = canvas.height / scale;
  const top = -.46 * height;
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, -top * scale);
  const hero = root.querySelector('.nb-unit[data-art-role="PROTAGONIST"]')?.getBoundingClientRect();
  const unit = 390 / rect.width;
  const hx = hero ? (hero.left + hero.width * .5 - rect.left) * unit - 195 : 0;
  const hy = hero ? (hero.bottom - Math.min(hero.width, hero.height) * .54 - rect.top) * unit + top : 64;
  const { arrive, white, pulse, impact, unlock } = demonBeats;

  function disk(x: number, y: number, radius: number, color: string | CanvasGradient) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, turn);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function light(x: number, y: number, radius: number, color: string) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(.33, color + '68');
    gradient.addColorStop(1, color + '00');
    disk(x, y, radius, gradient);
  }
  function stroke(color: string, width: number) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function star(x: number, y: number, reach: number, color: string) {
    light(x, y, reach * .74, color);
    ctx.beginPath();
    ctx.moveTo(x - reach, y);
    for (let i = 1; i < 9; i++) {
      const r = reach * (i % 2 ? .055 : 1);
      ctx.lineTo(x - r * Math.cos(i * turn / 8), y + .55 * r * Math.sin(i * turn / 8));
    }
    ctx.fillStyle = '#fff9ed';
    ctx.fill();
  }
  // Independent blazing heads with tapered wakes. Both paths end at the gem.
  function souls(t: number) {
    const q = clamp(t / arrive);
    for (const sign of [-1, 1]) {
      const hue = sign < 0 ? '#ffa832' : '#a05aff';
      const point = (p: number) => {
        const angle = 1.02 + 3.84 * Math.pow(p, 1.32);
        const r = (1 - p ** 2.7) * 185;
        return [sign * r * Math.cos(angle), sign * r * Math.sin(angle) * 1.24];
      };
      for (let j = 0; j < 3; j++) {
        const ribbon = new Path2D();
        for (const side of [-1, 1]) {
          for (let i = 0; i <= 24; i++) {
            const u = side < 0 ? i / 24 : 1 - i / 24;
            const p = Math.max(0, q - u * (.47 - .06 * j));
            const [x,y] = point(p);
            const spread = (1 - u) * (side * [14, 4, 1.6][j] + Math.sin(u * 11) * j * 4);
            ribbon.lineTo(x + Math.cos(p * 4 + 1) * spread, y + Math.sin(p * 4 + 1) * spread);
          }
        }
        ctx.fillStyle = [hue + '44', hue, '#fff5df'][j];
        ctx.fill(ribbon);
      }
      const [x,y] = point(q);
      light(x,y,73,hue);
      light(x,y,29,'#ffedfc');
      star(x,y,34,hue);
      disk(x,y,7,'#fffdf3');
    }
  }

  function gather(t: number) {
    const beat = clamp((t - arrive) / 150);
    const collapse = clamp((t - 595) / (white - 595));
    const radius = 1 - collapse ** 1.7;
    const energy = Math.sin(Math.PI * Math.sqrt(beat));
    light(0, 0, 240 * radius + 1, '#702bbb');
    // Two offset engraved rings and a short-lived violet corona behind the heart.
    ctx.save();
    ctx.scale(radius, radius);
    ctx.rotate(t * .00065);
    for (let i = 0; i < 72; i++) {
      ctx.rotate(turn / 72);
      ctx.beginPath();
      ctx.moveTo(0, 131);
      ctx.lineTo(0, i % 6 ? 135 : 149);
      stroke(i % 6 ? '#cea4ff52' : '#e9c18a', 1);
      if (i % 6 === 0) {
        ctx.beginPath();
        ctx.arc(0, 0, 129, .02, .5);
        ctx.arc(0, 0, 141, .5, .02, true);
        stroke('#d5ad734d', .9);
      }
    }
    for (let i = 0; i < 28; i++) {
      ctx.rotate(turn / 28);
      const reach = 99 + (i * 47 % 91) * (.51 + energy);
      ctx.beginPath();
      ctx.moveTo(-31,62);
      ctx.bezierCurveTo(-20,95, 17,108, 8,reach);
      ctx.quadraticCurveTo(17,113, 21,68);
      ctx.fillStyle = i % 2 ? '#210532' : '#591084';
      ctx.fill();
      stroke(i % 3 ? '#994bce88' : '#e4baff', .8 + energy);
    }
    ctx.restore();
    if (energy > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, 100 + 157 * Math.sqrt(beat), 0, turn);
      stroke('#d699ff', energy * 4);
    }
    for (let i = 0; i < 62; i++) {
      const phase = (i * .618 + Math.sin(i * 37) * .23 + .24 + t * .00135) % 1;
      const a = i * 2.4 + phase * 1.6;
      const r = (110 + 300 * (1 - phase)) * radius;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x * 1.12 + y * .1, y * 1.12 - x * .1);
      stroke(i % 4 ? '#ce89ff99' : '#ffdf8e', i % 5 ? .9 : 2);
    }
    if (t <= arrive) souls(t);
    if (collapse > .64) star(0,0,80 * (1 - radius),'#ffdd93');
  }

  function inversion(t: number) {
    const q = (t - white) / (impact - white);
    const beat = Math.exp(-(((t - pulse) / 32) ** 2));
    ctx.fillStyle = '#fffefb';
    ctx.fillRect(-195, top, 390, height);
    ctx.save();
    ctx.rotate(-.31 + q * .36);
    ctx.scale(1, .45 + beat * .25);
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4 + q * 2;
      const r = (43 + i * 16) * (1 - q * q);
      ctx.beginPath();
      ctx.arc(0, 0, r, a, a + 1 + i % 4 * .56);
      stroke(i % 4 ? '#4915694d' : '#1c052c', (.4 + 4 * beat) * (1 - i / 19));
    }
    ctx.restore();
    const r = 6 + 22 * beat;
    light(0,0,r * 3.25,'#9138be');
    disk(0,0,r,'#09000e');
    disk(-r * .25,-r * .25,r * .13,'#ebc2ff');
  }

  function release(ms: number) {
    const burst = 1 - (1 - clamp(ms / 235)) ** 3;
    const drawIn = clamp((ms - 119) / 291);
    const wrap = drawIn * drawIn * (3 - 2 * drawIn);
    const fade = 1 - clamp((ms - 325) / (unlock - impact - 325));
    ctx.save();
    ctx.globalAlpha = 1 - drawIn;
    ctx.fillStyle = '#08000e';
    ctx.fillRect(-195, top, 390, height);
    light(0, 0, 60 + 285 * burst, '#9b32ee');
    ctx.beginPath();
    ctx.arc(0,0,12 + burst * 288,0,turn);
    stroke('#e7afff', 1 + 9 * (1 - burst));
    ctx.restore();

    // Each plume bursts out from the singularity, curls back, then lifts up
    // along the actor's silhouette. No foreground flame over the face.
    ctx.globalAlpha = fade;
    const x = hx * wrap, y = hy * wrap;
    ctx.save();
    ctx.translate(x,y);
    for (let i = 0; i < 34; i++) {
      const a = i * 2.39996 + burst * .32;
      const r = (14 + (190 + i * 53 % 297) * burst) * (1 - wrap);
      const side = i % 2 ? 1 : -1;
      const endX = Math.cos(a) * r + side * (28 + i % 6 * 6) * wrap;
      const endY = Math.sin(a) * r - (20 + i * 43 % 97) * wrap;
      const w = (16 + i % 7 * 6) * burst * (1 - wrap) + 3 * wrap;
      const sx = side * 34 * wrap, sy = 47 * wrap;
      const nx = Math.sin(a) * w, ny = -Math.cos(a) * w;
      const curl = Math.sin(i + ms / 120);
      ctx.beginPath();
      ctx.moveTo(sx,sy);
      ctx.bezierCurveTo(endX * .45 + nx, endY * .31 + ny, endX * .65 - nx * curl, endY * .72 - ny * curl, endX,endY);
      ctx.bezierCurveTo(endX * .67 - nx * (curl + .42),endY * .69 - ny * (curl + .42),
        endX * .36 - nx, endY * .42 - ny,sx,sy);
      ctx.fillStyle = i % 4 ? '#090011' : '#42136a';
      ctx.fill();
      stroke(i % 3 ? '#8f41ce' : '#edcfff', i % 5 ? .8 : 2);
    }
    ctx.restore();
    // Heavy gold-white sparks continue outward while the dark current reverses.
    for (let i = 0; i < 86; i++) {
      const a = i * 2.4, speed = 100 + i * 37 % 421;
      const r = 15 + speed * (burst + ms * .0016);
      const dx = Math.cos(a), dy = Math.sin(a);
      const tail = r - (i % 4 ? 20 : 96) * (1 - drawIn);
      ctx.beginPath();
      ctx.moveTo(dx * tail,dy * tail);
      ctx.lineTo(dx * r,dy * r);
      stroke(i % 3 ? '#e6baff' : '#ffda86', i % 4 ? 1 : 3);
      if (i % 7 === 0) star(dx * r,dy * r,13,'#e0a3ff');
    }
    if (wrap < .85) star(x,y,132 * (1 - wrap),'#c46aff');
    ctx.globalAlpha = 1;
  }

  return (elapsed: number) => {
    ctx.clearRect(-195, top, 390, height);
    if (elapsed < white) gather(elapsed);
    else if (elapsed < impact) inversion(elapsed);
    else release(elapsed - impact);
  };
}

function playDemon(sequence: Sequence, onImpact: () => void) {
  const {arrive, white, pulse, impact, unlock, audio} = demonBeats;
  const started = performance.now();
  const dark = sequence.layer('nc-vfx-dark');
  const heart = sequence.layer('nc-vfx-heart', igniteHeartMarkup());
  const canvas = document.createElement('canvas');
  sequence.overlay.append(canvas);
  const paint = demonField(canvas, sequence.root);
  const abort = new AbortController();
  let frame = 0;
  sequence.cleanup = () => {
    cancelAnimationFrame(frame);
    if (sequence.locked) abort.abort();
  };
  const elapsed = () => performance.now() - started;
  sequence.complete(unlock - elapsed(), 320);
  const delay = (ms: number) => (ms - elapsed()) / 1000;
  void gameAudio.playEffect('demon-transform', delay(audio), abort.signal);
  gameAudio.demonPulse(delay(arrive), .32, abort.signal);
  gameAudio.demonPulse(delay(pulse), .19, abort.signal);
  sequence.animate(dark,[{opacity:0},{opacity:1}],85);
  sequence.animate(heart,[
    {opacity:0,transform:'scale(.6)'},
    {opacity:1,transform:'scale(.97)',offset:155/white},
    {transform:'scale(.9,.84)',offset:476/white},
    {transform:'scale(1.24,1.29)',offset:533/white},
    {transform:'scale(1.04,.98)',offset:594/white},
    {transform:'scale(.84,.88)',offset:664/white},
    {opacity:1,transform:'scale(.07,.12)',offset:749/white},
    {opacity:0,transform:'scale(0)'}
  ],white,{easing:'linear',delay:-elapsed()});
  sequence.later(white - elapsed(), () => {
    heart.remove();
    canvas.dataset.finalVfxPhase = 'white';
  });
  sequence.later(impact - elapsed(), () => {
    dark.remove();
    canvas.dataset.finalVfxPhase = 'release';
    shake(sequence,'demon');
    onImpact();
  });
  sequence.later(impact + 278 - elapsed(), () => {
    const label = sequence.layer('nc-vfx-title', '魔神化<small>闇の力を纏う</small>');
    sequence.animate(label,[
      {opacity:0,transform:'scale(1.16)'},{opacity:1,transform:'scale(1)',offset:.14},
      {opacity:1,offset:.54},{opacity:0,transform:'scale(.98)'}
    ],490,{easing:'linear'});
  });
  const render = () => {
    if (!canvas.isConnected || elapsed() >= unlock) { canvas.remove(); return; }
    paint(elapsed());
    frame = requestAnimationFrame(render);
  };
  render();
}


function dropKind(rarity: Rarity) {
  return rarity === 'FLOOR_UNIQUE' ? 'unique' : rarity.toLowerCase();
}

function dropParticles(s: Sequence, rarity: Rarity) {
  const kind=dropKind(rarity),n=kind==='unique'?24:kind==='epic'?17:kind==='rare'?10:5;
  for(let i=0;i<n;i++){
    const a=i*2.399, length=(kind==='unique'?110:kind==='epic'?80:45)+i%4*23,x=Math.cos(a)*length,y=Math.sin(a)*length;
    const el=s.layer('nc-vfx-drop-particle');el.style.width=(3+i%4*2)+'px'; el.style.height=(8+i%4*5)+'px';
    if(kind==='unique'&&i%4===0)el.style.background='#e2b76f';
    s.animate(el,[{opacity:.85,transform:'scale(.45)'},{opacity:1,transform:`translate(${x*.66}px,${y*.66}px) rotate(${a*180/Math.PI}deg)`,offset:.19},{opacity:.7,transform:`translate(${x*.95}px,${y*.95}px) scale(.8)`,offset:.48},{opacity:0,transform:`translate(${x}px,${y-26}px) scale(.22)`}],kind==='unique'?1050:kind==='epic'?610:400,{easing:'linear'});
  }
}
function playEquipmentDrop(s: Sequence, drop: FinalDrop, otherCount: number, playSound: boolean) {
  const {item}=drop, rarity=item.rarity, kind=dropKind(rarity);
  if (rarity==='COMMON') { s.complete(0,0); return; }
  const {audio,impact,unlock}=finalDropTimings[rarity];
  const unique=kind==='unique',epic=kind==='epic',rare=kind==='rare';
  if (playSound) void gameAudio.playEffect(dropSound[rarity],audio/1000);
  s.overlay.dataset.rarity=rarity;
  s.overlay.classList.add('nc-vfx-loot-scene');
  const field=s.layer('nc-vfx-loot-field');
  const pre: HTMLElement[]=[field];
  s.animate(field,[{opacity:.3},{opacity:1,offset:.25},{opacity:1}],impact);
  const focal=s.layer('nc-vfx-focal');pre.push(focal);
  s.animate(focal,[{opacity:0,transform:'scale(.1) rotate(45deg)'},{opacity:.9,transform:'scale(1.6) rotate(45deg)',offset:.48},{opacity:1,transform:'scale(.35) rotate(45deg)'}],impact);
  if(unique||epic||rare){
    const count=unique?12:epic?9:5;
    for(let i=0;i<count;i++){
      const e=s.layer('nc-vfx-thread');pre.push(e);
      const a=i*2.399,x=Math.cos(a)*(70+i%4*24),y=Math.sin(a)*(90+i%4*22),r=a*180/Math.PI;
      s.animate(e,[{opacity:0,transform:`translate(${x}px,${y}px) rotate(${r+180}deg) scaleX(1.2)`},{opacity:.88,transform:`translate(${x*.55}px,${y*.55}px) rotate(${r+180}deg)`,offset:.38},{opacity:0,transform:`rotate(${r+180}deg) scaleX(.03)`}],unique?impact-105:impact,{easing:'linear'});
    }
  }
  if(unique||epic){
    const seal=s.layer('nc-vfx-loot-sigil',unique?lootVortexMarkup():lootSigilMarkup(kind));pre.push(seal);
    s.animate(seal,[{opacity:0,transform:'scale(1.46) rotate(-25deg)'},{opacity:.9,transform:'scale(1.02) rotate(3deg)',offset:.43},{opacity:.95,transform:unique?'scale(.13) rotate(70deg)':'scale(.63)'}],unique?impact-105:impact,{easing:'linear'});
  }
  const panel=s.layer('nc-vfx-loot-panel');
  const gradeLabel=document.createElement('strong');gradeLabel.textContent=grade[rarity];
  const icon=document.createElement('img');icon.src=resolveAdoptedEquipmentIcon(item).url;icon.alt='';
  const name=document.createElement('b');name.textContent=equipmentNameWithType(item);
  const detail=document.createElement('small');detail.textContent=otherCount>0?`ほか ${otherCount} 点獲得`:'装備を獲得';
  panel.append(gradeLabel,icon,name,detail); panel.style.visibility='hidden';
  if(unique){
    s.later(Math.round(impact*.24),()=>{
      panel.style.visibility='visible';
      panel.classList.add('nc-vfx-loot-sealed');
      s.animate(icon,[{opacity:0,transform:'scale(.58) translateY(12px)'},{opacity:1,transform:'scale(.94)',offset:.38},{opacity:1,transform:'scale(.94)',offset:.75},{opacity:1,transform:'scale(.82)'}],impact-105-Math.round(impact*.24),{easing:'linear'});
    });
    s.later(impact-105,()=>{pre.forEach(e=>e.remove());s.layer('nc-vfx-loot-hold');});
  }
  s.later(impact,()=>{
    pre.forEach(e=>e.remove());s.overlay.querySelector('.nc-vfx-loot-hold')?.remove();
    panel.classList.remove('nc-vfx-loot-sealed');panel.style.visibility='visible';
    s.overlay.dataset.finalVfxPhase='revealed';
    const duration=unique?470:epic?340:rare?245:180;
    s.animate(icon,[{opacity:unique?1:0,transform:`scale(${unique?.82:epic?.52:.73})`},{opacity:1,transform:`scale(${unique?1.18:1.08})`,offset:.2},{opacity:1,transform:'scale(1)'}],duration);
    s.animate(gradeLabel,[{opacity:0,transform:'translateY(-12px) scale(1.4)'},{opacity:1,transform:'scale(1.03)',offset:.24},{opacity:1,transform:'scale(1)'}],duration);
    s.timed('nc-vfx-loot-bloom',[{opacity:.9,transform:'scale(.28)'},{opacity:.68,transform:'scale(.8)',offset:.19},{opacity:0,transform:'scale(1.7)'}],unique?500:epic?420:rare?300:210);
    s.timed('nc-vfx-loot-rays',[{opacity:.8,transform:'scale(.22) rotate(-12deg)'},{opacity:1,transform:'scale(1.02)',offset:.22},{opacity:0,transform:'scale(1.9) rotate(7deg)'}],unique?610:epic?420:rare?280:200,unique?lootVortexMarkup():lootRaysMarkup(kind));
    if(rare||epic||unique) {
      shake(s,unique?'unique':epic?'epic':'rare');
      s.timed('nc-vfx-ring nc-vfx-loot-ring',[{opacity:1,transform:'scale(.16)'},{opacity:.82,transform:'scale(.95)',offset:.26},{opacity:0,transform:'scale(1.95)'}],unique?500:epic?440:350);
    }
    if(rare)s.timed('nc-vfx-loot-stripe',[{opacity:0,transform:'translateX(-45%)'},{opacity:.8,transform:'translateX(0)',offset:.29},{opacity:0,transform:'translateX(50%)'}],215);
    if(epic)s.timed('nc-vfx-loot-pillar',[{opacity:.98,transform:'scaleX(.35)'},{opacity:.83,transform:'scaleX(1.4)',offset:.2},{opacity:0,transform:'scaleX(2.5)'}],360);
    if(unique){
      const aura=s.layer('nc-vfx-loot-aura',lootAuraMarkup());
      s.animate(aura,[{opacity:.60,transform:'scale(.97,1)'},{opacity:.86,transform:'scale(1.04,1.09)'},{opacity:.6,transform:'scale(.97,1)'}],2600,{iterations:Infinity,easing:'ease-in-out'});
    }
    dropParticles(s,rarity);
  });
  // Let the committed settlement receive input once the adopted animation's lock
  // ends, then fade the overlay. The acquired item cards remain on that settlement.
  s.later(unlock,()=>s.animate(s.overlay,[{opacity:1},{opacity:0}],310));
  s.complete(unlock,350);
}

export class FinalVfx {
  private sequence?: Sequence;
  get locked() { return this.sequence?.locked ?? false; }
  clear() { const sequence=this.sequence; this.sequence=undefined; sequence?.clear(); }
  battle(root: HTMLElement, kind: FinalBattleEffect, onImpact: () => void, done: () => void): boolean {
    if(!canAnimate())return false;
    this.clear();
    const s=new Sequence(root,kind,done);this.sequence=s;
    try { if(kind==='break')playBreak(s,onImpact);else playDemon(s,onImpact); }
    catch { s.clear(); }
    return true;
  }
  drop(root: HTMLElement,drops: readonly FinalDrop[],playSound:boolean,done:()=>void): boolean {
    const drop=featuredDrop(drops);
    if(!drop || drop.item.rarity==='COMMON' || !canAnimate())return false;
    this.clear();
    const s=new Sequence(root,'drop',done);this.sequence=s;
    try { playEquipmentDrop(s,drop,acquiredDropItems(drops).length-1,playSound); }
    catch { s.clear(); }
    return true;
  }
}
