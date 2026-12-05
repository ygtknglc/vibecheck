import {StrictMode, lazy, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { KeyboardDialogSupport } from './components/KeyboardDialogSupport';
const App=lazy(()=>import('./App.tsx'));
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { AccountGate } from './components/AccountGate';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary><AccountGate><MotionConfig reducedMotion="user"><KeyboardDialogSupport/><Suspense fallback={<p role="status" className="p-8 text-center">Ekran yükleniyor…</p>}><App /></Suspense></MotionConfig></AccountGate></AppErrorBoundary>
  </StrictMode>,
);
