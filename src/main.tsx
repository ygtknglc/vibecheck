import {StrictMode, lazy, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { KeyboardDialogSupport } from './components/KeyboardDialogSupport';
import { isClassicUI } from './lib/linkPlan';
const App=isClassicUI(window.location.search,import.meta.env.VITE_CLASSIC_UI)
  ? lazy(()=>import('./App.tsx'))
  : lazy(()=>import('./components/linkle/LinkleHome').then(m=>({default:m.LinkleHome})));
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { AccountGate } from './components/AccountGate';
import './index.css';

const PublicPlan=lazy(()=>import('./components/linkle/PublicPlan').then(m=>({default:m.PublicPlan})));
const loading=<p role="status" className="p-8 text-center">Ekran yükleniyor…</p>;
const isShared=window.location.pathname.startsWith('/p/');
const token=window.location.pathname.match(/^\/p\/([0-9a-f]{32})\/?$/)?.[1];
if(isShared)document.head.appendChild(Object.assign(document.createElement('meta'),{name:'robots',content:'noindex'}));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>{isShared
      ? token ? <Suspense fallback={loading}><PublicPlan token={token}/></Suspense> : <p role="alert" className="p-8 text-center">Bu plan linki geçersiz.</p>
      : <AccountGate><MotionConfig reducedMotion="user"><KeyboardDialogSupport/><Suspense fallback={loading}><App /></Suspense></MotionConfig></AccountGate>}
    </AppErrorBoundary>
  </StrictMode>,
);
