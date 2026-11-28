import {uiEscape as esc} from '../../UIPrimitives.js';

export type FieldMarker = 'path' | 'inspect' | 'encounter';

export interface RouteChoiceItem {
  id: string;
  title: string;
  label: string;
  kind: string;
  description: string;
  timeLabel: string;
  reason: string;
  recommended?: boolean;
  marker?: FieldMarker;
  discovery?: string;
  art?: string;
}
export interface ExpeditionUnit {
  id: string; name: string; detail: string;
  hp: number; maxHp: number; sp: number; maxSp: number;
}
export interface AbyssDescentProps {
  siteId: string;
  location: string; depth: number | null; safe: boolean;
  scenery: string;
  party: ExpeditionUnit[];
  routes: RouteChoiceItem[];
  knownMap: boolean;
  area: { region: string; name: string; progress: string };
  terrain: string;
  terrainProgress: string;
  observation: string;
  contextHtml: string;
  resultHtml?: string;
  storyHtml: string;
  worldHtml: string;
}

/** Displays projected opening choices; gameplay and previews remain Runtime-owned. */
export class AbyssDescentComponent {
  static resources(party:ExpeditionUnit[]) {
    return `<section class="nc-party" aria-label="部隊の現在資源">${party.map(u=>`<div data-expedition-actor="${esc(u.id)}">
      <strong>${esc(u.name)}</strong><small>${esc(u.detail)}</small>
      <span>HP ${u.hp}/${u.maxHp}</span><span>SP ${u.sp}/${u.maxSp}</span></div>`).join('')}
      <section class="nc-resource-actions" aria-label="冒険中の準備"><button type="button" data-tab="prep" data-prep-category="recovery">回復・再構成</button><button type="button" data-tab="roster">死霊の編成</button></section></section>`;
  }
  static landscape(siteId: string, scenery: string, markers: string) {
    return `<section class="nc-field-landscape" aria-label="現地の風景" data-field-site="${esc(siteId)}">
      ${scenery}<div class="nc-field-markers">${markers}</div>
    </section>`;
  }
  static marker(kind: FieldMarker, action: string, landmark?: string) {
    return `<div class="nc-field-marker" data-field-marker="${kind}"${landmark ? ` data-landmark="${esc(landmark)}"` : ''}>${action}</div>`;
  }
  static render(props:AbyssDescentProps) {
    const hasBodyChoice = props.routes.some(choice => choice.kind === '身体の扱い');
    const renderChoice = (choice: RouteChoiceItem) => {
      const body = choice.kind === '身体の扱い';
      const action = `<button type="button" class="nc-choice${body ? ' nc-body-choice' : ''}" data-route-choice="${esc(choice.id)}"
        ${choice.recommended && choice.marker ? 'data-field-next' : ''}
        aria-label="${esc(choice.label)}"
        data-choice-kind="${esc(choice.kind)}"${choice.reason ? ` disabled aria-description="${esc(choice.reason)}"` : ''}>
        ${choice.art ?? ''}
        <strong>${esc(choice.label)}</strong>
        ${choice.discovery ? `<span>${esc(choice.discovery)}</span>` : ''}
        ${choice.description ? `<span>${esc(choice.description)}</span>` : ''}
        <small>${esc(choice.reason || (choice.marker ? '' : choice.timeLabel))}</small></button>`;
      if (!choice.marker) return action;
      const detail = choice.marker === 'path' ?
        `<button type="button" data-route-detail="${esc(choice.id)}" aria-haspopup="dialog" aria-label="${esc(choice.title)}への経路詳細">詳細</button>` : '';
      return this.marker(choice.marker, action + detail, choice.id);
    };
    const markers = props.routes.filter(choice => choice.marker);
    const bodyChoices = props.routes.filter(choice => choice.kind === '身体の扱い');
    const fieldActions = props.routes.filter(choice => !choice.marker && choice.kind !== '身体の扱い' && choice.kind !== '帰還');
    const returnAction = props.routes.find(choice => choice.kind === '帰還');
    const map = props.knownMap ? '<button type="button" class="nc-known-map" data-open-known-map aria-haspopup="dialog">周辺マップ</button>' : '';
    const hero = props.party[0];
    const position = `深度 ${props.depth} / ${props.safe ? '安全点' : '遠征中'}`;
    return `<section class="nc-exploration" aria-label="冒険の状況" data-exploration-mode="area">
      ${hasBodyChoice ? `<div class="nc-location"><span data-exploration-location>${esc(props.location)}</span><span>${position}</span></div>
        <section class="nc-choice-group" aria-label="身体の扱い"><h2>身体の扱い</h2><div class="nc-choice-list">${bodyChoices.map(renderChoice).join('')}</div></section>` :
        `<p class="nc-area-address"><small>エリア探索</small><span>${esc(props.area.region)} / ${esc(props.area.name)}</span></p>
          <div class="nc-field-bar"><div><p>${position}</p><p>HP ${hero.hp}/${hero.maxHp} · SP ${hero.sp}/${hero.maxSp}</p></div>${map}</div>
          ${props.area.progress}
          ${props.observation ? `<p class="nc-field-context" data-field-observation>${esc(props.observation)}</p>` : ''}
          ${props.terrain || this.landscape(props.siteId, props.scenery, markers.map(renderChoice).join(''))}
          ${props.terrainProgress}`}
      ${props.resultHtml??''}
      ${returnAction ? `<div class="nc-field-return">${renderChoice(returnAction)}${props.worldHtml}</div>` : props.worldHtml}
      ${props.storyHtml}
      ${this.resources(props.party)}
      ${hasBodyChoice ? map : ''}
      ${fieldActions.length ? `<section class="nc-choice-group" aria-label="補給・報告"><h2>補給・報告</h2><div class="nc-choice-list">${fieldActions.map(renderChoice).join('')}</div></section>` : ''}
      ${props.contextHtml}
    </section>`;
  }
}
