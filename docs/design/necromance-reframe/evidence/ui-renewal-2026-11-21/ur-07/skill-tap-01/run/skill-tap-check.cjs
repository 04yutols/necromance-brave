const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium,webkit} = require('@playwright/test');

async function run() {
  const [input,output] = process.argv.slice(2,4).map(p=>path.resolve(p));
  const engine = process.argv[4];
  await fs.mkdir(output);
  const browser = await {chromium,webkit}[engine].launch();
  try {
    const page = await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const errors=[], checks=[], layouts=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(pathToFileURL(path.join(input,'cycle-prototype.html')).href);
    await page.waitForFunction(()=>window.cyclePrototype);
    const frame=page.locator('#prototype-frame');
    const panel=frame.locator('#cycle-combat-panel');
    const snap=()=>page.evaluate(()=>window.cyclePrototype.snapshot());
    const sent=()=>page.evaluate(()=>window.cyclePrototype.trace().filter(t=>t.source==='USER'&&t.input?.operation?.kind==='ACT_TACTICAL').map(t=>t.input.operation));
    const button=(kind,value='')=>frame.locator(`button[data-input*='"kind":"${kind}"']${value?`[data-input*='${value}']`:''}`).first();
    const tap=async (kind,value)=>{await button(kind,value).tap();assert.equal((await snap()).error,'');};
    const waitTurn=()=>page.waitForFunction(()=>window.cyclePrototype.snapshot().battle?.phase==='WAITING_INPUT');
    const noAction=async before=>{
      const after=await snap();
      assert.equal(after.revision,before.revision);
      assert.deepEqual(after.simulation,before.simulation);
      assert.deepEqual(after.hero.resource,before.hero.resource);
    };
    async function capture(name) {
      const metrics=await frame.evaluate((el,name)=>{
        const scene=el.querySelector('.cycle-battle-scene'), box=el.querySelector('#cycle-combat-panel');
        const button=box.querySelector('.cycle-skill-option button'), details=box.querySelector('.cycle-skill-option button:last-child');
        const visible=node=>{const area=node.getBoundingClientRect(),frame=el.getBoundingClientRect();return area.height>0&&area.top>=frame.top-1&&area.bottom<=frame.bottom+1;};
        return {name,scene:visible(scene),panel:visible(box),horizontalOverflow:box.scrollWidth>box.clientWidth+1,
          separateTapTargets:button&&details?button!==details&&button.getBoundingClientRect().right<details.getBoundingClientRect().left
            &&details.getBoundingClientRect().width>=44&&button.getBoundingClientRect().height>=44:null};
      },name);
      assert(metrics.scene&&metrics.panel&&!metrics.horizontalOverflow,JSON.stringify(metrics));
      assert.notEqual(metrics.separateTapTargets,false);
      layouts.push(metrics);
      await frame.screenshot({path:path.join(output,name+'.png')});
    }
    async function enter(encounter,first) {
      if(first){await tap('OPEN_PROLOGUE');await tap('CONFIRM_PURPOSE');}
      else await tap('OPEN_MAP');
      await tap('SELECT_SITE','D1_ENTRY');
      await tap('DEPART');
      await tap('ENCOUNTER',encounter);
      await waitTurn();
    }

    await enter('NBO_ENCOUNTER_FIRST',true);
    const first=await snap();
    const bind=first.battle.abilities.find(a=>a.id==='NRA_BIND');
    await frame.locator('.cycle-battle-scene').evaluate(el=>{window.initialBattleScene=el;});
    await tap('BATTLE_PANEL','SKILLS');
    assert.match(await button('USE_SKILL','NRA_BIND').textContent(),new RegExp(bind.name+'を使う.+'+bind.sp+' SP'));
    await capture('quick-320');
    await frame.getByRole('button',{name:bind.name+'の詳細',exact:true}).tap();
    assert.equal((await snap()).view,'SKILL_DETAIL');
    assert((await panel.textContent()).includes(bind.description));
    assert((await panel.textContent()).includes('敵の行動を遅らせ'));
    assert((await panel.textContent()).includes(first.battle.enemyLabel));
    assert(await frame.locator('.cycle-battle-scene').evaluate(el=>el===window.initialBattleScene));
    assert.deepEqual(await sent(),[]);
    await noAction(first);
    await capture('detail-320');
    await tap('BACK');
    assert.equal((await snap()).view,'SKILLS');
    await noAction(first);
    checks.push('details-are-discoverable-and-read-only-on-the-same-battlefield');

    await page.setViewportSize({width:390,height:844});
    await capture('quick-390');
    await page.setViewportSize({width:320,height:568});
    await tap('SUSPEND_SESSION');
    await frame.locator('#cycle-text-scale').selectOption('2');
    await tap('RESUME_SESSION');
    await capture('quick-320-text200');
    await tap('INSPECT_SKILL','NRA_BIND');
    await capture('detail-320-text200');
    await tap('SUSPEND_SESSION');
    await frame.locator('#cycle-text-scale').selectOption('1');
    await tap('RESUME_SESSION');
    await tap('BACK');
    checks.push('use-and-details-remain-separate-at-200-percent-text');
    await button('USE_SKILL','NRA_BIND').evaluate(el=>{el.click();el.click();});
    await waitTurn();
    assert.equal((await snap()).view,'BATTLE');
    assert.deepEqual(await sent(),[{kind:'ACT_TACTICAL',abilityId:bind.id,targetId:first.battle.enemyId,directive:null,policyChanges:{}}]);
    checks.push('one-press-casts-the-unique-target-and-resolves-once-without-a-confirmation');
    for(let turns=0;(await snap()).view==='BATTLE';turns++){
      assert(turns<30);
      await tap('ACT','NRA_HERO_ATTACK');
      await page.waitForFunction(()=>window.cyclePrototype.snapshot().battle?.phase!=='AUTO_PENDING');
    }
    const victory=await snap();
    assert.equal(victory.lastBattle.outcome,'VICTORY');
    await tap('CHOOSE_BODY','ACQUIRE');
    assert.equal((await snap()).wallet.col,victory.wallet.col);
    await tap('RETURN_CONFIRM');
    await tap('RETURN');
    assert.equal((await snap()).view,'JOURNEY_RESULT');
    await frame.locator('[data-field-sheet="combat-loot-sheet"]').tap();
    await frame.getByRole('button',{name:'武具を比べる'}).tap();
    assert.equal((await snap()).selectedItem.id,victory.lastBattle.drops[0].item.id);
    await tap('BACK');
    checks.push('victory-body-choice-and-return-keep-the-existing-rewards');

    await page.locator('.prototype-review summary').click();
    await page.locator('#prototype-roster').selectOption('1');
    await page.locator('#prototype-reset').click();
    await page.locator('.prototype-review summary').click();
    await tap('OPEN_GROWTH');
    await tap('GROWTH_TAB','LEARN');
    await tap('TRAIN','HERO');
    await tap('GROWTH_TAB','LOADOUT');
    await tap('CHOOSE_LOADOUT','NRA_HERO_GUARD');
    await tap('CONFIRM_LOADOUT');
    await tap('APPLY_LOADOUT');
    await tap('BACK');
    await enter('NBO_ENCOUNTER_WOLF_REVISIT',false);
    const party=await snap();
    const guard=party.battle.abilities.find(a=>a.id==='NRA_HERO_GUARD');
    assert(guard.targets.length>1);
    await tap('BATTLE_PANEL','SKILLS');
    assert.equal(await button('SELECT_ABILITY','NRA_HERO_BREAK').isDisabled(),true);
    await tap('INSPECT_SKILL','NRA_HERO_BREAK');
    assert.match(await panel.textContent(),/使う技にセットされていません/);
    await tap('BACK');
    await tap('SELECT_ABILITY','NRA_HERO_GUARD');
    assert.equal((await snap()).battle.selection.targetId,null);
    assert(await button('ACT').isDisabled());
    const ally=guard.targets.find(target=>target.role==='UNDEAD');
    await tap('SELECT_TARGET',ally.id);
    assert.equal(await frame.locator('.is-targeted').getAttribute('data-battle-unit'),ally.id);
    await noAction(party);
    await capture('target-320');
    checks.push('multiple-targets-require-a-choice-and-unequipped-skills-cannot-be-cast');

    await tap('BACK');
    await tap('INSPECT_SKILL','NRA_HERO_DEFEND');
    await tap('SELECT_ABILITY','NRA_HERO_DEFEND');
    await tap('BATTLE_PANEL','DIRECTIVE');
    await tap('ATTACH_DIRECTIVE');
    await noAction(party);
    const draft=(await snap()).battle.selection;
    assert(draft.directive);
    assert.equal(draft.targetId,party.battle.heroId);
    const before=await sent();
    await tap('ACT');
    const after=await sent();
    assert.equal(after.length,before.length+1);
    assert.deepEqual(after.at(-1).directive,draft.directive);
    checks.push('details-can-deliberately-open-the-draft-for-one-undead-directive');

    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(output,'skill-tap-check.json'),JSON.stringify({passed:true,engine,checks,layouts,errors},null,2)+'\n');
    console.log(JSON.stringify({passed:true,engine,checks:checks.length}));
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
