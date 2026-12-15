import { Capacitor } from '@capacitor/core';

const standalone =
  typeof window !== 'undefined' &&
  ((typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches) ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

const forceApp = (import.meta.env.VITE_FORCE_APP ?? '').trim().toLowerCase() === 'true';
const htmlToApp = (import.meta.env.VITE_APP_TARGET ?? '').trim().toLowerCase() === 'htmltoapp';

// O site no browser é informativo. A aplicação instalada (APK ou PWA) abre as operações.
export const isAppRuntime = htmlToApp || forceApp || Capacitor.isNativePlatform() || standalone;
export const isPublicSite = !isAppRuntime;
