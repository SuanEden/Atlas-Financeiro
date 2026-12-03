import {describe,it,expect} from 'vitest';
import {decodeCardThemes} from './use-card-appearance';
const id='a3000000-0000-4000-8000-000000000001';
describe('preferências visuais persistentes',()=>{it('preserva tema reconhecido e descarta valores inválidos',()=>expect(decodeCardThemes(JSON.stringify({[id]:'nubank',unknown:'inter'}))).toEqual({[id]:'nubank'}));it('recupera armazenamento corrompido',()=>expect(decodeCardThemes('{')).toEqual({}));it('não aceita tema arbitrário',()=>expect(decodeCardThemes(JSON.stringify({[id]:'invalid'}))).toEqual({}));});
