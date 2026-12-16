// Documentos (#/documentos): a entrada dos dois editores e o arquivo do que já foi feito.
//
//   #/documentos                         Novo documento · Nova apresentação · Arquivo (rascunhos e emitidos)
//   #/documentos/novo/<tipo>             folha padrão: carta, oficio, declaracao, memorando, ata, relatorio, termo ou livre (emissor-documento.js)
//   #/documentos/nova-apresentacao       páginas A4 na horizontal, com os modelos da Marca (emissor-apresentacao.js)
//   #/documentos/<doc_… | apr_…>         o editor do que já existe
//
// O conteúdo fica no banco do Universo (documentos, apresentacoes) e as imagens e os PDFs emitidos, no R2. O desenho das
// páginas é da Marca (marca.odisse.com.br/v1/documentos/). ligarModelos(): Biblioteca › Modelos de documentos.

import { cabecalho, secao, lista, bandeja, segmentado, quando, acao, icone, gaveta, toque } from '../base/v2/componentes.js';
import { lerCopia, gravarCopia, igual } from './memoria.js';
import { textoEmBlocos, semVazios } from './texto-blocos.js';
import { lerMarca, hoje, curta } from './emissor-comum.js';

export const TIPOS = {
  carta: { nome: 'Carta', tipo: 'carta' },
  oficio: { nome: 'Ofício', tipo: 'carta', oficio: 1 },
  declaracao: { nome: 'Declaração', tipo: 'declaracao' },
  memorando: { nome: 'Memorando', tipo: 'memorando' },
  ata: { nome: 'Ata', tipo: 'ata' },
  relatorio: { nome: 'Relatório', tipo: 'relatorio' },
  termo: { nome: 'Termo', tipo: 'termo' },
  livre: { nome: 'Livre', tipo: 'livre' },
};
export const tipoDe = (d) => (d.tipo === 'carta' && d.oficio ? 'oficio' : d.tipo);
export const lerAssinaturas = (d) => { try { return (typeof d.assinaturas === 'string' ? JSON.parse(d.assinaturas) : d.assinaturas) || []; } catch { return []; } };

// Registro do banco → conteúdo para o montador da Marca, na folha padrão. Os dados de identificação não têm rótulo na
// folha; a ordem deles é da Marca, e o que estiver vazio não aparece. O tipo sai por extenso, menos em
// carta, declaração e livre. Em ata e termo, quem não tem rubrica (o cliente, um participante) ganha uma linha para assinar.
// `rubricas` (equipe_id → endereço da imagem) só na emissão; sem ele, quem tem rubrica aparece com a caixa do lugar dela.
export function paraMontador(d, rubricas = null) {
  const t = tipoDe(d);
  return {
    modelo: 'padrao', miolo: 'texto', quebras: true,
    identificacao: {
      interlocutor: d.destinatario || '', assunto: d.assunto || d.titulo || '', referencia: d.referencia || '', local: d.local || '', data: d.data || '',
      tipo: !['carta', 'declaracao', 'livre'].includes(t) ? TIPOS[t].nome : '', codigo: d.codigo || 'Rascunho',
    },
    saudacao: d.saudacao || '', blocos: semVazios(textoEmBlocos(d.corpo)), fecho: d.fecho || '',
    assinaturas: lerAssinaturas(d).map((a) => ({ nome: a.nome, cargo: a.cargo, registro: a.registro, linha: ['ata', 'termo'].includes(t) && !(a.equipe_id && a.rubrica),
      rubrica: !a.equipe_id || !a.rubrica ? undefined : rubricas ? rubricas[a.equipe_id] : 'caixa' })),
    anexos: d.anexos || '',
  };
}

// folhas em branco da Biblioteca: para baixar e usar fora do Universo
const BRANCAS = [
  { id: 'ficha', nome: 'Ficha em branco', desc: 'Tabela de campos para preencher à mão.', doc: { modelo: 'ficha', miolo: 'vazio',
    campos: [{ rotulo: 'Para', valor: '' }, { rotulo: 'Data', valor: '' }, { rotulo: 'Nº', valor: '' }, { rotulo: 'Assunto', valor: '', largo: true }] } },
  { id: 'levantamento', nome: 'Levantamento', desc: 'Ficha com quadrícula de pontos de 5 mm.', doc: { modelo: 'ficha', miolo: 'pontos',
    campos: [{ rotulo: 'Projeto', valor: '' }, { rotulo: 'Ambiente', valor: '' }, { rotulo: 'Data', valor: '' }, { rotulo: 'Folha', valor: '' }] } },
];
const EXEMPLO = () => ({ tipo: 'carta', codigo: 'CA-2026-0000', data: hoje(), destinatario: 'Nome do destinatário\nCargo\nOrganização', assunto: 'Assunto do documento', saudacao: 'Prezados,',
  corpo: 'Primeiro parágrafo do texto, com o assunto do documento apresentado de forma direta.\n\nSegundo parágrafo, com os detalhes, prazos ou condições.\n\nTerceiro parágrafo, para encerrar.',
  fecho: 'Atenciosamente,', assinaturas: [{ equipe_id: 'exemplo', rubrica: true, nome: 'Nome de quem assina', cargo: 'Cargo', registro: 'CAU/PB A000000-0' }] });

export function criarDocumentos({ esc, api, apiBinario, lerOdisse, lerCasca }) {
  let editor = null;      // { sair() } do editor aberto
  let levar = null;       // conteúdo levado pelo Duplicar até o editor novo
  const ctx = { esc, api, apiBinario, lerOdisse, editor: (v) => lerCasca()?.editor(v),
    duplicar(rota, conteudo) { levar = conteudo; location.hash = rota; } };
  window.addEventListener('beforeunload', (ev) => { if (editor?.sujo()) { ev.preventDefault(); ev.returnValue = ''; } });
  // saiu da página com algo por gravar: grava por baixo
  window.addEventListener('hashchange', () => { const e = editor; editor = null; e?.sair(); });

  async function abrirEditor(raiz, qual, ...args) {
    ctx.editor(true);
    raiz.innerHTML = '<p class="u-apoio em-espera">Carregando…</p>';
    const aqui = location.hash;
    try {
      const [m, marca] = await Promise.all([qual === 'apresentacao' ? import('./emissor-apresentacao.js') : import('./emissor-documento.js'), lerMarca()]);
      if (!raiz.isConnected || location.hash !== aqui) return;
      editor = await m.abrir(raiz, { ...ctx, marca }, ...args);
    } catch (e) {
      console.warn('Documentos', e);
      if (raiz.isConnected) raiz.innerHTML = `<p class="u-apoio em-espera">Não foi possível abrir: ${esc(e.message)}. <a href="#/documentos">Voltar a Documentos</a></p>`;
    }
  }

  // ---- início ---------------------------------------------------------------
  let filtro = 'todos', q = '';
  function inicio(raiz) {
    raiz.innerHTML = `<div class="ui-coluna">${cabecalho('Documentos')}
      <div class="em-novos">
        ${bandeja(`<div class="em-novo"><div class="em-novo__txt"><h2>Novo documento</h2><p>Na folha padrão, escrito direto na página.</p>
          <div class="em-novo__acoes">${Object.entries(TIPOS).map(([id, t]) => `<a class="em-botao" href="#/documentos/novo/${id}">${t.nome}</a>`).join('')}</div></div>
          <span class="em-mini em-mini--folha" aria-hidden="true"><span data-mini="folha"></span></span></div>`)}
        ${bandeja(`<div class="em-novo"><div class="em-novo__txt"><h2>Nova apresentação</h2><p>Páginas A4 na horizontal, montadas com os modelos.</p>
          <div class="em-novo__acoes"><span data-roteiros></span><a class="em-botao" href="#/documentos/nova-apresentacao">Em branco</a><button type="button" class="em-botao" data-outra>A partir de outra</button></div></div>
          <span class="em-minis" aria-hidden="true"><span class="em-mini em-mini--pagina"><span data-mini="capa"></span></span><span class="em-mini em-mini--pagina"><span data-mini="projeto"></span></span></span></div>`)}
      </div>
      <div data-arquivo></div></div>`;
    const caixa = raiz.querySelector('[data-arquivo]');
    let itens = lerCopia('documentos:arquivo');
    const desenhar = () => {
      const alvo = q.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const vistos = (itens || []).filter((x) => (filtro === 'roteiros' ? x.roteiro : !x.roteiro && (filtro === 'todos' || (filtro === 'apresentacoes') === x.apr)) && (!alvo
        || [x.codigo, x.nome, x.para, x.tipo].join(' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(alvo)));
      const foco = document.activeElement?.matches?.('[data-busca-doc]') ? document.activeElement.selectionStart : null;
      caixa.innerHTML = secao({ titulo: 'Arquivo', n: itens ? vistos.length : null,
        lado: segmentado([{ id: 'todos', rotulo: 'Todos' }, { id: 'documentos', rotulo: 'Documentos' }, { id: 'apresentacoes', rotulo: 'Apresentações' }, { id: 'roteiros', rotulo: 'Roteiros' }], filtro, 'arquivo', 'O que mostrar')
          + `<label class="em-busca">${icone('busca', 14, 1.8)}<input type="search" data-busca-doc placeholder="Código, assunto, pessoa" aria-label="Buscar no arquivo" value="${esc(q)}"></label>`,
        corpo: itens ? bandeja(lista({ colunas: '128px minmax(0,1.6fr) 160px minmax(0,1fr) 96px 104px', colunasCelular: 'minmax(0,1fr) auto',
          regua: [{ texto: 'Nº', celular: false }, { texto: 'Nome' }, { texto: 'Tipo', celular: false }, { texto: 'Para', celular: false }, { texto: 'Situação' }, { texto: 'Data', celular: false }],
          vazio: q ? 'Nada com essa busca.' : 'Nenhum documento ainda.',
          linhas: vistos.map((x) => ({ href: `#/documentos/${x.id}`, celulas: [
            { html: esc(x.codigo || '—'), celular: false }, { html: `<span class="ui-nome"><b>${esc(x.nome)}</b></span>` }, { html: esc(x.tipo), celular: false },
            { html: esc(x.para || '—'), celular: false }, { html: quando(x.roteiro ? 'Roteiro' : x.emitido ? 'Emitido' : 'Rascunho', x.emitido ? 'ok' : '') }, { html: esc(x.quando), celular: false }] })) }))
          : '<p class="u-apoio">Carregando…</p>' });
      if (foco != null) { const i = caixa.querySelector('[data-busca-doc]'); i.focus(); i.setSelectionRange(foco, foco); }
    };
    const roteiros = () => { const el = raiz.querySelector('[data-roteiros]'); if (el) el.outerHTML = `<span data-roteiros>${(itens || []).filter((x) => x.roteiro).map((x) => `<button type="button" class="em-botao" data-roteiro="${esc(x.id)}">${esc(x.roteiro)}</button>`).join('')}</span>`; };
    const dia = (iso) => {
      const d = new Date(iso), h = new Date(), de = (x) => x.toLocaleDateString('pt-BR');
      if (de(d) === de(h)) return `hoje, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
      return de(d) === de(new Date(h - 864e5)) ? 'ontem' : de(d);
    };
    const carregar = async () => {
      const [d, a] = await Promise.all([api('/api/v1/documentos?limite=200'), api('/api/v1/apresentacoes?limite=200&leve=1')]).catch(() => [{}, {}]);
      if (d.status !== 200 || a.status !== 200) { if (!itens && caixa.isConnected) caixa.innerHTML = `<p class="u-apoio">Não foi possível ler o arquivo (${esc(d.erro || a.erro || 'sem conexão')}).</p>`; return; }
      const novos = [
        ...d.itens.map((x) => ({ id: x.id, apr: false, em: x.atualizado_em, codigo: x.codigo, nome: x.assunto || x.titulo || 'Sem assunto', tipo: TIPOS[tipoDe(x)]?.nome || x.tipo,
          para: (x.destinatario || '').split('\n')[0], emitido: x.situacao === 'emitido', quando: x.situacao === 'emitido' ? curta(x.data) : dia(x.atualizado_em) })),
        ...a.itens.map((x) => ({ id: x.id, apr: true, roteiro: x.roteiro || '', em: x.atualizado_em, codigo: '', nome: x.roteiro || (x.titulo || 'Sem título').replace(/\s+/g, ' '), tipo: `Apresentação · ${x.n_paginas} pág.`, para: x.para,
          emitido: x.situacao === 'emitido', quando: x.situacao === 'emitido' ? curta(x.data) : dia(x.atualizado_em) })),
      ].sort((x, y) => (x.em < y.em ? 1 : -1));
      gravarCopia('documentos:arquivo', novos);
      if (!igual(novos, itens) && caixa.isConnected) { itens = novos; desenhar(); roteiros(); }
    };
    raiz.addEventListener('click', (ev) => {
      const s = ev.target.closest('[data-segmentado="arquivo"]');
      if (s) { filtro = s.dataset.valor; desenhar(); }
      if (ev.target.closest('[data-outra]')) deOutra();
      const ro = ev.target.closest('[data-roteiro]'); if (ro) comecarDe(ro.dataset.roteiro);
    });
    raiz.addEventListener('input', (ev) => { if (ev.target.matches('[data-busca-doc]')) { q = ev.target.value; desenhar(); } });
    desenhar(); roteiros();
    carregar();
    miniaturas(raiz);
  }

  async function miniaturas(raiz) {
    let m; try { m = await lerMarca(); } catch { return; }
    if (!raiz.isConnected) return;
    const por = (el, no, larg) => { const k = el.parentElement.clientWidth / larg; Object.assign(el.style, { width: `${larg}px`, transform: `scale(${k})` }); if (no) el.replaceChildren(no); };
    const folha = raiz.querySelector('[data-mini="folha"]');
    if (folha) { por(folha, null, 794); await m.doc.montar(folha, paraMontador(EXEMPLO()), m.rec); }
    for (const id of ['capa', 'projeto']) {
      const el = raiz.querySelector(`[data-mini="${id}"]`);
      if (el) por(el, pagina(m, id), 1123);
    }
  }
  const pagina = (m, id, variante) => m.apr.desenharPagina(m.apr.novaPagina(id, variante ? { variante } : {}), { rec: m.rec, titulo: '', tipo: 'Portfólio', ano: '2026', para: '',
    paginas: [{ abre: { nome: 'Projetos' } }], n: 4 }, 'exemplo');

  // de um roteiro ou de outra apresentação: as páginas vão, o registro é novo
  async function comecarDe(id) {
    const o = await api('/api/v1/apresentacoes/' + id).catch(() => ({}));
    if (o.status !== 200) { toque('Não foi possível ler essa apresentação.'); return false; }
    ctx.duplicar('#/documentos/nova-apresentacao', { ...o.registro, roteiro: null });
    return true;
  }
  async function deOutra() {
    gaveta.abrir({ titulo: 'A partir de outra', texto: 'A nova começa com as mesmas páginas e imagens. A original não muda.', corpo: '<div data-outras><p class="u-apoio">Carregando…</p></div>' });
    const r = await api('/api/v1/apresentacoes?limite=200&leve=1').catch(() => ({}));
    const c = document.querySelector('.ui-gaveta [data-outras]');
    if (!c) return;
    if (r.status !== 200) { c.innerHTML = '<p class="u-apoio">Não foi possível ler as apresentações.</p>'; return; }
    c.innerHTML = bandeja(lista({ colunas: 'minmax(0,1fr) auto', vazio: 'Nenhuma apresentação ainda.', linhas: r.itens.filter((x) => !x.roteiro).map((x) => ({ abre: x.id, dados: { outra: x.id }, celulas: [
      { html: `<span class="ui-nome"><b>${esc((x.titulo || 'Sem título').replace(/\s+/g, ' '))}</b></span>` }, { html: `${x.n_paginas} pág.`, fim: true }] })) }));
    c.addEventListener('click', async (ev) => {
      const l = ev.target.closest('[data-outra]');
      if (l && await comecarDe(l.dataset.outra)) gaveta.fechar(true);
    });
    c.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ev.target.closest('[data-outra]')?.click(); });
  }

  // ---- Biblioteca › Modelos de documentos ------------------------------------------
  const MODELOS = () => [
    { id: 'padrao', nome: 'Folha padrão', desc: 'Cartas, ofícios, declarações, memorandos, atas, relatórios e termos. Propostas, contratos e balanços saem nela também.', doc: paraMontador(EXEMPLO()), branco: { modelo: 'padrao', miolo: 'vazio' } },
    ...BRANCAS,
  ];
  async function ligarModelos(raiz) {
    if (!raiz) return;
    const modelos = MODELOS();
    raiz.innerHTML = `${secao({ titulo: 'Folhas', corpo: `<div class="modelos-grade">${modelos.map((x) => bandeja(`<article class="modelo-doc" data-modelo-id="${x.id}">
        <div class="modelo-folha"><div class="modelo-escala" data-folha></div></div>
        <div class="modelo-txt"><b>${esc(x.nome)}</b><span class="u-apoio">${esc(x.desc)}</span></div>
        <div class="modelo-acoes">${x.branco ? acao('Escrever', { href: '#/documentos' }) : ''}${acao(x.branco ? 'Baixar em branco' : 'Baixar PDF', { dados: { baixar: x.id } })}</div></article>`)).join('')}</div>` })}
      ${secao({ titulo: 'Páginas de apresentação', lado: acao('Nova apresentação', { href: '#/documentos/nova-apresentacao' }), corpo: bandeja('<div class="em-galeria" data-paginas><p class="u-apoio">Carregando…</p></div>') })}`;
    raiz.querySelectorAll('[data-baixar]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { const m = await lerMarca(); const x = modelos.find((y) => y.id === b.dataset.baixar); await m.doc.imprimir(x.branco || x.doc, m.rec, `odisse-folha-${x.id}${x.branco ? '-em-branco' : ''}`); }
      catch (e) { toque('Não foi possível montar o modelo: ' + e.message); }
      b.disabled = false;
    }));
    try {
      const m = await lerMarca();
      for (const x of modelos) {
        const alvo = raiz.querySelector(`[data-modelo-id="${x.id}"] [data-folha]`);
        if (!alvo || !raiz.isConnected) return;
        await m.doc.montar(alvo, x.doc, m.rec);
        Object.assign(alvo.style, { width: '794px', transform: `scale(${alvo.parentElement.clientWidth / 794})` });
      }
      const g = raiz.querySelector('[data-paginas]');
      const todos = m.apr.GRUPOS.flatMap(m.apr.doGrupo).flatMap((x) => (x.variantes || [{ id: 'a', nome: '' }]).map((v) => ({ x, v })));
      g.innerHTML = todos.map(({ x, v }) => `<figure><span class="em-mini em-mini--pagina"><span></span></span><figcaption>${esc(x.nome)}${v.nome ? ` <small>${esc(v.nome)}</small>` : ''}</figcaption></figure>`).join('');
      g.querySelectorAll('.em-mini > span').forEach((el, i) => { el.style.transform = `scale(${el.parentElement.clientWidth / 1123})`; el.replaceChildren(pagina(m, todos[i].x.id, todos[i].v.id)); });
    } catch { raiz.querySelectorAll('[data-folha], [data-paginas]').forEach((f) => { f.innerHTML = '<p class="u-apoio">Prévia indisponível.</p>'; }); }
  }

  return {
    ligarModelos,
    ligar(raiz) {
      const [a, b] = location.hash.split('?')[0].split('/').slice(2);
      const base = levar; levar = null;
      if (a === 'novo') return abrirEditor(raiz, 'documento', { tipo: TIPOS[b] ? b : 'carta', base });
      if (a === 'nova-apresentacao') return abrirEditor(raiz, 'apresentacao', { base });
      if (a) return abrirEditor(raiz, a.startsWith('apr_') ? 'apresentacao' : 'documento', { id: a });
      return inicio(raiz);
    },
  };
}
