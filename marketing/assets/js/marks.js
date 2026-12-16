// A mão dos cards: o avatar do Estúdio, lido da Marca (marca.odisse.com.br). Nenhum desenho fica guardado aqui.
// Vai no HTML como SVG (a exportação em JPG precisa dele dentro do card), na cor do texto (currentColor).
// O quadro do avatar é quadrado, com respiro; aqui aparece só a caixa do desenho (data-caixa), para a altura pedida ser a da mão.
const MARCA = 'https://marca.odisse.com.br/';
let MAO = null, lendo = null;

async function ler() {
  const pegar = async (c) => { const r = await fetch(MARCA + c, { cache: 'no-cache', signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(r.status); return r; };
  const d = await (await pegar('odisse.json')).json();
  const { arquivo } = d.nucleos.find((n) => n.marca_mae).logos.find((l) => l.atribuicao === 'avatar');
  const svg = new DOMParser().parseFromString(await (await pegar(arquivo)).text(), 'image/svg+xml').documentElement;
  const num = (k) => (svg.getAttribute(k) || '').trim().split(/[\s,]+/).map(Number);
  const boa = (c) => c.length === 4 && c.every(Number.isFinite) && c[2] > 0 && c[3] > 0;
  const caixa = [num('data-caixa'), num('viewBox')].find(boa);
  if (svg.localName !== 'svg' || !caixa) throw new Error('avatar sem medidas');
  MAO = { caixa, desenho: svg.innerHTML };
}

/** Lê a mão da Marca, uma vez por visita. Se a Marca não responder, dá erro, e a próxima chamada tenta de novo. */
export function lerMao() {
  if (MAO) return Promise.resolve();
  lendo ||= ler().catch(() => { throw new Error('Não foi possível ler a mão em marca.odisse.com.br. Tente de novo.'); }).finally(() => { lendo = null; });
  return lendo;
}

export function mao(height, extra = '') {
  if (!MAO) return `<svg class="mark" ${extra} width="${(height * 0.6).toFixed(1)}" height="${height}" aria-hidden="true"></svg>`;
  const [, , l, a] = MAO.caixa;
  return `<svg class="mark" ${extra} viewBox="${MAO.caixa.join(' ')}" width="${((l / a) * height).toFixed(1)}" height="${height}" fill="currentColor" aria-hidden="true">${MAO.desenho}</svg>`;
}
