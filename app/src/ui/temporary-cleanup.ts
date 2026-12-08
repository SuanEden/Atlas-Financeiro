import {isEntitySelectable,type LocalFinancialState} from '../domain';
import {groupMovementHistory} from './financial-view';
export type CleanupProtection={eventIds:string[];accountIds:string[]};
export function cleanupPlan(state:LocalFinancialState,owner:string,protectedRows:CleanupProtection){
 const linked=new Set(protectedRows.eventIds),linkedAccounts=new Set(protectedRows.accountIds);
 const groups=groupMovementHistory(state.events.filter(e=>e.userId===owner));
 const protectedGroups=groups.filter(g=>[g.current,...g.history].some(e=>e.source!=='manual'||linked.has(e.id)));
 const protectedIds=new Set(protectedGroups.flatMap(g=>[g.current,...g.history].map(e=>e.id)));
 const totals=new Map<string,bigint>();
 for(const s of state.settlements)if(s.userId===owner)totals.set(s.eventId,(totals.get(s.eventId)??0n)+s.amountCents);
 const candidates=groups.filter(g=>!g.cancelled&&!protectedIds.has(g.current.id)&&g.current.source==='manual'&&g.current.amountCents!==0n);
 const blocked=candidates.filter(({current:e})=>e.status==='confirmed'&&(totals.get(e.id)??0n)!==e.amountCents);
 const blockedIds=new Set(blocked.map(g=>g.current.id));
 const manual=candidates.filter(g=>!blockedIds.has(g.current.id)).map(g=>g.current.id);
 const active=new Set(groups.filter(g=>!g.cancelled).map(g=>g.current.id));
 const planned=new Set(manual),protectedCategories=new Set(state.events.filter(e=>e.userId===owner&&(protectedIds.has(e.id)||(!planned.has(e.id)&&active.has(e.id)))&&e.categoryId).map(e=>e.categoryId!));
 // Keep the ancestors of protected categories as well.
 for(let changed=true;changed;){changed=false;for(const c of state.categories)if(c.userId===owner&&protectedCategories.has(c.id)&&c.parentId&&!protectedCategories.has(c.parentId)){protectedCategories.add(c.parentId);changed=true;}}
 const categories=state.categories.filter(c=>c.userId===owner&&isEntitySelectable(state.entityLifecycles??[],owner,'category',c.id)&&!protectedCategories.has(c.id)).sort((a,b)=>Number(!!b.parentId)-Number(!!a.parentId)).map(c=>c.id);
 const accounts=state.accounts.filter(a=>a.userId===owner&&/^teste(?:\s|$|[.:-])/i.test(a.name.trim())&&isEntitySelectable(state.entityLifecycles??[],owner,'account',a.id)&&!linkedAccounts.has(a.id)&&!state.events.some(e=>e.userId===owner&&(e.accountId===a.id||e.transferAccountId===a.id))&&!(state.accountReconciliations??[]).some(r=>r.userId===owner&&r.accountId===a.id)).map(a=>a.id);
 return {manual,categories,accounts,protectedGroups:protectedGroups.length,blockedManual:blocked.length,manualLabels:manual.map(id=>state.events.find(e=>e.id===id)!.description),categoryLabels:categories.map(id=>state.categories.find(c=>c.id===id)!.name),accountLabels:accounts.map(id=>state.accounts.find(a=>a.id===id)!.name)};
}
