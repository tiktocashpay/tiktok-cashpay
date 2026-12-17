import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { PublicLayout } from './PublicLayout';
import { Shell } from './Shell';
import { ListSkeleton } from './ui';

export function RouteFallback() {
  const { pathname } = useLocation();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 120);
    return () => window.clearTimeout(timer);
  }, []);

  const content = (
    <div className="min-h-[60vh]" aria-busy="true">
      {visible ? <ListSkeleton rows={5} /> : null}
    </div>
  );
  const isAppRoute =
    pathname === '/app' ||
    pathname.startsWith('/app/') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/pacotes');

  return isAppRoute ? <Shell>{content}</Shell> : <PublicLayout>{content}</PublicLayout>;
}
