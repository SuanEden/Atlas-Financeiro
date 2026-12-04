import {expect,it} from 'vitest';
import {parseAssetDecimal,assetMetrics,saveAssetPosition,readAssetPositions} from './asset-positions';
it('calculates fractional positions with integer precision, without changing balances',()=>{
 const row={id:crypto.randomUUID(),accountId:crypto.randomUUID(),symbol:'TEST',quantityMicros:parseAssetDecimal('1,25').toString(),costPriceMicros:parseAssetDecimal('100').toString(),marketPriceMicros:parseAssetDecimal('120').toString(),quoteDate:'2026-12-04'};
 expect(assetMetrics(row)).toEqual({costCents:12500n,marketCents:15000n,gainCents:2500n,returnBasisPoints:2000n});
 const m=new Map<string,string>(),storage={getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)}} as Storage;
 expect(saveAssetPosition(storage,'owner','test',row)).toHaveLength(1);
 expect(()=>saveAssetPosition(storage,'owner','test',{...row,id:crypto.randomUUID()})).toThrow(/duplicado/);
 expect(readAssetPositions(storage,'other','test')).toEqual([]);
 expect(()=>parseAssetDecimal('1,2345678')).toThrow();
});
