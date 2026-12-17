const VIEWER_KEY = 'tiktokcashpay.viewer';

export function getViewerRef(): string {
  let value = localStorage.getItem(VIEWER_KEY);
  if (!value) {
    value =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `viewer-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(VIEWER_KEY, value);
  }
  return value;
}
