import warriorNormal from './art/jobPilot/warrior-normal.webp';
import warriorForm from './art/jobPilot/warrior-form.webp';
import knightNormal from './art/jobPilot/breaker-knight-normal.webp';
import knightForm from './art/jobPilot/breaker-knight-form.webp';
import { NECROMANCE_LATEST_EXECUTION_VERSION, NecromanceRules } from '@necromance/cardinal-engine';
import {
  abilityUnavailable, actorStats18, applyNecromanceCommand, createNecromanceGame, formActionUnavailable,
  jobPilotBonuses, jobPilotIds, canChangePilotJob, JOB_PILOT_LABELS, JOB_PILOT_UNLOCK,
  type Operation,
} from '@necromance/core-runtime';

const root = document.querySelector<HTMLElement>('#job-pilot')!;
const labels = {
  NRA_HERO_ATTACK: '通常攻撃',
  NRA_BIND: '縛魂の楔',
  NRA_DEMON_STRIKE: '魔神斬り',
} as const;
type AbilityId = keyof typeof labels;
const portraits = {
  WARRIOR: { normal: warriorNormal, form: warriorForm },
  BREAKER_KNIGHT: { normal: knightNormal, form: knightForm },
} satisfies Record<typeof jobPilotIds[number], Record<'normal' | 'form', string>>;

// Keep all four small images ready before the first job or form transition.
const portraitCache = new Map(Object.values(portraits).flatMap(set => Object.values(set)).map(src => {
  const image = new Image(480, 480);
  image.src = src;
  return [src, image] as const;
}));

let save = createNecromanceGame({
  worldId: 'JOB_PILOT', seed: 20261220, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION, purpose: 'JOB_PILOT',
});
const hero = save.identity.protagonistId;
const results = new Map<string, { win: boolean; actions: number; breaks: number; resonance: number; hp: number }>();
let log = '';
let resonance = 0;

function dispatch(operation: Operation) {
  const n = save.revision + 1;
  const start = save.events.outbox.length;
  save = applyNecromanceCommand(save, {
    producerId: 'JOB_PILOT', expectedRevision: n - 1, actionSeq: n, commandId: 'JOB_PILOT_' + n, operation,
  }).save;
  let echo = 0;
  for (const event of save.events.outbox.slice(start)) {
    if (event.kind === 'ACTION_RESOLVED' && event.payload.actorId === hero) {
      const id = event.payload.abilityId as AbilityId;
      log = labels[id] + (Number(event.payload.damage) > 0 ? '：' + event.payload.damage + ' ダメージ' : '');
    }
    if (event.kind === 'JOB_PILOT_RESONANCE') {
      echo += Number(event.payload.bonus);
    }
  }
  if (echo > 0) { resonance += echo; log += ' ／ 破陣の共鳴 +' + echo; }
}

function settleAuto() {
  for (let i = 0; save.combat?.phase === 'AUTO_PENDING' && i < 32; i++) dispatch({ kind: 'ADVANCE' });
  if (save.combat?.phase === 'SETTLED') {
    const { outcome, control } = save.combat;
    results.set(save.progression.jobPilot!.current, {
      win: outcome === 'VICTORY', actions: control!.metrics.heroOpportunities,
      breaks: control!.metrics.interrupts, resonance, hp: save.inventory.resourcesByOwner[hero].hp,
    });
  }
}

function action(id: AbilityId, mode: 'NONE' | 'ACTIVATE' = 'NONE') {
  const enemy = save.combat!.participants.find(p => p.role === 'ENEMY')!;
  dispatch({ kind: 'ACT_FORM', abilityId: id, mode, targetId: enemy.id, strikeBinding: 'KEEP', directive: null, policyChanges: {} });
  settleAuto();
}

function render() {
  const job = save.progression.jobPilot!;
  const b = save.combat, active = b !== null && b.phase !== 'SETTLED';
  const stats = actorStats18(save, hero);
  const heroHp = save.inventory.resourcesByOwner[hero].hp;
  const bonus = jobPilotBonuses(job);
  const form = b?.control?.form?.state;
  const portrait = active && form?.kind === 'ACTIVE' ? 'form' : 'normal';
  const art = portraits[job.current][portrait];
  const enemy = b?.participants.find(p => p.role === 'ENEMY');
  const intent = b?.control?.enemyIntent;
  const attackButtons = active && enemy ? (Object.keys(labels) as AbilityId[]).map(id => {
    const demon = id === 'NRA_DEMON_STRIKE';
    const activating = demon && form?.kind === 'READY';
    const mode = activating ? 'ACTIVATE' : 'NONE';
    if (demon && form?.kind !== 'READY' && form?.kind !== 'ACTIVE') return '';
    const disabled = b.phase !== 'WAITING_INPUT' || Boolean(abilityUnavailable(save, hero, id, enemy.id, true, activating)
      || formActionUnavailable(save, mode, id));
    const cost = NecromanceRules.ability(id).spCost + (activating ? NecromanceRules.snapshot().tuning.form.activationSp : 0);
    return `<button type="button" data-ability="${id}" data-mode="${mode}" ${disabled ? 'disabled' : ''}>${activating ? '魔神化＋' : ''}${labels[id]}${cost ? `（SP ${cost}）` : ''}</button>`;
  }).join('') : '';
  const formText = form?.kind === 'READY' ? '魔神化できる'
    : form?.kind === 'ACTIVE' ? `魔神化中：残り${form.remainingOpportunities}手`
    : form?.kind === 'RECOVERING' ? `再準備まで通常行動${form.remainingNormalActions}手`
    : '通常攻撃と、敵の予兆に効かせた楔で魔神化を準備';
  root.innerHTML = `
    <header><small>NECROMANCE BRAVE / 開発試作</small><h1>転職の試練</h1>
    <p class="note">通常セーブは使いません。同じ守護者・装備・乱数で、戦士と破陣騎士を比べます。</p></header>
    <section aria-label="職業"><h2>${JOB_PILOT_LABELS[job.current]} <small>主人公 Lv.${save.progression.hero.level}</small></h2>
      <p>最大HP ${stats.maxHp} ・ 物攻 ${stats.patk} ・ 物防 ${stats.pdef}</p>
      <p>戦士の熟練 ${job.victories.WARRIOR}/${JOB_PILOT_UNLOCK} ・ 破陣騎士の熟練 ${job.victories.BREAKER_KNIGHT}/2</p>
      <p>全職に継承：物攻 +${bonus.inheritedPatk} ／ 最大HP +${bonus.inheritedMaxHp}</p>
      <small>戦士で1勝すると物攻+8、3勝で最大HP+90と破陣騎士解放。転職だけでは回復しません。</small>
      <div class="actions">${jobPilotIds.map(id => `<button type="button" data-job="${id}" ${active || !canChangePilotJob(job, id) || job.current === id ? 'disabled' : ''}>${JOB_PILOT_LABELS[id]}に転職</button>`).join('')}</div>
    </section>
    <section aria-label="戦闘"><h2>守護者の再戦</h2>
      <div class="duel-overview">
        <figure class="job-portrait" data-portrait-job="${job.current}" data-portrait-kind="${portrait}">
          <img data-portrait-image width="480" height="480" alt="${JOB_PILOT_LABELS[job.current]}・${portrait === 'form' ? '魔神化' : '通常'}">
        </figure>
        <div class="duel-stats">
      ${enemy ? `<p>敵 HP ${save.inventory.resourcesByOwner[enemy.id].hp} / ${enemy.stats.maxHp}</p><progress aria-label="敵HP" value="${save.inventory.resourcesByOwner[enemy.id].hp}" max="${enemy.stats.maxHp}"></progress>` : ''}
      <p>主人公 HP ${heroHp} / ${stats.maxHp} ・ SP ${save.inventory.resourcesByOwner[hero].sp}</p>
      ${active ? `<p>${intent?.broken ? '予兆を中断した' : intent?.breakThreshold ? `予兆あり ・ ブレイク ${intent.breakGauge ?? 0} / ${intent.breakThreshold}` : '予兆なし'}</p><p>${formText}</p>` : ''}
        </div>
      </div>
      ${job.current === 'BREAKER_KNIGHT' ? '<p class="note">破陣の共鳴：魔神化と同時に魔神斬りを当てると、予兆ゲージを上限の20%分追加で削ります。</p>' : ''}
      <p class="status" role="status">${b?.outcome === 'VICTORY' ? '勝利' : b?.outcome === 'DEFEAT' ? '敗北' : log}</p>
      <div class="actions">${active ? attackButtons : '<button type="button" data-duel>全快で試練開始</button>'}</div>
    </section>
    <section aria-label="比較結果"><h2>直近の比較</h2><ul>${jobPilotIds.map(id => {
      const r = results.get(id);
      return `<li>${JOB_PILOT_LABELS[id]}：${r ? `${r.win ? '勝利' : '敗北'} ／ ${r.actions}手 ／ 中断 ${r.breaks}回 ／ 残りHP ${r.hp} ／ 共鳴加算 ${r.resonance}` : '未計測'}</li>`;
    }).join('')}</ul><small>結果と育成はこのページを閉じるまで。スマホ向けの本編画面や物語にはまだ接続していません。</small></section>`;
  // Reuse the preloaded node when rendering the same portrait through successive turns.
  const placeholder = root.querySelector<HTMLImageElement>('[data-portrait-image]')!;
  const image = portraitCache.get(art)!;
  image.alt = placeholder.alt;
  placeholder.replaceWith(image);
}
root.addEventListener('click', e => {
  const button = (e.target as Element).closest('button');
  if (!button || button.disabled) return;
  try {
    if (button.hasAttribute('data-duel')) {
      resonance = 0; log = '';
      dispatch({ kind: 'JOB_PILOT_DUEL' }); settleAuto();
    } else if (button.dataset.job) {
      dispatch({ kind: 'JOB_PILOT_CHANGE', jobId: button.dataset.job as typeof jobPilotIds[number] });
    } else if (button.dataset.ability) {
      action(button.dataset.ability as AbilityId, button.dataset.mode === 'ACTIVATE' ? 'ACTIVATE' : 'NONE');
    }
  } catch (error) {
    (root.querySelector('[role="status"]') as HTMLElement).textContent = '操作できませんでした：' + (error as Error).message;
    return;
  }
  const clicked = Object.entries(button.dataset)[0];
  render();
  // Preserve keyboard focus across deterministic re-renders where the action still exists.
  if (clicked) {
    const [key, value] = clicked;
    Array.from(root.querySelectorAll('button')).find(b => !b.disabled && b.dataset[key] === value)?.focus({ preventScroll: true });
  }
});
render();
