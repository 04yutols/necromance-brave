import { growthFrame, type Gauge, type Step } from './ResultGrowthPresentation.js';
import { adoptedSkillIconImg } from './SkillIconCatalog.js';
import { resolveAdoptedArtForProtagonist, resolveAdoptedArtForSpecies } from './EnemyArtCatalog.js';
import { undeadArtworkSvg } from './BattleArtwork.js';
import { uiEscape as esc } from '../UIPrimitives.js';

export type S2IconName =
  | 'back'
  | 'camp'
  | 'party'
  | 'tactics'
  | 'gear'
  | 'skills'
  | 'shop'
  | 'quests'
  | 'map'
  | 'lock'
  | 'up'
  | 'down'
  | 'check'
  | 'plus'
  | 'trash'
  | 'skill-sword'
  | 'skill-bind'
  | 'skill-order'
  | 'skill-guard'
  | 'skill-resonance'
  | 'remnant'
  | 'coin'
  | 'potion'
  | 'sparkle';

export function s2Icon(name: S2IconName, cls = 'nc-s2-icon'): string {
  const open = `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">`;
  switch (name) {
    case 'back':
      return `${open}<path d="M15 5l-7 7 7 7"/></svg>`;
    case 'camp':
      return `${open}<path d="M12 4L3.5 19.5h17L12 4z"/><path d="M9.5 19.5L12 13l2.5 6.5"/><path d="M12 4v-1.5"/></svg>`;
    case 'party':
      return `${open}<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="16.5" cy="9.5" r="2.2"/><path d="M15.8 14.8c2 .4 3.6 1.7 4.2 4.2"/></svg>`;
    case 'tactics':
      return `${open}<path d="M5 18l11-11"/><path d="M11 7h5v5"/><path d="M10 13l6 6"/><path d="M12 19h4v-4"/></svg>`;
    case 'gear':
      return `${open}<path d="M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6l7-3z"/><path d="M12 8.5l2.5 3.5-2.5 3.5L9.5 12 12 8.5z"/></svg>`;
    case 'skills':
      return `${open}<path d="M11 3l1.8 5.2L18 10l-5.2 1.8L11 17l-1.8-5.2L4 10l5.2-1.8L11 3z"/><path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z"/></svg>`;
    case 'shop':
      return `${open}<path d="M4 9.5h16l-1.2-4.5H5.2L4 9.5z"/><path d="M5 9.5V19h14V9.5"/><path d="M9.5 19v-5h5v5"/></svg>`;
    case 'quests':
      return `${open}<path d="M6 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M8 8.5h6"/><path d="M8 12h6"/><path d="M8 15.5h4"/></svg>`;
    case 'map':
      return `${open}<path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2v-13z"/><path d="M9 4.5v13"/><path d="M15 6.5v13"/></svg>`;
    case 'lock':
      return `${open}<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1"/></svg>`;
    case 'up':
      return `${open}<path d="M6 15l6-6 6 6"/></svg>`;
    case 'down':
      return `${open}<path d="M6 9l6 6 6-6"/></svg>`;
    case 'check':
      return `${open}<path d="M5.5 12.5l4.2 4.2L18.5 8"/></svg>`;
    case 'plus':
      return `${open}<path d="M12 5v14M5 12h14"/></svg>`;
    case 'trash':
      return `${open}<path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M7 7l1 12h8l1-12"/></svg>`;
    case 'skill-sword':
      return `${open}<path d="M18.5 4.5l1 1-9.5 9.5-2.5.5.5-2.5 10.5-8.5z"/><path d="M7 13l4 4"/><path d="M5.5 18.5l2-2"/></svg>`;
    case 'skill-bind':
      return `${open}<path d="M9.5 14.5l-2 2a3 3 0 0 1-4.2-4.2l2-2"/><path d="M14.5 9.5l2-2a3 3 0 0 1 4.2 4.2l-2 2"/><path d="M8.5 15.5l7-7"/><path d="M10 6l4 12"/></svg>`;
    case 'skill-order':
      return `${open}<path d="M5 19V5l13 4-13 4"/><path d="M14 14l5 5"/><path d="M19 14l-5 5"/></svg>`;
    case 'skill-guard':
      return `${open}<path d="M12 3.5l7 3v5c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9v-5l7-3z"/><path d="M12 8v7"/><path d="M8.5 11.5h7"/></svg>`;
    case 'skill-resonance':
      return `${open}<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><path d="M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg>`;
    case 'remnant':
      return `${open}<polygon points="12,3 19,9.5 15.5,21 8.5,21 5,9.5"/><path d="M12 3v10.5l7-4"/><path d="M12 13.5L8.5 21"/></svg>`;
    case 'coin':
      return `${open}<circle cx="11.5" cy="12" r="7.5"/><polygon points="11.5,8.2 14.3,12 11.5,15.8 8.7,12"/><path d="M17.2 7.5a7.5 7.5 0 0 1 0 9"/></svg>`;
    case 'potion':
      return `${open}<rect x="9.5" y="3" width="5" height="3" rx="1"/><path d="M10.5 6v3l-4 5.8A3.2 3.2 0 0 0 9.1 20h5.8a3.2 3.2 0 0 0 2.6-5.2L13.5 9V6"/><path d="M8.5 14.5h7"/><path d="M12 12.2v4.6M9.7 14.5h4.6"/></svg>`;
    case 'sparkle':
      return `${open}<path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3z"/></svg>`;
  }
}

export function s2SkillIcon(abilityId: string): string {
  return adoptedSkillIconImg(abilityId) || s2Icon(s2SkillIconName(abilityId));
}

function s2SkillIconName(abilityId: string): S2IconName {
  if (abilityId.endsWith('_WEDGE') || abilityId === 'NRA_FOUNDRY_WEDGE' || abilityId === 'NRA_BIND' || abilityId === 'NRA_BINDING' || abilityId === 'NRA_ADHERE' || abilityId === 'NRA_DISRUPT') {
    return 'skill-bind';
  }
  if (abilityId === 'NRA_DOMINION' || abilityId === 'NRA_COUNTER_ORDER' || abilityId.endsWith('_ORDER') || abilityId === 'NRA_TRIUMPH_ORDER') {
    return 'skill-order';
  }
  if (abilityId === 'NRA_BURIAL_GUARD' || abilityId === 'NRA_FOUNDRY_AEGIS' || abilityId === 'NRA_HERO_GUARD' || abilityId === 'NRA_WARD' || abilityId === 'NRA_UNDEAD_GUARD' || abilityId === 'NRA_CARAPACE' || abilityId === 'NRA_AEGIS') {
    return 'skill-guard';
  }
  if (abilityId === 'NRA_RESONANCE') {
    return 'skill-resonance';
  }
  return 'skill-sword';
}

export function s2Header(options: {
  eyebrow: string;
  title: string;
  metaHtml?: string;
  backAttrs?: string;
  backLabel?: string;
  leadingIcon?: S2IconName;
}): string {
  const lead = options.backAttrs
    ? `<button type="button" class="nc-s2-back-btn" ${options.backAttrs} aria-label="${esc(options.backLabel ?? '戻る')}">${s2Icon('back')}</button>`
    : `<span class="nc-s2-lead-badge" aria-hidden="true">${s2Icon(options.leadingIcon ?? 'camp')}</span>`;
  return `<header class="nc-s2-header">
    <div class="nc-s2-header-row">
      ${lead}
      <div class="nc-s2-header-titles">
        <small class="nc-s2-eyebrow">${esc(options.eyebrow)}</small>
        <h1 class="nc-s2-title" tabindex="-1">${esc(options.title)}</h1>
      </div>
      ${options.metaHtml ? `<div class="nc-s2-header-meta">${options.metaHtml}</div>` : ''}
    </div>
    <div class="nc-s2-divider" aria-hidden="true"><span></span><i></i><span></span></div>
  </header>`;
}

export function s2SectionHead(title: string, note = ''): string {
  return `<div class="nc-s2-section-head">
    <h2>${esc(title)}</h2>
    ${note ? `<small>${esc(note)}</small>` : ''}
  </div>`;
}

export function s2Meter(kind: 'hp' | 'sp', current: number, max: number, label: string, showNumbers = true): string {
  const ratio = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 0;
  const lowClass = kind === 'hp' && ratio <= 35 ? ' is-low' : kind === 'hp' && ratio <= 60 ? ' is-mid' : '';
  return `<div class="nc-s2-meter is-${kind}${lowClass}">
    <div class="nc-s2-meter-top">
      <span class="nc-s2-meter-tag">${kind.toUpperCase()}</span>
      ${showNumbers ? `<span class="nc-s2-meter-val">${current} / ${max}</span>` : ''}
    </div>
    <span class="nc-s2-meter-track" role="meter" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${current}">
      <i style="width:${ratio}%"></i>
    </span>
  </div>`;
}

export function s2HeroArtImg(cls = 'nc-s2-hero-art-img'): string {
  const hero = resolveAdoptedArtForProtagonist();
  return `<img class="${cls}" data-adopted-art="${esc(hero.key)}" src="${hero.url}" alt="主人公の立ち絵" decoding="async">`;
}

export function s2UndeadArt(speciesId: string, state: 'deployed' | 'reserve' | 'dispersed', alt = ''): string {
  const adopted = resolveAdoptedArtForSpecies(speciesId);
  if (adopted) {
    return `<img class="nc-s2-undead-img${state === 'dispersed' ? ' is-dispersed' : ''}" data-adopted-art="${esc(adopted.key)}" src="${adopted.url}" alt="${esc(alt)}" decoding="async">`;
  }
  return undeadArtworkSvg(speciesId, state);
}

export function s2LevelText(level: number, cap: number): string {
  return level >= cap ? `Lv.${level} (上限)` : `Lv.${level}`;
}

function gaugeContent(g: Gauge, step: Step, compact: boolean) {
  const xp = g.label === 'EXP', prefix = xp ? 'Lv.' : '★', unit = xp ? 'EXP' : 'pt';
  const {rank, value, need} = step;
  const progress = need ? value + '/' + need : 'MAX';
  const remaining = need ? prefix + (rank + 1) + 'まであと' + (need - value) + unit : 'MAX';
  const title = g.label + ' ' + (compact ? '' : prefix + g.before.rank + ' → ') + prefix + rank;
  return `<div class="nc-growth-heading"><b>${esc(title)}</b><span>${compact ? progress : '+' + g.gain + unit}</span></div>
    <div class="nc-s3-xp-track" role="meter" aria-label="${esc(g.label)}" aria-valuemin="0" aria-valuemax="${need || 1}" aria-valuenow="${need ? value : 1}" aria-valuetext="${remaining}">
      <i style="width:${need ? Math.min(100, value / need * 100) : 100}%"></i>
    </div>${compact ? '' : `<div class="nc-growth-foot">${progress}${need ? '　' + remaining : ''}${g.discarded ? '　上限で破棄 ' + g.discarded + 'EXP' : ''}</div>`}`;
}

export function s2GrowthGauge(g: Gauge, compact = false) {
  return `<div class="nc-growth-meter" ${g.label === 'EXP' ? 'data-result-xp' : 'data-result-mastery'} data-growth="${esc(JSON.stringify(g))}">${gaugeContent(g, g.after, compact)}</div>`;
}

export function animateGrowth(root: HTMLElement, compact: boolean, reduced: () => boolean) {
  if (document.hidden || reduced()) return;
  const meters = Array.from(root.querySelectorAll<HTMLElement>('[data-growth]'), el =>
    ({el, gauge: JSON.parse(el.dataset.growth!) as Gauge})).filter(({gauge}) => gauge.gain > 0);
  if (!meters.length) return;
  const start = performance.now();
  let frame = 0;
  function update() {
    const t = document.hidden || reduced() ? 1 : Math.min(1, (performance.now() - start) / (compact ? 460 : 1000));
    const active = meters[0].el.isConnected;
    if (active) for (const {el, gauge} of meters) el.innerHTML = gaugeContent(gauge, growthFrame(gauge, t), compact);
    if (active && t < 1) frame = requestAnimationFrame(update);
    else document.removeEventListener('visibilitychange', finish);
  }
  function finish() {
    if (!document.hidden) return;
    cancelAnimationFrame(frame);
    for (const {el, gauge} of meters) el.innerHTML = gaugeContent(gauge, gauge.after, compact);
    document.removeEventListener('visibilitychange', finish);
  }
  document.addEventListener('visibilitychange', finish);
  update();
}
