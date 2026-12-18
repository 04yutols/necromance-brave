import { NecromanceWorldRules } from '@necromance/cardinal-engine';
import { canClaimOpeningSalvage, projectNecromanceWorld } from '@necromance/core-runtime';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { atDepartureHub, explorationPreview } from './OpeningChoices.js';

export const worldWaitTicks = NecromanceWorldRules.snapshot().movementTicks;
export type WorldPanelView = 'summary' | 'report' | 'shop';

const reportOutcomes: Record<string, string> = {
  VICTORY: '回収場の護衛戦に勝利して帰還',
  RETREAT: '回収場から撤退して帰還',
  PASSAGE_BLOCKED: '脇道が塞がっていたため帰還',
  PROVISIONS_UNAVAILABLE: '準備の予算が足りず出発を見送り',
};
const pauses: Record<string, string> = { MANUAL: '手動で中断中', READING: '会話を表示中', INPUT_WAIT: '主人公の手番を待っています' };

export function worldEntry(save: NecromanceSave, source: 'hub' | 'field' | 'map' | 'prep') {
  if (!save.world) return '';
  const newReport = (source === 'hub' || source === 'prep') && projectNecromanceWorld(save).reportAvailable;
  return `<button type="button" class="nc-world-entry" data-open-world="${source}" aria-haspopup="dialog">
    ${save.world.contact ? '補給隊・世界時間' : source === 'field' ? '補給隊' : '補給隊・世界時間'}${newReport ? '<small data-supply-notice>補給隊の報告が届きました。</small>' : ''}</button>`;
}

interface WorldAction {
  id: string;
  label: string;
  operation: Operation;
  confirmation?: { heading: string; conditions: string; label: string };
}

function reportActionsAt(save: NecromanceSave, view: ReturnType<typeof projectNecromanceWorld>) {
  const actions: WorldAction[] = [];
  const contact = view.contact;
  if (save.ownership.opportunities.some(item => item.choice === null)) return actions;
  if (view.reportAvailable) actions.push({ id: 'report', label: '届いた報告を読む', operation: { kind: 'WORLD_OBSERVE_SUPPLY' } });
  if (contact?.canTalk) actions.push({ id: 'talk', label: '回収場の様子を聞く', operation: { kind: 'WORLD_CONTACT_SUPPLY' } });
  if (canClaimOpeningSalvage(save)) {
    actions.push({
      id: 'salvage',
      label: '共有の回収場へ向かう',
      operation: { kind: 'WORLD_CLAIM_SALVAGE' },
      confirmation: {
        heading: '共有の回収場',
        conditions: '寄り道して物資を探します。補給隊が先に到着すると、物資を受け取れないことがあります。',
        label: '回収場へ向かう',
      },
    });
  }
  return actions;
}

function shopActionsAt(save: NecromanceSave, view: ReturnType<typeof projectNecromanceWorld>) {
  const actions: WorldAction[] = [];
  const contact = view.contact;
  if (save.ownership.opportunities.some(item => item.choice === null)) return actions;
  if (contact?.shop) {
    const { price, stock } = contact.shop;
    actions.push({
      id: 'buy',
      label: `携行薬を1個買う（${price} Col）`,
      operation: { kind: 'WORLD_BUY_MEDICINE' },
      confirmation: {
        heading: '携行薬を1個買う',
        conditions: `価格 ${price} Col / 在庫 ${stock}個。所持金 ${save.inventory.wallet.col} Col。`,
        label: '1個買う',
      },
    });
  }
  return actions;
}

function summaryActionsAt(save: NecromanceSave, view: ReturnType<typeof projectNecromanceWorld>) {
  const actions: WorldAction[] = [];
  const contact = view.contact;
  if (save.ownership.opportunities.some(item => item.choice === null)) return actions;
  if (contact && !atDepartureHub(save)) {
    const { hp } = save.inventory.resourcesByOwner[save.identity.protagonistId];
    actions.push({
      id: 'use',
      label: '携行薬を使う',
      operation: { kind: 'WORLD_USE_MEDICINE' },
      confirmation: {
        heading: '携行薬で手当て',
        conditions: `主人公のHP ${hp} → ${hp + contact.treatment}。携行薬 ${contact.medicine} → ${Math.max(0, contact.medicine - 1)}個。`,
        label: '1個使う',
      },
    });
  }
  if (save.expedition.location === 'SAFE') {
    actions.push({
      id: 'wait',
      label: '安全点で待つ',
      operation: { kind: 'WORLD_WAIT', ticks: worldWaitTicks },
      confirmation: {
        heading: '安全点で待つ',
        conditions: '待っている間、補給隊の仕事も進みます。',
        label: '待つ',
      },
    });
  }
  return actions;
}

export function worldPanelTitle(viewMode: WorldPanelView): string {
  if (viewMode === 'report') return '補給隊の報告';
  if (viewMode === 'shop') return '薬売り場';
  return '補給隊・世界時間';
}

export function worldPanel(save: NecromanceSave, selected?: string, notice = '', viewMode: WorldPanelView = 'summary') {
  const view = projectNecromanceWorld(save);
  const rawActions = viewMode === 'report'
    ? reportActionsAt(save, view)
    : viewMode === 'shop'
      ? shopActionsAt(save, view)
      : summaryActionsAt(save, view);
  const options = rawActions.map(action => ({ ...action, ...explorationPreview(save, action.operation) }));
  const operation = options.find(action => action.id === selected);
  const confirmed = new Map<string, Operation>();
  const command = (action: typeof options[number], label: string) => {
    if (!action.reason) confirmed.set(action.id, action.operation);
    return `<button class="nc-world-confirm" type="button" data-world-commit="${action.id}"${action.reason ? ' disabled' : ''}>${esc(label)}</button>`;
  };
  if (operation?.confirmation) {
    const { heading, conditions, label } = operation.confirmation;
    return {
      confirmed,
      html: `<section class="nc-world-panel" data-world-confirmation data-world-mode="${viewMode}">
        <h3>${esc(heading)}</h3>
        <p>${esc(conditions)}</p>
        ${operation.ticks !== null ? `<p>世界時間 ${view.tick} → ${view.tick + operation.ticks} tick</p>` : ''}
        ${operation.reason ? `<p>${esc(operation.reason)}</p>` : ''}
        <div class="nc-world-confirm-actions"><button type="button" data-world-back="${operation.id}">戻る</button>${command(operation, label)}</div>
      </section>`,
    };
  }

  const contact = view.contact;
  const atHub = atDepartureHub(save);
  const report = contact?.report ?? view.report;
  const fieldReport = contact?.fieldReport;
  const salvage = view.optional;
  const actionButtons = options.map(action => action.confirmation
    ? `<div><button type="button" data-world-choice="${action.id}"${action.reason ? ' disabled' : ''}>${esc(action.label)}</button>
        ${action.reason ? `<small>${esc(action.reason)}</small>` : ''}</div>`
    : `<div>${command(action, action.label)}${action.reason ? `<small>${esc(action.reason)}</small>` : ''}</div>`).join('');

  if (viewMode === 'shop') {
    return {
      confirmed,
      html: `<section class="nc-world-panel" data-world-shop data-world-mode="shop">
        ${notice ? `<p class="nc-world-result" role="status">${esc(notice)}</p>` : ''}
        <div class="nc-world-facts">
          <p><strong>所持金</strong> ${save.inventory.wallet.col.toLocaleString('ja-JP')} Col</p>
          ${contact ? `<p><strong>携行薬</strong> ${contact.medicine}個</p>` : ''}
        </div>
        ${contact?.shop
          ? `<p><strong>拠点の薬売り場</strong> 在庫 ${contact.shop.stock}個 / 1個 ${contact.shop.price} Col</p>
             <p>携行薬は探索中、戦闘の合間に主人公のHPを手当てする道具です。</p>`
          : '<p>現在利用できる薬売り場はありません。補給隊の報告を確認すると拠点で取引できます。</p>'}
        <div class="nc-world-actions">${actionButtons}</div>
      </section>`,
    };
  }

  if (viewMode === 'report') {
    return {
      confirmed,
      html: `<section class="nc-world-panel" data-world-report data-world-mode="report">
        ${notice ? `<p class="nc-world-result" role="status">${esc(notice)}</p>` : ''}
        ${view.reportAvailable ? '<p class="nc-world-result" data-world-headline>補給隊から新しい報告が届いています。</p>' : ''}
        ${report
          ? `<p data-world-headline><strong>拠点で確認した報告</strong><br>${esc(reportOutcomes[String(report.outcome)] ?? '補給隊の報告')}</p>`
          : view.reportAvailable ? '' : '<p data-world-headline>まだ確認済みの報告はありません。補給隊の仕事が進むと報告が届きます。</p>'}
        ${!atHub && fieldReport ? `<p><strong>現地で聞いた話</strong><br>${fieldReport.recovered ? '回収は補給隊が済ませました。' :
          fieldReport.passage === 'BLOCKED' ? '脇道は塞がっているそうです。' : '回収場までの脇道が見つかったそうです。'}</p>` : ''}
        <details class="nc-world-help"><summary>時間の詳細</summary>
          <p>世界時間 ${view.tick} tick${report ? ` / 報告の確認 ${report.observedAtTick} tick` : ''}${!atHub && fieldReport ? ` / 現地の確認 ${fieldReport.observedAtTick} tick` : ''}</p>
        </details>
        ${salvage ? `<p data-salvage-result><strong>共有の回収場</strong><br>${salvage.status === 'WON' ? `物資 ${salvage.quantity}個を確保しました。` :
          salvage.status === 'EXPIRED' ? '回収期限が過ぎました。' : '物資は先に回収されていました。'}</p>` : ''}
        <div class="nc-world-actions">${actionButtons}</div>
        <details class="nc-world-help"><summary>補給隊について</summary>
          <p>護衛と荷役が脇道を調べ、持ち帰った物資を拠点の在庫に加えます。${contact ? '遠征中に行き会ったときは、その場で話を聞けます。' : ''}</p>
        </details>
      </section>`,
    };
  }

  return {
    confirmed,
    html: `<section class="nc-world-panel" data-world-summary data-world-mode="summary">
      ${notice ? `<p class="nc-world-result" role="status">${esc(notice)}</p>` : ''}
      <p data-world-headline>${esc(view.reportAvailable ? '補給隊の報告が届いています。'
        : report ? '補給隊は帰還し、報告を確認済みです。'
        : contact ? '補給隊が回収の仕事を進めています。'
        : '補給隊との取引はまだ開いていません。')}</p>
      <div class="nc-world-facts">
        ${contact ? `<p><strong>携行薬</strong> ${contact.medicine}個</p>` : ''}
        ${view.b0Stock === null ? '' : `<p><strong>拠点の回収物在庫</strong> ${view.b0Stock}</p>`}
        ${contact?.shop ? `<p><strong>薬売り場</strong> 在庫 ${contact.shop.stock}個</p>` : ''}
      </div>
      <p>${esc(view.pauseReasons.map(reason => pauses[reason]).join('・') || '移動や待機を確定すると、補給隊の仕事も進みます。')}</p>
      <details class="nc-world-help"><summary>時間の詳細</summary><p>世界時間 ${view.tick} tick</p></details>
      <div class="nc-world-actions">
        <div><button type="button" data-world-view="report">補給隊の報告を見る${view.reportAvailable ? '（新着あり）' : ''}</button></div>
        ${contact?.shop ? `<div><button type="button" data-world-view="shop">薬売り場を開く（在庫 ${contact.shop.stock}個）</button></div>` : ''}
        ${actionButtons}
      </div>
    </section>`,
  };
}
