#!/usr/bin/env python3
"""
Rotina mensal do CUB: atualiza data/cub.json com a competência mais recente publicada pelo
Sinduscon-JP (sindusconjp.com.br › Pesquisas e índices).

Como o Sinduscon-JP publica:
- dois PDFs por mês: o "Publicado" (honerado) e o "Desonerado". O mês vem no nome do arquivo
  (`AAAA-M-Tabela-CUB-m2-...`); o texto do link na página às vezes erra o mês, por isso não é usado;
- dentro do PDF, a tabela vem por padrão de acabamento (BAIXO · NORMAL · ALTO), com o código sem a
  letra (R-1, PP-4, R-8, R-16, PIS), cada valor seguido da variação %; os comerciais (CAL-8, CSL-8,
  CSL-16) só em NORMAL · ALTO; RP1Q e GI à parte.

Regra: nunca muda cub.json em silêncio. Se não achar os 19 códigos, se um valor sair da faixa ou da
ordem baixo < normal < alto, escreve o motivo em data/cub-status.json (mostrado na aba Tabela do CUB)
e sai com erro (a execução fica vermelha no Actions). Competência igual à que já está: nada muda.

Uso:
  python3 vendas/scripts/update_cub.py                 # rotina (Actions)
  python3 vendas/scripts/update_cub.py --texto a.txt   # só lê o texto de um PDF já extraído (teste)
"""
import io
import json
import re
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

INDEX_URL = "https://sindusconjp.com.br/pesquisas-e-indices/"
DATA_DIR = Path(__file__).resolve().parent.parent / "data"
CUB_JSON = DATA_DIR / "cub.json"
STATUS_JSON = DATA_DIR / "cub-status.json"

CODIGOS = ["R-1-B", "R-1-N", "R-1-A", "PP-4-B", "PP-4-N", "R-8-B", "R-8-N", "R-8-A", "PIS", "RP1Q",
           "R-16-N", "R-16-A", "CAL-8-N", "CAL-8-A", "CSL-8-N", "CSL-8-A", "CSL-16-N", "CSL-16-A", "GI"]

# padrões de acabamento que cada família tem, na ordem em que aparecem
FAMILIAS = {
    "R-1": "BNA", "PP-4": "BN", "R-8": "BNA", "R-16": "NA", "PIS": "", "RP1Q": "", "GI": "",
    "CAL-8": "NA", "CSL-8": "NA", "CSL-16": "NA",
}
MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro",
         "outubro", "novembro", "dezembro"]

# faixa plausível de um CUB em R$/m² e variação máxima aceita em relação à competência anterior
FAIXA = (400.0, 15000.0)
VARIACAO_MAX = 0.60

RE_ARQUIVO = re.compile(r"/(\d{4})-(\d{1,2})-Tabela-CUB[^/]*\.pdf$", re.I)
RE_DESONERADO = re.compile(r"des[a-z]*nerad", re.I)
RE_VALOR = re.compile(r"\d{1,3}(?:\.\d{3})*,\d{2}")
# código da família no início da célula: R-1, R1, R 1, PP-4, CSL-16… com a letra do padrão opcional
RE_CODIGO = re.compile(r"\b(R|PP|CAL|CSL)\s*-?\s*(1|4|8|16)(?:\s*-\s*([BNA]))?\b|\b(PIS|RP1Q|GI)\b")
RE_PADRAO = re.compile(r"\b(BAIXO|NORMAL|ALTO)\b")


class FalhaCub(Exception):
    pass


def sem_acento(t):
    return unicodedata.normalize("NFD", t).encode("ascii", "ignore").decode()


def numero(t):
    return float(t.replace(".", "").replace(",", "."))


def escrever_status(ok, mensagem, **detalhes):
    STATUS_JSON.write_text(json.dumps({
        "ok": ok,
        "mensagem": mensagem,
        "detalhes": detalhes,
        "verificado_em": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# ------------------------------------------------------------------ leitura do texto do PDF
def ler_tabela(texto):
    """Devolve {código: valor} lendo o texto do PDF linha a linha.

    Cada linha com um código de família leva as células que vêm depois dele: valor (com a variação %
    ao lado, ignorada) ou traço (célula vazia). As células casam com os padrões da família; quando a
    linha traz uma célula só, vale o padrão do bloco em que ela está (cabeçalho BAIXO, NORMAL ou ALTO).
    """
    valores = {}
    bloco = ""  # padrões do último cabeçalho visto, ex.: "BNA" ou "N"
    for bruta in texto.splitlines():
        linha = sem_acento(bruta).upper().replace("–", "-").replace("—", "-")
        sem_pct = re.sub(r"[-+]?\d+(?:,\d+)?\s*%", " ", linha)
        cabecalho = RE_PADRAO.findall(sem_pct)
        if cabecalho and not RE_VALOR.search(sem_pct):
            bloco = "".join(p[0] for p in cabecalho)
            continue
        codigos = list(RE_CODIGO.finditer(sem_pct))
        # blocos lado a lado (BAIXO | NORMAL | ALTO na mesma linha): o i-ésimo código é da i-ésima coluna
        colunas = len(codigos) > 1 and len(bloco) >= len(codigos)
        for i, m in enumerate(codigos):
            fim = codigos[i + 1].start() if i + 1 < len(codigos) else len(sem_pct)
            resto = sem_pct[m.end():fim]
            # célula = valor ou traço; número pequeno é variação sem o sinal de % (fica de fora)
            celulas = [c for c in re.findall(r"\d{1,3}(?:\.\d{3})*,\d{2}|(?<![\w,])-(?![\w,])", resto)
                       if c == "-" or numero(c) >= 100]
            if not celulas:
                continue
            if m.group(4):
                familia, letra = m.group(4), None
            else:
                familia, letra = f"{m.group(1)}-{m.group(2)}", m.group(3)
            if familia not in FAMILIAS:
                continue
            padroes = FAMILIAS[familia]
            if not padroes:  # PIS, RP1Q, GI: um valor só
                if celulas[0] != "-":
                    valores.setdefault(familia, numero(celulas[0]))
                continue
            if letra:
                pares = [(letra, celulas[0])]
            elif colunas:
                pares = [(bloco[i], celulas[0])]
            elif len(celulas) == len(padroes):
                pares = list(zip(padroes, celulas))
            elif len(celulas) == len(bloco):
                pares = list(zip(bloco, celulas))
            elif len(celulas) == 1 and len(bloco) == 1:
                pares = [(bloco, celulas[0])]
            else:
                continue
            for p, c in pares:
                if c != "-" and p in padroes:
                    valores.setdefault(f"{familia}-{p}", numero(c))
    return valores


def ler_tabela_posicoes(paginas):
    """Leitura pela posição das palavras no PDF (pdfplumber): cada código cai na coluna do cabeçalho
    (PADRÃO BAIXO · PADRÃO NORMAL · PADRÃO ALTO) que está acima dele, pela coordenada x. Não depende
    de as colunas terem o mesmo número de linhas. `paginas` = listas de palavras {text, x0, top}."""
    valores = {}
    for palavras in paginas:
        linhas = []
        for w in sorted(palavras, key=lambda w: (round(w["top"]), w["x0"])):
            if linhas and abs(linhas[-1][0] - w["top"]) <= 3:
                linhas[-1][1].append(w)
            else:
                linhas.append([w["top"], [w]])
        cabecalho = []  # [(letra, x de início da coluna)]
        for _, ws in linhas:
            ws.sort(key=lambda w: w["x0"])
            textos = [sem_acento(w["text"]).upper() for w in ws]
            if any(t in ("BAIXO", "NORMAL", "ALTO") for t in textos) and not any(RE_VALOR.fullmatch(t) for t in textos):
                cabecalho = []
                for j, t in enumerate(textos):
                    if t in ("BAIXO", "NORMAL", "ALTO"):
                        x = ws[j - 1]["x0"] if j and textos[j - 1] == "PADRAO" else ws[j]["x0"]
                        cabecalho.append((t[0], x))
                continue
            for j, t in enumerate(textos):
                m = re.fullmatch(r"(R-1|R-8|R-16|PP-4|CAL-8|CSL-8|CSL-16|PIS|RP1Q|GI)(?:-([BNA]))?", t)
                if not m:
                    continue
                valor = next((u for u in textos[j + 1:j + 3] if RE_VALOR.fullmatch(u)), None)
                if not valor or numero(valor) < 100:
                    continue
                familia, letra = m.group(1), m.group(2)
                padroes = FAMILIAS[familia]
                if not padroes:
                    valores.setdefault(familia, numero(valor))
                    continue
                if not letra and cabecalho:
                    x = ws[j]["x0"]
                    antes = [c for c in cabecalho if c[1] <= x + 15]
                    letra = (antes[-1] if antes else cabecalho[0])[0]
                if letra and letra in padroes:
                    valores.setdefault(f"{familia}-{letra}", numero(valor))
    return valores


def ler_competencia(texto):
    """Mês e ano da competência escritos no PDF (ex.: "Competência: Outubro/2026"), ou None."""
    t = sem_acento(texto).lower()
    nomes = "|".join(MESES)
    m = re.search(r"compet\w*\W{0,5}(" + nomes + r")\W{0,5}(?:de\s+)?(\d{4})", t) \
        or re.search(r"\b(" + nomes + r")\s*(?:/|de|-)\s*(\d{4})", t)
    return (int(m.group(2)), MESES.index(m.group(1)) + 1) if m else None


def conferir(valores, anterior=None):
    """Erros que impedem gravar: código faltando, valor fora da faixa ou da ordem, salto grande."""
    erros = []
    faltam = [c for c in CODIGOS if c not in valores]
    if faltam:
        erros.append("faltam " + ", ".join(faltam))
    for c, v in valores.items():
        if not FAIXA[0] <= v <= FAIXA[1]:
            erros.append(f"{c} = {v:.2f} fora da faixa")
        if anterior and anterior.get(c):
            var = v / anterior[c] - 1
            if abs(var) > VARIACAO_MAX:
                erros.append(f"{c} variou {var:+.0%} em relação à tabela anterior")
    for fam, padroes in FAMILIAS.items():
        serie = [valores.get(f"{fam}-{p}") for p in padroes]
        if all(serie) and any(a >= b for a, b in zip(serie, serie[1:])):
            erros.append(f"{fam} fora da ordem baixo < normal < alto")
    return erros


# ------------------------------------------------------------------ busca no site
def listar_pdfs():
    """{(ano, mês): {"publicado": url, "desonerado": url}} a partir da página de índices."""
    import requests
    from bs4 import BeautifulSoup
    resp = requests.get(INDEX_URL, timeout=60, headers={"User-Agent": "Mozilla/5.0 (rotina do CUB)"})
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "html.parser")
    meses = {}
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if not href.startswith("http"):
            href = "https://sindusconjp.com.br" + ("" if href.startswith("/") else "/") + href
        m = RE_ARQUIVO.search(href)
        if not m:
            continue
        tipo = "desonerado" if RE_DESONERADO.search(href) else "publicado"
        meses.setdefault((int(m.group(1)), int(m.group(2))), {}).setdefault(tipo, href)
    return meses


def texto_do_pdf(url):
    import pdfplumber
    import requests
    resp = requests.get(url, timeout=60, headers={"User-Agent": "Mozilla/5.0 (rotina do CUB)"})
    resp.raise_for_status()
    with pdfplumber.open(io.BytesIO(resp.content)) as pdf:
        texto = "\n".join(p.extract_text() or "" for p in pdf.pages)
        palavras = [p.extract_words() for p in pdf.pages]
    return texto, palavras


def ler_pdf(url, anterior=None):
    """Lê a tabela de um PDF: pela posição das palavras e, se não fechar, pelo texto corrido."""
    texto, palavras = texto_do_pdf(url)
    tentativas = []
    for nome, valores in (("posição", ler_tabela_posicoes(palavras)), ("texto", ler_tabela(texto))):
        erros = conferir(valores, anterior)
        if not erros:
            return texto, valores, []
        tentativas.append(f"{nome}: " + "; ".join(erros))
    print("---- texto do PDF ----\n" + texto[:4000] + "\n----")
    return texto, None, tentativas


def competencia_txt(ano, mes):
    return f"{MESES[mes - 1].replace('marco', 'março')}/{ano}"


def main():
    cub = json.loads(CUB_JSON.read_text(encoding="utf-8"))
    regiao = cub["regioes"][cub["regiao_ativa"]]
    atual = regiao.get("competencia")  # "AAAA-MM" desde a rotina nova; antes, só o texto livre
    antes = atual or regiao.get("competencia_referencia")

    meses = listar_pdfs()
    com_publicado = sorted(k for k, v in meses.items() if "publicado" in v)
    if not com_publicado:
        raise FalhaCub("Não achei nenhum PDF do CUB na página do Sinduscon-JP.")
    ano, mes = com_publicado[-1]
    chave = f"{ano}-{mes:02d}"
    urls = meses[(ano, mes)]
    if atual and atual >= chave:
        escrever_status(True, f"Nada novo: a tabela já é a de {competencia_txt(ano, mes)}.",
                        competencia=chave, pdf_origem=regiao.get("pdf_origem"))
        print(f"Nada novo ({chave}).")
        return

    anterior = {c: v.get("honerado") for c, v in regiao["tabela"].items()}
    texto, honerado, erros = ler_pdf(urls["publicado"], anterior)
    lido = ler_competencia(texto)
    if lido and lido != (ano, mes):
        raise FalhaCub(f"O arquivo diz {chave}, mas o PDF diz {competencia_txt(*lido)}. Conferir à mão.",
                       {"pdf_origem": urls["publicado"]})
    if not honerado:
        raise FalhaCub("Li o PDF, mas a tabela não fechou (" + " | ".join(erros) + ").",
                       {"pdf_origem": urls["publicado"]})

    desonerado, aviso = {}, None
    if urls.get("desonerado"):
        _, desonerado, erros_d = ler_pdf(urls["desonerado"])
        if not desonerado:
            aviso = "Desonerado não atualizado (" + " | ".join(erros_d) + ")."
            desonerado = {}
    else:
        aviso = "O Sinduscon-JP ainda não publicou o desonerado desta competência; ficou o anterior."

    for c in CODIGOS:
        item = regiao["tabela"].setdefault(c, {"padrao": None, "setor": None})
        item["honerado"] = honerado[c]
        if c in desonerado:
            item["desonerado"] = desonerado[c]
    regiao["fonte"] = "Sinduscon-JP"
    regiao["competencia"] = chave
    regiao["competencia_referencia"] = competencia_txt(ano, mes)
    regiao["pdf_origem"] = urls["publicado"]
    regiao["pdf_desonerado"] = urls.get("desonerado") if desonerado else regiao.get("pdf_desonerado")
    regiao["atualizado_em"] = datetime.now(timezone.utc).date().isoformat()
    CUB_JSON.write_text(json.dumps(cub, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    msg = f"Tabela atualizada para {competencia_txt(ano, mes)}."
    escrever_status(True, msg + (f" {aviso}" if aviso else ""), competencia=chave,
                    pdf_origem=urls["publicado"], pdf_desonerado=urls.get("desonerado"),
                    anterior=antes)
    print(msg, aviso or "")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--texto":
        t = Path(sys.argv[2]).read_text(encoding="utf-8")
        v = ler_tabela(t)
        print(json.dumps({"competencia": ler_competencia(t), "valores": v, "erros": conferir(v)},
                         ensure_ascii=False, indent=2))
        sys.exit(0)
    try:
        main()
    except FalhaCub as e:
        detalhes = e.args[1] if len(e.args) > 1 else {}
        escrever_status(False, e.args[0], **detalhes)
        print(f"Falhou: {e.args[0]}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:  # rede, PDF ilegível…
        escrever_status(False, f"Erro inesperado: {e}")
        print(f"Erro: {e}", file=sys.stderr)
        sys.exit(1)
