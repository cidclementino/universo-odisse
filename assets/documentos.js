// Documentos (#/documentos): a entrada dos dois editores e o arquivo do que já foi feito.
//
//   #/documentos                         Novo documento · Nova apresentação · Arquivo (rascunhos e emitidos)
//   #/documentos/novo/<tipo>             folha padrão: carta, oficio, declaracao, memorando, ata, relatorio, termo ou livre (emissor-documento.js)
//   #/documentos/nova-apresentacao       páginas A4 na horizontal, com os modelos da Marca (emissor-paginas.js)
//   #/documentos/novo-caderno            folhas A4 na vertical, com texto que corre (o mesmo editor de páginas)
//   #/documentos/novo-caderno/corretor   o mesmo, do roteiro Para corretores, com o corretor que o Radar deixou na sessão
//   #/documentos/novo-formulario/<frm_…> um formulário do estúdio, para preencher (preenchimentos.js); o modelo mora em Formulários
//   #/documentos/<doc_… | apr_… | cad_… | rsp_…> o editor do que já existe
//
// O conteúdo fica no banco do Universo (documentos, apresentacoes, cadernos) e as imagens e os PDFs emitidos, no R2. O desenho das
// páginas é da Marca (marca.odisse.com.br/v1/documentos/). ligarModelos(): Biblioteca › Modelos de documentos.

import { cabecalho, secao, lista, bandeja, segmentado, quando, acao, icone, gaveta, toque } from '../base/v2/componentes.js';
import { lerCopia, gravarCopia, igual } from './memoria.js';
import { textoEmBlocos, semVazios } from './texto-blocos.js';
import { lerMarca, lerPdfjs, baixar, hoje, curta } from './emissor-comum.js';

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
      const [m, marca] = await Promise.all(qual === 'formulario' ? [import('./preenchimentos.js')]
        : [qual === 'documento' ? import('./emissor-documento.js') : import('./emissor-paginas.js'), lerMarca()]);
      if (!raiz.isConnected || location.hash !== aqui) return;
      const [a = {}] = args;
      // o preenchimento se redesenha ao finalizar e ao reabrir
      const recarregar = () => { editor = null; const nova = raiz.cloneNode(false); raiz.replaceWith(nova); abrirEditor(nova, qual, { id: location.hash.split('/')[2] }); };
      editor = await m.abrir(raiz, { ...ctx, marca, recarregar }, { ...a, qual });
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
          <div class="em-novo__acoes"><span data-roteiros="apresentacoes"></span><a class="em-botao" href="#/documentos/nova-apresentacao">Em branco</a><button type="button" class="em-botao" data-outra="apresentacoes">A partir de outra</button></div></div>
          <span class="em-minis" aria-hidden="true"><span class="em-mini em-mini--pagina"><span data-mini="capa"></span></span><span class="em-mini em-mini--pagina"><span data-mini="projeto"></span></span></span></div>`)}
        ${bandeja(`<div class="em-novo em-novo--cad"><div class="em-novo__txt"><h2>Novo caderno</h2><p>Folhas A4 na vertical, para ler sem ninguém explicando: release, material para corretores, dossiê. O texto corre, e os modelos entram no meio.</p>
          <div class="em-novo__acoes"><span data-roteiros="cadernos"></span><a class="em-botao" href="#/documentos/novo-caderno">Em branco</a><button type="button" class="em-botao" data-outra="cadernos">A partir de outro</button></div></div>
          <span class="em-minis em-minis--cad" aria-hidden="true">${['texto'].map((x) => `<span class="em-mini em-mini--cad"><span data-mini-cad="${x}"></span></span>`).join('')}</span></div>`)}
        ${bandeja(`<div class="em-novo"><div class="em-novo__txt"><h2>Novo formulário</h2><p>Os de uso interno, preenchidos pelo estúdio. Salva aos poucos e vira PDF ao finalizar.</p>
          <div class="em-novo__acoes" data-modelos></div></div>
          <span class="em-mini em-mini--folha em-mini--form" aria-hidden="true"><b>Formulário</b><i></i><i></i><u></u><u></u><i></i></span></div>`)}
      </div>
      <div data-arquivo></div></div>`;
    const caixa = raiz.querySelector('[data-arquivo]');
    let itens = lerCopia('documentos:arquivo')?.filter((x) => x.qual) || null;
    if (!itens?.length) itens = null;
    const desenhar = () => {
      const alvo = q.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const vistos = (itens || []).filter((x) => (filtro === 'roteiros' ? x.roteiro : !x.roteiro && (filtro === 'todos' || filtro === x.qual)) && (!alvo
        || [x.codigo, x.nome, x.para, x.tipo].join(' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(alvo)));
      const foco = document.activeElement?.matches?.('[data-busca-doc]') ? document.activeElement.selectionStart : null;
      caixa.innerHTML = secao({ titulo: 'Arquivo', n: itens ? vistos.length : null,
        lado: segmentado([{ id: 'todos', rotulo: 'Todos' }, { id: 'documentos', rotulo: 'Documentos' }, { id: 'apresentacoes', rotulo: 'Apresentações' }, { id: 'cadernos', rotulo: 'Cadernos' }, { id: 'formularios', rotulo: 'Formulários' }, { id: 'roteiros', rotulo: 'Roteiros' }], filtro, 'arquivo', 'O que mostrar')
          + `<label class="em-busca">${icone('busca', 14, 1.8)}<input type="search" data-busca-doc placeholder="Código, assunto, pessoa" aria-label="Buscar no arquivo" value="${esc(q)}"></label>`,
        corpo: itens ? bandeja(lista({ colunas: '128px minmax(0,1.6fr) 160px minmax(0,1fr) 124px 104px', colunasCelular: 'minmax(0,1fr) auto',
          regua: [{ texto: 'Nº', celular: false }, { texto: 'Nome' }, { texto: 'Tipo', celular: false }, { texto: 'Para', celular: false }, { texto: 'Situação' }, { texto: 'Data', celular: false }],
          vazio: q ? 'Nada com essa busca.' : 'Nenhum documento ainda.',
          linhas: vistos.map((x) => ({ href: `#/documentos/${x.id}`, celulas: [
            { html: esc(x.codigo || '—'), celular: false }, { html: `<span class="ui-nome"><b>${esc(x.nome)}</b></span>` }, { html: esc(x.tipo), celular: false },
            { html: esc(x.para || '—'), celular: false }, { html: x.qual === 'formularios' ? quando(x.emitido ? 'Finalizado' : `Aberto · ${x.feitas}/${x.total}`, x.emitido ? 'ok' : 'atencao') : quando(x.roteiro ? 'Roteiro' : x.emitido ? 'Emitido' : 'Rascunho', x.emitido ? 'ok' : '') }, { html: esc(x.quando), celular: false }] })) }))
          : '<p class="u-apoio">Carregando…</p>' });
      if (foco != null) { const i = caixa.querySelector('[data-busca-doc]'); i.focus(); i.setSelectionRange(foco, foco); }
    };
    const roteiros = () => raiz.querySelectorAll('[data-roteiros]').forEach((el) => { el.innerHTML = (itens || []).filter((x) => x.roteiro && x.qual === el.dataset.roteiros).map((x) => `<button type="button" class="em-botao" data-roteiro="${esc(x.id)}">${esc(x.roteiro)}</button>`).join(''); });
    // os modelos do estúdio, para começar um; sem nenhum, o caminho para montar o primeiro
    let modelos = lerCopia('documentos:modelos');
    const botoes = () => { const el = raiz.querySelector('[data-modelos]'); if (!el || !modelos) return;
      const l = modelos.length > 6 ? modelos.slice(0, 5) : modelos;
      el.innerHTML = l.map((x) => `<a class="em-botao" href="#/documentos/novo-formulario/${esc(x.id)}">${esc(x.nome)}</a>`).join('')
        + (l.length < modelos.length ? '<button type="button" class="em-botao" data-todos-modelos>Ver todos</button>' : modelos.length ? '' : '<a class="em-botao" href="#/formularios">Montar o primeiro modelo</a>'); };
    const todosModelos = () => gaveta.abrir({ titulo: 'Novo formulário', corpo: bandeja(lista({ colunas: 'minmax(0,1fr)', linhas: modelos.map((x) => ({ href: `#/documentos/novo-formulario/${x.id}`, celulas: [{ html: `<span class="ui-nome"><b>${esc(x.nome)}</b></span>` }] })) })) })
      .addEventListener('click', (ev) => { if (ev.target.closest('a')) gaveta.fechar(true); });
    const dia = (iso) => {
      const d = new Date(iso), h = new Date(), de = (x) => x.toLocaleDateString('pt-BR');
      if (de(d) === de(h)) return `hoje, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
      return de(d) === de(new Date(h - 864e5)) ? 'ontem' : de(d);
    };
    const carregar = async () => {
      const [d, a, c, p] = await Promise.all([api('/api/v1/documentos?limite=200'), api('/api/v1/apresentacoes?limite=200&leve=1'), api('/api/v1/cadernos?limite=200&leve=1'), api('/api/v1/preenchimentos')]).catch(() => [{}, {}, {}, {}]);
      if (p.status === 200) { modelos = p.modelos; gravarCopia('documentos:modelos', modelos); botoes(); }
      if (d.status !== 200 || a.status !== 200) { if (!itens && caixa.isConnected) caixa.innerHTML = `<p class="u-apoio">Não foi possível ler o arquivo (${esc(d.erro || a.erro || 'sem conexão')}).</p>`; return; }
      const novos = [
        ...d.itens.map((x) => ({ id: x.id, qual: 'documentos', em: x.atualizado_em, codigo: x.codigo, nome: x.assunto || x.titulo || 'Sem assunto', tipo: TIPOS[tipoDe(x)]?.nome || x.tipo,
          para: (x.destinatario || '').split('\n')[0], emitido: x.situacao === 'emitido', quando: x.situacao === 'emitido' ? curta(x.data) : dia(x.atualizado_em) })),
        ...[['apresentacoes', 'Apresentação', a.itens], ['cadernos', 'Caderno', c.itens || []]].flatMap(([qual, nome, l]) => l.map((x) => ({ id: x.id, qual, roteiro: x.roteiro || '', em: x.atualizado_em, codigo: '', nome: x.roteiro || (x.titulo || 'Sem título').replace(/\s+/g, ' '),
          tipo: qual === 'cadernos' ? nome : `${nome} · ${x.n_paginas} pág.`, para: (x.para || '').replace(/\n/g, ', '), emitido: x.situacao === 'emitido', quando: x.situacao === 'emitido' ? curta(x.data) : dia(x.atualizado_em) }))),
        ...(p.itens || []).map((x) => ({ id: x.id, qual: 'formularios', em: x.atualizado_em, codigo: '', nome: x.titulo || x.formulario, tipo: x.formulario, para: [x.projeto, x.responsavel].filter(Boolean).join(' · '),
          emitido: x.estado === 'enviada', feitas: x.feitas, total: x.total, quando: x.estado === 'enviada' ? curta(x.enviada_em) : dia(x.atualizado_em) })),
      ].sort((x, y) => (x.em < y.em ? 1 : -1));
      gravarCopia('documentos:arquivo', novos);
      if (!igual(novos, itens) && caixa.isConnected) { itens = novos; desenhar(); roteiros(); }
    };
    raiz.addEventListener('click', (ev) => {
      const s = ev.target.closest('[data-segmentado="arquivo"]');
      if (s) { filtro = s.dataset.valor; desenhar(); }
      const ou = ev.target.closest('.em-novo [data-outra]'); if (ou) deOutra(ou.dataset.outra);
      if (ev.target.closest('[data-todos-modelos]')) todosModelos();
      const ro = ev.target.closest('[data-roteiro]'); if (ro) comecarDe(ro.dataset.roteiro);
    });
    raiz.addEventListener('input', (ev) => { if (ev.target.matches('[data-busca-doc]')) { q = ev.target.value; desenhar(); } });
    desenhar(); roteiros(); botoes();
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
    raiz.querySelectorAll('[data-mini-cad]').forEach((el) => por(el, folha4(m, el.dataset.miniCad), 794));
  }
  const pagina = (m, id, variante) => m.apr.desenharPagina(m.apr.novaPagina(id, variante ? { variante } : {}), { rec: m.rec, titulo: '', tipo: 'Portfólio', ano: '2026', para: '',
    paginas: [{ abre: { nome: 'Projetos' } }], n: 4 }, 'exemplo');

  const folha4 = (m, id, variante) => m.cad.desenharPagina(m.cad.novaPagina(id, variante ? { variante } : {}), { rec: m.rec, titulo: '', tipo: 'Release', ano: '2026', para: '', paginas: [{ id: 'x', abre: { nome: 'Projetos' } }], n: 4 }, 'exemplo');

  // de um roteiro ou de outra apresentação (ou caderno): as páginas vão, o registro é novo
  async function comecarDe(id) {
    const cad = id.startsWith('cad_'), o = await api(`/api/v1/${cad ? 'cadernos' : 'apresentacoes'}/${id}`).catch(() => ({}));
    if (o.status !== 200) { toque('Não foi possível ler essas páginas.'); return false; }
    ctx.duplicar(cad ? '#/documentos/novo-caderno' : '#/documentos/nova-apresentacao', { ...o.registro, ...(cad ? { para: '', contato: null } : {}), roteiro: null });
    return true;
  }
  // o Radar deixa o corretor na sessão (nada dele vai no endereço): o caderno nasce do roteiro, já com o nome dele
  async function doRadar() {
    let c = null; try { c = JSON.parse(sessionStorage.getItem('universo:caderno')); sessionStorage.removeItem('universo:caderno'); } catch { /* sem sessão */ }
    const o = await api('/api/v1/cadernos/cad_roteiro_corretores').catch(() => ({})), reg = o.status === 200 && !o.registro.arquivado_em ? o.registro : null;
    if (!reg && !c) { location.replace('#/documentos/novo-caderno'); return; }
    ctx.duplicar('#/documentos/novo-caderno', { titulo: reg?.titulo || '', tipo: reg?.tipo || '', projeto_id: null, paginas: reg?.paginas || '[]', roteiro: null,
      para: c ? [c.nome, c.empresa !== c.nome && c.empresa].filter(Boolean).join('\n') : '', contato: c });
  }
  async function deOutra(qual) {
    const cad = qual === 'cadernos';
    gaveta.abrir({ titulo: cad ? 'A partir de outro' : 'A partir de outra', texto: cad ? 'O novo começa com as mesmas páginas e imagens. O original não muda.' : 'A nova começa com as mesmas páginas e imagens. A original não muda.', corpo: '<div data-outras><p class="u-apoio">Carregando…</p></div>' });
    const r = await api(`/api/v1/${qual}?limite=200&leve=1`).catch(() => ({}));
    const c = document.querySelector('.ui-gaveta [data-outras]');
    if (!c) return;
    if (r.status !== 200) { c.innerHTML = '<p class="u-apoio">Não foi possível ler a lista.</p>'; return; }
    c.innerHTML = bandeja(lista({ colunas: 'minmax(0,1fr) auto', vazio: cad ? 'Nenhum caderno ainda.' : 'Nenhuma apresentação ainda.', linhas: r.itens.filter((x) => !x.roteiro).map((x) => ({ abre: x.id, dados: { outra: x.id }, celulas: [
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
    { id: 'formulario', nome: 'Formulário preenchido', desc: 'O PDF das respostas: formulários do estúdio, ao finalizar, e de cliente, ao concluir.', ir: ['Preencher', '#/documentos'], pdf: true },
    ...BRANCAS,
  ];
  // o papel dos formulários não é da Marca: sai do montador do próprio PDF, e a prévia é a primeira página dele
  let exemplo = null;
  const pdfExemplo = () => (exemplo ||= import('./formularios-pdf.js').then((m) => m.montarPdfExemplo()).catch((e) => { exemplo = null; throw e; }));
  async function previaPdf(alvo) {
    const [blob, lib] = await Promise.all([pdfExemplo(), lerPdfjs()]);
    const tarefa = lib.getDocument({ data: await blob.arrayBuffer() }), p = await (await tarefa.promise).getPage(1);
    const v = p.getViewport({ scale: (alvo.parentElement.clientWidth || 320) * Math.max(2, devicePixelRatio || 1) / p.getViewport({ scale: 1 }).width });
    const tela = Object.assign(document.createElement('canvas'), { width: v.width, height: v.height });
    tela.style.cssText = 'display:block;width:100%';
    await p.render({ canvasContext: tela.getContext('2d'), viewport: v }).promise;
    alvo.replaceChildren(tela);
    tarefa.destroy();
  }
  async function ligarModelos(raiz) {
    if (!raiz) return;
    const modelos = MODELOS();
    raiz.innerHTML = `${secao({ titulo: 'Folhas', corpo: `<div class="modelos-grade">${modelos.map((x) => bandeja(`<article class="modelo-doc" data-modelo-id="${x.id}">
        <div class="modelo-folha"><div class="modelo-escala" data-folha></div></div>
        <div class="modelo-txt"><b>${esc(x.nome)}</b><span class="u-apoio">${esc(x.desc)}</span></div>
        <div class="modelo-acoes">${x.branco ? acao('Escrever', { href: '#/documentos' }) : x.ir ? acao(x.ir[0], { href: x.ir[1] }) : ''}${acao(x.branco ? 'Baixar em branco' : x.pdf ? 'Baixar exemplo' : 'Baixar PDF', { dados: { baixar: x.id } })}</div></article>`)).join('')}</div>` })}
      ${secao({ titulo: 'Páginas de apresentação', lado: acao('Nova apresentação', { href: '#/documentos/nova-apresentacao' }), corpo: bandeja('<div class="em-galeria" data-paginas><p class="u-apoio">Carregando…</p></div>') })}
      ${secao({ titulo: 'Folhas de caderno', lado: acao('Novo caderno', { href: '#/documentos/novo-caderno' }), corpo: bandeja('<div class="em-galeria em-galeria--cad" data-cadernos><p class="u-apoio">Carregando…</p></div>') })}`;
    raiz.querySelectorAll('[data-baixar]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { const x = modelos.find((y) => y.id === b.dataset.baixar);
        if (x.pdf) { baixar(await pdfExemplo(), 'odisse-folha-formulario-exemplo.pdf'); b.disabled = false; return; }
        const m = await lerMarca(); await m.doc.imprimir(x.branco || x.doc, m.rec, `odisse-folha-${x.id}${x.branco ? '-em-branco' : ''}`); }
      catch (e) { toque('Não foi possível montar o modelo: ' + e.message); }
      b.disabled = false;
    }));
    try {
      const m = await lerMarca();
      for (const x of modelos) {
        const alvo = raiz.querySelector(`[data-modelo-id="${x.id}"] [data-folha]`);
        if (!alvo || !raiz.isConnected) return;
        if (x.pdf) { previaPdf(alvo).catch((e) => { console.warn('prévia do PDF', e); alvo.innerHTML = '<p class="u-apoio">Prévia indisponível.</p>'; }); continue; }
        await m.doc.montar(alvo, x.doc, m.rec);
        Object.assign(alvo.style, { width: '794px', transform: `scale(${alvo.parentElement.clientWidth / 794})` });
      }
      const g = raiz.querySelector('[data-paginas]');
      const encher = (g, A, larg, cls, desenho) => {
        const todos = A.GRUPOS.flatMap(A.doGrupo).flatMap((x) => (x.variantes || [{ id: 'a', nome: '' }]).map((v) => ({ x, v })));
        g.innerHTML = todos.map(({ x, v }) => `<figure><span class="em-mini ${cls}"><span></span></span><figcaption>${esc(x.nome)}${v.nome ? ` <small>${esc(v.nome)}</small>` : ''}</figcaption></figure>`).join('');
        g.querySelectorAll('.em-mini > span').forEach((el, i) => { el.style.transform = `scale(${el.parentElement.clientWidth / larg})`; el.replaceChildren(desenho(m, todos[i].x.id, todos[i].v.id)); });
      };
      encher(g, m.apr, 1123, 'em-mini--pagina', pagina);
      encher(raiz.querySelector('[data-cadernos]'), m.cad, 794, 'em-mini--cad', folha4);
    } catch { raiz.querySelectorAll('[data-folha], [data-paginas], [data-cadernos]').forEach((f) => { f.innerHTML = '<p class="u-apoio">Prévia indisponível.</p>'; }); }
  }

  return {
    ligarModelos,
    ligar(raiz) {
      const [a, b] = location.hash.split('?')[0].split('/').slice(2);
      const base = levar; levar = null;
      if (a === 'novo') return abrirEditor(raiz, 'documento', { tipo: TIPOS[b] ? b : 'carta', base });
      if (a === 'nova-apresentacao') return abrirEditor(raiz, 'apresentacao', { base });
      if (a === 'novo-caderno' && b === 'corretor' && !base) return doRadar();
      if (a === 'novo-caderno') return abrirEditor(raiz, 'caderno', { base });
      if (a === 'novo-formulario') return abrirEditor(raiz, 'formulario', { modelo: b });
      if (a) return abrirEditor(raiz, { apr: 'apresentacao', cad: 'caderno', rsp: 'formulario' }[a.slice(0, 3)] || 'documento', { id: a });
      return inicio(raiz);
    },
  };
}
