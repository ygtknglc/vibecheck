import { SyncRequestError } from './documentSync';
export async function requestJSON<T>(url: string, options: RequestInit = {}, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new SyncRequestError(response.status === 401 ? `${data?.error || 'Oturum sona erdi.'} Yeniden giriş yapıp bekleyen işlemi tekrar deneyin.` : data?.error || `İstek tamamlanamadı (${response.status}).`, response.status);
    if (data === null) throw new SyncRequestError('Sunucudan geçersiz yanıt alındı.');
    return data as T;
  } catch (error) {
    if (error instanceof SyncRequestError) throw error;
    throw new SyncRequestError(error instanceof Error && error.name === 'AbortError'
      ? 'Sunucu yanıtı zaman aşımına uğradı. Taslağın korunuyor; tekrar deneyebilirsin.'
      : 'Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.');
  } finally { clearTimeout(timer); }
}
