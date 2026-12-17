// Universo — publicações do Odisse: posts 3:4 e stories 9:16 (Instagram) e pins 2:3 (Pinterest).
// Duas vistas: início (subpágina do formato: criar + arquivo, nas peças da base/v2) e editor de uma publicação.
// O editor é o mesmo para todos os formatos; muda o canvas, o repertório de modelos e os campos do canal.
// Gerar arquivos (exportar, enviar ao pool) funciona com qualquer publicação, aberta ou não: as funções recebem
// a publicação (`p`, padrão a aberta) e passam uma de cada vez pelo #exportador.

import { NUCLEOS, ORDEM_NUCLEOS, carregarNucleos } from './nucleos.js';
import { GRUPOS_NATUREZA, nomeDaNatureza } from './natureza.js';
import * as pinterest from './pinterest.js';
import * as pool from './pool.js';
import { renderCalendario } from './pagina-calendario.js';
import { renderEstrategia } from './pagina-estrategia.js';
import { mao, lerMao } from './marks.js';
import { lerArquivo, tratar } from './imaging.js';
import * as video from './video.js';
import * as local from './store.js';
import * as nuvem from './nuvem.js';
import { carregarPadroes, atualizarDaNuvem as padroesDaNuvem } from './padroes.js';
import { renderPadroes } from './pagina-padroes.js';
import { renderMetricas } from './pagina-metricas.js';
import {
  ehV2, SISTEMA, FORMATOS, COMBINACOES, TEXTOS, universaisDo, SEQUENCIA, CARD_NOVO, cardV2, universalDe, varianteDe, codigoV2,
  corDe, slotsV2, renderCardV2, conferirTextos, tratamentoDiagrama, temDiagrama, nomeV2, esquemaV2, trechosDe, TONS,
} from './universais.js';
import { abas, cabecalho, segmentado, secao, bandeja, lista, etiqueta, quando, acao, link, icone, medidor, gaveta, esc } from '/base/v2/componentes.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const VERSAO = 5; // 5: só o sistema v2 (universais); as publicações anteriores ficam arquivadas, como registro
const LARG = 1080;
/** 7.5 → "7,5 s" */
const segundos = (n) => `${String(Math.round(n * 10) / 10).replace('.', ',')} s`;
/** Ícone (i): o texto de ajuda aparece ao pousar o mouse. */
const info = (txt) => (txt ? ` <span class="info" tabindex="0" data-info="${esc(txt)}">i</span>` : '');

// ---------------------------------------------------------------------------
// Preferências de interface (por navegador)

const prefs = (() => {
  let p = {};
  try { p = JSON.parse(localStorage.getItem('universo-prefs') || '{}'); } catch { /* sem storage */ }
  return {
    get: (k, d) => (k in p ? p[k] : d),
    set: (k, v) => { p[k] = v; try { localStorage.setItem('universo-prefs', JSON.stringify(p)); } catch { /* */ } },
  };
})();

// ---------------------------------------------------------------------------
// Guias de composição (só no editor; não entram na exportação)

/** Guias na altura do canvas do formato (1440 no post, 1920 no story, 1620 no pin). O recorte quadrado só existe no post; a área livre, no story. */
const guiasSvg = (alt) => `<svg class="guias" viewBox="0 0 1080 ${alt}" preserveAspectRatio="none" aria-hidden="true">
  <g class="g-diagonais"><path d="M0 0L1080 ${alt}M1080 0L0 ${alt}"/></g>
  <g class="g-tercos"><path d="M360 0V${alt}M720 0V${alt}M0 ${alt / 3}H1080M0 ${(2 * alt) / 3}H1080"/></g>
  ${alt === 1440 ? '<g class="g-quadrado"><path class="veu-q" d="M0 0H1080V180H0ZM0 1260H1080V1440H0Z"/><rect x="0" y="180" width="1080" height="1080"/></g>' : ''}
  ${alt === 1920 ? '<g class="g-livre"><path class="veu-q" d="M0 0H1080V250H0ZM0 1670H1080V1920H0Z"/><path d="M0 250H1080M0 1670H1080"/></g>' : ''}
</svg>`;
const GUIAS = [
  ['diagonais', 'Diagonais', 'Diagonais do card, de canto a canto'],
  ['tercos', 'Terços', 'Regra dos terços: o card dividido em três, na horizontal e na vertical'],
  ['quadrado', '1080×1080', 'Recorte quadrado do grid do perfil (y 180 a 1260)', '3x4'],
  ['livre', 'Área livre', 'O que o Instagram cobre no story: 250 px no topo e 250 px na base', '9x16'],
];

function renderGuias() {
  const ativas = prefs.get('guias', []);
  $('#guias').innerHTML = GUIAS.filter((g) => !g[3] || g[3] === formatoDe(pub)).map(([id, rot, dica]) =>
    `<button class="${ativas.includes(id) ? 'ativo' : ''}" data-guia="${id}" title="${dica}" aria-pressed="${ativas.includes(id)}">${rot}</button>`).join('');
  GUIAS.forEach(([id]) => $('#palco').classList.toggle(`com-${id}`, ativas.includes(id)));
}

// ---------------------------------------------------------------------------
// Estado

let pub = null;          // publicação aberta no editor
let resumos = [];        // arquivo (local + nuvem)
let modo = prefs.get('modo', '3');
const imagens = new Map(); // ref → dataURL original

const nucleo = () => NUCLEOS[pub.nucleo] || NUCLEOS.estudio;
const cardAtivo = () => pub?.cards[pub.ativo];

// Formatos: '3x4' (posts do Instagram, padrão das publicações antigas), '9x16' (stories) e 'pin' (Pinterest).
const formatoDe = (p) => p?.formato || '3x4';
const ehPin = (p = pub) => formatoDe(p) === 'pin';
const ehStory = (p = pub) => formatoDe(p) === '9x16';
/** "1080 × 1440": o tamanho dos arquivos do formato. */
const tamanhoDe = (p = pub) => `${FORMATOS[formatoDe(p)].larg} × ${FORMATOS[formatoDe(p)].alt}`;
/** Classe de proporção das miniaturas ('' no post). */
const classeDoFormato = (f) => ({ pin: ' is-pin', '9x16': ' is-story' }[f] || '');
const altDe = (p = pub) => FORMATOS[formatoDe(p)].canvas[1];
/** Subpáginas de Publicações: [rota, formato, nome]. */
const SUBPAGINAS = [['posts', '3x4', 'Posts 3:4'], ['stories', '9x16', 'Stories 9:16'], ['pins', 'pin', 'Pins 2:3']];
const rotaDoFormato = (f) => SUBPAGINAS.find((x) => x[1] === f)?.[0] || 'posts';
let formatoInicio = prefs.get('formatoInicio', '3x4');
/** As informações padrão lembradas por núcleo são separadas por formato. */
const chaveGlobais = (nucleoId, formato) => ({ pin: 'globais-pin:', '9x16': 'globais-story:' }[formato] || 'globais:') + nucleoId;

/** Card novo: o universal pedido, na cor dada; o pin já nasce com os campos do Pinterest. */
function novoCard(modelo, variante, cor, p) {
  const c = cardV2(uid('c'), modelo, variante, cor);
  if (ehPin(p)) c.pin = pinterest.pinVazio(p.nucleo);
  return c;
}

/** Publicação nova (posts, stories ou pins). O núcleo começa no Estúdio e se troca no editor. */
async function novaPublicacao(formato = '3x4', nucleoId = 'estudio') {
  const agora = new Date().toISOString();
  const p = {
    id: uid('p'), versao: VERSAO, sistema: SISTEMA, formato, nucleo: nucleoId, natureza: '', titulo: '',
    globais: { artefato: '', codigo: '' }, cards: [], ativo: 0, criado: agora, atualizado: agora, capa: '',
  };
  if (formato === 'pin') {
    // link de cada projeto; créditos lembrados do último projeto de pins do núcleo
    const ultimos = (await local.lerMeta(chaveGlobais(nucleoId, formato))) || {};
    Object.assign(p.globais, {
      link: '', origem: ultimos.origem || 'acervo',
      creditos: ultimos.creditos ?? pinterest.CREDITOS[nucleoId].pt,
      creditosEn: ultimos.creditosEn ?? pinterest.CREDITOS[nucleoId].en,
    });
  }
  p.cards = SEQUENCIA[formato].map(([m, v]) => novoCard(m, v, 'cor1', p));
  return p;
}

const tituloDe = (p) => (ehV2(p) ? nomeV2(p) : p.titulo || p.globais?.projeto || 'Sem título');
/** Nome do projeto para os links dos pins (utm_campaign). */
const projetoDe = (p) => p.titulo || p.globais?.projeto || '';

// ---------------------------------------------------------------------------
// Salvamento
// - rascunho: cada alteração vai para o navegador (IndexedDB), automaticamente;
// - nuvem: ao criar, no botão Salvar (Ctrl+S), ao exportar, ao sair do editor
//   e a cada 20 minutos se houver alteração.
// Publicação já no pool e alterada depois do envio: depois de salvar na nuvem, o pool é atualizado sozinho
// (reenvio automático; o que já foi publicado não muda). `enviadoEm` guarda a hora do último envio.

const AUTOSALVAR_MIN = 20;
let timerLocal;
const pendente = () => !!pub && (pub.atualizado || '') > (pub.salvoEm || '');

function salvar() {
  if (!pub) return;
  pub.atualizado = new Date().toISOString();
  status('pendente');
  clearTimeout(timerLocal);
  timerLocal = setTimeout(async () => {
    renderSituacao();
    await local.gravarPub(pub);
    await local.gravarMeta(chaveGlobais(pub.nucleo, formatoDe(pub)), pub.globais);
  }, 350);
}

/** Grava a publicação na nuvem (capa, imagens e o JSON) e a cópia deste navegador. Serve à aberta e a qualquer outra. */
async function gravarNaNuvem(p) {
  p.capa = await gerarCapa(p).catch(() => p.capa);
  for (const ref of local.refsDe(p)) await garantirImagemNaNuvem(ref);
  const marca = p.atualizado;
  await nuvem.gravar({ ...p, salvoEm: marca });
  p.salvoEm = marca;
  await local.gravarPub(p);
}

let salvando = null;
async function salvarNaNuvem({ silencioso = false } = {}) {
  if (!pub) return;
  if (salvando) return salvando;
  const alvo = pub;
  status('salvando');
  salvando = (async () => {
    try {
      await gravarNaNuvem(alvo);
      status(pub === alvo && pendente() ? 'pendente' : 'salvo', alvo.salvoEm);
      if (!silencioso) aviso('Publicação salva.');
      if (precisaReenvio(alvo)) reenviarAutomatico(alvo);
    } catch (e) {
      console.warn(e);
      if (e.message === 'senha incorreta') return sair();
      status('erro', e.message);
      if (!silencioso) aviso('Não foi possível salvar na nuvem. O rascunho continua neste computador.');
    } finally {
      salvando = null;
    }
  })();
  return salvando;
}

setInterval(() => { if (pendente()) salvarNaNuvem({ silencioso: true }); }, AUTOSALVAR_MIN * 60 * 1000);

const enviadas = new Set();
async function garantirImagemNaNuvem(ref) {
  if (enviadas.has(ref)) return;
  const src = imagens.get(ref) || (await local.lerImg(ref));
  if (!src) return;
  if (!(await nuvem.existeImg(ref))) await nuvem.enviarImg(ref, src);
  enviadas.add(ref);
}

// ---- Situação no pool -----------------------------------------------------------
// Cada publicação vira um item do pool (carrossel: pl-<publicação>) ou um por pin (pl-<card>), com `pub` apontando
// para ela. A situação mostrada no arquivo e no editor sai daí.

const itensDoPool = (id) => pool.lista().filter((it) => it.pub === id);
/** Publicações enviadas antes de existir `enviadoEm`: vale o momento em que foram abertas no editor. */
const abertura = new WeakMap();

/** Alterada depois do envio: salva depois do último envio, com algo ainda não publicado no pool. */
function alteradaDepoisDoEnvio(r) {
  const ref = r.enviadoEm || abertura.get(r) || '';
  return !!ref && (r.atualizado || '') > ref && itensDoPool(r.id).some((it) => it.status !== 'publicado');
}
const precisaReenvio = (p) => alteradaDepoisDoEnvio(p);

/** Resumo da publicação no pool: { estado, itens, noPool, total, agendados, publicados, primeiro, alterada }. */
function situacaoNoPool(r) {
  const itens = itensDoPool(r.id);
  const pin = (r.formato || '3x4') === 'pin';
  const total = pin ? (r.ncards ?? r.cards?.length ?? 0) : 1;
  const noPool = pin ? new Set(itens.map((it) => it.card)).size : (itens.length ? 1 : 0);
  const agendados = itens.filter((it) => it.status === 'agendado');
  const publicados = itens.filter((it) => it.status === 'publicado');
  const ordem = (a, b) => (a.dia || '9').localeCompare(b.dia || '9');
  let estado = 'fora';
  if (itens.length) estado = publicados.length === itens.length ? 'publicado' : agendados.length ? 'agendado' : 'pronto';
  return {
    estado, itens, noPool, total, faltam: Math.max(0, total - noPool),
    agendados: agendados.length, publicados: publicados.length,
    proximo: agendados.sort(ordem)[0] || null,
    ultimoPublicado: publicados.sort((a, b) => (b.publicadoEm || b.dia || '').localeCompare(a.publicadoEm || a.dia || ''))[0] || null,
    primeiro: [...itens].sort(ordem)[0] || null,
    alterada: !!itens.length && alteradaDepoisDoEnvio(r),
  };
}

/** Texto e tom da situação (Quando da v2). */
function textoSituacao(r, s = situacaoNoPool(r)) {
  const pin = (r.formato || '3x4') === 'pin';
  if (tarefas.has(r.id)) return [tarefas.get(r.id), 'atencao'];
  if (s.estado === 'fora') return ['Fora do pool', ''];
  if (s.alterada) return [pin ? 'Alterado depois do envio' : 'Alterada depois do envio', 'atencao'];
  if (pin) {
    if (s.estado === 'publicado') return [`${s.publicados} ${s.publicados === 1 ? 'publicado' : 'publicados'}`, 'ok'];
    if (!s.agendados && !s.publicados) return ['No pool, para agendar', ''];
    return [`${s.agendados} ${s.agendados === 1 ? 'agendado' : 'agendados'} · ${s.publicados} ${s.publicados === 1 ? 'publicado' : 'publicados'}`, s.agendados ? 'hora' : ''];
  }
  if (s.estado === 'publicado') return [`Publicada em ${pool.dataCurta(s.ultimoPublicado?.publicadoEm || s.ultimoPublicado?.dia)}`, 'ok'];
  if (s.estado === 'agendado') return [`Agendada · ${pool.dataLonga(s.proximo.dia).replace(/\/\d{4}$/, '')}`, 'hora'];
  return ['No pool, para agendar', ''];
}

function status(tipo, detalhe = '') {
  const el = $('#sinc');
  el.dataset.estado = tipo;
  const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');
  $('#sincTxt').textContent = {
    pendente: 'Alterações não salvas',
    salvando: 'Salvando…',
    salvo: detalhe ? `Salvo às ${hora(detalhe)}` : 'Salvo',
    erro: 'Erro ao salvar',
    pronto: '',
  }[tipo] ?? tipo;
  el.title = tipo === 'erro' ? `Não foi possível salvar na nuvem (${detalhe}). O rascunho continua neste computador.` : '';
  $('#btSalvar').disabled = tipo === 'salvando';
}

function aviso(msg) {
  const el = $('#aviso');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => el.classList.remove('on'), 2600);
}

// ---------------------------------------------------------------------------
// Imagens: originais em memória/IndexedDB/nuvem; tratadas só em memória

async function carregarImagens(p) {
  const faltando = [];
  for (const ref of local.refsDe(p)) {
    if (imagens.has(ref)) continue;
    const src = await local.lerImg(ref);
    if (src) imagens.set(ref, src);
    else faltando.push(ref);
  }
  if (faltando.length) {
    await Promise.all(faltando.map(async (ref) => {
      try {
        const src = await nuvem.baixarImg(ref);
        imagens.set(ref, src);
        await local.gravarImg(ref, src);
        enviadas.add(ref);
      } catch (e) { console.warn('imagem não encontrada', ref, e); }
    }));
  }
}

const tratadas = new Map();
let timerReTrilho;
/** Só o Diagrama tem tratamento: a imagem em duas cores da combinação do card (null nos demais). */
const tratamentoDe = (card, p) => (temDiagrama(card) ? tratamentoDiagrama(corDe(card, p)) : null);
const chaveTrat = (trat, ref) => `${trat.paradas.join(',')}:${ref}`;
function fonteImagem(card, slot, p = pub) {
  const im = card.imgs[slot];
  const src = im?.ref ? imagens.get(im.ref) : im?.src;
  if (!src) return null;
  const trat = tratamentoDe(card, p);
  if (!trat) return src;
  const k = chaveTrat(trat, im.ref || card.id + slot);
  if (typeof tratadas.get(k) === 'string') return tratadas.get(k);
  if (!tratadas.has(k)) {
    tratadas.set(k, null);
    tratar(src, trat).then((out) => {
      tratadas.set(k, out);
      clearTimeout(timerReTrilho);
      timerReTrilho = setTimeout(() => { if (pub && p === pub) { renderTrilho(); renderImagens(); } }, 30);
    });
  }
  return src;
}
async function aguardarTratamentos(cards, p = pub) {
  const tarefas = [];
  for (const c of cards) {
    const trat = tratamentoDe(c, p);
    if (!trat) continue;
    for (const im of Object.values(c.imgs || {})) {
      const src = im?.ref ? imagens.get(im.ref) : null;
      const k = chaveTrat(trat, im?.ref);
      if (src && typeof tratadas.get(k) !== 'string') tarefas.push(tratar(src, trat).then((o) => tratadas.set(k, o)));
    }
  }
  await Promise.all(tarefas);
}

// ---------------------------------------------------------------------------
// Texto editado: só negrito e quebra de linha

function limparHtml(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  let out = '';
  const andar = (no) => {
    for (const c of no.childNodes) {
      if (c.nodeType === 3) out += c.textContent.replace(/[&<>]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
      else if (c.nodeType === 1) {
        const tag = c.tagName;
        if (tag === 'BR') out += '<br>';
        else if (tag === 'B' || tag === 'STRONG') { out += '<b>'; andar(c); out += '</b>'; }
        else if (tag === 'DIV' || tag === 'P') { if (out && !out.endsWith('<br>')) out += '<br>'; andar(c); }
        else andar(c);
      }
    }
  };
  andar(tpl.content);
  out = out.replace(/(<br>)+$/, '');
  return out === '<br>' ? '' : out;
}

// ===========================================================================
// INÍCIO — criar e arquivo (peças da base/v2)
//
// Abas (Posts 3:4 · Stories 9:16 · Pins 2:3) → Cabeçalho → os cartões de núcleo para criar → Seção Arquivo: busca, núcleo, natureza,
// Ativas/Arquivadas, ordem e vista (Grade · Lista). Cada publicação mostra a situação no pool, as datas
// automáticas (criada, último salvamento, envio) e a ação do momento: Enviar ao pool, ou Abrir no calendário.
// Alterada depois do envio: o pool é atualizado sozinho, em segundo plano (uma publicação de cada vez).

const ui = {
  filtro: 'todos',
  natureza: 'todas', // id, 'todas' ou 'sem'
  busca: '',
  arquivadas: false,
  vista: prefs.get('pubVista', 'grade'),
  ordem: prefs.get('pubOrdem', 'salva'),
};

// Arquivo de publicações: o que está neste navegador aparece na hora; a lista da nuvem é consultada
// por baixo, no máximo uma vez por minuto (ou na hora, quando `forcar`), e a tela se ajusta se algo mudou.
const INTERVALO_LISTA = 60 * 1000;
let remotos = null, remotosEm = 0;

async function montarResumos() {
  const locais = await local.listarPubs();
  const mapa = new Map(locais.map((r) => [r.id, { ...r, rascunho: (r.atualizado || '') > (r.salvoEm || '') }]));
  for (const r of remotos || []) {
    const l = mapa.get(r.id);
    if (!l || (r.atualizado || '') >= (l.atualizado || '')) mapa.set(r.id, { ...r, rascunho: false });
  }
  resumos = [...mapa.values()];
}

/** Busca a lista na nuvem. Devolve true quando ela mudou desde a última consulta. */
async function buscarLista(forcar = false) {
  if (!forcar && remotos && Date.now() - remotosEm < INTERVALO_LISTA) return false;
  try {
    const novos = await nuvem.listar();
    const mudou = JSON.stringify(novos) !== JSON.stringify(remotos);
    remotos = novos;
    remotosEm = Date.now();
    status('pronto');
    return mudou;
  } catch (e) {
    if (e.message === 'senha incorreta') { sair(); return false; }
    status('erro', e.message);
    return false;
  }
}

/** Arquivo completo, esperando a nuvem (usado depois de duplicar, arquivar ou abrir por link). */
async function carregarArquivo() {
  await buscarLista(true);
  await montarResumos();
}

const naInicio = () => document.body.classList.contains('vista-inicio');
const hojeIso = () => pool.hoje();
/** 24/11/2026 16:01 · hoje, 16:01 */
function dataHora(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (pool.isoDia(d) === hojeIso()) return `hoje, ${hora}`;
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${hora}`;
}
const dataHoraCurta = (iso) => dataHora(iso).replace(/\/\d{4} /, ' ');

function selecionadas() {
  const fmt = formatoInicio;
  const busca = ui.busca.trim().toLowerCase();
  const chave = ui.ordem === 'criada' ? 'criado' : 'atualizado';
  return resumos
    .filter((r) => (r.formato || '3x4') === fmt && !!r.arquivado === ui.arquivadas)
    .filter((r) => ui.natureza === 'todas' || (ui.natureza === 'sem' ? !r.natureza : r.natureza === ui.natureza))
    .filter((r) => (ui.filtro === 'todos' || r.nucleo === ui.filtro) && (!busca || (r.titulo || '').toLowerCase().includes(busca)))
    .sort((a, b) => (b[chave] || '').localeCompare(a[chave] || ''));
}

/** Filtros do arquivo em menus (uma linha só); com filtro ligado, o menu fica marcado. */
const opcao = (id, rotulo, atual, n) => `<option value="${esc(id)}"${id === atual ? ' selected' : ''}>${esc(rotulo)}${n === undefined ? '' : ` (${n})`}</option>`;
const menuFiltro = (k, rotulo, atual, opcoes) => `<select class="mk-filtro${atual && !['todos', 'todas'].includes(atual) ? ' is-ligado' : ''}" data-pb-filtro="${k}" aria-label="${rotulo}" title="${rotulo}">${opcoes}</select>`;

function renderInicio() {
  const el = $('#inicio');
  const fmt = formatoInicio, pins = fmt === 'pin', stories = fmt === '9x16';
  const novo = pins ? 'Novo projeto de pins' : stories ? 'Nova sequência de stories' : 'Nova publicação';
  const doFormato = resumos.filter((r) => (r.formato || '3x4') === fmt);
  const ativas = doFormato.filter((r) => !r.arquivado);
  const narq = doFormato.length - ativas.length;
  if (!narq) ui.arquivadas = false;
  const vistas = doFormato.filter((r) => !!r.arquivado === ui.arquivadas);
  const semNat = vistas.filter((r) => !r.natureza).length;
  if (!semNat && ui.natureza === 'sem') ui.natureza = 'todas';
  const unid = (q) => (pins ? (q === 1 ? 'projeto' : 'projetos') : stories ? (q === 1 ? 'sequência' : 'sequências') : q === 1 ? 'publicação' : 'publicações');
  const tiles = `<button type="button" class="tile tile-unico" data-criar="${fmt}">
      <span class="tile-mao">${mao(50)}</span>
      <span class="tile-txt"><b>${novo}</b><small>${SUBPAGINAS.find((x) => x[1] === fmt)[2]} · cards universais. O núcleo e a natureza se escolhem no editor.</small></span>
      <span class="tile-mais">+ Criar</span>
      <span class="tile-qtd">${ativas.length} ${unid(ativas.length)}</span>
    </button>`;
  const filtros = `<div class="mk-filtros mk-pb-filtros">
      <input type="search" class="mk-busca" data-pb-busca placeholder="Buscar publicação" aria-label="Buscar publicação" value="${esc(ui.busca)}">
      ${menuFiltro('nucleo', 'Núcleo', ui.filtro, opcao('todos', 'Todos os núcleos', ui.filtro) + ORDEM_NUCLEOS.map((id) => opcao(id, NUCLEOS[id].nome, ui.filtro, vistas.filter((r) => r.nucleo === id).length)).join(''))}
      ${menuFiltro('natureza', 'Natureza', ui.natureza, opcao('todas', 'Todas as naturezas', ui.natureza)
        + GRUPOS_NATUREZA.map(([g, l]) => `<optgroup label="${g}">${l.map(([id, nome]) => opcao(id, nome, ui.natureza, vistas.filter((r) => r.natureza === id).length)).join('')}</optgroup>`).join('')
        + (semNat ? opcao('sem', 'Sem natureza', ui.natureza, semNat) : ''))}
      ${narq ? segmentado([{ id: 'ativas', rotulo: 'Ativas' }, { id: 'arquivadas', rotulo: 'Arquivadas', n: narq }], ui.arquivadas ? 'arquivadas' : 'ativas', 'pb-arq', 'Arquivadas') : ''}
      <span class="mk-filtros__fim">
        ${menuFiltro('ordem', 'Ordem', '', opcao('salva', 'Últimas salvas', ui.ordem) + opcao('criada', 'Últimas criadas', ui.ordem))}
        ${segmentado([{ id: 'grade', rotulo: 'Grade' }, { id: 'lista', rotulo: 'Lista' }], ui.vista, 'pb-vista', 'Vista')}
      </span>
    </div>`;
  el.innerHTML = `<div class="mk-pagina">
    ${abas('Publicações', SUBPAGINAS.map(([r, f, nome]) => ({ href: `#/publicacoes/${r}`, rotulo: nome, ativa: f === fmt })))}
    ${cabecalho(novo, '', link('Padrões dos cards', '#/padroes'))}
    <div class="nucleo-tiles">${tiles}</div>
    <div class="mk-pb-arquivo">${secao({ titulo: ui.arquivadas ? 'Arquivadas' : 'Arquivo', n: ui.arquivadas ? narq : ativas.length, corpo: `${filtros}<div class="mk-espaco" id="pbCorpo"></div>` })}</div>
  </div>`;
  renderArquivo();
}

/** Só o corpo do arquivo (a busca redesenha só ele, sem perder o foco). */
function renderArquivo() {
  const corpo = $('#pbCorpo');
  if (!corpo) return;
  const pins = formatoInicio === 'pin';
  const sel = selecionadas();
  const doFormato = resumos.some((r) => (r.formato || '3x4') === formatoInicio && !r.arquivado);
  if (!sel.length) {
    corpo.innerHTML = bandeja(`<p class="mk-vazio">${ui.busca || ui.filtro !== 'todos' || ui.natureza !== 'todas' ? 'Nada encontrado com esse filtro.'
      : ui.arquivadas ? 'Nenhuma publicação arquivada.'
        : doFormato ? '' : pins ? 'Os projetos de pins que você criar aparecem aqui.' : formatoInicio === '9x16' ? 'Os stories que você criar aparecem aqui.' : 'As publicações que você criar aparecem aqui.'}</p>`);
    return;
  }
  if (ui.vista === 'lista') {
    corpo.innerHTML = bandeja(lista({
      colunas: '30px minmax(0,1.6fr) 104px 84px minmax(0,1.4fr) 128px 128px 168px',
      colunasCelular: '30px minmax(0,1fr) 132px',
      regua: [{ texto: '' }, { texto: 'Publicação' }, { texto: 'Núcleo', celular: false }, { texto: 'Natureza', celular: false }, { texto: 'No pool', celular: false },
        { texto: 'Criada', celular: false }, { texto: 'Último salvamento', celular: false }, { texto: '', fim: true }],
      linhas: sel.map((r) => {
        const n = NUCLEOS[r.nucleo] || NUCLEOS.estudio;
        const [txt, tom] = textoSituacao(r);
        return { abre: r.id, celulas: [
          { html: `<span class="mk-th ${pins ? 'is-p' : 'is-l'}" style="aspect-ratio:${pool.proporcaoDe(formatoInicio)}">${r.capa ? `<img src="${r.capa}" alt="">` : ''}</span>` },
          { html: `<span class="mk-tit"><b>${esc(r.titulo || 'Sem título')}</b><small>${r.ncards} ${pins ? (r.ncards === 1 ? 'pin' : 'pins') : r.ncards === 1 ? 'card' : 'cards'}</small></span>` },
          { html: etiqueta(n.nome), celular: false },
          { html: r.natureza ? esc(nomeDaNatureza(r.natureza)) : '<span class="mk-mudo">—</span>', celular: false },
          { html: `<button type="button" class="mk-link" data-pb-pool="${esc(r.id)}">${quando(txt, tom)}</button>`, celular: false },
          { html: quando(dataHoraCurta(r.criado)), celular: false },
          { html: `${quando(dataHoraCurta(r.atualizado))}${r.rascunho ? ' <small class="mk-mudo" title="Alterações só neste computador, ainda não salvas na nuvem">não salvo</small>' : ''}`, celular: false },
          { html: `<span class="mk-pb-acoes">${botaoDoPool(r)}${botaoMais(r)}</span>`, fim: true },
        ] };
      }),
    }));
    return;
  }
  corpo.innerHTML = bandeja(`<div class="mk-pb-grade${pins ? ' is-pins' : ''}">${sel.map(cartao).join('')}</div>`, { cartao: false });
}

/** Publicação do sistema anterior (arquivada como registro; não abre no editor). */
const legado = (r) => (r.sistema || 0) !== SISTEMA && r.sistema != null;
const nomeDoResumo = (r) => [r.titulo || 'Sem título', r.codigo].filter(Boolean).join(' ');

function cartao(r) {
  const n = NUCLEOS[r.nucleo] || NUCLEOS.estudio;
  const pins = (r.formato || '3x4') === 'pin';
  const s = situacaoNoPool(r);
  const [txt, tom] = textoSituacao(r, s);
  const capa = r.capa ? `<img src="${r.capa}" alt="">` : `<span class="mk-pb-sem-capa">${mao(40)}</span>`;
  const enviada = s.itens.length && r.enviadoEm ? `<dt>Enviada</dt><dd${s.alterada ? ' class="is-atencao"' : ''}>${dataHora(r.enviadoEm)}</dd>` : '';
  return `<article class="mk-pb" data-pb="${esc(r.id)}">
    <a class="mk-pb__capa${classeDoFormato(r.formato)}" href="#/p/${esc(r.id)}">${capa}<em>${r.ncards}</em></a>
    <div class="mk-pb__tx">
      <a class="mk-pb__nome" href="#/p/${esc(r.id)}" title="${esc(nomeDoResumo(r))}">${esc(nomeDoResumo(r))}</a>
      <span class="mk-pb__meta">${[n.nome, nomeDaNatureza(r.natureza)].filter(Boolean).map(esc).join(' · ')} · ${r.ncards} ${pins ? (r.ncards === 1 ? 'pin' : 'pins') : r.ncards === 1 ? 'card' : 'cards'}${legado(r) ? ' · sistema anterior' : ''}</span>
      <button type="button" class="mk-pb__pool" data-pb-pool="${esc(r.id)}" title="Ver no pool">${quando(txt, tom, { pequeno: true })}${pins && s.itens.length ? `<span class="mk-pb__med">${medidor(s.noPool, s.total)}</span>` : ''}</button>
      <dl class="mk-pb__datas"><dt>Criada</dt><dd>${dataHora(r.criado)}</dd><dt>Salva</dt><dd>${dataHora(r.atualizado)}${r.rascunho ? ' <b title="Alterações só neste computador, ainda não salvas na nuvem">não salvo</b>' : ''}</dd>${enviada}</dl>
    </div>
    <div class="mk-pb-acoes">${botaoDoPool(r, s)}${botaoMais(r)}</div>
  </article>`;
}

/** A ação do momento: Enviar ao pool (o que falta), Restaurar (arquivada) ou Abrir no calendário. */
function botaoDoPool(r, s = situacaoNoPool(r)) {
  if (legado(r)) return '';
  if (r.arquivado) return acao('Restaurar', { dados: { 'pb-restaurar': r.id } });
  if (tarefas.has(r.id)) return acao('Enviando…', { desligada: true });
  const pins = (r.formato || '3x4') === 'pin';
  if (s.faltam) return acao(pins && s.noPool ? `Enviar ${s.faltam} ao pool` : 'Enviar ao pool', { dados: { 'pb-enviar': r.id } });
  const alvo = s.proximo || s.primeiro;
  return acao(s.estado === 'publicado' ? 'Ver no calendário' : 'Abrir no calendário', { href: `#/calendario/item/${encodeURIComponent(alvo.id)}` });
}
const svgIco = (d) => `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONE_DUPLICAR = svgIco('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>');
const ICONE_EXCLUIR = svgIco('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3"/>');
const ICONE_TROCAR = svgIco('<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>');
const TRES_PONTOS = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
const botaoMais = (r) => `<button type="button" class="mk-ico mk-pb-mais" data-pb-menu="${esc(r.id)}" aria-label="Mais ações" aria-haspopup="menu">${TRES_PONTOS}</button>`;

/** Menu ⋯ do cartão: Abrir no editor, Duplicar, Baixar (.zip), Arquivar. */
function abrirMenu(botao) {
  fecharMenu();
  const id = botao.dataset.pbMenu;
  const r = resumos.find((x) => x.id === id);
  if (!r) return;
  const pins = (r.formato || '3x4') === 'pin';
  const m = document.createElement('div');
  m.className = 'mk-pb-menu';
  m.setAttribute('role', 'menu');
  if (legado(r)) {
    m.innerHTML = '<span class="mk-pb-menu__nota">Registro do sistema anterior: fica no arquivo, sem abrir no editor.</span>';
    botao.after(m);
    botao.setAttribute('aria-expanded', 'true');
    return;
  }
  m.innerHTML = `<a role="menuitem" href="#/p/${esc(id)}">Abrir no editor</a>
    <button type="button" role="menuitem" data-pb-duplicar="${esc(id)}">Duplicar</button>
    <button type="button" role="menuitem" data-pb-baixar="${esc(id)}">${pins ? 'Baixar lote (.zip)' : r.formato === '9x16' ? 'Baixar stories (.zip)' : 'Baixar carrossel (.zip)'}</button>
    ${r.arquivado ? `<button type="button" role="menuitem" data-pb-restaurar="${esc(id)}">Restaurar</button>`
      : `<button type="button" role="menuitem" data-pb-arquivar="${esc(id)}">Arquivar</button>`}`;
  botao.after(m);
  botao.setAttribute('aria-expanded', 'true');
  m.querySelector('a, button')?.focus();
}
function fecharMenu() {
  $$('#inicio .mk-pb-menu').forEach((m) => { m.previousElementSibling?.removeAttribute('aria-expanded'); m.remove(); });
}

/** Gaveta da situação no pool: o que está lá, em que dia, e as datas da publicação. */
function gavetaPool(id) {
  const r = (pub?.id === id ? pub : null) || resumos.find((x) => x.id === id);
  if (!r) return;
  const pins = (r.formato || '3x4') === 'pin';
  const s = situacaoNoPool(r);
  const [txt, tom] = textoSituacao(r, s);
  const STATUS_NOME = Object.fromEntries(pool.STATUS);
  const ORIGEM_NOME = Object.fromEntries(pool.ORIGENS);
  const sitItem = (it) => quando(`${STATUS_NOME[it.status] || ''}${it.status === 'publicado' ? ` em ${pool.dataCurta(it.publicadoEm || it.dia)}` : it.dia ? ` · ${pool.dataCurta(it.dia)}` : ''}`,
    it.status === 'publicado' ? 'ok' : it.status === 'agendado' ? 'hora' : '', { pequeno: true });
  const campos = [];
  if (!s.itens.length) campos.push(['No pool', 'Ainda não foi enviada.']);
  else if (pins) {
    campos.push(['No pool', `${s.noPool} de ${s.total} pins`]);
    campos.push(['Pins', `<ul class="mk-gv-lista">${s.itens.slice().sort((a, b) => (a.dia || '9').localeCompare(b.dia || '9'))
      .map((it) => `<li><a class="mk-link" href="#/calendario/item/${encodeURIComponent(it.id)}">${esc(it.titulo || it.pin?.titulo || 'Pin')}</a> · ${sitItem(it)}</li>`).join('')}</ul>`]);
  } else {
    const it = s.itens[0];
    campos.push(['Situação', sitItem(it)]);
    if (it.dia) campos.push(['Dia', esc(pool.dataLonga(it.dia))]);
    campos.push(['Origem', esc(ORIGEM_NOME[it.origem] || '—')]);
  }
  campos.push(['Criada', esc(dataHora(r.criado))], ['Último salvamento', esc(dataHora(r.atualizado))]);
  if (s.itens.length) campos.push(['Enviada ao pool', esc(r.enviadoEm ? dataHora(r.enviadoEm) : '—')]);
  const alvo = s.proximo || s.primeiro;
  gaveta.abrir({
    etiqueta: `${etiqueta(NUCLEOS[r.nucleo]?.nome || '')} ${quando(txt, tom, { pequeno: true })}`,
    titulo: r.titulo || 'Sem título',
    texto: s.alterada ? 'Salva depois do último envio: o pool está sendo atualizado com a versão nova (o que já foi publicado não muda).' : '',
    campos,
    acoes: `${s.faltam && !r.arquivado && !tarefas.has(id) ? acao(pins && s.noPool ? `Enviar ${s.faltam} ao pool` : 'Enviar ao pool', { principal: true, dados: { 'pb-enviar': id } }) : ''}
      ${alvo ? acao('Abrir no calendário', { href: `#/calendario/item/${encodeURIComponent(alvo.id)}` }) : ''}
      ${acao('Abrir no editor', { href: `#/p/${encodeURIComponent(id)}` })}`,
  }).addEventListener('click', (e) => {
    const b = e.target.closest('[data-pb-enviar]');
    if (b) { gaveta.fechar(); if (pub?.id === id) $('#btPool').click(); else enviarDoArquivo(id); }
    if (e.target.closest('a[href]')) gaveta.fechar(true);
  });
}

// ---- Tarefas em segundo plano (enviar, reenviar, baixar), uma de cada vez -----------------------

const tarefas = new Map(); // id → texto mostrado na situação
let fila = Promise.resolve();
const tentadas = new Set();  // reenvios automáticos já tentados nesta sessão (não repete se falhar)

function emSegundoPlano(id, texto, fn) {
  tarefas.set(id, texto);
  if (naInicio()) renderArquivo();
  const vez = fila.then(fn).catch((e) => { console.warn(e); aviso(e.aviso || 'Não foi possível terminar: ' + (e.message || 'erro')); });
  fila = vez.finally(async () => {
    tarefas.delete(id);
    if (!naInicio()) return;
    await montarResumos();
    renderArquivo();
  });
  return fila;
}
const progresso = (id) => (texto) => { tarefas.set(id, texto); if (naInicio()) renderArquivo(); };

/** A publicação inteira (a cópia mais nova entre este navegador e a nuvem), com as imagens carregadas. */
async function lerCompleta(id) {
  let p = await local.lerPub(id);
  const r = resumos.find((x) => x.id === id);
  if (!p || (r && !r.rascunho && (r.atualizado || '') > (p.atualizado || ''))) {
    try { p = await nuvem.ler(id); await local.gravarPub(p); } catch (e) { if (!p) throw e; }
  }
  if (!p) throw new Error('publicação não encontrada');
  await carregarImagens(p);
  return p;
}

function enviarDoArquivo(id, { auto = false } = {}) {
  if (pub?.id === id) return;
  return emSegundoPlano(id, auto ? 'Atualizando o pool…' : 'Enviando ao pool…', async () => {
    const p = await lerCompleta(id);
    await enviarAoPool(p, { auto, silencioso: auto, progresso: progresso(id) });
  });
}

/** Publicações alteradas depois do envio (salvas noutra hora ou noutro computador): reenvio automático. */
function reenviarPendentes() {
  for (const r of resumos) {
    if (r.arquivado || legado(r) || tarefas.has(r.id) || tentadas.has(r.id) || pub?.id === r.id) continue;
    if (!alteradaDepoisDoEnvio(r)) continue;
    tentadas.add(r.id);
    enviarDoArquivo(r.id, { auto: true });
  }
}

function baixarDoArquivo(id) {
  emSegundoPlano(id, 'Gerando os arquivos…', async () => {
    const p = await lerCompleta(id);
    await exportarTudo(p, { progresso: progresso(id) });
  });
}

/**
 * Publicações do sistema anterior: arquivadas uma vez, como registro (ficam no arquivo e no pool; não abrem no editor).
 * Também regrava as publicações novas cujo resumo ainda não diz o sistema. Uma de cada vez, por baixo.
 */
let conferindo = false;
async function arquivarAntigas() {
  if (conferindo) return;
  conferindo = true;
  const feitas = new Set((await local.lerMeta('sistema-conferido')) || []);
  let mudou = false;
  try {
    for (const r of resumos.filter((x) => x.sistema == null && !feitas.has(x.id))) {
      try {
        const p = await nuvem.ler(r.id);
        if (!ehV2(p)) p.arquivado = true;
        await nuvem.gravar({ ...p, salvoEm: p.salvoEm || p.atualizado });
        await local.gravarPub({ ...p });
        feitas.add(r.id);
        mudou = true;
      } catch (e) { console.warn('conferência do sistema', r.id, e); }
    }
  } finally {
    await local.gravarMeta('sistema-conferido', [...feitas]);
    conferindo = false;
  }
  if (mudou && naInicio()) { await carregarArquivo(); renderInicio(); }
}

async function arquivarPublicacao(id, arquivar = true) {
  try {
    const p = await lerCompleta(id);
    p.arquivado = arquivar;
    await local.gravarPub(p);
    await nuvem.gravar({ ...p, salvoEm: p.salvoEm || p.atualizado });
  } catch (e) {
    console.warn(e);
    aviso('Não foi possível ' + (arquivar ? 'arquivar' : 'restaurar') + ' na nuvem.');
  }
  await carregarArquivo();
  renderInicio();
  aviso(arquivar ? 'Publicação arquivada. Está em Arquivadas.' : 'Publicação restaurada.');
}

async function abrirPublicacao(id) {
  // o envio em segundo plano termina antes (ele usa o mesmo gerador de arquivos)
  if (tarefas.size) { aviso('Terminando o envio ao pool…'); await fila; }
  let p;
  try { p = await lerCompleta(id); } catch { aviso('Não foi possível abrir essa publicação.'); location.hash = '#/'; return; }
  if (!ehV2(p)) { aviso('Publicação do sistema anterior: fica no arquivo, como registro.'); location.hash = '#/'; return; }
  pub = p;
  abertura.set(pub, pub.atualizado || '');
  pub.ativo = Math.min(pub.ativo || 0, pub.cards.length - 1);
  if ((pub.versao || 0) < VERSAO) { pub.versao = VERSAO; salvar(); }
  mostrar('editor');
  status(pendente() ? 'pendente' : 'salvo', pub.salvoEm);
  renderEditor();
}

async function duplicarPublicacao(id) {
  let p = await local.lerPub(id);
  if (!p && nuvem.ativa()) p = await nuvem.ler(id);
  if (!p) return;
  const agora = new Date().toISOString();
  if (!ehV2(p)) return;
  const copia = { ...structuredClone(p), id: uid('p'), titulo: `${p.titulo || 'Sem título'} (cópia)`, criado: agora, atualizado: agora, enviadoEm: '', arquivado: false };
  const novos = new Map(copia.cards.map((c) => [c.id, uid('c')]));
  copia.cards.forEach((c) => {
    c.id = novos.get(c.id);
    if (c.pin?.par) c.pin.par = novos.get(c.pin.par); // versões PT/EN continuam ligadas na cópia
  });
  copia.salvoEm = copia.atualizado;
  await local.gravarPub(copia);
  await nuvem.gravar(copia).catch(() => { copia.salvoEm = ''; return local.gravarPub(copia); });
  await carregarArquivo();
  renderInicio();
  aviso('Publicação duplicada.');
}

// ===========================================================================
// EDITOR

function renderEditor() {
  const n = nucleo();
  $('#pubChip').innerHTML = mao(15);
  $('#pubNucleo').textContent = n.completo;
  $('#pubTitulo').value = pub.titulo || '';
  $('#pubTitulo').placeholder = 'Título da publicação';
  document.title = `${tituloDe(pub)} · Universo`;
  const pin = ehPin();
  document.body.classList.toggle('editor-pin', pin);
  $('#btVoltar').href = `#/publicacoes/${rotaDoFormato(formatoDe(pub))}`;
  $('#voltarRot').textContent = SUBPAGINAS.find((x) => x[1] === formatoDe(pub))[2];
  $('#cardRot').textContent = pin ? 'Dados do pin' : 'Dados do card';
  $('#btExportarCard').textContent = pin ? 'Exportar pin' : 'Exportar card';
  $('#btExportarTudo').textContent = 'Exportar tudo';
  $('#btExportarCard').title = `${pin ? 'O pin' : 'O card'} em destaque, em JPG ${tamanhoDe()}`;
  $('#btExportarTudo').title = pin ? 'Todos os pins em JPG, num .zip com o textos.txt' : 'Todos os cards em JPG, num .zip';
  $('#btPool').title = pin
    ? 'Envia os pins ao pool de mídias (imagem e textos), para agendar no Calendário. Depois, as alterações vão sozinhas para o pool.'
    : `Envia ${ehStory() ? 'a sequência de stories' : 'o carrossel'} ao pool de mídias, para agendar no Calendário. Depois, as alterações vão sozinhas para o pool.`;
  // pool por baixo: a situação no pool e o aviso, no painel de imagens, de foto que já está no pool
  const alvo = pub;
  renderSituacao();
  pool.carregar().then(() => { if (pub === alvo) { renderSituacao(); if (ehPin()) renderImagens(); } }).catch(() => {});
  renderGuias();
  renderGlobais();
  renderTrilho();
  renderModelos();
  renderImagens();
}

/** Situação no pool, na barra do editor, e o Enviar ao pool quando falta algo lá. */
function renderSituacao(tarefa = '') {
  if (!pub) return;
  const s = situacaoNoPool(pub);
  const b = $('#btPool');
  b.hidden = !s.faltam || tarefas.has(pub.id);
  b.textContent = ehPin() && s.noPool ? `Enviar ${s.faltam} ao pool` : 'Enviar ao pool';
  const auto = $('#datasPub');
  if (auto) auto.innerHTML = datasDaPublicacao(tarefa);
}

/** Datas automáticas (só leitura) e o código dos arquivos. */
function datasDaPublicacao(tarefa = tarefas.get(pub.id) || '') {
  const [txt, tom] = tarefa ? [tarefa, 'atencao'] : textoSituacao(pub);
  const sit = `<div><span>No pool</span><span><button type="button" class="mk-link" id="btSituacao" title="Ver no pool">${quando(txt, tom, { pequeno: true })}</button></span></div>`;
  const env = itensDoPool(pub.id).length ? `<div><span>Enviada</span><span>${esc(pub.enviadoEm ? dataHora(pub.enviadoEm) : '—')}</span></div>` : '';
  return `${sit}<div><span>Criada</span><span>${esc(dataHora(pub.criado))}</span></div>
    <div><span>Salva</span><span>${esc(pub.salvoEm ? dataHora(pub.salvoEm) : 'ainda não salva na nuvem')}</span></div>${env}`;
}

// ---- Informações padrão ---------------------------------------------------

/** Dados da publicação: núcleo, título, código do artefato e da publicação; nos pins, também link, créditos e origem. */
function renderGlobais() {
  const g = pub.globais;
  const pin = ehPin(), story = ehStory();
  const campo = (k, rot, valor, ph, dica, tipo = 'text') => `<label class="campo" data-campo-global="${k}"><span>${rot}${info(dica)}</span><input type="${tipo}" data-k="${k}" value="${esc(valor)}" placeholder="${esc(ph)}"></label>`;
  // o núcleo que saiu da Marca continua na lista só da publicação que já é dele
  const ids = ORDEM_NUCLEOS.includes(pub.nucleo) || !NUCLEOS[pub.nucleo] ? ORDEM_NUCLEOS : [...ORDEM_NUCLEOS, pub.nucleo];
  const nucleos = ids.map((id) => `<option value="${id}"${pub.nucleo === id ? ' selected' : ''}>${esc(NUCLEOS[id].nome)}</option>`).join('');
  let h = `
    <label class="campo" data-campo-global="__nucleo"><span>Núcleo${info(story ? 'Separa as publicações no arquivo. Não aparece nos stories.' : 'Entra no cabeçalho dos cards (ODISSE / NÚCLEO / …) e separa as publicações no arquivo.')}</span>
      <select data-k="__nucleo">${nucleos}</select></label>
    <label class="campo" data-campo-global="__natureza"><span>Natureza${info('Para que a publicação serve. Vira filtro no arquivo e separa o que é de uso rápido do que volta a ser mexido. Não aparece nos cards nem no nome dos arquivos.')}</span>
      <select data-k="__natureza"><option value="">Sem natureza</option>${GRUPOS_NATUREZA.map(([g, l]) => `<optgroup label="${g}">${l.map(([id, nome, desc]) => `<option value="${id}" title="${esc(desc)}"${pub.natureza === id ? ' selected' : ''}>${nome}</option>`).join('')}</optgroup>`).join('')}</select></label>
    ${campo('__titulo', 'Título', pub.titulo, 'Ex.: Vestiários VRV', pin ? 'Entra no cabeçalho, no nome dos arquivos e na campanha dos links (utm_campaign).' : story ? 'Entra no nome dos arquivos.' : 'Entra no cabeçalho dos cards e no nome dos arquivos.')}
    ${story ? '' : campo('artefato', 'Código do artefato', g.artefato, 'Ex.: 4200101', 'Código do projeto. Entra no cabeçalho dos cards.')}
    ${campo('codigo', 'Código da publicação', g.codigo, 'Ex.: 003', story ? 'Número desta publicação (003 = a terceira). Entra no nome dos arquivos.' : 'Quantas vezes o artefato já foi publicado (003 = a terceira). Entra no nome dos arquivos e no cabeçalho.')}`;
  if (pin) {
    h += campo('link', 'Link de destino padrão', g.link, 'https://projetos.odisse.com.br/…', 'Página do projeto, da peça ou do texto (nunca a página inicial). Vale para os pins sem link próprio.', 'url');
    h += campo('creditos', 'Créditos', g.creditos, '', 'Fecham a descrição de cada pin: núcleo e parceiros, quando houver (fornecedor, fotógrafo).');
    if (pub.cards.some((x) => x.pin?.idioma === 'en')) h += campo('creditosEn', 'Créditos em inglês', g.creditosEn, '', 'Fecham a descrição dos pins em inglês.');
    const o = g.origem || 'acervo';
    h += `<div class="campo opcao"><span>Origem${info('Ordem de entrada: acervo (o que já está nos sites), fluxo contínuo (material novo) e imprensa. Cada pin leva a etiqueta ao pool de mídias; lá ela pode ser trocada.')}</span>
      <div class="seg" role="group" aria-label="Origem">${pool.ORIGENS.map(([v, r]) => `<button data-origem="${v}" class="${o === v ? 'ativo' : ''}" aria-pressed="${o === v}">${r}</button>`).join('')}</div></div>`;
  }
  h += `<div class="pub-datas" id="datasPub">${datasDaPublicacao()}</div>
    <p class="pub-codigo">Nome dos arquivos: <code>${esc(nomeV2(pub))} - 01.jpg</code>${info('Título + código da publicação + número do card. Os cards com sequência de imagens saem em .mp4. O .zip leva o mesmo nome, sem o número.')}</p>`;
  $('#globaisPub').innerHTML = h;
}

function aoMudarGlobal(k, v) {
  if (k === '__titulo') {
    pub.titulo = v;
    $('#pubTitulo').value = v;
    document.title = `${tituloDe(pub)} · Universo`;
    salvar();
    atualizarCabecalhosV2();
    if (ehPin()) atualizarPinterest();
    return;
  }
  if (k === '__nucleo') {
    pub.nucleo = v;
    salvar();
    renderEditor();
    return;
  }
  if (k === '__natureza') { pub.natureza = v; salvar(); return; }
  pub.globais[k] = v;
  salvar();
  if (ehPin() && ['link', 'creditos', 'creditosEn'].includes(k)) atualizarPinterest();
  atualizarCabecalhosV2();
}

// ---- Universais (coluna da direita) ------------------------------------------

const EX_MINI = {
  titulo: 'Lorem ipsum dolor sit amet.',
  corpo: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
  legenda: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
  link: 'Lorem ipsum dolor:', rotulo: 'Lorem ipsum', dado: 'Dolor sit amet',
};
/** Os universais do formato, um de cada (variante A), sempre na combinação padrão. */
function renderModelos() {
  const c = cardAtivo();
  $('#modelos').classList.toggle('pins', ehPin());
  $('#modelos').classList.toggle('stories', ehStory());
  $('#modelos').innerHTML = `<div class="modelos modelos-v2">${universaisDo(formatoDe(pub)).map((u) => `
    <button class="modelo ${c?.modelo === u.id ? 'ativo' : ''}" data-modelo="${u.id}">
      <div class="mini">${renderCardV2({ card: cardV2('m', u.id, 'A'), indice: 0, total: 2, pub, modo: 'catalogo', exemplo: EX_MINI, cor: 'cor1' })}</div>
      <span class="cod">${u.cod}</span>
      <b>${esc(u.nome)}${info(u.desc)}</b>
    </button>`).join('')}</div>`;
  requestAnimationFrame(escalarMiniaturas);
}
const marcarModeloAtivo = () => {
  const c = cardAtivo();
  $$('.modelo', $('#modelos')).forEach((b) => b.classList.toggle('ativo', b.dataset.modelo === c?.modelo));
};
function escalarMiniaturas() {
  $$('#modelos .mini').forEach((mini) => {
    const c = mini.firstElementChild;
    const k = mini.clientWidth / LARG;
    if (!k || c.dataset.k === String(k)) return;
    c.style.transform = `scale(${k})`;
    c.dataset.k = k;
  });
}

/** Troca o universal (variante A) ou só a variante do card. Textos e imagens ficam (mesmas chaves). */
function aplicarUniversal(id, variante) {
  const c = cardAtivo();
  if (!c) return;
  const v = variante || (c.modelo === id ? c.variante : 'A');
  if (c.modelo === id && c.variante === v) return;
  c.modelo = id;
  c.variante = v;
  salvar();
  renderTrilho();
  marcarModeloAtivo();
  renderImagens();
}

// ---- Imagens do card -------------------------------------------------------

function renderImagens() {
  const c = cardAtivo();
  const el = $('#imagens');
  if (!c) { el.innerHTML = ''; return; }
  renderOpcoes();
  const slots = slotsV2(c);
  const dica = slots.length
    ? 'Valem só para este card. Clique numa área vazia do card para adicionar, arraste um arquivo sobre ela ou arraste a imagem para reenquadrar.'
    : 'Este modelo é só texto. Clique nos textos do card para editar.';
  $('#cardTag').textContent = String(pub.ativo + 1).padStart(2, '0');
  let h = `<h3>Imagens${info(dica)}</h3>`;
  if (!slots.length) h += `<p class="vazio">Sem imagens neste modelo.</p>`;
  const slotA = video.slotAnimavel(c);
  const qs = video.quadros(c);
  const q = quadroDe(c);
  for (const [s0, nome0] of slots) {
    // na área que alterna, o item edita a imagem escolhida na sequência (chave i1, i1~2, i1~3…)
    const s = s0 === slotA && qs.length ? video.chaveQuadro(s0, q) : s0;
    const nome = s0 === slotA && qs.length > 1 ? `Imagem ${q + 1}` : nome0;
    if (s0 === slotA && qs.length) h += sequenciaHtml(c, qs, q);
    const im = c.imgs[s];
    const th = im ? fonteImagem(c, s) : null;
    if (!th) {
      h += `<div class="img-item is-vazio"><div class="img-topo"><div class="th"></div><div class="img-nome"><b>${nome}</b><span>Vazio</span></div>
        <div class="img-icones"><button type="button" class="ui-acao" data-acao="trocar" data-slot="${s}">Adicionar</button></div></div></div>`;
      continue;
    }
    const amplia = ehPin() ? ampliacao(c, s, im) : 0;
    let avisoRes = amplia > 1.02
      ? `<small class="img-aviso">Será ampliada ${Math.round((amplia - 1) * 100)}% na exportação (1000 × 1500). Prefira uma imagem maior.</small>` : '';
    if (ehPin()) avisoRes += avisoDeUso(c, im);
    h += `<div class="img-item" data-slot="${s}">
      <div class="img-topo">
        <div class="th" style="background-image:url('${th}')"></div>
        <div class="img-nome"><b>${nome}</b><span>${im.w} × ${im.h} px</span></div>
        <div class="img-icones">
          ${s0 === slotA && qs.length > 1 ? `<button type="button" class="card-icones__bt" data-acao="quadro-antes" title="Mover para antes na sequência" aria-label="Mover para antes na sequência"${q === 0 ? ' disabled' : ''}>${icone('anterior', 15, 2)}</button>
          <button type="button" class="card-icones__bt" data-acao="quadro-depois" title="Mover para depois na sequência" aria-label="Mover para depois na sequência"${q === qs.length - 1 ? ' disabled' : ''}>${icone('seta', 15, 2)}</button>` : ''}
          <button type="button" class="card-icones__bt" data-acao="trocar" data-slot="${s}" title="Trocar imagem" aria-label="Trocar imagem">${ICONE_TROCAR}</button>
          <button type="button" class="card-icones__bt" data-acao="remover" data-slot="${s}" title="Remover imagem" aria-label="Remover imagem">${ICONE_EXCLUIR}</button>
        </div>
      </div>
      ${avisoRes}
      <div class="faixas">${FAIXAS.map(([f, rot, min, max, passo, pad, unid]) => {
        const v = im[f] ?? pad;
        const mostrado = f === 'z' ? Math.round(v * 100) : Math.round(v * 10) / 10;
        return `<label class="faixa"><span>${rot}</span><input type="range" min="${min}" max="${max}" step="${passo}" value="${v}" data-faixa="${f}" data-slot="${s}">
          <span class="num"><input type="number" min="${f === 'z' ? min * 100 : min}" max="${f === 'z' ? max * 100 : max}" step="${f === 'z' ? 1 : 0.5}" value="${mostrado}" data-num="${f}" data-slot="${s}" aria-label="${rot}">${unid ? `<i>${unid}</i>` : ''}</span></label>`;
      }).join('')}</div>
    </div>`;
  }
  el.innerHTML = h;
  renderPinterest(c);
}

// ---- Sequência: card animado (vídeo) ----------------------------------------
// Só nos universais de uma área de imagem (video.js). A imagem escolhida aqui é a que aparece no card em destaque
// e a que o item de baixo edita (trocar, remover, zoom, posição, arrastar no card).

const quadroAtivo = new Map(); // id do card → imagem escolhida na sequência (só nesta sessão)
const quadroDe = (c) => Math.min(quadroAtivo.get(c?.id) || 0, Math.max(0, video.quadros(c || { imgs: {} }).length - 1));

function sequenciaHtml(c, qs, q) {
  const n = qs.length;
  const dur = video.duracao(c);
  const min = video.MINIMO[formatoDe(pub)] || 3;
  const ajuda = 'Com duas imagens ou mais, este card sai como vídeo MP4: as imagens se revezam na mesma área, em corte seco, cada uma pelo tempo escolhido. Clique numa imagem para vê-la e enquadrá-la no card.';
  const miniaturas = qs.map((im, k) => `<button type="button" class="seq-q${k === q ? ' ativo' : ''}" data-quadro="${k}" title="Imagem ${k + 1}" aria-label="Imagem ${k + 1}"${k === q ? ' aria-current="true"' : ''} style="background-image:url('${fonteImagem(c, video.chaveQuadro(video.slotAnimavel(c), k)) || ''}')"><span>${k + 1}</span></button>`).join('');
  return `<div class="seq">
    <div class="seq-topo"><b>Sequência${info(ajuda)}</b><small>${n > 1 ? `Vídeo · ${n} imagens · ${segundos(dur)}` : 'Card parado (JPG)'}</small></div>
    <div class="seq-quadros">${miniaturas}<button type="button" class="seq-mais" data-acao="quadro-mais" title="Acrescentar imagens à sequência" aria-label="Acrescentar imagens à sequência">${icone('mais', 15, 2)}</button></div>
    ${n > 1 ? `<div class="seq-tempo">
      <label><span>Por imagem</span><span class="num"><input type="number" min="${video.POR_IMAGEM_MIN}" max="${video.POR_IMAGEM_MAX}" step="0.5" value="${video.porImagem(c)}" data-anim="porImagem" aria-label="Tempo por imagem, em segundos"><i>s</i></span></label>
      <button type="button" class="mini-bt" data-acao="quadro-tocar">${tocando ? 'Parar' : 'Reproduzir'}</button>
    </div>${dur < min ? `<small class="img-aviso">O vídeo tem ${segundos(dur)}; ${ehPin() ? 'o Pinterest' : 'o Instagram'} pede pelo menos ${min} s.</small>` : ''}`
    : '<small class="seq-dica">Acrescente imagens para o card sair como vídeo.</small>'}
  </div>`;
}

/** Prévia no editor: a sequência roda no card em destaque, no tempo escolhido. */
let tocando = null;
function pararPrevia() {
  if (!tocando) return false;
  clearInterval(tocando);
  tocando = null;
  return true;
}
function tocarPrevia() {
  if (pararPrevia()) { renderImagens(); return; }
  const c = cardAtivo();
  if (video.quadros(c).length < 2) return;
  const passo = () => {
    const a = cardAtivo();
    const n = video.quadros(a).length;
    if (!pub || a !== c || n < 2) { pararPrevia(); if (pub) renderImagens(); return; }
    quadroAtivo.set(c.id, (quadroDe(c) + 1) % n);
    renderTrilho();
    renderImagens();
  };
  tocando = setInterval(passo, video.porImagem(c) * 1000);
  renderImagens();
}

/** Acrescenta arquivos ao fim da sequência do card, na ordem escolhida. */
async function receberNaSequencia(files, cardId) {
  const c = pub.cards.find((x) => x.id === cardId);
  const slot = c && video.slotAnimavel(c);
  if (!slot) return;
  for (const f of files) {
    if (!f.type.startsWith('image/')) continue;
    await receberArquivo(f, cardId, video.chaveQuadro(slot, video.quadros(c).length));
  }
}

/** A foto já está em outro item do pool? (a mesma imagem não volta; um novo recorte, sim) */
let hashPendente = false;
function avisoDeUso(c, im) {
  const src = im?.ref ? imagens.get(im.ref) : null;
  if (!src || !pool.lista().length) return '';
  const h = pool.hashPronto(src);
  if (!h) {
    if (!hashPendente) { hashPendente = true; pool.hashDe(src).then(() => { hashPendente = false; if (pub) renderImagens(); }); }
    return '';
  }
  const usos = pool.usosDaFoto(h, [c.id, c.pin?.par].filter(Boolean));
  if (!usos.length) return '';
  const pub_ = usos.find((u) => u.status === 'publicado');
  const quando = pub_ ? `publicada em ${pool.dataCurta(pub_.publicadoEm || pub_.dia)}` : `no pool (${usos.length})`;
  return `<small class="img-aviso info-uso">Esta foto já está ${quando}. Um novo recorte ou ângulo pode; a mesma imagem não volta.</small>`;
}

/** Quanto a imagem é ampliada na exportação (1 = pixel a pixel), pela área que ocupa no card ativo. */
function ampliacao(c, s, im) {
  const el = $(`#trilho .peca[data-id="${c.id}"] .slot[data-slot="${s}"]`);
  if (!el || !im.w || !im.h) return 0;
  const k = FORMATOS[formatoDe(pub)].larg / LARG;
  return Math.max(el.offsetWidth / im.w, el.offsetHeight / im.h) * (im.z ?? 1) * k;
}

// ---- Pinterest: campos do pin ativo ------------------------------------------

const IDIOMAS = [['pt', 'Português'], ['en', 'Inglês']];
const TIPOS = [['imagem', 'Imagem'], ['video', 'Capa de vídeo']];

function renderPinterest(c = cardAtivo()) {
  const el = $('#pinterest');
  if (!ehPin() || !c) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  const p = c.pin || (c.pin = pinterest.pinVazio(pub.nucleo));
  const g = pub.globais;
  const en = p.idioma === 'en';
  const par = p.par ? pub.cards.findIndex((x) => x.id === p.par) : -1;
  // pastas: as do núcleo da publicação primeiro, depois as outras
  const grupos = pinterest.gruposPasta().sort((a, b) => (b[0] === pub.nucleo) - (a[0] === pub.nucleo));
  const lista = pinterest.listaPastas();
  const opPastas = grupos.map(([gid, gnome]) => {
    const itens = lista.filter((x) => x.grupo === gid);
    return itens.length ? `<optgroup label="${esc(gnome)}">${itens.map((x) => `<option value="${esc(x.id)}" ${x.id === p.pasta ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</optgroup>` : '';
  }).join('');
  const seg = (k, valores) => `<div class="seg" role="group">${valores.map(([v, rot]) =>
    `<button data-pin-v="${k}" data-v="${v}" class="${p[k] === v ? 'ativo' : ''}" aria-pressed="${p[k] === v}">${rot}</button>`).join('')}</div>`;
  const campo = (k, rot, input, dica = '') => `<div class="campo pin-campo" data-pin-campo="${k}">
      <span>${rot}${info(dica)}<small class="conta" data-conta="${k}"></small></span>${input}
      <ul class="pin-avisos" data-avisos="${k}"></ul></div>`;
  el.innerHTML = `<h3>Pinterest${info('Título, descrição, pasta e link deste pin. Saem no textos.txt do lote. O texto serve à busca: descreva o que a imagem mostra, sem chamadas para ação nem hashtags.')}</h3>
    <div class="opcao"><span>Idioma</span>${seg('idioma', IDIOMAS)}</div>
    ${campo('titulo', en ? 'Título (inglês)' : 'Título', `<input type="text" data-pin="titulo" value="${esc(p.titulo)}" placeholder="Termo de busca primeiro, depois o lugar">`,
      `O termo de busca primeiro, depois o lugar. Até 100 caracteres, sem ponto final. Ex.: ${pinterest.EXEMPLO.titulo}`)}
    ${campo('descricao', en ? 'Descrição (inglês)' : 'Descrição', `<textarea data-pin="descricao" rows="5" placeholder="O que a imagem mostra e de qual projeto, peça ou texto. Depois, a decisão de projeto: materiais, tipologia e cidade.">${esc(p.descricao)}</textarea><small class="pin-cred" data-cred></small>`,
      `Primeira frase: o que a imagem mostra e de qual projeto, peça ou texto. Depois, uma ou duas frases sobre a decisão de projeto: materiais, tipologia e cidade. Os créditos da publicação entram no fim; o total vai até 500 caracteres. Ex.: ${pinterest.EXEMPLO.descricao}`)}
    ${campo('alt', 'Texto alternativo', `<textarea data-pin="alt" rows="2" placeholder="O que a imagem mostra, para quem não a vê.">${esc(p.alt)}</textarea>`,
      'Descrição da imagem para leitores de tela; também ajuda a busca.')}
    ${campo('pasta', 'Pasta', `<select data-pin="pasta"><option value="">Escolha a pasta</option>${opPastas}</select>`,
      'Pastas por tema, editáveis na subpágina Pins 2:3. Um projeto se espalha por várias.')}
    ${campo('link', 'Link de destino', `<input type="url" data-pin="link" value="${esc(p.link)}" placeholder="${esc(g.link || 'Página do projeto, da peça ou do texto')}">`,
      'Vazio, vale o link padrão da publicação. As UTMs entram sozinhas.')}
    <div class="pin-final"><span>Link com UTMs <button class="mini-bt" data-pin-acao="copiar">Copiar</button></span><code data-link-final></code></div>
    <div class="opcao"><span>Tipo${info('Capa de vídeo: o reel entra como pin de vídeo, a partir do master limpo, com esta imagem de capa.')}</span>${seg('tipo', TIPOS)}</div>
    <div class="pin-par">${par >= 0
      ? `<button class="mini-bt" data-pin-acao="par">Ir para a versão em ${en ? 'português' : 'inglês'} (pin ${par + 1})</button>`
      : en ? '' : `<button class="mini-bt" data-pin-acao="en" title="Projetos com potencial internacional ganham também pins em inglês">+ Versão em inglês</button>`}</div>`;
  atualizarPinterest();
}

/** Contadores, avisos, créditos e link final, sem redesenhar o painel (o foco fica onde está). */
function atualizarPinterest() {
  const c = cardAtivo();
  const el = $('#pinterest');
  if (!ehPin() || !c?.pin || el.hidden) return;
  const p = c.pin, g = pub.globais;
  const conta = (k, n, max) => {
    const s = $(`[data-conta="${k}"]`, el);
    if (!s) return;
    s.textContent = `${n}/${max}`;
    s.classList.toggle('passou', n > max);
  };
  conta('titulo', String(p.titulo || '').trim().length, pinterest.LIMITE.titulo);
  conta('descricao', pinterest.descricaoFinal(p, g).length, pinterest.LIMITE.descricao);
  conta('alt', String(p.alt || '').trim().length, pinterest.LIMITE.alt);
  const cred = p.idioma === 'en' ? g.creditosEn : g.creditos;
  const credEl = $('[data-cred]', el);
  if (credEl) credEl.textContent = cred ? `+ ${cred}` : 'Sem créditos na publicação.';
  for (const k of ['titulo', 'descricao', 'alt', 'pasta', 'link']) {
    const ul = $(`[data-avisos="${k}"]`, el);
    if (ul) ul.innerHTML = pinterest.avisosDe(k, p, g).map((a) => `<li>${esc(a)}</li>`).join('');
  }
  const fim = $('[data-link-final]', el);
  if (fim) fim.textContent = linkDoPin(pub.ativo) || '—';
}

/** Versão em inglês do pin ativo: mesma imagem e composição, título e descrição a escrever. */
function criarVersaoEn() {
  const c = cardAtivo();
  const novo = structuredClone(c);
  novo.id = uid('c');
  novo.pin = { ...pinterest.pinVazio(pub.nucleo), pasta: c.pin.pasta, link: c.pin.link, tipo: c.pin.tipo, idioma: 'en', par: c.id };
  c.pin.par = novo.id;
  pub.cards.splice(pub.ativo + 1, 0, novo);
  pub.ativo += 1;
  salvar();
  renderGlobais();
  renderTrilho();
  renderImagens();
  aviso('Versão em inglês criada. Escreva o título e a descrição em inglês.');
}

// [campo, rótulo, mín, máx, passo da barra, padrão, unidade] — o zoom aparece em %
const FAIXAS = [
  ['z', 'Zoom', 1, 3, 0.01, 1, '%'],
  ['x', 'Horiz.', 0, 100, 0.5, 50, ''],
  ['y', 'Vert.', 0, 100, 0.5, 50, ''],
];

// ---- Personalização do card: variante e combinação ----------------------------

function renderOpcoes() {
  const c = cardAtivo();
  const el = $('#opcoes');
  if (!c) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  const atual = corDe(c, pub);
  const u = universalDe(c), va = varianteDe(c);
  const variantes = u.variantes.length > 1 ? `<div class="v2-op"><span class="v2-op__rot">Variante <small>${va.id} · ${esc(va.nome)}</small></span>
      <div class="v2-var${classeDoFormato(formatoDe(pub))}" role="group" aria-label="Variante">${u.variantes.map((v) =>
        `<button type="button" data-variante-card="${v.id}" class="${va.id === v.id ? 'ativo' : ''}" aria-pressed="${va.id === v.id}" title="${v.id} · ${esc(v.nome)}">${esquemaV2(v, altDe())}<span>${v.id}</span></button>`).join('')}</div></div>` : '';
  el.innerHTML = `<h3>Personalização${info(`${u.cod} · ${u.nome}. O universal se escolhe à direita; aqui, a variante e a combinação de cor deste card.`)}</h3>
    ${variantes}
    <div class="v2-op"><span class="v2-op__rot">Combinação <small>${esc(COMBINACOES[atual].nome)}</small></span>
      <div class="v2-cores" role="group" aria-label="Combinação do card">
        ${Object.entries(COMBINACOES).map(([k, cc]) => `<button type="button" data-cor-card="${k}" class="${atual === k ? 'ativo' : ''}" aria-pressed="${atual === k}" title="${esc(cc.nome)}" style="--f:${cc.fundo};--t:${cc.tinta}"><b>Aa</b></button>`).join('')}
      </div></div>${opcoesDoPoster(c)}`;
}

/** Pôster com texto (stories U-12 e U-14): mão acima do título e cor do texto em cada trecho da foto. */
function opcoesDoPoster(c) {
  const trechos = trechosDe(c);
  if (!trechos) return '';
  const seg = (rot, dica, dado, atual, opcoes) => `<div class="v2-op"><span class="v2-op__rot">${rot}${info(dica)}</span>
      <div class="seg" role="group" aria-label="${rot}">${opcoes.map(([v, r]) =>
        `<button type="button" ${dado}="${v}" class="${atual === v ? 'ativo' : ''}" aria-pressed="${atual === v}">${r}</button>`).join('')}</div></div>`;
  const nome = (t) => (trechos.length === 1 ? 'Texto sobre a foto' : t === 'topo' ? 'Texto no topo' : 'Texto na base');
  return seg('Emblema', 'A mão do Odisse, acima do título. O título não muda de altura. Ele fica na margem de 250 px do topo, abaixo da linha do perfil: confira no Instagram.', 'data-emblema-card', c.emblema ? '1' : '', [['', 'Sem emblema'], ['1', 'Acima do título']])
    + trechos.map((t) => seg(nome(t), 'A cor do texto conforme a foto: a da combinação, clara ou escura.', `data-trecho="${t}" data-tom-card`, c.tons?.[t] || '', TONS)).join('');
}

function atualizarImgNoCard(cardId, slot) {
  const c = pub.cards.find((x) => x.id === cardId);
  const im = c?.imgs[slot];
  const img = $(`.peca[data-id="${cardId}"] .slot[data-slot="${slot}"] img`);
  if (!im || !img) return;
  img.style.objectPosition = `${im.x}% ${im.y}%`;
  img.style.transformOrigin = `${im.x}% ${im.y}%`;
  img.style.transform = `scale(${im.z})`;
}

// ---- Palco -----------------------------------------------------------------

const LATERAL = 0.6;
const CARD_MINIMO = 180; // px: com os vizinhos ao lado, abaixo disso o card em destaque fica sozinho no palco
let sozinho = false;

function indicesVisiveis() {
  const n = pub.cards.length;
  if (modo === '3' && sozinho) return [pub.ativo];
  if (modo === '3') return [pub.ativo - 1, pub.ativo, pub.ativo + 1].map((i) => (i >= 0 && i < n ? i : null));
  return pub.cards.map((_, i) => i);
}

/** Tamanho dos cards no palco. Decide também se cabem os vizinhos (`sozinho`), antes de indicesVisiveis. */
function escala() {
  const wrap = $('#trilhoWrap');
  const W = wrap.clientWidth - 112;
  const H = wrap.clientHeight - 44 - 22; // em cima, o código do card e os ícones
  const gap = modo === 'todos' ? 16 : 20;
  const kH = H / altDe();
  const larguraPara = (qtd, unidades) => (W - 2 * 36 - gap * (qtd + 1)) / (unidades * LARG); // 2 × a caixa ao lado do card em destaque
  let kW = modo === '3' ? larguraPara(3, 1 + 2 * LATERAL) : larguraPara(pub.cards.length, pub.cards.length);
  sozinho = modo === '3' && kW < kH && kW * LARG < CARD_MINIMO;
  if (sozinho) kW = larguraPara(1, 1);
  let k = Math.min(kH, kW);
  if (modo === 'todos') k = Math.max(k, Math.min(kH, 0.17));
  return { k: Math.max(0.08, k), gap };
}

function renderTrilho() {
  if (!pub) return;
  const trilho = $('#trilho');
  const { k, gap } = escala();
  const vis = indicesVisiveis();
  trilho.style.setProperty('--gap', gap + 'px');
  $('#trilhoWrap').classList.toggle('todos', modo === 'todos');

  const pin = ehPin();
  const nome = pin ? 'pin' : 'card';
  // ao lado do card em destaque: + (novo antes ou depois) e a seta de mover para aquele lado, numa caixa compacta
  const lado = (d) => `<div class="lado-card" role="group" aria-label="${d < 0 ? 'Antes' : 'Depois'} deste ${nome}">
      <button type="button" class="lado-card__bt" data-mais="${d < 0 ? 'antes' : 'depois'}" title="Novo ${nome} ${d < 0 ? 'antes' : 'depois'} deste" aria-label="Novo ${nome} ${d < 0 ? 'antes' : 'depois'} deste">${icone('mais', 15, 2)}</button>
      <button type="button" class="lado-card__bt" data-mover="${d}" title="Mover para a ${d < 0 ? 'esquerda' : 'direita'}" aria-label="Mover o ${nome} para a ${d < 0 ? 'esquerda' : 'direita'}"${(d < 0 ? pub.ativo <= 0 : pub.ativo >= pub.cards.length - 1) ? ' disabled' : ''}>${icone(d < 0 ? 'anterior' : 'seta', 15, 2)}</button>
    </div>`;
  const icones = `<span class="card-icones">
      <button type="button" class="card-icones__bt" data-card="duplicar" title="Duplicar ${nome}" aria-label="Duplicar ${nome}">${ICONE_DUPLICAR}</button>
      <button type="button" class="card-icones__bt" data-card="excluir" title="Excluir ${nome}" aria-label="Excluir ${nome}"${pub.cards.length <= 1 ? ' disabled' : ''}>${ICONE_EXCLUIR}</button>
    </span>`;
  let h = '';
  for (const i of vis) {
    if (i === null) { h += `<div class="peca" style="width:${LARG * k * LATERAL}px"></div>`; continue; }
    const c = pub.cards[i];
    const lateral = modo === '3' && i !== pub.ativo;
    const kk = lateral ? k * LATERAL : k;
    const en = c.pin?.idioma === 'en' ? ' · EN' : '';
    // card animado: o card em destaque mostra a imagem escolhida na sequência (a área passa a editar aquela imagem)
    const nq = video.quadros(c).length;
    const q = i === pub.ativo && nq > 1 ? quadroDe(c) : 0;
    let desenho = renderCardV2({ card: q ? video.cardNoQuadro(c, q) : c, indice: i, total: pub.cards.length, pub, modo: i === pub.ativo ? 'editar' : 'miniatura', fonteImagem });
    if (q) { const sl = video.slotAnimavel(c); desenho = desenho.replace(`data-slot="${sl}"`, `data-slot="${video.chaveQuadro(sl, q)}"`); }
    const vid = nq > 1 ? ` · vídeo${i === pub.ativo ? ` ${q + 1}/${nq}` : ''}` : '';
    if (i === pub.ativo) h += lado(-1);
    h += `<div class="peca ${i === pub.ativo ? 'ativa' : ''} ${lateral ? 'lateral' : ''}" data-id="${c.id}" data-i="${i}">
      <span class="num">${String(i + 1).padStart(2, '0')} · ${codigoV2(c)}${en}${vid}</span>${i === pub.ativo ? icones : ''}
      <div class="moldura" style="--k:${kk};--alt:${altDe()}px">${desenho}${guiasSvg(altDe())}</div>
    </div>`;
    if (i === pub.ativo) h += lado(1);
  }
  trilho.innerHTML = h;
  requestAnimationFrame(() => conferirTextos(trilho));

  const largura = vis.length * (LARG * k + gap) + 70;
  trilho.classList.toggle('rolavel', largura > trilho.clientWidth);
  if (modo === 'todos') $('.peca.ativa', trilho)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  renderBarra();
}

/** Título e códigos mudam só o cabeçalho; redesenha o trilho sem perder o foco do campo. */
let timerCab;
function atualizarCabecalhosV2() {
  clearTimeout(timerCab);
  timerCab = setTimeout(() => {
    renderTrilho();
    const cod = $('#globaisPub .pub-codigo code');
    if (cod) cod.textContent = `${nomeV2(pub)} - 01.jpg`;
  }, 150);
}

function renderBarra() {
  const c = cardAtivo();
  $('#posicao').textContent = `${ehPin() ? 'Pin' : 'Card'} ${pub.ativo + 1} de ${pub.cards.length}`;
  $('#modeloAtual').textContent = c ? `· ${universalDe(c).nome} · ${varianteDe(c).nome}` : '';
  $('#navEsq').disabled = pub.ativo <= 0;
  $('#navDir').disabled = pub.ativo >= pub.cards.length - 1;
  $$('#modos button').forEach((b) => b.classList.toggle('ativo', b.dataset.modo === modo));
  $('#pontos').innerHTML = pub.cards.map((_, i) => `<button type="button" data-ir="${i}" class="${i === pub.ativo ? 'ativo' : ''}" aria-label="${ehPin() ? 'Pin' : 'Card'} ${i + 1}"${i === pub.ativo ? ' aria-current="true"' : ''}>${i + 1}</button>`).join('');
  renderSituacao(tarefas.get(pub.id) || '');
}

function irPara(i) {
  const novo = Math.max(0, Math.min(pub.cards.length - 1, i));
  if (novo === pub.ativo) return;
  pararPrevia();
  pub.ativo = novo;
  local.gravarPub(pub); // só a posição, neste navegador: trocar de card não é alteração da publicação
  renderTrilho();
  marcarModeloAtivo();
  renderImagens();
}

/** Card novo pelo +: U-03 A, nos posts e nos stories (pin: P-02 A), na cor do card ativo; o pin novo herda pasta, link e tipo do ativo. */
function adicionarCard(depois = true) {
  const [m, v] = CARD_NOVO[formatoDe(pub)];
  const ativo = cardAtivo();
  const c = novoCard(m, v, corDe(ativo, pub), pub);
  if (c.pin && ativo?.pin) Object.assign(c.pin, { pasta: ativo.pin.pasta, link: ativo.pin.link, tipo: ativo.pin.tipo });
  const pos = depois ? pub.ativo + 1 : pub.ativo;
  pub.cards.splice(pos, 0, c);
  pub.ativo = pos;
  salvar();
  renderTrilho();
  marcarModeloAtivo();
  renderImagens();
  mostrarLado('universais');
  aviso(`${ehPin() ? 'Pin adicionado' : 'Card adicionado'}. Escolha o universal ${document.body.classList.contains('editor-estreito') ? 'na lista' : 'à direita'}.`);
}

function duplicarCard() {
  const c = structuredClone(cardAtivo());
  c.id = uid('c');
  if (c.pin) delete c.pin.par; // a cópia é outro pin (novo recorte), sem par em outro idioma
  pub.cards.splice(pub.ativo + 1, 0, c);
  pub.ativo += 1;
  salvar();
  renderTrilho();
  renderImagens();
}

/** Excluir pede confirmação: o primeiro clique troca o ícone por "Excluir?". */
function excluirCard(b) {
  if (pub.cards.length <= 1) return;
  if (!b.dataset.confirmar) {
    b.dataset.confirmar = '1';
    b.classList.add('is-confirmar');
    b.innerHTML = 'Excluir?';
    setTimeout(() => { if (b.isConnected) renderTrilho(); }, 2500);
    return;
  }
  const par = cardAtivo().pin?.par && pub.cards.find((x) => x.id === cardAtivo().pin.par);
  if (par) delete par.pin.par;
  pub.cards.splice(pub.ativo, 1);
  pub.ativo = Math.min(pub.ativo, pub.cards.length - 1);
  salvar();
  renderTrilho();
  renderModelos();
  renderImagens();
}

function mover(delta) {
  const j = pub.ativo + delta;
  if (j < 0 || j >= pub.cards.length) return;
  [pub.cards[pub.ativo], pub.cards[j]] = [pub.cards[j], pub.cards[pub.ativo]];
  pub.ativo = j;
  salvar();
  renderTrilho();
  renderImagens();
}

// ---- Upload ---------------------------------------------------------------

let destinoUpload = null;
async function receberArquivo(file, cardId, slot) {
  if (!file || !file.type.startsWith('image/')) { aviso('Arquivo não é uma imagem.'); return; }
  const c = pub.cards.find((x) => x.id === cardId);
  if (!c) return;
  aviso('Carregando imagem…');
  const { src, w, h } = await lerArquivo(file);
  const ref = uid('i');
  imagens.set(ref, src);
  await local.gravarImg(ref, src);
  c.imgs[slot] = { ref, w, h, x: 50, y: 50, z: 1, original: false };
  if (slot.includes('~')) quadroAtivo.set(c.id, video.numeroQuadro(slot)); // imagem nova da sequência: vai para ela
  salvar();
  renderTrilho();
  renderImagens();
  garantirImagemNaNuvem(ref).catch(() => {});
}
function abrirSeletor(cardId, slot, { varios = false } = {}) {
  destinoUpload = { cardId, slot, varios };
  $('#arquivo').multiple = varios;
  $('#arquivo').value = '';
  $('#arquivo').click();
}

// ---- Exportação -------------------------------------------------------------
// Todas recebem a publicação (padrão: a aberta). O #exportador é um só: um arquivo de cada vez (naVez).

/** AAMMDD do código dos pins (utm_content): a data de criação. */
function dataArquivo(p = pub) {
  const d = p.criado ? new Date(p.criado) : new Date();
  return `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}
/** Título + código da publicação + número do card: "Vestiários VRV 003 - 01.jpg" (pin em inglês: "… - 02 EN.jpg").
 *  Card animado (várias imagens alternando): "… - 02.mp4". */
const nomeArquivo = (i, p = pub) => `${nomeV2(p)} - ${String(i + 1).padStart(2, '0')}${p.cards[i].pin?.idioma === 'en' ? ' EN' : ''}.${video.ehAnimado(p.cards[i]) ? 'mp4' : 'jpg'}`;

let vez = Promise.resolve();
/** Um uso do #exportador de cada vez (editor e segundo plano dividem o mesmo). */
function naVez(fn) {
  const r = vez.then(fn);
  vez = r.catch(() => {});
  return r;
}

async function montarCard(p, i, card = p.cards[i]) {
  await lerMao(); // sem a mão, o card não sai
  const host = $('#exportador');
  host.innerHTML = renderCardV2({ card, indice: i, total: p.cards.length, pub: p, modo: 'exportar', fonteImagem: (c, s) => fonteImagem(c, s, p) });
  const no = host.firstElementChild;
  await Promise.all([`${TEXTOS.titulo2.peso} 75px Coda`, '400 32px "Public Sans"', '700 18px "Public Sans"'].map((f) => document.fonts.load(f).catch(() => {})));
  await document.fonts.ready;
  await Promise.all($$('img', no).map((im) => im.decode().catch(() => {})));
  return no;
}

/** JPG otimizado, sRGB, qualidade 0,86 (bom equilíbrio para redes que recomprimem).
 *  Post: 1080 × 1440. Story: 1080 × 1920. Pin: 1000 × 1500, desenhado em 1080 × 1620 e reduzido. */
const QUALIDADE_JPG = 0.86;
/** O card (ou um dos quadros do card animado) em canvas, no tamanho final do formato. Chamar dentro de naVez. */
async function canvasDoCard(p, i, card = p.cards[i]) {
  const no = await montarCard(p, i, card);
  const f = FORMATOS[formatoDe(p)];
  const [w, h] = f.canvas;
  const opc = { width: w, height: h, canvasWidth: f.larg, canvasHeight: f.alt, pixelRatio: 1, cacheBust: false };
  await window.htmlToImage.toCanvas(no, opc); // 1ª passada carrega as fontes
  const canvas = await window.htmlToImage.toCanvas(no, opc);
  $('#exportador').innerHTML = '';
  return canvas;
}
const jpgDe = (canvas) => new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', QUALIDADE_JPG));

/** JPG do card (no animado, a 1ª imagem: a capa). */
const gerarJpg = (i, p = pub) => naVez(async () => jpgDe(await canvasDoCard(p, i)));

/** O arquivo do card: JPG; no card animado, o MP4 (um canvas por imagem, cada uma parada `porImagem` s, corte seco). */
async function gerarArquivo(i, p = pub) {
  const card = p.cards[i];
  if (!video.ehAnimado(card)) return gerarJpg(i, p);
  const n = video.quadros(card).length;
  const canvases = await naVez(async () => {
    const out = [];
    for (let q = 0; q < n; q++) out.push(await canvasDoCard(p, i, video.cardNoQuadro(card, q)));
    return out;
  });
  return video.codificarMp4(canvases, { segundos: video.porImagem(card) });
}

function gerarCapa(p) {
  if (!p.cards.length) return Promise.resolve('');
  return naVez(async () => {
    const no = await montarCard(p, 0);
    const url = await window.htmlToImage.toJpeg(no, { width: LARG, height: altDe(p), pixelRatio: 0.25, quality: 0.82 });
    $('#exportador').innerHTML = '';
    return url;
  });
}

function baixar(url, nome) {
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function exportarCard() {
  const c = cardAtivo();
  const anim = video.ehAnimado(c);
  aviso(anim ? 'Gerando vídeo…' : 'Gerando JPG…');
  await aguardarTratamentos([c]);
  const u = URL.createObjectURL(await gerarArquivo(pub.ativo));
  baixar(u, nomeArquivo(pub.ativo));
  setTimeout(() => URL.revokeObjectURL(u), 4000);
  const tam = tamanhoDe();
  aviso(anim ? `MP4 exportado em ${tam} (${video.quadros(c).length} imagens, ${segundos(video.duracao(c))}).` : `JPG exportado em ${tam}.`);
  salvarNaNuvem({ silencioso: true });
}

const codigoPin = (i, p = pub) => `${dataArquivo(p)}-${String(i + 1).padStart(3, '0')}-${NUCLEOS[p.nucleo].sigla}`;
const linkDoPin = (i, p = pub) => pinterest.linkFinal(p.cards[i].pin || {}, p.globais, {
  sigla: NUCLEOS[p.nucleo].sigla, projeto: projetoDe(p), codigo: codigoPin(i, p),
});

/** Lote de pins: o que vai para o textos.txt (seção 07 da estratégia do Pinterest). */
function lotePins(p = pub) {
  const g = p.globais;
  const texto = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  return p.cards.map((c, i) => {
    const pin = c.pin || pinterest.pinVazio(p.nucleo);
    return {
      numero: String(i + 1).padStart(2, '0'),
      arquivo: nomeArquivo(i, p),
      pasta: pinterest.pastaDe(pin.pasta)?.nome || '',
      titulo: texto(pin.titulo),
      descricao: pinterest.descricaoFinal(pin, g),
      alt: texto(pin.alt),
      link: linkDoPin(i, p),
      idioma: pin.idioma || 'pt',
      tipo: pin.tipo || 'imagem',
      avisos: ['titulo', 'descricao', 'pasta', 'link'].flatMap((k) => pinterest.avisosDe(k, pin, g)),
    };
  });
}

/** Carrossel (.zip) ou lote de pins (.zip com textos.txt). `progresso(texto)`: no arquivo, o texto vai ao cartão. */
async function exportarTudo(p = pub, { progresso = aviso } = {}) {
  const pin = ehPin(p);
  progresso(`Gerando ${p.cards.length} ${pin ? 'pins' : 'cards'}…`);
  await aguardarTratamentos(p.cards, p);
  const zip = new window.JSZip();
  for (let i = 0; i < p.cards.length; i++) zip.file(nomeArquivo(i, p), await gerarArquivo(i, p));
  let pendentes = 0;
  if (pin) {
    const lote = lotePins(p);
    pendentes = lote.filter((x) => x.avisos.length).length;
    zip.file('textos.txt', pinterest.textosDoLote({ projeto: projetoDe(p) || tituloDe(p), nucleo: NUCLEOS[p.nucleo].completo, pins: lote }));
  }
  const u = URL.createObjectURL(await zip.generateAsync({ type: 'blob' }));
  baixar(u, `${nomeV2(p)}.zip`);
  setTimeout(() => URL.revokeObjectURL(u), 4000);
  aviso(pin
    ? `Lote exportado (.zip, com textos.txt).${pendentes ? ` ${pendentes} ${pendentes === 1 ? 'pin tem' : 'pins têm'} avisos — veja o textos.txt.` : ''}`
    : ehStory(p) ? 'Stories exportados (.zip).' : 'Carrossel exportado (.zip).');
  if (p === pub) salvarNaNuvem({ silencioso: true });
}

// ---- Pool de mídias ----------------------------------------------------------------

async function miniatura(blob, larg = 160) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = larg;
  c.height = Math.round((bmp.height * larg) / bmp.width);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.72);
}

/** Fotos de origem dos cards (hash da imagem original + recorte), para o controle de repetição. */
async function fontesDe(indices, p = pub) {
  const out = [];
  for (const i of indices) {
    for (const im of Object.values(p.cards[i].imgs || {})) {
      const src = im?.ref ? imagens.get(im.ref) : null;
      if (src) out.push({ hash: await pool.hashDe(src), x: im.x ?? 50, y: im.y ?? 50, z: im.z ?? 1 });
    }
  }
  return out;
}

/**
 * Envia ao pool: cada pin vira um item (pl-<card>); o carrossel (ou a sequência de stories) inteiro, um item (pl-<publicação>).
 * Reenviar substitui imagens e textos e mantém dia, situação e origem; o que já foi publicado não muda.
 * `auto` (reenvio automático, depois de alterar o que já estava no pool): só atualiza o que já está lá; pins
 * novos entram pelo Enviar ao pool. Grava `enviadoEm` (a hora do envio) e salva a publicação.
 */
async function enviarAoPool(p = pub, { auto = false, silencioso = false, progresso = aviso } = {}) {
  const pin = ehPin(p);
  try { await pool.carregar(true); } catch (e) { console.warn(e); if (!silencioso) aviso('Não foi possível ler o pool na nuvem.'); return; }
  await aguardarTratamentos(p.cards, p);
  // a hora do envio; nunca antes da última alteração (relógios de computadores diferentes)
  const enviadoEm = [new Date().toISOString(), p.atualizado || ''].sort().pop();
  let unidades = pin ? p.cards.map((_, i) => [i]) : [p.cards.map((_, i) => i)];
  if (auto) unidades = unidades.filter((idx) => pool.item(pin ? `pl-${p.cards[idx[0]].id}` : `pl-${p.id}`));
  const lote = pin ? lotePins(p) : null;
  const agora = new Date().toISOString();
  let novos = 0, atualizados = 0, publicados = 0, repetidos = 0;
  try {
    for (let u = 0; u < unidades.length; u++) {
      const idx = unidades[u];
      const card = p.cards[idx[0]];
      const id = pin ? `pl-${card.id}` : `pl-${p.id}`;
      const ant = pool.item(id);
      if (ant?.status === 'publicado') { publicados++; continue; }
      progresso(pin ? `${auto ? 'Atualizando' : 'Enviando'} o pin ${u + 1} de ${unidades.length}…` : `${auto ? 'Atualizando o pool' : 'Enviando ao pool'}…`);
      const imgs = [];
      let mini = '';
      for (const i of idx) {
        const blob = await gerarArquivo(i, p);
        const ref = uid('m');
        await nuvem.enviarBlob(ref, blob);
        imgs.push({ ref, nome: nomeArquivo(i, p) });
        if (!mini) mini = await miniatura(blob.type.startsWith('video/') ? await gerarJpg(i, p) : blob);
      }
      const fontes = await fontesDe(idx, p);
      const par = pin && card.pin?.par ? `pl-${card.pin.par}` : '';
      const l = pin ? lote[idx[0]] : null;
      const it = {
        ...(ant || {}),
        id, rede: pin ? 'pinterest' : 'instagram', formato: formatoDe(p), pub: p.id, card: pin ? card.id : null,
        nucleo: p.nucleo, projeto: projetoDe(p) || tituloDe(p), titulo: pin ? l.titulo : tituloDe(p),
        imagens: imgs, miniatura: mini,
        pin: pin ? { titulo: l.titulo, descricao: l.descricao, alt: l.alt, pasta: card.pin?.pasta || '', pastaNome: l.pasta, link: l.link, idioma: l.idioma, tipo: l.tipo } : null,
        avisos: pin ? l.avisos : [],
        fontes, par,
        origem: ant?.origem || p.globais.origem || (pin ? 'acervo' : 'fluxo'),
        status: ant?.status || 'pronto', dia: ant?.dia || '', pos: ant?.pos ?? null, publicadoEm: ant?.publicadoEm || '',
        criado: ant?.criado || agora,
      };
      it.repete = pool.repeticoes(fontes, [id, par]);
      if (it.repete.some((r) => r.exata)) repetidos++;
      await pool.gravar(it);
      if (ant) atualizados++; else novos++;
    }
  } catch (e) {
    console.warn(e);
    if (e.message === 'senha incorreta') return sair();
    if (!silencioso) aviso(e.aviso || 'Não foi possível enviar ao pool. Tente de novo.');
    throw e;
  }
  p.enviadoEm = enviadoEm;
  const partes = [];
  if (novos) partes.push(`${novos} ${novos === 1 ? 'nova' : 'novas'}`);
  if (atualizados) partes.push(`${atualizados} ${atualizados === 1 ? 'atualizada' : 'atualizadas'}`);
  let msg = partes.length ? `Pool de mídias: ${partes.join(', ')}.` : 'Nada enviado.';
  if (publicados) msg += ` ${publicados} já ${publicados === 1 ? 'publicada ficou' : 'publicadas ficaram'} como estava${publicados === 1 ? '' : 'm'}.`;
  if (repetidos) msg += ` Atenção: ${repetidos} com imagem e recorte iguais a outro item.`;
  if (!silencioso || repetidos) aviso(auto && !repetidos ? 'Pool atualizado com a versão nova.' : msg);
  // guarda a hora do envio (sem mexer em `atualizado`: não é alteração da publicação)
  if (p === pub) {
    await local.gravarPub(p);
    renderImagens();
    renderSituacao();
    if (salvando) await salvando;
    await salvarNaNuvem({ silencioso: true });
  } else await gravarNaNuvem(p);
}

/** Reenvio automático da publicação aberta, em segundo plano (o editor continua livre). */
function reenviarAutomatico(p) {
  if (tarefas.has(p.id)) return;
  emSegundoPlano(p.id, 'Atualizando o pool…', async () => {
    if (pub === p) renderSituacao('Atualizando o pool…');
    await enviarAoPool(p, { auto: true, silencioso: true, progresso: (t) => { progresso(p.id)(t); if (pub === p) renderSituacao(t); } });
    if (pub === p) renderSituacao();
  });
}

// ===========================================================================
// Navegação

// No editor (três colunas), o menu lateral do Universo recolhe sozinho para dar espaço ao palco; ao sair, volta
// como estava. Não grava a preferência do menu (só o botão de recolher grava).
let menuRecolhidoPeloEditor = false;
function ajustarMenu(vista) {
  const app = document.querySelector('.ui-app');
  if (!app) return;
  if (vista === 'editor' && !app.classList.contains('is-recolhido')) { app.classList.add('is-recolhido'); menuRecolhidoPeloEditor = true; }
  else if (vista !== 'editor' && menuRecolhidoPeloEditor) { app.classList.remove('is-recolhido'); menuRecolhidoPeloEditor = false; }
}
window.addEventListener('universo:casca', () => ajustarMenu(document.body.classList.contains('vista-editor') ? 'editor' : ''));

// Larguras do editor, medidas na ferramenta e não na janela (o menu lateral aberto também tira espaço):
// até 1000 px, as duas colunas viram uma, com Dados | Universais; até 800, a barra de cima ocupa duas linhas; até
// 640, a coluna passa para baixo do palco.
function ajustarLargura() {
  const w = document.querySelector('.ferramenta-marketing')?.clientWidth || innerWidth;
  document.body.classList.toggle('editor-estreito', w <= 1000);
  document.body.classList.toggle('editor-barra-dupla', w <= 800);
  document.body.classList.toggle('editor-celular', w <= 640);
}
/** Nas telas estreitas, qual das duas colunas aparece: 'dados' ou 'universais'. */
function mostrarLado(lado) {
  $('#editor').dataset.lado = lado;
  $$('#ladoAbas button').forEach((b) => { b.classList.toggle('ativo', b.dataset.lado === lado); b.setAttribute('aria-pressed', b.dataset.lado === lado); });
}

function mostrar(vista) {
  ajustarMenu(vista);
  for (const v of ['inicio', 'editor', 'padroes', 'metricas', 'calendario', 'estrategia']) document.body.classList.toggle('vista-' + v, vista === v);
}

async function sairDoEditor() {
  if (!pub) return;
  clearTimeout(timerLocal);
  await local.gravarPub(pub);
  if (pendente()) await salvarNaNuvem({ silencioso: true });
  pub = null;
}

let pastasLidas = false;
async function rotear() {
  if (!nuvem.ativa()) { irParaEntrada(); return; }
  const m = location.hash.match(/^#\/p\/([^/]+)(?:\/([^/]+))?$/); // #/p/<publicação>[/<card>]
  // o retorno do login do Meta às vezes chega com o fragmento "#_=_"; volta para as métricas
  if (location.hash === '#_=_') { history.replaceState(null, '', location.pathname + '#/metricas'); }
  const metr = location.hash.startsWith('#/metricas');
  const cal = location.hash.startsWith('#/calendario');
  const estr = location.hash.startsWith('#/estrategia');
  marcarSecao(metr ? 'metricas' : cal ? 'calendario' : estr ? 'estrategia' : 'publicacoes');
  if (!pastasLidas) {
    pastasLidas = true;
    pinterest.carregarPastas().then((mudou) => { if (mudou && pub && ehPin()) renderPinterest(); });
  }
  if (metr) {
    if (pub) await sairDoEditor();
    document.title = 'Métricas · Universo';
    mostrar('metricas');
    await renderMetricas($('#metricas'));
    return;
  }
  if (estr) {
    if (pub) await sairDoEditor();
    document.title = 'Estratégia · Universo';
    mostrar('estrategia');
    await renderEstrategia($('#estrategia'), location.hash.split('/')[2] || '', { aviso });
    return;
  }
  if (cal) {
    if (pub) await sairDoEditor();
    document.title = 'Calendário · Universo';
    mostrar('calendario');
    // a antiga subpágina Plataformas (tabela por projeto) virou a vista Tabela do Pool de mídias
    if (location.hash.startsWith('#/calendario/plataformas')) { history.replaceState(null, '', '#/calendario/pool/tabela'); }
    await renderCalendario($('#calendario'), location.hash.split('/').slice(2).join('/'), { aviso });
    return;
  }
  if (location.hash.startsWith('#/padroes')) {
    if (pub) await sairDoEditor();
    document.title = 'Padrões · Universo';
    mostrar('padroes');
    await renderPadroes($('#padroes'), location.hash.split('/')[2] || '', { aviso });
    return;
  }
  if (m) {
    const irCard = () => {
      const i = m[2] ? pub?.cards.findIndex((c) => c.id === decodeURIComponent(m[2])) : -1;
      if (i >= 0) irPara(i);
    };
    if (pub?.id === m[1]) { irCard(); return; }
    if (pub) await sairDoEditor();
    if (!resumos.length) await carregarArquivo();
    await abrirPublicacao(decodeURIComponent(m[1]));
    irCard();
  } else {
    // Publicações: a subpágina do formato (#/publicacoes/posts, /stories, /pins); sem ela, a última aberta
    const sub = location.hash.match(/^#\/publicacoes\/([\w-]+)/)?.[1];
    const f = SUBPAGINAS.find((x) => x[0] === sub);
    if (!f) { history.replaceState(null, '', `#/publicacoes/${rotaDoFormato(formatoInicio)}`); }
    else if (f[1] !== formatoInicio) { formatoInicio = f[1]; prefs.set('formatoInicio', formatoInicio); ui.filtro = 'todos'; ui.natureza = 'todas'; ui.busca = ''; ui.arquivadas = false; }
    if (pub) await sairDoEditor();
    document.title = `${SUBPAGINAS.find((x) => x[1] === formatoInicio)[2]} · Publicações · Universo`;
    mostrar('inicio');
    await pool.abrirLocal();
    await montarResumos(); // na hora, com o que já está neste navegador
    renderInicio();
    // por baixo: a lista e o pool da nuvem; depois, o reenvio automático do que mudou depois do envio
    const [mudouLista, mudouPool] = await Promise.all([buscarLista(), pool.carregar().catch(() => false)]);
    if (pub || !naInicio()) return;
    if (mudouLista) await montarResumos();
    if (mudouLista || mudouPool) renderInicio();
    reenviarPendentes();
    arquivarAntigas();
  }
}

// ---- Entrada ----------------------------------------------------------------

// Entrada: a do Universo. Sem senha (ou senha recusada pela API), guarda o endereço e volta ao Início para
// entrar; depois de entrar, o Início traz de volta para cá (sessionStorage 'universo:volta').
function irParaEntrada() {
  try { sessionStorage.setItem('universo:volta', location.href); } catch { /* segue */ }
  location.href = '/#/';
}

// O item aceso no menu lateral do Universo (casca): Publicações, Estratégia, Calendário editorial e Métricas são
// itens do menu; cada página mostra só as próprias Abas.
const MENU_DA_SECAO = { publicacoes: 'publicacoes', calendario: 'calendario', estrategia: 'estrategia', metricas: 'metricas' };
function marcarSecao(secao) {
  const marcar = () => window.universoCasca?.marcar(MENU_DA_SECAO[secao]);
  if (window.universoCasca) marcar(); else window.addEventListener('universo:casca', marcar, { once: true });
}

async function sair() {
  if (pub) {
    clearTimeout(timerLocal);
    await local.gravarPub(pub);
    pub = null;
  }
  nuvem.salvarConfig(null);
  resumos = [];
  irParaEntrada();
}

// ===========================================================================
// Eventos

function ligarEventos() {
  window.addEventListener('hashchange', rotear);

  // Início: criar e arquivo (um ouvinte só, a página é redesenhada inteira)
  const inicio = $('#inicio');
  inicio.addEventListener('click', async (e) => {
    const t = e.target;
    if (!t.closest('.mk-pb-menu') && !t.closest('[data-pb-menu]')) fecharMenu();
    const criar = t.closest('[data-criar]');
    if (criar) {
      const p = await novaPublicacao(criar.dataset.criar); // o núcleo começa no Estúdio e se troca no editor
      await local.gravarPub(p);
      try {
        await nuvem.gravar({ ...p, salvoEm: p.atualizado });
        p.salvoEm = p.atualizado;
        await local.gravarPub(p);
      } catch { /* fica como rascunho até o próximo salvamento */ }
      location.hash = `#/p/${p.id}`;
      return;
    }
    const seg = t.closest('[data-segmentado]');
    if (seg) {
      const g = seg.dataset.segmentado, v = seg.dataset.valor;
      if (g === 'pb-arq') ui.arquivadas = v === 'arquivadas';
      if (g === 'pb-vista') { ui.vista = v; prefs.set('pubVista', v); }
      renderInicio();
      return;
    }
    const b = t.closest('button');
    const d = b?.dataset || {};
    if (d.pbMenu) { if (b.getAttribute('aria-expanded')) fecharMenu(); else abrirMenu(b); return; }
    if (d.pbPool) { gavetaPool(d.pbPool); return; }
    if (d.pbEnviar) { enviarDoArquivo(d.pbEnviar); return; }
    if (d.pbDuplicar) { fecharMenu(); duplicarPublicacao(d.pbDuplicar); return; }
    if (d.pbBaixar) { fecharMenu(); baixarDoArquivo(d.pbBaixar); return; }
    if (d.pbArquivar) { fecharMenu(); arquivarPublicacao(d.pbArquivar, true); return; }
    if (d.pbRestaurar) { fecharMenu(); arquivarPublicacao(d.pbRestaurar, false); return; }
    if (t.closest('.mk-pb-menu a')) { fecharMenu(); return; }
    // linha da Lista: abre o editor
    const linha = t.closest('[data-abre]');
    if (linha && !t.closest('a, button')) location.hash = `#/p/${linha.dataset.abre}`;
  });
  inicio.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') fecharMenu();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-abre][tabindex]')) { e.preventDefault(); location.hash = `#/p/${e.target.dataset.abre}`; }
  });
  inicio.addEventListener('change', (e) => {
    const k = e.target.dataset?.pbFiltro, v = e.target.value;
    if (!k) return;
    if (k === 'nucleo') ui.filtro = v;
    if (k === 'natureza') ui.natureza = v;
    if (k === 'ordem') { ui.ordem = v; prefs.set('pubOrdem', v); }
    renderInicio();
    $(`[data-pb-filtro="${k}"]`, inicio)?.focus();
  });
  inicio.addEventListener('input', (e) => {
    if (!e.target.matches('[data-pb-busca]')) return;
    ui.busca = e.target.value;
    renderArquivo();
  });
  document.addEventListener('click', (e) => { if (!e.target.closest?.('#inicio')) fecharMenu(); });

  // Entrada e saída

  // Salvar
  $('#btSalvar').onclick = () => salvarNaNuvem();
  window.addEventListener('keydown', (e) => {
    if (pub && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); salvarNaNuvem(); }
  });

  // Editor: título
  $('#pubTitulo').addEventListener('input', (e) => {
    pub.titulo = e.target.value;
    const campo = $('#globais [data-k="__titulo"]');
    if (campo) campo.value = pub.titulo;
    salvar();
    atualizarCabecalhosV2();
  });

  // Informações padrão
  const glob = $('#globais');
  glob.addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    if (k) aoMudarGlobal(k, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
  });

  glob.addEventListener('click', (e) => {
    const o = e.target.closest('[data-origem]');
    if (o) { pub.globais.origem = o.dataset.origem; salvar(); renderGlobais(); }
  });

  // Modelos
  $('#modelos').addEventListener('click', (e) => {
    if (e.target.closest('.info')) return;
    const b = e.target.closest('[data-modelo]');
    if (b) aplicarUniversal(b.dataset.modelo);
  });

  // Imagens
  const imgs = $('#imagens');
  imgs.addEventListener('click', (e) => {
    const c = cardAtivo();
    const qb = e.target.closest('[data-quadro]');
    if (qb) {
      pararPrevia();
      quadroAtivo.set(c.id, Number(qb.dataset.quadro));
      renderTrilho();
      renderImagens();
      return;
    }
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const s = b.dataset.slot;
    const acaoQ = b.dataset.acao;
    if (acaoQ === 'quadro-tocar') { tocarPrevia(); return; }
    if (pararPrevia()) renderImagens();
    const slotA = video.slotAnimavel(c);
    const qs = video.quadros(c);
    const q = quadroDe(c);
    if (acaoQ === 'quadro-mais') { abrirSeletor(c.id, video.chaveQuadro(slotA, qs.length), { varios: true }); return; }
    if (b.dataset.acao === 'trocar') { abrirSeletor(c.id, s); return; }
    if (acaoQ === 'quadro-antes' || acaoQ === 'quadro-depois') {
      const j = q + (acaoQ === 'quadro-antes' ? -1 : 1);
      if (j < 0 || j >= qs.length) return;
      [qs[q], qs[j]] = [qs[j], qs[q]];
      video.gravarQuadros(c, qs);
      quadroAtivo.set(c.id, j);
    } else if (b.dataset.acao === 'remover') {
      if (qs.length > 1 && video.numeroQuadro(s) >= 0 && s.split('~')[0] === slotA) {
        video.gravarQuadros(c, qs.filter((_, k) => k !== q)); // a sequência fecha o buraco
        quadroAtivo.set(c.id, Math.min(q, qs.length - 2));
      } else delete c.imgs[s];
    }
    salvar();
    renderTrilho();
    renderImagens();
  });
  imgs.addEventListener('input', (e) => {
    if (e.target.dataset.anim) {
      const v = parseFloat(String(e.target.value).replace(',', '.'));
      if (Number.isNaN(v)) return;
      const c = cardAtivo();
      c.anim = { ...(c.anim || {}), porImagem: Math.max(video.POR_IMAGEM_MIN, Math.min(video.POR_IMAGEM_MAX, v)) };
      salvar();
      return;
    }
    const f = e.target.dataset.faixa || e.target.dataset.num;
    if (!f) return;
    const c = cardAtivo();
    const s = e.target.dataset.slot;
    const im = c.imgs[s];
    const [, , min, max, , pad] = FAIXAS.find((x) => x[0] === f);
    const label = e.target.closest('.faixa');
    if (e.target.dataset.faixa) {
      im[f] = Number(e.target.value);
      label.querySelector('[data-num]').value = f === 'z' ? Math.round(im.z * 100) : Math.round(im[f] * 10) / 10;
    } else {
      // valor digitado: zoom em %, posições de 0 a 100
      const bruto = parseFloat(String(e.target.value).replace(',', '.'));
      if (Number.isNaN(bruto)) return;
      const v = f === 'z' ? bruto / 100 : bruto;
      im[f] = Math.max(min, Math.min(max, v ?? pad));
      label.querySelector('[data-faixa]').value = im[f];
    }
    atualizarImgNoCard(c.id, s);
    salvar();
  });
  // tempo por imagem: o total e o aviso se atualizam ao sair do campo
  imgs.addEventListener('change', (e) => { if (e.target.dataset.anim) { if (tocando) { pararPrevia(); } renderImagens(); } });
  // Opções do card
  $('#opcoes').addEventListener('click', (e) => {
    const cc = e.target.closest('[data-cor-card]');
    if (cc) { cardAtivo().cor = cc.dataset.corCard; salvar(); renderTrilho(); renderImagens(); return; }
    const cv = e.target.closest('[data-variante-card]');
    if (cv) { aplicarUniversal(cardAtivo().modelo, cv.dataset.varianteCard); return; }
    const em = e.target.closest('[data-emblema-card]');
    const tm = e.target.closest('[data-tom-card]');
    if (!em && !tm) return;
    const c = cardAtivo();
    if (em) c.emblema = !!em.dataset.emblemaCard;
    else c.tons = { ...(c.tons || {}), [tm.dataset.trecho]: tm.dataset.tomCard };
    salvar();
    renderTrilho();
    renderOpcoes();
  });
  // Pinterest: campos do pin ativo
  const pinEl = $('#pinterest');
  const mudarPin = (e) => {
    const k = e.target.dataset?.pin;
    if (!k) return;
    cardAtivo().pin[k] = e.target.value;
    salvar();
    atualizarPinterest();
  };
  pinEl.addEventListener('input', mudarPin);
  pinEl.addEventListener('change', mudarPin);
  pinEl.addEventListener('click', (e) => {
    if (e.target.closest('label .info')) return;
    const b = e.target.closest('button');
    if (!b) return;
    const c = cardAtivo();
    if (b.dataset.pinV) {
      c.pin[b.dataset.pinV] = b.dataset.v;
      salvar();
      renderPinterest();
      if (b.dataset.pinV === 'idioma') { renderGlobais(); renderTrilho(); }
    } else if (b.dataset.pinAcao === 'en') criarVersaoEn();
    else if (b.dataset.pinAcao === 'par') irPara(pub.cards.findIndex((x) => x.id === c.pin.par));
    else if (b.dataset.pinAcao === 'copiar') {
      const link = linkDoPin(pub.ativo);
      if (link) navigator.clipboard?.writeText(link).then(() => aviso('Link copiado.'), () => aviso('Não foi possível copiar.'));
    }
  });

  // Macrosseções recolhíveis (lembradas)
  $$('#globais details.macro').forEach((d) => {
    if (prefs.get('macrosFechadas', []).includes(d.dataset.macro)) d.open = false;
    d.addEventListener('toggle', () => {
      const f = new Set(prefs.get('macrosFechadas', []));
      if (d.open) f.delete(d.dataset.macro); else f.add(d.dataset.macro);
      prefs.set('macrosFechadas', [...f]);
    });
  });

  // Barra
  renderGuias();
  $('#guias').addEventListener('click', (e) => {
    const b = e.target.closest('[data-guia]');
    if (!b) return;
    const ativas = new Set(prefs.get('guias', []));
    ativas.has(b.dataset.guia) ? ativas.delete(b.dataset.guia) : ativas.add(b.dataset.guia);
    prefs.set('guias', [...ativas]);
    renderGuias();
  });
  $('#modos').addEventListener('click', (e) => {
    const b = e.target.closest('[data-modo]');
    if (!b) return;
    modo = b.dataset.modo;
    prefs.set('modo', modo);
    renderTrilho();
  });
  $('#btExportarCard').onclick = () => exportarCard().catch(erroExport);
  $('#btExportarTudo').onclick = () => exportarTudo().catch(erroExport);
  $('#btPool').onclick = (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    renderSituacao('Enviando ao pool…');
    enviarAoPool().catch(erroExport).finally(() => { b.disabled = false; renderSituacao(); });
  };
  $('#globaisPub').addEventListener('click', (e) => { if (e.target.closest('#btSituacao') && pub) gavetaPool(pub.id); });
  $('#navEsq').onclick = () => irPara(pub.ativo - 1);
  $('#navDir').onclick = () => irPara(pub.ativo + 1);
  // Roda do mouse (ou trackpad) passa de card em card; um passo por gesto.
  let rodaAcum = 0, rodaTrava = 0;
  $('#trilhoWrap').addEventListener('wheel', (e) => {
    if (!pub || e.ctrlKey) return; // Ctrl+roda continua sendo zoom do navegador
    e.preventDefault();
    const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    const agora = performance.now();
    if (agora < rodaTrava) return;
    rodaAcum += e.deltaMode === 1 ? d * 40 : d;
    if (Math.abs(rodaAcum) < 50) return;
    irPara(pub.ativo + Math.sign(rodaAcum));
    rodaAcum = 0;
    rodaTrava = agora + 260;
  }, { passive: false });
  $('#pontos').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ir]');
    if (b) irPara(Number(b.dataset.ir));
  });

  // Trilho
  const trilho = $('#trilho');
  trilho.addEventListener('click', (e) => {
    const mais = e.target.closest('[data-mais]');
    if (mais) { adicionarCard(mais.dataset.mais === 'depois'); return; }
    const acaoCard = e.target.closest('[data-card]');
    if (acaoCard) { if (acaoCard.dataset.card === 'duplicar') duplicarCard(); else excluirCard(acaoCard); return; }
    const mv = e.target.closest('[data-mover]');
    if (mv) { mover(Number(mv.dataset.mover)); return; }
    const peca = e.target.closest('.peca[data-i]');
    if (!peca) return;
    const i = Number(peca.dataset.i);
    if (i !== pub.ativo) { irPara(i); return; }
    const vazio = e.target.closest('.slot[data-vazio]');
    if (vazio) abrirSeletor(peca.dataset.id, vazio.dataset.slot);
  });
  trilho.addEventListener('dblclick', (e) => {
    const slot = e.target.closest('.slot:not([data-vazio])');
    const peca = e.target.closest('.peca.ativa');
    if (slot && peca) abrirSeletor(peca.dataset.id, slot.dataset.slot);
  });
  trilho.addEventListener('input', (e) => {
    const el = e.target.closest('[data-campo]');
    if (!el) return;
    cardAtivo().campos[el.dataset.campo] = limparHtml(el.innerHTML);
    conferirTextos(el.closest('.card2'));
    salvar();
  });
  trilho.addEventListener('focusout', (e) => {
    const el = e.target.closest('[data-campo]');
    if (el && !el.textContent.trim()) el.innerHTML = '';
  });
  trilho.addEventListener('keydown', (e) => {
    const el = e.target.closest('[data-campo]');
    if (!el) return;
    if (e.key === 'Enter') { e.preventDefault(); document.execCommand('insertLineBreak'); }
    if (e.key === 'Escape') el.blur();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); document.execCommand('bold'); }
  });
  trilho.addEventListener('paste', (e) => {
    if (!e.target.closest('[data-campo]')) return;
    e.preventDefault();
    document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain'));
  });

  // Arrastar para reenquadrar
  trilho.addEventListener('pointerdown', (e) => {
    const slot = e.target.closest('.peca.ativa .slot:not([data-vazio])');
    if (!slot || e.button !== 0) return;
    const peca = slot.closest('.peca');
    const c = pub.cards.find((x) => x.id === peca.dataset.id);
    const im = c.imgs[slot.dataset.slot];
    const k = parseFloat(slot.closest('.moldura').style.getPropertyValue('--k'));
    const bw = slot.offsetWidth, bh = slot.offsetHeight;
    const cobre = Math.max(bw / im.w, bh / im.h);
    const sobraX = Math.max(1, im.w * cobre * im.z - bw);
    const sobraY = Math.max(1, im.h * cobre * im.z - bh);
    const x0 = e.clientX, y0 = e.clientY, ox = im.x, oy = im.y;
    slot.setPointerCapture(e.pointerId);
    e.preventDefault();
    const mov = (ev) => {
      im.x = Math.max(0, Math.min(100, ox - ((ev.clientX - x0) / k / sobraX) * 100));
      im.y = Math.max(0, Math.min(100, oy - ((ev.clientY - y0) / k / sobraY) * 100));
      atualizarImgNoCard(c.id, slot.dataset.slot);
    };
    const fim = () => {
      slot.removeEventListener('pointermove', mov);
      slot.removeEventListener('pointerup', fim);
      salvar();
      renderImagens();
    };
    slot.addEventListener('pointermove', mov);
    slot.addEventListener('pointerup', fim);
  });

  // Soltar arquivos
  trilho.addEventListener('dragover', (e) => {
    const slot = e.target.closest('.peca.ativa .slot');
    if (!slot) return;
    e.preventDefault();
    $$('.slot.alvo').forEach((s) => s !== slot && s.classList.remove('alvo'));
    slot.classList.add('alvo');
  });
  trilho.addEventListener('dragleave', (e) => e.target.closest?.('.slot')?.classList.remove('alvo'));
  trilho.addEventListener('drop', (e) => {
    const slot = e.target.closest('.peca.ativa .slot');
    document.body.classList.remove('arrastando');
    if (!slot) return;
    e.preventDefault();
    slot.classList.remove('alvo');
    receberArquivo(e.dataTransfer.files[0], slot.closest('.peca').dataset.id, slot.dataset.slot);
  });
  window.addEventListener('dragenter', (e) => { if (e.dataTransfer?.types?.includes('Files')) document.body.classList.add('arrastando'); });
  window.addEventListener('drop', (e) => { document.body.classList.remove('arrastando'); if (!e.target.closest('.slot')) e.preventDefault(); });
  window.addEventListener('dragover', (e) => e.preventDefault());

  $('#arquivo').addEventListener('change', (e) => {
    const fs = [...e.target.files];
    if (!fs.length || !destinoUpload) return;
    if (destinoUpload.varios) receberNaSequencia(fs, destinoUpload.cardId);
    else receberArquivo(fs[0], destinoUpload.cardId, destinoUpload.slot);
  });

  window.addEventListener('keydown', (e) => {
    if (!pub || e.target.closest('input, textarea, [contenteditable], dialog')) return;
    if (e.key === 'ArrowLeft') irPara(pub.ativo - 1);
    if (e.key === 'ArrowRight') irPara(pub.ativo + 1);
  });
  window.addEventListener('beforeunload', (e) => {
    if (!pub) return;
    local.gravarPub(pub);
    if (pendente()) { e.preventDefault(); e.returnValue = ''; }
  });
  mostrarLado('dados');
  $('#ladoAbas').addEventListener('click', (e) => { const b = e.target.closest('[data-lado]'); if (b) mostrarLado(b.dataset.lado); });
  ajustarLargura();
  new ResizeObserver(ajustarLargura).observe(document.querySelector('.ferramenta-marketing') || document.body);
  new ResizeObserver(() => { if (pub) renderTrilho(); }).observe($('#trilhoWrap'));
  new ResizeObserver(escalarMiniaturas).observe($('#modelos')); // a coluna muda de largura: as miniaturas acompanham
}

function erroExport(err) {
  console.error(err);
  aviso(err?.aviso || 'Não foi possível exportar. Abra o editor por um servidor (veja o README).');
}

// ---------------------------------------------------------------------------

/** Dica flutuante dos ícones (i): uma só, posicionada junto ao ícone, fora de qualquer recorte. */
function ligarDicas() {
  const el = $('#dicaFlut');
  const mostrarDica = (alvo) => {
    el.textContent = alvo.dataset.info;
    el.classList.add('on');
    const r = alvo.getBoundingClientRect();
    const w = el.offsetWidth, hh = el.offsetHeight;
    let x = r.left + r.width / 2 - w / 2;
    x = Math.max(8, Math.min(innerWidth - w - 8, x));
    let y = r.bottom + 8;
    if (y + hh > innerHeight - 8) y = r.top - hh - 8;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
  };
  const esconder = () => el.classList.remove('on');
  document.addEventListener('mouseover', (e) => { const a = e.target.closest?.('.info'); if (a) mostrarDica(a); });
  document.addEventListener('mouseout', (e) => { if (e.target.closest?.('.info')) esconder(); });
  document.addEventListener('focusin', (e) => { const a = e.target.closest?.('.info'); if (a) mostrarDica(a); });
  document.addEventListener('focusout', (e) => { if (e.target.closest?.('.info')) esconder(); });
  document.addEventListener('scroll', esconder, true);
  // dentro de um <label>, o (i) não marca a caixa nem foca o campo
  document.addEventListener('click', (e) => { if (e.target.closest?.('label .info')) e.preventDefault(); });
}

async function iniciar() {
  await Promise.all([carregarPadroes(), carregarNucleos(), lerMao().catch((e) => aviso(e.message))]); // combinações e estilos de texto (página Padrões) antes de desenhar qualquer card
  padroesDaNuvem().then((mudou) => { if (mudou && pub) { renderTrilho(); renderModelos(); renderImagens(); } });
  ligarDicas();
  status('pronto');
  await Promise.all(['800 75px Coda', '400 32px "Public Sans"', '700 18px "Public Sans"'].map((f) => document.fonts.load(f).catch(() => {})));
  await document.fonts.ready;
  ligarEventos();
  await rotear();
}

iniciar();

// Arquivos do site com número de versão (?v=) ficam guardados pelo service worker até a próxima versão.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => { /* segue sem */ });
}
