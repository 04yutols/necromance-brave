import { necromanceDeploymentLimit, necromanceEquipmentUpgrade, isNecromanceShopSlotUnlocked, necromanceShopPreview } from '@necromance/core-runtime';
import { hasNecromanceEquipmentStage2, NECROMANCE_EQUIPMENT_STAGE2_VERSION, hasNecromanceEquipmentStage1, NECROMANCE_EQUIPMENT_STAGE1_VERSION, hasNecromanceRegionG, NECROMANCE_EQUIPMENT_REGION_G_VERSION, hasNecromanceRegionEf, NECROMANCE_EQUIPMENT_REGION_EF_VERSION, hasNecromanceGuardianGate, NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION, hasNecromanceOpeningBalance, NECROMANCE_EQUIPMENT_BALANCED_VERSION, hasNecromanceOpeningGrowth, NECROMANCE_EQUIPMENT_GROWTH_VERSION, NECROMANCE_EQUIPMENT_ARCHETYPES, necromanceEquipmentTuning } from '@necromance/cardinal-engine';
import {CardinalProgressionRules,NECROMANCE_EQUIPMENT_CYCLE_VERSION,NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION,NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION,NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION,hasNecromanceMonsterVarietyVersion,hasNecromanceBellTowerVersion,hasNecromanceGuardhouseVersion,isNecromanceSupplyContactVersion,NECROMANCE_EQUIPMENT_SLOTS,NECROMANCE_STAT_KEYS_18,
  NecromanceEquipmentRules as Equipment,NecromanceRules,NecromanceExecutionRules,canUpgradeNecromanceCampaign,hasNecromanceEquipmentSystem} from '@necromance/cardinal-engine';
import type {NecromanceEquipmentSlot,NecromanceEquipmentArchetype,NecromanceEquipmentGrowthType,NecromanceEquipmentItem,NecromanceStatKey18,NecromanceStats18,NecromancePolicy,NecromanceLinkAllocation} from '@necromance/cardinal-engine';
import {actorStats,actorStats18} from '@necromance/core-runtime';
import type {NecromanceSave,Operation} from '@necromance/core-runtime';
import {uiEscape as esc} from '../UIPrimitives.js';
import {unavailable,diagnostic,individualNumber} from './OpeningChoices.js';
import {selectField,selectedValue,policyNames,abilityName} from './TacticalBattle.js';
import {SoulForgeComponent} from './components/SoulForgeComponent.js';
import {RosterBinderComponent,rosterStateLabel} from './components/RosterBinderComponent.js';

type Button=(id:string,label:string,operation:Operation,reason?:string)=>string;
type Values=Record<string,string>;
export type ForgeOperation = Extract<Operation, { kind: 'UPGRADE_ITEM' | 'DISMANTLE_ITEM' }>;
const slotNames:Record<NecromanceEquipmentSlot,string>={WEAPON:'主武器',HEAD:'頭防具',BODY:'胴防具',ARM:'腕防具',ACCESSORY:'装飾品'};
const statNames=['HP上限','SP上限','SP再生','物理攻撃','術式攻撃','会心率','会心倍率','物理防御','術式防御','防護効果','速度','技量','強靭','状態耐性','重撃耐性','死霊HP連結','死霊攻撃連結','死霊防御連結'];
const amount=(key:string,n:number)=>key.endsWith('Bps')?(n/100).toLocaleString('ja-JP',{maximumFractionDigits:2})+'%':String(n);
const equipmentRarity: Record<NecromanceEquipmentItem['rarity'],string> = {
  COMMON:'通常', MAGIC:'魔力', RARE:'希少', EPIC:'逸品', FLOOR_UNIQUE:'固有',
};
const growthTypeNames: Record<NecromanceEquipmentGrowthType, string> = {
  EARLY: '早熟',
  BALANCED: 'バランス',
  LATE: '晩成',
};
const shopUnlockBossLabels: Record<string, string> = {
  NBO_ENCOUNTER_GUARDIAN: '崩落街道の守護者',
  NBO_ENCOUNTER_SLUICE_BOSS: '旧水門のボス',
  NBO_ENCOUNTER_GUARDHOUSE_BOSS: '旧市街詰所のボス',
};
const comparisonPriority: Record<NecromanceEquipmentSlot, NecromanceStatKey18[]> = {
  WEAPON:['patk','matk','agi'], HEAD:['pdef','mdef','ailmentResBps'],
  BODY:['maxHp','pdef','mdef'], ARM:['pdef','guardBps','poise'], ACCESSORY:['linkHpBps','linkAtkBps','linkDefBps'],
};
function statTable(current:NecromanceStats18,candidate:NecromanceStats18,labels=['現在','比較先']) {
  return `<table class="nc-prep-table"><thead><tr><th>単体能力</th><th>${esc(labels[0])}</th><th>${esc(labels[1])}</th></tr></thead><tbody>${NECROMANCE_STAT_KEYS_18.map((key,i)=>
    `<tr><th scope="row">${statNames[i]}</th><td>${amount(key,current[key])}</td><td>${amount(key,candidate[key])}${candidate[key]!==current[key]?' ('+(candidate[key]>current[key]?'+':'')+amount(key,candidate[key]-current[key])+')':''}</td></tr>`).join('')}</tbody></table>`;
}

function equipmentDeltas(current: NecromanceEquipmentItem, candidate: NecromanceEquipmentItem, labels: [string, string]) {
  const priority = [...new Set([...comparisonPriority[current.slot], ...NECROMANCE_STAT_KEYS_18])];
  const changed = priority.filter(key => current.stats[key] !== candidate.stats[key]);
  const increase = changed.find(key => candidate.stats[key] > current.stats[key]);
  const decrease = changed.find(key => candidate.stats[key] < current.stats[key]);
  const shown = [...new Set([increase, decrease, ...changed])].filter((key): key is NecromanceStatKey18 => Boolean(key)).slice(0,3);
  return shown.length ? `<table class="nc-gear-deltas" aria-label="武具の主な能力差">
      <thead><tr><th scope="col">武具の能力</th><th scope="col">${labels[0]}</th><th scope="col">${labels[1]}</th><th scope="col">差</th></tr></thead>
      <tbody>${shown.map(key => {
        const delta = candidate.stats[key] - current.stats[key];
        return `<tr data-gear-stat="${key}"><th scope="row">${statNames[NECROMANCE_STAT_KEYS_18.indexOf(key)]}</th>
          <td>${amount(key,current.stats[key])}</td><td>${amount(key,candidate.stats[key])}</td>
          <td data-gear-delta="${delta}">${delta > 0 ? '+' : ''}${amount(key,delta)}</td></tr>`;
      }).join('')}</tbody></table>` : '<p>武具の能力値は同じです。</p>';
}

function equipmentComparison(current: NecromanceEquipmentItem, candidate: NecromanceEquipmentItem, count: number, button: Button) {
  if (current.id === candidate.id) {
    return `<section class="nc-gear-comparison" aria-label="装着中の武具"><strong>${esc(current.name)} +${current.plusLevel}</strong>
      <p>${count === 1 ? 'この部位には、ほかの武具がありません。' : '装着中。別の武具を選ぶと比較できます。'}</p></section>`;
  }
  const card = (item: NecromanceEquipmentItem, label: string) =>
    `<div><small>${label} · ${equipmentRarity[item.rarity]}</small><strong>${esc(item.name)} +${item.plusLevel}</strong></div>`;
  return `<section class="nc-gear-comparison" aria-label="装着中と候補の比較">
    <div class="nc-gear-pair">${card(current,'装着中')}${card(candidate,'候補')}</div>
    ${equipmentDeltas(current,candidate,['装着中','候補'])}
    ${button('equip-item','この武具を装着する',{kind:'EQUIP_ITEM',itemId:candidate.id})}
  </section>`;
}

const forgeResource = (col: number, remnants: number) => `${col} Col / 研究残滓 ${remnants}`;
const forgeWallet = ({ col, researchRemnants }: NecromanceSave['inventory']['wallet']) => forgeResource(col, researchRemnants);
const isShopRebuild = (item: NecromanceEquipmentItem, next?: NecromanceEquipmentItem) =>
  item.equipmentClass === 'WORN' && next?.equipmentClass === 'SHOP';
const forgeTarget = (item: NecromanceEquipmentItem, next?: NecromanceEquipmentItem) =>
  `<p class="nc-forge-target"><strong>${esc(item.name)}</strong> +${item.plusLevel}${next ? ` → ${isShopRebuild(item, next) ? esc(next.name) + ' ' : ''}+${next.plusLevel}` : ''}
    <small>${slotNames[item.slot]} · ${equipmentRarity[item.rarity]}</small></p>`;

export function forgeConfirmation(save: NecromanceSave, operation: ForgeOperation) {
  const item = save.inventory.equipment?.items.find(candidate => candidate.id === operation.itemId);
  if (!item) return undefined;
  const reason = unavailable(save, operation);
  const wallet = forgeWallet(save.inventory.wallet);
  const upgrade = operation.kind === 'UPGRADE_ITEM';
  let contentHtml: string;
  let rebuild = false;
  if (upgrade) {
    let upgrade: ReturnType<typeof necromanceEquipmentUpgrade> | undefined;
    try { upgrade = necromanceEquipmentUpgrade(save, item); }
    catch (error) { if (diagnostic(error) !== 'EQUIPMENT_MAX_PLUS') throw error; }
    const cost = upgrade?.cost, next = upgrade?.upgraded;
    rebuild = isShopRebuild(item, next);
    contentHtml = forgeTarget(item, next) + (cost && next ? `
      <dl><div><dt>必要な費用</dt><dd data-forge-cost>${forgeResource(cost.col, cost.remnants)}</dd></div>
        <div><dt>現在の所持</dt><dd data-forge-balance>${wallet}</dd></div></dl>
      ${equipmentDeltas(item, next, ['現在', '強化後'])}
      <details><summary>武具の18能力を比べる</summary>${statTable(item.stats, next.stats)}</details>` : '');
  } else {
    const gain = Equipment.dismantleValue(item);
    contentHtml = forgeTarget(item) + `<p>分解すると、この武具は所持品からなくなります。</p>
      <dl><div><dt>受け取る資源</dt><dd data-forge-gain>${forgeResource(gain.col, gain.remnants)}</dd></div>
        <div><dt>現在の所持</dt><dd data-forge-balance>${wallet}</dd></div></dl>`;
  }
  return {
    title: rebuild ? '店売りの武具へ作り直す' : upgrade ? '武具を強化' : '武具を分解',
    contentHtml: `<div class="nc-forge-sheet">${contentHtml}</div>`,
    footerHtml: `<div class="nc-forge-confirm">${reason ? `<p id="nc-forge-blocked">${esc(reason)}</p>` : ''}
      <button type="button" data-forge-commit="${operation.kind}" ${reason ? 'disabled aria-describedby="nc-forge-blocked"' : ''}>
        ${rebuild ? '作り直す' : upgrade ? '強化する' : '分解する'}</button>
      <p role="status" data-sheet-busy hidden>保存しています…</p></div>`,
  };
}

export function forgeResult(before: NecromanceSave, after: NecromanceSave, operation: ForgeOperation) {
  const eq = after.inventory.equipment!;
  const item = before.inventory.equipment!.items.find(candidate => candidate.id === operation.itemId)!;
  const updated = eq.items.find(candidate => candidate.id === item.id);
  const previous = before.inventory.wallet, now = after.inventory.wallet;
  const change = forgeResource(Math.abs(now.col - previous.col), Math.abs(now.researchRemnants - previous.researchRemnants));
  return {
    title: isShopRebuild(item, updated) ? '店売りの武具へ作り直しました' : updated ? '強化しました' : '分解しました',
    contentHtml: `<div class="nc-forge-sheet" data-forge-result>
      ${forgeTarget(item, updated)}
      ${updated ? equipmentDeltas(item, updated, ['強化前', '強化後']) :
        `<p>この武具を所持品から取り除きました。${slotNames[item.slot]}の所持数は ${eq.items.filter(candidate => candidate.slot === item.slot).length} 点です。</p>`}
      <dl><div><dt>${updated ? '支払った費用' : '受け取った資源'}</dt><dd>${change}</dd></div>
        <div><dt>現在の所持</dt><dd data-forge-balance>${forgeWallet(now)}</dd></div></dl>
      </div>`,
  };
}

function resolveEquipmentUpgradeVersion(rulesetVersion: string) {
  return hasNecromanceEquipmentStage2(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_STAGE2_VERSION
    : hasNecromanceEquipmentStage1(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_STAGE1_VERSION
    : hasNecromanceRegionG(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_REGION_G_VERSION
    : hasNecromanceRegionEf(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_REGION_EF_VERSION
    : hasNecromanceGuardianGate(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_GUARDIAN_GATE_VERSION
    : hasNecromanceOpeningBalance(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_BALANCED_VERSION
    : hasNecromanceOpeningGrowth(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_GROWTH_VERSION
    : hasNecromanceMonsterVarietyVersion(rulesetVersion)
    ? NECROMANCE_EQUIPMENT_MONSTER_VARIETY_VERSION
    : hasNecromanceBellTowerVersion(rulesetVersion)
      ? NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION
      : hasNecromanceGuardhouseVersion(rulesetVersion)
        ? NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION
        : NECROMANCE_EQUIPMENT_CYCLE_VERSION;
}

function renderEquipmentUnlockGuidance(save: NecromanceSave, button: Button, heading: string, actionLabel: string) {
  const equipmentVersion = resolveEquipmentUpgradeVersion(save.rules.rulesetVersion);
  const target = { kind: 'UPGRADE_EXECUTION', rulesetVersion: equipmentVersion } as const;
  const supported = isNecromanceSupplyContactVersion(save.rules.rulesetVersion) || canUpgradeNecromanceCampaign(save.rules.rulesetVersion, equipmentVersion);
  const atBase = save.expedition.siteId === 'B0' && !save.campaign?.active;
  const firstReturn = Boolean(save.story?.results.NBO_RETURN);
  const weapon = actorStats(save, save.identity.protagonistId);
  const available = atBase && firstReturn && supported;
  const status = !firstReturn ? '王都の調査を終えて拠点に帰ると、装備の変更と鍛冶が使えるようになります。' :
    !atBase ? '縁辺の拠点へ帰還すると、装備の変更と鍛冶を始められます。' :
    !supported ? 'この保存では、先に拠点で冒険の最新版に切り替えてください。' :
    save.inventory.equipment ? '手持ちの武具を使って、装備の変更と鍛冶を始められます。' : '装備を使えるようにして、最初の武具5点を受け取れます。';
  return `<section class="nc-forge" aria-label="武具と鍛冶の案内">
      <h2>${esc(heading)}</h2>
      <p>現在の武器は深度 ${save.inventory.weapon.depth}。主人公の攻撃 ${weapon.atk}。</p>
      <p>${status}</p>
      ${available ? `<details><summary>引き継ぐ内容を確認</summary>
        <p>切替前の保存を保管し、所持個体・育成・調査の進捗を引き継ぎます。離散していない本人と死霊のHP/SPを上限へ整えます。</p>
        </details>${button('enable-equipment', actionLabel, target)}` : ''}
      </section>`;
}

export function equipmentPreparation(save:NecromanceSave,values:Values,button:Button,workshop:boolean) {
  if(!hasNecromanceEquipmentSystem(save.rules.rulesetVersion)||!save.inventory.equipment){
    return renderEquipmentUnlockGuidance(save, button, workshop ? '鍛冶の解放' : '装備の解放', '装備・鍛冶を始める');
  }
  const eq=save.inventory.equipment,slot=selectedValue(NECROMANCE_EQUIPMENT_SLOTS.map(s=>[s,slotNames[s]]),values.equipmentSlot) as NecromanceEquipmentSlot;
  const current=eq.items.find(i=>i.id===eq.equipped[slot])!;
  const selected=eq.items.find(i=>i.id===values.forgeItem&&i.slot===slot)??current;
  const awaitingSelection = values.forgeItem === '';
  const items=eq.items.filter(item=>item.slot===slot);
  const hero=actorStats18(save,save.identity.protagonistId);
  const stats=`<details data-forge-disclosure="forgeStats"${values.forgeStats === 'open' ? ' open' : ''}><summary>武具の18能力を比べる</summary>
    ${statTable(current.stats,selected.stats)}</details>`;
  const detail=workshop ? `<section data-forge-workbench aria-label="武具の強化・分解">
    <p data-forge-wallet>所持 ${forgeWallet(save.inventory.wallet)}</p>
    ${awaitingSelection ? '<p>鍛冶に出す武具を選んでください。</p>' : `
      ${forgeTarget(selected)}
      <div class="nc-forge-actions">
        <button type="button" data-forge-action="UPGRADE_ITEM" data-forge-item="${esc(selected.id)}">強化を確認</button>
        <button type="button" data-forge-action="DISMANTLE_ITEM" data-forge-item="${esc(selected.id)}">分解を確認</button>
      </div>`}
    ${stats}</section>` : `${stats}
    ${awaitingSelection ? '' : '<button type="button" data-tab="prep" data-prep-category="forge">この武具を鍛冶へ</button>'}
    <details><summary>主人公の現在の18能力</summary>${statTable(hero,hero)}</details>`;
  return SoulForgeComponent.render({selectedSlot:slot,selectedId:awaitingSelection ? '' : selected.id,
    slots:NECROMANCE_EQUIPMENT_SLOTS.map(id=>({id,label:slotNames[id],name:eq.items.find(i=>i.id===eq.equipped[id])!.name})),
    items:items.map(i=>({id:i.id,name:i.name,plus:i.plusLevel,equipped:i.id===eq.equipped[slot]})),
    comparisonHtml:workshop ? '' : equipmentComparison(current,selected,items.length,button),workbenchHtml:detail});
}

export function shopPreparation(save: NecromanceSave, values: Values, button: Button) {
  if (!hasNecromanceEquipmentStage2(save.rules.rulesetVersion)) {
    return `<section class="nc-forge" aria-label="武具店"><h2>店</h2><p>この保存の実行版では店を利用できません。</p></section>`;
  }
  const atBase = save.expedition.siteId === 'B0' && !save.campaign?.active;
  if (!atBase) {
    return `<section class="nc-forge nc-shop" aria-label="武具店"><h2>店</h2><p>縁辺の拠点へ帰還すると、店で通常品を購入できます。</p></section>`;
  }
  if (!hasNecromanceEquipmentSystem(save.rules.rulesetVersion) || !save.inventory.equipment) {
    return renderEquipmentUnlockGuidance(save, button, '店の解放', '装備・鍛冶・店を始める');
  }
  const eq = save.inventory.equipment;
  const slot = selectedValue(NECROMANCE_EQUIPMENT_SLOTS.map(s => [s, slotNames[s]]), values.shopSlot) as NecromanceEquipmentSlot;
  const archetypeOptions = NECROMANCE_EQUIPMENT_ARCHETYPES.map(a => [
    a,
    `${Equipment.archetypeLabel(a)}（${growthTypeNames[Equipment.growthTypeFor(a, 'COMMON')]}）`,
  ] as const);
  const archetype = selectedValue(archetypeOptions, values.shopArchetype) as NecromanceEquipmentArchetype;
  const preview = necromanceShopPreview(save, slot, archetype);
  const current = eq.items.find(i => i.id === eq.equipped[slot])!;
  const unlockBoss = shopUnlockBossLabels[preview.requiredEncounterId] ?? preview.requiredEncounterId;
  const slotsHtml = NECROMANCE_EQUIPMENT_SLOTS.map(s => {
    const unlocked = isNecromanceShopSlotUnlocked(save, s);
    return `<button type="button" data-shop-slot="${s}" aria-pressed="${s === slot}" data-shop-locked="${!unlocked}">${esc(slotNames[s])}${unlocked ? '' : '<small>未解放</small>'}</button>`;
  }).join('');
  const growthLabel = growthTypeNames[Equipment.growthTypeFor(archetype, 'COMMON')];
  const full = eq.items.length >= necromanceEquipmentTuning.maxInventoryItems;

  return `<section class="nc-forge nc-shop" aria-label="武具店">
    <p data-shop-wallet>所持 ${save.inventory.wallet.col} Col · 武具 ${eq.items.length}/${necromanceEquipmentTuning.maxInventoryItems}点 · 深度 ${preview.depth}</p>
    <div class="nc-forge-slots" role="group" aria-label="購入する部位">${slotsHtml}</div>
    <label class="nc-gear-picker">型を選ぶ <small>通常品 +0</small>
      ${selectField('shopArchetype', '購入する武具の型', archetypeOptions, archetype)}</label>
    <section class="nc-gear-comparison nc-shop-card" aria-label="購入候補の武具">
      <div class="nc-gear-pair">
        <div><small>装着中 · ${equipmentRarity[current.rarity]}</small><strong>${esc(current.name)} +${current.plusLevel}</strong></div>
        <div><small>購入品 · 通常 · ${growthLabel}</small><strong>${esc(preview.item.name)} +0</strong></div>
      </div>
      <dl class="nc-shop-price">
        <div><dt>価格</dt><dd data-shop-price>${preview.price} Col</dd></div>
        <div><dt>現在の所持</dt><dd data-shop-balance>${save.inventory.wallet.col} Col</dd></div>
      </dl>
      ${preview.unlocked ? '' : `<p class="nc-shop-locked-note" data-shop-unlock-note>未解放：${esc(unlockBoss)}を倒すと購入できます。</p>`}
      ${full ? '<p class="nc-shop-locked-note" data-shop-full-note>所持上限（25点）に達しています。鍛冶で分解して空きを作ってください。</p>' : ''}
      ${equipmentDeltas(current, preview.item, ['装着中', '購入品'])}
      ${button('buy-item', `購入する（${preview.price} Col）`, { kind: 'BUY_ITEM', slot, archetype })}
    </section>
    <details><summary>購入品の18能力を比べる</summary>${statTable(current.stats, preview.item.stats, ['装着中', '購入品'])}</details>
    <button type="button" data-tab="prep" data-prep-category="equipment">装備画面で装着する</button>
  </section>`;
}

const signed = (value: number) => value > 0 ? '+' + value : String(value);
const equipmentActive = (save: NecromanceSave) => hasNecromanceEquipmentSystem(save.rules.rulesetVersion) && Boolean(save.inventory.equipment);

export function growthPreparation(save: NecromanceSave) {
  const { hero, necromancy, highestSafeDepth } = save.progression;
  const heroId = save.identity.protagonistId;
  const baseline: NecromanceSave = { ...save, progression: { ...save.progression, hero: { level: 1, xp: 0 } } };
  const full = equipmentActive(save) ? [actorStats18(baseline,heroId),actorStats18(save,heroId)] as const : undefined;
  const primaryStats = ({ maxHp, patk, pdef, agi }: NecromanceStats18) => ({ maxHp, atk:patk, def:pdef, agi });
  const [before, current] = full ? full.map(primaryStats) : [actorStats(baseline,heroId),actorStats(save,heroId)];
  const cap = NecromanceRules.levelCap(highestSafeDepth);
  const growth = (label: string, track: typeof hero) =>
    `<div><dt>${label}</dt><dd>Lv.${track.level} · ${track.level >= cap ? '現在の成長上限' :
      `${track.xp} / ${CardinalProgressionRules.requiredXp(track.level)} XP`}</dd></div>`;
  const stats = [['maxHp','HP上限'],['atk',full ? '物理攻撃' : '攻撃'],['def',full ? '物理防御' : '防御'],['agi','速度']] as const;
  return `<section class="nc-growth" aria-label="勇者と死霊術の成長">
    <h2>${esc(save.identity.name)}の成長</h2>
    <dl class="nc-growth-tracks">${growth('勇者', hero)}${growth('死霊術', necromancy)}</dl>
    <h3>勇者の成長で伸びた能力</h3>
    <p>同じ装備と死霊術で、勇者Lv.1のときと比べています。</p>
    <table class="nc-growth-table" aria-label="勇者レベルによる能力差">
      <thead><tr><th scope="col">本人の能力</th><th scope="col">Lv.1</th><th scope="col">現在</th><th scope="col">差</th></tr></thead>
      <tbody>${stats.map(([key,label]) => `<tr data-hero-growth-stat="${key}"><th scope="row">${label}</th>
        <td data-base>${before[key]}</td><td data-current>${current[key]}</td><td data-delta="${current[key]-before[key]}">${signed(current[key]-before[key])}</td></tr>`).join('')}</tbody>
    </table>
    ${full ? `<details><summary>本人の18能力を比べる</summary>${statTable(...full,['勇者Lv.1','現在'])}</details>` : ''}
    <div class="nc-growth-links">
      <button type="button" data-tab="prep" data-prep-category="training">技と訓練</button>
      ${equipmentActive(save) ? '<button type="button" data-tab="prep" data-prep-category="link">死霊の連結を確認</button>' :
        '<p>武具・鍛冶が使えるようになると、死霊術の連結を配分できます。</p>'}
    </div>
  </section>`;
}

export function linkPreparation(save: NecromanceSave, values: Values, button: Button) {
  const level = save.progression.necromancy.level;
  const total = Equipment.availableLinkPoints(level);
  const current = save.progression.linkAllocation ?? Equipment.defaultLinkAllocation(level);
  const minor = Math.floor(total * .2);
  const guardianHp = Math.floor(total * .4);
  const presets: Record<string, { label: string; points: NecromanceLinkAllocation }> = {
    current: { label:'現在の配分', points:current },
    balanced: { label:'均等', points:Equipment.defaultLinkAllocation(level) },
    assault: { label:'攻撃重視', points:{hpPoints:minor,atkPoints:total-2*minor,defPoints:minor} },
    guardian: { label:'防御重視', points:{hpPoints:guardianHp,atkPoints:minor,defPoints:total-guardianHp-minor} },
    vitality: { label:'HP重視', points:{hpPoints:total-2*minor,atkPoints:minor,defPoints:minor} },
  };
  const options = Object.entries(presets).map(([key, { label }]) => [key,label] as const);
  const selected = selectedValue(options, values.linkPreset);
  const candidate = presets[selected].points;
  const changed = candidate.hpPoints !== current.hpPoints || candidate.atkPoints !== current.atkPoints || candidate.defPoints !== current.defPoints;
  const heroId = save.identity.protagonistId;
  const nowHero = actorStats18(save, heroId);
  const nextHero = changed ? actorStats18({ ...save, progression:{...save.progression,linkAllocation:candidate} }, heroId) : nowHero;
  const state = (id: string) => save.actors.undeadById[id].dispersedExpeditionId !== null ? '離散中' :
    save.ownership.deployedIds.includes(id) ? '出撃中' : '待機中';
  const members = save.ownership.ownedIds.map(id =>
    [id, `${save.actors.undeadById[id].name} ${individualNumber(save,id)} · ${state(id)}`] as const);
  const id = selectedValue(members, values.linkIndividual ?? save.ownership.deployedIds[0]);
  const unit = save.actors.undeadById[id];
  const stats = [['maxHp','HP上限','linkHpBps','hpPoints'],['atk','攻撃','linkAtkBps','atkPoints'],['def','防御','linkDefBps','defPoints']] as const;
  const percent = (key: NecromanceStatKey18, value: number) => (value > 0 ? '+' : '') + amount(key, value);
  let individual = '<p>死霊を獲得すると、個体ごとの変化をここで確認できます。</p>';
  if (unit) {
    const args = [unit.origin.speciesId, unit.growth.level, level] as const;
    const now = Equipment.undeadStats18(...args, nowHero);
    const next = changed ? Equipment.undeadStats18(...args, nextHero) : now;
    individual = `<p>${state(id)} · Lv.${unit.growth.level} · ${unit.growth.xp} XP</p>
      <table class="nc-growth-table" aria-label="死霊の連結による能力差">
        <thead><tr><th scope="col">能力</th><th scope="col">基礎</th><th scope="col">現在</th><th scope="col">配分後</th><th scope="col">差</th></tr></thead>
        <tbody>${stats.map(([key,label]) => `<tr data-link-stat="${key}"><th scope="row">${label}</th><td data-base>${now.base[key]}</td>
          <td><span data-current>${now.effective[key]}</span><small data-current-bonus>(${signed(now.effective[key]-now.base[key])})</small></td>
          <td><span data-candidate>${next.effective[key]}</span><small data-candidate-bonus>(${signed(next.effective[key]-next.base[key])})</small></td>
          <td data-delta="${next.effective[key]-now.effective[key]}">${signed(next.effective[key]-now.effective[key])}</td></tr>`).join('')}</tbody>
      </table><p class="nc-growth-caption">括弧内は基礎からの上昇</p>`;
  }
  return `<section class="nc-growth nc-link-growth" aria-label="死霊術の連結配分">
    <div class="nc-link-head"><h2>死霊術の連結配分</h2><p>Lv.${level} · 配分枠 ${total}点</p></div>
    <div class="nc-link-tools">
      <label class="nc-growth-choice">配分方針${selectField('linkPreset','配分方針',options,selected)}</label>
      ${unit ? `<label class="nc-growth-choice">確認する死霊${selectField('linkIndividual','確認する死霊',members,id)}</label>` : ''}
    </div>
    ${individual}
    ${button('allocate-link','配分を確定する',{kind:'ALLOCATE_LINK_POINTS',...candidate},
      !total ? '死霊術が成長すると配分できます。' : !changed ? '現在と同じ配分です。' : undefined)}
    <details><summary>配分の点数と連結率</summary>
      <table class="nc-growth-table" aria-label="点数と連結率">
        <thead><tr><th scope="col">能力</th><th scope="col">現在</th><th scope="col">配分後</th></tr></thead>
        <tbody>${stats.map(([, label, key, points]) => `<tr data-link-rate="${key}"><th scope="row">${label}</th><td data-current-rate="${nowHero[key]}">${current[points]}点 · ${percent(key, nowHero[key])}</td>
          <td data-candidate-rate="${nextHero[key]}">${candidate[points]}点 · ${percent(key, nextHero[key])}</td></tr>`).join('')}</tbody>
      </table>
      <p>連結率は装備の補正を含みます。種と個体育成で決まる基礎値に一度だけかかり、配分は所持しているすべての死霊に反映されます。</p>
    </details>
  </section>`;
}

export const rosterPageSize = 3;

export function rosterFormationOperation(save: NecromanceSave, id: string): Operation | undefined {
  if (!save.ownership.ownedIds.includes(id)) return;
  const deployed = save.ownership.deployedIds;
  return { kind: 'PREPARE', core: save.progression.core,
    deployedIds: deployed.includes(id) ? deployed.filter(member => member !== id) : [...deployed, id] };
}

export function rosterPreparation(save: NecromanceSave, values: Values, button: Button) {
  const limits = { ...NecromanceRules.snapshot().tuning.party, deployed: necromanceDeploymentLimit(save) };
  const { ownedIds, deployedIds } = save.ownership;
  const unitById = save.actors.undeadById;
  const states = Object.fromEntries(ownedIds.map(id => [id, unitById[id].dispersedExpeditionId !== null ?
    'DISPERSED' : deployedIds.includes(id) ? 'DEPLOYED' : 'RESERVE'] as const));
  const number = (id: string) => individualNumber(save, id);
  const categories = [
    ['all', 'すべて', ownedIds],
    ['deployed', '出撃枠', deployedIds],
    ['reserve', '待機中', ownedIds.filter(id => states[id] === 'RESERVE')],
    ['dispersed', '離散中', ownedIds.filter(id => states[id] === 'DISPERSED')],
  ] as const;
  const [category, , ids] = categories.find(([key]) => key === values.rosterCategory) ?? categories[0];
  const options = categories.map(([key, label, members]) => [key, `${label}（${members.length}）`] as const);
  const pages = Math.max(1, Math.ceil(ids.length / rosterPageSize));
  const page = Math.max(0, Math.min(pages - 1, Number(values.rosterPage) || 0));
  const visible = ids.slice(page * rosterPageSize, (page + 1) * rosterPageSize);
  const id = visible.includes(values.rosterId) ? values.rosterId : visible[0];
  const unit = id ? unitById[id] : undefined;
  const emptyText = {
    all: '所持している死霊はまだいません。',
    deployed: '主人公のみで出撃します。',
    reserve: '出撃枠に加えられる待機中の死霊はいません。',
    dispersed: '離散中の死霊はいません。',
  }[category];
  let detail = '';
  if (unit) {
    const field = 'policy-' + id;
    const policy = selectedValue(Object.entries(policyNames), values[field] ?? unit.policy) as NecromancePolicy;
    const compareOptions = [['', '比較なし'] as const, ...ownedIds.filter(other => other !== id)
      .map(other => [other, unitById[other].name + ' ' + number(other)] as const)];
    const other = selectedValue(compareOptions, values['compare-' + id]);
    const base = hasNecromanceEquipmentSystem(save.rules.rulesetVersion) ?
      Equipment.undeadStats18(unit.origin.speciesId, unit.growth.level, save.progression.necromancy.level, actorStats18(save, save.identity.protagonistId)) :
      NecromanceRules.undeadStats(unit.origin.speciesId, unit.growth.level, save.progression.necromancy.level);
    const stats = actorStats(save, id), resource = save.inventory.resourcesByOwner[id];
    const statsRows = (actorId: string) => {
      const st = actorStats(save, actorId), r = save.inventory.resourcesByOwner[actorId];
      return `<tr><th scope="row">${esc(unitById[actorId].name)} ${number(actorId)}</th><td>${r.hp}/${st.maxHp}</td><td>${st.atk}</td><td>${st.def}</td><td>${st.agi}</td></tr>`;
    };
    detail = `<section class="nc-roster-detail" id="nc-roster-individual" aria-label="選択した個体">
      <div class="nc-roster-detail-header"><h3 tabindex="-1">${esc(unit.name)} <small>${number(id)}</small></h3>
        <button type="button" data-roster-back>一覧へ戻る</button></div>
      <p><b data-roster-detail-state="${states[id]}">${rosterStateLabel[states[id]]}</b> · Lv.${unit.growth.level} · HP ${resource.hp}/${stats.maxHp} · SP ${resource.sp}/${stats.maxSp}</p>
      ${states[id] === 'DISPERSED' ? `<section class="nc-roster-reconstruct" aria-label="離散した個体の再構成">
        <p>安全点で同じ核から体を戻します。費用はかかりません。レベル・経験値・方針を引き継ぎます。${deployedIds.includes(id) ? '出撃枠に入っています。' : '再構成すると出撃枠へ加えられます。'}</p>
        ${button('reconstruct', '同じ核から再構成する', {kind:'RECONSTRUCT',individualId:id})}</section>` : ''}
      <p>固有技　${esc(abilityName(NecromanceRules.species(unit.origin.speciesId).abilityId))}</p>
      <label class="nc-roster-field">個体の方針
        ${selectField(field, '個体の方針', Object.entries(policyNames), policy)}</label>
      <small class="nc-roster-policy">現在の方針　${esc(policyNames[unit.policy])}。方針に合う有効な行動がない場合は通常攻撃などを使います。</small>
      ${button('policy', '選んだ方針を確定する', {kind:'PREPARE_TACTICS',loadout:save.progression.training!.loadout,policies:{[id]:policy}},
        policy === unit.policy ? '別の方針を選ぶと確定できます。' : undefined)}
      <details><summary>種・個体育成・連結の内訳</summary><p>個体 Lv.${unit.growth.level} / 経験値 ${unit.growth.xp}。術者の死霊術 Lv.${save.progression.necromancy.level}。</p>
        <p>種と個体育成の基礎　HP ${base.base.maxHp} / 攻撃 ${base.base.atk} / 防御 ${base.base.def}。</p>
        <p>連結後の実効　HP ${base.effective.maxHp} / 攻撃 ${base.effective.atk} / 防御 ${base.effective.def}。連結は基礎へ一度だけ作用します。</p>
        ${equipmentActive(save) ? `<button type="button" data-tab="prep" data-prep-category="link" data-link-member="${esc(id)}">この個体で配分を比べる</button>` : ''}
        ${button('catch-up','追いつき育成を確認・確定する',{kind:'CATCH_UP',individualId:id},
          unit.growth.level>=NecromanceExecutionRules.catchUpLevel(save.progression.highestSafeDepth)?'追いつき水準に到達済みです。':undefined)}</details>
      <label class="nc-roster-field">比較対象${selectField('compare-' + id, '比較対象', compareOptions, other)}</label>
      ${other ? '<table class="nc-prep-table"><thead><tr><th>個体</th><th>HP</th><th>攻撃</th><th>防御</th><th>速度</th></tr></thead><tbody>' +
        statsRows(id) + statsRows(other) + '</tbody></table>' : ''}</section>`;
  }
  return RosterBinderComponent.render({
    count: ownedIds.length, max: limits.owned, deployed: deployedIds.length, limit: limits.deployed, page, pages, emptyText,
    slots: Array.from({length:limits.deployed}, (_, index) => {
      const id = deployedIds[index], unit = unitById[id];
      return unit ? { id, name: unit.name, number: number(id), dispersed: states[id] === 'DISPERSED' } : null;
    }),
    filtersHtml: `<div class="nc-roster-filter">${selectField('rosterCategory', '一覧のカテゴリ', options, category)}</div>`,
    cards: visible.map(member => {
      const unit = unitById[member];
      return {
        id: member, number: number(member), name: unit.name, species: NecromanceRules.species(unit.origin.speciesId).skeletonDefinition.nameJa,
        speciesId: unit.origin.speciesId, level: unit.growth.level, policy: policyNames[unit.policy], selected: id === member,
        state: states[member], deployed: deployedIds.includes(member), reason: unavailable(save, rosterFormationOperation(save, member)!),
      };
    }),
    detailHtml: detail,
  });
}
