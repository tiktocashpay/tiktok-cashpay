import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import App from './App';
import { registerServiceWorker } from './lib/pwa';
import './styles.css';

registerServiceWorker();

// A aplicação Android serve os ficheiros a partir do próprio APK; sem servidor não há
// reescrita de rotas, por isso usa-se hash. No site mantêm-se URLs limpos.
const Router = Capacitor.isNativePlatform() ? HashRouter : BrowserRouter;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <App />
    </Router>
  </StrictMode>,
);
