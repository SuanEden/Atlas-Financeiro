import type {Category} from '../domain';
import {normalizeCategoryName} from '../application/category-library';
const rules=[
 {pattern:/^uber(?:\s|\*|$)/,group:'Transporte',names:['Aplicativos','Transporte por aplicativo']},
 {pattern:/^spotify(?:\s|\*|$)/,group:'Comunicação e tecnologia',names:['Spotify','Assinaturas']},
 {pattern:/^chatgpt(?:\s|\*|$)/,group:'Comunicação e tecnologia',names:['ChatGPT','Assinaturas']},
 {pattern:/^(supermercado|hipermercado)(?:\s|\*|$)/,group:'Alimentação',names:['Mercado','Supermercado e mercado']},
 {pattern:/^(padaria|panificadora)(?:\s|\*|$)/,group:'Alimentação',names:['Padaria']},
 {pattern:/^(farmacia|drogaria)(?:\s|\*|$)/,group:'Saúde',names:['Medicamentos','Farmácia']},
];
/** Explicit suggestions only; never creates categories or changes a ledger entry. */
export function suggestExpenseCategory(description:string,categories:readonly Category[]){
 const normalized=normalizeCategoryName(description);
 if(!normalized||normalized.length>500||/\b(pix|fatura|estorno|transferencia|aplicacao|resgate|pagamento)\b/.test(normalized))return;
 const rule=rules.find(r=>r.pattern.test(normalized));if(!rule)return;
 const eligible=categories.filter(c=>c.kind!=='income');
 const parents=eligible.filter(c=>!c.parentId&&normalizeCategoryName(c.name)===normalizeCategoryName(rule.group));
 if(parents.length!==1)return;
 for(const name of rule.names){
  const rows=eligible.filter(c=>c.parentId===parents[0]!.id&&normalizeCategoryName(c.name)===normalizeCategoryName(name));
  if(rows.length>1)return;
  if(rows.length===1)return {categoryId:rows[0]!.id,label:parents[0]!.name+' > '+rows[0]!.name};
 }
}
