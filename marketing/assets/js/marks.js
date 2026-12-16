// A mão dos cards: o avatar do Estúdio, lido da Marca (marca.odisse.com.br). Nenhum desenho fica guardado aqui.
// Vai no HTML como SVG (a exportação em JPG precisa dele dentro do card), na cor do texto (currentColor).
// O quadro do avatar é quadrado, com respiro; aqui aparece só a caixa do desenho (data-caixa), para a altura pedida ser a da mão.
// Nos Stories, o emblema é o avatar do núcleo da publicação (Arquitetos, Objetos, Elaia), lido do mesmo jeito.
const MARCA = 'https://marca.odisse.com.br/';
const MAE = 'mae';
const desenhos = new Map();  // núcleo (ou MAE) → { caixa, desenho }; null = núcleo sem avatar na Marca (vale a mão)
const lendo = new Map();
let marca = null;

async function pegar(c) {
  const r = await fetch(MARCA + c, { cache: 'no-cache', signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(r.status);
  return r;
}
function lerMarca() {
  marca ||= pegar('odisse.json').then((r) => r.json()).catch((e) => { marca = null; throw e; });
  return marca;
}

async function ler(id) {
  const d = await lerMarca();
  const n = d.nucleos.find((x) => (id === MAE ? x.marca_mae : x.id === id));
  const arquivo = n?.logos?.find((l) => l.atribuicao === 'avatar')?.arquivo;
  if (!arquivo && id !== MAE) { desenhos.set(id, null); return; }
  const svg = new DOMParser().parseFromString(await (await pegar(arquivo)).text(), 'image/svg+xml').documentElement;
  const num = (k) => (svg.getAttribute(k) || '').trim().split(/[\s,]+/).map(Number);
  const boa = (c) => c.length === 4 && c.every(Number.isFinite) && c[2] > 0 && c[3] > 0;
  const caixa = [num('data-caixa'), num('viewBox')].find(boa);
  if (svg.localName !== 'svg' || !caixa) throw new Error('avatar sem medidas');
  desenhos.set(id, { caixa, desenho: svg.innerHTML });
}

function lerUm(id) {
  if (desenhos.has(id)) return Promise.resolve();
  if (!lendo.has(id)) {
    lendo.set(id, ler(id).catch(() => { throw new Error(`Não foi possível ler ${id === MAE ? 'a mão' : 'o emblema do núcleo'} em marca.odisse.com.br. Tente de novo.`); })
      .finally(() => lendo.delete(id)));
  }
  return lendo.get(id);
}
/** Lê a mão da Marca, uma vez por visita. Se a Marca não responder, dá erro, e a próxima chamada tenta de novo. */
export const lerMao = () => lerUm(MAE);
/** Lê o emblema de um núcleo (o do Estúdio é a própria mão). */
export const lerEmblema = (nucleo) => Promise.all([lerMao(), nucleo ? lerUm(nucleo) : null]);

let serie = 0;
function desenhar(d, height, extra = '') {
  if (!d) return `<svg class="mark" ${extra} width="${(height * 0.6).toFixed(1)}" height="${height}" aria-hidden="true"></svg>`;
  const [, , l, a] = d.caixa;
  // os recortes (mask) são chamados por id: cada cópia na página ganha os seus
  const s = `-${++serie}`;
  const desenho = d.desenho.replace(/(\bid="|url\(#|href="#)([^")]+)/g, `$1$2${s}`);
  return `<svg class="mark" ${extra} viewBox="${d.caixa.join(' ')}" width="${((l / a) * height).toFixed(1)}" height="${height}" fill="currentColor" aria-hidden="true">${desenho}</svg>`;
}
export const mao = (height, extra = '') => desenhar(desenhos.get(MAE), height, extra);
/** Emblema do núcleo; sem avatar próprio na Marca, a mão. */
export const emblema = (nucleo, height) => desenhar(desenhos.has(nucleo) ? desenhos.get(nucleo) || desenhos.get(MAE) : null, height);
