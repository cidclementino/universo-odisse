// O que os editores de Documentos (folha, apresentação e caderno) têm em comum: o texto escrito na página (negrito, cursor,
// desfazer), a gravação sozinha do rascunho, a emissão com o PDF guardado no Universo e a lista de projetos.

import { prepararImagem } from '../base/v1/imagens.js';
import { lerCopia, gravarCopia, apagarCopia, guardarImagem, imagemGuardada } from './memoria.js';

const DOCUMENTOS = 'https://marca.odisse.com.br/v1/documentos/';
const JSPDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';

// ---------------------------------------------------------------- módulos da Marca e jsPDF, uma vez só
let marca = null;
export const lerMarca = () => (marca ||= (async () => {
  const [doc, apr, cad] = await Promise.all(['documentos.js', 'apresentacao.js', 'caderno.js'].map((f) => import(DOCUMENTOS + f)));
  const rec = await doc.recursos();
  rec.nucleos = await doc.lerNucleos?.().catch(() => []); // a página Núcleos do caderno
  await Promise.all(['400 16px "Public Sans"', '700 16px "Public Sans"', '800 32px Coda'].map((f) => document.fonts.load(f).catch(() => {})));
  return { doc, apr, cad, rec };
})().catch((e) => { marca = null; throw e; }));
export async function lerPdf() {
  const [m] = await Promise.all([import(DOCUMENTOS + 'pdf.js'), window.jspdf || new Promise((ok, falhou) => {
    const s = Object.assign(document.createElement('script'), { src: JSPDF, onload: ok, onerror: () => falhou(new Error('o gerador de PDF não carregou')) });
    document.head.append(s);
  })]);
  return { ...m, jsPDF: window.jspdf.jsPDF };
}

// para mostrar um PDF já pronto como imagem (a prévia do papel dos formulários, na Biblioteca)
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
let pdfjs = null;
export const lerPdfjs = () => (pdfjs ||= new Promise((ok, falhou) => {
  const s = Object.assign(document.createElement('script'), { src: PDFJS + 'pdf.min.js', onerror: () => falhou(new Error('o leitor de PDF não carregou')),
    onload: () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; ok(window.pdfjsLib); } });
  document.head.append(s);
}).catch((e) => { pdfjs = null; throw e; }));

// ---------------------------------------------------------------- texto com negrito, escrito na página
// Guardado como texto com **trechos**; aqui vira pedaços [{ t, b }]. ZW segura a altura e o cursor onde não há letra.
export const ZW = '​';
const semZw = (t) => t.replace(/​/g, '');
export function pedacos(texto) {
  const out = [];
  String(texto || '').split(/(\*\*[\s\S]+?\*\*)/).forEach((x) => { if (x) out.push(/^\*\*[\s\S]+\*\*$/.test(x) ? { t: x.slice(2, -2), b: true } : { t: x, b: false }); });
  return out;
}
export function emTexto(ps) {
  const j = [];
  for (const p of ps) { if (!p.t) continue; if (j.length && j.at(-1).b === p.b) j.at(-1).t += p.t; else j.push({ ...p }); }
  // o espaço fica fora do negrito, para as marcas não encostarem nele
  return j.map((p) => { if (!p.b) return p.t; const [, a, m, z] = /^(\s*)([\s\S]*?)(\s*)$/.exec(p.t); return m ? `${a}**${m}**${z}` : p.t; }).join('');
}
export const limpo = (texto) => pedacos(texto).map((p) => p.t).join('');
export function fatia(texto, de, ate = Infinity) {
  let i = 0; const out = [];
  for (const p of pedacos(texto)) { const a = Math.max(0, de - i), b = Math.min(p.t.length, ate - i); if (b > a) out.push({ t: p.t.slice(a, b), b: p.b }); i += p.t.length; }
  return emTexto(out);
}
const pula = (n) => n.nodeType === 1 && (n.classList.contains('odd-marca') || n.hasAttribute('data-fora'));
// o que está escrito num campo da página
export function lerCampo(el) {
  const ps = [];
  (function anda(n, b) {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) ps.push({ t: semZw(c.data).replace(/ /g, ' '), b });
      else if (c.nodeType === 1 && !pula(c)) {
        if (c.tagName === 'BR') { ps.push({ t: '\n', b }); continue; }
        if (c.tagName === 'DIV' && ps.length) ps.push({ t: '\n', b }); // navegador que embrulha a linha nova
        anda(c, b || /^(B|STRONG)$/.test(c.tagName));
      }
    }
  })(el, false);
  // o navegador deixa uma quebra sobrando no fim
  if (el.lastChild?.nodeName === 'BR' && ps.length) ps.at(-1).t = ps.at(-1).t.replace(/\n$/, '');
  return emTexto(ps);
}
function* letras(el) {
  for (const c of el.childNodes) {
    if (c.nodeType === 3) yield c;
    else if (c.nodeType === 1 && !pula(c)) { if (c.tagName === 'BR') yield c; else yield* letras(c); }
  }
}
const tam = (n) => (n.nodeType === 3 ? semZw(n.data).length : 1);
// posição do cursor dentro do campo, em letras: { de, ate } ou null
export function cursorEm(el) {
  const s = getSelection();
  if (!s.rangeCount || !el.contains(s.anchorNode) || !el.contains(s.focusNode)) return null;
  const r = s.getRangeAt(0);
  const conta = (no, off) => {
    const c = document.createRange(); c.setStart(el, 0); c.setEnd(no, off);
    let n = 0;
    for (const l of letras(el)) {
      if (l === no) return n + semZw(l.data.slice(0, off)).length;
      const fim = l.nodeType === 3 ? [l, l.data.length] : [l.parentNode, [...l.parentNode.childNodes].indexOf(l) + 1];
      if (c.comparePoint(...fim) <= 0) n += tam(l);
    }
    return n;
  };
  return { de: conta(r.startContainer, r.startOffset), ate: conta(r.endContainer, r.endOffset) };
}
export function porCursor(el, de, ate = de) {
  const acha = (n) => {
    let ult = null;
    for (const l of letras(el)) {
      ult = l;
      const t = tam(l);
      if (n <= t && l.nodeType === 3) { let i = 0, k = 0; while (k < n) { if (l.data[i] !== ZW) k++; i++; } return [l, i]; }
      n -= t;
    }
    return ult?.nodeType === 3 ? [ult, ult.data.length] : [el, el.childNodes.length];
  };
  el.focus({ preventScroll: true });
  const r = document.createRange();
  try { r.setStart(...acha(de)); r.setEnd(...acha(ate)); } catch { r.selectNodeContents(el); r.collapse(false); }
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}
// texto colado numa linha só ou com as quebras; sem a formatação de quem mandou
export const colado = (ev) => (ev.dataTransfer || ev.clipboardData)?.getData('text/plain').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '') || '';
// quebra de linha no ponto do cursor. Feita à mão: no fim do campo, cada navegador põe uma quebra a mais à sua maneira.
export function quebraLinha(el) {
  const c = cursorEm(el); if (!c) return;
  const t = emTexto([...pedacos(fatia(lerCampo(el), 0, c.de)), { t: '\n', b: false }, ...pedacos(fatia(lerCampo(el), c.ate))]);
  el.replaceChildren(...pedacos(t).map((p) => { if (!p.b) return document.createTextNode(p.t); const b = document.createElement('b'); b.textContent = p.t; return b; }));
  if (/\n$/.test(t)) el.append(ZW);
  porCursor(el, c.de + 1);
  el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertLineBreak' }));
}
export const negrito = () => { document.execCommand('styleWithCSS', false, false); document.execCommand('bold'); };

// Desfazer e refazer próprios: a página é redesenhada enquanto se escreve, e o desfazer do navegador se perde.
// tirar() → retrato do conteúdo · por(retrato)
export function historico(tirar, por) {
  let atras = [], frente = [], agora = tirar(), t = null;
  const anota = () => { clearTimeout(t); t = null; const x = tirar(); if (x === agora) return; atras.push(agora); if (atras.length > 200) atras.shift(); agora = x; frente = []; };
  return {
    anota,
    logo() { if (!t) t = setTimeout(anota, 700); },
    desfaz() { anota(); if (!atras.length) return; frente.push(agora); agora = atras.pop(); por(agora); },
    refaz() { anota(); if (!frente.length) return; atras.push(agora); agora = frente.pop(); por(agora); },
  };
}
// Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y e Ctrl+S, na página toda do editor
export function teclas(raiz, { hist, salvar, travado }) {
  raiz.addEventListener('keydown', (ev) => {
    if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
    const k = ev.key.toLowerCase();
    if (k === 's') { ev.preventDefault(); salvar(); return; }
    if (travado() || ev.target.closest('aside')) return;
    if (k === 'z') { ev.preventDefault(); ev.shiftKey ? hist().refaz() : hist().desfaz(); }
    if (k === 'y') { ev.preventDefault(); hist().refaz(); }
  });
}

// ---------------------------------------------------------------- gravação sozinha
// tabela: 'documentos' | 'apresentacoes' | 'cadernos' · reg: o registro (ou um novo, sem id) · ler() → campos a gravar.
// O registro nasce no banco na primeira mudança, não ao abrir a página.
export function gravador({ api, tabela, reg, ler, aoEstado, aoCriar, aoErro }) {
  let sujo = false, gravando = null, t = null, parado = false;
  const hora = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const caminho = () => `/api/v1/${tabela}${g.reg.id ? '/' + g.reg.id : ''}`;
  async function mandar(corpo) {
    const r = await api(caminho(), g.reg.id ? { method: 'PATCH', body: JSON.stringify({ versao: g.reg.versao, ...corpo }) } : { method: 'POST', body: JSON.stringify(corpo) })
      .catch((e) => ({ status: 0, erro: e.message }));
    if (r.status === 409 && r.erro === 'conflito') { parado = true; aoEstado('conflito'); throw new Error('Este documento foi mudado em outro lugar. Recarregue a página para continuar.'); }
    if (!r.status || r.status >= 400) throw new Error(r.erro || r.error || (r.status ? `erro ${r.status}` : 'sem conexão'));
    const novo = !g.reg.id;
    g.reg = r.registro;
    gravarCopia(`${tabela}:${g.reg.id}`, g.reg); apagarCopia('documentos:arquivo');
    if (novo) aoCriar?.(g.reg);
    return g.reg;
  }
  const g = {
    reg,
    get sujo() { return sujo || !!gravando; },
    get parado() { return parado; },
    mudou() { sujo = true; if (parado) return; aoEstado('mudou'); clearTimeout(t); t = setTimeout(() => g.agora().catch(() => {}), 1200); },
    // grava já o que falta; espera a gravação em curso
    async agora() {
      clearTimeout(t);
      while (gravando) await gravando.catch(() => {});
      if (parado) throw new Error('Este documento foi mudado em outro lugar. Recarregue a página para continuar.');
      if (!sujo) return g.reg;
      sujo = false; aoEstado('gravando');
      gravando = mandar(ler());
      try { await gravando; aoEstado('salvo', hora()); }
      catch (e) { sujo = true; if (!parado) { aoEstado('erro', e.message); clearTimeout(t); t = setTimeout(() => g.agora().catch(() => {}), 15000); } throw e; }
      finally { gravando = null; }
      return sujo ? g.agora() : g.reg;
    },
    // gravação com registro garantido (a primeira imagem, emitir): cria mesmo sem mudança
    async garantir() { if (!g.reg.id) sujo = true; return g.agora(); },
    async mandar(corpo) { await g.garantir(); gravando = mandar(corpo); try { return await gravando; } finally { gravando = null; } },
    // o registro mudou por outra rota (a ligação com o funil): segue a partir dele
    trocar(reg) { g.reg = reg; gravarCopia(`${tabela}:${reg.id}`, reg); apagarCopia('documentos:arquivo'); },
    parar() { clearTimeout(t); parado = true; },
  };
  return g;
}
export const ESTADOS = { mudou: 'Salvando…', gravando: 'Salvando…', conflito: 'Mudou em outro lugar: recarregue', erro: 'Não salvou: tentando de novo' };

// ---------------------------------------------------------------- arquivos
export function comArquivos({ api, apiBinario }) {
  const conteudo = (id, v = 'g') => apiBinario(`/api/v1/arquivos/${id}/conteudo?variante=${v}`);
  async function registrar(campos) {
    const r = await api('/api/v1/arquivos', { method: 'POST', body: JSON.stringify(campos) });
    if (r.status === 409 && r.registro) return { ja: true, id: r.registro.id };
    if (r.status >= 400) throw new Error(r.erro || `erro ${r.status}`);
    return { id: r.registro.id };
  }
  const mandar = async (id, blob, v) => {
    const r = await apiBinario(`/api/v1/arquivos/${id}/conteudo?variante=${v}`, { method: 'PUT', body: blob, headers: { 'Content-Type': blob.type } });
    if (!r.ok) throw new Error(`envio do arquivo: ${r.status}`);
  };
  return {
    conteudo,
    async pdf(blob, nome, dono) {
      const { id } = await registrar({ nome_original: nome, tipo_mime: 'application/pdf', tamanho: blob.size, categoria: 'outro', dono_id: dono });
      await mandar(id, blob, 'g');
      return id;
    },
    // imagem nova: três tamanhos em WebP, como no Acervo. A que já está no Universo é reaproveitada.
    async imagem(arquivo, dono) {
      const x = await prepararImagem(arquivo);
      const { id, ja } = await registrar({ nome_original: arquivo.name.slice(0, 200), tipo_mime: x.tipo, categoria: 'imagem', sha256: x.sha256, largura: x.largura, altura: x.altura, dono_id: dono });
      if (!ja) for (const v of ['g', 'm', 's']) await mandar(id, x[v].blob, v);
      guardarImagem(`arq-${id}-g`, x.g.blob); guardarImagem(`arq-${id}-m`, x.m.blob);
      return id;
    },
    url: (id, v) => imagemGuardada(`arq-${id}-${v}`, () => conteudo(id, v)),
  };
}
export function baixar(blob, nome) {
  const u = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: u, download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
// nome de arquivo: só o que qualquer sistema aceita
export const nomeArquivo = (...partes) => partes.filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) + '.pdf';
// abre já a aba (senão o navegador barra) e põe o PDF nela quando ficar pronto
export async function verPdf(gerar, nome, toque) {
  const aba = window.open('', '_blank');
  if (aba) aba.document.write('<title>Montando o PDF…</title><p style="font:14px sans-serif;margin:24px">Montando o PDF…</p>');
  try {
    const blob = await gerar();
    if (aba && !aba.closed) aba.location.replace(URL.createObjectURL(blob)); else baixar(blob, nome);
  } catch (e) { aba?.close(); toque('Não foi possível montar o PDF: ' + e.message); }
}

// ---------------------------------------------------------------- projetos, para o seletor de dados
export async function lerProjetos(api) {
  const copia = lerCopia('emissor:projetos');
  const nova = api('/api/v1/projetos?limite=200').then((r) => {
    if (r.status !== 200) return copia || [];
    const l = r.itens.map((p) => ({ id: p.id, nome: p.nome || p.nome_publico || p.codigo || 'Sem nome' })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    gravarCopia('emissor:projetos', l);
    return l;
  }).catch(() => copia || []);
  return copia || nova;
}
export const hoje = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
export const curta = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
