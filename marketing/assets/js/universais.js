// Cards — os universais do Figma "publicações - padrão" (posts 3:4) e os pins 2:3.
// Cada universal tem variantes; cada variante é uma lista de peças em posição fixa no card (x, y, largura, altura).
// O núcleo é só um nome no cabeçalho; a cor vem de uma das combinações (CORES_FABRICA), escolhida card a card.
//
// Card: { id, modelo: 'u03', variante: 'C', cor: 'cor2', campos: { titulo, corpo, legenda }, imgs: { i1, i2… }, pin? }
// Publicação: { sistema: 2, formato: '3x4' | 'pin', nucleo, titulo, globais: { artefato, codigo, … }, cards: […] }
//
// Combinações e estilos de texto têm valores de fábrica aqui; os editados na página Padrões (padroes.js) entram por
// cima com aplicarPadroes(), que também gera o CSS de cores e textos (<style id="padroes-cards">).

import { esc } from '/base/v2/componentes.js';
import { mao } from './marks.js';
import { NUCLEOS } from './nucleos.js';

export const SISTEMA = 2;

/** Formatos: post 1080 × 1440; pin desenhado em 1080 × 1620 e exportado em 1000 × 1500. */
export const FORMATOS = {
  '3x4': { id: '3x4', nome: 'Post 3:4', larg: 1080, alt: 1440, canvas: [1080, 1440] },
  pin: { id: 'pin', nome: 'Pin 2:3', larg: 1000, alt: 1500, canvas: [1080, 1620] },
};

// ---------------------------------------------------------------------------
// Padrões: combinações de cor e estilos de texto (valores de fábrica)

export const CORES_FABRICA = {
  cor1: { nome: 'Branco', fundo: '#FBF8F1', tinta: '#141414' },
  cor2: { nome: 'Azul', fundo: '#204263', tinta: '#FBF8F1' },
  cor3: { nome: 'Bege', fundo: '#EBCF9E', tinta: '#192230' },
  cor4: { nome: 'Laranja', fundo: '#D57325', tinta: '#141414' },
  cor5: { nome: 'Amarelo', fundo: '#FFC921', tinta: '#141414' },
  cor6: { nome: 'Marrom', fundo: '#5A2617', tinta: '#FFC921' },
  cor7: { nome: 'Azul e azul-claro', fundo: '#204263', tinta: '#C1CCD7' },
  cor8: { nome: 'Azul-escuro', fundo: '#192230', tinta: '#C1CCD7' },
  cor9: { nome: 'Azul-claro', fundo: '#C1CCD7', tinta: '#204263' },
  cor10: { nome: 'Azul-odisse', fundo: '#5C6B79', tinta: '#FBF8F1' },
};
export const COR_PADRAO = 'cor1';

export const FAMILIAS = { coda: "'Coda', 'Arial Black', sans-serif", public: "'Public Sans', 'Helvetica Neue', Arial, sans-serif" };
export const FAMILIA_NOME = { coda: 'Coda', public: 'Public Sans' };
export const PESOS_DA_FAMILIA = { coda: [800], public: [400, 700] };

export const TEXTOS_FABRICA = {
  titulo1: { nome: 'Pub_título_001', uso: 'Título da capa (U-01).', familia: 'coda', peso: 800, tamanho: 125, entrelinha: 140, tracking: 0, caixaAlta: true },
  titulo2: { nome: 'Pub_título_002', uso: 'Títulos dos demais cards e dos pins.', familia: 'coda', peso: 800, tamanho: 75, entrelinha: 85, tracking: 0, caixaAlta: true },
  corpo: { nome: 'Pub_corpo', uso: 'Corpo e legendas.', familia: 'public', peso: 400, tamanho: 32, entrelinha: 38, tracking: 0, caixaAlta: false },
  rotulo: { nome: 'Pub_rótulo', uso: 'Cabeçalho (a contagem sai em negrito, 700).', familia: 'public', peso: 400, tamanho: 18, entrelinha: 21, tracking: 0, caixaAlta: true },
};

/** Valores em uso (fábrica + editados). Objetos mutáveis: aplicarPadroes() os atualiza no lugar. */
export const COMBINACOES = structuredClone(CORES_FABRICA);
export const TEXTOS = structuredClone(TEXTOS_FABRICA);

const SELETOR_TEXTO = {
  titulo1: '.card2 .c2-titulo.capa',
  titulo2: '.card2 .c2-titulo',
  corpo: '.card2 .c2-corpo, .card2 .c2-legenda',
  rotulo: '.card2 .c2-ident',
};

/** CSS das combinações e dos estilos de texto. */
export function cssDosPadroes() {
  const cores = Object.entries(COMBINACOES).map(([k, c]) => `.card2[data-cor="${k}"]{--fundo:${c.fundo};--tinta:${c.tinta}}`);
  const textos = ['titulo2', 'titulo1', 'corpo', 'rotulo'].map((k) => {
    const t = TEXTOS[k];
    return `${SELETOR_TEXTO[k]}{font-family:${FAMILIAS[t.familia] || FAMILIAS.public};font-weight:${t.peso};font-size:${t.tamanho}px;`
      + `line-height:${t.entrelinha}px;letter-spacing:${t.tracking}em;text-transform:${t.caixaAlta ? 'uppercase' : 'none'}}`;
  });
  return [...cores, ...textos].join('\n');
}

/** Aplica padrões editados ({ cores, textos }, só as diferenças) sobre a fábrica e reescreve o CSS. */
export function aplicarPadroes(p = {}) {
  for (const k of Object.keys(CORES_FABRICA)) COMBINACOES[k] = { ...CORES_FABRICA[k], ...(p.cores?.[k] || {}) };
  for (const k of Object.keys(TEXTOS_FABRICA)) TEXTOS[k] = { ...TEXTOS_FABRICA[k], ...(p.textos?.[k] || {}) };
  if (typeof document === 'undefined') return;
  let el = document.getElementById('padroes-cards');
  if (!el) { el = document.createElement('style'); el.id = 'padroes-cards'; document.head.appendChild(el); }
  el.textContent = cssDosPadroes();
}

// ---------------------------------------------------------------------------
// Peças: i = imagem · t = título · c = corpo · l = legenda
// Opções de texto: capa (Pub_título_001), meio / base (âncora vertical), centro (alinhamento)

const i = (x, y, w, h, o = {}) => ({ k: 'i', x, y, w, h, ...o });
const t = (x, y, w, h, o = {}) => ({ k: 't', x, y, w, h, ...o });
const c = (x, y, w, h, o = {}) => ({ k: 'c', x, y, w, h, ...o });
const l = (x, y, w, h, o = {}) => ({ k: 'l', x, y, w, h, ...o });

/** U-05 D · Prancha: três colunas irregulares, alinhadas pelo topo. */
const PRANCHA = [
  [20, 70, 420, 320], [460, 70, 200, 260], [760, 70, 300, 200],
  [20, 430, 210, 190], [460, 400, 200, 240], [760, 310, 300, 370],
  [20, 740, 330, 220], [370, 740, 300, 220], [690, 740, 370, 220],
  [20, 1030, 270, 210], [460, 1030, 170, 210], [760, 1030, 300, 210],
].map(([x, y, w, h]) => i(x, y, w, h));

/** U-05 E · Grade: 5 colunas de 192 px, 19 quadrados (a última fila incompleta). */
const GRADE = Array.from({ length: 19 }, (_, k) => i(20 + (k % 5) * 212, 70 + Math.floor(k / 5) * 243, 192, 192));

/** Posts 3:4. */
export const UNIVERSAIS = [
  { id: 'u01', cod: 'U-01', nome: 'Capa', desc: 'Título no topo, imagem no meio e legenda na base.', variantes: [
    { id: 'A', nome: 'Título · imagem · legenda', pecas: [t(20, 80, 1040, 260, { capa: true }), i(20, 370, 1040, 950), l(20, 1340, 1040, 80)] },
  ] },
  { id: 'u02', cod: 'U-02', nome: 'Pôster', desc: 'Imagem de borda a borda, sem cabeçalho.', variantes: [
    { id: 'A', nome: 'Imagem plena', semCab: true, pecas: [i(0, 0, 1080, 1440)] },
  ] },
  { id: 'u03', cod: 'U-03', nome: 'Imagem', desc: 'Uma imagem a partir do topo do conteúdo (x 20, y 70), em sete formatos.', variantes: [
    { id: 'A', nome: '1040 × 1350', pecas: [i(20, 70, 1040, 1350)] },
    { id: 'B', nome: '1040 × 1180', pecas: [i(20, 70, 1040, 1180)] },
    { id: 'C', nome: '1040 × 980', pecas: [i(20, 70, 1040, 980)] },
    { id: 'D', nome: '1040 × 780', pecas: [i(20, 70, 1040, 780)] },
    { id: 'E', nome: '1040 × 580', pecas: [i(20, 70, 1040, 580)] },
    { id: 'F', nome: '750 × 990', pecas: [i(20, 70, 750, 990)] },
    { id: 'G', nome: '600 × 790', pecas: [i(20, 70, 600, 790)] },
  ] },
  { id: 'u04', cod: 'U-04', nome: 'Imagem + texto', desc: 'Os formatos do U-03 com texto 20 px abaixo da imagem, até a base.', variantes: [
    { id: 'A', nome: '1040 × 1180', pecas: [i(20, 70, 1040, 1180), c(20, 1270, 1040, 150)] },
    { id: 'B', nome: '1040 × 980', pecas: [i(20, 70, 1040, 980), c(20, 1070, 1040, 350)] },
    { id: 'C', nome: '1040 × 780', pecas: [i(20, 70, 1040, 780), c(20, 870, 1040, 550)] },
    { id: 'D', nome: '1040 × 580', pecas: [i(20, 70, 1040, 580), c(20, 670, 1040, 750)] },
    { id: 'E', nome: '750 × 990', pecas: [i(20, 70, 750, 990), c(20, 1080, 1040, 340)] },
    { id: 'F', nome: '600 × 790', pecas: [i(20, 70, 600, 790), c(20, 880, 1040, 540)] },
  ] },
  { id: 'u05', cod: 'U-05', nome: 'Imagens agrupadas', desc: 'Várias imagens alinhadas pelo topo; a sobra fica na base.', variantes: [
    { id: 'A', nome: 'Duas empilhadas', pecas: [i(20, 70, 1040, 660), i(20, 750, 1040, 670)] },
    { id: 'B', nome: 'Três, pelo topo', pecas: [i(540, 70, 520, 680), i(20, 70, 500, 530), i(250, 710, 270, 260)] },
    { id: 'C', nome: 'Três, em escada', pecas: [i(20, 70, 1040, 560), i(20, 750, 570, 600), i(680, 720, 310, 390)] },
    { id: 'D', nome: 'Prancha (12)', pecas: PRANCHA },
    { id: 'E', nome: 'Grade (19)', pecas: GRADE },
  ] },
  { id: 'u06', cod: 'U-06', nome: 'Imagens agrupadas + texto', desc: 'As disposições do U-05 com texto de lado a lado.', variantes: [
    { id: 'A', nome: 'Dupla · texto entre as imagens', pecas: [i(20, 70, 1040, 560), c(20, 650, 1040, 190), i(20, 860, 1040, 560)] },
    { id: 'B', nome: 'Três, pelo topo · texto na base', pecas: [i(540, 70, 520, 680), i(20, 70, 500, 530), i(250, 710, 270, 260), c(20, 990, 1040, 430)] },
    { id: 'C', nome: 'Escada · texto entre as faixas', pecas: [i(20, 70, 1040, 560), c(20, 650, 1040, 76), i(20, 776, 570, 600), i(680, 746, 310, 390)] },
    { id: 'D', nome: 'Prancha · texto na base', pecas: [...PRANCHA, c(20, 1260, 1040, 160)] },
    { id: 'E', nome: 'Grade · texto na base', pecas: [...GRADE, c(20, 1011, 1040, 409)] },
  ] },
  { id: 'u07', cod: 'U-07', nome: 'Diagrama', desc: 'Imagem inteira, sem corte, em duas cores da combinação; legenda centralizada na base.', variantes: [
    { id: 'A', nome: 'Diagrama + legenda', pecas: [i(20, 100, 1040, 1240, { diagrama: true }), l(20, 1350, 1040, 70, { centro: true })] },
  ] },
  { id: 'u08', cod: 'U-08', nome: 'Texto', desc: 'Corpo corrido, ou título centrado na caixa 70–690 com o corpo a partir de 690.', variantes: [
    { id: 'A', nome: 'Corpo', pecas: [c(20, 70, 1040, 1350)] },
    { id: 'B', nome: 'Título + corpo', pecas: [t(20, 70, 1040, 620, { meio: true }), c(20, 690, 1040, 730)] },
  ] },
  { id: 'u09', cod: 'U-09', nome: 'Texto-chamada', desc: 'Só o título, assentado na base.', variantes: [
    { id: 'A', nome: 'Chamada', pecas: [t(20, 70, 1040, 1350, { base: true })] },
  ] },
  { id: 'u10', cod: 'U-10', nome: 'Texto + imagem', desc: 'Texto no topo, imagem fixa na base.', variantes: [
    { id: 'A', nome: 'Título + imagem', pecas: [t(20, 70, 1040, 620, { meio: true }), i(20, 690, 1040, 730)] },
    { id: 'B', nome: 'Título + corpo + imagem', pecas: [t(20, 100, 1040, 180), c(20, 320, 1040, 220), i(20, 540, 1040, 880)] },
  ] },
  { id: 'u11', cod: 'U-11', nome: 'Imagem centralizada', desc: 'Imagem de 620 px no eixo do card e corpo centralizado abaixo.', variantes: [
    { id: 'A', nome: '620 × 620', pecas: [i(230, 250, 620, 620), c(20, 950, 1040, 220, { centro: true })] },
    { id: 'B', nome: '620 × 900', pecas: [i(230, 250, 620, 900), c(20, 1230, 1040, 190, { centro: true })] },
  ] },
];

/** Pins 2:3 (canvas 1080 × 1620; conteúdo de y 70 a 1600). Sem contagem no cabeçalho: cada pin circula sozinho. */
export const PINS = [
  { id: 'p01', cod: 'P-01', nome: 'Pôster', desc: 'Imagem de borda a borda, sem cabeçalho.', variantes: [
    { id: 'A', nome: 'Imagem plena', semCab: true, pecas: [i(0, 0, 1080, 1620)] },
  ] },
  { id: 'p02', cod: 'P-02', nome: 'Imagem', desc: 'Imagem a partir do topo do conteúdo, com o cabeçalho.', variantes: [
    { id: 'A', nome: '1040 × 1530', pecas: [i(20, 70, 1040, 1530)] },
    { id: 'B', nome: '1040 × 1350', pecas: [i(20, 70, 1040, 1350)] },
  ] },
  { id: 'p03', cod: 'P-03', nome: 'Título + imagem', desc: 'Título (até três linhas) no topo e a imagem até a base.', variantes: [
    { id: 'A', nome: 'Título · imagem', pecas: [t(20, 70, 1040, 260), i(20, 350, 1040, 1250)] },
  ] },
  { id: 'p04', cod: 'P-04', nome: 'Imagem + legenda', desc: 'Imagem a partir do topo e legenda na base.', variantes: [
    { id: 'A', nome: 'Imagem · legenda', pecas: [i(20, 70, 1040, 1400), l(20, 1490, 1040, 110)] },
  ] },
];

export const UNIV_POR_ID = Object.fromEntries([...UNIVERSAIS, ...PINS].map((u) => [u.id, u]));
export const universaisDo = (formato) => (formato === 'pin' ? PINS : UNIVERSAIS);

/** Publicação nova: posts com Capa e Texto; pins com um pôster. O resto entra pelo +. */
export const SEQUENCIA = { '3x4': [['u01', 'A'], ['u08', 'A']], pin: [['p01', 'A']] };
/** Card novo pelo +. */
export const CARD_NOVO = { '3x4': ['u03', 'A'], pin: ['p02', 'A'] };

/** Textos de exemplo (aparecem como sugestão nos campos vazios). */
export const EXEMPLO = {
  titulo: 'Título do card',
  capa: 'Título da capa.',
  corpo: 'Texto do card.',
  legenda: 'Legenda da imagem.',
};

// ---------------------------------------------------------------------------

export const ehV2 = (p) => p?.sistema === SISTEMA;
export const formatoDaPub = (p) => p?.formato || '3x4';
export const ehPin = (p) => formatoDaPub(p) === 'pin';

export const universalDe = (card) => UNIV_POR_ID[card?.modelo] || UNIVERSAIS[0];
export function varianteDe(card) {
  const u = universalDe(card);
  return u.variantes.find((v) => v.id === card?.variante) || u.variantes[0];
}
/** Código para o painel e as métricas: U-03 C (a variante só quando há mais de uma). */
export function codigoV2(card) {
  const u = universalDe(card);
  return u.variantes.length > 1 ? `${u.cod} ${varianteDe(card).id}` : u.cod;
}
/** Combinação do card (publicações das primeiras versões guardavam uma cor só, na publicação). */
export const corDe = (card, pub) => (COMBINACOES[card?.cor] ? card.cor : COMBINACOES[pub?.cor] ? pub.cor : COR_PADRAO);

/** Card novo (campos vazios: os textos de exemplo aparecem só como sugestão no editor). */
export const cardV2 = (id, modelo = 'u03', variante = 'A', cor = COR_PADRAO) => ({ id, modelo, variante, cor, campos: {}, imgs: {} });

/** Nome dos arquivos: título + código da publicação (Vestiários VRV 003). */
export function nomeV2(p) {
  const base = [p?.titulo, p?.globais?.codigo].map((x) => String(x ?? '').trim()).filter(Boolean).join(' ');
  return base.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || 'Publicação';
}

/** Chave de cada peça: imagens i1, i2…; textos titulo, corpo, legenda. */
function chaves(pecas) {
  let n = 0;
  return pecas.map((p) => (p.k === 'i' ? `i${++n}` : p.k === 't' ? 'titulo' : p.k === 'c' ? 'corpo' : 'legenda'));
}
/** Áreas de imagem da variante: [[chave, rótulo]]. */
export function slotsV2(card) {
  const ks = chaves(varianteDe(card).pecas).filter((k) => k.startsWith('i'));
  return ks.map((k, n) => [k, ks.length > 1 ? `Imagem ${n + 1}` : 'Imagem']);
}

/** Duas cores do Diagrama (escuros → tinta, claros → fundo), no formato do tratar() de imaging.js. */
export function tratamentoDiagrama(cor) {
  const c = COMBINACOES[cor] || COMBINACOES[COR_PADRAO];
  return { paradas: [c.tinta, c.fundo] };
}
/** O card tem diagrama? (a imagem precisa do tratamento de duas cores) */
export const temDiagrama = (card) => varianteDe(card).pecas.some((p) => p.diagrama);

// ---------------------------------------------------------------------------
// Desenho

const pos = (p) => `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px;`;
const pad3 = (n) => String(n).padStart(3, '0');
const SETA = '<svg class="c2-seta" viewBox="0 0 16 10" width="16" height="10" aria-hidden="true"><path d="M0 5h14.5M10.5 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';

/** Cabeçalho: mão (avatar do Estúdio) + ODISSE / NÚCLEO / ARTEFATO / TÍTULO / CÓDIGO / P001 — 008 →
 *  No último card a seta gira 180°; com um card só, não há seta. Nos pins não há contagem. */
function cabecalho(pub, indice, total) {
  const g = pub?.globais || {};
  const nuc = NUCLEOS[pub?.nucleo]?.nome || '';
  const partes = ['Odisse', nuc, g.artefato, pub?.titulo, g.codigo].map((x) => String(x ?? '').trim()).filter(Boolean).map(esc);
  let txt = partes.join(' / ');
  if (!ehPin(pub)) {
    const seta = total <= 1 ? '' : SETA.replace('c2-seta', indice === total - 1 ? 'c2-seta volta' : 'c2-seta');
    txt += ` / <b>P${pad3(indice + 1)} — ${pad3(total)}${seta}</b>`;
  }
  return `<div class="c2-cab">${mao(30)}<div class="c2-ident">${txt}</div></div>`;
}

function imagem(p, chave, card, opc) {
  const im = card.imgs?.[chave];
  const cls = `slot c2-img${p.diagrama ? ' contain' : ''}`;
  const pontos = p.diagrama ? '' : '<i class="c2-p a"></i><i class="c2-p b"></i><i class="c2-p c"></i><i class="c2-p d"></i>';
  const src = im && (im.ref || im.src) ? opc.fonteImagem?.(card, chave) : null;
  const base = `class="${cls}" style="${pos(p)}" data-slot="${chave}"`;
  if (src) {
    const ox = im.x ?? 50, oy = im.y ?? 50, z = im.z ?? 1;
    return `<div ${base}><img src="${src}" alt="" draggable="false" style="object-position:${ox}% ${oy}%;transform-origin:${ox}% ${oy}%;transform:scale(${z})">${pontos}</div>`;
  }
  if (opc.modo === 'exportar' && p.diagrama) return '';
  const rot = opc.modo === 'editar' ? '<span class="c2-vazio">+ Imagem</span>' : '';
  return `<div ${base} data-vazio="1">${rot}${pontos}</div>`;
}

function texto(p, chave, card, opc) {
  const cls = [
    'c2-txt', p.k === 't' ? 'c2-titulo' : p.k === 'c' ? 'c2-corpo' : 'c2-legenda',
    p.capa ? 'capa' : '', p.base ? 'base' : '', p.meio ? 'meio' : '', p.centro ? 'centro' : '',
  ].filter(Boolean).join(' ');
  const valor = card.campos?.[chave] ?? '';
  if (!valor && opc.modo !== 'editar') return opc.modo === 'catalogo' ? `<div class="${cls}" style="${pos(p)}"><div>${esc(opc.exemplo?.[chave] || '')}</div></div>` : '';
  const ph = esc(p.capa ? EXEMPLO.capa : EXEMPLO[chave]);
  const edit = opc.modo === 'editar' ? ` contenteditable="true" spellcheck="true" data-campo="${chave}" data-ph="${ph}"` : '';
  return `<div class="${cls}" style="${pos(p)}" data-txt><div${edit}>${valor}</div></div>`;
}

/**
 * Card inteiro (o elemento .card2).
 * opc: { card, indice, total, pub, modo: 'editar' | 'exportar' | 'miniatura' | 'catalogo', fonteImagem, exemplo, cor }
 */
export function renderCardV2(opc) {
  const { card, indice = 0, total = 1, pub } = opc;
  const v = varianteDe(card);
  const ks = chaves(v.pecas);
  const pecas = v.pecas.map((p, n) => (p.k === 'i' ? imagem(p, ks[n], card, opc) : texto(p, ks[n], card, opc))).join('');
  const cab = v.semCab ? '' : cabecalho(pub, indice, total);
  const cls = ['card2', ehPin(pub) ? 'pin' : '', opc.modo === 'editar' ? 'editar' : ''].filter(Boolean).join(' ');
  return `<div class="${cls}" data-cor="${opc.cor || corDe(card, pub)}">${pecas}${cab}</div>`;
}

/** Editor: marca as caixas de texto cujo conteúdo passa da altura da caixa (o corpo não se ajusta sozinho). */
export function conferirTextos(raiz) {
  raiz?.querySelectorAll('.card2 .c2-txt').forEach((el) => {
    const miolo = el.firstElementChild;
    el.classList.toggle('estoura', !!miolo && miolo.scrollHeight > el.clientHeight + 1);
  });
}

/** Esquema da variante: imagens cheias, textos em linhas (o card reduzido). */
export function esquemaV2(v, alt = 1440) {
  const pecas = v.pecas.map((p) => {
    if (p.k === 'i') return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" class="e-img"/>`;
    const h = p.k === 't' ? 64 : 30, passo = p.k === 't' ? 100 : 56;
    const n = Math.max(1, Math.min(p.k === 't' ? 2 : 3, Math.floor(p.h / passo)));
    const y0 = p.base ? p.y + p.h - n * passo : p.meio ? p.y + (p.h - n * passo) / 2 : p.y;
    return Array.from({ length: n }, (_, j) => {
      const w = p.w * (j === n - 1 ? 0.6 : 1);
      const x = p.centro ? p.x + (p.w - w) / 2 : p.x;
      return `<rect x="${x}" y="${y0 + j * passo}" width="${w}" height="${h}" rx="6" class="e-txt"/>`;
    }).join('');
  }).join('');
  return `<svg viewBox="0 0 1080 ${alt}" aria-hidden="true">${v.semCab ? '' : '<rect x="20" y="22" width="40" height="26" rx="4" class="e-txt"/>'}${pecas}</svg>`;
}
