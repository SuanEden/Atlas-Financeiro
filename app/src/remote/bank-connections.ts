export type BankConnection={id:string;name:string;imageUrl?:string;accountLabel?:boolean};
export function validateBankConnections(raw:unknown):BankConnection[]{
 if(!raw||typeof raw!=='object'||!Array.isArray((raw as {results?:unknown}).results))throw new Error('Lista de conexões inválida.');
 const rows=(raw as {results:unknown[]}).results;
 if(rows.length>50)throw new Error('Lista de conexões inválida.');
 const seen=new Set<string>();
 return rows.map(row=>{
  if(!row||typeof row!=='object')throw new Error('Conexão inválida.');
  const {id,name}=row as Record<string,unknown>;
  if(typeof id!=='string'||!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)||typeof name!=='string'||!name.trim()||name.length>80||/[\x00-\x1f\x7f]/.test(name)||seen.has(id.toLowerCase()))throw new Error('Conexão inválida.');
  seen.add(id.toLowerCase());return {id:id.toLowerCase(),name:name.trim()};
 });
}

export type BankReadProbe={name:string;state:'consulted'|'authorization_required'|'unavailable';accounts:number|null};
/** Explicit read-only check. Never call refresh, transactions, import, or persist data.
 * Provider details, account IDs, balances and raw errors do not enter the report. */
export async function checkBankConnection(connection:BankConnection,read:(resource:'item'|'accounts',id:string)=>Promise<unknown>,isCurrent:()=>boolean):Promise<BankReadProbe|null>{
 if(!isCurrent())return null;
 try{
  const item=await read('item',connection.id);
  if(!isCurrent())return null;
  if(!item||typeof item!=='object')throw new Error('Invalid response');
  const status=(item as {status?:unknown}).status;
  if(status==='LOGIN_ERROR'||status==='WAITING_USER_INPUT')return {name:connection.name,state:'authorization_required',accounts:null};
  // A successful transport response alone does not establish provider health.
  if(status!=='UPDATED')return {name:connection.name,state:'unavailable',accounts:null};
  const accounts=await read('accounts',connection.id);
  if(!isCurrent())return null;
  if(!accounts||typeof accounts!=='object'||!Array.isArray((accounts as {results?:unknown}).results))throw new Error('Invalid account list');
  const rows=(accounts as {results:unknown[]}).results;
  if(rows.length>10000||rows.some(r=>!r||typeof r!=='object'||typeof (r as {id?:unknown}).id!=='string'))throw new Error('Invalid account record');
  return {name:connection.name,state:'consulted',accounts:rows.length};
 }catch{return isCurrent()?{name:connection.name,state:'unavailable',accounts:null}:null;}
}

/** Institution identity comes only from the authorized Item's connector. Never infer from card order. */
export function withBankInstitution(connection:BankConnection,raw:unknown):BankConnection{
 if(!raw||typeof raw!=='object')return connection;
 const item=raw as {id?:unknown;connector?:unknown};
 if(typeof item.id!=='string'||item.id.toLowerCase()!==connection.id||!item.connector||typeof item.connector!=='object')return connection;
 const {name,imageUrl}=item.connector as Record<string,unknown>;
 if(typeof name!=='string'||!name.trim()||name.length>80||/[\x00-\x1f\x7f]/.test(name))return connection;
 let image:string|undefined;
 if(typeof imageUrl==='string'&&/^https:\/\/cdn\.pluggy\.ai\/assets\/connector-icons\/[a-zA-Z0-9_-]+\.(?:svg|png|webp|jpg)$/.test(imageUrl))image=imageUrl;
 return {id:connection.id,name:name.trim(),...(image?{imageUrl:image}:{})};
}
/** Bounded read-only enrichment; unavailable metadata never blocks the existing connection list. */
export async function enrichBankConnections(connections:BankConnection[],read:(id:string)=>Promise<unknown>):Promise<BankConnection[]>{
 const result:BankConnection[]=[];
 for(let i=0;i<connections.length;i+=4){result.push(...await Promise.all(connections.slice(i,i+4).map(async bank=>{try{return withBankInstitution(bank,await read(bank.id));}catch{return bank;}})));}
 return result;
}

/** A generic MeuPluggy connector is a provider, not necessarily the institution. Use only a unique name returned by this authorized item's own accounts endpoint. */
export async function enrichGenericBankNames(connections:BankConnection[],read:(id:string)=>Promise<unknown>):Promise<BankConnection[]>{
 const result:BankConnection[]=[];
 for(let i=0;i<connections.length;i+=4)result.push(...await Promise.all(connections.slice(i,i+4).map(async(bank)=>{
  if(!/^meu\s*pluggy$/i.test(bank.name))return bank;
  try{const raw=await read(bank.id);if(!raw||typeof raw!=='object'||!Array.isArray((raw as {results?:unknown}).results))return bank;
   const names=new Set<string>();
   for(const value of (raw as {results:unknown[]}).results){if(!value||typeof value!=='object')continue;const a=value as Record<string,unknown>;
    if(a.itemId!==undefined&&(typeof a.itemId!=='string'||a.itemId.toLowerCase()!==bank.id))continue;
    if(a.type!=='BANK'||a.currencyCode!=='BRL'||typeof a.name!=='string'||!a.name.trim()||a.name.length>80||/[\x00-\x1f\x7f]/.test(a.name))continue;
    names.add(a.name.trim());
   }
   if(names.size!==1)return bank;
   const name=[...names][0]!;if(/^meu\s*pluggy$/i.test(name))return bank;
   return {id:bank.id,name,accountLabel:true}; // Do not show the aggregator logo as the bank's logo.
  }catch{return bank;}
 })));
 return result;
}
