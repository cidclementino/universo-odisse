// Estúdio › Links (#/links): o editor da página de links do Odisse (links.odisse.com.br, no lugar do Linktree).
//
// Como nos formulários: a folha à esquerda é a página como ela sai (esquema Branco ou Azul, assinatura da Marca, o
// destaque, seções e links, cartões com capa 16:9); clique num item para editá-lo no painel. Link novo entra ali
// mesmo: o fio com + entre dois links (e depois do último), ou a espera da seção vazia. O que se muda é o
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
  let ins = null;          // inserindo um link na folha: { i (posição em itens), texto, url, aviso }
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
  // endereço como o servidor guarda; null = não serve
  const arrumarUrl = (u) => {
    let s = u.trim();
    if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(s)) return 'mailto:' + s;
    if (!/^(https?:\/\/|mailto:|tel:)/i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
    if (!/^https?:/i.test(s)) return s;
    try { return new URL(s).hostname.includes('.') ? s : null; } catch { return null; }
  };
  // a seta diz para onde vai, como na página: → segue no Odisse; ↗ abre um site de fora
  const externo = (url) => /^https?:/i.test(url || '') && !/^https?:\/\/([^/]+\.)?odisse\.com\.br(\/|$)/i.test(url);
  const seta = (fora) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${fora ? 'M7 17 17 7M9 7h8v8' : 'M4 12h16M14 6l6 6-6 6'}"/></svg>`;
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
    if (x.destaque) return `<div class="lk-it lk-dest${s}${fora}" data-it="${esc(x.id)}" tabindex="0"><span class="lk-dest__b" data-estilo="botao">${esc(x.texto || 'Destaque')} ${seta(externo(x.url))}</span>${ferr}</div>`;
    const prazo = foraDoPrazo(x) ? `<small data-estilo="apoio">${x.de && x.de > hojeBR() ? `entra em ${x.de.split('-').reverse().join('/')}` : 'fora do ar'}</small>` : '';
    const capa = x.imagem ? `<span class="lk-capa"${urlImagem(x.imagem) ? ` style="background-image:url('${esc(urlImagem(x.imagem))}')"` : ''}></span>` : '';
    return `<div class="lk-it lk-lnk${x.imagem ? ' is-cartao' : ''}${s}${fora}" data-it="${esc(x.id)}" tabindex="0">${capa}<span class="lk-lnk__l"><span><b>${esc(x.texto || 'Link sem texto')}</b>${x.explicacao ? `<small data-estilo="apoio">${esc(x.explicacao)}</small>` : ''}${prazo}</span>${seta(externo(x.url))}</span>${ferr}</div>`;
  }

  // ---- inserir na folha
  const fio = (i, nome, fim) => `<div class="lk-vao"><button type="button" class="lk-fio${fim ? ' is-fim' : ''}" data-inserir="${i}" aria-label="${esc(fim ? `Novo link${nome ? ` em ${nome}` : ''}` : 'Inserir link aqui')}"><i>${icone('mais', 13, 2.2)}</i></button></div>`;
  const espera = (i, nome) => `<button type="button" class="lk-espera" data-inserir="${i}">${icone('mais', 16, 2.2)}<span>Novo link${nome ? ` em ${esc(nome)}` : ''}</span></button>`;
  const formulario = () => `<form class="lk-form" data-lk-form novalidate>
      <label><span>Texto</span><input data-ins="texto" value="${esc(ins.texto)}" maxlength="120" placeholder="Nome do link" autocomplete="off"></label>
      <label><span>Endereço</span><input data-ins="url" value="${esc(ins.url)}" placeholder="Cole aqui" spellcheck="false" autocomplete="off"></label>
      <div class="lk-form__fim"><span data-ins-aviso role="status">${esc(ins.aviso)}</span><button type="button" data-lk="cancelar-link">Cancelar</button><button type="submit" class="is-ok">Inserir</button></div>
    </form>`;
  const VAO = '<div class="lk-vao"></div>';

  // os itens com os lugares de inserir: entre dois links, depois do último de cada seção e na seção vazia
  function itensHtml() {
    const ehLink = (x) => x?.tipo === 'link' && !x.destaque;
    const partes = [];
    let nome = '';
    itens.forEach((x, i) => {
      if (x.tipo === 'secao') nome = x.texto || 'Seção';
      const antes = itens[i - 1];
      if (ehLink(x) && antes && antes.tipo === 'link') partes.push(ins?.i === i ? `${VAO}${formulario()}${VAO}` : fio(i, nome));
      partes.push(itemFolha(x, i));
      const prox = itens[i + 1];
      if (prox && prox.tipo !== 'secao') return;
      // fim do grupo
      if (ins?.i === i + 1) partes.push(ehLink(x) ? VAO : '', formulario());
      else if (ehLink(x)) partes.push(fio(i + 1, nome, true));
      else if (x.tipo === 'secao') partes.push(espera(i + 1, nome));
    });
    if (!itens.length) partes.push(ins ? formulario() : espera(0, ''));
    return partes.join('');
  }

  function folha() {
    return `<div class="lk-folha" data-estilo="corpo" data-esquema="${textos.fundo === 'azul' ? 'azul' : 'branco'}">
      <a class="lk-assin" data-assinatura href="https://www.odisse.com.br" target="_blank" rel="noopener" aria-label="Odisse">ODISSE</a>
      <p class="lk-apoio">${esc(textos.apoio)}</p>
      <div class="lk-itens">${itensHtml()}</div>
      <div class="lk-mais"><button type="button" data-lk="novo-secao">${icone('mais', 13, 2.2)}Nova seção</button></div>
      <div class="lk-base">Base: as redes da Marca · Privacidade</div>
    </div>`;
  }

  const linha = (rot, controle, apoio = '') => `<label class="lk-p__linha"><span class="lk-p__rot">${esc(rot)}</span>${controle}${apoio ? `<small>${apoio}</small>` : ''}</label>`;

  function painel() {
    const x = itens.find((y) => y.id === sel);
    if (!x) {
      return `<div class="lk-p"><div class="lk-p__cab"><h3 class="lk-p__tit">Página</h3></div>
        <div class="lk-p__linha"><span class="lk-p__rot">Fundo</span>${segmentado([{ id: 'claro', rotulo: 'Branco' }, { id: 'azul', rotulo: 'Azul' }], textos.fundo, 'lk-fundo', 'Fundo')}</div>
        ${linha('Linha de apoio', `<input data-pg="apoio" value="${esc(textos.apoio)}" maxlength="200" placeholder="Uma linha, opcional">`, 'Fica logo abaixo da assinatura da Marca. Vazia, não aparece.')}
        <p class="lk-p__apoio">Clique num link da folha para editá-lo; passe o mouse entre dois links para inserir outro. A base da página traz sozinha as redes do <code>odisse.json</code> da Marca.</p></div>`;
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
    const foco = ativo && pagina.contains(ativo) && (ativo.dataset.f || ativo.dataset.pg || ativo.dataset.ins) ? { f: ativo.dataset.f, pg: ativo.dataset.pg, ins: ativo.dataset.ins, ini: ativo.selectionStart, fim: ativo.selectionEnd } : null;
    pagina.innerHTML = `${cabecalho('Links', '')}
      <div class="lk-estado" data-estado>${estadoHtml()}</div>
      ${segmentado([{ id: 'links', rotulo: `Links ${itens.filter((x) => x.tipo === 'link').length}` }, { id: 'cliques', rotulo: 'Cliques' }], aba, 'lk-aba', 'Vista')}
      ${aba === 'links' ? `<div class="lk-ed">${folha()}<div class="lk-lado">${painel()}</div></div>` : `<div class="lk-cliques">${desenharCliques()}</div>`}`;
    const a = pagina.querySelector('[data-assinatura]');
    if (a) lerAssinatura().then((svg) => { if (svg && a.isConnected) { a.innerHTML = svg; a.querySelector('svg')?.setAttribute('aria-hidden', 'true'); } });
    if (foco) {
      const el = pagina.querySelector(foco.f ? `[data-f="${foco.f}"]` : foco.pg ? `[data-pg="${foco.pg}"]` : `[data-ins="${foco.ins}"]`);
      if (el) { el.focus(); try { el.setSelectionRange(foco.ini, foco.fim); } catch { /* data, checkbox */ } }
    }
  }

  // ---------------------------------------------------------------- ações
  const item = () => itens.find((y) => y.id === sel);

  function abrirInserir(i, aviso = 'Enter insere') {
    ins = { i, texto: '', url: '', aviso }; sel = null;
    desenhar();
    pagina.querySelector('[data-ins="texto"]')?.focus();
  }
  function avisarInserir(aviso, campo) {
    ins.aviso = aviso;
    const a = pagina.querySelector('[data-ins-aviso]'); if (a) a.textContent = aviso;
    pagina.querySelector(`[data-ins="${campo}"]`)?.focus();
  }
  // Enter no texto leva ao endereço; com os dois, insere e já abre o próximo logo abaixo
  function inserirLink() {
    const texto = ins.texto.trim();
    if (!texto) return avisarInserir('Falta o texto', 'texto');
    if (!ins.url.trim()) return avisarInserir(document.activeElement?.dataset.ins === 'texto' ? 'Agora o endereço' : 'Falta o endereço', 'url');
    const url = arrumarUrl(ins.url);
    if (!url) return avisarInserir('Endereço inválido', 'url');
    const i = ins.i;
    itens.splice(i, 0, { id: novoId(), tipo: 'link', texto, url });
    ins = null;
    mudou({ redesenhar: false });
    abrirInserir(i + 1, 'Inserido. Mais um?');
  }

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
      const b = ev.target.closest('[data-lk], [data-inserir], [data-mover], [data-it], [data-segmentado]');
      if (!b) return;
      if (b.dataset.segmentado) {
        const g = b.dataset.segmentado; const v = b.dataset.valor;
        if (g === 'lk-aba') { aba = v; desenhar(); if (aba === 'cliques') lerCliques(); return; }
        if (g === 'lk-fundo') { textos.fundo = v; return mudou(); }
        if (g === 'lk-dias') { C = { ...C, dias: Number(v) }; return lerCliques(Number(v)); }
        return;
      }
      if (b.dataset.inserir) return abrirInserir(Number(b.dataset.inserir));
      if (b.dataset.mover) {
        ev.stopPropagation(); ins = null;
        const i = itens.findIndex((y) => y.id === b.dataset.id); const j = i + Number(b.dataset.mover);
        if (i < 0 || j < 0 || j >= itens.length) return;
        [itens[i], itens[j]] = [itens[j], itens[i]];
        return mudou();
      }
      const q = b.dataset.lk;
      if (q === 'cancelar-link') { ins = null; return desenhar(); }
      if (!q && b.dataset.it) { ins = null; sel = b.dataset.it === sel ? null : b.dataset.it; return desenhar(); }
      if (q === 'copiar') { try { await navigator.clipboard.writeText(PUBLICA); toque('Link copiado'); } catch { prompt('Copie o link:', PUBLICA); } return; }
      if (q === 'publicar') return publicar(b);
      if (q === 'novo-secao') {
        const novo = { id: novoId(), tipo: 'secao', texto: '' };
        itens.push(novo);
        ins = null; sel = novo.id; mudou();
        return pagina.querySelector('[data-f="texto"]')?.focus();
      }
      if (q === 'fechar') { sel = null; return desenhar(); }
      if (q === 'duplicar') { const x = item(); if (!x) return; const c = { ...x, id: novoId(), destaque: false }; itens.splice(itens.indexOf(x) + 1, 0, c); sel = c.id; return mudou(); }
      if (q === 'excluir') { const x = item(); if (!x) return; itens = itens.filter((y) => y !== x); sel = null; return mudou(); }
      if (q === 'capa-link') return capaDoLink(b);
    });
    pagina.addEventListener('submit', (ev) => { if (ev.target.matches('[data-lk-form]')) { ev.preventDefault(); inserirLink(); } });
    pagina.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && ins && ev.target.closest('[data-lk-form]')) { ins = null; return desenhar(); }
      if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('[data-it]')) { ev.preventDefault(); ins = null; sel = ev.target.dataset.it; desenhar(); }
    });
    pagina.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.dataset.ins) { if (ins) ins[t.dataset.ins] = t.value; return; }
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
