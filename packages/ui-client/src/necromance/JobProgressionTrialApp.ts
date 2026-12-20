import warrior from './art/jobPilot/warrior-normal.webp';
import warriorForm from './art/jobPilot/warrior-form.webp';
import knight from './art/jobPilot/breaker-knight-normal.webp';
import knightForm from './art/jobPilot/breaker-knight-form.webp';
import { NECROMANCE_LATEST_EXECUTION_VERSION } from '@necromance/cardinal-engine';
import {
  abilityUnavailable, actorStats18, applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave,
  formActionUnavailable, jobTrialEncounters, type JobTrialEncounterId, type NecromanceJobId, type Operation,
} from '@necromance/core-runtime';
import { jobProgressionView } from './JobProgressionView.js';

const root = document.querySelector<HTMLElement>('#job-pilot')!;
const key = 'necromance-job-progression-trial-v1';
const start = () => createNecromanceGame({
  worldId: 'JOB_PROGRESSION_TRIAL', seed: 20261220,
  rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION, purpose: 'JOB_PROGRESSION_TRIAL',
});
let save = start();
let notice = '';
try {
  const raw = localStorage.getItem(key);
  if (raw) {
    const restored = decodeNecromanceSave(raw);
    if (restored.receipts.initial.purpose === 'JOB_PROGRESSION_TRIAL' && restored.worldId === save.worldId) {
      save = restored;
      notice = '試遊のセーブを読み込みました。';
    }
  }
} catch {
  notice = '試遊のセーブを読み込めませんでした。';
}
const hero = save.identity.protagonistId;
const battleNames = { GATE: '解放の試練', A: '哨戒戦', B: '待ち伏せ戦', C: 'エリアボス' };
const abilities = { NRA_HERO_ATTACK: '通常攻撃', NRA_BIND: '縛魂の楔', NRA_HERO_GUARD: '護り', NRA_DEMON_STRIKE: '魔神斬り' } as const;
type Ability = keyof typeof abilities;
function dispatch(operation: Operation) {
  const n = save.revision + 1, start = save.events.outbox.length;
  save = applyNecromanceCommand(save, {
    producerId: 'JOB_TRIAL', expectedRevision: n - 1, actionSeq: n, commandId: 'JOB_TRIAL_' + n, operation,
  }).save;
  for (const e of save.events.outbox.slice(start)) {
    if (e.kind === 'JOB_TIER_UNLOCKED') notice = '拠点に戻り、2次職が解放されました。';
    if (e.kind === 'JOB_MASTERY_EARNED') notice = `熟練 +${Number(e.payload.points)} pt（★${Number(e.payload.stars)}）`;
    if (e.kind === 'JOB_CHANGED') notice = '転職しました。';
  }
}
function persist() {
  try { localStorage.setItem(key, JSON.stringify(save)); }
  catch { notice += ' この環境では試遊を保存できませんでした。'; }
}
function settleAuto() {
  for (let i = 0; i < 32 && save.combat?.phase === 'AUTO_PENDING'; i++) dispatch({ kind: 'ADVANCE' });
}
function render() {
  const jobs = save.progression.jobs!, battle = save.combat;
  const active = battle && battle.phase !== 'SETTLED';
  const enemy = battle?.participants.find(p => p.role === 'ENEMY');
  const form = active && battle.control?.form?.state;
  const inForm = !!form && form.kind === 'ACTIVE';
  const portrait = jobs.current === 'WARRIOR' ? (inForm ? warriorForm : warrior)
    : jobs.current === 'BREAKER_KNIGHT' ? (inForm ? knightForm : knight) : undefined;
  const stats = actorStats18(save, hero);
  const heroRes = save.inventory.resourcesByOwner[hero];
  const available = jobs.gate === 1 ? ['GATE'] as const : ['A', 'B', 'C'] as const;
  const actions = active && enemy ? (Object.keys(abilities) as Ability[]).map(id => {
    const isDemon = id === 'NRA_DEMON_STRIKE';
    if (isDemon && (!form || !['READY', 'ACTIVE'].includes(form.kind))) return '';
    const mode = isDemon && form && form.kind === 'READY' ? 'ACTIVATE' : 'NONE';
    const disabled = battle.phase !== 'WAITING_INPUT' || Boolean(abilityUnavailable(save, hero, id, id === 'NRA_HERO_GUARD' ? hero : enemy.id, true, mode === 'ACTIVATE')
      || formActionUnavailable(save, mode, id));
    return `<button type="button" data-ability="${id}" data-mode="${mode}" ${disabled ? 'disabled' : ''}>${mode === 'ACTIVATE' ? '魔神化＋' : ''}${abilities[id]}</button>`;
  }).join('') : '';
  const intent = active && battle.control?.enemyIntent;
  root.innerHTML = `<header><small>NECROMANCE BRAVE / 開発試遊</small><h1>2次職と熟練</h1>
      <p class="note">本編とは別セーブ。深度3の代わりに試遊用の戦闘で確認します。</p></header>
    ${jobs.gate === 1 ? '<section><h2>戦士 <small>1次職</small></h2><p>ボスを倒して拠点に戻ると、2次職への転職が開きます。</p></section>' : jobProgressionView(jobs, !battle)}
    <section aria-label="戦闘"><h2>${battle?.jobTrialEncounter ? battleNames[battle.jobTrialEncounter] : '拠点'}</h2>
      <div class="duel-overview">
        ${portrait ? `<figure class="job-portrait" data-portrait-kind="${inForm ? 'form' : 'normal'}"><img width="480" height="480" src="${portrait}" alt="${inForm ? '魔神化の立ち絵' : '通常の立ち絵'}"></figure>` : ''}
        <div class="duel-stats"><p>Lv.${save.progression.hero.level} ・ HP ${heroRes.hp} / ${stats.maxHp} ・ SP ${heroRes.sp}</p>
          <p>物攻 ${stats.patk} ／ 物防 ${stats.pdef} ／ 魔攻 ${stats.matk} ／ 魔防 ${stats.mdef}</p>
          ${enemy ? `<p>敵HP ${save.inventory.resourcesByOwner[enemy.id].hp} / ${enemy.stats.maxHp}</p>` : ''}
          ${intent ? `<p>${intent.broken ? '予兆を中断した' : `予兆あり ・ ブレイク ${intent.breakGauge ?? 0} / ${intent.breakThreshold ?? '—'}`}</p>` : ''}
        </div>
      </div>
      <p class="status" role="status" data-trial-status>${battle?.outcome === 'VICTORY' ? '勝利。' : battle?.outcome === 'DEFEAT' ? '敗北。' : ''}${notice}</p>
      <div class="actions">${active ? actions : battle ? '<button type="button" data-trial-return>拠点に帰る</button>'
        : available.map(id => `<button type="button" data-trial-fight="${id}">${battleNames[id]}へ</button>`).join('')}</div>
    </section>`;
}
root.addEventListener('click', e => {
  const button = (e.target as Element).closest('button');
  if (!button || button.disabled) return;
  try {
    notice = '';
    if (button.dataset.trialFight && Object.hasOwn(jobTrialEncounters, button.dataset.trialFight)) {
      dispatch({ kind: 'JOB_TRIAL_BATTLE', encounter: button.dataset.trialFight as JobTrialEncounterId });
    } else if (button.hasAttribute('data-trial-return')) {
      dispatch({ kind: 'JOB_TRIAL_RETURN' });
    } else if (button.dataset.jobChange) {
      dispatch({ kind: 'JOB_CHANGE', jobId: button.dataset.jobChange as NecromanceJobId });
    } else if (button.dataset.ability) {
      const targetId = button.dataset.ability === 'NRA_HERO_GUARD' ? hero : save.combat!.participants.find(p => p.role === 'ENEMY')!.id;
      dispatch({ kind: 'ACT_FORM', abilityId: button.dataset.ability as Ability, targetId,
        mode: button.dataset.mode === 'ACTIVATE' ? 'ACTIVATE' : 'NONE', strikeBinding: 'KEEP', directive: null, policyChanges: {} });
    }
    settleAuto();
    persist();
    render();
    const clicked = Object.keys(button.dataset)[0];
    Array.from(root.querySelectorAll('button')).find(b => b.dataset[clicked] === button.dataset[clicked] && !b.disabled)?.focus({ preventScroll: true });
  } catch {
    root.querySelector<HTMLElement>('[data-trial-status]')!.textContent = 'この操作はできませんでした。';
  }
});
if (save.combat?.phase === 'AUTO_PENDING') settleAuto();
render();
