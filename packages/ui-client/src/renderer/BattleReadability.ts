export type BattleRect=readonly[number,number,number,number];
export const BATTLE_FACE_PROTECTION_VERSION='battle-face-protection-1';
/** Projected head anchors move with the same transform as the rendered body. */
export function battleActorFaceRect(head:readonly[number,number],scale:number):BattleRect{return[head[0]-23*scale,head[1]-45*scale,42*scale,43*scale];}
/** Number exclusion only: contact sparks may still meet the enemy's face. */
export function battleEnemyFaceRect(face:readonly[number,number],scale:number):BattleRect{return[face[0]-24*scale,face[1]-22*scale,48*scale,44*scale];}
/** Draw a visual layer through battlefield exclusions; opaque actors and HUD never inherit its glow. */
export function drawBattleEffect(ctx:CanvasRenderingContext2D,image:CanvasImageSource,x:number,y:number,width:number,height:number,protectedRects:BattleRect[],alpha=1){
 ctx.save();for(const [rx,ry,rw,rh]of protectedRects){ctx.beginPath();ctx.rect(-4096,-4096,8192,8192);ctx.rect(rx,ry,rw,rh);ctx.clip('evenodd');}ctx.globalAlpha*=alpha;ctx.drawImage(image,x,y,width,height);ctx.restore();
}
/** Find an empty number lane below a hit, avoiding faces, status rails and other numbers. */
export function battleNumberPoint(preferred:readonly[number,number],width:number,height:number,rects:BattleRect[]):[number,number]{
 const x=Math.max(4,Math.min(380-width,preferred[0])),y=preferred[1],overlaps=(px:number,py:number)=>rects.some(([rx,ry,rw,rh])=>px<rx+rw+3&&px+width>rx-3&&py-height<ry+rh+3&&py+3>ry-3);
 for(const dy of [0,18,-18,36,-36,54,-54,72,-72,90,-90])for(const dx of [0,-width-8,width+8]){const px=Math.max(4,Math.min(380-width,x+dx)),py=Math.max(height+4,y+dy);if(!overlaps(px,py))return[px,py];}return[x,Math.max(height+4,y)];
}
