import {NecromanceRules,getRegisteredRegion,getRegisteredRegionArea,hasNecromanceBattleRedesignStage2,necromanceNewlyLearnedSkills,necromanceSkillSlotLimit} from '@necromance/cardinal-engine';
import type {NecromanceBattleResult,NecromanceJourneyResult,NecromanceResults,NecromanceSave} from '@necromance/core-runtime';
import {uiEscape as esc} from '../UIPrimitives.js';
import {ItemComparisonComponent} from './components/ItemComparisonComponent.js';
import {hasNecromanceOpeningFlow,projectNecromanceStory,projectNecromanceCampaign} from '@necromance/core-runtime';
import {atDepartureHub,completedObjectives,objective} from './OpeningChoices.js';
import {abilityName} from './TacticalBattle.js';

const outcomes={VICTORY:'勝利',DEFEAT:'敗北',RETREAT:'撤退'};
const states={IN_PROGRESS:'冒険中',RETURNED:'帰還',DEFEAT:'敗北・安全点へ退避'};
const signed=(n:number)=>(n>=0?'+':'')+n;
const ledgerFound=(n:number)=>n>0?'+'+n:'0';
const ledgerUsed=(n:number)=>n>0?String(n):'0';
const ledgerCarried=(n:number)=>n>0?'+'+n:String(n);
function ledgerIconSvg(id:'remnants'|'medicine'|'col'){
  if(id==='remnants')return '<svg class="nc-ledger-icon nc-ledger-icon-remnant" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,2 20,9 16,21 8,21 4,9" fill="none" stroke="currentColor" stroke-width="1.8"/><polyline points="12,2 12,13 20,9" fill="none" stroke="currentColor" stroke-width="1.3"/><line x1="12" y1="13" x2="8" y2="21" stroke="currentColor" stroke-width="1.3"/></svg>';
  if(id==='medicine')return '<svg class="nc-ledger-icon nc-ledger-icon-medicine" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="3" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 6v3l-4.5 6.5A3 3 0 0 0 8 20h8a3 3 0 0 0 2.5-4.5L14 9V6" fill="none" stroke="currentColor" stroke-width="1.8"/><line x1="8" y1="14.5" x2="16" y2="14.5" stroke="currentColor" stroke-width="1.4"/></svg>';
  return '<svg class="nc-ledger-icon nc-ledger-icon-col" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="1.2"/><line x1="12" y1="8.5" x2="12" y2="15.5" stroke="currentColor" stroke-width="1.5"/></svg>';
}
export const battleResultText=(b:NecromanceBattleResult)=>outcomes[b.outcome]+(b.outcome==='VICTORY'?' +'+b.col+' Col / 成長 +'+b.xp+' XP':' / 勝利報酬なし');
const go=(id:string,label:string,itemId?:string)=>`<button type="button" data-result-go="${id}"${itemId?' data-result-item="'+esc(itemId)+'"':''}>${esc(label)}</button>`;
export const bodyChoiceLabels = { ACQUIRE: '死霊にする', MATERIAL: '素材を採る', PASS: '見送る' } as const;
function skillGrowthNotices(battles:NecromanceBattleResult[],save:NecromanceSave):string{
  if(!hasNecromanceBattleRedesignStage2(save.rules.rulesetVersion))return '';
  let beforeLevel:number|undefined,afterLevel:number|undefined;
  for(const b of battles)for(const g of b.grants){
    if(g.track!=='HERO')continue;
    if(beforeLevel===undefined)beforeLevel=g.before.level;
    afterLevel=g.after.level;
  }
  if(beforeLevel===undefined||afterLevel===undefined||afterLevel<=beforeLevel)return '';
  const learned=necromanceNewlyLearnedSkills(beforeLevel,afterLevel,save.rules.rulesetVersion);
  const nextSlots=necromanceSkillSlotLimit(afterLevel);
  const slotGrew=nextSlots>necromanceSkillSlotLimit(beforeLevel);
  if(!learned.length&&!slotGrew)return '';
  return `<div class="nc-skill-growth-notices" data-skill-growth-notices role="status">${learned.map(id=>`<p data-skill-learned="${esc(id)}">${esc(abilityName(id))}を覚えた！</p>`).join('')}${slotGrew?`<p data-skill-slot-grew="${nextSlots}">持っていける技が増えた！（${nextSlots}枠）</p>`:''}</div>`;
}
const growth=(battles:NecromanceBattleResult[],save:NecromanceSave)=>{
  const rows=new Map<string,{name:string;before:{level:number;xp:number};after:{level:number;xp:number};xp:number;discarded:number}>();
  for(const b of battles)for(const g of b.grants){
    const key=g.recipientId+'_'+g.track,old=rows.get(key);
    rows.set(key,{name:g.track==='HERO'?'勇者':g.track==='NECROMANCY'?'死霊術':save.actors.undeadById[g.recipientId]?.name??'育成した個体',
      before:old?.before??g.before,after:g.after,xp:(old?.xp??0)+b.xp,discarded:(old?.discarded??0)+g.discardedXp});
  }
  return (rows.size?`<ul>${[...rows.values()].map(g=>`<li>${esc(g.name)} Lv.${g.before.level} → ${g.after.level} / +${g.xp} XP${g.discarded?'（上限で破棄 '+g.discarded+'）':''}</li>`).join('')}</ul>`:'<p>成長の付与はありません。</p>')+skillGrowthNotices(battles,save);
};
function bodies(battles:NecromanceBattleResult[],save:NecromanceSave) {
  const list=battles.flatMap(b=>b.body?[b.body]:[]);
  return list.length?`<ul>${list.map(body=>{
    const unit=body.individualId?save.actors.undeadById[body.individualId]:undefined;
    return `<li data-result-body="${esc(body.opportunityId)}">${esc(NecromanceRules.species(body.speciesId).skeletonDefinition.nameJa)}：${body.bindingAttempt?.success===false ? '死霊化できなかった' : body.choice==='ACQUIRE'?
      esc(unit?.name??'獲得した個体')+'を獲得済み。'+(unit?save.ownership.deployedIds.includes(unit.individualId)?'現在は配備中。':'現在は待機中。':'現在は所持していません。'):
      body.choice==='MATERIAL'?'素材採取済み':body.choice==='PASS'?'見送り済み':'身体の扱いが未選択'}
      ${unit?go('individual','この個体を確認',unit.individualId):''}</li>`;
  }).join('')}</ul>`:'<p>通常獲得できる身体はありません。</p>';
}
function drops(battles:NecromanceBattleResult[],save:NecromanceSave) {
  const list=battles.flatMap(b=>b.drops);
  return list.length?list.map(d=>{
    const current=save.inventory.equipment?.items.find(i=>i.id===save.inventory.equipment!.equipped[d.item.slot]);
    const owned=save.inventory.equipment?.items.find(i=>i.id===d.item.id);
    return `<details data-result-drop="${esc(d.item.id)}"><summary>${esc(d.item.name)} / ${d.autoDismantled?'所持上限で自動分解':owned?'獲得済み':'現在は所持なし'}</summary>
      ${d.autoDismantled?'<p>+'+d.colGained+' Col / 研究素材 +'+d.remnantsGained+'。通貨計に含まれます。</p>':
        ItemComparisonComponent.readOnly(current,d.item,save.rules.rulesetVersion)+(owned?go('equipment','武具を確認',d.item.id):'<p>獲得時の記録です。再取得は行いません。</p>')}</details>`;
  }).join(''):'<p>新規武具はありません。</p>';
}
export function bindingResultView(b: NecromanceBattleResult, save: NecromanceSave) {
  const attempt = b.body?.bindingAttempt;
  if (!attempt || save.combat?.encounterId !== b.encounterId) return '';
  const sameSite = save.campaign?.active ? save.campaign.depth === save.combat.depth :
    save.story?.encounters[b.encounterId]?.siteId === save.expedition.siteId;
  if (!sameSite) return '';
  const name = b.body?.individualId ? save.actors.undeadById[b.body.individualId]?.name : undefined;
  const receipt = !attempt.success ? '死霊化できませんでした。戦利品は受け取り済みです。' :
    name ? name + 'を死霊として迎えました。安全点で配備できます。' : '';
  return receipt ? `<p class="nc-binding-result" data-binding-result role="status">${esc(receipt)}</p>` : '';
}
export function battleResultView(b:NecromanceBattleResult,save:NecromanceSave) {
  return `<details class="nc-battle-result" data-battle-result="${esc(b.id)}"><summary>直前の戦闘：${esc(battleResultText(b))}</summary>
    ${growth([b],save)}<p>戦闘のSP支出 ${b.spSpent} / 解決行動 ${b.actions}回。</p>
    ${bodies([b],save)}${drops([b],save)}${b.outcome === 'VICTORY' ? '<p>戦利品と成長は受け取り済みです。</p>' : ''}</details>`;
}
export function battleSettlementView(b: NecromanceBattleResult, save: NecromanceSave, actions: string, chanceBps?: number) {
  const species = NecromanceRules.species(b.body!.speciesId).skeletonDefinition.nameJa;
  const currentDrops = b.drops.filter(drop => !drop.autoDismantled);
  const loot = currentDrops.map(drop => drop.item.name).join('、');
  const chance = chanceBps === undefined ? '' :
    `<p data-binding-chance="${chanceBps}">死霊化の成功率 ${chanceBps / 100}%。失敗すると身体は失われます。</p>`;
  return `<section class="nc-battle-settlement" data-battle-settlement aria-label="戦利品と身体の扱い">
    <header><h2>勝利</h2><p>${esc(species)}</p></header>
    <section aria-label="獲得した戦利品">
      <h3>戦利品</h3><p class="nc-settlement-rewards"><span>+${b.col} Col</span><span>+${b.xp} XP</span></p>
      ${skillGrowthNotices([b],save)}
      ${loot ? '<p class="nc-settlement-loot">' + esc(loot) + '</p>' : ''}
      <details><summary>戦利品と成長の内訳</summary>${growth([b],save)}${drops([b],save)}</details>
    </section>
    <section aria-label="身体の扱い"><h3>身体の扱い <small>所持 ${save.ownership.ownedIds.length} / 12体</small></h3>
      ${chance}${save.ownership.ownedIds.length >= 12 ? '<p>所持枠がいっぱいです。</p>' : ''}
      <div class="nc-settlement-actions">${actions}</div>
    </section>
  </section>`;
}
export function journeyResultCard(j:NecromanceJourneyResult) {
  return `<section class="nc-result-card" aria-label="冒険の結果">
    <button type="button" data-result-open="${esc(j.id)}" aria-label="今回の成果・消耗を確認">
      <strong>${states[j.status]}の成果</strong><small>深度 ${j.highestDepth} · 収入 +${j.colGained} Col${j.regionCleared ? ' · ' + esc(j.regionCleared.regionLabel) + 'を制覇' : ''}${j.completedRequests?.length ? ' · 依頼完了' : ''}${j.baseRecovery?.length ? ' · HP・SP回復' : ''}</small>
    </button></section>`;
}
function investigationRecordsView(save: NecromanceSave): string {
  const records = completedObjectives(save);
  if (!records.length) return '';
  return `<section class="nc-result-history nc-investigation-records" data-investigation-records aria-label="序盤の調査記録">
    <h3>序盤の調査記録（${records.length}件）</h3>
    <p class="nc-investigation-note">達成済み。主人公の調査記録に保存されています。</p>
    <ul class="nc-investigation-list">${records.map(record =>
      `<li data-investigation-record="${esc(record.id)}"><strong>${esc(record.title)}</strong><small>達成済み</small></li>`).join('')}</ul>
  </section>`;
}
export function resultHistoryView(save:NecromanceSave,results:NecromanceResults,id?:string,allowLegacyCampaign=false) {
  const investigationRecords = investigationRecordsView(save);
  const journey=results.journeys.find(j=>j.id===id)??results.journeys.at(-1);
  if(!journey)return '<section class="nc-result-history"><h2>冒険の記録</h2><p>出発後の成果と消耗をここに記録します。</p></section>' + investigationRecords;
  const inProgress=journey.status==='IN_PROGRESS';
  const atHub=atDepartureHub(save);
  const growthRows=growth(journey.battles,save),last=journey.battles.at(-1);
  const resultIds=new Set(journey.storyResults.map(r=>r.resultId)),definitions=new Set(journey.storyResults.map(r=>r.definitionId));
  const achievements=[...new Set([...completedObjectives(save).filter(o=>definitions.has(o.id)).map(o=>o.title),
    ...projectNecromanceStory(save,'HISTORY').entries.filter(e=>resultIds.has(e.sourceResultId)).map(e=>e.title)])];
  const openingFlow = hasNecromanceOpeningFlow(save) && journey.highestDepth === 1;
  const justClearedOpening = !inProgress && openingFlow && definitions.has('NBO_RETURN');
  const wins=journey.battles.filter(b=>b.outcome==='VICTORY').length;
  const areaLabel=journey.areaLabel??(journey.areaId==='OLD_SLUICE'?'旧水門跡':journey.areaId==='OLD_TOWN_GUARDHOUSE'?'旧市街の番所（仮）':journey.areaId==='BELL_TOWER_RUINS'?'鐘楼跡（仮）':journey.areaId==='COLLAPSED_BARRACKS'?'崩れた兵舎':journey.areaId==='INNER_OSSUARY'?'王都内郭の納骨路':journey.areaId==='EXECUTION_HALL'?'執行の間':(journey.areaId?getRegisteredRegionArea(journey.areaId)?.area.label:undefined)??journey.location);
  const bossDefeated=Boolean(journey.areaCleared||journey.bossDefeated);
  const regionCleared=journey.regionCleared;
  const definitionRegion=regionCleared&&getRegisteredRegion(regionCleared.regionId);
  const clearArea=definitionRegion&&definitionRegion.areasById[definitionRegion.region.clearAreaId];
  const regionClearText=clearArea?.texts.bossCleared;
  const remFound=journey.remnantsGained,remUsed=journey.remnantsSpent,remNet=remFound-remUsed,remCarried=Math.max(0,remNet);
  const remBoard=journey.remnantsFromBoard??0,remBattle=journey.remnantsFromBattle??Math.max(0,remFound-remBoard);
  const medFound=journey.medicineFound??0,medUsed=journey.medicineUsed,medNet=medFound-medUsed,medCarried=Math.max(0,medNet);
  const colFound=journey.colGained,colUsed=journey.colSpent,colNet=colFound-colUsed,colCarried=Math.max(0,colNet);
  const colBoard=journey.colFromBoard??0,colBattle=journey.colFromBattle??Math.max(0,colFound-colBoard);
  const remBefore=journey.inventory?.remnants.before??Math.max(0,save.inventory.wallet.researchRemnants-(remFound-remUsed));
  const remAfter=journey.inventory?.remnants.after??save.inventory.wallet.researchRemnants;
  const medBefore=journey.inventory?.medicine.before??0;
  const medAfter=journey.inventory?.medicine.after??Math.max(0,medBefore+medFound-medUsed);
  const colBefore=journey.inventory?.col.before??Math.max(0,save.inventory.wallet.col-(colFound-colUsed));
  const colAfter=journey.inventory?.col.after??save.inventory.wallet.col;
  const statusBadge=inProgress?states.IN_PROGRESS:
    journey.status==='DEFEAT'?states.DEFEAT:
    regionCleared?'地域制覇':
    journey.areaFirstClear||justClearedOpening?'エリア突破':
    bossDefeated?'ボス撃破':
    wins===0&&journey.status==='RETURNED'?'早帰り':states[journey.status];
  const headline=inProgress
    ?(bossDefeated
      ?`${areaLabel}のボスを撃破した。拠点へ戻ると精算される。`
      :`${areaLabel}を探索中。現在までの入手と消耗を記録している。`)
    :journey.status==='DEFEAT'
      ?`${areaLabel}から安全点へ退避した。`
      :regionCleared
        ?`${regionCleared.regionLabel}を制覇して帰還した。`
      :bossDefeated
        ?(remCarried>0||medCarried>0||colCarried>0?`${areaLabel}のボスを撃破し、物資を持ち帰った。`:`${areaLabel}のボスを撃破して帰還した。`)
        :medUsed>0&&medCarried===0
          ?`${remCarried>0?`研究残滓を${remCarried}個持ち帰り、`:''}${medFound>0?'携行薬は現地で使い切った。':'持参した携行薬を現地で使って帰還した。'}`
          :remCarried>0&&medCarried>0
            ?'研究残滓と携行薬を持ち帰った。'
            :remCarried>0&&wins===0
              ?`研究残滓を${remCarried}個拾って早めに帰還した。`
              :medCarried>0
                ?`携行薬を${medCarried}個持ち帰った。`
                :`${areaLabel}から帰還した。`;
  const heading=inProgress?'冒険の記録':'帰還精算';
  const rows=[
    {id:'remnants' as const,name:'研究残滓',usage:'拠点の鍛冶で武具を強化する素材',found:remFound,used:remUsed,carried:remCarried,net:remNet,before:remBefore,after:remAfter,board:remBoard,battle:remBattle},
    {id:'medicine' as const,name:'携行薬',usage:'探索中に主人公のHPを手当てする道具',found:medFound,used:medUsed,carried:medCarried,net:medNet,before:medBefore,after:medAfter,board:medFound,battle:0},
    {id:'col' as const,name:'Col',usage:'補給隊での購入や鍛冶の費用',found:colFound,used:colUsed,carried:colCarried,net:colNet,before:colBefore,after:colAfter,board:colBoard,battle:colBattle},
  ];
  const originsHtml=(r:typeof rows[number])=>{
    const tags=[
      r.board>0?`<span class="nc-origin-tag is-board" data-ledger-source="board">区画 +${r.board}</span>`:'',
      r.battle>0?`<span class="nc-origin-tag is-battle" data-ledger-source="battle">戦闘 +${r.battle}</span>`:'',
    ].filter(Boolean);
    return tags.length?`<div class="nc-ledger-origins">${tags.join('')}</div>`:'';
  };
  const confirmButtons=!atHub
    ?'<button type="button" class="nb-primary-btn nc-settlement-confirm" data-result-go="explore">探索に戻る</button>'
    :justClearedOpening
      ?'<button type="button" class="nb-primary-btn nc-settlement-confirm" data-result-go="explore" data-journey-continue>次のエリアを選ぶ</button><button type="button" class="nc-settlement-secondary" data-result-go="home">確認して拠点へ</button>'
      :'<button type="button" class="nb-primary-btn nc-settlement-confirm" data-result-go="home">確認して拠点へ</button>';
  return `<section class="nc-result-history nc-sluice-settlement" aria-label="${heading}" data-journey-result="${esc(journey.id)}" data-journey-status="${journey.status}"${inProgress?'':` data-return-settlement="${esc(journey.areaId??'area')}"`}>
    <header class="nc-settlement-head">
      <div class="nc-settlement-badges">
        <span class="nc-settlement-badge${!inProgress&&(bossDefeated||justClearedOpening)?' is-clear':''}">${esc(statusBadge)}</span>
        <span class="nc-settlement-badge is-muted" data-result-area>${esc(areaLabel)} · ${wins}戦勝利</span>
      </div>
      <h2>${heading}</h2>
      <p class="nc-settlement-lead">${esc(headline)}</p>
      ${justClearedOpening?'<p class="nc-settlement-opening" data-result-opening>崩落街道を突破しました。次のエリアに出発できます。</p>':''}
      ${regionCleared?`<p class="nc-settlement-region-clear" data-result-region-clear="${esc(regionCleared.regionId)}">${esc(regionCleared.regionLabel)}を制覇しました。${esc(regionClearText??'深淵執行者を退け、この地域の踏破を記録しています。')}</p>`:''}
      ${!inProgress&&journey.deploymentUnlocked?`<p class="nc-settlement-deployment-unlock" data-result-deployment-unlock="${journey.deploymentUnlocked}" role="status">隊を率いる資格を得た。死霊の編成枠が${journey.deploymentUnlocked}体になった。編成で次の死霊を置ける。</p>`:''}
      ${skillGrowthNotices(journey.battles,save)}
      ${journey.completedRequests?.map(title=>`<p class="nc-settlement-request" data-result-request>依頼完了「${esc(title)}」</p>`).join('')??''}
    </header>
    <section class="nc-settlement-box" aria-label="物資の収支">
      <h3>${inProgress?'現在までの入手と消耗':'入手と持ち帰りの内訳'}</h3>
      <table class="nc-settlement-ledger">
        <thead>
          <tr>
            <th scope="col">品目</th>
            <th scope="col">入手</th>
            <th scope="col">使った</th>
            <th scope="col" class="is-carried-col">${inProgress?'収支':'持ち帰り'}</th>
            <th scope="col">所持数</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r=>{
            const delta=inProgress?r.net:r.carried;
            return `<tr data-ledger-item="${r.id}" class="${delta>0?'is-carried':r.used>0?'is-used':'is-zero'}">
            <th scope="row">
              <span class="nc-ledger-name">${ledgerIconSvg(r.id)}<span>${esc(r.name)}</span></span>
              ${originsHtml(r)}
              <small class="nc-ledger-usage">${esc(r.usage)}</small>
            </th>
            <td data-ledger-found>${ledgerFound(r.found)}</td>
            <td data-ledger-used class="${r.used>0?'is-used-num':''}">${ledgerUsed(r.used)}</td>
            <td data-ledger-carried class="is-carried-col${delta>0?' is-gain':delta<0?' is-used-num':''}"><strong>${ledgerCarried(delta)}</strong></td>
            <td data-ledger-stock>${r.before}→<strong>${r.after}</strong></td>
          </tr>`;
          }).join('')}
        </tbody>
      </table>
    </section>
    <div class="no-controls nc-settlement-confirm-wrap">
      ${confirmButtons}
    </div>
    <details data-journey-detail class="nc-settlement-detail"><summary>${inProgress?'戦果・成長・現在の状態':'戦果・成長・拠点での回復'}</summary>
      <div class="nc-settlement-usage-detail">
        <h3>品目の用途</h3>
        <ul>${rows.map(r=>`<li><strong>${esc(r.name)}</strong>：${esc(r.usage)}</li>`).join('')}</ul>
      </div>
      <p>今回の勝利 ${wins}戦${last?' / 最後の戦闘は'+outcomes[last.outcome]:''}。</p>
      ${!openingFlow?`<p data-result-opening>序盤の調査：${journey.openingComplete?'達成済み':'未達。続きの調査が残っています。'}</p>`:''}
      <p data-result-wallet>収入 +${journey.colGained} Col / 支出 ${journey.colSpent} Col / 収支 ${signed(journey.colGained-journey.colSpent)} Col</p>
      ${journey.baseRecovery?.length?'<p data-base-recovered>拠点でHPとSPが回復しました。</p>':''}
      ${journey.baseRecovery?.length?'<ul>'+journey.baseRecovery.map(r=>'<li>'+esc(journey.resources.find(owner=>owner.ownerId===r.ownerId)?.name??'主人公')+
        '　HP '+r.before.hp+' → '+r.after.hp+' / SP '+r.before.sp+' → '+r.after.sp+'</li>').join('')+'</ul>':''}
      <h3>成長</h3>${growthRows}
      <h3>獲得した個体と身体</h3>${bodies(journey.battles,save)}
      <h3>獲得した武具</h3>${drops(journey.battles,save)}
      <h3>消耗と手当て</h3><p>戦闘のSP支出 ${journey.battles.reduce((n,b)=>n+b.spSpent,0)} / 携行薬 ${journey.medicineUsed}個使用 / 回復 ${journey.recoveries}回。</p>
      ${!openingFlow&&journey.startTick!==null&&journey.endTick!==null?'<p>世界時間の経過 '+(journey.endTick-journey.startTick)+' tick。</p>':''}
      <ul>${journey.resources.map(r=>`<li>${esc(r.name)}：${r.before?'出発時 HP '+r.before.hp+' / SP '+r.before.sp:'今回の新規個体'} → ${inProgress?'現在':'終了時'} HP ${r.after.hp}/${r.maxHp} / SP ${r.after.sp}/${r.maxSp}${r.dispersed?' / 離散':''}</li>`).join('')}</ul>
      <details><summary>進行の詳細（${achievements.length}件）</summary>${achievements.length?'<ul>'+achievements.map(a=>'<li>'+esc(a)+'</li>').join('')+'</ul>':'<p>新しく確定した本人の調査・事件はありません。</p>'}</details>
      <p>現在の次の目的：${esc(save.campaign?.active?(!allowLegacyCampaign?'拠点へ帰還して深度1のエリアを選ぶ':projectNecromanceCampaign(save).label+'で探索を続ける'):objective(save,allowLegacyCampaign))}</p>
      <div class="nc-settlement-detail-links">${go('equipment','装備へ')}${go('formation','死霊の編成へ')}${go('explore',atHub?'マップへ':'探索へ')}${go('recovery','回復・再構成へ')}</div>
    </details>
    <details><summary>過去の冒険を見直す</summary>${[...results.journeys].reverse().map(j=>`<button type="button" data-result-open="${esc(j.id)}">${states[j.status]} / ${esc(j.areaLabel??(j.areaId==='OLD_SLUICE'?'旧水門跡':j.areaId==='OLD_TOWN_GUARDHOUSE'?'旧市街の番所（仮）':j.areaId==='BELL_TOWER_RUINS'?'鐘楼跡（仮）':j.areaId==='COLLAPSED_BARRACKS'?'崩れた兵舎':j.areaId==='INNER_OSSUARY'?'王都内郭の納骨路':j.areaId==='EXECUTION_HALL'?'執行の間':(j.areaId?getRegisteredRegionArea(j.areaId)?.area.label:undefined)??j.location))} / ${j.battles.length}戦</button>`).join('')}</details>
  </section>${investigationRecords}`;
}
