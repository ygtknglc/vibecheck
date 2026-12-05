export async function shareText(title: string, text: string) {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return; }
    catch (error) { if (error instanceof Error && error.name === 'AbortError') return; }
  }
  await navigator.clipboard.writeText(text);
}
