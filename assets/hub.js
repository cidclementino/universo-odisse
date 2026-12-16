// Páginas do hub. Rotas por hash: #/ (Início, em assets/inicio.js), #/financeiro (assets/financeiro.js), #/credenciais (assets/credenciais.js), #/canais, #/equipe, #/marca, #/biblioteca, #/padroes, #/precos (Mapa de preços, em assets/precos.js),
// #/pastas (Estrutura de pastas, em assets/pastas.js), #/acervo (Acervo de imagens, em assets/acervo.js).
// Tudo vem de dois arquivos: ferramentas.json (aqui) e odisse.json (marca.odisse.com.br).
// A página Marca mora em assets/marca.js; a página Documentos (#/documentos, aberta pela Biblioteca), em assets/documentos.js;
// a página Equipe (#/equipe, seção própria da barra), em assets/equipe.js. Canais, em assets/ferramentas.js.

// Só a Início, a casca e os Canais carregam na entrada; cada outra página baixa o seu arquivo quando é aberta
// (MODULOS, abaixo) e fica guardada para as próximas vezes.
import { criarCanais, aplicarTextos, textosGuardados } from './ferramentas.js';
import { criarInicio, contagensDe, arvoreDe } from './inicio.js';
import { lerCopia, gravarCopia } from './memoria.js';
import { montarCasca, abas, esc } from '../base/v2/componentes.js';

const MARCA = 'https://marca.odisse.com.br/';
const API = 'https://universo-hub.reservaprojectbasework.workers.dev';
const vista = document.getElementById('vista');


let MAPA = null;   // ferramentas.json
let ODISSE = null; // odisse.json da marca

async function carregar() {
  const [mapa, odisse] = await Promise.all([
    fetch('ferramentas.json', { cache: 'no-cache' }).then((r) => r.json()),
    fetch(MARCA + 'odisse.json', { cache: 'no-cache' }).then((r) => r.json()).catch(() => null),
  ]);
  MAPA = mapa; ODISSE = odisse;
  aplicarTextos(MAPA, textosGuardados()); // descrições editadas no lápis (última cópia; a página Ferramentas confere)
  gravarCopia('hub:mapas', { mapa, odisse });
}

// ---- peças ---------------------------------------------------------------

function toque(texto) {
  let el = document.querySelector('.toque');
  if (!el) { el = document.createElement('div'); el.className = 'toque'; document.body.appendChild(el); }
  el.textContent = texto; el.classList.add('on');
  clearTimeout(toque.t); toque.t = setTimeout(() => el.classList.remove('on'), 1600);
}


// ---- servidor do hub (senha da equipe) -----------------------------------------

const senha = {
  ler() { try { return localStorage.getItem('universo:senha') || ''; } catch { return ''; } },
  gravar(v) { try { v ? localStorage.setItem('universo:senha', v) : localStorage.removeItem('universo:senha'); } catch {} },
};

async function api(caminho, opcoes = {}) {
  const r = await fetch(API + caminho, {
    ...opcoes,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + encodeURIComponent(senha.ler()), ...(opcoes.headers || {}) },
  });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ...j };
}

// Para corpo ou resposta que não são JSON (imagens): devolve a Response.
function apiBinario(caminho, opcoes = {}) {
  return fetch(API + caminho, {
    ...opcoes,
    headers: { Authorization: 'Bearer ' + encodeURIComponent(senha.ler()), ...(opcoes.headers || {}) },
  });
}

const canais = criarCanais({ esc, api, toque, lerMapa: () => MAPA, lerOdisse: () => ODISSE, gravarOdisse: (d) => { ODISSE = d; } });
let casca = null; // menu lateral, topo e painel (base/v2)
const inicio = criarInicio({ api, toque, lerCasca: () => casca });

// páginas carregadas sob demanda: o arquivo vem na primeira vez que a página abre
const MODULOS = {
  marca: () => import('./marca.js').then((m) => m.criarMarca({ esc, api, toque, MARCA, lerOdisse: () => ODISSE, gravarOdisse: (d) => { ODISSE = d; } })),
  credenciais: () => import('./credenciais.js').then((m) => m.criarCredenciais({ esc, api, apiBinario, toque })),
  documentos: () => import('./documentos.js').then((m) => m.criarDocumentos({ esc, api, apiBinario, lerOdisse: () => ODISSE, lerCasca: () => casca })),
  equipe: async () => { const [m, cred] = await Promise.all([import('./equipe.js'), modulo('credenciais')]); return m.criarEquipe({ esc, api, apiBinario, toque, cred }); },
  empresa: async () => { const [m, cred] = await Promise.all([import('./empresa.js'), modulo('credenciais')]); return m.criarEmpresa({ esc, api, apiBinario, toque, cred, lerOdisse: () => ODISSE, gravarOdisse: (d) => { ODISSE = d; } }); },
  padroes: () => import('./padroes.js').then((m) => m.criarPadroes()),
  precos: () => import('./precos.js').then((m) => m.criarPrecos({ esc, api })),
  pastas: () => import('./pastas.js').then((m) => m.criarPastas({ esc, api, toque })),
  kpis: () => import('./kpis.js').then((m) => m.criarKpis({ esc, api, toque })),
  financeiro: () => import('./financeiro.js').then((m) => m.criarFinanceiro({ esc, api, toque })),
  acervo: () => import('./acervo.js').then((m) => m.criarAcervo({ esc, api, apiBinario, toque })),
  formularios: () => import('./formularios.js').then((m) => m.criarFormularios({ esc, api, apiBinario })),
  links: () => import('./links.js').then((m) => m.criarLinks({ esc, api, apiBinario })),
};
const prontos = {};
function modulo(nome) {
  prontos[nome] ||= MODULOS[nome]().catch((e) => { delete prontos[nome]; throw e; });
  return prontos[nome];
}

// Perfil (antes "O Estúdio"): Empresa · Equipe · Marca · Canais · Credenciais são subpáginas, com Abas no alto
const ESTUDIO = ['empresa', 'equipe', 'marca', 'canais', 'credenciais'];
function abasEstudio(atual) {
  const subs = MAPA.secoes.filter((s) => s.pai === 'estudio');
  return abas('Perfil', subs.map((s) => ({ href: `#/${s.id}`, rotulo: s.nome, ativa: s.id === atual })));
}
// Biblioteca: Modelos de documentos · Acervo de imagens · Estrutura de pastas · Padrões de interface, com Abas
const BIBLIOTECA = [['biblioteca', 'Modelos de documentos'], ['acervo', 'Acervo de imagens'], ['pastas', 'Estrutura de pastas'], ['padroes', 'Padrões de interface']];
const abasBiblioteca = (atual) => abas('Biblioteca', BIBLIOTECA.map(([id, rotulo]) => ({ href: `#/${id}`, rotulo, ativa: id === atual })));

// ---- páginas -------------------------------------------------------------

const PAGINAS = {
  inicio() {
    // panorama do dia: só ações — aviso do balanço do mês, novidades do Radar e publicações de
    // hoje (assets/inicio.js). As métricas de ontem foram para os KPIs.
    return '<div id="pagina-inicio" class="pagina-inicio"></div>';
  },

  // KPIs: seção do menu principal (assets/kpis.js)
  kpis() {
    return '<div id="pagina-kpis" class="pagina-kpis"></div>';
  },

  // Financeiro: seção do menu principal; por ora, Despesas fixas
  // com a previsão de custos do ano (assets/financeiro.js)
  financeiro() {
    return '<div id="pagina-financeiro" class="pagina-financeiro"></div>';
  },

  canais() {
    return '<div id="pagina-canais" class="pagina-ferramentas"></div>';
  },

  empresa() {
    return '<div id="pagina-empresa" class="pagina-empresa"></div>';
  },

  // O Estúdio › Credenciais: documentos para editais e concursos (assets/credenciais.js)
  credenciais() {
    return '<div id="pagina-credenciais" class="pagina-credenciais"></div>';
  },

  // Biblioteca › Modelos de documentos (prévia + download); as outras partes da Biblioteca são abas
  biblioteca() {
    return '<div class="cab"><h1 class="u-titulo">Modelos de documentos</h1></div><div id="biblioteca-modelos"></div>';
  },

  marca() {
    return '<div id="pagina-marca" class="pagina-marca"></div>';
  },

  documentos() {
    return '<div id="pagina-documentos" class="pagina-documentos"></div>';
  },

  equipe() {
    return '<div id="pagina-equipe" class="pagina-equipe"></div>';
  },

  // Comercial › Mapa de preços: contratos só de projeto e concursos, do Radar
  precos() {
    return '<div id="pagina-precos" class="pagina-precos"></div>';
  },

  // Biblioteca › Padrões de interface: catálogo das disposições e peças, com nome
  padroes() {
    return '<div id="pagina-padroes" class="pagina-padroes"></div>';
  },

  // Biblioteca › Estrutura de pastas: norma e retrato do Drive das pastas do estúdio
  pastas() {
    return '<div id="pagina-pastas" class="pagina-pastas"></div>';
  },

  // Biblioteca › Acervo de imagens: banco único de imagens de projetos, objetos e coleções
  acervo() {
    return '<div id="pagina-acervo" class="pagina-acervo"></div>';
  },

  // Estúdio › Formulários: editor, respostas e links de cliente (assets/formularios.js; página pública f.odisse.com.br)
  formularios() {
    return '<div id="pagina-formularios" class="pagina-formularios"></div>';
  },

  // Estúdio › Links: a página de links (assets/links.js; página pública links.odisse.com.br)
  links() {
    return '<div id="pagina-links" class="pagina-links"></div>';
  },
};

// rota -> [módulo, método, onde]
const LIGAR = {
  marca: ['marca', 'ligar', '#pagina-marca'], documentos: ['documentos', 'ligar', '#pagina-documentos'],
  equipe: ['equipe', 'ligar', '#pagina-equipe'], empresa: ['empresa', 'ligar', '#pagina-empresa'],
  credenciais: ['credenciais', 'ligar', '#pagina-credenciais'], padroes: ['padroes', 'ligar', '#pagina-padroes'],
  precos: ['precos', 'ligar', '#pagina-precos'], pastas: ['pastas', 'ligar', '#pagina-pastas'], kpis: ['kpis', 'ligar', '#pagina-kpis'],
  financeiro: ['financeiro', 'ligar', '#pagina-financeiro'], acervo: ['acervo', 'ligar', '#pagina-acervo'],
  formularios: ['formularios', 'ligar', '#pagina-formularios'], links: ['links', 'ligar', '#pagina-links'], biblioteca: ['documentos', 'ligarModelos', '#biblioteca-modelos'],
};
async function depois(rota) {
  if (rota === 'inicio') return inicio.ligar(vista.querySelector('#pagina-inicio'));
  if (rota === 'canais') return canais.ligar(vista.querySelector('#pagina-canais'));
  const l = LIGAR[rota];
  if (!l) return;
  const alvo = vista.querySelector(l[2]);
  const aviso = !prontos[l[0]] && alvo ? setTimeout(() => { if (alvo.isConnected && !alvo.childElementCount) alvo.innerHTML = '<p class="u-apoio ui-carregando">Carregando…</p>'; }, 300) : null;
  let m;
  try { m = await modulo(l[0]); clearTimeout(aviso); } catch (e) {
    clearTimeout(aviso);
    console.warn('Universo: o arquivo da página não carregou', rota, e);
    if (alvo?.isConnected) alvo.innerHTML = '<p class="u-apoio">Não foi possível carregar esta página. Confira a conexão e recarregue.</p>';
    return;
  }
  if (alvo?.isConnected) { alvo.innerHTML = ''; m[l[1]](alvo); } // se a pessoa já trocou de página, não desenha
}

// seções que abrem outra página; o endereço antigo de Ferramentas vai para o Início
const APELIDOS = { estudio: 'empresa', emissao: 'documentos', ferramentas: 'inicio' };

function rota() {
  const id = (location.hash.match(/^#\/([^/?]+)/) || [])[1] || 'inicio';
  if (APELIDOS[id]) { history.replaceState(null, '', '#/' + APELIDOS[id]); return APELIDOS[id]; }
  return PAGINAS[id] ? id : 'inicio';
}

function mostrar() {
  if (document.body.classList.contains('u-trancado')) return;
  const r = rota();
  casca?.editor(false); // a página que for um editor liga de novo
  const sec = MAPA.secoes.find((s) => s.id === r) || MAPA.secoes.find((s) => s.rota === r) || { nome: { padroes: 'Padrões de interface', precos: 'Mapa de preços', pastas: 'Estrutura de pastas', acervo: 'Acervo de imagens' }[r] || 'Documentos' };
  document.title = (r === 'inicio' ? 'Universo' : sec.nome + ' — Universo') + ' — Odisse';
  vista.innerHTML = (ESTUDIO.includes(r) ? abasEstudio(r) : BIBLIOTECA.some(([id]) => id === r) ? abasBiblioteca(r) : '') + PAGINAS[r]();
  depois(r);
  window.scrollTo(0, 0);
}

// ---- entrada: a mesma senha da equipe abre o hub inteiro ---------------------
// A senha é conferida no servidor do hub e fica lembrada neste computador.

function telaEntrada(msg = '') {
  document.body.classList.add('u-trancado');
  document.title = 'Universo — Odisse';
  vista.innerHTML = `<form class="entrada u-cartao" data-form="entrada">
      <div class="marca-entrada" role="img" aria-label="Odisse"><span class="mao"></span><span class="logotipo"></span></div>
      <span class="u-rotulo">Universo</span>
      <label class="u-campo"><span>Senha da equipe</span>
        <input type="password" name="senha" autocomplete="current-password" required autofocus></label>
      ${msg ? `<p class="erro">${esc(msg)}</p>` : ''}
      <button class="u-botao forte" type="submit">Entrar</button>
    </form>`;
  vista.querySelector('input').focus();
  vista.querySelector('form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    senha.gravar(ev.target.elements.senha.value);
    entrar();
  });
}

// Entrada sem espera: com a senha lembrada e a cópia dos mapas, o Universo abre na hora e confere a senha por
// baixo; se ela tiver mudado, volta para a tela de entrada. Sem cópia (primeira vez), espera a conferência.
async function entrar() {
  if (!senha.ler()) return telaEntrada();
  let volta = null;
  try { volta = sessionStorage.getItem('universo:volta'); } catch { /* nada */ }
  const copia = lerCopia('hub:mapas');
  if (copia?.mapa && !volta && !document.body.classList.contains('u-trancado')) {
    MAPA = copia.mapa; ODISSE = copia.odisse;
    aplicarTextos(MAPA, textosGuardados());
    await abrirHub();
    carregar().catch(() => { /* fica a cópia */ });
    let r;
    try { r = await api('/api/estado'); } catch (e) { r = { status: 0 }; }
    if (r.status === 401) { senha.gravar(''); location.reload(); }
    return;
  }
  vista.innerHTML = '<p class="u-apoio">Carregando…</p>';
  // a conferência da senha e os mapas (ferramentas.json, odisse.json) vêm juntos, em vez de um depois do outro
  const mapas = carregar().then(() => true, () => false);
  let r;
  try { r = await api('/api/estado'); } catch (e) { r = { status: 0, error: e.message }; }
  if (r.status === 401) { senha.gravar(''); return telaEntrada('Senha incorreta.'); }
  if (r.status !== 200) {
    console.warn('Universo: entrada falhou', r);
    return telaEntrada(`Não foi possível falar com o servidor do Universo (${r.status ? 'resposta ' + r.status : 'sem resposta'}${r.error ? ': ' + r.error : ''}). Tente de novo em instantes.`);
  }
  document.body.classList.remove('u-trancado');
  // login único: quem chegou de uma ferramenta sem senha volta para a página onde estava
  try {
    const volta = sessionStorage.getItem('universo:volta');
    if (volta) { sessionStorage.removeItem('universo:volta'); if (volta.startsWith('/') && !volta.startsWith('//')) { location.replace(volta); return; } }
  } catch { /* segue no hub */ }
  if (!(await mapas)) { vista.innerHTML = '<p class="u-apoio">Não foi possível carregar o Universo.</p>'; return; }
  await abrirHub();
}

async function abrirHub() {
  document.body.classList.remove('u-trancado');
  if (!casca) {
    // padrão novo: menu lateral por função, topo com "Ir para" e o conteúdo num painel
    casca = await montarCasca({ conteudo: vista, hub: true, mapa: MAPA, aoSair: sair });
    const copia = lerCopia('inicio');
    casca.contar(contagensDe(copia));
    casca.arvore('projetos', arvoreDe(copia));
  }
  mostrar();
  if (!entrar.ligado) { window.addEventListener('hashchange', mostrar); entrar.ligado = true; }
  // com a página aberta, as outras vão sendo baixadas em segundo plano: trocar de página fica instantâneo
  const ocioso = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
  ocioso(() => Object.keys(MODULOS).forEach((n) => modulo(n).catch(() => {})), { timeout: 4000 });
}

function sair() {
  senha.gravar('');
  try { Object.keys(localStorage).filter((k) => k.startsWith('universo:copia:')).forEach((k) => localStorage.removeItem(k)); } catch {} // cópias locais das leituras
  history.replaceState(null, '', location.pathname + location.search + '#/');
  location.reload(); // volta à tela de entrada, sem o menu
}

entrar();
