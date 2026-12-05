import { useState } from 'react';
import { api } from '../sync/api';
import { useFormDraft } from '../sync/SyncProvider';
import type { Group } from './SquadsWorkspace';
export function GroupManagement({ group, userId, update }: { group: Group; userId?: number; update(value: Group | null): void }) {
  const [error,setError] = useState(''); const [busy,setBusy] = useState(false); const [confirm,setConfirm] = useState<string | null>(null);
  const draft = useFormDraft(`manage-${group.id}`, { name: group.name, description: group.description, revision: String(group.revision) });
  const owner = group.ownerId === userId;
  const manage = async (body: object, key?: string) => {
    setBusy(true); setError('');
    try { const value = await api<Group & { left?: boolean }>(`/api/squads/${group.id}/manage`, body, key); update(value.left ? null : value); setConfirm(null); }
    catch(e) { setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.'); }
    finally { setBusy(false); }
  };
  return <details className="organic-card p-5 space-y-4">
    <summary className="font-bold cursor-pointer">Grup yönetimi</summary>
    {error && <p role="alert" className="text-amber-200">{error}</p>}
    {owner && <form className="space-y-3 mt-4" onSubmit={e => { e.preventDefault(); void manage({ action: 'edit', name: draft.value.name, description: draft.value.description, expectedRevision: Number(draft.value.revision) }); }}>
      <label className="block">Grup adı<input required maxLength={80} value={draft.value.name} onChange={e => draft.update({ ...draft.value,name: e.target.value })} className="w-full bg-white/10 p-3 rounded-xl" /></label>
      <label className="block">Açıklama<textarea maxLength={300} value={draft.value.description} onChange={e => draft.update({ ...draft.value,description: e.target.value })} className="w-full bg-white/10 p-3 rounded-xl" /></label>
      <div className="flex gap-4"><button disabled={busy} className="text-cyan">Değişiklikleri kaydet</button><button type="button" onClick={() => draft.update({ name: group.name,description: group.description,revision: String(group.revision) })} className="underline">Güncel bilgileri yükle</button></div>
    </form>}
    <h3 className="font-bold mt-4">Üyeler</h3>
    {group.members.map(member => <div key={member.id} className="flex flex-wrap gap-3 items-center justify-between border-t border-white/10 py-3">
      <span>{member.name} {member.id===group.ownerId ? '(Grup sahibi)' : ''}</span>
      {owner && member.id!==userId && <div className="flex flex-wrap gap-3 text-sm"><button onClick={() => setConfirm(`transfer:${member.id}`)} className="text-cyan">Sahipliği devret</button><button onClick={() => setConfirm(`remove:${member.id}`)} className="text-red-200">Üyeyi çıkar</button></div>}
    </div>)}
    <button className="text-red-200" onClick={() => setConfirm('leave')}>Gruptan ayrıl</button>
    {confirm && <div className="bg-amber-500/10 p-4 rounded-xl space-y-3">
      <p>{confirm==='leave' ? group.members.length===1 ? 'Son üye olduğun için grup arşivlenecek. Ayrılmak istiyor musun?' : 'Gruba tekrar erişmek için yeni bir davet gerekecek. Ayrılmak istiyor musun?' : confirm.startsWith('transfer') ? 'Grup yönetimi seçtiğin üyeye geçecek. Onaylıyor musun?' : 'Üye gruba erişemeyecek ve eski davet bağlantısı yenilenecek. Onaylıyor musun?'}</p>
      <div className="flex gap-4"><button disabled={busy} onClick={() => void manage({ action: confirm.split(':')[0], memberId: Number(confirm.split(':')[1]),expectedRevision: group.revision })}>Onayla</button><button disabled={busy} onClick={() => setConfirm(null)}>Vazgeç</button></div>
    </div>}
  </details>;
}
