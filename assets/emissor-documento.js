// Editor da folha padrão (#/documentos/novo/<tipo> · #/documentos/doc_…): escreve-se direto na folha.
//
// A folha é a da Marca, montada pelo mesmo montador do PDF; cada item dela vira um campo. O texto é uma lista de blocos
// (texto, seção, item de lista, tabela, nota) que se editam um a um e ficam guardados como texto (texto-blocos.js).
// Enquanto se escreve, o navegador cuida da letra; parou, a folha é montada de novo (paginação, numeração das listas) e o
// cursor volta para onde estava. O que está vazio aparece em azul ("+ Local") e não sai no PDF.
// À direita, os dados que valem no documento todo: são os mesmos da folha, nos dois sentidos.
// O rascunho se grava sozinho; Emitir dá o número, trava o conteúdo e guarda o PDF. Reabrir mantém o número.

import { acao, icone, toque } from '../base/v2/componentes.js';
import { seletorAssinantes } from '../base/v1/assinantes.js';
import { lerCopia, gravarCopia, apagarCopia, imagemGuardada } from './memoria.js';
import { blocosDoEditor, textoDosBlocos, idBloco } from './texto-blocos.js';
import { ESTRUTURAS, DICAS, SEM, TERMOS } from './emissor-tipos.js';
import { TIPOS, tipoDe, paraMontador, lerAssinaturas } from './documentos.js';
import { ZW, lerCampo, quebraLinha, limpo, fatia, pedacos, emTexto, cursorEm, porCursor, colado, negrito, historico, teclas, gravador, ESTADOS,
  comArquivos, baixar, nomeArquivo, verPdf, lerPdf, lerProjetos, hoje, curta } from './emissor-comum.js';

// itens da identificação: o texto do vazio e se aceitam mais de uma linha
const ITENS = {
  assunto: { vazio: '+ Assunto' }, referencia: { vazio: '+ Referência' }, local: { vazio: '+ Local' },
  interlocutor: { vazio: '+ Para', linhas: true, campo: 'destinatario' }, saudacao: { vazio: '+ Saudação' }, fecho: { vazio: '+ Fecho' },
  anexos: { vazio: '+ Anexos', antes: 'Anexos: ' },
};
const campoDe = (k) => ITENS[k].campo || k;
const ORDEM = ['assunto', 'referencia', 'local', 'interlocutor', 'saudacao'];
const NOMES = { texto: 'Texto', secao: 'Seção', item: 'Lista', tabela: 'Tabela', nota: 'Nota' };
const lista = (b) => b && (b.tipo === 'item' || b.tipo === 'numero');
const comFim = (t) => (!t ? ZW : /\s$/.test(t) ? t + ZW : t);
const CAMPOS = ['tipo', 'oficio', 'data', 'local', 'destinatario', 'assunto', 'referencia', 'saudacao', 'corpo', 'fecho', 'anexos', 'assinaturas', 'projeto_id', 'observacoes'];

export async function abrir(raiz, ctx, { id, tipo, base }) {
  if (!id) {
    const t = TIPOS[tipo], e = ctx.lerOdisse()?.endereco;
    const reg = { tipo: t.tipo, oficio: t.oficio || 0, situacao: 'rascunho', data: hoje(), local: '', destinatario: '', assunto: tipo === 'declaracao' ? 'Declaração' : '', referencia: '', saudacao: '', corpo: '',
      fecho: t.tipo === 'carta' ? 'Atenciosamente,' : '', anexos: '', assinaturas: '[]', projeto_id: null, observacoes: '' };
    reg.corpo = ESTRUTURAS[tipo] || '';
    if (tipo === 'declaracao' || tipo === 'termo') reg.local = [e?.cidade || 'João Pessoa', e?.uf || 'PB'].join(' – ');
    if (base) for (const k of CAMPOS) if (k !== 'data') reg[k] = base[k] ?? reg[k];
    return editar(raiz, ctx, reg, { novo: !base });
  }
  const copia = lerCopia('documentos:' + id);
  const r = await ctx.api('/api/v1/documentos/' + id).catch((e) => ({ status: 0, erro: e.message }));
  if (r.status === 200) gravarCopia('documentos:' + id, r.registro);
  else if (!copia || r.status === 404) throw new Error(r.status === 404 ? 'documento não encontrado' : r.erro || 'sem conexão');
  return editar(raiz, ctx, r.registro || copia, {});
}

function editar(raiz, ctx, reg, { novo }) {
  const { esc, api, apiBinario, marca } = ctx;
  const arquivos = comArquivos(ctx);
  // M = o conteúdo que se edita; o registro gravado fica no gravador
  const doReg = (r) => ({ ...Object.fromEntries(CAMPOS.map((k) => [k, r[k] ?? ''])), oficio: r.oficio ? 1 : 0, assunto: r.assunto || r.titulo || '',
    assinaturas: lerAssinaturas(r), blocos: comUm(blocosDoEditor(r.corpo)) });
  const comUm = (bs) => (bs.length ? bs : [{ id: idBloco(), tipo: 'texto', texto: '' }]);
  let M = doReg(reg);
  const ocupado = { v: false };
  const G = gravador({ api, tabela: 'documentos', reg,
    ler: () => { const c = Object.fromEntries(CAMPOS.map((k) => [k, M[k] === '' ? null : M[k]])); return { ...c, oficio: M.oficio ? 1 : 0, corpo: textoDosBlocos(M.blocos) || null, assinaturas: JSON.stringify(assinaturasLimpas()) }; },
    aoEstado: (e, x) => { const el = raiz.querySelector('[data-estado]'); if (!el) return; el.textContent = e === 'salvo' ? `Salvo às ${x}` : ESTADOS[e]; el.classList.toggle('is-erro', e === 'erro' || e === 'conflito'); if (e === 'erro') el.title = x; },
    aoCriar: (r) => { if (location.hash.startsWith('#/documentos/novo')) history.replaceState(null, '', '#/documentos/' + r.id); barra(); } });
  const emitido = () => G.reg.situacao === 'emitido';
  // quem continua com a mesma cópia mantém a rubrica da primeira emissão (o seletor não conhece rubrica_id)
  const assinaturasLimpas = () => {
    const antes = lerAssinaturas(G.reg);
    return M.assinaturas.filter((a) => a.equipe_id || a.nome || a.cargo || a.registro).map((a) => {
      if (!a.equipe_id || a.rubrica_id) return a;
      const o = antes.find((x) => x.equipe_id === a.equipe_id && x.rubrica_id);
      return o && ['nome', 'cargo', 'registro', 'rubrica'].every((k) => (o[k] ?? '') === (a[k] ?? '')) ? { ...a, rubrica_id: o.rubrica_id } : a;
    });
  };

  raiz.innerHTML = `<div class="em">
    <header class="em-barra"><div><a class="em-volta" href="#/documentos">${icone('anterior', 14)}Documentos</a><span class="em-estado" data-estado role="status"></span></div>
      <div class="em-nome"><span data-tipo></span><b data-titulo></b></div><div class="em-acoes" data-acoes></div></header>
    <div class="em-corpo em-corpo--doc"><div class="em-mesa" data-mesa><div class="em-folhas" data-folhas></div>
        <div class="em-fio" data-fio hidden><button type="button" aria-label="Inserir aqui" title="Inserir aqui">${icone('mais', 14, 2)}</button></div>
        <div class="em-flutua" data-flutua role="toolbar" aria-label="Bloco" hidden></div></div>
      <aside class="em-lado" aria-label="Dados do documento" data-lado></aside></div></div>`;
  const $ = (s) => raiz.querySelector(s);
  const mesa = $('[data-mesa]'), folhas = $('[data-folhas]'), fio = $('[data-fio]'), flutua = $('[data-flutua]'), lado = $('[data-lado]');

  // ------------------------------------------------------------ folha
  // montada fora da vista e trocada de uma vez; se o conteúdo mudou no meio, monta de novo
  const fora = Object.assign(document.createElement('div'), { className: 'em-fora' });
  mesa.append(fora);
  let pedido = 0, tMonta = null, montando = null, foco = null, espera = []; // foco: onde pôr o cursor quando a folha chegar
  const paraEditar = () => {
    if (emitido()) return paraMontador({ ...G.reg, codigo: G.reg.codigo });
    const d = paraMontador({ ...M, corpo: '', codigo: G.reg.codigo || 'Número ao emitir' });
    const de = (k) => comFim(M[campoDe(k)]) === ZW ? ITENS[k].vazio : comFim(M[campoDe(k)]);
    for (const k of ['assunto', 'referencia', 'local', 'interlocutor']) d.identificacao[k] = de(k);
    d.saudacao = de('saudacao'); d.fecho = de('fecho');
    const fora = (k) => !M[campoDe(k)] && SEM[tipoDe(M)]?.includes(k);
    if (fora('interlocutor')) d.identificacao.interlocutor = '';
    if (fora('saudacao')) d.saudacao = '';
    if (fora('fecho')) d.fecho = ''; d.anexos = M.anexos || ITENS.anexos.vazio;
    let n = 0;
    d.blocos = M.blocos.map((b, i) => {
      if (b.tipo === 'numero') n = M.blocos[i - 1]?.tipo === 'numero' ? n + 1 : 1;
      if (lista(b)) return { id: b.id, tipo: 'lista', numerada: b.tipo === 'numero', inicio: n, itens: [comFim(b.texto)] };
      if (b.tipo === 'tabela') return { ...b, cabecalho: true };
      return { id: b.id, tipo: b.tipo === 'texto' ? 'paragrafo' : b.tipo, texto: comFim(b.texto) };
    });
    return d;
  };
  function montar({ onde = null } = {}) {
    clearTimeout(tMonta); tMonta = null;
    if (onde) foco = onde;
    pedido++;
    montando ||= (async () => {
      let feito;
      do { feito = pedido; await marca.doc.montar(fora, paraEditar(), marca.rec); } while (feito !== pedido);
      const c = foco || ondeEstou();
      foco = null;
      const rola = mesa.scrollTop;
      folhas.replaceChildren(...fora.childNodes);
      vestir();
      mesa.scrollTop = rola;
      if (c) irPara(c);
      escala();
      montando = null;
      // o que se digitou enquanto a folha não chegava
      const fila = espera; espera = [];
      while (fila.length) {
        if (foco) { espera.push(...fila); break; }
        const x = fila.shift(), el = campoAtivo(); if (!el) break;
        if (x === '\n' && el.dataset.h[0] === 'b') partir(el); else if (x !== '\n') document.execCommand('insertText', false, x);
      }
    })().catch((e) => { console.warn('folha', e); folhas.innerHTML = `<p class="u-apoio">Não foi possível montar a folha: ${esc(e.message)}</p>`; montando = null; });
    return montando;
  }
  const logo = () => { clearTimeout(tMonta); tMonta = setTimeout(montar, 450); };
  const escala = () => { const k = Math.min(1, (mesa.clientWidth - 32) / 794); folhas.style.zoom = k < 1 ? k : ''; posicionar(); };

  // liga cada pedaço da folha ao conteúdo: data-h = o que ele edita
  function vestir() {
    if (emitido()) return;
    const campo = (el, h, vazio) => { el.dataset.h = h; el.contentEditable = 'true'; el.spellcheck = true; if (vazio) { el.dataset.ph = vazio; el.classList.add('em-vazio'); } };
    for (const [k, it] of Object.entries(ITENS)) {
      const ps = folhas.querySelectorAll(`[data-k="${k}"]`);
      ps.forEach((el) => {
        const tem = M[campoDe(k)];
        if (!tem) el.textContent = '';
        else if (it.antes) { const t = el.querySelector('span'); t.textContent = t.textContent.slice(it.antes.length); t.insertAdjacentHTML('beforebegin', `<span data-fora contenteditable="false">${it.antes}</span>`); }
        campo(el, `k:${k}`, it.vazio);
      });
    }
    const d = folhas.querySelector('[data-k="data"]');
    if (d) { d.classList.add('em-clica'); d.title = 'Mudar a data'; }
    for (const [n, b] of M.blocos.entries()) {
      const ps = [...folhas.querySelectorAll(`[data-b="${b.id}"]`)];
      if (b.tipo === 'tabela') {
        ps.forEach((tb) => {
          tb.querySelectorAll('th').forEach((c, j) => campo(c, `t:${b.id}:c:${j}`, 'Coluna'));
          tb.querySelectorAll('tbody tr').forEach((tr) => [...tr.cells].forEach((c, j) => campo(c, `t:${b.id}:${tr.classList.contains('odd-total') ? 't' : tr.dataset.l}:${j}`)));
          tb.querySelectorAll('[data-h]').forEach((c) => { if (!lerCampo(c)) c.textContent = ''; });
        });
        continue;
      }
      // parágrafo partido entre folhas: cada parte sabe onde começa no texto inteiro
      const todo = limpo(b.texto); let de = 0;
      ps.forEach((el) => {
        const t = limpo(lerCampo(el));
        while (de < todo.length && /\s/.test(todo[de]) && !/^\s/.test(t)) de++;
        el._de = de; el._tam = t.length; de += t.length;
        el.querySelector('.odd-marca')?.setAttribute('contenteditable', 'false');
        const unico = M.blocos.length === 1 && b.tipo === 'texto';
        if (!b.texto && !lista(b)) el.textContent = '';
        const antes = M.blocos[n - 1], dica = antes?.tipo === 'secao' ? DICAS[limpo(antes.texto).trim().toLowerCase()] : '';
        campo(el, `b:${b.id}`, b.texto ? '' : lista(b) ? '' : dica || (unico ? 'Escreva aqui' : NOMES[b.tipo]));
        if (lista(b) && !b.texto && dica) { el.dataset.ph = dica; el.classList.add('em-dica'); }
      });
    }
  }

  // ------------------------------------------------------------ onde está o cursor
  const campoAtivo = () => { const a = document.activeElement; return a?.dataset?.h && folhas.contains(a) ? a : null; };
  function ondeEstou() {
    const el = campoAtivo(); if (!el) return null;
    const c = cursorEm(el); if (!c) return null;
    return { h: el.dataset.h, de: c.de + (el._de || 0), ate: c.ate + (el._de || 0) };
  }
  function irPara({ h, de = 0, ate = de }) {
    const els = [...folhas.querySelectorAll(`[data-h="${CSS.escape(h)}"]`)];
    if (!els.length) return;
    let el = els[0];
    for (const x of els) if ((x._de || 0) <= de) el = x;
    const z = el._de || 0;
    porCursor(el, Math.max(0, de - z), Math.max(0, ate - z));
    const q = el.getBoundingClientRect(), m = mesa.getBoundingClientRect();
    if (q.top < m.top + 56 || q.top > m.bottom - 40) mesa.scrollTop += q.top - m.top - mesa.clientHeight / 3;
  }
  const blocoDe = (el) => (el?.dataset.h?.startsWith('b:') || el?.dataset.h?.startsWith('t:') ? M.blocos.findIndex((b) => b.id === el.dataset.h.split(':')[1]) : -1);
  const celula = (el) => { const [t, id, l, j] = el.dataset.h.split(':'); return t === 't' ? { b: M.blocos.find((x) => x.id === id), l, j: +j } : null; };

  // ------------------------------------------------------------ mudanças
  const mudou = (agora = false, onde = null) => { if (montando) pedido++; barra(); G.mudou(); if (agora) { H.anota(); montar({ onde }); } else { H.logo(); logo(); } };
  const retrato = () => JSON.stringify({ ...M, assinaturas: undefined, observacoes: undefined, projeto_id: undefined });
  const H = historico(retrato, (x) => { M = { ...M, ...JSON.parse(x) }; barra(); dados(); G.mudou(); flutua.hidden = true; montar(); });

  function escreveu(el) {
    const [t, a] = el.dataset.h.split(':');
    let texto = lerCampo(el);
    if (!texto) el.textContent = '';
    if (t === 'k') {
      texto = limpo(texto);
      if (a === 'anexos') texto = texto.split(/\s*[,\n]\s*/).filter(Boolean).join('\n');
      M[campoDe(a)] = texto;
      const p = lado.querySelector(`[name="${a}"]`); if (p) p.value = texto;
    } else if (t === 't') {
      const { b, l, j } = celula(el);
      if (l === 'c') b.colunas[j].titulo = limpo(texto); else (l === 't' ? b.total : b.linhas[+l])[j] = texto;
    } else {
      const b = M.blocos.find((x) => x.id === a); if (!b) return;
      el.classList.toggle('em-dica', !texto && !!el.dataset.ph && lista(b));
      const n = limpo(texto).length;
      b.texto = emTexto([...pedacos(fatia(b.texto, 0, el._de)), ...pedacos(texto), ...pedacos(fatia(b.texto, el._de + el._tam))]);
      const anda = n - el._tam; el._tam = n;
      let x = [...folhas.querySelectorAll(`[data-h="b:${a}"]`)]; x = x.slice(x.indexOf(el) + 1); x.forEach((y) => { y._de += anda; });
      // marcas do começo da linha: quem já tem o costume escreve "- " ou "# " e o bloco muda
      const m = b.tipo === 'texto' && /^(?:([-–•])|(\d+[.)])|(#)|(>))\s/.exec(limpo(b.texto));
      if (m && cursorEm(el)?.de === m[0].length) {
        b.texto = fatia(b.texto, m[0].length); b.tipo = m[1] ? 'item' : m[2] ? 'numero' : m[3] ? 'secao' : 'nota';
        return mudou(true, { h: `b:${a}`, de: 0 });
      }
    }
    flutua.classList.add('is-escrevendo');
    mudou();
  }
  const novoBloco = (tipo = 'texto', texto = '') => (tipo === 'tabela'
    ? { id: idBloco(), tipo, colunas: [1, 2, 3].map(() => ({ titulo: '', alinhar: 'esquerda' })), linhas: [['', '', ''], ['', '', '']], total: null } : { id: idBloco(), tipo, texto });
  const inicioDe = (b, fim = false) => (b.tipo === 'tabela' ? { h: `t:${b.id}:c:0`, de: 0 } : { h: `b:${b.id}`, de: fim ? limpo(b.texto).length : 0 });

  function partir(el) {
    const i = blocoDe(el), b = M.blocos[i], c = ondeEstou();
    const antes = fatia(b.texto, 0, c.de), depois = fatia(b.texto, c.ate);
    if (lista(b) && !limpo(b.texto)) { b.tipo = 'texto'; return mudou(true, { h: `b:${b.id}`, de: 0 }); } // item vazio: sai da lista
    const n = novoBloco(lista(b) ? b.tipo : b.tipo === 'nota' && depois ? 'nota' : 'texto', depois.replace(/^\s+/, ''));
    b.texto = antes.replace(/\s+$/, '');
    M.blocos.splice(i + 1, 0, n);
    mudou(true, { h: `b:${n.id}`, de: 0 });
  }
  function apagarAntes(el) { // Backspace no começo do bloco; devolve true se tratou
    const i = blocoDe(el), b = M.blocos[i], a = M.blocos[i - 1];
    if (b.tipo !== 'texto') { b.tipo = 'texto'; mudou(true, { h: `b:${b.id}`, de: 0 }); return; }
    if (!a) { if (!limpo(b.texto) && M.blocos.length > 1) { M.blocos.shift(); mudou(true, inicioDe(M.blocos[0])); } return; }
    if (a.tipo === 'tabela') { if (!limpo(b.texto)) { M.blocos.splice(i, 1); mudou(true, inicioDe(a)); } return; }
    const de = limpo(a.texto).length;
    a.texto = emTexto([...pedacos(a.texto), ...pedacos(b.texto)]);
    if (a.tipo === 'secao') a.texto = limpo(a.texto);
    M.blocos.splice(i, 1);
    mudou(true, { h: `b:${a.id}`, de });
  }
  function apagarDepois(el) {
    const i = blocoDe(el), b = M.blocos[i], d = M.blocos[i + 1];
    if (!d || d.tipo === 'tabela') return;
    const de = limpo(b.texto).length;
    b.texto = emTexto([...pedacos(b.texto), ...pedacos(d.texto)]);
    M.blocos.splice(i + 1, 1);
    mudou(true, { h: `b:${b.id}`, de });
  }
  function irCelula(el, anda) { // próxima (ou anterior) célula da tabela; depois da última, linha nova
    const { b, l, j } = celula(el), filas = ['c', ...b.linhas.keys(), ...(b.total ? ['t'] : [])].map(String);
    let f = filas.indexOf(l), c = j + anda;
    if (c < 0) { f--; c = b.colunas.length - 1; } else if (c >= b.colunas.length) { f++; c = 0; }
    if (f < 0) return;
    if (f >= filas.length) { b.linhas.push(b.colunas.map(() => '')); return mudou(true, { h: `t:${b.id}:${b.linhas.length - 1}:0`, de: 0 }); }
    irPara({ h: `t:${b.id}:${filas[f]}:${c}`, de: 0, ate: 1e6 });
  }
  function abaixo(el) {
    const { b, l, j } = celula(el);
    if (l === 't') return;
    const n = l === 'c' ? 0 : +l + 1;
    if (n >= b.linhas.length) { b.linhas.push(b.colunas.map(() => '')); return mudou(true, { h: `t:${b.id}:${n}:${j}`, de: 0 }); }
    irPara({ h: `t:${b.id}:${n}:${j}`, de: 0, ate: 1e6 });
  }
  function colar(el, ev) {
    let t = colado(ev);
    if (!t) return;
    const tp = el.dataset.h[0];
    if (tp === 't' && /[\t\n]/.test(t)) { // pedaço de planilha: preenche a tabela a partir da célula
      const { b, l, j } = celula(el); let f = l === 'c' ? -1 : l === 't' ? b.linhas.length : +l;
      for (const linha of t.split('\n').map((x) => x.split('\t').map((y) => y.trim()))) {
        linha.forEach((v, k) => {
          while (j + k >= b.colunas.length) { b.colunas.push({ titulo: '', alinhar: 'esquerda' }); b.linhas.forEach((x) => x.push('')); b.total?.push(''); }
          if (f < 0) b.colunas[j + k].titulo = v; else { while (!b.linhas[f]) b.linhas.push(b.colunas.map(() => '')); b.linhas[f][j + k] = v; }
        });
        f++;
      }
      return mudou(true, { h: el.dataset.h, de: 0 });
    }
    if (tp !== 'b') { document.execCommand('insertText', false, el.dataset.h === 'k:interlocutor' ? t : t.replace(/\s*\n\s*/g, el.dataset.h === 'k:anexos' ? ', ' : ' ')); return; }
    if (!t.includes('\n') && !t.includes('\t')) { document.execCommand('insertText', false, t); return; }
    // várias linhas: cada uma é um parágrafo, a não ser que o texto separe os parágrafos por linha em branco; colunas viram tabela
    const ls = t.split('\n'), tab = (x) => (x ? x.includes('\t') : false);
    let corpo = '';
    ls.forEach((x, i) => { corpo += tab(x) ? `${tab(ls[i - 1]) ? '' : '\n'}| ${x.split('\t').map((c) => c.trim().replace(/\|/g, '\\|')).join(' | ')} |\n${tab(ls[i - 1]) ? '' : `|${'---|'.repeat(x.split('\t').length)}\n`}${tab(ls[i + 1]) ? '' : '\n'}` : x + (t.includes('\n\n') ? '\n' : '\n\n'); });
    const novos = blocosDoEditor(corpo);
    if (!novos.length) return;
    const i = blocoDe(el), b = M.blocos[i], c = ondeEstou();
    const antes = fatia(b.texto, 0, c.de), depois = fatia(b.texto, c.ate), p = novos[0];
    if (p.tipo === 'texto' || !limpo(antes)) { if (p.tipo === 'tabela') { if (!limpo(antes)) M.blocos.splice(i, 1, ...novos); } else { if (!limpo(antes) && p.tipo !== 'texto') b.tipo = p.tipo; b.texto = emTexto([...pedacos(antes), ...pedacos(p.texto)]); M.blocos.splice(i + 1, 0, ...novos.slice(1)); } }
    else { b.texto = antes; M.blocos.splice(i + 1, 0, ...novos); }
    const fim = novos.length === 1 && p.tipo !== 'tabela' ? b : novos.at(-1);
    let de = fim.tipo === 'tabela' ? 0 : limpo(fim.texto).length;
    if (depois) { if (fim.tipo === 'tabela') M.blocos.splice(M.blocos.indexOf(fim) + 1, 0, novoBloco('texto', depois)); else fim.texto = emTexto([...pedacos(fim.texto), ...pedacos(depois)]); }
    mudou(true, fim.tipo === 'tabela' ? inicioDe(fim) : { h: `b:${fim.id}`, de });
  }

  folhas.addEventListener('beforeinput', (ev) => {
    const el = ev.target.closest?.('[data-h]'); if (!el) return;
    const tp = el.dataset.h[0], t = ev.inputType;
    if (foco) { ev.preventDefault(); if (t === 'insertText' && ev.data) espera.push(ev.data); if (t === 'insertParagraph') espera.push('\n'); return; }
    if (t === 'insertParagraph') {
      ev.preventDefault();
      if (tp === 'b') return partir(el);
      if (tp === 't') return abaixo(el);
      const k = el.dataset.h.slice(2);
      if (k === 'interlocutor') return quebraLinha(el);
      if (k === 'saudacao') return irPara(inicioDe(M.blocos[0]));
      if (!ORDEM.includes(k)) return el.blur();
      const p = ORDEM.slice(ORDEM.indexOf(k) + 1).find((x) => folhas.querySelector(`[data-h="k:${x}"]`));
      return irPara(p ? { h: `k:${p}`, de: 1e6 } : inicioDe(M.blocos[0]));
    }
    if (t === 'insertLineBreak' && (tp === 't' || (tp === 'k' && !el.dataset.h.endsWith('interlocutor')) || M.blocos[blocoDe(el)]?.tipo === 'secao')) return ev.preventDefault();
    if (t === 'insertLineBreak') {
      ev.preventDefault();
      if (tp === 'k') return quebraLinha(el);
      const b = M.blocos[blocoDe(el)], c = ondeEstou();
      b.texto = emTexto([...pedacos(fatia(b.texto, 0, c.de)), { t: '\n', b: false }, ...pedacos(fatia(b.texto, c.ate))]);
      return mudou(true, { h: el.dataset.h, de: c.de + 1 });
    }
    if (t === 'insertFromPaste' || t === 'insertFromDrop') { ev.preventDefault(); return colar(el, ev); }
    if (/^(formatItalic|formatUnderline|format(?!Bold))/.test(t)) return ev.preventDefault();
    if (t === 'formatBold' && (tp === 'k' || M.blocos[blocoDe(el)]?.tipo === 'secao' || celula(el)?.l === 'c')) return ev.preventDefault();
    if (t === 'historyUndo' || t === 'historyRedo') { ev.preventDefault(); return t === 'historyUndo' ? H.desfaz() : H.refaz(); }
    if (tp === 'b' && /^delete.*(Backward|Forward)$/.test(t) && getSelection().isCollapsed) {
      const c = ondeEstou(), n = limpo(M.blocos[blocoDe(el)].texto).length;
      if (t.endsWith('Backward') && c.de === 0) { ev.preventDefault(); apagarAntes(el); }
      else if (t.endsWith('Forward') && c.de >= n) { ev.preventDefault(); apagarDepois(el); }
      else if (t.endsWith('Backward') && el._de && c.de === el._de) { // começo da parte que está na outra folha
        ev.preventDefault(); const b = M.blocos[blocoDe(el)]; b.texto = emTexto([...pedacos(fatia(b.texto, 0, c.de - 1)), ...pedacos(fatia(b.texto, c.de))]); mudou(true, { h: el.dataset.h, de: c.de - 1 });
      }
    }
  });
  let compondo = false;
  folhas.addEventListener('compositionstart', () => { compondo = true; });
  folhas.addEventListener('compositionend', (ev) => { compondo = false; const el = ev.target.closest?.('[data-h]'); if (el) escreveu(el); });
  folhas.addEventListener('input', (ev) => { const el = ev.target.closest?.('[data-h]'); if (el && !compondo) escreveu(el); });
  folhas.addEventListener('keydown', (ev) => {
    const el = ev.target.closest?.('[data-h]'); if (!el) return;
    const t = el.dataset.h[0];
    if (ev.key === 'Escape') { el.blur(); return; }
    if (ev.key === 'Tab') { ev.preventDefault(); if (t === 't') return irCelula(el, ev.shiftKey ? -1 : 1); return vizinho(el, ev.shiftKey ? -1 : 1, true); }
    if ((ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const s = getSelection(); if (!s.isCollapsed) return;
      const r = s.getRangeAt(0).getClientRects()[0] || el.getBoundingClientRect(), q = el.getBoundingClientRect(), alt = parseFloat(getComputedStyle(el).lineHeight) || 20;
      const beira = ev.key === 'ArrowUp' ? r.top - q.top < alt * 0.8 : q.bottom - r.bottom < alt * 0.8;
      if (beira && vizinho(el, ev.key === 'ArrowUp' ? -1 : 1, false, r.left)) ev.preventDefault();
    }
    if (ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && blocoDe(el) >= 0) { ev.preventDefault(); mover(blocoDe(el), ev.key === 'ArrowUp' ? -1 : 1); }
  });
  function vizinho(el, anda, inteiro, x) {
    const col = el.closest('.odd-lateral') ? '.odd-lateral [data-h]' : '.odd-corpo [data-h]';
    let l = [...folhas.querySelectorAll(inteiro ? '[data-h]' : col)];
    if (!inteiro && el.dataset.h[0] === 't') { const { j } = celula(el); l = l.filter((y) => y.dataset.h[0] !== 't' || (celula(y).j === j && y !== el) || y === el); }
    const n = l[l.indexOf(el) + anda]; if (!n) return false;
    if (x != null) {
      const q = n.getBoundingClientRect(), y = anda < 0 ? q.bottom - 6 : q.top + 6;
      const r = document.caretRangeFromPoint?.(Math.min(Math.max(x, q.left + 1), q.right - 1), y);
      n.focus({ preventScroll: true });
      if (r && n.contains(r.startContainer)) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); } else porCursor(n, anda < 0 ? 1e6 : 0);
      n.scrollIntoView({ block: 'nearest' });
    } else { porCursor(n, 0, 1e6); n.scrollIntoView({ block: 'nearest' }); }
    return true;
  }
  folhas.addEventListener('click', (ev) => {
    if (emitido()) return;
    if (ev.target.closest('[data-k="data"]')) { const i = lado.querySelector('[name="data"]'); i.focus(); try { i.showPicker(); } catch { /* sem calendário */ } return; }
    if (ev.target.closest('.odd-assinaturas')) { lado.querySelector('[data-quem]').scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    // clique na área vazia abaixo do texto: continua a escrever
    if (ev.target.classList.contains('odd-corpo') && getSelection().isCollapsed) {
      const u = M.blocos.at(-1), fim = [...folhas.querySelectorAll(`[data-b="${u.id}"]`)].at(-1);
      if (fim && ev.clientY > fim.getBoundingClientRect().bottom) inserir(M.blocos.length);
    }
  });
  function inserir(i, tipo) {
    const v = [M.blocos[i - 1], M.blocos[i]].find((b) => b && b.tipo === 'texto' && !limpo(b.texto));
    if (v && !tipo) return irPara(inicioDe(v));
    const b = novoBloco(tipo); M.blocos.splice(i, 0, b); mudou(true, inicioDe(b));
  }
  function mover(i, anda) {
    const j = i + anda; if (j < 0 || j >= M.blocos.length) return;
    const c = ondeEstou(); [M.blocos[i], M.blocos[j]] = [M.blocos[j], M.blocos[i]]; mudou(true, c);
  }

  // ------------------------------------------------------------ fio de inserir, entre dois blocos
  let onde = -1;
  mesa.addEventListener('mousemove', (ev) => {
    flutua.classList.remove('is-escrevendo');
    if (emitido() || ev.buttons || ev.target.closest('[data-flutua]')) return void (fio.hidden = true);
    if (ev.target.closest('[data-fio]')) return;
    const corpo = document.elementsFromPoint(ev.clientX, ev.clientY).find((e) => e.classList.contains('odd-corpo'));
    let melhor = null;
    if (corpo) {
      const bs = [...corpo.querySelectorAll(':scope > [data-b]')];
      bs.forEach((el, n) => {
        const q = el.getBoundingClientRect(), i = M.blocos.findIndex((b) => b.id === el.dataset.b), a = bs[n - 1]?.getBoundingClientRect();
        if (el._de) return;
        const y = a ? (a.bottom + q.top) / 2 : q.top - 12, d = Math.abs(ev.clientY - y), perto = a ? Math.max(5, (q.top - a.bottom) / 2) : 8;
        if (d <= perto && (!melhor || d < melhor.d)) melhor = { i, y, d, q };
        if (n === bs.length - 1 && i === M.blocos.length - 1) { const z = q.bottom + 12, e = Math.abs(ev.clientY - z); if (e <= 10 && (!melhor || e < melhor.d)) melhor = { i: i + 1, y: z, d: e, q }; }
      });
    }
    fio.hidden = !melhor;
    if (!melhor) return;
    onde = melhor.i;
    const m = mesa.getBoundingClientRect();
    Object.assign(fio.style, { left: `${melhor.q.left - m.left + mesa.scrollLeft}px`, width: `${melhor.q.width}px`, top: `${melhor.y - m.top + mesa.scrollTop}px` });
  });
  mesa.addEventListener('mouseleave', () => { fio.hidden = true; });
  fio.addEventListener('mousedown', (ev) => ev.preventDefault());
  fio.addEventListener('click', () => { fio.hidden = true; inserir(onde); });

  // ------------------------------------------------------------ barra do bloco
  const botao = (d, rot, { ligado = null, ic = '', rotulo = '' } = {}) => `<button type="button" data-bl="${d}"${ligado != null ? ` aria-pressed="${ligado}"` : ''}${ic ? ` class="is-icone" aria-label="${esc(rotulo)}" title="${esc(rotulo)}"` : ''}>${ic ? icone(ic, 16) : rot}</button>`;
  function posicionar() {
    const el = campoAtivo(), i = blocoDe(el);
    if (emitido() || i < 0) { flutua.hidden = true; return; }
    const b = M.blocos[i], c = b.tipo === 'tabela' ? celula(el) : null;
    const html = c ? ['linha+:+ Linha', 'linha-:− Linha', 'coluna+:+ Coluna', 'coluna-:− Coluna'].map((x) => { const [d, r] = x.split(/:(.*)/); return botao(d, r); }).join('')
        + `<span></span>${botao('direita', 'À direita', { ligado: b.colunas[c.j]?.alinhar === 'direita' })}${botao('total', 'Total', { ligado: !!b.total })}`
      : Object.entries(NOMES).map(([t, n]) => botao(t, n, { ligado: t === b.tipo || (t === 'item' && b.tipo === 'numero') })).join('')
        + (lista(b) ? `<span></span>${botao('item', '–', { ligado: b.tipo === 'item' })}${botao('numero', '1.', { ligado: b.tipo === 'numero' })}` : '');
    const tudo = `${html}<span></span>${b.tipo === 'secao' || c?.l === 'c' ? '' : '<button type="button" data-bl="negrito" class="em-n" aria-label="Negrito" title="Negrito (Ctrl+B)">N</button>'}
      ${botao('sobe', '', { ic: 'acima', rotulo: 'Mover para cima' })}${botao('desce', '', { ic: 'baixo', rotulo: 'Mover para baixo' })}${botao('excluir', '', { ic: 'excluir', rotulo: c ? 'Excluir a tabela' : 'Excluir' })}`;
    if (flutua._html !== tudo) { flutua.innerHTML = tudo; flutua._html = tudo; }
    flutua.hidden = false;
    const alvo = c ? el.closest('table') : el, q = alvo.getBoundingClientRect(), m = mesa.getBoundingClientRect();
    const acima = q.top - m.top - flutua.offsetHeight - 8;
    Object.assign(flutua.style, { left: `${Math.max(8, Math.min(q.left - m.left - 2, mesa.clientWidth - flutua.offsetWidth - 8)) + mesa.scrollLeft}px`, top: `${(acima < 4 && q.bottom < m.bottom ? q.bottom - m.top + 8 : Math.max(4, acima)) + mesa.scrollTop}px` });
  }
  folhas.addEventListener('focusin', posicionar);
  folhas.addEventListener('mouseup', () => flutua.classList.remove('is-escrevendo'));
  folhas.addEventListener('focusout', () => setTimeout(() => { if (!campoAtivo() && !montando) flutua.hidden = true; }));
  flutua.addEventListener('mousedown', (ev) => ev.preventDefault());
  flutua.addEventListener('click', (ev) => {
    const d = ev.target.closest('[data-bl]')?.dataset.bl, el = campoAtivo(), i = blocoDe(el); if (!d || i < 0) return;
    const b = M.blocos[i], onde = ondeEstou();
    if (d === 'negrito') { if (getSelection().isCollapsed) { const s = getSelection(); s.selectAllChildren(el); } negrito(); return; }
    if (d === 'sobe') return mover(i, -1);
    if (d === 'desce') return mover(i, 1);
    if (d === 'excluir') { M.blocos.splice(i, 1); M.blocos = comUm(M.blocos); return mudou(true, inicioDe(M.blocos[Math.min(i, M.blocos.length - 1)])); }
    if (b.tipo === 'tabela') {
      const c = celula(el), f = c.l === 'c' ? -1 : c.l === 't' ? b.linhas.length - 1 : +c.l;
      let l = c.l, j = c.j;
      if (d === 'linha+') { b.linhas.splice(f + 1, 0, b.colunas.map(() => '')); l = f + 1; }
      if (d === 'linha-') { if (c.l === 't') b.total = null; else if (f >= 0 && b.linhas.length > 1) b.linhas.splice(f, 1); else return; l = Math.min(Math.max(f, 0), b.linhas.length - 1); }
      if (d === 'coluna+') { b.colunas.splice(j + 1, 0, { titulo: '', alinhar: 'esquerda' }); b.linhas.forEach((x) => x.splice(j + 1, 0, '')); b.total?.splice(j + 1, 0, ''); j++; }
      if (d === 'coluna-') { if (b.colunas.length < 2) return; b.colunas.splice(j, 1); b.linhas.forEach((x) => x.splice(j, 1)); b.total?.splice(j, 1); j = Math.max(0, j - 1); }
      if (d === 'direita') b.colunas[j].alinhar = b.colunas[j].alinhar === 'direita' ? 'esquerda' : 'direita';
      if (d === 'total') { b.total = b.total ? null : b.colunas.map((x, k) => (k ? '' : 'Total')); if (l === 't') l = b.linhas.length - 1; }
      return mudou(true, { h: `t:${b.id}:${l}:${j}`, de: 0, ate: 1e6 });
    }
    if (d === 'tabela') { const t = novoBloco('tabela'); if (limpo(b.texto)) M.blocos.splice(i + 1, 0, t); else M.blocos.splice(i, 1, t); return mudou(true, inicioDe(t)); }
    b.tipo = d === 'item' && b.tipo === 'numero' && ev.target.textContent === 'Lista' ? 'numero' : d;
    if (d === 'secao') b.texto = limpo(b.texto).replace(/\n/g, ' ');
    mudou(true, onde);
  });

  // ------------------------------------------------------------ barra do alto
  function barra() {
    const e = emitido();
    $('[data-tipo]').textContent = [TIPOS[tipoDe(M)].nome, G.reg.codigo].filter(Boolean).join(' ');
    $('[data-titulo]').textContent = M.assunto || 'Sem assunto';
    document.title = `${M.assunto || TIPOS[tipoDe(M)].nome} — Documentos — Odisse`;
    const html = `<button type="button" class="em-ic" data-ac="duplicar" aria-label="Duplicar" title="Duplicar">${icone('duplicar')}</button>
      ${G.reg.id ? `<button type="button" class="em-ic" data-ac="arquivar" aria-label="Arquivar" title="Arquivar">${icone('excluir')}</button>` : ''}
      ${e ? acao('Reabrir', { dados: { ac: 'reabrir' }, titulo: 'Volta a rascunho, com o mesmo número' }) + acao('Baixar PDF', { principal: true, dados: { ac: 'baixar' } }) : acao('Ver PDF', { dados: { ac: 'ver' } }) + acao('Emitir', { principal: true, dados: { ac: 'emitir' } })}`;
    const a = $('[data-acoes]'); if (a._html !== html) { a.innerHTML = html; a._html = html; }
    if (e) $('[data-estado]').textContent = `Emitido em ${curta(G.reg.emitido_em)}`;
  }

  // ------------------------------------------------------------ painel da direita
  let projetos = [];
  const caixa = (t, html, dir = '') => `<section class="em-sec"><div class="em-sec__cab"><h2>${t}</h2>${dir}</div><div class="ui-bandeja"><div class="ui-cartao">${html}</div></div></section>`;
  const campo = (n, rot, attrs = '') => `<label class="em-campo">${rot}<input name="${n}" autocomplete="off" ${attrs}></label>`;
  function dados() {
    const e = emitido(), off = e ? ' disabled' : '', trava = G.reg.codigo;
    const foco = lado.contains(document.activeElement) ? document.activeElement.name : null;
    lado.innerHTML = `${caixa('Tipo', `<div class="em-tipos">${Object.entries(TIPOS).map(([id, t]) => `<button type="button" data-tp="${id}" aria-pressed="${tipoDe(M) === id}"${e || (trava && t.tipo !== G.reg.tipo) ? ' disabled' : ''}>${t.nome}</button>`).join('')}</div>`)}
      ${tipoDe(M) === 'termo' && !e ? caixa('Texto de partida', `<div class="em-tipos">${Object.entries(TERMOS).map(([id, t]) => `<button type="button" data-termo="${id}">${t.nome}</button>`).join('')}</div>`) : ''}
      ${caixa('Dados do documento', `<label class="em-campo">Projeto<select name="projeto_id"><option value="">Nenhum</option></select></label>
        ${campo('assunto', 'Assunto', 'maxlength="300"' + off)}${campo('referencia', 'Referência', 'placeholder="Opcional" maxlength="300"' + off)}
        <div class="em-dois">${campo('data', 'Data', 'type="date" required' + off)}${campo('local', 'Local', 'placeholder="Opcional" maxlength="80"' + off)}</div>
        <p class="em-linha"><span>Código</span><b>${esc(G.reg.codigo || 'Número ao emitir')}</b></p>`, '<small>Valem em todas as páginas</small>')}
      ${caixa('Quem assina', '<div data-assin></div>').replace('<section', '<section data-quem').replace('class="ui-cartao"', 'class="ui-cartao" style="overflow:visible;display:flow-root"')}
      <section class="em-sec"><div class="em-sec__cab"><h2>Observações internas</h2></div><textarea class="em-obs" name="observacoes" rows="4" placeholder="Não aparecem no documento" aria-label="Observações internas"></textarea></section>`;
    for (const k of ['assunto', 'referencia', 'data', 'local', 'observacoes']) lado.querySelector(`[name="${k}"]`).value = M[k] || '';
    porProjetos();
    const a = lado.querySelector('[data-assin]');
    if (e) a.innerHTML = M.assinaturas.length ? M.assinaturas.map((x) => `<p class="em-linha"><b>${esc(x.nome)}</b></p>`).join('') : '<p class="em-linha">Sem assinante.</p>';
    else {
      seletorAssinantes(a, { uso: 'documento', valor: M.assinaturas, novo: novo && !G.reg.id,
        carregar: async () => {
          const copia = lerCopia('equipe:assinantes:documento');
          const nova = api('/api/v1/equipe/assinantes?para=documento').then((r) => { if (r.status !== 200) throw new Error(r.erro || String(r.status)); gravarCopia('equipe:assinantes:documento', r.itens); return r.itens; });
          if (copia) { nova.catch(() => {}); return copia; }
          return nova;
        },
        foto: (p) => imagemGuardada(`foto-${p.foto_id}-s`, () => apiBinario(`/api/v1/equipe/${p.id}/foto?variante=s&f=${p.foto_id}`)),
        aoMudar: (l) => {
          const antes = JSON.stringify(M.assinaturas); M.assinaturas = l;
          if (antes === JSON.stringify(l)) return;
          montar(); if (G.reg.id || mexeu) G.mudou(); // a sugestão de quem assina, sozinha, não cria o documento
        } });
    }
    if (foco) lado.querySelector(`[name="${foco}"]`)?.focus();
  }
  const porProjetos = () => { const s = lado.querySelector('[name="projeto_id"]'); if (!s) return; s.innerHTML = `<option value="">Nenhum</option>${projetos.map((p) => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('')}`; s.value = M.projeto_id || ''; };
  let mexeu = false;
  raiz.addEventListener('input', () => { mexeu = true; }, true);
  lado.addEventListener('input', (ev) => {
    const k = ev.target.name; if (!k) return;
    if (k === 'data' && !ev.target.value) return;
    M[k] = ev.target.value;
    if (k === 'projeto_id' || k === 'observacoes') {
      if (!emitido()) return G.mudou();
      clearTimeout(lado._t); lado._t = setTimeout(() => G.mandar({ [k]: M[k] || null }).then(() => toque('Salvo'), (e) => toque('Não foi possível salvar: ' + e.message)), 800);
      return;
    }
    mudou();
  });
  const corpoAgora = () => textoDosBlocos(M.blocos);
  // o corpo ainda é só a estrutura com que o documento nasceu? então pode ser trocado sem perguntar
  const intacto = () => { const c = corpoAgora(), igual = (x) => textoDosBlocos(blocosDoEditor(x)) === c; return !c.trim() || Object.values(ESTRUTURAS).some(igual) || Object.values(TERMOS).some((x) => igual(x.corpo)); };
  lado.addEventListener('click', (ev) => {
    const tm = TERMOS[ev.target.closest('[data-termo]')?.dataset.termo];
    if (tm) {
      if (!intacto() && !confirm('Trocar o texto que já está na folha?')) return;
      if (!M.assunto || Object.values(TERMOS).some((x) => x.assunto === M.assunto)) M.assunto = tm.assunto;
      M.blocos = comUm(blocosDoEditor(tm.corpo));
      if (!M.assinaturas.some((a) => !a.equipe_id)) M.assinaturas = [...M.assinaturas, { nome: '[nome do cliente]', cargo: 'Cliente', registro: '' }];
      mexeu = true; dados(); mudou(true); return;
    }
    const t = ev.target.closest('[data-tp]'); if (!t) return;
    const antes = tipoDe(M), n = TIPOS[t.dataset.tp];
    if (antes !== t.dataset.tp && intacto()) M.blocos = comUm(blocosDoEditor(ESTRUTURAS[t.dataset.tp] || ''));
    M.tipo = n.tipo; M.oficio = n.oficio || 0; mexeu = true;
    if (t.dataset.tp === 'declaracao' && !M.assunto) M.assunto = 'Declaração';
    if (antes === 'declaracao' && M.assunto === 'Declaração' && t.dataset.tp !== 'declaracao') M.assunto = '';
    if (M.tipo === 'carta' && !M.fecho) M.fecho = 'Atenciosamente,';
    if (SEM[M.tipo]?.includes('fecho') && M.fecho === 'Atenciosamente,') M.fecho = '';
    dados(); mudou(true);
  });

  // ------------------------------------------------------------ PDF e emissão
  const nomePdf = () => nomeArquivo(G.reg.codigo || 'Rascunho', M.assunto || TIPOS[tipoDe(M)].nome);
  async function gerar(rubricas) { const p = await lerPdf(); return p.pdf(paraMontador(rubricas ? G.reg : { ...M, corpo: textoDosBlocos(M.blocos), codigo: G.reg.codigo }, rubricas), marca.rec, { jsPDF: p.jsPDF }); }
  // rubricas para a emissão: uma leitura por assinante, ligada ao documento no histórico da Equipe. A primeira emissão
  // guarda qual rubrica saiu (rubrica_id); as seguintes pedem essa mesma.
  async function lerRubricas() {
    const ass = lerAssinaturas(G.reg), urls = {}, faltou = []; let novos = false;
    for (const a of ass) {
      if (!a.equipe_id || !a.rubrica || urls[a.equipe_id]) continue;
      const r = await apiBinario(`/api/v1/equipe/${a.equipe_id}/assinatura?uso=documento&registro=${encodeURIComponent(G.reg.id)}${a.rubrica_id ? `&arquivo=${encodeURIComponent(a.rubrica_id)}` : ''}`);
      if (!r.ok) { faltou.push(a.nome); continue; }
      urls[a.equipe_id] = URL.createObjectURL(await r.blob());
      const saiu = r.headers.get('X-Rubrica');
      if (saiu && !a.rubrica_id) { a.rubrica_id = saiu; novos = true; }
    }
    if (faltou.length) toque(`Sem rubrica no PDF: ${faltou.join(', ')} (não encontrada na Equipe).`);
    return { urls, ass: novos ? ass : null };
  }
  // o PDF como saiu: feito uma vez e guardado; documento antigo, sem PDF, ganha o dele ao baixar
  async function congelar() {
    const { urls, ass } = await lerRubricas();
    try {
      const blob = await gerar(urls), id = await arquivos.pdf(blob, nomePdf(), G.reg.id);
      await G.mandar({ arquivo_pdf_id: id, ...(ass ? { assinaturas: JSON.stringify(ass) } : {}) });
      return blob;
    } finally { Object.values(urls).forEach((u) => URL.revokeObjectURL(u)); }
  }
  const recarregar = () => { M = doReg(G.reg); $('[data-estado]').textContent = ''; barra(); dados(); montar(); };
  const acoes = {
    ver: () => verPdf(() => gerar(null), nomePdf(), toque),
    async emitir() {
      const abertos = M.tipo === 'termo' ? (corpoAgora() + M.assinaturas.map((a) => a.nome).join(' ')).match(/\[[^\]\n]+\]/g) : null;
      if (abertos && !confirm(`Ainda há ${abertos.length === 1 ? 'um trecho' : abertos.length + ' trechos'} entre colchetes para completar. Emitir assim mesmo?`)) return;
      if (!M.assunto && !confirm('O documento está sem assunto. Emitir assim mesmo?')) return;
      if (M.assunto && !confirm(`Emitir ${M.assunto}?\n\n${G.reg.codigo ? `Sai com o mesmo número, ${G.reg.codigo}` : 'Recebe número'}, e o conteúdo fica travado. Para mudar depois, é só reabrir.`)) return;
      document.activeElement?.blur(); H.anota();
      await G.garantir();
      await G.mandar({ situacao: 'emitido' });
      apagarCopia('documentos:arquivo');
      recarregar();
      toque(`${G.reg.codigo}: montando o PDF…`);
      baixar(await congelar(), nomePdf());
      recarregar(); toque(`${G.reg.codigo} emitido`);
    },
    async baixar() {
      if (!G.reg.arquivo_pdf_id) { toque('Montando o PDF…'); return baixar(await congelar(), nomePdf()); }
      const r = await arquivos.conteudo(G.reg.arquivo_pdf_id);
      if (!r.ok) throw new Error(`não foi possível ler o PDF (${r.status})`);
      baixar(await r.blob(), nomePdf());
    },
    async reabrir() {
      if (!confirm(`Reabrir ${G.reg.codigo}?\n\nVolta a rascunho com o mesmo número. Ao emitir de novo, sai um PDF novo; o anterior continua guardado.`)) return;
      await G.mandar({ situacao: 'rascunho' }); recarregar(); H.anota();
    },
    async duplicar() { await G.garantir(); ctx.duplicar(`#/documentos/novo/${tipoDe(M)}`, { ...G.reg, assunto: G.reg.assunto || G.reg.titulo, codigo: null }); },
    async arquivar() {
      if (!confirm(`Arquivar ${G.reg.codigo || 'este rascunho'}?${G.reg.codigo ? ' O número não volta a ser usado.' : ''}`)) return;
      await G.agora();
      const r = await api(`/api/v1/documentos/${G.reg.id}/arquivar`, { method: 'POST', body: JSON.stringify({ versao: G.reg.versao }) });
      if (r.status >= 400) throw new Error(r.erro || r.status);
      G.parar(); apagarCopia('documentos:' + G.reg.id); apagarCopia('documentos:arquivo'); location.hash = '#/documentos';
    },
  };
  $('[data-acoes]').addEventListener('click', async (ev) => {
    const q = ev.target.closest('[data-ac]')?.dataset.ac; if (!q || ocupado.v) return;
    if (q === 'ver') return acoes.ver();
    ocupado.v = true; raiz.querySelector('.em').classList.add('is-ocupado');
    try { await acoes[q](); } catch (e) { toque('Não deu certo: ' + e.message); if (['emitir', 'reabrir'].includes(q)) { barra(); } } finally { ocupado.v = false; raiz.querySelector('.em')?.classList.remove('is-ocupado'); }
  });
  teclas(raiz, { hist: () => H, travado: emitido, salvar: () => G.agora().then(() => toque('Salvo'), (e) => toque(e.message)) });
  const ro = new ResizeObserver(() => { if (raiz.isConnected) escala(); else ro.disconnect(); });
  ro.observe(mesa);

  barra(); dados(); montar({ onde: !novo ? null : ['ata', 'relatorio', 'termo'].includes(tipoDe(M)) ? { h: 'k:assunto', de: 0 } : ['livre', 'declaracao'].includes(tipoDe(M)) ? inicioDe(M.blocos[0]) : { h: 'k:interlocutor', de: 0 } });
  lerProjetos(api).then((l) => { projetos = l; porProjetos(); });
  return { sujo: () => G.sujo, sair: () => { if (G.sujo && !G.parado) G.agora().catch((e) => toque('O último trecho não foi salvo: ' + e.message)); } };
}
