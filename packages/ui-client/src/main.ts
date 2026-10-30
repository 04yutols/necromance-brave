import {partyPreparation,equipmentPreparation,equipmentConsole} from './PreparationScreen.js';
import {mountPreparationPortraits} from './renderer/PreparationPortrait.js';
import {uiButton} from './UIPrimitives.js';
import {BattleQuickSkills} from './BattleQuickSkills.js';
import {BATTLE_TITLES,LEGACY_SKILLS,skillEffects,skillTarget} from './BattleText.js';
import {battleScreen,battleDock,battleSkillDetails,battleQuickEditor,battleInspector,type BattleTab} from './BattleScreen.js';
import {LiveBattleScene,type BattleArtContext} from './renderer/LiveBattleScene.js';
import {CombatPresentationJournal,type AllyAction as PresentationAction} from '@necromance/core-runtime';
import {worldScreen,worldNavigation} from './WorldScreen.js';
import {WorldRuntime,WorldSaveStore,createWorldSave,decodeWorldSave,type WorldSaveV3,type WorldCommand} from '@necromance/core-runtime';
import {CardinalWorldRules} from '@necromance/cardinal-engine';
import {AuthoredFloorResolver,type AuthoredFloorDefinition} from '@necromance/cardinal-engine';
import './style.css';
import './ui-theme.css';
import './battle.css';
import './preparation.css';
import { bindText, CardinalFloorQuestGenerator, CardinalSwordSkillRules as SwordRules, CardinalSkillMasteryRules as MasteryRules, CardinalFloorScaler, CardinalTownEconomyGenerator, CardinalQuestAndTrialGenerator, HybridCardinalTextProvider, TIER1_STORIES, SeededPRNG, SyllableNameGenerator, SPOTS, skills, CardinalSoulRules, CardinalProgressionRules, CardinalEconomyRules as Economy, type MealGrade, CardinalTelemetryRules as TelemetryRules } from '@necromance/cardinal-engine';
import { createGameSave, GameRuntime, GameSaveStore, IndexedDbSaveAdapter, MemorySaveAdapter, BlacksmithAndSoulLabEngine as Forge, AuthorityTrialManager as Trial, CloudSyncController, type CloudStatus, type GameSave, type TacticsStance, type AllyAction } from '@necromance/core-runtime';
import { ProceduralWeaponAndPaperDollRenderer as Art } from './renderer/ProceduralWeaponAndPaperDollRenderer.js';
import type { VisualIdentity } from '@necromance/cardinal-engine';

export function bootstrapClient() {
  const prng = new SeededPRNG(SeededPRNG.computeDeterministicSeed(1001, 1, 0));
  return { playerName: SyllableNameGenerator.generateCharacterName(prng), snapshot: CardinalFloorScaler.computeFloorSnapshot(1) };
}
const esc = (v: unknown) => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const button = (label: string, action: string, value = '', disabled = false, cls = '') => `<button class="${cls}" data-action="${action}" data-value="${esc(value)}" ${disabled ? 'disabled' : ''}>${esc(label)}</button>`;
const meter = (current: number, max: number, kind = '') => `<div class="progress-track ${kind}"><span style="width:${Math.max(0, Math.min(100, current / Math.max(1, max) * 100))}%"></span></div>`;
const paths = { town: 'M3 10L12 3L21 10V21H3ZM9 21V13H15V21', map: 'M3 5L9 3L15 6L21 3V19L15 22L9 19L3 21ZM9 3V19M15 6V22', explore: 'M12 2L17 10L12 22L7 10ZM4 10H20', lab: 'M8 3H16M10 3V10L4 20Q4 22 7 22H17Q20 22 20 20L14 10V3M7 16H17', journal: 'M5 3H20V22H5Q2 22 2 19V6Q2 3 5 3ZM5 3V22M9 8H16M9 12H16' };
const icon = (key: keyof typeof paths) => `<svg class="nav-icon" viewBox="0 0 24 25" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
let provider = new HybridCardinalTextProvider(); TIER1_STORIES.forEach(pack => provider.register(pack));
const nameRng = new SeededPRNG(crypto.getRandomValues(new Uint32Array(1))[0]);
const stage = document.querySelector<HTMLElement>('#zone-stage')!, consoleZone = document.querySelector<HTMLElement>('#zone-console')!;
const saveAdapter=globalThis.indexedDB?new IndexedDbSaveAdapter(indexedDB):new MemorySaveAdapter();
const worldAdapter=globalThis.indexedDB?new IndexedDbSaveAdapter<WorldSaveV3>(indexedDB,'necromance-brave-world',decodeWorldSave):new MemorySaveAdapter<WorldSaveV3>(undefined,decodeWorldSave);
const worldStore=new WorldSaveStore(worldAdapter);
let world:WorldRuntime|undefined,worldAvailable=false,worldError='',worldReading=false,worldPulseBusy=false,lastWorldTime=performance.now();
const store=new GameSaveStore(saveAdapter),cloud=new CloudSyncController(saveAdapter);store.attachCloud(cloud);
let cloudStatus:CloudStatus={connected:false,pending:false,hasBackup:false};
let game: GameRuntime | undefined, draft: GameSave | undefined, screen = 'registration', townTab = 'hub', message = '', toastTimer: ReturnType<typeof setTimeout> | undefined, busy = false;
let floorCatalog:AuthoredFloorDefinition[]=[];
let catalogError='';
let storyPage=0,lorePage=0;
let preparationActor='PLAYER',preparationSlot=0,preparationAnnouncement='',equipmentPreviewId:string|undefined;
let selectedLoreId:string|undefined;
let disconnectNarrative=()=>{};
let questLastReportId:string|undefined;
let labWeaponId:string|undefined,trialSubId:string|undefined,smithWeaponId:string|undefined;
const liveBattle=new LiveBattleScene();let battleJournal:CombatPresentationJournal|undefined;
let targetCombat:GameRuntime['combat'];
let battleTab:BattleTab='skills',battleSheetOpen=false,battleOpener:BattleTab='skills',battleReturnTarget=false;
let battlePanelOffsets=new Map<string,number>();
const quickSkills=new BattleQuickSkills((()=>{try{return localStorage;}catch{return undefined;}})());
let battleDetailReturn='',battleDetailStandalone=false,battleReturnSelector='',quickEditSlot=0;
let quickHold:ReturnType<typeof setTimeout>|undefined,quickHoldPoint:[number,number]|undefined,suppressQuickClick=false;
function cancelQuickHold(){clearTimeout(quickHold);quickHold=undefined;quickHoldPoint=undefined;}

let targetRow: 'FRONT'|'BACK' = 'FRONT';
let skillTierFilter=0,bookWeapon:Parameters<typeof Art.paperDoll>[0]='SWORD_1H';
let suggestedName = bootstrapClient().playerName;
const nodeLabels = ['通常巡回域', '精鋭魔獣の縄張り', '封印された宝箱', '結晶無効化密室', '安全な野営地', '調査隊の救難信号', '背教者の伏兵', '刻印石碑'];
function visualIdentity(subjectId: string, main?: { id: string; rarity: NonNullable<VisualIdentity['mainRarity']> }, sub?: { id: string; rarity: NonNullable<VisualIdentity['subRarity']> }): VisualIdentity {
  return { seed: (game?.save ?? draft)?.profile.masterSeed, subjectId, mainItemId: main?.id, mainRarity: main?.rarity, subItemId: sub?.id, subRarity: sub?.rarity };
}
function actorArtwork(a:GameSave['inventory']['player'],g=game!):BattleArtContext['actors'][string] {
 const owned=a.role==='PLAYER'?g.save.inventory.playerEquippedWeapon:g.save.inventory.allies.find(v=>v.actor.id===a.id)?.equippedWeapon;
 const sub=g.isAuthorityTrial?[...g.ownedPlayerWeapons(),...(g.save.inventory.playerShieldArsenal??[])].find(w=>w.id===g.save.profile.authorityTrial?.subItemId):g.save.inventory.playerOffHand;
 return{floor:owned?.floor??g.floor,sub:a.authority?.subEquipment??'EMPTY',subFloor:sub?.floor??owned?.floor??g.floor,identity:visualIdentity(a.id,owned,sub)};
}
function actorDoll(a: GameSave['inventory']['player']) {
 const art=actorArtwork(a);return Art.paperDoll(a.weaponType,art.floor,a.role,art.sub,art.subFloor,art.identity);
}
function battleArtwork(g:GameRuntime):BattleArtContext {
 const c=g.combat!,actors=Object.fromEntries(c.party.map(a=>[a.id,actorArtwork(a,g)])),player=actors[c.party.find(a=>a.role==='PLAYER')!.id];
 return{seed:g.save.profile.masterSeed,floor:g.floor,ruleset:c.skillRulesetVersion,actors,enemySvg:c.mirrorMode?Art.paperDollSvg(c.enemy.weaponType,g.save.inventory.playerEquippedWeapon.floor,'ENEMY',c.enemy.authority?.subEquipment??'EMPTY',player.subFloor,player.identity):Art.enemy(c.enemy.definition,g.save.profile.masterSeed)};
}
function hero(label: string, type: Parameters<typeof Art.paperDoll>[0] = 'SWORD_1H') {
  const save=game?.save??draft,w=save?.inventory.playerEquippedWeapon,sub=save?.inventory.playerOffHand;
  return `<div class="hero">${Art.backdrop(game?.floor??1)}<span class="hero-label">${esc(label)}</span>${Art.paperDoll(w?.weaponType??type,w?.floor??1,'PLAYER',sub?.weaponType??'EMPTY',sub?.floor??w?.floor??1,visualIdentity('PLAYER',w,sub))}<span class="hero-caption">THE CARDINAL ARCHIVE</span></div>`;
}
function skillBook(){
 const g=game!,p=g.save.inventory.player,prof=g.save.profile.proficiencyMap[bookWeapon]??0,cap=MasteryRules.cap(g.floor);
 return `<div class="panel"><h3>剣技手帳 / 全84技</h3><p class="dim">武器熟練で技を解放し、実戦で命中させた技だけが育ちます。技熟練の現層上限 ${cap.toFixed(1)}。武器を持ち替えても技熟練は保持されます。</p><label>武器<select id="skillbook-weapon">${skills.weaponArchetypes.map(w=>`<option value="${w.weaponType}" ${w.weaponType===bookWeapon?'selected':''}>${esc(w.nameJa)} / 武器熟練 ${(g.save.profile.proficiencyMap[w.weaponType]??0).toFixed(1)}</option>`).join('')}</select></label></div>${SwordRules.all().filter(s=>s.weaponType===bookWeapon).sort((a,b)=>a.unlockProf-b.unlockProf).map(s=>{const v=p.skillMastery?.[s.skillId]??0,b=MasteryRules.bonuses(v);return `<div class="panel" data-skill-book="${s.skillId}"><h3>${esc(s.nameJa)} / 第${s.tier}段階 ${s.branch}</h3><p>${s.unlockProf<=prof?'習得済み':`未習得 / 武器熟練${s.unlockProf}で解放`} ・ 基本消費SP ${s.spCost}<br>${esc(skillTarget(s))}<br>${skillEffects(s).map(esc).join('<br>')}</p><p class="dim">技熟練 ${v.toFixed(1)} / ${cap.toFixed(1)} ・ 威力+${((b.damageMultiplier-1)*100).toFixed(1)}% ・ 体幹+${((b.breakMultiplier-1)*100).toFixed(1)}% ・ SP-${b.spSaving}</p>${meter(v,Math.max(v,cap),'sp')}</div>`;}).join('')}`;
}
function cloudPanel(){
 const safe=!!game?.atTown&&!game.combat;
 const status=cloudStatus.conflict?'保存内容が競合しています':cloudStatus.lastError==='AUTH_REQUIRED'?'認証を確認してください':cloudStatus.lastError?'通信待ち・端末保存済み':cloudStatus.pending?'送信待ち・端末保存済み':cloudStatus.connected?'同期先に接続済み':'同期は未設定です';
 return `<div class="panel"><h3>クラウド保存</h3><p id="cloud-status" role="status">${status}</p><p class="dim">街での成長・装備・資産と、階層主討伐時の進捗を保存します。探索途中の戦闘・未鑑定品はこの端末に残ります。</p><label>同期サーバー<input id="cloud-endpoint" type="url" placeholder="https://save.example.com" value="${esc(cloudStatus.endpoint??'http://127.0.0.1:8787')}"/></label><label>認証トークン<input id="cloud-token" type="password" autocomplete="off" spellcheck="false" value=""/></label>${button('接続して同期','cloud-connect','',!safe,'full primary')}${cloudStatus.connected?`<div class="two-col">${button('再送する','cloud-retry')}${button('保存内容を比較','cloud-inspect')}</div>${button('この端末の接続を解除','cloud-disconnect','',false,'full subtle')}`:''}${cloudStatus.lastSyncedAt?`<p class="dim">最終同期 ${esc(cloudStatus.lastSyncedAt)} / 保存版 ${cloudStatus.revision}</p>`:''}${!safe?'<p class="dim">クラウドの復元と接続設定は街へ帰還してから利用できます。</p>':''}</div>${cloudStatus.conflict?`<div class="panel"><h3>使用する保存を選択</h3><p>端末: ${esc(game?.save.profile.playerName)} / Lv.${game?.save.profile.playerLevel}<br>クラウド: ${esc(cloudStatus.conflict.playerName)} / Lv.${cloudStatus.conflict.level}<br>${esc(cloudStatus.conflict.updatedAt)} / 保存版 ${cloudStatus.conflict.revision}</p><p class="dim">資産や進捗は加算しません。クラウドを採用すると街から再開し、現在の端末セーブはバックアップへ残します。</p><div class="two-col">${button('この端末を採用','cloud-local','',!safe)}${button('クラウドを採用','cloud-remote','',!safe)}</div></div>`:''}${cloudStatus.hasBackup?`<div class="panel"><h3>端末バックアップ</h3><p class="dim">クラウドから復元する直前の端末セーブへ戻します。現在のセーブと入れ替えます。</p>${button('端末バックアップへ戻す','cloud-backup','',!safe,'full')}</div>`:''}`;
}
let actionFocus:HTMLElement|null=null;
function beginAction(){actionFocus=document.activeElement as HTMLElement|null;cancelQuickHold();busy=true;stage.setAttribute('aria-busy','true');document.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLSelectElement>('#app-viewport button:not(.battle-skip),input,select').forEach(control=>control.disabled=true);}
function notice(text: string) { message = text; document.querySelector('#status-message')!.textContent=text; }
function showToast(text: string) {
  stage.querySelector('.toast')?.remove(); if (toastTimer) clearTimeout(toastTimer);
  const toast = document.createElement('div'); toast.className = 'toast'; toast.setAttribute('aria-hidden', 'true'); toast.textContent = text; stage.prepend(toast);
  toastTimer = setTimeout(() => toast.remove(), 3000);
}
function navigation() {
  delete consoleZone.dataset.layout;delete consoleZone.dataset.turn;delete consoleZone.dataset.feedback;
  if(game?.combat){
    const c=game.combat,p=c.party.find(a=>a.role==='PLAYER')!,playerReady=c.nextActor()?.role==='PLAYER';
    consoleZone.dataset.layout='combat';consoleZone.dataset.turn=c.canPlayerParry?'counter':playerReady?'ready':'waiting';consoleZone.setAttribute('aria-label','戦闘コマンド');consoleZone.innerHTML=battleDock(game,quickSkills.slots(game),targetRow);
    return;
  }
  if(game?.atTown&&screen==='town'&&townTab==='equipment'){consoleZone.dataset.layout='preparation';consoleZone.setAttribute('aria-label','装備の確定');consoleZone.innerHTML=equipmentConsole(game,equipmentPreviewId);return;}
  consoleZone.setAttribute('aria-label','主要画面');
  const items = [['town', '主街'], ['map', '地図'], ['explore', '探索'], ['lab', 'ソウル'], ['journal', '手帳']] as const;
  consoleZone.innerHTML = items.map(([id, label]) => `<button data-action="navigate" data-value="${id}" aria-current="${screen === id ? 'page' : 'false'}" ${game&&!['recovery','local-conflict'].includes(screen) ? '' : 'disabled'} class="${screen === id ? 'active' : ''}">${icon(id)}<span>${label}</span></button>`).join('');
}
function registration() {
  return `${hero('ADVENTURER REGISTRATION')}<div class="content"><div class="eyebrow">NECROMANCE BRAVE / CHAPTER I</div><h1 class="title">冥府へ、名を刻め。</h1><p class="subtitle">黒鉄の街から、まだ見ぬ天蓋へ。<br>あなただけの武器と、三人の相棒と。</p><div class="divider"></div><label class="dim" for="player-name">冒険者名</label><input id="player-name" maxlength="12" value="${esc(suggestedName)}" aria-describedby="name-hint"/><p id="name-hint" class="dim">候補を選ぶか、4〜6文字で名前を入力してください。</p><div class="stack">${button('名前を再生成', 'reroll-player', '', false, 'subtle')}${button('この名前で登録する', 'register', '', false, 'primary')}</div><p class="prose error" role="status">${esc(message)}</p>${localFileInput()}${worldEntry()}</div>`;
}
function scout() {
  return `${hero('THE TAVERN / PARTY FORMATION')}<div class="content"><div class="eyebrow">YOUR COMPANIONS</div><h1 class="title">道を拓く、四人。</h1><p class="subtitle">互いの得物と財布は、それぞれのもの。<br>指揮を交わし、肩を並べて進もう。</p>${draft!.inventory.allies.map((a, i) => `<div class="panel ally">${Art.paperDoll(a.equippedWeapon.weaponType, a.equippedWeapon.floor, a.actor.role,'EMPTY',a.equippedWeapon.floor,visualIdentity(a.actor.id,a.equippedWeapon))}<div><div class="role">${a.actor.role}</div><div class="ally-name">${esc(a.actor.name)}</div><p class="dim">${esc(a.equippedWeapon.name)}</p></div>${button('別の冒険者', 'reroll-ally', String(i))}</div>`).join('')}${button('この三人と出発する', 'confirm-party', '', false, 'full primary')}</div>`;
}
function mapScreen() {
  const g = game!, names = Object.values(g.ecosystem.context.spots);
  const order = [5, 3, 4, 2, 1, 0];
  return `<div class="content"><div class="eyebrow">FLOOR ${g.floor.toString().padStart(3, '0')} / WORLD MAP</div><h1 class="title">${esc(g.ecosystem.context.theme)}</h1><div class="row"><span class="dim">開拓率</span><span class="gold stat-value">${g.state.exploreProgressPct}%</span></div>${meter(g.state.exploreProgressPct, 100)}<div class="divider"></div>${order.map((i, n) => `<button class="map-node ${g.progression.unlocked(SPOTS[i]) ? '' : 'locked'}" data-action="spot" data-value="${i}" ${g.progression.unlocked(SPOTS[i]) && g.atTown && !g.combat ? '' : 'disabled'}><span class="dot"></span><span class="node-title">${esc(g.progression.unlocked(SPOTS[i]) ? names[i] : '未踏の霧')}<small>${['安全拠点', '通常巡回 / 深度8', '前線防衛 / 深度5', 'ギミック封印 / 深度10', '武技試練 / 深度5', '階層主への道 / 深度15'][i]}</small></span><span class="dim">${g.state.spotExplorePct[i]}%</span></button>${n < order.length - 1 ? '<div class="map-path"></div>' : ''}`).join('')}<div class="two-col" style="margin-top:14px">${button('中間篝火へ', 'shortcut', '8', !(g.state.milestoneFlags & 128) || !g.atTown)}${button(g.state.bossRoomState === 2 ? '守護者討伐済' : '階層主の大扉', 'boss', '', !(g.state.milestoneFlags & 256) || g.state.bossRoomState === 2 || !!g.combat || !!g.save.run.pendingChest || !!g.save.run.pendingCamp || g.quests.missingForBoss().length>0)}</div>${g.quests.enabled&&g.quests.missingForBoss().length?`<div class="panel"><p>決戦準備の依頼が残っています。街の依頼手帳で進捗を確かめよう。</p>${button('依頼手帳を開く','town-tab','quests')}</div>`:''}${g.state.bossRoomState === 2 && g.floor < 100 ? button(`第${g.floor + 1}層へ`, 'next-floor', '', false, 'full primary') : ''}</div>`;
}
const hazardLabels = { POISON: '毒', PARALYSIS: '麻痺', FREEZE: '凍結', DARKNESS: '暗闇' };
function exploration() {
  const g = game!;
  if (g.atTown) return `<div class="content"><div class="eyebrow">EXPEDITION</div><h1 class="title">出発の準備</h1><p class="subtitle">地図で開拓先を選び、探索へ出発しよう。</p>${button('ワールドマップを開く', 'navigate', 'map', false, 'full primary')}</div>`;
  if (g.save.run.pendingCamp) {
    const food = g.save.inventory.playerIngredients ?? Economy.emptyIngredients();
    return `<div class="content"><div class="eyebrow">SAFE CAMP</div><h1 class="title">火を囲み、次の道へ</h1><p class="resource">魔獣の上肉 ${food.meat} / 古代ハーブ ${food.herb} / 極上兎肉 ${food.rabbit}</p><p>料理は全員に有効。次の料理で上書きし、帰還か階層主討伐まで続きます。</p>${(Object.keys(Economy.rules.meals) as MealGrade[]).map(grade => {
      const m = Economy.meal(grade), missing = (Object.keys(food) as (keyof typeof food)[]).some(k => food[k] < m.cost[k]);
      const effects = grade === 'BASIC' ? '最大HP・物理DEF +10%' : grade === 'MID' ? '物理・属性ATK +15% / 毎ターンSP +2 / 環境スリップ半減' : '全基礎能力 +15% / 会心率 +10% / 固有武具・上級鉱石の抽選率1.25倍';
      return `<div class="panel"><h3>${esc(m.name)}</h3><p>HP/SP ${m.healPct * 100}%回復 / ${effects}<br>上肉 ${m.cost.meat} / ハーブ ${m.cost.herb} / 兎肉 ${m.cost.rabbit}</p>${button('この料理で休む', 'cook', grade, missing, 'full primary')}</div>`;
    }).join('')}${button('料理せず帰還する', 'return', '', g.save.run.isAntiCrystalLocked, 'full')}</div>`;
  }
  const chest = g.chestOffer;
  if (chest) return `<div class="content chest-choice"><div class="eyebrow">SEALED CHEST</div><h1 class="title">封印された宝箱</h1><p class="subtitle">罠を解除するか、そのまま開けるかを選ぼう。</p><div class="panel"><h3>解除成功率 ${Math.round(chest.disarmChance * 100)}%</h3><p>失敗時は全員にHP15%の罠、または30%でミミック戦。<br>罠の効果は次の1戦闘に30c持ち越す。</p><p>解除は無料。そのまま開けると必ず罠判定。<br>解除成功なら無傷で入手。ミミックに勝てば素材・Colは2倍、武具は確定レア。</p></div><div class="stack">${button('罠解除を試みる', 'chest', 'DISARM', false, 'primary')}${button('そのまま開ける', 'chest', 'OPEN')}${button('開けずに街へ帰る', 'return', '', g.save.run.isAntiCrystalLocked, 'subtle')}</div></div>`;
  const pending = g.save.run.pendingTrapEffects?.effects.map(e => hazardLabels[e]).join('・');
  const cards = g.routeCards().map(card => ({ ...card, label: card.encounterKind?card.encounterKind==='GOLDEN_BUG'?'黄金結晶虫の気配':'ラグー・ラビットの気配':card.node.terminal && g.save.run.activeSpotId === SPOTS[3] ? '中ボスの封印室' : card.node.terminal && g.save.run.activeSpotId === SPOTS[2] ? '前線防衛戦' : nodeLabels[Number(card.node.type.slice(5, 7)) - 1] }));
  return `<div class="content"><div class="eyebrow">EXPEDITION / DEPTH ${g.save.run.currentDepth}</div><h1 class="title">分かれ道の先へ</h1>${pending ? `<p class="trap-warning">次の戦闘: ${pending} 30c</p>` : ''}<p class="subtitle">一つの道を選んで進む。索敵できた危険は、<br>カードに記された手掛かりから判断しよう。</p><div class="row"><span class="tag">${g.save.run.isAntiCrystalLocked ? '帰還結晶 封鎖中' : '帰還結晶 使用可能'}</span><span class="dim">${g.save.run.collectedCol} Col 携帯</span>${g.save.run.environmentWard?'<span class="tag">石碑の加護</span>':''}</div><div class="divider"></div><div class="stack">${cards.map(({ node, revealed, label }, i) => `<button class="route-card" data-action="node" data-value="${node.lane}"><span class="route-num">0${i + 1}</span><span><h3>${esc(revealed ? label : ['正面回廊', '脇道の小部屋', '奥へ続く通路'][i])}</h3><p>${revealed ? '索敵看破済 / ' + label : '危険度 不明 / 進むと正体が明らかになる'}<br>開拓 +${node.progress}%${node.terminal ? ' / 最奥' : ''}</p></span></button>`).join('')}</div>${cards.length ? '' : '<div class="panel"><h3>このルートの最奥へ到達</h3><p>集めた資源を持ち帰り、次の道へ進もう。</p></div>'}<div class="divider"></div>${button('街へ帰還する', 'return', '', g.save.run.isAntiCrystalLocked, 'full')}${g.save.run.activeSpotId === SPOTS[5] && (g.state.milestoneFlags & 256) ? button('階層主へ挑む', 'boss', '', g.state.bossRoomState === 2 || g.quests.missingForBoss().length>0, 'full primary') : ''}<div class="panel"><h3>パーティの状態</h3>${g.party.map(a => `<div class="row"><span class="dim">${esc(a.name)}</span><span class="dim">HP ${a.hp}/${a.maxHp}</span></div>${meter(a.hp, a.maxHp, 'hp')}`).join('')}</div></div>`;
}
function combatScreen() {
 const g=game!,c=g.combat!,p=c.party.find(a=>a.role==='PLAYER')!;
 if(targetCombat!==c){targetCombat=c;targetRow=c.rules?.state.targets.find(t=>t.id===c.targetId)?.row??c.enemy.definition.row??'FRONT';battleTab='skills';battleSheetOpen=false;battleReturnSelector='';battlePanelOffsets.clear();}
 const art=actorArtwork(p,g),enemy=c.mirrorMode?Art.paperDoll(c.enemy.weaponType,art.floor,'ENEMY',c.enemy.authority?.subEquipment??'EMPTY',art.subFloor,art.identity):Art.enemy(c.enemy.definition,g.save.profile.masterSeed);
 return battleScreen(g,{open:battleSheetOpen,targetRow,tier:skillTierFilter,tab:battleTab,playerArt:actorDoll(p),enemyArt:enemy});
}
function smithWeapon(){return game!.ownedPlayerWeapons().find(w=>w.id===smithWeaponId)??game!.save.inventory.playerEquippedWeapon;}
function townScreen() {
  const g = game!, save = g.save, w = townTab==='forge'?smithWeapon():save.inventory.playerEquippedWeapon, wallet = save.inventory.playerWallet;
  if(g.atTown&&townTab==='party')return partyPreparation(g,quickSkills,preparationActor,preparationSlot,preparationAnnouncement);
  if(g.atTown&&townTab==='equipment')return equipmentPreparation(g,equipmentPreviewId);
  const tabs = [['hub', '広場'], ['party','編成'], ['equipment','装備'], ['forge', '鍛冶'], ['shop', '武具店'], ['broker', '情報屋'], ['cloud','保存同期'],['skills','剣技手帳'],['quests','依頼手帳']];
  let body = '';
  if (townTab === 'hub') body = `<div class="panel"><h3>${esc(save.profile.playerName)} / Lv.${save.profile.playerLevel}</h3><p class="experience">XP ${save.inventory.player.experience ?? 0} / ${CardinalProgressionRules.requiredXp(save.profile.playerLevel)} ・ Lv上限 ${CardinalProgressionRules.levelCap(g.floor, !!(g.state.milestoneFlags & 2))}</p><p>${esc(w.name)} +${w.plusLevel} / ATK ${w.atk}</p><span class="dim">未割振ポイント ${save.profile.unallocatedStatPoints}</span><div class="stat-grid">${(['STR', 'VIT', 'AGI', 'DEX'] as const).map(s => button(`${s} ${save.inventory.player.stats[s]} +`, 'stat', s, save.profile.unallocatedStatPoints <= 0)).join('')}</div></div>${save.inventory.allies.map(a => `<div class="panel ally">${Art.paperDoll(a.equippedWeapon.weaponType, a.equippedWeapon.floor, a.actor.role,'EMPTY',a.equippedWeapon.floor,visualIdentity(a.actor.id,a.equippedWeapon))}<div><span class="role">${a.actor.role}</span><div class="ally-name">${esc(a.actor.name)}</div><p class="dim">${esc(a.equippedWeapon.name)} +${a.equippedWeapon.plusLevel}</p></div><span class="dim">Lv.${a.actor.level}</span></div>`).join('')}${button('地図から探索へ', 'navigate', 'map', false, 'full primary')}`;
  if (townTab === 'forge') {
    const cost = w.plusLevel < w.maxPlusLevel ? Forge.getUpgradeRequirement(w.floor, w.plusLevel) : undefined;
    body = `<label>鍛冶対象<select id="smith-weapon">${g.ownedPlayerWeapons().map(i=>`<option value="${esc(i.id)}" ${i.id===w.id?'selected':''}>${esc(i.name)} / ${i===save.inventory.playerOffHand?'副武器':i===save.inventory.playerEquippedWeapon?'主武器':'収納'}</option>`).join('')}</select></label><div class="panel"><div class="weapon-row">${Art.weapon(w.weaponType, w.floor, 52,visualIdentity('PLAYER',w))}<div><h3>${esc(w.name)} +${w.plusLevel}</h3><p>ATK ${w.atk} / 強化上限 +${w.maxPlusLevel}</p></div></div>${cost ? `<p>${esc(cost.oreType)} ×${cost.oreCount} / ${cost.col} Col<br>成功率 ${Math.round(cost.probability * 100)}%</p>${button('武器を強化する', 'upgrade', '', wallet.col < cost.col || wallet[cost.oreType] < cost.oreCount, 'full primary')}` : '<p>この武器は強化上限です。</p>'}</div><div class="two-col">${button('低級5 → 中級1', 'refine', 'midOre', wallet.lowOre < 5)}${button('中級5 → 上級1', 'refine', 'highOre', wallet.midOre < 5)}</div><div class="divider"></div><h3 class="dim">所持武器</h3>${save.inventory.playerWeaponArsenal.map(item => `<div class="panel weapon-row">${Art.weapon(item.weaponType, item.floor, 52,visualIdentity('PLAYER',item))}<div><span class="dim">${esc(item.name)} +${item.plusLevel}<br>ATK ${item.atk} / ${item.rarity}</span></div>${button('装備', 'equip', item.id)}</div>`).join('')}`;
  }
  if(townTab==='forge')body+=button('武具の記録を読む','item-lore',w.id);
  if(townTab==='forge'&&save.profile.authority)body+=`<div class="panel"><h3>副装備</h3><p>${esc(save.inventory.playerOffHand?.name??'空手')}</p>${[...save.inventory.playerWeaponArsenal,...(save.inventory.playerShieldArsenal??[])].filter(i=>i.weaponType===save.profile.authority?.subEquipment).map(i=>button(`${i.name}を副装備`,'equip-offhand',i.id)).join('')}${save.profile.authority?.topology==='TOPOLOGY_IAI'?button('副装備なし','equip-offhand','EMPTY'):''}</div>`;
  if(townTab==='quests')body=questBoard();
  if(townTab==='skills')body=skillBook();
  if(townTab==='cloud')body=localPanel()+cloudPanel();
  if (townTab === 'shop') body = g.market.stock.map(item => `<div class="panel weapon-row">${Art.weapon(item.weaponType, item.floor, 52,visualIdentity('PLAYER',item))}<div><span class="dim">${esc(item.name)} +${item.plusLevel}</span><p class="dim">ATK ${item.atk} / ${item.price} Col</p></div>${button('購入', 'buy', item.id, wallet.col < item.price)}</div>`).join('');
  if(townTab==='shop')body+=`<div class="panel"><h3>控え武器の売却</h3><p class="dim">憑依中のソウルは、ソウルラボで外してから売却できます。</p>${save.inventory.playerWeaponArsenal.map(item=>button(`${item.name}+${item.plusLevel} / ${Economy.sale(item)} Colで売却`,'sell-weapon',item.id,item.sockets.some(Boolean))).join('')}</div>`;
  if(townTab==='shop')body+=g.market.shields.map(i=>`<div class="panel"><h3>${esc(i.name)}</h3><p>DEF ${i.def} / ${i.price} Col</p>${button('盾を購入','buy-shield',i.id,wallet.col<i.price)}</div>`).join('');
  if (townTab === 'shop') body += `<div class="panel"><h3>消耗品</h3><p>1個 ${Economy.col(g.floor, Economy.rules.potions.hp)} Col / 各99個まで</p><div class="two-col">${button('回復薬を購入', 'buy-potion', 'hp', wallet.col < Economy.col(g.floor, Economy.rules.potions.hp) || save.inventory.player.potions.hp >= 99)}${button('万能薬を購入', 'buy-potion', 'cleanse', wallet.col < Economy.col(g.floor, Economy.rules.potions.cleanse) || save.inventory.player.potions.cleanse >= 99)}</div></div>`;
  if (townTab === 'shop') body += `<div class="divider"></div><h3 class="dim">階層ソウル共鳴クラフト</h3>${CardinalTownEconomyGenerator.generateTownMarketAndRecipes(g.floor, g.state.milestoneFlags, save.profile.masterSeed).recipes.map((r, i) => `<div class="panel"><h3>${esc(r.name)}</h3><p>${esc(r.oreType)} ×${r.oreCount} / ${r.col} Col<br>対応する精鋭魂 ×1</p>${button('鍛冶対象へ刻印', 'imprint', String(i))}</div>`).join('')}`;
  if (townTab === 'broker') body = `<div class="panel"><h3>前線の噂</h3><p>${esc(message || '探索の状況を話して、前線の情報を確かめよう。')}</p>${button('噂を聞く', 'rumor', '', false, 'full subtle')}</div>${button('開拓地図を売る', 'sell-map', '', false, 'full')}<div class="divider"></div><div class="dim">現在の依頼</div>${milestoneList()}`;
  if (townTab === 'broker') body += `<div class="divider"></div><h3>階層情報</h3>${Economy.rules.intel.map(item => {
    const quote = Economy.intel(g.floor, item.id), owned = !!(g.state.purchasedIntelFlags & item.flag);
    return `<div class="panel"><h3>${esc(item.name)}</h3><p>${quote.col} Col / ${item.id === 'RECON' ? '索敵率 +35%、祠の道標を含む' : item.id === 'SUB_ROUTE' ? 'サブダンジョンを開放' : '祠を開放'}</p>${button(owned ? '購入済' : '情報を購入', 'buy-intel', item.id, owned || wallet.col < quote.col)}</div>`;
  }).join('')}<h3>救援回収</h3>${(save.inventory.recoveryParcels ?? []).map(p => `<div class="panel"><h3>第${p.floor}層の未鑑定品 ${p.items.length}点</h3><p>${Economy.recovery(p.floor, p.items.length)} Col / 一括回収・期限なし</p>${button('回収を依頼', 'recover', p.id, wallet.col < Economy.recovery(p.floor, p.items.length))}</div>`).join('') || '<p>未回収の武具はありません。</p>'}`;
  if(townTab==='broker')body+=authorityPanel();
  if(townTab==='hub')body+='<div class="panel"><h3>四人の会話と武具</h3>'+button('主武器の記録を読む','item-lore',save.inventory.playerEquippedWeapon.id)+save.inventory.allies.map(a=>button(a.actor.name+'と話す','talk',a.actor.role)+button(a.actor.name+'の武具を読む','item-lore',a.equippedWeapon.id)).join('')+'</div>';
  if(selectedLoreId&&Object.hasOwn(g.narrative.lores,selectedLoreId)){const lore=g.narrative.lores[selectedLoreId];body+='<section class="panel" aria-label="武具の記録"><h3>'+esc(lore.name)+'</h3><p>'+esc(lore.text)+'</p>'+button('記録を閉じる','close-lore')+'</section>';}
  return `${hero('TOWN / THE BLACK IRON QUARTER', save.inventory.playerEquippedWeapon.weaponType)}<div class="content"><div class="eyebrow">A MOMENT OF RESPITE</div><h1 class="title">${esc(g.ecosystem.context.spots.town)}</h1><p class="resource">低級鉱石 ${wallet.lowOre} / 中級 ${wallet.midOre} / 上級 ${wallet.highOre}<br>魂の粉塵 ${wallet.soulDust} / 回復薬 ${save.inventory.player.potions.hp}個 / 万能薬 ${save.inventory.player.potions.cleanse}個</p><div class="town-preparation-links">${uiButton('編成・作戦','town-tab','party',{icon:'tactics'})}${uiButton('装備の比較','town-tab','equipment',{icon:'sword'})}</div><div class="tabs">${tabs.map(([id, label]) => button(label, 'town-tab', id, false, townTab === id ? 'active' : '')).join('')}</div>${g.atTown&&save.profile.highestFloorReached>1?`<div class="panel"><label>到達済み階層<select id="return-floor">${Array.from({length:save.profile.highestFloorReached},(_,i)=>`<option value="${i+1}" ${g.floor===i+1?'selected':''}>第${i+1}層${save.floors[i].bossRoomState===2?' / 守護者討伐済':''}</option>`).join('')}</select></label>${button('この階層の街へ','move-floor')}</div>`:''}${g.atTown&&save.floors[99].bossRoomState===2?'<div class="panel"><h2>第100層攻略記録</h2><p>現バージョンの攻略はここで完結です。到達済み階層で探索・育成・残る依頼を続けられます。階層主の再討伐はできません。天空の巨塔は次版の範囲です。</p></div>':''}${g.atTown ? body : `<p class="prose">街の施設は帰還後に利用できます。</p>${button('街へ帰還', 'return', '', !!g.combat || save.run.isAntiCrystalLocked)}`}</div>`;
}
function questBoard(){
 const g=game!,kind=CardinalFloorQuestGenerator.floorKind(g.floor),quests=g.quests.views(),missing=g.quests.missingForBoss(),ctx=g.textContext();
 return `<div class="panel"><h2>第${g.floor}層の依頼手帳</h2><p>${kind==='CHAPTER'?'大章の決戦':kind==='BOUNDARY'?'五層境界の攻略章':'前線を結ぶ攻略章'} / 全${quests.length}依頼</p><p class="dim">${g.quests.enabled?`決戦準備の残り ${missing.length}件。必須依頼を街で報告すると、階層主へ挑めます。`:'従来の攻略条件で進行中です。長編依頼へ参加すると、未攻略の層に決戦準備が加わります。'}</p>${!g.quests.enabled?button('長編依頼に参加する','campaign-enable'):''}</div>${quests.map(q=>`<article class="panel" data-floor-quest="${q.id}"><h3>${esc(q.title)}</h3><p class="dim">${q.requiredForBoss?'決戦準備':'任意の依頼'} / ${q.claimed?'報告済み':q.unlocked?('accepted' in q&&!q.accepted?'未受注':'進行中'):'前提条件の達成待ち'}</p><p>${esc(bindText(q.briefing,ctx))}</p><ul>${q.progress.map(p=>`<li>${esc(p.label)} ${p.value} / ${p.required}</li>`).join('')}</ul><p class="dim">報酬 ${q.reward.col} Col / 下級鉱石 ${q.reward.lowOre} / 中級鉱石 ${q.reward.midOre} / 魂の粉塵 ${q.reward.soulDust}</p>${q.claimed?`<details ${questLastReportId===q.id?'open':''}><summary>報告後の記録</summary><p>${esc(bindText(q.completion,ctx))}</p></details>`:''}${'accepted' in q&&!q.accepted?button('受注する','quest-accept',q.id,!q.unlocked||!g.atTown||!!g.combat||Object.values(g.save.profile.partyQuests?.instances??{}).filter(i=>i.status==='ACCEPTED').length>=CardinalWorldRules.rules.world.maxActiveQuests):button(q.claimed?'報告済み':'街で報告する','quest-claim',q.id,!q.ready||!g.atTown||!g.quests.enabled)}</article>`).join('')}`;
}
function milestoneList(){
 const g=game!,counters=g.state.counters;
 return g.progression.milestones().map(q=>{
  const c=q.condition,done=!!(g.state.milestoneFlags&(1<<q.bit)),labels:Record<string,string>={PARRY_COUNT:'パリィ成功',SWITCH_COUNT:'スイッチ参加',WEAK_BREAK_COUNT:'弱点攻撃でBREAK'};
  const progress=q.bit===0?`防衛地点 ${counters.outpostDefenseDepth??0} / ${c.required}`:c.kind==='KILL'?`討伐 ${counters[`KILL_${c.targetId}`]??0} / ${c.required}体`:labels[c.kind]?`${labels[c.kind]} ${counters[c.kind]??0} / ${c.required}回`:c.kind==='MONOLITH'?`解読 ${counters.monoliths??0} / ${c.required}箇所`:c.kind==='VIP_SURVIVED'?`救援 ${counters.vipSurvived??0} / ${c.required}回`:c.kind.startsWith('LABYRINTH_MAP')?`迷宮 ${g.state.spotExplorePct[5]} / ${c.required}%・到達深度 ${counters.labyrinthDepth??0} / ${c.depthRequired}`:`全域 ${g.state.exploreProgressPct} / 100%・先行依頼 ${(g.state.milestoneFlags&511).toString(2).replace(/0/g,'').length} / 9`;
  const r=q.rewards,reward=[r.col?`${r.col} Col`:'',r.lowOre?`低級鉱石${r.lowOre}`:'',r.midOre?`中級鉱石${r.midOre}`:'',r.highOre?`上級純結晶${r.highOre}`:'',r.soulDust?`魂の粉塵${r.soulDust}`:'',r.cleanse?`浄化薬${r.cleanse}`:''].filter(Boolean).join(' / ');
  return `<div class="quest ${done?'complete':''}" data-milestone="${q.bit}">${done?'達成':'未達'} / ${esc(q.name)}<p>${esc(progress)}<br>報酬 ${esc(reward||'探索ショートカット')}</p></div>`;
 }).join('')+`<div class="panel"><h3>受取待ちの浄化薬 ${g.save.inventory.milestonePotionReserve??0}個</h3>${button('浄化薬を受け取る','claim-quest-supplies','',!g.atTown||!(g.save.inventory.milestonePotionReserve??0)||g.save.inventory.player.potions.cleanse>=99)}</div>`;
}
function authorityPanel(){
 const g=game!,p=g.save.profile,inv=g.save.inventory,state=p.authorityTrial;if(p.authority)return `<div class="panel"><h3>${esc(p.authority.displayName)}</h3><p>${esc(p.authority.ultimate.ultimateName)} / ${p.authority.ultimate.hitCount}連撃</p></div>`;
 const items=[...inv.playerWeaponArsenal,...(inv.playerShieldArsenal??[])],selected=trialSubId??state?.subItemId??'EMPTY',item=items.find(i=>i.id===selected);let gates:boolean[]=[],reason='';
 try{gates=Trial.eligibility(g.save,item?.weaponType??'EMPTY').gates;}catch{reason='この主副装備の組合せでは権能を合成できない。';}
 return `<div class="panel"><h3>古祠の秘匿試練</h3><p>道標 ${Economy.col(g.floor,TelemetryRules.rules.trialIntelColMultiplier)} Col。仲間を伴わず、自分の影を越える。</p><label>試用する副装備<select id="trial-sub"><option value="EMPTY" ${selected==='EMPTY'?'selected':''}>空手</option>${items.map(i=>`<option value="${esc(i.id)}" ${selected===i.id?'selected':''}>${esc(i.name)}</option>`).join('')}</select></label><p>${esc(reason)}${gates.map((ok,i)=>`${['第75層への到達','Lv750・基礎能力850/700','武器熟練度と装備構成','戦績6枠','極限戦技勝利30回','単独鏡像勝利'][i]}: ${ok?'達成':'未達'}`).join(' / ')}</p>${button('権能候補を準備','prepare-trial','',!gates.slice(0,5).every(Boolean)||gates.length!==6)}${state?`<p>${esc(state.candidate.displayName)} / ${state.candidate.ultimate.hitCount}連撃</p>${button(p.hiddenTrialMapPurchased?'道標購入済':'秘匿道標を購入','buy-trial-map','',!!p.hiddenTrialMapPurchased||state.status!=='PREPARED')}${button('古祠へ転移して試練に挑む','start-trial','',!p.hiddenTrialMapPurchased||!['PREPARED','FAILED'].includes(state.status))}`:''}</div>`;
}
function labWeapon(){const g=game!;return g.ownedPlayerWeapons().find(w=>w.id===labWeaponId)??g.save.inventory.playerEquippedWeapon;}
function soulLab() {
  const g = game!, inv = g.save.inventory, w = labWeapon();
  return `<div class="content"><div class="eyebrow">SOUL LABORATORY</div><h1 class="title">魂を、刃に宿す。</h1><p class="subtitle">主武器の第一ソケットが解放技と属性を授ける。<br>副武器は補正と固有効果を加える。抽出は無料。階層主の魂は分解できない。</p><label>対象武器 <select id="lab-weapon">${g.ownedPlayerWeapons().map(i=>`<option value="${esc(i.id)}" ${i.id===w.id?'selected':''}>${esc(i.name)} / ${i===inv.playerOffHand?'副武器':i===inv.playerEquippedWeapon?'主武器':'収納'}</option>`).join('')}</select></label><div class="panel"><h3>${esc(w.name)}</h3><div class="stack">${w.sockets.map((id, i) => `<div class="row"><span class="dim">Slot ${i + 1} / ${esc(inv.playerSoulInventory.find(s => s.id === id)?.name ?? '空き')}</span>${button('抽出', 'extract', String(i), !id || !g.atTown)}</div>`).join('')}</div>${button('ソケットを拡張', 'expand', '', w.sockets.length >= 3 || !['RARE', 'EPIC'].includes(w.rarity) || !g.atTown, 'full subtle')}</div><p class="resource">所持粉塵 ${inv.playerWallet.soulDust} / ソウル ${inv.playerSoulInventory.length}</p>${inv.playerSoulInventory.map(s => `<div class="panel"><div class="row"><h3>${esc(s.name)}</h3><span class="tag">RANK ${s.rank}</span></div><p>${esc(s.grade)} / ${s.element}<br>${esc(CardinalSoulRules.describe(s))}<br>解放倍率 ${CardinalSoulRules.resolve(s).burst.damageMult.toFixed(2)} / SP 40<br>${s.rank < 5 ? `${Economy.soulUpgrade(s).col} Col / ${s.grade === 'BOSS_UNIQUE_SOUL' ? `${Economy.soulUpgrade(s).soulDust} 粉塵` : '同種・同ランクの未装着魂1個'}` : 'ランク上限'}</p><div class="two-col">${button('憑依', 'socket', s.id, !w.sockets.includes(null) || w.sockets.includes(s.id) || !g.atTown)}${button(s.grade === 'BOSS_UNIQUE_SOUL' ? '限界突破' : '同種魂を融合', 'limit', s.id, s.rank >= 5 || !g.atTown)}${button('粉塵へ分解', 'salvage', s.id, s.grade === 'BOSS_UNIQUE_SOUL' || w.sockets.includes(s.id) || !g.atTown)}</div></div>`).join('') || '<div class="empty">魔獣を倒し、ソウル結晶を集めよう。</div>'}</div>`;
}
function journal() {
 const g=game!,entries=g.narrative.entries;storyPage=Math.min(storyPage,Math.max(0,Math.ceil(entries.length/20)-1));const lores=Object.values(g.narrative.lores);lorePage=Math.min(lorePage,Math.max(0,Math.ceil(lores.length/20)-1));const recorded=new Set(entries.map(e=>e.text)),labels={ARRIVAL:'到着',OUTPOST:'前線の危機',SEAL:'封印',BOSS:'決戦',PHASE_2:'形態変化',AFTERMATH:'労い',GAZETTE:'黒鉄新聞',MONOLITH:'碑文',DIALOGUE:'仲間の会話'};
 return '<div class="content"><div class="eyebrow">ADVENTURER JOURNAL</div><h1 class="title">四人の足跡</h1><div class="panel"><h3>旅の記録</h3><p>最高到達 第'+g.save.profile.highestFloorReached+'層 / ユニーク天井 '+g.state.uniquePityPoints+' / 20,000</p></div><div class="panel"><h3>戦技の積み重ね</h3>'+TelemetryRules.rules.triggers.map(t=>{const value=g.save.profile.combatTelemetry[t.id]??0,next=[1,2,3].map(rank=>({rank,count:TelemetryRules.threshold(t.id,rank)})).find(r=>value<r.count);return '<div class="row"><span class="dim">'+esc(t.label)+'</span><span class="dim">'+value+' / '+(next?.count??'全ランク達成')+'</span></div>';}).join('')+'<p class="dim">極限戦技勝利 '+(g.save.profile.flawlessLateWins??0)+' / 30</p>'+(g.save.profile.authority?'<p>'+esc(g.save.profile.authority.displayName)+'</p>':'')+'</div>'+g.save.inventory.allies.map(a=>'<div class="panel"><h3>'+esc(a.actor.name)+' / '+a.actor.role+'</h3><p>'+esc(a.equippedWeapon.name)+' +'+a.equippedWeapon.plusLevel+'<br>個人資産 '+a.wallet.col+' Col / 鉱石 '+a.wallet.lowOre+'・'+a.wallet.midOre+'・'+a.wallet.highOre+'</p></div>').join('')+'<section aria-label="物語の記録">'+button('新しい物語','story-newer','',storyPage===0)+button('古い物語','story-older','',(storyPage+1)*20>=entries.length)+[...entries].reverse().slice(storyPage*20,(storyPage+1)*20).map(e=>'<article class="panel" data-story-kind="'+e.kind+'" data-story-id="'+esc(e.id)+'"><h3>第'+e.floor+'層 / '+labels[e.kind]+'</h3><p class="story-text">'+esc(e.text)+'</p></article>').join('')+'</section><section aria-label="武具の記録">'+button('新しい武具','lore-newer','',lorePage===0)+button('古い武具','lore-older','',(lorePage+1)*20>=lores.length)+[...lores].reverse().slice(lorePage*20,(lorePage+1)*20).map(l=>'<article class="panel"><h3>'+esc(l.name)+' / 第'+l.floor+'層</h3><p>'+esc(l.text)+'</p></article>').join('')+'</section>'+g.save.journal.filter(t=>!recorded.has(t)).slice(-30).reverse().map(t=>'<p class="prose">'+esc(t)+'</p>').join('')+'</div>';
}
function localFileInput(){return '<label>保存ファイルを採用（現在の端末保存は保管）<input id="local-save-file" type="file" accept="application/json,.json" /></label>';}
function localPanel(){return `<div class="panel"><h3>この端末の保存</h3><p class="dim">ファイルへ退避する内容に認証トークンは含みません。復元時は資産を合算せず、選んだ進行へ置き換えます。</p>${button('この画面の進行を退避','local-export','',!game)}${button('最新の端末保存を読み直す','local-reload')}${button('端末バックアップを確認','local-backups')}${store.localBackups.map(b=>button(`保存版${b.id}を復元`,'local-restore',String(b.id))).join('')}${localFileInput()}<label>未探索の階層パックを読み込む<input id="floor-package-file" type="file" accept="application/json,.json" /></label></div>`;}
function localRecoveryScreen(){const r=store.recovery,conflict=screen==='local-conflict';return `<div class="content"><h1 class="title">${conflict?'別のタブで進行が更新されました':'端末保存を確認してください'}</h1><p role="alert">${esc(conflict?'この画面の進行を上書きせず保持しています。最新の端末保存を読み直すか、ファイルへ退避してください。':r?.reason??message)}</p>${button('最新の端末保存を読み直す','local-reload','',false,'full primary')}${button(conflict?'この画面の進行を退避':'保存原本を退避','local-export','',!game&&!store.hasOriginal,'full')}${!conflict&&game?button('この画面の未保存進行を退避','local-export-live'):''}${!conflict?r?.backups.map(b=>button(`保存版${b.id}を復元`,'local-restore',String(b.id),!r.canReplace)).join('')??'':''}${!conflict&&r?.canAdopt?button('原本を検証して採用','local-adopt','',!r.canReplace,'full'):''}${!conflict&&r?.canReplace?button('原本を保管して新規開始','local-new','',false,'full subtle'):''}${!conflict&&r?.canReplace?localFileInput():''}</div>`;}
function downloadLocalSave(live=screen!=='recovery'){const text=store.exportCurrent(live?game?.save:undefined),url=URL.createObjectURL(new Blob([text],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download=`necromance-brave-save-${Date.now()}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function useLocalSave(saved:GameSave|undefined){game=saved?new GameRuntime(saved,store):undefined;if(game)connectNarrative(game);screen=game?.combat?'combat':game?.atTown?'town':game?'explore':'registration';townTab='hub';cloudStatus=await cloud.status().catch(()=>({connected:false,pending:false,hasBackup:false}));notice(store.loadNotes.join(' / '));}
let renderedScene='';
let updateReady=false;
function render() {
  const active=actionFocus??document.activeElement as HTMLElement|null;
  const focusId=active?.id;
  const focusAction=active?.dataset.action;
  const focusValue=active?.dataset.value;
  const scene=game?.combat?'combat':`${screen}/${townTab}`;
  const sameScene=scene===renderedScene;
  const scroll=stage.scrollTop;
  const panelScroll=battleSheetOpen?new Map(Array.from(stage.querySelectorAll<HTMLElement>('.battle-panel'),panel=>[panel.id,panel.scrollTop])):battlePanelOffsets;
  const restoreFocus=()=>{
    const replacement=focusId?document.getElementById(focusId):focusAction?document.querySelector<HTMLElement>(`[data-action="${CSS.escape(focusAction)}"][data-value="${CSS.escape(focusValue??'')}"]`):null;
    if(sameScene&&replacement&&replacement.getClientRects().length&&!(replacement as HTMLButtonElement).disabled)replacement.focus({preventScroll:true});
    else if(active&&active!==document.body)stage.focus({preventScroll:true});
    stage.scrollTop=sameScene?scroll:0;
    if(sameScene)for(const[id,top]of panelScroll){const panel=document.getElementById(id);if(panel)panel.scrollTop=top;}
    renderedScene=scene;actionFocus=null;if(stage.dataset.scene==='combat')setBattleModal(battleSheetOpen);else consoleZone.inert=false;
  };

  liveBattle.clear();
  stage.dataset.scene=game?.combat&&!['world','recovery','local-conflict'].includes(screen)&&store.storageIssue?.code!=='CONFLICT'?'combat':'other';
  const app=document.querySelector<HTMLElement>('#app-viewport')!;app.dataset.mode=stage.dataset.scene==='combat'?'combat':'other';app.dataset.command=battleSheetOpen?'open':'closed';
  if(world&&screen==='world'){
    const model=world.getPartyView(),selected=stage.querySelector<HTMLSelectElement>('#world-floor')?.value;
    stage.setAttribute('aria-busy',String(busy));
    document.querySelector('#hdr-floor')!.textContent=`競争世界 / 第${model.runtime.floor}層`;
    document.querySelector('#hdr-wallet')!.textContent=`${model.party.inventory.playerWallet.col} Col`;
    stage.innerHTML=worldScreen(world,worldReading)+(message?`<p class="panel" role="status">${esc(message)}</p>`:'');
    const floorSelect=stage.querySelector<HTMLSelectElement>('#world-floor');if(floorSelect&&selected&&Array.from(floorSelect.options).some(o=>o.value===selected))floorSelect.value=selected;
    consoleZone.dataset.layout='world';consoleZone.setAttribute('aria-label','競争世界の操作');consoleZone.innerHTML=worldNavigation(world,worldReading);restoreFocus();return;
  }
  if(store.storageIssue?.code==='CONFLICT')screen='local-conflict';
  stage.setAttribute('aria-busy', String(busy));
  document.querySelector('#hdr-floor')!.textContent = game ? `第${game.floor}層 / ${(game.combat?Object.values(game.ecosystem.context.spots)[SPOTS.indexOf(game.save.run.activeSpotId)]??'戦闘中':game.ecosystem.context.spots.town)}` : 'NECROMANCE BRAVE';
  document.querySelector('#hdr-wallet')!.textContent = `${game?.save.inventory.playerWallet.col ?? 0} Col`;
  if(['recovery','local-conflict'].includes(screen)){stage.innerHTML=localRecoveryScreen()+worldEntry();navigation();if(message)showToast(message);restoreFocus();return;}
  stage.innerHTML = screen === 'registration' ? registration() : screen === 'scout' ? scout() : game?.combat ? combatScreen() : screen === 'map' ? mapScreen() : screen === 'explore' ? exploration() : screen === 'lab' ? soulLab() : screen === 'journal' ? journal() : townScreen();
  if(store.storageIssue&&store.storageIssue.code!=='CONFLICT')stage.insertAdjacentHTML('afterbegin',`<div class="panel error" role="alert">${esc(store.storageIssue.message)}${button('この画面の進行を退避','local-export')}</div>`);
  if(game?.narrative.lastError)stage.insertAdjacentHTML('afterbegin','<aside class="panel error" role="alert">一部の物語を記録できませんでした。</aside>');
  if(!globalThis.indexedDB)stage.insertAdjacentHTML('afterbegin','<aside class="panel error" role="alert">この環境では端末への保存を使えません。終了前に保存同期からファイルへ退避してください。</aside>');
  if(updateReady)stage.insertAdjacentHTML('afterbegin','<aside class="panel" aria-label="更新の準備">更新を準備しました。保存が完了してから、このゲームのタブをすべて閉じ、開き直すと更新されます。</aside>');
  if(!game?.combat&&game?.floorDefinition?.intent?.storyThemeTitle)stage.insertAdjacentHTML('afterbegin','<p class="panel">'+esc(game.floorDefinition.intent.storyThemeTitle)+'</p>');
  void mountPreparationPortraits(stage);
  void Art.mountPaperDolls(stage).catch(() => showToast('キャラクター画像を描画できませんでした'));
  if(screen==='town'&&townTab==='hub')stage.insertAdjacentHTML('beforeend',worldEntry());
  navigation();
  if(game?.combat&&battleJournal)liveBattle.mount(stage.querySelector<HTMLElement>('[data-battle-scene]')??undefined,battleJournal.read(game.combat),battleArtwork(game));
  if (message && screen !== 'registration' && townTab !== 'broker') showToast(message);
  restoreFocus();
}
function connectNarrative(g: GameRuntime) {
  disconnectNarrative();battleJournal?.dispose();battleJournal=new CombatPresentationJournal(g.events);provider=new HybridCardinalTextProvider();TIER1_STORIES.forEach(pack=>provider.register(pack));g.save.profile.floorDefinitions?.forEach(d=>provider.register(d.narrative));
  const subscriptions=(['ON_MILESTONE_UPDATED','ON_FLOOR_BOSS_VICTORY','ON_BOSS_PHASE_2'] as const).map(event=>g.events.on(event,()=>{if(g.narrative.lastText&&!g.narrative.lastError)notice(g.narrative.lastText);}));
  disconnectNarrative=()=>subscriptions.forEach(off=>off());
}
async function handle(action: string, value: string) {
  message = '';
  if(action.startsWith('world-')){await handleWorld(action,value);return;}
  if(action.startsWith('local-')){
    if(action==='local-export'){downloadLocalSave();return;}if(action==='local-export-live'){downloadLocalSave(true);return;}
    if(action==='local-reload'){try{await useLocalSave(await store.load());void cloud.flush();}catch(error){screen='recovery';throw error;}return;}
    if(action==='local-new'){await store.archiveAndStartNew();game=undefined;screen='registration';return;}
    if(action==='local-backups'){await store.listLocalBackups();return;}
    if(screen!=='recovery'&&game&&(!game.atTown||game.combat))throw new Error('街へ帰還してから復元してください');
    if(action==='local-restore')await useLocalSave(await store.restoreLocalBackup(Number(value)));
    if(action==='local-adopt')await useLocalSave(await store.adoptOriginal());return;
  }
  if(['recovery','local-conflict'].includes(screen)||store.storageIssue?.code==='CONFLICT')throw new Error('最新の端末保存を読み直してください');
  if (action === 'reroll-player') { suggestedName = SyllableNameGenerator.generateCharacterName(nameRng); return; }
  if (action === 'register') { if(catalogError)throw new Error(catalogError); const name = document.querySelector<HTMLInputElement>('#player-name')!.value.trim(); if (name !== suggestedName && (name.length < 4 || name.length > 6)) throw new Error('名前は4〜6文字で入力してください'); draft = createGameSave(crypto.getRandomValues(new Uint32Array(1))[0], name, {campaign:true,floorDefinitions:floorCatalog,partyQuests:'STANDARD'}); screen = 'scout'; return; }
  if (action === 'reroll-ally') { const a = draft!.inventory.allies[Number(value)]; a.actor.name = SyllableNameGenerator.generateCharacterName(nameRng, a.actor.role as 'DPS' | 'TANK' | 'HEAL', [draft!.profile.playerName, ...draft!.inventory.allies.map(x => x.actor.name)]); return; }
  if (action === 'confirm-party') { game = new GameRuntime(draft!, store); connectNarrative(game); game.events.emit('ON_GAME_INITIALIZED', { accountId: draft!.profile.accountId }); game.events.emit('ON_TAVERN_SCOUT_INIT', { masterSeed: draft!.profile.masterSeed, floor: 1 }); screen = 'town'; notice(game.narrative.arrival()); await game.persist(); return; }
  const g = game!;
  if(action.startsWith('cloud-')){
    if(['cloud-connect','cloud-local','cloud-remote','cloud-backup'].includes(action)&&(!g.atTown||g.combat))throw new Error('Return to town before restoring cloud data');
    if(action==='cloud-connect'){await cloud.configure(document.querySelector<HTMLInputElement>('#cloud-endpoint')!.value.trim(),document.querySelector<HTMLInputElement>('#cloud-token')!.value.trim());await g.persist('ON_TOWN_ENTER');await cloud.flush();}
    if(action==='cloud-retry'){if(g.atTown&&!g.combat)await g.persist('ON_TOWN_ENTER');await cloud.flush();}
    if(action==='cloud-inspect')await cloud.inspectRemote();
    if(action==='cloud-disconnect')await cloud.disconnect();
    if(action==='cloud-local')await cloud.chooseLocal(g.save);
    if(action==='cloud-remote'||action==='cloud-backup'){const restored=action==='cloud-remote'?await cloud.chooseRemote():await cloud.restoreBackup();game=new GameRuntime(restored,store);connectNarrative(game);screen='town';townTab='cloud';}
    cloudStatus=await cloud.status();return;
  }
  switch (action) {
    case 'counter-support':g.setCounterSupport(value==='1');break;
    case 'move-floor':g.moveFloor(Number(document.querySelector<HTMLSelectElement>('#return-floor')!.value));questLastReportId=undefined;notice(`第${g.floor}層の街へ移動した`);break;
    case 'quest-accept':g.acceptQuest(value);notice('パーティーで依頼を受注した');break;
    case 'quest-claim': {const result=g.claimQuest(value);questLastReportId=result.quest.id;notice('依頼を報告し、手帳へ記録を残した');break;}
    case 'campaign-enable':g.enableCampaign();notice('この層から長編の依頼に参加した');break;
    case 'claim-quest-supplies':notice(`浄化薬 ${g.claimMilestoneSupplies()}個を受け取った`);break;
    case 'prepare-trial': g.prepareAuthorityTrial(trialSubId??g.save.profile.authorityTrial?.subItemId??'EMPTY');notice('権能候補を準備した');break;
    case 'buy-trial-map':g.purchaseAuthorityMap();notice('秘匿道標を購入した');break;
    case 'start-trial':g.startAuthorityTrial();screen='combat';break;
    case 'abandon-trial':g.abandonAuthorityTrial();screen='town';notice(g.message);break;
    case 'buy-shield':g.purchaseShield(value);notice('盾を購入した');break;
    case 'equip-offhand':g.equipOffHand(value);break;
    case 'navigate': screen = value; if (value === 'town') townTab = 'hub'; break;
    case 'town-tab': screen = 'town'; townTab = value; break;
    case 'spot': if (value === '0') screen = 'town'; else { g.startSpot(SPOTS[Number(value)]); screen = 'explore';notice(g.message); } break;
    case 'shortcut': g.startSpot(SPOTS[5], Number(value)); screen = 'explore'; break;
    case 'cook': g.cook(value as MealGrade); screen = 'explore'; notice(g.message); break;
    case 'buy-intel': g.purchaseIntel(value); notice('階層情報を購入した'); break;
    case 'buy-potion': g.purchasePotion(value as 'hp' | 'cleanse'); break;
    case 'recover': g.recover(value); notice('未回収の武具を一括で引き取った'); break;
    case 'chest': g.resolveChest(value as 'DISARM' | 'OPEN'); screen = 'explore'; notice(g.message); break;
    case 'story-older': storyPage++;break;
    case 'story-newer': storyPage=Math.max(0,storyPage-1);break;
    case 'lore-older': lorePage++;break;
    case 'lore-newer': lorePage=Math.max(0,lorePage-1);break;
    case 'talk': notice(g.narrative.dialogue(value as 'DPS'|'TANK'|'HEAL'));break;
    case 'item-lore': selectedLoreId=value;notice(g.narrative.weaponLore(value));break;
    case 'close-lore': selectedLoreId=undefined;break;
    case 'node': g.chooseNode(Number(value)); screen = 'explore'; notice(g.message); break;
    case 'boss': g.startBoss(); screen = 'combat'; notice(g.narrative.lastText); break;
    case 'skill': g.advance({kind:'SKILL',skillId:value,targetRow});if(!g.combat){screen=g.atTown?'town':'explore';notice(g.message);}break;
    case 'act': g.advance({ kind: value as AllyAction['kind'] }); if (!g.combat) { screen = g.atTown ? 'town' : 'explore'; notice(g.message); } break;
    case 'wait': g.advance(); break;
    case 'cleanse': g.advance({ kind: 'CLEANSE', targetId: 'PLAYER' }); break;
    case 'potion': g.advance({ kind: 'POTION', targetId: 'PLAYER' }); break;
    case 'target': if(g.combat){g.combat.targetId=value;targetRow=g.combat.rules?.state.targets.find(t=>t.id===value)?.row??g.combat.enemy.definition.row??'FRONT';}break;
    case 'switch': g.switch(); if (!g.combat) screen = 'explore'; break;
    case 'return': { const result = g.returnToTown(); notice(result.banner.join(' / ') || '街へ帰還。全員のHP/SPが回復した'); screen = 'town'; await g.persist('ON_TOWN_ENTER'); break; }
    case 'next-floor': g.moveFloor(g.floor + 1); screen = 'town'; notice(g.narrative.lastText); break;
    case 'imprint': { const inv = g.save.inventory; const recipe = g.market.recipes[Number(value)]; Forge.imprint(smithWeapon(), recipe, inv.playerSoulInventory, inv.playerWallet, g.ownedPlayerWeapons()); notice('刻印が武器へ宿った'); break; }
    case 'upgrade': notice(Forge.upgrade(smithWeapon(), g.save.inventory.playerWallet, g.random) ? '鍛冶強化に成功した' : '強化は失敗。武器の強化値は維持された'); break;
    case 'refine': Forge.refineUpperOre(g.save.inventory.playerWallet, value as 'midOre' | 'highOre', 1); break;
    case 'equip': g.equip(value);equipmentPreviewId=value;notice('主武器を装備しました');break;
    case 'sell-weapon':notice(`${g.sellWeapon(value)} Colで売却した`);break;
    case 'buy': { const item = CardinalTownEconomyGenerator.generateTownMarketAndRecipes(g.floor, g.state.milestoneFlags, g.save.profile.masterSeed).stock.find(w => w.id === value)!; g.purchase(item); notice('購入した武器は装備画面で持ち替えられます'); break; }
    case 'stat': g.allocateStat(value as 'STR' | 'VIT' | 'AGI' | 'DEX'); break;
    case 'sell-map': notice(`地図の売却額 ${g.progression.sellMap()} Col`); break;
    case 'rumor': notice(provider.generateRumor(g.textContext(), { ...g.state, recentTextRingBuffer: g.save.profile.recentTextRingBuffer }, g.random)); break;
    case 'extract': Forge.extract(labWeapon(), Number(value)); break;
    case 'expand': Forge.expandSocket(labWeapon(), g.save.inventory.playerWallet); break;
    case 'socket': case 'limit': case 'salvage': { const inv = g.save.inventory, soul = inv.playerSoulInventory.find(s => s.id === value)!; if (action === 'socket') g.socketSoul(labWeapon().id,soul.id); if (action === 'limit') { if (soul.grade === 'BOSS_UNIQUE_SOUL') Forge.limitBreak(soul, inv.playerWallet); else { const weapons = g.ownedPlayerWeapons(); const donor = inv.playerSoulInventory.find(d => d !== soul && d.monsterId === soul.monsterId && d.rank === soul.rank && !weapons.some(w => w.sockets.includes(d.id))); if (!donor) throw new Error('同種・同ランクの未装着魂が不足しています'); Forge.fuse(soul, donor, inv.playerSoulInventory, inv.playerWallet, weapons); } } if (action === 'salvage') Forge.salvage(soul, inv.playerSoulInventory, inv.playerWallet, g.ownedPlayerWeapons()); break; }
  }
  if (!g.combat && g.atTown) g.refreshEquipment();
  await g.persist(g.state.bossRoomState === 2 && action === 'act' ? 'ON_FLOOR_BOSS_VICTORY' : undefined);
}
document.addEventListener('click',event=>{
 if(busy||!game?.atTown||game.combat||screen!=='town')return;const target=(event.target as Element).closest<HTMLButtonElement>('[data-prep-actor],[data-prep-slot],[data-prep-assign],[data-equipment-preview],[data-equipment-forge]');if(!target||target.disabled)return;
 if(target.dataset.prepActor){preparationActor=target.dataset.prepActor;preparationAnnouncement='';}
 if(target.dataset.prepSlot!==undefined){preparationSlot=Number(target.dataset.prepSlot);preparationAnnouncement='';}
 if(target.dataset.prepAssign&&quickSkills.assign(game,preparationSlot,target.dataset.prepAssign)){preparationAnnouncement=`${SwordRules.find(target.dataset.prepAssign)!.nameJa}を枠${preparationSlot+1}に登録しました。`;document.querySelector('#status-message')!.textContent=preparationAnnouncement;}
 if(target.dataset.equipmentPreview)equipmentPreviewId=target.dataset.equipmentPreview;
 if(target.dataset.equipmentForge){smithWeaponId=target.dataset.equipmentForge;townTab='forge';}
 render();if(target.dataset.equipmentPreview){const preview=stage.querySelector<HTMLElement>('.gear-showcase');preview?.focus({preventScroll:true});preview?.scrollIntoView({block:'start'});}
});
function setBattleModal(open:boolean){stage.querySelectorAll<HTMLElement>('.battle-screen> :not(.battle-deck):not(.battle-sheet-scrim)').forEach(el=>el.inert=open);consoleZone.inert=open;}
function selectBattleTab(tab:BattleTab,focus=false){
 setBattleModal(true);
 closeSkillDetails();
 if(battleSheetOpen)stage.querySelectorAll<HTMLElement>('.battle-panel:not([hidden])').forEach(panel=>battlePanelOffsets.set(panel.id,panel.scrollTop));battleTab=tab;battleSheetOpen=true;document.querySelector<HTMLElement>('#app-viewport')!.dataset.command='open';const deck=stage.querySelector<HTMLElement>('.battle-deck');if(!deck)return;deck.hidden=false;deck.dataset.battleTab=tab;const title=deck.querySelector('#battle-sheet-heading');if(title)title.textContent=BATTLE_TITLES[tab];stage.querySelector<HTMLButtonElement>('.battle-sheet-scrim')!.hidden=false;
 deck.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach(button=>{const selected=button.dataset.battleTab===tab;button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;if(selected&&focus)button.focus();});
 deck.querySelectorAll<HTMLElement>('[role="tabpanel"]').forEach(panel=>{panel.hidden=panel.id!==`battle-panel-${tab}`;if(!panel.hidden)panel.scrollTop=battlePanelOffsets.get(panel.id)??panel.scrollTop;});
}
function closeSkillDetails(focus=false){
 const deck=stage.querySelector<HTMLElement>('.battle-deck');if(!deck?.dataset.detail)return;delete deck.dataset.detail;deck.querySelector('.battle-detail')?.remove();const heading=deck.querySelector('#battle-sheet-heading');if(heading)heading.textContent=BATTLE_TITLES[battleTab];const panel=deck.querySelector<HTMLElement>('#battle-panel-skills');if(panel)panel.scrollTop=battlePanelOffsets.get(panel.id)??0;if(focus){const control=battleDetailReturn?document.querySelector<HTMLButtonElement>(battleDetailReturn):null;(control?.offsetParent?control:deck.querySelector<HTMLButtonElement>('[aria-selected="true"]'))?.focus();}battleDetailStandalone=false;
}
function openBattleDetail(details:{title:string;html:string},returnSelector:string,standalone=false){
 const panel=stage.querySelector<HTMLElement>('#battle-panel-skills');if(panel)battlePanelOffsets.set(panel.id,panel.scrollTop);if(!battleSheetOpen)selectBattleTab('skills');closeSkillDetails();const deck=stage.querySelector<HTMLElement>('.battle-deck');if(!deck)return;deck.dataset.detail='open';deck.insertAdjacentHTML('beforeend',details.html);deck.querySelector('#battle-sheet-heading')!.textContent=details.title;battleDetailReturn=returnSelector;battleDetailStandalone=standalone;(deck.querySelector<HTMLButtonElement>('[data-skill-back]')??deck.querySelector<HTMLButtonElement>('[data-battle-close]'))?.focus();
}
function showQuickInfo(id:string,selector:string){if(!game?.combat)return;const details=battleSkillDetails(game,id,targetRow);if(!details)return;const standalone=!battleSheetOpen;if(standalone)battleReturnSelector=selector;openBattleDetail(details,selector,standalone);}
function refreshQuickEditor(selector:string){const deck=stage.querySelector<HTMLElement>('.battle-deck');deck?.querySelector('.battle-detail')?.remove();deck?.insertAdjacentHTML('beforeend',battleQuickEditor(game!,quickSkills,quickEditSlot));deck?.querySelector<HTMLButtonElement>(selector)?.focus();}
document.addEventListener('click',event=>{
 if(busy)return;const el=event.target as Element,back=el.closest('[data-skill-back]');if(back){closeSkillDetails(true);return;}
 const info=el.closest<HTMLButtonElement>('[data-skill-info],[data-quick-info]');if(info){const id=info.dataset.skillInfo??info.dataset.quickInfo!;showQuickInfo(id,`[${info.dataset.skillInfo?'data-skill-info':'data-quick-info'}="${CSS.escape(id)}"]`);return;}
 const edit=el.closest<HTMLButtonElement>('[data-quick-open]');if(edit&&game?.combat&&!game.combat.legacySkills){const standalone=!battleSheetOpen,selector=edit.id?`#${edit.id}`:`[data-quick-open="${edit.dataset.quickOpen}"]`;if(standalone)battleReturnSelector=selector;quickEditSlot=0;openBattleDetail({title:'常用スキル',html:battleQuickEditor(game,quickSkills,quickEditSlot)},selector,standalone);return;}
 const slot=el.closest<HTMLButtonElement>('[data-quick-slot]');if(slot){quickEditSlot=Number(slot.dataset.quickSlot);refreshQuickEditor(`[data-quick-slot="${quickEditSlot}"]`);return;}
 const assign=el.closest<HTMLButtonElement>('[data-quick-assign]');if(assign&&game?.combat){quickSkills.assign(game,quickEditSlot,assign.dataset.quickAssign!);navigation();refreshQuickEditor(`[data-quick-assign="${CSS.escape(assign.dataset.quickAssign!)}"]`);return;}
 const inspect=el.closest<HTMLButtonElement>('[data-battle-inspect]');if(inspect&&game?.combat){const details=battleInspector(game,inspect.dataset.battleInspect!);if(details){const selector=`[data-battle-inspect="${CSS.escape(inspect.dataset.battleInspect!)}"]`,standalone=!battleSheetOpen;if(standalone)battleReturnSelector=selector;openBattleDetail(details,selector,standalone);}}
});
function closeBattleSheet(focus=false){setBattleModal(false);closeSkillDetails();if(battleSheetOpen)battlePanelOffsets=new Map(Array.from(stage.querySelectorAll<HTMLElement>('.battle-panel'),panel=>[panel.id,panel.scrollTop]));battleSheetOpen=false;document.querySelector<HTMLElement>('#app-viewport')!.dataset.command='closed';const deck=stage.querySelector<HTMLElement>('.battle-deck');if(deck)deck.hidden=true;const scrim=stage.querySelector<HTMLButtonElement>('.battle-sheet-scrim');if(scrim)scrim.hidden=true;if(focus)document.querySelector<HTMLButtonElement>(battleReturnSelector||(battleReturnTarget?'[data-battle-target-open]':`[data-battle-open="${battleOpener}"]`))?.focus();}
document.addEventListener('click',event=>{const open=(event.target as Element).closest<HTMLButtonElement>('[data-battle-open]'),close=(event.target as Element).closest('[data-battle-close]');if(busy)return;if(open){battleReturnTarget=false;battleOpener=open.dataset.battleOpen as BattleTab;battleReturnSelector=`[data-battle-open="${battleOpener}"]`;selectBattleTab(battleOpener);stage.querySelector<HTMLButtonElement>('.battle-sheet-title button')?.focus();}if(close)closeBattleSheet(true);});
document.addEventListener('click',event=>{if(!busy&&(event.target as Element).closest('[data-battle-target-open]')){battleReturnTarget=true;battleReturnSelector='[data-battle-target-open]';battleOpener='skills';selectBattleTab('skills');stage.querySelector<HTMLButtonElement>('.battle-targets button[aria-pressed="true"]')?.focus();}});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&battleSheetOpen&&!busy){event.preventDefault();if(stage.querySelector<HTMLElement>('.battle-deck')?.dataset.detail&&!battleDetailStandalone)closeSkillDetails(true);else closeBattleSheet(true);}});
document.addEventListener('pointerdown',event=>{cancelQuickHold();const quick=(event.target as Element).closest<HTMLButtonElement>('[data-quick-cast]');if(!quick||quick.disabled||busy)return;quickHoldPoint=[event.clientX,event.clientY];quickHold=setTimeout(()=>{suppressQuickClick=true;showQuickInfo(quick.dataset.quickCast!,`#${quick.id}`);cancelQuickHold();},450);});
document.addEventListener('pointermove',event=>{if(quickHoldPoint&&Math.hypot(event.clientX-quickHoldPoint[0],event.clientY-quickHoldPoint[1])>8)cancelQuickHold();});
document.addEventListener('pointerup',()=>{cancelQuickHold();setTimeout(()=>suppressQuickClick=false,40);});
document.addEventListener('pointercancel',()=>{cancelQuickHold();suppressQuickClick=false;});
document.addEventListener('click',event=>{if(suppressQuickClick){event.preventDefault();event.stopImmediatePropagation();suppressQuickClick=false;}},true);
document.addEventListener('click',event=>{const tab=(event.target as Element).closest<HTMLButtonElement>('button[data-battle-tab]');if(tab&&!busy)selectBattleTab(tab.dataset.battleTab as BattleTab);});
document.addEventListener('keydown',event=>{if(event.key!=='Tab'||!battleSheetOpen)return;const controls=Array.from(stage.querySelectorAll<HTMLElement>('.battle-deck button:not(:disabled),.battle-deck select:not(:disabled),.battle-deck [tabindex="0"]')).filter(el=>el.offsetParent!==null&&el.tabIndex>=0);if(!controls.length)return;const first=controls[0],last=controls[controls.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}});
document.addEventListener('keydown',event=>{const tab=(event.target as Element).closest<HTMLButtonElement>('button[data-battle-tab]');if(!tab||busy)return;const tabs:BattleTab[]=['skills','items','tactics','log'],index=tabs.indexOf(battleTab);let next:number|undefined;if(event.key==='ArrowRight')next=(index+1)%4;if(event.key==='ArrowLeft')next=(index+3)%4;if(event.key==='Home')next=0;if(event.key==='End')next=3;if(next!==undefined){event.preventDefault();selectBattleTab(tabs[next],true);}});
function battleCommandFeedback(action:string,value:string,button:HTMLButtonElement){
 const labels:Record<string,string>={...LEGACY_SKILLS,NORMAL:'通常攻撃',PARRY:'受け流し',GUARD:'防御',SOUL:'ソウル解放'};
 const name=action==='skill'?SwordRules.find(value)?.nameJa:action==='act'?labels[value]??button.getAttribute('aria-label'):({switch:button.getAttribute('aria-label'),wait:'次の行動へ',potion:'回復薬',cleanse:'万能薬'} as Record<string,string|null>)[action];
 if(!name)return;consoleZone.dataset.feedback='pending';consoleZone.querySelector('[data-command-name]')!.textContent=name;consoleZone.querySelector('[data-command-phase]')!.textContent='選択しました';
 consoleZone.querySelectorAll<HTMLButtonElement>('button').forEach(control=>{const same=action==='skill'?control.dataset.quickCast===value:control.dataset.quickLegacy===value||control.dataset.action===action&&control.dataset.value===value;if(same){control.dataset.committed='true';control.closest<HTMLElement>('.quick-entry')?.setAttribute('data-committed','true');}});
}
document.addEventListener('click', async event => {
  const target = (event.target as Element).closest<HTMLButtonElement>('button[data-action],button[data-quick-cast],button[data-quick-legacy]'); if (!target || target.disabled || busy) return;
  beginAction();
  stage.setAttribute('aria-busy', 'true');
  const journal=battleJournal,combat=game?.combat,action=target.dataset.quickCast?'skill':target.dataset.quickLegacy?'act':target.dataset.action!,value=target.dataset.quickCast??target.dataset.quickLegacy??target.dataset.value??'';
  const planned:PresentationAction|undefined=action==='act'?{kind:value as PresentationAction['kind']}:action==='skill'?{kind:'SKILL',skillId:value}:undefined;
  if(combat&&screen!=='world'){battleCommandFeedback(action,value,target);journal?.begin(combat,planned);if(['act','skill','potion','cleanse','switch','wait','abandon-trial'].includes(action))closeBattleSheet();}
  try { await handle(action,value);const batch=journal?.finish();if(consoleZone.dataset.feedback){consoleZone.dataset.feedback='playing';consoleZone.querySelector('[data-command-phase]')!.textContent='実行中';}await liveBattle.play(batch); } catch (error) { journal?.cancel();notice(error instanceof Error ? error.message : String(error)); }
  finally { busy = false; render(); }
});
document.addEventListener('change',async event=>{const target=event.target as HTMLInputElement;if(target.id!=='local-save-file'||!target.files?.[0]||busy)return;beginAction();try{if(screen!=='recovery'&&game&&(!game.atTown||game.combat))throw new Error('街へ帰還してから読み込んでください');if(target.files[0].size>32*1024*1024)throw new Error('保存ファイルは32MB以内にしてください');await useLocalSave(await store.importLocalSave(await target.files[0].text()));notice('現在の端末保存を保管し、ファイルの進行を採用しました');}catch(error){notice(error instanceof Error?error.message:String(error));}finally{busy=false;render();}});
document.addEventListener('change', async event => {const id=(event.target as Element).id;if(id==='skill-tier'){skillTierFilter=Number((event.target as HTMLSelectElement).value);render();}if(id==='skillbook-weapon'){bookWeapon=(event.target as HTMLSelectElement).value as typeof bookWeapon;render();}if(id==='smith-weapon'){smithWeaponId=(event.target as HTMLSelectElement).value;render();}if(id==='trial-sub'){trialSubId=(event.target as HTMLSelectElement).value;render();}if(id==='lab-weapon'){labWeaponId=(event.target as HTMLSelectElement).value;render();} if(id==='target-row'&&!busy){targetRow=(event.target as HTMLSelectElement).value as 'FRONT'|'BACK';render();} if ((event.target as Element).id === 'stance-select') { if(busy)return;beginAction();try{game!.changeStance((event.target as HTMLSelectElement).value as TacticsStance);await game!.persist();}catch(error){notice(error instanceof Error?error.message:String(error));}finally{busy=false;render();} } });
cloud.onChange=()=>{void cloud.status().then(status=>{const changed=JSON.stringify(cloudStatus)!==JSON.stringify(status);cloudStatus=status;if(changed&&screen==='town'&&townTab==='cloud'&&!busy&&!(document.activeElement instanceof HTMLInputElement))render();}).catch(()=>{});};
window.addEventListener('online',()=>{if(!['recovery','local-conflict'].includes(screen))void cloud.flush();});
async function boot() {try{cloudStatus=await cloud.status();}catch{notice('同期設定を読み込めませんでした');}try{for(let floor=1;floor<=10;floor++){const response=await fetch('/floors/floor_'+String(floor).padStart(3,'0')+'_manifest.json');if(response.status===404)continue;if(!response.ok)throw new Error('階層データを読み込めませんでした');floorCatalog.push(AuthoredFloorResolver.fromPackage(await response.json()));}}catch(error){catalogError=error instanceof Error?error.message:String(error);notice(catalogError);}try{await useLocalSave(await store.load());}catch(error){screen='recovery';notice(error instanceof Error?error.message:'保存データを読み込めませんでした');}try{const saved=await worldStore.load();worldAvailable=!!saved;if(saved&&sessionStorage.getItem('necromance-world-active')==='1')activateWorld(saved);}catch(error){worldError=error instanceof Error?error.message:String(error);}render();}
document.addEventListener('change',async event=>{
 const target=event.target as HTMLInputElement;if(target.id!=='floor-package-file'||!target.files?.[0]||busy)return;beginAction();
 try{if(!game)throw new Error('街で読み込んでください');if(target.files[0].size>32*1024*1024)throw new Error('階層パックが大きすぎます');const definition=game.installFloorPackage(JSON.parse(await target.files[0].text()));connectNarrative(game);await game.persist();notice('第'+definition.floor+'層のパックを読み込みました');}
 catch(error){notice(error instanceof Error?error.message:String(error));}finally{busy=false;render();}
});
function worldEntry(){return `<div class="panel"><h2>冒険者たちと歩く競争世界</h2><p>4組のCPUパーティーも探索・育成・攻略を進めます。依頼は各パーティーで受注し、階層主の初討伐を競います。個人攻略の保存はそのまま残ります。</p>${button(worldAvailable?'競争世界を再開する':'生成した四人で競争世界を始める','world-open','',!!worldError,'full primary')}${worldError?`<p class="error">${esc(worldError)}</p>${button('世界の保存原本を退避','world-export-original')}<label>世界の保存を復元<input id="world-save-file" type="file" accept="application/json,.json" /></label>`:''}</div>`;}
function worldModeFlag(active:boolean){try{if(active)sessionStorage.setItem('necromance-world-active','1');else sessionStorage.removeItem('necromance-world-active');}catch{}}
function activateWorld(save:WorldSaveV3){
  world=new WorldRuntime(save,next=>worldStore.persist(next));worldAvailable=true;worldError='';worldReading=false;screen='world';lastWorldTime=performance.now();
  if(document.hidden)world.pause('HIDDEN');worldModeFlag(true);
}
function downloadWorld(value:unknown){const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='necromance-world.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function handleWorld(action:string,value:string){
  if(action==='world-open'){
    const saved=await worldStore.load();
    if(saved)activateWorld(saved);
    else{if(catalogError)throw new Error(catalogError);const initial=createWorldSave(crypto.getRandomValues(new Uint32Array(1))[0],{floorDefinitions:floorCatalog});await worldStore.persist(initial);activateWorld(initial);}
    return;
  }
  if(action==='world-export-original'){downloadWorld((await worldAdapter.inspect?.(true))?.data);return;}
  const current=world;if(!current)throw new Error('競争世界を開いてください');
  switch(action){
    case'world-pause':if(current.pauseReasons.includes('MANUAL'))current.resume('MANUAL');else current.pause('MANUAL');lastWorldTime=performance.now();return;
    case'world-reading':worldReading=!worldReading;if(worldReading)current.pause('NARRATIVE');else current.resume('NARRATIVE');lastWorldTime=performance.now();return;
    case'world-exit':current.pause('MANUAL');world=undefined;worldReading=false;worldModeFlag(false);screen=game?'town':'registration';return;
    case'world-export':downloadWorld(current.snapshot());return;
    case'world-retry':await current.retrySave();lastWorldTime=performance.now();return;
    case'world-reload':{const saved=await worldStore.load();if(!saved)throw new Error('世界の保存がありません');activateWorld(saved);return;}
    case'world-command':case'world-move-floor':{
      const snapshot=current.snapshot(),party=snapshot.parties[snapshot.humanPartyId];
      const command=action==='world-move-floor'?{kind:'MOVE_FLOOR',floor:Number(document.querySelector<HTMLSelectElement>('#world-floor')!.value)} as WorldCommand:JSON.parse(value) as WorldCommand;
      try{const receipt=await current.dispatch({worldId:current.worldId,partyId:party.id,clientCommandId:crypto.randomUUID(),expectedRevision:current.revision,expectedPartyActionSeq:party.actionSeq,command});notice(receipt.status==='SETTLED'?'行動を完了しました。':'行動を始めました。');}
      catch(error){const messages:Record<string,string>={BUSY:'行動が終わるまで待ってください。',BOSS_BUSY:'別のパーティーが階層主に挑戦しています。',TARGET_UNAVAILABLE:'今はその行動を選べません。',PARTY_GATE_INCOMPLETE:'私たち自身の決戦準備が残っています。',INSUFFICIENT_ASSETS:'必要な資産が足りません。',QUEST_LIMIT:'受注中の依頼を先に報告してください。',STALE_PARTY_ACTION:'状況が変わりました。行動を選び直してください。'};throw new Error(messages[(error as{code:string}).code]??(error instanceof Error?error.message:String(error)));}
      return;
    }
  }
}
document.addEventListener('visibilitychange',()=>{lastWorldTime=performance.now();if(document.hidden)world?.pause('HIDDEN');else world?.resume('HIDDEN');});
document.addEventListener('click',event=>{if((event.target as Element)?.id==='world-save-file')world?.pause('SETTINGS');});
document.addEventListener('cancel',event=>{if((event.target as Element)?.id==='world-save-file'){world?.resume('SETTINGS');lastWorldTime=performance.now();}},true);
document.addEventListener('change',async event=>{
  const target=event.target as HTMLInputElement;if(target.id!=='world-save-file'||!target.files?.[0]||busy)return;beginAction();
  try{if(target.files[0].size>CardinalWorldRules.rules.world.maxLocalBytes)throw new Error('世界の保存ファイルが大きすぎます');const restored=await worldStore.replace(JSON.parse(await target.files[0].text()));activateWorld(restored);notice('元の保存を保管し、世界を復元しました。');}
  catch(error){notice(error instanceof Error?error.message:String(error));}
  finally{world?.resume('SETTINGS');lastWorldTime=performance.now();busy=false;render();}
});
setInterval(()=>{
  const now=performance.now(),delta=Math.floor(now-lastWorldTime);lastWorldTime+=delta;
  const current=world;if(!current||screen!=='world'||busy||worldPulseBusy||current.paused)return;
  worldPulseBusy=true;
  void current.advanceForeground(delta).then(()=>{if(current===world&&!busy&&!worldReading&&!(document.activeElement instanceof HTMLInputElement)&&!(document.activeElement instanceof HTMLSelectElement))render();}).catch(error=>{notice(error instanceof Error?error.message:String(error));if(current===world&&!busy)render();}).finally(()=>{worldPulseBusy=false;});
},250);
void boot();
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js').then(registration=>{
    const waiting=()=>{if(registration.waiting&&navigator.serviceWorker.controller){updateReady=true;if(!busy)render();}};
    waiting();registration.addEventListener('updatefound',()=>registration.installing?.addEventListener('statechange',waiting));
  }).catch(()=>notice('オフライン起動の準備ができませんでした。通信がある状態で開き直してください'));
}
