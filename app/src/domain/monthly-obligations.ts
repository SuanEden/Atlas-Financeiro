export type DueRow={date:string;remainingCents:bigint;paidCents:bigint;superseded:boolean};
export function monthlyObligations<T extends DueRow>(rows:readonly T[],today:string){
 const month=today.slice(0,7),active=rows.filter(r=>!r.superseded);
 const overdue=active.filter(r=>r.date<today&&r.remainingCents>0n);
 const current=active.filter(r=>r.date.slice(0,7)===month);
 const future=active.filter(r=>r.date.slice(0,7)>month&&r.remainingCents>0n);
 const sum=(r:readonly T[])=>r.reduce((n,x)=>n+x.remainingCents,0n);
 return {overdue,current,future,overdueTotal:sum(overdue),currentTotal:sum(current),currentToPay:sum(current.filter(r=>r.date>=today)),futureTotal:sum(future),currentPaid:current.reduce((n,x)=>n+x.paidCents,0n)};
}
