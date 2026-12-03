import {isEntitySelectable,type Category,type LocalFinancialState} from '../domain';
export type CategoryTemplate={key:string;name:string;kind:'income'|'expense';parentKey?:string};
const groups:[string,'income'|'expense',string[]][]=[
 ['Alimentação','expense',['Mercado','Lanches','Restaurantes','Delivery']],
 ['Moradia','expense',['Aluguel','Água','Energia','Internet','Manutenção']],
 ['Transporte','expense',['Transporte público','Combustível','Aplicativos','Manutenção de veículo']],
 ['Saúde','expense',['Consultas','Medicamentos','Exames']],
 ['Educação','expense',['Mensalidades','Cursos','Material']],
 ['Comunicação e tecnologia','expense',['Telefone','Assinaturas','Equipamentos']],
 ['Lazer','expense',['Passeios','Jogos','Entretenimento']],
 ['Cuidados pessoais','expense',['Higiene','Vestuário']],
 ['Obrigações financeiras','expense',['Juros e encargos','Tarifas bancárias']],
 ['Doações','expense',['Dízimos','Ofertas','Presentes']],
 ['Outras despesas','expense',[]],
 ['Renda do trabalho','income',['Salário','Estágio','Serviços']],
 ['Outras receitas','income',['Rendimentos','Receitas diversas']]
];
export const categoryLibrary:CategoryTemplate[]=groups.flatMap(([name,kind,children],i)=>{
 const key='group-'+i;
 return [{key,name,kind},...children.map((name,j)=>({key:key+'-'+j,name,kind,parentKey:key}))];
});
const normalize=(value:string)=>value.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
export function findLibraryMatch(state:LocalFinancialState,template:CategoryTemplate,parentId?:string):Category|undefined{
 const matches=state.categories.filter(c=>normalize(c.name)===normalize(template.name)&&c.parentId===parentId&&(c.kind===template.kind||c.kind==='both'));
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
