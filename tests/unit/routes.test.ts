import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

function read(path: string) {
  return readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
}

function matches(source: string, pattern: RegExp, group = 1) {
  return [...source.matchAll(pattern)].map((match) => match[group]);
}

const app = read('src/App.tsx');
const routeEffects = read('src/components/RouteEffects.tsx');
const lazyPages = read('src/lib/lazyPages.ts');

const routes = matches(app, /<Route\s+path="([^"]+)"/g);
const staticRoutes = routes.filter((route) => route !== '*' && !route.includes(':'));
const titles = new Set(matches(routeEffects, /^  '([^']+)': '/gm));
const loaders = new Set(matches(lazyPages, /^  '([^']+)': \(\) => import/gm));

test('todas as rotas estáticas têm metadados de título', () => {
  for (const route of staticRoutes) {
    assert.ok(titles.has(route), `rota sem título: ${route}`);
  }
});

test('todas as rotas com página têm um loader lazy', () => {
  for (const route of staticRoutes) {
    if (route === '/app/adesao') continue;
    assert.ok(loaders.has(route), `rota sem loader: ${route}`);
  }

  for (const route of routes.filter((item) => item.includes(':'))) {
    const base = `/${route.split('/').filter(Boolean)[0]}`;
    assert.ok(loaders.has(base), `rota dinâmica sem loader base: ${route}`);
  }
});

test('não existem caminhos de rota duplicados', () => {
  assert.equal(new Set(routes).size, routes.length);
});
