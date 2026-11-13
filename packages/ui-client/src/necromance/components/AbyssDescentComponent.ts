import {uiEscape as esc} from '../../UIPrimitives.js';

export interface RouteChoiceItem {
  id: string;
  title: string;
  kind: string;
  description: string;
  timeLabel: string;
  reason: string;
  recommended: boolean;
}
export interface ExpeditionUnit {
  id: string; name: string; detail: string;
  hp: number; maxHp: number; sp: number; maxSp: number;
}
export interface AbyssDescentProps {
  location: string; depth: number | null; safe: boolean;
  objective: string; time: string;
  party: ExpeditionUnit[];
  routes: RouteChoiceItem[];
  knownEdges: {from: string; to: string}[];
  contextHtml: string;
  resultHtml?: string;
}

/** Displays projected opening choices; gameplay and previews remain Runtime-owned. */
export class AbyssDescentComponent {
  static resources(party:ExpeditionUnit[]) {
    return `<section class="nc-party" aria-label="部隊の現在資源">${party.map(u=>`<div data-expedition-actor="${esc(u.id)}">
      <strong>${esc(u.name)}</strong><small>${esc(u.detail)}</small>
      <span>HP ${u.hp}/${u.maxHp}</span><span>SP ${u.sp}/${u.maxSp}</span></div>`).join('')}
      <section class="nc-resource-actions" aria-label="冒険中の準備"><button type="button" data-tab="prep">準備・回復を確認</button><button type="button" data-tab="roster">死霊の編成を確認</button></section></section>`;
  }
  static render(props:AbyssDescentProps) {
    const renderChoice=(c:RouteChoiceItem)=>`<button type="button" class="nc-choice${c.kind==='身体の扱い'?' nc-body-choice':''}" data-route-choice="${esc(c.id)}"
      data-choice-kind="${esc(c.kind)}" ${c.reason?'disabled aria-description="'+esc(c.reason)+'"':''}>
      ${c.kind==='身体の扱い'?'':`<span class="nc-choice-kind">${esc(c.kind)}${c.recommended?' / 目的への前進':''}</span>`}
      <strong>${esc(c.title)}</strong><span>${esc(c.description)}</span>
      <small>${esc(c.reason||c.timeLabel)}</small></button>`;
    const groups=[
      ['身体の扱い',['身体の扱い']],
      ['行き先',['移動','帰路']],
      ['現地でできること',['目的','調査','遭遇']],
      ['任意の行動',['寄り道','任意の再戦','任意の回収']],
      ['手当て・報告・帰還',['帰還','手当て・補給','報告・接触','次の地域']],
    ] as const;
    const renderGroups=(body:boolean)=>groups.filter(([,kinds])=>(kinds[0]==='身体の扱い')===body).map(([label,kinds])=>{
      const choices=props.routes.filter(c=>(kinds as readonly string[]).includes(c.kind));
      return choices.length?`<section class="nc-choice-group" aria-label="${label}"><h2>${label}</h2>
        <div class="nc-choice-list">${choices.map(renderChoice).join('')}</div></section>`:'';
    }).join('');
    return `<section class="nc-exploration" aria-label="冒険の状況">
      <div class="nc-location"><span data-exploration-location>${esc(props.location)}</span>
        <span>${props.depth===null?'拠点':'深度 '+props.depth} / ${props.safe?'安全点':'遠征中'}</span></div>
      <section class="nc-objective" aria-label="現在の目的"><small>現在の目的</small><h2>${esc(props.objective)}</h2></section>
      ${renderGroups(true)}
      ${props.resultHtml??''}
      <div class="nc-expedition-time">${esc(props.time)}。確定した行動と戦闘の経過で進みます。</div>
      ${this.resources(props.party)}
      ${props.knownEdges.length?`<details class="nc-known-map"><summary>確認済みの地図と帰路</summary>
        <ul>${props.knownEdges.map(e=>`<li>${esc(e.from)} <span aria-label="接続">―</span> ${esc(e.to)}</li>`).join('')}</ul>
        <p>現在地から選べる場所は「行き先」に表示します。</p></details>`:''}
      ${renderGroups(false)}
      ${props.contextHtml}
    </section>`;
  }
}
