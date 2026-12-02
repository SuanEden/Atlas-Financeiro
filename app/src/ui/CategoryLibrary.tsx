import {useState} from 'react';
import {BookOpen,ChevronRight} from 'lucide-react';
import {categoryLibrary,resolveLibrarySelection} from '../application/category-library';
export function CategoryLibrary({onImport,busy}:{onImport:(keys:string[])=>Promise<number>;busy:boolean}){
 const [selected,setSelected]=useState<string[]>([]),[saving,setSaving]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const toggle=(key:string)=>setSelected(old=>old.includes(key)?old.filter(x=>x!==key):[...old,key]);
 async function apply(){if(saving||busy||!selected.length)return;setSaving(true);setNotice('');setError('');try{const count=await onImport(selected);setNotice(count?count+' categorias adicionadas à base local. Confira a sincronização.':'As categorias escolhidas já estão cadastradas.');setSelected([]);}catch(e){setError(e instanceof Error?e.message:'Não foi possível concluir. Confira as categorias já criadas antes de repetir.');}finally{setSaving(false);}}
 return <details className="category-library"><summary><span className="account-icon"><BookOpen size={21}/></span><span><strong>Biblioteca de categorias</strong><small>Selecione somente o que combina com suas finanças.</small></span><ChevronRight size={20}/></summary>
 <div className="category-library-body"><p className="form-note">Subcategorias incluem automaticamente a categoria superior. Nenhum lançamento existente será modificado. Categorias equivalentes serão reutilizadas.</p>
 <div className="category-library-grid">{categoryLibrary.filter(t=>!t.parentKey).map(parent=><fieldset key={parent.key}><legend>{parent.kind==='income'?'Receita':'Despesa'}</legend><label><input type="checkbox" checked={selected.includes(parent.key)} disabled={saving} onChange={()=>toggle(parent.key)}/><strong>{parent.name}</strong></label>{categoryLibrary.filter(t=>t.parentKey===parent.key).map(child=><label key={child.key} className="category-library-child"><input type="checkbox" checked={selected.includes(child.key)} disabled={saving} onChange={()=>toggle(child.key)}/>{child.name}</label>)}</fieldset>)}</div>
 <p role="status">{resolveLibrarySelection(selected).length} categorias/subcategorias selecionadas, incluindo pais necessários.</p>
 {error?<p role="alert" className="form-error">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}
 <div className="category-library-actions"><button className="button button--secondary" type="button" disabled={saving} onClick={()=>setSelected([])}>Limpar seleção</button><button type="button" className="button button--primary" disabled={busy||saving||!selected.length} onClick={()=>void apply()}>{saving?'Adicionando…':'Adicionar selecionadas'}</button></div></div></details>;
}
