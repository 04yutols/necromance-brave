import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';
import { SeededPRNG } from '../prng/SeededPRNG.js';
import { PIXEL_WEAPONS, type PixelLayer, type PixelWeapon, type PixelWeaponLayer } from './CardinalPixelPilot.js';

export const STUDIO_POSES = ['IDLE','ANTICIPATE','WINDUP','RELEASE','STRIKE','FOLLOWTHROUGH','RECOVER','SETTLE','GUARD','HURT'] as const;
export type StudioPose = typeof STUDIO_POSES[number];
export const STUDIO_ENEMY_POSES = ['IDLE','WINDUP','STRIKE','RECOVER','HURT'] as const;
export type StudioEnemyPose = typeof STUDIO_ENEMY_POSES[number];
export type StudioPoint = [number,number];
export interface StudioBody extends PixelLayer {
  x:number; y:number; grips:StudioPoint[]; rotation:StudioPoint;
  overlays:[number,number,number,number][]; weaponBehind:boolean; clothPixels:number[];
}
export interface StudioActor {
  role:'PLAYER'|'DPS'|'TANK'|'HEAL'; palette:number[][]; clothIndices:number[]; weapons:PixelWeapon[];
  rigs:Partial<Record<'ONE_HAND'|'TWO_HAND',Record<StudioPose,StudioBody>>>;
}
export interface StudioEnemy {
  skeleton:'SKEL_SLIME'|'SKEL_WOLF'|'SKEL_GOLEM'|'SKEL_KOBOLD'|'SKEL_INSECT'|'SKEL_WYVERN'|'SKEL_SKELETON'|'SKEL_WRAITH'|'SKEL_PLANT'|'SKEL_LIZARD'|'SKEL_ARMOR'|'SKEL_ASSASSIN'|'SKEL_DRAKE'|'SKEL_DEMON'; palette:number[][]; tintIndices:number[];
  poses:Record<StudioEnemyPose,PixelLayer & {x:number;y:number}>;
}
export interface StudioCatalog {
  version:'pixel-studio-assets-1'; width:256; height:224; ground:208;
  actors:Record<string,StudioActor>; enemies:Record<string,StudioEnemy>;
  weapons:{palette:number[][];layers:Record<PixelWeapon,PixelWeaponLayer>};
}
export interface StudioRecipe {
  version:'pixel-studio-1.0.0'; catalogDigest:string; seed:number;
  actor:string; enemy:string; weapon:PixelWeapon; subjectId:string; itemId:string; enemyId:string;
  cloth:number; gem:number; enemyTone:number; sparkSeed:number;
}
export interface StudioMotion {
  pose:StudioPose; index:number; elapsed:number; duration:number; impactAt:number; impactAge:number;
  lunge:number; ended:boolean;
}
type Surface={width:number;height:number;pixels:Uint8ClampedArray};
const surface=(width:number,height:number):Surface=>({width,height,pixels:new Uint8ClampedArray(width*height*4)});
const put=(s:Surface,x:number,y:number,c:ArrayLike<number>)=>{
  if(x>=0&&y>=0&&x<s.width&&y<s.height&&c[3])s.pixels.set(c,(y*s.width+x)*4);
};
const blit=(s:Surface,rgba:Uint8ClampedArray,width:number,x:number,y:number)=>{
  for(let i=0;i<rgba.length;i+=4)if(rgba[i+3])put(s,i/4%width+x,Math.floor(i/4/width)+y,rgba.subarray(i,i+4));
};
const durations:Record<PixelWeapon,readonly number[]>={
  SWORD_1H:[100,85,85,35,60,55,95,125],
  AXE_2H:[140,130,170,55,90,110,145,160],
  SCYTHE:[120,110,135,45,75,95,120,150]
};
const lunges:Record<PixelWeapon,readonly number[]>={
  SWORD_1H:[0,-2,-3,8,24,24,12,0],AXE_2H:[0,-2,-4,6,18,18,8,0],SCYTHE:[0,-2,-3,8,20,20,10,0]
};
const validIdentity=(id:string)=>typeof id==='string'&&id.length>0&&id.length<=512;
const rng=(seed:number,id:string,domain:string)=>{
  let h=2166136261;for(const c of `pixel-studio-1/${domain}/${id}`)h=Math.imul(h^c.codePointAt(0)!,16777619)>>>0;
  return new SeededPRNG(SeededPRNG.computeDeterministicSeed(seed,1,h));
};

/** Visual-only motion and parts. It never advances combat state or changes damage. */
export class CardinalPixelStudio {
  public static readonly version='pixel-studio-1.0.0' as const;
  private readonly catalog:StudioCatalog;
  private readonly pixelCache=new Map<string,Uint8ClampedArray>();
  private background?:Uint8ClampedArray;
  public readonly digest:string;
  public constructor(catalog:StudioCatalog){
    this.catalog=structuredClone(catalog);
    if(catalog.version!=='pixel-studio-assets-1'||catalog.width!==256||catalog.height!==224||catalog.ground!==208)throw new Error('Unsupported studio catalog');
    const palette=(p:number[][])=>{
      if(!Array.isArray(p)||p.length<2||p.length>256||p.some(c=>!Array.isArray(c)||c.length!==4||c.some(v=>!Number.isInteger(v)||v<0||v>255)||(c[3]!==0&&c[3]!==255))||p[0].some(v=>v!==0))throw new Error('Invalid studio palette');
    };
    const layer=(l:PixelLayer,p:number[][])=>{
      if(!l||!Number.isInteger(l.width)||!Number.isInteger(l.height)||l.width<1||l.height<1||l.width>256||l.height>224||l.pixels.length!==l.width*l.height||l.pixels.some(i=>!Number.isInteger(i)||i<0||i>=p.length))throw new Error('Invalid studio layer');
    };
    const point=(p:number[],w:number,h:number)=>Array.isArray(p)&&p.length===2&&p.every(Number.isInteger)&&p[0]>=0&&p[1]>=0&&p[0]<w&&p[1]<h;
    const material=(indices:number[],p:number[][])=>{if(!Array.isArray(indices)||indices.some(i=>!Number.isInteger(i)||i<1||i>=p.length))throw new Error('Invalid studio material mask');};
    if(!Object.keys(catalog.actors).length||!Object.keys(catalog.enemies).length)throw new Error('Empty studio catalog');
    for(const a of Object.values(catalog.actors)){
      palette(a.palette);material(a.clothIndices,a.palette);
      if(!['PLAYER','DPS','TANK','HEAL'].includes(a.role)||!a.weapons.length||a.weapons.some(w=>!PIXEL_WEAPONS.includes(w)))throw new Error('Invalid studio actor');
      for(const weapon of a.weapons){
        const two=weapon!=='SWORD_1H',rig=a.rigs[two?'TWO_HAND':'ONE_HAND'];if(!rig)throw new Error('Missing compatible grip rig');
        for(const pose of STUDIO_POSES){
          const b=rig[pose];layer(b,a.palette);
          if(!point([b.x,b.y],256,224)||b.x+b.width>256||b.y+b.height!==208||b.grips.length!==(two?2:1)||b.grips.some(p=>!point(p,256,224))||b.rotation.length!==2||!b.rotation.every(Number.isInteger)||Math.abs(b.rotation[0]**2+b.rotation[1]**2-1024**2)>4096)throw new Error('Invalid studio grip anchors');
          for(const r of b.overlays)if(r.length!==4||!r.every(Number.isInteger)||r[0]<0||r[1]<0||r[2]<1||r[3]<1||r[0]+r[2]>b.width||r[1]+r[3]>b.height)throw new Error('Invalid studio hand overlay');
          if(b.overlays.length!==b.grips.length)throw new Error('Missing studio hand overlay');
          if(!Array.isArray(b.clothPixels)||b.clothPixels.some(i=>!Number.isInteger(i)||i<0||i>=b.pixels.length)||typeof b.weaponBehind!=='boolean')throw new Error('Invalid studio cloth mask');
        }
      }
    }
    for(const e of Object.values(catalog.enemies)){
      palette(e.palette);material(e.tintIndices,e.palette);
      if(!['SKEL_SLIME','SKEL_WOLF','SKEL_GOLEM','SKEL_KOBOLD','SKEL_INSECT','SKEL_WYVERN','SKEL_SKELETON','SKEL_WRAITH','SKEL_PLANT','SKEL_LIZARD','SKEL_ARMOR','SKEL_ASSASSIN','SKEL_DRAKE','SKEL_DEMON'].includes(e.skeleton))throw new Error('Invalid studio enemy skeleton');
      for(const p of STUDIO_ENEMY_POSES){const l=e.poses[p];layer(l,e.palette);if(!point([l.x,l.y],256,224)||l.x+l.width>256||l.y+l.height!==208)throw new Error('Invalid enemy ground anchor');}
    }
    palette(catalog.weapons.palette);
    for(const w of PIXEL_WEAPONS){const l=catalog.weapons.layers[w];layer(l,catalog.weapons.palette);if(!point(l.pivot,l.width,l.height))throw new Error('Invalid studio weapon pivot');}
    this.digest=sha256(canonicalJson(this.catalog));
  }
  public get actorIds():string[]{return Object.keys(this.catalog.actors);}
  public get enemyIds():string[]{return Object.keys(this.catalog.enemies);}
  public supportedWeapons(actor:string):PixelWeapon[]{const a=this.catalog.actors[actor];if(!a)throw new RangeError('Unknown studio actor');return [...a.weapons];}

  public recipe(i:{seed:number;actor:string;enemy:string;weapon:PixelWeapon;subjectId:string;itemId:string;enemyId:string}):StudioRecipe{
    if(!Number.isInteger(i.seed)||i.seed<0||i.seed>0xffffffff||![i.subjectId,i.itemId,i.enemyId].every(validIdentity))throw new RangeError('Invalid studio identity');
    if(!Object.hasOwn(this.catalog.actors,i.actor)||!Object.hasOwn(this.catalog.enemies,i.enemy)||!this.supportedWeapons(i.actor).includes(i.weapon))throw new RangeError('Unsupported studio combination');
    return {version:CardinalPixelStudio.version,catalogDigest:this.digest,seed:i.seed,actor:i.actor,enemy:i.enemy,weapon:i.weapon,subjectId:i.subjectId,itemId:i.itemId,enemyId:i.enemyId,
      cloth:rng(i.seed,i.subjectId,'cloth').nextInt(0,2),gem:rng(i.seed,i.itemId,'gem').nextInt(0,2),enemyTone:rng(i.seed,i.enemyId,'enemy').nextInt(0,2),sparkSeed:rng(i.seed,i.itemId,'sparks').nextInt(0,0xffffffff)};
  }
  private validate(r:StudioRecipe):void{if(canonicalJson(r)!==canonicalJson(this.recipe(r)))throw new Error('Studio recipe version, asset digest or selections do not match');}
  private remember(key:string,pixels:Uint8ClampedArray):Uint8ClampedArray{
    if(this.pixelCache.size>=128)this.pixelCache.delete(this.pixelCache.keys().next().value!);
    this.pixelCache.set(key,pixels);return pixels;
  }
  public static sampleAttack(weapon:PixelWeapon,elapsed:number):StudioMotion{
    if(!PIXEL_WEAPONS.includes(weapon)||!Number.isSafeInteger(elapsed)||elapsed<0)throw new RangeError('Invalid studio motion time');
    const times=durations[weapon],duration=times.reduce((a,b)=>a+b,0),impactAt=times.slice(0,4).reduce((a,b)=>a+b,0);
    let start=0,index=0;while(index<times.length&&elapsed>=start+times[index]){start+=times[index];index++;}
    const ended=index===times.length;
    return {pose:ended?'IDLE':STUDIO_POSES[index],index:ended?0:index,elapsed,duration,impactAt,impactAge:elapsed-impactAt,lunge:ended?0:lunges[weapon][index],ended};
  }
  private body(r:StudioRecipe,p:StudioPose):StudioBody{return this.catalog.actors[r.actor].rigs[r.weapon==='SWORD_1H'?'ONE_HAND':'TWO_HAND']![p];}
  private color(p:number[][],i:number,kind:'cloth'|'gem'|'enemy',variant:number,mask?:number[]):number[]{
    const c=[...p[i]];if(!c[3]||!variant)return c;
    const[r,g,b]=c;
    if(kind==='cloth'&&mask?.includes(i)){
      const l=Math.max(r,g,b);return variant===1?[Math.round(l*.76),Math.round(l*.86),Math.round(l*.62),255]:[Math.round(l*.64),Math.round(l*.72),Math.round(l*.9),255];
    }
    if(kind==='gem'&&g>r*1.4&&b>r*1.4)return variant===1?[g,Math.round(g*.60),Math.round(g*.34),255]:[Math.round(g*.75),Math.round(g*.56),g,255];
    if(kind==='enemy'&&mask?.includes(i))return variant===1?[Math.round(g*.82),Math.round(g*.76),Math.round(b*.62),255]:[Math.round(g*.78),Math.round(g*.70),Math.round(Math.max(g,b)*.95),255];
    return c;
  }
  public renderActor(r:StudioRecipe,pose:StudioPose):Uint8ClampedArray{
    this.validate(r);if(!STUDIO_POSES.includes(pose))throw new RangeError('Unsupported studio pose');return new Uint8ClampedArray(this.actorPixels(r,pose));
  }
  private actorPixels(r:StudioRecipe,pose:StudioPose):Uint8ClampedArray{
    const key=`actor/${r.actor}/${r.weapon}/${r.cloth}/${r.gem}/${pose}`,cached=this.pixelCache.get(key);if(cached)return cached;
    const actor=this.catalog.actors[r.actor],b=this.body(r,pose),w=this.catalog.weapons.layers[r.weapon],out=surface(256,224);
    const cloth=new Set(b.clothPixels),bodyColor=(i:number)=>this.color(actor.palette,b.pixels[i],'cloth',cloth.has(i)?r.cloth:0,actor.clothIndices);
    const drawBody=()=>{for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++)put(out,b.x+x,b.y+y,bodyColor(y*b.width+x));};
    if(!b.weaponBehind)drawBody();
    const[cos,sin]=b.rotation,norm=cos*cos+sin*sin,[gx,gy]=b.grips[0];
    for(let y=0;y<224;y++)for(let x=0;x<256;x++){
      const dx=x-gx,dy=y-gy,sx=Math.round((cos*dx+sin*dy)*1024/norm+w.pivot[0]),sy=Math.round((-sin*dx+cos*dy)*1024/norm+w.pivot[1]);
      if(sx>=0&&sy>=0&&sx<w.width&&sy<w.height)put(out,x,y,this.color(this.catalog.weapons.palette,w.pixels[sy*w.width+sx],'gem',r.gem));
    }
    if(b.weaponBehind)drawBody();
    for(const[hx,hy,hw,hh]of b.overlays)for(let y=hy;y<hy+hh;y++)for(let x=hx;x<hx+hw;x++)put(out,b.x+x,b.y+y,bodyColor(y*b.width+x));
    return this.remember(key,out.pixels);
  }
  public renderEnemy(r:StudioRecipe,pose:StudioEnemyPose):Uint8ClampedArray{
    this.validate(r);if(!STUDIO_ENEMY_POSES.includes(pose))throw new RangeError('Unsupported enemy pose');return new Uint8ClampedArray(this.enemyPixels(r,pose));
  }
  private enemyPixels(r:StudioRecipe,pose:StudioEnemyPose):Uint8ClampedArray{
    const key=`enemy/${r.enemy}/${r.enemyTone}/${pose}`,cached=this.pixelCache.get(key);if(cached)return cached;
    const e=this.catalog.enemies[r.enemy],b=e.poses[pose],out=surface(256,224);
    for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++)put(out,b.x+x,b.y+y,this.color(e.palette,b.pixels[y*b.width+x],'enemy',r.enemyTone,e.tintIndices));
    return this.remember(key,out.pixels);
  }

  /** Eight short, indexed-color effect frames. Particles use a separate identity stream. */
  public renderEffect(r:StudioRecipe,age:number):Uint8ClampedArray{
    this.validate(r);if(!Number.isSafeInteger(age))throw new RangeError('Invalid effect time');return new Uint8ClampedArray(this.effectPixels(r,age));
  }
  private effectPixels(r:StudioRecipe,age:number):Uint8ClampedArray{
    const frame=Math.floor(age/32),key=frame<0||frame>7?'effect/empty':`effect/${r.actor}/${r.weapon}/${r.sparkSeed}/${frame}`,cached=this.pixelCache.get(key);if(cached)return cached;
    const out=surface(256,224);if(frame<0||frame>7)return this.remember(key,out.pixels);
    const colors=r.weapon==='AXE_2H'?[[255,240,200,255],[229,159,88,255],[143,74,48,255]]:r.weapon==='SCYTHE'?[[230,255,241,255],[116,211,194,255],[48,125,128,255]]:[[255,247,216,255],[157,207,217,255],[76,127,155,255]];
    const b=this.body(r,'STRIKE'),g=b.grips[0];
    const arc:StudioPoint[]=r.weapon==='AXE_2H'?[[8,-65],[23,-51],[37,-34],[48,-16],[56,4],[61,25]]:r.weapon==='SCYTHE'?[[-30,-64],[-5,-70],[22,-67],[49,-55],[74,-38],[91,-15],[95,10],[85,32],[61,47],[34,54],[8,55]]:[[-10,-52],[3,-53],[17,-50],[29,-43],[40,-34],[48,-23],[53,-9],[54,5],[51,18],[45,29],[35,38],[23,44],[9,47]];
    const dot=(x:number,y:number,radius:number,color:number[])=>{for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++)if(dx*dx+dy*dy<=radius*radius+1)put(out,x+dx,y+dy,color);};
    const line=(a:StudioPoint,b:StudioPoint,radius:number,color:number[])=>{
      let[x,y]=a;const dx=Math.abs(b[0]-x),sx=x<b[0]?1:-1,dy=-Math.abs(b[1]-y),sy=y<b[1]?1:-1;let error=dx+dy;
      while(true){dot(x,y,radius,color);if(x===b[0]&&y===b[1])break;const e=2*error;if(e>=dy){error+=dy;x+=sx;}if(e<=dx){error+=dx;y+=sy;}}
    };
    const last=arc.length-1,end=Math.min(last,Math.ceil((frame+2)*last/4)),start=Math.min(last-1,Math.max(0,Math.floor((frame-2)*last/6))),radius=r.weapon==='SWORD_1H'?(frame<3?1:0):(frame<3?2:frame<5?1:0);
    for(let i=start;i<end;i++){
      const a:StudioPoint=[g[0]+arc[i][0],g[1]+arc[i][1]],p:StudioPoint=[g[0]+arc[i+1][0],g[1]+arc[i+1][1]];
      const taper=Math.max(0,radius-(i===start||i===end-1?1:0));
      if(r.weapon==='SCYTHE'&&frame<4)line([a[0]-4,a[1]+3],[p[0]-4,p[1]+3],0,colors[2]);
      line(a,p,taper+1,colors[2]);line(a,p,taper,colors[frame<5?1:2]);if(frame<4&&i>start)line(a,p,0,colors[0]);
    }
    const random=new SeededPRNG(r.sparkSeed),origin:StudioPoint=[Math.min(r.weapon==='SCYTHE'?228:205,g[0]+(r.weapon==='SCYTHE'?95:63)),g[1]+(r.weapon==='SCYTHE'?10:1)];
    if(r.weapon==='AXE_2H'&&frame<4){
      const size=[5,9,6,3][frame];
      line([origin[0]-size,origin[1]],[origin[0]+size,origin[1]],1,colors[1]);line([origin[0],origin[1]-size],[origin[0],origin[1]+size],1,colors[1]);
      line([origin[0]-size,origin[1]-size],[origin[0]+size,origin[1]+size],0,colors[0]);line([origin[0]+size,origin[1]-size],[origin[0]-size,origin[1]+size],0,colors[0]);dot(origin[0],origin[1],2,colors[0]);
    }
    for(let i=0;i<(r.weapon==='AXE_2H'?7:r.weapon==='SCYTHE'?3:4);i++){
      const vx=random.nextInt(r.weapon==='SCYTHE'?1:2,r.weapon==='SCYTHE'?3:6),vy=random.nextInt(-4,3),distance=frame+1;
      if(frame>5&&i%2===0)continue;
      const end:StudioPoint=[origin[0]+vx*distance,origin[1]+vy*distance+Math.floor(frame*frame/5)];
      line([end[0]-vx,end[1]-vy],end,r.weapon==='AXE_2H'&&frame<3?1:0,colors[frame<3?0:1]);
    }
    return this.remember(key,out.pixels);
  }

  /** A cosmetic encounter preview; timings do not modify the CTB simulation. */
  public renderScene(r:StudioRecipe,elapsed:number,effects=true,poseOverride?:StudioPose):{pixels:Uint8ClampedArray;motion:StudioMotion;enemyPose:StudioEnemyPose}{
    this.validate(r);const motion=CardinalPixelStudio.sampleAttack(r.weapon,elapsed),out=surface(384,256);
    if(poseOverride&&!STUDIO_POSES.includes(poseOverride))throw new RangeError('Unsupported studio pose');
    if(!this.background){for(let y=0;y<256;y++)for(let x=0;x<384;x++){
      const floor=y>207,edge=floor&&(y%16===0||(x+(Math.floor(y/16)%2)*24)%48===0);
      const c=floor?(edge?[37,46,47,255]:[47,57,57,255]):y<96?[22,31,35,255]:[27,38,41,255];put(out,x,y,c);
    }this.background=new Uint8ClampedArray(out.pixels);}else out.pixels.set(this.background);
    // Restrained ground shadows; neither the body nor the shadow moves vertically.
    for(const[cx,rx]of [[96+motion.lunge,34],[280,42]])for(let y=234;y<=244;y++)for(let x=cx-rx;x<=cx+rx;x++)if((x-cx)**2/rx**2+(y-239)**2/25<1)put(out,x,y,[29,39,40,255]);
    const pose=poseOverride??motion.pose,lunge=poseOverride?0:motion.lunge;
    const enemyPose:StudioEnemyPose=!poseOverride&&motion.impactAge>=0&&motion.impactAge<130?'HURT':!poseOverride&&motion.impactAge>=130&&motion.impactAge<260?'RECOVER':'IDLE';
    blit(out,this.enemyPixels(r,enemyPose),256,152+(enemyPose==='HURT'?3:0),32);
    blit(out,this.actorPixels(r,pose),256,lunge,32);
    if(effects&&!poseOverride)blit(out,this.effectPixels(r,motion.impactAge),256,lunges[r.weapon][4],32);
    return {pixels:out.pixels,motion,enemyPose};
  }
}
