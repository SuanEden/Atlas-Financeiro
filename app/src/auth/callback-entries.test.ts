import {describe,it,expect,vi} from 'vitest';
import {consumeAuthReturn} from './callback';
describe('retorno OAuth em entradas publicadas',()=>{it.each(['/','/index.html','/atualizado.html'])('consome código em %s',path=>{const replace=vi.fn();expect(consumeAuthReturn('https://example.test'+path+'?code=synthetic',replace)).toEqual({kind:'code',code:'synthetic'});expect(replace).toHaveBeenCalledWith('/');});});
