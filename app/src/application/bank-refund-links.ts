import {validateBankRefundLinks,type BankRefundLink} from '../domain/bank-refunds';
export const refundLinksChanged='nexo:bank-refunds-changed';
const key=(scope:string)=>'nexo:bank-refunds:v1:'+scope;
export const readBankRefundLinks=(storage:Pick<Storage,'getItem'>,scope:string)=>validateBankRefundLinks(JSON.parse(storage.getItem(key(scope))??'[]'));
export function writeBankRefundLinks(storage:Pick<Storage,'setItem'>,scope:string,rows:BankRefundLink[]){storage.setItem(key(scope),JSON.stringify(validateBankRefundLinks(rows)));}
