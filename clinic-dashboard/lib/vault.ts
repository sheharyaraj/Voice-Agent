import { database, now } from './server';
import { settings } from './providers';
const enc=new TextEncoder();
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const base64=(b:ArrayBuffer|Uint8Array)=>btoa(String.fromCharCode(...new Uint8Array(b)));
async function vaultKey() {
  const secret=settings().VAULT_KEY;
  if (!secret) throw new Error('Secure connection setup is not provisioned.');
  return crypto.subtle.importKey('raw',bytes(secret),{name:'AES-GCM'},false,['encrypt','decrypt']);
}
export async function saveSecret(name:string,value:string) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(name)},await vaultKey(),enc.encode(value));
  await database().prepare('INSERT INTO app_secrets (key,ciphertext,iv,updated_at) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET ciphertext=excluded.ciphertext,iv=excluded.iv,updated_at=excluded.updated_at').bind(name,base64(ciphertext),base64(iv),now()).run();
}
export async function storedSecret(name:string) {
  if(settings()[name]) return settings()[name];
  const row=await database().prepare('SELECT ciphertext,iv FROM app_secrets WHERE key=?').bind(name).first<{ciphertext:string,iv:string}>();
  if(!row) return undefined;
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(row.iv),additionalData:enc.encode(name)},await vaultKey(),bytes(row.ciphertext)));
}
export async function hasSecret(name:string) {
  if(settings()[name]) return true;
  return !!await database().prepare('SELECT key FROM app_secrets WHERE key=?').bind(name).first();
}
