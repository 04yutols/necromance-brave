import { campaignCommanderRules, campaignFinaleRules, NecromanceAuthoring, NecromanceRules as Rules, NecromanceOpeningRules } from '@necromance/cardinal-engine';
import type { NecromancePolicy } from '@necromance/cardinal-engine';
import { abilityUnavailable, canReleaseNecromanceBinding, formActionUnavailable, formAllowsDemon,
  hasOpeningRuntime, getNecromanceOpeningProgress, projectNecromanceCampaign, predictNecromanceUndeadAction } from '@necromance/core-runtime';
import type { Directive, NecromanceSave, Operation, Participant } from '@necromance/core-runtime';
import { battleArtwork } from './BattleArtwork.js';
import { describeBattleCue } from './BattlePlayback.js';
import type { BattlePlayback } from './BattlePlayback.js';
import { uiEscape as esc } from '../UIPrimitives.js';
import { BattleStageComponent, ActionDeckComponent } from './components/index.js';
import type { ActionCardItem, ActionCardKind, BattleUndeadUnit } from './components/index.js';

const formTuning = Rules.snapshot().tuning.form;
const labels = new Map(NecromanceAuthoring.resources().abilities.entries.map(entry => [entry.abilityId, entry.name]));
export const abilityName = (id: string) => labels.get(id) ?? id;
export const policyNames = { ASSAULT: '攻勢', GUARD: '防護', DISRUPT: '妨害' };
export const sourceNames = { HERO: '勇者', NECROMANCY: '死霊術', WEAPON: '武器', RESONANCE: '共鳴', DEMON_FORM: '魔神化', UNDEAD: '死霊' };
export const effectNames = { DAMAGE: '攻撃', GUARD: '防護', INTERRUPT: '妨害', BIND: '拘束', SUPPORT: '支援' };
export const coreNames = { DOMINION: '統御', BINDING: '束縛', WARD: '護り' };
const reasons: Record<string, string> = {
  INSUFFICIENT_OWN_SP: 'SP不足', INSUFFICIENT_COMBINED_SP: '起動と技能の合計SP不足',
  TARGET_UNAVAILABLE: '対象なし', INVALID_TARGET: '対象外', WRONG_CORE: '中核が異なる',
  NOT_LEARNED: '未習得', NOT_EQUIPPED: '未装着', FORM_REQUIRED: '魔神化が必要',
  INVALID_DISMISSAL: '解除には通常技を選ぶ', FORM_NOT_READY: '準備が必要',
  NO_EFFECTIVE_POLICY_ACTION: '方針に合う有効な行動がない',
};

type Option = readonly [string, string];
export type BattleChoices = Record<string, string>;
export function selectField(key: string, label: string, options: readonly Option[], value: string) {
  return `<select data-select="${esc(key)}" aria-label="${esc(label)}">${options.map(([id, title]) =>
    `<option value="${esc(id)}" ${id === value ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select>`;
}
export function selectedValue(options: readonly Option[], value?: string) {
  return options.find(([id]) => id === value)?.[0] ?? options[0]?.[0] ?? '';
}

function formSummary(save: NecromanceSave) {
  const state = save.combat!.control!.form?.state;
  if (!state || state.kind === 'UNLEARNED') return '未習得。序盤では発動できません。';
  switch (state.kind) {
    case 'PREPARING': return `準備中。勇者 ${state.heroActionId ? '成立' : '未成立'}／死霊術 ${state.necromancyActionId ? '成立' : '未成立'}。`;
    case 'READY': return `発動可能。起動 ${formTuning.activationSp} SP＋技の費用。本人 ${formTuning.opportunities} 機会。`;
    case 'ACTIVE': return `発動中。本人の残り ${state.remainingOpportunities} 機会。通常技に解除を添えられます。`;
    case 'RECOVERING': return `回復中。通常行動あと ${state.remainingNormalActions} 回。`;
  }
}

export function tacticalBattle(save: NecromanceSave, choice: BattleChoices, resumed: boolean, playback: BattlePlayback, automatic = false) {
  const battle = save.combat!, ctrl = battle.control!, hero = save.identity.protagonistId;
  const protagonist = battle.participants.find(actor => actor.role === 'PROTAGONIST')!;
  const enemy = battle.participants.find(actor => actor.role === 'ENEMY')!;
  const active = battle.participants.find(actor => actor.id === battle.activeId);
  const paused = Boolean(save.world?.manualPause);
  const ready = battle.phase === 'WAITING_INPUT' && !paused;
  const field = choice.battlePanel ?? 'actions';
  const alive = battle.participants.filter(actor => save.inventory.resourcesByOwner[actor.id].hp > 0);
  const undead = alive.filter(actor => actor.role === 'UNDEAD');
  const encounter = save.story?.encounters[battle.encounterId];
  const enemyLabel = battle.storyActor?.label ?? (encounter && NecromanceOpeningRules.encounter(encounter.definitionId).origin === 'UNKNOWN' ? '番獣' :
    Rules.species(battle.definition.speciesId).skeletonDefinition.nameJa);
  const actorLabel = (actor: Participant) => actor.role === 'PROTAGONIST' ? '主人公' : actor.role === 'ENEMY' ? battle.storyActor?.label ?? '敵' :
    actor.role === 'RESCUE' ? '救援対象' : save.actors.undeadById[actor.id].name;
  const name = (id: string) => {
    const actor = battle.participants.find(actor => actor.id === id);
    return actor ? actorLabel(actor) : '対象なし';
  };
  const targets = (id: string, abilityId: string): Option[] => alive
    .filter(actor => !abilityUnavailable(save, id, abilityId, actor.id, false, true))
    .map(actor => [actor.id, actorLabel(actor)]);
  const action = (id: string, label: string, subtitle: string, operation: Operation, reason?: string | null) => {
    if (!reason) commands.set(id, operation);
    return `<button type="button" data-command="${esc(id)}" ${reason ? 'disabled aria-description="' + esc(reason) + '"' : ''}>
      <strong>${esc(label)}</strong><small>${esc(subtitle)}${reason ? ' / ' + esc(reason) : ''}</small></button>`;
  };
  const commands = new Map<string, Operation>();
  if (battle.phase === 'AUTO_PENDING' && !paused && !automatic) commands.set('advance', { kind: 'ADVANCE' });
  if (save.world) commands.set('world-pause', { kind: 'WORLD_SET_PAUSE', paused: !paused });
  if (ready) commands.set('retreat', { kind: 'RETREAT' });

  const intent = ctrl.enemyIntent;
  const commanderDuel = battle.storyActor?.origin.sourceId === campaignCommanderRules.encounter.origin.sourceId;
  const monarchBattle = battle.storyActor?.origin.sourceId === campaignFinaleRules.encounter.origin.sourceId;
  const intentText = intent ? `${intent.kind === 'HEAVY' ? '強撃' : commanderDuel ? '崩しの一撃' : '呪詛'} → ${name(intent.targetId)} / 発動 ${intent.resolveAt} CTB` : '公開された構えはありません。';
  const duelProgress = commanderDuel ? '<p class="nb-intent" data-duel-progress>構えの妨害 ' +
    (ctrl.metrics.interrupts >= campaignCommanderRules.resolution.interrupts ? '済' : '未') + ' / 主人公の一撃 ' +
    (ctrl.metrics.heroDamage >= campaignCommanderRules.resolution.heroDamage ? '済' : '未') + '</p>' : '';
  const pending = ctrl.pendingDirective;
  const order = [...alive].filter(actor => actor.role !== 'RESCUE').sort((a, b) => a.nextAt - b.nextAt || a.tieKey - b.tieKey);
  const orderHtml = order.map(actor => `<li data-next-at="${actor.nextAt}" data-active="${actor.id === battle.activeId}" data-role="${actor.role}" data-actor-id="${esc(actor.id)}"${pending && pending.actorId === actor.id ? ' data-directive-target="true"' : ''}>
    <span>${actor.id === battle.activeId ? '次' : actor.nextAt}</span><b>${esc(actorLabel(actor))}</b></li>`).join('');
  const vital = (actor: Participant) => {
    const current = save.inventory.resourcesByOwner[actor.id];
    const down = current.hp === 0 ? actor.role === 'UNDEAD' ? ' / 離散' : ' / 戦闘不能' : '';
    return `<div class="nt-vital" data-actor-id="${esc(actor.id)}"><b>${esc(actor.role === 'ENEMY' ? enemyLabel : actorLabel(actor))}${down}</b>
      <span>HP ${current.hp}/${actor.stats.maxHp}${actor.role !== 'ENEMY' ? '　SP ' + current.sp + '/' + actor.stats.maxSp : ''}</span></div>`;
  };

  const orderOptions: Option[] = [['keep', pending ? '現在の予約を維持' : '指示なし']];
  if (pending) orderOptions.push(['cancel', '現在の予約を取消']);
  orderOptions.push(...undead.map(actor => [actor.id, '指示先　' + actorLabel(actor)] as const));
  const reservation = selectedValue(orderOptions, choice.battleDirective);
  const receiver = undead.find(actor => actor.id === reservation);
  const policyActors: Option[] = [['', '方針変更なし'], ...undead.map(actor => [actor.id, '方針　' + actorLabel(actor)] as const)];
  const policyActor = selectedValue(policyActors, choice.battlePolicyActor);
  const currentPolicy = ctrl.policies[policyActor];
  const policy = selectedValue(Object.entries(policyNames), choice['battlePolicy-' + policyActor] ?? currentPolicy) as NecromancePolicy;
  let directive: Directive | 'CANCEL' | null = reservation === 'cancel' ? 'CANCEL' : null;
  const policyChanges: Record<string, NecromancePolicy> = {};
  if (policyActor && policy !== currentPolicy) policyChanges[policyActor] = policy;
  let directiveFields = '';
  if (receiver) {
    const individual = save.actors.undeadById[receiver.id];
    const abilities = ['NRA_UNDEAD_ATTACK', 'NRA_UNDEAD_GUARD', Rules.species(individual.origin.speciesId).abilityId];
    const options: Option[] = abilities.map(id => [id, abilityName(id) + ' / ' + Rules.ability(id).spCost + ' SP']);
    const abilityId = selectedValue(options, choice['directiveAbility-' + receiver.id]);
    const candidates = targets(receiver.id, abilityId);
    const targetId = selectedValue(candidates, choice['directiveTarget-' + receiver.id + '-' + abilityId]);
    if (targetId) directive = { actorId: receiver.id, abilityId, targetId };
    const costReason = targetId && abilityUnavailable(save, receiver.id, abilityId, targetId);
    directiveFields = `<div class="no-controls">${selectField('directiveAbility-' + receiver.id, '指示する技', options, abilityId)}
      ${selectField('directiveTarget-' + receiver.id + '-' + abilityId, '指示の対象', candidates, targetId)}</div>
      <p>${!targetId ? '対象を選べる技に変更してください。' : costReason ? '現在は' + (reasons[costReason] ?? '実行不可') + '。実行時に使えなければ自律行動へ移ります。' : '本人の行動に添え、死霊の次手番に実行。'}</p>`;
  }
  const pendingLabel = pending ? `${name(pending.actorId)}・${abilityName(pending.abilityId)} → ${name(pending.targetId)}` : 'なし';
  const forecastActor = active?.role === 'UNDEAD' ? active : receiver ?? undead.find(actor => actor.id === policyActor) ?? undead[0];
  const forecast = forecastActor && ctrl.skipActorId !== forecastActor.id ? predictNecromanceUndeadAction(save, forecastActor.id) : null;
  const statusText = ctrl.skipActorId ? `${name(ctrl.skipActorId)}は今回行動不能。` : '';
  const statusOptions: Option[] = battle.participants.map(actor => [actor.id, actorLabel(actor)]);
  const statusId = selectedValue(statusOptions, choice.battleStatus);
  const statusActor = battle.participants.find(actor => actor.id === statusId)!;
  const statuses = ctrl.statuses.filter(status => status.targetId === statusId).map(status =>
    (status.kind === 'POISON' ? '毒' : '行動阻害') + ' 残り ' + status.remainingOpportunities + ' 機会');
  const effects = ctrl.effects.filter(effect => effect.targetId === statusId).map(effect =>
    (effect.kind === 'GUARD' ? '防護' : '支援') + ' ' + (effect.remainingPool ?? effect.power) +
    ' / ' + name(effect.ownerId) + 'の機会 ' + effect.expiresAtOpportunity + ' で終了');
  if (ctrl.binding?.targetId === statusId) effects.push(`拘束 ${ctrl.binding.expiresAtCount} CTBまで`);
  const form = ctrl.form?.state;
  const modeOptions: Option[] = [['NONE', '形態を維持']];
  if (form?.kind === 'READY') modeOptions.push(['ACTIVATE', '魔神化を起動']);
  if (form?.kind === 'ACTIVE') modeOptions.push(['DISMISS', '魔神化を解除']);
  const mode = selectedValue(modeOptions, choice.battleForm) as 'NONE' | 'ACTIVATE' | 'DISMISS';
  const demon = formAllowsDemon(save, mode);
  const training = save.progression.training!.loadout;
  const equippedInterrupt = commanderDuel || monarchBattle ? [training.necromancy, training.free, ...training.hero].find(id =>
    id && ['BIND', 'INTERRUPT'].includes(Rules.ability(id).effect)) : null;
  const skillIds = [...new Set([equippedInterrupt ?? null, 'NRA_HERO_ATTACK', 'NRA_HERO_DEFEND', ...training.hero, training.necromancy, training.free,
    ...(demon ? ['NRA_DEMON_STRIKE', 'NRA_DEMON_GUARD', 'NRA_DEMON_SUPPORT'] : [])].filter((id): id is string => id !== null))];
  const canChooseAllies = skillIds.some(id => ['ALLY', 'DEPLOYED_UNDEAD'].includes(Rules.ability(id).target));
  const allyOptions: Option[] = alive.filter(actor => actor.role !== 'ENEMY').map(actor => [actor.id, actorLabel(actor)]);
  const ally = selectedValue(allyOptions, choice.battleAlly ?? (monarchBattle ? intent?.targetId : undefined) ?? hero);
  const bindingTarget = ctrl.binding?.targetId ?? '';
  const binding = canReleaseNecromanceBinding(save, 'NRA_DEMON_STRIKE', bindingTarget);
  const isRelease = choice.battleBinding === 'RELEASE' && binding && demon;
  const actionHtml = ready ? skillIds.map(id => {
    const a = Rules.ability(id), possible = targets(hero, id);
    const targetId = selectedValue(possible, a.target === 'DEPLOYED_UNDEAD' && ally === hero ? undefined : ally);
    const reason = abilityUnavailable(save, hero, id, targetId, true, demon) ?? formActionUnavailable(save, mode, id);
    const command: Operation = ctrl.form ? { kind: 'ACT_FORM', abilityId: id, targetId, mode, directive, policyChanges,
      strikeBinding: isRelease && id === 'NRA_DEMON_STRIKE' && targetId === bindingTarget ? 'RELEASE' : 'KEEP' } :
      { kind: 'ACT_TACTICAL', abilityId: id, targetId, directive, policyChanges };
    const cost = a.spCost + (mode === 'ACTIVATE' ? formTuning.activationSp : 0);
    return action(id, abilityName(id), sourceNames[a.source] + ' / ' + cost + ' SP' + (a.target !== 'ENEMY' && a.target !== 'SELF' && targetId ? ' → ' + name(targetId) : ''), command,
      reason ? reasons[reason] ?? '現在は使用不可' : receiver && !directive ? '指示の対象なし' : null);
  }).join('') : '';
  const actionControls = ready ? '<section class="nb-commands" aria-label="主人公の行動">' + actionHtml + '</section>' : '';
  const allyTarget = ready && canChooseAllies ? '<div class="no-controls">' +
    selectField('battleAlly', '味方を対象にする技の対象', allyOptions, ally) + '</div>' : '';
  const interruptReady = ready && equippedInterrupt && battle.count >= ctrl.interruptImmuneUntil &&
    !abilityUnavailable(save, hero, equippedInterrupt, enemy.id);
  const monarchIntent = intent ? `${intent.kind === 'HEAVY' ? '強撃' : '呪詛'} → ${name(intent.targetId)}　あと ${intent.resolveAt - battle.count} CTB` : '魔王はまだ構えていません。';
  const monarchResponse = intent && ready ? (interruptReady ? '妨害で止められます。' :
    ctrl.interruptImmuneUntil > battle.count ? '中断耐性あり。防御を検討。' : '妨害技を使えません。防御を検討。') : '';

  const cueText = playback.cues.map(cue => describeBattleCue(cue, name, abilityName));
  const cueMarkup = playback.cues.length ? `<p class="nt-cue" role="status">${playback.cues.map((cue, index) =>
    `<span data-cue-kind="${cue.kind}" data-cue-id="${esc(cue.eventId)}">${esc(cueText[index])}</span>`).join('')}</p>` : '';
  const preference = (key: 'motion' | 'sound' | 'haptics', label: string) =>
    '<div class="no-controls">' + selectField('media-' + key, label, [['off', label + 'なし'], ['on', label + 'あり']], playback[key] ? 'on' : 'off') + '</div>';
  const showPolicies = choice.battleOrders === 'policy';
  const panels: Record<string, string> = {
    actions: `${battleArtwork(save, id => id === enemy.id ? enemyLabel : name(id))}
      <p class="nt-resources">HP ${save.inventory.resourcesByOwner[hero].hp}/${protagonist.stats.maxHp}　
      SP ${save.inventory.resourcesByOwner[hero].sp}/${protagonist.stats.maxSp}　${monarchBattle ?
        '魔王 HP ' + Math.ceil(save.inventory.resourcesByOwner[enemy.id].hp / enemy.stats.maxHp * 100) + '%' :
        '敵 HP ' + save.inventory.resourcesByOwner[enemy.id].hp + '/' + enemy.stats.maxHp}</p>${monarchBattle ? '' : cueMarkup}
      ${allyTarget}
      ${directive || policyActor && policy !== currentPolicy || mode !== 'NONE' ? `<p class="nt-note" data-directive-pending="true">同時確定 ${directive === 'CANCEL' ? '予約取消' : directive ? '指示1件' : ''} ${policyActor && policy !== currentPolicy ? '方針変更' : ''} ${mode === 'ACTIVATE' ? '魔神化起動' : mode === 'DISMISS' ? '魔神化解除' : ''}</p>` : ''}
      ${ready || paused || battle.phase === 'SETTLED' ? '' : automatic ? '<p>敵と死霊の行動が終わると、あなたの手番で止まります。</p>' :
          '<p>次の行動へ進むと、表示した手番を一つ解決します。</p>'}`,
    directive: `<p>実行待ち　${esc(pendingLabel)}</p>
      ${ready && undead.length ? '<div class="no-controls">' + selectField('battleOrders', '指示画面の項目', [['directive','任意指示'],['policy','自律方針']], showPolicies ? 'policy' : 'directive') +
        (showPolicies ? selectField('battlePolicyActor', '方針を変える死霊', policyActors, policyActor) : selectField('battleDirective', '任意指示', orderOptions, reservation)) + '</div>' +
        (showPolicies ? (policyActor ? '<div class="no-controls">' + selectField('battlePolicy-' + policyActor, 'この戦闘の自律方針', Object.entries(policyNames), policy) + '</div>' : '') : directiveFields)
        : '<p>' + (ready ? '出撃中の死霊はいません。' : '主人公の手番で指示できます。') + '</p>'}
      ${forecast && forecastActor ? `<p>現時点の見通し　${esc(actorLabel(forecastActor))}・${policyNames[ctrl.policies[forecastActor.id]]}。
      ${esc(abilityName(forecast.abilityId))} → ${esc(name(forecast.targetId))}${forecast.fallbackReason ? '（' + esc(reasons[forecast.fallbackReason] ?? '自律行動') + '）' : ''}。</p>` : '<p>行動を予測できる死霊はいません。</p>'}
      ${showPolicies ? '<p>方針は主人公の行動に添えて変更します。</p>' : receiver ? '' : '<p>指示は編成で一件。主人公の行動に添えて確定します。</p>'}`,
    status: `${monarchBattle ? allyTarget : ''}<div class="no-controls">${selectField('battleStatus', '状態を確認する対象', statusOptions, statusId)}</div>${vital(statusActor)}
      <p>${esc([...statuses, ...effects].join('。') || '持続中の効果・状態異常はありません。')}</p>
      <p>${ctrl.interruptImmuneUntil > battle.count ? '敵の中断耐性は ' + ctrl.interruptImmuneUntil + ' CTBまで。' : '構えには拘束や防護で対処できます。'}</p>`,
    media: `${preference('motion', '動き')}${preference('sound', '効果音')}${preference('haptics', '振動')}
      ${save.world ? '<div class="no-controls"><button type="button" data-command="world-pause">' +
        (paused ? '世界時間を再開' : '世界時間を停止') + '</button></div>' : ''}
      <p>消音時も結果は文字で確認できます。端末の動きを減らす設定を優先します。</p>`,
    form: `<p><strong>主人公の魔神化</strong>　${esc(formSummary(save))}</p>
      <p>勇者の技は主人公の行動。同居する親友と協力して、主人公自身が変容します。</p>
      ${ready && modeOptions.length > 1 ? '<div class="no-controls">' + selectField('battleForm', '行動に添える形態操作', modeOptions, mode) + '</div>' : ''}
      ${ready && binding && demon ? '<div class="no-controls">' + selectField('battleBinding', '魔神技での拘束の扱い', [['KEEP','拘束を維持'],['RELEASE','魔神の打撃で拘束を放出']], isRelease ? 'RELEASE' : 'KEEP') + '</div>' : ''}
      ${mode !== 'NONE' ? '<p>行動画面で技を選ぶと確定します。</p>' : ''}`,
  };
  const where = save.campaign?.active ? projectNecromanceCampaign(save).label : hasOpeningRuntime(save) ? getNecromanceOpeningProgress(save).location.label :
    ctrl.objective === 'RESCUE' ? '救援の検証戦' : '魔神化の検証戦';
  const intentBadge = intent ? `<span class="nb-intent-badge" aria-hidden="true">${intent.kind === 'HEAVY' ? '警告: 強撃' : commanderDuel ? '警告: 崩し' : '警告: 呪詛'}</span> ` : '';
  const tabs = [['actions', '行動'], ['directive', '指示'], ['status', '状態'], ['form', '魔神化'], ['media', '演出']] as const;

  const enemyRes = save.inventory.resourcesByOwner[enemy.id];
  const heroRes = save.inventory.resourcesByOwner[hero];
  const guardEffect = ctrl.effects.find(e => e.targetId === enemy.id && e.kind === 'GUARD');
  const enemyLevel = battle.depth ?? save.progression.highestSafeDepth ?? 1;
  const isBoss = monarchBattle || commanderDuel || enemyLevel >= 10;

  const battleStageHtml = BattleStageComponent.render({
    enemy: {
      id: enemy.id,
      name: enemyLabel,
      level: enemyLevel,
      hp: enemyRes.hp,
      maxHp: enemy.stats.maxHp,
      shield: guardEffect?.remainingPool ?? guardEffect?.power ?? 0,
      intent: intent ? {
        name: intent.kind === 'HEAVY' ? '強撃' : commanderDuel ? '崩し' : '呪詛',
        targetName: name(intent.targetId),
        remainingCt: Math.max(0, intent.resolveAt - battle.count),
        severity: intent.kind === 'HEAVY' ? 'heavy' : monarchBattle ? 'lethal' : 'normal',
      } : undefined,
    },
    enemyGraphicSvg: battleArtwork(save, id => id === enemy.id ? enemyLabel : name(id)),
    hero: {
      id: hero,
      name: save.identity.name ?? '主人公',
      level: save.progression.hero.level,
      hp: heroRes.hp,
      maxHp: protagonist.stats.maxHp,
      sp: heroRes.sp,
      maxSp: protagonist.stats.maxSp,
      isTurnStop: ready,
    },
    undeads: undead.map((actor, idx): BattleUndeadUnit => {
      const cur = save.inventory.resourcesByOwner[actor.id];
      const ind = save.actors.undeadById[actor.id];
      const pol = ctrl.policies[actor.id];
      return {
        id: actor.id,
        name: actorLabel(actor),
        level: ind?.growth.level ?? 1,
        hp: cur.hp,
        maxHp: actor.stats.maxHp,
        speciesId: ind?.origin.speciesId ?? 'unknown',
        policy: pol,
        stance: pol === 'ASSAULT' ? 'annihilate' : pol === 'GUARD' ? 'protect' : 'disrupt',
        slot: idx + 1,
        isDispersed: cur.hp <= 0,
      };
    }),
    ctbParticipants: order.map(actor => ({
      id: actor.id,
      name: actorLabel(actor),
      kind: (actor.role === 'PROTAGONIST' ? 'hero' : actor.role === 'ENEMY' ? (isBoss ? 'boss' : 'enemy') : 'undead') as any,
      ct: Math.max(0, Math.min(100, Math.round(100 - (actor.nextAt - battle.count) * 2))),
      isStopped: ready && actor.role === 'PROTAGONIST',
      avatarLabel: actor.role === 'PROTAGONIST' ? 'HERO' : actor.role === 'ENEMY' ? (isBoss ? 'BOSS' : 'FOE') : 'UNDEAD',
    })),
    activeId: battle.activeId ?? undefined,
    duelProgressHtml: duelProgress,
    monarchBattle,
    cueText: cueText.at(-1),
  });

  const deckCards: ActionCardItem[] = skillIds.map(id => {
    const a = Rules.ability(id);
    const possible = targets(hero, id);
    const targetId = selectedValue(possible, a.target === 'DEPLOYED_UNDEAD' && ally === hero ? undefined : ally);
    const reason = abilityUnavailable(save, hero, id, targetId, true, demon) ?? formActionUnavailable(save, mode, id);
    const cost = a.spCost + (mode === 'ACTIVATE' ? formTuning.activationSp : 0);
    const kind: ActionCardKind = demon && id.startsWith('NRA_DEMON') ? 'demon' :
      a.source === 'NECROMANCY' ? 'spell' :
      a.effect === 'GUARD' || a.effect === 'INTERRUPT' ? 'tactic' : 'normal';
    return {
      id,
      commandId: id,
      title: abilityName(id),
      kind,
      spCost: cost,
      costLabel: `${sourceNames[a.source]} / ${cost} SP`,
      disabled: Boolean(reason),
      reason: reason ? reasons[reason] ?? '使用不可' : undefined,
    };
  });

  const actionDeckHtml = ActionDeckComponent.render({
    isCommandStop: ready,
    isDemonAwakened: demon,
    canDemonAwaken: form?.kind === 'READY',
    retreatAvailable: ready,
    cueText: cueText.at(-1),
    cards: deckCards,
    primaryCta: {
      id: ready ? 'primary-act' : 'primary-advance',
      label: ready ? '決定 / 攻撃' : '次の手番へ',
      commandId: ready ? 'primary-act' : 'advance',
      disabled: ready ? !commands.has('NRA_HERO_ATTACK') : (!commands.has('advance')),
    },
    detailHtml: field !== 'actions' ? `<div class="nt-panel" data-battle-detail="${esc(field)}">${panels[field]}</div>` : undefined,
  });
  if (ready && commands.has('NRA_HERO_ATTACK')) {
    commands.set('primary-act', commands.get('NRA_HERO_ATTACK')!);
  }

  return { ready, commands, cueText, monarchBattle,
    html: `<main class="no-stage nt-stage nb-tactical-stage"${monarchBattle ? ' data-monarch-layout' : ''} data-phase="${battle.phase}" data-revision="${save.revision}" data-form="${form?.kind ?? ''}" data-intent-kind="${intent?.kind ?? 'NONE'}">
      <!-- Screen-reader and automated test compatibility layer (visually hidden, 100% accessible) -->
      <div class="nb-battle-sr-compat" aria-hidden="false">
        <header class="nb-location"><h1 tabindex="-1">${esc(where)}</h1><span data-count>${battle.count} CTB</span></header>
        <section class="nb-decision"${ready ? ' data-ready="true"' : ''}><div><h2>${battle.phase === 'SETTLED' ? '戦闘の決着' : paused ? '世界時間は停止中' : ready ? 'あなたの手番' : esc(name(battle.activeId ?? '')) + (automatic ? 'の行動' : 'の行動待ち')}</h2>${ready ? '<span class="nb-decision-badge" aria-hidden="true">COMMAND DECISION</span>' : ''}
        ${resumed ? '<p class="nb-resume">保存した行動順で再開。</p>' : ''}${statusText ? '<p>' + esc(statusText) + '</p>' : ''}</div>
        ${automatic && paused && field !== 'media' ? '<button type="button" data-command="world-pause" class="nb-primary">世界時間を再開</button>' : ''}
        ${commands.has('advance') ? '<button type="button" data-command="advance" class="nb-primary">次の行動へ</button>' : ''}</section>
        <section class="nb-order" aria-label="行動順"><span class="nb-order-label">行動順</span><ol>${orderHtml}</ol></section>
        <p class="nb-intent" data-intent data-intent-kind="${intent?.kind ?? 'NONE'}">${intentBadge}${esc(monarchBattle ? monarchIntent : intentText)}${monarchBattle && monarchResponse ? '<br>' + esc(monarchResponse) : ''}</p>
      </div>

      <!-- Tactical Mode Pill Bar (Floating HUD) -->
      <div class="nt-tabs" role="group" aria-label="戦闘の表示">${tabs.map(([id, title]) =>
        `<button type="button" data-battle-panel="${id}" aria-pressed="${field === id}"${id === 'form' && form?.kind === 'READY' ? ' data-form-ready="true"' : ''}>${title}</button>`).join('')}</div>

      ${battleStageHtml}
      ${field === 'actions' && allyTarget ? `<div class="nb-ally-target-box">${allyTarget}</div>` : ''}
      ${actionDeckHtml}
    </main>` };
}
