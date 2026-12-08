import { NexoSelect } from './NexoSelect';
import {useMemo,useState} from 'react';
import type {LocalFinancialState} from '../domain';
import {BookOpen,ChevronRight} from 'lucide-react';
import {categoryLibrary,resolveLibrarySelection,toggleLibrarySelection,normalizeCategoryName,previewCategoryLibrary} from '../application/category-library';
export function CategoryLibrary({onImport,busy,state}:{onImport:(keys:string[])=>Promise<number>;busy:boolean;state:LocalFinancialState}){
 const [selected,setSelected]=useState<string[]>([]),[saving,setSaving]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [confirmed,setConfirmed]=useState('');
 const preview=useMemo(()=>{try{return {rows:previewCategoryLibrary(state,selected),error:''};}catch(e){return {rows:[],error:e instanceof Error?e.message:'Não foi possível conferir.'};}},[state,selected]);
 const signature=JSON.stringify(preview.rows);
 const toggle=(key:string)=>{setConfirmed('');setSelected(old=>toggleLibrarySelection(old,key));};
 async function apply(){if(saving||busy||!selected.length||preview.error||confirmed!==signature)return;setSaving(true);setNotice('');setError('');try{const count=await onImport(selected);setNotice(count?count+' categorias adicionadas à base local. Confira a sincronização.':'As categorias escolhidas já estão cadastradas.');setSelected([]);setConfirmed('');}catch(e){setError(e instanceof Error?e.message:'Não foi possível concluir. Confira as categorias já criadas antes de repetir.');}finally{setSaving(false);}}
 const [query,setQuery]=useState(''),[nature,setNature]=useState<'all'|'income'|'expense'>('all');
 const parents=categoryLibrary.filter(template=>!template.parentKey&&(nature==='all'||template.kind===nature)&&[template,...categoryLibrary.filter(c=>c.parentKey===template.key)].some(c=>normalizeCategoryName(c.name).includes(normalizeCategoryName(query))));
 return <details className="category-library"><summary><span className="account-icon"><BookOpen size={21}/></span><span><strong>Biblioteca de categorias</strong><small>Selecione somente o que combina com suas finanças.</small></span><ChevronRight size={20}/></summary>
 <div className="category-library-body"><p className="form-note">Subcategorias incluem automaticamente a categoria superior. Nenhum lançamento existente será modificado. Categorias equivalentes serão reutilizadas.</p>
 <div className="category-library-filters"><label>Buscar na biblioteca<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Ex.: Spotify, transporte"/></label><label>Filtrar receitas e despesas<NexoSelect value={nature} onChange={e=>setNature(e.target.value as typeof nature)}><option value="all">Todas</option><option value="expense">Despesas</option><option value="income">Receitas</option></NexoSelect></label></div>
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
 {selected.length>0?<section aria-label="Prévia de categorias"><p><strong>{preview.rows.filter(r=>r.existingId===null).length} novas · {preview.rows.filter(r=>r.existingId!==null).length} já cadastradas</strong></p>{preview.error?<p role="alert">{preview.error}</p>:<><ul>{preview.rows.map(row=><li key={row.key}>{row.name} — {row.existingId===null?'Criar':'Reutilizar'}</li>)}</ul><label className="bank-import-consent"><input type="checkbox" checked={confirmed===signature} disabled={busy||saving} onChange={e=>setConfirmed(e.target.checked?signature:'')}/> Conferi a prévia e mantenho uma cópia atualizada antes de adicionar.</label></>}</section>:null}
 {error?<p role="alert" className="form-error">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}
 <div className="category-library-actions"><button className="button button--secondary" type="button" disabled={saving||busy} onClick={()=>{setConfirmed('');setSelected([]);}}>Limpar seleção</button><button type="button" className="button button--primary" disabled={busy||saving||!selected.length||!!preview.error||confirmed!==signature} onClick={()=>void apply()}>{saving?'Adicionando…':'Adicionar selecionadas'}</button></div></div></details>;
}
