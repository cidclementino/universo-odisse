// Estúdio › Links (#/links): o editor da página de links do Odisse (links.odisse.com.br, no lugar do Linktree).
//
// Como nos formulários: a folha à esquerda é a página como ela sai (esquema Branco ou Azul, assinatura da Marca, o
// destaque, seções e links, cartões com capa 16:9); clique num item para editá-lo no painel. O que se muda é o
// rascunho, gravado sozinho; "Publicar alterações" põe no ar. Aba Cliques: visitas e cliques por link.
// Servidor: worker/dados/links.js. Página pública: repositório links-odisse.

import { cabecalho, segmentado, secao, lista, bandeja, quando, toque, icone } from '../base/v2/componentes.js';

const PUBLICA = 'https://links.odisse.com.br';
const MARCA = 'https://marca.odisse.com.br/';
let assinatura = null;
// a assinatura horizontal do Estúdio, achada na marca pela atribuição
const lerAssinatura = () => (assinatura ||= fetch(MARCA + 'odisse.json').then((r) => r.json())
  .then((d) => fetch(MARCA + d.nucleos.find((n) => n.marca_mae).logos.find((l) => l.atribuicao === 'assinatura_horizontal').arquivo))
  .then((r) => (r.ok ? r.text() : '')).then((t) => (/^\s*<svg[\s>]/.test(t) ? t.replace(/<script[\s\S]*?<\/script>/gi, '') : '')).catch(() => ''));

export function criarLinks({ esc, api, apiBinario }) {
  let pagina = null;
  let P = null;            // a página: { id, versao, rascunho, publicado, publicado_em, publicado_numero }
  let itens = [];          // rascunho dos itens (editado aqui)
  let textos = { apoio: '', fundo: 'claro' };
  let sel = null;          // id do item aberto no painel
  let aba = 'links';
  let C = null;            // cliques
  let sujo = false;
  let gravando = null;
  let deNovo = false;
  let salvarDepois = null;
  let erroGravacao = '';
  let salvoEm = null;

  const v1 = (c) => '/api/v1/' + c;
  const erroDe = (r) => r.erro || r.error || `erro ${r.status}`;
  const novoId = () => 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const rascunho = () => ({ apoio: textos.apoio, fundo: textos.fundo, itens });
  const hora = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const pendente = () => P && JSON.stringify(P.publicado) !== JSON.stringify(rascunho());
  const hojeBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const foraDoPrazo = (x) => (x.de && x.de > hojeBR()) || (x.ate && x.ate < hojeBR());
  // capa enviada: o arquivo é privado no Universo, então a folha mostra pelo próprio navegador (blob)
  const blobs = new Map();
  const urlImagem = (im) => {
    if (im?.url) return im.url;
    if (!im?.arquivo) return '';
    if (blobs.has(im.arquivo)) return blobs.get(im.arquivo) || '';
    blobs.set(im.arquivo, '');
    apiBinario(`/api/v1/arquivos/${im.arquivo}/conteudo`).then((r) => (r.ok ? r.blob() : null)).then((b) => {
      if (!b) return;
      blobs.set(im.arquivo, URL.createObjectURL(b));
      if (aba === 'links') desenhar();
    }).catch(() => {});
    return '';
  };

  function aplicar(reg) {
    P = reg;
    itens = (reg.rascunho.itens || []).map((x) => ({ ...x }));
    textos = { apoio: reg.rascunho.apoio || '', fundo: reg.rascunho.fundo || 'claro' };
  }

  async function ler() {
    const r = await api(v1('links'));
    if (r.status !== 200) throw new Error(erroDe(r));
    aplicar(r.registro);
  }

  // ---------------------------------------------------------------- gravar (sozinho, depois de uma pausa)
  function mudou({ redesenhar = true } = {}) {
    sujo = true; erroGravacao = '';
    clearTimeout(salvarDepois);
    salvarDepois = setTimeout(salvar, 700);
    if (redesenhar) desenhar(); else desenharEstado();
  }
  async function salvar() {
    clearTimeout(salvarDepois);
    if (gravando) { deNovo = true; return gravando; }
    if (!sujo) return;
    sujo = false;
    gravando = (async () => {
      const r = await api(v1(`links/${P.id}`), { method: 'PATCH', body: JSON.stringify({ versao: P.versao, rascunho: rascunho() }) });
      if (r.status === 200) {
        // guarda versão e o que o servidor limpou, sem mexer no que se escreve agora
        P = { ...r.registro };
        salvoEm = new Date();
      } else if (r.status === 409 && r.registro) {
        P = { ...P, versao: r.registro.versao }; sujo = true; deNovo = true;
      } else { erroGravacao = erroDe(r); sujo = true; }
    })().finally(() => { gravando = null; desenharEstado(); if (deNovo) { deNovo = false; if (sujo) salvar(); } });
    return gravando;
  }
  const avisarSaida = (ev) => { if (sujo) { ev.preventDefault(); ev.returnValue = ''; } };
  window.addEventListener('beforeunload', avisarSaida);

  // ---------------------------------------------------------------- desenho
  function estadoHtml() {
    const noAr = !!P?.publicado;
    const pend = pendente();
    return `${quando(noAr ? 'No ar' : 'Não publicado', noAr ? 'ok' : '')}
      <a class="lk-url" href="${PUBLICA}" target="_blank" rel="noopener">links.odisse.com.br</a>
      ${pend ? `<span class="lk-pend">${noAr ? 'Há alterações por publicar' : 'Rascunho'}</span>` : ''}
      <span class="lk-salvo">${erroGravacao ? `Não salvou: ${esc(erroGravacao)}` : sujo || gravando ? 'Salvando…' : salvoEm ? `Salvo às ${hora(salvoEm)}` : ''}</span>
      <button type="button" class="ui-acao" data-lk="copiar">Copiar link</button>
      ${noAr ? `<a class="ui-acao" href="${PUBLICA}" target="_blank" rel="noopener">Ver página ↗</a>` : ''}
      <button type="button" class="ui-acao is-principal" data-lk="publicar"${pend ? '' : ' disabled'}>${noAr ? 'Publicar alterações' : 'Publicar'}</button>`;
  }
  function desenharEstado() { const e = pagina?.querySelector('[data-estado]'); if (e) e.innerHTML = estadoHtml(); }

  function itemFolha(x, i) {
    const s = x.id === sel ? ' is-sel' : '';
    const fora = foraDoPrazo(x) ? ' is-fora' : '';
    const ferr = `<span class="lk-ferr"><button type="button" class="lk-ic" data-mover="-1" data-id="${esc(x.id)}" aria-label="Subir"${i === 0 ? ' disabled' : ''}>${icone('acima', 14)}</button><button type="button" class="lk-ic" data-mover="1" data-id="${esc(x.id)}" aria-label="Descer"${i === itens.length - 1 ? ' disabled' : ''}>${icone('baixo', 14)}</button></span>`;
    if (x.tipo === 'secao') return `<div class="lk-it lk-sec${s}" data-it="${esc(x.id)}" tabindex="0"><span class="lk-sec__t" data-estilo="titulo-secao">${esc(x.texto || 'Seção')}</span>${ferr}</div>`;
    if (x.destaque) return `<div class="lk-it lk-dest${s}${fora}" data-it="${esc(x.id)}" tabindex="0"><span class="lk-dest__b" data-estilo="botao">${esc(x.texto || 'Destaque')} →</span>${ferr}</div>`;
    const prazo = foraDoPrazo(x) ? `<small data-estilo="apoio">${x.de && x.de > hojeBR() ? `entra em ${x.de.split('-').reverse().join('/')}` : 'fora do ar'}</small>` : '';
    const capa = x.imagem ? `<span class="lk-capa"${urlImagem(x.imagem) ? ` style="background-image:url('${esc(urlImagem(x.imagem))}')"` : ''}></span>` : '';
    return `<div class="lk-it lk-lnk${x.imagem ? ' is-cartao' : ''}${s}${fora}" data-it="${esc(x.id)}" tabindex="0">${capa}<span class="lk-lnk__l"><span>${esc(x.texto || 'Link sem texto')}${x.explicacao ? `<small data-estilo="apoio">${esc(x.explicacao)}</small>` : ''}${prazo}</span><span aria-hidden="true">↗</span></span>${ferr}</div>`;
  }

  function folha() {
    return `<div class="lk-folha" data-estilo="corpo" data-esquema="${textos.fundo === 'azul' ? 'azul' : 'branco'}">
      <a class="lk-assin" data-assinatura href="https://www.odisse.com.br" target="_blank" rel="noopener" aria-label="Odisse">ODISSE</a>
      <p class="lk-apoio">${esc(textos.apoio) || '<span class="lk-vazio">Linha de apoio (opcional)</span>'}</p>
      <div class="lk-itens">${itens.length ? itens.map(itemFolha).join('') : '<p class="lk-vazio">Nenhum link ainda.</p>'}</div>
      <div class="lk-mais"><button type="button" data-lk="novo-link">${icone('mais', 13, 2.2)}Link</button><button type="button" data-lk="novo-secao">${icone('mais', 13, 2.2)}Seção</button></div>
      <div class="lk-base">Base: as redes da Marca · Privacidade</div>
    </div>`;
  }

  const linha = (rot, controle, apoio = '') => `<label class="lk-p__linha"><span class="lk-p__rot">${esc(rot)}</span>${controle}${apoio ? `<small>${apoio}</small>` : ''}</label>`;

  function painel() {
    const x = itens.find((y) => y.id === sel);
    if (!x) {
      return `<div class="lk-p"><div class="lk-p__cab"><h3 class="lk-p__tit">Página</h3></div>
        <div class="lk-p__linha"><span class="lk-p__rot">Fundo</span>${segmentado([{ id: 'claro', rotulo: 'Branco' }, { id: 'azul', rotulo: 'Azul' }], textos.fundo, 'lk-fundo', 'Fundo')}</div>
        ${linha('Linha de apoio', `<input data-pg="apoio" value="${esc(textos.apoio)}" maxlength="200" placeholder="Projetos, pesquisa e publicações.">`, 'Fica logo abaixo da assinatura da Marca.')}
        <p class="lk-p__apoio">Clique num link da folha para editá-lo. A base da página traz sozinha as redes do <code>odisse.json</code> da Marca.</p></div>`;
    }
    const cab = `<div class="lk-p__cab"><h3 class="lk-p__tit">${x.tipo === 'secao' ? 'Seção' : 'Link'}</h3><button type="button" class="lk-ic" data-lk="fechar" aria-label="Fechar">${icone('fechar', 14)}</button></div>`;
    const fim = `<div class="lk-p__fim"><button type="button" class="ui-acao" data-lk="duplicar">Duplicar</button><button type="button" class="ui-acao lk-perigo" data-lk="excluir">Excluir</button></div>`;
    if (x.tipo === 'secao') return `<div class="lk-p">${cab}${linha('Título da seção', `<input data-f="texto" value="${esc(x.texto || '')}" maxlength="60" placeholder="Projetos">`)}${fim}</div>`;
    const cartao = !!x.imagem;
    return `<div class="lk-p">${cab}
      ${linha('Texto', `<input data-f="texto" value="${esc(x.texto || '')}" maxlength="120" placeholder="Solicite seu projeto">`)}
      ${linha('Endereço', `<input data-f="url" value="${esc(x.url || '')}" placeholder="https://… ou um e-mail" spellcheck="false">`, 'Links do Odisse (odisse.com.br e subdomínios) levam <code>origem=links</code> sozinhos: o formulário e as métricas sabem que veio daqui.')}
      ${linha('Explicação', `<input data-f="explicacao" value="${esc(x.explicacao || '')}" maxlength="160" placeholder="Uma linha, opcional">`)}
      <div class="lk-p__bloco">
        <label class="lk-chave"><input type="checkbox" data-f="destaque"${x.destaque ? ' checked' : ''}><span>Em destaque</span></label>
        <small class="lk-p__nota">O botão cheio, no topo da página. Só um por página: marcar aqui tira de outro.</small>
      </div>
      ${x.destaque ? '' : `<div class="lk-p__bloco">
        <label class="lk-chave"><input type="checkbox" data-f="cartao"${cartao ? ' checked' : ''}><span>Com capa (cartão 16:9)</span></label>
        ${cartao ? `<div class="lk-capa-ed">${urlImagem(x.imagem) ? `<span class="lk-capa" style="background-image:url('${esc(urlImagem(x.imagem))}')"></span>` : '<span class="lk-capa is-vazia">sem imagem</span>'}
          <span class="lk-capa-ed__b"><button type="button" class="ui-acao" data-lk="capa-link"${x.url ? '' : ' disabled'}>Usar a capa do link</button>
          <label class="ui-acao lk-enviar">Enviar imagem<input type="file" accept="image/jpeg,image/png,image/webp" data-lk-arquivo hidden></label></span></div>
          <small class="lk-p__nota">"Usar a capa do link" busca a imagem que o próprio site dá para prévias (og:image), como a capa do ensaio ou da coleção.</small>` : ''}
      </div>`}
      <div class="lk-p__bloco"><span class="lk-p__rot">Quando aparece</span>
        <div class="lk-p__duas">${linha('De', `<input type="date" data-f="de" value="${esc(x.de || '')}">`)}${linha('Até', `<input type="date" data-f="ate" value="${esc(x.ate || '')}">`)}</div>
        <small class="lk-p__nota">Vazio = sempre. Campanhas entram e saem sozinhas.</small></div>
      ${fim}</div>`;
  }

  function desenharCliques() {
    if (!C) return '<p class="u-apoio ui-carregando">Carregando…</p>';
    const porId = Object.fromEntries(itens.map((x) => [x.id, x]));
    const linhas = C.itens.map((c) => ({
      celulas: [
        { html: esc(porId[c.item]?.texto || 'Link que saiu da página') },
        { html: String(c.n), fim: true },
        { html: C.visitas ? `${Math.round((100 * c.n) / C.visitas)}%` : '—', fim: true, celular: false },
      ],
    }));
    return secao({
      titulo: `Últimos ${C.dias} dias`, n: null,
      lado: segmentado([{ id: '7', rotulo: '7 dias' }, { id: '30', rotulo: '30 dias' }, { id: '90', rotulo: '90 dias' }], String(C.dias), 'lk-dias', 'Período'),
      corpo: `<p class="lk-visitas"><b>${C.visitas}</b> ${C.visitas === 1 ? 'visita' : 'visitas'} à página</p>${bandeja(lista({
        colunas: 'minmax(0,1fr) 90px 110px', colunasCelular: 'minmax(0,1fr) 70px',
        regua: [{ texto: 'Link' }, { texto: 'Cliques', fim: true }, { texto: 'Das visitas', fim: true, celular: false }],
        linhas, vazio: 'Nenhum clique no período.',
      }))}`,
    });
  }

  function desenhar(erro) {
    if (!pagina) return;
    if (!P) { pagina.innerHTML = cabecalho('Links', '') + `<p class="u-apoio ui-carregando">${erro ? 'Não foi possível carregar: ' + esc(erro) : 'Carregando…'}</p>`; return; }
    const ativo = document.activeElement;
    const foco = ativo && pagina.contains(ativo) && (ativo.dataset.f || ativo.dataset.pg) ? { f: ativo.dataset.f, pg: ativo.dataset.pg, ini: ativo.selectionStart, fim: ativo.selectionEnd } : null;
    pagina.innerHTML = `${cabecalho('Links', '')}
      <div class="lk-estado" data-estado>${estadoHtml()}</div>
      ${segmentado([{ id: 'links', rotulo: `Links ${itens.filter((x) => x.tipo === 'link').length}` }, { id: 'cliques', rotulo: 'Cliques' }], aba, 'lk-aba', 'Vista')}
      ${aba === 'links' ? `<div class="lk-ed">${folha()}<div class="lk-lado">${painel()}</div></div>` : `<div class="lk-cliques">${desenharCliques()}</div>`}`;
    const a = pagina.querySelector('[data-assinatura]');
    if (a) lerAssinatura().then((svg) => { if (svg && a.isConnected) { a.innerHTML = svg; a.querySelector('svg')?.setAttribute('aria-hidden', 'true'); } });
    if (foco) {
      const el = pagina.querySelector(foco.f ? `[data-f="${foco.f}"]` : `[data-pg="${foco.pg}"]`);
      if (el) { el.focus(); try { el.setSelectionRange(foco.ini, foco.fim); } catch { /* data, checkbox */ } }
    }
  }

  // ---------------------------------------------------------------- ações
  const item = () => itens.find((y) => y.id === sel);

  async function publicar(b) {
    await salvar();
    if (gravando) await gravando;
    if (erroGravacao) return toque('Não salvou: ' + erroGravacao);
    b.disabled = true; b.textContent = 'Publicando…';
    const r = await api(v1(`links/${P.id}/publicar`), { method: 'POST', body: JSON.stringify({ versao: P.versao }) });
    if (r.status !== 200) { desenharEstado(); return toque(erroDe(r)); }
    P = r.registro;
    toque('Publicado: a página já mostra as mudanças');
    desenhar();
  }

  async function enviarImagem(arquivo) {
    const x = item();
    if (!x || !arquivo) return;
    if (arquivo.size > 8 * 1048576) return toque('Imagem grande demais (até 8 MB)');
    toque('Enviando a imagem…');
    const c = await api(v1('arquivos'), { method: 'POST', body: JSON.stringify({ nome_original: arquivo.name, tipo_mime: arquivo.type, categoria: 'imagem', tamanho: arquivo.size, dono_id: P.id }) });
    if (c.status !== 200 && c.status !== 201) return toque('Não foi possível enviar: ' + erroDe(c));
    const up = await apiBinario(`/api/v1/arquivos/${c.registro.id}/conteudo?variante=g`, { method: 'PUT', body: arquivo, headers: { 'Content-Type': arquivo.type } });
    if (!up.ok) return toque('Não foi possível enviar a imagem');
    x.imagem = { arquivo: c.registro.id };
    toque('Imagem enviada');
    mudou();
  }

  async function capaDoLink(b) {
    const x = item();
    if (!x?.url) return;
    b.disabled = true; b.textContent = 'Buscando…';
    const r = await api(v1(`links/${P.id}/capa`), { method: 'POST', body: JSON.stringify({ url: x.url }) });
    if (r.status !== 200) { b.disabled = false; b.textContent = 'Usar a capa do link'; return toque(erroDe(r)); }
    x.imagem = r.imagem;
    mudou();
  }

  async function lerCliques(dias = C?.dias || 30) {
    const r = await api(v1(`links/${P.id}/cliques?dias=${dias}`));
    if (r.status !== 200) { toque(erroDe(r)); return; }
    C = r;
    if (aba === 'cliques') desenhar();
  }

  function ligarEventos() {
    if (pagina.dataset.lkLigado) return;
    pagina.dataset.lkLigado = '1';
    pagina.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-lk], [data-mover], [data-it], [data-segmentado]');
      if (!b) return;
      if (b.dataset.segmentado) {
        const g = b.dataset.segmentado; const v = b.dataset.valor;
        if (g === 'lk-aba') { aba = v; desenhar(); if (aba === 'cliques') lerCliques(); return; }
        if (g === 'lk-fundo') { textos.fundo = v; return mudou(); }
        if (g === 'lk-dias') { C = { ...C, dias: Number(v) }; return lerCliques(Number(v)); }
        return;
      }
      if (b.dataset.mover) {
        ev.stopPropagation();
        const i = itens.findIndex((y) => y.id === b.dataset.id); const j = i + Number(b.dataset.mover);
        if (i < 0 || j < 0 || j >= itens.length) return;
        [itens[i], itens[j]] = [itens[j], itens[i]];
        return mudou();
      }
      const q = b.dataset.lk;
      if (!q && b.dataset.it) { sel = b.dataset.it === sel ? null : b.dataset.it; return desenhar(); }
      if (q === 'copiar') { try { await navigator.clipboard.writeText(PUBLICA); toque('Link copiado'); } catch { prompt('Copie o link:', PUBLICA); } return; }
      if (q === 'publicar') return publicar(b);
      if (q === 'novo-link' || q === 'novo-secao') {
        const novo = q === 'novo-link' ? { id: novoId(), tipo: 'link', texto: '', url: '' } : { id: novoId(), tipo: 'secao', texto: '' };
        const i = itens.findIndex((y) => y.id === sel);
        itens.splice(i >= 0 ? i + 1 : itens.length, 0, novo);
        sel = novo.id; mudou();
        return pagina.querySelector('[data-f="texto"]')?.focus();
      }
      if (q === 'fechar') { sel = null; return desenhar(); }
      if (q === 'duplicar') { const x = item(); if (!x) return; const c = { ...x, id: novoId(), destaque: false }; itens.splice(itens.indexOf(x) + 1, 0, c); sel = c.id; return mudou(); }
      if (q === 'excluir') { const x = item(); if (!x) return; itens = itens.filter((y) => y !== x); sel = null; return mudou(); }
      if (q === 'capa-link') return capaDoLink(b);
    });
    pagina.addEventListener('keydown', (ev) => {
      if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('[data-it]')) { ev.preventDefault(); sel = ev.target.dataset.it; desenhar(); }
    });
    pagina.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.dataset.pg === 'apoio') { textos.apoio = t.value; return mudou({ redesenhar: false }), atualizarFolha(); }
      const x = item();
      if (!x || !t.dataset.f || t.type === 'checkbox' || t.type === 'date') return;
      x[t.dataset.f] = t.value;
      mudou({ redesenhar: false });
      atualizarFolha();
    });
    pagina.addEventListener('change', (ev) => {
      const t = ev.target;
      if (t.matches('[data-lk-arquivo]')) return enviarImagem(t.files?.[0]);
      const x = item();
      if (!x || !t.dataset.f) return;
      if (t.dataset.f === 'destaque') {
        if (t.checked) itens.forEach((y) => { if (y !== x) delete y.destaque; });
        if (t.checked) { x.destaque = true; delete x.imagem; } else delete x.destaque;
        return mudou();
      }
      if (t.dataset.f === 'cartao') { if (t.checked) x.imagem = x.imagem || {}; else delete x.imagem; return mudou(); }
      if (t.type === 'date') { if (t.value) x[t.dataset.f] = t.value; else delete x[t.dataset.f]; return mudou(); }
    });
  }

  // a folha acompanha o que se digita no painel, sem redesenhar o painel (não perde o cursor)
  function atualizarFolha() {
    const f = pagina.querySelector('.lk-folha');
    if (!f) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = folha();
    f.querySelector('.lk-itens').innerHTML = tmp.querySelector('.lk-itens').innerHTML;
    f.querySelector('.lk-apoio').innerHTML = tmp.querySelector('.lk-apoio').innerHTML;
  }

  return {
    async ligar(el) {
      pagina = el;
      ligarEventos();
      desenhar();
      try { if (!sujo) await ler(); } catch (e) { if (!P) desenhar(e.message); else toque('Sem conexão'); return; }
      desenhar();
    },
  };
}
