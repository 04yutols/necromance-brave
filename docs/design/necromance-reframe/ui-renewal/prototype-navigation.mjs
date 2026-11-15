// Navigation only. Prototype state is never a Runtime command, save or receipt.
export function createPrototypeNavigation(fixture) {
  if(fixture?.scope!=='STATIC_UI_DISPLAY_FIXTURE_NOT_SAVE_OR_REACHED_GAME_PROGRESS'||fixture.rulesetVersion!==null||fixture.normalSaveCreated!==false)throw Error('DISPLAY_FIXTURE_REQUIRED');
  let data=structuredClone(fixture),map=data.maps.HUB;
  let state={scope:'ISOLATED_UI_PROTOTYPE_NAVIGATION_NOT_GAME_PROGRESS',view:'HUB',selectedSiteId:null,selectedItemId:null,trail:[],inputSeq:0};
  const inputLog=[];
  const snapshot=()=>structuredClone({...state,resources:data.resources,wallet:data.wallet,ownedIds:data.owned.map(u=>u.id),rulesetVersion:null,commandExecution:false,normalSaveCreated:false});
  function dispatch(input) {
    const next=structuredClone(state);
    switch(input?.kind) {
      case 'OPEN_MAP':
        if(next.view!=='HUB')throw Error('WRONG_VIEW');next.view='MAP';break;
      case 'SELECT_SITE':
        if(next.view!=='MAP')throw Error('WRONG_VIEW');
        if(!map.nodes.some(n=>n.id===input.siteId))throw Error('SITE_NOT_VISIBLE');next.selectedSiteId=input.siteId;break;
      case 'OPEN_PREPARATION':
        if(next.view!=='MAP')throw Error('WRONG_VIEW');
        if(!map.edges.some(e=>e.a===map.current&&e.b===next.selectedSiteId||e.b===map.current&&e.a===next.selectedSiteId))throw Error('DESTINATION_NOT_CONNECTED');
        next.view='PREPARATION';break;
      case 'OPEN_ITEM_COMPARE':
        if(!['HUB','PREPARATION'].includes(next.view))throw Error('WRONG_VIEW');
        if(!(data.availableItemIds||[data.current.id,data.candidate.id]).includes(input.itemId))throw Error('ITEM_NOT_PRESENT');
        next.trail.push(next.view);next.selectedItemId=input.itemId;next.view='ITEM_COMPARE';break;
      case 'BACK':
        if(next.view==='ITEM_COMPARE')next.view=next.trail.pop();
        else if(next.view==='PREPARATION')next.view='MAP';
        else if(next.view==='MAP')next.view='HUB';
        else throw Error('NO_BACK_TARGET');break;
      default:throw Error('PROTOTYPE_NAVIGATION_ONLY');
    }
    next.inputSeq++;state=next;inputLog.push({seq:next.inputSeq,input:structuredClone(input),resultView:next.view});return snapshot();
  }
  function replaceDisplayData(fixture) {
    if(fixture?.scope!=='STATIC_UI_DISPLAY_FIXTURE_NOT_SAVE_OR_REACHED_GAME_PROGRESS'||fixture.rulesetVersion!==null||fixture.normalSaveCreated!==false)throw Error('DISPLAY_FIXTURE_REQUIRED');
    data=structuredClone(fixture);map=data.maps.HUB;
    if(state.selectedItemId&&!(data.availableItemIds||[data.current.id,data.candidate.id]).includes(state.selectedItemId)){
      state.selectedItemId=null;if(state.view==='ITEM_COMPARE'){state.view='PREPARATION';state.trail=[];}
    }
  }
  return {snapshot,dispatch,replaceDisplayData,inputs:()=>structuredClone(inputLog)};
}
