/* Categorias no celular (etapa 5, desenho aprovado em 26/12/2026). As ações são as de
   CategoriesView; aqui fica só a forma de mostrar. */
import {useState,type CSSProperties,type ReactNode} from 'react';
import {AlertTriangle,Archive,BookOpen,ChevronRight,Pencil,Plus,RefreshCcw,Search,Trash2,type LucideIcon} from 'lucide-react';
import type {Category} from '../domain';
import {categoryStyle} from './category-style';
import {Sheet} from './PhoneLists';
import './phone-lists.css';
import './phone-categories.css';

export function Row({id,icon:Icon,color,title,subtitle,onClick}:{id?:string;icon:LucideIcon;color:string;title:string;subtitle:string;onClick:()=>void}){
  return <button type="button" className="nx-item" data-nexo-record={id} style={{'--cat':color} as CSSProperties} onClick={onClick}>
    <span className="nx-item-icon" aria-hidden="true"><Icon size={20}/></span>
    <span className="nx-item-main"><b>{title}</b><small>{subtitle}</small></span>
    <ChevronRight className="nx-cat-go" size={20} aria-hidden="true"/>
  </button>;
}
export function SheetHead({icon:Icon,color,name,info}:{icon:LucideIcon;color:string;name:string;info:string}){
  return <div className="movement-main nx-detail-head" style={{'--cat':color} as CSSProperties}>
    <span className="nx-detail-icon" aria-hidden="true"><Icon size={30}/></span>
    <span className="movement-name-line"><strong>{name}</strong></span>
    <small>{info}</small>
  </div>;
}

export function PhoneCategories({categories,active,archived,pending,describe,canManage,integration,removalError,removedCount,onAdd,onEdit,onDelete,onRestore,onReview,onRemoveArchived,onUndoRemoval,library}:{
  categories:readonly Category[];active:readonly Category[];archived:readonly Category[];pending:number;describe:(category:Category)=>string;
  canManage:boolean;integration:boolean;removalError?:string|undefined;removedCount:number;onAdd:()=>void;
  onEdit?:((category:Category)=>void)|undefined;onDelete?:((category:Category)=>void)|undefined;onRestore?:((category:Category)=>void)|undefined;
  onReview?:(()=>void)|undefined;onRemoveArchived?:((ids:string[])=>void)|undefined;onUndoRemoval?:(()=>void)|undefined;library?:ReactNode;
}){
  const [search,setSearch]=useState(''),[openId,setOpenId]=useState(''),[panel,setPanel]=useState<'library'|'archived'|null>(null);
  const clean=(text:string)=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('pt-BR').trim();
  const shown=[...active].filter(c=>clean(c.name+' '+describe(c)).includes(clean(search))).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  const open=active.find(c=>c.id===openId),openLook=open?categoryStyle(open,categories):undefined;
  const then=(action:()=>void)=>{setOpenId('');setPanel(null);action();};
  return <div className="page-content categories-center nx-phone nx-categories">
    <h1 className="sr-only">Categorias</h1>
    <section className="nx-hero" aria-label="Resumo das categorias">
      <div className="nx-hero-top"><span>Suas categorias</span></div>
      <strong>{active.length===0?'Nenhuma ainda':active.length+(active.length===1?' ativa':' ativas')}</strong>
      <p>{active.length?'Toque numa para editar':'Categorias são opcionais'}</p>
    </section>
    {onReview&&pending>0?<button type="button" className="nx-notice" onClick={onReview}><span><AlertTriangle size={20} aria-hidden="true"/>{pending===1?'1 gasto sem categoria':pending+' gastos sem categoria'}</span><b>Revisar</b></button>:null}
    {!canManage&&integration?<p className="nx-detail-note">Editar, arquivar e reativar precisam de internet e sessão verificada. Veja a Central de dados.</p>:null}
    {removalError?<p role="alert">{removalError}</p>:null}
    {active.length?<label className="nx-cat-search"><Search size={20} aria-hidden="true"/><span className="sr-only">Buscar categoria</span><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar categoria"/></label>:null}
    <button type="button" className="button button--primary nx-wide" onClick={onAdd}><Plus size={20} aria-hidden="true"/>Nova categoria</button>
    <div className="nx-cat-list">
      {shown.map(category=>{const look=categoryStyle(category,categories);return <Row key={category.id} id={category.id} icon={look.Icon} color={look.color} title={category.name} subtitle={describe(category)} onClick={()=>setOpenId(category.id)}/>;})}
    </div>
    {search&&!shown.length?<p className="nx-detail-note">Nenhuma categoria com esse nome.</p>:null}
    {library?<Row icon={BookOpen} color="var(--accent)" title="Biblioteca de categorias" subtitle="Adicionar prontas" onClick={()=>setPanel('library')}/>:null}
    {onReview&&pending===0?<Row icon={AlertTriangle} color="var(--muted)" title="Revisão de movimentações" subtitle="Nenhum gasto sem categoria" onClick={onReview}/>:null}
    {archived.length||removedCount?<Row icon={Archive} color="var(--muted)" title="Arquivadas" subtitle={archived.length?archived.length+' guardada(s) · histórico preservado':removedCount+' fora da lista'} onClick={()=>setPanel('archived')}/>:null}

    {open&&openLook?<Sheet title={open.name} onClose={()=>setOpenId('')}><article className="history-row nx-detail">
      <SheetHead icon={openLook.Icon} color={openLook.color} name={open.name} info={describe(open)}/>
      <div className="history-actions"><div className="nx-tiles">
        <button type="button" disabled={!canManage} onClick={()=>then(()=>onEdit?.(open))}><Pencil size={24} aria-hidden="true"/>Editar</button>
        <button type="button" className="is-danger" disabled={!canManage} onClick={()=>then(()=>onDelete?.(open))}><Trash2 size={24} aria-hidden="true"/>{integration?'Arquivar':'Excluir'}</button>
      </div></div>
    </article></Sheet>:null}

    {panel==='library'?<Sheet title="Biblioteca de categorias" onClose={()=>setPanel(null)}><article className="history-row nx-detail">
      <SheetHead icon={BookOpen} color="var(--accent)" name="Biblioteca" info="Escolha só o que combina com você"/>
      {library}
    </article></Sheet>:null}

    {panel==='archived'?<Sheet title="Categorias arquivadas" onClose={()=>setPanel(null)}><article className="history-row nx-detail">
      <SheetHead icon={Archive} color="var(--muted)" name="Arquivadas" info="O histórico continua salvo"/>
      {archived.map(category=><div className="nx-cat-old" key={category.id} data-nexo-record={category.id}>
        <b>{category.name}</b>
        <button type="button" disabled={!canManage} onClick={()=>then(()=>onRestore?.(category))}><RefreshCcw size={18} aria-hidden="true"/>Reativar</button>
        {onRemoveArchived?<button type="button" className="is-danger" aria-label={'Excluir da lista: '+category.name} disabled={!!removalError} onClick={()=>then(()=>onRemoveArchived([category.id]))}><Trash2 size={20} aria-hidden="true"/></button>:null}
      </div>)}
      {archived.length>1&&onRemoveArchived?<button type="button" className="button button--secondary nx-wide" disabled={!!removalError} onClick={()=>then(()=>onRemoveArchived(archived.map(c=>c.id)))}>Excluir arquivadas da lista</button>:null}
      {removedCount>0&&onUndoRemoval?<button type="button" className="button button--secondary nx-wide" onClick={()=>{if(window.confirm('Restaurar lista de categorias arquivadas sem reativá-las?'))onUndoRemoval();}}>Restaurar {removedCount} fora da lista</button>:null}
      {archived.length?<p className="nx-detail-note">A lixeira só tira da lista neste aparelho.</p>:null}
    </article></Sheet>:null}
  </div>;
}
