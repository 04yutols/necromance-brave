import { NecromanceAuthoring, NecromanceRules } from '@necromance/cardinal-engine';
import type { NecromanceCore, NecromancePolicy } from '@necromance/cardinal-engine';
import { actorStats, getNecromanceOpeningProgress, projectNecromanceStory } from '@necromance/core-runtime';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { completedObjectives, explorationChoices, objective, unavailable } from './OpeningChoices.js';

export const tabs = { home: '拠点', roster: '死霊', prep: '準備', quests: '依頼', explore: '探索' };
export type Tab = keyof typeof tabs;
export type Selections = Record<string, string>;
type Button = (id: string, label: string, operation: Operation, reason?: string) => string;
type Option = readonly [string, string];

function choice(field: string, label: string, options: readonly Option[], selected: string) {
  return `<select data-select="${esc(field)}" aria-label="${esc(label)}">${options.map(([id, title]) =>
    `<option value="${esc(id)}" ${id === selected ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select>`;
}
function selected(options: readonly Option[], id: string | undefined) {
  return options.find(([key]) => key === id)?.[0] ?? options[0]?.[0] ?? '';
}
export const nav = (id: Tab, label: string, current = false) =>
  `<button type="button" data-tab="${id}" ${current ? 'aria-current="page"' : ''}>${esc(label)}</button>`;
const panel = (content: string) => '<section class="no-panel">' + content + '</section>';
const controls = (...content: string[]) => '<div class="no-controls">' + content.join('') + '</div>';
const detail = (label: string, value: string) => `<p><small>${esc(label)}</small> ${esc(value)}</p>`;
const goal = (save: NecromanceSave) => '<div class="no-objective">' + detail('現在の目的', objective(save)) + '</div>';
const coreNames = { DOMINION: '統御', BINDING: '束縛', WARD: '護り' };
const policyNames = { ASSAULT: '攻勢', GUARD: '防護', DISRUPT: '妨害' };
const abilities = new Map(NecromanceAuthoring.resources().abilities.entries.map(entry => [entry.abilityId, entry.name]));
const abilityName = (id: string) => abilities.get(id) ?? id;
const noFee = '費用なし。安全点で確定できます。';

const statLabels = ['HP', 'SP', '攻撃', '防御', '速度'];
function statValues(save: NecromanceSave, id: string) {
  const base = actorStats(save, id), current = save.inventory.resourcesByOwner[id];
  return [current.hp + '/' + base.maxHp, current.sp + '/' + base.maxSp, base.atk, base.def, base.agi];
}
function stats(save: NecromanceSave, id: string) {
  const values = statValues(save, id);
  return '<dl class="no-stats">' + statLabels.map((label, index) => `<div><dt>${label}</dt><dd>${values[index]}</dd></div>`).join('') + '</dl>';
}
function comparison(save: NecromanceSave, ids: [string, string]) {
  const rows = ids.map(id => `<tr><th scope="row">${esc(save.actors.undeadById[id].name)}</th>
    ${statValues(save, id).map(value => `<td>${value}</td>`).join('')}</tr>`).join('');
  return `<table class="no-comparison" aria-label="能力の比較"><thead><tr><th scope="col">個体</th>
    ${statLabels.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
}

function roster(save: NecromanceSave, values: Selections, button: Button) {
  const categories = [['all', '全ての個体'], ['deployed', '出撃中'], ['reserve', '待機中']] as const;
  const category = selected(categories, values.rosterCategory);
  const owned = save.ownership.ownedIds, deployed = save.ownership.deployedIds;
  const list = owned.filter(id => category === 'all' || (category === 'deployed') === deployed.includes(id));
  const options = list.map(id => [id, save.actors.undeadById[id].name] as const);
  const field = 'roster-' + category;
  const id = selected(options, values[field]);
  const top = controls(choice('rosterCategory', '一覧のカテゴリ', categories, category),
    id ? choice(field, '選ぶ個体', options, id) : '') +
    detail('所持', owned.length + ' / ' + 12 + '　出撃 ' + deployed.length + ' / ' + 3);
  if (!id) return top + panel('<p>この一覧に死霊はいません。探索で新しい個体を獲得できます。</p>');
  const actor = save.actors.undeadById[id], isDeployed = deployed.includes(id);
  const isDispersed = actor.dispersedExpeditionId !== null;
  const details = (otherId: string) => {
    const other = save.actors.undeadById[otherId];
    const species = NecromanceRules.species(other.origin.speciesId).skeletonDefinition.nameJa;
    return detail(policyNames[other.policy] + ' / Lv.' + other.growth.level, species);
  };
  const comparisons: Option[] = [['', '比較する個体を選ぶ'], ...owned.filter(other => other !== id).map(other =>
    [other, save.actors.undeadById[other].name] as const)];
  const compareField = 'compare-' + id, compareId = selected(comparisons, values[compareField]);
  const policyField = 'policy-' + id;
  const policy = (values[policyField] || actor.policy) as NecromancePolicy;
  const prepare: Operation = { kind: 'PREPARE', core: save.progression.core,
    deployedIds: isDeployed ? deployed.filter(other => other !== id) : [...deployed, id] };
  const formation = button('formation', isDeployed ? '出撃から外す' : '出撃に加える', prepare);
  const reconstruct = isDispersed ? button('reconstruct', '再構成する', { kind: 'RECONSTRUCT', individualId: id }) : '';
  const changePolicy = button('policy', '方針を確定', { kind: 'PREPARE_TACTICS', loadout: save.progression.training!.loadout, policies: { [id]: policy } },
    policy === actor.policy ? '方針を選ぶと確定できます。' : undefined);
  const status = isDispersed ? '離散中' : isDeployed ? '出撃中' : '待機中';
  const name = (otherId: string) => `<h2>${esc(save.actors.undeadById[otherId].name)}</h2>`;
  const individual = name(id) + details(id) + detail('状態', status);
  const content = compareId ? '<div class="no-compare-head"><div>' + individual + '</div><div>' +
    name(compareId) + details(compareId) + '</div></div>' + comparison(save, [id, compareId]) : individual + stats(save, id);
  return top + controls(choice(compareField, '比較対象', comparisons, compareId)) + panel(content) +
    (compareId ? '' : controls(choice(policyField, '個体の方針', Object.entries(policyNames), policy), changePolicy)) +
    '<div class="no-footer">' + detail('編成・方針・再構成', noFee) + controls(nav('prep', '準備へ戻る'), formation, reconstruct) + '</div>';
}

function preparation(save: NecromanceSave, values: Selections, button: Button) {
  const categories = [['formation', '編成'], ['training', '技と訓練'], ['recovery', '回復']] as const;
  const category = selected(categories, values.prepCategory), training = save.progression.training!;
  const top = controls(choice('prepCategory', '準備のカテゴリ', categories, category));
  if (category === 'recovery') {
    return top + panel('<h2>主人公と死霊の回復</h2>' + stats(save, save.identity.protagonistId) +
      '<p>主人公と離散していない死霊のHPとSPを回復します。</p>' + detail('条件', noFee)) +
      '<div class="no-footer">' + controls(nav('home', '拠点へ戻る'), button('recover', '回復する', { kind: 'RECOVER' })) + '</div>';
  }
  if (category === 'training') {
    const heroLesson = ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'];
    const learned = heroLesson.every(id => training.learned.includes(id));
    const isEquipped = heroLesson.every(id => training.loadout.hero.includes(id));
    const learning = button('train-hero', '勇者の技を学ぶ', { kind: 'TRAIN', lessonId: 'HERO' },
      learned ? '習得済みです。' : undefined);
    const equipping = button('equip-hero', '習得した技を装着', { kind: 'PREPARE_TACTICS', policies: {}, loadout: { ...training.loadout, hero: heroLesson } },
      isEquipped ? '装着済みです。' : !learned ? '先に勇者の技を習得してください。' : undefined);
    return top + panel('<h2>勇者の技</h2>' + detail('成長', '勇者 Lv.' + save.progression.hero.level + ' / 死霊術 Lv.' + save.progression.necromancy.level) +
      detail('習得対象', heroLesson.map(abilityName).join(' / ')) + detail('装着中', training.loadout.hero.map(abilityName).join(' / ') || '追加の勇者技なし') +
      detail('条件', noFee)) + '<div class="no-footer">' + controls(learning, equipping) + controls(nav('home', '拠点へ戻る')) + '</div>';
  }
  const current = save.progression.core, core = (values.core || current) as NecromanceCore;
  return top + panel('<h2>出撃する死霊</h2>' + detail('編成', save.ownership.deployedIds.length + ' / ' + 3) +
    `<p>${esc(save.ownership.deployedIds.map(id => save.actors.undeadById[id].name).join(' / ') || '主人公のみ')}</p>`) +
    panel('<h2>死霊術の中核</h2>' + detail('現在', coreNames[current]) + detail('条件', noFee) +
      controls(choice('core', '変更する中核', Object.entries(coreNames), core),
        button('core', '中核を確定', { kind: 'PREPARE', deployedIds: save.ownership.deployedIds, core }, core === current ? '変更する中核を選んでください。' : undefined))) +
    '<div class="no-footer">' + controls(nav('home', '拠点へ戻る'), nav('roster', '死霊を選ぶ')) + '</div>';
}

function quests(save: NecromanceSave, values: Selections, button: Button) {
  const categories = [['goal', '現在の目的'], ['completed', '達成した依頼'], ['story', '見聞きした物語']] as const;
  const story = projectNecromanceStory(save, 'HISTORY');
  const entry = story.entries.find(item => item.entryId === story.cursor?.entryId);
  const category = entry ? 'story' : selected(categories, values.questCategory);
  const top = controls(choice('questCategory', '依頼のカテゴリ', categories, category));
  if (category === 'goal') return top + goal(save) + controls(nav('explore', '探索を開く'));
  if (category === 'completed') {
    const results = completedObjectives(save);
    if (!results.length) return top + panel('<p>達成した依頼はまだありません。</p>');
    const options = results.map(r => [r.id, r.title] as const), id = selected(options, values.result);
    return top + controls(choice('result', '達成した依頼', options, id)) +
      panel(`<h2>${esc(results.find(r => r.id === id)!.title)}</h2>` + detail('状態', '達成済み。主人公の調査記録に保存されています。'));
  }
  if (entry && story.cursor) {
    const page = entry.pages[story.cursor.pageIndex];
    return panel(`<h2>${esc(entry.title)}</h2>` + detail('記録', (page.pageIndex + 1) + ' / ' + entry.pages.length) +
      (page.speaker ? detail('話し手', page.speaker) : '') + `<p>${esc(page.text)}</p>`) + '<div class="no-footer">' + controls(
      button('close-story', '一覧へ戻る', { kind: 'STORY_CLOSE' }),
      button('next-story', page.pageIndex + 1 < entry.pages.length ? '次のページ' : '読み終える', { kind: 'STORY_NEXT' })) + '</div>';
  }
  const options = story.entries.map(e => [e.entryId, e.title] as const).reverse();
  const id = selected(options, values.story), observed = story.entries.find(e => e.entryId === id);
  return top + (!observed ? panel('<p>見聞きした物語がここに記録されます。</p>') :
    controls(choice('story', '見聞きした物語', options, id)) +
    panel(`<h2>${esc(observed.title)}</h2>` + detail('記録', observed.read ? '確認済み' : '未確認のページあり') +
      `<p>${esc(observed.objective)}</p>`) + '<div class="no-footer">' + controls(
      button('open-story', '記録を読む', { kind: 'STORY_OPEN', entryId: id, pageIndex: null }),
      button('skip-story', '既読にする', { kind: 'STORY_SKIP', entryId: id }, observed.read ? '確認済みです。' : undefined)) + '</div>');
}

function exploration(save: NecromanceSave, values: Selections, button: Button) {
  const progress = getNecromanceOpeningProgress(save);
  const choices = explorationChoices(save);
  const options = choices.map(item => [item.id, item.title] as const), field = 'route-' + progress.location.id;
  const selection = choices.find(item => item.id === selected(options, values[field]));
  const back = progress.location.id === 'B0' ? nav('home', '拠点へ戻る') : button('return', '拠点へ帰還', { kind: 'RETURN' });
  return goal(save) + (selection ? controls(choice(field, progress.pendingAcquisitions.length ? '身体の扱い' : '探索の行き先と行動', options, selection.id)) +
    panel(`<h2>${esc(selection.title)}</h2><p>${esc(selection.description ?? '')}</p>`) :
    panel('<p>現在地で選べる探索行動はありません。</p>')) + '<div class="no-footer">' +
    controls(back, selection ? button('explore', selection.label, selection.operation) : '') + '</div>';
}

export function openingView(save: NecromanceSave, tab: Tab, values: Selections, notice: string) {
  const commands = new Map<string, Operation>();
  const button: Button = (id, label, operation, reason = unavailable(save, operation)) => {
    if (!reason) commands.set(id, operation);
    return `<div class="no-action"><button type="button" data-run="${id}" ${reason ? 'disabled aria-description="' + esc(reason) + '"' : ''}>${esc(label)}</button>${reason ? '<small>' + esc(reason) + '</small>' : ''}</div>`;
  };
  const progress = getNecromanceOpeningProgress(save);
  const site = progress.location.label;
  let content: string;
  switch (tab) {
    case 'roster': content = roster(save, values, button); break;
    case 'prep': content = preparation(save, values, button); break;
    case 'quests': content = quests(save, values, button); break;
    case 'explore': content = exploration(save, values, button); break;
    case 'home': content = goal(save) + panel('<h2>' + esc(save.identity.name) + '</h2>' +
      detail('状態', save.expedition.location === 'SAFE' ? '安全点' : '遠征中') + stats(save, save.identity.protagonistId) +
      detail('携行資源', save.inventory.wallet.col + ' COL / 研究素材 ' + save.inventory.wallet.researchRemnants)) +
      '<div class="no-footer">' + controls(nav('prep', '出撃の準備'), nav('explore', '出発・探索')) + '</div>'; break;
  }
  return { site, commands, html: `<main class="no-stage" data-screen="${tab}"><header><small>${tabs[tab]}</small><h1 tabindex="-1">${esc(site)}</h1></header>
    <div role="status" class="no-notice" ${notice ? '' : 'hidden'}>${esc(notice)}</div>${content}</main>` };
}
