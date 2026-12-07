import {MAX_PACKAGE_BYTES,inspectBackupPackage} from './complete-backup';
const FORMAT='atlas-financeiro-package-encrypted';
const ITERATIONS=600_000;
export const MAX_ENCRYPTED_PACKAGE_BYTES=Math.ceil((MAX_PACKAGE_BYTES+16)/3)*4+2048;
const encode=new TextEncoder();
function b64(bytes:Uint8Array){const chunks:string[]=[];for(let i=0;i<bytes.length;i+=8192)chunks.push(String.fromCharCode(...bytes.subarray(i,i+8192)));return btoa(chunks.join(''));}
function decode(value:unknown,max:number){if(typeof value!=='string'||value.length%4!==0||value.length>Math.ceil(max/3)*4||/[^A-Za-z0-9+/=]/.test(value))throw new Error('Arquivo criptografado inválido.');const binary=atob(value);if(binary.length>max)throw new Error('Arquivo criptografado excede o limite.');return Uint8Array.from(binary,c=>c.charCodeAt(0));}
function validatePassword(password:string){if(password.length<12||password.length>256)throw new Error('Use uma senha de 12 a 256 caracteres.');}
async function key(password:string,salt:Uint8Array,usage:KeyUsage){
 validatePassword(password);
 const input=await globalThis.crypto.subtle.importKey('raw',encode.encode(password),'PBKDF2',false,['deriveKey']);
 return globalThis.crypto.subtle.deriveKey({name:'PBKDF2',salt:new Uint8Array(salt),iterations:ITERATIONS,hash:'SHA-256'},input,{name:'AES-GCM',length:256},false,[usage]);
}
export async function encryptPackage(raw:string,password:string,owner:string,server:string){
 validatePassword(password);await inspectBackupPackage(raw,owner,server);
 const plain=encode.encode(raw);
 const salt=globalThis.crypto.getRandomValues(new Uint8Array(16)),iv=globalThis.crypto.getRandomValues(new Uint8Array(12));
 const cipher=await globalThis.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encode.encode(FORMAT+':1')},await key(password,salt,'encrypt'),plain);
 return JSON.stringify({format:FORMAT,version:1,kdf:'PBKDF2-SHA256',iterations:ITERATIONS,salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(cipher))});
}
export async function decryptPackage(raw:string,password:string,owner:string,server:string){
 validatePassword(password);
 if(raw.length>MAX_ENCRYPTED_PACKAGE_BYTES)throw new Error('Arquivo criptografado excede o limite.');
 let data:Record<string,unknown>;
 try{data=JSON.parse(raw);}catch{throw new Error('Arquivo JSON inválido.');}
 if(!data||Object.keys(data).sort().join(',')!=='ciphertext,format,iterations,iv,kdf,salt,version'||data.format!==FORMAT||data.version!==1||data.kdf!=='PBKDF2-SHA256'||data.iterations!==ITERATIONS)throw new Error('Formato criptografado incompatível.');
 const salt=decode(data.salt,16),iv=decode(data.iv,12),cipher=decode(data.ciphertext,MAX_PACKAGE_BYTES+16);
 if(salt.length!==16||iv.length!==12||cipher.length<16)throw new Error('Parâmetros criptográficos inválidos.');
 let plain:string;
 try{
  const bytes=await globalThis.crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(iv),additionalData:encode.encode(FORMAT+':1')},await key(password,salt,'decrypt'),new Uint8Array(cipher));
  plain=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 }catch{throw new Error('Senha incorreta ou arquivo criptografado corrompido.');}
 await inspectBackupPackage(plain,owner,server);
 return plain;
}
