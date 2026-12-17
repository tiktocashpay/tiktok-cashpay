import { useEffect } from 'react';
import { useAuth } from '../lib/auth';
import { prefetchAppCore, prefetchPublicCore, prefetchRoute } from '../lib/lazyPages';

function pathFromLink(link: HTMLAnchorElement) {
  const raw = link.getAttribute('href');
  if (!raw) return null;
  if (raw.startsWith('#/')) return raw.slice(1).split('?')[0];

  const url = new URL(raw, window.location.href);
  if (url.origin !== window.location.origin) return null;
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return base && url.pathname.startsWith(base)
    ? url.pathname.slice(base.length) || '/'
    : url.pathname;
}

export function RoutePrefetch() {
  const { user } = useAuth();

  useEffect(() => {
    const onIntent = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest('a[href]');
      if (!(link instanceof HTMLAnchorElement)) return;
      const path = pathFromLink(link);
      if (path) prefetchRoute(path);
    };

    document.addEventListener('pointerover', onIntent, { passive: true });
    document.addEventListener('focusin', onIntent);
    document.addEventListener('touchstart', onIntent, { passive: true });
    return () => {
      document.removeEventListener('pointerover', onIntent);
      document.removeEventListener('focusin', onIntent);
      document.removeEventListener('touchstart', onIntent);
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(prefetchPublicCore, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => prefetchAppCore(user.isStaff), 900);
    return () => window.clearTimeout(timer);
  }, [user]);

  return null;
}
