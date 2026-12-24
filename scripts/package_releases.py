#!/usr/bin/env python3
"""Gera uma entrega unica e limpa: fonte, site, HTML-to-app e pacote completo."""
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
DOWNLOADS = ROOT / 'public' / 'downloads'
RELEASE_DATE = os.environ.get('RELEASE_DATE', '2026-12-24')
SOURCE_PREFIX = 'TikTok_CashPay/'

SOURCE_NAME = f'TikTok_CashPay_Fonte_{RELEASE_DATE}.zip'
SITE_NAME = f'TikTok_CashPay_Site_{RELEASE_DATE}.zip'
HTML_NAME = f'TikTok_CashPay_HTMLTOAPP_{RELEASE_DATE}.zip'
COMPLETE_NAME = f'TikTok_CashPay_Completo_{RELEASE_DATE}.zip'

HTML_README = f"""TikTok CashPay - pacote limpo para HTML to App
================================================

Versao: 1.1.0
Data: {RELEASE_DATE}

O que este ZIP contem
---------------------
- index.html - build completo do front-end num unico ficheiro.
- icons/ - icones 192, 512, maskable e Apple Touch.
- brand/ - logotipos da marca.
- media/ - imagens usadas pelo site.
- manifest.webmanifest - metadados da aplicacao.
- sw.js - service worker opcional; pode ser ignorado no WebView.
- LEIA-ME_HTMLTOAPP.txt - este ficheiro.

O que este ZIP NAO contem
-------------------------
- Pasta supabase/ (migracoes, RLS, funcoes SQL e testes).
- Edge Functions, API propria, servidor Node, scripts, testes ou Android/Capacitor.
- Codigo-fonte React/TypeScript, node_modules, .env, ficheiros de CI ou documentacao interna.
- Chaves secretas. A chave incluida no build e a chave publishable publica do Supabase, propria para uso no browser.

Como importar no HTML to App
----------------------------
1. Descompacte o ZIP.
2. Escolha a pasta que contem o index.html.
3. Nome: TikTok CashPay
4. Package/Application ID: uk.tiktokcashpay.app
5. Versao: 1.1.0
6. Orientacao: retrato no telemovel; qualquer no desktop.
7. Ative JavaScript, armazenamento local e acesso a Internet.
8. Icone: icons/icon-512.png (ou icons/maskable-512.png).
9. Endereco inicial, se for pedido: index.html

Notas
-----
- As rotas usam # (ex.: index.html#/entrar), por isso nao precisa de servidor nem de reescrita de rotas.
- Login, registo e dados precisam de Internet para chegar ao Supabase alojado.
- A sessao fica guardada no armazenamento local do dispositivo.
- Nao adicione uma pasta supabase/ nem ficheiros .env a este pacote.
"""

SITE_README = f"""TikTok CashPay - site + PWA
==========================

Versao: 1.1.0
Data: {RELEASE_DATE}

Este pacote e um build estatico com caminhos na raiz (/assets, /icons, /media).
Inclui index.html, assets, icones, manifest, service worker e 404.html.
Os ZIPs de downloads ficam em public/downloads e nao sao incluidos neste pacote
para evitar ficheiros ZIP dentro de outros ZIPs.

1. Envie o conteudo deste ZIP como raiz de um projeto estatico.
2. Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY apenas se reconstruir.
3. Configure VITE_PUBLIC_URL com o dominio final antes do build.
4. Para GitHub Pages, gere novamente com VITE_BASE=/tiktok-cashpay/.

O service worker remove caches antigos e nao interfere com o site principal.
"""


def run(cmd: list[str], *, env: dict[str, str] | None = None) -> None:
    print('+', ' '.join(cmd))
    subprocess.run(cmd, cwd=ROOT, env=env, check=True)


def zip_dir(source: Path, destination: Path, prefix: str | None = None, drop: tuple[str, ...] = ()) -> None:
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


def filter_source(source: Path, destination: Path, prefix: str) -> None:
    excluded = (
        '.openhands/',
        'entrega/',
        'entrega_final/',
        'dist/',
        'dist-htmltoapp/',
    )
    with zipfile.ZipFile(source) as src, zipfile.ZipFile(destination, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as target:
        for item in src.infolist():
            if item.is_dir() or not item.filename.startswith(SOURCE_PREFIX):
                continue
            relative = item.filename[len(SOURCE_PREFIX):]
            if relative.startswith(excluded) or (relative.startswith('public/downloads/') and relative.endswith('.zip')):
                continue
            info = zipfile.ZipInfo(prefix + relative, item.date_time)
            info.external_attr = item.external_attr
            info.compress_type = zipfile.ZIP_DEFLATED
            target.writestr(info, src.read(item.filename))
    print(f'  {destination.name}: {destination.stat().st_size / 1024 / 1024:.1f} MB')


def clear_old() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for path in OUT.glob('TikTok_CashPay_*.zip'):
        path.unlink(missing_ok=True)
    for name in ('SHA256SUMS.txt', 'LEIA-ME_ENTREGA.txt'):
        (OUT / name).unlink(missing_ok=True)
    DOWNLOADS.mkdir(parents=True, exist_ok=True)
    for path in DOWNLOADS.glob('TikTok_CashPay_*.zip'):
        path.unlink(missing_ok=True)
    for name in ('SHA256SUMS.txt', 'LEIA-ME_ENTREGA.txt'):
        (DOWNLOADS / name).unlink(missing_ok=True)
    for name in ('_site', '_htmltoapp', '_source.zip'):
        shutil.rmtree(OUT / name, ignore_errors=True)


def main() -> None:
    clear_old()
    base_env = os.environ.copy()
    base_env['VITE_PUBLIC_URL'] = ''
    base_env['VITE_DEMO_MODE'] = 'false'
    base_env['VITE_FORCE_APP'] = 'false'

    site_stage = OUT / '_site'
    html_stage = OUT / '_htmltoapp'

    run(['npm', 'run', 'build'], env=base_env | {'VITE_BASE': '/'})
    shutil.copytree(ROOT / 'dist', site_stage)
    shutil.copy2(site_stage / 'index.html', site_stage / '404.html')
    (site_stage / 'LEIA-ME_SITE.txt').write_text(SITE_README, encoding='utf-8')

    html_env = base_env | {'VITE_APP_TARGET': 'htmltoapp', 'VITE_BASE': './'}
    run(['npx', 'vite', 'build', '--outDir', 'dist-htmltoapp', '--emptyOutDir'], env=html_env)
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

    source_archive = OUT / '_source.zip'
    run(['git', 'archive', '--format=zip', '--prefix=TikTok_CashPay/', '-o', str(source_archive), 'HEAD'])
    filter_source(source_archive, OUT / SOURCE_NAME, 'TikTok_CashPay/')
    source_archive.unlink(missing_ok=True)

    zip_dir(site_stage, OUT / SITE_NAME, drop=('downloads/',))
    zip_dir(html_stage, OUT / HTML_NAME)

    shutil.rmtree(site_stage)
    shutil.rmtree(html_stage)

    packages = [OUT / SOURCE_NAME, OUT / SITE_NAME, OUT / HTML_NAME]
    lines = [f'{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}' for path in packages]
    (OUT / 'SHA256SUMS.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')

    audit = ROOT / 'docs' / 'AUDITORIA_PRODUCAO_2026-12-24.md'
    complete = OUT / COMPLETE_NAME
    with zipfile.ZipFile(complete, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in packages:
            archive.write(path, path.name)
        archive.write(OUT / 'SHA256SUMS.txt', 'SHA256SUMS.txt')
        if audit.exists():
            archive.write(audit, 'AUDITORIA_PRODUCAO_2026-12-24.md')
    print(f'  {complete.name}: {complete.stat().st_size / 1024 / 1024:.1f} MB')

    all_lines = [f'{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}' for path in sorted(OUT.glob('TikTok_CashPay_*.zip'))]
    (OUT / 'SHA256SUMS.txt').write_text('\n'.join(all_lines) + '\n', encoding='utf-8')

    readme = f"""TikTok CashPay - entrega unica
==============================

Data: {RELEASE_DATE}
Versao: 1.1.0

Conteudo:
- {SOURCE_NAME} - codigo-fonte completo, incluindo Android/Capacitor.
- {SITE_NAME} - build estatico do site/PWA, pronto a publicar.
- {HTML_NAME} - build de ficheiro unico para HTML to App.
- {COMPLETE_NAME} - todos os pacotes, hashes e auditoria atual.
- SHA256SUMS.txt - hashes dos pacotes.

Nao existem pacotes antigos nesta pasta. Sempre que a entrega e gerada,
os ZIPs anteriores sao apagados antes de criar os novos.
"""
    (OUT / 'LEIA-ME_ENTREGA.txt').write_text(readme, encoding='utf-8')

    DOWNLOADS.mkdir(parents=True, exist_ok=True)
    for path in OUT.glob('TikTok_CashPay_*.zip'):
        shutil.copy2(path, DOWNLOADS / path.name)
    shutil.copy2(OUT / 'SHA256SUMS.txt', DOWNLOADS / 'SHA256SUMS.txt')
    shutil.copy2(OUT / 'LEIA-ME_ENTREGA.txt', DOWNLOADS / 'LEIA-ME_ENTREGA.txt')

    print('\n'.join(all_lines))


if __name__ == '__main__':
    main()
