export type BankConnection={id:string;name:string};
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
