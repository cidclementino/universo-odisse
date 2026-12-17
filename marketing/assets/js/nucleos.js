// Núcleos do Odisse: a lista, os nomes e as siglas vêm da Marca (odisse.json › nucleos). Núcleo criado ou renomeado em
// Universo › Marca aparece aqui na visita seguinte. Não definem cor nem desenho.
// Os quatro abaixo são só a reserva de quando a Marca não responde e não há cópia neste navegador; servem também para dar
// nome às publicações antigas de um núcleo que saiu da Marca (ele deixa de ser oferecido, mas não perde o nome).
import { lerMarca } from './marca.js';

/** id → { id, nome (sem "Odisse"), completo (como na Marca), sigla (minúscula: vai nos links dos pins) } */
export const NUCLEOS = {};
/** Os núcleos da Marca, na ordem dela. */
export const ORDEM_NUCLEOS = [];

const GUARDADO = 'marketing-nucleos';
const RESERVA = [['estudio', 'Odisse Estúdio', 'OE'], ['arquitetos', 'Odisse Arquitetos', 'OA'], ['objetos', 'Odisse Objetos', 'OO'], ['elaia', 'Odisse Elaia', 'EL']]
  .map(([id, nome, sigla]) => ({ id, nome, sigla }));

// As listas são as mesmas do começo ao fim (quem as importou vê a mudança).
function aplicar(lista) {
  for (const n of lista) NUCLEOS[n.id] = { id: n.id, nome: n.nome.replace(/^Odisse\s+(?=\S)/, ''), completo: n.nome, sigla: String(n.sigla || n.id.slice(0, 2)).toLowerCase() };
  ORDEM_NUCLEOS.splice(0, ORDEM_NUCLEOS.length, ...lista.map((n) => n.id));
}
aplicar(RESERVA);

/** Lê os núcleos da Marca; sem resposta, vale a última lista lida neste navegador. */
export async function carregarNucleos() {
  try {
    const lista = (await lerMarca()).nucleos.filter((n) => n.id && n.nome).map(({ id, nome, sigla }) => ({ id, nome, sigla }));
    if (!lista.length) return;
    aplicar(lista);
    try { localStorage.setItem(GUARDADO, JSON.stringify(lista)); } catch { /* sem cópia */ }
  } catch {
    try { const l = JSON.parse(localStorage.getItem(GUARDADO)); if (l?.length) aplicar(l); } catch { /* fica a reserva */ }
  }
}
