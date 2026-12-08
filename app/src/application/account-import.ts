import {isEntitySelectable,type Account,type EntityLifecycleRecord} from '../domain';
export type AccountImportRow=Pick<Account,'name'|'kind'|'availability'>;
export const accountImportKey=(name:string)=>name.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/\s+/g,' ');
const kinds=['checking','savings','cash','digital','transport','investment','other'];
const availability=['free','reserved','restricted'];
export function parseAccountImport(json:string):AccountImportRow[]{
 if(new TextEncoder().encode(json).length>65536)throw new Error('Arquivo acima de 64 KiB.');
 const obj=JSON.parse(json) as unknown;
 if(!obj||typeof obj!=='object'||Array.isArray(obj))throw new Error('Arquivo inválido.');
 const root=obj as Record<string,unknown>;
 if(root.format!=='nexo-bank-accounts'||root.schemaVersion!==1||Object.keys(root).some(k=>!['format','schemaVersion','accounts'].includes(k))||!Array.isArray(root.accounts)||root.accounts.length<1||root.accounts.length>100)throw new Error('Selecione um JSON de contas NEXO Bank v1 com 1 a 100 contas.');
 const names=new Set<string>();
 return root.accounts.map((value:unknown)=>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Conta inválida.');
  const row=value as Record<string,unknown>;
  if(Object.keys(row).some(k=>!['name','kind','availability'].includes(k))||typeof row.name!=='string'||!row.name.trim()||row.name.trim().length>120||typeof row.kind!=='string'||!kinds.includes(row.kind)||typeof row.availability!=='string'||!availability.includes(row.availability)||(row.kind==='transport'&&row.availability!=='restricted'))throw new Error('Conta inválida: informe nome, tipo e disponibilidade; transporte deve ser restrito. Saldos não são aceitos.');
  const key=accountImportKey(row.name);if(!key||names.has(key))throw new Error('Nomes repetidos no arquivo.');names.add(key);
  return {name:row.name.trim(),kind:row.kind as Account['kind'],availability:row.availability as Account['availability']};
 });
}

export function classifyAccountImport(row:AccountImportRow,accounts:readonly Account[],history:readonly EntityLifecycleRecord[],userId:string){
 const matches=accounts.filter(a=>a.userId===userId&&accountImportKey(a.name)===accountImportKey(row.name));
 const active=matches.filter(a=>isEntitySelectable(history,userId,'account',a.id));
 if(active.length)return {status:'active' as const};
 if(matches.length>1)return {status:'ambiguous' as const};
 if(matches.length===1)return {status:'archived' as const,account:matches[0]!};
 return {status:'new' as const};
}
