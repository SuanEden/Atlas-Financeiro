import {formatBRL as realBRL,type MoneyCents} from '../domain';

/* Olhinho: esconde os valores só na tela. Campos de digitar, exportações e cópias usam o valor verdadeiro. */
const KEY='nexo.bank.hide-values';
export const HIDDEN_MONEY='R$ •••••';
let hidden=false;
try{hidden=localStorage.getItem(KEY)==='1';}catch{/* sem armazenamento, começa visível */}

export const isMoneyHidden=()=>hidden;
export function setMoneyHidden(next:boolean){
  hidden=next;
  try{next?localStorage.setItem(KEY,'1'):localStorage.removeItem(KEY);}catch{/* vale só enquanto o app estiver aberto */}
}
export {realBRL};
export const formatBRL=(value:MoneyCents)=>hidden?HIDDEN_MONEY:realBRL(value);
/** Para os textos que formatam o próprio número (bancos e eixos de gráfico). */
export const maskMoney=(text:string)=>hidden?HIDDEN_MONEY:text;
