// Independent preparation snapshots and local selections; never dispatches game commands.
window.createNecromancePreparationPanels=function(h){
 const {d,esc,fmt,icon,image,unitImage,coreMark,button}=h,p=d.preparation,u=p.individual;
 const definitions=[
  {id:'P_PREP_HUB',role:'S04',title:'旅の準備',label:'出発前の準備'},
  {id:'P_ITEM_LIST',role:'S11',title:'所持している武器',label:'品を選ぶ'},
  {id:'P_UPGRADE_CONFIRM',role:'S11',title:'武器の強化',label:'獲得品を強化',variant:'DROP'},
  {id:'P_UPGRADE_READY',role:'S11',title:'武器の強化',label:'素材が足りる強化',variant:'DROP',choice:'MATERIAL'},
  {id:'P_UPGRADE_SHORT',role:'S11',title:'武器の強化',label:'素材が足りない強化',variant:'DROP',choice:'ACQUIRE'},
  {id:'P_UPGRADE_BASE',role:'S11',title:'武器の強化',label:'基本画面で選んだ品の強化',variant:'CANDIDATE'},
  {id:'P_UPGRADE_DONE',role:'S11',title:'強化した武器',label:'強化後の比較',variant:'DROP',choice:'MATERIAL',complete:'UPGRADE'},
  {id:'P_UPGRADE_MISSING',role:'S11',title:'武器を確認',label:'選んだ品がなくなった場合',variant:'DROP',case:'MISSING'},
  {id:'P_UPGRADE_BUSY',role:'S11',title:'強化の保存',label:'強化の保存中',variant:'DROP',choice:'MATERIAL',case:'BUSY'},
  {id:'P_UPGRADE_FAILED',role:'S11',title:'保存の確認',label:'強化を保存できない場合',variant:'DROP',choice:'MATERIAL',case:'FAILED'},
  {id:'P_DISMANTLE_CONFIRM',role:'S11',title:'武器の分解',label:'分解前の確認',variant:'DROP'},
  {id:'P_DISMANTLE_EQUIPPED',role:'S11',title:'武器の分解',label:'装備中の品を保護',variant:'EQUIPPED'},
  {id:'P_DISMANTLE_DONE',role:'S11',title:'分解した武器',label:'分解後の所持品',variant:'DROP',complete:'DISMANTLE'},
  {id:'P_RECONSTRUCT_CONFIRM',role:'S12',title:'死霊の再構成',label:'同じ核から再構成'},
  {id:'P_RECONSTRUCT_FIELD',role:'S12',title:'死霊の再構成',label:'遠征中の再構成不可',case:'FIELD'},
  {id:'P_RECONSTRUCT_MISSING',role:'S12',title:'死霊を確認',label:'選んだ個体がいない場合',case:'MISSING'},
  {id:'P_RECONSTRUCT_DONE',role:'S12',title:'戻ってきた死霊',label:'再構成後の同じ個体',complete:'RECONSTRUCT'},
  {id:'P_RECOVER_CONFIRM',role:'S04',title:'安全点で回復',label:'回復する対象を確認'},
  {id:'P_RECOVER_DONE',role:'S04',title:'回復した仲間',label:'回復後も離散を保持',complete:'RECOVER'},
  {id:'P_FORMATION_EDIT',role:'S12',title:'死霊の編成',label:'配備の下書き'},
  {id:'P_PREP_READY',role:'S04',title:'出発前の確認',label:'再構成後の出発',complete:'RECONSTRUCT'},
 ];
 const byId=Object.fromEntries(definitions.map(v=>[v.id,v]));
 let uncertain=false;let variant='DROP',upgraded=false,dismantled=false,reconstructed=false,recovered=false,formationDraft=[...p.deployedIds];
 const link=(label,to,choice='')=>`<button class="secondary pp-link" data-journey-view="${to}" ${choice?'data-choice="'+choice+'"':''}>${esc(label)}${icon('arrow')}</button>`;
 const action=(label,key,disabled=false,cls='primary')=>`<button class="${cls}" data-preparation-action="${key}" ${disabled||uncertain&&key!=='reload'?'disabled':''}>${esc(label)}</button>`;
 const note=(text,kind='')=>`<div class="pp-message ${kind}">${esc(text)}</div>`;
 const row=(name,value)=>`<div class="row"><span>${esc(name)}</span><b>${esc(value)}</b></div>`;
 const itemModel=choice=>{const m=p.items[variant],isUpgraded=upgraded&&variant==='DROP',isDismantled=dismantled&&variant==='DROP';return {data:m,item:isUpgraded?m.after:m.before,next:isUpgraded?m.nextItem:m.after,cost:isUpgraded?m.nextCost:m.upgradeCost,comparison:isUpgraded?m.comparisonAfter:m.comparison,gain:isUpgraded?m.dismantleAfterUpgrade:m.dismantle,wallet:isUpgraded?m.walletAfterUpgrade:isDismantled?m.dismantledWalletByChoice[choice]:m.walletByChoice[choice]};};
 const hero=()=>recovered?p.afterRecovery:p.beforeHero;
 const destination=()=>{const id=h.state().mapSelection||p.destination.id;const site=Object.values(d.maps).flatMap(m=>m.nodes).find(n=>n.id===id);return {id,label:site?.label||'選んだ目的地'};};
 const resourceLines=()=>row('主人公のHP',fmt(hero().hp)+' / '+fmt(d.journey.heroAfter.maxHp))+row('主人公のSP',hero().sp+' / '+d.journey.heroAfter.maxSp);
 const comparison=(before,after)=>`<table class="comparison-table"><tbody>${[['patk','物理攻撃'],['matk','術式攻撃'],['maxSp','SP上限']].map(([key,name])=>`<tr><th>${name}</th><td>${before[key]} → <b>${after[key]}</b></td><td class="delta ${after[key]>=before[key]?'positive':'negative'}">${after[key]>before[key]?'+':''}${after[key]-before[key]}</td></tr>`).join('')}</tbody></table>`;
 const showItem=m=>`<div class="pp-item"><div class="pp-weapon">${m.data.art}</div><div><span class="tag">${variant==='EQUIPPED'?'装備中':'選んだ武器'}</span><h1>${esc(m.item.name)} +${m.item.plusLevel}</h1><p class="caption">深度 ${m.item.depth} / ${esc(m.item.rarity==='FLOOR_UNIQUE'?'秘宝':m.item.rarity)}</p></div></div>`;
 function enter(id,external=false){const def=byId[id];if(!def)return;if(external){uncertain=def.case==='FAILED';variant=def.variant||'DROP';upgraded=false;dismantled=false;reconstructed=false;recovered=false;formationDraft=[...p.deployedIds];}if(def.variant)variant=def.variant;if(external&&def.complete){if(def.complete==='UPGRADE')upgraded=true;if(def.complete==='DISMANTLE')dismantled=true;if(def.complete==='RECONSTRUCT')reconstructed=true;if(def.complete==='RECOVER')recovered=true;}}
 function render(id,choice='ACQUIRE'){const def=byId[id];if(!def)throw Error('Unknown preparation panel');const previousVariant=variant;if(id==='P_ITEM_LIST')variant='DROP';const m=itemModel(choice);variant=previousVariant;
  if(def.case==='BUSY')return `<div class="pad pp-panel"><h1>強化の結果を保存中</h1>${showItem(m)}<p>保存が終わるまでお待ちください。</p>${note('確認できた所持金と品の状態を表示しています。')}${row('所持金',m.wallet.col+' Col')}${row('研究残滓',m.wallet.remnants)}</div>`;
  if(def.case==='FAILED')return `<div class="pad pp-panel"><h1>保存を確認できませんでした</h1><p>最後に確認できた状態を表示しています。保存を読み直してください。</p>${showItem(m)}${row('確認できた所持金',m.wallet.col+' Col')}${row('確認できた研究残滓',m.wallet.remnants)}${note('強化を自動で繰り返しません。保存を確認してから次の操作を選べます。')}</div>`;
  if(def.case==='MISSING')return `<div class="pad pp-panel"><h1>${id.includes('RECONSTRUCT')?'選んだ死霊が見つかりません':'選んだ品が見つかりません'}</h1><p>${id.includes('RECONSTRUCT')?esc(u.name):esc(m.item.name)}を選んでいました。最新の一覧を確認してください。</p>${note('別の対象へ自動で切り替えることはありません。')}</div>`;
  if(id==='P_ITEM_LIST')return `<div class="pad pp-panel"><span class="eyebrow">武器</span><h1>所持している品</h1>${uncertain?note('保存を確認できていません。最後に確認した所持品を表示しています。'):''}${dismantled?note(m.item.name+'は分解済みです。選択を解除しました。','info'):''}<div class="pp-inventory"><div><b>${esc(d.current.name)}</b><small>装備中</small>${link('装備中の品を確認','P_DISMANTLE_EQUIPPED',choice)}</div>${!dismantled?'<div><b>'+esc(m.item.name)+' +'+m.item.plusLevel+'</b><small>所持品</small>'+link('強化を確認','P_UPGRADE_CONFIRM',choice)+link('分解を確認','P_DISMANTLE_CONFIRM',choice)+'</div>':''}</div></div>`;
  if(id.startsWith('P_UPGRADE')){if(id==='P_UPGRADE_DONE')return `<div class="pad pp-panel"><span class="eyebrow">強化が完了</span>${showItem(m)}${comparison(m.data.comparison.before,m.data.comparison.after)}${row('消費した費用',m.data.upgradeCost.col+' Col / 研究残滓 '+m.data.upgradeCost.remnants)}${row('残った所持金',m.wallet.col+' Col')}${row('残った研究残滓',m.wallet.remnants)}<p class="caption">同じ武器を強化しました。主人公の傷は残っています。</p>${resourceLines()}</div>`;const short=m.wallet.col<m.cost.col||m.wallet.remnants<m.cost.remnants;return `<div class="pad pp-panel"><span class="eyebrow">強化する武器</span>${showItem(m)}<h2>+${m.item.plusLevel} → +${m.next.plusLevel}</h2>${comparison(m.comparison.before,m.comparison.after)}<div class="rule"></div>${row('必要な費用',m.cost.col+' Col / 研究残滓 '+m.cost.remnants)}${row('現在の所持',m.wallet.col+' Col / 研究残滓 '+m.wallet.remnants)}${short?note(m.wallet.col<m.cost.col?'Colが不足しています。品の比較は続けられます。':'研究残滓が不足しています。品の比較は続けられます。'):note('「強化する」で費用を使い、この武器を強化します。','info')}</div>`;}
  if(id.startsWith('P_DISMANTLE')){if(id==='P_DISMANTLE_DONE')return `<div class="pad pp-panel"><span class="eyebrow">分解が完了</span><h1>${esc(m.item.name)}</h1><p>この武器は所持品からなくなりました。</p>${row('得たCol','+'+m.gain.col)}${row('得た研究残滓','+'+m.gain.remnants)}${row('所持金',m.wallet.col+' Col')}${row('研究残滓',m.wallet.remnants)}${note('別の品を自動で選択していません。','info')}</div>`;return `<div class="pad pp-panel"><span class="eyebrow">分解する武器</span>${showItem(m)}${variant==='EQUIPPED'?note('装備中の武器は分解できません。'):'<p class="pp-loss">分解すると、この武器はなくなります。</p>'}<h2>分解で得られるもの</h2>${row('Col','+'+m.gain.col)}${row('研究残滓','+'+m.gain.remnants)}${variant!=='EQUIPPED'?'<p class="caption">得られる資源と失う品を確認してから分解してください。</p>':''}</div>`;}
  if(id.startsWith('P_RECONSTRUCT'))return `<div class="pp-individual ${reconstructed?'restored':''}">${unitImage(u,'',reconstructed?'RESTORED':'DISPERSED')}<span>${reconstructed?'身体が戻りました':'離散 / 核の記録'}</span></div><div class="pad pp-panel"><span class="eyebrow">${reconstructed?'同じ核から再構成':'再構成する死霊'}</span><h1>${esc(u.name)}</h1><p class="caption">${esc(u.species)} / Lv.${u.growth.level}</p>${row('HP',reconstructed?u.after.hp+' / '+u.stats.maxHp:'0 → '+u.after.hp)}${row('SP',reconstructed?u.after.sp+' / '+u.stats.maxSp:u.before.sp+' → '+u.after.sp)}${row('費用','無料')}${row('個体の成長','Lv.'+u.growth.level+' / XP '+u.growth.xp)}${def.case==='FIELD'?note('再構成は安全点で行えます。現在の遠征へ再投入することはできません。'):note(reconstructed?'同じ個体と成長を引き継いでいます。新しい獲得や経験値は発生しません。':'同じ核から身体を戻します。個体と成長を引き継ぎます。','info')}<p class="caption">主人公の回復は別の操作です。</p>${resourceLines()}</div>`;
  if(id.startsWith('P_RECOVER'))return `<div class="pad pp-panel"><span class="eyebrow">${esc(p.safeLocation.label)}</span><h1>${recovered?'HPとSPが回復しました':'安全点で回復する'}</h1><div class="pp-resource-table">${row('主人公 HP',recovered?fmt(hero().hp)+' / '+fmt(p.afterRecovery.hp):fmt(p.beforeHero.hp)+' → '+fmt(p.afterRecovery.hp))}${row('主人公 SP',recovered?hero().sp+' / '+p.afterRecovery.sp:p.beforeHero.sp+' → '+p.afterRecovery.sp)}${row(u.name,reconstructed?'再構成済み / 回復対象':'離散 / 回復の対象外')}</div>${note(reconstructed?'主人公と身体のある死霊が回復します。':'離散した死霊の身体は、この回復では戻りません。')}${!reconstructed?link('離散した死霊を再構成','P_RECONSTRUCT_CONFIRM',choice):''}${row('費用','無料')}</div>`;
  if(id==='P_FORMATION_EDIT')return `<div class="pad pp-panel"><span class="eyebrow">死霊の編成</span><h1>配備する死霊を選ぶ</h1><p>主人公に加えて0〜3体。死霊なしでも出発できます。</p><p class="caption">現在は${p.deployedIds.length}体 / 選択中は${formationDraft.length}体</p><div class="pp-formation">${d.owned.slice(0,3).map(a=>{const dispersed=a.id===u.id&&!reconstructed,selected=formationDraft.includes(a.id);return `<button data-preparation-action="toggle" data-preparation-id="${a.id}" aria-pressed="${selected}" ${uncertain||dispersed&&!selected?'disabled':''}>${selected?icon('check'):icon('bond')}<span><b>${esc(a.name)}</b><small>${dispersed?'離散 / 編成から外せます':selected?'配備する':'待機'}</small></span></button>`;}).join('')}</div>${formationDraft.includes(u.id)&&!reconstructed?note('離散した死霊を編成から外すか、安全点で再構成してください。'):note('ここで選ぶだけでは、現在の編成は変わりません。','info')}</div>`;
  return `<div class="pad pp-panel"><span class="eyebrow">${esc(p.safeLocation.label)}</span><h1>旅の準備</h1><div class="pp-destination"><span>選んだ目的地</span><b>${esc(destination().label)}</b></div>${resourceLines()}${row('配備した死霊','2 / 3体'+(!reconstructed?' / 離散1体':''))}<div class="pp-menu">${link('武器を整える','P_ITEM_LIST',choice)}${link('死霊の編成を見直す','P_FORMATION_EDIT',choice)}${link('離散した死霊を再構成','P_RECONSTRUCT_CONFIRM',choice)}${link('HPとSPを回復する','P_RECOVER_CONFIRM',choice)}</div>${!reconstructed?note('離散した死霊が配備に残っています。再構成するか、編成を見直してください。'):note('出発前の状態を確認できます。','info')}</div>`;
 }
 function footer(id,choice='ACQUIRE',origin=null){const def=byId[id],m=itemModel(choice);if(!def)throw Error('Unknown preparation footer');let buttons='';
  if(def.case==='BUSY')buttons=action('保存中','none',true);
  else if(def.case==='FAILED')buttons=action('保存を読み直す','reload')+link('最後に確認した所持品','P_ITEM_LIST',choice)+link('復旧方法を確認','R_SAVE_FAILED',choice);
  else if(def.case==='MISSING')buttons=link('最新の一覧を確認',id.includes('RECONSTRUCT')?'P_PREP_HUB':'P_ITEM_LIST',choice);
  else if(id.startsWith('P_UPGRADE')&&id!=='P_UPGRADE_DONE')buttons=action('強化する','upgrade',dismantled||m.wallet.col<m.cost.col||m.wallet.remnants<m.cost.remnants)+link('比較へ戻る',origin||'J_LOOT_COMPARE',choice);
  else if(id==='P_UPGRADE_DONE')buttons=link('所持品へ戻る','P_ITEM_LIST',choice);
  else if(id.startsWith('P_DISMANTLE')&&id!=='P_DISMANTLE_DONE')buttons=action('この武器を分解する','dismantle',variant==='EQUIPPED'||dismantled,'danger')+link('やめる',origin||'P_ITEM_LIST',choice);
  else if(id==='P_DISMANTLE_DONE')buttons=link('所持品へ戻る','P_ITEM_LIST',choice);
  else if(id.startsWith('P_RECONSTRUCT')&&id!=='P_RECONSTRUCT_DONE')buttons=action('再構成する','reconstruct',def.case==='FIELD'||reconstructed)+link('準備へ戻る','P_PREP_HUB',choice);
  else if(id==='P_RECONSTRUCT_DONE')buttons=link('出発前の準備へ','P_PREP_HUB',choice);
  else if(id==='P_RECOVER_CONFIRM')buttons=action('回復する','recover')+link('準備へ戻る','P_PREP_HUB',choice);
  else if(id==='P_RECOVER_DONE')buttons=link('準備へ戻る','P_PREP_HUB',choice);
  else if(id==='P_FORMATION_EDIT')buttons=action('編成を確定する','formation',formationDraft.includes(u.id)&&!reconstructed)+link('準備へ戻る','P_PREP_HUB',choice);
  else if(id==='P_ITEM_LIST')buttons=link('出発前の準備へ','P_PREP_HUB',choice);
  else buttons=action('選んだ目的地へ出発','depart',!reconstructed||hero().hp<=0)+link('準備を続ける','P_PREP_HUB',choice);
  return `<div class="footer pp-footer"><div class="pp-summary">${id.includes('UPGRADE')||id.includes('DISMANTLE')?'対象：'+esc(m.item.name):'目的地：'+esc(destination().label)}</div><div class="pp-actions">${buttons}</div></div>`;
 }
 function handle(id,actionKey,choice='ACQUIRE',actorId=''){const def=byId[id],m=itemModel(choice);if(!def||def.case==='BUSY'||def.case==='MISSING'||uncertain&&actionKey!=='reload')return;if(actionKey==='toggle'){if(!d.owned.slice(0,3).some(a=>a.id===actorId))return;const i=formationDraft.indexOf(actorId);if(i>=0)formationDraft.splice(i,1);else if(formationDraft.length<3&&(actorId!==u.id||reconstructed))formationDraft.push(actorId);return;}let operation=null;
  if(actionKey==='upgrade'&&!dismantled&&m.wallet.col>=m.cost.col&&m.wallet.remnants>=m.cost.remnants)operation={kind:'UPGRADE_ITEM',itemId:m.item.id};
  if(actionKey==='dismantle'&&variant!=='EQUIPPED'&&!dismantled)operation={kind:'DISMANTLE_ITEM',itemId:m.item.id};
  if(actionKey==='reconstruct'&&!reconstructed&&def.case!=='FIELD')operation={kind:'RECONSTRUCT',individualId:u.id};
  if(actionKey==='recover')operation={kind:'RECOVER'};
  if(actionKey==='formation'&&!(formationDraft.includes(u.id)&&!reconstructed))operation={kind:'PREPARE',deployedIds:[...formationDraft],core:p.core};
  if(actionKey==='depart'&&reconstructed&&hero().hp>0)operation={kind:'OPENING_MOVE',destinationId:destination().id};
  if(actionKey==='reload'){h.intent({label:'保存を読み直す',executed:false,viewAction:'RELOAD_COMMITTED_SAVE'});return;}
  if(operation)h.intent({label:actionKey,executed:false,operation});
 }
 return {definitions,enter,render,footer,handle,isBusy:id=>byId[id]?.case==='BUSY',back:id=>uncertain?'P_UPGRADE_FAILED':id==='P_UPGRADE_DONE'||id==='P_DISMANTLE_DONE'?'P_ITEM_LIST':id==='P_RECONSTRUCT_DONE'||id==='P_RECOVER_DONE'?'P_PREP_HUB':null,snapshot:(id,choice)=>{const m=itemModel(choice);return {view:id,selectedItemId:id?.includes('UPGRADE')||id?.includes('DISMANTLE')?m.item.id:null,selectedIndividualId:id?.includes('RECONSTRUCT')?u.id:null,coreId:u.coreId,variant,uncertain,upgraded,dismantled,reconstructed,recovered,hero:hero(),individualGrowth:u.growth,individualResource:reconstructed?u.after:u.before,wallet:m.wallet,formationDraft:[...formationDraft],currentDeployedIds:[...p.deployedIds],core:p.core,destinationId:destination().id,gameRuntimeExecuted:false};}};
};
