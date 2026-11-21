const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium,webkit} = require('@playwright/test');

async function run() {
  const [input,output]=process.argv.slice(2,4).map(p=>path.resolve(p));
  const engine=process.argv[4]||'chromium';
  await fs.mkdir(output);
  const R=await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
  const browser=await ({chromium,webkit}[engine]).launch();
  const checks=[],layouts=[],errors=[],runs=[];
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(pathToFileURL(path.join(input,'cycle-prototype.html')).href);
    await page.waitForFunction(()=>window.cyclePrototype);
    const frame=page.locator('#prototype-frame');
    const button=(kind,value)=>frame.locator(`button[data-input*='"kind":"${kind}"']${value?`[data-input*='${value}']`:''}`).first();
    const snap=()=>page.evaluate(()=>window.cyclePrototype.snapshot());
    const record=()=>page.evaluate(()=>window.cyclePrototype.reproduction());
    const tap=async(kind,value)=>{await button(kind,value).tap();assert.equal((await snap()).error,'');};
    const view=target=>page.waitForFunction(target=>window.cyclePrototype.snapshot().view===target,target);
    const waitTurn=()=>page.waitForFunction(()=>window.cyclePrototype.snapshot().battle?.phase!=='AUTO_PENDING');
    const test=async(name,fn)=>{await fn();checks.push(name);console.log(name);};
    const measure=async(name,width,height)=>{
      await page.setViewportSize({width,height});
      const metrics=await frame.evaluate((el,name)=>{
        const main=el.querySelector('main'),footer=el.querySelector('footer');
        const visible=[...main.querySelectorAll('button'),...footer.querySelectorAll('button')].filter(el=>el.getClientRects().length);
        return {name,width:el.clientWidth,height:el.clientHeight,bodyHeight:main.clientHeight,contentHeight:main.scrollHeight,
          scrollNeeded:main.scrollHeight>main.clientHeight+1,scrollX:main.scrollWidth>main.clientWidth+1,
          footerVisible:footer.getBoundingClientRect().bottom<=el.getBoundingClientRect().bottom+1,
          shortControls:visible.filter(btn=>btn.getBoundingClientRect().height<43.9).length};
      },name);
      layouts.push(metrics);
      await frame.screenshot({path:path.join(output,name+'.png')});
      assert(!metrics.scrollNeeded&&!metrics.scrollX&&metrics.footerVisible&&!metrics.shortControls,JSON.stringify(metrics));
    };
    const enter=async(id,fromTitle)=>{
      if(fromTitle){await tap('OPEN_PROLOGUE');await tap('CONFIRM_PURPOSE');}
      else await tap('OPEN_MAP');
      await tap('SELECT_SITE','D1_ENTRY');await tap('DEPART');await tap('ENCOUNTER',id);
      await view('BATTLE');await waitTurn();
    };
    const win=async()=>{
      for(let n=0;(await snap()).battle;n++) {
        assert(n<40);
        await tap('ACT','NRA_HERO_ATTACK');await waitTurn();
      }
      assert.equal((await snap()).lastBattle.outcome,'VICTORY');
    };
    await test('basic-action-advances-automatically-with-fixed-visible-commands',async()=>{
      await enter('NBO_ENCOUNTER_FIRST',true);
      assert.match(await frame.locator('.cycle-combat-turn').textContent(),/主人公の手番/);
      assert(await frame.locator('.cycle-combat-forecast').isVisible());
      await measure('battle-320',320,568);
      const before=await snap();
      const afterTap=await button('ACT','NRA_HERO_ATTACK').evaluate(el=>{
        el.click();
        return {phase:window.cyclePrototype.snapshot().battle.phase,
          disabled:[...document.querySelectorAll('#prototype-frame footer button')].map(b=>b.disabled)};
      });
      assert.equal(afterTap.phase,'AUTO_PENDING');
      assert.deepEqual(afterTap.disabled,[true,true,true,true]);
      await waitTurn();
      const after=await snap();
      assert.equal(after.battle.phase,'WAITING_INPUT');
      assert(after.battle.actionCount>before.battle.actionCount);
      assert((await record()).trace.some(t=>t.source==='AUTOMATIC'&&t.input?.operation?.kind==='ADVANCE'));
      assert(await frame.locator('.cycle-combat-latest').isVisible());
      await measure('battle-390',390,844);
    });
    await test('reading-a-skill-and-its-target-does-not-advance-the-turn',async()=>{
      const before=await snap();
      await tap('BATTLE_PANEL','SKILLS');
      await tap('SELECT_ABILITY','NRA_BIND');
      await view('TARGET');
      const target=await snap();
      assert(target.battle.selection.targetId);
      assert.equal(target.battle.phase,'WAITING_INPUT');
      assert.equal(target.revision,before.revision);
      assert.equal(target.simulation.worldTick,before.simulation.worldTick);
      await tap('BACK');
      await tap('BACK');
      await view('BATTLE');
      assert.equal((await snap()).revision,before.revision);
      await win();
    });
    await test('loot-and-body-choice-fit-and-claim-once-then-return-to-the-field',async()=>{
      const before=await snap();
      assert(before.pendingBody);
      assert.match(await frame.locator('.cycle-body-options').textContent(),/試作では.+成功/);
      assert.match(await button('CHOOSE_BODY','ACQUIRE').textContent(),/試みる/);
      assert((await frame.locator('.cycle-compact-loot').textContent()).includes(before.lastBattle.drops[0].item.name));
      await measure('victory-390',390,844);await measure('victory-320',320,568);
      await frame.locator('[data-field-sheet="combat-loot-sheet"]').tap();
      const sheet=frame.getByRole('dialog',{name:'戦利品'});
      await sheet.getByRole('button',{name:'閉じる'}).tap();
      assert.equal((await snap()).revision,before.revision);
      await button('CHOOSE_BODY','ACQUIRE').evaluate(el=>{el.click();el.click();});
      await view('FIELD');
      const after=await snap();
      assert.equal(after.site.id,before.site.id);
      assert.equal(after.owned.length,before.owned.length+1);
      assert.match(after.notice,/が死霊になった/);
      assert.deepEqual(after.wallet,before.wallet);
      assert.equal((await record()).trace.filter(t=>t.input?.operation?.kind==='ACQUIRE').length,1);
      await tap('RETURN_CONFIRM');await tap('RETURN');await view('JOURNEY_RESULT');
      const home=await snap();
      assert.equal(home.site.id,'B0');
      assert.deepEqual(home.wallet,after.wallet);
      await measure('journey-320',320,568);
      await frame.locator('[data-field-sheet="combat-loot-sheet"]').tap();
      await frame.getByRole('button',{name:'武具を比べる'}).tap();
      assert.equal((await snap()).error,'');
      assert.equal((await snap()).selectedItem.id,before.lastBattle.drops[0].item.id);
      await tap('BACK');await view('JOURNEY_RESULT');
      assert.equal((await snap()).revision,home.revision);
      runs.push({record:await record(),snapshot:await snap()});
    });
    await test('full-roster-leaves-loot-visible-and-material-choice-legal',async()=>{
      await page.setViewportSize({width:390,height:844});
      await page.locator('.prototype-review summary').click();
      await page.locator('#prototype-roster').selectOption('12');
      await page.locator('#prototype-reset').click();
      await page.locator('.prototype-review summary').click();
      await enter('NBO_ENCOUNTER_WOLF_REVISIT',false);
      await win();
      const result=await snap();
      assert(result.pendingBody.full);
      assert(await button('CHOOSE_BODY','ACQUIRE').isDisabled());
      await measure('full-320',320,568);
      await tap('CHOOSE_BODY','MATERIAL');await view('FIELD');
      const field=await snap();
      assert.equal(field.owned.length,12);
      assert.equal(field.wallet.col,result.wallet.col);
      assert(field.wallet.researchRemnants>result.wallet.researchRemnants);
      assert.match(field.notice,/素材を採った/);
      runs.push({record:await record(),snapshot:field});
    });
    await test('both-browser-runs-replay-as-existing-canonical-commands',async()=>{
      for(const {record,snapshot} of runs) {
        let game=R.createNecromanceGame(record.runtimeInitialInput);
        for(const t of record.trace.filter(t=>t.input?.operation)){
          game=R.applyNecromanceCommand(game,t.input).save;
          assert.equal(game.revision,t.resultRevision);
        }
        assert.deepEqual(game.inventory.wallet,snapshot.wallet);
        assert.deepEqual(game.ownership.ownedIds,snapshot.owned.map(unit=>unit.individualId));
        assert.equal(game.world.tick,snapshot.simulation.worldTick);
        assert.equal(record.normalSaveCreated,false);
      }
      assert.deepEqual(errors,[]);
    });
    await fs.writeFile(path.join(output,'combat-results-check.json'),JSON.stringify({passed:true,engine,checks,layouts,runs,errors})+'\n');
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
