// Display studies only. Clicks never read, write, restore or replay a saved game.
window.createNecromanceRecoveryPanels = function(h) {
  const {d, esc, fmt, icon} = h, data = d.recovery;
  let backupAvailability='ACCEPTED';
  const definitions = [
    ...['DEFEAT_BASE','DEFEAT_SAFE','RESCUE_FAILED','RETREAT_FIELD'].map((key,i)=>({id:'R_'+key,role:'S09',outcome:key,title:['敗北後の立て直し','安全点へ退避','救援失敗','撤退後の現在地'][i],label:['敗北・安全点未登録','敗北・安全点登録済み','救援対象が倒れた場合','序盤の撤退後'][i]})),
    ...[
      ['SAVE_MENU','セーブデータの復旧'],['SAVE_BUSY','保存中'],
      ['SAVE_FAILED','保存の結果が不明'],['SAVE_CONFLICT','別画面との保存競合'],
      ['SAVE_QUOTA','保存容量の不足'],['SAVE_BLOCKED','保存領域を開けない'],
      ['SIMULATION_FAULT','進行の計算異常'],['SAVE_UNSUPPORTED','非対応のセーブデータ'],
      ['SAVE_CORRUPT','読み込めないセーブデータ'],['BACKUPS','バックアップの確認'],
      ['BACKUP_UNSUPPORTED','非対応のバックアップ'],['NO_BACKUP','バックアップがない場合'],
      ['RESTORE_CONFIRM','バックアップで置き換える前'],['RESTORE_BUSY','バックアップ復旧中'],
      ['IMPORT_REJECTED','取り込めないデータ'],['SAVE_RELOADED','保存を読み直せた場合']
    ].map(([key,title])=>({id:'R_'+key,role:'S16',title:'セーブデータ',label:title}))
  ];
  const def = id => {const found=definitions.find(v=>v.id===id);if(!found)throw Error('Unknown recovery view');return found;};
  const action = (label,key,{primary=false,disabled=false}={}) => `<button type="button" class="${primary?'primary':'secondary'}" data-recovery-action="${key}" ${disabled?'disabled':''}>${esc(label)}</button>`;
  const link = (label,id) => action(label,'VIEW:'+id);
  const row = (label,value) => `<div class="rc-row"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
  const message = (text,kind='') => `<p class="rc-message ${kind}">${esc(text)}</p>`;
  const destination = site => `<div class="rc-location"><span>現在地</span><h2>${esc(site.label)}</h2></div>`;
  const unchanged = () => `<section class="rc-kept"><h2>それまでの成果は残っています</h2>${row('所持金',fmt(data.confirmed.wallet.col)+' Col')}${row('所持品',data.confirmed.itemName+' +'+data.confirmed.plusLevel)}${row(data.confirmed.individualName,'Lv.'+data.confirmed.growth.level)}<p>確定した成長や所持品を失うことはありません。</p></section>`;
  const lastConfirmed = () => `<section class="rc-kept"><h2>最後に確認できた状態</h2>${row(data.confirmed.itemName,'+'+data.confirmed.plusLevel)}${row('所持金',fmt(data.confirmed.wallet.col)+' Col')}<p>保存先を読み直すまで、現在の結果は分かりません。</p></section>`;
  const stop = () => message('保存を確認するまで、冒険や育成の操作を止めています。');
  const descriptions = {
    R_SAVE_FAILED:['保存の完了を確認できません','強化が保存されたか分かりません。セーブデータを読み直して結果を確認してください。'],
    R_SAVE_CONFLICT:['別の画面で保存が更新されました','この画面の情報は古くなっています。他の画面での操作を終えてから、最新のセーブデータを読み直してください。'],
    R_SAVE_QUOTA:['保存に必要な空き容量がありません','端末の空き容量やブラウザーの保存設定を確認してください。セーブデータや所持品は自動で削除しません。'],
    R_SAVE_BLOCKED:['セーブデータを開けません','別の画面でこのゲームを開いている場合は閉じてください。ブラウザーの保存設定も確認し、もう一度読み直してください。'],
    R_SIMULATION_FAULT:['進行の処理を続けられません','最後に保存できた状態から確認してください。結果が分からない操作を自動で繰り返しません。'],
    R_SAVE_UNSUPPORTED:['この版では読み込めないデータです','データを消さずに保管してください。対応する版で開くか、対応するバックアップを確認できます。'],
    R_SAVE_CORRUPT:['セーブデータを読み込めません','データを確認できませんでした。元のデータを保管し、バックアップを確認してください。'],
    R_IMPORT_REJECTED:['このデータは取り込めません','検査に通らなかったため、現在のセーブデータは置き換えていません。別のファイルを確認してください。']
  };
  function render(id) {
    const v=def(id),o=v.outcome&&data.outcomes[v.outcome];
    if(id==='R_BACKUPS'&&backupAvailability!=='ACCEPTED')return render(backupAvailability==='NONE'?'R_NO_BACKUP':'R_BACKUP_UNSUPPORTED');
    if(o) return `<div class="pad rc-panel" data-outcome="${o.outcome}" data-site-id="${esc(o.site.id)}"><div class="rc-result-mark">${icon(o.outcome==='RETREAT'?'map':'shield')}</div><span class="eyebrow">${o.outcome==='RETREAT'?'戦闘から撤退':'戦闘に敗北'}</span><h1>${o.cause==='RESCUE'?'救援対象を守れませんでした':o.outcome==='RETREAT'?'戦闘から退きました':'安全点へ退避しました'}</h1>${destination(o.site)}${row('主人公のHP',o.hp+' / '+d.journey.heroAfter.maxHp)}${row('主人公のSP',data.confirmed.resources.sp+' / '+d.journey.heroAfter.maxSp)}${message('今回の勝利報酬はありません。身体の獲得も発生しません。')}${unchanged()}<section class="rc-next"><h2>${o.outcome==='RETREAT'?'次の行動':'立て直すには'}</h2><p>${o.outcome==='RETREAT'?'現在地で冒険を続けるか、安全点へ戻って準備できます。':'この安全点で主人公を回復し、死霊の状態と編成を確認できます。'}</p>${row(data.confirmed.individualName,'離散・同じ核を保持')}<p>離散した死霊の身体は、安全点で再構成します。回復と再構成は自動では行いません。</p></section></div>`;
    if(id==='R_SAVE_MENU')return `<div class="pad rc-panel"><span class="eyebrow">セーブデータ</span><h1>データを残して復旧する</h1><p>まず元のデータを保管できます。バックアップで戻す場合は、置き換える内容を確認します。</p><div class="rc-options">${action('元のデータを書き出す','EXPORT')}${link('バックアップを確認','R_BACKUPS')}</div>${message('新しい旅で上書きせず、元の旅を保管します。','info')}<p class="caption">この画面を開くだけでは、保存内容を変更しません。</p></div>`;
    if(['R_SAVE_BUSY','R_RESTORE_BUSY'].includes(id))return `<div class="pad rc-panel"><span class="eyebrow">保存処理中</span><h1>${id==='R_SAVE_BUSY'?'強化の結果を保存中':'バックアップから復旧中'}</h1><p>完了するまで、この画面でお待ちください。</p>${message('まだ完了を確認できていません。画面を閉じずにお待ちください。')}${id==='R_SAVE_BUSY'?lastConfirmed():`<h2>${esc(data.backup.label)}</h2><p>元のデータの退避と置き換えを確認しています。</p>`}</div>`;
    if(descriptions[id]){
      const [title,text]=descriptions[id],hasOldState=['R_SAVE_FAILED','R_SAVE_CONFLICT','R_SAVE_QUOTA'].includes(id);
      return `<div class="pad rc-panel"><span class="eyebrow">セーブデータの確認</span><h1>${title}</h1><p>${text}</p>${stop()}${hasOldState?lastConfirmed():''}${message('元の操作を自動で繰り返しません。','info')}${id==='R_IMPORT_REJECTED'?'<p>所持金・品・成長を、選んだファイルと合算することはありません。</p>':''}</div>`;
    }
    if(id==='R_BACKUPS')return `<div class="pad rc-panel"><h1>戻すデータを確認</h1><p>検査を通ったバックアップだけを選べます。</p><section class="rc-kept"><h2>${esc(data.backup.label)}</h2>${row('保存場所',data.backup.site.label)}${row('状態',data.backup.context)}${row('主人公のHP / SP',data.backup.hp+' / '+data.backup.sp)}${link('このデータの内容を確認','R_RESTORE_CONFIRM')}</section><p>選ぶだけでは置き換えません。保存時点より後の進行は戻ります。</p></div>`;
    if(id==='R_BACKUP_UNSUPPORTED')return `<div class="pad rc-panel"><h1>このバックアップは選べません</h1><p>この版では読み込めないため、復旧には使えません。元のデータを保管してください。</p>${action('このデータで戻す','NONE',{disabled:true})}</div>`;
    if(id==='R_NO_BACKUP')return `<div class="pad rc-panel"><h1>使えるバックアップがありません</h1><p>元のデータは残しています。書き出して保管できます。</p><p>データを消して新しい旅を始める前に、対応する版や別に保管したファイルを確認してください。</p></div>`;
    if(id==='R_RESTORE_CONFIRM')return `<div class="pad rc-panel"><span class="eyebrow">データの置き換え</span><h1>このバックアップへ戻しますか</h1><section class="rc-kept"><h2>置き換えるもの</h2><p>現在の旅のセーブデータ</p><h2>戻すデータ</h2><p>${esc(data.backup.label)}</p>${row('場所',data.backup.site.label)}${row('状態',data.backup.context)}${row('主人公のHP / SP',data.backup.hp+' / '+data.backup.sp)}</section>${message('保存時点より後の進行は戻ります。所持品や所持金は合算しません。')}<p>元のデータを退避してから置き換えます。退避や保存に失敗した場合は、置き換えを中止します。</p><p>戦闘は保存された手番から再開します。未確定の技・対象・指示は選び直します。</p></div>`;
    if(id==='R_SAVE_RELOADED')return `<div class="pad rc-panel"><span class="eyebrow">保存の読込完了</span><h1>保存された状態を確認しました</h1>${destination(data.backup.site)}${row('再開する状態',data.backup.context)}${row('主人公のHP / SP',data.backup.hp+' / '+data.backup.sp)}<p>主人公の手番で行動を選び直せます。</p>${message('未確定の技・対象・指示は解除しました。攻撃や報酬の処理を繰り返しません。','info')}</div>`;
    throw Error('Missing recovery view');
  }
  function footer(id) {
    if(id==='R_BACKUPS'&&backupAvailability!=='ACCEPTED')return footer(backupAvailability==='NONE'?'R_NO_BACKUP':'R_BACKUP_UNSUPPORTED');
    const o=def(id).outcome;let controls;
    if(o)controls=action(o==='RETREAT_FIELD'?'現在地でできることを確認':'回復と編成を確認',o==='RETREAT_FIELD'?'OPEN_LOCATION':'OPEN_PREPARATION',{primary:true});
    else if(['R_SAVE_BUSY','R_RESTORE_BUSY'].includes(id))controls=action('保存の確認を待っています','NONE',{disabled:true});
    else if(id==='R_RESTORE_CONFIRM')controls=action('このデータで戻す','RESTORE',{primary:true})+link('置き換えずに戻る','R_BACKUPS');
    else if(id==='R_SAVE_RELOADED')controls=action('保存された場面へ','RESUME',{primary:true});
    else if(['R_SAVE_UNSUPPORTED','R_SAVE_CORRUPT','R_NO_BACKUP','R_BACKUP_UNSUPPORTED'].includes(id))controls=action('元のデータを書き出す','EXPORT',{primary:true})+link('復旧方法を確認','R_SAVE_MENU');
    else if(id==='R_BACKUPS')controls=link('元のデータの保管へ','R_SAVE_MENU');
    else if(id==='R_SAVE_MENU')controls=action('保存を読み直す','RELOAD',{primary:true});
    else if(id==='R_IMPORT_REJECTED')controls=link('復旧方法へ戻る','R_SAVE_MENU');
    else controls=action('保存を読み直す','RELOAD',{primary:true})+link('復旧方法を確認','R_SAVE_MENU');
    return `<div class="footer rc-footer"><div class="actions">${controls}</div></div>`;
  }
  function handle(id,key) {
    def(id);if(['R_SAVE_BUSY','R_RESTORE_BUSY'].includes(id))return null;
    if(key.startsWith('VIEW:')){const next=key.slice(5);def(next);if(next==='R_RESTORE_CONFIRM'&&backupAvailability!=='ACCEPTED')return null;return next;}
    if(!['EXPORT','RELOAD','RESTORE','RESUME','OPEN_PREPARATION','OPEN_LOCATION'].includes(key))return null;
    if(key==='RESTORE'&&(id!=='R_RESTORE_CONFIRM'||backupAvailability!=='ACCEPTED'))return null;
    h.intent({label:{EXPORT:'元のデータを書き出す',RELOAD:'保存を読み直す',RESTORE:'このデータで戻す',RESUME:'保存された場面へ',OPEN_PREPARATION:'回復と編成を確認',OPEN_LOCATION:'現在地でできることを確認'}[key],executed:false,viewAction:key,sourceView:id,...(key==='RESTORE'?{backupIndex:data.backup.index}:{})});return null;
  }
  return {definitions,render,footer,handle,enter:(id,external)=>{if(external)backupAvailability=id==='R_NO_BACKUP'?'NONE':id==='R_BACKUP_UNSUPPORTED'?'UNSUPPORTED':'ACCEPTED';},locksBack:id=>id!=='R_RESTORE_CONFIRM',snapshot:id=>{
    if(!id?.startsWith('R_'))return null;const v=def(id),o=v.outcome&&data.outcomes[v.outcome];
    return {view:id,scope:data.scope,commandExecution:false,normalSaveCreated:false,saveStop:!o&&id!=='R_SAVE_RELOADED',outcome:o?.outcome||null,siteId:o?.site.id||null,hp:o?.hp??null,confirmed:structuredClone(data.confirmed),backupAvailability,backupIndex:id==='R_RESTORE_CONFIRM'&&backupAvailability==='ACCEPTED'?data.backup.index:null};
  }};
};
