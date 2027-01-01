import { NecromanceAuthoring, NecromanceExecutionRules, NecromanceRules, canonicalJson, hasNecromanceBattleRedesignStage1, sha256 } from '@necromance/cardinal-engine';
import { abilityUnavailable, equippedHeroAbilities, getNecromanceOpeningProgress } from '@necromance/core-runtime';
import type { NecromanceSave, Operation, Participant } from '@necromance/core-runtime';
import { uiEscape as escape, uiIcon } from '../UIPrimitives.js';

const presentation = NecromanceAuthoring.resources().abilities;
export const depthTwoSkills = [
  { abilityId: 'NRA_SHIELD_WALL_WEDGE', name: '盾壁を割る楔', description: '低SP・短待機の軽い楔。大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_OUTPOST_ORDER', name: '前哨の号令', description: '低SP・短待機の軽い号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_PULLEY_WEDGE', name: '滑車を噛ませる楔', description: '高SP・短待機の重い楔。大技の発動を大きく遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_SUPPLY_ORDER', name: '連送の号令', description: '高SP・長待機の重い号令。出撃中の死霊全員の手番を大きく早め、SPを回復する。' },
  { abilityId: 'NRA_BINDING_KNOT_WEDGE', name: '結び目を留める楔', description: '中SP・標準待機の中効果な楔。大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_VAULT_ORDER', name: '術庫の号令', description: '中SP・やや長待機の号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_BLOCKADE_STAKE_WEDGE', name: '封鎖杭を断つ楔', description: '中高SP・長待機の強い楔。大技の発動を大きく遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_BLOCKADE_ORDER', name: '封鎖を越える号令', description: '中高SP・短待機の号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_SIGNPOST_WEDGE', name: '道標を留める楔', description: '少SP・最短待機寄りの軽い楔。大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_RETREAT_ROAD_ORDER', name: '街道の号令', description: '少SP・速い号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_STATUE_PEDESTAL_WEDGE', name: '石像の台座を砕く楔', description: '高SP・長待機の重い楔。大技の発動を大きく遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_PLAZA_ORDER', name: '広場の号令', description: '高SP・長待機の重い号令。出撃中の死霊全員の手番を大きく早め、SPを回復する。' },
  { abilityId: 'NRA_REWRITE_WEDGE', name: '書き継ぎを留める楔', description: '中SP・中待機の中効果な楔。大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_PAGE_ORDER', name: '頁をめくる号令', description: 'SP効率に優れた中待機の号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_COFFIN_SEAL_WEDGE', name: '棺の封を解く楔', description: '短待機で中高効果の楔。大技の発動を大きく遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_MOURNING_ORDER', name: '弔いの号令', description: '短待機で中効果の号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_LEVY_ROPE_WEDGE', name: '荷縄を切る楔', description: '最小SPの楔。大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_LEVY_ORDER', name: '送り出しの号令', description: '最小SPの号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_HAMMER_BEAT_WEDGE', name: '鎚の拍子をずらす楔', description: '高SP・短待機の重い楔。大技の発動を大きく遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_GEAR_ORDER', name: '歯車の号令', description: '高SP・短待機の重い号令。出撃中の死霊全員の手番を大きく早め、SPを回復する。' },
  { abilityId: 'NRA_PROP_WEDGE', name: '支柱を留める楔', description: '短待機の中効果な楔。大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_MINE_CART_ORDER', name: '鉱車の号令', description: '中SPの号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_SHIFT_END_WEDGE', name: '終業を告げる楔', description: '標準より重い楔。大技の発動を大きく遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_VALLEY_ORDER', name: '谷底の号令', description: '短待機の号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_SPROUT_WEDGE', name: '芽を摘む楔', description: '軽く速い楔。大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_SEEDBED_ORDER', name: '苗床の号令', description: '軽く速い号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_PACK_SCATTER_WEDGE', name: '群れを散らす楔', description: '重い一撃の楔。大技の発動を大きく遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_PACK_ORDER', name: '群れの号令', description: '重い号令。出撃中の死霊全員の手番を大きく早め、SPを回復する。' },
  { abilityId: 'NRA_JAW_WEDGE', name: '顎を止める楔', description: 'SP効率のよい楔。大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_SWAMP_ORDER', name: '沼の号令', description: 'SP効率のよい号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_COCOON_WEDGE', name: '繭を裂く楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_NEST_ORDER', name: '巣の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_INSPECTION_WEDGE', name: '検札を裂く楔', description: '軽く速い楔。大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_GATE_ORDER', name: '関門の号令', description: '軽く速い号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_LEDGER_WEDGE', name: '帳簿を断つ楔', description: '重い一撃の楔。大技の発動を大きく遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_CORRIDOR_ORDER', name: '回廊の号令', description: '重い号令。出撃中の死霊全員の手番を大きく早め、SPを回復する。' },
  { abilityId: 'NRA_RATION_WEDGE', name: '配給を断つ楔', description: 'SP効率のよい楔。大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_STOREHOUSE_ORDER', name: '貯蔵庫の号令', description: 'SP効率のよい号令。出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_ROSTER_WEDGE', name: '名簿を刻む楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_GRAVEYARD_ORDER', name: '墓原の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_SILENCE_WEDGE', name: '静寂を裂く楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_CITY_ORDER', name: '都市の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_ROT_WEDGE', name: '腐敗を断つ楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_FOREST_ORDER', name: '森の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_OBLIVION_WEDGE', name: '忘却を刻む楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_RIDGE_ORDER', name: '山稜の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_WAILING_WEDGE', name: '慟哭を断つ楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_BASIN_ORDER', name: '盆地の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_ASH_CLEAR_WEDGE', name: '灰を払う楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_PILGRIM_ORDER', name: '巡礼の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_SHARED_FIRE_WEDGE', name: '火を分ける楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_HAMLET_ORDER', name: '集落の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_CURRENT_CUT_WEDGE', name: '流れを断つ楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_FERRY_ORDER', name: '渡し場の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_ENGRAVE_WEDGE', name: '名を刻む楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_GRAVEKEEPER_ORDER', name: '墓守の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_FINISH_WEDGE', name: '仕上げの楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_ARTISAN_ORDER', name: '職人の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_CONTRACT_WEDGE', name: '契約破りの楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_EMPLOYER_ORDER', name: '雇い主の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_GRADE_WEDGE', name: '格を崩す楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_SUCCESSOR_ORDER', name: '継承者の号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_DEBT_WEDGE', name: '貸しを断つ楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_ALL_JOBS_ORDER', name: 'すべての職を呼ぶ号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_ECHO_WEDGE', name: '反響の楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_HAUL_ORDER', name: '引き上げの号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_NAME_WEDGE', name: '名を断つ楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_NAME_ORDER', name: '名を呼ぶ号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
  { abilityId: 'NRA_GRAVE_WEDGE', name: '墓標倒しの楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_BURIAL_GUARD', name: '埋葬の護り', description: '物理防御をもとに味方一体を護る。' },
  { abilityId: 'NRA_VERDICT_WEDGE', name: '判決を覆す楔', description: '大技の発動を遅らせ、予兆ゲージを削る。' },
  { abilityId: 'NRA_ALL_NAMES_ORDER', name: 'すべての名を呼ぶ号令', description: '出撃中の死霊全員の手番を早め、SPを回復する。' },
];
const names = new Map([...presentation.entries, ...presentation.heroSkillsLv10To13, ...presentation.heroSkillsLv17To20, ...presentation.funeralSkills, ...depthTwoSkills].map(entry => [entry.abilityId, entry.name]));
const sourceLabels = { HERO: '勇者', NECROMANCY: '死霊術', WEAPON: '武器', RESONANCE: '共鳴', DEMON_FORM: '魔神化', UNDEAD: '死霊' };

export function projectDisplayBattle(save: NecromanceSave) {
  const battle = save.combat!;
  const hero = battle.participants.find(actor => actor.role === 'PROTAGONIST')!;
  const enemy = battle.participants.find(actor => actor.role === 'ENEMY')!;
  const heroResource = save.inventory.resourcesByOwner[hero.id];
  const ready = battle.phase === 'WAITING_INPUT' && battle.activeId === hero.id && heroResource.hp > 0;
  const canAdvance = battle.phase === 'AUTO_PENDING';
  const actorName = (actor: Participant) => {
    if (actor.role === 'PROTAGONIST') return save.identity.name;
    if (actor.role === 'ENEMY') return NecromanceExecutionRules.resolveEnemyTarget(battle.definition.enemyTarget ?? battle.definition.speciesId, save.rules.rulesetVersion).label;
    return save.actors.undeadById[actor.id]?.name ?? '護衛対象';
  };
  const actorView = (actor: Participant) => ({ id: actor.id, role: actor.role, name: actorName(actor), nextAt: actor.nextAt, active: actor.id === battle.activeId,
    ...save.inventory.resourcesByOwner[actor.id], maxHp: actor.stats.maxHp, maxSp: actor.stats.maxSp });
  const training = save.progression.training!;
  const basicIds = hasNecromanceBattleRedesignStage1(save.rules.rulesetVersion)
    ? ['NRA_HERO_ATTACK']
    : ['NRA_HERO_ATTACK', 'NRA_HERO_DEFEND'];
  const skillIds = [...new Set([...basicIds, ...equippedHeroAbilities(training.loadout)])];
  const skills = skillIds.map(id => {
    const ability = NecromanceRules.ability(id);
    const targetId = ability.target === 'ENEMY' ? enemy.id : hero.id;
    const reason = heroResource.hp <= 0 ? 'DOWNED' : battle.phase === 'SETTLED' ? 'SETTLED' : !ready ? 'WAITING' : abilityUnavailable(save, hero.id, id, targetId);
    return { id, name: names.get(id) ?? id, source: sourceLabels[ability.source], cost: ability.spCost, targetId, reason };
  });
  const active = battle.participants.find(actor => actor.id === battle.activeId);
  let decision = 'あなたの手番';
  let guide = '敵の構えを確かめ、行動を選びます。';
  if (heroResource.hp <= 0) {
    decision = '主人公が戦闘不能';
    guide = '安全点に退避しました。回復してから再出撃できます。';
  } else if (battle.phase === 'SETTLED') {
    decision = battle.outcome === 'VICTORY' ? '戦闘に勝利' : '戦闘を終了';
    guide = '画面の基準へ戻って、別の状態を確認できます。';
  } else if (canAdvance) {
    decision = active?.role === 'UNDEAD' ? '死霊の行動待ち' : '敵の行動待ち';
    guide = '次の手番を進めます。';
  }
  const intent = battle.phase === 'SETTLED' ? null : battle.control?.enemyIntent;
  const enemyGuard = battle.phase === 'SETTLED' ? null : battle.control?.enemyGuard?.active ?? null;
  const bossFrenzy = battle.phase === 'SETTLED' ? null : (battle.control?.bossFrenzy?.stage ? battle.control.bossFrenzy : null);
  const target = intent && battle.participants.find(actor => actor.id === intent.targetId);
  return {
    digest: sha256(canonicalJson(save)), revision: save.revision, encounterId: battle.encounterId,
    phase: battle.phase, count: battle.count, actionCount: battle.actionCount, outcome: battle.outcome,
    location: getNecromanceOpeningProgress(save).location, depth: battle.depth,
    hero: actorView(hero), enemy: actorView(enemy), undead: battle.participants.filter(actor => actor.role === 'UNDEAD').map(actorView),
    owned: save.ownership.ownedIds.length, ready, canAdvance, decision, guide, skills,
    canRecover: heroResource.hp === 0 && battle.phase === 'SETTLED' && save.expedition.location === 'SAFE',
    order: battle.phase === 'SETTLED' ? [] : battle.participants.filter(actor => save.inventory.resourcesByOwner[actor.id].hp > 0 && actor.role !== 'RESCUE')
      .sort((a, b) => a.nextAt - b.nextAt || a.tieKey - b.tieKey).map(actorView),
    intent: intent && target ? { kind: intent.kind, target: actorName(target), at: intent.resolveAt } : null,
    enemyGuard: enemyGuard ? {
      reductionBps: enemyGuard.reductionBps,
      expiresAtCount: enemyGuard.expiresAtCount,
      remainingCounts: Math.max(0, enemyGuard.expiresAtCount - battle.count),
    } : null,
    bossFrenzy: bossFrenzy ? { ...bossFrenzy } : null,
  };
}

export type DisplayBattle = ReturnType<typeof projectDisplayBattle>;
const reasons: Record<string, string> = { INSUFFICIENT_OWN_SP: 'SP不足', WAITING: '待機中', DOWNED: '戦闘不能', SETTLED: '戦闘終了', TARGET_UNAVAILABLE: '対象なし', INVALID_TARGET: '対象外', NOT_LEARNED: '未習得', NOT_EQUIPPED: '未装着', WRONG_CORE: '中核が異なる', FORM_REQUIRED: '魔神化が必要' };

export function displayOperation(view: DisplayBattle, command: string): Operation | null {
  if (command === 'advance') return view.canAdvance ? { kind: 'ADVANCE' } : null;
  if (command === 'recover') return view.canRecover ? { kind: 'RECOVER' } : null;
  const skill = view.skills.find(item => item.id === command);
  return skill && !skill.reason ? { kind: 'ACT', abilityId: skill.id, targetId: skill.targetId } : null;
}

function combatant(actor: DisplayBattle['hero']) {
  const hero = actor.role === 'PROTAGONIST';
  const label = hero ? '主人公' : actor.role === 'UNDEAD' ? '死霊' : '敵';
  return `<article class="nb-actor" data-role="${actor.role}" data-actor-id="${escape(actor.id)}" data-down="${actor.hp === 0}">
    <div class="nb-actor-title">${uiIcon(hero ? 'sword' : actor.role === 'UNDEAD' ? 'dark' : 'claw')}<span>${label}</span>${actor.hp === 0 ? '<span class="nb-down">戦闘不能</span>' : ''}</div>
    <strong class="nb-actor-name">${escape(actor.name)}</strong>
    <div class="nb-vital"><span>HP</span><b data-hp>${actor.hp} / ${actor.maxHp}</b></div>
    <progress class="nb-health" max="${actor.maxHp}" value="${actor.hp}" aria-label="${label}のHP"></progress>
    ${actor.role === 'ENEMY' ? '' : `<div class="nb-vital"><span>SP</span><b data-sp>${actor.sp} / ${actor.maxSp}</b></div>`}
  </article>`;
}

export function renderDisplayBattle(view: DisplayBattle, resumed: boolean) {
  const intent = view.intent ? `${view.intent.kind === 'HEAVY' ? '強撃' : '呪詛'}の構え。対象 ${view.intent.target}。発動 ${view.intent.at} CTB。` : '公開された構えはありません。';
  const guardNotice = view.enemyGuard
    ? `<p class="nb-intent" data-enemy-guard="true" data-enemy-guard-remaining="${view.enemyGuard.remainingCounts}">敵が防護中（被ダメージ ${Math.round(view.enemyGuard.reductionBps / 100)}% 軽減・あと ${view.enemyGuard.remainingCounts} CTB / ${view.enemyGuard.expiresAtCount} CTBまで）。</p>`
    : '';
  const frenzyNotice = view.bossFrenzy
    ? `<p class="nb-intent" data-boss-frenzy="true" data-boss-frenzy-stage="${view.bossFrenzy.stage}">狂暴化（段階${view.bossFrenzy.stage}/${view.bossFrenzy.maxStage}・直撃+${Math.round(view.bossFrenzy.directAttackPowerBonusBps / 100)}%・溜め短縮-${view.bossFrenzy.windupReductionCounts}）。</p>`
    : '';
  const order = view.order.map(actor => `<li data-active="${actor.active}" data-next-at="${actor.nextAt}"><span>${actor.active ? '次' : actor.nextAt}</span><b>${escape(actor.role === 'ENEMY' ? '敵' : actor.role === 'UNDEAD' ? '死霊' : '主人公')}</b></li>`).join('');
  const commands = view.skills.map(skill => {
    const reason = skill.reason ? reasons[skill.reason] ?? '使用不可' : '';
    const repeatsDecision = ['WAITING', 'DOWNED', 'SETTLED'].includes(skill.reason ?? '');
    return `<button type="button" data-command="${escape(skill.id)}" ${reason ? `disabled aria-description="${escape(reason)}"` : ''}>
      <strong>${escape(skill.name)}</strong><small>${escape(skill.source)} / ${skill.cost} SP${reason && !repeatsDecision ? ` / ${escape(reason)}` : ''}</small>
    </button>`;
  }).join('');
  return `<main class="nb-stage" data-phase="${view.phase}" data-digest="${view.digest}" data-revision="${view.revision}">
    <header class="nb-location"><div><p>${view.location.depth === null ? '縁辺拠点' : `深度 ${view.location.depth}`}</p><h1>${escape(view.location.label)}</h1></div><span data-count>${view.count} CTB</span></header>
    <section class="nb-decision" aria-labelledby="nb-decision-title"><div><h2 id="nb-decision-title">${view.decision}</h2><p>${view.guide}</p>${resumed ? '<p class="nb-resume">保存した行動順で再開。</p>' : ''}</div>
    ${view.canAdvance ? '<button type="button" data-command="advance" class="nb-primary">次の行動へ</button>' : ''}${view.canRecover ? '<button type="button" data-command="recover" class="nb-primary">回復する</button>' : ''}</section>
    <section class="nb-order" aria-label="行動順"><span>行動順</span>${order ? `<ol>${order}</ol>` : '<p>戦闘終了</p>'}</section>
    <div class="nb-actors">${combatant(view.hero)}${combatant(view.enemy)}${view.undead.map(combatant).join('')}</div>
    <p class="nb-intent" data-intent>${escape(intent)}</p>
    ${guardNotice}${frenzyNotice}
    <section class="nb-commands" aria-label="主人公の行動">${commands}</section>
  </main>`;
}
