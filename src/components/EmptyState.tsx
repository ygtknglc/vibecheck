import type { ReactNode } from 'react';

/** The quiet empty screen used everywhere: three stacked frames, one line to say what goes here, one to say how to start. */
export function EmptyState({ icon, title, hint, action }: { icon: ReactNode; title: string; hint: string; action?: ReactNode }) {
  return <div className="memory-empty" role="status"><span className="memory-empty-frames" aria-hidden="true"><i /><i /><i>{icon}</i></span><strong>{title}</strong><small>{hint}</small>{action}</div>;
}
