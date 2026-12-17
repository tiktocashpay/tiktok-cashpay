#!/usr/bin/env python3
"""Gera os três pacotes de entrega: fonte, HTML-to-app e GitHub Pages/PWA."""
from __future__ import annotations

import hashlib
import os
import shutil
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'entrega'

HTML_README = """TikTok CashPay — pacote para HTML to App
=================================

1. Descompacte este ZIP.
2. No HTML to App, escolha a pasta que contém o index.html.
3. Definições sugeridas:
   - Nome: TikTok CashPay
   - Package/Application ID: uk.tiktokcashpay.app
   - Versão: 1.0.0
   - Orientação: retrato no telemóvel; qualquer no desktop
4. Ative JavaScript, armazenamento local e acesso à Internet.
5. Ícone: icons/icon-512.png (ou icons/maskable-512.png).
6. Este pacote já abre em modo aplicativo e usa rotas com # (ex.: index.html#/entrar).
   Não precisa de servidor nem de reescrita de rotas.
7. Login, registo e dados precisam de Internet para chegar ao Supabase.
8. A sessão fica guardada no armazenamento local do dispositivo e só termina ao usar "Terminar sessão".
8. Se o serviço pedir um endereço inicial, use: index.html
"""

PAGES_README = """TikTok CashPay — site + PWA para GitHub Pages
========================================

Este pacote é um build estático pronto a publicar. Inclui index.html, assets, ícones,
manifest, service worker e 404.html.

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


def run(cmd: list[str], *, env: dict[str, str] | None = None) -> None:
    print('+', ' '.join(cmd))
    subprocess.run(cmd, cwd=ROOT, env=env, check=True)


def strip_zip(path: Path, prefixes: tuple[str, ...]) -> None:
    temporary = path.with_suffix('.tmp')
    with zipfile.ZipFile(path) as source, zipfile.ZipFile(temporary, 'w', zipfile.ZIP_DEFLATED) as target:
        for item in source.infolist():
            if not item.filename.startswith(prefixes):
                target.writestr(item, source.read(item.filename))
    temporary.replace(path)


def zip_dir(source: Path, destination: Path, prefix: str | None = None) -> None:
    with zipfile.ZipFile(destination, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in sorted(source.rglob('*')):
            if path.is_file():
                name = Path(prefix) / path.relative_to(source) if prefix else path.relative_to(source)
                archive.write(path, name)
    print(f'  {destination.name}: {destination.stat().st_size / 1024 / 1024:.1f} MB')


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name in (
        'TikTok_CashPay_1_Fonte.zip',
        'TikTok_CashPay_2_HTMLTOAPP.zip',
        'TikTok_CashPay_3_GitHub_Pages.zip',
        'TikTok_CashPay_Completo.zip',
        'SHA256SUMS.txt',
    ):
        (OUT / name).unlink(missing_ok=True)
    for name in ('_web', '_htmltoapp'):
        shutil.rmtree(OUT / name, ignore_errors=True)

    base_env = os.environ.copy()
    base_env['VITE_PUBLIC_URL'] = ''
    base_env['VITE_DEMO_MODE'] = 'false'
    base_env['VITE_FORCE_APP'] = 'false'

    web_stage = OUT / '_web'
    html_stage = OUT / '_htmltoapp'

    run(['npm', 'run', 'build'], env=base_env)
    shutil.copytree(ROOT / 'dist', web_stage)
    shutil.copy2(web_stage / 'index.html', web_stage / '404.html')
    (web_stage / '.nojekyll').touch()
    (web_stage / 'LEIA-ME_GITHUB_PAGES.txt').write_text(PAGES_README, encoding='utf-8')

    html_env = base_env | {'VITE_APP_TARGET': 'htmltoapp', 'VITE_BASE': './'}
    run(
        ['npx', 'vite', 'build', '--outDir', 'dist-htmltoapp', '--emptyOutDir'],
        env=html_env,
    )
    shutil.copytree(ROOT / 'dist-htmltoapp', html_stage)
    (html_stage / 'LEIA-ME_HTMLTOAPP.txt').write_text(HTML_README, encoding='utf-8')

    source_zip = OUT / 'TikTok_CashPay_1_Fonte.zip'
    run(
        [
            'git',
            'archive',
            '--format=zip',
            '--prefix=TikTok_CashPay/',
            '-o',
            str(source_zip),
            'HEAD',
        ]
    )
    strip_zip(source_zip, ('TikTok_CashPay/.openhands/',))
    print(f'  {source_zip.name}: {source_zip.stat().st_size / 1024 / 1024:.1f} MB')

    zip_dir(html_stage, OUT / 'TikTok_CashPay_2_HTMLTOAPP.zip')
    zip_dir(web_stage, OUT / 'TikTok_CashPay_3_GitHub_Pages.zip')

    shutil.rmtree(web_stage)
    shutil.rmtree(html_stage)

    apk = ROOT / 'android' / 'app' / 'build' / 'outputs' / 'apk' / 'debug' / 'app-debug.apk'
    if apk.exists():
        shutil.copy2(apk, OUT / 'TikTok_CashPay_Android.apk')
        print(f'  TikTok_CashPay_Android.apk: {apk.stat().st_size / 1024 / 1024:.1f} MB')

    lines = []
    for path in sorted(OUT.glob('TikTok_CashPay_*')):
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        lines.append(f'{digest}  {path.name}')
    (OUT / 'SHA256SUMS.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('\n'.join(lines))

    complete = OUT / 'TikTok_CashPay_Completo.zip'
    extras = [
        ROOT / 'docs' / 'TikTok_CashPay_6_Documentos_PDF.zip',
        ROOT / 'docs' / '07_TikTok_CashPay_Interface_Usuario_Loja_Admin.pdf',
        ROOT / 'docs' / 'AUDITORIA_FRONTEND_2026-12-15.md',
        ROOT / 'docs' / 'AUDITORIA_2026-12-16.md',
        OUT / 'LEIA-ME.txt',
        OUT / 'AUDITORIA_GO_LIVE.txt',
        OUT / 'SHA256SUMS.txt',
        OUT / 'TikTok_CashPay_Android.apk',
    ]
    with zipfile.ZipFile(complete, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in sorted(OUT.glob('TikTok_CashPay_[123]_*.zip')):
            archive.write(path, path.name)
        for path in extras:
            if path.exists():
                archive.write(path, path.name)
    print(f'  {complete.name}: {complete.stat().st_size / 1024 / 1024:.1f} MB')


if __name__ == '__main__':
    main()
