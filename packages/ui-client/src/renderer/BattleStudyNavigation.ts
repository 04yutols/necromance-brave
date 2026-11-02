/** Static hosts may canonicalize .html and trailing slashes without changing the study. */
export function isBattleStudyLocation(requested:string,actual:string){
 const target=new URL(requested),loaded=new URL(actual);
 const normalize=(path:string)=>path.replace(/\/+$/,'').replace(/\.html$/,'');
 return target.origin===loaded.origin&&normalize(target.pathname)===normalize(loaded.pathname)
  &&loaded.searchParams.get('probe')===target.searchParams.get('probe')
  &&(loaded.searchParams.get('profile')??'0')===(target.searchParams.get('profile')??'0')
  &&(loaded.searchParams.get('enemy')??'SKEL_WRAITH')===(target.searchParams.get('enemy')??'SKEL_WRAITH')
  &&(loaded.searchParams.get('response')??'FLOW')===(target.searchParams.get('response')??'FLOW');
}
