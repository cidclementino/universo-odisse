// Descrições editadas das ferramentas e canais (tabela ferramentas_textos, 0017; usadas também no Início) e a página
// Perfil › Canais: os sites e as redes do estúdio. O endereço mora no odisse.json da marca (sites e redes), de onde os
// sites leem; a descrição, em ferramentas_textos. A linha abre a gaveta, onde se edita os dois.

import { lerCopia, gravarCopia } from './memoria.js';
import { cabecalho, secao, bandeja, lista, nome, acao, gaveta } from '../base/v2/componentes.js';

const COPIA = 'ferramentas:textos';

// descrições editadas por cima do mapa (também usadas no Início)
export function aplicarTextos(mapa, textos) {
  const por = new Map((textos || []).map((t) => [t.chave, t]));
  for (const f of mapa.itens) {
    if (f.descricao_mapa === undefined) f.descricao_mapa = f.descricao;
    const t = por.get(f.id);
    f.descricao = t ? t.descricao : f.descricao_mapa;
  }
}
export const textosGuardados = () => lerCopia(COPIA) || [];

// chave no odisse.json -> item do ferramentas.json (nome, descrição e painel)
const SITES = { institucional: 'site', projetos: 'landing-pages', herma: 'herma', objetos: 'objetos' };
const REDES = { instagram: ['Instagram', 'Projetos, objetos e bastidores'], tiktok: ['TikTok', 'Vídeos curtos'], youtube: ['YouTube', 'Vídeos e podcast'],
  substack: ['Substack', 'Elaia: ensaios e podcast'], pinterest: ['Pinterest', 'Pastas de referência'], linkedin: ['LinkedIn', ''], behance: ['Behance', ''] };
const curto = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

export function criarCanais({ esc, api, toque, lerMapa, lerOdisse, gravarOdisse }) {
  let textos = textosGuardados();

  function canais() {
    const d = lerOdisse() || {}, mapa = lerMapa();
    const texto = (id, padrao) => textos.find((t) => t.chave === id)?.descricao || padrao || '';
    const sites = Object.entries(d.sites || {}).map(([k, url]) => {
      const f = mapa.itens.find((i) => i.id === SITES[k]) || {};
      return { id: SITES[k] || 'site-' + k, grupo: 'sites', k, url, nome: f.nome || d.nucleos?.find((n) => n.sites?.includes(k))?.nome || k, descricao: texto(SITES[k], f.descricao_mapa ?? f.descricao), extra: f.extra?.[0] };
    });
    const redes = Object.entries(d.redes || {}).map(([k, url]) => ({ id: 'rede-' + k, grupo: 'redes', k, url, nome: REDES[k]?.[0] || k, descricao: texto('rede-' + k, REDES[k]?.[1]) }));
    return { sites, redes };
  }

  function desenhar(raiz) {
    const { sites, redes } = canais();
    const caixa = (titulo, itens) => secao({ titulo, n: itens.length, corpo: bandeja(lista({
      colunas: 'minmax(150px,1fr) minmax(0,1.6fr) minmax(0,1.2fr) 132px', colunasCelular: 'minmax(0,1fr) auto',
      regua: [{ texto: 'Canal' }, { texto: 'O que é', celular: false }, { texto: 'Endereço', celular: false }, { texto: '' }],
      linhas: itens.map((c) => ({ abre: c.id, celulas: [
        { html: nome(c.nome) },
        { html: `<span class="ui-quando">${esc(c.descricao)}</span>`, celular: false },
        { html: `<span class="ui-quando">${esc(curto(c.url)) || 'Sem endereço'}</span>`, celular: false },
        { html: `<span class="can-acoes">${c.extra ? acao('Painel', { href: c.extra.url, novaAba: true }) : ''}${c.url ? acao('Abrir', { href: c.url, novaAba: true }) : ''}</span>`, fim: true },
      ] })) })) });
    raiz.innerHTML = cabecalho('Canais') + caixa('Sites', sites) + caixa('Redes e publicações', redes);
  }

  function abrir(raiz, id) {
    const { sites, redes } = canais();
    const c = [...sites, ...redes].find((x) => x.id === id);
    if (!c) return;
    const g = gaveta.abrir({ etiqueta: `<span class="ui-etq">${c.grupo === 'sites' ? 'Site' : 'Rede'}</span>`, titulo: c.nome,
      corpo: `<form class="can-form" novalidate><label class="u-campo"><span>Endereço</span><input name="url" type="url" value="${esc(c.url)}" placeholder="https://" spellcheck="false"></label>
        <label class="u-campo"><span>O que é</span><textarea name="descricao" rows="3" maxlength="120">${esc(c.descricao)}</textarea></label><p class="erro" data-erro hidden></p></form>`,
      acoes: '<button type="button" class="ui-botao-largo" data-salvar>Salvar</button>' });
    const f = g.querySelector('form'), erro = (t) => { const e = g.querySelector('[data-erro]'); e.hidden = !t; e.textContent = t || ''; };
    const salvar = async () => {
      const url = f.elements.url.value.trim(), descricao = f.elements.descricao.value.replace(/\s+/g, ' ').trim();
      erro('');
      if (url && !/^https:\/\/[^\s]+\.[^\s]+$/.test(url)) return erro('Use o endereço completo, com https://');
      const b = g.querySelector('[data-salvar]'); b.disabled = true; b.textContent = 'Salvando…';
      const falha = (r, t) => { b.disabled = false; b.textContent = 'Salvar'; erro(r?.error || r?.erro || t); };
      try {
        if (url !== (c.url || '')) {
          const m = await api('/api/marca');
          if (m.status !== 200) return falha(m, 'Sem acesso à marca. Tente de novo.');
          m.dados[c.grupo][c.k] = url;
          const r = await api('/api/marca', { method: 'PUT', body: JSON.stringify({ dados: m.dados, sha: m.sha }) });
          if (r.status !== 200) return falha(r, 'Não foi possível salvar o endereço.');
          gravarOdisse(r.dados);
        }
        if (descricao && descricao !== c.descricao) {
          const t = textos.find((x) => x.chave === c.id);
          const r = t ? await api(`/api/v1/ferramentas-textos/${t.id}`, { method: 'PATCH', body: JSON.stringify({ versao: t.versao, descricao }) })
            : await api('/api/v1/ferramentas-textos', { method: 'POST', body: JSON.stringify({ chave: c.id, descricao }) });
          if (r.status >= 400) return falha(r, 'Não foi possível salvar a descrição.');
          textos = [...textos.filter((x) => x.chave !== c.id), r.registro];
          gravarCopia(COPIA, textos); aplicarTextos(lerMapa(), textos);
        }
      } catch { return falha(null, 'Sem conexão com o servidor do Universo.'); }
      gaveta.fechar(); desenhar(raiz); toque('Salvo');
    };
    g.querySelector('[data-salvar]').addEventListener('click', salvar);
    f.addEventListener('submit', (ev) => { ev.preventDefault(); salvar(); });
  }

  function ligar(raiz) {
    desenhar(raiz);
    raiz.addEventListener('click', (ev) => { if (ev.target.closest('a')) return; const l = ev.target.closest('[data-abre]'); if (l) abrir(raiz, l.dataset.abre); });
    raiz.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.matches('[data-abre]')) abrir(raiz, ev.target.dataset.abre); });
    // confere por baixo: só redesenha se o servidor tiver textos diferentes da cópia
    api('/api/v1/ferramentas-textos?limite=200').then((r) => {
      if (r.status !== 200 || !Array.isArray(r.itens) || JSON.stringify(r.itens) === JSON.stringify(textos)) return;
      textos = r.itens; gravarCopia(COPIA, textos);
      if (raiz.isConnected) desenhar(raiz);
    }).catch(() => {});
  }

  return { ligar };
}
