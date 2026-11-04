// Half-degree sine values, fixed once so runtime rendering does not depend on trigonometric implementations.
const QUARTER = [0,36,71,107,143,179,214,250,286,321,357,393,428,464,499,535,570,605,641,676,711,746,782,817,852,887,921,956,991,1026,1060,1095,1129,1163,1198,1232,1266,1300,1334,1367,1401,1434,1468,1501,1534,1567,1600,1633,1666,1699,1731,1763,1796,1828,1860,1891,1923,1954,1986,2017,2048,2079,2110,2140,2171,2201,2231,2261,2290,2320,2349,2379,2408,2436,2465,2493,2522,2550,2578,2605,2633,2660,2687,2714,2741,2767,2793,2820,2845,2871,2896,2921,2946,2971,2996,3020,3044,3068,3091,3115,3138,3161,3183,3206,3228,3250,3271,3293,3314,3335,3355,3376,3396,3416,3435,3455,3474,3492,3511,3529,3547,3565,3582,3600,3617,3633,3650,3666,3681,3697,3712,3727,3742,3756,3770,3784,3798,3811,3824,3837,3849,3861,3873,3884,3896,3906,3917,3927,3937,3947,3956,3966,3974,3983,3991,3999,4006,4014,4021,4027,4034,4040,4046,4051,4056,4061,4065,4070,4074,4077,4080,4083,4086,4088,4090,4092,4094,4095,4095,4096,4096] as const;
export const Q=4096;
export type SwordPoint=[number,number];
export const quant=(n:number):number=>Math.round(n*256)/256;
export function rotation(degrees:number):SwordPoint{
 const sin=(angle:number)=>{const a=((Math.round(angle*2)%720)+720)%720,index=a%180,q=Math.floor(a/180);return q===0?QUARTER[index]:q===1?QUARTER[180-index]:q===2?-QUARTER[index]:-QUARTER[180-index];};
 return[sin(degrees+90),sin(degrees)];
}
export function rotate(p:SwordPoint,degrees:number):SwordPoint{const[c,s]=rotation(degrees);return[quant((p[0]*c-p[1]*s)/Q),quant((p[0]*s+p[1]*c)/Q)];}
export const mix=(a:number,b:number,t:number):number=>a+(b-a)*t;
export const smooth=(t:number):number=>t*t*(3-2*t);
export const clamp=(n:number,a:number,b:number):number=>Math.max(a,Math.min(b,n));
export function track(time:number,keys:readonly(readonly[number,number])[]):number{let i=0;while(i<keys.length-2&&time>keys[i+1][0])i++;const[a,x]=keys[i],[b,y]=keys[i+1];return quant(mix(x,y,smooth(clamp((time-a)/(b-a),0,1))));}
export function solveArm(shoulder:SwordPoint,target:SwordPoint):{elbow:SwordPoint;hand:SwordPoint}{
 const upper=17,lower=18,dx=target[0]-shoulder[0],dy=target[1]-shoulder[1],raw=Math.hypot(dx,dy),distance=clamp(raw,1,upper+lower-.05),nx=dx/(raw||1),ny=dy/(raw||1),a=(upper*upper-lower*lower+distance*distance)/(2*distance),h=Math.sqrt(Math.max(0,upper*upper-a*a));
 return{elbow:[quant(shoulder[0]+nx*a-ny*h),quant(shoulder[1]+ny*a+nx*h)],hand:[quant(shoulder[0]+nx*distance),quant(shoulder[1]+ny*distance)]};
}
