import {isEntitySelectable,type LocalFinancialState,type FinancialEvent} from '../domain';
import {activeEventIds} from '../ui/financial-view';
export type CategoryOverride={eventId:string;categoryId:string|null};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const key=(scope:string)=>'nexo:category-overrides:v1:'+scope;
export const overridesChanged='nexo:category-overrides-changed';
export function readOverrides(storage:Pick<Storage,'getItem'>,scope:string):CategoryOverride[]{
 return validateOverrides(JSON.parse(storage.getItem(key(scope))??'[]'));
}
export function validateOverrides(rows:unknown):CategoryOverride[]{
 if(!Array.isArray(rows)||rows.length>20000)throw new Error('Classificações locais inválidas.');
 const ids=new Set<string>();
 for(const r of rows){if(!r||Object.keys(r).sort().join(',')!=='categoryId,eventId'||typeof r.eventId!=='string'||!uuid.test(r.eventId)||!(r.categoryId===null||typeof r.categoryId==='string'&&uuid.test(r.categoryId))||ids.has(r.eventId))throw new Error('Classificações locais inválidas.');ids.add(r.eventId);}
 return rows as CategoryOverride[];
}
export function canReclassify(e:FinancialEvent){return (e.kind==='expense'||e.kind==='income')&&e.source!=='opening_balance'&&!e.recurrenceJson&&!e.reversesEventId&&e.status!=='cancelled';}
export function updateOverrides(rows:readonly CategoryOverride[],state:LocalFinancialState,owner:string,ids:readonly string[],categoryId:string|null):CategoryOverride[]{
 const active=activeEventIds(state),unique=new Set(ids);
 if(!unique.size||unique.size>200||ids.length!==unique.size)throw new Error('Selecione de 1 a 200 lançamentos.');
 const category=categoryId===null?undefined:state.categories.find(c=>c.id===categoryId&&c.userId===owner&&isEntitySelectable(state.entityLifecycles??[],owner,'category',c.id));
 if(categoryId!==null&&!category)throw new Error('Escolha uma categoria ativa.');
 for(const id of unique){const e=state.events.find(e=>e.id===id&&e.userId===owner);if(!e||!active.has(id)||!canReclassify(e)||category&&category.kind!=='both'&&category.kind!==e.kind)throw new Error('Um lançamento não pode mais ser classificado nesta categoria.');}
 const next=[...rows.filter(r=>!unique.has(r.eventId)),...ids.map(eventId=>({eventId,categoryId}))];
 if(next.length>20000)throw new Error('Limite de classificações atingido.');return next;
}
export function writeOverrides(storage:Pick<Storage,'setItem'>,scope:string,rows:CategoryOverride[]){storage.setItem(key(scope),JSON.stringify(validateOverrides(rows)));}
/** Presentation/report projection only. Never pass to persistence, ledger commands or backup serializers. */
export function projectCategories(state:LocalFinancialState,owner:string,rows:readonly CategoryOverride[]):LocalFinancialState{
 if(!rows.length)return state;
 const active=activeEventIds(state),overrides=new Map(rows.map(r=>[r.eventId,r.categoryId]));
 return {...state,events:state.events.map(e=>{
  if(e.userId!==owner||!active.has(e.id)||!canReclassify(e)||!overrides.has(e.id))return e;
  const categoryId=overrides.get(e.id);
  if(categoryId===null){const next={...e};delete next.categoryId;return next;}
  const category=state.categories.find(c=>c.id===categoryId&&c.userId===owner&&(c.kind==='both'||c.kind===e.kind));
  return category?{...e,categoryId:category.id}:e;
 })};
}

export function exportCategoryOverrides(rows:CategoryOverride[],scope:string){return JSON.stringify({format:'nexo-category-overrides',version:1,scope,rows:validateOverrides(rows)});}
export function restoreCategoryOverrides(json:string,scope:string,existing:CategoryOverride[],state:LocalFinancialState,owner:string){
 const obj=JSON.parse(json) as {format?:string;version?:number;scope?:string;rows?:unknown};
 if(obj?.format!=='nexo-category-overrides'||obj.version!==1||obj.scope!==scope)throw new Error('Arquivo incompatível com este perfil e servidor.');
 const merged=new Map(existing.map(r=>[r.eventId,r]));
 for(const row of validateOverrides(obj.rows)){
  // Validate against the current ledger before accepting any changes.
  updateOverrides([],state,owner,[row.eventId],row.categoryId);
  const prior=merged.get(row.eventId);
  if(prior&&prior.categoryId!==row.categoryId)throw new Error('Há classificações conflitantes. Nenhum registro foi substituído.');
  merged.set(row.eventId,row);
 }
 return validateOverrides([...merged.values()]);
}

/** Lançamentos anteriores iguais ao que acabou de ser classificado e que ainda estão em outra categoria. */
export function earlierMatches(state:LocalFinancialState,owner:string,source:FinancialEvent,categoryId:string,matches:(description:string)=>boolean){
 const active=activeEventIds(state);
 return state.events.filter(e=>e.userId===owner&&e.id!==source.id&&active.has(e.id)&&canReclassify(e)&&e.kind===source.kind&&e.accountId===source.accountId&&e.categoryId!==categoryId&&e.competenceDate<=source.competenceDate&&matches(e.description)).map(e=>e.id);
}
