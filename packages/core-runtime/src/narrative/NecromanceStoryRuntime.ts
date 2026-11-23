import { NECROMANCE_CAMPAIGN_AWAKENING_VERSION, campaignAwakeningRules, hasNecromanceStoryAwakening, NECROMANCE_CAMPAIGN_COMMANDER_VERSION, campaignCommanderRules, NECROMANCE_CAMPAIGN_FINALE_VERSION, NECROMANCE_CAMPAIGN_THRONE_APPROACH_VERSION, NECROMANCE_CAMPAIGN_CASTLE_GATE_VERSION, NECROMANCE_CAMPAIGN_FOREST_VERSION, NECROMANCE_CAMPAIGN_GATEWAY_VERSION, NECROMANCE_CAMPAIGN_BASIN_VERSION, NECROMANCE_CAMPAIGN_CITY_VERSION, NECROMANCE_CAMPAIGN_FORT_VERSION, NECROMANCE_CAMPAIGN_TEMPLE_VERSION, NecromanceCampaignPackage, NECROMANCE_NARRATIVE_VERSION, NECROMANCE_OPENING_VERSION, NecromanceStoryPackage, NecromanceOpeningRules, isNecromanceWorldVersion } from '@necromance/cardinal-engine';
import type { NecromanceSave, NarrativePresentation, Command } from '../necromance/NecromanceState.js';
import { stableId, createNecromanceGame, applyNecromanceCommand } from '../necromance/NecromanceRuntime.js';
import { fail, integer, member } from '../necromance/NecromanceValidation.js';

export const hasNarrativeRuntime = (s: NecromanceSave) => s.rules.rulesetVersion === NECROMANCE_NARRATIVE_VERSION || isNecromanceWorldVersion(s.rules.rulesetVersion);
function empty(): NarrativePresentation {
  return { packageDigest: NecromanceStoryPackage.registered().digest, entries: [], seenPages: {}, skippedEntryIds: [], resumePages: {}, cursor: null, mode: 'NORMAL' };
}
/** Observation captures the selected variant and context once, separately from reads and results. */
export function captureNecromanceStory(s: NecromanceSave, commandId: string | null, revision: number) {
  const n = s.presentation!.narrative!, facts = s.knowledge!.factsByViewer[s.identity.protagonistId], pkg = NecromanceStoryPackage.registered();
  for (const scene of pkg.definition) {
    if (s.expedition.siteId !== scene.siteId || scene.usesFacts.some(f => !Object.hasOwn(facts, f))) continue;
    let source: string;
    if (scene.gate === 'OBSERVED_PERSONAL_RESULT') {
      const result = s.story!.results[scene.eventId];
      if (!result || result.ownerId !== s.identity.protagonistId || result.causeCommandId !== commandId) continue;
      source = result.resultId;
    } else if (scene.gate === 'BEFORE_OBJECTIVE') {
      if (commandId !== null || s.story!.results.NBO_BEGIN || !facts.NB_FACT_BOUND_FRIEND) continue;
      source = facts.NB_FACT_BOUND_FRIEND.sourceResultId;
    } else {
      const b = s.combat, encounter = b && s.story!.encounters[b.encounterId];
      if (!b || b.phase === 'SETTLED' || encounter?.definitionId !== 'NBO_ENCOUNTER_GUARDIAN' || b.control?.enemyIntent?.kind !== 'HEAVY') continue;
      const preparation = [...s.events.outbox].reverse().find(e => e.causeCommandId === commandId && e.kind === 'ENEMY_PREPARED' && e.payload.kind === 'HEAVY' && e.payload.actorId === b.participants.find(p => p.role === 'ENEMY')?.id);
      if (!preparation) continue;
      source = b.encounterId;
    }
    const firstBody = s.ownership.opportunities.find(o => o.opportunityId === s.story!.firstOpportunityId);
    const first = firstBody?.bindingAttempt?.success === false ? null : firstBody?.choice;
    if (scene.condition === 'OWNED_ZERO' && s.ownership.ownedIds.length !== 0 || scene.condition === 'OWNED_POSITIVE' && s.ownership.ownedIds.length === 0
      || scene.condition.startsWith('FIRST_CHOICE_') && scene.condition !== 'FIRST_CHOICE_' + first) continue;
    const groupKey = source + ':' + scene.conditionGroup;
    if (n.entries.some(e => e.groupKey === groupKey)) continue;
    const site = NecromanceOpeningRules.site(s.expedition.siteId!);
    const values: Record<string, string> = { player_name: s.identity.name, floor: String(site.depth), tier_theme: site.label };
    const bindings = Object.fromEntries(Object.keys(scene.bindings).map(key => [key, values[key]]));
    n.entries.push({ entryId: stableId('story_entry', s.worldId, groupKey), sceneId: scene.id, groupKey, sourceResultId: source, observedAtRevision: revision, siteId: site.id, bindings });
  }
}
export function initializeNecromanceStory(s: NecromanceSave) {
  s.schemaVersion = '1.2.0'; s.presentation!.narrative = empty(); captureNecromanceStory(s, null, s.revision);
}
/** Reconstruct observations at each historical state; never infer past ownership from the present. */
function reconstruct(s: NecromanceSave) {
  if (s.receipts.initial.rulesetVersion !== NECROMANCE_OPENING_VERSION) return fail('UNSUPPORTED_NARRATIVE_HISTORY');
  let replay = createNecromanceGame(s.receipts.initial), narrative = empty();
  replay.presentation!.narrative = narrative; captureNecromanceStory(replay, null, 0);
  for (const c of s.receipts.commands) {
    replay = applyNecromanceCommand(replay, c).save;
    replay.presentation!.narrative = narrative; captureNecromanceStory(replay, c.commandId, replay.revision); narrative = replay.presentation!.narrative!;
  }
  return narrative;
}
export function upgradeNecromanceStory(s: NecromanceSave) { const n = reconstruct(s); s.schemaVersion = '1.2.0'; s.presentation!.narrative = n; }
function sceneFor(entry: NarrativePresentation['entries'][number], opening: ReturnType<typeof NecromanceStoryPackage.registered>) {
  if (entry.siteId.startsWith('CAMPAIGN_D')) {
    const version = entry.sceneId === campaignAwakeningRules.beatId ? NECROMANCE_CAMPAIGN_AWAKENING_VERSION :
      entry.sceneId === campaignCommanderRules.beatId ? NECROMANCE_CAMPAIGN_COMMANDER_VERSION : undefined;
    const scene = NecromanceCampaignPackage.registered(version).scenes.find(scene => scene.beatId === entry.sceneId)!;
    const objective = entry.sceneId === 'NB_BEAT_GUILD_CONTACT' ? '地下拠点での最初の会話' :
      entry.sceneId === 'NB_BEAT_VILLAGE_ABANDONED' ? '山稜での追跡の記録' :
      entry.sceneId === campaignCommanderRules.beatId ? '砦で軍団長と剣を交えた記録' :
      entry.sceneId === 'NB_BEAT_KNIGHT_KILLED' ? '騎士との決着と残された武具の調査' :
      entry.sceneId === 'NB_BEAT_DEPUTY_EXECUTED' ? '取引記録を届けた結果' :
      entry.sceneId === 'NB_BEAT_BANDIT_REUNION' ? '関門で交わした約束' :
      entry.sceneId === 'NB_BEAT_SURVEILLANCE' ? '関門を離れるときに見た人影' :
      entry.sceneId === 'NB_BEAT_PREDECESSOR_TRACE' ? '腐海の森で観測した痕跡' :
      entry.sceneId === 'NB_BEAT_PREDECESSOR_RELEASED' ? '先代団長との決着と魂の解放' :
      entry.sceneId === 'NB_BEAT_HERO_RESOLVE' ? '城門の前で交わした決意' :
      entry.sceneId === campaignAwakeningRules.beatId ? '親友と力を重ね、魔神化を習得' :
      entry.sceneId === 'NB_BEAT_RESEARCH_TRACE' ? '神殿の武具と研究記録の照合' :
      entry.sceneId === 'NB_BEAT_THRONE_APPROACH' ? '玉座への通路と退避経路の確認' :
      entry.sceneId === 'NB_BEAT_MONARCH_DEFEATED' ? '魔王との決着と最期の言葉' :
      entry.sceneId === 'NB_BEAT_FALSE_PEACE' ? '戦いの終わった玉座の様子' :
      entry.sceneId === 'NB_BEAT_RECOVERY_RESISTED' ? '主人公と親友の魂に起きたこと' :
      entry.sceneId === 'NB_BEAT_WATCHER_REVEALED' ? '天の亀裂と魔王の真意' : '砦で聞いた魂の伝承';
    return { title: scene.title, objective, channel: 'SCENE',
      lines: [{ speaker: 'NARRATOR', text: scene.text }] };
  }
  return opening.definition.find(scene => scene.id === entry.sceneId)!;
}
function entry(s: NecromanceSave, entryId: string) {
  const n = s.presentation!.narrative!, e = n.entries.find(e => e.entryId === entryId);
  if (!e) return fail('UNKNOWN_OBSERVED_STORY_ENTRY');
  const scene = sceneFor(e, NecromanceStoryPackage.registered());
  return { n, e, scene };
}
function seen(n: NarrativePresentation, entryId: string, pageIndex: number) {
  const pages = n.seenPages[entryId] ??= []; if (!pages.includes(pageIndex)) pages.push(pageIndex);
  n.resumePages[entryId] = pageIndex;
}
/** Presentation operations produce no gameplay/domain events or knowledge. */
export function resolveNecromanceStoryOperation(s: NecromanceSave, c: Command) {
  const op = c.operation; if (!op.kind.startsWith('STORY_')) return false;
  if (!hasNarrativeRuntime(s)) return fail('NARRATIVE_RUNTIME_REQUIRED');
  const n = s.presentation!.narrative!;
  switch (op.kind) {
    case 'STORY_SET_MODE': member(op.mode, ['NORMAL', 'FAST']); n.mode = op.mode; break;
    case 'STORY_OPEN': {
      const { scene } = entry(s, op.entryId), page = op.pageIndex === null ? n.resumePages[op.entryId] ?? 0 : op.pageIndex;
      integer(page, 0, scene.lines.length - 1); n.cursor = { entryId: op.entryId, pageIndex: page }; seen(n, op.entryId, page); break;
    }
    case 'STORY_NEXT': {
      if (!n.cursor) return fail('STORY_CURSOR_REQUIRED'); const { scene } = entry(s, n.cursor.entryId);
      if (n.cursor.pageIndex + 1 === scene.lines.length) n.cursor = null;
      else { n.cursor.pageIndex++; seen(n, n.cursor.entryId, n.cursor.pageIndex); } break;
    }
    case 'STORY_CLOSE': n.cursor = null; break;
    case 'STORY_SKIP': {
      const { scene } = entry(s, op.entryId); for (let page = 0; page < scene.lines.length; page++) seen(n, op.entryId, page);
      if (!n.skippedEntryIds.includes(op.entryId)) n.skippedEntryIds.push(op.entryId);
      if (n.cursor?.entryId === op.entryId) n.cursor = null; break;
    }
  }
  return true;
}
/** Pure projection: callers cannot supply knowledge, a viewer or a replacement package. */
export function projectNecromanceStory(s: NecromanceSave, view: 'CURRENT' | 'HISTORY' = 'CURRENT') {
  member(view, ['CURRENT', 'HISTORY']);
  if (!hasNarrativeRuntime(s) && s.rules.rulesetVersion !== NECROMANCE_OPENING_VERSION) return fail('NARRATIVE_RUNTIME_REQUIRED');
  const n = hasNarrativeRuntime(s) ? s.presentation!.narrative! : reconstruct(s), pkg = NecromanceStoryPackage.registered();
  if (n.packageDigest !== pkg.digest) return fail('STORY_PACKAGE_BINDING_MISMATCH');
  const observed = n.entries.map(e => {
    const scene = sceneFor(e, pkg);
    const render = (t: string) => t.replace(/\{([^{}]+)\}/g, (_, key: string) => e.bindings[key]);
    const pages = scene.lines.map((line, pageIndex) => ({ pageIndex, role: line.speaker,
      speaker: line.speaker === 'NARRATOR' ? null : line.speaker === 'PROTAGONIST' ? s.identity.name : line.speaker === 'COMPANION_SOUL' ? '同居する親友' : '盗賊団の首領', text: render(line.text), seen: n.seenPages[e.entryId]?.includes(pageIndex) ?? false }));
    return { entryId: e.entryId, sceneId: e.sceneId, sourceResultId: e.sourceResultId, siteId: e.siteId, observedAtRevision: e.observedAtRevision,
      title: render(scene.title), objective: render(scene.objective), channel: scene.channel, pages,
      read: pages.every(p => p.seen), skipped: n.skippedEntryIds.includes(e.entryId), resumePage: n.resumePages[e.entryId] ?? 0 };
  });
  const scope = hasNecromanceStoryAwakening(s.rules.rulesetVersion) || s.rules.rulesetVersion === NECROMANCE_CAMPAIGN_COMMANDER_VERSION || s.rules.rulesetVersion === NECROMANCE_CAMPAIGN_FINALE_VERSION ? 'OBSERVED_NARRATIVE_THROUGH_CH12_AND_EX_REVELATION' :
    s.rules.rulesetVersion === NECROMANCE_CAMPAIGN_THRONE_APPROACH_VERSION ? 'OBSERVED_NARRATIVE_THROUGH_CH11_THRONE_APPROACH' :
    s.rules.rulesetVersion === NECROMANCE_CAMPAIGN_CASTLE_GATE_VERSION ? 'OBSERVED_NARRATIVE_THROUGH_CH09_CASTLE_GATE' :
    s.rules.rulesetVersion === NECROMANCE_CAMPAIGN_FOREST_VERSION ? 'OBSERVED_NARRATIVE_THROUGH_CH08_FOREST' :
    s.rules.rulesetVersion === NECROMANCE_CAMPAIGN_GATEWAY_VERSION ? 'OBSERVED_NARRATIVE_THROUGH_CH07_GATEWAY' :
    s.rules.rulesetVersion === NECROMANCE_CAMPAIGN_BASIN_VERSION ? 'OBSERVED_NARRATIVE_THROUGH_CH06_BASIN' :
    s.rules.rulesetVersion === NECROMANCE_CAMPAIGN_TEMPLE_VERSION ? 'OBSERVED_NARRATIVE_THROUGH_CH05_TEMPLE' :
    s.rules.rulesetVersion === NECROMANCE_CAMPAIGN_FORT_VERSION ? 'OBSERVED_NARRATIVE_THROUGH_CH04_FORT' :
    s.rules.rulesetVersion === NECROMANCE_CAMPAIGN_CITY_VERSION ? 'OBSERVED_OPENING_CITY_AND_RIDGE_NARRATIVE' :
    s.campaign ? 'OBSERVED_OPENING_AND_CITY_ENTRY_NARRATIVE' : 'OBSERVED_OPENING_NARRATIVE_NOT_FULL_CHAPTER_REACHABILITY';
  return { scope, rulesetVersion: s.rules.rulesetVersion, packageDigest: n.packageDigest,
    stateChanged: false, mode: n.mode, cursor: structuredClone(n.cursor), unreadCount: observed.filter(e => !e.read).length,
    entries: observed.filter(e => view === 'HISTORY' || !e.read || n.cursor?.entryId === e.entryId) };
}
