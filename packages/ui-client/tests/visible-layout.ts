import {expect} from '@playwright/test';
import type {Page} from '@playwright/test';

// Inspect actual visible controls using ordinary scroll; clipped and covered targets fail.
export async function visibleLayout(page:Page) {
  const stage=page.locator('[data-opening-stage]');
  const controls=page.locator('#nb-opening button:visible, #nb-opening select:visible');
  const count=await controls.count();
  let minWidth=Infinity,minHeight=Infinity;
  for(let i=0;i<count;i++){
    const control=controls.nth(i);await control.scrollIntoViewIfNeeded();
    const target=await control.evaluate(el=>{
      const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      return {width:r.width,height:r.height,reachable:x>=0&&x<=innerWidth&&y>=0&&y<=innerHeight&&el.contains(document.elementFromPoint(x,y))};
    });
    expect(target.reachable,await control.evaluate(el=>el.outerHTML.slice(0,180))).toBe(true);
    expect(target.width).toBeGreaterThanOrEqual(44);expect(target.height).toBeGreaterThanOrEqual(44);
    minWidth=Math.min(minWidth,target.width);minHeight=Math.min(minHeight,target.height);
  }
  const bottom=await stage.evaluate(el=>{el.scrollTop=el.scrollHeight;return {reached:Math.abs(el.scrollHeight-el.clientHeight-el.scrollTop)<=1,scrollable:['auto','scroll'].includes(getComputedStyle(el).overflowY)};});
  expect(bottom.reached).toBe(true);
  await stage.evaluate(el=>{el.scrollTop=0;});
  return {controlsReachable:count,visibleControls:count,minWidth,minHeight,scrollBottomReachable:bottom.reached,scrollable:bottom.scrollable};
}
