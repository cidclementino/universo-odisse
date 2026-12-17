// Editor de páginas: apresentações (A4 na horizontal) e cadernos (A4 na vertical, com texto que corre).
//   #/documentos/nova-apresentacao · #/documentos/apr_…    #/documentos/novo-caderno · #/documentos/cad_…
//
// Os modelos e o desenho das páginas são da Marca (v1/documentos/apresentacao.js e caderno.js); aqui se escolhe o modelo de cada
// página e se escreve nela. À esquerda, a fita de páginas (a estrela marca as que abrem uma seção); no meio, a página; à
// direita, os dados que valem em todas e o modelo da página aberta. Índice, número, seção no topo e contatos saem sozinhos.
// Trocar de modelo leva o conteúdo: os nomes dos campos se repetem entre eles.
// Sem número: identificados pelo nome e pela data. As imagens ficam no Universo (R2); a página guarda só
// qual é, o ponto que fica à vista e a aproximação.
// No caderno, uma página de texto ocupa quantas folhas precisar (emissor-fluxo.js) e ele pode ser ligado ao funil (emissor-funil.js).

import { segmentado, acao, icone, toque, gaveta } from '../base/v2/componentes.js';
import { lerCopia, gravarCopia, apagarCopia } from './memoria.js';
import { ligarFluxo } from './emissor-fluxo.js';
import { criarFunil } from './emissor-funil.js';
import { lerCampo, quebraLinha, limpo, cursorEm, porCursor, colado, negrito, historico, teclas, gravador, ESTADOS, comArquivos, baixar, nomeArquivo, verPdf, lerPdf,
  lerProjetos, hoje, curta } from './emissor-comum.js';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const linha = (t) => String(t || '').replace(/\s+/g, ' ').trim(); // o título tem quebras só para a capa
const mesAno = (d) => (d ? `${MESES[+d.slice(5, 7) - 1]}/${d.slice(0, 4)}` : '');
const CAMPOS = ['titulo', 'para', 'tipo', 'data', 'projeto_id', 'roteiro'];
// o que muda entre os dois: a tabela, o endereço, o motor da Marca e as palavras
const QUAIS = {
  apresentacao: { tabela: 'apresentacoes', rota: '#/documentos/nova-apresentacao', motor: 'apr', nome: 'Apresentação', de: 'da apresentação', esta: 'esta apresentação', uma: 'Nova apresentação', emitido: 'Emitida', tipo: 'Apresentação', iniciais: ['capa', 'indice', 'texto', 'contato'] },
  caderno: { tabela: 'cadernos', rota: '#/documentos/novo-caderno', motor: 'cad', nome: 'Caderno', de: 'do caderno', esta: 'este caderno', uma: 'Novo caderno', emitido: 'Emitido', tipo: '', iniciais: ['capa', 'texto', 'contato'] },
};
const lerPaginas = (r) => { try { const p = typeof r.paginas === 'string' ? JSON.parse(r.paginas) : r.paginas; return Array.isArray(p) ? p : []; } catch { return []; } };

export async function abrir(raiz, ctx, { id, base, qual = 'apresentacao' }) {
  const Q = QUAIS[qual];
  if (!id) {
    const A = ctx.marca[Q.motor];
    const reg = { titulo: '', para: '', tipo: Q.tipo, data: hoje(), projeto_id: null, situacao: 'rascunho', paginas: Q.iniciais.map((m) => A.novaPagina(m)) };
    if (base) Object.assign(reg, { titulo: base.titulo, para: base.para, tipo: base.tipo, projeto_id: base.projeto_id, roteiro: base.roteiro || null, ...(base.contato ? { contato: base.contato } : {}), paginas: lerPaginas(base).map((p) => ({ ...p, id: A.idNovo() })) });
    return editar(raiz, ctx, reg, !!base, Q);
  }
  const copia = lerCopia(`${Q.tabela}:${id}`);
  const r = await ctx.api(`/api/v1/${Q.tabela}/${id}`).catch((e) => ({ status: 0, erro: e.message }));
  if (r.status === 200) gravarCopia(`${Q.tabela}:${id}`, r.registro);
  else if (!copia || r.status === 404) throw new Error(r.status === 404 ? `${Q.nome.toLowerCase()}: não encontrei` : r.erro || 'sem conexão');
  return editar(raiz, ctx, r.registro || copia, false, Q);
}

function editar(raiz, ctx, reg, gravarJa, Q) {
  const { esc, api, marca } = ctx, A = marca[Q.motor], cad = Q.motor === 'cad', arquivos = comArquivos(ctx);
  const doReg = (r) => ({ ...Object.fromEntries(CAMPOS.map((k) => [k, r[k] ?? ''])), paginas: lerPaginas(r) });
  let M = doReg(reg);
  if (!M.paginas.length) M.paginas = [A.novaPagina('capa')];
  let n = 0; // página aberta
  const pag = () => M.paginas[n];
  const G = gravador({ api, tabela: Q.tabela, reg,
    ler: () => ({ ...(!G.reg.id && G.reg.contato ? { contato: G.reg.contato } : {}), ...Object.fromEntries(CAMPOS.map((k) => [k, M[k] === '' ? null : M[k]])), paginas: M.paginas }),
    aoEstado: (e, x) => { const el = raiz.querySelector('[data-estado]'); if (!el) return; el.textContent = e === 'salvo' ? `Salvo às ${x}` : ESTADOS[e]; el.classList.toggle('is-erro', e === 'erro' || e === 'conflito'); if (e === 'erro') el.title = x; },
    aoCriar: (r) => { if (location.hash.startsWith(Q.rota)) history.replaceState(null, '', '#/documentos/' + r.id); barra(); funil?.ler(); } });
  const funil = cad ? criarFunil({ esc, api, G, toque, titulo: () => M.titulo, aoLigar: (p) => { if (p && !M.para && !emitido()) { M.para = [p.nome, p.organizacao].filter(Boolean).join('\n'); painel(); desenhar(); fita(); G.mudou(); } } }) : null;
  const emitido = () => G.reg.situacao === 'emitido';

  // imagens: a média na tela, a grande no PDF. Enquanto não chega, a moldura fica vazia e a página se refaz depois.
  const urls = new Map();
  let tRefaz = null;
  const foto = (arq) => {
    if (urls.has(arq)) return urls.get(arq) || '';
    urls.set(arq, '');
    arquivos.url(arq, 'm').then((u) => { urls.set(arq, u || ''); clearTimeout(tRefaz); tRefaz = setTimeout(() => { if (raiz.isConnected) { desenhar(); fita(); } }, 30); }, () => {});
    return '';
  };
  const contexto = (i, f = foto) => ({ rec: marca.rec, titulo: M.titulo, tipo: M.tipo, ano: mesAno(M.data), para: M.para, paginas: M.paginas, n: cad ? A.numeroDe(M.paginas, i) : i + 1, foto: f });

  raiz.innerHTML = `<div class="em${cad ? ' em--cad' : ''}">
    <header class="em-barra"><div><a class="em-volta" href="#/documentos">${icone('anterior', 14)}Documentos</a><span class="em-estado" data-estado role="status"></span></div>
      <div class="em-nome"><span data-tipo>${Q.nome}</span><b data-titulo></b></div><div class="em-acoes" data-acoes></div></header>
    <div class="em-corpo em-corpo--apr"><nav class="ap-fita" aria-label="Páginas" data-fita></nav>
      <div class="ap-mesa" data-mesa><p class="ap-aviso" data-aviso role="status"></p><div class="ap-palco" data-palco><div data-pagina></div><div data-sobre></div>${cad ? `<div class="em-fio" data-fio hidden><button type="button" aria-label="Inserir aqui" title="Inserir aqui">${icone('mais', 14, 2)}</button></div>` : ''}</div>
        <div class="ap-pager" data-pager></div></div>
      <aside class="em-lado" aria-label="Dados e modelo" data-lado></aside></div>
    <div class="em-flutua ap-n" data-n hidden><button type="button" class="em-n" aria-label="Negrito" title="Negrito (Ctrl+B)">N</button></div>
    <div class="em-flutua ap-n" data-tb role="toolbar" aria-label="Tabela" hidden></div><div class="em-flutua ap-n" data-bloco role="toolbar" aria-label="Bloco" hidden></div></div>`;
  const $ = (s) => raiz.querySelector(s);
  const mesa = $('[data-mesa]'), palco = $('[data-palco]'), alvo = $('[data-pagina]'), sobre = $('[data-sobre]'), elFita = $('[data-fita]'), lado = $('[data-lado]'), N = $('[data-n]'), TB = $('[data-tb]');
  let K = 0.7;
  const fluxo = cad ? ligarFluxo({ A, alvo, palco, mesa, pag, blocos: () => lista('blocos'), mudou: (o) => mudou(o), desenhar: (o) => desenhar(o), travado: () => emitido(), dividir, barra: $('[data-bloco]'), fio: $('[data-fio]') }) : null;

  // ------------------------------------------------------------ página
  function desenhar({ onde = null } = {}) {
    const el = A.desenharPagina(pag(), contexto(n), emitido() ? 'final' : 'editar');
    const a = document.activeElement?.closest?.('[data-c]'), volta = onde || (a && alvo.contains(a) ? (fluxo ? fluxo.cursor(a) : { c: a.dataset.c, ...(cursorEm(a) || { de: 0 }) }) : null), rola = mesa.scrollTop;
    alvo.replaceChildren(el); if (cad) { alturaDoPalco(); mesa.scrollTop = rola; fluxo.vestir(); }
    if (!emitido()) {
      el.querySelectorAll('[data-c]').forEach((x) => { x.contentEditable = 'true'; x.spellcheck = true; });
      el.querySelectorAll('img').forEach((x) => { x.draggable = false; });
      if (volta && fluxo) fluxo.irPara(volta); else if (volta) { const x = el.querySelector(`[data-c="${CSS.escape(volta.c)}"]`); if (x) porCursor(x, volta.de, volta.ate ?? volta.de); }
    }
    molduras(); conferir(); if (!cad) medirDesenho();
  }
  // o Desenho precisa da proporção da imagem, para a moldura e as bolinhas ficarem exatas
  async function medirDesenho() {
    const p = pag(), f = p.fotos?.foto1; if (p.modelo !== 'desenho' || !f?.arq || f.r) return;
    const u = await arquivos.url(f.arq, 'm').catch(() => null); if (!u) return;
    const i = new Image(); i.src = u; await i.decode().catch(() => {});
    if (!i.naturalWidth || f.r) return;
    f.r = Math.round((i.naturalWidth / i.naturalHeight) * 1e4) / 1e4; if (p === pag()) desenhar(); G.mudou(); fita(M.paginas.indexOf(p));
  }
  function escala() {
    K = Math.max(0.3, Math.min(1, (mesa.clientWidth - 40) / A.L, cad ? 1 : (mesa.clientHeight - 130) / A.A));
    alvo.style.transform = `scale(${K})`;
    if (cad) alturaDoPalco(); else Object.assign(palco.style, { width: `${A.L * K}px`, height: `${A.A * K}px` });
    molduras(); fluxo?.posicionar();
  }
  function alturaDoPalco() { const n = alvo.firstElementChild?.children.length || 1; Object.assign(palco.style, { width: `${A.L * K}px`, height: `${(n * (A.A + A.VAO) - A.VAO) * K}px` }); }
  function conferir() { $('[data-aviso]').textContent = A.conferirPagina(alvo.firstElementChild).length ? 'Um texto passou do espaço do modelo. Encurte, ou escolha outro modelo.' : ''; }
  // os botões de cada imagem, por cima da página e no tamanho da tela
  function molduras() {
    if (emitido()) { sobre.innerHTML = ''; return; }
    const b = palco.getBoundingClientRect();
    sobre.innerHTML = [...alvo.querySelectorAll('[data-foto]')].map((f) => {
      const q = f.getBoundingClientRect(), k = f.dataset.foto, x = pag().fotos?.[k], fixa = f.hasAttribute('data-fixa');
      const pos = `left:${q.left - b.left}px;top:${q.top - b.top}px;width:${q.width}px;height:${q.height}px`;
      const nome = f.hasAttribute('data-planta') ? '+ Planta ou desenho' : q.height < 60 ? '+ Logo' : '+ Imagem';
      return `<div class="ap-foto${fixa ? ' is-fixa' : ''}" data-moldura="${k}" style="${pos}">${!x?.arq ? `<button type="button" class="em-botao${q.height < 60 ? ' is-pequeno' : ''}" data-im="trocar">${nome}</button>`
        : `<div><button type="button" data-im="trocar">Trocar</button>${x.inteira || fixa ? '' : `<button type="button" data-im="menos" aria-label="Afastar" title="Afastar">−</button><button type="button" data-im="mais" aria-label="Aproximar" title="Aproximar">+</button>`}
          ${fixa ? '' : `<button type="button" data-im="inteira" aria-pressed="${!!x.inteira}" title="Mostra a imagem toda, sem cortar">Inteira</button>`}<button type="button" data-im="tirar" aria-label="Tirar a imagem" title="Tirar a imagem">${icone('excluir', 15)}</button></div>`}</div>`;
    }).join('');
  }

  // ------------------------------------------------------------ mudanças
  const mudou = ({ tudo = false, anota = false } = {}) => { barra(); G.mudou(); tudo || anota ? H.anota() : H.logo(); clearTimeout(mudou.t); mudou.t = setTimeout(() => fita(tudo ? null : n), tudo ? 0 : 300); };
  const retrato = () => JSON.stringify({ M: { ...M, projeto_id: undefined }, n });
  const H = historico(retrato, (x) => { const v = JSON.parse(x); M = { ...v.M, projeto_id: M.projeto_id }; n = Math.min(v.n, M.paginas.length - 1); fluxo?.fechar(); tudo(); G.mudou(); });
  function tudo(onde) { barra(); desenhar({ onde }); fita(); painel(); pager(); }
  function abrirPagina(i) { if (i < 0 || i >= M.paginas.length) return; document.activeElement?.blur(); H.anota(); n = i; N.hidden = true; fluxo?.fechar(); desenhar(); if (cad) mesa.scrollTop = 0; fita(-1); painel(); pager(); }

  // a lista que a página ainda não tem nasce com os itens do modelo
  const lista = (k) => { pag().listas ||= {}; return (pag().listas[k] ||= JSON.parse(JSON.stringify(A.itensDaLista(pag(), k)))); };
  // as listas com quantidade escolhida no painel acompanham o + e o × da página
  function porCampo(c, texto) {
    const [k, i, f] = c.split('.');
    if (f) lista(k)[i][f] = texto; else (pag().campos ||= {})[c] = texto;
  }
  alvo.addEventListener('input', (ev) => {
    const el = ev.target.closest?.('[data-c]'); if (!el) return;
    const t = lerCampo(el); if (!t) el.textContent = '';
    if (!fluxo?.escreveu(el, t)) porCampo(el.dataset.c, t);
    alvo.querySelectorAll(`[data-eco="${CSS.escape(el.dataset.c)}"]`).forEach((e) => { e.textContent = limpo(t); });
    if (el.dataset.c === 'titulo' && pag().abre && !pag().abre.nome) { const p = lado.querySelector('[name="secao"]'); if (p) p.placeholder = limpo(t).replace(/\s+/g, ' ') || 'O título da página'; }
    conferir(); mudou();
  });
  alvo.addEventListener('beforeinput', (ev) => {
    const el = ev.target.closest?.('[data-c]'); if (!el) return;
    const t = ev.inputType, uma = el.hasAttribute('data-uma');
    if (fluxo?.antesDe(ev, el)) { ev.preventDefault(); return; }
    if (t === 'insertParagraph' || t === 'insertLineBreak') { ev.preventDefault(); if (uma) proximo(el, 1); else quebraLinha(el); return; }
    if (t === 'insertFromPaste' || t === 'insertFromDrop') { ev.preventDefault(); const x = colado(ev); if (/^(tab|cols)\./.test(el.dataset.c) && /[\t\n]/.test(x)) return colarTabela(el.dataset.c, x); if (x) document.execCommand('insertText', false, uma ? x.replace(/\s+/g, ' ') : x); return; }
    if (/^format(?!Bold)/.test(t)) ev.preventDefault();
    if (t === 'historyUndo' || t === 'historyRedo') { ev.preventDefault(); t === 'historyUndo' ? H.desfaz() : H.refaz(); }
  });
  const proximo = (el, anda) => { const l = [...alvo.querySelectorAll('[data-c]')], x = l[l.indexOf(el) + anda]; if (x) porCursor(x, 0, 1e6); else el.blur(); };
  alvo.addEventListener('keydown', (ev) => {
    const el = ev.target.closest?.('[data-c]'); if (!el) return;
    if (ev.key === 'Tab' && !ev.shiftKey && el.dataset.c.startsWith('tab.') && el === [...alvo.querySelectorAll('[data-c^="tab."]')].at(-1) && lista('tab').length < A.LISTAS.tab.max) { ev.preventDefault(); lista('tab').push({}); mudou({ tudo: true }); return desenhar({ onde: { c: `tab.${lista('tab').length - 1}.c0`, de: 0 } }); }
    if (ev.key === 'Tab') { ev.preventDefault(); proximo(el, ev.shiftKey ? -1 : 1); }
    if (ev.key === 'Escape') el.blur();
    if ((ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && fluxo?.seta(ev, el)) ev.preventDefault();
  });
  alvo.addEventListener('click', (ev) => {
    const mais = ev.target.closest('[data-mais]')?.dataset.mais, menos = ev.target.closest('[data-menos]')?.dataset.menos;
    if (mais) { const l = lista(mais), com = ev.target.closest('[data-mais]').dataset.com, u = l.at(-1);
      l.push(com ? { [com]: '' } : mais === 'crono' ? { de: u?.ate ? diaDepois(u.ate) : u?.de || hoje(), ate: u?.ate ? diaDepois(u.ate, 30) : '' } : {}); if (mais === 'crono' || (cad && A.QUANTIDADE[mais])) painel(); mudou({ tudo: true }); desenhar();
      const x = [...alvo.querySelectorAll(`[data-c^="${mais}.${l.length - 1}."]`)][0]; if (x) porCursor(x, 0); }
    if (menos) { const [k, i] = menos.split('.'), l = lista(k), [fora] = l.splice(+i, 1);
      if (fora.g !== undefined && l[+i] && l[+i].g === undefined) l[+i].g = fora.g; // a linha que abria o grupo saiu: a próxima abre
      if (k === 'crono' || k === 'equipe' || (cad && A.QUANTIDADE[k])) painel();
      if (A.LISTAS[k].foto) for (let j = +i; j <= l.length; j++) { const f = pag().fotos || {}; if (f[`${k}${j + 1}`]) f[`${k}${j}`] = f[`${k}${j + 1}`]; else delete f[`${k}${j}`]; }
      document.activeElement?.blur(); mudou({ tudo: true }); desenhar(); }
  });
  // negrito: aparece sobre o trecho escolhido
  const aoSelecionar = () => {
    if (!raiz.isConnected) { document.removeEventListener('selectionchange', aoSelecionar); return; }
    const s = getSelection(), el = s.rangeCount && !s.isCollapsed ? s.anchorNode.parentElement?.closest('[data-c]') : null;
    if (!el || !alvo.contains(el) || /oda-(titulo|capa|sub|citacao)/.test(el.className) || fluxo?.e(el) || /^(tab|cols|crono|ambientes)\./.test(el.dataset.c)) { N.hidden = true; return; }
    const q = s.getRangeAt(0).getBoundingClientRect();
    N.hidden = false; Object.assign(N.style, { left: `${q.left + q.width / 2 - 18}px`, top: `${Math.max(8, q.top - 44)}px` });
  };
  document.addEventListener('selectionchange', aoSelecionar);
  N.addEventListener('mousedown', (ev) => { ev.preventDefault(); negrito(); });

  // ------------------------------------------------------------ desenho: as bolinhas dos ambientes
  // clicar na planta põe a próxima: a primeira linha da legenda que ainda não tem lugar, ou uma nova
  const naPlanta = (ev) => { const q = alvo.querySelector('[data-planta]').getBoundingClientRect(), d = (v) => Math.round(Math.min(100, Math.max(0, v)) * 100) / 100; return { x: d(((ev.clientX - q.left) / q.width) * 100), y: d(((ev.clientY - q.top) / q.height) * 100) }; };
  alvo.addEventListener('click', (ev) => {
    if (emitido() || !ev.target.closest('[data-planta]') || !pag().fotos?.foto1?.arq) return;
    const l = lista('ambientes'); let i = l.findIndex((a) => a.x == null);
    if (i < 0) { if (l.length >= A.LISTAS.ambientes.max) return toque(`A legenda vai até ${A.LISTAS.ambientes.max} ambientes.`); i = l.push({}) - 1; }
    Object.assign(l[i], naPlanta(ev)); mudou({ tudo: true }); desenhar({ onde: { c: `ambientes.${i}.nome`, de: 0, ate: 1e6 } });
  });
  alvo.addEventListener('pointerdown', (ev) => {
    const p = ev.target.closest('[data-pino]'); if (!p || emitido() || ev.button) return;
    ev.preventDefault(); const a = lista('ambientes')[+p.dataset.pino]; let andou = false; p.setPointerCapture(ev.pointerId);
    const anda = (m) => { andou = true; Object.assign(a, naPlanta(m)); p.style.left = a.x + '%'; p.style.top = a.y + '%'; };
    const fim = () => { p.removeEventListener('pointermove', anda); if (andou) mudou({ tudo: true }); else { const c = alvo.querySelector(`[data-c="ambientes.${p.dataset.pino}.nome"]`); if (c) porCursor(c, 0, 1e6); } };
    p.addEventListener('pointermove', anda); p.addEventListener('pointerup', fim, { once: true });
  });
  // duplo clique na bolinha: sai da planta, e o ambiente fica na legenda
  alvo.addEventListener('dblclick', (ev) => { const p = ev.target.closest('[data-pino]'); if (!p || emitido()) return; const a = lista('ambientes')[+p.dataset.pino]; delete a.x; delete a.y; mudou({ tudo: true }); desenhar(); });

  // ------------------------------------------------------------ tabela
  const naTabela = () => /^(tab|cols)\.(\d+)\.(?:c(\d+)|t)$/.exec(document.activeElement?.dataset?.c || '');
  function barraTabela() {
    const m = emitido() ? null : naTabela();
    if (!m || pag().modelo !== 'tabela' || !alvo.contains(document.activeElement)) { TB.hidden = true; return; }
    const j = +(m[1] === 'cols' ? m[2] : m[3]), cols = A.itensDaLista(pag(), 'cols'), b = (d, r, on) => `<button type="button" data-t="${d}"${on == null ? '' : ` aria-pressed="${on}"`}>${r}</button>`;
    TB.innerHTML = `${b('linha', '+ Linha')}${b('col+', '+ Coluna')}${b('col-', '− Coluna')}<span></span>${b('dir', 'À direita', !!cols[j]?.dir)}${b('total', 'Última é o total', !!pag().total)}${b('forte', 'Negrito na 1ª', !!(pag().forte ?? pag().variante === 'b'))}`;
    TB.hidden = false;
    const q = alvo.querySelector('.oda-tabela').getBoundingClientRect(); Object.assign(TB.style, { left: `${q.left}px`, top: `${q.top - TB.offsetHeight - 8}px` });
  }
  alvo.addEventListener('focusin', barraTabela);
  alvo.addEventListener('focusout', () => setTimeout(barraTabela));
  mesa.addEventListener('scroll', barraTabela);
  TB.addEventListener('mousedown', (ev) => ev.preventDefault());
  TB.addEventListener('click', (ev) => {
    const d = ev.target.closest('[data-t]')?.dataset.t, m = naTabela(); if (!d || !m) return;
    const cols = lista('cols'), tab = lista('tab'), i = m[1] === 'cols' ? -1 : +m[2]; let j = +(m[1] === 'cols' ? m[2] : m[3]), l = i;
    // as células se chamam c0, c1…: pôr ou tirar uma coluna anda com as seguintes
    const refaz = (f) => tab.forEach((r, n) => { const v = f(cols.map((_, k) => r[`c${k}`] ?? '')); tab[n] = Object.fromEntries(v.map((x, k) => [`c${k}`, x])); });
    if (d === 'linha') { if (tab.length >= A.LISTAS.tab.max) return toque(`A tabela vai até ${A.LISTAS.tab.max} linhas.`); tab.splice(i + 1, 0, {}); l = i + 1; }
    if (d === 'col+') { if (cols.length >= A.LISTAS.cols.max) return toque(`A tabela vai até ${A.LISTAS.cols.max} colunas.`); refaz((v) => [...v.slice(0, j + 1), '', ...v.slice(j + 1)]); cols.splice(j + 1, 0, {}); j++; }
    if (d === 'col-') { if (cols.length <= A.LISTAS.cols.min) return; refaz((v) => v.filter((_, k) => k !== j)); cols.splice(j, 1); j = Math.max(0, j - 1); }
    if (d === 'dir') cols[j].dir = !cols[j].dir;
    if (d === 'total') pag().total = !pag().total;
    if (d === 'forte') pag().forte = !(pag().forte ?? pag().variante === 'b');
    mudou({ tudo: true }); desenhar({ onde: { c: l < 0 ? `cols.${j}.t` : `tab.${l}.c${j}`, de: 0, ate: 1e6 } }); barraTabela();
  });
  function colarTabela(c, texto) { // pedaço de planilha: preenche a partir da célula
    const [k, i, f] = c.split('.'), cols = lista('cols'), tab = lista('tab'), j0 = k === 'cols' ? +i : +f.slice(1); let l = k === 'cols' ? -1 : +i, sobrou = false;
    for (const ls of texto.split('\n').map((x) => x.split('\t').map((y) => y.trim()))) {
      ls.forEach((v, n) => {
        const j = j0 + n; while (cols.length <= j && cols.length < A.LISTAS.cols.max) cols.push({});
        if (j >= cols.length) { sobrou = true; return; }
        if (l < 0) cols[j].t = v; else if (l < A.LISTAS.tab.max) { while (tab.length <= l) tab.push({}); tab[l][`c${j}`] = v; } else sobrou = true;
      });
      l++;
    }
    if (sobrou) toque(`Nem tudo coube: até ${A.LISTAS.tab.max} linhas e ${A.LISTAS.cols.max} colunas.`);
    mudou({ tudo: true }); desenhar({ onde: { c, de: 0 } });
  }

  // ------------------------------------------------------------ imagens
  const moldura = (ev) => ev.target.closest('[data-moldura]')?.dataset.moldura || ev.target.closest('[data-foto]')?.dataset.foto;
  async function porImagem(k, arquivo, p = pag()) {
    if (!arquivo.type.startsWith('image/')) return toque('Escolha um arquivo de imagem.');
    toque('Enviando a imagem…');
    try { await G.garantir(); usar(k, await arquivos.imagem(arquivo, G.reg.id), p.id); toque('Imagem no lugar'); }
    catch (e) { toque('Não foi possível enviar: ' + e.message); }
  }
  // pelo id: enquanto a imagem sobe, quem edita pode ter ido para outra página
  function usar(k, arq, id) { const p = M.paginas.find((x) => x.id === id); if (!p) return; (p.fotos ||= {})[k] = { arq, x: 50, y: 50, z: 1 }; mudou({ tudo: true }); if (p === pag()) desenhar(); }
  async function escolher(k) {
    const p0 = pag();
    gaveta.abrir({ titulo: 'Imagem', larga: true, corpo: `<label class="ap-enviar">Enviar do computador<input type="file" accept="image/*" aria-label="Enviar do computador"></label>
      <label class="em-busca" style="width:100%">${icone('busca', 14, 1.8)}<input type="search" placeholder="Buscar no Acervo" aria-label="Buscar no Acervo"></label>
      <div class="ap-imgs" data-imgs><p class="u-apoio">Carregando o Acervo…</p></div>` });
    const g = document.querySelector('.ui-gaveta'), caixa = g.querySelector('[data-imgs]');
    g.querySelector('input[type=file]').addEventListener('change', (ev) => { const f = ev.target.files[0]; if (f) { gaveta.fechar(true); porImagem(k, f, p0); } });
    let vez = 0;
    const buscar = async (q = '') => {
      const minha = ++vez, p = new URLSearchParams({ limite: '60' });
      if (q) p.set('q', q); else if (M.projeto_id) p.set('alvo', M.projeto_id);
      let r = await api('/api/v1/acervo?' + p).catch(() => ({}));
      if (!q && M.projeto_id && r.status === 200 && !r.itens.length) r = await api('/api/v1/acervo?limite=60').catch(() => ({}));
      if (minha !== vez || !caixa.isConnected) return;
      if (r.status !== 200) { caixa.innerHTML = '<p class="u-apoio">Não foi possível ler o Acervo.</p>'; return; }
      const its = r.itens.filter((x) => x.categoria !== 'video');
      caixa.innerHTML = its.length ? its.map((x) => `<button type="button" data-arq="${esc(x.id)}" aria-label="${esc(x.legenda || x.nome_original)}" title="${esc(x.legenda || x.nome_original)}"></button>`).join('') : `<p class="u-apoio">${q ? 'Nada com essa busca.' : 'Nenhuma imagem no Acervo.'}</p>`;
      caixa.querySelectorAll('[data-arq]').forEach((b) => arquivos.url(b.dataset.arq, 's').then((u) => { if (u) b.style.backgroundImage = `url("${u}")`; }, () => {}));
    };
    let t; g.querySelector('input[type=search]').addEventListener('input', (ev) => { clearTimeout(t); t = setTimeout(() => buscar(ev.target.value.trim()), 250); });
    caixa.addEventListener('click', (ev) => { const b = ev.target.closest('[data-arq]'); if (b) { gaveta.fechar(true); usar(k, b.dataset.arq, p0.id); } });
    buscar();
  }
  sobre.addEventListener('click', (ev) => {
    const q = ev.target.closest('[data-im]')?.dataset.im, k = moldura(ev); if (!q) return;
    if (q === 'trocar') return escolher(k);
    const f = pag().fotos[k];
    if (q === 'tirar') delete pag().fotos[k];
    if (q === 'inteira') { f.inteira = !f.inteira; f.z = 1; }
    if (q === 'mais' || q === 'menos') f.z = Math.round(Math.min(4, Math.max(1, (f.z || 1) * (q === 'mais' ? 1.15 : 1 / 1.15))) * 100) / 100;
    mudou({ tudo: true }); desenhar();
    sobre.querySelector(`[data-moldura="${k}"]`)?.classList.add('is-on');
  });
  // arrastar a imagem dentro da moldura
  alvo.addEventListener('pointerdown', (ev) => {
    const f = ev.target.closest('[data-foto]'), k = f?.dataset.foto, d = pag().fotos?.[k], img = f?.querySelector('img');
    if (emitido() || !img || d.inteira || ev.button || f.hasAttribute('data-fixa')) return;
    ev.preventDefault(); document.activeElement?.blur();
    const q = f.getBoundingClientRect(), z = d.z || 1, e = Math.max(q.width / img.naturalWidth, q.height / img.naturalHeight) * z;
    // quanto a imagem sobra em cada eixo, na tela
    const sx = img.naturalWidth * e - q.width, sy = img.naturalHeight * e - q.height, x0 = ev.clientX, y0 = ev.clientY, dx = d.x ?? 50, dy = d.y ?? 50;
    f.classList.add('is-arrasta'); f.setPointerCapture(ev.pointerId);
    const anda = (m) => {
      const p = (v, delta, sobra) => (sobra < 1 ? v : Math.round(Math.min(100, Math.max(0, v - (delta / sobra) * 100)) * 10) / 10);
      d.x = p(dx, m.clientX - x0, sx); d.y = p(dy, m.clientY - y0, sy);
      img.style.setProperty('--x', d.x + '%'); img.style.setProperty('--y', d.y + '%');
    };
    const fim = () => { f.removeEventListener('pointermove', anda); f.classList.remove('is-arrasta'); if (d.x !== dx || d.y !== dy) mudou({ tudo: true }); };
    f.addEventListener('pointermove', anda); f.addEventListener('pointerup', fim, { once: true }); f.addEventListener('pointercancel', fim, { once: true });
  });
  palco.addEventListener('pointermove', (ev) => { const k = moldura(ev); sobre.querySelectorAll('.ap-foto').forEach((m) => m.classList.toggle('is-on', m.dataset.moldura === k)); });
  palco.addEventListener('pointerleave', () => sobre.querySelectorAll('.is-on').forEach((m) => m.classList.remove('is-on')));
  // soltar um arquivo em cima da moldura
  const naMoldura = (ev) => [...alvo.querySelectorAll('[data-foto]')].reverse().find((f) => { const q = f.getBoundingClientRect(); return ev.clientX > q.left && ev.clientX < q.right && ev.clientY > q.top && ev.clientY < q.bottom; })?.dataset.foto;
  const comArquivo = (ev) => ev.dataTransfer?.types?.includes('Files');
  mesa.addEventListener('dragover', (ev) => { if (!comArquivo(ev)) return; ev.preventDefault(); const k = emitido() ? null : naMoldura(ev); sobre.querySelectorAll('.ap-foto').forEach((m) => m.classList.toggle('is-solta', m.dataset.moldura === k)); });
  mesa.addEventListener('dragleave', () => sobre.querySelectorAll('.is-solta').forEach((m) => m.classList.remove('is-solta')));
  mesa.addEventListener('drop', (ev) => { if (!comArquivo(ev)) return; ev.preventDefault(); sobre.querySelectorAll('.is-solta').forEach((m) => m.classList.remove('is-solta')); const k = emitido() ? null : naMoldura(ev); if (k && ev.dataTransfer.files[0]) porImagem(k, ev.dataTransfer.files[0]); });

  // ------------------------------------------------------------ fita de páginas
  // so: refaz uma miniatura (a que se edita) e as que dependem dela; -1 = só marca a aberta; null = todas
  function fita(so = null) {
    if (cad && so !== -1 && A.medir(M.paginas, contexto(0))) { so = null; if (A.modelo(pag().modelo).id === 'indice') desenhar(); pager(); }
    const ps = M.paginas, ids = [...elFita.querySelectorAll('[data-pg]')].map((x) => x.dataset.pg).join();
    if (so === null || ids !== ps.map((p) => p.id).join()) {
      const rola = elFita.scrollTop;
      elFita.innerHTML = ps.map((p) => `<button type="button" class="ap-pag" data-pg="${esc(p.id)}" draggable="${!emitido()}"><span></span><span class="em-mini" aria-hidden="true"><span></span></span></button>`).join('')
        + (emitido() ? '' : '<button type="button" class="ap-mais" data-nova>+ Página</button>');
      elFita.scrollTop = rola; so = null;
    }
    [...elFita.querySelectorAll('[data-pg]')].forEach((b, i) => {
      const p = ps[i], abre = !!p.abre;
      b.setAttribute('aria-current', i === n); b.setAttribute('aria-label', `Página ${i + 1}, ${A.modelo(p.modelo).nome}${abre ? `, abre a seção ${A.nomeDaSecao(p)}` : ''}`);
      const num1 = cad ? A.numeroDe(ps, i) : i + 1, folhas = cad ? A.quantasFolhas(p) : 1;
      b.firstElementChild.innerHTML = `${num1}${folhas > 1 ? `<small title="${folhas} folhas">a ${num1 + folhas - 1}</small>` : ''}${abre ? `<span title="Abre a seção ${esc(A.nomeDaSecao(p))}">${icone('estrela', 13)}</span>` : ''}`;
      if (so === null || so === i || (so >= 0 && p.modelo === 'indice' && ps[so].abre)) {
        const el = A.desenharPagina(p, contexto(i), emitido() ? 'final' : 'editar'); if (cad) el.replaceChildren(el.firstElementChild); el.querySelectorAll('button').forEach((x) => x.remove()); el.inert = true;
        b.lastElementChild.firstElementChild.replaceChildren(el);
      }
    });
    if (so === -1) elFita.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }
  elFita.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-nova]')) return inserir(A.novaPagina('texto'));
    const b = ev.target.closest('[data-pg]'); if (b) abrirPagina(M.paginas.findIndex((p) => p.id === b.dataset.pg));
  });
  elFita.addEventListener('keydown', (ev) => {
    const b = ev.target.closest('[data-pg]'); if (!b || !/^Arrow(Up|Down)$|^Delete$/.test(ev.key)) return;
    ev.preventDefault();
    const d = ev.key === 'ArrowUp' ? -1 : 1;
    if (ev.key === 'Delete') { if (!emitido()) excluir(); } else if (ev.altKey && !emitido()) mover(n, n + d); else abrirPagina(n + d);
    elFita.querySelector('[aria-current="true"]')?.focus();
  });
  function inserir(p, i = n + 1) { M.paginas.splice(i, 0, p); n = i; mudou({ tudo: true }); tudo(); fita(-1); }
  function excluir() { if (M.paginas.length < 2) return toque(`${cad ? 'O caderno' : 'A apresentação'} precisa de uma página.`); M.paginas.splice(n, 1); n = Math.min(n, M.paginas.length - 1); mudou({ tudo: true }); tudo(); }
  // põe uma página no meio do texto: o que vem depois do bloco continua numa página de texto, sem título
  function dividir(i) {
    const p = pag(), l = lista('blocos'), resto = l.splice(i + 1), novas = [A.novaPagina('imagem')];
    if (resto.length) { const c = A.novaPagina('texto', { variante: 'c', fundo: p.fundo }); c.listas.blocos = resto; for (const b of resto) if (p.fotos?.[b.id]) { c.fotos[b.id] = p.fotos[b.id]; delete p.fotos[b.id]; } novas.push(c); }
    M.paginas.splice(n + 1, 0, ...novas); n += 1; fluxo.fechar(); document.activeElement?.blur(); mudou({ tudo: true }); tudo(); mesa.scrollTop = 0; fita(-1); lado.querySelector('[data-modelos]')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    toque('Escolha o modelo da página à direita. O texto continua na seguinte.');
  }
  function mover(de, para) { if (para < 0 || para >= M.paginas.length || de === para) return; const aberta = pag().id, [p] = M.paginas.splice(de, 1); M.paginas.splice(para, 0, p); n = M.paginas.findIndex((x) => x.id === aberta); mudou({ tudo: true }); tudo(); }
  const copiaDe = (p) => ({ ...JSON.parse(JSON.stringify(p)), id: A.idNovo() });
  let leva = null;
  const sobreQual = (ev) => { const b = ev.target.closest('[data-pg]'); if (!b) return null; const q = b.getBoundingClientRect(); return { b, depois: ev.clientY > q.top + q.height / 2 }; };
  const semFio = () => elFita.querySelectorAll('.is-antes, .is-depois, .is-arrasta').forEach((x) => x.classList.remove('is-antes', 'is-depois', 'is-arrasta'));
  elFita.addEventListener('dragstart', (ev) => { const b = ev.target.closest('[data-pg]'); if (!b) return; leva = b.dataset.pg; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', ''); b.classList.add('is-arrasta'); });
  elFita.addEventListener('dragover', (ev) => { if (!leva) return; ev.preventDefault(); const s = sobreQual(ev); elFita.querySelectorAll('.is-antes, .is-depois').forEach((x) => x.classList.remove('is-antes', 'is-depois')); if (s) s.b.classList.add(s.depois ? 'is-depois' : 'is-antes'); });
  elFita.addEventListener('drop', (ev) => { if (!leva) return; ev.preventDefault(); const s = sobreQual(ev), de = M.paginas.findIndex((p) => p.id === leva); leva = null; semFio(); if (!s) return; let i = M.paginas.findIndex((p) => p.id === s.b.dataset.pg) + (s.depois ? 1 : 0); if (i > de) i--; mover(de, i); });
  elFita.addEventListener('dragend', () => { leva = null; semFio(); });

  function pager() {
    $('[data-pager]').innerHTML = `<button type="button" class="em-ic" data-pp="antes" aria-label="Página anterior"${n ? '' : ' disabled'}>${icone('anterior')}</button><b>${cad ? ((a, q, z) => `${a}${q > 1 ? ` a ${a + q - 1}` : ''} de ${z - 1}`)(A.numeroDe(M.paginas, n), A.quantasFolhas(pag()), A.numeroDe(M.paginas, M.paginas.length)) : `${n + 1} de ${M.paginas.length}`}</b>
      <button type="button" class="em-ic" data-pp="depois" aria-label="Próxima página"${n < M.paginas.length - 1 ? '' : ' disabled'}>${icone('seta')}</button>
      ${emitido() ? '' : `<i></i><button type="button" class="em-ic" data-pp="duplicar" aria-label="Duplicar a página" title="Duplicar a página">${icone('duplicar')}</button><button type="button" class="em-ic" data-pp="excluir" aria-label="Excluir a página" title="Excluir a página">${icone('excluir')}</button>`}`;
  }
  $('[data-pager]').addEventListener('click', (ev) => {
    const q = ev.target.closest('[data-pp]')?.dataset.pp;
    if (q === 'antes') abrirPagina(n - 1); if (q === 'depois') abrirPagina(n + 1);
    if (q === 'duplicar') inserir(copiaDe(pag())); if (q === 'excluir') excluir();
  });

  // ------------------------------------------------------------ painel da direita
  let projetos = [];
  const campo = (k, rot, attrs = '') => `<label class="em-campo">${rot}<input name="${k}" autocomplete="off" ${attrs}${emitido() ? ' disabled' : ''}></label>`;
  function painel() {
    const p = pag(), m = A.modelo(p.modelo), rola = lado.scrollTop, ss = A.secoes(M.paginas), s = p.abre && ss.find((x) => (x.indice ?? x.pagina - 1) === n);
    const dois = (x) => String(x).padStart(2, '0');
    lado.innerHTML = `<section class="em-sec"><div class="em-sec__cab"><h2>Dados ${Q.de}</h2><small>Valem em todas as páginas</small></div><div class="ui-bandeja"><div class="ui-cartao">
        <label class="em-campo">Projeto<select name="projeto_id"><option value="">Nenhum</option></select></label><label class="em-campo">Título<textarea name="titulo" rows="3" maxlength="300" title="Enter quebra a linha na capa"${emitido() ? ' disabled' : ''}></textarea></label>${M.roteiro ? campo('roteiro', 'Nome do roteiro', 'maxlength="60"') : ''}${cad ? `<label class="em-campo">Para<textarea class="is-curta" name="para" rows="2" maxlength="300" placeholder="Opcional"${emitido() ? ' disabled' : ''}></textarea></label>` : campo('para', 'Para', 'placeholder="Opcional" maxlength="300"')}
        <div class="em-dois">${campo('tipo', 'Tipo na capa', 'maxlength="80" placeholder="Opcional"')}${campo('data', 'Data', 'type="date" required')}</div>${M.roteiro || emitido() ? '' : '<button type="button" class="em-fraco" data-vira>Salvar como roteiro</button>'}</div></div></section>
      ${funil && !M.roteiro ? '<section class="em-sec"><div class="em-sec__cab"><h2>Contato</h2><small>No funil</small></div><div class="ui-bandeja"><div class="ui-cartao" data-funil></div></div></section>' : ''}
      ${emitido() ? '' : `<hr class="em-regra"><section class="em-sec" data-modelos><div class="em-sec__cab"><h2>Modelo da página</h2></div>
        <div class="ap-linha"><span>Fundo</span>${segmentado([{ id: 'principal', rotulo: 'Branco' }, { id: 'secundario', rotulo: 'Azul' }], p.fundo || 'principal', 'fundo', 'Fundo da página')}</div>
        ${m.variantes ? `<div class="ap-linha"><span>Variante</span>${segmentado(m.variantes.map((v) => ({ id: v.id, rotulo: v.nome })), p.variante || 'a', 'variante', 'Variante do modelo')}</div>` : ''}
        ${['capa', 'indice', 'abertura'].includes(m.id) ? '' : `<div class="ap-abre"><div class="ap-linha"><b>Abre seção</b>${segmentado([{ id: 'sim', rotulo: 'Sim' }, { id: 'nao', rotulo: 'Não' }], p.abre ? 'sim' : 'nao', 'abre', 'Abre seção')}</div>
          ${p.abre ? `<label class="em-campo">Nome da seção<input name="secao" autocomplete="off" maxlength="120" placeholder="${esc(limpo(p.campos?.titulo || '').replace(/\s+/g, ' ') || 'O título da página')}"></label>
            <p>Entra no índice como seção ${dois(s.numero)}, página ${dois(s.pagina)}. Número, nome e página se atualizam sozinhos, e as páginas seguintes levam o nome no topo.</p>` : '<p>A página que abre uma seção entra no índice e dá nome ao topo das seguintes.</p>'}</div>`}
        ${doModelo(p)}
        ${A.GRUPOS.map((g) => `<h3 class="ap-grupo">${g}</h3><div class="ap-modelos">${A.doGrupo(g).map((x) => `<button type="button" data-modelo="${x.id}" aria-pressed="${x.id === m.id}"><span class="em-mini" aria-hidden="true"><span></span></span>${esc(x.nome)}</button>`).join('')}</div>`).join('')}</section>`}`;
    for (const k of CAMPOS) { const i = lado.querySelector(`[name="${k}"]`); if (i && k !== 'projeto_id') i.value = M[k] || ''; }
    if (p.abre) { const i = lado.querySelector('[name="secao"]'); if (i) i.value = p.abre.nome || ''; }
    porProjetos(); const fu = lado.querySelector('[data-funil]'); if (fu) funil.por(fu);
    lado.querySelectorAll('[data-modelo] .em-mini > span').forEach((el) => { const no = exemplo(el.closest('[data-modelo]').dataset.modelo); el.replaceChildren(no); el.style.transform = `scale(${(el.parentElement.clientWidth || 131) / A.L})`; });
    lado.scrollTop = rola;
  }
  // o que só um modelo tem: as datas do cronograma, as pessoas da equipe, a ajuda do desenho
  let pessoas = null;
  const diaDepois = (d, n = 1) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  function doModelo(p) {
    const qt = cad && A.QUANTIDADE[p.modelo];
    if (qt) { const q = A.itensDaLista(p, qt).length, L = A.LISTAS[qt]; return `<div class="ap-linha"><span>Quantidade</span><span class="ap-conta"><button type="button" class="em-ic" data-qt="-1" aria-label="Menos"${q > L.min ? '' : ' disabled'}>−</button><b aria-live="polite">${q}</b><button type="button" class="em-ic" data-qt="1" aria-label="Mais"${q < L.max ? '' : ' disabled'}>+</button></span></div>`; }
    if (cad && A.modelo(p.modelo).fluxo) return '<p class="ap-dica">O texto passa sozinho para a folha seguinte. Entre dois blocos, o + abre outro; a barra que aparece sobre o bloco troca o tipo e põe imagem, tabela ou uma página no meio.</p>';
    if (cad && p.modelo === 'nucleos') return '<p class="ap-dica">Os núcleos vêm da Marca: nome, avatar, texto, link e cores. Para mudar, edite em <a href="#/marca">Marca</a>; um núcleo novo lá aparece aqui.</p>';
    if (p.modelo === 'desenho') return `<p class="ap-dica">${p.fotos?.foto1?.arq ? 'Clique na planta para marcar o próximo ambiente e escreva o nome na legenda. Arraste a bolinha para ajustar; dois cliques nela tiram a marca.' : 'Envie a planta como imagem. Ela entra inteira, e o branco do arquivo some no papel.'}</p>`;
    if (p.modelo === 'equipe') {
      if (!pessoas) { pessoas = []; api('/api/v1/equipe/quadro').then((r) => { if (r.status === 200) { pessoas = r.itens.filter((x) => x.ativo); if (pag().modelo === 'equipe') painel(); } }, () => {}); }
      const la = A.itensDaLista(p, 'equipe');
      return pessoas.length ? `<div class="ap-abre"><b>Pessoas da Equipe</b>${pessoas.map((x) => `<button type="button" class="ap-pessoa" data-pessoa="${esc(x.id)}" aria-pressed="${la.some((y) => y.eqp === x.id)}"><span>${esc(x.nome_assinatura || x.nome)}</span><small>${esc(x.cargo || '')}</small></button>`).join('')}</div>` : '';
    }
    if (p.modelo !== 'crono') return '';
    const l = A.itensDaLista(p, 'crono');
    return `<div class="ap-abre"><b>Linhas</b>${l.map((x, i) => `<div class="ap-crono" data-linha="${i}"><div class="ap-linha"><input data-cr="nome" value="${esc(x.nome || '')}" placeholder="Nome da etapa" aria-label="Nome da linha ${i + 1}" maxlength="80"><button type="button" class="em-ic" data-cr-tirar="${i}" aria-label="Tirar a linha ${i + 1}" title="Tirar a linha">${icone('fechar', 14)}</button></div>
        <div class="em-dois"><label class="em-campo">Início<input type="date" data-cr="de" value="${esc(x.de || '')}"></label><label class="em-campo">Fim<input type="date" data-cr="ate" value="${esc(x.ate || '')}"></label></div>
        <div class="ap-linha"><label><input type="checkbox" data-cr="quem"${x.quem === 'terceiros' ? ' checked' : ''}> ${esc(p.campos?.quem2 || 'Terceiros')}</label><label><input type="checkbox" data-cr="marco"${x.marco ? ' checked' : ''}> Aprovação no fim</label></div></div>`).join('')}
      ${l.length < A.LISTAS.crono.max ? '<button type="button" class="ap-mais" data-cr-mais>+ Linha</button>' : ''}<p>Sem data de fim, a linha vira um marco. O eixo se ajusta sozinho às datas.</p></div>`;
  }
  lado.addEventListener('input', (ev) => {
    const c = ev.target.dataset.cr, i = ev.target.closest('[data-linha]')?.dataset.linha; if (!c) return;
    const x = lista('crono')[+i], v = ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value;
    if (c === 'quem') x.quem = v ? 'terceiros' : ''; else x[c] = v;
    if (c === 'de' && x.ate && v && x.ate < v) { x.ate = v; ev.target.closest('[data-linha]').querySelector('[data-cr="ate"]').value = v; }
    desenhar(); mudou();
  });
  lado.addEventListener('click', async (ev) => {
    const qt = ev.target.closest('[data-qt]')?.dataset.qt;
    if (qt) { const k = A.QUANTIDADE[pag().modelo], l = lista(k); if (+qt > 0) l.push({}); else l.pop(); mudou({ tudo: true }); desenhar(); painel(); lado.querySelector(`[data-qt="${qt}"]`)?.focus(); return; }
    const t = ev.target.closest('[data-cr-tirar]')?.dataset.crTirar, pe = ev.target.closest('[data-pessoa]')?.dataset.pessoa;
    if (t != null) { if (lista('crono').length < 2) return toque('O cronograma precisa de uma linha.'); lista('crono').splice(+t, 1); mudou({ tudo: true }); desenhar(); painel(); }
    if (ev.target.closest('[data-cr-mais]')) { const l = lista('crono'), u = l.at(-1); l.push({ de: u?.ate ? diaDepois(u.ate) : u?.de || hoje(), ate: u?.ate ? diaDepois(u.ate, 30) : '' }); mudou({ tudo: true }); desenhar(); painel(); lado.querySelector(`[data-linha="${l.length - 1}"] [data-cr="nome"]`)?.focus(); }
    if (pe) {
      const p = pag(), x = pessoas.find((y) => y.id === pe), l = lista('equipe'), i = l.findIndex((y) => y.eqp === pe), f = (p.fotos ||= {});
      if (i >= 0) { l.splice(i, 1); for (let j = i; j <= l.length; j++) { if (f[`equipe${j + 1}`]) f[`equipe${j}`] = f[`equipe${j + 1}`]; else delete f[`equipe${j}`]; } if (!l.length) l.push({}); } else {
        const livre = l.findIndex((y, j) => !y.eqp && !y.nome && !f[`equipe${j}`]?.arq); // ocupa os lugares vazios antes de abrir outro
        if (livre < 0 && l.length >= A.LISTAS.equipe.max) return toque(`A página vai até ${A.LISTAS.equipe.max} pessoas.`);
        const j = livre < 0 ? l.push({}) - 1 : livre;
        l[j] = { eqp: x.id, nome: x.nome_assinatura || x.nome, cargo: x.cargo || '', texto: [x.titulo, x.registro_formatado].filter(Boolean).join(' · ') };
        if (x.foto_id && A.LISTAS.equipe.foto) f[`equipe${j}`] = { arq: x.foto_id, x: 50, y: 50, z: 1 };
        // com alguém do cadastro na página, os lugares que sobraram vazios saem
        for (let v = l.length - 1; v >= 0; v--) if (!l[v].nome && !f[`equipe${v}`]?.arq && l.length > 1) { l.splice(v, 1); for (let w = v; w <= l.length; w++) { if (f[`equipe${w + 1}`]) f[`equipe${w}`] = f[`equipe${w + 1}`]; else delete f[`equipe${w}`]; } }
      }
      mudou({ tudo: true }); desenhar(); painel();
    }
    if (ev.target.closest('[data-vira]')) {
      const nome = prompt(`Nome do roteiro. Ele aparece em ${Q.uma}, e ${Q.esta} continua como está.`, M.tipo || ''); if (!nome?.trim()) return;
      const r = await api(`/api/v1/${Q.tabela}`, { method: 'POST', body: JSON.stringify({ titulo: M.titulo || null, tipo: M.tipo || null, paginas: M.paginas, roteiro: nome.trim().slice(0, 60) }) }).catch(() => ({}));
      apagarCopia('documentos:arquivo'); toque(r.status === 201 || r.status === 200 ? `Roteiro ${nome.trim()} salvo` : 'Não foi possível salvar o roteiro: ' + (r.erro || 'sem conexão'));
    }
  });
  alvo.addEventListener('click', (ev) => { const i = ev.target.closest('[data-crono]')?.dataset.crono; if (i == null) return; const el = lado.querySelector(`[data-linha="${i}"]`); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.querySelector('[data-cr="de"]')?.focus({ preventScroll: true }); });
  const prontos = new Map(); // as miniaturas dos modelos são sempre as mesmas
  const exemplo = (id) => { if (!prontos.has(id)) prontos.set(id, A.desenharPagina(A.novaPagina(id), { rec: marca.rec, titulo: '', tipo: 'Portfólio', ano: '2026', para: '', paginas: [{ abre: { nome: 'Projetos' } }], n: 4 }, 'exemplo')); return prontos.get(id); };
  const porProjetos = () => { const s = lado.querySelector('[name="projeto_id"]'); if (!s) return; s.innerHTML = `<option value="">Nenhum</option>${projetos.map((p) => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('')}`; s.value = M.projeto_id || ''; };
  lado.addEventListener('input', (ev) => {
    const k = ev.target.name; if (!k) return;
    if (k === 'secao') { pag().abre.nome = ev.target.value; desenhar(); clearTimeout(lado._f); lado._f = setTimeout(fita, 300); return mudou(); }
    if (k === 'data' && !ev.target.value) return;
    if (k === 'roteiro' && !ev.target.value.trim()) return; // roteiro tem sempre nome
    M[k] = ev.target.value;
    if (k === 'projeto_id') return emitido() ? void G.mandar({ projeto_id: M.projeto_id || null }).then(() => toque('Salvo'), (e) => toque('Não foi possível salvar: ' + e.message)) : G.mudou();
    desenhar(); clearTimeout(lado._f); lado._f = setTimeout(fita, 300); mudou();
  });
  lado.addEventListener('click', (ev) => {
    const s = ev.target.closest('[data-segmentado]'), mo = ev.target.closest('[data-modelo]')?.dataset.modelo, p = pag();
    if (s) {
      const { segmentado: g, valor: v } = s.dataset;
      if (g === 'fundo') p.fundo = v;
      if (g === 'variante') { if (p.modelo === 'texto' && (v === 'b') === (p.fundo !== 'secundario')) p.fundo = v === 'b' ? 'secundario' : 'principal'; p.variante = v; } // a frase pede o azul
      if (g === 'abre') p.abre = v === 'sim' ? p.abre || { nome: '' } : null;
    } else if (mo && mo !== p.modelo) {
      const antes = A.modelo(p.modelo), novo = A.modelo(mo);
      if ((p.fundo || 'principal') === (antes.fundo || 'principal')) p.fundo = novo.fundo || 'principal'; // fundo que ninguém mudou acompanha o modelo
      if (novo.abre && !p.abre) p.abre = { nome: '' };
      if (['capa', 'indice', 'abertura'].includes(mo)) p.abre = null;
      p.modelo = mo; p.variante = 'a';
    } else return;
    mudou({ tudo: true }); desenhar(); painel();
    if (s) lado.querySelector(`[data-segmentado="${s.dataset.segmentado}"][aria-pressed="true"]`)?.focus(); else lado.querySelector(`[data-modelo="${mo}"]`)?.focus();
  });

  // ------------------------------------------------------------ barra, PDF, emitir
  function barra() {
    $('[data-titulo]').textContent = M.roteiro || linha(M.titulo) || 'Sem título'; $('[data-tipo]').textContent = M.roteiro ? 'Roteiro' : Q.nome;
    document.title = `${linha(M.titulo) || Q.nome} — Documentos — Odisse`;
    const e = emitido();
    const html = `<button type="button" class="em-ic" data-ac="duplicar" aria-label="Duplicar" title="Duplicar">${icone('duplicar')}</button>
      ${G.reg.id ? `<button type="button" class="em-ic" data-ac="arquivar" aria-label="Arquivar" title="Arquivar">${icone('excluir')}</button>` : ''}${cad ? acao('Copiar texto', { dados: { ac: 'texto' }, titulo: 'O texto sem o desenho, para colar num e-mail ou mandar à imprensa' }) : acao('Apresentar', { dados: { ac: 'apresentar' } })}
      ${e ? acao('Reabrir', { dados: { ac: 'reabrir' }, titulo: 'Volta a rascunho' }) + acao('Baixar PDF', { principal: true, dados: { ac: 'baixar' } }) : acao('Ver PDF', { dados: { ac: 'ver' } }) + (M.roteiro ? acao('Começar daqui', { principal: true, dados: { ac: 'comecar' }, titulo: `${Q.uma} com estas páginas` }) : acao('Emitir', { principal: true, dados: { ac: 'emitir' } }))}`;
    const a = $('[data-acoes]'); if (a._html !== html) { a.innerHTML = html; a._html = html; }
    if (e) $('[data-estado]').textContent = `${Q.emitido} em ${curta(G.reg.emitido_em)}`;
  }
  const nomePdf = () => nomeArquivo(linha(M.titulo) || Q.nome, cad ? linha(String(M.para || '').split('\n')[0]) : '', M.data);
  async function gerar() {
    const p = await lerPdf(), ids = [...new Set(M.paginas.flatMap((x) => Object.values(x.fotos || {}).map((f) => f.arq)).filter(Boolean))];
    const g = new Map(); let falta = 0;
    for (const id of ids) { const u = await arquivos.url(id, 'g').catch(() => null); if (u) g.set(id, u); else falta++; }
    if (falta) throw new Error(`${falta} ${falta === 1 ? 'imagem não carregou' : 'imagens não carregaram'}`);
    const caixa = document.createElement('div'); caixa.style.cssText = 'position:fixed;left:-12000px;top:0;width:1123px';
    document.body.append(caixa);
    try { if (cad) A.medir(M.paginas, contexto(0)); const els = M.paginas.map((x, i) => A.desenharPagina(x, contexto(i, (a) => g.get(a) || ''), 'final')); caixa.append(...els); return await p.pdfDasPaginas(cad ? els.flatMap((x) => [...x.children]) : els, { jsPDF: p.jsPDF, titulo: linha(M.titulo) || Q.nome, orientacao: cad ? 'portrait' : 'landscape' }); }
    finally { caixa.remove(); }
  }
  const congelar = async () => { const blob = await gerar(), id = await arquivos.pdf(blob, nomePdf(), G.reg.id); await G.mandar({ arquivo_pdf_id: id }); return blob; };
  async function copiarTexto() {
    const ls = A.soTexto(M.paginas, marca.rec); if (!ls.length) return toque('Ainda não há texto para copiar.');
    const semN = (t) => t.replace(/\*\*/g, ''), hn = (t) => esc(t).replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
    let html = '', txt = '', aberta = '';
    const no = { li: 'ul', ol: 'ol', tr: 'table' }; let k = 0;
    for (const x of ls) {
      const g = no[x.t] || ''; if (g !== aberta) { if (aberta) html += `</${aberta}>`; if (g) html += `<${g}>`; aberta = g; k = 0; if (txt) txt += '\n'; } k++;
      if (x.t === 'tr') { html += `<tr>${x.cels.map((c) => `<td>${hn(c)}</td>`).join('')}</tr>`; txt += x.cels.map(semN).join('\t') + '\n'; }
      else if (g) { html += `<li>${hn(x.texto)}</li>`; txt += `${g === 'ol' ? `${k}.` : '-'} ${semN(x.texto)}\n`; }
      else { html += `<${x.t}>${hn(x.texto)}</${x.t}>`; txt += `${txt && k > 1 ? '\n' : ''}${semN(x.texto)}\n`; }
    }
    if (aberta) html += `</${aberta}>`;
    try {
      if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([txt], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
      else await navigator.clipboard.writeText(txt);
      toque('Texto copiado');
    } catch { toque('O navegador não deixou copiar.'); }
  }
  function apresentar() {
    const t = document.createElement('div'); t.className = 'ap-tela'; t.tabIndex = -1; t.setAttribute('role', 'dialog'); t.setAttribute('aria-label', 'Apresentação em tela cheia');
    t.innerHTML = '<div></div><button type="button" class="em-botao">Sair</button>';
    let i = n, dorme;
    const ver = () => { t.firstElementChild.replaceChildren(A.desenharPagina(M.paginas[i], contexto(i), 'final')); t.firstElementChild.style.transform = `scale(${Math.min(innerWidth / A.L, innerHeight / A.A)})`; };
    const ir = (d) => { const x = i + d; if (x >= 0 && x < M.paginas.length) { i = x; ver(); } };
    const sair = () => { document.removeEventListener('fullscreenchange', aoMudar); window.removeEventListener('resize', ver); t.remove(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); if (i !== n) abrirPagina(i); };
    let cheia = false;
    const aoMudar = () => { if (document.fullscreenElement) cheia = true; else if (cheia) sair(); };
    t.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(ev.key)) { ev.preventDefault(); ir(1); } if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(ev.key)) { ev.preventDefault(); ir(-1); } if (ev.key === 'Home') { i = 0; ver(); } if (ev.key === 'End') { i = M.paginas.length - 1; ver(); } if (ev.key === 'Escape') sair(); });
    t.addEventListener('click', (ev) => { if (ev.target.closest('button')) return sair(); if (ev.target.closest('a')) return; ir(ev.clientX < innerWidth / 3 ? -1 : 1); });
    t.addEventListener('mousemove', () => { t.classList.add('is-mexe'); clearTimeout(dorme); dorme = setTimeout(() => t.classList.remove('is-mexe'), 1500); });
    document.body.append(t); window.addEventListener('resize', ver); document.addEventListener('fullscreenchange', aoMudar);
    ver(); t.focus(); t.requestFullscreen?.().catch(() => {});
  }
  const acoes = {
    async emitir() {
      if (!linha(M.titulo)) { toque('Dê um título antes de emitir.'); lado.querySelector('[name="titulo"]').focus(); return; }
      // quem parte de um roteiro esquece página: avisa antes de travar
      const cheio = (x) => String(x ?? '').trim(), vazias = M.paginas.map((p, i) => (['capa', 'indice', 'contato', 'nucleos'].includes(p.modelo) || Object.values(p.campos || {}).some(cheio) || Object.values(p.fotos || {}).some((f) => f.arq)
        || Object.values(p.listas || {}).some((l) => l.some((x) => ['nome', 'texto', 'v', 'c0', 'c1', 'lat'].some((k) => cheio(x[k])) || x.tab?.some((r) => r.some(cheio)))) ? 0 : i + 1)).filter(Boolean);
      if (vazias.length && !confirm(`${vazias.length === 1 ? 'A página' : 'As páginas'} ${vazias.join(', ')} ${vazias.length === 1 ? 'está' : 'estão'} sem conteúdo. Emitir assim mesmo?`)) return;
      const abertos = cad ? JSON.stringify(A.soTexto(M.paginas, marca.rec).map((x) => x.texto || x.cels.join(' ')).concat(M.para, M.paginas.flatMap((p) => (['capa', 'contato'].includes(p.modelo) ? Object.values(p.campos || {}) : [])))).match(/\[[^\]\["]{2,}\]/g) : null;
      if (abertos && !confirm(`Ainda há ${abertos.length === 1 ? 'um trecho' : `${abertos.length} trechos`} entre colchetes para completar. Emitir assim mesmo?`)) return;
      if (!confirm(`Emitir ${linha(M.titulo)}?\n\nO PDF fica guardado e o conteúdo, travado. Para mudar depois, é só reabrir.`)) return;
      document.activeElement?.blur(); H.anota();
      toque('Montando o PDF…');
      await G.garantir();
      await G.mandar({ situacao: 'emitido' });
      apagarCopia('documentos:arquivo'); M = doReg(G.reg); tudo();
      baixar(await congelar(), nomePdf()); barra(); toque(`${Q.nome} ${Q.emitido.toLowerCase()}`);
    },
    async baixar() {
      if (!G.reg.arquivo_pdf_id) { toque('Montando o PDF…'); return baixar(await congelar(), nomePdf()); }
      const r = await arquivos.conteudo(G.reg.arquivo_pdf_id);
      if (!r.ok) throw new Error(`não foi possível ler o PDF (${r.status})`);
      baixar(await r.blob(), nomePdf());
    },
    async reabrir() {
      if (!confirm(`Reabrir ${Q.esta}?\n\nVolta a rascunho. Ao emitir de novo, sai um PDF novo; o anterior continua guardado.`)) return;
      await G.mandar({ situacao: 'rascunho' }); M = doReg(G.reg); $('[data-estado]').textContent = ''; tudo(); H.anota();
    },
    async comecar() { await G.garantir(); ctx.duplicar(Q.rota, { ...G.reg, ...(cad ? { para: '', contato: null } : {}), roteiro: null }); },
    async duplicar() { await G.garantir(); ctx.duplicar(Q.rota, { ...G.reg, ...(cad ? { para: '', contato: null } : {}), roteiro: M.roteiro ? `${M.roteiro} (cópia)` : null, titulo: M.titulo && !M.roteiro ? `${M.titulo} (cópia)` : M.titulo }); },
    async arquivar() {
      if (!confirm(M.roteiro ? `Arquivar o roteiro ${M.roteiro}? Ele sai de ${Q.uma}; o que já foi feito a partir dele não muda.` : `Arquivar ${Q.esta}?`)) return;
      await G.agora();
      const r = await api(`/api/v1/${Q.tabela}/${G.reg.id}/arquivar`, { method: 'POST', body: JSON.stringify({ versao: G.reg.versao }) });
      if (r.status >= 400) throw new Error(r.erro || r.status);
      G.parar(); apagarCopia(`${Q.tabela}:${G.reg.id}`); apagarCopia('documentos:arquivo'); location.hash = '#/documentos';
    },
  };
  let ocupado = false;
  $('[data-acoes]').addEventListener('click', async (ev) => {
    const q = ev.target.closest('[data-ac]')?.dataset.ac; if (!q || ocupado) return;
    if (q === 'ver') return verPdf(gerar, nomePdf(), toque);
    if (q === 'apresentar') return apresentar();
    if (q === 'texto') return copiarTexto();
    ocupado = true; raiz.querySelector('.em').classList.add('is-ocupado');
    try { await acoes[q](); } catch (e) { toque('Não deu certo: ' + e.message); barra(); } finally { ocupado = false; raiz.querySelector('.em')?.classList.remove('is-ocupado'); }
  });
  teclas(raiz, { hist: () => H, travado: emitido, salvar: () => G.agora().then(() => toque('Salvo'), (e) => toque(e.message)) });
  const ro = new ResizeObserver(() => { if (raiz.isConnected) escala(); else ro.disconnect(); });
  ro.observe(mesa);

  if (cad) A.medir(M.paginas, contexto(0));
  tudo(); escala(); funil?.ler();
  if (gravarJa) G.mudou();
  lerProjetos(api).then((l) => { projetos = l; porProjetos(); });
  return { sujo: () => G.sujo, sair: () => { if (G.sujo && !G.parado) G.agora().catch((e) => toque('O último trecho não foi salvo: ' + e.message)); } };
}
