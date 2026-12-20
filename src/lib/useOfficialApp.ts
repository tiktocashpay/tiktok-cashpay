import { useEffect, useState } from 'react';
import type { OfficialAppSettings } from '../types';
import { api } from './api';
import { appDownloadUrl } from './config';

let cached: OfficialAppSettings | null = null;
let pending: Promise<OfficialAppSettings> | null = null;

function fallback(): OfficialAppSettings {
  return {
    url: appDownloadUrl,
    version: '1.1.0',
    enabled: Boolean(appDownloadUrl),
  };
}

function load(): Promise<OfficialAppSettings> {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = api
      .publicPlatformTerms()
      .then((terms) => ({
        url: terms.official_app_enabled ? terms.official_app_url ?? null : appDownloadUrl,
        version: terms.official_app_version || '1.1.0',
        enabled: Boolean(terms.official_app_enabled && terms.official_app_url) || Boolean(appDownloadUrl),
        updated_at: terms.official_app_updated_at,
      }))
      .catch(() => fallback())
      .then((row) => {
        cached = row;
        pending = null;
        return row;
      });
  }
  return pending;
}

export function useOfficialApp() {
  const [app, setApp] = useState<OfficialAppSettings | null>(cached);
  useEffect(() => {
    if (cached) return;
    let active = true;
    void load().then((row) => {
      if (active) setApp(row);
    });
    return () => {
      active = false;
    };
  }, []);
  return app;
}
