import {cardThemes} from './card-themes';
export function CardPalette({value,onChange}:{value:string;onChange:(value:string)=>void}){
 return <div className="atlas-card-palette" role="group" aria-label="Identidade visual"><button type="button" aria-pressed={value===''} onClick={()=>onChange('')} className="atlas-theme-option"><span className="atlas-theme-auto">A</span><small>Automática</small></button>{cardThemes.map(t=><button type="button" key={t.id} aria-pressed={value===t.id} onClick={()=>onChange(t.id)} className="atlas-theme-option"><span style={{background:'linear-gradient(145deg,'+t.from+','+t.to+')',borderColor:t.accent}}>{value===t.id?'✓':''}</span><small>{t.label}</small></button>)}</div>;
}
