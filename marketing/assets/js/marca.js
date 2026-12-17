// A Marca (marca.odisse.com.br): odisse.json, lido uma vez por visita. Dele saem a mão (marks.js) e os núcleos (nucleos.js).
const MARCA = 'https://marca.odisse.com.br/';
let lendo = null;

export async function pegar(caminho) {
  const r = await fetch(MARCA + caminho, { cache: 'no-cache', signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(r.status);
  return r;
}
/** O odisse.json. Se a Marca não responder, dá erro, e a próxima chamada tenta de novo. */
export function lerMarca() {
  lendo ||= pegar('odisse.json').then((r) => r.json()).catch((e) => { lendo = null; throw e; });
  return lendo;
}
