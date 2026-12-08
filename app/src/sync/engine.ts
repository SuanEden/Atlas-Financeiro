import type { ChangePage, Receipt, SyncEnvelope } from './protocol';
import { isI3SchemaCompatible, jsonDigest } from './protocol';
import { LocalSyncStore } from './local-sync-store';

export interface TransmissionGrant { userId: string; epoch: number; canTransmit: boolean; onlineVerified?: boolean; serverSchemaVersion?: number }
export interface SyncTransport {
  apply(envelope: SyncEnvelope): Promise<Receipt>;
  pull(after: string, through: string | null): Promise<ChangePage>;
  /** Optional private revision hints; authoritative data always comes from pull. */
  watchRevisions?(owner:string,onHint:()=>void):()=>void;
}
export type SyncResult = 'synced'|'offline'|'login_required'|'access_denied'|'quota'|'retry_later'|'conflict'|'unassociated';
export class SyncFailure extends Error {
  constructor(readonly reason: Exclude<SyncResult,'synced'|'unassociated'>, readonly code: string) { super(code); }
}

/** A bounded foreground round only. No background/closed-app delivery promise. */
export class SyncEngine {
  #running: Promise<SyncResult>|undefined;
  lastFailureStage:'read'|'validate'|'send'|null=null;
  constructor(readonly store: LocalSyncStore, private readonly transport: SyncTransport, private readonly getGrant: ()=>TransmissionGrant, private readonly online=()=>typeof navigator==='undefined'||navigator.onLine!==false) {}
  run(readOnly=false): Promise<SyncResult> {
    if(this.#running) return this.#running;
    this.#running=this.runOnce(readOnly).finally(()=>{this.#running=undefined;}); return this.#running;
  }
  private async runOnce(readOnly:boolean): Promise<SyncResult> {
    this.lastFailureStage=null;
    let stage:'read'|'validate'|'send'='validate';
    const grant=this.getGrant();
    const current=()=>{const now=this.getGrant();return (readOnly?now.onlineVerified===true:now.canTransmit)&&now.epoch===grant.epoch&&now.userId===grant.userId&&now.userId===this.store.userId;};
    if(!this.online()) return 'offline';
    if(!current()) return 'login_required';
    const work=async():Promise<SyncResult>=>{
      try {
        let state=await this.store.read();
        if(state.meta.binding==='unbound'||(readOnly&&!['join','active'].includes(state.meta.binding))) return 'unassociated';
        // A persisted envelope may come from another app version. Never send changed bytes
        // under an existing operation ID/digest, or reinterpret an unsupported local record.
        for(const row of state.pending) {
          if(await jsonDigest(row.envelope)!==row.digest||(row.operationDigest!==undefined&&(row.envelope.kind==='bootstrap'||await jsonDigest(row.envelope.operation)!==row.operationDigest))) throw new TypeError('Pendência divergente da cópia original.');
        }
        // Pull first: dependencies/conflicts are evaluated against the latest confirmed graph.
        let through:string|null=null;
        for(let pageCount=0;pageCount<100;pageCount++) {
          if(!current()) return 'login_required';
          stage='read';
          const page=await this.transport.pull(state.meta.cursor,through);
          stage='validate';
          if(!current()) return 'login_required';
          if(through!==null&&page.through!==through) throw new TypeError('O limite da leitura mudou durante a paginação.');
          await this.store.applyPage(page,grant.serverSchemaVersion??2);
          through=page.through; state=await this.store.read();
          if(page.cursor===through) break;
          if(pageCount===99) return 'retry_later';
        }
        if(state.meta.binding==='join'&&through!==null) { if(through==='0') return 'unassociated'; if(!current()) return 'login_required'; await this.store.activateJoin(through); }
        if(readOnly) {
          state=await this.store.read();
          return state.pending.some(row=>row.status==='conflict'||row.status==='blocked')?'conflict':state.meta.binding!=='active'?'unassociated':state.pending.some(row=>row.status==='pending')?'retry_later':'synced';
        }
        // A clean pull already confirms the cursor. Avoid a second RPC and full
        // projection read on every idle poll. A newly queued command is checked
        // before reporting synced; acknowledged deliveries still need the feed.
        if(state.meta.binding==='active'&&state.pending.every(row=>row.status==='resolved')){
          const latest=await this.store.read();
          if(!current())return 'login_required';
          if(latest.meta.binding==='active'&&latest.pending.every(row=>row.status==='resolved'))return 'synced';
          state=latest;
        }
        for(const delivery of state.pending.filter((row)=>row.status==='pending').slice(0,50)) {
          if(!current()) return 'login_required';
          const pending=(await this.store.read()).pending.find((row)=>row.id===delivery.id);
          if(pending?.status!=='pending') continue;
          if(pending.digest!==delivery.digest||await jsonDigest(pending.envelope)!==pending.digest) throw new TypeError('A pendência mudou antes do envio.');
          if(!current()) return 'login_required';
          // Refuse to transmit unsupported v3 financial data to the still-v2 I3 server.
          // Keep the original pending envelope and digest intact for the versioned migration.
          if(!isI3SchemaCompatible(pending.envelope,grant.serverSchemaVersion)) return 'retry_later';
          try {
            stage='send';
            const receipt=await this.transport.apply(pending.envelope);
            stage='validate';
            if(!current()) return 'login_required';
            await this.store.acknowledge(delivery.id,receipt);
          } catch(reason) {
            if(!current()) return 'login_required';
            if(reason instanceof SyncFailure&&reason.reason==='conflict') { await this.store.markConflict(delivery.id,reason.code); continue; }
            throw reason;
          }
        }
        // Never advance the cursor from an acknowledgement alone.
        state=await this.store.read(); through=null;
        for(let pageCount=0;pageCount<100;pageCount++) {
          if(!current()) return 'login_required';
          stage='read';
          const page=await this.transport.pull(state.meta.cursor,through);
          stage='validate';
          if(!current()) return 'login_required';
          if(through!==null&&page.through!==through) throw new TypeError('O limite da leitura mudou durante a paginação.');
          await this.store.applyPage(page,grant.serverSchemaVersion??2); through=page.through; state=await this.store.read();
          if(page.cursor===through) break;
          if(pageCount===99) return 'retry_later';
        }
        return state.pending.some((row)=>['conflict','blocked'].includes(row.status))?'conflict':state.meta.binding!=='active'?'unassociated':state.pending.some((row)=>row.status!=='resolved')?'retry_later':'synced';
      } catch(reason) { this.lastFailureStage=stage;return reason instanceof SyncFailure?reason.reason:'retry_later'; }
    };
    if(typeof navigator!=='undefined'&&navigator.locks) return navigator.locks.request(`atlas-financeiro:sync:${this.store.name}`,work);
    // Server idempotency remains mandatory even when this tab cannot obtain a cross-tab lock.
    return work();
  }
}
