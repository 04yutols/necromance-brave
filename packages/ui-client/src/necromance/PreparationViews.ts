import {NECROMANCE_EQUIPMENT_VERSION,NECROMANCE_SUPPLY_CONTACT_VERSION,NECROMANCE_EQUIPMENT_SLOTS,NECROMANCE_STAT_KEYS_18,
  NecromanceEquipmentRules as Equipment,NecromanceRules,NecromanceExecutionRules,canUpgradeNecromanceCampaign,hasNecromanceEquipmentSystem} from '@necromance/cardinal-engine';
import type {NecromanceEquipmentSlot,NecromanceEquipmentItem,NecromanceStatKey18,NecromanceStats18,NecromancePolicy} from '@necromance/cardinal-engine';
import {actorStats,actorStats18} from '@necromance/core-runtime';
import type {NecromanceSave,Operation} from '@necromance/core-runtime';
import {uiEscape as esc} from '../UIPrimitives.js';
import {unavailable,diagnostic} from './OpeningChoices.js';
import {selectField,selectedValue,policyNames,abilityName} from './TacticalBattle.js';
import {SoulForgeComponent} from './components/SoulForgeComponent.js';
import {RosterBinderComponent} from './components/RosterBinderComponent.js';

type Button=(id:string,label:string,operation:Operation,reason?:string)=>string;
type Values=Record<string,string>;
const slotNames:Record<NecromanceEquipmentSlot,string>={WEAPON:'主武器',HEAD:'頭防具',BODY:'胴防具',ARM:'腕防具',ACCESSORY:'装飾品'};
const statNames=['HP上限','SP上限','SP再生','物理攻撃','術式攻撃','会心率','会心倍率','物理防御','術式防御','防護効果','速度','技量','強靭','状態耐性','重撃耐性','死霊HP連結','死霊攻撃連結','死霊防御連結'];
const amount=(key:string,n:number)=>key.endsWith('Bps')?(n/100).toLocaleString('ja-JP',{maximumFractionDigits:2})+'%':String(n);
const equipmentRarity: Record<NecromanceEquipmentItem['rarity'],string> = {
  COMMON:'通常', MAGIC:'魔力', RARE:'希少', EPIC:'逸品', FLOOR_UNIQUE:'固有',
};
const comparisonPriority: Record<NecromanceEquipmentSlot, NecromanceStatKey18[]> = {
  WEAPON:['patk','matk','agi'], HEAD:['pdef','mdef','ailmentResBps'],
  BODY:['maxHp','pdef','mdef'], ARM:['pdef','guardBps','poise'], ACCESSORY:['linkHpBps','linkAtkBps','linkDefBps'],
};
function statTable(current:NecromanceStats18,candidate:NecromanceStats18) {
  return `<table class="nc-prep-table"><thead><tr><th>単体能力</th><th>現在</th><th>比較先</th></tr></thead><tbody>${NECROMANCE_STAT_KEYS_18.map((key,i)=>
    `<tr><th scope="row">${statNames[i]}</th><td>${amount(key,current[key])}</td><td>${amount(key,candidate[key])}${candidate[key]!==current[key]?' ('+(candidate[key]>current[key]?'+':'')+amount(key,candidate[key]-current[key])+')':''}</td></tr>`).join('')}</tbody></table>`;
}

function equipmentComparison(current: NecromanceEquipmentItem, candidate: NecromanceEquipmentItem, count: number, button: Button) {
  if (current.id === candidate.id) {
    return `<section class="nc-gear-comparison" aria-label="装着中の武具"><strong>${esc(current.name)} +${current.plusLevel}</strong>
      <p>${count === 1 ? 'この部位には、ほかの武具がありません。' : '装着中。別の武具を選ぶと比較できます。'}</p></section>`;
  }
  const priority = [...new Set([...comparisonPriority[current.slot], ...NECROMANCE_STAT_KEYS_18])];
  const changed = priority.filter(key => current.stats[key] !== candidate.stats[key]);
  const increase = changed.find(key => candidate.stats[key] > current.stats[key]);
  const decrease = changed.find(key => candidate.stats[key] < current.stats[key]);
  const shown = [...new Set([increase, decrease, ...changed])].filter((key): key is NecromanceStatKey18 => Boolean(key)).slice(0,3);
  const card = (item: NecromanceEquipmentItem, label: string) =>
    `<div><small>${label} · ${equipmentRarity[item.rarity]}</small><strong>${esc(item.name)} +${item.plusLevel}</strong></div>`;
  return `<section class="nc-gear-comparison" aria-label="装着中と候補の比較">
    <div class="nc-gear-pair">${card(current,'装着中')}${card(candidate,'候補')}</div>
    ${shown.length ? `<table class="nc-gear-deltas" aria-label="武具の主な能力差">
      <thead><tr><th scope="col">武具の能力</th><th scope="col">装着中</th><th scope="col">候補</th><th scope="col">差</th></tr></thead>
      <tbody>${shown.map(key => {
        const delta = candidate.stats[key] - current.stats[key];
        return `<tr data-gear-stat="${key}"><th scope="row">${statNames[NECROMANCE_STAT_KEYS_18.indexOf(key)]}</th>
          <td>${amount(key,current.stats[key])}</td><td>${amount(key,candidate.stats[key])}</td>
          <td data-gear-delta="${delta}">${delta > 0 ? '+' : ''}${amount(key,delta)}</td></tr>`;
      }).join('')}</tbody></table>` : '<p>武具の能力値は同じです。</p>'}
    ${button('equip-item','この武具を装着する',{kind:'EQUIP_ITEM',itemId:candidate.id})}
  </section>`;
}

export function equipmentPreparation(save:NecromanceSave,values:Values,button:Button) {
  if(!hasNecromanceEquipmentSystem(save.rules.rulesetVersion)||!save.inventory.equipment){
    const target={kind:'UPGRADE_EXECUTION',rulesetVersion:NECROMANCE_EQUIPMENT_VERSION} as const;
    const supported=save.rules.rulesetVersion===NECROMANCE_SUPPLY_CONTACT_VERSION||canUpgradeNecromanceCampaign(save.rules.rulesetVersion,NECROMANCE_EQUIPMENT_VERSION);
    const reason=save.expedition.siteId!=='B0'||save.campaign?.active?'縁辺の拠点へ帰還してから切り替えられます。':!supported?'この保存からの切替は未対応です。':undefined;
    return `<section class="nc-forge" aria-label="武具と鍛冶の案内"><h2>武具と鍛冶</h2>
      <p>序盤の調査を終えて拠点へ帰還すると、武具を扱う方式へ切り替えられます。</p>
      <p>5部位と18能力で武具を比較・装着・強化・分解できます。初期武具5点と死霊の連結配分を追加し、以後の戦闘で武具を獲得できます。</p>
      <p>切替前の保存を保管し、所持個体・育成・調査の進捗を引き継ぎます。切替時は生存している本人と死霊のHP/SPを新方式の上限へ整えます。離散は解消しません。</p>
      ${button('enable-equipment','保存を保管して武具・鍛冶を使う',target,reason)}</section>`;
  }
  const eq=save.inventory.equipment,slot=selectedValue(NECROMANCE_EQUIPMENT_SLOTS.map(s=>[s,slotNames[s]]),values.equipmentSlot) as NecromanceEquipmentSlot;
  const current=eq.items.find(i=>i.id===eq.equipped[slot])!;
  const selected=eq.items.find(i=>i.id===values.forgeItem&&i.slot===slot)??current;
  const items=eq.items.filter(item=>item.slot===slot);
  let cost:ReturnType<typeof Equipment.upgradeCost>|undefined,next:NecromanceEquipmentItem|undefined;
  try{cost=Equipment.upgradeCost(selected);next=Equipment.buildItem({...selected,plusLevel:cost.nextPlusLevel});}catch(error){if(diagnostic(error)!=='EQUIPMENT_MAX_PLUS')throw error;}
  const gain=Equipment.dismantleValue(selected),hero=actorStats18(save,save.identity.protagonistId);
  const detail=`<details data-forge-disclosure="forgeStats"${values.forgeStats === 'open' ? ' open' : ''}><summary>武具の18能力を比べる</summary>
    ${statTable(current.stats,selected.stats)}</details>
    <details data-forge-disclosure="forgeWorkbench"${values.forgeWorkbench === 'open' ? ' open' : ''}><summary>鍛冶で強化・分解する</summary>
    <p data-forge-wallet>所持 ${save.inventory.wallet.col} Col / 研究残滓 ${save.inventory.wallet.researchRemnants}</p>
    <h3>${esc(selected.name)} +${selected.plusLevel}</h3>
    <h3>強化</h3>${cost&&next?'<p data-forge-upgrade-cost>強化 +'+cost.nextPlusLevel+' / '+cost.col+' Col・研究残滓 '+cost.remnants+'</p><details><summary>強化後の単体能力を確認</summary>'+statTable(selected.stats,next.stats)+'</details>':'<p>強化上限に到達しています。</p>'}
    ${button('upgrade-item',cost?'強化 +'+cost.nextPlusLevel+' を確定する':'強化上限',{kind:'UPGRADE_ITEM',itemId:selected.id})}
    <h3>分解</h3><p>この武具を失い、${gain.col} Col・研究残滓 ${gain.remnants}を得ます。装着中の武具は分解できません。</p>
    ${button('dismantle-item','選んだ武具の分解を確定する',{kind:'DISMANTLE_ITEM',itemId:selected.id})}
    <details><summary>主人公の現在の18能力</summary>${statTable(hero,hero)}<p>勇者成長は本人へ、死霊の種と個体育成への連結は一度だけ作用します。</p></details></details>`;
  return SoulForgeComponent.render({selectedSlot:slot,selectedId:selected.id,
    slots:NECROMANCE_EQUIPMENT_SLOTS.map(id=>({id,label:slotNames[id],name:eq.items.find(i=>i.id===eq.equipped[id])!.name})),
    items:items.map(i=>({id:i.id,name:i.name,plus:i.plusLevel,equipped:i.id===eq.equipped[slot]})),
    comparisonHtml:equipmentComparison(current,selected,items.length,button),workbenchHtml:detail});
}

export function rosterPreparation(save:NecromanceSave,values:Values,button:Button) {
  const limits=NecromanceRules.snapshot().tuning.party;
  const categories=[['all','全ての個体'],['deployed','出撃中'],['reserve','待機中']] as const;
  const category=selectedValue(categories,values.rosterCategory),deployed=save.ownership.deployedIds;
  const ids=save.ownership.ownedIds.filter(id=>category==='all'||(category==='deployed')===deployed.includes(id));
  const pages=Math.max(1,Math.ceil(ids.length/3)),page=Math.max(0,Math.min(pages-1,Number(values.rosterPage)||0)),visible=ids.slice(page*3,page*3+3);
  const id=visible.includes(values['roster-'+category])?values['roster-'+category]:visible[0];
  const unit=id?save.actors.undeadById[id]:undefined;
  let detail='<p>個体を選ぶと、方針・成長・配備条件を確認できます。</p>';
  if(unit){
    const field='policy-'+id,policy=selectedValue(Object.entries(policyNames),values[field]??unit.policy) as NecromancePolicy;
    const compareIds=save.ownership.ownedIds.filter(other=>other!==id),other=selectedValue([['','比較なし'],...compareIds.map(i=>[i,save.actors.undeadById[i].name] as const)],values['compare-'+id]);
    const base=hasNecromanceEquipmentSystem(save.rules.rulesetVersion)?Equipment.undeadStats18(unit.origin.speciesId,unit.growth.level,save.progression.necromancy.level,actorStats18(save,save.identity.protagonistId)):
      NecromanceRules.undeadStats(unit.origin.speciesId,unit.growth.level,save.progression.necromancy.level);
    const stats=actorStats(save,id),resource=save.inventory.resourcesByOwner[id];
    const statsRows=(actorId:string)=>{const st=actorStats(save,actorId),r=save.inventory.resourcesByOwner[actorId];return `<tr><th>${esc(save.actors.undeadById[actorId].name)}</th><td>${r.hp}/${st.maxHp}</td><td>${st.atk}</td><td>${st.def}</td><td>${st.agi}</td></tr>`;};
    detail=`<section class="nc-roster-detail" aria-label="選択した個体"><h3>${esc(unit.name)} <small>#${esc(id.slice(-6))}</small></h3>
      <p>Lv.${unit.growth.level} / HP ${resource.hp}/${stats.maxHp} / SP ${resource.sp}/${stats.maxSp}${unit.dispersedExpeditionId!==null?' / 離散中':''}</p>
      <p>固有技：${esc(abilityName(NecromanceRules.species(unit.origin.speciesId).abilityId))}。方針に合う有効な行動がなければ、通常攻撃などへ切り替わります。</p>
      ${selectField(field,'個体の方針',Object.entries(policyNames),policy)}
      ${button('policy','選んだ方針を確定する',{kind:'PREPARE_TACTICS',loadout:save.progression.training!.loadout,policies:{[id]:policy}},policy===unit.policy?'現在の方針です。別の方針を選ぶと確定できます。':undefined)}
      ${unit.dispersedExpeditionId!==null?button('reconstruct','同じ核から再構成する',{kind:'RECONSTRUCT',individualId:id}):''}
      <p>再構成は安全点で行い、離散した同じ遠征へは再投入しません。</p>
      <details><summary>種・個体育成・連結の内訳</summary><p>個体 Lv.${unit.growth.level} / 経験値 ${unit.growth.xp}。術者の死霊術 Lv.${save.progression.necromancy.level}。</p>
        <p>種と個体育成の基礎：HP ${base.base.maxHp} / 攻撃 ${base.base.atk} / 防御 ${base.base.def}。</p>
        <p>連結後の実効：HP ${base.effective.maxHp} / 攻撃 ${base.effective.atk} / 防御 ${base.effective.def}。連結は基礎へ一度だけ作用します。</p>
      ${button('catch-up','追いつき育成を確認・確定する',{kind:'CATCH_UP',individualId:id},unit.growth.level>=NecromanceExecutionRules.catchUpLevel(save.progression.highestSafeDepth)?'追いつき水準に到達済みです。':undefined)}</details>
      ${selectField('compare-'+id,'比較対象',[['','比較なし'],...compareIds.map(i=>[i,save.actors.undeadById[i].name] as const)],other)}
      ${other?'<table class="nc-prep-table"><thead><tr><th>個体</th><th>HP</th><th>攻撃</th><th>防御</th><th>速度</th></tr></thead><tbody>'+statsRows(id)+statsRows(other)+'</tbody></table>':''}</section>`;
  }
  return RosterBinderComponent.render({count:save.ownership.ownedIds.length,max:limits.owned,deployed:deployed.length,limit:limits.deployed,page,pages,
    slots:Array.from({length:limits.deployed},(_,i)=>{const u=save.actors.undeadById[deployed[i]];return u?{id:u.individualId,name:u.name,dispersed:u.dispersedExpeditionId!==null}:{};}),
    filtersHtml:selectField('rosterCategory','一覧のカテゴリ',categories,category),
    cards:visible.map(id=>{const u=save.actors.undeadById[id],s=actorStats(save,id),r=save.inventory.resourcesByOwner[id],chosen=deployed.includes(id);
      const op:Operation={kind:'PREPARE',core:save.progression.core,deployedIds:chosen?deployed.filter(i=>i!==id):[...deployed,id]};
      return {id,name:u.name,species:NecromanceRules.species(u.origin.speciesId).skeletonDefinition.nameJa,speciesId:u.origin.speciesId,level:u.growth.level,
        hp:r.hp,maxHp:s.maxHp,sp:r.sp,maxSp:s.maxSp,policy:policyNames[u.policy],selected:id===unit?.individualId,dispersed:u.dispersedExpeditionId!==null,deployed:chosen,reason:unavailable(save,op)};}),detailHtml:detail});
}
