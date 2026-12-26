import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it} from 'vitest';
import {categoryStyle} from './category-style';
import {CategoryRow,Donut,SaveButton,limitStatus} from './CommonPieces';

describe('cor e ícone por categoria',()=>{
  const all=[{id:'a',name:'Saúde'},{id:'b',name:'Farmácia',parentId:'a'},{id:'c',name:'Pets'}];
  it('usa a cor fixa, sem depender de acento, e a subcategoria herda',()=>{
    expect(categoryStyle(all[0]!,all).color).toBe('var(--nexo-cat-saude)');
    expect(categoryStyle(all[1]!,all)).toEqual(categoryStyle(all[0]!,all));
  });
  it('mantém a cor das outras ao renomear',()=>{
    expect(categoryStyle({id:'c',name:'Animais'}).color).toBe(categoryStyle(all[2]!).color);
    expect(categoryStyle(all[2]!).color).toMatch(/^var\(--nexo-cat-extra-[1-6]\)$/);
  });
  it('não se confunde com nomes internos',()=>{
    expect(categoryStyle({id:'x',name:'constructor'}).color).toContain('extra');
  });
});

describe('peças comuns',()=>{
  it('classifica o limite nos mesmos pontos do Início atual',()=>{
    expect([limitStatus(10n,undefined),limitStatus(79n,100n),limitStatus(80n,100n),limitStatus(100n,100n),limitStatus(101n,100n)]).toEqual(['free','ok','near','near','over']);
  });
  it('diz por escrito que passou do limite',()=>{
    const html=renderToStaticMarkup(<CategoryRow name="Comida" style={categoryStyle({id:'f',name:'Comida'})} spentCents={33500n} limitCents={30000n}/>);
    expect(html).toContain('Passou do limite');expect(html).toContain('width:100%');
  });
  it('soma na rosca só o que é positivo',()=>{
    const html=renderToStaticMarkup(<Donut caption="Saiu" slices={[{id:'1',label:'A',cents:100n,color:'red'},{id:'2',label:'B',cents:-50n,color:'blue'}]}/>);
    expect(html).toContain('R$\u00a01,00');expect(html).not.toContain('blue');
  });
  it('trava o botão enquanto salva e quando falta algo',()=>{
    expect(renderToStaticMarkup(<SaveButton state="saving"/>)).toMatch(/disabled=""[^>]*>Salvando…/);
    expect(renderToStaticMarkup(<SaveButton missing="Falta o valor"/>)).toMatch(/disabled=""[^>]*>Falta o valor/);
    expect(renderToStaticMarkup(<SaveButton/>)).not.toContain('disabled');
  });
});
