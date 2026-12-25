import {useEffect,useState} from 'react';
import type {LocalFinancialState} from '../domain';
import {readOverrides,writeOverrides,overridesChanged} from '../application/category-overrides';
import {readPatterns} from '../application/category-patterns';
import {readKeywordRules} from '../application/keyword-rules';
import {readBankRefundLinks,writeBankRefundLinks,refundLinksChanged} from '../application/bank-refund-links';
import {LiabilityStore} from '../application/liability-store';
import type {LiabilityRecord} from '../domain/liabilities';
import {planOwnTransfers,readOwnTransfers,writeOwnTransfers,ownTransfersChanged} from './own-transfers';
import {planFixedBills,readFixedBills,writeFixedBills,fixedBillsChanged} from './fixed-bills';
import {applyAutoPayments,planAutoCategories,planAutoPayments,planAutoRefunds} from './automation';

const dismissedKey=(scope:string)=>'nexo:auto-refunds-dismissed:v1:'+scope;
const readDismissed=(scope:string)=>{try{const rows:unknown=JSON.parse(localStorage.getItem(dismissedKey(scope))??'[]');return new Set(Array.isArray(rows)?rows.filter((x):x is string=>typeof x==='string'):[]);}catch{return new Set<string>();}};
/** Vínculo desfeito pela pessoa não volta sozinho. */
export function dismissAutoRefund(scope:string,refundId:string){localStorage.setItem(dismissedKey(scope),JSON.stringify([...readDismissed(scope).add(refundId)]));}

export type AutomationResult={categories:number;refunds:number;payments:number;transfers:number;bills:number;missing:string[]};
const nothing:AutomationResult={categories:0,refunds:0,payments:0,transfers:0,bills:0,missing:[]};

type Args={ready:boolean;state:LocalFinancialState;owner:string;serverId:string;today:string;records:LiabilityRecord[]};
/** state precisa vir com classificações e estornos locais já aplicados. */
export function useAutomation({ready,state,owner,serverId,today,records}:Args){
  const scope=serverId+':'+owner;
  const [done,setDone]=useState({scope,result:nothing});
  useEffect(()=>{
    if(!ready)return;
    let alive=true;
    const timer=window.setTimeout(()=>{void (async()=>{
      const count={categories:0,refunds:0,payments:0,transfers:0,bills:0};let missing:string[]=[];
      /* cada automação falha sozinha: dado local ilegível não é sobrescrito */
      try{
        const links=readBankRefundLinks(localStorage,scope),added=planAutoRefunds(state,owner,links,readDismissed(scope));
        if(added.length){writeBankRefundLinks(localStorage,scope,[...links,...added]);count.refunds=added.length;window.dispatchEvent(new Event(refundLinksChanged));}
      }catch{/* mantém os vínculos como estão */}
      try{
        const own=readOwnTransfers(localStorage,scope),classified=new Set(readOverrides(localStorage,scope).flatMap(r=>r.categoryId?[r.eventId]:[]));
        const added=planOwnTransfers(state,owner,own,classified);
        if(added.length){writeOwnTransfers(localStorage,scope,{...own,links:[...own.links,...added]});count.transfers=added.length;window.dispatchEvent(new Event(ownTransfersChanged));}
      }catch{/* mantém as marcações como estão */}
      try{
        const fixed=readFixedBills(localStorage,scope),added=planFixedBills(state,owner,fixed);
        if(added.length){writeFixedBills(localStorage,scope,{...fixed,links:[...fixed.links,...added]});count.bills=added.length;window.dispatchEvent(new Event(fixedBillsChanged));}
      }catch{/* mantém as marcações como estão */}
      try{
        const rows=readOverrides(localStorage,scope);
        const plan=planAutoCategories(state,owner,rows,readPatterns(localStorage,scope),readKeywordRules(localStorage,scope));
        missing=plan.missing;
        if(plan.updates.length){writeOverrides(localStorage,scope,[...rows,...plan.updates]);count.categories=plan.updates.length;window.dispatchEvent(new Event(overridesChanged));}
      }catch{/* mantém as classificações como estão */}
      if(planAutoPayments(records,state,owner,today).length){
        const store=new LiabilityStore(owner,serverId);
        try{
          let linked=0;const next=await applyAutoPayments(await store.read(),state,owner,today);linked=next.count;
          if(linked){await store.update(()=>next.records);count.payments=linked;}
        }catch{/* registro mudou no meio: tenta na próxima */}finally{store.close();}
      }
      if(alive)setDone(old=>{const base=old.scope===scope?old.result:nothing;return {scope,result:{categories:base.categories+count.categories,refunds:base.refunds+count.refunds,payments:base.payments+count.payments,transfers:base.transfers+count.transfers,bills:base.bills+count.bills,missing}};});
    })();},400);
    return()=>{alive=false;window.clearTimeout(timer);};
  },[ready,state,owner,serverId,today,records,scope]);
  return done.scope===scope?done.result:nothing;
}
