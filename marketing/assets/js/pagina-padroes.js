// Padrões (#/padroes): as combinações de cor e os estilos de texto dos cards (editáveis) e o catálogo dos
// universais (posts 3:4, stories 9:16 e pins 2:3). As edições aparecem na hora, nesta página; valem para todos os cards depois de
// "Salvar padrões" (padroes.js grava na nuvem). Saindo da página sem salvar, volta o gravado.

import {
  universaisDo, COMBINACOES, TEXTOS, CORES_FABRICA, TEXTOS_FABRICA, FAMILIAS, FAMILIA_NOME, PESOS_DA_FAMILIA,
  renderCardV2, aplicarPadroes,
} from './universais.js';
import { lerEmblema } from './marks.js';
import * as PD from './padroes.js';
import { cabecalho, secao, segmentado, acao, esc } from '/base/v2/componentes.js';

const EX = {
  titulo: 'Lorem ipsum dolor sit amet, consectetur.',
  corpo: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
  legenda: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
  link: 'Lorem ipsum dolor:', rotulo: 'Lorem ipsum', dado: 'Dolor sit amet',
};
const EX_CAPA = { ...EX, titulo: 'Lorem ipsum dolor sit.' };
const PUB = { nucleo: 'arquitetos', titulo: 'Título', globais: { artefato: 'Código do artefato', codigo: '001' } };

const est = { cor: 'cor1', formato: '3x4' };
let raiz = null, ligado = false, avisar = () => {};
/** Rascunho: os valores completos em edição. */
let rasc = null;
const doUso = () => ({ cores: structuredClone(COMBINACOES), textos: structuredClone(TEXTOS) });

// ---------------------------------------------------------------- cor: contraste (WCAG)
const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
const lin = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (hex) => { const [r, g, b] = rgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
function contraste(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
const nivel = (r) => (r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA em texto grande' : 'abaixo do mínimo');
const hexValido = (v) => /^#[0-9a-f]{6}$/i.test(v);

// ---------------------------------------------------------------- desenho
function combinacoes() {
  return `<div class="mk-pd2-cores">${Object.entries(rasc.cores).map(([k, c]) => {
    const r = contraste(c.fundo, c.tinta);
    const mudou = JSON.stringify(c) !== JSON.stringify(CORES_FABRICA[k]);
    const campoCor = (papel, rot) => `<label class="mk-pd2-cor"><span>${rot}</span>
        <input type="color" value="${c[papel]}" data-cor="${k}" data-papel="${papel}" aria-label="${rot} de ${esc(c.nome)}">
        <input type="text" value="${c[papel]}" data-cor="${k}" data-papel="${papel}" maxlength="7" spellcheck="false" aria-label="${rot} (hex) de ${esc(c.nome)}">
      </label>`;
    return `<article class="mk-pd2-comb">
      <div class="mk-pd2-amostra" style="background:${c.fundo};color:${c.tinta}">
        <b>Aa</b><span>Lorem ipsum dolor sit amet, consectetur adipiscing elit.</span><small>${k.replace('cor', 'Cor ')}</small>
      </div>
      <div class="mk-pd2-campos">
        <label class="mk-pd2-nome"><span>Nome</span><input type="text" value="${esc(c.nome)}" data-cor="${k}" data-papel="nome"></label>
        ${campoCor('fundo', 'Fundo')}
        ${campoCor('tinta', 'Texto')}
        <p class="mk-pd2-info">Contraste <b>${r.toFixed(1).replace('.', ',')}:1</b> · ${nivel(r)}<br>
          RGB ${rgb(c.fundo).join(', ')} / ${rgb(c.tinta).join(', ')}</p>
        ${mudou ? `<button type="button" class="mk-link" data-restaurar-cor="${k}">Voltar ao original</button>` : ''}
      </div>
    </article>`;
  }).join('')}</div>`;
}

function textos() {
  return `<div class="mk-pd2-textos">${['titulo1', 'titulo2', 'corpo', 'rotulo'].map((k) => {
    const t = rasc.textos[k];
    const mudou = JSON.stringify(t) !== JSON.stringify(TEXTOS_FABRICA[k]);
    const num = (campo, rot, passo, unid) => `<label class="mk-pd2-num"><span>${rot}</span>
        <span class="mk-pd2-num__in"><input type="number" step="${passo}" value="${t[campo]}" data-txt="${k}" data-campo="${campo}">${unid ? `<i>${unid}</i>` : ''}</span></label>`;
    const sel = (campo, rot, opcoes) => `<label class="mk-pd2-num"><span>${rot}</span>
        <select data-txt="${k}" data-campo="${campo}">${opcoes.map(([v, r]) => `<option value="${v}"${String(t[campo]) === String(v) ? ' selected' : ''}>${r}</option>`).join('')}</select></label>`;
    const amostra = k === 'rotulo' ? 'Odisse / Arquitetos / 4200101 / Vestiários VRV / 003' : k === 'corpo' ? EX.legenda : 'Lorem ipsum dolor';
    const escala = k === 'titulo1' ? 0.42 : k === 'titulo2' ? 0.6 : 0.75;
    const estilo = `font-family:${FAMILIAS[t.familia]};font-weight:${t.peso};font-size:${t.tamanho * escala}px;line-height:${t.entrelinha * escala}px;letter-spacing:${t.tracking}em;text-transform:${t.caixaAlta ? 'uppercase' : 'none'}`;
    return `<article class="mk-pd2-texto">
      <div class="mk-pd2-texto__cab"><b>${esc(t.nome)}</b><small>${esc(t.uso)} · ${FAMILIA_NOME[t.familia]} ${t.peso} · ${t.tamanho}/${t.entrelinha}</small>
        ${mudou ? `<button type="button" class="mk-link" data-restaurar-txt="${k}">Voltar ao original</button>` : ''}</div>
      <div class="mk-pd2-texto__amostra" style="${estilo}">${esc(amostra)}</div>
      <div class="mk-pd2-texto__campos">
        ${sel('familia', 'Família', Object.keys(FAMILIAS).map((f) => [f, FAMILIA_NOME[f]]))}
        ${sel('peso', 'Peso', PESOS_DA_FAMILIA[t.familia].map((p) => [p, p]))}
        ${num('tamanho', 'Corpo', 1, 'px')}
        ${num('entrelinha', 'Entrelinha', 1, 'px')}
        ${num('tracking', 'Tracking', 0.005, 'em')}
        ${sel('caixaAlta', 'Caixa', [['true', 'Alta'], ['false', 'Como digitado']])}
      </div>
    </article>`;
  }).join('')}</div>`;
}

function catalogo() {
  const lista = universaisDo(est.formato);
  const pub = { ...PUB, formato: est.formato };
  const total = lista.reduce((s, u) => s + u.variantes.length, 0);
  let n = 0;
  return lista.map((u) => `<div class="mk-cat-grupo"><h3 class="mk-cat-tit">${u.cod} · ${esc(u.nome)}${u.variantes.length > 1 ? ` <small>${u.variantes.length} variantes</small>` : ''}</h3>
    <p class="mk-cat-desc">${esc(u.desc)}</p><div class="mk-cat-fila">${u.variantes.map((v) => {
      const html = renderCardV2({ card: { modelo: u.id, variante: v.id, campos: {}, imgs: {} }, indice: n++, total, pub, modo: 'catalogo', cor: est.cor, exemplo: u.id === 'u01' || u.id === 's01' ? EX_CAPA : EX });
      return `<figure class="mk-cat-peca"><div class="mk-cat-moldura${{ pin: ' is-pin', '9x16': ' is-story' }[est.formato] || ''}">${html}</div><figcaption><b>${v.id}</b> · ${esc(v.nome)}</figcaption></figure>`;
    }).join('')}</div></div>`).join('');
}

function desenhar() {
  const pend = PD.pendente();
  const acoes = pend ? `<span class="mk-pd-acoes"><span class="mk-pd-pend">Alterações não salvas</span>${acao('Descartar', { dados: { 'pd-descartar': '1' } })}${acao('Salvar padrões', { principal: true, dados: { 'pd-salvar': '1' } })}</span>` : '';
  // dez combinações não cabem em Segmentados: as mesmas amostras do editor
  const cores = `<span class="v2-cores" role="group" aria-label="Combinação">${Object.entries(rasc.cores).map(([k, c]) =>
    `<button type="button" data-pd-cor="${k}" class="${est.cor === k ? 'ativo' : ''}" aria-pressed="${est.cor === k}" aria-label="${esc(c.nome)}" title="${esc(c.nome)}" style="--f:${c.fundo};--t:${c.tinta}"><b>Aa</b></button>`).join('')}</span>`;
  const formatos = segmentado([{ id: '3x4', rotulo: 'Posts 3:4' }, { id: '9x16', rotulo: 'Stories 9:16' }, { id: 'pin', rotulo: 'Pins 2:3' }], est.formato, 'pd-formato', 'Formato');
  const rolagem = raiz.scrollTop;
  raiz.innerHTML = `<div class="mk-pagina">
    ${cabecalho('Padrões dos cards', 'Combinações de cor, estilos de texto e universais · valem para todos os cards', acoes)}
    ${secao({ titulo: 'Combinações de cor', n: Object.keys(rasc.cores).length, corpo: `<p class="mk-cat-desc">Fundo e texto de cada combinação. O texto do card, o cabeçalho, os pontos e as duas cores do Diagrama saem daqui.</p>${combinacoes()}` })}
    ${secao({ titulo: 'Estilos de texto', n: 4, corpo: `<p class="mk-cat-desc">Os quatro estilos dos cards. As caixas de texto têm tamanho fixo: um corpo maior pode estourar a caixa (o editor marca em vermelho).</p>${textos()}` })}
    ${secao({ titulo: 'Universais', lado: `<span class="mk-pd2-filtros">${formatos}${cores}</span>`, corpo: catalogo() })}
  </div>`;
  raiz.scrollTop = rolagem;
}

/** Aplica o rascunho (prévia) e redesenha. */
let desenhando = false;
function mudar() {
  aplicarPadroes(rasc);
  if (desenhando) return; // o campo que perde o foco ao redesenhar dispara outro change
  desenhando = true;
  try { desenhar(); } finally { desenhando = false; }
}

function ligar() {
  if (ligado) return;
  ligado = true;
  raiz.addEventListener('click', async (e) => {
    const seg = e.target.closest('[data-segmentado]');
    const pc = e.target.closest('[data-pd-cor]');
    if (pc) { est.cor = pc.dataset.pdCor; desenhar(); return; }
    if (seg?.dataset.segmentado === 'pd-formato') { est.formato = seg.dataset.valor; desenhar(); return; }
    const rc = e.target.closest('[data-restaurar-cor]');
    if (rc) { rasc.cores[rc.dataset.restaurarCor] = structuredClone(CORES_FABRICA[rc.dataset.restaurarCor]); mudar(); return; }
    const rt = e.target.closest('[data-restaurar-txt]');
    if (rt) { rasc.textos[rt.dataset.restaurarTxt] = structuredClone(TEXTOS_FABRICA[rt.dataset.restaurarTxt]); mudar(); return; }
    if (e.target.closest('[data-pd-descartar]')) { PD.descartar(); rasc = doUso(); desenhar(); avisar('Alterações descartadas.'); return; }
    if (e.target.closest('[data-pd-salvar]')) {
      try { await PD.salvar(); desenhar(); avisar('Padrões salvos. Valem para todos os cards.'); } catch (err) { console.warn(err); avisar('Não foi possível salvar na nuvem.'); }
    }
  });
  // cores: o seletor de cor e o hex digitado; nome
  raiz.addEventListener('input', (e) => {
    const k = e.target.dataset.cor;
    if (!k) return;
    const papel = e.target.dataset.papel;
    const v = e.target.value.trim();
    if (papel === 'nome') { rasc.cores[k].nome = v || CORES_FABRICA[k].nome; aplicarPadroes(rasc); return; }
    const hex = v.startsWith('#') ? v : `#${v}`;
    if (!hexValido(hex)) return;
    rasc.cores[k][papel] = hex.toUpperCase();
    if (e.target.type === 'color') mudar();
  });
  raiz.addEventListener('change', (e) => {
    if (e.target.dataset.cor) { mudar(); return; }
    const k = e.target.dataset.txt;
    if (!k) return;
    const campo = e.target.dataset.campo;
    const t = rasc.textos[k];
    if (campo === 'familia') { t.familia = e.target.value; t.peso = PESOS_DA_FAMILIA[t.familia].includes(t.peso) ? t.peso : PESOS_DA_FAMILIA[t.familia][0]; }
    else if (campo === 'caixaAlta') t.caixaAlta = e.target.value === 'true';
    else if (campo === 'peso') t.peso = Number(e.target.value);
    else {
      const n = parseFloat(String(e.target.value).replace(',', '.'));
      if (Number.isNaN(n)) return;
      t[campo] = campo === 'tracking' ? Math.round(n * 1000) / 1000 : Math.max(1, Math.round(n));
    }
    mudar();
  });
  // saindo da página sem salvar, volta o gravado
  window.addEventListener('hashchange', () => {
    if (!location.hash.startsWith('#/padroes') && PD.pendente()) { PD.descartar(); rasc = null; }
  });
}

export async function renderPadroes(el, _sub = '', opc = {}) {
  raiz = el;
  avisar = opc.aviso || avisar;
  ligar();
  rasc = doUso();
  await Promise.all([document.fonts.ready, lerEmblema(PUB.nucleo).catch(() => {})]); // o emblema dos stories
  desenhar();
}
