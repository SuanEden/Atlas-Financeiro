import {installBackGuard} from './ui/back-guard';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { registerLocalServiceWorker } from './pwa/register';
import {OpeningScreen} from './ui/OpeningScreen';
import {playEntrance} from './ui/entrance';
import {playGranary} from './ui/granary';

const root = document.getElementById('root');
if (!root) throw new Error('Elemento principal indisponível.');
installBackGuard();

const url = new URL(location.href);
const base = import.meta.env.BASE_URL;
const atHome = url.pathname === base || url.pathname === base.replace(/\/$/, '');
const test = atHome && url.searchParams.get('test') === '1';
const configured = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
// Keep the local workspace available when cloud configuration is absent.
const cloud = !test && (configured || url.searchParams.get('cloud') === '1') && url.searchParams.get('local') !== '1';
const Workspace = test
  ? lazy(() => import('./remote/TestWorkspace'))
  : cloud ? lazy(() => import('./remote/bootstrap'))
  : lazy(() => import('./remote/LocalBankWorkspace'));
createRoot(root).render(
  <StrictMode><Suspense fallback={<OpeningScreen message={cloud?'Conferindo acesso seguro…':'Preparando seu espaço financeiro…'}/>}><Workspace /></Suspense></StrictMode>,
);
registerLocalServiceWorker();
if(!playGranary(base))playEntrance(base);
