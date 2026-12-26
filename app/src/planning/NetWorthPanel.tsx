import {useState} from 'react';
import {Fold,Hero} from '../ui/PhoneFold';
import {usePhone} from '../ui/use-phone';
import {LineChart} from 'lucide-react';
import {formatBRL,parseBRL,type LocalFinancialState} from '../domain';
import type {FinancialPlan,NetWorthSnapshot} from './model';
import {netWorthBase,netWorthValue} from './net-worth';
import {formatFinancialDate} from '../ui/financial-view';
export function NetWorthPanel({plan,ledger,change,busy,onFailure}:{plan:FinancialPlan;ledger:LocalFinancialState;change:(fn:(p:FinancialPlan)=>FinancialPlan)=>Promise<void>;busy:boolean;onFailure:(e:unknown)=>void}){
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const base=netWorthBase(ledger,today),[assets,setAssets]=useState(''),[debts,setDebts]=useState(''),[ack,setAck]=useState(false);
 const rows=[...(plan.netWorthSnapshots??[])].sort((a,b)=>b.date.localeCompare(a.date));
 const phone=usePhone();
 async function save(){
  if(base.balanceCents===null||!ack)throw new Error('Concilie as contas e confirme os valores externos.');
  const externalAssets=parseBRL(assets),externalLiabilities=parseBRL(debts);
  if(externalAssets<0n||externalLiabilities<0n)throw new Error('Informe valores externos não negativos; use zero quando não houver.');
  const previous=rows.find(r=>r.date===today);
  if(previous&&!window.confirm('Substituir apenas a posição patrimonial declarada de hoje?'))return;
  const snapshot:NetWorthSnapshot={date:today,accountBalanceCents:base.balanceCents.toString(),externalAssetsCents:externalAssets.toString(),externalLiabilitiesCents:externalLiabilities.toString(),accountCount:base.count};
  await change(p=>{const current=(p.netWorthSnapshots??[]).find(r=>r.date===today);if(JSON.stringify(current)!==JSON.stringify(previous))throw new Error('Posição alterada em outro dispositivo. Confira novamente.');return {...p,netWorthSnapshots:[...(p.netWorthSnapshots??[]).filter(r=>r.date!==today),snapshot]};});setAck(false);
 }
 const form=<><div className="planning-grid"><label>Bens e ativos externos (R$)<input inputMode="decimal" value={assets} onChange={e=>{setAssets(e.target.value);setAck(false);}} placeholder="0,00"/></label><label>Dívidas externas não refletidas (R$)<input inputMode="decimal" value={debts} onChange={e=>{setDebts(e.target.value);setAck(false);}} placeholder="0,00"/></label></div><label className="planning-check"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>Conferi os valores e excluí duplicidades; os valores zero são intencionais.</label><button type="button" className="button button--primary" disabled={busy||!ack||base.balanceCents===null||!assets.trim()||!debts.trim()} onClick={()=>void save().catch(onFailure)}>Salvar posição de hoje</button></>;
 const history=rows.length?<div className="insight-table-wrap"><table className="insight-table"><thead><tr><th>Data</th><th>Contas</th><th>Ativos externos</th><th>Dívidas externas</th><th>Patrimônio líquido</th></tr></thead><tbody>{rows.map(r=><tr key={r.date}><td>{formatFinancialDate(r.date)}</td><td>{formatBRL(BigInt(r.accountBalanceCents))}</td><td>{formatBRL(BigInt(r.externalAssetsCents))}</td><td>{formatBRL(BigInt(r.externalLiabilitiesCents))}</td><td>{formatBRL(netWorthValue(r))}</td></tr>)}</tbody></table></div>:<p>Nenhuma posição registrada.</p>;
 if(phone)return <section className="planning-section nx-phone" aria-label="Patrimônio líquido declarado">
  <Hero label="Patrimônio declarado" value={rows[0]?formatBRL(netWorthValue(rows[0])):'Não informado'} sub={rows[0]?'Posição de '+formatFinancialDate(rows[0].date):'Registre a primeira posição'}/>
  <Fold primary title="Registrar posição de hoje" subtitle={'Saldo conciliado: '+(base.balanceCents===null?'a conciliar':formatBRL(base.balanceCents))}><p className="form-note">O saldo conciliado inclui investimentos registrados nas contas, valores reservados e saldos negativos. Não some novamente posições por ativo ou dívidas já refletidas nesses saldos. Transporte e recebimentos a conciliar ficam fora. Informe bens e dívidas externos ainda não representados nas contas; a estimativa só é completa se você conferir todos eles.</p><div className="forecast-grid"><div><span>Saldo contábil conciliado</span><strong>{base.balanceCents===null?'A conciliar':formatBRL(base.balanceCents)}</strong><small>{base.reconciled} de {base.count} contas elegíveis</small></div><div><span>Última posição declarada</span><strong>{rows[0]?formatBRL(netWorthValue(rows[0])):'Não informada'}</strong><small>{rows[0]?formatFinancialDate(rows[0].date):'Registre a primeira posição'}</small></div></div>{form}</Fold>
  <Fold title="Evolução do patrimônio" subtitle={rows.length+' posição(ões)'} icon={LineChart} color="var(--nexo-cat-transporte)">{history}</Fold>
 </section>;
 return <section className="planning-section" aria-label="Patrimônio líquido declarado"><h2>Patrimônio líquido declarado</h2><p className="form-note">O saldo conciliado inclui investimentos registrados nas contas, valores reservados e saldos negativos. Não some novamente posições por ativo ou dívidas já refletidas nesses saldos. Transporte e recebimentos a conciliar ficam fora. Informe bens e dívidas externos ainda não representados nas contas; a estimativa só é completa se você conferir todos eles.</p><div className="forecast-grid"><div><span>Saldo contábil conciliado</span><strong>{base.balanceCents===null?'A conciliar':formatBRL(base.balanceCents)}</strong><small>{base.reconciled} de {base.count} contas elegíveis</small></div><div><span>Última posição declarada</span><strong>{rows[0]?formatBRL(netWorthValue(rows[0])):'Não informada'}</strong><small>{rows[0]?formatFinancialDate(rows[0].date):'Registre a primeira posição'}</small></div></div>{form}<h3>Evolução patrimonial declarada</h3>{history}</section>;
}
