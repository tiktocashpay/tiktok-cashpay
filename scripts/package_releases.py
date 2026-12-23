#!/usr/bin/env python3
"""Gera os pacotes de entrega: fonte, HTML-to-app, Vercel e GitHub Pages/PWA."""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'entrega'
RELEASE_DATE = os.environ.get('RELEASE_DATE', '2026-12-22')
SOURCE_PREFIX = 'TikTok_CashPay/'

HTML_README = """TikTok CashPay — pacote limpo para HTML to App
================================================

Versão: 1.1.0
Data: 2026-12-22

O que este ZIP contém
---------------------
- index.html — build completo do front-end num único ficheiro.
- icons/ — ícones 192, 512, maskable e Apple Touch.
- brand/ — logótipos da marca.
- media/ — imagens usadas pelo site.
- manifest.webmanifest — metadados da aplicação.
- sw.js — service worker opcional; pode ser ignorado no WebView.
- LEIA-ME_HTMLTOAPP.txt — este ficheiro.

O que este ZIP NÃO contém
-------------------------
- Pasta supabase/ (migrações, RLS, funções SQL e testes).
- Edge Functions, API própria, servidor Node, scripts, testes ou Android/Capacitor.
- Código-fonte React/TypeScript, node_modules, .env, ficheiros de CI ou documentação interna.
- Chaves secretas. A chave incluída no build é a chave publishable pública do Supabase, própria para uso no browser.

Como importar no HTML to App
----------------------------
1. Descompacte o ZIP.
2. Escolha a pasta que contém o index.html.
3. Nome: TikTok CashPay
4. Package/Application ID: uk.tiktokcashpay.app
5. Versão: 1.1.0
6. Orientação: retrato no telemóvel; qualquer no desktop.
7. Ative JavaScript, armazenamento local e acesso à Internet.
8. Ícone: icons/icon-512.png (ou icons/maskable-512.png).
9. Endereço inicial, se for pedido: index.html

Notas
-----
- As rotas usam # (ex.: index.html#/entrar), por isso não precisa de servidor nem de reescrita de rotas.
- Login, registo e dados precisam de Internet para chegar ao Supabase alojado.
- A sessão fica guardada no armazenamento local do dispositivo.
- Não adicione uma pasta supabase/ nem ficheiros .env a este pacote.
"""

PAGES_README = """TikTok CashPay — site + PWA para GitHub Pages
========================================

Este pacote é um build estático pronto a publicar. Inclui index.html, assets, ícones,
manifest, service worker e 404.html. Os caminhos usam /tiktok-cashpay/ e funcionam
diretamente no GitHub Pages.

1. Crie um repositório público no GitHub.
2. Ative Settings > Pages > Build and deployment > GitHub Actions.
3. O workflow .github/workflows/pages.yml constrói e publica automaticamente em main.
4. O endereço fica https://<owner>.github.io/<repositorio>/.

Aplicação:
- O browser normal já pode usar a aplicação completa em /app; o modo instalado usa o mesmo código.
- No Chrome/Edge (Windows/Android), use "Instalar app" para uma janela própria.
- No iPhone/iPad, abra no Safari e escolha "Adicionar ao ecrã principal".
- A sessão fica guardada no dispositivo; ao voltar, o utilizador entra diretamente em /app ou /admin.
- HTTPS é obrigatório; o GitHub Pages fornece.

Notas:
- As variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY já estão no build.
  Para as mudar, reconstrua a partir do ZIP fonte com as novas variáveis.
- VITE_FORCE_APP deve ficar false em produção.
- Configure VITE_PUBLIC_URL com o domínio final ao reconstruir.
"""

VERCEL_README = """TikTok CashPay — site + PWA para Vercel
======================================

Este pacote é um build estático com caminhos na raiz (/assets, /icons, /media).
Inclui index.html, assets, ícones, manifest, service worker e 404.html.

1. Crie um projeto estático na Vercel.
2. Envie o conteúdo deste ZIP como raiz do projeto.
3. Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY apenas se reconstruir.
4. O domínio de produção deve ser configurado em VITE_PUBLIC_URL antes do build.

O service worker remove caches antigos e não interfere com o site principal.
"""


def run(cmd: list[str], *, env: dict[str, str] | None = None) -> None:
    print('+', ' '.join(cmd))
    subprocess.run(cmd, cwd=ROOT, env=env, check=True)


def filter_zip(source: Path, destination: Path, prefix: str, drop: tuple[str, ...]) -> None:
    with zipfile.ZipFile(source) as src, zipfile.ZipFile(destination, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as target:
        for item in src.infolist():
            if item.is_dir() or not item.filename.startswith(SOURCE_PREFIX):
                continue
            relative = item.filename[len(SOURCE_PREFIX):]
            if relative.startswith(drop):
                continue
            info = zipfile.ZipInfo(prefix + relative, item.date_time)
            info.external_attr = item.external_attr
            info.compress_type = zipfile.ZIP_DEFLATED
            target.writestr(info, src.read(item.filename))
    print(f'  {destination.name}: {destination.stat().st_size / 1024 / 1024:.1f} MB')


def zip_dir(
    source: Path,
    destination: Path,
    prefix: str | None = None,
    drop: tuple[str, ...] = (),
) -> None:
    with zipfile.ZipFile(destination, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in sorted(source.rglob('*')):
            if not path.is_file():
                continue
            relative = path.relative_to(source)
            if relative.as_posix().startswith(drop):
                continue
            name = Path(prefix) / relative if prefix else relative
            archive.write(path, name)
    print(f'  {destination.name}: {destination.stat().st_size / 1024 / 1024:.1f} MB')


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for path in OUT.glob('TikTok_CashPay_*.zip'):
        path.unlink(missing_ok=True)
    for name in ('SHA256SUMS.txt', f'SHA256SUMS_ENTREGA_{RELEASE_DATE}.txt', 'LEIA-ME_ENTREGA.txt'):
        (OUT / name).unlink(missing_ok=True)
    for name in ('_vercel', '_pages', '_htmltoapp', '_source_full.zip'):
        shutil.rmtree(OUT / name, ignore_errors=True)

    base_env = os.environ.copy()
    base_env['VITE_PUBLIC_URL'] = ''
    base_env['VITE_DEMO_MODE'] = 'false'
    base_env['VITE_FORCE_APP'] = 'false'

    vercel_stage = OUT / '_vercel'
    pages_stage = OUT / '_pages'
    html_stage = OUT / '_htmltoapp'

    run(['npm', 'run', 'build'], env=base_env | {'VITE_BASE': '/'})
    shutil.copytree(ROOT / 'dist', vercel_stage)
    shutil.copy2(vercel_stage / 'index.html', vercel_stage / '404.html')
    (vercel_stage / 'LEIA-ME_VERCEL.txt').write_text(VERCEL_README, encoding='utf-8')

    run(['npm', 'run', 'build'], env=base_env | {'VITE_BASE': '/tiktok-cashpay/'})
    shutil.copytree(ROOT / 'dist', pages_stage)
    shutil.copy2(pages_stage / 'index.html', pages_stage / '404.html')
    (pages_stage / '.nojekyll').touch()
    (pages_stage / 'LEIA-ME_GITHUB_PAGES.txt').write_text(PAGES_README, encoding='utf-8')

    html_env = base_env | {'VITE_APP_TARGET': 'htmltoapp', 'VITE_BASE': './'}
    run(
        ['npx', 'vite', 'build', '--outDir', 'dist-htmltoapp', '--emptyOutDir'],
        env=html_env,
    )
    shutil.copytree(
        ROOT / 'dist-htmltoapp',
        html_stage,
        ignore=shutil.ignore_patterns('downloads', '_headers', '_redirects', 'robots.txt', 'sitemap.xml', '.nojekyll', 'og'),
    )
    manifest_path = html_stage / 'manifest.webmanifest'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    manifest['start_url'] = './index.html#/app'
    manifest['orientation'] = 'portrait'
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (html_stage / 'LEIA-ME_HTMLTOAPP.txt').write_text(HTML_README, encoding='utf-8')

    full_source = OUT / '_source_full.zip'
    run(
        [
            'git',
            'archive',
            '--format=zip',
            '--prefix=TikTok_CashPay/',
            '-o',
            str(full_source),
            'HEAD',
        ]
    )
    excluded = ('public/downloads/', '.openhands/', 'entrega/', 'entrega_final/')
    filter_zip(full_source, OUT / 'TikTok_CashPay_1_Fonte.zip', 'TikTok_CashPay/', excluded)
    filter_zip(
        full_source,
        OUT / f'TikTok_CashPay_Fonte_Site_{RELEASE_DATE}.zip',
        'TikTok_CashPay_Fonte_Site/',
        excluded + ('android/',),
    )
    filter_zip(
        full_source,
        OUT / f'TikTok_CashPay_Fonte_APK_{RELEASE_DATE}.zip',
        'TikTok_CashPay_Fonte_APK/',
        excluded,
    )
    full_source.unlink()

    zip_dir(html_stage, OUT / 'TikTok_CashPay_2_HTMLTOAPP.zip', drop=('downloads/',))
    zip_dir(vercel_stage, OUT / 'TikTok_CashPay_3_Vercel.zip', drop=('downloads/',))
    zip_dir(pages_stage, OUT / 'TikTok_CashPay_3_GitHub_Pages.zip', drop=('downloads/',))
    zip_dir(
        ROOT / 'docs' / 'documentos_tiktok_cashpay',
        OUT / f'TikTok_CashPay_Documentos_Oficiais_{RELEASE_DATE}.zip',
    )

    shutil.rmtree(vercel_stage)
    shutil.rmtree(pages_stage)
    shutil.rmtree(html_stage)

    apk = ROOT / 'android' / 'app' / 'build' / 'outputs' / 'apk' / 'debug' / 'app-debug.apk'
    if apk.exists():
        shutil.copy2(apk, OUT / 'TikTok_CashPay_Android.apk')
        print(f'  TikTok_CashPay_Android.apk: {apk.stat().st_size / 1024 / 1024:.1f} MB')

    package_paths = [path for path in sorted(OUT.glob('TikTok_CashPay_*.zip')) if path.name != 'TikTok_CashPay_Completo.zip']
    lines = [f'{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}' for path in package_paths]
    (OUT / 'SHA256SUMS.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')

    complete = OUT / 'TikTok_CashPay_Completo.zip'
    extras = [
        ROOT / 'docs' / 'AUDITORIA_ENTREGA_2026-12-19.md',
        ROOT / 'docs' / 'RESPOSTA_AUDITORIA_2026-12-22.md',
        ROOT / 'docs' / 'RELATORIO_SEGURANCA_2026-12-18.md',
        ROOT / 'docs' / 'RELATORIO_DESEMPENHO_2026-12-18.md',
        ROOT / 'docs' / 'CHECKLIST_PRODUCAO_2026-12-18.md',
        ROOT / 'docs' / 'TikTok_CashPay_Tabela_Precos_90_Dias.pdf',
        OUT / 'SHA256SUMS.txt',
        OUT / 'TikTok_CashPay_Android.apk',
    ]
    with zipfile.ZipFile(complete, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in package_paths:
            archive.write(path, path.name)
        for path in extras:
            if path.exists():
                archive.write(path, path.name)
    print(f'  {complete.name}: {complete.stat().st_size / 1024 / 1024:.1f} MB')

    all_lines = [f'{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}' for path in sorted(OUT.glob('TikTok_CashPay_*.zip'))]
    (OUT / f'SHA256SUMS_ENTREGA_{RELEASE_DATE}.txt').write_text('\n'.join(all_lines) + '\n', encoding='utf-8')

    readme = f"""TikTok CashPay — pacote de entrega
=================================

Data: {RELEASE_DATE}
Conteúdo:
- TikTok_CashPay_1_Fonte.zip — código-fonte completo de compatibilidade.
- TikTok_CashPay_Fonte_Site_{RELEASE_DATE}.zip — código-fonte web, Supabase, testes e documentação, sem Android.
- TikTok_CashPay_Fonte_APK_{RELEASE_DATE}.zip — código-fonte completo, incluindo Android/Capacitor.
- TikTok_CashPay_2_HTMLTOAPP.zip — build de ficheiro único para HTML to App.
- TikTok_CashPay_3_Vercel.zip — build estático do site/PWA para Vercel.
- TikTok_CashPay_3_GitHub_Pages.zip — build estático com base /tiktok-cashpay/ para GitHub Pages.
- TikTok_CashPay_Documentos_Oficiais_{RELEASE_DATE}.zip — oito documentos em PDF e TXT.
- TikTok_CashPay_Completo.zip — todos os pacotes, documentos e hashes.

A pasta documentos/ contém os mesmos PDFs e TXT para consulta direta.
SHA256SUMS.txt contém os hashes dos pacotes individuais.
SHA256SUMS_ENTREGA_{RELEASE_DATE}.txt contém os hashes de todos os pacotes.
"""
    (OUT / 'LEIA-ME_ENTREGA.txt').write_text(readme, encoding='utf-8')
    print('\n'.join(all_lines))


if __name__ == '__main__':
    main()
