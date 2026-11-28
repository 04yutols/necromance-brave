import { NecromanceOpeningRules, NecromanceRegionalRules } from '@necromance/cardinal-engine';
import type { OpeningSiteId } from '@necromance/cardinal-engine';
import { getNecromanceOpeningProgress } from '@necromance/core-runtime';
import type { NecromanceSave } from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { explorationChoices, explorationKind, explorationPreview, unavailable } from './OpeningChoices.js';

type Scope = 'region' | 'street';
type Site = OpeningSiteId | 'campaign-enter' | 'street-survey';
type Edge = { a: Site; b: Site };
type Pin = { id: Site; label: string; status: string; caption?: string; current?: boolean; safe?: boolean; buttonAttributes?: string };
type RouteDetail = { id: string; title: string; html: string };
interface MapReview {
  scope?: Scope;
  route?: RouteDetail;
  returning?: boolean;
  inline?: boolean;
}

const opening = NecromanceOpeningRules.snapshot();
const chapters = NecromanceRegionalRules.snapshot().chapters;
const regionLabels: Readonly<Record<string, string>> = {
  NR_FALLEN_CAPITAL: '陥没した王都', NR_GHOST_CITY: '幽霊都市', NR_FORGOTTEN_RIDGE: '忘却の山稜',
  NR_WAR_FORT: '魔将の砦', NR_OLD_TEMPLE: '旧神の神殿', NR_WAILING_BASIN: '慟哭の堆積盆地',
  NR_DEEP_GATEWAY: '直轄深域の関門', NR_CORRUPT_FOREST: '腐海の森', NR_CASTLE_GATE: '絶望の城門',
  NR_CASTLE_LABS: '魔王城深部', NR_THRONE_APPROACH: '玉座への通路', NR_THRONE: '玉座の間',
};
const openingDepth = NecromanceOpeningRules.site('D1_ENTRY').depth!;
export const openingRegionId = chapters.find(chapter => chapter.minDepth <= openingDepth && openingDepth <= chapter.maxDepth)!.regionId;
export const openingAreaName = '崩落街道';

export function campaignMapRegion(depth: number) {
  const id = chapters.find(chapter => chapter.minDepth <= depth && depth <= chapter.maxDepth)?.regionId;
  return id ? { id, label: regionLabels[id] ?? '確保済みの連絡路' } : undefined;
}

export function departureRegions(save: NecromanceSave) {
  const first = { id: openingRegionId, label: regionLabels[openingRegionId] };
  const campaign = save.campaign && explorationChoices(save).some(choice => choice.id === 'campaign-enter') ?
    campaignMapRegion(save.campaign.connectedThrough) : undefined;
  return campaign && campaign.id !== first.id ? [first, campaign] : [first];
}

const openingAreaMilestones = ['NBO_FIRST', 'NBO_SURVEY', 'NBO_SHELL', 'NBO_WISP', 'NBO_PASSAGE'] as const;

export function openingAreaProgress(save: NecromanceSave) {
  const count = openingAreaMilestones.filter(event => save.story?.results[event]).length;
  const percent = Math.round(100 * count / openingAreaMilestones.length);
  return `<div class="nc-area-progress" data-area-progress>
    <span>エリア探索率</span><strong>${percent}%</strong>
    <progress max="${openingAreaMilestones.length}" value="${count}" aria-label="${openingAreaName}のエリア探索率"></progress>
  </div>`;
}

export function worldTerrainMap(regions: ReturnType<typeof departureRegions>) {
  return `<div class="nc-terrain-board nc-world-map-board">
    <div class="nc-terrain-art" aria-hidden="true"><svg viewBox="0 0 390 380" preserveAspectRatio="none">
      <rect width="390" height="380" fill="#233945"/>
      <path d="M0 47 84 20 163 39 229 14 315 32 390 78V333l-56 28-66-26-73 29-64-30-68 11-63-29Z" fill="#344f4d"/>
      <path d="M0 105 64 68 133 73 176 53 244 76 316 57 390 92v150l-66 32-63-24-65 38-77-19-44 23L0 268Z" fill="#405e55"/>
      <path d="m17 133 52-31 73 7 40-28 60 34 64-20 53 30v83l-69 38-54-29-51 38-64-24-53 25-51-25Z" fill="#537261"/>
      <path d="M-5 65 77 39l83 20 69-26 74 18 91 45M-5 91l72-35 74 16 34-15 61 21 67-13 88 40M-5 294l64 25 73-16 64 37 71-34 58 28 64-25M-5 275l76 31 56-21 70 37 57-35 67 29 71-28" fill="none" stroke="#9cb2a1" stroke-opacity=".45"/>
      <path d="M86 306 126 266 120 216 147 176 142 125 170 71M285 345l-19-58 21-33-8-46 34-51 24-56" fill="none" stroke="#adc1a9" stroke-width="3" stroke-opacity=".46"/>
    </svg></div>
    <ul class="nc-terrain-pins" aria-label="選べる地域">
      ${regions.map((region, index) => `<li style="--nc-pin-x:${index ? 74 : regions.length > 1 ? 26 : 49}%;--nc-pin-y:${index ? 32 : 43}%">
        <button type="button" class="nc-terrain-pin" data-map-region="${esc(region.id)}"><span class="nc-terrain-mark" aria-hidden="true"></span><strong>${esc(region.label)}</strong></button></li>`).join('')}
      <li style="--nc-pin-x:33%;--nc-pin-y:80%"><div class="nc-terrain-pin" aria-current="location"><span class="nc-terrain-mark" aria-hidden="true"></span><strong>縁辺の拠点</strong></div></li>
    </ul>
  </div>`;
}
const shortLabels: Record<Site, string> = {
  B0: '縁辺の拠点', D1_ENTRY: '王都の入口', D1_SAFE: '準備点', D1_STREET: '崩落街道',
  D1_SIDE_SHELL: '殻の横道', D1_SIDE_WISP: '灯の回廊', D1_GATE: '街道の奥', 'campaign-enter': '連絡路', 'street-survey': '瓦礫を調べる',
};
const coordinates: Record<Scope, Partial<Record<Site, readonly [number, number]>>> = {
  region: { B0: [25, 80], D1_ENTRY: [45, 59], D1_SAFE: [65, 39], D1_STREET: [56, 19], 'campaign-enter': [18, 34] },
  street: { D1_SAFE: [41, 86], D1_STREET: [50, 68], D1_SIDE_SHELL: [18, 43], D1_SIDE_WISP: [82, 43], D1_GATE: [53, 23], 'street-survey': [52, 45] },
};
const roadGeometry: Record<Scope, Readonly<Record<string, string>>> = {
  region: {
    'B0:D1_ENTRY': 'M98 306 110 286 127 279 132 261 154 252 157 238 176 225',
    'D1_ENTRY:D1_SAFE': 'M176 225 186 213 200 204 216 182 234 179 245 161 254 149',
    'D1_SAFE:D1_STREET': 'M254 149 269 132 260 116 241 102 242 89 218 73',
    'B0:campaign-enter': 'M98 306 120 279 100 258 111 232 116 194 97 174 101 158 70 130',
  },
  street: {
    'D1_SAFE:D1_STREET': 'M160 312 168 302 187 291 184 278 195 247',
    'D1_STREET:D1_SIDE_SHELL': 'M195 247 173 231 169 215 145 209 128 184 89 167 70 156',
    'D1_STREET:D1_SIDE_WISP': 'M195 247 221 232 242 217 249 195 276 189 320 156',
    'D1_STREET:D1_GATE': 'M195 247 202 216 193 190 204 164 201 141 214 118 207 84',
  },
};
const edgeKey = ({ a, b }: Edge) => a + ':' + b;
const streetSurvey = NecromanceOpeningRules.investigation('SURVEY_STREET');
const surveyFacts = new Set<string>(NecromanceOpeningRules.event(streetSurvey.eventId).grants);
const streetSites = [...new Set<OpeningSiteId>([streetSurvey.siteId, ...opening.edges.flatMap(edge => {
  if (!surveyFacts.has(edge.requiresFact)) return [];
  if (edge.a === streetSurvey.siteId) return [edge.b];
  if (edge.b === streetSurvey.siteId) return [edge.a];
  return [];
})])];

function streetExploration(save: NecromanceSave) {
  if (!save.story?.results[streetSurvey.eventId]) return `
    <div class="nc-terrain-progress" data-street-progress><strong>街道は調査前</strong><p>瓦礫を調べると、通れる道が分かります。</p></div>`;
  const visited = new Set(save.expedition.visitedSiteIds);
  const remaining = streetSites.filter(site => !visited.has(site));
  const reached = streetSites.length - remaining.length;
  const percent = Math.round(100 * reached / streetSites.length);
  return `<div class="nc-terrain-progress" data-street-progress>
    <div><strong>街道の踏破 <b>${percent}%</b></strong><span>訪問 ${reached} / ${streetSites.length}</span></div>
    <progress max="${streetSites.length}" value="${reached}" aria-label="崩落街道で訪問した地点"></progress>
    <p>${remaining.length ? '未踏 · ' + remaining.map(site => shortLabels[site]).join('、') : '街道とすべての分岐先を訪問しました。'}</p>
  </div>`;
}

export function visitedStreetProgress(save: NecromanceSave, siteId: OpeningSiteId) {
  return siteId !== streetSurvey.siteId && streetSites.includes(siteId) ? streetExploration(save) : '';
}

function visibleOpeningMap(save: NecromanceSave, progress: ReturnType<typeof getNecromanceOpeningProgress>) {
  const visited = new Set<Site>(save.expedition.visitedSiteIds ?? []);
  const known = new Set<Site>([...visited, progress.location.id, ...progress.moves.map(site => site.id)]);
  for (const edge of opening.edges) {
    if (!save.story?.facts[edge.requiresFact]) continue;
    if (visited.has(edge.a)) known.add(edge.b);
    if (visited.has(edge.b)) known.add(edge.a);
  }
  const edges = opening.edges.filter(edge => known.has(edge.a) && known.has(edge.b) && save.story?.facts[edge.requiresFact]);
  return { visited, known, edges };
}

export function openingTerrainAvailable(save: NecromanceSave, progress: ReturnType<typeof getNecromanceOpeningProgress>) {
  return visibleOpeningMap(save, progress).edges.length > 0;
}

function returnTrail(current: Site, visited: ReadonlySet<Site>, edges: readonly Edge[]) {
  const seen = new Set([current]);
  const queue = [{ site: current, trail: [] as { road: string; to: Site }[] }];
  for (const { site, trail } of queue) {
    if (site === 'B0') return trail;
    for (const edge of edges) {
      const next = edge.a === site ? edge.b : edge.b === site ? edge.a : null;
      if (!next || !visited.has(next) || seen.has(next)) continue;
      seen.add(next);
      queue.push({ site: next, trail: [...trail, { road: edgeKey(edge), to: next }] });
    }
  }
  return [];
}

function terrainBoard(scope: Scope, pins: readonly Pin[], edges: readonly Edge[], visited: ReadonlySet<Site>,
  selectedEdge?: string, returning: readonly string[] = []) {
  const points = coordinates[scope];
  const roads = edges.flatMap(edge => {
    const key = edgeKey(edge);
    const path = roadGeometry[scope][key];
    if (!path) return [];
    const state = key === selectedEdge ? 'selected' : returning.includes(key) ? 'return' :
      visited.has(edge.a) && visited.has(edge.b) ? 'visited' : 'known';
    return [{ state, markup: `<path class="nc-terrain-road" data-terrain-road="${key}" data-road-state="${state}" d="${path}"/>` }];
  });
  const routes = [...roads.filter(road => road.state !== 'selected' && road.state !== 'return'),
    ...roads.filter(road => road.state === 'selected' || road.state === 'return')].map(road => road.markup).join('');
  const markers = pins.flatMap(pin => {
    const point = points[pin.id];
    if (!point) return [];
    const attrs = `class="nc-terrain-pin" data-nearby-site="${pin.id}"${visited.has(pin.id) ? ' data-terrain-visited' : ''}${pin.safe ? ' data-safe' : ''}${pin.current ? ' aria-current="location"' : ''}`;
    const face = `<span class="nc-terrain-mark" aria-hidden="true"></span>
      <strong aria-hidden="true">${pin.current ? '現在地' : esc(pin.caption ?? shortLabels[pin.id])}</strong>
      <span class="nb-visually-hidden">${esc(pin.label)} · ${esc(pin.status)}</span>`;
    return [`<li style="--nc-pin-x:${point[0]}%;--nc-pin-y:${point[1]}%">${pin.buttonAttributes ?
      `<button type="button" ${attrs} ${pin.buttonAttributes}>${face}</button>` : `<div ${attrs}>${face}</div>`}</li>`];
  }).join('');
  return `<div class="nc-terrain-board" data-terrain-scope="${scope}">
    <div class="nc-terrain-art">${terrainArt(scope, routes)}${scope === 'region' ?
      '<span style="top:11%;left:7%">灰の崖</span><span style="top:68%;right:7%">縁辺の谷</span>' :
      '<span style="top:9%;left:6%">崩れた橋</span><span style="top:8%;right:6%">北の断崖</span>'}</div>
    <ul class="nc-terrain-pins" aria-label="地図の地点">${markers}</ul></div>`;
}

export function departureTerrainMap(save: NecromanceSave, destinations: readonly { id: string; name: string; status: string }[],
  selectedId: string | undefined, showOpening: boolean, showIntro: boolean) {
  const progress = getNecromanceOpeningProgress(save);
  const { visited, edges } = visibleOpeningMap(save, progress);
  const pins: Pin[] = showOpening ? [{ id: 'B0', label: progress.location.label, status: '現在地 · 安全点', current: true, safe: true }] : [];
  if (showIntro) pins.push({ id: 'D1_ENTRY', label: openingAreaName, caption: openingAreaName, status: 'エリア',
    buttonAttributes: `data-map-area-intro aria-pressed="${selectedId === 'D1_ENTRY'}"` });
  for (const destination of destinations) {
    if (destination.id !== 'D1_ENTRY' && destination.id !== 'campaign-enter') continue;
    pins.push({ id: destination.id, label: destination.name, caption: destination.id === 'D1_ENTRY' ? openingAreaName : undefined, status: destination.status,
      buttonAttributes: `data-map-destination="${destination.id}" data-route-choice="${destination.id}" aria-pressed="${selectedId === destination.id}"` });
  }
  const mapEdges: Edge[] = edges.filter(edge => pins.some(pin => pin.id === edge.a) && pins.some(pin => pin.id === edge.b));
  if (showOpening && destinations.some(destination => destination.id === 'campaign-enter')) mapEdges.push({ a: 'B0', b: 'campaign-enter' });
  const selected = mapEdges.find(edge => edge.b === selectedId && edge.a === 'B0');
  return terrainBoard('region', pins, mapEdges, visited, selected && edgeKey(selected));
}

export function nearbyTerrainMap(save: NecromanceSave, review: MapReview = {}) {
  const progress = getNecromanceOpeningProgress(save);
  const current = progress.location.id;
  const { visited, known, edges } = visibleOpeningMap(save, progress);
  if (!edges.length) return '';
  const hasStreet = known.has('D1_STREET');
  const streetArea = current !== 'D1_SAFE' && Boolean(coordinates.street[current]);
  const scope = hasStreet ? review.scope ?? (streetArea ? 'street' : 'region') : 'region';
  const route = review.route;
  const returnPreview = !review.inline && current !== 'B0' ? explorationPreview(save, { kind: 'RETURN' }) : null;
  const trail = returnPreview && !returnPreview.reason ? returnTrail(current, visited, edges) : [];
  const showingReturn = review.returning && trail.length > 0;
  const choices = explorationChoices(save);
  const moves = choices.filter(choice => choice.id !== 'B0' && choice.operation.kind === 'OPENING_MOVE' && !unavailable(save, choice.operation));
  const survey = choices.find(choice => choice.id === 'SURVEY_STREET' && !unavailable(save, choice.operation));
  const pins: Pin[] = [];
  for (const site of opening.sites) {
    if (!known.has(site.id) || !coordinates[scope][site.id]) continue;
    const isCurrent = site.id === current;
    const nearby = !coordinates[scope][current] && ((scope === 'region' && site.id === 'D1_STREET' && streetArea) ||
      (scope === 'street' && site.id === 'D1_SAFE'));
    const status = isCurrent ? '現在地' : visited.has(site.id) ? '訪問済み' : '未踏';
    const move = moves.find(choice => choice.id === site.id);
    pins.push({ id: site.id, label: site.label, status: status + (site.safe ? ' · 安全点' : '') + (nearby ? ' · 現在地は地図の範囲外' : ''),
      safe: site.safe, current: isCurrent,
      buttonAttributes: !isCurrent && move ? `data-map-route="${site.id}" aria-pressed="${route?.id === site.id}"${review.inline ?
        ` data-route-choice="${site.id}" data-choice-kind="${esc(explorationKind(save, move))}"` : ''}` : undefined });
  }
  if (review.inline && survey) pins.push({ id: 'street-survey', label: survey.label, status: '現地調査',
    buttonAttributes: `data-terrain-survey data-route-choice="${esc(survey.id)}"` });
  const selected = route && edges.find(edge =>
    (edge.a === current && edge.b === route.id) || (edge.b === current && edge.a === route.id));
  return `<section class="nc-terrain-review" data-nearby-terrain="${scope}"${review.inline ? ' data-field-terrain data-field-site="D1_STREET"' : ''} aria-label="確認済みの経路">
    ${hasStreet && !review.inline ? `<div class="nc-terrain-switch" role="group" aria-label="地図の範囲">
      <button type="button" data-terrain-scope-choice="region" aria-pressed="${scope === 'region'}">エリア全体</button>
      <button type="button" data-terrain-scope-choice="street" aria-pressed="${scope === 'street'}">街道周辺</button>
    </div>` : ''}
    ${scope === 'street' ? streetExploration(save) : ''}
    ${terrainBoard(scope, pins, edges, visited, selected ? edgeKey(selected) : undefined, showingReturn ? trail.map(step => step.road) : [])}
    <div class="nc-terrain-position"><p><small>現在地</small> ${esc(progress.location.label)}</p>
      ${trail.length ? `<button type="button" data-terrain-return aria-pressed="${Boolean(showingReturn)}">${showingReturn ? '帰路の表示を閉じる' : '拠点への帰路を見る'}</button>` : ''}
    </div>
    ${route ? `<section class="nc-terrain-detail" aria-label="移動の確認">
      <h3 tabindex="-1" data-route-review>${esc(route.title)}</h3>${route.html}
      <button type="button" data-nearby-map-back="${esc(route.id)}">${review.inline ? '選択を解除する' : '周辺マップに戻る'}</button>
    </section>` : showingReturn && returnPreview ? `<section class="nc-terrain-detail" aria-label="帰還の確認">
      <h3 tabindex="-1" data-terrain-return-title>拠点への帰路</h3>
      <p>${trail.map(step => shortLabels[step.to]).join(' → ')}${returnPreview.ticks === null ? '' : ' · 世界時間 +' + returnPreview.ticks + ' tick'}</p>
      <button type="button" data-confirm-map-return>拠点へ帰還する</button>
    </section>` : survey && !review.inline ? `<section class="nc-terrain-detail" aria-label="現地調査">
      <button type="button" data-terrain-survey>${esc(survey.label)}</button>
    </section>` : review.inline && !survey && moves.length ?
      '<p class="nc-terrain-hint">地図の印を押して進む道を選ぶ。</p>' : ''}
  </section>`;
}

function terrainArt(scope: Scope, routes: string) {
  if (scope === 'region') return REGION_ART.replace('<!-- routes -->', routes);
  return STREET_ART.replace('<!-- routes -->', routes);
}

const REGION_ART = `<svg viewBox="0 0 390 382" preserveAspectRatio="none" aria-hidden="true">
<defs>
<linearGradient id="terrain-region-earth" x2=".84" y2="1">
<stop stop-color="#576959"/><stop offset=".65" stop-color="#435649"/><stop offset="1" stop-color="#30493d"/>
</linearGradient>
<linearGradient id="terrain-region-fog" x2="0" y2="1">
<stop stop-color="#1b302d" stop-opacity=".8"/><stop offset="1" stop-color="#233631" stop-opacity="0"/>
</linearGradient>
<pattern id="terrain-region-grain" width="7" height="9" patternUnits="userSpaceOnUse">
<path d="M1 2h1m2 4h1m1-4h1M1 8h1" stroke="#cecea4" stroke-opacity=".2"/>
</pattern>
<pattern id="terrain-region-hatch" width="5" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
<path d="M0 0v7" stroke="#bebd99" stroke-opacity=".22"/>
</pattern>
</defs>
<rect width="390" height="382" fill="url(#terrain-region-earth)"/>
<path d="M0 0h113l20 50-8 35-32 35 6 55-21 48-34 9L0 210ZM390 0h-49l-41 21-18 39 12 50-19 35 14 46 34 12 35 42 32-2ZM390 267l-45 12-48 40-41 63h134ZM0 286l32 9 21 26 8 61H0Z" fill="#314438"/>
<path d="M0 6 100 14l21 37-9 36-34 32 5 58-20 31L0 192ZM390 19l-37-2-41 18-15 29 11 47-20 36 12 35 37 12 36 41 17-3ZM390 286l-40 10-43 42-20 44h103ZM0 306l26 11 14 31 2 34H0Z" fill="#465745"/>
<path d="M0 22 87 21l21 31-10 29-33 34 4 55-13 22L0 179ZM390 32l-34-1-32 14-14 22 11 46-21 37 12 20 38 15 40 44ZM390 298l-37 13-36 37-15 34h88ZM0 326l22 17 6 39H0Z" fill="#56664e"/>
<path d="M0 35 78 36l18 20-9 22-34 33 1 59L0 168ZM390 46l-30-2-28 12-12 18 12 42-17 33 12 15 33 13 30 33ZM390 307l-34 16-25 34-8 25h67Z" fill="url(#terrain-region-hatch)"/>
<g fill="none" stroke="#c4c4a0" stroke-opacity=".43" stroke-width="1">
<path d="M0 6 100 14l21 37-9 36-34 32 5 58-20 31L0 192M0 22 87 21l21 31-10 29-33 34 4 55-13 22L0 179M0 29 81 29l20 23-8 25-34 37 2 57-9 11L0 172M0 35 78 36l18 20-9 22-34 33 1 59L0 168"/>
<path d="M390 19l-37-2-41 18-15 29 11 47-20 36 12 35 37 12 36 41 17-3M390 32l-34-1-32 14-14 22 11 46-21 37 12 20 38 15 40 44M390 40l-29-2-32 14-11 19 11 43-21 34 13 18 33 14 36 41M390 46l-30-2-28 12-12 18 12 42-17 33 12 15 33 13 30 33"/>
<path d="M390 279l-44 12-46 40-24 51m114-96-40 10-43 42-20 44m103-84-37 13-36 37-15 34m88-75-34 16-25 34-8 25M0 300l24 9 15 19 10 54M0 306l26 11 14 31 2 34M0 326l22 17 6 39"/>
</g>
<path d="M262-4 252 31 266 62 250 88 254 114 225 144 217 164 220 182 207 198 207 215 188 224 175 239 144 245 126 266 95 277 70 270 41 274 11 262-2 263" fill="none" stroke="#293f35" stroke-width="19" opacity=".68"/>
<path d="M262-4 252 31 266 62 250 88 254 114 225 144 217 164 220 182 207 198 207 215 188 224 175 239 144 245 126 266 95 277 70 270 41 274 11 262-2 263" fill="none" stroke="#86a69a" stroke-width="8" opacity=".75"/>
<path d="M262-4 252 31 266 62 250 88 254 114 225 144 217 164 220 182 207 198 207 215 188 224 175 239 144 245 126 266 95 277 70 270 41 274 11 262-2 263" fill="none" stroke="#bdd3bc" stroke-width="1" opacity=".85"/>
<path d="M206 179l19 9m-16-13 19 9m-12-13-8 15m13-11-7 13m13-12-9 15" fill="none" stroke="#d6b887" stroke-width="1.3"/>
<path d="M166 211v-15l7-6 7 4v10h7v-14l8-4 8 7v19l-10 4h-20Z" fill="#35433a" stroke="#c1b599"/>
<path d="M174 194v11m18-15v12m6-10v13M83 325v-11l6-5 6 5v10m17 2v-12l6-5 7 4v13M266 137v-12l9-6 11 5v12m-16-7 5-6 5 5m-96-73c14-13 30-19 45-17m-42 23c10-11 32-17 43-16" fill="none" stroke="#c1b599" stroke-width="1.25"/>
<path d="M52 115l8-15 9 17m-4 8 8-10 6 13m256 22 10-17 8 19m-34 5 8-13 9 15m-85 163 11-17 9 17m-9-19 10-15 12 17m-190-88 7-12 8 14" fill="#778466" stroke="#b1b197"/>
<rect width="390" height="382" fill="url(#terrain-region-grain)"/>
<rect width="390" height="105" fill="url(#terrain-region-fog)"/>
<!-- routes -->
</svg>`;

const STREET_ART = `<svg viewBox="0 0 390 363" preserveAspectRatio="none" aria-hidden="true">
<defs>
<linearGradient id="terrain-street-base" x2=".9" y2="1" gradientUnits="objectBoundingBox">
<stop stop-color="#536757"/><stop offset="1" stop-color="#243833"/>
</linearGradient>
<pattern id="terrain-street-grain" width="8" height="9" patternUnits="userSpaceOnUse">
<path d="M0 1h1m2 5h1m2-3h1M1 8h1" stroke="#d5d8a5" stroke-opacity=".21"/>
</pattern>
<pattern id="terrain-street-hatch" width="7" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
<path d="M0 0v8" stroke="#c1bd97" stroke-opacity=".24"/>
</pattern>
<linearGradient id="terrain-street-mist" x2="0" y2="1">
<stop stop-color="#162b2b" stop-opacity=".84"/><stop offset=".78" stop-color="#162b2b" stop-opacity="0"/>
</linearGradient>
</defs>
<rect width="390" height="363" fill="url(#terrain-street-base)"/>
<path d="M0 8 76 20 106 57 105 100 136 134 127 174 94 204 80 242 23 258 0 246ZM390 1 319 8 284 39 272 84 282 132 256 183 280 208 314 224 330 274 390 282ZM0 302 56 286 110 309 135 354 125 363H0ZM390 297 349 279 309 293 287 324 295 363H390Z" fill="#283b32"/>
<path d="M0 22 56 31 89 62 86 103 121 138 106 176 77 198 60 225 16 238 0 226ZM390 15 331 22 302 48 291 84 303 135 275 180 295 198 332 215 349 258 390 269ZM0 319 60 298 100 321 119 363H0ZM390 312 350 293 324 311 307 337 313 363H390Z" fill="#3b4d3c"/>
<path d="M0 46 49 55 67 72 64 110 100 140 88 167 59 189 48 211 0 221ZM390 31 343 42 325 65 311 94 328 137 297 173 318 191 352 210 367 246 390 247Z" fill="#52614a"/>
<path d="M0 65 37 70 51 83 45 113 77 144 63 170 42 180 29 199 0 205ZM390 55 355 60 335 95 350 133 322 173 362 193 390 226Z" fill="url(#terrain-street-hatch)"/>
<g fill="none" stroke="#bfc099" stroke-opacity=".38" stroke-width="1">
<path d="M0 22 56 31 89 62 86 103 121 138 106 176 77 198 60 225 16 238 0 226M0 33 52 42 79 65 75 108 111 141 98 173 68 194 55 218 0 231M0 46 49 55 67 72 64 110 100 140 88 167 59 189 48 211 0 221M0 55 41 61 58 77 56 111 88 143 78 165 49 186 39 205 0 213M0 65 37 70 51 83 45 113 77 144 63 170 42 180 29 199 0 205"/>
<path d="M390 15 331 22 302 48 291 84 303 135 275 180 295 198 332 215 349 258 390 269M390 22 337 35 314 55 301 91 315 135 286 177 305 196 344 216 357 254 390 261M390 31 343 42 325 65 311 94 328 137 297 173 318 191 352 210 367 246 390 247M390 44 350 53 331 80 323 99 338 135 309 171 328 187 362 205 380 243 390 239M390 55 355 60 335 95 350 133 322 173 362 193 390 226"/>
<path d="M0 306 57 291 110 314 131 363M0 319 60 298 100 321 119 363M0 330 57 309 87 328 108 363M390 305 343 289 315 304 292 328 302 363M390 312 350 293 324 311 307 337 313 363M390 323 351 309 335 319 321 340 328 363"/>
</g>
<path d="M133 0 152 44 145 73 164 114 151 152 164 184 152 217 142 234 121 239 92 271 58 275 13 302 0 302" fill="none" stroke="#202e25" stroke-width="20" opacity=".7"/>
<path d="M133 0 152 44 145 73 164 114 151 152 164 184 152 217 142 234 121 239 92 271 58 275 13 302 0 302" fill="none" stroke="#719188" stroke-width="9" opacity=".68"/>
<path d="M133 0 152 44 145 73 164 114 151 152 164 184 152 217 142 234 121 239 92 271 58 275 13 302 0 302" fill="none" stroke="#afcebd" stroke-width="1.2" opacity=".7"/>
<path d="M166 157 175 161 174 168 165 164M168 153l11 5m-17 8 13 5" fill="none" stroke="#dad0a7" stroke-width="2"/>
<path d="M197 70v-12l9-5 11 3 1 11 8 4-7 5h-16zM200 60l6 2 1 10m9-13-4 4v7m8-2 3 2" fill="#333b30" stroke="#b2ad89" stroke-width="1"/>
<path d="M42 132l8-11 6 7 6-12 11 16zm257-1 10-18 11 17zm19 7 8-12 10 14zM255 272l9-14 8 16zm-14 11 7-13 8 13z" fill="#6e7760" stroke="#a7a784" stroke-width="1"/>
<rect width="390" height="363" fill="url(#terrain-street-grain)" opacity=".65"/>
<rect width="390" height="130" fill="url(#terrain-street-mist)"/>
<!-- routes -->
</svg>`;
