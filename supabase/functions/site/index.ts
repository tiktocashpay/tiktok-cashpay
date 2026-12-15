const STORAGE = `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/site`;

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  webmanifest: 'application/manifest+json; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  ico: 'image/x-icon',
  apk: 'application/vnd.android.package-archive',
  txt: 'text/plain; charset=utf-8',
};

function objectPath(pathname: string): string {
  const path = pathname.replace(/^\/functions\/v1\/site/, '').replace(/^\/site/, '');
  const clean = path.replace(/^\/+/, '');
  if (!clean) return 'index.html';
  return clean.endsWith('/') ? `${clean}index.html` : clean;
}

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response('Método não permitido.', { status: 405 });
  }

  const url = new URL(req.url);
  const key = objectPath(url.pathname);
  let upstream = await fetch(`${STORAGE}/${key}`);
  let resolved = key;

  if (!upstream.ok) {
    resolved = 'index.html';
    upstream = await fetch(`${STORAGE}/index.html`);
    if (!upstream.ok) return new Response('Site indisponível.', { status: 503 });
  }

  const ext = resolved.includes('.') ? resolved.split('.').pop()!.toLowerCase() : 'html';
  const headers = new Headers({
    'content-type': TYPES[ext] ?? 'application/octet-stream',
    'cache-control': ext === 'html' ? 'no-cache' : 'public, max-age=3600',
    'x-content-type-options': 'nosniff',
  });

  return new Response(req.method === 'HEAD' ? null : upstream.body, { headers });
});
