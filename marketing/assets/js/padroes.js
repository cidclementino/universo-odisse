// Padrões dos cards editados na página Padrões (#/padroes): combinações de cor e estilos de texto.
// Guardados na nuvem (`cfg:padroes-cards`, { versao: 2, cores, textos }, só a diferença para a fábrica) e numa
// cópia neste navegador (IndexedDB `meta/padroes-cards`). Valem para todos os cards, inclusive os já existentes.

import * as local from './store.js';
import * as nuvem from './nuvem.js';
import { CORES_FABRICA, TEXTOS_FABRICA, COMBINACOES, TEXTOS, aplicarPadroes } from './universais.js';

const CHAVE = 'padroes-cards';
const VERSAO = 2;
let gravado = { versao: VERSAO, cores: {}, textos: {} };

const valido = (p) => p?.versao === VERSAO;

/** Só o que difere da fábrica. */
function diferenca() {
  const out = { versao: VERSAO, cores: {}, textos: {} };
  for (const [k, c] of Object.entries(COMBINACOES)) {
    const d = Object.fromEntries(Object.entries(c).filter(([a, v]) => v !== CORES_FABRICA[k][a]));
    if (Object.keys(d).length) out.cores[k] = d;
  }
  for (const [k, t] of Object.entries(TEXTOS)) {
    const d = Object.fromEntries(Object.entries(t).filter(([a, v]) => v !== TEXTOS_FABRICA[k][a]));
    if (Object.keys(d).length) out.textos[k] = d;
  }
  return out;
}

/** Ao abrir: a cópia deste navegador na hora; a da nuvem por baixo. Devolve true se a da nuvem mudou algo. */
export async function carregarPadroes() {
  const l = await local.lerMeta(CHAVE).catch(() => null);
  if (valido(l)) gravado = l;
  aplicarPadroes(gravado);
}
export async function atualizarDaNuvem() {
  try {
    const n = await nuvem.lerConfig(CHAVE);
    if (!valido(n) || JSON.stringify(n) === JSON.stringify(gravado)) return false;
    gravado = n;
    await local.gravarMeta(CHAVE, n);
    aplicarPadroes(gravado);
    return true;
  } catch { return false; }
}

/** Mostra uma edição sem gravar (a página Padrões chama a cada mudança). */
export function previsualizar(p) { aplicarPadroes(p); }
/** O estado em edição, a partir do que está aplicado. */
export const emUso = () => diferenca();
/** Há diferença entre o aplicado e o gravado? */
export const pendente = () => JSON.stringify(diferenca()) !== JSON.stringify(gravado);

export async function salvar() {
  const d = diferenca();
  await nuvem.gravarConfig(CHAVE, d);
  gravado = d;
  await local.gravarMeta(CHAVE, d);
}
/** Volta ao gravado. */
export function descartar() { aplicarPadroes(gravado); }
