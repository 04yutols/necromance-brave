import {CardinalBattleLighting,type BattleLightRecipe,type BattleLightLayout,type BattleLightFrame} from '@necromance/cardinal-engine';
import {drawBattleEffect,type BattleRect} from './BattleReadability.js';
/** One capped composite below bodies. Overlapping four target pools never exceed its alpha budget. */
export class BattleEnvironmentLight {
 private layer?:OffscreenCanvas;
 draw(ctx:CanvasRenderingContext2D,height:number,recipe:BattleLightRecipe,time:number,layout:BattleLightLayout,protectedRects:BattleRect[]):BattleLightFrame {
  const frame=CardinalBattleLighting.frame(recipe,time,layout);if(!frame.pools.length)return frame;
  const lightHeight=Math.ceil(height/2);if(!this.layer||this.layer.height!==lightHeight)this.layer=new OffscreenCanvas(192,lightHeight);const c=this.layer.getContext('2d')!;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,192,lightHeight);c.setTransform(.5,0,0,.5,0,0);
  for(const pool of frame.pools){
   const[rx,ry]=pool.radius;c.save();c.beginPath();c.rect(0,pool.surface==='FLOOR'?layout.horizon:0,384,pool.surface==='FLOOR'?height-layout.horizon:layout.horizon);c.clip();c.translate(pool.point[0],pool.point[1]);c.scale(rx,ry);
   const g=c.createRadialGradient(0,0,0,0,0,1),alpha=Math.round(Math.min(1,pool.strength)*255).toString(16).padStart(2,'0');g.addColorStop(0,frame.color+alpha);g.addColorStop(.5,frame.color+Math.round(pool.strength*90).toString(16).padStart(2,'0'));g.addColorStop(1,frame.color+'00');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  ctx.save();ctx.globalCompositeOperation=frame.blend;drawBattleEffect(ctx,this.layer,0,0,384,height,protectedRects,frame.opacity);ctx.restore();return frame;
 }
}
