export function createPrototypeCombatSummary({esc,btn,row,note,sheet,baseRecoverySummary}) {
  const openSheet=(id,label)=>`<button type="button" data-field-sheet="${id}" aria-haspopup="dialog">${esc(label)}</button>`;
  const resource=(s)=>`<div class="cycle-combat-resources" aria-label="主人公の状態">
    <span>HP ${s.hero.resource.hp}<span class="cycle-resource-limit"> / ${s.hero.stats.maxHp}</span></span>
    <span>SP ${s.hero.resource.sp}<span class="cycle-resource-limit"> / ${s.hero.stats.maxSp}</span></span>
  </div>`;
  const metrics=(values)=>`<dl class="cycle-result-metrics">${values.map(([label,value])=>
    `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
  const actionText=a=>a.actor+'：'+a.ability+(a.damage?'　'+a.damage+'ダメージ':'');
  const dropResult=drop=>drop.autoDismantled?'分解済み':'所持品へ追加済み';

  function battleStatus(s) {
    const b=s.battle;
    const actor=b.participants.find(p=>p.id===b.activeId);
    const turn=b.phase==='AUTO_PENDING'?(actor?.label||'敵と死霊')+'の行動':'主人公の手番';
    const intent=b.telegraph;
    const forecast=intent?(intent.kind==='HEAVY'?'強撃':'呪詛')+' → '+intent.targetLabel+' / あと '+Math.max(0,intent.resolveAt-b.count)+' CTB':'予兆なし';
    return `<div class="cycle-combat-status">${resource(s)}
      <p class="cycle-combat-turn" role="status">${esc(turn)}</p>
      <p class="cycle-combat-forecast">${esc(forecast)}</p>
    </div>`;
  }
  const actionCost=a=>a.sp+' SP / 次の手番まで '+a.wait+' CTB';
  const targetName=(s,target)=>target.role==='ENEMY'?s.battle.enemyLabel:target.label;
  function skillList(s) {
    const {abilities,directives}=s.battle;
    const choices=directives.length?abilities:abilities.filter(a=>!['NRA_HERO_ATTACK','NRA_HERO_DEFEND'].includes(a.id));
    return `<div class="cycle-pad cycle-combat-choice">
      <div class="cycle-combat-actions">${choices.map(a=>{
        const direct=a.targets.length===1;
        const action=direct?'を使う':a.targets.length>1?'の対象を選ぶ':'';
        return `<div class="cycle-skill-option">
          ${btn(a.name+action+'　'+a.sp+' SP',{kind:direct?'USE_SKILL':'SELECT_ABILITY',id:a.id},direct,Boolean(a.blockedReason))}
          ${btn('詳細',{kind:'INSPECT_SKILL',id:a.id},false,false,undefined,a.name+'の詳細')}
        </div>`;
      }).join('')||note('攻撃と防御は戦闘画面から使えます。')}
      </div>
    </div>`;
  }
  function skillDetail(s,message,errors) {
    const a=s.battle.abilities.find(ability=>ability.id===s.battle.inspectedSkillId);
    if(!a)return '';
    const scope={SELF:'自分',ENEMY:'敵1体',ALLY:'味方1体',DEPLOYED_UNDEAD:'配備中の死霊1体'}[a.targetType];
    const target=a.targets.length===1?targetName(s,a.targets[0]):scope;
    const effect={
      BIND:'拘束が効くと、敵の行動を遅らせ、出ている予兆を中断できます。',
      GUARD:'対象が受けるダメージを軽減します。'
    }[a.effect];
    return `<div class="cycle-pad cycle-combat-choice">
      <p class="cycle-combat-cost">${esc(actionCost(a))}</p>
      ${row('対象',target)}
      ${a.description?note(a.description):''}
      ${effect?note(effect):''}
      ${a.blockedReason?message(errors[a.blockedReason]||'今はこの技を使えません。'):
        s.battle.directives.length?btn('対象と指示を設定',{kind:'SELECT_ABILITY',id:a.id}):''}
    </div>`;
  }
  function targetChoice(s,message,errors) {
    const b=s.battle;
    const selected=b.abilities.find(a=>a.id===b.selection.abilityId);
    const target=selected?.targets.find(t=>t.id===b.selection.targetId);
    const directive=b.selection.directive;
    const actor=b.directives.find(u=>u.id===directive?.actorId);
    const ability=actor?.abilities.find(a=>a.id===directive?.abilityId);
    return `<div class="cycle-pad cycle-combat-choice">
      ${selected?`<p class="cycle-combat-cost">${esc(actionCost(selected))}</p>`:''}
      ${target&&selected.targets.length===1?row('対象',targetName(s,target)):''}
      ${selected?.targets.length>1?`<div class="cycle-combat-actions cycle-target-options" role="group" aria-label="対象を選ぶ">
        ${selected.targets.map(t=>btn(targetName(s,t),{kind:'SELECT_TARGET',id:t.id},false,false,t.id===b.selection.targetId)).join('')}
      </div>`:''}
      ${b.selectedActionReason?message(errors[b.selectedActionReason]||'今はこの技を使えません。'):''}
      ${actor&&ability?row('添える指示',actor.name+' / '+ability.name+' / '+ability.sp+' SP'):''}
      ${b.pendingDirective?note(directive?'確定すると実行待ちの指示を置き換えます。':'実行待ちの指示を維持します。'):''}
      ${selected?.description?note(selected.description):''}
      <div class="cycle-combat-actions">
        ${b.directives.length?btn(directive?'指示を変更する':'指示を添える',{kind:'BATTLE_PANEL',panel:'DIRECTIVE'}):''}
        ${directive?btn('指示を外す',{kind:'CLEAR_DIRECTIVE'}):''}
        ${btn('戦況を確認',{kind:'BATTLE_PANEL',panel:'BATTLE_STATUS'})}
      </div>
    </div>`;
  }
  function actionLog(s) {
    const last=s.battle.recentActions.at(-1);
    return last?`<p class="cycle-combat-latest">${esc(actionText(last))}</p>`:'';
  }
  function battleHistory(s) {
    return s.battle.recentActions.map(a=>row(a.actor,a.ability+(a.damage?' / '+a.damage+' ダメージ':''))).join('');
  }
  function loot(drops,journey=false) {
    if(!drops.length)return '<section class="cycle-compact-loot"><h2>戦利品</h2><p>なし</p></section>';
    const first=drops[0];
    const detail=drops.map(drop=>`<section>
      ${row(drop.item.name,dropResult(drop))}
      ${journey&&!drop.autoDismantled?btn('武具を比べる',{kind:'OPEN_COMPARE',itemId:drop.item.id}):''}
    </section>`).join('');
    const label=drops.length===1?'内訳':'全'+drops.length+'点';
    return `<section class="cycle-compact-loot" aria-label="戦利品">
      <div><h2>戦利品</h2><p>${esc(first.item.name)}${drops.length>1?' ほか '+(drops.length-1)+'点':''}</p></div>
      ${openSheet('combat-loot-sheet',label)}
    </section>${sheet('combat-loot-sheet','戦利品',detail)}`;
  }
  function battleResult(s) {
    const battle=s.lastBattle;
    if(battle?.outcome!=='VICTORY'){
      const defeat=battle?.outcome==='DEFEAT';
      return `<div class="cycle-pad cycle-compact-result">
        <h1>${defeat?'敗北':'撤退'}</h1>
        ${defeat?row('退避先',s.site.label):''}
        ${resource(s)}
        ${s.baseRecovery?openSheet('battle-recovery-sheet','回復の内訳')+
          sheet('battle-recovery-sheet','拠点で回復',baseRecoverySummary(s)):''}
        ${note('これまでの戦利品は所持品に残ります。')}
      </div>`;
    }
    return `<div class="cycle-pad cycle-compact-result">
      <h1>勝利</h1>
      ${metrics([['獲得Col','+'+battle.col],['経験値','+'+battle.xp]])}
      ${loot(battle.drops)}
      ${s.pendingBody?`<section class="cycle-body-options" aria-label="残された身体">
        <h2>残された身体</h2>
        ${row(s.pendingBody.label,'所持 '+s.owned.length+' / 12体')}
        ${note(s.pendingBody.full?'所持枠がいっぱいです。':'試作では空き枠があれば死霊化に成功します。')}
      </section>`:''}
      ${resource(s)}
    </div>`;
  }
  function battleFooter(s) {
    if(s.pendingBody)return btn('死霊化を試みる',{kind:'CHOOSE_BODY',choice:'ACQUIRE'},true,s.pendingBody.full)+
      btn('素材にする',{kind:'CHOOSE_BODY',choice:'MATERIAL'})+btn('見送る',{kind:'CHOOSE_BODY',choice:'PASS'});
    return btn(s.site.id==='B0'?'拠点へ戻る':'探索へ戻る',{kind:'CLOSE_RESULT'},true);
  }
  function journeyResult(s) {
    const journey=s.lastJourney;
    const drops=journey?.battles.flatMap(b=>b.drops)||[];
    return `<div class="cycle-pad cycle-compact-result">
      <h1>持ち帰った成果</h1>
      ${metrics([['獲得Col','+'+(journey?.colGained||0)],['研究残滓','+'+(journey?.remnantsGained||0)]])}
      ${loot(drops,true)}
      <section class="cycle-compact-loot">
        <div><h2>${s.baseRecovery?'拠点で回復':'主人公の状態'}</h2>${resource(s)}</div>
        ${s.baseRecovery?openSheet('journey-recovery-sheet','内訳'):''}
      </section>
      ${s.baseRecovery?sheet('journey-recovery-sheet','回復の内訳',baseRecoverySummary(s)):''}
      ${btn('死霊の編成を整える',{kind:'OPEN_ROSTER'})}
    </div>`;
  }
  return {battleStatus,skillList,skillDetail,targetChoice,actionLog,battleHistory,battleResult,battleFooter,journeyResult};
}
