import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import App from './App';
import { registerServiceWorker } from './lib/pwa';
import './styles.css';

registerServiceWorker();

// O APK e o pacote HTML-to-app não têm servidor com reescrita de rotas; usam hash.
// No site/Vercel mantêm-se URLs limpos.
const useHashRouter =
  Capacitor.isNativePlatform() || import.meta.env.VITE_APP_TARGET === 'htmltoapp';
const Router = useHashRouter ? HashRouter : BrowserRouter;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <App />
    </Router>
  </StrictMode>,
);
