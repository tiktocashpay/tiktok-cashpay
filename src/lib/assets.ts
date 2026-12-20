export function publicAsset(src: string) {
  if (!src || /^(?:[a-z]+:)?\/\//i.test(src) || /^(?:data|blob):/i.test(src)) return src;
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  if (base && src.startsWith(`${base}/`)) return src;
  return `${base}${src.startsWith('/') ? '' : '/'}${src}`;
}
