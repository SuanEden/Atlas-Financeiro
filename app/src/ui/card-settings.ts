import type {Card} from '../domain/liabilities';
export type CardSettings={name:string;limitCents:string;closingDay:number;dueDay:number;archived:boolean};
export function decodeSettings(raw:string|null):Record<string,CardSettings>{
 try{const x:unknown=JSON.parse(raw??'{}');if(!x||typeof x!=='object'||Array.isArray(x))return {};const result:Record<string,CardSettings>={};for(const [id,v] of Object.entries(x)){if(!/^[0-9a-f-]{36}$/i.test(id)||!v||typeof v!=='object')continue;const s=v as CardSettings;if(typeof s.name==='string'&&s.name.trim()&&s.name.length<=120&&typeof s.limitCents==='string'&&/^[1-9][0-9]{0,10}$/.test(s.limitCents)&&[s.closingDay,s.dueDay].every(d=>Number.isInteger(d)&&d>=1&&d<=31)&&typeof s.archived==='boolean')result[id]=s;}return result;}catch{return {};}
}
export function currentCard(card:Card,settings:Record<string,CardSettings>):Card{return settings[card.id]?{...card,...settings[card.id]}:card;}
