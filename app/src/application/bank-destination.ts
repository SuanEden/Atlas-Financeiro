import {isEntitySelectable,type FinancialDataset} from '../domain';
/** Bank destination must be owned, active and not an investment position. Archived history is never selectable. */
export function eligibleBankAccounts(state:FinancialDataset,owner:string){
 return state.accounts.filter(a=>a.userId===owner&&a.kind!=='investment'&&isEntitySelectable(state.entityLifecycles??[],owner,'account',a.id));
}
