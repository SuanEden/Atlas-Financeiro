import {expect,it} from 'vitest';
import {pluggyMappingKey} from './pluggy-mapping-key';
it('isolates factory Pluggy mappings without modifying legacy key',()=>{
 const owner=crypto.randomUUID(),scope='factory-'+crypto.randomUUID()+'.synthetic';
 expect(pluggyMappingKey(owner,'synthetic')).toBe('atlas:pluggy-mappings:v1:'+owner);
 expect(pluggyMappingKey(owner,scope)).toBe('atlas:pluggy-mappings:v1:'+scope+':'+owner);
 expect(()=>pluggyMappingKey(owner,'factory-invalid')).toThrow();
});
