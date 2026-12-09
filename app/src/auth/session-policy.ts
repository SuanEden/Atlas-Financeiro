import { assertEntityId } from '../domain';
import type { TransmissionGrant } from '../sync/engine';

interface SavedAccess { version:1; userId:string; associated:boolean; blocked:boolean; recoveryFrozen?:boolean; stagedFactoryGeneration?:string }
export interface SessionView extends TransmissionGrant {
  canView:boolean; canWriteLocal:boolean; recoveryFrozen:boolean; stagedFactoryGeneration?:string; onlineVerified:boolean; expiresAt:number; blocked:boolean; message:string;
}

export function isFactoryGeneration(value:unknown):value is string{return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);}
function validGeneration(row:SavedAccess){return row.stagedFactoryGeneration===undefined||(isFactoryGeneration(row.stagedFactoryGeneration)&&row.recoveryFrozen===true);}

/** UX lock for a personal profile, not encryption or protection against developer tools. No tokens here. */
export class SessionPolicy {
  #saved:SavedAccess|undefined;
  #epoch=0;
  #verified=false;
  #expiresAt=0;
  #writesEnabled=false;
  #serverSchemaVersion=2;
  readonly storageKey:string;
  constructor(context:string,private readonly storage:Pick<Storage,'getItem'|'setItem'|'removeItem'>,private readonly now=()=>Date.now()) {
    if(!/^[a-z0-9.-]{1,100}$/.test(context)) throw new TypeError('Contexto de acesso inválido.');
    this.storageKey=`atlas-financeiro:access:v1:${context}`;
    try {
      const raw=storage.getItem(this.storageKey);
      if(raw) {
        const parsed=JSON.parse(raw) as SavedAccess;
        assertEntityId(parsed.userId);
        if(parsed.version!==1||typeof parsed.associated!=='boolean'||typeof parsed.blocked!=='boolean'||(parsed.recoveryFrozen!==undefined&&typeof parsed.recoveryFrozen!=='boolean')||!validGeneration(parsed)) throw new TypeError('Registro de acesso inválido.');
        this.#saved=parsed;
      }
    } catch { this.#saved=undefined; }
  }
  get snapshot():SessionView {
    const saved=this.#saved;
    const onlineVerified=this.#verified&&this.now()<this.#expiresAt;
    const recoveryFrozen=saved?.recoveryFrozen===true;
    const canView=!!saved&&!saved.blocked&&saved.associated;
    return {
      userId:saved?.userId??'',epoch:this.#epoch,onlineVerified,expiresAt:this.#expiresAt,
      canView,canWriteLocal:canView&&!recoveryFrozen,recoveryFrozen,...(saved?.stagedFactoryGeneration?{stagedFactoryGeneration:saved.stagedFactoryGeneration}:{}),blocked:saved?.blocked===true,
      canTransmit:onlineVerified&&!!saved&&!saved.blocked&&!recoveryFrozen&&this.#writesEnabled,
      serverSchemaVersion:onlineVerified?this.#serverSchemaVersion:2,
      message:recoveryFrozen&&!saved?.blocked?'Recuperação em preparação: edições e envio suspensos até confirmação do servidor.':!saved||saved.blocked?'Entre com Google para acessar seus dados.':!saved.associated?'Confirme a associação inicial online.':!onlineVerified?'Dados locais preservados. Entre novamente antes de sincronizar.':!this.#writesEnabled?'Envio remoto desativado pelo responsável.':'Sessão verificada.',
    };
  }
  verify(userId:string,expiresAt:number,writesEnabled:boolean,interactive=false,serverSchemaVersion=2,recoveryFrozen?:boolean,stagedFactoryGeneration?:string|null) {
    if(serverSchemaVersion!==2&&serverSchemaVersion!==3&&serverSchemaVersion!==4)throw new Error('Esquema remoto desconhecido.');
    assertEntityId(userId);
    if(this.#saved?.blocked&&!interactive) throw new Error('A saída explícita exige um novo login Google.');
    if(!Number.isSafeInteger(expiresAt)||expiresAt<=this.now()) throw new Error('A sessão já expirou.');
    const old=this.#saved;
    // A completed purge is irreversible. A legacy readiness response cannot reopen it.
    if(stagedFactoryGeneration!=null&&(!isFactoryGeneration(stagedFactoryGeneration)||recoveryFrozen!==true||writesEnabled))throw new Error('Geração de restauração inválida.');
    if(old?.userId===userId&&old.stagedFactoryGeneration&&old.stagedFactoryGeneration!==stagedFactoryGeneration)throw new Error('A geração reservada não foi confirmada. A base permanece suspensa.');
    // A different account never inherits an offline grant, association or visibility.
    this.#saved={version:1,userId,associated:old?.userId===userId&&old.associated===true,blocked:false,...(recoveryFrozen===true||(recoveryFrozen===undefined&&old?.userId===userId&&old.recoveryFrozen===true)?{recoveryFrozen:true}:{}),...(stagedFactoryGeneration?{stagedFactoryGeneration}:{})};
    this.#verified=true;this.#expiresAt=expiresAt;this.#writesEnabled=writesEnabled;this.#serverSchemaVersion=serverSchemaVersion;this.#epoch++;
    this.persist();
  }
  markAssociated(userId:string) {
    if(!this.#saved||this.#saved.userId!==userId||!this.snapshot.onlineVerified||this.#saved.blocked) throw new Error('A associação exige a mesma identidade verificada online.');
    this.#saved={...this.#saved,associated:true};this.persist();
  }
  expire() { this.#verified=false;this.#expiresAt=0;this.#epoch++; }
  deny() { this.lock(); }
  lock() {
    this.#verified=false;this.#expiresAt=0;this.#writesEnabled=false;this.#epoch++;
    if(this.#saved) { this.#saved={...this.#saved,blocked:true};this.persist(); }
  }
  /** Other tabs lock immediately, before a network sign-out could finish/fail. */
  reloadFromStorage() {
    this.#verified=false;this.#expiresAt=0;this.#epoch++;
    try {
      const raw=this.storage.getItem(this.storageKey);
      if(!raw) {this.#saved=undefined;return;}
      const saved=JSON.parse(raw) as SavedAccess;
      assertEntityId(saved.userId);
      if(saved.version!==1||typeof saved.associated!=='boolean'||typeof saved.blocked!=='boolean'||(saved.recoveryFrozen!==undefined&&typeof saved.recoveryFrozen!=='boolean')||!validGeneration(saved)) throw new TypeError('Registro de acesso inválido.');
      if(saved.userId!==this.#saved?.userId) this.#saved=undefined;
      else if(this.#saved){
        if(saved.blocked)this.#saved={...this.#saved,blocked:true};
        if(saved.recoveryFrozen===true)this.#saved={...this.#saved,recoveryFrozen:true,...(saved.stagedFactoryGeneration&&!this.#saved.stagedFactoryGeneration?{stagedFactoryGeneration:saved.stagedFactoryGeneration}:{})};
      }
      // Never clear a known freeze from an unverified storage event.
    } catch {this.#saved=undefined;}
  }
  private persist() {
    try { this.storage.setItem(this.storageKey,JSON.stringify(this.#saved)); }
    catch {
      this.#verified=false;this.#expiresAt=0;this.#epoch++;if(this.#saved)this.#saved.blocked=true;
      try {this.storage.removeItem(this.storageKey);} catch { /* Memory remains locked; storage protection is unavailable. */ }
      throw new Error('Não foi possível preservar o acesso neste navegador. Dados financeiros não foram apagados.');
    }
  }
}
