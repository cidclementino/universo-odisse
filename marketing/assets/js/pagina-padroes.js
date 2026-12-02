// Padrões (#/padroes): catálogo dos cards universais v2, só para consulta.
// Cada universal com todas as variantes, na combinação escolhida no topo. Medidas e estilos vivem em
// universais.js e card-v2.css; mudam no código, não aqui. (Os pins 2:3 seguem no sistema anterior.)

import { UNIVERSAIS, COMBINACOES, renderCardV2 } from './universais.js';
import { cabecalho, secao, segmentado, esc } from '/base/v2/componentes.js';

const EX = {
  titulo: 'Lorem ipsum dolor sit amet, consectetur.',
  corpo: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
  legenda: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
};
const EX_CAPA = { ...EX, titulo: 'Lorem ipsum dolor sit.' };
const PUB = { nucleo: 'arquitetos', titulo: 'Título', globais: { artefato: 'Código do artefato', codigo: '001' } };

const est = { cor: 'cor1' };
let raiz = null, ligado = false;

function desenhar() {
  const total = UNIVERSAIS.reduce((s, u) => s + u.variantes.length, 0);
  let n = 0;
  const cores = segmentado(Object.keys(COMBINACOES).map((k) => ({ id: k, rotulo: k.replace('cor', 'Cor ') })), est.cor, 'pd-cor', 'Combinação');
  const secoes = UNIVERSAIS.map((u) => secao({
    titulo: `${u.cod} · ${u.nome}`, n: u.variantes.length > 1 ? `${u.variantes.length} variantes` : null,
    corpo: `<p class="mk-cat-desc">${esc(u.desc)}</p><div class="mk-cat-fila">${u.variantes.map((v) => {
      const card = { modelo: u.id, variante: v.id, campos: {}, imgs: {} };
      const html = renderCardV2({ card, indice: n++, total, pub: { ...PUB, cor: est.cor }, modo: 'catalogo', exemplo: u.id === 'u01' ? EX_CAPA : EX });
      return `<figure class="mk-cat-peca"><div class="mk-cat-moldura">${html}</div><figcaption><b>${v.id}</b> · ${esc(v.nome)}</figcaption></figure>`;
    }).join('')}</div>`,
  })).join('');
  raiz.innerHTML = `<div class="mk-pagina">
    ${cabecalho('Padrões dos cards', 'Universais 3:4 · 1080 × 1440 · Coda e Public Sans', cores)}
    ${secoes}
  </div>`;
}

function ligar() {
  if (ligado) return;
  ligado = true;
  raiz.addEventListener('click', (e) => {
    const b = e.target.closest('[data-segmentado="pd-cor"]');
    if (!b) return;
    est.cor = b.dataset.valor;
    desenhar();
  });
}

export async function renderPadroes(el) {
  raiz = el;
  ligar();
  await document.fonts.ready;
  desenhar();
}
