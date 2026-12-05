import { useEffect, useState } from 'react';
import { requestJSON } from '../../lib/http';

export function LearningToggle() {
  const [share, setShare] = useState<boolean>();
  const [error, setError] = useState('');
  useEffect(() => { requestJSON<{ share: boolean }>('/api/ideas/preferences').then(r => setShare(r.share)).catch(() => setError('Tercih yüklenemedi.')); }, []);
  const change = async (next: boolean) => {
    setError('');
    try { setShare((await requestJSON<{ share: boolean }>('/api/ideas/preferences', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ share: next }) })).share); }
    catch { setError('Tercih kaydedilemedi.'); }
  };
  return <div className="space-y-1">
    <label className="flex justify-between items-center gap-3"><span>Seçimlerim önerileri geliştirsin</span><input type="checkbox" aria-label="Seçimlerim önerileri geliştirsin" checked={!!share} disabled={share === undefined} onChange={e => void change(e.target.checked)} /></label>
    <p className="text-xs opacity-60">Planlara eklediğin ve oylanan aktiviteler, kimliğin gösterilmeden öneri sıralamasında kullanılır. Kapatırsan seçimlerin kullanılmaz.</p>
    {error && <p role="alert" className="text-amber-200 text-sm">{error}</p>}
  </div>;
}
