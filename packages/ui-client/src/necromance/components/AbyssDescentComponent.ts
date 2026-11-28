import {uiEscape as esc} from '../../UIPrimitives.js';

export type FieldMarker = 'path' | 'inspect' | 'encounter';
type FieldPosition = 'ahead' | 'left' | 'right';

export interface RouteChoiceItem {
  id: string;
  title: string;
  label: string;
  kind: string;
  description: string;
  reason: string;
  recommended?: boolean;
  backtrack?: boolean;
  marker?: FieldMarker;
  position?: FieldPosition;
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
  arrival?: string;
  area: { region: string; name: string; progress: string; footprint?: { done: number; total: number } };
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
  static field(siteId: string, scenery: string, actions: string, context = '', art?: 'street' | 'corridor') {
    return `<section class="nc-area-scene" aria-label="現地" data-field-site="${esc(siteId)}"${art ? ` data-field-art="${art}"` : ''}>
      <div class="nc-field-landscape" role="region" aria-label="現地の風景">
        ${scenery}
        ${actions ? `<div class="nc-field-markers" role="region" aria-label="現地の行動">${actions}</div>` : ''}
      </div>
      ${context}
    </section>`;
  }
  static marker(kind: FieldMarker, action: string, position: FieldPosition = 'ahead') {
    return `<div class="nc-field-marker" data-field-marker="${kind}" data-field-position="${position}">${action}</div>`;
  }
  static returnButton(id: 'return' | 'campaign-return') {
    return `<button type="button" data-route-detail="${id}" aria-haspopup="dialog"
      ${id === 'return' ? 'data-route-choice="return"' : 'data-run="campaign-return"'}>拠点へ帰還する</button>`;
  }
  static render(props:AbyssDescentProps) {
    const hasBodyChoice = props.routes.some(choice => choice.kind === '身体の扱い');
    const renderChoice = (choice: RouteChoiceItem) => {
      const body = choice.kind === '身体の扱い';
      const field = Boolean(choice.marker);
      return `<button type="button" class="nc-choice${body ? ' nc-body-choice' : ''}" data-route-choice="${esc(choice.id)}"
        ${choice.recommended && field && !choice.backtrack ? 'data-field-next' : ''}
        aria-label="${esc(choice.label)}"
        data-choice-kind="${esc(choice.kind)}"${choice.reason ? ` disabled aria-description="${esc(choice.reason)}"` : ''}>
        ${choice.art ?? ''}
        <strong>${esc(choice.label)}</strong>
        ${choice.discovery ? `<span>${esc(choice.discovery)}</span>` : ''}
        ${choice.description && !field ? `<span>${esc(choice.description)}</span>` : ''}
        ${choice.reason ? `<small>${esc(choice.reason)}</small>` : ''}</button>`;
    };
    const markers = props.routes.filter(choice => choice.marker && !choice.backtrack)
      .sort((a, b) => Number(Boolean(b.recommended)) - Number(Boolean(a.recommended)));
    const backtrack = props.routes.find(choice => choice.backtrack);
    const pathDetails = markers.filter(choice => choice.marker === 'path').map(choice =>
      `<button type="button" data-route-detail="${esc(choice.id)}" aria-haspopup="dialog">${esc(choice.title)}</button>`).join('');
    const bodyChoices = props.routes.filter(choice => choice.kind === '身体の扱い');
    const fieldActions = props.routes.filter(choice => !choice.marker && choice.kind !== '身体の扱い' && choice.kind !== '帰還');
    const returnAction = props.routes.find(choice => choice.kind === '帰還');
    const hero = props.party[0];
    const position = `深度 ${props.depth} / ${props.safe ? '安全点' : '遠征中'}`;
    const footprint = props.area.footprint;
    const context = props.observation ? `<p class="nc-field-context" data-field-observation>${esc(props.observation)}</p>` : '';
    return `<section class="nc-exploration" aria-label="冒険の状況" data-exploration-mode="area">
      ${hasBodyChoice ? `<div class="nc-location"><span data-exploration-location>${esc(props.location)}</span><span>${position}</span></div>
        <section class="nc-choice-group" aria-label="身体の扱い"><h2>身体の扱い</h2><div class="nc-choice-list">${bodyChoices.map(renderChoice).join('')}</div></section>` :
        `<p class="nc-area-address"><small>エリア探索</small><span>${esc(props.area.region)} / ${esc(props.area.name)}</span></p>
          <div class="nc-field-bar"><p>${position}</p><p>HP ${hero.hp}/${hero.maxHp} · SP ${hero.sp}/${hero.maxSp}</p></div>
          ${props.area.progress}
          ${props.arrival || footprint ? `<div class="nc-field-trace">
            ${props.arrival ? `<p data-field-arrival><small>来た場所</small> ${esc(props.arrival)}</p>` : ''}
            ${footprint ? `<p data-street-progress><small>街道の踏破</small> ${footprint.done} / ${footprint.total}</p>` : ''}
          </div>` : ''}
          ${this.field(props.siteId, props.scenery, markers.map(choice =>
            this.marker(choice.marker!, renderChoice(choice), choice.position)).join(''), context, props.safe ? undefined : 'street')}`}
      ${returnAction || backtrack ? `<nav class="nc-field-return nc-return-controls" aria-label="帰路">
        ${backtrack ? renderChoice(backtrack) : ''}
        ${returnAction ? this.returnButton('return') : ''}
      </nav>` : ''}
      ${props.resultHtml??''}
      ${props.storyHtml}
      ${pathDetails ? `<details class="nc-field-details"><summary>経路の手掛かり</summary><div>${pathDetails}</div></details>` : ''}
      ${this.resources(props.party)}
      ${props.worldHtml}
      ${fieldActions.length ? `<section class="nc-choice-group" aria-label="補給・報告"><h2>補給・報告</h2><div class="nc-choice-list">${fieldActions.map(renderChoice).join('')}</div></section>` : ''}
      ${props.contextHtml}
    </section>`;
  }
}
