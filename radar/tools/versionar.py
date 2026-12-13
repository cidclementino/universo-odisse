#!/usr/bin/env python3
"""Numera os arquivos do site nas páginas: css/… e js/… viram "arquivo?v=<hash do conteúdo>".

O GitHub Pages manda o navegador guardar cada arquivo por 10 minutos, cada um por conta própria.
Logo depois de uma publicação, o navegador pode juntar um arquivo novo com outro velho (ex.: o
JavaScript novo com o CSS antigo) e a página quebra. Com o número de versão no endereço, uma página
nova sempre pede os arquivos novos. Mesmo esquema do marketing-odisse (tools/versionar.py).

Rodar antes de cada commit que mexe em css/ ou js/:  python3 tools/versionar.py
(--conferir: só confere; o GitHub Actions usa e falha se faltar atualizar)
"""
import hashlib
import pathlib
import re
import sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
CONFERIR = '--conferir' in sys.argv


def h(p):
    return hashlib.sha1(p.read_bytes()).hexdigest()[:10]


def versiona(m):
    attr, caminho = m.group(1), m.group(2)
    p = RAIZ / caminho
    return f'{attr}="{caminho}?v={h(p)}"' if p.exists() else m.group(0)


mudou = []
for pag in sorted(RAIZ.glob('*.html')):
    s = pag.read_text(encoding='utf-8')
    novo = re.sub(r'(href|src)="((?:css|js)/[^"?]+)(?:\?v=[^"]*)?"', versiona, s)
    if novo != s:
        mudou.append(pag.name)
        if not CONFERIR:
            pag.write_text(novo, encoding='utf-8')
    print(f'{pag.name}: {len(re.findall(r"\?v=", novo))} arquivos numerados')
if CONFERIR and mudou:
    print('Versões desatualizadas em:', ', '.join(mudou), '— rode python3 radar/tools/versionar.py e faça o commit.')
    sys.exit(1)
