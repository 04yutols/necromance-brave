import {departureLoadout} from './TownPreparationFlow.js';
import type {GameRuntime} from '@necromance/core-runtime';
import {SPOTS,SPOT_DEPTHS} from '@necromance/cardinal-engine';
import {uiEscape as esc,uiButton as button,uiIcon,type UIIconName,uiSectionHeading as section} from './UIPrimitives.js';
import {battleSkillName} from './BattleTypography.js';

const kinds=['主街','外縁','前線','封印機構','古祠','深層迷宮'] as const;
const purposes=['安全拠点','通常巡回','前線防衛','封印機構の探索','武技の試練','階層主への道'] as const;
const glyphs:UIIconName[]=['shield','sword','tactics','dark','thrust','claw'];
const positions=[[40,153],[118,111],[194,49],[289,102],[207,165],[309,24]] as const;
const openingHints=['','','外縁の開拓を進めると開放されます。','前線の防衛を達成するか、情報屋で道を調べると開放されます。','外縁の開拓を進めるか、情報屋で道を調べると開放されます。','前線の防衛を達成すると開放されます。'];
/** Map previews expose only places the current floor has opened. */
export function mapDestination(g:GameRuntime,index:number){
 const i=Number.isInteger(index)&&index>=0&&index<SPOTS.length?index:1,unlocked=g.progression.unlocked(SPOTS[i]),current=g.save.run.activeSpotId===SPOTS[i],progress=g.state.spotExplorePct[i],knownName=Object.values(g.ecosystem.context.spots)[i];
 const state=!unlocked?'locked':current?'current':i===0?'town':progress>=100?'complete':progress>0?'exploring':'unexplored';
 const status=({locked:'未開放',current:i===0?'滞在中':'探索中',town:'安全拠点',complete:'開拓済み',exploring:'開拓中',unexplored:'未探索'} as const)[state];
 return{index:i,unlocked,current,progress,state,status,name:unlocked?knownName:'未開放の探索先',kind:kinds[i],purpose:purposes[i],depth:SPOT_DEPTHS[i],hint:unlocked?'':openingHints[i],canDepart:unlocked&&i!==0&&g.atTown&&!g.combat&&!g.save.run.pendingCamp&&!g.save.run.pendingChest};
}
function overview(g:GameRuntime,selected:number){
 const nodes=SPOTS.map((_,i)=>mapDestination(g,i));
 return `<section class="map-overview" aria-label="この層の探索先"><svg class="map-terrain" viewBox="0 0 350 200" preserveAspectRatio="none" aria-hidden="true"><defs><radialGradient id="map-glow"><stop stop-color="#8c99772b"/><stop offset="1" stop-color="#11232a00"/></radialGradient></defs><path d="M0 0H350V200H0Z" fill="#14262e"/><path d="M14 16Q81 39 110 18T206 14T339 20M8 25Q79 50 115 31T220 27T343 34M5 39Q73 65 120 47T234 41T347 48M1 174Q80 126 141 164T276 166T349 176M4 185Q80 139 142 178T276 180T350 190" fill="none" stroke="#a6b28f18"/><path d="M242 13L263 40L244 39L267 68M247 45L268 73L248 72L278 108M18 82L35 56L56 84M30 82L35 70L41 82" fill="none" stroke="#9ba88d35"/><ellipse cx="175" cy="109" rx="164" ry="94" fill="url(#map-glow)"/><path d="M40 153L118 111L194 49L289 102M118 111L207 165M194 49L309 24" fill="none" stroke="#b3b99c44" stroke-width="2" stroke-dasharray="3 5"/>${[[0,1],[1,2],[2,3],[1,4],[2,5]].map(([a,b])=>nodes[a].unlocked&&nodes[b].unlocked?`<path d="M${positions[a][0]} ${positions[a][1]}L${positions[b][0]} ${positions[b][1]}" fill="none" stroke="#c7c4a47a" stroke-width="2"/>`:'').join('')}</svg>
 <div class="map-pins" role="group" aria-label="行き先のピン">${nodes.map((node,i)=>`<button type="button" id="map-pin-${i}" class="map-pin" data-map-preview="${i}" data-map-state="${node.state}" aria-pressed="${selected===i}" aria-label="${node.kind}・${node.status}" style="--pin-x:${positions[i][0]/350*100}%;--pin-y:${positions[i][1]/200*100}%">${uiIcon(node.unlocked?glyphs[i]:'lock')}<span>${node.kind}</span></button>`).join('')}</div>
 </section>`;
}
export function floorMap(g:GameRuntime,selected:number,preparationId?:string){
 const destination=mapDestination(g,selected),missing=g.quests.missingForBoss(),flags=g.state.milestoneFlags,busy=!!g.combat||!!g.save.run.pendingCamp||!!g.save.run.pendingChest,canBoss=(g.atTown||g.save.run.activeSpotId===SPOTS[5])&&!busy,shortcutDepth=g.progression.milestones()[7].condition.depthRequired;
 return `<div class="jrpg-page floor-map" data-floor-map><header class="ui-page-heading map-heading"><span>第${g.floor}層 / 探索地図</span><h1 aria-label="${esc(g.ecosystem.context.theme)}">${battleSkillName(g.ecosystem.context.theme)}</h1><div class="map-floor-progress"><span>全域の開拓</span><b>${g.state.exploreProgressPct}%</b><i class="ui-meter"><i style="width:${g.state.exploreProgressPct}%"></i></i></div></header>
 <p class="map-instruction">ピンを選んで行き先を確認</p>${overview(g,destination.index)}
 <section class="ui-surface map-details" id="map-details" aria-labelledby="map-destination-name"><div class="map-detail-eyeline"><span>${destination.purpose}</span><b data-map-state="${destination.state}">${destination.status}</b></div><h2 id="map-destination-name">${esc(destination.name)}</h2>${destination.unlocked?`${destination.index!==0?`<div class="map-detail-metrics"><span>開拓 <b>${destination.progress}%</b></span><span>最奥 <b>深度${destination.depth}</b></span></div><i class="ui-meter"><i style="width:${destination.progress}%"></i></i>`:`<p class="ui-note">編成・装備・補給を整える冒険の拠点です。</p>`}`:`<p class="ui-note map-lock-hint">${destination.hint}</p>${g.atTown&&[3,4].includes(destination.index)?button('情報屋で道を調べる','town-tab','broker',{icon:'log'}):''}`}
 ${!g.atTown?`<p class="ui-warning map-away">探索中は行き先を変更できません。${g.save.run.isAntiCrystalLocked?'帰還結晶は封鎖されています。':'現在の探索へ戻り、帰還を選んでください。'}</p>`:''}</section>
 ${g.atTown?departureLoadout(g,preparationId):''}<details class="map-index"><summary>探索先を一覧で確認<span>全${SPOTS.length}地点</span></summary><div role="group" aria-label="探索先の一覧">${SPOTS.map((_,i)=>{const node=mapDestination(g,i);return`<button type="button" class="map-node ui-choice" id="map-choice-${i}" data-map-select="${i}" data-map-state="${node.state}" aria-pressed="${selected===i}">${uiIcon(node.unlocked?glyphs[i]:'lock')}<span><strong>${esc(node.unlocked?node.name:node.kind)}</strong><small>${node.status}${node.unlocked&&i!==0?` / 開拓 ${node.progress}%`:''}</small></span>${uiIcon('chevron')}</button>`;}).join('')}</div></details>
 <section class="ui-surface map-boss">${section('階層主への道',g.state.bossRoomState===2?'討伐済み':(flags&256)&&!missing.length?'決戦準備 完了':'準備を進める')}
 <div class="map-boss-actions">${button('中間篝火へ','shortcut',String(shortcutDepth??''),{disabled:!(flags&128)||!g.progression.unlocked(SPOTS[5])||!g.atTown||busy||shortcutDepth===undefined,icon:'fire'})}${button(g.state.bossRoomState===2?'守護者討伐済':'階層主の大扉','boss','',{disabled:!(flags&256)||g.state.bossRoomState===2||!canBoss||missing.length>0,icon:'claw'})}</div>
 ${!(flags&128)?'<p class="ui-note">迷宮の探索を進めると、中間篝火への道が開きます。</p>':''}${!(flags&256)?'<p class="ui-note">決戦への道はまだ開かれていません。この層の探索を進めましょう。</p>':''}
 ${g.quests.enabled&&missing.length?`<p class="ui-note">決戦準備の依頼が残っています。街の依頼手帳で進捗を確かめよう。</p>${button('依頼手帳を開く','town-tab','quests',{disabled:!g.atTown,icon:'log'})}`:''}
 ${g.state.bossRoomState===2&&g.floor<100?`${button(`第${g.floor+1}層へ`,'next-floor','',{disabled:!g.atTown||busy||g.save.profile.highestFloorReached<=g.floor,primary:true,icon:'chevron'})}${!g.atTown?'<p class="ui-note">次の階層へは、街へ帰還してから進めます。</p>':''}`:''}${g.state.bossRoomState===2&&g.floor===100?'<p class="ui-note">第100層の守護者を討伐済みです。到達済みの階層へ戻り、残る依頼や育成を続けられます。</p>':''}
 </section></div>`;
}
export function floorMapConsole(g:GameRuntime,selected:number,back?:string){
 const node=mapDestination(g,selected),depart=node.canDepart?`<button type="button" class="ui-button ui-button-primary" id="map-depart" data-action="spot" data-value="${node.index}" aria-label="ここへ出発" aria-description="${esc(node.kind)}・${esc(node.name)}">${uiIcon('chevron')}<span>ここへ出発<small>${esc(node.kind)} / ${esc(node.name)}</small></span></button>`:button(!g.atTown?'探索中':node.index===0?'滞在中':node.unlocked?'ここへ出発':'未開放','spot',String(node.index),{disabled:true,icon:node.index===0?'shield':node.unlocked?'chevron':'lock',id:'map-depart'});
 return `${back??button(g.atTown?'主街':'探索へ戻る','navigate',g.atTown?'town':'explore',{icon:'chevron'})}${depart}`;
}
