export const cardThemes=[
 {id:'atlas',label:'Atlas',from:'#262e27',to:'#17231b',border:'#465641',accent:'#c5f955'},
 {id:'nubank',label:'Nubank',from:'#51276c',to:'#241633',border:'#765393',accent:'#c4b5fd'},
 {id:'inter',label:'Inter',from:'#9a430b',to:'#4e2309',border:'#c46a28',accent:'#ffb46e'},
 {id:'itau',label:'Itaú',from:'#93410c',to:'#43290e',border:'#ba702d',accent:'#ffb76c'},
 {id:'bradesco',label:'Bradesco',from:'#861d3d',to:'#420e20',border:'#b74c68',accent:'#ff9db1'},
 {id:'bb',label:'Banco do Brasil',from:'#484017',to:'#25230d',border:'#a79332',accent:'#ffe35c'},
 {id:'santander',label:'Santander',from:'#8d1825',to:'#400b12',border:'#b74650',accent:'#ff9c9c'},
 {id:'c6',label:'C6 Bank',from:'#363636',to:'#151515',border:'#656565',accent:'#d9d9d9'},
 {id:'picpay',label:'PicPay',from:'#17613c',to:'#0b3020',border:'#36875c',accent:'#83efae'},
 {id:'caixa',label:'Caixa',from:'#164c82',to:'#10283f',border:'#4075a8',accent:'#92c9ff'},
 {id:'infinite',label:'InfinitePay',from:'#343358',to:'#1a192c',border:'#65658c',accent:'#c5c4ff'},
 {id:'mercadopago',label:'Mercado Pago',from:'#12627e',to:'#103347',border:'#428ca5',accent:'#a2e5ff'},
] as const;
const normalize=(name:string)=>name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function bankTheme(name:string){
 const n=normalize(name);
 const aliases:Record<string,string>={'nu':'nubank','nu pagamentos':'nubank','banco inter':'inter','itau unibanco':'itau','banco itau':'itau','banco bradesco':'bradesco','bb':'bb','banco santander':'santander','caixa economica federal':'caixa','infinite':'infinite','infinite pay':'infinite','mercado pago':'mercadopago'};
 const id=Object.hasOwn(aliases,n)?aliases[n]:n;
 return cardThemes.find(t=>t.id===id||normalize(t.label)===n)??cardThemes[0];
}
export function cardThemeStyle(name:string,choice:string=''){
 const theme=cardThemes.find(t=>t.id===choice)??bankTheme(name);
 return {background:'linear-gradient(145deg,'+theme.from+','+theme.to+')',borderColor:theme.border};
}
