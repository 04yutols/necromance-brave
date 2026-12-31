import { installMapArtLoading } from './MapArtCatalog.js';
import { animateGrowth } from './Stage2UiKit.js';
import { jobStars, necromanceJobs, necromanceJobIds, type NecromanceJobId } from '@necromance/core-runtime';
import { equipmentNameWithType } from './EquipmentPresentation.js';
import {
  NECROMANCE_OPENING_BOSS_BREAK_VERSION, NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION, NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
  NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,
  NECROMANCE_OPENING_RTR_QUESTS_VERSION, NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION, NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION,
  NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION, NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION,
  NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION,
  NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION, NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION,
  getRegisteredRegionArea, regionEditionForVersion, nextRegionUpgradeVersion } from '@necromance/cardinal-engine';
import { executionTuning, NECROMANCE_EQUIPMENT_ARCHETYPES, NECROMANCE_LATEST_EXECUTION_VERSION, necromanceEquipmentTuning, NecromanceRules, necromanceTacticOptionForVersion, necromanceTacticPreset } from '@necromance/cardinal-engine';
import type { NecromanceEquipmentSlot, NecromanceTacticCondition, NecromanceTacticRow } from '@necromance/cardinal-engine';
import { campaignFinaleRules, campaignThroneApproachRules, campaignMonsterVarietyVersionFor, NECROMANCE_NARRATIVE_VERSION, NECROMANCE_OPENING_BOARD_VERSION, NECROMANCE_OPENING_REQUEST_VERSION, NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION, NECROMANCE_OPENING_MONSTER_VARIETY_VERSION, NECROMANCE_CAMPAIGN_CYCLE_VERSION, NECROMANCE_EQUIPMENT_CYCLE_VERSION, NECROMANCE_FACTIONS_CYCLE_VERSION, NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, NECROMANCE_FACTIONS_GUARDHOUSE_VERSION, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION, NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION, NECROMANCE_FACTIONS_BELL_TOWER_VERSION, hasNecromanceCycleRewards, hasNecromanceEquipmentSystem, NECROMANCE_EQUIPMENT_SLOTS, isNecromanceWorldVersion } from '@necromance/cardinal-engine';
import { actorStats, getNecromanceOpeningBoard, getNecromanceOpeningProgress, getNecromanceOpeningRequests, hasNecromanceOpeningFlow, IndexedDbNecromanceAdapter, necromanceEffectiveLevelCap, NecromanceSaveStore, NecromanceResultsProjector, openingEncounterCombatRules, projectNecromanceCampaign } from '@necromance/core-runtime';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { gameAudio, resultEffect, type EffectName, type JingleName } from './GameAudio.js';
import { audioControls, bindAudioControls, openingMusic } from './OpeningAudio.js';
import { BattlePlayback } from './BattlePlayback.js';
import { FinalVfx, acquiredDropItems, featuredDropEffect, type FinalDrop } from './FinalVfx.js';
import { abilityName, bindBattleTimelinePreview, tacticalBattle } from './TacticalBattle.js';
import type { BattleChoices } from './TacticalBattle.js';
import { atDepartureHub, diagnostic, explorationChoices, isDepartureDestination, legacyCampaignStorageKey, openingCommand, openingError, openingReturnStops, trialRestrictionReason, unavailable } from './OpeningChoices.js';
import { capitalAreas } from "./OpeningView.js";
import { filmScope, newFilmsForCommand, showFilms, observedFilms, filmBookmark, INTRO_PROLOGUE_GUARD_MS, INTRO_PROLOGUE_LINES, renderIntroPrologue, shouldShowIntroPrologue } from './IntroPrologue.js';
import { nav, navTabs, openingView, tabs } from './OpeningView.js';
import { canOpenTactics } from './OpeningView.js';
import type { Tab, Selections, PrimaryAction } from './OpeningView.js';
import { autoWalkStopNotice, checkAutoWalkPostStep, checkAutoWalkPreStep, districtMedicineCount, isVisitedBoardTile, planDistrictAutoWalk } from './components/OpeningDistrictAutoWalk.js';
import type { AutoWalkStopReason, DistrictAutoWalkView } from './components/OpeningDistrictAutoWalk.js';
import { availableMaps, observeMapUnlock, campaignMapRegion, departureRegions, openingRegionId } from './OpeningTerrainMap.js';
import { BottomSheetComponent } from './components/BottomSheetComponent.js';
import { worldPanel, worldPanelTitle } from './WorldPanel.js';
import type { WorldPanelView } from './WorldPanel.js';
import { forgeConfirmation, forgeResult, rosterFormationOperation, rosterPageSize } from './PreparationViews.js';
import type { ForgeOperation, GearUpgradeReport } from './PreparationViews.js';
import {scenerySvg} from './OpeningScenery.js';
import {mountPreparationPortraits} from '../renderer/PreparationPortrait.js';
import { battleGrowthToastLines, battleResultText, classifyBattleOutcome, detectFirstClear, type BattleFirstClearInfo } from './ResultsView.js';
import {
  DISCOVERY_PRIORITY_STORAGE_KEY,
  DISCOVERY_PRIORITY_VERSION,
  clearDiscoveryPrioritySettings,
  evaluateAutoMaterialization,
  readDiscoveryPrioritySettings,
  renderDiscoveryPrioritySettingsSection,
  updateSpeciesPreference,
  writeDiscoveryPrioritySettings,
  type DiscoveryDecisionLogEntry,
  type SpeciesHandlingPreference,
} from './DiscoveryPriority.js';
import './zero-base-tokens.css';
import './zero-base-components.css';
import '../ui-theme.css';
import '../style.css';
import './display.css';
import './openingStyles.js';
import './cycle-presentation.css';
import './equipment-mobile.css';
import './final-vfx.css';
import './opening-terrain-map.css';
import './opening-district-board.css';

function readLegacyCampaignFlag(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('legacyCampaign') === '1') {
      sessionStorage.setItem(legacyCampaignStorageKey, '1');
      return true;
    }
    if (params.get('legacyCampaign') === '0') {
      sessionStorage.removeItem(legacyCampaignStorageKey);
      return false;
    }
    return sessionStorage.getItem(legacyCampaignStorageKey) === '1';
  } catch {
    return false;
  }
}
const allowLegacyCampaign = readLegacyCampaignFlag();

const root = document.querySelector<HTMLDivElement>('#nb-opening')!;
if (root) root.classList.add('nb-zero-base-root');
const store = new NecromanceSaveStore(new IndexedDbNecromanceAdapter(indexedDB));
const values: Selections = {};
const playback = new BattlePlayback();
const finalDropVfx = new FinalVfx();
const presentationLocked = () => playback.cinematicLocked || finalDropVfx.locked;
const motionSettingKey = 'necromance-opening-motion';
try {
  playback.set('motion', localStorage.getItem(motionSettingKey) !== 'off');
} catch { /* Keep the default when the browser blocks presentation preferences. */ }
let pendingGrowthBattle: string | undefined;
let resultPresentationPending = false;
// A definition-board battle may still require a body choice or reward acknowledgement.
// Keep only this live presentation pending. Reload recovers access from the record.
let settlementFilms: string[] = [];
function flushSettlementFilms() {
  if (!save || !settlementFilms.length || resultPresentationPending || busy || finishingHit ||
      battleActive() || isSettlementBlocking(save) || document.querySelector('dialog[open]') ||
      root.querySelector('[data-growth-toast],[data-binding-feedback-toast]')) return;
  showFilms(filmScope(save),settlementFilms.splice(0),isReducedMotion(),true);
}
interface PendingSettlementState {
  readonly worldId: string;
  readonly battleId: string;
  readonly journeyId?: string;
  readonly firstClear?: BattleFirstClearInfo;
  readonly growthLines?: readonly string[];
}
const pendingSettlementStorageKey = 'necromance-pending-settlement-v1';
let pendingSettlement: PendingSettlementState | undefined;
let pendingGrowthToast: { readonly battleId: string; readonly lines: readonly string[] } | undefined;
let pendingBindingToast: { readonly tone: 'success' | 'failure' | 'neutral'; readonly title: string; readonly detail: string; readonly autoMaterialOpportunityId?: string } | undefined;
let growthToastTimer: number | undefined;
let bindingToastTimer: number | undefined;

interface ArmedAutoMaterialCandidate {
  readonly worldId: string;
  readonly battleId: string;
  readonly opportunityId: string;
  readonly expectedRevision: number;
  readonly firstClear?: BattleFirstClearInfo;
}
let armedAutoMaterial: ArmedAutoMaterialCandidate | undefined;
let autoMaterialInFlight: string | null = null;
const autoMaterialAttempted = new Set<string>();
const discoveryDecisionLog: DiscoveryDecisionLogEntry[] = [];
let discoveryDecisionSeq = 0;
let lastProtectedSettlement: {
  readonly worldId: string;
  readonly opportunityId: string;
  readonly code: string;
  readonly label: string;
} | undefined;

function recordDiscoveryLog(entry: Omit<DiscoveryDecisionLogEntry, 'seq'>) {
  discoveryDecisionLog.unshift({ seq: ++discoveryDecisionSeq, ...entry });
  if (discoveryDecisionLog.length > 40) discoveryDecisionLog.length = 40;
}

function safeSpeciesName(speciesId: string | null | undefined): string | null {
  if (!speciesId) return null;
  try {
    return NecromanceRules.species(speciesId).skeletonDefinition.nameJa;
  } catch {
    return speciesId;
  }
}

Object.defineProperty(window, '__nbDiscoveryPriority', {
  configurable: true,
  value: {
    version: DISCOVERY_PRIORITY_VERSION,
    storageKey: DISCOVERY_PRIORITY_STORAGE_KEY,
    readSettings(worldId?: string) {
      return readDiscoveryPrioritySettings(worldId ?? save?.worldId);
    },
    log() {
      return structuredClone(discoveryDecisionLog);
    },
    get armed() {
      return armedAutoMaterial ? { ...armedAutoMaterial } : null;
    },
    get inFlight() {
      return autoMaterialInFlight;
    },
  },
});

function clearResultToasts() {
  window.clearTimeout(growthToastTimer);
  growthToastTimer = undefined;
  window.clearTimeout(bindingToastTimer);
  bindingToastTimer = undefined;
  root.querySelector('[data-growth-toast]')?.remove();
  root.querySelector('[data-binding-feedback-toast]')?.remove();
}

function persistPendingSettlement(state: PendingSettlementState | undefined) {
  pendingSettlement = state;
  try {
    if (state) sessionStorage.setItem(pendingSettlementStorageKey, JSON.stringify(state));
    else sessionStorage.removeItem(pendingSettlementStorageKey);
  } catch { /* Storage unavailability must not block gameplay. */ }
}

function readStoredPendingSettlement(current: NecromanceSave): PendingSettlementState | undefined {
  try {
    const raw = sessionStorage.getItem(pendingSettlementStorageKey);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<PendingSettlementState>;
    if (!parsed || typeof parsed.worldId !== 'string' || typeof parsed.battleId !== 'string') return undefined;
    if (parsed.worldId !== current.worldId) return undefined;
    const lastBattle = results.read(current).lastBattle;
    if (!lastBattle || lastBattle.id !== parsed.battleId || lastBattle.outcome !== 'VICTORY') return undefined;
    if (atDepartureHub(current) || (current.combat && current.combat.phase !== 'SETTLED')) return undefined;
    return {
      worldId: parsed.worldId,
      battleId: parsed.battleId,
      journeyId: typeof parsed.journeyId === 'string' ? parsed.journeyId : undefined,
      firstClear: parsed.firstClear,
      growthLines: Array.isArray(parsed.growthLines) ? parsed.growthLines.filter((x): x is string => typeof x === 'string') : undefined,
    };
  } catch {
    return undefined;
  }
}

function isSettlementBlocking(current: NecromanceSave | undefined): boolean {
  if (!current || atDepartureHub(current) || (current.combat && current.combat.phase !== 'SETTLED')) return false;
  if (autoMaterialInFlight !== null) return true;
  if (armedAutoMaterial && armedAutoMaterial.worldId === current.worldId) return true;
  const lastBattle = results.read(current).lastBattle;
  if (!lastBattle) return false;
  const pendingBody = getNecromanceOpeningProgress(current).pendingAcquisitions[0];
  const hasBody = Boolean(pendingBody && lastBattle.body?.opportunityId === pendingBody.opportunityId);
  if (hasBody) return true;
  if (!pendingSettlement || pendingSettlement.worldId !== current.worldId || pendingSettlement.battleId !== lastBattle.id) return false;
  return classifyBattleOutcome(lastBattle, { hasPendingBody: false, firstClear: pendingSettlement.firstClear }).showPanel;
}

function showGrowthToast(lines: readonly string[]) {
  if (!lines.length || document.hidden) return;
  window.clearTimeout(growthToastTimer);
  root.querySelector('[data-growth-toast]')?.remove();
  const el = document.createElement('div');
  el.className = 'nc-growth-toast';
  el.dataset.growthToast = 'true';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = lines.map((line, idx) =>
    `<div class="${idx === 0 ? 'nc-growth-toast-main' : 'nc-growth-toast-sub'}">${esc(line)}</div>`).join('');
  root.append(el);
  growthToastTimer = window.setTimeout(() => {
    growthToastTimer = undefined;
    el.remove();
    flushSettlementFilms();
  }, 1100);
}

function showBindingFeedbackToast(feedback: { readonly tone: 'success' | 'failure' | 'neutral'; readonly title: string; readonly detail: string; readonly autoMaterialOpportunityId?: string }) {
  if (document.hidden) return;
  window.clearTimeout(bindingToastTimer);
  root.querySelector('[data-binding-feedback-toast]')?.remove();
  const el = document.createElement('div');
  el.className = `nc-binding-toast is-${feedback.tone}${feedback.autoMaterialOpportunityId ? ' is-auto-material' : ''}`;
  el.dataset.bindingFeedbackToast = feedback.tone;
  if (feedback.autoMaterialOpportunityId) el.dataset.autoMaterialized = feedback.autoMaterialOpportunityId;
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<strong>${esc(feedback.title)}</strong>${feedback.detail ? `<p>${esc(feedback.detail)}</p>` : ''}`;
  root.append(el);
  bindingToastTimer = window.setTimeout(() => {
    bindingToastTimer = undefined;
    el.remove();
    flushSettlementFilms();
  }, 1100);
}

function flushFieldGrowthAnimation() {
  if (pendingGrowthBattle && save && !finalDropVfx.locked && root.querySelector('.nc-field-growth')) {
    if (results.read(save).lastBattle?.id === pendingGrowthBattle) animateGrowth(root, true, isReducedMotion);
    pendingGrowthBattle = undefined;
  }
}
const results = new NecromanceResultsProjector();
let battleChoices: BattleChoices = {};
let battleControlOpener = '';
let save: NecromanceSave | undefined;
let tab: Tab = 'home';
let notice = '';
let busy = false;
let entryState: 'loading' | 'starting' | 'restoring' | 'ready' | 'recovery' | 'unsupported' = 'loading';
let recoveryBackups: ReturnType<NecromanceSaveStore['backupCandidates']> = [];
const resetSaveButton = '<button type="button" data-reset-save aria-haspopup="dialog">セーブを消して最初から始める</button>';
let resumed = false;
let finishingHit = false;
let automaticTurn: number | undefined;
const standardTurnDelay = 320;
const routineUndeadDelay = 48;
let automaticTurnDelay = standardTurnDelay;
let commands = new Map<string, Operation>();
let currentPrimaryAction: PrimaryAction | undefined;
let detailSheet: BottomSheetComponent | undefined;
let worldSheet: { sheet: BottomSheetComponent; source: string; viewMode: WorldPanelView; confirmed: Map<string, Operation> } | undefined;
let forgeSheet: { sheet: BottomSheetComponent; operation: ForgeOperation } | undefined;
let highlightedEquipSlot: NecromanceEquipmentSlot | undefined;
let highlightEquipTimer: number | undefined;
let storyReturn: { tab: Tab; position: ReturnType<typeof stagePosition> } | undefined;
let introStep = 0;
let introWorldId: string | undefined;
let introGuardActive = false;
let introGuardTimer: number | undefined;

function clearIntroGuard() {
  window.clearTimeout(introGuardTimer);
  introGuardTimer = undefined;
  introGuardActive = false;
}

function armIntroPrologue(worldId: string) {
  if (introWorldId === worldId) return;
  clearIntroGuard();
  introWorldId = worldId;
  const mark = filmBookmark(worldId,'intro');
  introStep = Number.isInteger(mark) && mark > 0 && mark < INTRO_PROLOGUE_LINES.length ? mark : 0;
  introGuardActive = true;
  introGuardTimer = window.setTimeout(() => {
    introGuardTimer = undefined;
    introGuardActive = false;
    if (!shouldShowIntroPrologue(save)) return;
    const main = root.querySelector<HTMLElement>('[data-intro-prologue]');
    if (!main) return;
    main.dataset.introGuarded = 'false';
    main.querySelectorAll<HTMLButtonElement>('[data-intro-next], [data-intro-skip]').forEach(btn => {
      btn.disabled = false;
    });
  }, INTRO_PROLOGUE_GUARD_MS);
}

interface DistrictAutoWalkRun {
  readonly id: number;
  readonly areaId: string;
  readonly route: readonly string[];
  readonly destinationId: string;
  readonly destinationLabel: string;
  readonly initialMedicine: number | undefined;
  walkedCount: number;
  timer: number | undefined;
  cancelled: boolean;
  cancelReason?: AutoWalkStopReason;
}
let districtFullMapOpen = false;
let districtFullMapSelected: string | undefined;
let districtFullMapZoom: 'fit' | '75' | '100' = 'fit';
let districtAutoWalk: DistrictAutoWalkRun | undefined;
let districtAutoWalkSeq = 0;

function isReducedMotion(): boolean {
  return !playback.motion || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function closeDistrictFullMap() {
  districtFullMapOpen = false;
  districtFullMapSelected = undefined;
  districtFullMapZoom = 'fit';
}

function cancelDistrictAutoWalk(reason: AutoWalkStopReason = 'user'): boolean {
  if (!districtAutoWalk) return false;
  window.clearTimeout(districtAutoWalk.timer);
  districtAutoWalk.timer = undefined;
  districtAutoWalk.cancelled = true;
  districtAutoWalk.cancelReason = reason;
  if (!busy) {
    districtAutoWalk = undefined;
  }
  return true;
}

function currentAutoWalkView(current: NecromanceSave | undefined): DistrictAutoWalkView | undefined {
  if (!districtAutoWalk || districtAutoWalk.cancelled || !current || tab !== 'explore' ||
    battleActive() || finishingHit || current.world?.manualPause) {
    return undefined;
  }
  return {
    route: districtAutoWalk.route,
    walkedCount: districtAutoWalk.walkedCount,
    destinationId: districtAutoWalk.destinationId,
    destinationLabel: districtAutoWalk.destinationLabel,
  };
}

let lastUpgradeReport: GearUpgradeReport | undefined;

function clearHighlightedEquipSlot() {
  window.clearTimeout(highlightEquipTimer);
  highlightEquipTimer = undefined;
  highlightedEquipSlot = undefined;
}

function flashEquippedSlot(slot: NecromanceEquipmentSlot) {
  clearHighlightedEquipSlot();
  highlightedEquipSlot = slot;
  highlightEquipTimer = window.setTimeout(() => {
    highlightedEquipSlot = undefined;
    highlightEquipTimer = undefined;
    const el = root.querySelector<HTMLElement>(`[data-gear-open-slot="${slot}"][data-just-equipped]`);
    if (el) {
      delete el.dataset.justEquipped;
      el.classList.remove('is-just-equipped');
      el.querySelector('.nc-slot-equipped-flash, .nc-s3-slot-flash')?.remove();
    }
  }, 2800);
}
const battleActive = () => save?.combat && save.combat.phase !== 'SETTLED';

const readerStorageKey = 'necromance-opening-reader';
function readerTab(save: NecromanceSave, entryId: string): Tab {
  try {
    const [worldId, entry, tab] = (sessionStorage.getItem(readerStorageKey) ?? '').split('|');
    if (worldId === save.worldId && entry === entryId && (tab === 'home' || tab === 'explore')) {
      return atDepartureHub(save) ? 'home' : 'explore';
    }
  } catch { /* The saved cursor is still available from the journal. */ }
  return 'quests';
}

function rememberReader(save: NecromanceSave) {
  try {
    const cursor = save.presentation?.narrative?.cursor;
    if (cursor) sessionStorage.setItem(readerStorageKey, [save.worldId, cursor.entryId, tab].join('|'));
    else sessionStorage.removeItem(readerStorageKey);
  } catch { /* Storage settings must not prevent reading. */ }
}

interface OpeningMetricSample {
  index: number;
  operationKind: string;
  inputAcceptedMs: number;
  saveCommittedMs: number;
  presentationStartedMs: number;
  controlRestoredMs: number;
  hadPlayback: boolean;
  revision: number;
}
const samples: OpeningMetricSample[] = [];
let hiddenPauses = 0;
let resumes = 0;

function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
}

Object.defineProperty(window, '__nbOpeningMetrics', {
  configurable: true,
  value: {
    samples,
    get hiddenPauses() { return hiddenPauses; },
    get resumes() { return resumes; },
    clear() {
      samples.length = 0;
      hiddenPauses = 0;
      resumes = 0;
    },
    summary() {
      const inputAccepted = samples.map(s => s.inputAcceptedMs);
      const saveCommitted = samples.map(s => s.saveCommittedMs);
      const presentationStarted = samples.map(s => s.presentationStartedMs);
      const controlRestored = samples.map(s => s.controlRestoredMs);
      return {
        count: samples.length,
        inputAcceptedP50Ms: percentile(inputAccepted, 50),
        inputAcceptedP95Ms: percentile(inputAccepted, 95),
        saveCommittedP50Ms: percentile(saveCommitted, 50),
        saveCommittedP95Ms: percentile(saveCommitted, 95),
        presentationStartedP50Ms: percentile(presentationStarted, 50),
        presentationStartedP95Ms: percentile(presentationStarted, 95),
        controlRestoredP50Ms: percentile(controlRestored, 50),
        controlRestoredP95Ms: percentile(controlRestored, 95),
        maxInputAcceptedMs: inputAccepted.length ? Math.max(...inputAccepted) : null,
        hiddenPauses,
        resumes,
      };
    },
  },
});

function scheduleAutomaticTurn() {
  window.clearTimeout(automaticTurn);
  if (busy || presentationLocked() || entryState !== 'ready' || document.hidden || save?.world?.manualPause ||
    save?.presentation?.narrative?.cursor || save?.combat?.phase !== 'AUTO_PENDING') return;
  const revision = save.revision;
  const advance = () => {
    if (!busy && !presentationLocked() && entryState === 'ready' && !document.hidden && save?.revision === revision && !save.world?.manualPause &&
      !save.presentation?.narrative?.cursor && save.combat?.phase === 'AUTO_PENDING') {
      const remaining = playback.hitEffectRemaining;
      if (remaining > 0) automaticTurn = window.setTimeout(advance, remaining);
      else void commit({ kind: 'ADVANCE' });
    }
  };
  automaticTurn = window.setTimeout(advance, automaticTurnDelay);
}

document.addEventListener('visibilitychange', () => {
  store.setWorldHidden(document.hidden);
  if (document.hidden) {
    hiddenPauses++;
    playback.stopSword();
    finalDropVfx.clear();
    clearResultToasts();
    if (armedAutoMaterial) {
      const candidate = armedAutoMaterial;
      armedAutoMaterial = undefined;
      autoMaterialAttempted.add(`${candidate.worldId}:${candidate.opportunityId}`);
      const opp = save?.ownership.opportunities.find(o => o.opportunityId === candidate.opportunityId);
      const readRes = readDiscoveryPrioritySettings(candidate.worldId);
      if (readRes.settings.enabled) {
        lastProtectedSettlement = {
          worldId: candidate.worldId,
          opportunityId: candidate.opportunityId,
          code: 'TAB_HIDDEN',
          label: 'タブ非表示のため手動確認へ戻しました',
        };
      }
      recordDiscoveryLog({
        worldId: candidate.worldId,
        revision: save?.revision ?? candidate.expectedRevision,
        opportunityId: candidate.opportunityId,
        speciesId: opp?.speciesId ?? null,
        speciesName: safeSpeciesName(opp?.speciesId),
        action: 'MANUAL',
        outcome: 'ABORTED_HIDDEN',
        reason: 'TAB_HIDDEN',
        reasonLabel: 'タブ非表示のため自動素材化を中止し手動確認へ戻しました',
        remnantsDelta: 0,
      });
    }
    if (cancelDistrictAutoWalk('paused') && !busy && !finishingHit && save && tab === 'explore' && !battleActive()) {
      render(false);
    }
  } else {
    resumes++;
  }
  scheduleAutomaticTurn();
});
window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', event => {
  if (event.matches) { playback.stopSword(); finalDropVfx.clear(); scheduleAutomaticTurn(); }
});

// Older/insecure browser contexts may expose getRandomValues without randomUUID.
// The persisted initial UUID remains replay input; execution never regenerates it.
function newWorldId() {
  if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const h=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}

function frame(stage: string, footer = '', battle?: { where: string; count: number }) {
  const sessionButton = `<button type="button" class="nc-session-button" data-session-settings aria-haspopup="dialog">${save?.world?.manualPause
    ? '中断中' : save?.world ? '中断・設定' : '表示設定'}</button>`;
  if (battle) return `<header class="nb-frame-header nc-battle-header">
    <div class="nc-battle-header-title">
      <small>${esc(battle.where)}</small>
      <h1 tabindex="-1">戦闘</h1>
    </div>
    <span data-count="${battle.count}" hidden></span>${sessionButton}
  </header><div data-opening-stage class="nb-zero-stage-container">${stage}</div><footer class="nb-frame-footer"></footer>`;
  const col = save?.inventory?.wallet?.col ?? 0;
  const remnants = save?.inventory?.wallet?.researchRemnants ?? 0;
  const inField = save && tab === 'explore' && !atDepartureHub(save);
  const identity = '<strong class="nb-zero-header-title">ネクロマンスブレイブ</strong>';
  const heroStrip = save && !inField ? (() => {
    const heroId = save.identity.protagonistId;
    const heroMax = actorStats(save, heroId);
    const heroRes = save.inventory.resourcesByOwner[heroId];
    const heroLv = save.progression.hero.level;
    const cap = necromanceEffectiveLevelCap(save);
    const hpRatio = heroMax.maxHp > 0 ? Math.max(0, Math.min(100, (heroRes.hp / heroMax.maxHp) * 100)) : 0;
    const spRatio = heroMax.maxSp > 0 ? Math.max(0, Math.min(100, (heroRes.sp / heroMax.maxSp) * 100)) : 0;
    const hpState = hpRatio <= 35 ? ' is-low' : hpRatio <= 60 ? ' is-mid' : '';
    return `<div class="nb-zero-header-status-strip" data-header-status-strip>
      <span class="nb-zero-header-hero"><strong>${esc(save.identity.name)}</strong><span class="nb-zero-header-lv">${heroLv >= cap ? `Lv.${heroLv} 上限` : `Lv.${heroLv}`}</span></span>
      <span class="nb-zero-header-bars">
        <span class="nb-zero-mini-meter${hpState}"><b>HP</b><span class="nb-zero-mini-track"><i style="width:${hpRatio}%"></i></span><em>${heroRes.hp}/${heroMax.maxHp}</em></span>
        <span class="nb-zero-mini-meter is-sp"><b>SP</b><span class="nb-zero-mini-track"><i style="width:${spRatio}%"></i></span><em>${heroRes.sp}/${heroMax.maxSp}</em></span>
      </span>
    </div>`;
  })() : '';

  return `
    <header class="nb-frame-header nb-zero-header${inField ? ' nb-field-header' : ''}">
      <div class="nb-zero-header-left">
        <span class="nb-header-gem"></span>
        ${identity}
      </div>
      <div class="nb-zero-header-right">
        <div class="nb-res-pill">
          <span class="nb-res-label">Col</span>
          <span class="nb-res-num">${col.toLocaleString()}</span>
        </div>
        <div class="nb-res-pill is-magic">
          <span class="nb-res-label">残滓</span>
          <span class="nb-res-num">${remnants}</span>
        </div>
      </div>
      ${sessionButton}
      ${heroStrip}
    </header>
    <div data-opening-stage class="nb-zero-stage-container">${stage}</div>
    <footer class="nb-frame-footer nb-zero-thumb-console">${footer}</footer>
  `.trim();
}

function supportsOpening(save: NecromanceSave) {
  return save.rules.rulesetVersion === NECROMANCE_NARRATIVE_VERSION || isNecromanceWorldVersion(save.rules.rulesetVersion);
}

function recoveryLocation(save: NecromanceSave) {
  return save.campaign?.active ? projectNecromanceCampaign(save).label : getNecromanceOpeningProgress(save).location.label;
}

function renderEntry() {
  const content = {
    loading: ['保存を確認しています', 'この端末の冒険を探しています。'],
    starting: ['冒険を始めています', 'この端末に冒険を保存しています。'],
    restoring: ['端末の保存を復元しています', '現在のデータを退避し、選んだバックアップに戻しています。'],
    ready: ['ネクロマンスブレイブ', '親友の魂とともに、魔族の勇者は魔界を下る。'],
    recovery: ['端末の保存を確認', notice],
    unsupported: ['この画面では開けない保存', notice],
  }[entryState];
  const waiting = entryState === 'loading' || entryState === 'starting' || entryState === 'restoring';
  const action = entryState === 'ready'
    ? '<button type="button" class="nc-entry-action" data-start>冒険を始める</button>'
    : entryState === 'recovery'
      ? '<button type="button" class="nc-entry-action" data-reload>保存を読み直す</button>'
      : '';
  const backups = entryState === 'recovery' && recoveryBackups.length ? `
    <section class="nc-entry-backups" aria-label="端末のバックアップ">
      <h2>端末のバックアップ</h2>
      ${recoveryBackups.map(({ index, save }) =>
        `<button type="button" data-review-backup="${index}" aria-haspopup="dialog">${esc(recoveryLocation(save))} · 保存番号 ${save.revision}</button>`).join('')}
    </section>` : '';
  return `
    <main class="nc-entry" aria-labelledby="nc-entry-heading">
      <div class="nc-entry-scene" aria-hidden="true">${scenerySvg('outpost')}</div>
      <div class="nc-entry-content">
        <h1 id="nc-entry-heading" tabindex="-1">${esc(content[0])}</h1>
        <p${waiting ? ' role="status"' : ''}>${esc(content[1])}</p>
        ${action}
        ${backups}
        ${!waiting && store.hasStoredSave() ? resetSaveButton : ''}
        ${waiting ? '' : '<a class="nc-entry-back" href="./">タイトル選択へ戻る</a>'}
      </div>
    </main>`;
}

/** Full map is a uniformly scaled view of the real exploration board. Its
 * viewport owns overflow; changing a route never changes the fit rectangle. */
function layoutDistrictFullMap(scroll?: { top: number; left: number }) {
  const viewport = root.querySelector<HTMLElement>('[data-fullmap-viewport]');
  const stage = viewport?.querySelector<HTMLElement>('[data-fullmap-stage]');
  const canvas = stage?.querySelector<HTMLElement>('[data-fullmap-aspect]');
  if (!viewport || !stage || !canvas || !viewport.clientWidth || !viewport.clientHeight) return;
  const ratio = Number(canvas.dataset.fullmapAspect);
  const baseWidth = root.querySelector<HTMLElement>('[data-hex-board] .nc-district-grid')?.clientWidth || root.clientWidth;
  if (!(ratio > 0 && baseWidth > 0)) return;
  const baseHeight = baseWidth * ratio;
  // Remove old zoom overflow before calculating the fit so scrollbars cannot
  // make the next fit smaller than the actual available rectangle.
  if (districtFullMapZoom === 'fit') {
    stage.style.width = '0px';
    stage.style.height = '0px';
  }
  const pad = 6;
  const fit = Math.min(1, Math.max(.05, Math.min(
    (viewport.clientWidth - pad * 2) / baseWidth, (viewport.clientHeight - pad * 2) / baseHeight)));
  const scale = districtFullMapZoom === 'fit' ? fit : Number(districtFullMapZoom) / 100;
  stage.style.width = `${Math.ceil(baseWidth * scale + pad * 2)}px`;
  stage.style.height = `${Math.ceil(baseHeight * scale + pad * 2)}px`;
  canvas.style.width = `${baseWidth}px`;
  canvas.style.height = `${baseHeight}px`;
  canvas.style.left = `${pad}px`;
  canvas.style.top = `${pad}px`;
  canvas.style.transform = `scale(${scale})`;
  root.querySelectorAll<HTMLButtonElement>('[data-fullmap-zoom]').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.fullmapZoom === districtFullMapZoom)));
  const scaleLabel = root.querySelector<HTMLElement>('[data-fullmap-scale]');
  if (scaleLabel) scaleLabel.textContent = `${Math.round(scale * 100)}%`;
  if (scroll) {
    viewport.scrollTop = scroll.top;
    viewport.scrollLeft = scroll.left;
  } else if (districtFullMapZoom !== 'fit') {
    const current = canvas.querySelector<HTMLElement>('[data-fullmap-current="true"]');
    if (current) {
      viewport.scrollTop = pad + current.offsetTop * scale - viewport.clientHeight / 2;
      viewport.scrollLeft = pad + current.offsetLeft * scale - viewport.clientWidth / 2;
    }
  } else {
    viewport.scrollTop = 0;
    viewport.scrollLeft = 0;
  }
}

function measureDistrictFooter() {
  const board = root.querySelector<HTMLElement>('[data-district-fixed]');
  const footer = board?.querySelector<HTMLElement>('.nc-district-fixed-footer');
  if (board && footer) board.style.setProperty('--district-footer-height', `${footer.offsetHeight}px`);
}
window.addEventListener('resize', () => {
  measureDistrictFooter();
  if (!districtFullMapOpen) return;
  const viewport = root.querySelector<HTMLElement>('[data-fullmap-viewport]');
  layoutDistrictFullMap(viewport && districtFullMapZoom !== 'fit' ? { top: viewport.scrollTop, left: viewport.scrollLeft } : undefined);
});

let dismissedDistrictPickup: string | undefined;

function render(preserveFocus = false, selectedDistrictTile?: string) {
  const previousInventory = root.querySelector<HTMLElement>('.nc-s3-inv-list');
  const inventoryOffset = previousInventory?.scrollTop ?? 0;
  const previousJourney = root.querySelector<HTMLElement>('[data-journey-result]')?.dataset.journeyResult;
  const oldHexBoard = root.querySelector<HTMLElement>('[data-hex-board]');
  const oldHexScroll = oldHexBoard?.querySelector<HTMLElement>('[data-hex-viewport]')?.scrollTop;
  const oldHexPosition = oldHexBoard?.dataset.hexPosition;
  const previousFullMap = root.querySelector<HTMLElement>('[data-fullmap-viewport]');
  const oldFullMapScroll = previousFullMap ? { top: previousFullMap.scrollTop, left: previousFullMap.scrollLeft } : undefined;
  const oldRoster = preserveFocus && tab === 'roster' ? root.querySelector('[data-screen="roster"]') : null;
  const growthView = preserveFocus && tab === 'prep' && values.prepCategory === 'link' ? root.querySelector('.nc-link-growth') : null;
  const stageScroll = (oldRoster ?? growthView)?.closest<HTMLElement>('[data-opening-stage]')?.scrollTop;
  const list = root.querySelector<HTMLElement>('[data-stage4-list]');
  const listSelection = tab === 'explore' ? 'mapAreaSelect' : 'questSelect';
  const focused = document.activeElement;
  const listScroll = list && focused instanceof HTMLElement && focused.dataset[listSelection] ? list.scrollTop : undefined;
  const rosterActionId = oldRoster && focused instanceof HTMLElement && focused.dataset.rosterAction ? focused.dataset.actorId : undefined;
  const focusKey = preserveFocus && focused instanceof HTMLElement && root.contains(focused) ?
    ['select', 'run', 'command', 'tab', 'battlePanel', 'routeChoice', 'mapRegion', 'mapAreaSelect', 'questSelect', 'gearMode', 'gearOpenSlot', 'gearSelectItem', 'shopSlot', 'rosterPage', 'rosterInspect', 'autowalkStop'].find(key => focused.dataset[key] !== undefined) : undefined;
  const focusId = focusKey && focused instanceof HTMLElement ? focused.dataset[focusKey] : undefined;
  detailSheet?.close(false);
  detailSheet = undefined;
  worldSheet = undefined;
  forgeSheet = undefined;
  commands = new Map();
  currentPrimaryAction = undefined;
  const current = save;
  root.dataset.sessionMotionEnabled = String(playback.motion);
  const showEntry = entryState !== 'ready' || !current;
  const showIntro = !showEntry && shouldShowIntroPrologue(current);
  const fighting = Boolean(!showIntro && (battleActive() || finishingHit));
  gameAudio.setScene(!showEntry && !showIntro && current && (fighting || tab === 'explore' && !atDepartureHub(current))
    ? openingMusic(current, fighting) : 'home');
  root.dataset.musicScene = gameAudio.scene;
  if (showEntry) {
    clearIntroGuard();
    introWorldId = undefined;
    introStep = 0;
    closeDistrictFullMap();
    root.dataset.openingEntry = entryState;
    root.innerHTML = renderEntry();
  } else if (showIntro) {
    closeDistrictFullMap();
    armIntroPrologue(filmScope(current));
    root.dataset.openingEntry = 'prologue';
    root.innerHTML = renderIntroPrologue(introStep, introGuardActive);
  } else if (battleActive() || finishingHit) {
    clearIntroGuard();
    closeDistrictFullMap();
    delete root.dataset.openingEntry;
    const view = tacticalBattle(current, battleChoices, resumed, playback, true);
    commands = view.commands;
    root.innerHTML = frame(view.html + (notice && !finishingHit ? `<p role="status" class="no-notice">${esc(notice)}</p>` : ''), '', view);
    paintBattleTarget(view.highlightedTarget, view.targetCandidates);
    playback.attachSword(root, current);
  } else {
    clearIntroGuard();
    delete root.dataset.openingEntry;
    const currentResults = results.read(current);
    const pendingBodyOpp = current.story ? getNecromanceOpeningProgress(current).pendingAcquisitions[0] : undefined;
    const protectionReason = lastProtectedSettlement &&
      lastProtectedSettlement.worldId === current.worldId &&
      pendingBodyOpp?.opportunityId === lastProtectedSettlement.opportunityId
      ? { code: lastProtectedSettlement.code, label: lastProtectedSettlement.label }
      : undefined;
    const activeSettlement = pendingSettlement && pendingSettlement.worldId === current.worldId
      ? {
          battleId: pendingSettlement.battleId,
          firstClear: pendingSettlement.firstClear,
          growthLines: pendingSettlement.growthLines,
          protectionReason,
        }
      : protectionReason && currentResults.lastBattle
        ? { battleId: currentResults.lastBattle.id, protectionReason }
        : undefined;
    const view = openingView(current, tab, values, notice, currentResults, allowLegacyCampaign, highlightedEquipSlot, {
      selectedTileId: selectedDistrictTile,
      fullMapOpen: districtFullMapOpen,
      fullMapSelectedId: districtFullMapSelected,
      autoWalk: currentAutoWalkView(current),
      dismissedPickup: dismissedDistrictPickup,
      settlement: activeSettlement,
    }, lastUpgradeReport);
    if (tab === 'explore' && atDepartureHub(current) && !values.mapRegion) {
      delete values.mapNotice;
      if (values.mapArrival) values.arrivalShown = '1';
    } else if (values.arrivalShown) {
      delete values.mapArrival;
      delete values.arrivalShown;
    }
    commands = view.commands;
    currentPrimaryAction = view.primaryAction;
    let primaryHtml = '';
    if (view.primaryAction) {
      const pa = view.primaryAction;
      const tabAttr = pa.tab ? `data-tab="${esc(pa.tab)}"` : '';
      const disabledAttr = pa.disabled ? `disabled aria-description="${esc(pa.reason ?? '')}"` : '';
      const cancel = values.mapConfirm && tab === 'explore' && atDepartureHub(current)
        ? '<button type="button" class="nc-s2-btn-secondary" data-map-cancel>やめる</button>' : '';
      primaryHtml = `<div class="nb-primary-action-deck${cancel ? ' nc-s4-confirm-actions' : ''}">${cancel}<button type="button" class="nb-primary-btn" data-primary-action="${esc(pa.id)}" ${tabAttr} ${disabledAttr}><span>${esc(pa.label)}</span></button></div>`;
    }
    const hasNewQuest = getNecromanceOpeningRequests(current).some(request => request.status === 'AVAILABLE');
    const activeNav = tab === 'tactics' || (tab === 'prep' && values.prepCategory === 'link') ? 'roster' : tab === 'prep' ? 'home' : tab;
    const footerHtml = view.showingSettlement ? '' :
      `${view.storyActions ?? primaryHtml}<nav class="no-nav" aria-label="冒険の画面">${Object.entries(navTabs).map(([id, title]) =>
        nav(id as Tab, id === 'explore' && atDepartureHub(current) ? 'マップ' : title, activeNav === id, id === 'quests' && hasNewQuest)).join('')}</nav>`;
    root.innerHTML = frame(view.html, footerHtml) + (view.fullMapHtml ?? '');
  }
  const journeyId = root.querySelector<HTMLElement>('[data-journey-result]')?.dataset.journeyResult;
  if (journeyId && journeyId !== previousJourney) animateGrowth(root, false, isReducedMotion);
  if (!busy && !finishingHit && !finalDropVfx.locked && !resultPresentationPending) flushFieldGrowthAnimation();
  const hexBoard = root.querySelector<HTMLElement>('[data-hex-board]');
  const hexViewport = hexBoard?.querySelector<HTMLElement>('[data-hex-viewport]');
  const hexCurrent = hexBoard?.querySelector<HTMLElement>('[aria-current="location"]');
  if (hexViewport && hexCurrent) {
    hexViewport.scrollTop = hexBoard?.dataset.hexPosition === oldHexPosition && oldHexScroll !== undefined
      ? oldHexScroll : hexCurrent.offsetTop - hexViewport.clientHeight * .69;
  }
  measureDistrictFooter();
  if (districtFullMapOpen) layoutDistrictFullMap(oldFullMapScroll);
  if(!showEntry && !showIntro && !battleActive() && !finishingHit) void mountPreparationPortraits(root);
  const inventory = root.querySelector<HTMLElement>('.nc-s3-inv-list');
  if (inventory) {
    const item = inventory.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (item) inventory.scrollTop = inventoryOffset;
    if (item) item.scrollIntoView({ block: 'nearest' });
  }
  const replacementList = root.querySelector<HTMLElement>('[data-stage4-list]');
  if (replacementList && listScroll !== undefined) replacementList.scrollTop = listScroll;
  else if (replacementList) {
    const selected = replacementList.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (selected) replacementList.scrollTop = Math.max(0, selected.offsetTop + selected.offsetHeight - replacementList.clientHeight);
  }
  const roster = root.querySelector('[data-screen="roster"]');
  const stage = (roster ?? (growthView && root.querySelector('.nc-link-growth')))?.closest<HTMLElement>('[data-opening-stage]');
  if (stage && stageScroll !== undefined) stage.scrollTop = stageScroll;
  const replacement = rosterActionId ?
    roster?.querySelector<HTMLElement>(`[data-roster-action][data-actor-id="${CSS.escape(rosterActionId)}"]:not(:disabled)`) :
    focusKey === 'autowalkStop' ?
      root.querySelector<HTMLElement>('[data-autowalk-stop]:not(:disabled)') :
    focusKey && focusId ?
      root.querySelector<HTMLElement>(`[data-${focusKey.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase())}="${CSS.escape(focusId)}"]:not(:disabled)`) : null;
  let rosterFallback: HTMLElement | null | undefined;
  if (roster && focusKey === 'run' && focusId === 'policy') {
    rosterFallback = roster.querySelector<HTMLElement>('[data-select^="policy-"]');
  } else if (roster && (rosterActionId || focusKey === 'rosterPage')) {
    rosterFallback = roster.querySelector<HTMLElement>(focusKey === 'rosterPage' ? '[data-roster-page]:enabled' : '[data-roster-action]:enabled') ??
      roster.querySelector<HTMLElement>('[data-select="rosterCategory"]');
  }
  const allocationFallback = focusId === 'allocate-link' ? root.querySelector<HTMLElement>('[data-select="linkPreset"]') : null;
  if (preserveFocus) (replacement ?? rosterFallback ?? allocationFallback ?? root.querySelector<HTMLElement>('h1'))?.focus({ preventScroll: true });
}

function paintBattleTarget(id: string, candidates: readonly string[]) {
  const sheetCoversArena = Boolean(root.querySelector('[data-live-battle][data-battle-sheet-open="true"] [data-battle-sheet-host] .nc-battle-sheet'));
  root.querySelectorAll<HTMLElement>('[data-art-actor]').forEach(actor => {
    const selected = Boolean(id) && actor.dataset.artActor === id;
    actor.toggleAttribute('data-battle-targeted', selected);
    const marker = actor.querySelector<HTMLButtonElement>('[data-arena-target]');
    if (!marker) return;
    marker.hidden = sheetCoversArena || !candidates.includes(actor.dataset.artActor!);
    marker.setAttribute('aria-pressed', String(selected));
  });
}

function refreshBattleControls(focusSelector?: string, resetScroll = false) {
  const battle = root.querySelector<HTMLElement>('[data-live-battle]');
  const controls = battle?.querySelector<HTMLElement>('[data-battle-inputs]');
  const sheetHost = battle?.querySelector<HTMLElement>('[data-battle-sheet-host]');
  if (!save || !battle || !controls) return;
  const oldScroll = (sheetHost ?? controls).querySelector('.nc-battle-sheet-body')?.scrollTop ?? 0;
  const view = tacticalBattle(save, battleChoices, resumed, playback, true);
  commands = view.commands;
  const order = battle.querySelector<HTMLElement>('.nb-order');
  if (order) order.outerHTML = view.timelineHtml;
  if (sheetHost) sheetHost.innerHTML = view.sheetHtml;
  controls.innerHTML = view.controlsHtml;
  battle.dataset.battleSheetOpen = String(view.sheetOpen);
  paintBattleTarget(view.highlightedTarget, view.targetCandidates);
  const body = (sheetHost ?? controls).querySelector('.nc-battle-sheet-body');
  if (body && !resetScroll) body.scrollTop = oldScroll;
  if (resetScroll) {
    const stage = battle.closest('[data-opening-stage]');
    if (stage) stage.scrollTop = 0;
  }
  if (focusSelector) battle.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
}

function closeBattleControls() {
  battleChoices = Object.fromEntries(Object.entries(battleChoices).filter(([key]) =>
    key === 'battleDirective' || key.startsWith('directiveAbility-') || key.startsWith('directiveTarget-')));
  const opener = battleControlOpener || '[data-battle-panel="skills"]';
  refreshBattleControls(opener, true);
  root.querySelector(opener)?.scrollIntoView({ block: 'nearest' });
  battleControlOpener = '';
}

function autoUpgradeTargetAtBase(candidate: NecromanceSave): string | undefined {
  if (!atDepartureHub(candidate) || candidate.expedition.location !== 'SAFE') return undefined;
  if (candidate.combat && candidate.combat.phase !== 'SETTLED') return undefined;
  if (candidate.world?.manualPause || candidate.presentation?.narrative?.cursor) return undefined;
  if (candidate.ownership.opportunities.some(opportunity => opportunity.choice === null)) return undefined;
  const version = candidate.rules.rulesetVersion;
  if (version === NECROMANCE_OPENING_BOARD_VERSION) return NECROMANCE_OPENING_REQUEST_VERSION;
  const nextEdition = nextRegionUpgradeVersion(version);
  if (nextEdition) return nextEdition;
  if (version === NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION) return NECROMANCE_OPENING_BOSS_BREAK_VERSION;
  if (version === NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION) return NECROMANCE_CAMPAIGN_BOSS_BREAK_VERSION;
  if (version === NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION) return NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION;
  if (version === NECROMANCE_OPENING_RTR_QUESTS_VERSION) return NECROMANCE_OPENING_RTR_QUESTS_FULL_VERSION;
  if (version === NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION) return NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION;
  if (version === NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION) return NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION;
  if (version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION) return NECROMANCE_OPENING_RTR_QUESTS_VERSION;
  if (version === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION) return NECROMANCE_CAMPAIGN_RTR_QUESTS_VERSION;
  if (version === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION) return NECROMANCE_EQUIPMENT_RTR_QUESTS_VERSION;
  if (version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION) return NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION;
  if (version === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION) return NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION;
  if (version === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION) return NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_FULL_REGION_VERSION;
  if (version === NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION) return NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION;
  if (version === NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION) return NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION;
  if (version === NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION) return NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_AREA01_TUNING_VERSION;
  if (version === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION) return NECROMANCE_OPENING_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION;
  if (version === NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION) return NECROMANCE_CAMPAIGN_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION;
  if (version === NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION) return NECROMANCE_EQUIPMENT_RUSTED_TRIUMPHAL_ROAD_STAGE1_VERSION;
  if (version === NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE1_VERSION) return NECROMANCE_OPENING_BATTLE_REDESIGN_STAGE2_VERSION;
  if (version === NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE1_VERSION) return NECROMANCE_CAMPAIGN_BATTLE_REDESIGN_STAGE2_VERSION;
  if (version === NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE1_VERSION) return NECROMANCE_EQUIPMENT_BATTLE_REDESIGN_STAGE2_VERSION;
  if ([NECROMANCE_OPENING_RESCUE_VERSION, NECROMANCE_OPENING_HUNT_VERSION, NECROMANCE_OPENING_DISCOVERY_VERSION, NECROMANCE_OPENING_SLUICE_VERSION, NECROMANCE_OPENING_AREA_BOARD_VERSION, NECROMANCE_OPENING_GUARDHOUSE_VERSION, NECROMANCE_OPENING_BELL_TOWER_VERSION].includes(version)) {
    return NECROMANCE_OPENING_MONSTER_VARIETY_VERSION;
  }
  if ([NECROMANCE_CAMPAIGN_CYCLE_VERSION, NECROMANCE_EQUIPMENT_CYCLE_VERSION, NECROMANCE_FACTIONS_CYCLE_VERSION, NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION, NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION, NECROMANCE_FACTIONS_GUARDHOUSE_VERSION, NECROMANCE_CAMPAIGN_BELL_TOWER_VERSION, NECROMANCE_EQUIPMENT_BELL_TOWER_VERSION, NECROMANCE_FACTIONS_BELL_TOWER_VERSION].includes(version)) {
    return campaignMonsterVarietyVersionFor(version);
  }
  return undefined;
}

async function autoUpgrade(candidate: NecromanceSave, trigger: 'load' | 'command'): Promise<NecromanceSave> {
  // The original board supports a single in-sortie upgrade on reload.
  const resumeBoard = trigger === 'load' && candidate.rules.rulesetVersion === NECROMANCE_OPENING_BOARD_VERSION;
  if (!resumeBoard && !autoUpgradeTargetAtBase(candidate)) return candidate;
  let target: string | undefined;
  let resumed: NecromanceSave | undefined;
  try {
    await store.migrateAtBase(state => {
      if (resumeBoard && state.revision !== candidate.revision) return undefined;
      target = resumeBoard ? NECROMANCE_OPENING_REQUEST_VERSION : autoUpgradeTargetAtBase(state);
      if (!target || (state.revision !== candidate.revision && !regionEditionForVersion(target))) return undefined;
      return openingCommand(state, { kind: 'UPGRADE_EXECUTION', rulesetVersion: target });
    }, state => {
      openingView(state, resumeBoard && !atDepartureHub(state) ? 'explore' : 'home', {}, '', results.read(state), allowLegacyCampaign);
      resumed = state;
    });
    return resumed ?? candidate;
  } catch (error) {
    if (diagnostic(error) === 'STORAGE_CONFLICT') throw error;
    console.warn('Opening migration deferred', candidate.rules.rulesetVersion, target, error);
    return candidate;
  }
}

async function load(restoreFocus = false, backupIndex?: number) {
  if (busy) return;
  cancelDistrictAutoWalk('left-board');
  closeDistrictFullMap();
  busy = true;
  entryState = backupIndex === undefined ? 'loading' : 'restoring';
  recoveryBackups = [];
  render(restoreFocus);
  try {
    let loaded = backupIndex === undefined ? await store.load() : await store.restoreBackup(backupIndex);
    if (loaded) loaded = await autoUpgrade(loaded, 'load');
    delete values.mapDestination;
    delete values.mapConfirm;
    delete values.mapRegion;
    delete values.mapAreas;
    delete values.returnToMap;
    delete values.prepReturnToResult;
    delete values.journeyResult;
    storyReturn = undefined;
    playback.cues = [];
    battleChoices = {};
    battleControlOpener = '';
    pendingGrowthBattle = undefined;
    pendingGrowthToast = undefined;
    pendingBindingToast = undefined;
    armedAutoMaterial = undefined;
    autoMaterialInFlight = null;
    lastProtectedSettlement = undefined;
    clearResultToasts();
    for (const key of Object.keys(values)) {
      if (key.startsWith('mapLastRegion') || ['mapDepth', 'mapArrival', 'mapNotice', 'pendingDepth'].includes(key)) delete values[key];
    }
    settlementFilms = [];
    save = loaded;
    if (loaded && !supportsOpening(loaded)) {
      persistPendingSettlement(undefined);
      entryState = 'unsupported';
      notice = 'この保存の実行版に対応する画面で開いてください。';
    } else {
      if (loaded) {
        results.read(loaded);
        const restoredSettlement = readStoredPendingSettlement(loaded);
        persistPendingSettlement(restoredSettlement);
      } else {
        persistPendingSettlement(undefined);
      }
      entryState = 'ready';
      notice = backupIndex === undefined ? '' : 'バックアップから冒険を復元しました。';
      resumed = Boolean(battleActive());
      if (loaded?.presentation?.narrative?.cursor) {
        const entryId = loaded.presentation.narrative.cursor.entryId;
        tab = readerTab(loaded, entryId);
        values.questCategory = 'story';
        values.story = entryId;
      } else if (loaded && !atDepartureHub(loaded)) {
        tab = 'explore';
      } else if (backupIndex !== undefined) {
        tab = 'home';
      }
    }
  } catch (error) {
    console.warn('Opening load failed', error);
    save = undefined;
    entryState = 'recovery';
    if (backupIndex === undefined) {
      recoveryBackups = store.backupCandidates().filter(candidate => supportsOpening(candidate.save));
      notice = recoveryBackups.length ? '現在の保存を開けません。読み直すか、端末のバックアップを確認してください。' :
        '保存を読み込めませんでした。ブラウザーの保存設定を確認して読み直してください。';
    } else {
      notice = diagnostic(error) === 'STORAGE_CONFLICT' ? '別のタブで進行が更新されました。保存を読み直してください。' :
        'バックアップを復元できませんでした。端末の空き容量や保存設定を確認して、保存を読み直してください。';
    }
  } finally {
    busy = false;
    render(restoreFocus);
    root.querySelector('[data-current-story-line]')?.scrollIntoView({ block: 'nearest' });
    scheduleAutomaticTurn();
  }
}

function reviewBackup(opener: HTMLButtonElement, index: number) {
  const backup = recoveryBackups.find(candidate => candidate.index === index)?.save;
  if (!backup) return;
  const place = recoveryLocation(backup);
  const vitals = backup.inventory.resourcesByOwner[backup.identity.protagonistId];
  const inBattle = backup.combat && backup.combat.phase !== 'SETTLED';
  openDetail(opener, 'バックアップを復元', `
    <dl>
      <div><dt>再開場所</dt><dd>${esc(place)}${inBattle ? '・戦闘の途中' : ''}</dd></div>
      <div><dt>保存番号</dt><dd>${backup.revision}</dd></div>
      <div><dt>主人公の状態</dt><dd>HP ${vitals.hp} / SP ${vitals.sp}</dd></div>
    </dl>
    <p>現在のデータを退避し、この時点に戻ります。それ以降の進行は引き継がれません。</p>
    <button type="button" data-restore-backup="${index}">このバックアップに戻す</button>`);
}

async function commit(operation?: Operation, options?: { readonly source?: 'USER' | 'AUTO_DISCOVERY'; readonly autoSpeciesId?: string }) {
  if (busy || presentationLocked() || finishingHit || entryState !== 'ready') return false;
  if (autoMaterialInFlight !== null && options?.source !== 'AUTO_DISCOVERY') return false;
  if (operation && save && isSettlementBlocking(save) && !['ACQUIRE', 'WORLD_SET_PAUSE'].includes(operation.kind)) {
    return false;
  }
  const restricted = trialRestrictionReason(operation, allowLegacyCampaign);
  if (restricted) {
    notice = restricted;
    render(true);
    return false;
  }
  const t0 = performance.now();
  if (!operation || operation.kind !== 'OPENING_BOARD_STEP') {
    cancelDistrictAutoWalk('interruption');
    closeDistrictFullMap();
  }
  busy = true;
  root.setAttribute('aria-busy', 'true');
  root.setAttribute('aria-disabled', 'true');
  const tAccepted = performance.now();
  let tSaved = tAccepted;
  notice = '';
  window.clearTimeout(automaticTurn);
  playback.stopSword();
  finalDropVfx.clear();
  clearResultToasts();
  pendingGrowthToast = undefined;
  pendingBindingToast = undefined;
  store.setWorldHidden(document.hidden);
  let play = false;
  let closedStory = false;
  let reconstructedRoster = false;
  let showReturnResults = false;
  let jingle: JingleName | undefined;
  let effect: EffectName | undefined;
  let resultDrops: FinalDrop[] = [];
  const playResult = (restored: () => void) => {
    if (!committed) { restored(); return; }
    if (jingle) void gameAudio.playJingle(jingle);
    const motion = !isReducedMotion() && !document.hidden;
    // Preserve the one-result-SE-per-command contract and existing priority.
    // A featured drop schedules that sample once at its approved impact timing.
    const synchronizedDrop = effect !== undefined && effect === featuredDropEffect(resultDrops);
    if (motion && finalDropVfx.drop(root, resultDrops, synchronizedDrop, restored)) {
      if (effect && !synchronizedDrop) void gameAudio.playEffect(effect, jingle ? 0.6 : 0);
      return;
    }
    if (effect) void gameAudio.playEffect(effect, jingle ? 0.6 : 0);
    restored();
  };
  let newFilms: string[] = [];
  let committed = false;
  try {
    if (!operation && !save) {
      entryState = 'starting';
      render(true);
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      save = await store.start({ worldId: newWorldId(), seed, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION });
      filmBookmark(filmScope(save),'enabled',1);
      entryState = 'ready';
      tSaved = performance.now();
      committed = true;
    } else if (operation && save) {
      const wasFighting = battleActive();
      const before = save;
      const storyPosition = operation.kind === 'STORY_OPEN' && !before.presentation?.narrative?.cursor ? stagePosition() : undefined;
      const result = await store.dispatch(openingCommand(save, operation));
      tSaved = performance.now();
      save = store.snapshot();
      if (operation.kind === 'OPENING_DISMISS_PROLOGUE') filmBookmark(filmScope(save),'intro',introStep + 1 === INTRO_PROLOGUE_LINES.length ? -1 : -2);
      if (operation.kind !== 'UPGRADE_EXECUTION' && filmBookmark(filmScope(save),'enabled') === 1) {
        newFilms = newFilmsForCommand(before,save,capitalAreas);
      }
      if (operation.kind === 'STORY_OPEN') {
        if (storyPosition) storyReturn = { tab, position: storyPosition };
        values.story = operation.entryId;
        rememberReader(save);
      }
      if (before.presentation?.narrative?.cursor && !save.presentation?.narrative?.cursor) {
        closedStory = true;
        rememberReader(save);
      }
      results.observe(before,save);
      if (atDepartureHub(before) && !atDepartureHub(save)) {
        delete values.journeyResult;
      }
      if (operation.kind === 'OPENING_BEGIN') delete values.mapConfirm;
      if (!atDepartureHub(save)) {
        delete values.mapDestination;
        delete values.mapConfirm;
        delete values.mapRegion;
        delete values.mapAreas;
        delete values.returnToMap;
      }
      const toggledPause = operation.kind === 'WORLD_SET_PAUSE';
      if (!toggledPause) playback.record(before, save, result);
      const routineUndead = operation.kind === 'ADVANCE' && before.campaign?.active && before.combat && save.combat?.phase !== 'SETTLED' &&
        (before.combat.depth === campaignThroneApproachRules.defenseDepth || before.combat.depth === campaignFinaleRules.depth) &&
        before.combat.participants.some(actor => actor.id === before.combat!.activeId && actor.role === 'UNDEAD') &&
        before.combat.control?.pendingDirective?.actorId !== before.combat.activeId &&
        playback.cues.every(cue => ['hit', 'guard', 'support', 'ineffective'].includes(cue.kind));
      if (!toggledPause) automaticTurnDelay = routineUndead ? routineUndeadDelay : standardTurnDelay;
      play = !toggledPause && playback.cues.length > 0 && !routineUndead;
      if (operation.kind === 'OPENING_ENCOUNTER' || !wasFighting && battleActive() || operation.kind === 'CAMPAIGN_HUNT' || operation.kind === 'CAMPAIGN_CONFRONT' || operation.kind.startsWith('ACT') || operation.kind === 'FORM_PASS') {
        battleChoices = {};
        battleControlOpener = '';
      } else if (operation.kind === 'FORM_ACTIVATE') {
        battleChoices = playback.willPlayMajor ? {} : { battlePanel: 'skills' };
        battleControlOpener = '';
      }
      const report = results.read(save);
      if (report.lastBattle && save.events.outbox.slice(before.events.outbox.length).some(e => e.eventId === report.lastBattle!.id)) {
        pendingGrowthBattle = document.hidden || isReducedMotion() ? undefined : report.lastBattle.id;
      }
      const journey = report.journeys.at(-1);
      const returnedToBase = Boolean(journey?.status === 'RETURNED' && journey.endRevision === result.revision);
      const beforeBoard = getNecromanceOpeningBoard(before);
      const defExitId = beforeBoard?.areaId ? getRegisteredRegionArea(beforeBoard.areaId)?.area.exitTileId : undefined;
      const returned = returnedToBase || operation.kind === 'RETURN' || operation.kind === 'CAMPAIGN_RETURN' ||
        operation.kind === 'OPENING_BOARD_STEP' && (operation.tileId === 'exit' || operation.tileId === 'sluice_exit' || operation.tileId === 'guardhouse_exit' || operation.tileId === 'c_exit' || (defExitId !== undefined && operation.tileId === defExitId));
      if (operation.kind !== 'UPGRADE_EXECUTION') {
        const beforeUpgrade = save;
        save = await autoUpgrade(save, 'command');
        if (save !== beforeUpgrade) results.observe(beforeUpgrade, save);
      }
      observeMapUnlock(before, save, values, returned);
      showReturnResults = returnedToBase && operation.kind !== 'CAMPAIGN_RETURN';
      if (showReturnResults) {
        tab = 'quests';
        values.questCategory = 'results';
        values.journeyResult = journey?.id ?? '';
        jingle = 'victory';
      } else if (returned) tab = 'home';
      else if (wasFighting && !battleActive()) tab = 'explore';
      if (wasFighting && !battleActive()) {
        if (save.combat?.outcome === 'DEFEAT') jingle = 'defeat';
        else if (save.combat?.outcome === 'VICTORY') {
          const battleScene = openingMusic(before, true);
          if (battleScene === 'battleArea' || battleScene === 'battleRegion' || battleScene === 'battleDepth') {
            jingle = 'victory';
          }
        }
      }
      if (operation.kind === 'UPGRADE_EXECUTION' && hasNecromanceEquipmentSystem(operation.rulesetVersion) && !hasNecromanceEquipmentSystem(before.rules.rulesetVersion)) {
        tab = 'prep';
        if (values.prepCategory !== 'shop') values.prepCategory = 'equipment';
        values.gearMode = values.prepCategory === 'shop' ? 'shop' : 'equip';
        values.gearView = 'overview';
        delete values.gearSelectedItem;
        lastUpgradeReport = undefined;
        notice = '切替前の保存を保管し、武具・強化・店を利用できるようにしました。';
      }
      else if (operation.kind === 'BUY_ITEM') {
        const eq = save.inventory.equipment;
        const bought = eq?.items.at(-1);
        if (bought) {
          values.lastBoughtItemId = bought.id;
          delete values.lastBoughtMedicine;
          notice = `${equipmentNameWithType(bought)}を購入しました。`;
        } else {
          notice = '武具を購入しました。';
        }
      }
      else if (operation.kind === 'WORLD_BUY_MEDICINE') {
        if (tab === 'prep' && values.prepCategory === 'shop') {
          values.lastBoughtMedicine = 'true';
          delete values.lastBoughtItemId;
        }
        notice = '携行薬を1個買いました。';
      }
      else if (operation.kind === 'CAMPAIGN_REFIT') notice = '予備武器に持ち替えました。';
      else if (operation.kind === 'EQUIP_ITEM') {
        const equippedItem = save.inventory.equipment?.items.find(i => i.id === operation.itemId);
        values.gearView = 'overview';
        delete values.gearSelectedItem;
        lastUpgradeReport = undefined;
        if (equippedItem) {
          values.equipmentSlot = equippedItem.slot;
          flashEquippedSlot(equippedItem.slot);
        }
        notice = equippedItem ? `${equipmentNameWithType(equippedItem)}を装着しました。` : '装備を変更しました。';
      }
      else if (operation.kind === 'UPGRADE_ITEM') {
        const prevItem = before.inventory.equipment?.items.find(i => i.id === operation.itemId);
        const nextItem = save.inventory.equipment?.items.find(i => i.id === operation.itemId);
        const rebuilt = prevItem?.equipmentClass === 'WORN' && nextItem?.equipmentClass === 'SHOP';
        if (nextItem) {
          lastUpgradeReport = { before, after: save, itemId: nextItem.id, rebuilt };
          values.equipmentSlot = nextItem.slot;
          values.gearSelectedItem = nextItem.id;
          values.gearView = 'enhance-result';
        }
        notice = nextItem
          ? (rebuilt ? `${equipmentNameWithType(nextItem)}へ作り直しました。` : `${equipmentNameWithType(nextItem)}を +${nextItem.plusLevel} に強化しました。`)
          : '武具を強化しました。';
      }
      else if (operation.kind === 'DISMANTLE_ITEM') {
        values.gearSelectedItem = '';
        lastUpgradeReport = undefined;
      }
      else if (operation.kind === 'PREPARE_FIRST_UNDEAD') {
        tab = 'explore';
        notice = '作戦が解禁されました';
      }
      else if (operation.kind === 'SET_OPENING_TACTIC_PRESET') {
        notice = '使う作戦を切り替えました。';
      }
      else if (operation.kind === 'SET_UNDEAD_TACTICS') {
        for (const key of Object.keys(values)) {
          if (key.startsWith('tacticRow-' + operation.individualId + '-')) delete values[key];
        }
        delete values.tacticsView;
        delete values.tacticDraftJson;
        delete values.tacticDraftUnit;
        delete values.tacticEditIndex;
        delete values.tacticEditSkill;
        delete values.tacticEditCondition;
        notice = '死霊の作戦を保存しました。';
      }
      else if (tab === 'roster' && operation.kind === 'PREPARE') {
        const added = save.ownership.deployedIds.find(id => !before.ownership.deployedIds.includes(id));
        const removed = before.ownership.deployedIds.find(id => !save!.ownership.deployedIds.includes(id));
        if (values.rosterView === 'swap') {
          delete values.rosterView;
          delete values.swapCandidate;
        }
        if (added && removed) {
          notice = `${save.actors.undeadById[removed].name}と${save.actors.undeadById[added].name}を入れ替えました。`;
        } else {
          if (added) notice = save.actors.undeadById[added].name + 'を出撃枠に加えました。';
          if (removed) notice = save.actors.undeadById[removed].name + 'を出撃枠から外しました。';
        }
      } else if (tab === 'roster' && operation.kind === 'PREPARE_TACTICS') {
        notice = '個体の方針を更新しました。';
      } else if (operation.kind === 'PREPARE_TACTICS') {
        for (const key of Object.keys(values)) {
          if (key.startsWith('loadout-')) delete values[key];
        }
        delete values.skillView;
        notice = '技の装着を更新しました。';
      } else if (tab === 'roster' && operation.kind === 'RECONSTRUCT') {
        notice = save.actors.undeadById[operation.individualId].name + 'を同じ核から再構成しました。';
        if (values.rosterCategory === 'dispersed') selectRosterIndividual(save, operation.individualId, true);
        reconstructedRoster = true;
      }
      else if (operation.kind === 'ALLOCATE_LINK_POINTS') {
        delete values.linkPreset;
        notice = '死霊術の連結配分を更新しました。';
      }
      else if (operation.kind === 'WORLD_USE_MEDICINE' || operation.kind === 'RECOVER') {
        const previous = before.inventory.resourcesByOwner[before.identity.protagonistId];
        const current = save.inventory.resourcesByOwner[save.identity.protagonistId];
        const restored = [current.hp > previous.hp ? `HP +${current.hp - previous.hp}` : '',
          current.sp > previous.sp ? `SP +${current.sp - previous.sp}` : ''].filter(Boolean);
        notice = operation.kind === 'WORLD_USE_MEDICINE' ? '主人公の傷を手当てしました。' : '主人公と離散していない死霊のHPとSPを回復しました。';
        if (restored.length) notice += ' 主人公 ' + restored.join(' / ');
      }
      else if (returned) {
        notice = hasNecromanceCycleRewards(save.rules.rulesetVersion) ? '拠点へ帰還しました。' : '拠点へ帰還しました。傷がある場合は準備で回復できます。';
      }
      else if (wasFighting && !battleActive()) {
        finishingHit = tab === 'explore' && playback.canPresentHit(save);
        const battleResult = report.lastBattle;
        const settledVictory = save.combat?.outcome === 'VICTORY' && Boolean(battleResult);
        lastProtectedSettlement = undefined;
        if (settledVictory && battleResult) {
          const firstClear = detectFirstClear(before, save, battleResult);
          const growthLines = battleGrowthToastLines(before, save, battleResult);
          const hasPendingBody = getNecromanceOpeningProgress(save).pendingAcquisitions.some(
            item => item.opportunityId === battleResult.body?.opportunityId,
          );
          const plan = classifyBattleOutcome(battleResult, { hasPendingBody, firstClear });
          if (plan.showPanel) {
            persistPendingSettlement({
              worldId: save.worldId,
              battleId: battleResult.id,
              journeyId: journey?.id,
              firstClear,
              growthLines: growthLines.length ? growthLines : undefined,
            });
          } else {
            persistPendingSettlement(undefined);
          }
          armedAutoMaterial = hasPendingBody && battleResult.body
            ? {
                worldId: save.worldId,
                battleId: battleResult.id,
                opportunityId: battleResult.body.opportunityId,
                expectedRevision: save.revision,
                firstClear,
              }
            : undefined;
          if (growthLines.length) pendingGrowthToast = { battleId: battleResult.id, lines: growthLines };
        } else {
          armedAutoMaterial = undefined;
          persistPendingSettlement(undefined);
        }
        notice = save.combat?.outcome === 'VICTORY' && battleResult ? battleResultText(battleResult) :
          save.combat?.outcome === 'DEFEAT' ? '安全点に退避しました。準備で回復できます。' : '戦闘から退きました。';
        const finalCue = playback.cues.at(-1);
        if (finalCue && save.combat?.outcome!=='VICTORY') {
          const finalDefId = before.combat ? before.story?.encounters[before.combat.encounterId]?.definitionId : undefined;
          const finalTuning = openingEncounterCombatRules(before, finalDefId);
          notice += ' ' + playback.description(finalCue, id => {
            if (id === before.identity.protagonistId) return '主人公';
            return before.actors.undeadById[id]?.name ?? (before.combat?.participants.find(actor => actor.id === id)?.role === 'RESCUE' ? '救援対象' : '敵');
          }, abilityName, finalTuning?.intentLabel, finalTuning?.directAttackLabel);
        }
      } else if (operation.kind === 'ACQUIRE') {
        const body=save.ownership.opportunities.find(o=>o.opportunityId===operation.opportunityId);
        lastProtectedSettlement = undefined;
        if (armedAutoMaterial?.opportunityId === operation.opportunityId) armedAutoMaterial = undefined;
        const remainingPending = getNecromanceOpeningProgress(save).pendingAcquisitions.length;
        if (remainingPending === 0) {
          if (options?.source === 'AUTO_DISCOVERY') {
            const keepPanel = Boolean(
              pendingSettlement &&
              pendingSettlement.worldId === save.worldId &&
              report.lastBattle?.id === pendingSettlement.battleId &&
              classifyBattleOutcome(report.lastBattle, { hasPendingBody: false, firstClear: pendingSettlement.firstClear }).showPanel,
            );
            if (!keepPanel) persistPendingSettlement(undefined);
          } else {
            persistPendingSettlement(undefined);
          }
        }
        if (operation.choice === 'ACQUIRE') {
          const boundName = body?.individualId ? save.actors.undeadById[body.individualId]?.name : undefined;
          const succeeded = body?.bindingAttempt ? body.bindingAttempt.success : Boolean(boundName);
          pendingBindingToast = succeeded
            ? {
                tone: 'success',
                title: '死霊化 成功',
                detail: boundName
                  ? (body?.bindingAttempt?.chanceBps === 10000 && save.expedition.siteId === 'D1_ENTRY'
                    ? `${boundName}を迎えました（石垣の陰で配備）`
                    : `${boundName}を迎えました（安全点で配備）`)
                  : '新しい死霊を迎えました',
              }
            : {
                tone: 'failure',
                title: '死霊化 失敗',
                detail: '戦利品は受け取り済みです',
              };
        } else if (operation.choice === 'MATERIAL') {
          const remnantsDelta = save.inventory.wallet.researchRemnants - before.inventory.wallet.researchRemnants;
          if (options?.source === 'AUTO_DISCOVERY') {
            const speciesName = safeSpeciesName(body?.speciesId ?? options.autoSpeciesId) ?? '既知種';
            pendingBindingToast = {
              tone: 'neutral',
              title: '発見優先 · 自動素材化',
              detail: `${speciesName} → 研究残滓 +${remnantsDelta}`,
              autoMaterialOpportunityId: operation.opportunityId,
            };
          } else {
            pendingBindingToast = { tone: 'neutral', title: '素材化', detail: `研究残滓 +${remnantsDelta}` };
          }
        } else if (operation.choice === 'PASS') {
          pendingBindingToast = { tone: 'neutral', title: '見送り', detail: '身体を見送りました' };
        }
        notice=body?.bindingAttempt?'':operation.choice==='ACQUIRE'&&body?.individualId?save.actors.undeadById[body.individualId].name+'を獲得しました。安全点で配備できます。':
          operation.choice==='MATERIAL'
            ? (options?.source === 'AUTO_DISCOVERY'
                ? `${safeSpeciesName(body?.speciesId ?? options.autoSpeciesId) ?? '既知種'}を自動素材化しました（研究残滓 +${save.inventory.wallet.researchRemnants - before.inventory.wallet.researchRemnants}）。`
                : '研究素材を採取しました。')
            : operation.choice==='PASS'?'身体を見送りました。':'';
      }
      if (returned || battleActive()) persistPendingSettlement(undefined);
      const newEvents = save.events.outbox.slice(before.events.outbox.length);
      if (returnedToBase && journey?.baseRecovery?.length || newEvents.some(event => event.kind === 'BASE_RECOVERED' && Array.isArray(event.payload.restored) && event.payload.restored.length)) {
        notice = (notice ? notice + ' ' : '') + '拠点でHPとSPが回復しました。';
      }
      const gate = save.progression.jobs?.gate ?? 1;
      const unlocked = gate > (before.progression.jobs?.gate ?? 1);
      const won = !!wasFighting && !battleActive() && save.combat?.outcome === 'VICTORY';
      const acquired = operation.kind === 'ACQUIRE' && operation.choice === 'ACQUIRE'
        ? save.ownership.opportunities.find(o => o.opportunityId === operation.opportunityId) : undefined;
      resultDrops = won ? acquiredDropItems(report.lastBattle?.drops ?? []) : [];
      const masteryJobId = report.lastBattle?.mastery?.jobId ?? save.progression.jobs?.current;
      const jobStarUp = Boolean(
        won && masteryJobId && before.progression.jobs && save.progression.jobs &&
        jobStars(save.progression.jobs, masteryJobId) > jobStars(before.progression.jobs, masteryJobId),
      );
      effect = resultEffect({
        unlocked,
        binding: acquired?.bindingAttempt?.success ?? (acquired?.individualId ? true : undefined),
        pickup: newEvents.some(event => event.kind === 'OPENING_BOARD_SUPPLY_FOUND'),
        drops: won ? resultDrops : undefined,
        leveled: won && (save.progression.hero.level > before.progression.hero.level || jobStarUp),
      });
      if (unlocked) {
        notice = gate === 3 ? (availableMaps(save).some(map => map.depth === 5) ? '深度5「直轄深域の外周」と3次職が解放されました。拠点の「職」で転職条件を確認できます。' : '3次職が解放されました。拠点の「職」で確認できます。')
          : '新しい1次職と2次職が解放され、魔神化を習得しました。拠点の「職」で転職できます。';
      }
      if (operation.kind === 'AWAKEN') {
        const effect = newEvents.find(e=>e.kind==='UNDEAD_AWAKENED');
        notice = save.actors.undeadById[operation.individualId].name + '　' + String(effect?.payload.name ?? '') + 'を覚醒しました。';
        reconstructedRoster = true;
      }
      if (operation.kind === 'CATCH_UP') {
        notice = 'Lv.' + save.actors.undeadById[operation.individualId].growth.level + ' に育ちました。';
        reconstructedRoster = true;
      }
      if (operation.kind === 'JOB_CHANGE') notice = necromanceJobs[operation.jobId].label + 'に転職しました。';
      resumed = false;
      committed = true;
    }
  } catch (error) {
    const code = diagnostic(error);
    const isQuotaError = error instanceof DOMException && error.name === 'QuotaExceededError';
    const mustReload = !operation || !code || ['STORAGE_CONFLICT', 'STORE_STOPPED', 'SUPPLY_SIMULATION_FAULT'].includes(code) ||
      isQuotaError ||
      operation.kind === 'ADVANCE' && code !== 'WORLD_HIDDEN_PAUSED';
    if (options?.source === 'AUTO_DISCOVERY' && operation?.kind === 'ACQUIRE') {
      recordDiscoveryLog({
        worldId: save?.worldId ?? '',
        revision: save?.revision ?? 0,
        opportunityId: operation.opportunityId,
        speciesId: options.autoSpeciesId ?? null,
        speciesName: safeSpeciesName(options.autoSpeciesId),
        action: 'MANUAL',
        outcome: 'COMMIT_FAILED',
        reason: code ?? (error instanceof Error ? error.name : 'SAVE_FAILED'),
        reasonLabel: mustReload
          ? '保存競合または保存失敗のため自動素材化を中止しました'
          : '自動素材化を確定できないため手動確認へ戻しました',
        remnantsDelta: 0,
        errorCode: code ?? (error instanceof Error ? error.name : 'SAVE_FAILED'),
      });
      if (!mustReload && save) {
        lastProtectedSettlement = {
          worldId: save.worldId,
          opportunityId: operation.opportunityId,
          code: code ?? 'COMMIT_FAILED',
          label: '自動素材化を中止し手動確認へ戻しました',
        };
      }
    }
    if (mustReload) entryState = 'recovery';
    notice = isQuotaError ?
      '端末の保存容量が足りません。空き容量を確認してから、保存を読み直してください。' :
      options?.source === 'AUTO_DISCOVERY' && !mustReload ?
        '自動素材化を確定できませんでした。手動で選択してください。' :
      code ? openingError(error) : '保存を確定できませんでした。保存を読み直してください。';
  } finally {
    busy = false;
    resultPresentationPending = true;
    root.removeAttribute('aria-busy');
    root.removeAttribute('aria-disabled');
    render(true);
    if (showReturnResults) root.querySelector<HTMLElement>('.nb-stage-title')?.focus();
    if (reconstructedRoster) focusRosterDetail();
    if (committed && operation?.kind === 'AWAKEN') root.querySelector('.nu-awake')?.classList.add('nu-flash');
    if (committed && battleActive() && save) {
      const event = save.events.outbox.slice(-30).reverse().find(e => e.kind === 'UNDEAD_EFFECT' && e.causeCommandId === save!.receipts.commands.at(-1)?.commandId);
      const host = root.querySelector('.nc-battle-art');
      if (host && event) {
        const badge = document.createElement('small');
        badge.className = 'nu-battle';
        badge.textContent = String(event.payload.name) + ' +' + event.payload.amount;
        host.append(badge);
        setTimeout(()=>badge.remove(),1250);
      }
    }
    if (closedStory) {
      const selector = tab === 'quests' ? '[data-run="open-story"]' : '[data-run="local-story"]';
      if (storyReturn?.tab === tab) restoreStage(storyReturn.position, selector);
      else root.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
      storyReturn = undefined;
    } else if (operation?.kind === 'STORY_OPEN' || operation?.kind === 'STORY_NEXT') {
      root.querySelector('[data-current-story-line]')?.scrollIntoView({ block: 'nearest' });
    }
    const tPresentation = performance.now();
    const sample: OpeningMetricSample = {
      index: samples.length + 1,
      operationKind: operation?.kind ?? 'START',
      inputAcceptedMs: Number((tAccepted - t0).toFixed(3)),
      saveCommittedMs: Number((tSaved - t0).toFixed(3)),
      presentationStartedMs: Number((tPresentation - t0).toFixed(3)),
      controlRestoredMs: Number((tPresentation - t0).toFixed(3)),
      hadPlayback: play,
      revision: save?.revision ?? 0,
    };
    samples.push(sample);
    const restored = () => {
      resultPresentationPending = false;
      if (save && newFilms.length && !battleActive()) {
        const board = save.openingProgress?.board;
        const regional = board?.definitionAreas && typeof board.activeArea === 'string' &&
          Object.hasOwn(board.definitionAreas,board.activeArea);
        if (settlementFilms.length || (regional && (isSettlementBlocking(save) || pendingGrowthToast || pendingBindingToast))) {
          settlementFilms.push(...newFilms);
        } else if (!document.querySelector('dialog[open]')) {
          showFilms(filmScope(save),newFilms,isReducedMotion(),true);
        }
      }
      sample.controlRestoredMs = Number((performance.now() - t0).toFixed(3));
      if (operation?.kind === 'FORM_ACTIVATE' && battleActive() && save?.combat?.control?.form?.state.kind === 'ACTIVE') {
        battleChoices = { battlePanel: 'skills' };
        refreshBattleControls('.nc-battle-sheet h2', true);
      }
      flushFieldGrowthAnimation();
      if (pendingGrowthToast && save && results.read(save).lastBattle?.id === pendingGrowthToast.battleId) {
        const lines = pendingGrowthToast.lines;
        pendingGrowthToast = undefined;
        showGrowthToast(lines);
      } else {
        pendingGrowthToast = undefined;
      }
      if (pendingBindingToast) {
        const feedback = pendingBindingToast;
        pendingBindingToast = undefined;
        showBindingFeedbackToast(feedback);
      }
      flushSettlementFilms();
      scheduleAutomaticTurn();
      if (operation?.kind !== 'ACQUIRE' && armedAutoMaterial) {
        queueMicrotask(() => { void maybeExecuteAutoMaterialization(); });
      }
    };
    const finishedBattlePresentation = play && finishingHit;
    if (play) playback.play(root, save, finishedBattlePresentation || playback.willPlayMajor ? () => {
      if (finishedBattlePresentation) {
        finishingHit = false;
        render(true);
        playResult(restored);
      } else restored();
    } : undefined);
    if (!finishedBattlePresentation) playResult(() => {
      if (!playback.cinematicLocked) restored();
    });
    scheduleAutomaticTurn();
  }
  return committed;
}

/**
 * Re-verifies the latest revision, opportunityId, settings, and input-resume conditions
 * after finishingHit + FinalVfx have completed, then issues canonical ACQUIRE(MATERIAL) at most once.
 * Never triggered from render() or busy release.
 */
async function maybeExecuteAutoMaterialization() {
  const candidate = armedAutoMaterial;
  if (!candidate) return;
  armedAutoMaterial = undefined;
  const attemptKey = `${candidate.worldId}:${candidate.opportunityId}`;
  if (autoMaterialAttempted.has(attemptKey)) {
    recordDiscoveryLog({
      worldId: candidate.worldId,
      revision: save?.revision ?? candidate.expectedRevision,
      opportunityId: candidate.opportunityId,
      speciesId: null,
      speciesName: null,
      action: 'MANUAL',
      outcome: 'ABORTED_DUPLICATE',
      reason: 'ALREADY_ATTEMPTED',
      reasonLabel: '同一候補への二重実行を防止しました',
      remnantsDelta: 0,
    });
    return;
  }
  autoMaterialAttempted.add(attemptKey);

  if (document.hidden) {
    const opp = save?.ownership.opportunities.find(o => o.opportunityId === candidate.opportunityId);
    const readRes = readDiscoveryPrioritySettings(candidate.worldId);
    if (readRes.settings.enabled) {
      lastProtectedSettlement = {
        worldId: candidate.worldId,
        opportunityId: candidate.opportunityId,
        code: 'TAB_HIDDEN',
        label: 'タブ非表示のため手動確認へ戻しました',
      };
    }
    recordDiscoveryLog({
      worldId: candidate.worldId,
      revision: save?.revision ?? candidate.expectedRevision,
      opportunityId: candidate.opportunityId,
      speciesId: opp?.speciesId ?? null,
      speciesName: safeSpeciesName(opp?.speciesId),
      action: 'MANUAL',
      outcome: 'ABORTED_HIDDEN',
      reason: 'TAB_HIDDEN',
      reasonLabel: 'タブ非表示のため自動素材化を中止し手動確認へ戻しました',
      remnantsDelta: 0,
    });
    if (save && !busy && !finishingHit && !battleActive()) render(false);
    return;
  }

  if (busy || finishingHit || presentationLocked() || entryState !== 'ready' || !save ||
    detailSheet?.getElement().open || worldSheet || forgeSheet || autoMaterialInFlight !== null) {
    recordDiscoveryLog({
      worldId: candidate.worldId,
      revision: save?.revision ?? candidate.expectedRevision,
      opportunityId: candidate.opportunityId,
      speciesId: null,
      speciesName: null,
      action: 'MANUAL',
      outcome: 'ABORTED_BUSY_OR_MODAL',
      reason: 'INPUT_NOT_READY',
      reasonLabel: '入力再開条件が成立していないため手動確認へ戻しました',
      remnantsDelta: 0,
    });
    return;
  }

  if (save.worldId !== candidate.worldId || save.revision !== candidate.expectedRevision) {
    recordDiscoveryLog({
      worldId: candidate.worldId,
      revision: save.revision,
      opportunityId: candidate.opportunityId,
      speciesId: null,
      speciesName: null,
      action: 'MANUAL',
      outcome: 'ABORTED_STALE',
      reason: 'REVISION_CHANGED',
      reasonLabel: '最新revisionが更新されたため自動素材化を中止しました',
      remnantsDelta: 0,
    });
    return;
  }

  const readRes = readDiscoveryPrioritySettings(save.worldId);
  const currentBattle = results.read(save).lastBattle;
  const evalResult = evaluateAutoMaterialization({
    save,
    settings: readRes.settings,
    settingsStatus: readRes.status,
    opportunityId: candidate.opportunityId,
    battle: currentBattle,
    firstClear: candidate.firstClear,
  });

  if (evalResult.action !== 'AUTO_MATERIAL') {
    recordDiscoveryLog({
      worldId: save.worldId,
      revision: save.revision,
      opportunityId: evalResult.opportunityId,
      speciesId: evalResult.speciesId,
      speciesName: safeSpeciesName(evalResult.speciesId),
      action: 'MANUAL',
      outcome: 'PROTECTED_MANUAL',
      reason: evalResult.reason,
      reasonLabel: evalResult.reasonLabel,
      remnantsDelta: 0,
    });
    if (readRes.settings.enabled && evalResult.reason !== 'MODE_MANUAL' && evalResult.opportunityId) {
      lastProtectedSettlement = {
        worldId: save.worldId,
        opportunityId: evalResult.opportunityId,
        code: evalResult.reason,
        label: evalResult.reasonLabel,
      };
      render(false);
    }
    return;
  }

  const beforeRev = save.revision;
  const beforeRemnants = save.inventory.wallet.researchRemnants;
  autoMaterialInFlight = candidate.opportunityId;
  try {
    const ok = await commit(
      { kind: 'ACQUIRE', opportunityId: candidate.opportunityId, choice: 'MATERIAL' },
      { source: 'AUTO_DISCOVERY', autoSpeciesId: evalResult.speciesId ?? undefined },
    );
    if (ok && save) {
      const gained = save.inventory.wallet.researchRemnants - beforeRemnants;
      recordDiscoveryLog({
        worldId: save.worldId,
        revision: beforeRev,
        afterRevision: save.revision,
        opportunityId: candidate.opportunityId,
        speciesId: evalResult.speciesId,
        speciesName: safeSpeciesName(evalResult.speciesId),
        action: 'AUTO_MATERIAL',
        outcome: 'COMMITTED',
        reason: evalResult.reason,
        reasonLabel: evalResult.reasonLabel,
        remnantsDelta: gained,
      });
    }
  } finally {
    autoMaterialInFlight = null;
    flushSettlementFilms();
  }
}



function openDetail(opener: HTMLElement, title: string, contentHtml: string, dismissible = true, footerHtml?: string) {
  const sheet = new BottomSheetComponent({ title, contentHtml, dismissible, footerHtml, onClose: () => {
    if (detailSheet === sheet) detailSheet = undefined;
    if (worldSheet?.sheet === sheet) worldSheet = undefined;
    if (forgeSheet?.sheet === sheet) forgeSheet = undefined;
  }});
  detailSheet = sheet;
  sheet.open(root, opener, root.querySelector<HTMLElement>('[data-opening-stage]'));
  return sheet;
}

function openForgePanel(current: NecromanceSave, opener: HTMLButtonElement) {
  const { forgeAction: kind, forgeItem: itemId } = opener.dataset;
  if (!itemId || (kind !== 'UPGRADE_ITEM' && kind !== 'DISMANTLE_ITEM')) return;
  const operation: ForgeOperation = { kind, itemId };
  const view = forgeConfirmation(current, operation);
  if (!view) return;
  const sheet = openDetail(opener, view.title, view.contentHtml, true, view.footerHtml);
  forgeSheet = { sheet, operation };
}

async function confirmForge(before: NecromanceSave, { sheet, operation }: NonNullable<typeof forgeSheet>) {
  const position = stagePosition();
  sheet.lock();
  if (!await commit(operation) || !save) return;
  const selector = operation.kind === 'DISMANTLE_ITEM'
    ? '[data-gear-back]'
    : root.querySelector('[data-forge-action="UPGRADE_ITEM"]')
      ? '[data-forge-action="UPGRADE_ITEM"]'
      : '[data-run="forge-upgrade"]';
  const opener = restoreStage<HTMLElement>(position, selector) ?? root.querySelector<HTMLElement>('[data-gear-back]') ?? root.querySelector<HTMLElement>('h1');
  if (!opener) return;
  opener.scrollIntoView({ block: 'nearest' });
  const result = forgeResult(before, save, operation);
  openDetail(opener, result.title, result.contentHtml);
}

function openWorldPanel(opener: HTMLButtonElement, result = '', viewMode: WorldPanelView = 'summary') {
  const source = opener.dataset.openWorld ?? opener.dataset.openWorldReport ?? opener.dataset.openWorldShop;
  if (!save?.world || !source) return;
  const { html, confirmed } = worldPanel(save, undefined, result, viewMode);
  const sheet = openDetail(opener, worldPanelTitle(viewMode), html);
  worldSheet = { sheet, source, viewMode, confirmed };
}

async function handleWorldPanel(target: HTMLButtonElement, panel: NonNullable<typeof worldSheet>) {
  if (!save?.world) return;
  const nextView = target.dataset.worldView as WorldPanelView | undefined;
  if (nextView === 'summary' || nextView === 'report' || nextView === 'shop') {
    panel.viewMode = nextView;
    const { html, confirmed } = worldPanel(save, undefined, '', nextView);
    panel.confirmed = confirmed;
    const titleEl = panel.sheet.getElement().querySelector<HTMLElement>('.nb-sheet-title');
    if (titleEl) titleEl.textContent = worldPanelTitle(nextView);
    panel.sheet.setContent(html);
    const body = panel.sheet.getElement().querySelector<HTMLElement>('.nb-sheet-body');
    if (body) body.scrollTop = 0;
    return;
  }
  const selected = target.dataset.worldChoice;
  if (selected || 'worldBack' in target.dataset) {
    const { html, confirmed } = worldPanel(save, selected, '', panel.viewMode);
    panel.confirmed = confirmed;
    panel.sheet.setContent(html);
    const body = panel.sheet.getElement().querySelector<HTMLElement>('.nb-sheet-body');
    if (body) body.scrollTop = 0;
    const focus = selected ? '[data-world-back]' : `[data-world-choice="${CSS.escape(target.dataset.worldBack ?? '')}"]`;
    body?.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
    return;
  }
  const operation = panel.confirmed.get(target.dataset.worldCommit ?? '');
  if (!operation) return;
  const position = stagePosition();
  const prevViewMode = panel.viewMode;
  await commit(operation);
  if (entryState !== 'ready' || !save.world) return;
  const openerSelector = prevViewMode === 'report'
    ? `[data-open-world-report="${CSS.escape(panel.source)}"], [data-open-world="${CSS.escape(panel.source)}"]`
    : prevViewMode === 'shop'
      ? `[data-open-world-shop="${CSS.escape(panel.source)}"], [data-open-world="${CSS.escape(panel.source)}"]`
      : `[data-open-world="${CSS.escape(panel.source)}"]`;
  const opener = restoreStage(position, openerSelector);
  if (opener) openWorldPanel(opener, notice, prevViewMode);
}

function stagePosition() {
  const stage = root.querySelector<HTMLElement>('[data-opening-stage]');
  return {
    scrollTop: stage?.scrollTop ?? 0,
    disclosures: Array.from(stage?.querySelectorAll('details') ?? [], detail => detail.open),
  };
}

function selectRosterIndividual(current: NecromanceSave, id: string, fromOutsideList = false) {
  const index = current.ownership.ownedIds.indexOf(id);
  if (index < 0) return false;
  values.rosterId = id;
  if (fromOutsideList) {
    values.rosterCategory = 'all';
    values.rosterPage = String(Math.floor(index / rosterPageSize));
  }
  return true;
}

function focusRosterDetail() {
  const heading = root.querySelector<HTMLElement>('.nc-roster-detail h3');
  heading?.scrollIntoView({ block: 'start' });
  heading?.focus({ preventScroll: true });
}

function restoreStage<T extends HTMLElement = HTMLButtonElement>(position: ReturnType<typeof stagePosition>, focusSelector = '[data-session-settings]') {
  const stage = root.querySelector<HTMLElement>('[data-opening-stage]');
  const opener = root.querySelector<T>(focusSelector);
  if (stage) {
    stage.querySelectorAll('details').forEach((detail, index) => {
      if (position.disclosures[index] !== undefined) detail.open = position.disclosures[index];
    });
    stage.scrollTop = position.scrollTop;
  }
  opener?.focus({ preventScroll: true });
  return opener;
}

function setMotion(enabled: boolean) {
  playback.set('motion', enabled);
  if (!enabled) playback.stopSword();
  root.dataset.sessionMotionEnabled = String(enabled);
  root.querySelector<HTMLElement>('.nc-battle')?.setAttribute('data-motion-enabled', String(enabled));
  try {
    localStorage.setItem(motionSettingKey, enabled ? 'on' : 'off');
  } catch { /* The preference still works for this session. */ }
}

async function openSessionSettings() {
  const position = stagePosition();
  if (save?.world && !save.world.manualPause) await commit({ kind: 'WORLD_SET_PAUSE', paused: true });
  if (entryState !== 'ready' || !save || save.world && !save.world.manualPause) return;
  const opener = restoreStage(position);
  if (!opener) return;
  const currentSave = save;
  const paused = Boolean(currentSave.world?.manualPause);
  const discoveryHtml = () => renderDiscoveryPrioritySettingsSection(
    save ?? currentSave,
    readDiscoveryPrioritySettings((save ?? currentSave).worldId),
    discoveryDecisionLog.filter(entry => entry.worldId === (save ?? currentSave).worldId),
  );
  const sheet = openDetail(opener, paused ? '中断・設定' : '表示設定', `
    ${paused ? '<p class="nc-session-paused-note">冒険を中断しています。</p>' : ''}
    <label class="nc-session-motion">演出の動き
      <select data-session-motion>
        <option value="on"${playback.motion ? ' selected' : ''}>あり</option>
        <option value="off"${playback.motion ? '' : ' selected'}>なし</option>
      </select>
    </label>
    ${discoveryHtml()}
    ${audioControls()}
    ${resetSaveButton}`, !paused, paused ? '<button type="button" class="nc-s2-btn-primary" data-resume-session autofocus>冒険を再開</button>' : undefined);
  const sheetEl = sheet.getElement();
  bindAudioControls(sheetEl);
  const refreshDiscoverySection = (focusSelector?: string) => {
    const existing = sheetEl.querySelector('[data-discovery-settings]');
    if (!existing) return;
    const wasLogOpen = existing.querySelector<HTMLDetailsElement>('[data-discovery-log]')?.open ?? false;
    const body = sheetEl.querySelector<HTMLElement>('.nb-sheet-body');
    const prevScroll = body?.scrollTop ?? 0;
    const tpl = document.createElement('template');
    tpl.innerHTML = discoveryHtml();
    const nextNode = tpl.content.firstElementChild;
    if (nextNode) {
      if (wasLogOpen) {
        const nextLog = nextNode.querySelector<HTMLDetailsElement>('[data-discovery-log]');
        if (nextLog) nextLog.open = true;
      }
      existing.replaceWith(nextNode);
    }
    if (body) body.scrollTop = prevScroll;
    if (focusSelector) sheetEl.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
  };
  sheetEl.addEventListener('change', event => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !('discoveryEnabled' in input.dataset)) return;
    const active = save ?? currentSave;
    const readRes = readDiscoveryPrioritySettings(active.worldId);
    const next = { ...readRes.settings, enabled: input.checked };
    writeDiscoveryPrioritySettings(active.worldId, next);
    refreshDiscoverySection('[data-discovery-enabled]');
  });
  sheetEl.addEventListener('click', event => {
    const btn = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-discovery-species-mode]') : null;
    if (!btn || btn.disabled) return;
    const speciesId = btn.dataset.discoverySpeciesId;
    const mode = btn.dataset.discoverySpeciesMode as SpeciesHandlingPreference | undefined;
    if (!speciesId || (mode !== 'manual' && mode !== 'wishlist' && mode !== 'auto')) return;
    const active = save ?? currentSave;
    const readRes = readDiscoveryPrioritySettings(active.worldId);
    const next = updateSpeciesPreference(readRes.settings, speciesId, mode);
    writeDiscoveryPrioritySettings(active.worldId, next);
    refreshDiscoverySection(`[data-discovery-species-id="${CSS.escape(speciesId)}"][data-discovery-species-mode="${mode}"]`);
  });
}

async function resetSave() {
  if (!store.hasStoredSave() ||
    !window.confirm('この端末の冒険とバックアップを削除します。削除したセーブは元に戻せません。削除しますか？')) return;
  cancelDistrictAutoWalk('left-board');
  closeDistrictFullMap();
  busy = true;
  window.clearTimeout(automaticTurn);
  try {
    clearDiscoveryPrioritySettings(save?.worldId);
    armedAutoMaterial = undefined;
    autoMaterialInFlight = null;
    autoMaterialAttempted.clear();
    lastProtectedSettlement = undefined;
    persistPendingSettlement(undefined);
    await store.deleteSave();
    window.location.reload();
  } catch (error) {
    busy = false;
    entryState = 'recovery';
    notice = diagnostic(error) === 'STORAGE_CONFLICT' ? '別のタブで進行が更新されました。保存を読み直してください。' :
      'セーブを削除できませんでした。保存設定を確認してください。';
    render(true);
  }
}

async function resumeSession() {
  const position = stagePosition();
  await commit({ kind: 'WORLD_SET_PAUSE', paused: false });
  if (entryState === 'ready' && save?.world && !save.world.manualPause) restoreStage(position);
}

function travelChoice(current: NecromanceSave, id: string) {
  if (current.campaign?.active) return id === 'campaign-return' ? {
    id, title: '拠点へ帰還', label: '拠点へ帰還する',
    description: !allowLegacyCampaign
      ? '進行と所持品を保ったまま拠点に戻ります。' + (hasNecromanceCycleRewards(current.rules.rulesetVersion) ? '拠点に着くとHP・SPが回復します。' : '')
      : hasNecromanceCycleRewards(current.rules.rulesetVersion) ? '拠点に着くとHP・SPが回復します。' : '来た道をたどって拠点に戻ります。',
    operation: { kind: 'CAMPAIGN_RETURN' } as const
  } : undefined;
  return explorationChoices(current, allowLegacyCampaign).find(item => item.id === id &&
    (item.operation.kind === 'OPENING_MOVE' || item.operation.kind === 'RETURN'));
}

function travelDetail(current: NecromanceSave, id: string) {
  const choice = travelChoice(current, id);
  if (!choice) return;
  const reason = unavailable(current, choice.operation, allowLegacyCampaign);
  const board = getNecromanceOpeningBoard(current);
  const boardLocation = board?.unitedFlow && board.tiles.find(tile => tile.id === board.current)?.label;
  const currentLocation = current.campaign?.active ? projectNecromanceCampaign(current).label : boardLocation || getNecromanceOpeningProgress(current).location.label;
  const stops = choice.operation.kind === 'RETURN' && !board?.unitedFlow ? openingReturnStops(current) : [];
  const label = choice.operation.kind === 'OPENING_MOVE' ? 'ここへ進む' : choice.label;
  if (board?.current && board.unitedFlow && choice.operation.kind === 'RETURN') {
    const inventory = results.read(current).journeys.find(journey =>
      journey.status === 'IN_PROGRESS' && journey.areaId === board.areaId)?.inventory;
    const loot = inventory ? [
      { label: '研究残滓', amount: inventory.remnants.after - inventory.remnants.before },
      { label: 'Col', amount: inventory.col.after - inventory.col.before },
      { label: '携行薬', amount: inventory.medicine.after - inventory.medicine.before },
    ].filter(item => item.amount > 0) : [];
    return { title: '拠点に帰還しますか？', html: `
      <p class="nc-return-area">${esc(board.areaLabel)}</p>
      ${loot.length ? `<h3>持ち帰るもの</h3><ul class="nc-hex-return-loot">${loot.map(item =>
        `<li>${esc(item.label)} ×${item.amount}</li>`).join('')}</ul>` : ''}
      <h3>帰還後の探索</h3>
      <p>獲得したアイテム、踏破した区画、手掛かり、ボスの状態、受注中の依頼は引き継がれます。次の出撃は入口から始まり、入場時に出撃回数が増えます。</p>
      <p>${esc(choice.description)}</p>`,
      footer: `<button type="button" class="nc-s2-btn-secondary" data-return-cancel>探索を続ける</button>
        ${reason ? `<p>${esc(reason)}</p>` : `<button type="button" class="nb-primary-btn" data-confirm-route="${esc(choice.id)}">${esc(label)}</button>`}` };
  }
  return { title: choice.title, html: `
    <dl>
      <div><dt>出発地点</dt><dd>${esc(currentLocation)}</dd></div>
      ${stops.length ? `<div><dt>帰還経路</dt><dd>${stops.map(esc).join(' → ')}</dd></div>` : ''}
    </dl>
    <p>${esc(choice.description)}</p>
    ${reason ? `<p>${esc(reason)}</p>` :
      `<button type="button" data-confirm-route="${esc(choice.id)}">${esc(label)}</button>`}` };
}

function showDistrictSelection(selected?: string, focusTile?: string) {
  const stageScroll = root.querySelector<HTMLElement>('[data-opening-stage]')?.scrollTop;
  render(false, selected);
  const stage = root.querySelector<HTMLElement>('[data-opening-stage]');
  if (stage && stageScroll !== undefined) stage.scrollTop = stageScroll;
  const card = root.querySelector<HTMLElement>('.nc-district-step');
  if (card) {
    card.querySelector('button')?.focus({ preventScroll: true });
    if (!card.closest('[data-district-fixed]')) card.scrollIntoView({ block: 'nearest' });
  } else if (focusTile) {
    root.querySelector<HTMLElement>(`[data-district-tile="${CSS.escape(focusTile)}"]`)?.focus({ preventScroll: true });
  }
}

function showDistrictFullMap(open: boolean, selectedId?: string, focusSelector?: string) {
  const stageScroll = root.querySelector<HTMLElement>('[data-opening-stage]')?.scrollTop;
  if (!open || !districtFullMapOpen) districtFullMapZoom = 'fit';
  districtFullMapOpen = open;
  districtFullMapSelected = open ? selectedId : undefined;
  render(false);
  const stage = root.querySelector<HTMLElement>('[data-opening-stage]');
  if (stage && stageScroll !== undefined) stage.scrollTop = stageScroll;
  if (focusSelector) root.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
}

function startDistrictAutoWalk(destinationId: string) {
  if (busy || finishingHit || entryState !== 'ready' || !save || tab !== 'explore' || battleActive() ||
    isSettlementBlocking(save) ||
    save.campaign?.active || save.world?.manualPause || save.presentation?.narrative?.cursor) return;
  const board = getNecromanceOpeningBoard(save);
  if (!board?.current) return;
  const byId = new Map(board.tiles.map(tile => [tile.id, tile]));
  const plan = planDistrictAutoWalk(board, destinationId, byId);
  if (!plan.canAutoWalk || plan.route.length <= 1) return;
  if (!plan.route.slice(1).every(id => isVisitedBoardTile(byId.get(id)))) return;
  const destination = byId.get(destinationId);
  if (!destination) return;
  cancelDistrictAutoWalk('user');
  closeDistrictFullMap();
  const runId = ++districtAutoWalkSeq;
  const walk: DistrictAutoWalkRun = {
    id: runId,
    areaId: board.areaId,
    route: plan.route,
    destinationId,
    destinationLabel: destination.label,
    initialMedicine: districtMedicineCount(save),
    walkedCount: 0,
    timer: undefined,
    cancelled: false,
  };
  districtAutoWalk = walk;
  notice = '';
  render(false);
  root.querySelector<HTMLElement>('[data-autowalk-stop]')?.focus({ preventScroll: true });
  const initialDelay = isReducedMotion() ? 60 : 180;
  walk.timer = window.setTimeout(() => { void runDistrictAutoWalkStep(runId); }, initialDelay);
}

async function runDistrictAutoWalkStep(runId: number) {
  const walk = districtAutoWalk;
  if (!walk || walk.id !== runId || walk.cancelled) return;
  walk.timer = undefined;
  if (busy || finishingHit || entryState !== 'ready' || document.hidden || !save ||
    tab !== 'explore' || battleActive() || isSettlementBlocking(save) || save.campaign?.active || save.world?.manualPause ||
    save.presentation?.narrative?.cursor || detailSheet || worldSheet || forgeSheet) {
    districtAutoWalk = undefined;
    if (save && tab === 'explore' && !battleActive() && !finishingHit) render(false);
    return;
  }
  const board = getNecromanceOpeningBoard(save);
  const currentExpected = walk.route[walk.walkedCount];
  const nextIndex = walk.walkedCount + 1;
  const nextTileId = walk.route[nextIndex];
  const pre = checkAutoWalkPreStep(board, walk.areaId, currentExpected, nextTileId);
  if (pre.stop) {
    districtAutoWalk = undefined;
    const msg = pre.reason ? autoWalkStopNotice(pre.reason) : '';
    if (msg) notice = msg;
    render(false);
    return;
  }
  const choice = explorationChoices(save, allowLegacyCampaign).find(
    item => item.id === 'board-' + nextTileId && item.operation.kind === 'OPENING_BOARD_STEP',
  );
  if (!choice) {
    districtAutoWalk = undefined;
    render(false);
    return;
  }
  const before = save;
  const committed = await commit(choice.operation);
  const activeWalk = districtAutoWalk;
  if (!activeWalk || activeWalk.id !== runId) return;
  if (activeWalk.cancelled) {
    const reason = activeWalk.cancelReason ?? 'user';
    districtAutoWalk = undefined;
    const stayingOnBoard = Boolean(save && tab === 'explore' && !battleActive() && !finishingHit && !atDepartureHub(save));
    if (stayingOnBoard) {
      const msg = autoWalkStopNotice(reason);
      if (msg) notice = msg;
      render(false);
    }
    return;
  }
  if (!committed || !save) {
    districtAutoWalk = undefined;
    if (save && tab === 'explore' && !battleActive() && !finishingHit) render(false);
    return;
  }
  activeWalk.walkedCount = nextIndex;
  const followingTileId = activeWalk.route[nextIndex + 1];
  const post = checkAutoWalkPostStep(before, save, activeWalk.areaId, nextTileId, followingTileId, activeWalk.initialMedicine);
  if (post.stop) {
    districtAutoWalk = undefined;
    const stayingOnBoard = Boolean(tab === 'explore' && !battleActive() && !finishingHit && !atDepartureHub(save));
    if (stayingOnBoard) {
      const msg = post.reason ? autoWalkStopNotice(post.reason) : '';
      if (msg) notice = msg;
      render(false);
    }
    return;
  }
  const stepDelay = isReducedMotion() ? 120 : 340;
  activeWalk.timer = window.setTimeout(() => { void runDistrictAutoWalkStep(runId); }, stepDelay);
}

root.addEventListener('click', event => {
  const rawHit = event.target instanceof Element ? event.target : null;
  if (rawHit?.closest('[data-autowalk-stop]')) {
    if (cancelDistrictAutoWalk('user') && !busy && !finishingHit) {
      notice = autoWalkStopNotice('user');
      render(false);
    }
    return;
  }
  if (busy || finishingHit || presentationLocked()) return;
  const hit = rawHit;
  if (districtFullMapOpen && !detailSheet && !worldSheet && !forgeSheet) {
    const closeBtn = hit?.closest<HTMLButtonElement>('[data-fullmap-close]');
    if (closeBtn) {
      showDistrictFullMap(false, undefined, '[data-minimap-open]');
      return;
    }
    const zoomBtn = hit?.closest<HTMLButtonElement>('[data-fullmap-zoom]');
    const zoom = zoomBtn?.dataset.fullmapZoom;
    if (zoom === 'fit' || zoom === '75' || zoom === '100') {
      districtFullMapZoom = zoom;
      layoutDistrictFullMap();
      return;
    }
    const walkBtn = hit?.closest<HTMLButtonElement>('[data-fullmap-autowalk]');
    if (walkBtn && !walkBtn.disabled && walkBtn.dataset.fullmapAutowalk) {
      startDistrictAutoWalk(walkBtn.dataset.fullmapAutowalk);
      return;
    }
    const fmTile = hit?.closest<HTMLButtonElement>('[data-fullmap-tile]');
    if (fmTile && !fmTile.disabled && fmTile.dataset.fullmapTile) {
      const id = fmTile.dataset.fullmapTile;
      const clear = fmTile.dataset.fullmapCurrent === 'true' || id === districtFullMapSelected;
      showDistrictFullMap(true, clear ? undefined : id, `[data-fullmap-tile="${CSS.escape(id)}"]`);
      return;
    }
    if (hit?.closest('.nc-fullmap-canvas') && districtFullMapSelected) {
      showDistrictFullMap(true, undefined);
      return;
    }
    if (hit?.closest('[data-district-fullmap]')) return;
  }
  const grid = hit?.closest('[data-district-interactive="true"]');
  if (grid && !detailSheet && !worldSheet && !forgeSheet && !save?.world?.manualPause) {
    const tile = hit?.closest<HTMLButtonElement>('button[data-district-tile]');
    const selected = grid.querySelector<HTMLElement>('[data-district-tile][aria-pressed="true"]')?.dataset.districtTile;
    if (tile && !tile.disabled) {
      const id = tile.dataset.districtTile;
      const clear = tile.dataset.state === 'current' || (id === selected && !tile.hasAttribute('aria-controls'));
      showDistrictSelection(clear ? undefined : id, id);
      return;
    }
    if (selected && !hit?.closest('button')) {
      showDistrictSelection(undefined, selected);
      return;
    }
  }
  const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null;
  if (!target) {
    const inspectNode = rawHit?.closest<HTMLElement>('[data-battle-inspect-actor]');
    if (inspectNode?.dataset.battleInspectActor && battleActive() && !detailSheet?.getElement().open && !finishingHit) {
      if (!battleChoices.battlePanel || battleChoices.battlePanel === 'actions') battleControlOpener = '[data-battle-panel="status"]';
      battleChoices.battleStatus = inspectNode.dataset.battleInspectActor;
      battleChoices.battlePanel = 'status';
      refreshBattleControls('.nc-battle-sheet h2', true);
    }
    return;
  }
  if (target.disabled || finishingHit) return;
  if ('resetSave' in target.dataset && (!detailSheet || detailSheet.getElement().contains(target))) {
    void resetSave();
    return;
  }
  if (entryState === 'recovery') {
    if (detailSheet) {
      if (detailSheet.getElement().contains(target) && target.dataset.restoreBackup !== undefined) {
        void load(true, Number(target.dataset.restoreBackup));
      }
    } else if (target.dataset.reviewBackup !== undefined) {
      reviewBackup(target, Number(target.dataset.reviewBackup));
    } else if ('reload' in target.dataset) {
      void load(true);
    }
    return;
  }
  if (entryState !== 'ready') return;
  if ('start' in target.dataset && !save) { void commit(); return; }
  if (!save) return;
  if ('film' in target.dataset) {
    showFilms(filmScope(save),observedFilms(save,capitalAreas),isReducedMotion());
    return;
  }
  if (shouldShowIntroPrologue(save)) {
    if (introGuardActive) return;
    if ('introSkip' in target.dataset) {
      void commit({ kind: 'OPENING_DISMISS_PROLOGUE' });
      return;
    }
    if ('introNext' in target.dataset) {
      if (introStep + 1 < INTRO_PROLOGUE_LINES.length) {
        introStep++;
        filmBookmark(filmScope(save),'intro',introStep);
        render(false);
        root.querySelector<HTMLElement>('[data-intro-next]')?.focus({ preventScroll: true });
      } else {
        void commit({ kind: 'OPENING_DISMISS_PROLOGUE' });
      }
      return;
    }
    return;
  }
  if (detailSheet?.getElement().open) {
    if (target.hasAttribute('data-return-cancel') && detailSheet.getElement().contains(target)) {
      detailSheet.close();
      return;
    }
    if (!detailSheet.getElement().contains(target)) return;
    if (forgeSheet?.sheet === detailSheet) {
      if (target.dataset.forgeCommit === forgeSheet.operation.kind) void confirmForge(save, forgeSheet);
      return;
    }
    if (worldSheet?.sheet === detailSheet) {
      if (event.detail < 2) void handleWorldPanel(target, worldSheet);
      return;
    }
    if ('resumeSession' in target.dataset && save.world?.manualPause) {
      void resumeSession();
      return;
    }
    if (target.dataset.confirmRoute) {
      const choice = travelChoice(save, target.dataset.confirmRoute);
      if (choice) {
        detailSheet.close(false);
        detailSheet = undefined;
        void commit(choice.operation);
      }
    }
    return;
  }
  const jobId = target.dataset.jobChange as NecromanceJobId | undefined;
  if (jobId && necromanceJobIds.includes(jobId)) {
    void commit({ kind: 'JOB_CHANGE', jobId }).then(ok => {
      if (ok) root.querySelector<HTMLElement>('[data-job-progress] h2')?.scrollIntoView({ block: 'nearest' });
    });
    return;
  }
  if (target.hasAttribute('data-district-cancel')) {
    const selected = root.querySelector<HTMLElement>('[data-district-tile][aria-pressed="true"]');
    showDistrictSelection(undefined, selected?.dataset.districtTile);
    return;
  }
  if (target.hasAttribute('data-district-chest-close')) {
    dismissedDistrictPickup = target.closest<HTMLElement>('[data-district-chest]')?.dataset.districtChest;
    showDistrictSelection(undefined, getNecromanceOpeningBoard(save)?.current);
    return;
  }
  if ('districtRecenter' in target.dataset) {
    const board = root.querySelector<HTMLElement>('[data-hex-board]');
    const viewport = board?.querySelector<HTMLElement>('[data-hex-viewport]');
    const current = board?.querySelector<HTMLElement>('[aria-current="location"]');
    if (viewport && current) viewport.scrollTop = current.offsetTop - viewport.clientHeight * .69;
    return;
  }
  if ('minimapOpen' in target.dataset && tab === 'explore' && !battleActive() && !save.campaign?.active) {
    cancelDistrictAutoWalk('user');
    showDistrictFullMap(true, undefined, '[data-fullmap-close]');
    return;
  }
  if ('sessionSettings' in target.dataset) {
    cancelDistrictAutoWalk('paused');
    closeDistrictFullMap();
    void openSessionSettings();
    return;
  }
  if (target.dataset.openWorldReport) { cancelDistrictAutoWalk('left-board'); openWorldPanel(target, '', 'report'); return; }
  if (target.dataset.openWorldShop) { cancelDistrictAutoWalk('left-board'); openWorldPanel(target, '', 'shop'); return; }
  if (target.dataset.openWorld) { cancelDistrictAutoWalk('left-board'); openWorldPanel(target, '', 'summary'); return; }
  if ('settlementDetail' in target.dataset && tab === 'explore' && !battleActive()) {
    const template = root.querySelector<HTMLTemplateElement>('[data-settlement-detail-content]');
    if (template) openDetail(target, '戦利品・成長の詳細', template.innerHTML, true);
    return;
  }
  if ('settlementContinue' in target.dataset && tab === 'explore' && !battleActive()) {
    if (save.world?.manualPause || getNecromanceOpeningProgress(save).pendingAcquisitions.length > 0) return;
    persistPendingSettlement(undefined);
    notice = '';
    render(true);
    flushFieldGrowthAnimation();
    flushSettlementFilms();
    return;
  }
  if (tab === 'explore' && isSettlementBlocking(save) && !target.closest('[data-battle-settlement]')) {
    return;
  }
  if (target.dataset.forgeAction) { openForgePanel(save, target); return; }
  if ('storyJournal' in target.dataset) {
    cancelDistrictAutoWalk('left-board');
    closeDistrictFullMap();
    tab = 'quests';
    values.questCategory = 'story';
    notice = '';
    render(true);
    return;
  }
  if (target.dataset.questCategory) {
    values.questCategory = target.dataset.questCategory;
    delete values.selectedRequestId;
    delete values.questDetail;
    notice = '';
    render(true);
    return;
  }
  if (target.dataset.questOpen && tab === 'quests') {
    values.questCategory = 'journal';
    values.selectedRequestId = target.dataset.questOpen;
    values.questDetail = '1';
    notice = '';
    render(true);
    root.querySelector<HTMLElement>(`[data-request-id="${CSS.escape(target.dataset.questOpen)}"] h2`)?.focus();
    return;
  }
  if (target.dataset.questSelect && tab === 'quests') {
    values.selectedRequestId = target.dataset.questSelect;
    delete values.questDetail;
    render(true);
    return;
  }
  if ('questBack' in target.dataset && tab === 'quests') {
    delete values.questDetail;
    notice = '';
    render(true);
    return;
  }
  if (target.dataset.requestJournal) {
    cancelDistrictAutoWalk('left-board');
    closeDistrictFullMap();
    tab = 'quests';
    values.questCategory = 'journal';
    values.selectedRequestId = target.dataset.requestJournal;
    values.questDetail = '1';
    notice = '';
    render(true);
    root.querySelector<HTMLElement>(`[data-request-id="${CSS.escape(target.dataset.requestJournal)}"] h2`)?.focus();
    return;
  }
  if (target.dataset.autowalkDestination && tab === 'explore' && !battleActive()) {
    startDistrictAutoWalk(target.dataset.autowalkDestination);
    return;
  }
  if (atDepartureHub(save) && !battleActive()) {
    if (tab === 'home' && target.dataset.departDirect) {
      tab = 'explore';
      values.mapDepth = String(getRegisteredRegionArea(target.dataset.departDirect)?.region.depth ?? 1);
      values.mapRegion = getRegisteredRegionArea(target.dataset.departDirect)?.region.regionId ?? openingRegionId;
      values.mapAreas = '1';
      values.mapDestination = target.dataset.departDirect;
      values.mapConfirm = '1';
      notice = '';
      render(true);
      return;
    }
    if ((tab === 'quests' || tab === 'home') && 'requestMap' in target.dataset) {
      const targetDestId = target.dataset.requestMap || 'D1_ENTRY';
      const destination = explorationChoices(save, allowLegacyCampaign).find(choice => choice.id === targetDestId && isDepartureDestination(choice));
      if (!destination) return;
      tab = 'explore';
      values.mapDepth = String(getRegisteredRegionArea(destination.id)?.region.depth ?? 1);
      values.mapRegion = getRegisteredRegionArea(destination.id)?.region.regionId ?? openingRegionId;
      values.mapAreas = '1';
      values.mapDestination = destination.id;
      delete values.mapConfirm;
      notice = '';
      render(true);
      root.querySelector<HTMLElement>('[data-map-area-select][aria-pressed="true"]')?.focus();
      return;
    }
    if (tab === 'explore') {
      const maps = availableMaps(save);
      const map = maps.find(item => String(item.depth) === values.mapDepth) ?? maps[0];
      if (maps.some(item => String(item.depth) === target.dataset.mapDepth)) {
        delete values.mapArrival;
        values.mapDepth = target.dataset.mapDepth!;
        delete values.mapRegion;
        render(true);
        return;
      }
      const regionId = target.dataset.mapRegion ?? target.dataset.mapSummaryOpen;
      if (regionId || 'mapWorld' in target.dataset) {
        delete values.mapArrival;
        const region = departureRegions(save, allowLegacyCampaign, map.depth).find(item => item.id === regionId);
        if (region) {
          values.mapRegion = region.id;
          values[`mapLastRegion${map.depth}`] = region.id;
        } else {
          if (map.slots.some(slot => slot.id === regionId && slot.preview)) values[`mapLastRegion${map.depth}`] = regionId!;
          delete values.mapRegion;
        }
        delete values.mapAreas;
        delete values.mapDestination;
        delete values.mapConfirm;
        render(true);
        return;
      }
      if ('mapAreas' in target.dataset || 'mapDetail' in target.dataset) {
        if ('mapAreas' in target.dataset) values.mapAreas = '1';
        else delete values.mapAreas;
        delete values.mapConfirm;
        render(true);
        return;
      }
      if (target.dataset.mapAreaSelect) {
        values.mapDestination = target.dataset.mapAreaSelect;
        render(true);
        return;
      }
      if (target.dataset.mapConfirm || 'mapCancel' in target.dataset) {
        if (target.dataset.mapConfirm) {
          values.mapDestination = target.dataset.mapConfirm;
          values.mapConfirm = '1';
        } else {
          delete values.mapConfirm;
        }
        render(true);
        return;
      }
    }
    const preparation = target.dataset.mapPreparation;
    if (tab === 'explore' && (preparation === 'prep' || preparation === 'roster' || preparation === 'growth')) {
      tab = preparation === 'roster' ? 'roster' : 'prep';
      values.returnToMap = '1';
      delete values.prepReturnToResult;
      if (tab === 'prep') {
        values.prepCategory = preparation === 'growth' ? 'growth' : 'equipment';
        if (values.prepCategory === 'equipment') {
          values.gearMode = 'equip';
          values.gearView = 'overview';
          delete values.gearSelectedItem;
          lastUpgradeReport = undefined;
        }
      }
      notice = '';
      render(true);
      return;
    }
    if (target.dataset.primaryAction === 'primary-back-to-map' && values.returnToMap) {
      tab = 'explore';
      delete values.returnToMap;
      notice = '';
      render(true);
      const selected = root.querySelector<HTMLElement>('[data-map-destination][aria-pressed="true"]');
      selected?.focus();
      return;
    }
  }
  if (target.dataset.routeDetail && tab === 'explore' && !battleActive()) {
    cancelDistrictAutoWalk('left-board');
    const route = travelDetail(save, target.dataset.routeDetail);
    if (route) {
      const sheet = openDetail(target, route.title, route.html, true, route.footer);
      if (route.footer) sheet.getElement().classList.add('nc-hex-return');
    }
    return;
  }
  if(target.dataset.resultOpen){
    tab='quests';values.questCategory='results';values.journeyResult=target.dataset.resultOpen;render(true);return;
  }
  if(target.dataset.resultGo){
    const go=target.dataset.resultGo;
    delete values.returnToMap;
    delete values.prepReturnToResult;
    if (go !== 'explore' && go !== 'home' && tab === 'quests' && values.questCategory === 'results') values.prepReturnToResult = '1';
    if (go === 'home') {
      tab = 'home';
      delete values.questCategory;
    } else if(go==='explore'){
      tab='explore';
      delete values.questCategory;
      if ('journeyContinue' in target.dataset) {
        values.mapDepth = '1';
        values.mapRegion = allowLegacyCampaign && save.campaign
          ? (campaignMapRegion(save.campaign.connectedThrough)?.id ?? openingRegionId)
          : openingRegionId;
        values.mapAreas = '1';
        delete values.mapDestination;
        delete values.mapConfirm;
      }
    }
    else if(go==='individual'||go==='formation'){
      tab='roster';values.rosterCategory='all';values.rosterPage='0';
      if(target.dataset.resultItem)selectRosterIndividual(save,target.dataset.resultItem,true);
    }else {
      tab='prep';values.prepCategory=go === 'forge' ? 'equipment' : go;
      if (go === 'equipment' || go === 'forge' || go === 'shop') {
        values.gearMode = go === 'shop' ? 'shop' : 'equip';
        delete values.inventoryRarity;
        delete values.gearReturn;
        const item = save.inventory.equipment?.items.find(i => i.id === target.dataset.resultItem);
        if (item) {
          values.equipmentSlot = item.slot;
          values.inventoryFilter = item.slot;
          values.gearSelectedItem = item.id;
          const isEquipped = save.inventory.equipment?.equipped[item.slot] === item.id;
          values.gearView = go === 'forge' ? 'enhance' : isEquipped ? 'overview' : 'compare';
        } else {
          values.gearView = go === 'forge' ? 'enhance' : 'overview';
          delete values.gearSelectedItem;
        }
        lastUpgradeReport = undefined;
      }
    }
    render(true);if(go==='individual')focusRosterDetail();return;
  }
  if (target.dataset.recoveryReturnHub && atDepartureHub(save) && !battleActive()) {
    tab = 'home';
    delete values.mapConfirm;
    delete values.returnToMap;
    delete values.prepReturnToResult;
    notice = '';
    render(true);
    return;
  }
  if (target.dataset.recoveryRetry && atDepartureHub(save) && !battleActive()) {
    const destId = target.dataset.recoveryRetry;
    const destination = explorationChoices(save, allowLegacyCampaign).find(
      choice => choice.id === destId && isDepartureDestination(choice),
    );
    if (!destination) return;
    const blocked = unavailable(save, destination.operation, allowLegacyCampaign);
    if (blocked) {
      notice = blocked;
      render(true);
      return;
    }
    tab = 'explore';
    values.mapDepth = String(getRegisteredRegionArea(destination.id)?.region.depth ?? 1);
    values.mapRegion = getRegisteredRegionArea(destination.id)?.region.regionId ?? openingRegionId;
    values.mapAreas = '1';
    values.mapDestination = destination.id;
    values.mapConfirm = '1';
    delete values.returnToMap;
    delete values.prepReturnToResult;
    notice = '';
    render(true);
    return;
  }
  if (target.dataset.recoveryReturnRetry && !battleActive() && !atDepartureHub(save)) {
    const returnOp: Operation = { kind: save.campaign?.active ? 'CAMPAIGN_RETURN' : 'RETURN' };
    const blocked = unavailable(save, returnOp, allowLegacyCampaign);
    if (blocked) {
      notice = blocked;
      render(true);
      return;
    }
    void commit(returnOp);
    return;
  }
  if (target.dataset.recoveryGo && !battleActive()) {
    delete values.prepReturnToResult;
    tab='prep';values.prepCategory=target.dataset.recoveryGo;
    if (values.prepCategory === 'equipment') {
      values.gearMode = 'equip';
      values.gearView = 'overview';
      delete values.gearSelectedItem;
      lastUpgradeReport = undefined;
    }
    render(true);
    return;
  }
  if (tab === 'roster' && target.dataset.rosterView) {
    values.rosterView = target.dataset.rosterView;
    if (values.rosterView !== 'swap') delete values.swapCandidate;
    notice = '';
    render(true);
    return;
  }
  if (tab === 'roster' && target.dataset.rosterOpenSwap) {
    values.rosterView = 'swap';
    values.swapSlot = target.dataset.rosterOpenSwap;
    delete values.swapCandidate;
    notice = '';
    render(true);
    return;
  }
  if (tab === 'roster' && target.dataset.swapSlot) {
    values.swapSlot = target.dataset.swapSlot;
    delete values.swapCandidate;
    render(true);
    return;
  }
  if (tab === 'roster' && target.dataset.swapCandidate !== undefined) {
    values.swapCandidate = target.dataset.swapCandidate;
    render(true);
    return;
  }
  if (tab === 'tactics' && target.dataset.tacticUnit) {
    values.tacticUnit = target.dataset.tacticUnit;
    delete values.tacticsView;
    delete values.tacticDraftJson;
    delete values.tacticDraftUnit;
    delete values.tacticEditIndex;
    delete values.tacticEditSkill;
    delete values.tacticEditCondition;
    notice = '';
    render(true);
    return;
  }
  if (tab === 'tactics' && target.dataset.tacticsView) {
    values.tacticsView = target.dataset.tacticsView;
    if (values.tacticsView !== 'edit') {
      delete values.tacticEditIndex;
      delete values.tacticEditSkill;
      delete values.tacticEditCondition;
    }
    notice = '';
    render(true);
    return;
  }
  const resolveTacticUnitId = (s: NecromanceSave) => {
    if (values.tacticUnit && s.ownership.ownedIds.includes(values.tacticUnit)) return values.tacticUnit;
    return s.ownership.deployedIds.find(id => s.ownership.ownedIds.includes(id)) ?? s.ownership.ownedIds[0];
  };
  if (tab === 'tactics' && target.dataset.tacticEditRow !== undefined) {
    const unitId = resolveTacticUnitId(save);
    if (unitId) {
      const unit = save.actors.undeadById[unitId];
      const signature = NecromanceRules.species(unit.origin.speciesId).abilityId;
      const baseRows: NecromanceTacticRow[] = values.tacticDraftUnit === unitId && values.tacticDraftJson
        ? JSON.parse(values.tacticDraftJson) as NecromanceTacticRow[]
        : (unit.tactics ?? necromanceTacticPreset(signature));
      const idx = Number(target.dataset.tacticEditRow);
      const row = baseRows[idx];
      if (row) {
        values.tacticUnit = unitId;
        values.tacticsView = 'edit';
        values.tacticEditIndex = String(idx);
        values.tacticEditSkill = row.abilityId;
        values.tacticEditCondition = row.condition;
        notice = '';
        render(true);
      }
    }
    return;
  }
  if (tab === 'tactics' && 'tacticAdd' in target.dataset) {
    const unitId = resolveTacticUnitId(save);
    if (unitId) {
      const unit = save.actors.undeadById[unitId];
      const signature = NecromanceRules.species(unit.origin.speciesId).abilityId;
      const presetRow = necromanceTacticPreset(signature)[0] ?? { abilityId: signature, condition: 'ALWAYS' as NecromanceTacticCondition };
      values.tacticUnit = unitId;
      values.tacticsView = 'edit';
      values.tacticEditIndex = 'new';
      values.tacticEditSkill = presetRow.abilityId;
      values.tacticEditCondition = presetRow.condition;
      notice = '';
      render(true);
    }
    return;
  }
  if (tab === 'tactics' && target.dataset.tacticMove) {
    const [rawIdx, rawDelta] = target.dataset.tacticMove.split(':');
    const idx = Number(rawIdx), delta = Number(rawDelta);
    const unitId = resolveTacticUnitId(save);
    if (unitId) {
      const unit = save.actors.undeadById[unitId];
      const signature = NecromanceRules.species(unit.origin.speciesId).abilityId;
      const baseRows: NecromanceTacticRow[] = values.tacticDraftUnit === unitId && values.tacticDraftJson
        ? JSON.parse(values.tacticDraftJson) as NecromanceTacticRow[]
        : [...(unit.tactics ?? necromanceTacticPreset(signature))];
      const nextIdx = idx + delta;
      if (idx >= 0 && nextIdx >= 0 && idx < baseRows.length && nextIdx < baseRows.length) {
        [baseRows[idx], baseRows[nextIdx]] = [baseRows[nextIdx], baseRows[idx]];
        values.tacticUnit = unitId;
        values.tacticDraftUnit = unitId;
        values.tacticDraftJson = JSON.stringify(baseRows);
        notice = '';
        render(true);
      }
    }
    return;
  }
  if (tab === 'tactics' && 'tacticPreset' in target.dataset) {
    const unitId = resolveTacticUnitId(save);
    if (unitId) {
      const unit = save.actors.undeadById[unitId];
      const signature = NecromanceRules.species(unit.origin.speciesId).abilityId;
      const preset = necromanceTacticPreset(signature);
      void commit({ kind: 'SET_UNDEAD_TACTICS', individualId: unitId, rows: preset });
    }
    return;
  }
  if (tab === 'tactics' && target.dataset.tacticDeleteRow !== undefined) {
    const unitId = resolveTacticUnitId(save);
    if (unitId) {
      const unit = save.actors.undeadById[unitId];
      const signature = NecromanceRules.species(unit.origin.speciesId).abilityId;
      const baseRows: NecromanceTacticRow[] = values.tacticDraftUnit === unitId && values.tacticDraftJson
        ? JSON.parse(values.tacticDraftJson) as NecromanceTacticRow[]
        : [...(unit.tactics ?? necromanceTacticPreset(signature))];
      const idx = Number(target.dataset.tacticDeleteRow);
      if (idx >= 0 && idx < baseRows.length) {
        const nextRows = baseRows.filter((_, pos) => pos !== idx);
        void commit({ kind: 'SET_UNDEAD_TACTICS', individualId: unitId, rows: nextRows });
      }
    }
    return;
  }
  if (tab === 'tactics' && target.dataset.ruleSkill) {
    const nextSkill = target.dataset.ruleSkill;
    values.tacticEditSkill = nextSkill;
    const option = necromanceTacticOptionForVersion(nextSkill, save.rules.rulesetVersion);
    const allowed = (option?.conditions ?? ['ALWAYS']) as readonly string[];
    if (!values.tacticEditCondition || !allowed.includes(values.tacticEditCondition)) {
      values.tacticEditCondition = allowed[0] ?? 'ALWAYS';
    }
    render(true);
    return;
  }
  if (tab === 'tactics' && target.dataset.ruleCondition) {
    values.tacticEditCondition = target.dataset.ruleCondition;
    render(true);
    return;
  }
  if (tab === 'prep' && target.dataset.skillPickSlot) {
    values.slot = 'slot' + target.dataset.skillPickSlot;
    delete values.skillView;
    render(true);
    return;
  }
  if (tab === 'prep' && target.dataset.skillPickCandidate !== undefined) {
    const slotKey = target.closest<HTMLElement>('[data-skill-target-slot]')?.dataset.skillTargetSlot;
    if (!slotKey || !/^slot[1-4]$/.test(slotKey)) return;
    values.slot = slotKey;
    values['loadout-' + slotKey] = target.dataset.skillPickCandidate;
    render(true);
    return;
  }
  if (tab === 'prep' && 'skillOpenConfirm' in target.dataset) {
    values.skillView = 'confirm';
    notice = '';
    render(true);
    return;
  }
  if (tab === 'prep' && target.dataset.skillView) {
    values.skillView = target.dataset.skillView;
    notice = '';
    render(true);
    return;
  }
  if (tab === 'roster' && target.dataset.undeadFilter) {
    values.undeadFilter = target.dataset.undeadFilter;
    delete values.rosterId;
    render(true);
    root.querySelector<HTMLElement>('[data-undead-filter][aria-pressed="true"]')?.focus({ preventScroll: true });
    return;
  }
  const rosterId = target.dataset.rosterInspect ?? target.dataset.rosterSlot;
  if (rosterId && tab === 'roster') {
    if (selectRosterIndividual(save, rosterId, Boolean(target.dataset.rosterSlot))) {
      render(true);
      focusRosterDetail();
    }
    return;
  }
  if (tab === 'roster' && 'rosterBack' in target.dataset) {
    delete values.rosterId;
    render(true);
    return;
  }
  if (tab === 'roster' && target.dataset.rosterPick) {
    values.rosterCategory = 'reserve';values.rosterPage = '0';render(true);
    root.querySelector<HTMLElement>('[data-select="rosterCategory"]')?.focus();
    return;
  }
  if (tab === 'roster' && target.dataset.rosterGoto) {
    values.rosterPage = target.dataset.rosterGoto;
    target.focus({ preventScroll: true });
    render(true);
    return;
  }
  const routeChoice = target.dataset.districtConfirm ?? target.dataset.routeChoice;
  if (routeChoice && tab === 'explore' && !battleActive() && !save.campaign?.active) {
    if (target.hasAttribute('data-district-tile') || target.dataset.districtConfirm && save.world?.manualPause) return;
    const choice = explorationChoices(save, allowLegacyCampaign).find(item => item.id === routeChoice);
    if (choice) void commit(choice.operation);
    return;
  }
  if (target.dataset.tab && Object.hasOwn(tabs, target.dataset.tab)) {
    cancelDistrictAutoWalk('left-board');
    closeDistrictFullMap();
    const previousTab = tab;
    const requestedTab = target.dataset.tab as Tab;
    if (requestedTab === 'tactics' && !canOpenTactics(save)) return;
    const requestedCategory = target.dataset.prepCategory;
    if (requestedTab === 'prep' && (!requestedCategory || requestedCategory === 'directory')) {
      tab = 'home';
      delete values.prepReturnToResult;
      delete values.returnToMap;
    } else {
      tab = requestedTab;
      if (tab === 'prep') {
        if (requestedCategory === 'shop') {
          values.prepCategory = 'shop';
          values.gearMode = 'shop';
          delete values.lastBoughtItemId;
          delete values.lastBoughtMedicine;
          lastUpgradeReport = undefined;
        } else if (requestedCategory === 'forge') {
          values.prepCategory = 'equipment';
          values.gearMode = 'forge';
          values.gearView = 'enhance';
          delete values.gearSelectedItem;
          lastUpgradeReport = undefined;
        } else if (requestedCategory === 'equipment') {
          values.prepCategory = 'equipment';
          if (previousTab !== 'prep' || values.gearMode === 'shop') {
            values.gearMode = 'equip';
            values.gearView = 'overview';
            delete values.gearSelectedItem;
            delete values.lastBoughtItemId;
            delete values.lastBoughtMedicine;
            lastUpgradeReport = undefined;
          }
        } else {
          values.prepCategory = requestedCategory!;
        }
        if (previousTab !== 'prep') delete values.prepReturnToResult;
      } else {
        delete values.prepReturnToResult;
      }
      if (tab === 'quests' && previousTab !== 'quests') {
        values.questCategory = target.dataset.primaryAction === 'primary-results' ? 'results' : 'journal';
        delete values.selectedRequestId;
        delete values.questDetail;
      }
      if (tab === 'prep' && target.dataset.linkMember) values.linkIndividual = target.dataset.linkMember;
      if (tab !== 'prep' && tab !== 'roster') delete values.returnToMap;
    }
    if (requestedTab === 'roster' && target.dataset.campSlot && atDepartureHub(save)) {
      values.rosterView = 'swap';
      values.swapSlot = target.dataset.campSlot;
      delete values.swapCandidate;
    }
    if (requestedTab !== 'roster') {
      delete values.rosterView;
      delete values.swapCandidate;
    }
    if (requestedTab !== 'tactics') {
      delete values.tacticsView;
      delete values.tacticDraftJson;
      delete values.tacticDraftUnit;
      delete values.tacticEditIndex;
      delete values.tacticEditSkill;
      delete values.tacticEditCondition;
    }
    if (requestedTab !== 'prep' || (requestedCategory && requestedCategory !== 'training' && requestedCategory !== 'loadout')) {
      delete values.skillView;
    }
    clearHighlightedEquipSlot();
    notice = '';
    render(true);
    root.querySelector<HTMLElement>('h1')?.focus({preventScroll:true});
    return;
  }
  if (target.dataset.primaryAction) {
    const paId = target.dataset.primaryAction;
    const op = commands.get(paId);
    if (op) {
      void commit(op);
      return;
    }
    if (currentPrimaryAction?.id === paId && currentPrimaryAction.tab && Object.hasOwn(tabs, currentPrimaryAction.tab)) {
      tab = currentPrimaryAction.tab;
      render(true);
      return;
    }
  }
  if (target.dataset.quickSlot) {
    const slot = target.dataset.quickSlot;
    values.quickSlot = values.quickSlot === slot ? '' : slot;
    render(true);
    return;
  }
  if (target.dataset.quickClose) {
    values.quickSlot = '';
    render(true);
    return;
  }
  if (target.dataset.quickAction && save) {
    const act = target.dataset.quickAction;
    const slotIdx = Number(target.dataset.slot) - 1;
    const actorId = target.dataset.actorId;
    const deployed = [...save.ownership.deployedIds];
    if (act === 'remove') {
      const curId = deployed[slotIdx];
      if (curId) {
        void commit({ kind: 'PREPARE', core: save.progression.core, deployedIds: deployed.filter(id => id !== curId) });
      }
      values.quickSlot = '';
      return;
    }
    if (act === 'swap' && actorId) {
      if (slotIdx < deployed.length) {
        deployed[slotIdx] = actorId;
      } else {
        deployed.push(actorId);
      }
      void commit({ kind: 'PREPARE', core: save.progression.core, deployedIds: deployed });
      values.quickSlot = '';
      return;
    }
    if (act === 'reconstruct' && actorId) {
      void commit({ kind: 'RECONSTRUCT', individualId: actorId });
      return;
    }
  }
  if (target.dataset.gearMode) {
    const mode = target.dataset.gearMode;
    if (mode === 'shop') {
      values.prepCategory = 'shop';
      values.gearMode = 'shop';
      delete values.lastBoughtItemId;
      delete values.lastBoughtMedicine;
      notice = '';
      render(true);
    } else if (mode === 'equip' || mode === 'forge') {
      values.prepCategory = 'equipment';
      values.gearMode = mode;
      values.gearView = mode === 'forge' ? 'enhance' : 'overview';
      delete values.gearSelectedItem;
      lastUpgradeReport = undefined;
      clearHighlightedEquipSlot();
      notice = '';
      render(true);
    }
    return;
  }
  if (target.dataset.gearSelectSlot) {
    const slot = NECROMANCE_EQUIPMENT_SLOTS.find(s => s === target.dataset.gearSelectSlot);
    if (!slot) return;
    values.equipmentSlot = slot;
    delete values.gearSelectedItem;
    clearHighlightedEquipSlot();
    notice = '';
    render(true);
    return;
  }
  if (target.dataset.gearOpenInventory) {
    const slot = NECROMANCE_EQUIPMENT_SLOTS.find(s => s === target.dataset.gearOpenInventory);
    if (slot) {
      values.equipmentSlot = slot;
      values.inventoryFilter = slot;
    }
    values.gearView = 'inventory';
    delete values.inventoryRarity;
    delete values.gearSelectedItem;
    clearHighlightedEquipSlot();
    notice = '';
    render(true);
    return;
  }
  if (target.dataset.inventoryFilter) {
    const f = target.dataset.inventoryFilter;
    if (f === 'ALL' || NECROMANCE_EQUIPMENT_SLOTS.some(s => s === f)) {
      values.inventoryFilter = f;
      if (f !== 'ALL') values.equipmentSlot = f;
      delete values.gearSelectedItem;
      notice = '';
      render(true);
    }
    return;
  }
  if (target.dataset.gearOpenCompare) {
    values.gearSelectedItem = target.dataset.gearOpenCompare;
    values.gearView = 'compare';
    notice = '';
    render(true);
    return;
  }
  if (target.dataset.gearOpenEnhance) {
    values.gearReturn = target.closest('[data-s3-screen="inventory"]') ? 'inventory' : 'overview';
    const itemId = target.dataset.gearOpenEnhance;
    const item = save.inventory.equipment?.items.find(i => i.id === itemId);
    if (item) values.equipmentSlot = item.slot;
    values.gearSelectedItem = itemId;
    values.gearView = 'enhance';
    lastUpgradeReport = undefined;
    notice = '';
    render(true);
    return;
  }
  if (target.dataset.gearView) {
    const view = target.dataset.gearView;
    if (view === 'overview' || view === 'inventory' || view === 'compare' || view === 'enhance') {
      values.gearView = view;
      if (view === 'overview') {
        delete values.gearSelectedItem;
        lastUpgradeReport = undefined;
      }
      notice = '';
      render(true);
    }
    return;
  }
  if ('gearBack' in target.dataset) {
    values.gearView = 'overview';
    delete values.gearSelectedItem;
    lastUpgradeReport = undefined;
    notice = '';
    render(true);
    return;
  }
  if (target.dataset.gearSelectItem) {
    values.gearSelectedItem = target.dataset.gearSelectItem;
    render(true);
    return;
  }
  if (target.dataset.gearGotoEquip) {
    const itemId = target.dataset.gearGotoEquip;
    const slot = NECROMANCE_EQUIPMENT_SLOTS.find(s => s === target.dataset.gearGotoSlot);
    tab = 'prep';
    values.prepCategory = 'equipment';
    values.gearMode = 'equip';
    if (slot) {
      values.equipmentSlot = slot;
      values.inventoryFilter = slot;
    }
    delete values.inventoryRarity;
    values.gearSelectedItem = itemId;
    values.gearView = 'compare';
    delete values.lastBoughtItemId;
    delete values.lastBoughtMedicine;
    lastUpgradeReport = undefined;
    notice = '';
    render(true);
    return;
  }
  if (target.dataset.shopSlot) {
    const raw = target.dataset.shopSlot;
    if (raw === 'MEDICINE' || NECROMANCE_EQUIPMENT_SLOTS.some(slot => slot === raw)) {
      if (raw === values.shopSlot) return;
      values.shopSlot = raw;
      delete values.lastBoughtItemId;
      delete values.lastBoughtMedicine;
      notice = '';
      render(true);
    }
    return;
  }
  if (target.dataset.shopSelectArchetype) {
    const arch = NECROMANCE_EQUIPMENT_ARCHETYPES.find(a => a === target.dataset.shopSelectArchetype);
    if (!arch || arch === values.shopArchetype) return;
    values.shopArchetype = arch;
    render(true);
    return;
  }
  if (target.dataset.equipItemId) {
    void commit({ kind: 'EQUIP_ITEM', itemId: target.dataset.equipItemId });
    return;
  }
  const liveBattle = target.closest<HTMLElement>('[data-live-battle]');
  if (liveBattle && target.dataset.command && liveBattle.dataset.revision !== String(save.revision)) return;
  const registeredOp = commands.get((battleActive() ? target.dataset.command : target.dataset.run) ?? '');
  if (registeredOp) {
    if (tab === 'roster' && target.dataset.run === 'policy') target.focus({ preventScroll: true });
    if (target.dataset.run === 'allocate-link') target.focus({ preventScroll: true });
    void commit(registeredOp);
    return;
  }
  if (tab === 'roster' && target.dataset.rosterAction && target.dataset.actorId) {
    const operation = rosterFormationOperation(save, target.dataset.actorId);
    target.focus({ preventScroll: true });
    if (operation) void commit(operation);
    return;
  }
  if ('battleClose' in target.dataset && battleActive()) {
    closeBattleControls();
    return;
  }
  if (target.dataset.battlePanel && battleActive()) {
    const { battlePanel } = target.dataset;
    const selector = `[data-battle-panel="${CSS.escape(battlePanel)}"]`;
    if (!battleChoices.battlePanel || battleChoices.battlePanel === 'actions') battleControlOpener = selector;
    delete battleChoices.battleSkillPicked;
    battleChoices.battlePanel = battlePanel;
    refreshBattleControls(battlePanel === 'actions' ? battleControlOpener || '[data-battle-panel="skills"]' : '.nc-battle-sheet h2', true);
    return;
  }
  if (target.dataset.arenaTarget && !target.hidden && battleActive()) {
    const picker = root.querySelector<HTMLSelectElement>('[data-select^="battleTarget-"]');
    if (picker?.dataset.select && Array.from(picker.options).some(option => option.value === target.dataset.arenaTarget)) {
      battleChoices[picker.dataset.select] = target.dataset.arenaTarget;
      refreshBattleControls();
    }
    return;
  }
  if (target.dataset.battleSelectSkill && battleActive()) {
    battleChoices.battleSkill = target.dataset.battleSelectSkill;
    battleChoices.battleSkillPicked = '1';
    battleChoices.battlePanel = 'skills';
    refreshBattleControls('.nc-battle-sheet h2', true);
    return;
  }
  if ('battleSkillBack' in target.dataset && battleActive()) {
    delete battleChoices.battleSkillPicked;
    battleChoices.battlePanel = 'skills';
    refreshBattleControls('.nc-battle-sheet h2', true);
    return;
  }
  if (target.dataset.battleChooseTarget && target.dataset.battleTargetKey && battleActive()) {
    battleChoices[target.dataset.battleTargetKey] = target.dataset.battleChooseTarget;
    refreshBattleControls();
    return;
  }
  if (target.dataset.battleInspectActor && battleActive()) {
    const alreadyStatus = battleChoices.battlePanel === 'status';
    if (!battleChoices.battlePanel || battleChoices.battlePanel === 'actions') battleControlOpener = '[data-battle-panel="status"]';
    delete battleChoices.battleSkillPicked;
    battleChoices.battleStatus = target.dataset.battleInspectActor;
    battleChoices.battlePanel = 'status';
    refreshBattleControls(alreadyStatus ? undefined : '.nc-battle-sheet h2', !alreadyStatus);
    return;
  }
  if (target.dataset.battleTargetSkill && battleActive()) {
    battleChoices.battleSkill = target.dataset.battleTargetSkill;
    battleChoices.battleSkillPicked = '1';
    battleChoices.battlePanel = 'skills';
    battleControlOpener = `[data-battle-target-skill="${CSS.escape(battleChoices.battleSkill)}"]`;
    refreshBattleControls('.nc-battle-sheet h2', true);
    return;
  }
});

root.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || detailSheet || worldSheet || forgeSheet) return;
  if (districtAutoWalk) {
    event.preventDefault();
    if (cancelDistrictAutoWalk('user') && !busy && !finishingHit) {
      notice = autoWalkStopNotice('user');
      render(false);
    }
    return;
  }
  if (busy || presentationLocked() || finishingHit) return;
  if (tab === 'explore' && isSettlementBlocking(save)) return;
  if (districtFullMapOpen) {
    event.preventDefault();
    showDistrictFullMap(false, undefined, '[data-minimap-open]');
    return;
  }
  const selected = root.querySelector<HTMLElement>('[data-district-tile][aria-pressed="true"]');
  if (selected) {
    event.preventDefault();
    showDistrictSelection(undefined, selected.dataset.districtTile);
    return;
  }
  if (!root.querySelector('[data-battle-sheet-open="true"]')) return;
  event.preventDefault();
  closeBattleControls();
});

root.addEventListener('toggle', event => {
  const detail = event.target;
  if (!(detail instanceof HTMLDetailsElement) || !root.contains(detail)) return;
  const key = detail.dataset.forgeDisclosure;
  if (key === 'forgeStats') values[key] = detail.open ? 'open' : 'closed';
}, true);

root.addEventListener('change', event => {
  if (busy || presentationLocked() || finishingHit || entryState !== 'ready' || !(event.target instanceof HTMLSelectElement)) return;
  if (detailSheet?.getElement().open) {
    if ('sessionMotion' in event.target.dataset && detailSheet.getElement().contains(event.target)) setMotion(event.target.value === 'on');
    return;
  }
  const key = event.target.dataset.select;
  if (!key) return;
  if (key === 'inventoryRarity') delete values.gearSelectedItem;
  if(key==='rosterCategory')values.rosterPage='0';
  if (key === 'media-motion' && battleActive()) setMotion(event.target.value === 'on');
  else if (key.startsWith('media-') && battleActive()) playback.set(key.slice(6), event.target.value === 'on');
  else (battleActive() ? battleChoices : values)[key] = event.target.value;
  if (battleActive()) {
    refreshBattleControls(`[data-select="${CSS.escape(key)}"]`);
    return;
  }
  render(true);
});

bindBattleTimelinePreview(root, () => ({
  save,
  choice: battleChoices,
  resumed,
  playback,
  automatic: true,
  active: Boolean(!busy && entryState === 'ready' && battleActive()),
}));

installMapArtLoading(root);
void load();
