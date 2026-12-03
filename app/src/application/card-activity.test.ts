import {describe,it,expect} from 'vitest';
import {cardActivity} from './card-activity';
const row={id:'tx-1',accountId:'card-1',description:'Compra teste',date:'2026-12-01',amount:12.34,currencyCode:'BRL',creditCardMetadata:{installmentNumber:2,totalInstallments:4}};
describe('atividade de cartão somente leitura',()=>{
 it('mantém centavos e parcelas declaradas',()=>expect(cardActivity({results:[row]},'card-1').rows[0]).toMatchObject({amountCents:1234n,installment:'Parcela 2/4'}));
 it('exclui conta alheia, moeda diferente e duplicatas',()=>{const result=cardActivity({results:[row,row,{...row,id:'x',accountId:'other'},{...row,id:'y',currencyCode:'USD'}]},'card-1');expect(result.rows).toHaveLength(1);expect(result.partial).toBe(true);});
 it('não inventa parcela e sinaliza paginação',()=>{const result=cardActivity({next:'cursor',results:[{...row,creditCardMetadata:{}}]},'card-1');expect(result.partial).toBe(true);expect(result.rows[0]?.installment).toBeNull();});
});
