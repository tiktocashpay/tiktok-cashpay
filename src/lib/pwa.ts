import { useEffect, useState } from 'react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: InstallPromptEvent | null = null;

export function useInstallPrompt() {
  const [available, setAvailable] = useState(deferredPrompt !== null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      deferredPrompt = event as InstallPromptEvent;
      setAvailable(true);
    };
    const onInstalled = () => {
      deferredPrompt = null;
      setAvailable(false);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    setAvailable(false);
    return outcome === 'accepted';
  }

  return { available, install };
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  const base = import.meta.env.BASE_URL;
  const appScope = new URL(base, window.location.origin).href;

  async function cleanLegacy() {
    let changed = false;

    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations.map(async (registration) => {
        const script =
          registration.active?.scriptURL ??
          registration.waiting?.scriptURL ??
          registration.installing?.scriptURL ??
          '';
        const legacyScript = /publyx|publix/i.test(script);
        const outsideApp = !registration.scope.startsWith(appScope);
        if (legacyScript || outsideApp) changed = (await registration.unregister()) || changed;
      }),
    );

    if ('caches' in window) {
      const keys = await caches.keys();
      const stale = keys.filter(
        (key) => /publyx|publix/i.test(key) || (key.startsWith('tiktok-cashpay-') && key !== 'tiktok-cashpay-v4'),
      );
      await Promise.all(
        stale.map(async (key) => {
          changed = (await caches.delete(key)) || changed;
        }),
      );
    }

    return changed;
  }

  void cleanLegacy()
    .catch(() => false)
    .then((changed) => {
      const flag = 'tiktok-cashpay:pwa-cleaned';
      let shouldReload = false;
      try {
        shouldReload = changed && sessionStorage.getItem(flag) !== '1';
        if (shouldReload) sessionStorage.setItem(flag, '1');
      } catch {
        shouldReload = false;
      }
      if (shouldReload) {
        window.location.reload();
        return;
      }
      navigator.serviceWorker.register(`${base}sw.js`).catch(() => undefined);
    });
}
