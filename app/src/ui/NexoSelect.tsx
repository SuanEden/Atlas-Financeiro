import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentType, type CSSProperties, type KeyboardEvent, type SelectHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Bus, Check, ChevronDown, CreditCard, Landmark, ListFilter, PiggyBank, Search, Tag, TrendingUp, Wallet, type LucideProps } from 'lucide-react';
import './nexo-select.css';

type Variant = 'account' | 'category' | 'card' | 'filter' | 'default';
type Props = SelectHTMLAttributes<HTMLSelectElement> & { variant?: Variant };
type Item = { value: string; label: string; kind: string; subtitle: string; logo: string; disabled: boolean; index: number };
const accountInfo: Record<string, [string, ComponentType<LucideProps>]> = {
  checking: ['Conta-corrente', Landmark], savings: ['Poupança', PiggyBank], cash: ['Carteira', Wallet],
  digital: ['Conta digital', Landmark], transport: ['Transporte', Bus], investment: ['Investimento', TrendingUp], other: ['Outra conta', Wallet],
};
const categoryInfo: Record<string, string> = { income: 'Receita', expense: 'Despesa', both: 'Receita e despesa' };
const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
function detail(item: Item, variant: Variant): [string, ComponentType<LucideProps>] {
  if (variant === 'account') return accountInfo[item.kind] ?? [item.subtitle || 'Conta', Wallet];
  if (variant === 'category') return [item.subtitle || categoryInfo[item.kind] || 'Categoria', Tag];
  if (variant === 'card') return [item.subtitle || 'Cartão', CreditCard];
  return [item.subtitle, ListFilter];
}
function OptionMark({item, variant}: {item: Item; variant: Variant}) {
  const [, Icon] = detail(item, variant);
  const [failed, setFailed] = useState('');
  const url = /^https:\/\/cdn\.pluggy\.ai\/assets\/connector-icons\/[a-zA-Z0-9_-]+\.(?:svg|png|webp|jpg)$/.test(item.logo) ? item.logo : '';
  return <span className="nexo-select-mark" data-kind={item.kind || variant} aria-hidden="true">{url && failed !== url ? <img src={url} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(url)}/> : <Icon size={18} strokeWidth={1.8}/>}</span>;
}

/** The native select preserves labels, validity, values and existing onChange handlers. */
export function NexoSelect({variant='default', children, onKeyDown, onFocus, onChange, className, ...props}: Props) {
  const native = useRef<HTMLSelectElement>(null);
  const root = useRef<HTMLSpanElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const [theme, setTheme] = useState('dark');
  const [position, setPosition] = useState<CSSProperties>({visibility:'hidden'});
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  const [typing, setTyping] = useState(false);
  const quiet = !typing && Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const supported = !props.multiple && !(props.size && props.size > 1) && props.value !== undefined;
  useLayoutEffect(() => {
    const el = native.current;
    if (!el) return;
    const next = Array.from(el.options, (option, index): Item => ({
      value: option.value, label: option.label, kind: option.dataset.nexoKind ?? '', subtitle: option.dataset.nexoSubtitle ?? '', logo: option.dataset.nexoLogo ?? '',
      disabled: option.disabled || (option.parentElement instanceof HTMLOptGroupElement && option.parentElement.disabled), index,
    }));
    setItems(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
  });
  const selected = items.find(item => item.value === String(props.value ?? '')) ?? items.find(item=>item.value===native.current?.value);
  const filtered = items.filter(item => fold(item.label+' '+detail(item, variant)[0]).includes(fold(query.trim())));
  const activeItem = filtered.find(item => item.index === active && !item.disabled);
  function close(restore=false) {
    setOpen(false);
    if (restore) native.current?.focus({preventScroll:true});
  }
  function show() {
    if (props.disabled || !native.current || native.current.matches(':disabled') || open) return;
    const el = native.current;
    setTheme(el.closest('[data-theme]')?.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
    setPortal(el.closest('dialog') ?? document.body);
    setPosition({visibility:'hidden'});
    setQuery('');
    setTyping(false);
    setActive(selected && !selected.disabled ? selected.index : items.find(item => !item.disabled)?.index ?? -1);
    setOpen(true);
  }
  function choose(item: Item) {
    const el = native.current;
    if (!el || el.matches(':disabled') || item.disabled) return;
    if (el.value !== item.value) {
      el.value = item.value;
      el.dispatchEvent(new Event('change', {bubbles:true}));
    }
    close(true);
  }
  useLayoutEffect(() => {
    if (!open || !portal || !popup.current || !root.current) return;
    const panel = popup.current;
    if (typeof panel.showPopover === 'function') {
      try { panel.showPopover(); } catch { panel.removeAttribute('popover'); }
    } else panel.removeAttribute('popover');
    const place = () => {
      const r = root.current?.getBoundingClientRect();
      if (!r) return;
      const vv = window.visualViewport;
      const leftEdge = vv?.offsetLeft ?? 0, topEdge = vv?.offsetTop ?? 0;
      const rightEdge = leftEdge + (vv?.width ?? window.innerWidth);
      const bottomEdge = topEdge + (vv?.height ?? window.innerHeight);
      if (window.matchMedia?.('(max-width:760px)').matches) {
        /* no celular a lista sobe do rodapé, acima do teclado quando ele abrir */
        const width = rightEdge-leftEdge-16;
        setPosition({visibility:'visible', left:leftEdge+8, width, maxHeight:Math.max(160,(bottomEdge-topEdge)*0.72), bottom:window.innerHeight-bottomEdge+8});
        return;
      }
      const below = bottomEdge-r.bottom-12, above=r.top-topEdge-12;
      const useAbove = below < 220 && above > below;
      const width = Math.min(Math.max(r.width,280), rightEdge-leftEdge-16);
      const maxHeight = Math.max(96, Math.min(360, useAbove ? above : below));
      setPosition({visibility:'visible', left:Math.max(leftEdge+8, Math.min(r.left,rightEdge-width-8)), width, maxHeight,
        ...(useAbove ? {bottom:window.innerHeight-r.top+6} : {top:r.bottom+6})});
    };
    place();
    window.addEventListener('resize',place);
    window.addEventListener('scroll',place,true);
    window.visualViewport?.addEventListener('resize',place);
    window.visualViewport?.addEventListener('scroll',place);
    return () => {
      window.removeEventListener('resize',place); window.removeEventListener('scroll',place,true);
      window.visualViewport?.removeEventListener('resize',place); window.visualViewport?.removeEventListener('scroll',place);
      if (typeof panel.hidePopover === 'function' && panel.matches(':popover-open')) panel.hidePopover();
    };
  }, [open,portal]);
  useLayoutEffect(() => { if (open && position.visibility === 'visible') search.current?.focus({preventScroll:true}); }, [open,position.visibility]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      /* toque no fundo escurecido chega como se fosse na própria lista */
      const box = e.target === popup.current ? popup.current?.getBoundingClientRect() : undefined;
      const backdrop = Boolean(box && box.height && (e.clientY < box.top || e.clientY > box.bottom || e.clientX < box.left || e.clientX > box.right));
      if (e.target instanceof Node && (backdrop || (!root.current?.contains(e.target) && !popup.current?.contains(e.target)))) close();
    };
    document.addEventListener('pointerdown',outside,true);
    return () => document.removeEventListener('pointerdown',outside,true);
  }, [open]);
  useEffect(() => {
    if (open && !activeItem) setActive(filtered.find(item=>!item.disabled)?.index ?? -1);
  }, [open,activeItem,filtered]);
  useEffect(() => {
    if (open && active >= 0) document.getElementById(id+'-option-'+active)?.scrollIntoView({block:'nearest'});
  }, [open,active,id,position.visibility]);
  useEffect(() => { if (props.disabled && open) close(); }, [props.disabled,open]);
  function searchKeys(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (e.key === 'Tab') {
      e.preventDefault(); e.stopPropagation();
      const el = native.current;
      const scope = el?.closest('dialog') ?? document;
      const controls = Array.from(scope.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],summary,[tabindex]'))
        .filter(node=>node.tabIndex>=0 && !node.matches(':disabled') && node.getClientRects().length>0 && !popup.current?.contains(node));
      const index = el ? controls.indexOf(el) : -1;
      const next = controls[index+(e.shiftKey?-1:1)];
      close(true);
      if (next) next.focus();
      else if (scope instanceof HTMLDialogElement) (e.shiftKey?controls.at(-1):controls[0])?.focus();
      return;
    }
    if (!['ArrowDown','ArrowUp','Home','End','Enter'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    const enabled = filtered.filter(item => !item.disabled);
    if (e.key === 'Enter') { if (activeItem) choose(activeItem); return; }
    if (!enabled.length) return;
    const current = enabled.findIndex(item=>item.index===active);
    const index = e.key==='Home' ? 0 : e.key==='End' ? enabled.length-1 : e.key==='ArrowDown' ? Math.min(current+1,enabled.length-1) : current<=0 ? 0 : current-1;
    setActive(enabled[index]!.index);
  }
  if (!supported) return <select {...props} className={className} onChange={onChange} onKeyDown={onKeyDown} onFocus={onFocus}>{children}</select>;
  return <span ref={root} className="nexo-select" data-disabled={props.disabled || undefined} data-open={open || undefined}>
    <select {...props} ref={native} className={'nexo-select-native'+(className ? ' '+className : '')} onChange={onChange} onFocus={onFocus}
      aria-expanded={open} aria-controls={open ? id+'-list' : undefined}
      onKeyDown={e=>{onKeyDown?.(e);if(!e.defaultPrevented && !props.disabled && ['Enter',' ','ArrowDown','ArrowUp','F4'].includes(e.key)){e.preventDefault();show();}}}>{children}</select>
    <span className="nexo-select-trigger" aria-hidden="true" onPointerDown={e=>{if(e.button===0)e.preventDefault();}} onClick={e=>{e.preventDefault();e.stopPropagation();if(open)close(true);else{native.current?.focus({preventScroll:true});show();}}}>
      {selected && selected.value && variant!=='default' ? <OptionMark item={selected} variant={variant}/> : null}
      <span className="nexo-select-trigger-text">{selected?.label ?? 'Selecione'}</span><ChevronDown size={17} className="nexo-select-chevron"/>
    </span>
    {open && portal ? createPortal(<div ref={popup} popover="manual" className="nexo-select-popup" data-theme={theme} style={position}
      /* dentro de uma janela, o toque passaria o foco a ela e a lista fecharia antes de escolher */
      onMouseDown={e=>{if(!(e.target instanceof HTMLInputElement))e.preventDefault();}}
      onBlur={e=>{if(e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget) && e.relatedTarget!==native.current)close();}}>
      <div className="nexo-select-search"><Search size={18} aria-hidden="true"/><input ref={search} type="text" role="combobox" aria-label="Buscar opções" aria-expanded="true" aria-autocomplete="list" aria-controls={id+'-list'} aria-activedescendant={activeItem ? id+'-option-'+activeItem.index : undefined} placeholder={variant==='account'?'Buscar conta...':variant==='card'?'Buscar cartão...':variant==='category'?'Buscar categoria...':'Buscar opção...'} value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={searchKeys} autoComplete="off" data-nexo-search="" inputMode={quiet?'none':'search'} onPointerDown={()=>setTyping(true)}/></div>
      <div className="nexo-select-options" id={id+'-list'} role="listbox" aria-label="Opções disponíveis">
        {filtered.map(item=>{const [subtitle] = detail(item,variant);return <div key={item.index} id={id+'-option-'+item.index} role="option" aria-selected={selected?.index===item.index} aria-disabled={item.disabled || undefined} data-active={item.index===active || undefined} className="nexo-select-option" onPointerMove={e=>{if(e.pointerType==='mouse' && !item.disabled)setActive(item.index);}} onPointerDown={e=>{if(e.pointerType==='mouse')e.preventDefault();}} onClick={e=>{e.preventDefault();e.stopPropagation();choose(item);}}>
          {item.value && variant!=='default' ? <OptionMark item={item} variant={variant}/> : null}
          <span className="nexo-select-option-text"><span>{item.label}</span>{subtitle && item.value ? <small>{subtitle}</small> : null}</span>{selected?.index===item.index?<Check size={19} className="nexo-select-check" aria-hidden="true"/>:null}
        </div>;})}
        {!filtered.length?<p className="nexo-select-empty" role="status">Nenhuma opção encontrada.</p>:null}
      </div>
    </div>,portal):null}
  </span>;
}
