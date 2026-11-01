import {preparationContinuation,equipmentReceipt,departureButton,returnRecordButton,type EquipmentReceipt} from './TownPreparationFlow.js';
import {defaultWeaponView,defaultSoulView,updateWeaponView,updateSoulView} from './InventoryView.js';
import {soulLabScreen,soulLabConsole,labQuote,expansionQuote,labWeapon,type LabMode,type LabReceipt} from './SoulLabScreen.js';
import {shopScreen,shopConsole,shopQuote,type ShopSection,type ShopReceipt} from './ShopScreen.js';
import {forgeScreen,forgeConsole,type ForgeFeedback} from './ForgeScreen.js';
import {ReturnReports,type ReturnReport} from './ReturnReports.js';
import {returnReportScreen} from './ReturnReportScreen.js';
import {BattleResults} from './BattleResults.js';
import {battleResultScreen,battleResultConsole} from './BattleResultScreen.js';
import {explorationScreen,explorationConsole} from './ExplorationScreen.js';
import {floorMap,floorMapConsole,mapDestination} from './FloorMap.js';
import {townHub} from './TownHub.js';
import {partyPreparation,equipmentPreparation,equipmentConsole} from './PreparationScreen.js';
import {mountPreparationPortraits} from './renderer/PreparationPortrait.js';
import {uiButton,uiIcon} from './UIPrimitives.js';
import {BattleQuickSkills} from './BattleQuickSkills.js';
import {journalScreen} from './JournalScreen.js';
import {battleCommandFallback} from './BattleCommandFocus.js';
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
import './town.css';
import './floor-map.css';
import './exploration.css';
import './battle-result.css';
import './return-report.css';
import './forge.css';
import './shop.css';
import './soul-lab.css';
import './inventory.css';
import './town-flow.css';
import './journey.css';
import { bindText, CardinalFloorQuestGenerator, CardinalSwordSkillRules as SwordRules, CardinalSkillMasteryRules as MasteryRules, CardinalFloorScaler, CardinalQuestAndTrialGenerator, HybridCardinalTextProvider, TIER1_STORIES, SeededPRNG, SyllableNameGenerator, SPOTS, skills, CardinalProgressionRules, CardinalEconomyRules as Economy, type MealGrade, CardinalTelemetryRules as TelemetryRules } from '@necromance/cardinal-engine';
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
let preparationActor='PLAYER',preparationSlot=0,preparationAnnouncement='',preparationWeaponId:string|undefined;
let selectedLoreId:string|undefined;
let forgeFeedback:ForgeFeedback|undefined;
let labMode:LabMode='socket',labSoulId:string|undefined,labReceipt:LabReceipt|undefined,labConfirmId:string|undefined;
let shopSection:ShopSection='weapons',shopItemId:string|undefined,shopReceipt:ShopReceipt|undefined,shopConfirmId:string|undefined;
let disconnectNarrative=()=>{};
let questLastReportId:string|undefined;
let trialSubId:string|undefined;
type PreparationRoute='equipment'|'forge'|'lab';
interface PreparationVisit {route:PreparationRoute;mode:LabMode;soulId?:string}
let preparationScope='',preparationHistory:PreparationVisit[]=[];
let weaponView=defaultWeaponView(),soulView=defaultSoulView();
let townReturnContext:{scope:string;report:ReturnReport}|undefined,returnFromPreparation=false,equippedReceipt:EquipmentReceipt|undefined;
interface DepartureBack {route:PreparationRoute|'return'|'shop';weaponId?:string;history:PreparationVisit[];origin:boolean;mode:LabMode;soulId?:string;shop:ShopSection;itemId?:string}
let departureBack:DepartureBack|undefined;
interface JournalOrigin {scope:string;screen:string;townTab:string;label:string;scroll:number;focus:string;panels:string[];details:number[];weaponId?:string;history:PreparationVisit[];origin:boolean;mode:LabMode;soulId?:string;weaponView:typeof weaponView;soulView:typeof soulView;shop:ShopSection;itemId?:string;mapSelection:number;mapContext?:string;departure?:DepartureBack}
let journalOrigin:JournalOrigin|undefined;
const journalScope=()=>`${townFlowScope()}/${game?.save.run.activeSpotId??''}`;
function rememberJournalOrigin(){
 if(screen==='journal')return;const active=actionFocus??document.activeElement as HTMLElement|null;
 const label=screen==='explore'?'探索へ戻る':screen==='map'?'地図へ戻る':screen==='lab'?'ソウルラボへ戻る':({party:'編成へ戻る',equipment:'装備へ戻る',forge:'鍛冶へ戻る',shop:'武具店へ戻る',quests:'依頼へ戻る'} as Record<string,string>)[townTab]??'主街へ戻る';
 journalOrigin={scope:journalScope(),screen,townTab,label,scroll:stage.scrollTop,focus:active?.id?`#${CSS.escape(active.id)}`:'[data-action="navigate"][data-value="journal"]',panels:Array.from(stage.querySelectorAll<HTMLElement>('[data-inventory-panel]:not([hidden])')).map(e=>e.id),details:Array.from(stage.querySelectorAll('details')).flatMap((e,n)=>e.open?[n]:[]),weaponId:preparationWeaponId,history:structuredClone(preparationHistory),origin:returnFromPreparation,mode:labMode,soulId:labSoulId,weaponView:structuredClone(weaponView),soulView:structuredClone(soulView),shop:shopSection,itemId:shopItemId,mapSelection,mapContext,departure:structuredClone(departureBack)};
}
function townFlowScope(){return game?`${game.save.profile.accountId}/${game.save.profile.masterSeed}/${game.floor}`:'';}
function currentTownReturn(){return game?.atTown&&!game.combat&&townReturnContext?.scope===townFlowScope()?townReturnContext.report:undefined;}
function syncTownFlow(){if(!game?.atTown||game.combat||townReturnContext?.scope!==townFlowScope())townReturnContext=undefined;if(!game?.atTown||game.combat||screen!=='map')departureBack=undefined;if(screen==='return-history'&&!currentTownReturn()){screen='town';townTab='hub';}}
function flowMapBack(){if(!departureBack)return;const label=departureBack.route==='return'?'帰還報告へ':departureBack.route==='shop'?'補給へ戻る':'支度に戻る';return `<button type="button" class="ui-button" id="flow-map-back" data-town-map-back>${uiIcon('chevron')}<span>${label}</span></button>`;}

function preparationRoute():PreparationRoute|undefined{if(!game?.atTown||game.combat||store.storageIssue?.code==='CONFLICT')return;if(screen==='lab')return 'lab';if(screen==='town'&&(townTab==='equipment'||townTab==='forge'))return townTab;}
function resetPreparationNavigation(){journalOrigin=undefined;preparationScope='';preparationHistory=[];preparationWeaponId=undefined;weaponView=defaultWeaponView();soulView=defaultSoulView();townReturnContext=undefined;departureBack=undefined;equippedReceipt=undefined;returnFromPreparation=false;}
function syncPreparationNavigation(){
 const scope=game?`${game.save.profile.accountId}/${game.save.profile.masterSeed}`:'';
 if(scope!==preparationScope){preparationScope=scope;preparationHistory=[];preparationWeaponId=undefined;weaponView=defaultWeaponView();soulView=defaultSoulView();}
 if(!preparationRoute()){preparationHistory=[];returnFromPreparation=false;return;}
 if(!game!.ownedPlayerWeapons().some(w=>w.id===preparationWeaponId)){preparationWeaponId=game!.save.inventory.playerEquippedWeapon.id;preparationHistory=[];}
}
function preparationBack(){const previous=preparationHistory.at(-1);if(!previous)return returnFromPreparation&&currentTownReturn()?returnRecordButton('flow-return-console','帰還報告へ'):undefined;const name={equipment:'装備',forge:'鍛冶',lab:'ラボ'}[previous.route];return `<button type="button" class="ui-button" id="gear-back" data-gear-back>${uiIcon('chevron')}<span>${name}へ戻る</span></button>`;}
function showPreparation(route:PreparationRoute){screen=route==='lab'?'lab':'town';if(route!=='lab')townTab=route;render();const focus=stage.querySelector<HTMLElement>(route==='equipment'?'.gear-showcase':route==='forge'?'.forge-showcase':labMode==='socket'?'#lab-weapon':'#lab-soul');focus?.focus({preventScroll:true});stage.scrollTop=0;}
function goPreparation(route:PreparationRoute,id:string){
 if(!game?.atTown||game.combat||store.storageIssue?.code==='CONFLICT'||!game.ownedPlayerWeapons().some(w=>w.id===id))return;
 const from=preparationRoute(),earlier=preparationHistory.findIndex(visit=>visit.route===route);
 if(earlier>=0)preparationHistory=preparationHistory.slice(0,earlier);
 else if(from&&from!==route)preparationHistory.push({route:from,mode:labMode,soulId:labSoulId});
 preparationWeaponId=id;forgeFeedback=undefined;labReceipt=undefined;labConfirmId=undefined;
 if(route==='lab'){labMode='socket';labSoulId=undefined;}
 equippedReceipt=undefined;message='';showPreparation(route);
}
const liveBattle=new LiveBattleScene();let battleJournal:CombatPresentationJournal|undefined;
let targetCombat:GameRuntime['combat'];
let battleTab:BattleTab='skills',battleSheetOpen=false,battleOpener:BattleTab='skills',battleReturnTarget=false;
let battlePanelOffsets=new Map<string,number>();
const returnReports=new ReturnReports((()=>{try{return localStorage;}catch{return undefined;}})());
const battleResults=new BattleResults((()=>{try{return localStorage;}catch{return undefined;}})());
const quickSkills=new BattleQuickSkills((()=>{try{return localStorage;}catch{return undefined;}})());
let battleDetailReturn='',battleDetailStandalone=false,battleReturnSelector='',quickEditSlot=0;
let quickHold:ReturnType<typeof setTimeout>|undefined,quickHoldPoint:[number,number]|undefined,suppressQuickClick=false;
function cancelQuickHold(){clearTimeout(quickHold);quickHold=undefined;quickHoldPoint=undefined;}

let targetRow: 'FRONT'|'BACK' = 'FRONT';
let skillTierFilter=0,bookWeapon:Parameters<typeof Art.paperDoll>[0]='SWORD_1H';
let mapSelection=1,mapContext:string|undefined;
let suggestedName = bootstrapClient().playerName;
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
 return{seed:g.save.profile.masterSeed,floor:g.floor,environmentSite:{floor:g.floor,spotId:g.save.run.activeSpotId,names:{floor:g.floor,theme:g.ecosystem.context.theme,spots:g.ecosystem.context.spots}},ruleset:c.skillRulesetVersion,actors,enemySvg:c.mirrorMode?Art.paperDollSvg(c.enemy.weaponType,g.save.inventory.playerEquippedWeapon.floor,'ENEMY',c.enemy.authority?.subEquipment??'EMPTY',player.subFloor,player.identity):Art.enemy(c.enemy.definition,g.save.profile.masterSeed)};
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
  delete consoleZone.dataset.layout;delete consoleZone.dataset.turn;delete consoleZone.dataset.feedback;delete consoleZone.dataset.expedition;
  if(game?.combat){
    const c=game.combat,p=c.party.find(a=>a.role==='PLAYER')!,playerReady=c.nextActor()?.role==='PLAYER';
    consoleZone.dataset.layout='combat';consoleZone.dataset.turn=c.canPlayerParry?'counter':playerReady?'ready':'waiting';consoleZone.setAttribute('aria-label','戦闘コマンド');consoleZone.innerHTML=battleDock(game,quickSkills.slots(game),targetRow);
    return;
  }
  const result=game&&!['world','recovery','local-conflict'].includes(screen)?battleResults.pending(game):undefined;if(game&&result){consoleZone.dataset.layout='result';consoleZone.setAttribute('aria-label','戦闘後の行動');consoleZone.innerHTML=battleResultConsole(game,result);return;}
  if(game?.atTown&&screen==='return-history'){consoleZone.dataset.layout='return-review';consoleZone.setAttribute('aria-label','帰還記録の操作');consoleZone.innerHTML=uiButton('主街','navigate','town',{icon:'chevron'})+departureButton('flow-record-depart');return;}
  if(game?.atTown&&screen==='lab'){consoleZone.dataset.layout='soul-lab';consoleZone.setAttribute('aria-label','ソウルラボの操作');consoleZone.innerHTML=soulLabConsole(game,labMode,preparationWeaponId,labSoulId,preparationBack());return;}
  if(game?.atTown&&screen==='town'&&townTab==='shop'){consoleZone.dataset.layout='shop';consoleZone.setAttribute('aria-label','武具店の操作');consoleZone.innerHTML=shopConsole(game,shopSection,shopItemId,currentTownReturn()?returnRecordButton('flow-return-console','帰還報告へ'):undefined);return;}
  if(game?.atTown&&screen==='town'&&townTab==='forge'){consoleZone.dataset.layout='forge';consoleZone.setAttribute('aria-label','鍛冶の操作');consoleZone.innerHTML=forgeConsole(game,preparationWeaponId,preparationBack());return;}
  if(game?.atTown&&screen==='town'&&townTab==='equipment'){consoleZone.dataset.layout='preparation';consoleZone.setAttribute('aria-label','装備の確定');consoleZone.innerHTML=equipmentConsole(game,preparationWeaponId,preparationBack());return;}
  if(game&&screen==='map'){consoleZone.dataset.layout='map';consoleZone.setAttribute('aria-label','行き先の確定');consoleZone.innerHTML=floorMapConsole(game,mapSelection,flowMapBack());return;}
  if(game&&screen==='explore'){consoleZone.dataset.layout='exploration';consoleZone.dataset.expedition=game.atTown?'town':'away';consoleZone.setAttribute('aria-label','探索の操作');consoleZone.innerHTML=explorationConsole(game);return;}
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
function mapScreen(){const g=game!;const context=`${g.save.profile.masterSeed}/${g.floor}/${g.save.run.activeSpotId}`;if(mapContext!==context){mapContext=context;mapSelection=g.atTown?1:Math.max(0,SPOTS.indexOf(g.save.run.activeSpotId));}return floorMap(g,mapSelection,departureBack?.weaponId);}

function exploration(){return explorationScreen(game!);}
function combatScreen() {
 const g=game!,c=g.combat!,p=c.party.find(a=>a.role==='PLAYER')!;
 if(targetCombat!==c){targetCombat=c;targetRow=c.rules?.state.targets.find(t=>t.id===c.targetId)?.row??c.enemy.definition.row??'FRONT';battleTab='skills';battleSheetOpen=false;battleReturnSelector='';battlePanelOffsets.clear();}
 const art=actorArtwork(p,g),enemy=c.mirrorMode?Art.paperDoll(c.enemy.weaponType,art.floor,'ENEMY',c.enemy.authority?.subEquipment??'EMPTY',art.subFloor,art.identity):Art.enemy(c.enemy.definition,g.save.profile.masterSeed);
 return battleScreen(g,{open:battleSheetOpen,targetRow,tier:skillTierFilter,tab:battleTab,playerArt:actorDoll(p),enemyArt:enemy});
}
function smithWeapon(){return game!.ownedPlayerWeapons().find(w=>w.id===preparationWeaponId)??game!.save.inventory.playerEquippedWeapon;}
function townScreen() {
  const g = game!, save = g.save, wallet = save.inventory.playerWallet;
  if(g.atTown&&townTab==='hub'){const lore=selectedLoreId&&Object.hasOwn(g.narrative.lores,selectedLoreId)?g.narrative.lores[selectedLoreId]:undefined;return townHub(g,lore?'<section class="ui-surface" aria-label="武具の記録"><h2>'+esc(lore.name)+'</h2><p class="ui-copy">'+esc(lore.text)+'</p>'+button('記録を閉じる','close-lore')+'</section>':'');}
  if(g.atTown&&townTab==='shop')return shopScreen(g,shopSection,shopItemId,shopReceipt,shopConfirmId,preparationWeaponId,weaponView);
  if(!g.atTown&&townTab==='shop')return `<div class="jrpg-page" data-shop-unavailable><header class="ui-page-heading"><h1>武具店</h1></header><p class="ui-note">武具店は街へ帰還してから利用できます。</p>${uiButton('探索へ戻る','navigate','explore',{icon:'chevron'})}</div>`;
  if(g.atTown&&townTab==='party')return partyPreparation(g,quickSkills,preparationActor,preparationSlot,preparationAnnouncement);
  if(g.atTown&&townTab==='equipment')return equipmentPreparation(g,preparationWeaponId,weaponView);
  if(g.atTown&&townTab==='forge'){const lore=selectedLoreId?g.narrative.lores[selectedLoreId]:undefined;return forgeScreen(g,preparationWeaponId,forgeFeedback,lore,weaponView);}
  if(!g.atTown&&townTab==='forge')return `<div class="jrpg-page" data-forge-unavailable><header class="ui-page-heading"><h1>鍛冶</h1></header><p class="ui-note">鍛冶は街へ帰還してから利用できます。</p>${uiButton('探索へ戻る','navigate','explore',{icon:'chevron'})}</div>`;
  const tabs = [['hub', '広場'], ['party','編成'], ['equipment','装備'], ['forge', '鍛冶'], ['shop', '武具店'], ['broker', '情報屋'], ['cloud','保存同期'],['skills','剣技手帳'],['quests','依頼手帳']];
  let body = '';

  if(townTab==='quests')body=questBoard();
  if(townTab==='skills')body=skillBook();
  if(townTab==='cloud')body=localPanel()+cloudPanel();
  if (townTab === 'broker') body = `<div class="panel"><h3>前線の噂</h3><p>${esc(message || '探索の状況を話して、前線の情報を確かめよう。')}</p>${button('噂を聞く', 'rumor', '', false, 'full subtle')}</div>${button('開拓地図を売る', 'sell-map', '', false, 'full')}<div class="divider"></div><div class="dim">現在の依頼</div>${milestoneList()}`;
  if (townTab === 'broker') body += `<div class="divider"></div><h3>階層情報</h3>${Economy.rules.intel.map(item => {
    const quote = Economy.intel(g.floor, item.id), owned = !!(g.state.purchasedIntelFlags & item.flag);
    return `<div class="panel"><h3>${esc(item.name)}</h3><p>${quote.col} Col / ${item.id === 'RECON' ? '索敵率 +35%、祠の道標を含む' : item.id === 'SUB_ROUTE' ? 'サブダンジョンを開放' : '祠を開放'}</p>${button(owned ? '購入済' : '情報を購入', 'buy-intel', item.id, owned || wallet.col < quote.col)}</div>`;
  }).join('')}<h3 id="town-recovery">救援回収</h3>${(save.inventory.recoveryParcels ?? []).map(p => `<div class="panel"><h3>第${p.floor}層の未鑑定品 ${p.items.length}点</h3><p>${Economy.recovery(p.floor, p.items.length)} Col / 一括回収・期限なし</p>${button('回収を依頼', 'recover', p.id, wallet.col < Economy.recovery(p.floor, p.items.length))}</div>`).join('') || '<p>未回収の武具はありません。</p>'}`;
  if(townTab==='broker')body+=authorityPanel();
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
 }).join('')+`<div class="panel" id="town-quest-supplies"><h3>受取待ちの浄化薬 ${g.save.inventory.milestonePotionReserve??0}個</h3>${button('浄化薬を受け取る','claim-quest-supplies','',!g.atTown||!(g.save.inventory.milestonePotionReserve??0)||g.save.inventory.player.potions.cleanse>=99)}</div>`;
}
function authorityPanel(){
 const g=game!,p=g.save.profile,inv=g.save.inventory,state=p.authorityTrial;if(p.authority)return `<div class="panel"><h3>${esc(p.authority.displayName)}</h3><p>${esc(p.authority.ultimate.ultimateName)} / ${p.authority.ultimate.hitCount}連撃</p></div>`;
 const items=[...inv.playerWeaponArsenal,...(inv.playerShieldArsenal??[])],selected=trialSubId??state?.subItemId??'EMPTY',item=items.find(i=>i.id===selected);let gates:boolean[]=[],reason='';
 try{gates=Trial.eligibility(g.save,item?.weaponType??'EMPTY').gates;}catch{reason='この主副装備の組合せでは権能を合成できない。';}
 return `<div class="panel"><h3>古祠の秘匿試練</h3><p>道標 ${Economy.col(g.floor,TelemetryRules.rules.trialIntelColMultiplier)} Col。仲間を伴わず、自分の影を越える。</p><label>試用する副装備<select id="trial-sub"><option value="EMPTY" ${selected==='EMPTY'?'selected':''}>空手</option>${items.map(i=>`<option value="${esc(i.id)}" ${selected===i.id?'selected':''}>${esc(i.name)}</option>`).join('')}</select></label><p>${esc(reason)}${gates.map((ok,i)=>`${['第75層への到達','Lv750・基礎能力850/700','武器熟練度と装備構成','戦績6枠','極限戦技勝利30回','単独鏡像勝利'][i]}: ${ok?'達成':'未達'}`).join(' / ')}</p>${button('権能候補を準備','prepare-trial','',!gates.slice(0,5).every(Boolean)||gates.length!==6)}${state?`<p>${esc(state.candidate.displayName)} / ${state.candidate.ultimate.hitCount}連撃</p>${button(p.hiddenTrialMapPurchased?'道標購入済':'秘匿道標を購入','buy-trial-map','',!!p.hiddenTrialMapPurchased||state.status!=='PREPARED')}${button('古祠へ転移して試練に挑む','start-trial','',!p.hiddenTrialMapPurchased||!['PREPARED','FAILED'].includes(state.status))}`:''}</div>`;
}
function soulLab(){const g=game!;if(!g.atTown)return `<div class="jrpg-page" data-lab-unavailable><header class="ui-page-heading"><h1>ソウルラボ</h1></header><p class="ui-note">ソウルラボは街へ帰還してから利用できます。</p>${uiButton('探索へ戻る','navigate','explore',{icon:'chevron'})}</div>`;return soulLabScreen(g,labMode,preparationWeaponId,labSoulId,labReceipt,labConfirmId,weaponView,soulView);}
function journal() {
 const g=game!;storyPage=Math.min(storyPage,Math.max(0,Math.ceil(g.narrative.entries.length/20)-1));lorePage=Math.min(lorePage,Math.max(0,Math.ceil(Object.keys(g.narrative.lores).length/20)-1));return journalScreen(g,storyPage,lorePage,journalOrigin?.scope===journalScope()?journalOrigin.label:g.atTown?'主街へ戻る':'探索へ戻る');
}
document.addEventListener('click',event=>{
 const target=(event.target as Element).closest<HTMLButtonElement>('[data-journal-return],[data-journal-section]');if(!target||busy||!game||screen!=='journal'||game.combat||store.storageIssue?.code==='CONFLICT')return;
 if(target.dataset.journalSection){const section=stage.querySelector<HTMLElement>(`#journal-${CSS.escape(target.dataset.journalSection)}`);section?.focus({preventScroll:true});section?.scrollIntoView({block:'start'});return;}
 const back=journalOrigin?.scope===journalScope()?journalOrigin:undefined;
 screen=back?.screen??(game.atTown?'town':'explore');townTab=back?.townTab??'hub';
 if(back){preparationWeaponId=back.weaponId;preparationHistory=structuredClone(back.history);returnFromPreparation=back.origin;labMode=back.mode;labSoulId=back.soulId;weaponView=structuredClone(back.weaponView);soulView=structuredClone(back.soulView);shopSection=back.shop;shopItemId=back.itemId;mapSelection=back.mapSelection;mapContext=back.mapContext;departureBack=structuredClone(back.departure);}
 message='';render();if(back){for(const id of back.panels){const panel=stage.querySelector<HTMLElement>(`#${CSS.escape(id)}`);if(panel){panel.hidden=false;stage.querySelector(`[data-inventory-toggle="${CSS.escape(id)}"]`)?.setAttribute('aria-expanded','true');}}Array.from(stage.querySelectorAll('details')).forEach((e,n)=>e.open=back.details.includes(n));}stage.scrollTop=back?.scroll??0;const opener=back?document.querySelector<HTMLElement>(back.focus):null;if(opener&&opener.getClientRects().length&&!opener.matches(':disabled'))opener.focus({preventScroll:true});else stage.focus({preventScroll:true});
});
function localFileInput(){return '<label>保存ファイルを採用（現在の端末保存は保管）<input id="local-save-file" type="file" accept="application/json,.json" /></label>';}
function localPanel(){return `<div class="panel"><h3>この端末の保存</h3><p class="dim">ファイルへ退避する内容に認証トークンは含みません。復元時は資産を合算せず、選んだ進行へ置き換えます。</p>${button('この画面の進行を退避','local-export','',!game)}${button('最新の端末保存を読み直す','local-reload')}${button('端末バックアップを確認','local-backups')}${store.localBackups.map(b=>button(`保存版${b.id}を復元`,'local-restore',String(b.id))).join('')}${localFileInput()}<label>未探索の階層パックを読み込む<input id="floor-package-file" type="file" accept="application/json,.json" /></label></div>`;}
function localRecoveryScreen(){const r=store.recovery,conflict=screen==='local-conflict';return `<div class="content"><h1 class="title">${conflict?'別のタブで進行が更新されました':'端末保存を確認してください'}</h1><p role="alert">${esc(conflict?'この画面の進行を上書きせず保持しています。最新の端末保存を読み直すか、ファイルへ退避してください。':r?.reason??message)}</p>${button('最新の端末保存を読み直す','local-reload','',false,'full primary')}${button(conflict?'この画面の進行を退避':'保存原本を退避','local-export','',!game&&!store.hasOriginal,'full')}${!conflict&&game?button('この画面の未保存進行を退避','local-export-live'):''}${!conflict?r?.backups.map(b=>button(`保存版${b.id}を復元`,'local-restore',String(b.id),!r.canReplace)).join('')??'':''}${!conflict&&r?.canAdopt?button('原本を検証して採用','local-adopt','',!r.canReplace,'full'):''}${!conflict&&r?.canReplace?button('原本を保管して新規開始','local-new','',false,'full subtle'):''}${!conflict&&r?.canReplace?localFileInput():''}</div>`;}
function downloadLocalSave(live=screen!=='recovery'){const text=store.exportCurrent(live?game?.save:undefined),url=URL.createObjectURL(new Blob([text],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download=`necromance-brave-save-${Date.now()}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function useLocalSave(saved:GameSave|undefined){resetPreparationNavigation();labMode='socket';labSoulId=undefined;preparationWeaponId=undefined;labReceipt=undefined;labConfirmId=undefined;forgeFeedback=undefined;shopReceipt=undefined;shopConfirmId=undefined;shopItemId=undefined;shopSection='weapons';game=saved?new GameRuntime(saved,store):undefined;if(game)connectNarrative(game);screen=game?.combat?'combat':game?.atTown?'town':game?'explore':'registration';townTab='hub';cloudStatus=await cloud.status().catch(()=>({connected:false,pending:false,hasBackup:false}));notice(store.loadNotes.join(' / '));}
let renderedScene='';
let updateReady=false;
function render() {
  syncTownFlow();syncPreparationNavigation();
  if(screen!=='town'||townTab!=='equipment')equippedReceipt=undefined;
  if(screen!=='lab'){labMode='socket';labSoulId=undefined;labReceipt=undefined;labConfirmId=undefined;}
  if(screen!=='town'||townTab!=='forge')forgeFeedback=undefined;
  if(screen!=='town'||townTab!=='shop'){shopSection='weapons';shopItemId=undefined;shopReceipt=undefined;shopConfirmId=undefined;}
  const active=actionFocus??document.activeElement as HTMLElement|null;
  const focusId=active?.id;
  const focusAction=active?.dataset.action;
  const focusValue=active?.dataset.value;
  const result=game&&!['world','recovery','local-conflict'].includes(screen)?battleResults.pending(game):undefined;
  const pendingReturn=game&&screen==='town'&&townTab==='hub'?returnReports.pending(game):undefined;if(pendingReturn)townReturnContext={scope:townFlowScope(),report:structuredClone(pendingReturn)};
  const review=screen==='return-history',returned=pendingReturn??(review?currentTownReturn():undefined);
  const scene=game?.combat?'combat':result?`result/${result.id}`:returned?`return/${returned.id}`:`${screen}/${townTab}`;
  const sameScene=scene===renderedScene;
  const scroll=stage.scrollTop;
  const openInventoryPanels=Array.from(stage.querySelectorAll<HTMLElement>('[data-inventory-panel]:not([hidden])'),panel=>panel.id);
  const panelScroll=battleSheetOpen?new Map(Array.from(stage.querySelectorAll<HTMLElement>('.battle-panel'),panel=>[panel.id,panel.scrollTop])):battlePanelOffsets;
  const restoreFocus=()=>{
    if(sameScene)for(const id of openInventoryPanels){const panel=document.getElementById(id);if(panel){panel.hidden=false;stage.querySelector(`[data-inventory-toggle="${CSS.escape(id)}"]`)?.setAttribute('aria-expanded','true');}}
    const replacement=focusId?document.getElementById(focusId):focusAction?document.querySelector<HTMLElement>(`[data-action="${CSS.escape(focusAction)}"][data-value="${CSS.escape(focusValue??'')}"]`):null;
    if(sameScene&&replacement&&replacement.getClientRects().length&&!(replacement as HTMLButtonElement).disabled)replacement.focus({preventScroll:true});
    else if(sameScene&&actionFocus&&stage.dataset.scene==='combat'&&!battleSheetOpen)(battleCommandFallback(document)??stage).focus({preventScroll:true});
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
  document.querySelector('#hdr-floor')!.textContent = game ? `第${game.floor}層 / ${(game.combat||!game.atTown?Object.values(game.ecosystem.context.spots)[SPOTS.indexOf(game.save.run.activeSpotId)]??'戦闘中':game.ecosystem.context.spots.town)}` : 'NECROMANCE BRAVE';
  document.querySelector('#hdr-wallet')!.textContent = `${game?.save.inventory.playerWallet.col ?? 0} Col`;
  if(['recovery','local-conflict'].includes(screen)){stage.innerHTML=localRecoveryScreen()+worldEntry();navigation();if(message)showToast(message);restoreFocus();return;}
  if(game&&!['recovery','local-conflict'].includes(screen)){battleResults.sync(game);returnReports.sync(game);}
  stage.innerHTML = returned&&game?returnReportScreen(game,returned,review):result&&game?battleResultScreen(game,result):screen === 'registration' ? registration() : screen === 'scout' ? scout() : game?.combat ? combatScreen() : screen === 'map' ? mapScreen() : screen === 'explore' ? exploration() : screen === 'lab' ? soulLab() : screen === 'journal' ? journal() : townScreen();
  if(store.storageIssue&&store.storageIssue.code!=='CONFLICT')stage.insertAdjacentHTML('afterbegin',`<div class="panel error" role="alert">${esc(store.storageIssue.message)}${button('この画面の進行を退避','local-export')}</div>`);
  if(game?.narrative.lastError)stage.insertAdjacentHTML('afterbegin','<aside class="panel error" role="alert">一部の物語を記録できませんでした。</aside>');
  if(!globalThis.indexedDB)stage.insertAdjacentHTML('afterbegin','<aside class="panel error" role="alert">この環境では端末への保存を使えません。終了前に保存同期からファイルへ退避してください。</aside>');
  if(updateReady)stage.insertAdjacentHTML('afterbegin','<aside class="panel" aria-label="更新の準備">更新を準備しました。保存が完了してから、このゲームのタブをすべて閉じ、開き直すと更新されます。</aside>');
  if(!game?.combat&&game?.floorDefinition?.intent?.storyThemeTitle)stage.insertAdjacentHTML('afterbegin','<p class="panel">'+esc(game.floorDefinition.intent.storyThemeTitle)+'</p>');
  void mountPreparationPortraits(stage);
  void Art.mountPaperDolls(stage).catch(() => showToast('キャラクター画像を描画できませんでした'));
  if(!returned&&!result&&screen==='town'&&townTab==='hub')stage.insertAdjacentHTML('beforeend',worldEntry());
  navigation();
  if(game?.atTown&&!game.combat&&!returned&&!result&&!['recovery','local-conflict','world'].includes(screen)){
   const route=preparationRoute(),report=currentTownReturn();
   if(route){const receipt=route==='equipment'&&equippedReceipt?equipmentReceipt(game,equippedReceipt):'';if(receipt)stage.querySelector('.gear-current')?.insertAdjacentHTML('beforebegin',receipt);if(!receipt||report)stage.querySelector('.gear-utilities,.forge-utilities,.lab-utilities')?.insertAdjacentHTML('afterend',preparationContinuation(game,preparationWeaponId,!!report,!receipt));}
   else if(report&&screen==='town'&&townTab==='shop'){stage.querySelector('[data-shop]')?.insertAdjacentHTML('beforeend',preparationContinuation(game,undefined,true));stage.querySelector('.shop-utilities')?.insertAdjacentHTML('beforeend',uiButton('主街','navigate','town',{icon:'chevron'}));}
   else if(report&&screen==='town'&&['quests','broker'].includes(townTab))stage.insertAdjacentHTML('beforeend',returnRecordButton());
   if(report&&screen==='town'&&townTab==='hub'){const depart=stage.querySelector('#town-depart');if(depart){const row=document.createElement('div');row.className='town-flow-hub-actions';depart.before(row);row.append(depart);row.insertAdjacentHTML('beforeend',returnRecordButton('town-last-return'));}}
  }
  if(preparationRoute()&&(preparationHistory.length||returnFromPreparation))stage.querySelector('.gear-utilities,.forge-utilities,.lab-utilities')?.insertAdjacentHTML('beforeend',uiButton('主街','navigate','town',{icon:'chevron'}));
  if(game?.combat&&battleJournal)liveBattle.mount(stage.querySelector<HTMLElement>('[data-battle-scene]')??undefined,battleJournal.read(game.combat),battleArtwork(game));
  if (message && !returned && !result && screen !== 'registration' && townTab !== 'broker') showToast(message);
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
  const g = game!;let pendingForgeFeedback:ForgeFeedback|undefined,pendingShopReceipt:ShopReceipt|undefined,pendingLabReceipt:LabReceipt|undefined,pendingEquipmentReceipt:EquipmentReceipt|undefined;
  if(action.startsWith('cloud-')){
    if(['cloud-connect','cloud-local','cloud-remote','cloud-backup'].includes(action)&&(!g.atTown||g.combat))throw new Error('Return to town before restoring cloud data');
    if(action==='cloud-connect'){await cloud.configure(document.querySelector<HTMLInputElement>('#cloud-endpoint')!.value.trim(),document.querySelector<HTMLInputElement>('#cloud-token')!.value.trim());await g.persist('ON_TOWN_ENTER');await cloud.flush();}
    if(action==='cloud-retry'){if(g.atTown&&!g.combat)await g.persist('ON_TOWN_ENTER');await cloud.flush();}
    if(action==='cloud-inspect')await cloud.inspectRemote();
    if(action==='cloud-disconnect')await cloud.disconnect();
    if(action==='cloud-local')await cloud.chooseLocal(g.save);
    if(action==='cloud-remote'||action==='cloud-backup'){const restored=action==='cloud-remote'?await cloud.chooseRemote():await cloud.restoreBackup();resetPreparationNavigation();game=new GameRuntime(restored,store);connectNarrative(game);screen='town';townTab='cloud';}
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
    case 'buy-shield': {const q=shopQuote(g,'shields',shopItemId);if(shopSection!=='shields'||!q.canTrade||q.item?.id!==value)throw new Error('購入する盾を選び直してください。');shopReceipt=undefined;g.purchaseShield(value);const item=g.save.inventory.playerShieldArsenal!.at(-1)!;pendingShopReceipt={kind:'shield',itemId:item.id,name:item.name,col:q.price};break;}
    case 'equip-offhand':g.equipOffHand(value);break;
    case 'navigate': if(value==='journal')rememberJournalOrigin();screen = value; if (value === 'town') townTab = 'hub'; break;
    case 'town-tab': screen = 'town'; townTab = value; break;
    case 'spot': if (value === '0') screen = 'town'; else { g.startSpot(SPOTS[Number(value)]); screen = 'explore';notice(g.message); } break;
    case 'shortcut': g.startSpot(SPOTS[5], Number(value)); screen = 'explore'; break;
    case 'cook': g.cook(value as MealGrade); screen = 'explore'; notice(g.message); break;
    case 'buy-intel': g.purchaseIntel(value); notice('階層情報を購入した'); break;
    case 'buy-potion': g.purchasePotion(value as 'hp' | 'cleanse');notice(`${value==='hp'?'回復薬':'万能薬'}を1個購入しました。`);break;
    case 'recover': g.recover(value); notice('未回収の武具を一括で引き取った'); break;
    case 'chest': g.resolveChest(value as 'DISARM' | 'OPEN'); screen = 'explore'; notice(g.message); break;
    case 'story-older': storyPage++;break;
    case 'story-newer': storyPage=Math.max(0,storyPage-1);break;
    case 'lore-older': lorePage++;break;
    case 'lore-newer': lorePage=Math.max(0,lorePage-1);break;
    case 'talk': notice(g.narrative.dialogue(value as 'DPS'|'TANK'|'HEAL'));break;
    case 'item-lore': {selectedLoreId=value;const text=g.narrative.weaponLore(value);if(townTab==='forge')document.querySelector('#status-message')!.textContent='武具の記録を開きました。';else notice(text);break;}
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
    case 'imprint': { const inv = g.save.inventory; const recipe = g.market.recipes[Number(value)];if(!g.atTown||g.combat||!recipe)throw new Error('刻印する武器と加工内容を確認してください。');Forge.imprint(smithWeapon(), recipe, inv.playerSoulInventory, inv.playerWallet, g.ownedPlayerWeapons()); notice('刻印が武器へ宿った'); break; }
    case 'upgrade': {if(!g.atTown||g.combat)throw new Error('鍛冶は街で利用できます。');const w=g.ownedPlayerWeapons().find(w=>w.id===value);if(!w||w.id!==smithWeapon().id)throw new Error('強化する武器を選び直してください。');forgeFeedback=undefined;if(w.plusLevel>=w.maxPlusLevel)throw new Error('この武器は強化上限です。');const cost=Forge.getUpgradeRequirement(w.floor,w.plusLevel),beforePlus=w.plusLevel,beforeAtk=w.atk,success=Forge.upgrade(w,g.save.inventory.playerWallet,g.random);pendingForgeFeedback={weaponId:w.id,success,beforePlus,afterPlus:w.plusLevel,beforeAtk,afterAtk:w.atk,col:cost.col,oreType:cost.oreType,oreCount:cost.oreCount};break;}
    case 'refine': notice(Forge.refineUpperOre(g.save.inventory.playerWallet,value as 'midOre'|'highOre',1)?'鉱石を精錬しました。':'精錬に必要な鉱石が足りません。');break;
    case 'equip': {const before=g.save.inventory.playerEquippedWeapon;equippedReceipt=undefined;g.equip(value);preparationWeaponId=value;const after=g.save.inventory.playerEquippedWeapon;pendingEquipmentReceipt={weaponId:after.id,beforeName:`${before.name} +${before.plusLevel}`,afterName:`${after.name} +${after.plusLevel}`};break;}
    case 'sell-weapon': {const q=shopQuote(g,'sell',shopItemId);if(shopSection!=='sell'||shopConfirmId!==value||q.item?.id!==value||!q.canTrade)throw new Error('売却する武器を確認してください。');shopReceipt=undefined;const name=q.item.name,col=g.sellWeapon(value);shopConfirmId=undefined;pendingShopReceipt={kind:'sale',itemId:value,name,col};break;}
    case 'buy': {const q=shopQuote(g,'weapons',shopItemId);if(shopSection!=='weapons'||!q.canTrade||q.item?.id!==value)throw new Error('購入する武器を選び直してください。');shopReceipt=undefined;g.purchase(q.item as Parameters<GameRuntime['purchase']>[0]);const item=g.save.inventory.playerWeaponArsenal.at(-1)!;pendingShopReceipt={kind:'weapon',itemId:item.id,name:item.name,col:q.price};break;}
    case 'stat': g.allocateStat(value as 'STR' | 'VIT' | 'AGI' | 'DEX'); break;
    case 'sell-map': notice(`地図の売却額 ${g.progression.sellMap()} Col`); break;
    case 'rumor': notice(provider.generateRumor(g.textContext(), { ...g.state, recentTextRingBuffer: g.save.profile.recentTextRingBuffer }, g.random)); break;
    case 'extract': {if(!g.atTown||g.combat||screen!=='lab')throw new Error('ソウルラボは街で利用できます。');const w=labWeapon(g,preparationWeaponId),slot=Number(value),id=w.sockets[slot],soul=g.save.inventory.playerSoulInventory.find(s=>s.id===id);if(!Number.isInteger(slot)||!id||!soul)throw new Error('抽出する枠を選び直してください。');labReceipt=undefined;Forge.extract(w,slot);pendingLabReceipt={title:'ソウルを抽出しました',detail:`${soul.name} / ${w.name}の枠${slot+1}から抽出しました。ソウルは所持品に残ります。`,cost:{}};break;}
    case 'expand': {const q=expansionQuote(g,preparationWeaponId);if(screen!=='lab'||q.weapon.id!==value||!q.canExpand)throw new Error('拡張する武器と必要素材を確認してください。');labReceipt=undefined;Forge.expandSocket(q.weapon,g.save.inventory.playerWallet);pendingLabReceipt={title:'憑依枠を拡張しました',detail:`${q.weapon.name} / ${q.weapon.sockets.length-1}枠 → ${q.weapon.sockets.length}枠`,cost:q.cost!};break;}
    case 'socket': case 'limit': case 'salvage': {const mode=action==='socket'?'socket':action==='limit'?'fusion':'salvage',q=labQuote(g,mode,preparationWeaponId,labSoulId);if(screen!=='lab'||mode!==labMode||!q.canApply||q.soul?.id!==value||action==='salvage'&&labConfirmId!==value)throw new Error('操作するソウルと必要なものを確認してください。');const inv=g.save.inventory,soul=q.soul,name=soul.name,beforeRank=soul.rank;labReceipt=undefined;labConfirmId=undefined;
      if(action==='socket'){g.socketSoul(q.weapon.id,soul.id);pendingLabReceipt={title:'ソウルを憑依させました',detail:`${name}を${q.weapon.name}の第${q.slot+1}枠に憑依させました。`,cost:{}};}
      if(action==='limit'){if(soul.grade==='BOSS_UNIQUE_SOUL')Forge.limitBreak(soul,inv.playerWallet);else Forge.fuse(soul,q.donor!,inv.playerSoulInventory,inv.playerWallet,g.ownedPlayerWeapons());pendingLabReceipt={title:soul.grade==='BOSS_UNIQUE_SOUL'?'限界突破しました':'ソウルを融合しました',detail:`${name} / ランク ${beforeRank} → ${soul.rank}${q.donor?` / 素材の${q.donor.name}を1個消費しました。`:''}`,cost:q.cost};}
      if(action==='salvage'){Forge.salvage(soul,inv.playerSoulInventory,inv.playerWallet,g.ownedPlayerWeapons());pendingLabReceipt={title:'ソウルを分解しました',detail:`${name} / ランク ${beforeRank}`,cost:{},dust:q.dust};}break;}

  }
  if (!g.combat && g.atTown) g.refreshEquipment();
  await g.persist(g.state.bossRoomState === 2 && action === 'act' ? 'ON_FLOOR_BOSS_VICTORY' : undefined);if(pendingForgeFeedback)forgeFeedback=pendingForgeFeedback;if(pendingShopReceipt)shopReceipt=pendingShopReceipt;if(pendingLabReceipt)labReceipt=pendingLabReceipt;if(pendingEquipmentReceipt)equippedReceipt=pendingEquipmentReceipt;
}
document.addEventListener('click',event=>{
 const target=(event.target as Element).closest<HTMLButtonElement>('[data-map-preview],[data-map-select]');if(!target||target.disabled||busy||!game||game.combat||screen!=='map')return;const index=Number(target.dataset.mapPreview??target.dataset.mapSelect);if(!Number.isInteger(index)||index<0||index>=SPOTS.length)return;mapSelection=index;render();const node=mapDestination(game,index);document.querySelector('#status-message')!.textContent=`${node.kind}。${node.name}。${node.status}。${node.hint}`;if(target.dataset.mapSelect!==undefined){const details=stage.querySelector<HTMLElement>('#map-details');details?.setAttribute('tabindex','-1');details?.focus({preventScroll:true});details?.scrollIntoView({block:'start'});}
});
document.addEventListener('click',event=>{
 const target=(event.target as Element).closest<HTMLButtonElement>('[data-town-go],[data-town-focus]');if(!target||target.disabled||busy||!game?.atTown||game.combat||screen!=='town'||townTab!=='hub')return;
 if(target.dataset.townFocus){const section=document.getElementById(target.dataset.townFocus);section?.focus({preventScroll:true});section?.scrollIntoView({block:'start'});return;}
 if(target.dataset.townGo==='map')screen='map';else townTab=target.dataset.townGo!;render();const selector=target.dataset.townQuest?`[data-floor-quest="${CSS.escape(target.dataset.townQuest)}"]`:target.dataset.townTask==='recovery'?'#town-recovery':target.dataset.townTask==='supplies'?'#town-quest-supplies':'h1,h2',heading=stage.querySelector<HTMLElement>(selector);if(heading){heading.tabIndex=-1;heading.classList.add('ui-route-target');heading.focus({preventScroll:true});heading.scrollIntoView({block:'start'});}
});
document.addEventListener('click',event=>{
 if(busy||!game?.atTown||game.combat||screen!=='town')return;const target=(event.target as Element).closest<HTMLButtonElement>('[data-prep-actor],[data-prep-slot],[data-prep-assign],[data-equipment-preview]');if(!target||target.disabled)return;
 if(target.dataset.prepActor){preparationActor=target.dataset.prepActor;preparationAnnouncement='';}
 if(target.dataset.prepSlot!==undefined){preparationSlot=Number(target.dataset.prepSlot);preparationAnnouncement='';}
 if(target.dataset.prepAssign&&quickSkills.assign(game,preparationSlot,target.dataset.prepAssign)){preparationAnnouncement=`${SwordRules.find(target.dataset.prepAssign)!.nameJa}を枠${preparationSlot+1}に登録しました。`;document.querySelector('#status-message')!.textContent=preparationAnnouncement;}
 if(target.dataset.equipmentPreview){if(!game.ownedPlayerWeapons().some(w=>w.id===target.dataset.equipmentPreview))return;preparationWeaponId=target.dataset.equipmentPreview;equippedReceipt=undefined;}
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
  const returnToken=game&&screen!=='world'?returnReports.begin(game,action):undefined;
  const resultToken=game&&screen!=='world'?battleResults.begin(game):undefined;
  try { await handle(action,value);if(game&&screen!=='world'){battleResults.finish(game,resultToken);returnReports.finish(game,returnToken);if(returnToken?.before&&game.atTown&&!game.combat){screen='town';townTab='hub';}}const batch=journal?.finish();if(consoleZone.dataset.feedback){consoleZone.dataset.feedback='playing';consoleZone.querySelector('[data-command-phase]')!.textContent='実行中';}await liveBattle.play(batch); } catch (error) { journal?.cancel();notice(error instanceof Error ? error.message : String(error)); }
  finally { busy = false; render();if(action==='equip'&&equippedReceipt&&screen==='town'&&townTab==='equipment'){stage.querySelector<HTMLElement>('.equipment-receipt')?.focus({preventScroll:true});stage.scrollTop=0;}if(['socket','limit','salvage','extract','expand'].includes(action)&&labReceipt&&screen==='lab'){stage.querySelector<HTMLElement>('.lab-receipt')?.focus({preventScroll:true});stage.scrollTop=0;}if(['buy','buy-shield','sell-weapon'].includes(action)&&shopReceipt&&screen==='town'&&townTab==='shop'){stage.querySelector<HTMLElement>('.shop-receipt')?.focus({preventScroll:true});stage.scrollTop=0;}if(action==='item-lore'&&screen==='town'&&townTab==='forge'){const lore=stage.querySelector<HTMLElement>('.forge-lore');lore?.focus({preventScroll:true});lore?.scrollIntoView({block:'start'});} }
});
document.addEventListener('click',event=>{
 const target=(event.target as Element).closest<HTMLButtonElement>('[data-town-return],[data-town-depart],[data-town-map-back]');if(!target||target.disabled||busy||!game?.atTown||game.combat||store.storageIssue?.code==='CONFLICT'||['recovery','local-conflict','world'].includes(screen))return;
 if(target.hasAttribute('data-town-return')){if(!currentTownReturn())return;returnReports.dismiss(game);screen='return-history';message='';render();stage.querySelector<HTMLElement>('.return-hero h1')?.setAttribute('tabindex','-1');stage.querySelector<HTMLElement>('.return-hero h1')?.focus({preventScroll:true});stage.scrollTop=0;return;}
 if(target.hasAttribute('data-town-depart')){const route=preparationRoute()??(screen==='town'&&townTab==='shop'?'shop':'return');if(route==='return'&&!currentTownReturn())return;departureBack={route,weaponId:game.ownedPlayerWeapons().find(w=>w.id===preparationWeaponId)?.id??game.save.inventory.playerEquippedWeapon.id,history:structuredClone(preparationHistory),origin:returnFromPreparation,mode:labMode,soulId:labSoulId,shop:shopSection,itemId:shopItemId};returnReports.dismiss(game);screen='map';message='';render();stage.querySelector<HTMLElement>('#map-destination-name')?.setAttribute('tabindex','-1');stage.querySelector<HTMLElement>('#map-destination-name')?.focus({preventScroll:true});stage.scrollTop=0;return;}
 const back=departureBack;if(screen!=='map'||!back)return;departureBack=undefined;preparationWeaponId=back.weaponId;message='';
 if(back.route==='return'){screen='return-history';render();stage.scrollTop=0;return;}
 if(back.route==='shop'){screen='town';townTab='shop';shopSection=back.shop;shopItemId=back.itemId;render();stage.scrollTop=0;return;}
 preparationHistory=back.history;returnFromPreparation=back.origin;labMode=back.mode;labSoulId=game.save.inventory.playerSoulInventory.some(s=>s.id===back.soulId)?back.soulId:undefined;showPreparation(back.route);
});
function inventoryViewAvailable(){return !!game?.atTown&&!game.combat&&store.storageIssue?.code!=='CONFLICT'&&(!!preparationRoute()||screen==='town'&&townTab==='shop'&&shopSection==='sell');}
document.addEventListener('click',event=>{
 const target=(event.target as Element).closest<HTMLButtonElement>('[data-inventory-toggle],[data-inventory-reset]');if(!target||target.disabled||busy||!inventoryViewAvailable())return;
 if(target.dataset.inventoryToggle){const panel=document.getElementById(target.dataset.inventoryToggle);if(!panel||!stage.contains(panel)||!panel.hasAttribute('data-inventory-panel'))return;panel.hidden=!panel.hidden;target.setAttribute('aria-expanded',String(!panel.hidden));return;}
 if(target.dataset.inventoryReset==='weapons')weaponView=defaultWeaponView();else if(target.dataset.inventoryReset==='souls')soulView=defaultSoulView();else return;
 labConfirmId=undefined;shopConfirmId=undefined;render();
});
document.addEventListener('change',event=>{
 const target=event.target as HTMLSelectElement;if(!target.matches('select[data-inventory-kind]')||busy||!inventoryViewAvailable())return;
 if(target.dataset.inventoryKind==='weapons'){const next=updateWeaponView(weaponView,target.dataset.inventoryField??'',target.value);if(!next)return;weaponView=next;}
 else if(target.dataset.inventoryKind==='souls'){const next=updateSoulView(soulView,target.dataset.inventoryField??'',target.value);if(!next)return;soulView=next;}else return;
 labConfirmId=undefined;shopConfirmId=undefined;render();
});
document.addEventListener('click',event=>{
 const target=(event.target as Element).closest<HTMLButtonElement>('[data-gear-go],[data-gear-back]');if(!target||target.disabled||busy||!game?.atTown||game.combat||store.storageIssue?.code==='CONFLICT'||!preparationRoute())return;
 if(target.dataset.gearGo){const route=target.dataset.gearGo;if(route!=='equipment'&&route!=='forge'&&route!=='lab')return;goPreparation(route,target.dataset.gearWeapon??'');return;}
 const previous=preparationHistory.pop();if(!previous)return;
 if(previous.route==='lab'){labMode=previous.mode;labSoulId=game.save.inventory.playerSoulInventory.some(s=>s.id===previous.soulId)?previous.soulId:undefined;}
 forgeFeedback=undefined;labReceipt=undefined;labConfirmId=undefined;showPreparation(previous.route);
});
document.addEventListener('click',event=>{
 const target=(event.target as Element).closest<HTMLButtonElement>('[data-lab-mode],[data-lab-select],[data-lab-confirm],[data-lab-cancel]');if(!target||target.disabled||busy||!game?.atTown||game.combat||screen!=='lab')return;
 if(target.dataset.labMode){const mode=target.dataset.labMode as LabMode;if(!['socket','fusion','salvage'].includes(mode))return;labMode=mode;labReceipt=undefined;labConfirmId=undefined;render();stage.querySelector<HTMLElement>(`[data-lab-mode="${mode}"]`)?.focus({preventScroll:true});stage.scrollTop=0;return;}
 if(target.dataset.labCancel!==undefined){labConfirmId=undefined;render();document.getElementById('lab-apply')?.focus({preventScroll:true});return;}
 if(target.dataset.labSelect){if(!game.save.inventory.playerSoulInventory.some(s=>s.id===target.dataset.labSelect))return;labSoulId=target.dataset.labSelect;labConfirmId=undefined;labReceipt=undefined;render();const preview=stage.querySelector<HTMLElement>('.lab-showcase');preview?.focus({preventScroll:true});preview?.scrollIntoView({block:'start'});return;}
 const q=labQuote(game,labMode,preparationWeaponId,labSoulId);if(labMode==='salvage'&&q.canApply&&q.soul?.id===target.dataset.labConfirm){labConfirmId=q.soul.id;render();const confirmation=stage.querySelector<HTMLElement>('.lab-confirm');confirmation?.focus({preventScroll:true});confirmation?.scrollIntoView({block:'start'});}
});
document.addEventListener('click',event=>{
 const target=(event.target as Element).closest<HTMLButtonElement>('[data-shop-section],[data-shop-select],[data-shop-equipment],[data-shop-confirm],[data-shop-cancel]');if(!target||target.disabled||busy||!game?.atTown||game.combat||screen!=='town'||townTab!=='shop')return;
 if(target.dataset.shopSection){const next=target.dataset.shopSection as ShopSection;if(!['weapons','shields','supplies','sell'].includes(next))return;shopSection=next;shopItemId=undefined;shopConfirmId=undefined;shopReceipt=undefined;render();stage.querySelector<HTMLElement>(`[data-shop-section="${next}"]`)?.focus({preventScroll:true});stage.scrollTop=0;return;}
 if(target.dataset.shopEquipment){if(!game.save.inventory.playerWeaponArsenal.some(w=>w.id===target.dataset.shopEquipment))return;preparationWeaponId=target.dataset.shopEquipment;townTab='equipment';render();return;}
 if(target.dataset.shopCancel!==undefined){shopConfirmId=undefined;render();document.getElementById('shop-trade')?.focus({preventScroll:true});return;}
 const q=shopQuote(game,shopSection,shopItemId);
 if(target.dataset.shopSelect){if(!q.items.some(w=>w.id===target.dataset.shopSelect))return;shopItemId=target.dataset.shopSelect;shopConfirmId=undefined;shopReceipt=undefined;render();const showcase=stage.querySelector<HTMLElement>('.shop-showcase');showcase?.focus({preventScroll:true});showcase?.scrollIntoView({block:'start'});return;}
 if(shopSection==='sell'&&q.canTrade&&q.item?.id===target.dataset.shopConfirm){shopConfirmId=q.item.id;render();const confirmation=stage.querySelector<HTMLElement>('.shop-confirm');confirmation?.focus({preventScroll:true});confirmation?.scrollIntoView({block:'start'});}
});
document.addEventListener('click',event=>{
 const target=(event.target as Element).closest<HTMLButtonElement>('[data-forge-select]');if(!target||target.disabled||busy||!game?.atTown||game.combat||screen!=='town'||townTab!=='forge')return;const id=target.dataset.forgeSelect!;if(!game.ownedPlayerWeapons().some(w=>w.id===id))return;
 preparationWeaponId=id;forgeFeedback=undefined;render();if(target.dataset.forgeSelect){const preview=stage.querySelector<HTMLElement>('.forge-showcase');preview?.focus({preventScroll:true});preview?.scrollIntoView({block:'start'});}
});
document.addEventListener('click',event=>{
 const target=(event.target as Element).closest<HTMLButtonElement>('[data-return-go],[data-return-weapon]');if(!target||target.disabled||busy||!game?.atTown||game.combat||!(returnReports.pending(game)||screen==='return-history'&&currentTownReturn()))return;
 const destination=target.dataset.returnGo??'equipment',preview=target.dataset.returnWeapon??target.dataset.returnPreview;if(preview&&!game.ownedPlayerWeapons().some(w=>w.id===preview))return;
 returnReports.dismiss(game);screen='town';townTab=destination;if(destination==='equipment')returnFromPreparation=true;if(destination==='shop')shopSection='supplies';if(destination==='equipment')preparationWeaponId=preview;render();if(destination==='hub'){stage.focus({preventScroll:true});stage.scrollTop=0;return;}
 const selector=target.dataset.returnQuest?`[data-floor-quest="${CSS.escape(target.dataset.returnQuest)}"]`:destination==='shop'?'#town-consumables':destination==='broker'?'#town-recovery':destination==='hub'?'#town-depart':'h1,h2',focus=stage.querySelector<HTMLElement>(selector);if(focus){focus.tabIndex=-1;focus.focus({preventScroll:true});focus.scrollIntoView({block:'start'});}
});
document.addEventListener('click',event=>{const target=(event.target as Element).closest<HTMLButtonElement>('[data-result-continue]');if(!target||target.disabled||busy||!game||!battleResults.pending(game))return;screen=target.dataset.resultContinue!;if(screen==='town')townTab='hub';battleResults.dismiss(game);render();});
document.addEventListener('change',async event=>{const target=event.target as HTMLInputElement;if(target.id!=='local-save-file'||!target.files?.[0]||busy)return;beginAction();try{if(screen!=='recovery'&&game&&(!game.atTown||game.combat))throw new Error('街へ帰還してから読み込んでください');if(target.files[0].size>32*1024*1024)throw new Error('保存ファイルは32MB以内にしてください');await useLocalSave(await store.importLocalSave(await target.files[0].text()));notice('現在の端末保存を保管し、ファイルの進行を採用しました');}catch(error){notice(error instanceof Error?error.message:String(error));}finally{busy=false;render();}});
document.addEventListener('change', async event => {const id=(event.target as Element).id;if(id==='skill-tier'){skillTierFilter=Number((event.target as HTMLSelectElement).value);render();}if(id==='skillbook-weapon'){bookWeapon=(event.target as HTMLSelectElement).value as typeof bookWeapon;render();}if(id==='smith-weapon'&&!busy){preparationWeaponId=(event.target as HTMLSelectElement).value;forgeFeedback=undefined;render();}if(id==='trial-sub'){trialSubId=(event.target as HTMLSelectElement).value;render();}if((id==='lab-weapon'||id==='lab-soul')&&!busy&&game?.atTown&&!game.combat&&screen==='lab'){const value=(event.target as HTMLSelectElement).value;if(id==='lab-weapon'&&game.ownedPlayerWeapons().some(w=>w.id===value))preparationWeaponId=value;if(id==='lab-soul'&&game.save.inventory.playerSoulInventory.some(s=>s.id===value))labSoulId=value;labReceipt=undefined;labConfirmId=undefined;render();} if(id==='target-row'&&!busy){targetRow=(event.target as HTMLSelectElement).value as 'FRONT'|'BACK';render();} if ((event.target as Element).id === 'stance-select') { if(busy||!game)return;beginAction();const resultToken=battleResults.begin(game),returnToken=returnReports.begin(game,'stance');try{game.changeStance((event.target as HTMLSelectElement).value as TacticsStance);await game.persist();battleResults.finish(game,resultToken);returnReports.finish(game,returnToken);}catch(error){notice(error instanceof Error?error.message:String(error));}finally{busy=false;render();} } });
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
