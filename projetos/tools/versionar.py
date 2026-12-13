#!/usr/bin/env python3
"""Põe o número de versão (?v=<hash do conteúdo>) nos arquivos .js e .css do Projetos, nas páginas .html.
Mesmo molde do vendas/tools/versionar.py (lá há também o service worker).

O GitHub Pages deixa o navegador guardar cada arquivo por 10 minutos, cada um por conta própria: sem o número
no endereço, uma página nova pode juntar o JavaScript novo com o CSS antigo. Rode antes de cada commit que
mexa em .js ou .css:

    python3 tools/versionar.py            # atualiza
    python3 tools/versionar.py --conferir # só confere (o GitHub Actions usa; falha se faltar atualizar)
"""
import hashlib, pathlib, re, sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
REF = re.compile(r'''(?P<a>(?:src|href)=["']|['"])(?P<arq>[\w\-]+\.(?:js|css))(?:\?v=[0-9a-f]+)?(?P<b>["'])''')
NUNCA = set()


def hash_de(nome):
    return hashlib.sha1((RAIZ / nome).read_bytes()).hexdigest()[:10]


# Peças comuns do Universo (/base/v1/telas.css, /base/v1/cliente.js…): o hash vem do arquivo na raiz do repositório.
BASE = re.compile(r'''(?P<a>(?:src|href)=["'])(?P<arq>/base/[\w\-/]+\.(?:js|css))(?:\?v=[0-9a-f]+)?(?P<b>["'])''')
REPO = RAIZ.parent


def trocar(texto):
    def sub(m):
        arq = m.group('arq')
        if arq in NUNCA or not (RAIZ / arq).is_file():
            return m.group(0)
        return f"{m.group('a')}{arq}?v={hash_de(arq)}{m.group('b')}"

    def sub_base(m):
        p = REPO / m.group('arq').lstrip('/')
        if not p.is_file():
            return m.group(0)
        return f"{m.group('a')}{m.group('arq')}?v={hashlib.sha1(p.read_bytes()).hexdigest()[:10]}{m.group('b')}"
    return BASE.sub(sub_base, REF.sub(sub, texto))


def main():
    conferir = '--conferir' in sys.argv
    mudou = []
    alvos = sorted(RAIZ.glob('*.html'))
    for p in alvos:
        antes = p.read_text(encoding='utf-8')
        depois = trocar(antes)
        if depois != antes:
            mudou.append(p.name)
            if not conferir:
                p.write_text(depois, encoding='utf-8')
    if conferir and mudou:
        print('Versões desatualizadas em:', ', '.join(mudou), '— rode python3 tools/versionar.py e faça o commit.')
        sys.exit(1)
    print('atualizados:' if not conferir else 'conferidos', ', '.join(mudou) or 'nada a mudar')


main()
