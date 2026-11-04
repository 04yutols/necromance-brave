/** Measurements of actual unoccluded native layers, including material hidden behind the head. */
export function attachmentMetrics({head,secondary,width,height},padding=2){
 const mask=new Uint8Array(width*height);let headPixels=0,secondaryPixels=0,overlap=0,nearPixels=0,edgePixels=0,left=width,right=-1,top=height,bottom=-1;
 for(let n=0;n<mask.length;n++)if(head[n*4+3]){
  headPixels++;const x=n%width,y=Math.floor(n/width);for(let dy=-padding;dy<=padding;dy++)for(let dx=-padding;dx<=padding;dx++)if(x+dx>=0&&x+dx<width&&y+dy>=0&&y+dy<height)mask[(y+dy)*width+x+dx]=1;
 }
 for(let n=0;n<mask.length;n++)if(secondary[n*4+3]){
  const x=n%width,y=Math.floor(n/width);secondaryPixels++;if(head[n*4+3])overlap++;if(mask[n])nearPixels++;if(!x||x===width-1||!y||y===height-1)edgePixels++;
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 return{padding,headPixels,secondaryPixels,overlap,nearPixels,edgePixels,bounds:secondaryPixels?{left,right,top,bottom}:null};
}
