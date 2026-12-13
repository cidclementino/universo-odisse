// Links do Odisse (0039): a página de links em links.odisse.com.br (no lugar do Linktree).
//
// Como nos formulários: a equipe edita um rascunho no Universo (Estúdio › Links) e publica; a página pública
// (repositório links-odisse, GitHub Pages) lê o publicado pelo Worker links-odisse, ponto de entrada "Links".
// O conteúdo mora aqui, no banco; nada no git.
//
// Rascunho e publicado: { apoio, fundo: 'claro'|'azul', itens: [...] }
//   item: { id, tipo: 'secao', texto }
//       | { id, tipo: 'link', texto, url, explicacao?, destaque?, imagem?: { arquivo } | { url }, de?, ate? }
//   imagem = cartão com capa 16:9 (enviada, ou a capa do próprio link, lida do og:image); de/até = campanha.
//
// Equipe (hub):
//   GET   links                      -> a página (cria a do Odisse na primeira vez)
//   PATCH links/:id {versao, rascunho}
//   POST  links/:id/publicar {versao}
//   GET   links/:id/cliques?dias=30  -> { visitas, itens: [{ item, n }], dias }
//   POST  links/:id/capa {url}       -> { imagem } (o og:image do endereço)
// Página pública (ferramenta 'links', Worker links-odisse):
//   GET   links/publico/:slug                -> o publicado, sem os itens fora do prazo
//   POST  links/publico/:slug/clique {item}  -> conta ('_visita' = abriu a página)
//   GET   links/publico/:slug/imagem/:arq    -> a capa enviada (só as que a página publicada usa)

import { ErroApi } from './regras.js';
import { agoraISO, novoId, hojeBrasilia } from './util.js';

const MAX_ITENS = 80;
const lerJson = (s, def) => { try { return typeof s === 'string' ? JSON.parse(s) : (s ?? def); } catch { return def; } };
const texto = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const DATA = /^\d{4}-\d{2}-\d{2}$/;

function limparUrl(u, onde) {
  let s = String(u ?? '').trim();
  if (!s) throw new ErroApi(422, `${onde}: falta o endereço`);
  if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(s)) s = 'mailto:' + s;
  if (!/^(https?:\/\/|mailto:|tel:)/i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
  if (/^https?:/i.test(s)) {
    let x;
    try { x = new URL(s); } catch { throw new ErroApi(422, `${onde}: endereço inválido`); }
    if (!x.hostname.includes('.')) throw new ErroApi(422, `${onde}: endereço inválido`);
    s = x.toString();
  }
  if (s.length > 1000) throw new ErroApi(422, `${onde}: endereço longo demais`);
  return s;
}

function limparImagem(im, onde) {
  if (!im || typeof im !== 'object' || (!im.arquivo && !im.url)) return null;
  if (typeof im.arquivo === 'string' && /^arq_[0-9A-Z]{26}$/.test(im.arquivo)) return { arquivo: im.arquivo };
  if (typeof im.url === 'string' && /^https:\/\//i.test(im.url.trim())) {
    try { return { url: new URL(im.url.trim()).toString().slice(0, 1000) }; } catch { /* cai no erro */ }
  }
  throw new ErroApi(422, `${onde}: imagem inválida`);
}

export function limparPagina(p) {
  const o = lerJson(p, {}) || {};
  const itens = Array.isArray(o.itens) ? o.itens : [];
  if (itens.length > MAX_ITENS) throw new ErroApi(422, `no máximo ${MAX_ITENS} itens`);
  const ids = new Set();
  let destaque = false;
  const limpos = itens.map((it, i) => {
    if (!it || typeof it !== 'object') throw new ErroApi(422, `item ${i + 1}: formato inválido`);
    let id = typeof it.id === 'string' && /^[a-z0-9_]{2,40}$/.test(it.id) && !ids.has(it.id) ? it.id : `l${Date.now().toString(36)}${i}`;
    while (ids.has(id)) id += 'x';
    ids.add(id);
    if (it.tipo === 'secao') return { id, tipo: 'secao', texto: texto(it.texto, 60) };
    const onde = `“${texto(it.texto, 40) || `link ${i + 1}`}”`;
    const t = texto(it.texto, 120);
    // rascunho pode ter link sem texto ou sem endereço; quem confere para publicar é publicavel()
    const l = { id, tipo: 'link', texto: t };
    if (String(it.url ?? '').trim()) l.url = limparUrl(it.url, onde);
    const ex = texto(it.explicacao, 160);
    if (ex) l.explicacao = ex;
    if (it.destaque && !destaque) { l.destaque = true; destaque = true; }
    const im = limparImagem(it.imagem, onde);
    if (im && !l.destaque) l.imagem = im;
    for (const k of ['de', 'ate']) {
      if (it[k] == null || it[k] === '') continue;
      if (!DATA.test(String(it[k]))) throw new ErroApi(422, `${onde}: data inválida`);
      l[k] = String(it[k]);
    }
    if (l.de && l.ate && l.ate < l.de) throw new ErroApi(422, `${onde}: “até” antes de “de”`);
    return l;
  });
  return { apoio: texto(o.apoio, 200), fundo: o.fundo === 'azul' ? 'azul' : 'claro', itens: limpos };
}

function publicavel(p) {
  for (const [i, it] of p.itens.entries()) {
    if (it.tipo === 'secao') continue;
    if (!it.texto) throw new ErroApi(422, `link ${i + 1}: falta o texto`);
    if (!it.url) throw new ErroApi(422, `“${it.texto}”: falta o endereço`);
  }
  if (!p.itens.some((x) => x.tipo === 'link')) throw new ErroApi(422, 'ponha ao menos um link antes de publicar');
}

const paraEquipe = (r) => r && ({ ...r, rascunho: limparPagina(r.rascunho), publicado: lerJson(r.publicado, null) });

async function pagina(env, slug = 'odisse') {
  let r = await env.DB.prepare('SELECT * FROM links_paginas WHERE slug = ?').bind(slug).first();
  if (!r) {
    const agora = agoraISO();
    const id = novoId('lnk');
    const inicial = { apoio: 'Projetos, pesquisa e publicações.', fundo: 'claro', itens: [] };
    await env.DB.prepare(`INSERT INTO links_paginas (id, criado_em, atualizado_em, criado_por, atualizado_por, versao, slug, nome, rascunho)
      VALUES (?, ?, ?, 'hub', 'hub', 1, ?, ?, ?)`).bind(id, agora, agora, slug, 'Odisse', JSON.stringify(inicial)).run();
    r = await env.DB.prepare('SELECT * FROM links_paginas WHERE id = ?').bind(id).first();
  }
  return r;
}

// o og:image (ou twitter:image) de um endereço: a capa do cartão sem precisar enviar imagem
export function acharCapa(html, base) {
  const metas = [...String(html).slice(0, 300000).matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const attr = (tag, nome) => { const x = tag.match(new RegExp(`\\b${nome}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i')); return x ? (x[1] ?? x[2]) : null; };
  for (const chave of ['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']) {
    const tag = metas.find((t) => (attr(t, 'property') || attr(t, 'name') || '').toLowerCase() === chave);
    const c = tag && attr(tag, 'content');
    if (c) {
      try {
        const u = new URL(c.replace(/&amp;/g, '&'), base);
        if (u.protocol === 'https:') return u.toString();
      } catch { /* próxima */ }
    }
  }
  return null;
}

async function capaDe(url) {
  let u;
  try { u = new URL(url); } catch { throw new ErroApi(422, 'endereço inválido'); }
  if (u.protocol !== 'https:') throw new ErroApi(422, 'só endereços https');
  const r = await fetch(u.toString(), { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; OdisseLinks/1.0)', Accept: 'text/html' }, redirect: 'follow' })
    .catch(() => null);
  if (!r || !r.ok) throw new ErroApi(422, 'não consegui abrir o endereço');
  const capa = acharCapa(await r.text(), r.url || u.toString());
  if (!capa) throw new ErroApi(422, 'a página não tem capa (og:image); envie uma imagem');
  return capa;
}

// itens no ar agora (de/até pelo dia de Brasília)
function noAr(p, hoje = hojeBrasilia()) {
  return { ...p, itens: p.itens.filter((x) => (!x.de || x.de <= hoje) && (!x.ate || x.ate >= hoje)) };
}

const arquivosUsados = (p) => new Set((p?.itens || []).map((x) => x.imagem?.arquivo).filter(Boolean));

async function publicar(env, r) {
  const p = limparPagina(r.rascunho);
  publicavel(p);
  const agora = agoraISO();
  const res = await env.DB.prepare(`UPDATE links_paginas SET publicado = ?, publicado_em = ?, publicado_numero = publicado_numero + 1,
    versao = versao + 1, atualizado_em = ?, atualizado_por = 'hub' WHERE id = ? AND versao = ?`)
    .bind(JSON.stringify(p), agora, agora, r.id, r.versao).run();
  if (!res.meta.changes) throw new ErroApi(409, 'conflito');
  return env.DB.prepare('SELECT * FROM links_paginas WHERE id = ?').bind(r.id).first();
}

export async function rotasLinks(env, ferramenta, m, partes, corpo, url) {
  const [, a, b, c, d] = partes;

  // ---- página pública (Worker links-odisse)
  if (a === 'publico') {
    if (!['links', 'hub'].includes(ferramenta)) throw new ErroApi(403, 'esta ferramenta não pode ver isto');
    const r = await env.DB.prepare('SELECT * FROM links_paginas WHERE slug = ? AND arquivado_em IS NULL').bind(String(b || '')).first();
    const pub = r && lerJson(r.publicado, null);
    if (!pub) throw new ErroApi(404, 'página não encontrada');
    if (!c && m === 'GET') return { pagina: { slug: r.slug, publicado_em: r.publicado_em, ...noAr(pub) } };
    if (c === 'clique' && m === 'POST') {
      const item = String(corpo?.item || '');
      if (item !== '_visita' && !pub.itens.some((x) => x.id === item && x.tipo === 'link')) throw new ErroApi(422, 'item desconhecido');
      await env.DB.prepare(`INSERT INTO links_cliques (pagina_id, item, dia, n) VALUES (?, ?, ?, 1)
        ON CONFLICT (pagina_id, item, dia) DO UPDATE SET n = n + 1`).bind(r.id, item, hojeBrasilia()).run();
      return { ok: true };
    }
    if (c === 'imagem' && d && m === 'GET') {
      if (!arquivosUsados(pub).has(d)) throw new ErroApi(404, 'imagem não encontrada');
      if (!env.ARQUIVOS) throw new ErroApi(503, 'armazenamento de arquivos (R2) ainda não ligado');
      for (const v of url.searchParams.get('variante') === 'm' ? ['-m', ''] : ['']) {
        const obj = await env.ARQUIVOS.get(`arq/${d}${v}`);
        if (obj) return { _resposta: new Response(obj.body, { headers: { 'Content-Type': obj.httpMetadata?.contentType || 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' } }) };
      }
      throw new ErroApi(404, 'imagem não encontrada');
    }
    throw new ErroApi(405, 'método não aceito');
  }

  // ---- equipe
  if (ferramenta !== 'hub') throw new ErroApi(403, 'esta ferramenta não pode ver isto');
  if (!a && m === 'GET') return { registro: paraEquipe(await pagina(env)) };
  const r = await env.DB.prepare('SELECT * FROM links_paginas WHERE id = ?').bind(String(a || '')).first();
  if (!r) throw new ErroApi(404, 'não encontrado');
  if (!b && m === 'PATCH') {
    if (Number(corpo?.versao) !== r.versao) throw new ErroApi(409, 'conflito', { registro: paraEquipe(r) });
    const p = limparPagina(corpo?.rascunho);
    const agora = agoraISO();
    await env.DB.prepare(`UPDATE links_paginas SET rascunho = ?, versao = versao + 1, atualizado_em = ?, atualizado_por = 'hub' WHERE id = ? AND versao = ?`)
      .bind(JSON.stringify(p), agora, r.id, r.versao).run();
    return { registro: paraEquipe(await env.DB.prepare('SELECT * FROM links_paginas WHERE id = ?').bind(r.id).first()) };
  }
  if (b === 'publicar' && m === 'POST') {
    if (Number(corpo?.versao) !== r.versao) throw new ErroApi(409, 'conflito', { registro: paraEquipe(r) });
    return { registro: paraEquipe(await publicar(env, r)) };
  }
  if (b === 'capa' && m === 'POST') return { imagem: { url: await capaDe(String(corpo?.url || '')) } };
  if (b === 'cliques' && m === 'GET') {
    const dias = Math.min(Math.max(Number(url.searchParams.get('dias')) || 30, 1), 365);
    const desde = new Date(Date.now() - 3 * 3600e3 - (dias - 1) * 86400e3).toISOString().slice(0, 10);
    const { results } = await env.DB.prepare('SELECT item, dia, n FROM links_cliques WHERE pagina_id = ? AND dia >= ?').bind(r.id, desde).all();
    const porItem = {};
    let visitas = 0;
    for (const x of results) {
      if (x.item === '_visita') visitas += x.n;
      else porItem[x.item] = (porItem[x.item] || 0) + x.n;
    }
    const porDia = {};
    for (const x of results) if (x.item === '_visita') porDia[x.dia] = (porDia[x.dia] || 0) + x.n;
    return { dias, desde, visitas, itens: Object.entries(porItem).map(([item, n]) => ({ item, n })).sort((p, q) => q.n - p.n), visitas_por_dia: porDia };
  }
  throw new ErroApi(405, 'método não aceito');
}
