export type BattleRect=readonly[number,number,number,number];
/** Draw a visual layer through battlefield exclusions; opaque actors and HUD never inherit its glow. */
export function drawBattleEffect(ctx:CanvasRenderingContext2D,image:CanvasImageSource,x:number,y:number,width:number,height:number,protectedRects:BattleRect[],alpha=1){
 ctx.save();for(const [rx,ry,rw,rh]of protectedRects){ctx.beginPath();ctx.rect(-4096,-4096,8192,8192);ctx.rect(rx,ry,rw,rh);ctx.clip('evenodd');}ctx.globalAlpha*=alpha;ctx.drawImage(image,x,y,width,height);ctx.restore();
}
/** Find an empty number lane below a hit, avoiding faces, status rails and other numbers. */
export function battleNumberPoint(preferred:readonly[number,number],width:number,height:number,rects:BattleRect[]):[number,number]{
 const x=Math.max(4,Math.min(380-width,preferred[0])),y=preferred[1],overlaps=(px:number,py:number)=>rects.some(([rx,ry,rw,rh])=>px<rx+rw+3&&px+width>rx-3&&py-height<ry+rh+3&&py+3>ry-3);
 for(const dy of [0,18,-18,36,-36,54,-54,72,-72,90,-90])for(const dx of [0,-width-8,width+8]){const px=Math.max(4,Math.min(380-width,x+dx)),py=Math.max(height+4,y+dy);if(!overlaps(px,py))return[px,py];}return[x,Math.max(height+4,y)];
}
