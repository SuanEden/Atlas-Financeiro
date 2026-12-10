import {planningScope} from '../planning/store';
/** Keep historical local/legacy mapping keys intact. New generations cannot
 * see those owner-only keys, including during cleanup and backup export. */
export function pluggyMappingKey(owner:string,server?:string){
 const scope=planningScope(server);
 return 'atlas:pluggy-mappings:v1:'+(scope?scope+':':'')+owner;
}
