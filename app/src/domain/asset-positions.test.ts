import {expect,it} from 'vitest';
import {parseAssetDecimal,assetMetrics,saveAssetPosition,readAssetPositions,assetAllocation,validateAssetPositions,type AssetPosition} from './asset-positions';
it('calculates fractional positions with integer precision, without changing balances',()=>{
 const row={id:crypto.randomUUID(),accountId:crypto.randomUUID(),symbol:'TEST',quantityMicros:parseAssetDecimal('1,25').toString(),costPriceMicros:parseAssetDecimal('100').toString(),marketPriceMicros:parseAssetDecimal('120').toString(),quoteDate:'2026-12-04'};
 expect(assetMetrics(row)).toEqual({costCents:12500n,marketCents:15000n,gainCents:2500n,returnBasisPoints:2000n});
 const m=new Map<string,string>(),storage={getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)}} as Storage;
 expect(saveAssetPosition(storage,'owner','test',row)).toHaveLength(1);
 expect(()=>saveAssetPosition(storage,'owner','test',{...row,id:crypto.randomUUID()})).toThrow(/duplicado/);
 expect(readAssetPositions(storage,'other','test')).toEqual([]);
 expect(()=>parseAssetDecimal('1,2345678')).toThrow();
});

it('preserva ativos antigos e valida classificação, liquidez e vencimento sem duplicar saldos',()=>{
 const row:AssetPosition={id:crypto.randomUUID(),accountId:crypto.randomUUID(),symbol:'CDB',quantityMicros:'1000000',costPriceMicros:'100000000',marketPriceMicros:'120000000',quoteDate:'2026-12-07',metadata:{assetClass:'fixed_income',liquidity:'term',maturityDate:'2026-12-20'}};
 expect(validateAssetPositions([row])).toEqual([row]);expect(assetAllocation([row],'2026-12-07')).toMatchObject({byClass:[{id:'fixed_income',cents:12000n}],byLiquidity:[{id:'term',cents:12000n}],upcoming:12000n});
 expect(()=>validateAssetPositions([{...row,metadata:{...row.metadata,maturityDate:'2026-02-30'}}])).toThrow();
});
