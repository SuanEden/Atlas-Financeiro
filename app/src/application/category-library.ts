import {isEntitySelectable,type Category,type LocalFinancialState} from '../domain';
export type CategoryTemplate={key:string;name:string;kind:'income'|'expense';parentKey?:string};
const groups:[string,'income'|'expense',string[]][]=[
 ['Alimentação','expense',['Mercado','Lanches','Restaurantes','Delivery','Padaria','Açaí e sobremesas','Outros alimentos']],
 ['Moradia','expense',['Aluguel','Água','Energia','Internet','Manutenção','Produtos domésticos','Condomínio']],
 ['Transporte','expense',['Transporte público','Combustível','Aplicativos','Manutenção de veículo','Estacionamento','Pedágio']],
 ['Saúde','expense',['Consultas','Medicamentos','Exames','Academia','Suplementos','Plano de saúde']],
 ['Educação','expense',['Mensalidades','Cursos','Material','Livros','Inscrições e certificados']],
 ['Comunicação e tecnologia','expense',['Telefone','Assinaturas','Equipamentos','ChatGPT','Spotify','Streaming','Software e serviços digitais']],
 ['Lazer','expense',['Passeios','Jogos','Entretenimento','Cinema','Viagens']],
 ['Cuidados pessoais','expense',['Higiene','Vestuário','Barbearia','Calçados','Acessórios']],
 ['Obrigações financeiras','expense',['Juros e encargos','Tarifas bancárias','Impostos e taxas']],
 ['Doações','expense',['Dízimos','Ofertas','Presentes']],
 ['Outras despesas','expense',[]],
 ['Renda do trabalho','income',['Salário','Estágio','Serviços','Trabalho autônomo','Comissões']],
 ['Outras receitas','income',['Rendimentos','Receitas diversas','Presentes recebidos','Aluguel recebido']],
 ['Reembolsos','income',['Transporte','Compras','Despesas profissionais','Despesas compartilhadas']],
 ['Patrimônio','expense',['Reparos','Seguros','Manutenção de bens']]
];
export const categoryLibrary:CategoryTemplate[]=groups.flatMap(([name,kind,children],i)=>{
 const key='group-'+i;
 return [{key,name,kind},...children.map((name,j)=>({key:key+'-'+j,name,kind,parentKey:key}))];
});
export const normalizeCategoryName=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
export function findLibraryMatch(state:LocalFinancialState,template:CategoryTemplate,parentId?:string):Category|undefined{
 const matches=state.categories.filter(c=>normalizeCategoryName(c.name)===normalizeCategoryName(template.name)&&c.parentId===parentId&&(c.kind===template.kind||c.kind==='both'));
 if(matches.length>1)throw new Error('Há categorias equivalentes. Resolva a duplicidade antes de importar: '+template.name);
 if(matches[0]&&!isEntitySelectable(state.entityLifecycles??[],matches[0].userId,'category',matches[0].id))throw new Error('Reative a categoria arquivada antes de importar: '+template.name);
 return matches[0];
}
export function resolveLibrarySelection(keys:readonly string[]):CategoryTemplate[]{
 const selected=new Set(keys);
 if([...selected].some(key=>!categoryLibrary.some(t=>t.key===key)))throw new Error('Categoria sugerida inválida.');
 for(const t of categoryLibrary)if(selected.has(t.key)&&t.parentKey)selected.add(t.parentKey);
 return categoryLibrary.filter(t=>selected.has(t.key));
}

export function toggleLibrarySelection(keys:readonly string[],key:string):string[]{
 const target=categoryLibrary.find(template=>template.key===key);
 if(!target)throw new Error('Categoria sugerida inválida.');
 const selected=new Set(keys);
 if(selected.has(key)){
  selected.delete(key);
  if(!target.parentKey)for(const child of categoryLibrary)if(child.parentKey===key)selected.delete(child.key);
 }else{
  selected.add(key);
  if(target.parentKey)selected.add(target.parentKey);
 }
 return categoryLibrary.filter(template=>selected.has(template.key)).map(template=>template.key);
}

/** Read-only preview using the same name, kind and parent match as the importer.
 * A child of a not-yet-created parent cannot already exist under that parent. */
export function previewCategoryLibrary(state:LocalFinancialState,keys:readonly string[]){
 const resolved=new Map<string,string>();
 return resolveLibrarySelection(keys).map(template=>{
  const parentId=template.parentKey?resolved.get(template.parentKey):undefined;
  const existing=!template.parentKey||parentId?findLibraryMatch(state,template,parentId):undefined;
  if(existing)resolved.set(template.key,existing.id);
  return {key:template.key,name:template.name,kind:template.kind,parentKey:template.parentKey??null,existingId:existing?.id??null};
 });
}
