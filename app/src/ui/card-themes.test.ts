import {describe,it,expect} from 'vitest';
import {bankTheme,cardThemeStyle} from './card-themes';
describe('identidade visual dos cartões',()=>{
 it('reconhece nomes e aliases',()=>{expect(bankTheme('Itaú Unibanco').id).toBe('itau');expect(bankTheme('Banco do Brasil').id).toBe('bb');expect(bankTheme('Nubank').id).toBe('nubank');});
 it('usa padrão seguro para desconhecidos',()=>{expect(bankTheme('Outro banco').id).toBe('atlas');expect(bankTheme('__proto__').id).toBe('atlas');});
 it('permite selecionar tema sem alterar a instituição',()=>expect(cardThemeStyle('Nubank','inter')).toEqual(cardThemeStyle('Inter')));
});
