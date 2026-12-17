// O texto corrido do Caderno, escrito na folha: blocos (parágrafo, lista, citação, nota, imagem, tabela) que a Marca pagina
// sozinha (v1/documentos/caderno.js). Usado pelo editor de páginas (emissor-paginas.js), que cuida do resto.
//
// Cada campo da folha diz o que edita: data-c = blocos.<i>.texto | lat | titulo | nota | h<coluna> | r<linha>c<coluna>. Um parágrafo partido entre
// folhas tem o mesmo data-c em cada parte, e data-de = em que letra do texto inteiro a parte começa.
// Enquanto se escreve, o navegador cuida da letra; parou, a folha é montada de novo e o cursor volta para onde estava.

import { icone } from '../base/v2/componentes.js';
import { blocosDoEditor } from './texto-blocos.js';
import { lerCampo, limpo, fatia, pedacos, emTexto, cursorEm, porCursor, colado, negrito } from './emissor-comum.js';

const RE = /^blocos\.(\d+)\.(texto|lat|titulo|nota|h\d+|r\d+c\d+)$/;
const junta = (...ts) => emTexto(ts.flatMap(pedacos));
const TEXTUAIS = { texto: 'Texto', item: 'Lista', numero: '1. 2.', citacao: 'Citação', nota: 'Nota', caixa: 'Verificação', trecho: 'Trecho' };
const SEGUEM = ['item', 'numero', 'caixa', 'trecho']; // o Enter abre outro igual; no vazio, volta ao texto
const textual = (b) => !!b && b.tipo in TEXTUAIS;

// pag() = a página aberta · blocos() = a lista dela (nasce se não houver) · mudou() · desenhar({ onde }) · dividir(i) = põe uma
// página depois do bloco i, e o texto continua na seguinte · barra e fio = os elementos que flutuam
export function ligarFluxo({ A, alvo, palco, mesa, pag, blocos, mudou, desenhar, travado, dividir, barra: B, fio: F }) {
  const fluxo = () => !travado() && !!A.modelo(pag().modelo).fluxo;
  const onde = (el) => { const m = RE.exec(el?.dataset?.c || ''); return m ? { i: +m[1], f: m[2], el } : null; };
  const ativo = () => { const a = document.activeElement; return alvo.contains(a) ? onde(a) : null; };
  const de = (el) => +(el.dataset.de || 0);
  const cursor = (el) => { const c = cursorEm(el); return c && { c: el.dataset.c, de: c.de + de(el), ate: c.ate + de(el) }; };
  const refaz = (volta) => { mudou({ anota: true }); desenhar({ onde: volta }); posicionar(); };
  const fim = (i, f = 'texto') => ({ c: `blocos.${i}.${f}`, de: 1e6 });
  const inicio = (i) => { const b = blocos()[i]; return { c: `blocos.${i}.${b.tipo === 'tabela' ? (b.titulo != null ? 'titulo' : 'h0') : b.tipo === 'imagem' ? 'lat' : 'texto'}`, de: 0 }; };
  const cel = (f) => { const m = /^(?:h(\d+)|r(\d+)c(\d+))$/.exec(f); return m ? (m[1] != null ? { l: -1, j: +m[1] } : { l: +m[2], j: +m[3] }) : null; };
  const naCel = (i, l, j) => `blocos.${i}.${l < 0 ? `h${j}` : `r${l}c${j}`}`;

  // põe o cursor na letra certa, na parte certa do parágrafo
  function irPara({ c, de: a = 0, ate = a }) {
    const els = [...alvo.querySelectorAll(`[data-c="${CSS.escape(c)}"]`)]; if (!els.length) return false;
    let el = els[0]; for (const x of els) if (de(x) <= a) el = x;
    porCursor(el, Math.max(0, a - de(el)), Math.max(0, ate - de(el)));
    const r = getSelection().rangeCount && getSelection().getRangeAt(0).getClientRects()[0], q = r || el.getBoundingClientRect(), m = mesa.getBoundingClientRect();
    if (q.top < m.top + 60 || q.bottom > m.bottom - 70) mesa.scrollTop += q.top - m.top - mesa.clientHeight / 3;
    return true;
  }
  // depois de cada desenho: o tamanho de cada parte, para juntar de volta o que se escrever nela
  const vestir = () => alvo.querySelectorAll('[data-de]').forEach((x) => { x._tam = limpo(lerCampo(x)).length; });

  // ------------------------------------------------------------ escrever
  let t = null, compondo = false;
  alvo.addEventListener('compositionstart', () => { compondo = true; });
  alvo.addEventListener('compositionend', () => { compondo = false; });
  // devolve true se o campo é de um bloco
  function escreveu(el, texto) {
    const o = onde(el); if (!o) return false;
    const b = blocos()[o.i]; if (!b) return true;
    const c = cel(o.f);
    if (c) { if (c.l < 0) b.cols[c.j].t = limpo(texto); else b.tab[c.l][c.j] = texto; } else if (o.f !== 'texto') b[o.f] = texto;
    else {
      if (el.dataset.de != null) {
        const a = de(el), anda = limpo(texto).length - el._tam;
        b.texto = junta(fatia(b.texto, 0, a), texto, fatia(b.texto, a + el._tam)); el._tam += anda;
        const ps = [...alvo.querySelectorAll(`[data-c="${CSS.escape(el.dataset.c)}"]`)]; ps.slice(ps.indexOf(el) + 1).forEach((x) => { x.dataset.de = de(x) + anda; });
      } else b.texto = texto;
      // quem já tem o costume escreve "- " ou "1. " e o bloco muda
      const m = b.tipo === 'texto' && /^(?:([-–•])|(\d+[.)])|(>)|\[([ xX]?)\])\s/.exec(limpo(b.texto));
      if (m && cursor(el)?.de === m[0].length) { b.texto = fatia(b.texto, m[0].length); b.tipo = m[1] ? 'item' : m[2] ? 'numero' : m[3] ? 'nota' : 'caixa'; if (/x/i.test(m[4] || '')) b.feito = true; clearTimeout(t); refaz({ c: el.dataset.c, de: 0 }); return true; }
    }
    B.classList.add('is-escrevendo'); F.hidden = true;
    clearTimeout(t); t = setTimeout(function de_novo() { if (compondo) { t = setTimeout(de_novo, 300); return; } if (fluxo()) { desenhar(); posicionar(); } }, 500);
    return true;
  }
  function partir(o) {
    const { i, f, el } = o, bs = blocos(), b = bs[i], c = cursor(el);
    if (f === 'lat') { if (b.tipo === 'imagem' || b.modo === 'nota') return false; irPara({ c: `blocos.${i}.texto`, de: 0 }); return true; }
    if (f === 'titulo') { irPara({ c: naCel(i, -1, 0), de: 0, ate: 1e6 }); return true; }
    if (f === 'nota') { bs.splice(i + 1, 0, A.novoBloco(b.tipo === 'caixa' ? 'caixa' : 'texto')); refaz(inicio(i + 1)); return true; }
    const k = cel(f);
    if (k) { if (k.l + 1 >= b.tab.length) { b.tab.push(b.cols.map(() => '')); refaz({ c: naCel(i, k.l + 1, k.j), de: 0 }); } else irPara({ c: naCel(i, k.l + 1, k.j), de: 0, ate: 1e6 }); return true; }
    const lista = SEGUEM.includes(b.tipo);
    if (lista && !limpo(b.texto).trim()) { b.tipo = 'texto'; refaz({ c: el.dataset.c, de: 0 }); return true; }
    const depois = fatia(b.texto, c.ate).replace(/^\s+/, '');
    b.texto = fatia(b.texto, 0, c.de).replace(/\s+$/, '');
    bs.splice(i + 1, 0, A.novoBloco(lista || (b.tipo === 'nota' && depois) ? b.tipo : 'texto', { texto: depois }));
    refaz({ c: `blocos.${i + 1}.texto`, de: 0 }); return true;
  }
  function apagar(o, atras) { // Backspace no começo, Delete no fim; devolve true se tratou
    const { i, f, el } = o, bs = blocos(), b = bs[i], c = cursor(el); if (!c || c.de !== c.ate) return false;
    if (f === 'nota' && b.tipo === 'caixa' && atras && !limpo(b.nota || '')) { irPara(fim(i)); return true; } // a explicação vazia volta ao item
    if (f !== 'texto') return false;
    const n = limpo(b.texto).length, parte = el.dataset.de != null;
    if (atras && c.de === 0) {
      if (b.tipo !== 'texto') { b.tipo = 'texto'; refaz({ c: c.c, de: 0 }); return true; }
      const a = bs[i - 1];
      if (!a) { if (!n && !b.lat && bs.length > 1) { bs.shift(); refaz(inicio(0)); } return true; }
      if (!textual(a)) { if (!n && !b.lat) { bs.splice(i, 1); refaz(inicio(i - 1)); } return true; }
      const z = limpo(a.texto).length; a.texto = junta(a.texto, b.texto); if (b.lat && !a.lat) { a.lat = b.lat; a.modo = b.modo; }
      bs.splice(i, 1); refaz({ c: `blocos.${i - 1}.texto`, de: z }); return true;
    }
    if (!atras && c.de >= n) { const d = bs[i + 1]; if (textual(d)) { b.texto = junta(b.texto, d.texto); bs.splice(i + 1, 1); refaz({ c: c.c, de: n }); } return true; }
    if (parte && atras && c.de === de(el)) { b.texto = junta(fatia(b.texto, 0, c.de - 1), fatia(b.texto, c.de)); refaz({ c: c.c, de: c.de - 1 }); return true; }
    if (parte && !atras && c.de === de(el) + el._tam) { b.texto = junta(fatia(b.texto, 0, c.de), fatia(b.texto, c.de + 1)); refaz({ c: c.c, de: c.de }); return true; }
    return false;
  }
  function quebra(o) { // Shift+Enter: a linha quebra dentro do parágrafo
    const b = blocos()[o.i], c = cursor(o.el); if (o.f !== 'texto' || !c) return false;
    b.texto = junta(fatia(b.texto, 0, c.de), '\n', fatia(b.texto, c.ate)); refaz({ c: c.c, de: c.de + 1 }); return true;
  }
  function colar(o, ev) {
    const x = colado(ev), bs = blocos(), b = bs[o.i], k = cel(o.f);
    if (!x) return;
    if (k && /[\t\n]/.test(x)) { // pedaço de planilha: preenche a partir da célula
      let l = k.l;
      for (const ls of x.split('\n').map((y) => y.split('\t').map((z) => z.trim()))) {
        ls.forEach((v, n) => { const j = k.j + n; while (b.cols.length <= j && b.cols.length < 7) { b.cols.push({ t: '' }); b.tab.forEach((r) => r.push('')); } if (j >= b.cols.length) return; if (l < 0) b.cols[j].t = v; else { while (b.tab.length <= l) b.tab.push(b.cols.map(() => '')); b.tab[l][j] = v; } });
        l++;
      }
      return refaz({ c: o.el.dataset.c, de: 0 });
    }
    if (o.f !== 'texto' || !/[\n\t]/.test(x)) return document.execCommand('insertText', false, o.f === 'lat' && b.modo === 'nota' ? x : x.replace(/\s+/g, ' '));
    // várias linhas: cada uma é um parágrafo, a não ser que o texto separe os parágrafos por linha em branco; colunas viram tabela;
    // "# Título" vira o subtítulo do trecho seguinte
    const ls = x.split('\n'), tab = (y) => !!y?.includes('\t'); let corpo = '';
    ls.forEach((y, n) => { corpo += tab(y) ? `${tab(ls[n - 1]) ? '' : '\n'}| ${y.split('\t').map((c) => c.trim().replace(/\|/g, '\\|')).join(' | ')} |\n${tab(ls[n - 1]) ? '' : `|${'---|'.repeat(y.split('\t').length)}\n`}${tab(ls[n + 1]) ? '' : '\n'}` : y + (x.includes('\n\n') ? '\n' : '\n\n'); });
    const novos = []; let lat = '';
    for (const y of blocosDoEditor(corpo)) {
      if (y.tipo === 'secao') { if (lat) novos.push(A.novoBloco('texto', { lat })); lat = limpo(y.texto); continue; }
      const cx = /^(?:item|texto|paragrafo)$/.test(y.tipo) && /^\[([ xX]?)\]\s+/.exec(y.texto || '');
      novos.push(cx ? A.novoBloco('caixa', { texto: y.texto.slice(cx[0].length), ...(/x/i.test(cx[1]) ? { feito: true } : {}) }) : y.tipo === 'tabela' ? A.novoBloco('tabela', { cols: y.colunas.map((c) => ({ t: c.titulo, dir: c.alinhar === 'direita' })), tab: [...y.linhas, ...(y.total ? [y.total] : [])], total: !!y.total }) : A.novoBloco(y.tipo, { texto: y.texto }));
      if (lat) { novos.at(-1).lat = lat; lat = ''; }
    }
    if (lat) novos.push(A.novoBloco('texto', { lat }));
    if (!novos.length) return;
    const c = cursor(o.el), antes = fatia(b.texto, 0, c.de), depois = fatia(b.texto, c.ate), p = novos[0];
    if (limpo(antes).trim()) { if (p.tipo === 'texto' && !p.lat) { b.texto = junta(antes, p.texto); novos.shift(); } else b.texto = antes.replace(/\s+$/, ''); bs.splice(o.i + 1, 0, ...novos); }
    else { if (b.lat && !p.lat) { p.lat = b.lat; p.modo = b.modo; } bs.splice(o.i, 1, ...novos); novos.shift(); }
    let z = o.i + novos.length; const u = bs[z], n = limpo(u.texto || '').length;
    if (limpo(depois).trim()) { if (textual(u)) u.texto = junta(u.texto, depois); else bs.splice(++z, 0, A.novoBloco('texto', { texto: depois })); }
    refaz(u.tipo === 'tabela' ? inicio(z) : { c: `blocos.${z}.texto`, de: n });
  }
  // beforeinput de um campo de bloco; devolve true se tratou
  function antesDe(ev, el) {
    const o = onde(el); if (!o || !fluxo()) return false;
    const q = ev.inputType;
    if (q === 'insertParagraph' && partir(o)) return true;
    if (q === 'insertLineBreak' && cel(o.f)) return true;
    if (q === 'insertLineBreak' && quebra(o)) return true;
    if (q === 'insertFromPaste' || q === 'insertFromDrop') { colar(o, ev); return true; }
    return /^delete.*(Backward|Forward)$/.test(q) && apagar(o, q.endsWith('Backward'));
  }
  // setas: de um bloco para o outro, na mesma coluna de texto
  function seta(ev, el) {
    const o = onde(el), s = getSelection(); if (!o || ev.shiftKey || ev.ctrlKey || ev.metaKey) return false;
    if (ev.altKey) { mover(o.i, ev.key === 'ArrowUp' ? -1 : 1, cursor(el)); return true; }
    if (!s.isCollapsed) return false;
    const r = s.getRangeAt(0).getClientRects()[0] || el.getBoundingClientRect(), q = el.getBoundingClientRect(), alt = r.height || 18, sobe = ev.key === 'ArrowUp';
    if (sobe ? r.top - q.top > alt * 0.8 : q.bottom - r.bottom > alt * 0.8) return false;
    const k = cel(o.f), l = [...alvo.querySelectorAll('[data-c]')].filter((x) => x === el || (o.f === 'lat' ? /\.lat$/.test(x.dataset.c) : /^titulo$|^texto$|\.(texto|titulo)$/.test(x.dataset.c) || (/\.nota$/.test(x.dataset.c) && x.offsetHeight > 8) || (cel(onde(x)?.f || '') && cel(onde(x).f).j === (k ? k.j : 0))));
    const n = l[l.indexOf(el) + (sobe ? -1 : 1)]; if (!n) return false;
    const z = n.getBoundingClientRect(), p = document.caretRangeFromPoint?.(Math.min(Math.max(r.left, z.left + 1), z.right - 1), sobe ? z.bottom - 6 : z.top + 6);
    n.focus({ preventScroll: true });
    if (p && n.contains(p.startContainer)) { s.removeAllRanges(); s.addRange(p); } else porCursor(n, sobe ? 1e6 : 0);
    n.scrollIntoView({ block: 'nearest' }); return true;
  }

  // ------------------------------------------------------------ blocos
  function mover(i, anda, volta) { const bs = blocos(), j = i + anda; if (j < 0 || j >= bs.length) return; [bs[i], bs[j]] = [bs[j], bs[i]]; escolhido = escolhido === i ? j : escolhido; refaz(volta && { ...volta, c: volta.c.replace(/^blocos\.\d+/, `blocos.${j}`) }); }
  function excluir(i) { const bs = blocos(), [b] = bs.splice(i, 1); if (b.tipo === 'imagem') delete (pag().fotos || {})[b.id]; if (!bs.length) bs.push(A.novoBloco()); escolhido = -1; const j = Math.min(i, bs.length - 1); refaz(bs[j].tipo === 'imagem' ? null : inicio(j)); }
  function inserir(i, tipo = 'texto') {
    const bs = blocos(), v = [i - 1, i].find((k) => bs[k]?.tipo === 'texto' && !limpo(bs[k].texto).trim() && !bs[k].lat);
    if (v != null && tipo === 'texto') return irPara(inicio(v));
    if (v != null) { bs.splice(v, 1, A.novoBloco(tipo)); i = v; } else bs.splice(i, 0, A.novoBloco(tipo));
    if (tipo === 'imagem') { escolhido = i; document.activeElement?.blur(); refaz(null); } else refaz(inicio(i));
  }
  const ajustar = (i, d) => { // imagem
    const b = blocos()[i]; if (d === 'larga') b.larga = !b.larga; else if (['baixa', 'media', 'alta'].includes(d)) b.altura = d; else return false;
    refaz(null); return true;
  };

  // ------------------------------------------------------------ barra do bloco
  let escolhido = -1; // bloco de imagem clicado (não recebe o cursor)
  const bt = (d, rot, { on = null, ic = '', dica = '' } = {}) => `<button type="button" data-bl="${d}"${on != null ? ` aria-pressed="${on}"` : ''}${ic ? ' class="is-icone"' : ''}${dica ? ` title="${dica}"${ic ? ` aria-label="${dica}"` : ''}` : ''}>${ic ? icone(ic, 16) : rot}</button>`;
  const alvoDaBarra = () => { const o = ativo(); return o || (escolhido >= 0 && blocos()[escolhido]?.tipo === 'imagem' ? { i: escolhido, f: 'imagem', el: alvo.querySelector(`[data-foto="${CSS.escape(blocos()[escolhido].id)}"]`) } : null); };
  function posicionar() {
    const o = fluxo() ? alvoDaBarra() : null, b = o && blocos()[o.i];
    if (!o?.el || !b) { B.hidden = true; return; }
    const k = cel(o.f);
    const html = (b.tipo === 'tabela' ? bt('linha+', '+ Linha') + bt('linha-', '− Linha') + bt('col+', '+ Coluna') + bt('col-', '− Coluna') + '<span></span>' + bt('dir', 'À direita', { on: !!b.cols[k?.j || 0]?.dir }) + bt('total', 'Total', { on: !!b.total, dica: 'A última linha é o total' })
      + bt('forte', 'Negrito na 1ª', { on: !!b.forte, dica: 'A primeira coluna em negrito' }) + '<span></span>' + bt('titulo', 'Título', { on: b.titulo != null, dica: 'Um nome acima da tabela' }) + bt('nota', 'Nota', { on: b.nota != null, dica: 'Fonte ou ressalva abaixo da tabela' })
      : b.tipo === 'imagem' ? bt('larga', 'Largura da página', { on: !!b.larga }) + '<span></span>' + [['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta']].map(([d, r]) => bt(d, r, { on: (b.altura || 'media') === d })).join('')
        : o.f === 'lat' ? bt('lat-sub', 'Subtítulo', { on: b.modo !== 'nota' }) + bt('lat-nota', 'Nota', { on: b.modo === 'nota' })
          : Object.entries(TEXTUAIS).map(([d, r]) => bt(d, r, { on: d === b.tipo })).join('') + (b.tipo === 'caixa' ? '<span></span>' + bt('feito', 'Feito', { on: !!b.feito, dica: 'Sai com a caixa marcada' }) : '') + '<span></span>' + bt('+imagem', '+ Imagem') + bt('+tabela', '+ Tabela') + '<span></span><button type="button" data-bl="negrito" class="em-n" aria-label="Negrito" title="Negrito (Ctrl+B)">N</button>')
      + '<span></span>' + bt('sobe', '', { ic: 'acima', dica: 'Mover para cima' }) + bt('desce', '', { ic: 'baixo', dica: 'Mover para baixo' })
      + bt('pagina', '+ Página', { dica: 'Põe uma página depois deste bloco (imagem, frase, projeto…). O texto continua na seguinte' }) + bt('excluir', '', { ic: 'excluir', dica: 'Excluir o bloco' });
    if (B._html !== html) { B.innerHTML = html; B._html = html; }
    B.hidden = false; B.classList.remove('is-escrevendo');
    const fil = o.el.closest('[data-b]') || o.el, primeira = b.tipo === 'tabela' ? alvo.querySelector(`[data-b="${CSS.escape(b.id)}"]`) : fil, q = primeira.getBoundingClientRect(), m = mesa.getBoundingClientRect();
    const acima = q.top - B.offsetHeight - 8, abaixo = fil.getBoundingClientRect().bottom + 8;
    Object.assign(B.style, { left: `${Math.max(m.left + 8, Math.min(o.f === 'lat' ? q.left : q.left + (q.width - B.offsetWidth) / 2, m.right - B.offsetWidth - 16))}px`, top: `${acima > m.top + 4 ? acima : abaixo < m.bottom - 50 ? abaixo : m.top + 8}px` });
  }
  B.addEventListener('mousedown', (ev) => ev.preventDefault());
  B.addEventListener('click', (ev) => {
    const d = ev.target.closest('[data-bl]')?.dataset.bl, o = alvoDaBarra(); if (!d || !o) return;
    const bs = blocos(), b = bs[o.i], volta = o.f === 'imagem' ? null : cursor(o.el) || fim(o.i);
    if (d === 'negrito') { if (getSelection().isCollapsed) getSelection().selectAllChildren(o.el); return negrito(); }
    if (d === 'sobe') return mover(o.i, -1, volta);
    if (d === 'desce') return mover(o.i, 1, volta);
    if (d === 'excluir') return excluir(o.i);
    if (d === 'pagina') return dividir(o.i);
    if (d === 'lat-sub' || d === 'lat-nota') { if (d === 'lat-nota') b.modo = 'nota'; else { delete b.modo; b.lat = limpo(b.lat || '').replace(/\s*\n\s*/g, ' '); } return refaz(volta); }
    if (d === '+imagem' || d === '+tabela') return inserir(o.i + 1, d.slice(1));
    if (b.tipo === 'imagem') return ajustar(o.i, d);
    if (b.tipo === 'tabela') {
      if (d === 'titulo' || d === 'nota') { // liga e desliga; o que estava escrito volta com o Ctrl+Z
        if (b[d] != null) { delete b[d]; return refaz(inicio(o.i)); }
        b[d] = ''; return refaz({ c: `blocos.${o.i}.${d}`, de: 0 });
      }
      if (d === 'forte') { b.forte = !b.forte; return refaz(volta); }
      let { l, j } = cel(o.f) || { l: -1, j: 0 };
      if (d === 'linha+') { b.tab.splice(l + 1, 0, b.cols.map(() => '')); l++; }
      if (d === 'linha-') { if (l < 0 || b.tab.length < 2) return; b.tab.splice(l, 1); l = Math.min(l, b.tab.length - 1); }
      if (d === 'col+') { if (b.cols.length > 6) return; b.cols.splice(j + 1, 0, { t: '' }); b.tab.forEach((r) => r.splice(j + 1, 0, '')); j++; }
      if (d === 'col-') { if (b.cols.length < 2) return; b.cols.splice(j, 1); b.tab.forEach((r) => r.splice(j, 1)); j = Math.max(0, j - 1); }
      if (d === 'dir') b.cols[j].dir = !b.cols[j].dir;
      if (d === 'total') b.total = !b.total;
      return refaz({ c: naCel(o.i, l, j), de: 0, ate: 1e6 });
    }
    if (d === 'feito') { b.feito = !b.feito; return refaz(volta); }
    b.tipo = d; refaz(o.f === 'nota' ? fim(o.i) : volta);
  });
  alvo.addEventListener('focusin', () => { escolhido = -1; posicionar(); });
  alvo.addEventListener('focusout', () => setTimeout(() => { if (!ativo() && escolhido < 0) B.hidden = true; }));
  alvo.addEventListener('mouseup', () => { if (!B.hidden) posicionar(); });
  mesa.addEventListener('scroll', () => { F.hidden = true; if (!B.hidden) posicionar(); });
  alvo.addEventListener('pointerdown', (ev) => {
    if (!fluxo()) return;
    const k = ev.target.closest('[data-foto]')?.dataset.foto, i = k ? blocos().findIndex((b) => b.id === k) : -1;
    if (i < 0) { if (escolhido >= 0) { escolhido = -1; B.hidden = true; } return; }
    document.activeElement?.blur(); escolhido = i; setTimeout(posicionar);
  });
  // clique na caixa: marca ou desmarca
  alvo.addEventListener('click', (ev) => { const k = ev.target.closest('[data-feito]'), b = k && fluxo() && blocos()[+k.dataset.feito]; if (b) { b.feito = !b.feito; refaz(null); } });
  // clique na área vazia abaixo do texto: continua a escrever
  alvo.addEventListener('click', (ev) => {
    if (!fluxo() || !ev.target.classList.contains('odc-corpo')) return;
    const u = [...ev.target.querySelectorAll('[data-b]')].at(-1), bs = blocos(); if (!u || ev.clientY < u.getBoundingClientRect().bottom) return;
    if (u.dataset.b === bs.at(-1).id) inserir(bs.length);
  });

  // ------------------------------------------------------------ fio de inserir, entre dois blocos
  let ponto = -1;
  mesa.addEventListener('mousemove', (ev) => {
    B.classList.remove('is-escrevendo');
    if (ev.target.closest('[data-fio]')) return;
    if (!fluxo() || ev.buttons || ev.target.closest('.em-flutua')) { F.hidden = true; return; }
    const corpo = document.elementsFromPoint(ev.clientX, ev.clientY).find((e) => e.classList.contains('odc-corpo')); let melhor = null;
    if (corpo) {
      const bs = blocos(), els = [...corpo.querySelectorAll(':scope > [data-b]')];
      els.forEach((el, n) => {
        const q = el.getBoundingClientRect(), i = bs.findIndex((b) => b.id === el.dataset.b), a = els[n - 1], z = a?.getBoundingClientRect();
        if (i < 0) return;
        if (a && a.dataset.b !== el.dataset.b) { const y = (z.bottom + q.top) / 2, d = Math.abs(ev.clientY - y); if (d <= Math.max(5, (q.top - z.bottom) / 2) && (!melhor || d < melhor.d)) melhor = { i, y, d, q }; }
        if (n === els.length - 1 && i === bs.length - 1) { const y = q.bottom + 12, d = Math.abs(ev.clientY - y); if (d <= 10 && (!melhor || d < melhor.d)) melhor = { i: i + 1, y, d, q }; }
      });
    }
    F.hidden = !melhor; if (!melhor) return;
    ponto = melhor.i; const p = palco.getBoundingClientRect();
    Object.assign(F.style, { left: `${melhor.q.left - p.left}px`, width: `${melhor.q.width}px`, top: `${melhor.y - p.top}px` });
  });
  mesa.addEventListener('mouseleave', () => { F.hidden = true; });
  F.addEventListener('mousedown', (ev) => ev.preventDefault());
  F.addEventListener('click', () => { F.hidden = true; inserir(ponto); });

  return { escreveu, antesDe, seta, irPara, cursor, vestir, posicionar, e: (el) => !!onde(el), fechar() { escolhido = -1; B.hidden = true; F.hidden = true; clearTimeout(t); } };
}
