// Texto do editor → blocos do montador da Marca (marca.odisse.com.br/v1/documentos).
// Um formato só para todos os documentos do Universo; as ferramentas que montam o conteúdo por código
// (vendas, Projetos) mandam os blocos direto, no mesmo formato.
//
// Marcas, sempre no começo da linha:
//   (linha em branco)      separa parágrafos; linhas seguidas viram um parágrafo só
//   # Título               seção
//   - item  ou  • item     lista com travessão (linhas seguidas)
//   1. item  ou  1) item   lista numerada (a numeração sai em ordem, qualquer que seja o número digitado)
//   | a | b | c |          tabela (linhas seguidas). Se a 2ª linha for |---|---|, a 1ª é o cabeçalho;
//                          `---:` alinha à direita, `:---:` ao centro. Outra linha |---| antes da última
//                          faz da última a linha de total.
//   > texto                nota (texto pequeno)
//   **texto**              negrito, no parágrafo inteiro ou num trecho
//   \ no fim da linha      a linha quebra ali, dentro do mesmo parágrafo
//   \ no começo da linha   o que vem depois é texto, mesmo que pareça uma marca (\- não é lista) · \| numa célula é uma barra
//
// Quem escreve na folha (assets/emissor-documento.js) não vê as marcas: blocosDoEditor() e textoDosBlocos() fazem a ida e a
// volta entre este texto, que é o que fica guardado, e os blocos que se editam um a um.

const SEP = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const celulas = (l) => l.trim().replace(/^\|/, '').replace(/(^|[^\\])\|$/, '$1').split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim());
const alinhar = (c) => { c = c.trim(); return c.startsWith(':') && c.endsWith(':') ? 'centro' : c.endsWith(':') ? 'direita' : 'esquerda'; };
// junta as linhas de um parágrafo: espaço entre elas, ou quebra de verdade depois de uma barra no fim
const juntar = (ls) => ls.map((l) => { const t = l.trim(); return t.endsWith('\\') ? t.slice(0, -1).trimEnd() + '\n' : t + ' '; }).join('').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
const ITEM = /^\s*[-•–](\s+|$)/;
const NUM = /^\s*\d+[.)](\s+|$)/;

function tabela(linhas) {
  let cab = null, alinh = [], total = null;
  let corpo = linhas;
  if (corpo.length > 1 && SEP.test(corpo[1])) {
    cab = celulas(corpo[0]); alinh = celulas(corpo[1]).map(alinhar); corpo = corpo.slice(2);
  }
  const sep = corpo.findIndex((l) => SEP.test(l));
  if (sep >= 0) {
    const depois = corpo.slice(sep + 1).filter((l) => !SEP.test(l));
    total = depois.length ? celulas(depois[depois.length - 1]) : null;
    corpo = [...corpo.slice(0, sep), ...depois.slice(0, -1)];
  }
  const rows = corpo.filter((l) => !SEP.test(l)).map(celulas);
  const n = Math.max(cab?.length || 0, alinh.length, ...rows.map((r) => r.length), total?.length || 0);
  const colunas = Array.from({ length: n }, (_, i) => ({ titulo: cab?.[i] || '', alinhar: alinh[i] || 'esquerda' }));
  const b = { tipo: 'tabela', colunas, linhas: rows };
  if (total) b.total = total;
  return b;
}

export function textoEmBlocos(texto) {
  const linhas = String(texto || '').replace(/\r/g, '').split('\n');
  const out = [];
  let par = [];
  const fechaPar = () => {
    if (!par.length) return;
    const t = juntar(par.map((l) => l.replace(/^\s*\\(?=\S)/, '')));
    const aberto = par.length === 1 && par[0].trim() === '\\'; // parágrafo à espera de texto, abaixo de uma seção
    par = [];
    if (!t) { if (aberto) out.push(''); return; }
    const m = t.match(/^\*\*([\s\S]+)\*\*$/);
    out.push(m && !m[1].includes('**') ? { tipo: 'paragrafo', texto: m[1].trim(), negrito: true } : t);
  };
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    if (!l.trim()) { fechaPar(); continue; }
    if (/^\s*#\s+/.test(l)) { fechaPar(); out.push({ tipo: 'secao', texto: l.replace(/^\s*#+\s+/, '').trim() }); continue; }
    if (/^\s*>\s?/.test(l)) {
      fechaPar();
      const nota = [];
      while (i < linhas.length && /^\s*>\s?/.test(linhas[i])) nota.push(linhas[i++].replace(/^\s*>\s?/, '').trim());
      i--;
      out.push({ tipo: 'nota', texto: juntar(nota) });
      continue;
    }
    if (/^\s*\|/.test(l)) {
      fechaPar();
      const t = [];
      while (i < linhas.length && /^\s*\|/.test(linhas[i])) t.push(linhas[i++]);
      i--;
      out.push(tabela(t));
      continue;
    }
    const lista = ITEM.test(l) ? ITEM : NUM.test(l) ? NUM : null;
    if (lista) {
      fechaPar();
      const itens = [];
      while (i < linhas.length && linhas[i].trim()) {
        if (lista.test(linhas[i])) itens.push([linhas[i].replace(lista, '')]);
        else if (/^\s+\S/.test(linhas[i]) && itens.length) itens[itens.length - 1].push(linhas[i]); // continuação recuada
        else break;
        i++;
      }
      i--;
      const ts = itens.map(juntar);
      out.push(lista === NUM ? { tipo: 'lista', numerada: true, itens: ts } : { tipo: 'lista', itens: ts });
      continue;
    }
    par.push(l);
  }
  fechaPar();
  return out;
}

// ---- ida e volta com o editor na folha -----------------------------------------------
// Blocos do editor: { id, tipo: 'texto' | 'secao' | 'item' | 'numero' | 'nota', texto } · { id, tipo: 'tabela', colunas:
// [{ titulo, alinhar }], linhas: [[…]], total: […] | null }. Cada item de lista é um bloco; negrito fica em **…** no texto.
let conta = 0;
export const idBloco = () => `b${(++conta).toString(36)}`;
export function blocosDoEditor(corpo) {
  return textoEmBlocos(corpo).flatMap((x) => {
    if (typeof x === 'string') return [{ id: idBloco(), tipo: 'texto', texto: x }];
    if (x.tipo === 'paragrafo') return [{ id: idBloco(), tipo: 'texto', texto: `**${x.texto}**` }];
    if (x.tipo === 'lista') return x.itens.map((t) => ({ id: idBloco(), tipo: x.numerada ? 'numero' : 'item', texto: t }));
    if (x.tipo === 'tabela') {
      const n = x.colunas.length, cheia = (l) => Array.from({ length: n }, (_, i) => l[i] ?? '');
      return [{ id: idBloco(), tipo: 'tabela', colunas: x.colunas, linhas: x.linhas.map(cheia), total: x.total ? cheia(x.total) : null }];
    }
    return [{ id: idBloco(), tipo: x.tipo, texto: x.texto }];
  });
}
const quebrado = (t, recuo = '') => t.trim().split('\n').map((l) => l.trim()).join('\\\n' + recuo);
const MARCA = /^\s*(#+\s|>|\||[-•–]\s|\d+[.)]\s|\\)/;
const linhaTab = (cs) => `| ${cs.map((c) => String(c ?? '').replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|')).join(' | ')} |`;
const SINAL = { esquerda: '---', centro: ':---:', direita: '---:' };
export function textoDosBlocos(blocos) {
  let out = '', antes = '';
  for (const b of blocos) {
    const lista = ['item', 'numero'].includes(b.tipo);
    let t = '';
    if (b.tipo === 'tabela') {
      const sep = `|${b.colunas.map((c) => SINAL[c.alinhar] || SINAL.esquerda).join('|')}|`;
      t = [linhaTab(b.colunas.map((c) => c.titulo)), sep, ...b.linhas.map(linhaTab), ...(b.total ? [`|${b.colunas.map(() => '---').join('|')}|`, linhaTab(b.total)] : [])].join('\n');
    } else {
      // vazio não se guarda, a não ser o que espera texto: item de lista e o parágrafo logo abaixo de uma seção
      if (!b.texto.trim() && !(lista || (b.tipo === 'texto' && antes === 'secao'))) continue;
      if (b.tipo === 'texto' && !b.texto.trim()) t = '\\';
      else if (b.tipo === 'secao') t = '# ' + b.texto.trim().replace(/\s+/g, ' ');
      else if (b.tipo === 'item') t = '- ' + quebrado(b.texto, '  ');
      else if (b.tipo === 'numero') t = '1. ' + quebrado(b.texto, '  ');
      else if (b.tipo === 'nota') t = '> ' + quebrado(b.texto, '> ');
      else t = quebrado(b.texto.trim().split('\n').map((l) => (MARCA.test(l) ? '\\' + l.trim() : l)).join('\n'));
    }
    if (out) out += lista && antes === b.tipo ? '\n' : '\n\n';
    out += t; antes = b.tipo;
  }
  return out;
}

// O que vai para a folha: sem linha de tabela vazia, sem item vazio e sem a seção que só tinha isso. Título sozinho fica.
export function semVazios(blocos) {
  const cheio = (c) => String(c ?? '').trim();
  const out = []; let secao = null, veio = 0, ficou = 0;
  const fecha = () => { if (secao && veio && !ficou) out.splice(out.indexOf(secao), 1); };
  for (const x of blocos) {
    if (x?.tipo === 'secao') { fecha(); secao = x; veio = ficou = 0; out.push(x); continue; }
    veio++;
    let y = x;
    if (typeof x === 'string') { if (!cheio(x)) continue; }
    else if (x.tipo === 'lista') { y = { ...x, itens: x.itens.filter(cheio) }; if (!y.itens.length) continue; }
    else if (x.tipo === 'tabela') { y = { ...x, linhas: x.linhas.filter((l) => l.some(cheio)) }; if (!y.linhas.length && !x.total) continue; }
    ficou++; out.push(y);
  }
  fecha();
  return out;
}
