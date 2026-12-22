import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const dist = join(process.cwd(), 'dist');
const siteUrl = (process.env.VITE_PUBLIC_URL || 'https://tiktocashpay.github.io/tiktok-cashpay').replace(/\/$/, '');

const routes = [
  {
    path: '/',
    name: 'Início',
    title: 'TikTok CashPay — Publicidade para quem participa',
    description:
      'Publicidade para participantes, lojas e empresas: audiência validada, pacotes com regras, pagamentos diretos e câmbio publicado.',
    indexable: true,
    changefreq: 'daily',
    priority: '1.0',
  },
  {
    path: '/mercado',
    name: 'Marketplace',
    title: 'Marketplace · TikTok CashPay',
    description:
      'Explore anúncios aprovados de lojas independentes, com preço, categoria, país e ligação direta à loja.',
    indexable: true,
    changefreq: 'daily',
    priority: '0.9',
  },
  {
    path: '/lojas',
    name: 'Lojas',
    title: 'Lojas · TikTok CashPay',
    description:
      'Conheça as lojas ativas da TikTok CashPay, os seus anúncios e os pacotes de publicidade disponíveis.',
    indexable: true,
    changefreq: 'weekly',
    priority: '0.8',
  },
  {
    path: '/planos',
    name: 'Planos e preços',
    title: 'Planos e preços · TikTok CashPay',
    description: 'Compare planos de loja, limites de anúncios e preços na moeda do seu país.',
    indexable: true,
    changefreq: 'weekly',
    priority: '0.8',
  },
  {
    path: '/tabelas',
    name: 'Tabelas',
    title: 'Anúncios à venda, valores e prazos · TikTok CashPay',
    description:
      'Tabelas públicas de anúncios à venda, preço, valor a receber pela loja, recompensa total e prazos de campanha.',
    indexable: true,
    changefreq: 'daily',
    priority: '0.9',
  },
  {
    path: '/transparencia',
    name: 'Transparência',
    title: 'Transparência, pagamentos e AIRTM · TikTok CashPay',
    description:
      'Quem participa, como um utilizador paga outro, como funciona o câmbio, a divisão da receita, a AIRTM e de onde vêm os anúncios.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/como-funciona',
    name: 'Como funciona',
    title: 'Como funciona · TikTok CashPay',
    description:
      'Entenda o fluxo completo: conta, loja, anúncio, pagamento, distribuição, venda e recebimento.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.7',
  },
  {
    path: '/aplicativo',
    name: 'Aplicativo',
    title: 'Aplicativo · TikTok CashPay',
    description:
      'Instale a aplicação TikTok CashPay e acompanhe anúncios, campanhas e recebimentos.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.6',
  },
  {
    path: '/empresa',
    name: 'Empresa',
    title: 'Empresa e parceiros · TikTok CashPay',
    description:
      'Dados da empresa TikTok CashPay, contactos e instituições parceiras que apoiam pagamentos e liquidação internacional.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.6',
  },
  {
    path: '/participacao',
    name: 'Participação',
    title: 'Participação · TikTok CashPay',
    description:
      'Planos de participação, condições, declarações e regras de pagamento da TikTok CashPay.',
    indexable: true,
    changefreq: 'weekly',
    priority: '0.7',
  },
  {
    path: '/termos',
    name: 'Termos de utilização',
    title: 'Termos de utilização · TikTok CashPay',
    description:
      'Termos de utilização da TikTok CashPay: conta, lojas, anúncios, pagamentos e responsabilidades.',
    indexable: true,
    changefreq: 'yearly',
    priority: '0.3',
  },
  {
    path: '/privacidade',
    name: 'Privacidade',
    title: 'Privacidade · TikTok CashPay',
    description:
      'Política de privacidade da TikTok CashPay: dados recolhidos, finalidades, conservação e direitos.',
    indexable: true,
    changefreq: 'yearly',
    priority: '0.3',
  },
  {
    path: '/politica-pagamentos',
    name: 'Política de pagamentos',
    title: 'Política de pagamentos e levantamentos · TikTok CashPay',
    description:
      'Política de validação, pagamentos e levantamentos da TikTok CashPay: prazos, limites, estados e condições.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.4',
  },
  {
    path: '/demonstracao-pagamentos',
    name: 'Demonstração do fluxo de pagamento',
    title: 'Demonstração do fluxo de pagamento · TikTok CashPay',
    description:
      'Percorra as etapas do pagamento ao participante: valor, mobile money, comprovativo, validação manual e retenção de 3 dias.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.4',
  },
  {
    path: '/entrar',
    name: 'Entrar',
    title: 'Entrar · TikTok CashPay',
    description:
      'Entre na sua conta TikTok CashPay para gerir loja, anúncios, compras e recebimentos.',
    indexable: false,
  },
  {
    path: '/registar',
    name: 'Criar conta',
    title: 'Criar conta · TikTok CashPay',
    description:
      'Crie a sua conta TikTok CashPay e candidate a sua loja ao marketplace de publicidade.',
    indexable: false,
  },
  {
    path: '/recuperar-password',
    name: 'Recuperar palavra-passe',
    title: 'Recuperar palavra-passe · TikTok CashPay',
    description: 'Recupere o acesso à sua conta TikTok CashPay.',
    indexable: false,
  },
  {
    path: '/redefinir-password',
    name: 'Redefinir palavra-passe',
    title: 'Redefinir palavra-passe · TikTok CashPay',
    description: 'Defina uma nova palavra-passe para a sua conta TikTok CashPay.',
    indexable: false,
  },
  {
    path: '/ver',
    name: 'Ver anúncios',
    title: 'Ver anúncios · TikTok CashPay',
    description: 'Área de visualização de anúncios da TikTok CashPay.',
    indexable: false,
  },
  {
    path: '/app',
    name: 'Aplicação',
    title: 'Feed · TikTok CashPay',
    description: 'Área autenticada da TikTok CashPay.',
    indexable: false,
  },
  {
    path: '/admin',
    name: 'Administração',
    title: 'Resumo · TikTok CashPay',
    description: 'Área de administração da TikTok CashPay.',
    indexable: false,
  },
  {
    path: '/admin/bancos',
    name: 'Bancos',
    title: 'Bancos · TikTok CashPay',
    description: 'Contas bancárias da plataforma para pagamentos e levantamentos.',
    indexable: false,
  },
];

function absolute(path) {
  return path === '/' ? `${siteUrl}/` : `${siteUrl}${path}/`;
}

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function replaceTag(html, pattern, replacement) {
  return html.replace(pattern, replacement);
}

function jsonLdFor(route) {
  const url = absolute(route.path);
  const graph = [
    {
      '@type': 'Organization',
      '@id': `${siteUrl}/#organization`,
      name: 'TikTok CashPay',
      url: `${siteUrl}/`,
      logo: `${siteUrl}/icons/icon-512.png`,
    },
    {
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      name: 'TikTok CashPay',
      url: `${siteUrl}/`,
      inLanguage: 'pt-PT',
      publisher: { '@id': `${siteUrl}/#organization` },
    },
  ];

  if (route.path !== '/') {
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': `${url}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Início', item: `${siteUrl}/` },
        { '@type': 'ListItem', position: 2, name: route.name, item: url },
      ],
    });
  }

  if (route.path === '/aplicativo') {
    graph.push({
      '@type': 'SoftwareApplication',
      name: 'TikTok CashPay',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web, Android',
      url,
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

function render(html, route) {
  const url = absolute(route.path);
  const robots = route.indexable ? 'index,follow' : 'noindex,follow';
  const image = `${siteUrl}/og/og-default.png`;

  let output = html;
  output = replaceTag(output, /<html lang="[^"]*">/, '<html lang="pt-PT">');
  output = replaceTag(output, /<title>[\s\S]*?<\/title>/, `<title>${route.title}</title>`);
  output = replaceTag(
    output,
    /<meta\s+name="description"[\s\S]*?\/>/,
    `<meta name="description" content="${route.description}" />`,
  );
  if (/<meta name="robots" content="[^"]*" \/>/.test(output)) {
    output = replaceTag(
      output,
      /<meta name="robots" content="[^"]*" \/>/,
      `<meta name="robots" content="${robots}" />`,
    );
  } else {
    output = replaceTag(
      output,
      /(<meta name="description" content="[^"]*" \/>)/,
      `$1\n    <meta name="robots" content="${robots}" />`,
    );
  }
  output = replaceTag(output, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`);
  output = replaceTag(output, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`);
  output = replaceTag(output, /<meta property="og:locale" content="[^"]*" \/>/, '<meta property="og:locale" content="pt_PT" />');
  output = replaceTag(
    output,
    /<meta property="og:title" content="[^"]*" \/>/,
    `<meta property="og:title" content="${route.title}" />`,
  );
  output = replaceTag(
    output,
    /<meta\s+property="og:description"[\s\S]*?\/>/,
    `<meta property="og:description" content="${route.description}" />`,
  );
  output = replaceTag(
    output,
    /<meta name="twitter:title" content="[^"]*" \/>/,
    `<meta name="twitter:title" content="${route.title}" />`,
  );
  output = replaceTag(
    output,
    /<meta\s+name="twitter:description"[\s\S]*?\/>/,
    `<meta name="twitter:description" content="${route.description}" />`,
  );
  output = replaceTag(output, /<meta name="twitter:image" content="[^"]*" \/>/, `<meta name="twitter:image" content="${image}" />`);
  output = replaceTag(output, /<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${image}" />`);
  output = output.replace(
    '</head>',
    `    <script type="application/ld+json">${JSON.stringify(jsonLdFor(route)).replace(/</g, '\\u003c')}</script>\n  </head>`,
  );
  return output;
}

function sitemap(routes) {
  const entries = routes
    .filter((route) => route.indexable)
    .map(
      (route) => `  <url>
    <loc>${escapeXml(absolute(route.path))}</loc>
    <lastmod>${new Date().toISOString().slice(0, 10)}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

const template = await readFile(join(dist, 'index.html'), 'utf8');

for (const route of routes) {
  const target =
    route.path === '/'
      ? join(dist, 'index.html')
      : join(dist, route.path.replace(/^\//, ''), 'index.html');
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, render(template, route));
}

const sitemapRoutes = [
  ...routes,
  {
    path: '/downloads',
    name: 'Downloads',
    title: 'Downloads · TikTok CashPay',
    description:
      'Downloads oficiais da TikTok CashPay: aplicação web/PWA, pacotes para Vercel e GitHub Pages, código-fonte, documentos e tabela de preços com progressão em 90 dias.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.4',
  },
];

await writeFile(join(dist, 'sitemap.xml'), sitemap(sitemapRoutes));

const notFound = render(template, {
  path: '/',
  name: 'Página não encontrada',
  title: 'Página não encontrada · TikTok CashPay',
  description: 'A página pedida não existe ou foi movida.',
  indexable: false,
}).replace(/\s*<link rel="canonical" href="[^"]*" \/>/, '');
await writeFile(join(dist, '404.html'), notFound);

console.log(`Pré-renderizadas ${routes.length} rotas e sitemap com ${sitemapRoutes.filter((r) => r.indexable).length} URLs.`);
