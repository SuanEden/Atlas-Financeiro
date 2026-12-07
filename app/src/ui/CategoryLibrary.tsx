import {useState} from 'react';
import {BookOpen,ChevronRight} from 'lucide-react';
import {categoryLibrary,resolveLibrarySelection,toggleLibrarySelection,normalizeCategoryName} from '../application/category-library';
export function CategoryLibrary({onImport,busy}:{onImport:(keys:string[])=>Promise<number>;busy:boolean}){
 const [selected,setSelected]=useState<string[]>([]),[saving,setSaving]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const toggle=(key:string)=>setSelected(old=>toggleLibrarySelection(old,key));
 async function apply(){if(saving||busy||!selected.length)return;setSaving(true);setNotice('');setError('');try{const count=await onImport(selected);setNotice(count?count+' categorias adicionadas à base local. Confira a sincronização.':'As categorias escolhidas já estão cadastradas.');setSelected([]);}catch(e){setError(e instanceof Error?e.message:'Não foi possível concluir. Confira as categorias já criadas antes de repetir.');}finally{setSaving(false);}}
 const [query,setQuery]=useState(''),[nature,setNature]=useState<'all'|'income'|'expense'>('all');
 const parents=categoryLibrary.filter(template=>!template.parentKey&&(nature==='all'||template.kind===nature)&&[template,...categoryLibrary.filter(c=>c.parentKey===template.key)].some(c=>normalizeCategoryName(c.name).includes(normalizeCategoryName(query))));
 return <details className="category-library"><summary><span className="account-icon"><BookOpen size={21}/></span><span><strong>Biblioteca de categorias</strong><small>Selecione somente o que combina com suas finanças.</small></span><ChevronRight size={20}/></summary>
 <div className="category-library-body"><p className="form-note">Subcategorias incluem automaticamente a categoria superior. Nenhum lançamento existente será modificado. Categorias equivalentes serão reutilizadas.</p>
 <div className="category-library-filters"><label>Buscar na biblioteca<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Ex.: Spotify, transporte"/></label><label>Filtrar receitas e despesas<select value={nature} onChange={e=>setNature(e.target.value as typeof nature)}><option value="all">Todas</option><option value="expense">Despesas</option><option value="income">Receitas</option></select></label></div>
 {parents.length===0?<p>Nenhuma categoria encontrada.</p>:null}
 <div className="category-library-grid">{parents.map(parent=>{
  const children=categoryLibrary.filter(template=>template.parentKey===parent.key);
  const selectedCount=[parent,...children].filter(template=>selected.includes(template.key)).length;
  return <details className="category-library-group" key={parent.key}>
   <summary><span><strong>{parent.name}</strong><small>{parent.kind==='income'?'Receita':'Despesa'} · {selectedCount?selectedCount+' selecionada(s)':children.length+1+' opções'}</small></span><ChevronRight size={17}/></summary>
   <fieldset><legend>Selecione as categorias</legend>
    <label><input type="checkbox" checked={selected.includes(parent.key)} disabled={saving||busy} onChange={()=>toggle(parent.key)}/><strong>{parent.name}</strong></label>
    {children.map(child=><label key={child.key} className="category-library-child"><input type="checkbox" checked={selected.includes(child.key)} disabled={saving||busy} onChange={()=>toggle(child.key)}/>{child.name}</label>)}
   </fieldset>
  </details>;
 })}</div>
 <p role="status">{resolveLibrarySelection(selected).length} categorias/subcategorias selecionadas, incluindo pais necessários.</p>
 {error?<p role="alert" className="form-error">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}
 <div className="category-library-actions"><button className="button button--secondary" type="button" disabled={saving||busy} onClick={()=>setSelected([])}>Limpar seleção</button><button type="button" className="button button--primary" disabled={busy||saving||!selected.length} onClick={()=>void apply()}>{saving?'Adicionando…':'Adicionar selecionadas'}</button></div></div></details>;
}
