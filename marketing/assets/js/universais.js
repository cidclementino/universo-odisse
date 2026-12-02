// Cards v2 (3:4) — os universais do Figma "publicações - padrão".
// Cada universal tem variantes; cada variante é uma lista de peças em posição fixa no card 1080 × 1440
// (x, y, largura, altura). Não há véu, carimbo, selo nem cor por núcleo: o núcleo é só um nome no cabeçalho
// e a cor vem de uma das 6 combinações (da publicação ou do card).
//
// Card v2: { id, modelo: 'u03', variante: 'C', cor?: 'cor2', campos: { titulo, corpo, legenda }, imgs: { i1, i2… } }
// Publicação v2: { sistema: 2, nucleo, titulo, cor: 'cor1', globais: { artefato, codigo }, cards: […] }

import { mark } from './marks.js';
import { NUCLEOS } from './nucleos.js';

export const SISTEMA = 2;

/** Combinações fundo / tinta. */
export const COMBINACOES = {
  cor1: { fundo: '#FBF8F1', tinta: '#202020' },
  cor2: { fundo: '#1F4A73', tinta: '#FBF8F1' },
  cor3: { fundo: '#EBCF9E', tinta: '#1C2130' },
  cor4: { fundo: '#D9772B', tinta: '#FBF8F1' },
  cor5: { fundo: '#F5B841', tinta: '#5A2617' },
  cor6: { fundo: '#5A2617', tinta: '#F5B841' },
};
export const COR_PADRAO = 'cor1';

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

export const UNIV_POR_ID = Object.fromEntries(UNIVERSAIS.map((u) => [u.id, u]));

/** Publicação nova: Capa e Texto; o resto entra pelo +. */
export const SEQUENCIA = [['u01', 'A'], ['u08', 'A']];

/** Textos de exemplo (aparecem como sugestão nos campos vazios). */
export const EXEMPLO = {
  titulo: 'Título do card',
  capa: 'Título da capa.',
  corpo: 'Texto do card.',
  legenda: 'Legenda da imagem.',
};

// ---------------------------------------------------------------------------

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
/** Combinação do card: a dele, ou a da publicação. */
export const corDe = (card, pub) => (COMBINACOES[card?.cor] ? card.cor : COMBINACOES[pub?.cor] ? pub.cor : COR_PADRAO);

/** Chave de cada peça: imagens i1, i2…; textos titulo, corpo, legenda. */
function chaves(pecas) {
  let n = 0;
  return pecas.map((p) => (p.k === 'i' ? `i${++n}` : p.k === 't' ? 'titulo' : p.k === 'c' ? 'corpo' : 'legenda'));
}
/** Áreas de imagem da variante: [[chave, rótulo]]. */
export function slotsV2(card) {
  const pecas = varianteDe(card).pecas;
  const ks = chaves(pecas);
  const imgs = ks.filter((k) => k.startsWith('i'));
  return imgs.map((k, n) => [k, imgs.length > 1 ? `Imagem ${n + 1}` : 'Imagem']);
}
/** Textos da variante, na ordem: ['titulo', 'corpo']. */
export const textosV2 = (card) => chaves(varianteDe(card).pecas).filter((k) => !k.startsWith('i'));

/** Duas cores do Diagrama (escuros → tinta, claros → fundo), no formato do tratar() de imaging.js. */
export function tratamentoDiagrama(cor) {
  const c = COMBINACOES[cor] || COMBINACOES[COR_PADRAO];
  return { tipo: 'duotone', paradas: [c.tinta, c.fundo], grao: 0, difusao: 0 };
}
/** Publicação no sistema v2? */
export const ehV2 = (p) => p?.sistema === SISTEMA;
/** Card novo (campos vazios: os textos de exemplo aparecem só como sugestão no editor). */
export const cardV2 = (id, modelo = 'u03', variante = 'A') => ({ id, modelo, variante, campos: {}, imgs: {} });
/** Nome dos arquivos: título + código da publicação (Vestiários VRV 003). */
export function nomeV2(p) {
  const base = [p?.titulo, p?.globais?.codigo].map((x) => String(x ?? '').trim()).filter(Boolean).join(' ');
  return base.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || 'Publicação';
}
/** O card tem diagrama? (a imagem precisa do tratamento de duas cores) */
export const temDiagrama = (card) => varianteDe(card).pecas.some((p) => p.diagrama);

// ---------------------------------------------------------------------------
// Desenho

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const pos = (p) => `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px;`;
const pad3 = (n) => String(n).padStart(3, '0');
const SETA = '<svg class="c2-seta" viewBox="0 0 16 10" width="16" height="10" aria-hidden="true"><path d="M0 5h14.5M10.5 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';

/** Cabeçalho: mão (Estúdio 02) + ODISSE / NÚCLEO / ARTEFATO / TÍTULO / CÓDIGO / P001 — 008 →
 *  No último card a seta gira 180°. */
function cabecalho(pub, indice, total) {
  const g = pub?.globais || {};
  const nuc = NUCLEOS[pub?.nucleo]?.nome || '';
  const partes = ['Odisse', nuc, g.artefato, pub?.titulo ?? g.titulo, g.codigo].map((x) => String(x ?? '').trim()).filter(Boolean).map(esc);
  const ultimo = indice === total - 1;
  const conta = `<b>P${pad3(indice + 1)} — ${pad3(total)}${SETA.replace('c2-seta', ultimo ? 'c2-seta volta' : 'c2-seta')}</b>`;
  return `<div class="c2-cab">${mark('mao', 30)}<div class="c2-ident">${partes.join(' / ')} / ${conta}</div></div>`;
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
  const rot = opc.modo === 'editar' ? `<span class="c2-vazio">+ Imagem</span>` : '';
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
 * Card v2 inteiro (o elemento .card2).
 * opc: { card, indice, total, pub, modo: 'editar' | 'exportar' | 'miniatura' | 'catalogo', fonteImagem, exemplo }
 */
export function renderCardV2(opc) {
  const { card, indice = 0, total = 1, pub } = opc;
  const v = varianteDe(card);
  const ks = chaves(v.pecas);
  const pecas = v.pecas.map((p, n) => (p.k === 'i' ? imagem(p, ks[n], card, opc) : texto(p, ks[n], card, opc))).join('');
  const cab = v.semCab ? '' : cabecalho(pub, indice, total);
  return `<div class="card2${opc.modo === 'editar' ? ' editar' : ''}" data-cor="${corDe(card, pub)}">${pecas}${cab}</div>`;
}

/** Editor: marca as caixas de texto cujo conteúdo passa da altura da caixa (o corpo não se ajusta sozinho). */
export function conferirTextos(raiz) {
  raiz.querySelectorAll('.card2 .c2-txt').forEach((el) => {
    const miolo = el.firstElementChild;
    el.classList.toggle('estoura', !!miolo && miolo.scrollHeight > el.clientHeight + 1);
  });
}
