// Design panels only. No commands, receipts, saves or random draws are issued in this file.
window.createNecromanceJourneyPanels=function(h){
 const {d,esc,fmt,icon,image,scene,button,hpBar}=h,j=d.journey;
 const definitions=[
  {id:'J_FIELD_READY',role:'S05',title:'王都の入口',label:'再戦・先へ進む・引き返す'},
  {id:'J_OWNED_FULL',role:'S12',title:'所持個体の比較',label:'所持12体を閲覧',owned:12},
  {id:'J_ENCOUNTER',role:'S05',title:'魔狼との遭遇',label:'戦う前の判断'},
  {id:'J_VICTORY_PENDING',role:'S09',title:'戦闘の決着',label:'勝利と未決の身体'},
  {id:'J_PENDING_FULL',role:'S08',title:'身体の扱い',label:'所持12体での身体判断',owned:12},
  {id:'J_OWNED_READONLY',role:'S12',title:'所持個体の比較',label:'身体判断からの閲覧'},
  {id:'J_AFTER_ACQUIRE',role:'S05',title:'王都の入口',label:'個体化後の現地',choice:'ACQUIRE'},
  {id:'J_AFTER_MATERIAL',role:'S05',title:'王都の入口',label:'素材化後の現地',choice:'MATERIAL'},
  {id:'J_AFTER_PASS',role:'S05',title:'王都の入口',label:'見送り後の現地',choice:'PASS'},
  {id:'J_RETURN_CONFIRM',role:'S05',title:'拠点へ帰還',label:'帰還前の判断'},
  {id:'J_RETURN_BLOCKED',role:'S05',title:'拠点へ帰還',label:'身体未決の帰還'},
  {id:'J_RETURN_ACQUIRE',role:'S10',title:'帰還の成果',label:'個体化した遠征の成果',choice:'ACQUIRE'},
  {id:'J_RETURN_MATERIAL',role:'S10',title:'帰還の成果',label:'素材化した遠征の成果',choice:'MATERIAL'},
  {id:'J_RETURN_PASS',role:'S10',title:'帰還の成果',label:'見送った遠征の成果',choice:'PASS'},
  {id:'J_LOOT_COMPARE',role:'S11',title:'獲得した剣の比較',label:'成果から装備の比較'},
  {id:'J_NEW_INDIVIDUAL',role:'S12',title:'新たな死霊',label:'成果から獲得個体へ'},
 ];
 const byId=Object.fromEntries(definitions.map(v=>[v.id,v]));
 const link=(label,to,choice='')=>`<button class="secondary journey-link" data-journey-view="${to}" ${choice?'data-choice="'+choice+'"':''}>${esc(label)}${icon('arrow')}</button>`;
 const row=(name,value)=>`<div class="row"><span>${esc(name)}</span><b>${esc(value)}</b></div>`;
 const resultId=choice=>'J_RETURN_'+choice;
 const stats=(before,after)=>`<table class="comparison-table"><tbody>${[['patk','物理攻撃'],['matk','術式攻撃'],['maxSp','SP上限']].map(([key,name])=>`<tr><th>${name}</th><td>${before[key]} → <b>${after[key]}</b></td><td class="delta ${after[key]>=before[key]?'positive':'negative'}">${after[key]>before[key]?'+':''}${after[key]-before[key]}</td></tr>`).join('')}</tbody></table>`;
 const resources=()=>`<div class="journey-resources"><div><b>主人公のHP</b><span>${fmt(j.resourcesAfter.hp)} / ${fmt(j.heroAfter.maxHp)}</span>${hpBar(j.resourcesAfter.hp,j.heroAfter.maxHp)}</div><div><b>SP</b><span>${j.resourcesAfter.sp} / ${j.heroAfter.maxSp}</span>${hpBar(j.resourcesAfter.sp,j.heroAfter.maxSp,'sp')}</div></div>`;
 const bodyChoice=full=>`<div class="body-decision"><div class="section-title"><h2>残された身体</h2><small>所持 ${full?12:3} / 12体</small></div><div class="body-species">${image('enemy','unit-image','魔狼の身体')}<div><b>${esc(j.acquired.species)}</b><p class="caption">扱いを選ぶと、同じ現地で冒険を続けます。</p></div></div>${full?'<p class="state-notice">所持が上限です。素材か見送りを選べます。</p>':''}<div class="body-options"><button data-preview="死霊にする" ${full?'disabled':''}><b>死霊にする</b><small>新しい個体 / Lv.1 / 費用なし<br>配備は安全点で整える</small></button><button data-preview="素材を採る"><b>素材を採る</b><small>研究残滓 ${j.remnantsIfMaterial}<br>強化に使える素材 / 個体は増えない</small></button><button data-preview="見送る"><b>見送る</b><small>個体も素材も受け取らない</small></button></div>${link('所持している死霊と比べる',full?'J_OWNED_FULL':'J_OWNED_READONLY')}<p class="caption">一つの扱いだけを選べます。閉じても自動で処理しません。</p></div>`;
 const victory=full=>'<div class="verdict-banner"><h1>勝利</h1><span>王都の入口</span></div>'+`<div class="pad"><div class="settled-reward"><b>獲得した報酬</b><span>+${j.colGained} Col</span><small>基礎経験値 ${j.growthXp} / 勇者・死霊術・戦闘前から所持していた死霊へ</small></div>${bodyChoice(full)}</div>`;
 const outcome=choice=>choice==='ACQUIRE'?`<span class="tag">新たな個体</span><b>${esc(j.acquired.name)}</b><small>${esc(j.acquired.species)} / Lv.1</small>`:choice==='MATERIAL'?`<span class="tag">素材を採取</span><b>研究残滓 +${j.remnantsIfMaterial}</b><small>今回は個体を獲得していません。</small>`:'<span class="tag">身体を見送った</span><b>この身体からの獲得なし</b><small>通貨・経験値・装備品は受け取っています。</small>';
 function render(id,choice='ACQUIRE'){
  if(!byId[id])throw Error('Unknown journey design panel');
  if(id==='J_FIELD_READY')return scene('road','journey-strip','','')+`<div class="pad"><span class="eyebrow">現在地</span><h1>${esc(j.location.label)}</h1><p class="caption">先へ進むか、魔狼と再び戦うか、傷を見て選ぼう。</p>${resources()}<div class="action-list">${link('魔狼との再戦を確認','J_ENCOUNTER')}${link('マップで次の道を選ぶ','MAP_FIELD')}${link('帰還を確認','J_RETURN_CONFIRM',choice)}</div></div>`;
  if(id==='J_ENCOUNTER')return scene('road','journey-strip','','')+`<div class="pad"><span class="eyebrow">現在地：${esc(j.location.label)}</span><h1>${esc(j.acquired.species)}</h1><p class="caption">一度戦った魔狼と再び戦う。準備と消耗を見て選ぼう。</p>${resources()}<div class="next-step"><b>通常戦 / 再戦</b><p>勝利すれば経験値と戦果を得られます。身体は個体化・素材・見送りから一つを選びます。</p></div><p class="caption">戦闘前に引き返せます。</p></div>`;
  if(id==='J_VICTORY_PENDING'||id==='J_PENDING_FULL')return victory(id==='J_PENDING_FULL');
  if(id==='J_OWNED_READONLY'||id==='J_OWNED_FULL')return `<div class="pad"><span class="eyebrow">身体を選ぶ前に比べる</span><h1>所持している死霊</h1><p class="caption">現在の配備を変えずに、個体を見比べます。</p>${d.owned.slice(0,id==='J_OWNED_FULL'?12:3).map(u=>`<div class="individual">${image(u.speciesId==='NRS_WOLF'?'wolf':u.speciesId==='NRS_SHELL'?'shell':'wisp','',u.species)}<div class="individual-copy"><b>${esc(u.name)}</b><small>${esc(u.species)} / Lv.${id==='J_OWNED_FULL'?j.fullRosterDisplay.levelsAfter[u.id]:j.individualGrants.find(g=>g.individualId===u.id).after.level}</small><small>${u.state==='DISPERSED'?'離散':u.state==='DEPLOYED'?'配備中':'待機'}</small></div></div>`).join('')}</div>`;
  if(id.startsWith('J_AFTER_'))return scene('road','journey-strip','','')+`<div class="pad"><span class="eyebrow">現在地</span><h1>${esc(j.location.label)}</h1><div class="resolved-body">${outcome(choice)}</div><p class="caption">戦いの傷と消耗は残っています。</p>${resources()}<div class="section-title"><h2>冒険を続ける</h2></div><div class="action-list">${link('マップで次の道を選ぶ','MAP_FIELD')}${link('拠点へ帰還を確認','J_RETURN_CONFIRM',choice)}</div>${choice==='ACQUIRE'?link('獲得した個体を見る','J_NEW_INDIVIDUAL',choice):''}</div>`;
  if(id==='J_RETURN_CONFIRM'||id==='J_RETURN_BLOCKED')return scene('road','journey-strip','','')+`<div class="pad"><span class="eyebrow">現在地：${esc(j.location.label)}</span><h1>魔界縁辺の拠点へ</h1><p class="caption">確認済みの帰路を使って、遠征を終えます。</p>${resources()}<div class="next-step"><b>帰還だけでは回復しません</b><p>拠点で回復・鍛冶・編成を選べます。</p></div>${id==='J_RETURN_BLOCKED'?'<p class="state-notice">残された身体の扱いを先に選んでください。</p>':`<p class="caption">今回の戦果：${j.colGained} Col / 獲得品1点</p>`}</div>`;
  if(id.startsWith('J_RETURN_'))return scene('outpost','journey-strip','帰還','魔界縁辺の拠点')+`<div class="pad"><span class="eyebrow">今回の遠征</span><h1>持ち帰った成果</h1><div class="reward-line"><span>通貨の獲得</span><b class="positive">+${j.colGained} Col</b></div><p class="caption">所持金 ${j.walletBefore.col} → ${j.walletAfter.col} Col</p><div class="loot journey-loot"><div class="drop-thumb">${j.dropArt}</div><div class="loot-copy"><span class="tag">獲得した品</span><b>${esc(j.drop.name)}</b><small>装着前後の能力を比較できます。</small></div></div>${link('獲得した剣を比べる','J_LOOT_COMPARE',choice)}<div class="resolved-body">${outcome(choice)}</div>${choice==='ACQUIRE'?link('獲得した個体を見る','J_NEW_INDIVIDUAL',choice):''}<div class="growth-summary"><b>死霊術 Lv.${j.growthBefore.necromancy.level} → ${j.growthAfter.necromancy.level}</b><p class="caption">勇者と戦闘前から所持していた死霊3体にも経験値。${choice==='ACQUIRE'?'新しい個体はLv.1から育ちます。':'今回は個体を獲得していません。'}</p></div><div class="section-title"><h2>次の旅の準備</h2></div>${resources()}<p class="caption">帰還してもHP/SPは同じです。回復は別に選びます。</p></div>`;
  if(id==='J_LOOT_COMPARE')return `<div class="item-showcase">${image('forge','backdrop','')}<div class="weapon-large">${j.dropArt}</div></div><div class="pad"><span class="eyebrow">今回獲得した武器</span><h1>${esc(j.drop.name)}</h1><p class="caption">装備中：${esc(d.current.name)} → 選んだ品</p>${stats(j.equipmentComparison.before,j.equipmentComparison.after)}<p class="caption">同じ成長状態で比較しています。装備の変更は費用なし。</p><div class="rule"></div><h2>この品を強化するなら</h2>${row('必要な費用',j.dropCost.col+' Col / 残滓 '+j.dropCost.remnants)}${row('現在の所持',j.walletAfter.col+' Col / 残滓 '+(choice==='MATERIAL'?j.remnantsIfMaterial:0))}<p class="caption">${choice==='MATERIAL'?'今回得た素材で強化の確認へ進めます。':'残滓が不足しています。装備の変更や比較は続けられます。'}</p>${link('この品の分解を確認','P_DISMANTLE_CONFIRM',choice)}</div>`;
  if(id==='J_NEW_INDIVIDUAL')return `<div class="scene roster-scenery">${image('outpost','backdrop','')}${image('wolf','actor companion',j.acquired.species)}</div><div class="pad"><span class="eyebrow">今回得た個体 / 待機</span><h1>${esc(j.acquired.name)}</h1><p class="caption">${esc(j.acquired.species)} / Lv.1 / 所持 3 → 4体</p>${row('HP上限',j.acquired.stats.maxHp)}${row('固有の技',d.knownSpecies.NRS_WOLF.ability.name)}<p class="caption">${esc(d.knownSpecies.NRS_WOLF.ability.description)}</p><div class="next-step"><b>安全点で配備を整える</b><p>同じ種でも別の核を持つ個体です。今回の戦闘経験値は加えず、次の戦いから育ちます。</p></div><div class="section-title"><h2>既存の狼とは別個体</h2></div><p>${esc(d.owned[0].name)} / ${esc(j.acquired.name)}</p></div>`;
  throw Error('Unhandled journey design panel');
 }
 function footer(id,choice='ACQUIRE',origin=null){
  let actions;
  if(id==='J_ENCOUNTER')actions=button('戦闘を始める','primary')+link('戦わずに現地へ','J_FIELD_READY');
  else if(id==='J_VICTORY_PENDING'||id==='J_PENDING_FULL')return '<div class="footer"><p class="caption">身体の扱いを選んでください。戦果の受領は確定済みです。</p></div>';
  else if(id==='J_OWNED_FULL')actions=link('身体の扱いへ戻る','J_PENDING_FULL');
  else if(id==='J_OWNED_READONLY')actions=link('身体の扱いへ戻る','J_VICTORY_PENDING');
  else if(id==='J_FIELD_READY')actions=link('マップ','MAP_FIELD')+link('帰還を確認','J_RETURN_CONFIRM',choice);
  else if(id.startsWith('J_AFTER_'))actions=link('マップ','MAP_FIELD')+link('帰還を確認','J_RETURN_CONFIRM',choice);
  else if(id==='J_RETURN_BLOCKED')actions=button('帰還する','primary',true)+link('身体の扱いへ','J_VICTORY_PENDING');
  else if(id==='J_RETURN_CONFIRM')actions=button('帰還する','primary')+link('現地にとどまる','J_AFTER_'+choice,choice);
  else if(id.startsWith('J_RETURN_'))actions=button('回復する','primary')+link('マップで次の目的地へ','MAP_HUB');
  else if(id==='J_LOOT_COMPARE')actions=button('装備する','primary',false,'装着する')+(choice==='MATERIAL'?'<button class="secondary" data-journey-view="P_UPGRADE_CONFIRM" data-choice="MATERIAL" data-preview="強化を確認">強化を確認</button>':button('強化を確認','secondary',true));
  else if(id==='J_NEW_INDIVIDUAL')actions=button('編成を整える','primary')+link(origin?.startsWith('J_AFTER_')?'現地へ戻る':'帰還の成果へ戻る',origin?.startsWith('J_AFTER_')?origin:resultId(choice),choice);
  else actions=link('帰還の成果へ戻る',resultId(choice),choice);
  if(id==='J_LOOT_COMPARE')return `<div class="footer"><div class="summary"><span>対象：${esc(j.drop.name)}</span><span>強化 ${j.dropCost.col} Col / 残滓 ${j.dropCost.remnants}</span></div><div class="actions">${actions}</div></div>`;
  return `<div class="footer"><div class="actions">${actions}</div></div>`;
 }
 return {definitions,render,footer};
};
