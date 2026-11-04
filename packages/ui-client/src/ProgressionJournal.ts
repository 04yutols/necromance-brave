/** Append-only measurement storage. It never opens the gameplay save database. */
export class ProgressionJournal<T> {
 private db?:IDBDatabase;
 private pending:T[]=[];
 private scheduled=false;
 private chain:Promise<void>=Promise.resolve();
 private initial:Promise<T[]>;
 public commits=0;
 constructor(private readonly sessionId:string,private readonly failed:()=>void,private readonly factory:IDBFactory|undefined=globalThis.indexedDB,private readonly databaseName='necromance-brave-progression-journal-v2'){
  this.initial=this.open().then(()=>this.readStored());
  void this.initial.catch(failed);
 }
 private async open(){
  if(!this.factory)throw new Error('Measurement journal storage unavailable');
  this.db=await new Promise<IDBDatabase>((resolve,reject)=>{const request=this.factory!.open(this.databaseName,1);request.onupgradeneeded=()=>{const records=request.result.createObjectStore('records',{autoIncrement:true});records.createIndex('sessionId','sessionId');};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new Error('Measurement journal blocked'));});
 }
 private readStored(){return new Promise<T[]>((resolve,reject)=>{const tx=this.db!.transaction('records'),request=tx.objectStore('records').index('sessionId').getAll(IDBKeyRange.only(this.sessionId));tx.oncomplete=()=>resolve(request.result.map(row=>row.record as T));tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
 restore(){return this.initial;}
 append(record:T){
  this.pending.push(record);
  if(!this.scheduled){this.scheduled=true;queueMicrotask(()=>{this.scheduled=false;void this.flush().catch(()=>{});});}
 }
 flush(){
  const job=async()=>{
   await this.initial;if(!this.pending.length)return;const batch=this.pending.splice(0);
   try{await new Promise<void>((resolve,reject)=>{const tx=this.db!.transaction('records','readwrite'),store=tx.objectStore('records');for(const record of batch)store.add({sessionId:this.sessionId,record});tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});this.commits++;}
   catch(error){this.pending.unshift(...batch);this.failed();throw error;}
  };
  const next=this.chain.then(job);this.chain=next.catch(()=>{});return next;
 }
 async readAll(){await this.flush();return this.readStored();}
 get pendingCount(){return this.pending.length;}
}
