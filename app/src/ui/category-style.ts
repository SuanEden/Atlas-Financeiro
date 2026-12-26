/* Cor e ícone de cada categoria (docs/PADRAO_VISUAL.md). Subcategoria herda da principal. */
import {Car,Gamepad2,HeartPulse,House,ShoppingCart,Tag,Utensils,type LucideIcon} from 'lucide-react';

export type CategoryStyle={color:string;Icon:LucideIcon};
type Named={id:string;name:string;parentId?:string|undefined};

const fixed:Record<string,CategoryStyle>={
  mercado:{color:'var(--nexo-cat-mercado)',Icon:ShoppingCart},
  transporte:{color:'var(--nexo-cat-transporte)',Icon:Car},
  comida:{color:'var(--nexo-cat-comida)',Icon:Utensils},
  lazer:{color:'var(--nexo-cat-lazer)',Icon:Gamepad2},
  saude:{color:'var(--nexo-cat-saude)',Icon:HeartPulse},
  casa:{color:'var(--nexo-cat-casa)',Icon:House},
};
/* Demais categorias: cor pelo identificador, então renomear não muda a cor. */
const extra=6;
const key=(name:string)=>name.normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().toLowerCase();

export function categoryStyle(category:Named,all:readonly Named[]=[]):CategoryStyle{
  let root=category;const seen=new Set([root.id]);
  while(root.parentId&&!seen.has(root.parentId)){
    const parent=all.find(c=>c.id===root.parentId);if(!parent)break;
    seen.add(parent.id);root=parent;
  }
  const known=key(root.name);
  if(Object.hasOwn(fixed,known))return fixed[known]!;
  let hash=0;for(const char of root.id)hash=(hash*31+char.charCodeAt(0))>>>0;
  return {color:`var(--nexo-cat-extra-${hash%extra+1})`,Icon:Tag};
}
