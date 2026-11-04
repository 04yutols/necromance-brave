/** Shared upper-left illumination: diffuse cast, narrow contact, no contact for a hovering body. */
export function drawBattleShadow(ctx:CanvasRenderingContext2D,x:number,ground:number,radius:number,scale:number,options:{elevation?:number;floating?:boolean;opacity?:number;direction?:readonly[number,number]}={}){
 const lift=Math.max(0,options.elevation??0),floating=options.floating??false,fade=(options.opacity??1)*(floating?.65:1)*(1-Math.min(.5,lift/60));
 const width=radius*scale*(1-Math.min(.18,lift/140));
 ctx.save();ctx.globalAlpha*=fade;
 ctx.save();const direction=options.direction??[6,3];ctx.translate(x+direction[0]*scale,ground+direction[1]*scale);ctx.scale(1,.22);
 const shadow=ctx.createRadialGradient(0,0,0,0,0,Math.max(1,width));
 shadow.addColorStop(0,'#081015aa');shadow.addColorStop(.65,'#08101555');shadow.addColorStop(1,'#08101500');
 ctx.fillStyle=shadow;ctx.fillRect(-width,-width,width*2,width*2);ctx.restore();
 if(!floating&&lift<6){ctx.fillStyle='#07111499';ctx.beginPath();ctx.ellipse(x,ground+.5*scale,Math.max(2,width*.62),1.7*scale,0,0,Math.PI*2);ctx.fill();}
 ctx.restore();
}
