import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import App from './App';
import { registerServiceWorker } from './lib/pwa';
import '@fontsource-variable/tiktok-sans';
import './styles.css';

registerServiceWorker();

// O APK e o pacote HTML-to-app não têm servidor com reescrita de rotas; usam hash.
// No site mantêm-se URLs limpos, incluindo o subcaminho do GitHub Pages.
const useHashRouter =
  Capacitor.isNativePlatform() || import.meta.env.VITE_APP_TARGET === 'htmltoapp';
const Router = useHashRouter ? HashRouter : BrowserRouter;
const basename =
  useHashRouter || import.meta.env.BASE_URL === '/'
    ? undefined
    : import.meta.env.BASE_URL.replace(/\/$/, '');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router basename={basename}>
      <App />
    </Router>
  </StrictMode>,
);
