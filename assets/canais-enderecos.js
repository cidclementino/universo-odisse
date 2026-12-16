// Endereços dos canais (Perfil › Canais): regras puras, sem rede nem DOM; teste em worker/testes/canais.test.mjs.
// O odisse.json da marca guarda sempre o endereço completo. Aqui ele vira @usuário para mostrar e editar, e volta.

// chave no odisse.json -> nome, descrição padrão, começo e fim do endereço, como ler o usuário e o domínio
export const REDES = {
  instagram: { nome: 'Instagram', descricao: 'Projetos, objetos e bastidores', antes: 'https://www.instagram.com/', depois: '/', usuario: /instagram\.com\/(?!(?:p|reels?|stories|explore)\/)([^/?#]+)/i, dominio: /(^|\.)instagram\.com$/ },
  tiktok: { nome: 'TikTok', descricao: 'Vídeos curtos', antes: 'https://www.tiktok.com/@', usuario: /tiktok\.com\/@([^/?#]+)/i, dominio: /(^|\.)tiktok\.com$/ },
  youtube: { nome: 'YouTube', descricao: 'Vídeos e podcast', antes: 'https://www.youtube.com/@', usuario: /youtube\.com\/@([^/?#]+)/i, dominio: /(^|\.)(youtube\.com|youtu\.be)$/ },
  substack: { nome: 'Substack', descricao: 'Elaia: ensaios e podcast', antes: 'https://', depois: '.substack.com/', usuario: /^(?:https?:\/\/)?(?!www\.)([a-z0-9-]+)\.substack\.com/i, dominio: /(^|\.)substack\.com$/ },
  pinterest: { nome: 'Pinterest', descricao: 'Pastas de referência', antes: 'https://www.pinterest.com/', depois: '/', usuario: /pinterest\.[a-z.]+\/(?!pin\/)([^/?#]+)/i, dominio: /(^|\.)pinterest\.[a-z.]+$/ },
  linkedin: { nome: 'LinkedIn', antes: 'https://www.linkedin.com/company/', depois: '/', usuario: /linkedin\.com\/company\/([^/?#]+)/i, dominio: /(^|\.)linkedin\.com$/ },
  behance: { nome: 'Behance', antes: 'https://www.behance.net/', usuario: /behance\.net\/(?!gallery\/)([^/?#]+)/i, dominio: /(^|\.)behance\.net$/ },
  threads: { nome: 'Threads', antes: 'https://www.threads.com/@', usuario: /threads\.(?:net|com)\/@([^/?#]+)/i, dominio: /(^|\.)threads\.(net|com)$/ },
  facebook: { nome: 'Facebook', antes: 'https://www.facebook.com/', usuario: /facebook\.com\/(?!(?:profile\.php|pages|groups|people)\b)([^/?#]+)/i, dominio: /(^|\.)facebook\.com$/ },
  vimeo: { nome: 'Vimeo', antes: 'https://vimeo.com/', usuario: /vimeo\.com\/([^/?#]+)/i, dominio: /(^|\.)vimeo\.com$/ },
  x: { nome: 'X', antes: 'https://x.com/', usuario: /(?:\/\/|^|www\.)(?:x|twitter)\.com\/([^/?#]+)/i, dominio: /^(www\.|mobile\.)?(x|twitter)\.com$/ },
};

export const curto = (u) => String(u || '').trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/^www\./i, '').replace(/\/$/, '');
const ehLink = (v) => /^https?:\/\/|^www\.|^[\w-]+(\.[\w-]+)+\//i.test(v) || /\.substack\.com$/i.test(v);
const dominioDe = (v) => v.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
const VALIDO = /^[^\s/?#.]+(\.[^\s/?#.]+)*\.[a-z]{2,}([/?#]\S*)?$/i;

// link colado -> a rede dele ('' quando não é de nenhuma conhecida)
export const reconhecer = (v) => (v = String(v || '').trim(), ehLink(v) ? Object.keys(REDES).find((k) => REDES[k].dominio.test(dominioDe(v))) || '' : '');
export const montar = (rede, usuario) => REDES[rede].antes + usuario + (REDES[rede].depois || '');
// endereço guardado -> usuário ('' quando o endereço não tem o formato comum da rede: aí ele se edita inteiro)
export function usuarioDe(rede, url) {
  const u = Object.hasOwn(REDES, rede) && String(url || '').match(REDES[rede].usuario)?.[1];
  return u && curto(montar(rede, u)).toLowerCase() === curto(url).toLowerCase() ? u : '';
}

// o que foi digitado ou colado -> { url } ou { erro }. Sem rede (site ou "Outra"), é um endereço comum.
export function lerEndereco(rede, digitado) {
  const v = String(digitado || '').trim();
  if (rede && Object.hasOwn(REDES, rede)) {
    const r = REDES[rede];
    if (ehLink(v)) {
      const dela = reconhecer(v);
      if (dela !== rede) return { erro: dela ? `Este link é do ${REDES[dela].nome}, não do ${r.nome}.` : `Este link não é do ${r.nome}.` };
      const u = v.match(r.usuario)?.[1];
      return u ? { url: montar(rede, u) } : endereco(v); // perfil sem @ (canal antigo, página): fica o link inteiro
    }
    const u = v.replace(/^@/, '');
    if (!u) return { erro: 'Escreva o @ ou cole o link.' };
    if (!/^[\p{L}\p{N}._-]{1,100}$/u.test(u)) return { erro: 'Use só letras, números, ponto, hífen e sublinhado.' };
    return { url: montar(rede, u) };
  }
  return endereco(v);
}
function endereco(v) {
  if (!v) return { erro: 'Escreva o endereço.' };
  const s = v.replace(/^https?:\/\//i, '');
  return VALIDO.test(s) ? { url: 'https://' + s + (/[/?#]/.test(s) ? '' : '/') } : { erro: 'Endereço incompleto. Exemplo: odisse.com.br' };
}

// nome -> chave no odisse.json ("Are.na" -> "are-na")
export const chaveDe = (nome) => String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 31).replace(/-+$/, '');
