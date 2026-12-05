import { Component, type ReactNode } from 'react';
export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error('Uygulama ekranı açılamadı:', error); void fetch('/api/client-errors',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:error.name})}).catch(()=>{}); }
  render() {
    if (this.state.failed) return <main className="min-h-screen flex items-center justify-center p-6"><div className="organic-card p-8 space-y-4 max-w-md"><h1 className="text-xl font-bold">Bu ekran açılamadı</h1><p>Kaydedilmiş verilerin sunucuda duruyor. Sayfayı yenileyerek tekrar deneyebilirsin.</p><button className="glow-button w-full" onClick={() => window.location.reload()}>Tekrar dene</button></div></main>;
    return this.props.children;
  }
}
