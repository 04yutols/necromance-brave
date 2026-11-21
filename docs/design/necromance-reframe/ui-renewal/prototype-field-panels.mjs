const signs = {
  D1_SAFE:'退避・手当て',
  D1_STREET:'崩れた石畳',
  D1_SIDE_SHELL:'地面に殻の跡',
  D1_SIDE_WISP:'回廊の奥に淡い灯',
  D1_GATE:'街道の先',
};
const investigationLabels = {SURVEY_STREET:'瓦礫の脇を調べる'};

export function createPrototypeFieldPanels({esc,btn,note,scene,image,enemyArt,mapDiagram,errors,walkScene}) {
  function landmark(s) {
    const enemy=s.encounters[0];
    const art=enemyArt[enemy?.visibleSpeciesId];
    const actions=s.investigations.map(i=>btn(investigationLabels[i.id]||i.label,{kind:'INVESTIGATE',id:i.id},true));
    actions.push(...s.encounters.map(e=>btn(e.label+(s.directFieldBattle?'と戦う':'に近づく'),{kind:'ENCOUNTER',id:e.id},true)));
    return `<div class="cycle-field-landscape${actions.length?'':' is-passive'}">
      ${scene(s,'road')}
      ${art?image(art,'cycle-field-enemy'):''}
      ${actions.length?`<div class="cycle-field-subjects">${actions.join('')}</div>`:''}
    </div>`;
  }

  function paths(s) {
    const visited=new Set(s.expedition.visitedSiteIds);
    const next=s.moves.filter(site=>site.id!=='B0').sort((a,b)=>Number(visited.has(a.id))-Number(visited.has(b.id)));
    if(!next.length)return '';
    const cards=next.map(site=>{
      const status=visited.has(site.id)?'訪問済み':'未踏';
      const sign=signs[site.id]||'';
      const reason=s.moveReasons[site.id];
      return `<div class="cycle-field-path" data-route-site="${esc(site.id)}">
        ${btn(site.label,{kind:'FIELD_WALK',from:s.site.id,siteId:site.id},false,Boolean(reason))}
        <small>${esc(sign?sign+' / '+status:status)}</small>
        ${reason?note(errors[reason]||'今は進めません。'):''}
      </div>`;
    });
    return `<section class="cycle-field-routes" aria-labelledby="nearby-paths">
      <h2 id="nearby-paths">ここから通れる道</h2><div class="cycle-field-path-list">${cards.join('')}</div>
    </section>`;
  }

  function services(s) {
    return `<div class="cycle-field-services">
      ${s.safe?btn('ここで手当てする',{kind:'RECOVER'})+btn('死霊の編成',{kind:'OPEN_ROSTER'}):''}
      ${btn(s.worldPanel.contact.canTalk?'補給隊に話を聞く':'補給・携行薬',{kind:'OPEN_WORLD'})}
      ${btn('旅の記録',{kind:'OPEN_JOURNAL'})}
    </div>`;
  }
  function chart(s) {
    return `<div class="cycle-field-map-legend"><span>現在地</span><span>訪問済み</span><span>未踏</span></div>
      ${mapDiagram(s)}`;
  }
  function sheet(id,title,content) {
    return `<dialog id="${id}" class="cycle-field-sheet" aria-labelledby="${id}-title">
      <header><h2 id="${id}-title">${title}</h2><button type="button" data-field-sheet-close>閉じる</button></header>
      <div class="cycle-field-sheet-content">${content}</div>
    </dialog>`;
  }
  function footer(s) {
    return btn('拠点へ帰還',{kind:'RETURN_CONFIRM'},false,Boolean(s.returnReason))+
      '<button type="button" data-field-sheet="field-map-sheet" aria-haspopup="dialog">地図</button>'+
      '<button type="button" data-field-sheet="field-tools-sheet" aria-haspopup="dialog">手帳</button>';
  }
  function render(s) {
    const { hp,sp }=s.hero.resource;
    const { maxHp,maxSp }=s.hero.stats;
    const walk=s.explorationStyle==='walk';
    const toolbar=walk&&s.directFieldBattle;
    return `<div class="cycle-expedition">
      <div class="cycle-field-overview">
        <h1>${esc(s.site.label)}</h1>
        <div class="cycle-field-resources" aria-label="主人公の状態"><span>HP ${hp} / ${maxHp}</span><span>SP ${sp} / ${maxSp}</span></div>
      </div>
      ${walk?walkScene.render(s):landmark(s)}
      ${toolbar ? sheet('field-map-sheet','街道の地図',chart(s))+sheet('field-tools-sheet','手帳',services(s)) :
        `<div class="cycle-pad">${walk?'':paths(s)}<details><summary>街道の地図</summary>${chart(s)}</details>${services(s)}</div>`}
    </div>`;
  }

  return {render,footer};
}
