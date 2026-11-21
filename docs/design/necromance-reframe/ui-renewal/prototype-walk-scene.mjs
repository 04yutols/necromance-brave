// Positions in a shared illustration. The Runtime still owns adjacency, encounters and costs.
const exits = {
  D1_ENTRY: {D1_SAFE:[74,25,'退避場所']},
  D1_SAFE: {D1_ENTRY:[25,78,'王都の入口'],D1_STREET:[72,23,'崩落した街道']},
  D1_STREET: {
    D1_GATE:[52,14,'街道の奥'],D1_SIDE_SHELL:[21,40,'殻の跡'],D1_SIDE_WISP:[79,40,'淡い灯'],
    D1_SAFE:[23,81,'退避場所'],
  },
  D1_SIDE_SHELL: {D1_STREET:[23,81,'街道へ戻る']},
  D1_SIDE_WISP: {D1_STREET:[77,81,'街道へ戻る']},
  D1_GATE: {D1_STREET:[23,81,'街道へ戻る']},
};
const arrival = {D1_STREET:[31,90],D1_SIDE_WISP:[70,89]};

export const initialWalkPosition = siteId => arrival[siteId] || [38,89];

export function createPrototypeWalkScene({esc,image,party,enemyArt,errors}) {
  function marker({x,y,label,detail,input,kind,reason,art}) {
    return `<button class="cycle-walk-marker" type="button" data-walk-target="${kind}" data-x="${x}" data-y="${y}"
      style="--marker-x:${x}%;--marker-y:${y}%" data-input="${esc(JSON.stringify(input))}"
      aria-label="${esc([label,detail,reason].filter(Boolean).join('、'))}" ${reason?'disabled':''}>
      ${art?image(art,'cycle-walk-enemy'):''}
      <span class="cycle-walk-sign" aria-hidden="true"></span><span class="cycle-walk-label">${esc(label)}</span>
      ${reason||detail?`<span class="cycle-walk-detail">${esc(reason||detail)}</span>`: ''}
    </button>`;
  }

  function render(s) {
    const localExits=exits[s.site.id] || {};
    const visited=new Set(s.expedition.visitedSiteIds);
    const adjacent=s.moves.filter(site=>site.id!=='B0').sort((a,b)=>Number(visited.has(a.id))-Number(visited.has(b.id)));
    const routes=adjacent.map((site,index)=>{
      const [x,y,label]=localExits[site.id] || [25+index*25,25,site.label];
      const detail=site.safe?'手当てできる場所':visited.has(site.id)?'訪問済み':'未踏の道';
      const reason=s.moveReasons[site.id];
      return marker({x,y,label,detail,kind:'route',reason:reason&&(errors[reason]||'今は進めません。'),
        input:{kind:'FIELD_WALK',from:s.site.id,siteId:site.id}});
    });
    const signs=s.investigations.map((entry,index)=>marker({
      x:61,y:59+index*15,label:entry.id==='SURVEY_STREET'?'瓦礫を調べる':entry.label,
      kind:'inspect',input:{kind:'INVESTIGATE',id:entry.id},
    }));
    const foeX=s.site.id==='D1_SIDE_WISP'?25:75;
    const encounters=s.encounters.map((entry,index)=>marker({
      x:foeX,y:65+index*15,label:entry.label+(s.directFieldBattle?'と戦う':'に近づく'),
      kind:'encounter',art:enemyArt[entry.visibleSpeciesId],input:{kind:'ENCOUNTER',id:entry.id},
    }));
    return `<div class="cycle-walk-scene" data-landscape="${esc(s.site.id)}">
      <div class="cycle-walk-terrain" data-walk-terrain>
        ${image('road','cycle-backdrop')}
        <button class="cycle-walk-ground" type="button" aria-label="足元を歩く" data-walk-ground></button>
        <div class="cycle-walk-party" data-walk-party>${party(s)}</div>
      </div>
      <div class="cycle-walk-markers">${signs.join('')}${encounters.join('')}${routes.join('')}</div>
    </div>`;
  }
  return {render};
}
