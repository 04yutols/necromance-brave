const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium,webkit} = require('@playwright/test');

async function run() {
  const [input, output] = process.argv.slice(2,4).map(p=>path.resolve(p));
  const engine = process.argv[4] || 'chromium';
  await fs.mkdir(output);
  const browser = await ({chromium,webkit}[engine]).launch();
  const checks=[], layouts=[], errors=[];
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(pathToFileURL(path.join(input,'cycle-prototype.html')).href);
    await page.waitForFunction(()=>window.cyclePrototype);
    const frame=page.locator('#prototype-frame');
    const button=(kind,value)=>frame.locator(`button[data-input*='"kind":"${kind}"']${value?`[data-input*='${value}']`:''}`).first();
    const snap=()=>page.evaluate(()=>window.cyclePrototype.snapshot());
    const trace=()=>page.evaluate(()=>window.cyclePrototype.trace());
    const tap=(kind,value)=>button(kind,value).tap();
    const view=target=>page.waitForFunction(target=>window.cyclePrototype.snapshot().view===target,target);
    const test=async(id,fn)=>{await fn();checks.push(id);console.log(id);};
    const walk=async id=>{
      await tap('FIELD_WALK',id);
      await page.waitForFunction(id=>window.cyclePrototype.snapshot().site.id===id,id);
    };
    const enter=async()=>{
      await tap('OPEN_PROLOGUE');await tap('CONFIRM_PURPOSE');
      await tap('SELECT_SITE','D1_ENTRY');await tap('DEPART');await view('FIELD');
    };
    const battleInputs=entries=>entries.filter(t=>t.input?.operation?.kind==='OPENING_ENCOUNTER');
    const measure=async (name,width,height)=>{
      await page.setViewportSize({width,height});
      const values=await frame.evaluate((el,name)=>{
        const main=el.querySelector('main');
        const footer=el.querySelector('footer');
        const area=main.getBoundingClientRect();
        const location=main.querySelector('h1').getBoundingClientRect();
        const hp=main.querySelector('.cycle-field-resources').getBoundingClientRect();
        const controls=[...main.querySelectorAll('[data-walk-target]')];
        const visible=[location,hp,...controls.map(x=>x.getBoundingClientRect())]
          .every(bounds=>bounds.top>=area.top-1&&bounds.bottom<=area.bottom+1&&bounds.left>=area.left-1&&bounds.right<=area.right+1);
        return {name,width:el.clientWidth,mainHeight:main.clientHeight,scrollNeeded:main.scrollHeight>main.clientHeight+1,visible,
          visibleFooter:footer.getBoundingClientRect().bottom<=el.getBoundingClientRect().bottom+1,
          shortActions:[...controls,...footer.querySelectorAll('button')].filter(x=>x.getBoundingClientRect().height<43.9).length};
      },name);
      assert(values.visible&&values.visibleFooter&&!values.scrollNeeded&&!values.shortActions,JSON.stringify(values));
      layouts.push(values);
      await frame.screenshot({path:path.join(output,name+'.png')});
    };
    await test('same-screen-map-and-notebook-keep-field-state-and-focus',async()=>{
      await enter();
      const old=await snap();
      const map=frame.getByRole('button',{name:'地図',exact:true});
      await map.tap();
      const mapSheet=frame.getByRole('dialog',{name:'街道の地図'});
      assert(await mapSheet.isVisible());
      assert(await mapSheet.getByRole('img',{name:/現在地 王都の入口/}).isVisible());
      assert.equal((await snap()).view,'FIELD');
      await mapSheet.getByRole('button',{name:'閉じる'}).tap();
      assert(!(await mapSheet.isVisible()));
      assert(await map.evaluate(el=>document.activeElement===el));
      await frame.getByRole('button',{name:'手帳',exact:true}).tap();
      const notebook=frame.getByRole('dialog',{name:'手帳'});
      assert(await notebook.getByRole('button',{name:'補給・携行薬'}).isVisible());
      assert(await notebook.getByRole('button',{name:'旅の記録'}).isVisible());
      await notebook.getByRole('button',{name:'閉じる'}).tap();
      assert.equal((await snap()).revision,old.revision);
      assert.equal((await snap()).simulation.worldTick,old.simulation.worldTick);
    });
    await test('empty-ground-is-safe-and-explicit-battle-starts-once-without-a-confirmation-view',async()=>{
      const sprite=button('ENCOUNTER','NBO_ENCOUNTER_FIRST').locator('img');
      assert.match(await button('ENCOUNTER').textContent(),/と戦う/);
      const ground=await frame.locator('[data-walk-ground]').boundingBox();
      await page.touchscreen.tap(ground.x+ground.width*.52,ground.y+ground.height*.9);
      assert.equal(battleInputs(await trace()).length,0);
      await sprite.evaluate(image=>{
        image.click();image.click();
      });
      await view('BATTLE');
      assert.equal(await button('START_BATTLE').count(),0);
      assert.equal(battleInputs(await trace()).length,1);
      assert(!(await trace()).some(t=>t.view==='ENCOUNTER_CONFIRM'));
      for(let n=0;(await snap()).battle;n++){
        assert(n<40);
        await tap('ACT','NRA_HERO_ATTACK');
        await page.waitForFunction(()=>window.cyclePrototype.snapshot().battle?.phase!=='AUTO_PENDING');
      }
      assert.equal((await snap()).lastBattle.outcome,'VICTORY');
      await tap('CHOOSE_BODY','ACQUIRE');
      assert.equal((await snap()).site.id,'D1_ENTRY');
      assert.equal((await snap()).view,'FIELD');
    });
    await test('the-field-and-its-actions-fit-without-scrolling-and-retreat-from-a-side-path-still-works',async()=>{
      await walk('D1_SAFE');
      await frame.getByRole('button',{name:'手帳',exact:true}).tap();
      const notebook=frame.getByRole('dialog',{name:'手帳'});
      assert(await notebook.getByRole('button',{name:'ここで手当てする'}).isVisible());
      assert(await notebook.getByRole('button',{name:'死霊の編成'}).isVisible());
      await notebook.getByRole('button',{name:'閉じる'}).tap();
      await walk('D1_STREET');
      const before=await snap();
      await tap('INVESTIGATE','SURVEY_STREET');
      await page.waitForFunction(revision=>window.cyclePrototype.snapshot().revision===revision+1,before.revision);
      assert.equal(await frame.locator('[data-walk-target="route"]').count(),4);
      await measure('fork-390',390,844);
      await measure('fork-320',320,568);
      await walk('D1_SIDE_WISP');
      assert.equal(battleInputs(await trace()).length,1);
      await walk('D1_STREET');
      await tap('RETURN_CONFIRM');await tap('RETURN');await view('JOURNEY_RESULT');
      assert.equal((await snap()).site.id,'B0');
      assert.equal((await snap()).hero.resource.hp,(await snap()).hero.stats.maxHp);
    });
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(output,'field-feedback-check.json'),JSON.stringify({passed:true,engine,checks,layouts,errors})+'\n');
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
