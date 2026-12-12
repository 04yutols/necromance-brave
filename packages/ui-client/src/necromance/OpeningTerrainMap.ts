import { NecromanceOpeningRules, NecromanceRegionalRules, getRegisteredRegion, getRegisteredRegions, isDefinitionAreaEnabledForVersion, necromanceOldSluiceAreaRules, necromanceOldTownGuardhouseAreaRules, necromanceBellTowerRuinsAreaRules, necromanceCollapsedBarracksAreaRules, necromanceInnerOssuaryAreaRules, necromanceExecutionHallAreaRules } from '@necromance/cardinal-engine';
import { getDefinitionRegionAreaStatus, getNecromanceBellTowerRuinsStatus, getNecromanceCollapsedBarracksStatus, getNecromanceExecutionHallStatus, getNecromanceInnerOssuaryStatus, getNecromanceOldSluiceStatus, getNecromanceOldTownGuardhouseStatus, getNecromanceOpeningProgress, getNecromanceRegionClear, hasNecromanceOpeningFlow, isDefinitionRegionUnlocked } from '@necromance/core-runtime';
import type { NecromanceSave } from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { explorationChoices, openingAreaName } from './OpeningChoices.js';

type Site = 'B0' | 'D1_ENTRY' | 'OLD_SLUICE' | 'OLD_TOWN_GUARDHOUSE' | 'BELL_TOWER_RUINS' | 'COLLAPSED_BARRACKS' | 'INNER_OSSUARY' | 'EXECUTION_HALL' | 'campaign-enter';
type Edge = { a: Site; b: Site };
type Pin = { id: Site; label: string; status: string; caption: string; buttonAttributes?: string; questBadge?: 'AVAILABLE' | 'ACCEPTED' };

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

export function campaignMapRegion(depth: number) {
  const id = chapters.find(chapter => chapter.minDepth <= depth && depth <= chapter.maxDepth)?.regionId;
  return id ? { id, label: regionLabels[id] ?? '確保済みの連絡路' } : undefined;
}

export function departureRegions(save: NecromanceSave, allowLegacyCampaign = false): { id: string; label: string; cleared: boolean; pin?: { readonly x: number; readonly y: number } }[] {
  const first: { id: string; label: string; cleared: boolean; pin?: { readonly x: number; readonly y: number } } = {
    id: openingRegionId,
    label: regionLabels[openingRegionId],
    cleared: openingRegionId === 'NR_FALLEN_CAPITAL' && Boolean(getNecromanceRegionClear(save, 'NR_FALLEN_CAPITAL')),
  };
  const regions: { id: string; label: string; cleared: boolean; pin?: { readonly x: number; readonly y: number } }[] = [first];
  for (const entry of getRegisteredRegions()) {
    if (!isDefinitionRegionUnlocked(save, entry.region.regionId)) continue;
    regions.push({
      id: entry.region.regionId,
      label: entry.region.label,
      cleared: Boolean(getNecromanceRegionClear(save, entry.region.regionId)),
      pin: entry.region.map.regionPin,
    });
  }
  if (!allowLegacyCampaign) return regions;
  const campaign = save.campaign && explorationChoices(save, true).some(choice => choice.id === 'campaign-enter') ?
    campaignMapRegion(save.campaign.connectedThrough) : undefined;
  if (campaign && !regions.some(r => r.id === campaign.id)) {
    regions.push({ ...campaign, cleared: false });
  }
  return regions;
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
      ${regions.map((region, index) => {
        const pinX = region.pin ? Math.round(region.pin.x * 100) : (index ? 74 : regions.length > 1 ? 26 : 49);
        const pinY = region.pin ? Math.round(region.pin.y * 100) : (index ? 32 : 43);
        return `<li style="--nc-pin-x:${pinX}%;--nc-pin-y:${pinY}%">
        <button type="button" class="nc-terrain-pin" data-map-region="${esc(region.id)}"${region.cleared ? ' data-region-cleared="true"' : ''}><span class="nc-terrain-mark" aria-hidden="true"></span><strong>${esc(region.label)}${region.cleared ? (region.pin ? '（地域制覇済み）' : '（制覇済み）') : ''}</strong></button></li>`;
      }).join('')}
      <li style="--nc-pin-x:33%;--nc-pin-y:80%"><div class="nc-terrain-pin" aria-current="location"><span class="nc-terrain-mark" aria-hidden="true"></span><strong>縁辺の拠点</strong></div></li>
    </ul>
  </div>`;
}
const coordinates = { B0: [25, 80], D1_ENTRY: [45, 59], OLD_SLUICE: [68, 36], OLD_TOWN_GUARDHOUSE: [46, 20], BELL_TOWER_RUINS: [75, 16], COLLAPSED_BARRACKS: [82, 50], INNER_OSSUARY: [65, 72], EXECUTION_HALL: [83, 82], 'campaign-enter': [18, 34] } as const;
const roadGeometry: Readonly<Record<string, string>> = {
  'B0:D1_ENTRY': 'M98 306 110 286 127 279 132 261 154 252 157 238 176 225',
  'D1_ENTRY:OLD_SLUICE': 'M176 225 196 206 218 190 236 168 252 152 265 138',
  'OLD_SLUICE:OLD_TOWN_GUARDHOUSE': 'M265 138 244 122 224 106 202 92 179 76',
  'OLD_TOWN_GUARDHOUSE:BELL_TOWER_RUINS': 'M179 76 212 68 242 64 268 62 292 61',
  'BELL_TOWER_RUINS:COLLAPSED_BARRACKS': 'M292 61 308 100 318 148 320 191',
  'COLLAPSED_BARRACKS:INNER_OSSUARY': 'M320 191 304 226 282 254 254 275',
  'INNER_OSSUARY:EXECUTION_HALL': 'M254 275 280 292 304 304 324 313',
  'B0:campaign-enter': 'M98 306 120 279 100 258 111 232 116 194 97 174 101 158 70 130',
};

function terrainBoard(pins: readonly Pin[], edges: readonly Edge[], visited: ReadonlySet<string>, selectedId?: string) {
  const roads = edges.map(edge => {
    const key = edge.a + ':' + edge.b;
    const state = edge.b === selectedId ? 'selected' : visited.has(edge.b) ? 'visited' : 'known';
    return `<path class="nc-terrain-road" data-terrain-road="${key}" data-road-state="${state}" d="${roadGeometry[key]}"/>`;
  }).join('');
  const markers = pins.map(pin => {
    const point = coordinates[pin.id];
    const questAttr = pin.questBadge ? ` data-pin-quest="${pin.questBadge.toLowerCase()}"` : '';
    const attrs = `class="nc-terrain-pin" data-nearby-site="${pin.id}"${visited.has(pin.id) ? ' data-terrain-visited' : ''}${pin.id === 'B0' ? ' data-safe aria-current="location"' : ''}${questAttr}`;
    const questMark = pin.questBadge
      ? `<span class="nc-pin-quest-mark" aria-hidden="true">!</span>`
      : '';
    const questSr = pin.questBadge === 'AVAILABLE'
      ? ' · 受けられる依頼あり'
      : pin.questBadge === 'ACCEPTED'
        ? ' · 進行中の依頼あり'
        : '';
    const face = `<span class="nc-terrain-mark" aria-hidden="true">${questMark}</span>
      <strong aria-hidden="true">${esc(pin.caption)}</strong>
      <span class="nb-visually-hidden">${esc(pin.label)} · ${esc(pin.status)}${questSr}</span>`;
    return `<li style="--nc-pin-x:${point[0]}%;--nc-pin-y:${point[1]}%">${pin.buttonAttributes ?
      `<button type="button" ${attrs} ${pin.buttonAttributes}>${face}</button>` : `<div ${attrs}>${face}</div>`}</li>`;
  }).join('');
  return `<div class="nc-terrain-board" data-terrain-scope="region">
    <div class="nc-terrain-art">${REGION_ART.replace('<!-- routes -->', roads)}
      <span style="top:11%;left:7%">灰の崖</span><span style="top:68%;right:7%">縁辺の谷</span></div>
    <ul class="nc-terrain-pins" aria-label="地図の地点">${markers}</ul></div>`;
}

export function departureTerrainMap(save: NecromanceSave, destinations: readonly { id: string; name: string; status: string; questBadge?: 'AVAILABLE' | 'ACCEPTED' }[],
  selectedId: string | undefined, showOpening: boolean, showIntro: boolean) {
  const progress = getNecromanceOpeningProgress(save);
  const visited = new Set<string>(save.expedition.visitedSiteIds);
  if (getNecromanceOldSluiceStatus(save).visited) visited.add('OLD_SLUICE');
  if (getNecromanceOldTownGuardhouseStatus(save).visited) visited.add('OLD_TOWN_GUARDHOUSE');
  if (getNecromanceBellTowerRuinsStatus(save).visited) visited.add('BELL_TOWER_RUINS');
  if (getNecromanceCollapsedBarracksStatus(save).visited) visited.add('COLLAPSED_BARRACKS');
  if (getNecromanceInnerOssuaryStatus(save).visited) visited.add('INNER_OSSUARY');
  if (getNecromanceExecutionHallStatus(save).visited) visited.add('EXECUTION_HALL');
  const pins: Pin[] = showOpening ? [{ id: 'B0', label: progress.location.label, status: '現在地 · 安全点', caption: '現在地' }] : [];
  if (showIntro) pins.push({ id: 'D1_ENTRY', label: openingAreaName, caption: openingAreaName, status: 'エリア',
    buttonAttributes: `data-map-area-intro aria-pressed="${selectedId === 'D1_ENTRY'}"` });
  for (const destination of destinations) {
    if (destination.id !== 'D1_ENTRY' && destination.id !== 'OLD_SLUICE' && destination.id !== 'OLD_TOWN_GUARDHOUSE' && destination.id !== 'BELL_TOWER_RUINS' && destination.id !== 'COLLAPSED_BARRACKS' && destination.id !== 'INNER_OSSUARY' && destination.id !== 'EXECUTION_HALL' && destination.id !== 'campaign-enter') continue;
    const caption = destination.id === 'D1_ENTRY' ? openingAreaName :
      destination.id === 'OLD_SLUICE' ? necromanceOldSluiceAreaRules.label :
      destination.id === 'OLD_TOWN_GUARDHOUSE' ? necromanceOldTownGuardhouseAreaRules.label :
      destination.id === 'BELL_TOWER_RUINS' ? necromanceBellTowerRuinsAreaRules.label :
      destination.id === 'COLLAPSED_BARRACKS' ? necromanceCollapsedBarracksAreaRules.label :
      destination.id === 'INNER_OSSUARY' ? necromanceInnerOssuaryAreaRules.label :
      destination.id === 'EXECUTION_HALL' ? necromanceExecutionHallAreaRules.label : '連絡路';
    pins.push({ id: destination.id, label: destination.name, caption, status: destination.status,
      ...(destination.questBadge ? { questBadge: destination.questBadge } : {}),
      buttonAttributes: `data-map-destination="${destination.id}" data-route-choice="${destination.id}" aria-pressed="${selectedId === destination.id}"` });
  }
  const edges: Edge[] = [];
  const entry = opening.edges.find(edge => edge.a === 'B0' && edge.b === 'D1_ENTRY');
  if (showOpening && entry && (hasNecromanceOpeningFlow(save) || save.story?.facts[entry.requiresFact]) && pins.some(pin => pin.id === 'D1_ENTRY')) {
    edges.push({ a: 'B0', b: 'D1_ENTRY' });
  }
  if (showOpening && pins.some(pin => pin.id === 'OLD_SLUICE')) edges.push({ a: 'D1_ENTRY', b: 'OLD_SLUICE' });
  if (showOpening && pins.some(pin => pin.id === 'OLD_TOWN_GUARDHOUSE')) edges.push({ a: 'OLD_SLUICE', b: 'OLD_TOWN_GUARDHOUSE' });
  if (showOpening && pins.some(pin => pin.id === 'BELL_TOWER_RUINS')) edges.push({ a: 'OLD_TOWN_GUARDHOUSE', b: 'BELL_TOWER_RUINS' });
  if (showOpening && pins.some(pin => pin.id === 'COLLAPSED_BARRACKS')) edges.push({ a: 'BELL_TOWER_RUINS', b: 'COLLAPSED_BARRACKS' });
  if (showOpening && pins.some(pin => pin.id === 'INNER_OSSUARY')) edges.push({ a: 'COLLAPSED_BARRACKS', b: 'INNER_OSSUARY' });
  if (showOpening && pins.some(pin => pin.id === 'EXECUTION_HALL')) edges.push({ a: 'INNER_OSSUARY', b: 'EXECUTION_HALL' });
  if (showOpening && pins.some(pin => pin.id === 'campaign-enter')) edges.push({ a: 'B0', b: 'campaign-enter' });
  return terrainBoard(pins, edges, visited, selectedId);
}

export function definitionRegionTerrainMap(
  save: NecromanceSave,
  regionId: string,
  destinations: readonly { id: string; name: string; status: string; questBadge?: 'AVAILABLE' | 'ACCEPTED' }[],
  selectedId: string | undefined,
) {
  const entry = getRegisteredRegion(regionId);
  if (!entry) return '';
  const region = entry.region;
  const progress = getNecromanceOpeningProgress(save);
  const visited = new Set<string>(['B0']);
  const coords: Record<string, readonly [number, number]> = {
    B0: [22, 82],
  };
  for (const [areaId, pin] of Object.entries(region.map.areaPins)) {
    coords[areaId] = [Math.round(pin.x * 100), Math.round(pin.y * 100)];
  }
  const destById = new Map(destinations.map(d => [d.id, d] as const));
  const pins: { id: string; label: string; status: string; caption: string; buttonAttributes?: string }[] = [
    { id: 'B0', label: progress.location.label, status: '現在地 · 安全点', caption: '現在地' },
  ];
  for (const areaId of entry.implementedAreaIds) {
    if (!isDefinitionAreaEnabledForVersion(areaId, save.rules.rulesetVersion)) continue;
    const dest = destById.get(areaId);
    if (!dest) continue;
    const status = getDefinitionRegionAreaStatus(save, regionId, areaId);
    if (status.visited) visited.add(areaId);
    const area = entry.areasById[areaId];
    pins.push({
      id: areaId,
      label: dest.name,
      caption: area.label,
      status: dest.status,
      buttonAttributes: `data-map-destination="${esc(areaId)}" data-route-choice="${esc(areaId)}" aria-pressed="${selectedId === areaId}"`,
    });
  }
  const pinIds = new Set(pins.map(p => p.id));
  const edges: { a: string; b: string }[] = [];
  for (const skeleton of region.areas) {
    if (skeleton.requiresAreaClear === null && pinIds.has(skeleton.areaId)) {
      edges.push({ a: 'B0', b: skeleton.areaId });
    }
  }
  for (const conn of region.map.connections) {
    if (pinIds.has(conn.from) && pinIds.has(conn.to)) {
      edges.push({ a: conn.from, b: conn.to });
    }
  }
  const roads = edges.map(edge => {
    const a = coords[edge.a];
    const b = coords[edge.b];
    if (!a || !b) return '';
    const key = edge.a + ':' + edge.b;
    const state = edge.b === selectedId ? 'selected' : visited.has(edge.b) ? 'visited' : 'known';
    const x1 = Math.round((a[0] / 100) * 390);
    const y1 = Math.round((a[1] / 100) * 382);
    const x2 = Math.round((b[0] / 100) * 390);
    const y2 = Math.round((b[1] / 100) * 382);
    return `<path class="nc-terrain-road" data-terrain-road="${esc(key)}" data-road-state="${state}" d="M${x1} ${y1} L${x2} ${y2}"/>`;
  }).join('');
  const markers = pins.map(pin => {
    const point = coords[pin.id] ?? [50, 50];
    const attrs = `class="nc-terrain-pin" data-nearby-site="${esc(pin.id)}"${visited.has(pin.id) ? ' data-terrain-visited' : ''}${pin.id === 'B0' ? ' data-safe aria-current="location"' : ''}`;
    const face = `<span class="nc-terrain-mark" aria-hidden="true"></span>
      <strong aria-hidden="true">${esc(pin.caption)}</strong>
      <span class="nb-visually-hidden">${esc(pin.label)} · ${esc(pin.status)}</span>`;
    return `<li style="--nc-pin-x:${point[0]}%;--nc-pin-y:${point[1]}%">${pin.buttonAttributes ?
      `<button type="button" ${attrs} ${pin.buttonAttributes}>${face}</button>` : `<div ${attrs}>${face}</div>`}</li>`;
  }).join('');
  return `<div class="nc-terrain-board" data-terrain-scope="region" data-terrain-region="${esc(regionId)}">
    <div class="nc-terrain-art">${REGION_ART_RUSTED.replace('<!-- routes -->', roads)}
      <span style="top:11%;left:7%">錆の軍道</span><span style="top:68%;right:7%">凱旋の跡</span></div>
    <ul class="nc-terrain-pins" aria-label="地図の地点">${markers}</ul></div>`;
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

const REGION_ART_RUSTED = REGION_ART
  .replaceAll('#576959', '#6e5749')
  .replaceAll('#435649', '#56433a')
  .replaceAll('#30493d', '#3e2f2b')
  .replaceAll('#1b302d', '#2b1e1c')
  .replaceAll('#233631', '#352522')
  .replaceAll('#314438', '#42312a')
  .replaceAll('#465745', '#584237')
  .replaceAll('#56664e', '#695041')
  .replaceAll('#778466', '#846854')
  .replaceAll('#86a69a', '#a8836b');
