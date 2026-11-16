import {NECROMANCE_STAT_KEYS_18} from '../../../../packages/cardinal-engine/dist/index.js';

export function createPrototypeProgressionPanels(h) {
  const {esc,btn,row,note,message}=h;
  const sourceNames={HERO:'勇者',NECROMANCY:'死霊術',WEAPON:'武器',RESONANCE:'共鳴'};
  const lessonNames={HERO:'勇者の技',CORE:'死霊術の中核技',RESONANCE:'共鳴の技',WEAPON:'武器の技'};
  const statNames=['HP上限','SP上限','SP再生','物理攻撃','術式攻撃','会心率','会心倍率','物理防御','術式防御','防護効果','速度','技量','強靭','状態耐性','重撃耐性','死霊HP連結','死霊攻撃連結','死霊防御連結'];
  const reasons={GROWTH_REQUIRED:'勇者と死霊術の成長が、習得に必要な段階へ達していません。',SAFE_POINT_REQUIRED:'安全点で変更できます。',LESSON_ALREADY_LEARNED:'習得済みです。',DUPLICATE_LOADOUT:'別の枠にセットしています。先にそちらを外してください。',INELIGIBLE_LOADOUT:'現在の中核や形態では、この技をセットできません。',INVALID_LOADOUT:'勇者の技は二つまでです。',NOT_LEARNED:'まだ習得していません。',INVALID_SLOT_SOURCE:'この枠へはセットできません。'};
  const why=code=>reasons[code]||'今は変更できません。条件と対象を確認してください。';
  const abilityName=(s,id)=>id?s.growthPanel.learned.find(a=>a.id===id)?.name||'選んだ技':'なし';
  function loadout(s,data){return row('勇者の技',data.hero.map(id=>abilityName(s,id)).join(' / ')||'追加の技なし')+row('死霊術',abilityName(s,data.necromancy))+row('自由枠',abilityName(s,data.free));}
  function journal(s){const j=s.journal;return `<div class="cycle-pad"><span class="eyebrow">現在の目的</span><h1>${esc(j.objective)}</h1>${row('現在地',s.site.label)}<h2>確かめたこと</h2>${j.completed.length?j.completed.map(e=>row(e.title,'達成済み')).join(''):note('達成した記録はまだありません。')}<h2>見聞きした物語</h2>${note('読み返しても、事件や報酬は進みません。')}<div class="cycle-list">${[...j.story.entries].reverse().map(e=>`<section data-story-entry="${esc(e.entryId)}"><span class="eyebrow">${e.read?'読了':'未読のページあり'}</span><h3>${esc(e.title)}</h3>${note(e.objective)}${btn(e.read?'読み返す':e.resumePage?'続きから読む':'読む',{kind:'OPEN_STORY',entryId:e.entryId})}</section>`).join('')||note('主人公が見聞きした物語が、ここに記録されます。')}</div></div>`;}
  function story(s){const r=s.reading;if(!r)return `<div class="cycle-pad"><h1>開いている本文はありません</h1></div>`;return `<div class="cycle-pad cycle-reading" data-entry-id="${esc(r.entry.entryId)}"><span class="eyebrow">${r.page.pageIndex+1} / ${r.entry.pages.length}</span><h1>${esc(r.entry.title)}</h1><p class="cycle-speaker">${esc(r.page.speaker||'語り')}</p><p class="cycle-story-text" data-story-text>${esc(r.page.text)}</p>${note('途中で閉じても、同じページから読み直せます。')}${btn('この場面をスキップ',{kind:'SKIP_STORY'})}</div>`;}
  function growth(s){const g=s.growthPanel,tabs=`<div class="cycle-growth-tabs">${[['OVERVIEW','成長'],['LEARN','技を学ぶ'],['LOADOUT','技をセット']].map(([tab,label])=>btn(label,{kind:'GROWTH_TAB',tab},g.tab===tab)).join('')}</div>`;
    let content;
    if(g.tab==='OVERVIEW')content=`<h1>主人公の成長</h1>${row('勇者','Lv.'+s.hero.growth.hero.level+' / 経験値 '+s.hero.growth.hero.xp)}${row('死霊術','Lv.'+s.hero.growth.necromancy.level+' / 経験値 '+s.hero.growth.necromancy.xp)}${note('勇者の成長は主人公自身へ。死霊術の成長は、死霊の基礎能力へ一度だけ反映されます。')}<h2>現在セットしている技</h2>${loadout(s,g.loadout)}<details><summary>18能力を確認</summary>${NECROMANCE_STAT_KEYS_18.map((key,i)=>row(statNames[i],key.endsWith('Bps')?(g.stats18[key]/100).toFixed(1)+'%':g.stats18[key])).join('')}</details>${btn('目的と記録を読む',{kind:'OPEN_JOURNAL'})}`;
    else if(g.tab==='LEARN')content=`<h1>習得する技を選ぶ</h1>${note('勇者と死霊術がともにLv.'+g.minimumLevel+'以上で学べます。習得だけではセット内容は変わりません。学ぶ間は世界の時間が進みます。')}<div class="cycle-list">${g.lessons.map(l=>`<section><h2>${lessonNames[l.id]}</h2>${l.abilities.map(a=>`<h3>${esc(a.name)}</h3>${note(a.description)}`).join('')}${l.reason?note(why(l.reason)):note('Colや素材の費用はかかりません。')}${btn(l.learned?'習得済み':lessonNames[l.id]+'を学ぶ',{kind:'TRAIN',lessonId:l.id},false,Boolean(l.reason))}</section>`).join('')}</div>`;
    else content=`<h1>使う技をセットする</h1>${note('まだ確定していません。通常の攻撃と防御は、追加の枠を使わず選べます。')}<h2>現在のセット</h2>${loadout(s,g.loadout)}${['hero','necromancy','free'].map((slot,i)=>`<section class="cycle-loadout-slot"><h2>${['勇者の技（二つまで）','死霊術（一つ）','自由枠（一つ）'][i]}</h2><div class="cycle-list">${(g.choices[slot]||[]).map(a=>`<article><span class="eyebrow">${sourceNames[a.source]||''} / ${a.sp} SP</span><h3>${esc(a.name)}</h3>${note(a.description)}${a.reason?note(why(a.reason)):''}${btn(a.selected?'セット案から外す':'セット案に加える',{kind:'CHOOSE_LOADOUT',slot,id:a.selected&&slot!=='hero'?null:a.id},a.selected,Boolean(a.reason))}</article>`).join('')||note('この枠にセットできる追加の技をまだ習得していません。')}</div>${btn(slot==='hero'?'勇者の追加技を外す':'この枠を空ける',{kind:'CHOOSE_LOADOUT',slot,id:null},false,!s.safe)}</section>`).join('')}<h2>確定するセット案</h2>${loadout(s,g.draft)}${g.saveReason?message(why(g.saveReason)):''}${!g.changed?note('現在のセットと同じです。'):''}`;
    return `<div class="cycle-pad">${tabs}${content}</div>`;
  }
  function confirm(s){return `<div class="cycle-pad"><h1>このセットへ変更しますか</h1><h2>現在</h2>${loadout(s,s.growthPanel.loadout)}<h2>変更後</h2>${loadout(s,s.growthPanel.draft)}${note('習得済みの技を入れ替えます。所持金・HP・SPや死霊の方針は変わりません。')}${s.growthPanel.saveReason?message(why(s.growthPanel.saveReason)):''}</div>`;}
  function render(s){return ({JOURNAL:journal,STORY:story,GROWTH:growth,LOADOUT_CONFIRM:confirm})[s.view](s);}
  function footer(s){
    if(s.view==='STORY')return btn(s.reading?.last?'読み終える':'次のページ',{kind:'NEXT_STORY'},true)+btn('途中で閉じる',{kind:'CLOSE_STORY'});
    if(s.view==='GROWTH'&&s.growthPanel.tab==='LOADOUT')return btn('セットの変更を確認',{kind:'CONFIRM_LOADOUT'},true,!s.growthPanel.changed||Boolean(s.growthPanel.saveReason));
    if(s.view==='LOADOUT_CONFIRM')return btn('このセットに変更する',{kind:'APPLY_LOADOUT'},true,Boolean(s.growthPanel.saveReason));
    return btn('元の画面へ戻る',{kind:'BACK'},true);
  }
  return {render,footer};
}
