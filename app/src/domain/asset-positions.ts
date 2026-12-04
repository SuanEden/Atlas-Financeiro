import {assertEntityId,assertIsoDate} from './validation';
import {MAX_ENTRY_CENTS} from './money';
const SCALE=1000000n;
export interface AssetPosition {id:string;accountId:string;symbol:string;quantityMicros:string;costPriceMicros:string;marketPriceMicros:string;quoteDate:string}
export function parseAssetDecimal(value:string):bigint{
 const m=/^(0|[1-9][0-9]{0,8})(?:[,.]([0-9]{1,6}))?$/.exec(value.trim());
 if(!m)throw new Error('Use até seis casas decimais, sem separador de milhares.');
 return BigInt(m[1]!)*SCALE+BigInt((m[2]??'').padEnd(6,'0'));
}
export function formatAssetDecimal(n:bigint){return (n/SCALE).toString()+','+(n%SCALE).toString().padStart(6,'0').replace(/0+$/,'').padEnd(2,'0');}
export function assetMetrics(row:AssetPosition){
 const q=BigInt(row.quantityMicros),cost=BigInt(row.costPriceMicros),market=BigInt(row.marketPriceMicros);
 const cents=(a:bigint,b:bigint)=>(a*b*100n+SCALE*SCALE/2n)/(SCALE*SCALE);
 const costCents=cents(q,cost),marketCents=cents(q,market),gainCents=marketCents-costCents;
 return {costCents,marketCents,gainCents,returnBasisPoints:costCents>0n?gainCents*10000n/costCents:null};
}
export function validateAssetPositions(value:unknown):AssetPosition[]{
 if(!Array.isArray(value)||value.length>1000)throw new Error('Carteira inválida.');
 const ids=new Set<string>(),keys=new Set<string>();
 for(const row of value){
  if(!row||typeof row!=='object'||typeof row.symbol!=='string'||!row.symbol.trim()||row.symbol.length>60||row.symbol!==row.symbol.trim())throw new Error('Ativo inválido.');
  assertEntityId(row.id);assertEntityId(row.accountId);assertIsoDate(row.quoteDate);
  for(const field of ['quantityMicros','costPriceMicros','marketPriceMicros'])if(typeof row[field]!=='string'||!/^(0|[1-9][0-9]{0,14})$/.test(row[field]))throw new Error('Quantidade ou preço inválido.');
  if(BigInt(row.quantityMicros)<=0n||BigInt(row.costPriceMicros)<=0n)throw new Error('Quantidade e preço médio devem ser positivos.');
  const key=JSON.stringify([row.accountId,row.symbol.toLocaleUpperCase('pt-BR')]);
  if(ids.has(row.id)||keys.has(key))throw new Error('Ativo duplicado nesta conta.');
  const metrics=assetMetrics(row);
  if(metrics.costCents<=0n||metrics.costCents>MAX_ENTRY_CENTS||metrics.marketCents>MAX_ENTRY_CENTS)throw new Error('Posição fora dos limites monetários.');
  ids.add(row.id);keys.add(key);
 }
 return value as AssetPosition[];
}
const key=(owner:string,scope:string)=>'atlas:asset-positions:v1:'+scope+':'+owner;
export function readAssetPositions(storage:Storage,owner:string,scope:string){return validateAssetPositions(JSON.parse(storage.getItem(key(owner,scope))??'[]'));}
export function saveAssetPosition(storage:Storage,owner:string,scope:string,row:AssetPosition){const next=validateAssetPositions([...readAssetPositions(storage,owner,scope).filter(r=>r.id!==row.id),row]);storage.setItem(key(owner,scope),JSON.stringify(next));return next;}
export function removeAssetPosition(storage:Storage,owner:string,scope:string,id:string){const next=readAssetPositions(storage,owner,scope).filter(r=>r.id!==id);storage.setItem(key(owner,scope),JSON.stringify(next));return next;}

export function writeAssetPositionsSnapshot(storage:Storage,owner:string,scope:string,rows:unknown){const next=validateAssetPositions(rows);storage.setItem(key(owner,scope),JSON.stringify(next));return next;}
