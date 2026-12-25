import type {AutomationResult} from './use-automation';

export function AutomationNote({result,onCategories}:{result:AutomationResult;onCategories:()=>void}){
  const parts=[
    result.categories?result.categories+' gasto(s) classificado(s)':'',
    result.refunds?result.refunds+' estorno(s) vinculado(s)':'',
    result.payments?result.payments+' pagamento(s) de dívida vinculado(s)':'',
    result.transfers?result.transfers+' transferência(s) entre suas contas':'',
    result.bills?result.bills+' conta(s) fixa(s) baixada(s)':'',
  ].filter(Boolean);
  if(!parts.length&&!result.missing.length)return null;
  return <div className="automation-note">
    {parts.length?<p>Feito automaticamente: {parts.join(', ')}.</p>:null}
    {result.missing.length?<p>Há gastos reconhecidos sem categoria para receber ({result.missing.join(', ')}). <button type="button" className="text-button" onClick={onCategories}>Adicionar categorias</button></p>:null}
  </div>;
}
