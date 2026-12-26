import {useEffect,useState} from 'react';
import {confirmBillPayment,loadConnectedBills,planAutoBillPayments,readConfirmedBillPayments,readDismissedBillPayments,statementPayments,type ReportedPayment} from '../application/connected-bills';
import {confirmUnallocatedConnectedPayment} from '../application/payment-allocation';
import {connectedCards} from '../application/connected-cards';
import {cardActivity} from '../application/card-activity';
import {invoiceDescription} from '../application/keyword-rules';
import {enrichBankConnections,validateBankConnections} from './bank-connections';
import type {FinancialDataset} from '../domain';

type Reader={readBank(resource:'connections'|'item'|'accounts'|'transactions',id?:string):Promise<unknown>;readBills(id:string,page:number):Promise<unknown>};

/** Liga sozinho o pagamento de fatura ao que o banco informou. Não cria lançamento nem muda saldo. */
export function useAutoBillLinks(controller:Reader,online:boolean,scope:string,data:FinancialDataset){
 const [reported,setReported]=useState<{scope:string;rows:ReportedPayment[]}>({scope,rows:[]});
 /* só consulta o banco se existir algum pagamento de fatura no app */
 const needed=data.events.some(e=>e.kind==='expense'&&e.status==='confirmed'&&invoiceDescription(e.description));
 useEffect(()=>{
  if(!online||!needed)return;
  let alive=true;
  void (async()=>{
   const banks=await enrichBankConnections(validateBankConnections(await controller.readBank('connections')),id=>controller.readBank('item',id));
   const rows:ReportedPayment[]=[];
   let cards=0,complete=true;
   for(const bank of banks){
    try{
     const found=connectedCards(await controller.readBank('accounts',bank.id),bank.name,bank.id);
     cards+=found.cards.length;if(found.partial)complete=false;
     for(const card of found.cards){
      const billed=new Set<string>();
      try{
       const {bills}=await loadConnectedBills(page=>controller.readBills(card.id,page));
       for(const bill of bills)for(const payment of bill.payments){billed.add(payment.date+':'+payment.amountCents);rows.push({cardId:card.id,bank:bank.name,payment});}
      }catch{/* sem faturas detalhadas: segue pela movimentação */}
      try{
       for(const payment of statementPayments(cardActivity(await controller.readBank('transactions',card.id),card.id).rows))
        if(!billed.has(payment.date+':'+payment.amountCents))rows.push({cardId:card.id,bank:bank.name,payment});
      }catch{/* movimentação indisponível */}
     }
    }catch{complete=false;/* um banco indisponível não impede os outros */}
   }
   if(complete&&cards===1)for(const row of rows)row.onlyCard=true;
   if(alive)setReported({scope,rows});
  })().catch(()=>{/* sem consulta: o vínculo manual continua disponível */});
  return()=>{alive=false;};
 },[controller,online,scope,needed]);
 useEffect(()=>{
  if(reported.scope!==scope||!reported.rows.length)return;
  void (async()=>{
   const plan=planAutoBillPayments(reported.rows,readConfirmedBillPayments(localStorage,scope),readDismissedBillPayments(localStorage,scope),data);
   for(const row of plan){
    try{await confirmUnallocatedConnectedPayment(scope,row.eventId,()=>{confirmBillPayment(localStorage,scope,row.cardId,row.payment,row.bank,data,row.eventId,row.onlyCard);window.dispatchEvent(new Event('atlas:card-payment-links-changed'));});}
    catch{/* já vinculado a uma fatura cadastrada, ou mudou no meio */}
   }
  })().catch(()=>{/* histórico local ilegível não é sobrescrito */});
 },[reported,scope,data]);
}
