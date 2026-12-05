import { requestJSON } from '../lib/http';
import type { MutationSync } from '../lib/mutationSync';
let client: MutationSync | undefined;
export function setMutationClient(value?: MutationSync) { client = value; }
export function api<T>(url: string, body?: object, formKey?: string): Promise<T> {
  if (!body) return requestJSON<T>(url);
  if (!client) return Promise.reject(new Error('Oturum kayıt sistemi hazırlanıyor. Lütfen tekrar deneyin.'));
  return client.submit<T>(url, body, formKey);
}

export function apiDelete<T>(url: string): Promise<T> {
  if (!client) return Promise.reject(new Error('Oturum kayıt sistemi hazırlanıyor.'));
  return client.submit<T>(url, {}, undefined, 'DELETE');
}
