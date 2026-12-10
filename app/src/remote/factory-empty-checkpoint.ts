import {isFactoryGeneration} from '../auth/session-policy';
import {LocalSyncStore} from '../sync/local-sync-store';
import {assertEnvelope,assertFields,envelopeData,receiptAcknowledges,type ChangePage,type Receipt} from '../sync/protocol';
import {canonicalJson} from '../serialization/canonical-json';

/** A prepared financial checkpoint, not a switch of the active workspace.
 * Never accepts an arbitrary old feed, local backup or nonempty namespace. */
export async function prepareFactoryEmptyCheckpoint(owner:string,server:string,generation:string,receipt:Receipt,page:ChangePage,authorized:()=>boolean){
 if(!isFactoryGeneration(generation)||!authorized())throw new Error('Geração de restauração inválida.');
 assertFields(page,['protocolVersion','userId','after','through','cursor','batches']);
 if(page.protocolVersion!==1||page.userId!==owner||page.after!=='0'||page.through!=='1'||page.cursor!=='1'||!Array.isArray(page.batches)||page.batches.length!==1)throw new Error('Checkpoint vazio inválido.');
 const batch=page.batches[0]!;
 assertFields(batch,['revision','envelope','receipt']);assertEnvelope(batch.envelope);
 const envelope=batch.envelope;
 if(batch.revision!=='1'||envelope.kind!=='bootstrap'||envelope.userId!==owner||envelope.operationId!==generation||envelope.baseRevision!=='0'||envelope.source.ownerId!==generation||envelope.coveredOperations.length||Object.values(envelopeData(envelope)).some(rows=>rows.length)||receipt.revision!=='1'||!await receiptAcknowledges(envelope,receipt)||canonicalJson(batch.receipt)!==canonicalJson(receipt))throw new Error('O recibo não corresponde à geração vazia.');
 if(!authorized())throw new Error('A sessão mudou.');
 const namespace='factory-'+generation;
 const readVerified=async(store:LocalSyncStore)=>{
  const state=await store.read();
  if(state.pending.length||Object.values(state.confirmed).some(rows=>rows.length)||Object.values(state.projection).some(rows=>rows.length))throw new Error('Namespace de restauração não está vazio.');
  if(state.meta.cursor==='0'){
   if(!['unbound','join'].includes(state.meta.binding)||state.receipts.length)throw new Error('Associação anterior encontrada.');
  }else{
   if(state.meta.cursor!=='1'||state.receipts.length!==1||!['join','active'].includes(state.meta.binding))throw new Error('Checkpoint local divergente.');
   const {id:_id,...stored}=state.receipts[0]!;
   if(canonicalJson(stored)!==canonicalJson(receipt))throw new Error('Recibo local divergente.');
  }
  return state;
 };
 let store=new LocalSyncStore(owner,server,namespace);
 try{
  let state=await readVerified(store);
  if(!authorized())throw new Error('A sessão mudou.');
  if(state.meta.cursor==='0'){await store.prepareJoin();if(!authorized())throw new Error('A sessão mudou.');await store.applyPage(page,4);}
  state=await readVerified(store);
  if(state.meta.cursor!=='1'||!authorized())throw new Error('Checkpoint não confirmado.');
  if(state.meta.binding==='join')await store.activateJoin('1');
  store.close();store=new LocalSyncStore(owner,server,namespace);
  state=await readVerified(store);
  if(state.meta.binding!=='active'||!authorized())throw new Error('Checkpoint não confirmado.');
  return {namespace,revision:'1' as const};
 }finally{store.close();}
}
