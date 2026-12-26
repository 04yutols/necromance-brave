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

// Adopted preview v1.0 vector art; the heart is a replaceable interim asset.
function igniteHeartMarkup(){
 // More organic, sculpted black-stone heart with an ancient gilt cage and a soul gem.
 return `<svg viewBox="0 0 320 360" aria-hidden="true"><defs>
 <linearGradient id="ih-metal" x1="0" y1="0" x2="1" y2=".9"><stop stop-color="#e6c78b"/><stop offset=".17" stop-color="#a48655"/><stop offset=".35" stop-color="#574333"/><stop offset=".56" stop-color="#c3a371"/><stop offset=".72" stop-color="#65523a"/><stop offset="1" stop-color="#312a27"/></linearGradient>
 <linearGradient id="ih-edge" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#645b68"/><stop offset=".33" stop-color="#3b3644"/><stop offset=".7" stop-color="#171721"/><stop offset="1" stop-color="#08090e"/></linearGradient>
 <radialGradient id="ih-stone" cx=".39" cy=".3" r=".85"><stop stop-color="#55505c"/><stop offset=".35" stop-color="#2d2b37"/><stop offset=".75" stop-color="#171720"/><stop offset="1" stop-color="#09090d"/></radialGradient>
 <radialGradient id="ih-gem" cx=".37" cy=".28"><stop stop-color="#fff6cb"/><stop offset=".24" stop-color="#e6c37b"/><stop offset=".66" stop-color="#9a6a41"/><stop offset="1" stop-color="#482d4e"/></radialGradient>
 <radialGradient id="ih-glow"><stop stop-color="#e9c1ff"/><stop offset=".22" stop-color="#b26cf6a0"/><stop offset="1" stop-color="#a145eb00"/></radialGradient>
 <clipPath id="ih-outline"><path d="M128 306C101 277 80 250 59 213 40 184 34 146 49 117 65 89 85 87 109 91 109 70 98 55 100 36L117 15 137 30 140 60 152 83C155 50 165 26 184 20L205 29 202 48 190 61 187 83 221 57 249 77 247 103 270 121C291 150 284 186 266 219 245 256 207 302 168 335L144 346Z"/></clipPath>
 </defs>
 <path d="M128 306C101 277 80 250 59 213 40 184 34 146 49 117 65 89 85 87 109 91 109 70 98 55 100 36L117 15 137 30 140 60 152 83C155 50 165 26 184 20L205 29 202 48 190 61 187 83 221 57 249 77 247 103 270 121C291 150 284 186 266 219 245 256 207 302 168 335L144 346Z" fill="url(#ih-stone)" stroke="#0a0910" stroke-width="12" stroke-linejoin="round"/>
 <g clip-path="url(#ih-outline)">
 <path d="M105 30 118 24 132 39 132 73 153 101 129 125 109 91 109 70Z" fill="url(#ih-edge)" stroke="#0f1018" stroke-width="3"/>
 <path d="M154 83 167 46 185 28 201 32 191 49 178 82 172 115 150 133 140 113Z" fill="#44404a" stroke="#14131a" stroke-width="3"/>
 <path d="M188 82 218 64 242 81 230 105 202 132 170 115Z" fill="#3d3845" stroke="#14131a" stroke-width="3"/>
 <path d="M45 121Q68 88 109 99L131 129 99 158 74 199 56 181 43 159Z" fill="#34313c" stroke="#17151e" stroke-width="3"/>
 <path d="M131 127Q150 109 178 122L196 151 175 202 140 219 101 184 99 158Z" fill="#292733" stroke="#15131b" stroke-width="3"/>
 <path d="M196 151 207 122 242 109 269 132 277 158 254 180 230 217 175 202Z" fill="#38333f" stroke="#17151e" stroke-width="3"/>
 <path d="M75 199 99 180 139 219 122 264 89 250 61 211Z" fill="#292830" stroke="#16141d" stroke-width="3"/>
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
 <!-- Soul reliquary and gilded prongs. -->
 <path d="M157 122 184 136 207 165 203 194 181 220 157 232 127 216 106 190 110 160 131 135Z" fill="#16131b" stroke="#242027" stroke-width="8"/>
 <path d="M157 122 184 136 207 165 203 194 181 220 157 232 127 216 106 190 110 160 131 135Z" fill="#27222e" stroke="url(#ih-metal)" stroke-width="4"/>
 <path d="M157 134 180 147 193 178 178 205 157 217 135 203 120 178 134 147Z" fill="url(#ih-gem)" stroke="#e5c68e" stroke-width="2.5"/>
 <path d="M157 134 157 178 134 147Z" fill="#f8dca0"/><path d="M157 134 180 147 157 178Z" fill="#d6ad67"/><path d="M120 178 157 178 135 203Z" fill="#a4714c"/><path d="M157 178 193 178 178 205Z" fill="#825c73"/><path d="M157 178 178 205 157 217Z" fill="#684b6c"/>
 <path d="M157 115l8 10-8 13-8-13ZM100 179l11-9 15 9-15 8ZM214 179l-11-9-15 9 15 8ZM157 242l8-10-8-16-8 16Z" fill="url(#ih-metal)" stroke="#5c4939" stroke-width="1.7"/>
 <g class="vein-live"><circle cx="157" cy="179" r="61" fill="url(#ih-glow)"/><path d="M157 145 175 177 157 210 139 177Z" fill="#e4adff" opacity=".85"/><path d="M157 158 168 178 157 197 146 178Z" fill="#fff0d6"/></g>
 <g fill="none" stroke="#8f775a" stroke-width="4" stroke-linecap="round"><path d="M50 147Q85 169 106 180M208 180Q235 171 278 146"/><path d="M118 266Q135 255 145 233M189 234Q207 223 229 214"/></g>
 </svg>`;
}

function integratedHeartMarkup(){
 const shapes=[
  'M50 159 C26 139 23 118 34 102 Q13 70 28 44 C29 82 67 88 67 119 Q75 139 50 159Z',
  'M73 108 C46 86 64 66 57 42 Q42 15 61 -2 C55 25 89 34 85 63 Q102 87 73 108Z',
  'M120 92 Q92 69 107 48 C102 20 121 8 115 -20 Q143 7 138 38 C156 70 139 80 120 92Z',
  'M179 88 Q158 60 175 38 Q198 13 183 -11 C220 6 213 27 204 44 Q219 69 179 88Z',
  'M232 108 Q207 76 239 51 C262 31 251 9 256 1 Q281 32 267 60 C281 79 259 96 232 108Z',
  'M268 182 Q288 139 277 116 C263 88 284 70 294 59 Q284 96 308 115 C324 151 295 173 268 182Z',
  'M65 230 Q24 211 28 178 C17 158 17 141 23 131 Q28 153 47 164 Q72 188 65 230Z',
  'M252 231 Q270 196 286 190 C291 160 303 147 310 141 Q302 176 310 189 C307 224 282 238 252 231Z',
  'M151 337 Q122 334 108 301 C92 287 92 264 91 252 Q112 275 130 278 Q156 303 151 337Z',
  'M168 334 Q200 315 218 285 Q249 275 252 247 C264 284 231 311 208 329 Q187 345 168 334Z'
 ];
 const defs='<linearGradient id="heart-rim-grad" x1="0" y1="1" x2=".2" y2="0"><stop stop-color="#08010f"/><stop offset=".50" stop-color="#180326"/><stop offset=".82" stop-color="#5e2188"/><stop offset="1" stop-color="#a75ce0"/></linearGradient>';
 const flames='<g class="heart-rim-fire">'+shapes.map((d,i)=>'<path d="'+d+'" fill="url(#heart-rim-grad)" stroke="'+(i%3===1?'#ac6eea':'#66318c')+'" stroke-width="'+(i%3===1?2.2:1.6)+'" opacity="'+(i%3===0?.82:.95)+'"/>').join('')+'</g>';
 const rim='<g class="heart-rim-line" fill="none" stroke="#c58af1" stroke-width="2.3" stroke-linecap="round"><path d="M49 117Q65 89 85 87L109 91M109 70Q101 52 100 36M152 83Q161 45 184 20M187 83Q221 57 249 77M270 121Q291 150 284 186M264 219Q238 266 207 295M168 335L144 346 128 306M80 250Q48 211 43 166"/><path d="M117 15L137 30M184 20L205 29M144 346L168 335" stroke="#f0cafa" stroke-width="1"/></g>';
 return igniteHeartMarkup().replace('</defs>',defs+'</defs>'+flames).replace('</svg>',rim+'</svg>');
}

function vortexMarkup(){
 const paths=['M-12 162 C10 61 122 12 205 51 C280 81 272 172 213 198 C154 224 114 182 150 162','M312 165 C291 277 171 318 91 277 C20 242 22 156 81 129 C137 103 184 133 150 162','M98 -10 C213 1 300 104 254 189 C230 234 156 233 123 189 C110 172 128 148 150 162','M206 330 C88 319 6 217 42 132 C71 75 146 82 176 127 C188 147 168 169 150 162','M0 20 C-7 159 70 256 161 239 C226 224 208 139 166 141 L150 162','M300 305 C307 165 234 63 143 83 C79 99 92 184 135 181 L150 162'];
 return '<svg viewBox="0 0 300 320" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round">'+paths.map((d,i)=>'<path class="vortex-path" d="'+d+'" stroke="'+(i===1||i===4?'#b39559':'#61219a')+'" stroke-width="'+(i%2?9:13)+'" opacity=".75"/><path class="vortex-path" d="'+d+'" stroke="'+(i===1||i===4?'#e5c581':'#bd8af4')+'" stroke-width="'+(i%2?1.8:2.5)+'" opacity=".9"/>').join('')+'</g></svg>';
}

function shadowFlameMarkup(id: string,reach=1){
 const angles=[-87,-56,-19,11,47,82,119,151,184,216,247,270];
 // Asymmetric, curved flame silhouettes; most interior remains near-black.
 let tongues=angles.map((a,i)=>{
  let L=(105+(i%4)*23)*reach,W=20+(i%3)*9,c=i%2?1:-1;
  return '<g transform="rotate('+a+' 150 163)"><path d="M150 163 C'+(105-W*.2)+' 147 '+(150-W*1.2)+' '+(163-L*.37)+' '+(150+c*W*.55)+' '+(163-L*.68)+' Q'+(150+c*W*1.85)+' '+(163-L*.86)+' '+(150+c*W*.7)+' '+(163-L)+' C'+(150+c*W*2.7)+' '+(163-L*.91)+' '+(150+W*1.5)+' '+(163-L*.54)+' '+(150+W*.77)+' '+(163-L*.29)+' Q'+(150+W*.46)+' 150 150 163Z" fill="url(#'+id+'-ink)" stroke="'+(i%3===0?'#9d55d5':'#54217d')+'" stroke-width="'+(i%3===0?1.8:1.1)+'"/><path d="M150 161 Q'+(150+c*W*.95)+' '+(163-L*.27)+' '+(150+c*W*.33)+' '+(163-L*.54)+' T'+(150+c*W*.7)+' '+(163-L)+'" stroke="#a86ae8" stroke-width="1.2" opacity=".62" fill="none"/></g>'
 }).join('');
 return '<svg viewBox="0 0 300 320" aria-hidden="true"><defs><radialGradient id="'+id+'-ink" cx=".5" cy=".72" r=".9"><stop stop-color="#010004"/><stop offset=".56" stop-color="#0d0218"/><stop offset=".86" stop-color="#230839"/><stop offset="1" stop-color="#6925a3"/></radialGradient><radialGradient id="'+id+'-core"><stop stop-color="#020003"/><stop offset=".70" stop-color="#080211"/><stop offset="1" stop-color="#310b50"/></radialGradient></defs>'+tongues+'<ellipse cx="150" cy="163" rx="54" ry="43" fill="url(#'+id+'-core)"/><path d="M102 178 Q78 135 124 128 T192 117 Q216 152 190 182 T102 178" fill="none" stroke="#8c40be" stroke-width="2" opacity=".64"/></svg>';
}

function collapseFunnelMarkup(){
 return '<svg viewBox="0 0 300 320" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g fill="none" stroke-linecap="round">'+Array.from({length:11},(_,i)=>{
 const angle=i*32.72+((i%3)-1)*8,arc=22+i%4*11,reach=160+i%3*26;
 return '<path class="collapse-path" transform="rotate('+angle+' 150 163)" d="M'+(150+arc)+' '+(163-reach)+' Q'+(150+arc*1.06)+' 83 '+(150+arc*.33)+' 128 Q'+(150+arc*.1)+' 149 150 163" stroke="'+(i%5===0?'#b0965a':i%3===0?'#b578ed':'#7132aa')+'" stroke-width="'+(i%3===0?3:1.8)+'"/>';
 }).join('')+'</g></svg>';
}

function coreWarpMarkup(){
 const p=['M-13 75 Q71 70 116 142 Q150 173 184 135 Q237 61 312 63','M-25 239 Q79 248 119 183 Q152 149 184 184 Q236 245 324 232','M45 -16 Q54 75 126 126 Q155 163 122 197 Q53 244 58 334','M257 -16 Q246 73 180 128 Q149 163 181 196 Q240 254 242 336'];
 return '<svg viewBox="0 0 300 320" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g fill="none" stroke-linecap="round">'+p.map((d,i)=>'<path d="'+d+'" stroke="#2e1044" stroke-width="10" opacity=".90"/><path d="'+d+'" stroke="'+(i%2?'#ae75de':'#7738ae')+'" stroke-width="2.2" opacity=".90"/>').join('')+'<ellipse cx="150" cy="163" rx="64" ry="43" stroke="#552179" stroke-width="4" opacity=".65"/><ellipse cx="150" cy="163" rx="30" ry="22" stroke="#bc79e9" stroke-width="2" opacity=".85"/></g></svg>';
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

function playDemon(sequence: Sequence, onImpact: () => void) {
  const {impact, unlock, audio} = finalBattleTimings.demon;
  const arrive = 505, colorAt = 772, pulseAt = 897;
  void gameAudio.playEffect('demon-transform', audio / 1000);
  const dark = sequence.layer('nc-vfx-dark');
  sequence.animate(dark,[{opacity:0},{opacity:1,offset:.13},{opacity:1}],impact);
  const heart = sequence.layer('nc-vfx-heart', integratedHeartMarkup());
  const flame = heart.querySelector('.heart-rim-fire');
  const rim = heart.querySelector('.heart-rim-line');
  if (flame) (flame as SVGElement).style.opacity = '0';
  if (rim) (rim as SVGElement).style.opacity = '0';
  sequence.animate(heart,[{opacity:0,transform:'scale(.68)'},{opacity:1,transform:'scale(.93)',offset:.15},{opacity:1,transform:'scale(.86)',offset:.48},{opacity:1,transform:'scale(1.25)',offset:.535},{opacity:1,transform:'scale(.98)',offset:.61},{opacity:1,transform:'scale(.63)',offset:.69},{opacity:.8,transform:'scale(.13)',offset:.755},{opacity:0,transform:'scale(.025)',offset:.78},{opacity:0,transform:'scale(0)',offset:1}],impact,{easing:'linear'});
  const vortex = sequence.layer('nc-vfx-vortex',vortexMarkup());
  vortex.querySelectorAll<SVGPathElement>('.vortex-path').forEach((path,i)=>{
    const len=path.getTotalLength(), delay=35+i%4*11;
    path.style.strokeDasharray = `${len*.3} ${len*.7}`;
    sequence.animate(path,[{opacity:0,strokeDashoffset:String(len)},{opacity:.8,strokeDashoffset:String(len*.59),offset:.30},{opacity:1,strokeDashoffset:String(len*.33),offset:.65},{opacity:0,strokeDashoffset:'0'}],arrive-delay,{delay,easing:'linear'});
  });
  const caption = sequence.layer('nc-vfx-demon-caption');
  caption.textContent='魂と闇が収束する';
  sequence.later(arrive,()=>{
    vortex.remove(); caption.textContent='ドクン！';
    if(flame) sequence.animate(flame,[{opacity:0,transform:'scale(.89,.81)'},{opacity:1,transform:'scale(1.10,1.09)',offset:.18},{opacity:.82,offset:.45},{opacity:.94,transform:'scale(1.13,1.13)',offset:.73},{opacity:.7}],267,{easing:'linear'});
    if(rim) sequence.animate(rim,[{opacity:0},{opacity:.91,offset:.12},{opacity:.58,offset:.43},{opacity:1,offset:.82},{opacity:.76}],267,{easing:'linear'});
    sequence.timed('nc-vfx-glow',[{opacity:.8,transform:'scale(.36)'},{opacity:.15,offset:.4},{opacity:0,transform:'scale(1.1)'}],140);
  });
  sequence.later(710,()=>{
    caption.textContent='魔力が一点に凝縮する';
    const funnel=sequence.layer('nc-vfx-vortex',collapseFunnelMarkup());
    sequence.animate(funnel,[{opacity:.1,transform:'scale(1.25)'},{opacity:1,offset:.25},{opacity:0,transform:'scale(.07)'}],colorAt-710,{easing:'linear'});
    sequence.later(colorAt-710,()=>funnel.remove());
  });
  sequence.later(colorAt,()=>{
    heart.remove();
    caption.textContent='…'; caption.classList.add('nc-vfx-caption-dark');
    const white=sequence.layer('nc-vfx-white'); white.dataset.finalVfxPhase='white';
    // One brief white field, not repetitive strobing.
    const seed=sequence.layer('nc-vfx-seed');
    sequence.animate(seed,[{transform:'scale(.42)'},{transform:'scale(.42)',offset:.52},{transform:'scale(1.52)',offset:.65},{transform:'scale(.48)',offset:.83},{transform:'scale(.33)'}],impact-colorAt,{easing:'linear'});
    sequence.later(pulseAt-colorAt,()=>{caption.textContent='ドクン…';});
    sequence.later(73,()=>{
      const warp=sequence.layer('nc-vfx-warp',coreWarpMarkup());
      sequence.animate(warp,[{opacity:.05,transform:'scale(1.2,.94)'},{opacity:1,transform:'scale(.96,.74)',offset:.30},{opacity:.95,transform:'scale(.43,.36)',offset:.61},{opacity:0,transform:'scale(.07)'}],145,{easing:'linear'});
    });
  });
  sequence.later(impact,()=>{
    sequence.overlay.replaceChildren();
    sequence.timed('nc-vfx-dark-release',[{opacity:1,transform:'scale(.24)'},{opacity:1,transform:'scale(1.08)',offset:.22},{opacity:0,transform:'scale(2.0)'}],530,shadowFlameMarkup('nb-final-demon-release'));
    sequence.timed('nc-vfx-ring nc-vfx-ring-dark',[{opacity:.9,transform:'scale(.15)'},{opacity:.7,offset:.2},{opacity:0,transform:'scale(2.0)'}],470);
    shake(sequence,'demon'); onImpact();
    sequence.later(310,()=>title(sequence,'魔神化','闇の力を纏う'));
    // The existing committed stage already has the actual job/form art. CSS on
    // that stage retains a dark aura until the runtime leaves ACTIVE.
  });
  sequence.complete(unlock, 320);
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
