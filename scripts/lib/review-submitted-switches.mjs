/** Inspect only recorded switch events. Command acceptance alone is not playback completion. */
export function reviewSubmittedSwitches(records){
 const commands=records.flatMap((r,index)=>{
  if(r.kind!=='ACTION_END'||r.action!=='switch')return[];
  const before=r.before,after=r.after,choice=before?.reactions?.switch,resolution=r.battleObservation?.resolution,playback=r.battleObservation?.playback,entry=resolution?.switchEntries?.find(e=>e.actorId===choice?.incomingId),incomingBefore=before?.save?.actors?.find(a=>a.id===choice?.incomingId),incomingAfter=after?.save?.actors?.find(a=>a.id===choice?.incomingId),spSpent=incomingBefore&&incomingAfter?incomingBefore.sp-incomingAfter.sp:null;
  const observedEntry=!!choice?.enabled&&!!entry&&entry.frontIds.includes(choice.incomingId)&&!entry.frontIds.includes(choice.outgoingId)&&resolution.omittedEvents===0&&resolution.eventCount>0;
  const playbackCompleted=observedEntry&&r.outcome==='COMPLETED'&&playback?.status==='COMPLETED'&&playback.sceneReady===true&&playback.speed==='NORMAL'&&playback.reducedMotion===false&&r.visibilityChanged===false;
  const zeroDamage=!!entry&&entry.damage===0&&entry.hits===0&&resolution.before.hp===resolution.after.hp;
  const next=records.slice(index+1).find(e=>e.kind==='ACTION_BEGIN');
  return[{pageMs:r.pageMs,serial:before?.save?.combatSerial,outgoingId:choice?.outgoingId,incomingId:choice?.incomingId,spSpent,entry:entry??null,observedEntry,zeroDamage,playbackStatus:playback?.status??null,playbackCompleted,inputUnlocked:after?.busy===false,nextActionWhenIdle:next?.state?.busy===false,nextAction:next?{action:next.action,value:next.value,pageMs:next.pageMs}:null,verified:playbackCompleted&&spSpent===25&&after?.busy===false}];
 });
 return{commands,verifiedCount:commands.filter(e=>e.verified).length,zeroDamage:commands.filter(e=>e.zeroDamage),verifiedZeroDamage:commands.filter(e=>e.zeroDamage&&e.verified),limits:{recordedCallbacksAreNotPresentedFrames:true,textLegibilityNotMeasured:true,subjectiveMotionNotMeasured:true}};
}
