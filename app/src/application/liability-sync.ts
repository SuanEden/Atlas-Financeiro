import {LiabilityStore,liabilityPrefix,type LiabilityPort} from './liability-store';
/** Never replace divergent histories. The server compares the entire prefix atomically. */
export async function syncLiabilities(store:LiabilityStore,port:LiabilityPort,canRead:()=>boolean,canSend:()=>boolean){
 if(!canRead())return;
 const remote=await port.read();if(!canRead())return;
 await store.receiveRemote(remote);
 const status=await store.syncState();
 if(status.conflict||!status.enabled||!canRead()||!canSend()||status.count===status.confirmed)return;
 const history=await store.read();
 if(!liabilityPrefix(remote,history)||!canRead()||!canSend())return;
 const result=await port.append(history);
 if(!canRead())return;
 if(!liabilityPrefix(history,result))throw new Error('O servidor não confirmou o histórico enviado.');
 await store.receiveRemote(result);
}
