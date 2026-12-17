// Estúdio › Formulários (#/formularios): o editor dos formulários do Odisse (substitui o Zite).
//
//   #/formularios             lista: os formulários, o que está no ar e as respostas novas
//   #/formularios/<frm_id>    um formulário: Perguntas · Respostas · Links (só de cliente) · Configurações
//   Os do estúdio (`interno`, 0045) são montados aqui e preenchidos em Documentos (assets/preenchimentos.js).
//   #/formularios/r/<rsp_id>  abre a resposta (é o endereço dos e-mails de aviso)
//
// Regras e rotas no servidor: worker/dados/formularios.js e dados/DECISOES.md › Formulários. A página pública
// é f.odisse.com.br (repo formularios-odisse). O que se edita aqui é o rascunho; "Publicar" grava o retrato que a
// página mostra, e cada resposta fica com o retrato que respondeu.

import { exibir, secaoTemResposta } from '../worker/dados/formatos.js';
import { lerCopia, gravarCopia, apagarCopia } from './memoria.js';
import { criarPercepcao, ePercepcao, PADRAO, TIPOS_P, GRUPOS_P } from './formularios-percepcao.js';
import { cabecalho, numeros, segmentado, secao, lista, bandeja, nome, etiqueta, quando, gaveta, toque, icone, acao } from '../base/v2/componentes.js';

const PUBLICA = 'https://f.odisse.com.br';
const TIPOS = [
  ['texto', 'Texto curto'], ['texto_longo', 'Texto longo'], ['email', 'E-mail'], ['telefone', 'Telefone'],
  ['escolha', 'Escolha'], ['marcar', 'Caixas de marcar'], ['data', 'Data'], ['numero', 'Número'], ['moeda', 'Valor em reais'], ['link', 'Link'],
  ['cpf', 'CPF'], ['cnpj', 'CNPJ'], ['cep', 'CEP'],
  ['arquivo', 'Arquivo'], ['consentimento', 'Consentimento (LGPD)'], ['secao', 'Seção'], ['paragrafo', 'Parágrafo de texto'],
  ['tabela', 'Tabela'], ['pessoas', 'Lista de pessoas'], ['assinatura', 'Assinatura'], ['automatico', 'Dado do estúdio'], ...TIPOS_P,
];
// colunas de tabela: os tipos de uma linha só
const TIPOS_COLUNA = [['texto', 'Texto'], ['nome', 'Nome próprio'], ['email', 'E-mail'], ['telefone', 'Telefone'], ['numero', 'Número'],
  ['moeda', 'Valor em reais'], ['data', 'Data'], ['cpf', 'CPF']];
const FORMATOS_TEXTO = [['livre', 'Como a pessoa escrever'], ['nome', 'Nome próprio (Maria da Silva)'], ['frase', 'Primeira letra maiúscula'],
  ['maiusculas', 'TUDO MAIÚSCULO'], ['minusculas', 'tudo minúsculo']];
const FONTES = [['projeto', 'Nome do projeto'], ['cliente', 'Nome do cliente'], ['data', 'Data do envio']];
const NOME_TIPO = Object.fromEntries(TIPOS);
// o menu de inserir e o seletor de tipo, agrupados pelo que a pessoa vai fazer
const TIPOS_GRUPOS = [
  ['Estrutura da página', ['secao', 'paragrafo', 'automatico']],
  ['Respostas curtas', ['texto', 'email', 'telefone', 'numero', 'moeda', 'data', 'link']],
  ['Documentos', ['cpf', 'cnpj', 'cep']],
  ['Escolhas', ['escolha', 'marcar']],
  ...GRUPOS_P,
  ['Respostas longas e arquivos', ['texto_longo', 'arquivo', 'tabela', 'pessoas']],
  ['Termos', ['consentimento', 'assinatura']],
];
let contador = 0;
const chave = () => `q${++contador}`;
const SO_EXIBICAO = ['secao', 'paragrafo', 'automatico'];
const NUCLEOS = [['estudio', 'Estúdio'], ['arquitetos', 'Arquitetos'], ['objetos', 'Objetos'], ['elaia', 'Elaia']];
const ESTADOS = { rascunho: 'Começou', enviada: 'Enviada', reaberta: 'Ajuste pedido', concluida: 'Concluída' };

const normal = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const slugDe = (s) => normal(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const idDe = (s) => (normal(s).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'c_$1') || 'campo').slice(0, 36);
const dataHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
const dia = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '');
// datetime-local (horário de Brasília) ⇄ instante UTC
const paraLocal = (iso) => (iso ? new Date(new Date(iso).getTime() - 3 * 3600e3).toISOString().slice(0, 16) : '');
const deLocal = (v) => (v ? new Date(v + ':00-03:00').toISOString() : null);
const urlForm = (f) => `${PUBLICA}/${f.slug}/`;
// publico · cliente · estudio (0045: no banco, `interno`)
const acessoDe = (f) => (f.interno ? 'estudio' : f.acesso);
const ACESSOS = { publico: 'Público', cliente: 'Cliente', estudio: 'Estúdio' };
const urlPreencher = (f) => `#/documentos/novo-formulario/${f.id}`;

export function criarFormularios({ esc, api, apiBinario }) {
  let pagina = null;
  let L = null;          // lista: { itens, novas: { frm_id: n } }
  let F = null;          // formulário aberto: o painel (formulario, pendente, publicacao, situacao, url, contagem, links)
  let campos = [];       // rascunho das perguntas, editado aqui (_k = chave só desta tela)
  let textos = { titulo: '', descricao: '', texto_final: '', confirmar_campo: '', fundo: 'claro' };
  let selecionado = null; // _k da pergunta aberta no painel
  let sujo = false;      // há mudança ainda não gravada (grava sozinho em seguida)
  let gravando = null;
  let deNovo = false;
  let salvarDepois = null;
  let erroGravacao = '';
  let aba = 'perguntas';
  let R = null;          // respostas: { itens, campos }
  let I = null;          // incompletas: { itens, campos, abandono } (só com registrar_incompletas)
  let verResp = 'enviadas';
  let abrirResposta = null;
  let verArquivados = false;
  let verGrupo = '*';    // o filtro da lista: '*' todos · '' sem grupo · fgr_…

  const v1 = (c) => '/api/v1/' + c;
  const erroDe = (r) => r.erro || r.error || `erro ${r.status}`;
  // perguntas de percepção (0046): a folha, o painel e a ficha vêm de formularios-percepcao.js
  const PE = criarPercepcao({ esc, api, apiBinario, formularioId: () => form().id, campoDe: (el) => campoDe(el),
    aoMudar(c, { semGravar, semDesenhar, soPainel, soFolha, focar } = {}) {
      if (!pagina || !F || aba !== 'perguntas') { if (!semGravar && !soPainel && F) mudou(); return; }
      if (soPainel) return redesenharPainel();
      if (!semGravar) mudou();
      if (semDesenhar) return;
      redesenharBloco(c);
      if (!soFolha && c._k === selecionado) redesenharPainel();
      if (focar) pagina.querySelector(`.fx-q[data-k="${c._k}"] ${focar}`)?.focus();
    } });
  const avisarSaida = (ev) => { if (sujo) { ev.preventDefault(); ev.returnValue = ''; } };
  window.addEventListener('beforeunload', avisarSaida);

  // ================================================================ lista

  async function lerLista() {
    const [a, b, g] = await Promise.all([api(v1('formularios?limite=200&arquivados=1')), api(v1('formularios/novidades')), api(v1('formularios-grupos?limite=100')).catch(() => ({}))]);
    if (a.status !== 200) throw new Error(erroDe(a));
    L = { grupos: g.itens || L?.grupos || [], todos: a.itens, itens: a.itens.filter((f) => !f.arquivado_em), novas: Object.fromEntries((b.itens || []).map((x) => [x.formulario_id, x.novas])) };
    gravarCopia('formularios:lista', L);
  }

  function situacaoDe(f) {
    if (f.arquivado_em) return ['Arquivado', ''];
    if (!f.publicado_numero) return ['Não publicado', ''];
    if (f.interno) return ['Em uso', 'ok'];
    if (f.acesso === 'cliente') return ['Por link', 'ok'];
    if (!f.aberto) return ['Fechado', ''];
    if (f.fecha_em && new Date(f.fecha_em) < new Date()) return ['Encerrado', ''];
    if (f.abre_em && new Date(f.abre_em) > new Date()) return [`Abre ${dia(f.abre_em)}`, 'atencao'];
    return ['No ar', 'ok'];
  }

  function desenharLista(erro) {
    const lado = acao('Novo formulário', { principal: true, dados: { fx: 'novo' } });
    if (!L) { pagina.innerHTML = cabecalho('Formulários', '', lado) + `<p class="u-apoio ui-carregando">${erro ? 'Não foi possível carregar: ' + esc(erro) : 'Carregando…'}</p>`; return; }
    const noAr = L.itens.filter((f) => situacaoDe(f)[0] === 'No ar').length;
    const novas = Object.values(L.novas).reduce((s, n) => s + n, 0);
    const arquivados = L.todos.filter((f) => f.arquivado_em);
    const grupos = L.grupos || [];
    if (verGrupo.startsWith('fgr_') && !grupos.some((g) => g.id === verGrupo)) verGrupo = '*';
    const comGrupos = grupos.length > 0 && !verArquivados;
    const doGrupo = (id) => L.itens.filter((f) => grupoDoForm(f) === id);
    const filtrado = comGrupos && verGrupo !== '*';
    const mostrar = verArquivados ? arquivados : filtrado ? doGrupo(verGrupo) : L.itens;
    const umaLinha = (f) => {
      const [sit, tom] = situacaoDe(f);
      const n = L.novas[f.id] || 0;
      return {
        href: `#/formularios/${f.id}`,
        celulas: [
          { html: nome(f.nome, { contexto: { publico: `f.odisse.com.br/${f.slug}`, cliente: 'link privado por cliente', estudio: 'preenchido em Documentos' }[acessoDe(f)] }) },
          { html: etiqueta(ACESSOS[acessoDe(f)]), celular: false },
          { html: quando(sit, tom) },
          { html: f.arquivado_em ? `<span class="fx-lista-fim"><button type="button" class="fx-ic" data-fx="excluir" data-id="${esc(f.id)}" aria-label="Excluir ${esc(f.nome)} de vez" title="Excluir de vez">${icone('excluir', 15)}</button></span>` : `<span class="fx-lista-fim">${n ? `<span class="fx-novas">${quando(`${n} ${n === 1 ? 'nova' : 'novas'}`, 'atencao')}</span>` : ''}${f.arquivado_em ? ''
            : `${f.acesso === 'publico' && f.publicado_numero ? `<button type="button" class="ui-acao fx-mini" data-fx="copiar-link" data-url="${esc(urlForm(f))}" title="Copia ${esc(urlForm(f))}">Copiar link</button>` : ''}${f.interno && f.publicado_numero ? `<button type="button" class="ui-acao fx-mini" data-fx="preencher" data-url="${esc(urlPreencher(f))}">Preencher</button>` : situacaoDe(f)[0] === 'No ar' ? `<button type="button" class="ui-acao fx-mini" data-fx="ver-pagina" data-url="${esc(urlForm(f))}" title="Abre a página pública">Ver página ↗</button>`
              : `<button type="button" class="ui-acao fx-mini" data-fx="ver-previa" data-id="${esc(f.id)}" title="Abre o rascunho como a pessoa vai ver. Nada é gravado.">Ver prévia ↗</button>`}<button type="button" class="fx-ic" data-fx="grupo" data-id="${esc(f.id)}" aria-label="Mudar o grupo de ${esc(f.nome)}" aria-haspopup="menu" title="Mudar de grupo">${icone('projetos', 15)}</button><button type="button" class="fx-ic" data-fx="duplicar" data-id="${esc(f.id)}" aria-label="Duplicar ${esc(f.nome)}" title="Duplicar">${icone('duplicar', 15)}</button>`}</span>`, fim: true },
        ],
      };
    };
    const secoes = [...grupos, { id: '', nome: 'Sem grupo' }];
    const segGrupos = comGrupos ? segmentado([{ id: '*', rotulo: 'Todos', n: L.itens.length }, ...secoes.filter((g) => g.id || doGrupo('').length || verGrupo === '').map((g) => ({ id: g.id, rotulo: g.nome, n: doGrupo(g.id).length }))], verGrupo, 'grupo', 'Filtrar por grupo') : '';
    const segArquivo = arquivados.length || verArquivados ? segmentado([{ id: 'ativos', rotulo: 'Ativos', n: L.itens.length }, { id: 'arquivados', rotulo: 'Arquivados', n: arquivados.length }], verArquivados ? 'arquivados' : 'ativos', 'lista', 'Mostrar') : '';
    pagina.innerHTML = cabecalho('Formulários', 'Candidaturas, contato, o que o cliente responde e o que o estúdio preenche', lado)
      + numeros([
        { rotulo: 'Formulários', valor: L.itens.length, apoio: `${L.itens.filter((f) => acessoDe(f) === 'cliente').length} de cliente · ${L.itens.filter((f) => f.interno).length} do estúdio` },
        { rotulo: 'No ar', valor: noAr, apoio: 'públicos recebendo respostas' },
        { rotulo: 'Respostas novas', valor: novas, apoio: novas ? 'ainda não lidas' : 'nada por ler', tom: novas ? 'problema' : '' },
      ], { estatico: true })
      + secao({ titulo: verArquivados ? 'Arquivados' : filtrado ? secoes.find((g) => g.id === verGrupo).nome : 'Formulários', n: mostrar.length,
        lado: segArquivo + segGrupos + (verArquivados || !L.itens.length ? '' : acao(grupos.length ? 'Editar grupos' : 'Criar grupos', { dados: { fx: 'grupos' } })),
        corpo: bandeja(lista({
        colunas: 'minmax(0,1fr) 90px 110px 340px', colunasCelular: 'minmax(0,1fr) 92px 64px',
        regua: [{ texto: 'Formulário' }, { texto: 'Acesso', celular: false }, { texto: 'Situação' }, { texto: '', fim: true }],
        ...(comGrupos && !filtrado ? { grupos: secoes.map((g) => ({ nome: g.nome, n: doGrupo(g.id).length, linhas: doGrupo(g.id).map(umaLinha) })) } : { linhas: mostrar.map(umaLinha) }),
        vazio: verArquivados ? 'Nenhum formulário arquivado.' : filtrado ? 'Nenhum formulário neste grupo. Mova pela pasta, no fim da linha.' : 'Nenhum formulário ainda. Comece por “Novo formulário”.',
      })) });
  }

  // ---------------------------------------------------------------- grupos (0047): a lista por tópico, um grupo por formulário

  // grupo que não existe mais conta como sem grupo
  const grupoDoForm = (f) => ((L?.grupos || []).some((g) => g.id === f.grupo_id) ? f.grupo_id : '');
  const gravarLista = () => gravarCopia('formularios:lista', L);
  const opcoesGrupo = (atual) => `<option value="">Sem grupo</option>${(L?.grupos || []).map((g) => `<option value="${esc(g.id)}"${g.id === atual ? ' selected' : ''}>${esc(g.nome)}</option>`).join('')}`;

  async function criarGrupo(nomeG) {
    const ordem = Math.max(0, ...(L.grupos || []).map((g) => g.ordem || 0)) + 1;
    const r = await api(v1('formularios-grupos'), { method: 'POST', body: JSON.stringify({ nome: nomeG, ordem }) });
    if (!r.registro || r.status >= 400) throw new Error(r.status === 409 ? 'Já existe um grupo com este nome.' : erroDe(r));
    L.grupos = [...(L.grupos || []), r.registro];
    gravarLista();
    return r.registro;
  }
  async function moverParaGrupo(id, grupo) {
    const f = L.itens.find((x) => x.id === id);
    if (!f || grupoDoForm(f) === grupo) return;
    const enviar = (versao) => api(v1(`formularios/${id}`), { method: 'PATCH', body: JSON.stringify({ versao, grupo_id: grupo || null }) });
    let r = await enviar(f.versao);
    if (r.status === 409 && r.registro) r = await enviar(r.registro.versao); // mudou desde a última leitura: só o grupo interessa aqui
    if (r.status !== 200) return toque(`Não foi possível mover: ${erroDe(r)}`);
    for (const xs of [L.itens, L.todos]) { const i = xs.findIndex((x) => x.id === id); if (i >= 0) xs[i] = r.registro; }
    gravarLista();
    desenharLista();
    toque(grupo ? `Movido para ${L.grupos.find((g) => g.id === grupo).nome}` : 'Agora está sem grupo');
  }
  function menuGrupo(botao, id) {
    const f = L.itens.find((x) => x.id === id);
    if (!f) return;
    const atual = grupoDoForm(f);
    const item = (g) => `<button type="button" role="menuitemradio" aria-checked="${g.id === atual}" data-grupo="${esc(g.id)}">${esc(g.nome)}</button>`;
    abrirMenu(botao, `<div class="fx-menu__grupo"><span>Mover para</span>${[...(L.grupos || []), { id: '', nome: 'Sem grupo' }].map(item).join('')}</div>
      <div class="fx-menu__grupo"><button type="button" role="menuitem" data-novo-grupo>Novo grupo…</button></div>`, (b) => (b.dataset.novoGrupo !== undefined ? gavetaNovoGrupo(id) : moverParaGrupo(id, b.dataset.grupo)));
  }
  function gavetaNovoGrupo(id) {
    const f = L.itens.find((x) => x.id === id);
    const g = gaveta.abrir({ titulo: 'Novo grupo', texto: `“${f.nome}” vai para ele.`,
      corpo: '<form class="fx-form fx-campos"><label class="fx-p__linha"><span class="fx-p__rot">Nome</span><input name="nome" required maxlength="40" placeholder="Captação"></label><p class="fx-erro" data-erro hidden></p></form>',
      acoes: acao('Cancelar', { dados: { 'fechar-gaveta': '' } }) + acao('Criar e mover', { principal: true, dados: { sim: '' } }) });
    const fm = g.querySelector('form'), bt = g.querySelector('[data-sim]');
    fm.nome.focus();
    const criar = async () => {
      const n = fm.nome.value.trim();
      if (!n) return fm.nome.focus();
      bt.disabled = true;
      try { const novo = await criarGrupo(n); gaveta.fechar(true); await moverParaGrupo(id, novo.id); }
      catch (e) { const p = g.querySelector('[data-erro]'); p.textContent = e.message; p.hidden = false; bt.disabled = false; }
    };
    bt.addEventListener('click', criar);
    fm.addEventListener('submit', (ev) => { ev.preventDefault(); criar(); });
  }

  // nome, ordem e exclusão; cada mudança grava na hora
  function gavetaGrupos() {
    const g = gaveta.abrir({ titulo: 'Grupos', texto: 'Arraste para mudar a ordem. Excluir um grupo não apaga formulários: eles ficam sem grupo.',
      corpo: '<div class="fx-campos fx-grupos"><div data-grupos></div><form class="fx-grupos__novo"><input name="nome" maxlength="40" placeholder="Novo grupo" aria-label="Novo grupo"><button type="submit" class="ui-acao">Adicionar</button></form><p class="fx-erro" data-erro role="alert" hidden></p></div>',
      acoes: acao('Pronto', { principal: true, dados: { 'fechar-gaveta': '' } }) });
    const caixa = g.querySelector('[data-grupos]'), fm = g.querySelector('form');
    const erro = (t = '') => { const p = g.querySelector('[data-erro]'); p.textContent = t; p.hidden = !t; };
    const desenhar = () => {
      caixa.innerHTML = (L.grupos || []).map((x) => {
        const n = L.itens.filter((f) => f.grupo_id === x.id).length;
        return `<div class="fx-grupos__um" data-id="${esc(x.id)}"><button type="button" class="fx-grupos__alca" draggable="true" data-alca aria-label="Mudar a ordem de ${esc(x.nome)}: setas para cima e para baixo" title="Arraste, ou use as setas do teclado">${icone('alca', 16)}</button>
          <input value="${esc(x.nome)}" maxlength="40" aria-label="Nome do grupo"><small>${n} ${n === 1 ? 'formulário' : 'formulários'}</small><button type="button" class="fx-ic" data-excluir aria-label="Excluir ${esc(x.nome)}" title="Excluir">${icone('excluir', 15)}</button></div>`;
      }).join('');
    };
    const mudou_ = () => { gravarLista(); desenharLista(); };
    const alterar = async (x, mudancas) => {
      const r = await api(v1(`formularios-grupos/${x.id}`), { method: 'PATCH', body: JSON.stringify({ versao: x.versao, ...mudancas }) });
      if (r.status !== 200) throw new Error(r.status === 409 ? (r.erro === 'conflito' ? 'Alguém mudou este grupo. Recarregue a página.' : 'Já existe um grupo com este nome.') : erroDe(r));
      Object.assign(x, r.registro);
    };
    const reordenar = async (id, para) => {
      const xs = L.grupos, de = xs.findIndex((x) => x.id === id);
      if (de < 0 || para < 0 || para >= xs.length || de === para) return;
      xs.splice(para, 0, ...xs.splice(de, 1));
      desenhar(); mudou_(); erro();
      try { for (const [i, x] of xs.entries()) if (x.ordem !== i + 1) await alterar(x, { ordem: i + 1 }); gravarLista(); } catch (e) { erro(e.message); }
    };
    const grupoDe_ = (el) => L.grupos.find((x) => x.id === el.closest('[data-id]')?.dataset.id);
    desenhar();
    (caixa.querySelector('input') && (L.grupos || []).length ? g.querySelector('[data-fechar-gaveta]') : fm.nome).focus();
    fm.addEventListener('submit', async (ev) => {
      ev.preventDefault(); erro();
      const n = fm.nome.value.trim();
      if (!n) return fm.nome.focus();
      try { await criarGrupo(n); fm.nome.value = ''; desenhar(); mudou_(); } catch (e) { erro(e.message); }
      fm.nome.focus();
    });
    caixa.addEventListener('change', async (ev) => {
      const x = grupoDe_(ev.target), n = ev.target.value.trim();
      erro();
      if (!n || n === x.nome) { ev.target.value = x.nome; return; }
      try { await alterar(x, { nome: n }); mudou_(); } catch (e) { erro(e.message); ev.target.value = x.nome; }
    });
    caixa.addEventListener('keydown', async (ev) => {
      if (ev.key === 'Enter' && ev.target.matches('input')) { ev.preventDefault(); ev.target.blur(); }
      if (ev.target.matches('[data-alca]') && ['ArrowUp', 'ArrowDown'].includes(ev.key)) {
        ev.preventDefault();
        const x = grupoDe_(ev.target);
        reordenar(x.id, L.grupos.indexOf(x) + (ev.key === 'ArrowUp' ? -1 : 1));
        caixa.querySelector(`[data-id="${x.id}"] [data-alca]`)?.focus();
      }
    });
    caixa.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-excluir]');
      if (!b) return;
      const x = grupoDe_(b), n = L.itens.filter((f) => f.grupo_id === x.id).length;
      b.disabled = true; erro();
      const r = await api(v1(`formularios-grupos/${x.id}/arquivar`), { method: 'POST', body: JSON.stringify({ versao: x.versao }) });
      if (r.status !== 200) { b.disabled = false; return erro(r.status === 409 ? 'Alguém mudou este grupo. Recarregue a página.' : erroDe(r)); }
      L.grupos = L.grupos.filter((y) => y !== x);
      for (const f of L.todos.concat(L.itens)) if (f.grupo_id === x.id) f.grupo_id = null;
      desenhar(); mudou_();
      toque(n ? `Grupo excluído: ${n === 1 ? '1 formulário ficou' : `${n} formulários ficaram`} sem grupo` : 'Grupo excluído');
    });
    let levando = null;
    caixa.addEventListener('dragstart', (ev) => {
      const a = ev.target.closest('[data-alca]');
      if (!a) return;
      levando = a.closest('[data-id]');
      ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', levando.dataset.id); ev.dataTransfer.setDragImage(levando, 10, 16);
      requestAnimationFrame(() => levando?.classList.add('is-levando'));
    });
    caixa.addEventListener('dragover', (ev) => { if (levando && ev.target.closest('[data-id]')) ev.preventDefault(); });
    caixa.addEventListener('drop', (ev) => {
      const alvo = levando && ev.target.closest('[data-id]');
      if (!alvo) return;
      ev.preventDefault();
      const id = levando.dataset.id, para = L.grupos.findIndex((x) => x.id === alvo.dataset.id);
      levando = null;
      reordenar(id, para);
    });
    caixa.addEventListener('dragend', () => { levando = null; caixa.querySelectorAll('.is-levando').forEach((x) => x.classList.remove('is-levando')); });
  }

  // duplicar: pede só o nome novo; o endereço sai do nome. Copia perguntas, textos e configurações; nasce sem publicar.
  async function gavetaDuplicar(id) {
    const r0 = await api(v1(`formularios/${id}/painel`));
    if (r0.status !== 200) return toque(`Não foi possível abrir: ${erroDe(r0)}`);
    const o = r0.formulario;
    const g = gaveta.abrir({
      titulo: 'Duplicar formulário',
      texto: `Uma cópia de “${o.nome}”, com as mesmas perguntas, textos e configurações. Nasce sem publicar.`,
      corpo: `<form class="fx-form fx-campos" data-dup>
        <label class="fx-p__linha"><span class="fx-p__rot">Nome do novo formulário</span><input name="nome" required maxlength="160" value="${esc(o.nome + ' (cópia)')}">
          ${o.acesso === 'publico' ? '<small>f.odisse.com.br/<b data-ver></b>/</small>' : ''}</label>
        <p class="fx-erro" data-erro hidden></p>
      </form>`,
      acoes: '<button type="button" class="ui-acao" data-fechar-gaveta>Cancelar</button><button type="button" class="ui-acao is-principal" data-duplicar>Duplicar</button>',
    });
    const fm = g.querySelector('form');
    const ver = () => { const v = g.querySelector('[data-ver]'); if (v) v.textContent = slugDe(fm.nome.value) || '…'; };
    fm.nome.addEventListener('input', ver);
    ver();
    fm.nome.focus();
    fm.nome.select();
    const duplicar = async () => {
      const nomeNovo = fm.nome.value.trim();
      if (!nomeNovo) return fm.nome.focus();
      const corpo = { nome: nomeNovo, slug: slugDe(nomeNovo), acesso: o.acesso, interno: o.interno ? 1 : 0, nucleo: o.nucleo || null, grupo_id: L?.grupos ? grupoDoForm(o) || null : null, fundo: o.fundo || 'claro',
        titulo: o.titulo || null, descricao: o.descricao || null, texto_final: o.texto_final || null,
        campos: JSON.parse(o.campos || '[]'), confirmar_campo: o.confirmar_campo || null,
        avisar_emails: o.avisar_emails || null, avisar_quando: o.avisar_quando || 'cada', guardar_meses: o.guardar_meses ?? null,
        registrar_incompletas: o.registrar_incompletas ? 1 : 0 };
      const r = await api(v1('formularios'), { method: 'POST', body: JSON.stringify(corpo) });
      if (r.status !== 201) { const e = g.querySelector('[data-erro]'); e.textContent = r.status === 409 ? 'Já existe um formulário com este endereço. Mude o nome.' : erroDe(r); e.hidden = false; return; }
      gaveta.fechar(true);
      toque('Formulário duplicado');
      location.hash = `#/formularios/${r.registro.id}`;
    };
    g.querySelector('[data-duplicar]').addEventListener('click', duplicar);
    fm.addEventListener('submit', (ev) => { ev.preventDefault(); duplicar(); });
  }

  function gavetaNovo() {
    const g = gaveta.abrir({
      titulo: 'Novo formulário',
      corpo: `<form class="fx-form fx-campos" data-novo>
        <label class="fx-p__linha"><span class="fx-p__rot">Nome</span><input name="nome" required maxlength="160" placeholder="Candidatura 2027"></label>
        ${L?.grupos?.length ? `<label class="fx-p__linha"><span class="fx-p__rot">Grupo</span><select name="grupo">${opcoesGrupo(verGrupo)}</select></label>` : ''}
        <label class="fx-p__linha"><span class="fx-p__rot">Acesso</span><select name="acesso">
          <option value="publico">Público: um link aberto (candidatura, contato, landing page)</option>
          <option value="cliente">Cliente: um link privado para cada pessoa (briefing, levantamento)</option>
          <option value="estudio">Estúdio: uso interno, preenchido em Documentos</option></select>
          <small>Não muda depois de criado.</small></label>
        <label class="fx-p__linha" data-endereco><span class="fx-p__rot">Endereço</span><input name="slug" maxlength="60" placeholder="candidatura">
          <small>f.odisse.com.br/<b data-ver>…</b>/</small></label>
        <p class="fx-erro" data-erro hidden></p>
      </form>`,
      acoes: '<button type="button" class="ui-acao" data-fechar-gaveta>Cancelar</button><button type="button" class="ui-acao is-principal" data-criar>Criar</button>',
    });
    const fm = g.querySelector('form');
    let mexeuSlug = false;
    const ver = () => { g.querySelector('[data-ver]').textContent = slugDe(fm.slug.value || fm.nome.value) || '…'; };
    fm.nome.addEventListener('input', () => { if (!mexeuSlug) fm.slug.value = slugDe(fm.nome.value); ver(); });
    fm.slug.addEventListener('input', () => { mexeuSlug = true; ver(); });
    fm.acesso.addEventListener('change', () => {
      g.querySelector('[data-endereco]').hidden = fm.acesso.value === 'estudio'; // não tem página: o endereço sai do nome
      g.querySelector('[data-endereco] small').innerHTML = fm.acesso.value === 'publico'
        ? 'f.odisse.com.br/<b data-ver></b>/' : 'Nome interno (o cliente recebe um link privado)<b data-ver hidden></b>'; ver(); });
    fm.nome.focus();
    const criar = async () => {
      if (!fm.nome.value.trim()) return fm.nome.focus();
      const estudio = fm.acesso.value === 'estudio';
      const corpo = { nome: fm.nome.value.trim(), acesso: estudio ? 'cliente' : fm.acesso.value, interno: estudio ? 1 : 0, slug: slugDe(fm.slug.value || fm.nome.value), grupo_id: fm.grupo?.value || null,
        campos: estudio ? [{ id: 'data', tipo: 'data', rotulo: 'Data', obrig: true }] : [{ id: 'nome', tipo: 'texto', rotulo: 'Nome completo', obrig: true }, { id: 'email', tipo: 'email', rotulo: 'E-mail', obrig: true }] };
      const r = await api(v1('formularios'), { method: 'POST', body: JSON.stringify(corpo) });
      if (r.status !== 201) { const e = g.querySelector('[data-erro]'); e.textContent = erroDe(r); e.hidden = false; return; }
      gaveta.fechar(true);
      location.hash = `#/formularios/${r.registro.id}`;
    };
    g.querySelector('[data-criar]').addEventListener('click', criar);
    fm.addEventListener('submit', (ev) => { ev.preventDefault(); criar(); });
  }

  // ================================================================ formulário

  // cópia local (memoria.js): a lista e o formulário aparecem na hora com a última leitura; a nova chega por baixo
  async function lerFormulario(id) {
    const r = await api(v1(`formularios/${id}/painel`));
    if (r.status !== 200) throw new Error(erroDe(r));
    gravarCopia(`formularios:${id}`, r);
    aplicarPainel(r);
  }
  function aplicarPainel(r) {
    F = r;
    if (!sujo) {
      campos = JSON.parse(F.formulario.campos || '[]').map((c) => ({ ...c, _k: chave() }));
      textos = { titulo: F.formulario.titulo || '', descricao: F.formulario.descricao || '', texto_final: F.formulario.texto_final || '',
        confirmar_campo: F.formulario.confirmar_campo || '', fundo: F.formulario.fundo || 'claro' };
    }
  }
  const form = () => F.formulario;
  function trocarFormulario(registro, extra = {}) { F = { ...F, formulario: registro, ...extra }; }

  // ---------------------------------------------------------------- topo da página do formulário

  function estadoGravacao() {
    if (gravando) return 'Salvando…';
    if (erroGravacao) return erroGravacao;
    if (sujo) return 'Alterações por salvar';
    return F.formulario.atualizado_em ? `Salvo às ${new Date(F.formulario.atualizado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '';
  }

  function topoForm() {
    const f = form();
    const [sit, tom] = situacaoDe(f);
    const pendente = (F.pendente || sujo) && !!F.publicacao;
    const publicavel = !F.publicacao || F.pendente || sujo;
    return `<div class="fx-topo">
      <a class="fx-volta" href="#/formularios">${icone('anterior', 12, 2.2)}Formulários</a>
      <div class="fx-topo__linha">
        <div class="fx-topo__nome">
          <h1 class="ui-titulo">${esc(f.nome)}</h1>
          <p class="fx-topo__estado">
            <span class="fx-pilula${tom ? ' is-' + tom : ''}">${esc(sit)}</span>
            ${f.acesso === 'publico'
              ? (f.publicado_numero ? `<a href="${esc(urlForm(f))}" target="_blank" rel="noopener">${esc(urlForm(f).replace('https://', ''))}</a>` : `<span>f.odisse.com.br/${esc(f.slug)}/</span>`)
              : f.interno ? '<span>Preenchido em <a href="#/documentos">Documentos</a></span>' : '<span>Cada cliente recebe um link privado</span>'}
            ${pendente ? '<span class="fx-pendente">Há alterações por publicar</span>' : ''}
          </p>
        </div>
        <div class="fx-topo__acoes">
          <span class="fx-gravacao${erroGravacao ? ' is-erro' : ''}" data-gravacao aria-live="polite">${esc(estadoGravacao())}</span>
          ${f.acesso === 'publico' && f.publicado_numero ? acao('Ver página', { href: urlForm(f), novaAba: true }) : ''}
          ${f.interno && f.publicado_numero && !f.arquivado_em ? acao('Preencher', { href: urlPreencher(f) }) : ''}
          ${f.arquivado_em ? '' : acao('Ver prévia', { dados: { fx: 'previa' }, titulo: 'Abre o rascunho como a pessoa vai ver, mesmo fechado ou sem publicar. Nada é gravado.' })}
          ${f.arquivado_em ? acao('Restaurar', { principal: true, dados: { fx: 'restaurar' } })
            : acao(F.publicacao ? 'Publicar alterações' : 'Publicar', { principal: true, dados: { fx: 'publicar' }, desligada: !publicavel })}
        </div>
      </div>
    </div>`;
  }

  function desenharForm(erro) {
    if (!F) { pagina.innerHTML = `<div class="fx-topo"><a class="fx-volta" href="#/formularios">${icone('anterior', 12, 2.2)}Formulários</a></div><p class="u-apoio ui-carregando">${erro ? 'Não foi possível carregar: ' + esc(erro) : 'Carregando…'}</p>`; return; }
    const f = form();
    const c = F.contagem || {};
    const nResp = (c.enviada?.total || 0) + (c.reaberta?.total || 0) + (c.concluida?.total || 0);
    const novas = c.enviada?.nao_lidas || 0;
    const opcoes = [
      { id: 'perguntas', rotulo: 'Perguntas', n: campos.filter((x) => !SO_EXIBICAO.includes(x.tipo)).length },
      { id: 'respostas', rotulo: 'Respostas', n: novas ? `${novas} novas` : nResp },
      ...(acessoDe(f) === 'cliente' ? [{ id: 'links', rotulo: 'Links', n: (F.links || []).filter((l) => !l.arquivado_em).length }] : []),
      { id: 'config', rotulo: 'Configurações' },
    ];
    pagina.innerHTML = topoForm() + `<div class="fx-abas">${segmentado(opcoes, aba, 'aba', 'Partes do formulário')}</div><div data-corpo></div>`;
    const corpo = pagina.querySelector('[data-corpo]');
    if (aba === 'perguntas') desenharPerguntas(corpo);
    if (aba === 'respostas') desenharRespostas(corpo);
    if (aba === 'links') desenharLinks(corpo);
    if (aba === 'config') desenharConfig(corpo);
  }

  function atualizarTopo() {
    const t = pagina?.querySelector('.fx-topo');
    if (t && F) t.outerHTML = topoForm();
  }

  // ---------------------------------------------------------------- perguntas: a folha e o painel ao lado
  // A folha é o formulário como a pessoa vai ver (papel, a mesma ordem e os mesmos textos). Escreve-se direto
  // nela: pergunta, explicação, título e abertura. O que não aparece na folha (tipo, obrigatória, opções, limites,
  // condição) fica no painel da direita, para a pergunta selecionada. Tudo grava sozinho.

  const PREVIA = {
    texto: 'Resposta curta', email: 'nome@exemplo.com', telefone: '(83) 99999-0000', data: 'dd/mm/aaaa', link: 'https://',
    cpf: '000.000.000-00', cnpj: '00.000.000/0000-00', cep: '00000-000',
  };
  const COLUNAS_PESSOAS = [{ id: 'nome', rotulo: 'Nome', tipo: 'nome', obrig: true }, { id: 'relacao', rotulo: 'Relação', tipo: 'texto' }, { id: 'telefone', rotulo: 'Telefone', tipo: 'telefone' }];

  function previa(c) {
    const t = c.tipo;
    if (ePercepcao(t)) return PE.previa(c);
    if (t === 'texto' && c.formato && c.formato !== 'livre') return `<div class="fx-falso">${esc({ nome: 'Maria da Silva', frase: 'Primeira letra maiúscula', maiusculas: 'TUDO MAIÚSCULO', minusculas: 'tudo minúsculo' }[c.formato] || 'Resposta curta')}</div>`;
    if (PREVIA[t] !== undefined) return `<div class="fx-falso">${esc(PREVIA[t])}</div>`;
    if (t === 'numero') return `<div class="fx-falso is-unidade"><span>${esc(c.casas ? '0,' + '0'.repeat(c.casas) : '0')}</span>${c.unidade ? `<span>${esc(c.unidade)}</span>` : ''}</div>`;
    if (t === 'moeda') return '<div class="fx-falso is-unidade"><span>R$ 0,00</span></div>';
    if (t === 'automatico') return `<div class="fx-falso is-auto">${esc({ projeto: 'Casa Exemplo', cliente: 'Nome do cliente', data: new Date().toLocaleDateString('pt-BR') }[c.fonte] || 'Escolha de onde vem o dado')}</div>`;
    if (t === 'assinatura') return '<div class="fx-falso is-assinatura"><span></span></div><div class="fx-falso">Nome completo de quem assina</div>';
    if (t === 'tabela' || t === 'pessoas') {
      // as colunas se escrevem na própria folha; o tipo de cada uma fica no painel
      // linhas prontas (só tabela): o nome de cada linha se escreve na primeira coluna; o resto quem responde preenche
      const cols = c.colunas || [];
      const prontas = t === 'tabela' ? (c.linhas || []) : [];
      const podeMais = !prontas.length || c.acrescentar;
      const vazias = (n) => Array.from({ length: n }, () => '<span></span>').join('');
      return `<div class="fx-tab${prontas.length ? ' fx-tab--prontas' : ''}" style="--colunas:${Math.max(cols.length, 1)}">
        <div class="fx-tab__cab">${cols.map((k, j) => `<input data-estilo="apoio" data-col="${j}" value="${esc(k.rotulo || '')}" placeholder="Coluna ${j + 1}" aria-label="Nome da coluna ${j + 1}">`).join('')}${prontas.length ? '<span></span>' : ''}</div>
        ${prontas.length ? prontas.map((p, i) => `<div class="fx-tab__linha is-pronta"><input data-lin="${i}" value="${esc(p)}" placeholder="Linha ${i + 1}" aria-label="Nome da linha ${i + 1}">${vazias(Math.max(cols.length - 1, 0))}
          <button type="button" class="fx-op__tirar" data-q="lin-tirar" data-lin-i="${i}" aria-label="Tirar a linha ${i + 1}">${icone('fechar', 12, 2.2)}</button></div>`).join('')
          : `<div class="fx-tab__linha">${vazias(cols.length)}</div>`}
        <div class="fx-tab__pe">${podeMais ? `<span class="fx-bt" data-estilo="botao">${t === 'pessoas' ? 'Adicionar pessoa' : 'Adicionar linha'}</span>` : '<span class="fx-tab__aviso" data-estilo="apoio">Só estas linhas</span>'}
          <span class="fx-tab__acoes">${t === 'tabela' && prontas.length < 50 ? `<button type="button" data-estilo="apoio" data-q="lin-mais">${icone('mais', 12, 2.2)}Linha</button>` : ''}
          ${cols.length < 8 ? `<button type="button" data-estilo="apoio" data-q="col-mais">${icone('mais', 12, 2.2)}Coluna</button>` : ''}</span></div></div>`;
    }
    if (t === 'texto_longo') return '<div class="fx-falso is-alto">Resposta longa</div>';
    if (t === 'tabela' || t === 'pessoas') return `<div class="fx-falso is-alto">${t === 'pessoas' ? 'Uma pessoa por linha' : 'Um item por linha'}</div>`;
    if (t === 'arquivo') {
      const det = [c.tipos_arquivo?.length ? c.tipos_arquivo.map((x) => x.toUpperCase()).join(', ') : 'qualquer formato', `até ${c.max_mb || 20} MB`, (c.max || 1) > 1 ? `até ${c.max} arquivos` : null].filter(Boolean).join(', ');
      return `<div class="fx-falso is-arquivo"><span class="fx-bt" data-estilo="botao">Escolher arquivo</span><small data-estilo="apoio">${esc(det)}</small></div>`;
    }
    if (t === 'escolha' || t === 'marcar') {
      // as opções se escrevem na própria folha: Enter cria a próxima, Backspace na vazia apaga, colar uma lista cria várias
      const ops = c.opcoes || [];
      if (t === 'marcar' && !ops.length) {
        return `<ul class="fx-ops is-edicao"><li><i></i><span class="fx-op__sim">Sim</span></li>
          <li class="fx-op__mais"><button type="button" data-estilo="apoio" data-q="op-mais">${icone('mais', 12, 2.2)}Transformar em lista de opções</button></li></ul>`;
      }
      return `<ul class="fx-ops is-edicao">${ops.map((o, i) => `<li><i></i>
          <input data-op="${i}" value="${esc(o)}" placeholder="Opção ${i + 1}" aria-label="Opção ${i + 1}">
          <button type="button" class="fx-op__tirar" data-q="op-tirar" data-op-i="${i}" aria-label="Tirar a opção ${i + 1}">${icone('fechar', 12, 2.2)}</button></li>`).join('')}
        <li class="fx-op__mais"><button type="button" data-estilo="apoio" data-q="op-mais">${icone('mais', 12, 2.2)}Adicionar opção</button></li></ul>`;
    }
    return '';
  }

  const valoresDe = (se) => (typeof se.valor === 'boolean' ? [] : Array.isArray(se.valor) ? se.valor : [se.valor]).map(String);
  function textoLogica(c) {
    if (!c.se) return '';
    if (Array.isArray(c.se.valor) && !c.se.valor.length) return '<p class="fx-q__logica" data-estilo="apoio">Marque no painel quais respostas mostram esta pergunta. Até lá, aparece sempre.</p>';
    const alvo = campos.find((x) => x.id === c.se.campo);
    const ops = (alvo?.opcoes || []).map((o) => o.trim()).filter(Boolean);
    const sumiram = valoresDe(c.se).filter((v) => ops.length && !ops.includes(v));
    const quebrada = !alvo || sumiram.length;
    if (quebrada) return `<p class="fx-q__logica is-quebrada" data-estilo="apoio">${esc(alvo ? `Esta pergunta depende de “${sumiram.join('” e “')}”, que não existe mais em “${alvo.rotulo || alvo.id}”. Ajuste no painel.` : 'Esta pergunta depende de uma pergunta que foi excluída. Ajuste no painel.')}</p>`;
    const v = typeof c.se.valor === 'boolean' ? 'marcada' : `“${Array.isArray(c.se.valor) ? c.se.valor.join(c.se.todas ? '” e “' : '” ou “') : c.se.valor}”`;
    return `<p class="fx-q__logica" data-estilo="apoio">Aparece quando ${esc(`“${alvo.rotulo || alvo.id}”`)} ${c.se.todas ? 'tiver marcadas' : 'for'} ${esc(v)}</p>`;
  }

  // uma seção e tudo o que vem depois dela, até a próxima; para as outras, só a própria pergunta
  function grupoDe(c) {
    if (c.tipo !== 'secao') return [c];
    const i = campos.indexOf(c);
    const fim = campos.findIndex((x, j) => j > i && x.tipo === 'secao');
    return campos.slice(i, fim < 0 ? undefined : fim);
  }

  function bloco(c, i) {
    const t = c.tipo;
    const sel = c._k === selecionado;
    const ferr = `<div class="fx-q__ferr">
      <button type="button" class="fx-ic" data-q="subir" aria-label="${t === 'secao' ? 'Subir a seção' : 'Subir'}"${i === 0 ? ' disabled' : ''}>${icone('acima', 15)}</button>
      <button type="button" class="fx-ic" data-q="descer" aria-label="${t === 'secao' ? 'Descer a seção' : 'Descer'}"${i + grupoDe(c).length === campos.length ? ' disabled' : ''}>${icone('baixo', 15)}</button>
      <button type="button" class="fx-ic" data-q="duplicar" aria-label="Duplicar">${icone('duplicar', 15)}</button>
      <button type="button" class="fx-ic" data-q="excluir" aria-label="Excluir">${icone('excluir', 15)}</button></div>`;
    let miolo;
    if (t === 'secao') {
      miolo = `<textarea class="fx-q__secao fx-linha" data-estilo="titulo-secao" data-campo="rotulo" rows="1" placeholder="Título da seção" aria-label="Título da seção">${esc(c.rotulo || '')}</textarea>
        <textarea class="fx-q__ajuda fx-linha" data-estilo="apoio" data-campo="ajuda" rows="1" placeholder="Texto de apoio (opcional)" aria-label="Texto de apoio">${esc(c.ajuda || '')}</textarea>`;
    } else if (t === 'paragrafo') {
      miolo = `<textarea class="fx-q__para" data-campo="texto" rows="2" placeholder="Escreva o texto que aparece aqui" aria-label="Texto">${esc(c.texto || '')}</textarea>`;
    } else if (t === 'consentimento') {
      miolo = `<textarea class="fx-q__termo" data-estilo="apoio" data-campo="texto" rows="2" placeholder="O termo: para que os dados servem e por quanto tempo ficam guardados" aria-label="Termo">${esc(c.texto || '')}</textarea>
        <div class="fx-q__aceite"><i></i><textarea class="fx-linha" data-campo="rotulo" rows="1" placeholder="Li e aceito a política de privacidade" aria-label="Texto do aceite">${esc(c.rotulo || '')}</textarea>${c.obrig ? '<span class="fx-q__obrig" title="Obrigatória">*</span>' : ''}</div>`;
    } else {
      miolo = `<div class="fx-q__rot"><textarea class="fx-linha" data-campo="rotulo" rows="1" placeholder="Escreva a pergunta" aria-label="Pergunta">${esc(c.rotulo || '')}</textarea>${c.obrig ? '<span class="fx-q__obrig" title="Obrigatória">*</span>' : ''}</div>
        <textarea class="fx-q__ajuda fx-linha" data-estilo="apoio" data-campo="ajuda" rows="1" placeholder="Explicação (opcional)" aria-label="Explicação">${esc(c.ajuda || '')}</textarea>
        ${previa(c)}`;
    }
    return `<div class="fx-q is-${t}${sel ? ' is-sel' : ''}" data-k="${c._k}" tabindex="-1">
      <span class="fx-q__alca" draggable="true" title="Arraste para mudar a ordem" aria-hidden="true">${icone('alca', 16)}</span>
      <div class="fx-q__miolo">${miolo}${textoLogica(c)}</div>
      ${ferr}
    </div>`;
  }

  const inserir = (i) => `<div class="fx-ins" data-ins="${i}"><button type="button" data-q="inserir" data-pos="${i}" aria-label="Inserir pergunta aqui">${icone('mais', 13, 2.2)}</button></div>`;

  // o fundo guardado no formulário ('claro' ou 'azul') → o esquema da marca
  const esquemaDe = (fundo) => (fundo === 'azul' ? 'azul' : 'branco');
  function folha() {
    const f = form();
    return `<div class="fx-folha" data-folha data-estilo="corpo" data-esquema="${esquemaDe(textos.fundo)}">
      <textarea class="fx-folha__titulo fx-linha" data-estilo="titulo-pagina" data-texto="titulo" rows="1" placeholder="${esc(f.nome)}" aria-label="Título na página">${esc(textos.titulo)}</textarea>
      <textarea class="fx-folha__abertura" data-estilo="introducao" data-texto="descricao" rows="2" placeholder="Abertura: o que é, para quem, até quando" aria-label="Abertura">${esc(textos.descricao)}</textarea>
      <div class="fx-folha__perguntas" data-lista>
        ${campos.length ? inserir(0) + campos.map((c, i) => bloco(c, i) + inserir(i + 1)).join('') : '<p class="fx-vazio">Nenhuma pergunta ainda.</p>'}
      </div>
      <div class="fx-folha__mais"><button type="button" class="fx-bt fx-adicionar" data-estilo="botao" data-q="inserir" data-pos="${campos.length}">${icone('mais', 14, 2)}Adicionar pergunta</button></div>
      <div class="fx-folha__enviar"><span class="fx-bt is-forte" data-estilo="botao">${f.interno ? 'Finalizar' : 'Enviar'}</span></div>
      ${f.interno ? '' : `<div class="fx-folha__final">
        <span class="fx-folha__nota" data-estilo="apoio">Depois de enviar</span>
        <textarea data-texto="texto_final" rows="2" placeholder="Recebemos sua resposta. Obrigado." aria-label="Depois de enviar">${esc(textos.texto_final)}</textarea>
      </div>`}
    </div>`;
  }

  function linha(rotulo, controle, ajuda = '') {
    return `<label class="fx-p__linha"><span class="fx-p__rot">${esc(rotulo)}</span>${controle}${ajuda ? `<small>${esc(ajuda)}</small>` : ''}</label>`;
  }
  const chaveLiga = (nomeAttr, ligado, rotulo) => `<label class="fx-chave"><input type="checkbox" ${nomeAttr}${ligado ? ' checked' : ''}><span class="fx-chave__trilho" aria-hidden="true"></span>${esc(rotulo)}</label>`;

  function painel() {
    const c = campos.find((x) => x._k === selecionado);
    if (!c) {
      const emails = campos.filter((x) => x.tipo === 'email');
      return `<aside class="fx-p" data-painel>
        <h2 class="fx-p__tit">Página</h2>
        <div class="fx-p__linha"><span class="fx-p__rot">Fundo</span>
          <div class="fx-fundos" role="radiogroup" aria-label="Fundo da página">
            ${[['claro', 'Branco'], ['azul', 'Azul']].map(([v, r]) => `<button type="button" role="radio" class="fx-fundo" data-esquema="${esquemaDe(v)}" data-fundo-op="${v}" aria-checked="${textos.fundo === v}">${r}</button>`).join('')}
          </div></div>
        <p class="fx-p__apoio">Escreva direto na folha: título, abertura${form().interno ? ' e perguntas' : ', perguntas e o texto depois do envio'}. Clique numa pergunta para ver o tipo, as opções e quando ela aparece.</p>
        ${form().interno ? '' : linha('Confirmação por e-mail', `<select data-pg="confirmar_campo"><option value="">Não enviar</option>${emails.map((e) => `<option value="${esc(e.id)}"${textos.confirmar_campo === e.id ? ' selected' : ''}>Para o e-mail em “${esc(e.rotulo || e.id)}”</option>`).join('')}</select>`,
          emails.length ? 'Leva o texto de depois do envio.' : 'Precisa de uma pergunta do tipo E-mail.')}
        <p class="fx-p__apoio">Tudo o que você muda é salvo sozinho como rascunho. ${form().interno ? 'Em Documentos, só muda' : 'A página pública só muda'} quando você publica.</p>
      </aside>`;
    }
    const i = campos.indexOf(c);
    const t = c.tipo;
    const resposta = !SO_EXIBICAO.includes(t);
    const cond = campos.slice(0, i).filter((x) => (x.tipo === 'escolha' && x.opcoes?.length) || x.tipo === 'marcar' || x.tipo === 'consentimento');
    const alvo = c.se ? campos.find((x) => x.id === c.se.campo) : null;
    const opsAlvo = (alvo?.opcoes || []).map((o) => o.trim()).filter(Boolean);
    const n = campos.slice(0, i + 1).filter((x) => !SO_EXIBICAO.includes(x.tipo)).length;
    const grupos = TIPOS_GRUPOS.map(([g, ts]) => `<optgroup label="${esc(g)}">${ts.map((x) => `<option value="${x}"${x === t ? ' selected' : ''}>${esc(NOME_TIPO[x])}</option>`).join('')}</optgroup>`).join('');
    return `<aside class="fx-p" data-painel>
      <div class="fx-p__cab"><h2 class="fx-p__tit">${resposta ? `Pergunta ${n}` : NOME_TIPO[t]}</h2>
        <button type="button" class="fx-ic" data-q="fechar-painel" aria-label="Fechar">${icone('fechar', 14, 2)}</button></div>
      ${linha('Tipo', `<select data-p="tipo">${grupos}</select>`)}
      ${t === 'secao' ? `<p class="fx-p__apoio">Agrupa o que vem depois dela, até a próxima seção${grupoDe(c).length > 1 ? ` (${grupoDe(c).length - 1} ${grupoDe(c).length === 2 ? 'item' : 'itens'})` : ''}. Mover ou duplicar a seção leva junto o que está nela.</p>` : ''}
      ${resposta ? chaveLiga('data-p="obrig"', c.obrig, 'Obrigatória') : ''}
      ${t === 'escolha' || t === 'marcar' ? '<p class="fx-p__apoio">As opções se escrevem na folha. Enter cria a próxima; colar uma lista cria uma opção por linha.</p>' : ''}
      ${t === 'escolha' ? chaveLiga('data-p="multipla"', c.multipla, 'Aceita mais de uma') : ''}
      ${t === 'arquivo' ? `${linha('Formatos', `<input data-p="tipos_arquivo" value="${esc((c.tipos_arquivo || []).join(', '))}" placeholder="pdf, jpg, png">`, 'Vazio aceita qualquer formato.')}
        <div class="fx-p__duas">${linha('Até (MB)', `<input type="number" data-p="max_mb" min="1" max="50" value="${esc(c.max_mb ?? 20)}">`)}${linha('Arquivos', `<input type="number" data-p="max" min="1" max="10" value="${esc(c.max ?? 1)}">`)}</div>` : ''}
      ${t === 'texto' || t === 'texto_longo' ? linha('Limite de caracteres', `<input type="number" data-p="max" min="1" value="${esc(c.max ?? '')}" placeholder="${t === 'texto' ? 300 : 6000}">`) : ''}
      ${t === 'texto' ? linha('Como guardar', `<select data-p="formato">${FORMATOS_TEXTO.map(([v, r]) => `<option value="${v}"${(c.formato || 'livre') === v ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select>`,
        'Corrige espaços sobrando e, se escolhido, maiúsculas e minúsculas.') : ''}
      ${t === 'numero' ? `<div class="fx-p__duas">${linha('Casas decimais', `<select data-p="casas">${['', 0, 1, 2, 3, 4].map((v) => `<option value="${v}"${String(c.casas ?? '') === String(v) ? ' selected' : ''}>${v === '' ? 'livre' : v}</option>`).join('')}</select>`)}
        ${linha('Unidade', `<input data-p="unidade" value="${esc(c.unidade || '')}" placeholder="m², pessoas" maxlength="20">`)}</div>` : ''}
      ${t === 'numero' || t === 'moeda' ? `<div class="fx-p__duas">${linha(t === 'moeda' ? 'Mínimo (R$)' : 'Mínimo', `<input type="number" data-p="min" value="${esc(c.min ?? '')}">`)}${linha(t === 'moeda' ? 'Máximo (R$)' : 'Máximo', `<input type="number" data-p="max_valor" value="${esc(c.max_valor ?? '')}">`)}</div>` : ''}
      ${['cpf', 'cnpj', 'cep', 'telefone', 'email'].includes(t) ? `<p class="fx-p__apoio">${esc({
        cpf: 'Confere os dígitos e guarda como 000.000.000-00.', cnpj: 'Aceita o CNPJ numérico e o novo alfanumérico; confere os dígitos.',
        cep: 'Guarda como 00000-000.', telefone: 'Pede o DDD, confere celular e fixo e guarda no formato internacional; aceita número de fora com +.',
        email: 'Guarda em minúsculas e confere o formato.' }[t])}</p>` : ''}
      ${t === 'tabela' || t === 'pessoas' ? `<div class="fx-p__bloco"><h3 class="fx-p__sub">Colunas</h3>
        ${(c.colunas || []).map((k, j) => `<div class="fx-col">
          <span class="fx-col__nome">${esc(k.rotulo || `Coluna ${j + 1}`)}</span>
          <select data-colt="${j}" aria-label="Tipo da coluna ${esc(k.rotulo || j + 1)}">${TIPOS_COLUNA.map(([v, r]) => `<option value="${v}"${k.tipo === v ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select>
          <label class="fx-col__obrig" title="Obrigatória em cada linha"><input type="checkbox" data-colo="${j}"${k.obrig ? ' checked' : ''}>obrig.</label>
          <button type="button" class="fx-ic" data-q="col-tirar" data-col-i="${j}" aria-label="Tirar a coluna"${(c.colunas || []).length < 2 ? ' disabled' : ''}>${icone('fechar', 12, 2.2)}</button>
        </div>`).join('')}
        <p class="fx-p__apoio">O nome das colunas se escreve na folha.</p></div>
        <div class="fx-p__bloco"><h3 class="fx-p__sub">Linhas</h3>
          ${t === 'tabela' && c.linhas?.length ? `<p class="fx-p__apoio">${c.linhas.length === 1 ? 'A linha da folha já vem' : `As ${c.linhas.length} linhas da folha já vêm`} com o nome na primeira coluna; quem responde preenche o resto.</p>
            ${chaveLiga('data-p="acrescentar"', c.acrescentar, 'Quem responde pode adicionar linhas')}`
            : `<p class="fx-p__apoio">Quem responde adiciona ${t === 'pessoas' ? 'as pessoas' : 'as linhas'}.${t === 'tabela' ? ' Para dar linhas prontas (ex.: os ambientes), use + Linha na folha.' : ''}</p>`}
          ${!(t === 'tabela' && c.linhas?.length && !c.acrescentar) ? linha('Até quantas linhas', `<input type="number" data-p="max" min="1" max="50" value="${esc(c.max ?? 20)}">`) : ''}</div>` : ''}
      ${t === 'automatico' ? `${linha('De onde vem', `<select data-p="fonte">${FONTES.filter(([v]) => !form().interno || v !== 'cliente' || c.fonte === v).map(([v, r]) => `<option value="${v}"${c.fonte === v ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select>`,
        form().interno ? 'Vem do projeto escolhido ao preencher; a data é a de quando se finaliza.' : 'Preenchido pelo estúdio: projeto e cliente vêm do link de cliente; a data é a do envio.')}` : ''}
      ${ePercepcao(t) ? PE.painel(c) : ''}
      ${t === 'assinatura' ? '<p class="fx-p__apoio">A pessoa assina com o dedo ou o mouse e escreve o nome. O desenho fica guardado com a resposta.</p>' : ''}
      ${`<div class="fx-p__bloco"><h3 class="fx-p__sub">Quando aparece</h3>${t === 'secao' ? '<p class="fx-p__apoio">Vale para a seção inteira: o título e as perguntas dela.</p>' : ''}
        ${cond.length ? `${linha('', `<select data-se="campo"><option value="">Sempre</option>${cond.map((x) => `<option value="${esc(x.id)}"${c.se?.campo === x.id ? ' selected' : ''}>Quando “${esc(x.rotulo || x.id)}” for…</option>`).join('')}</select>`)}
          ${alvo && c.se && valoresDe(c.se).some((v) => !opsAlvo.includes(v)) ? `<p class="fx-p__alerta">${esc(valoresDe(c.se).filter((v) => !opsAlvo.includes(v)).map((v) => `“${v}”`).join(' e '))} não existe mais em “${esc(alvo.rotulo || alvo.id)}”. Desmarque.</p>` : ''}
          ${alvo && opsAlvo.length ? `<div class="fx-se-ops" role="group" aria-label="Opções que mostram esta pergunta">
              ${[...opsAlvo, ...valoresDe(c.se).filter((v) => !opsAlvo.includes(v))].map((v) => `<label class="fx-se-op"><input type="checkbox" data-sev="${esc(v)}"${valoresDe(c.se).includes(v) ? ' checked' : ''}><span>${esc(v)}</span></label>`).join('')}
            </div>${alvo.tipo === 'marcar' && valoresDe(c.se).length > 1
              ? `<div class="fx-se-modo" role="radiogroup" aria-label="Como as opções se combinam">
                  <label class="fx-se-op"><input type="radio" name="fx-se-modo" data-semodo="ou"${c.se.todas ? '' : ' checked'}><span>Qualquer uma (ou)</span></label>
                  <label class="fx-se-op"><input type="radio" name="fx-se-modo" data-semodo="e"${c.se.todas ? ' checked' : ''}><span>Todas (e)</span></label></div>
                <p class="fx-p__apoio">${c.se.todas ? 'A pergunta aparece só se a pessoa marcar todas as opções escolhidas.' : 'A pergunta aparece se a pessoa marcar qualquer uma delas.'}</p>`
              : `<p class="fx-p__apoio">${alvo.tipo === 'marcar' ? 'Marque mais de uma para combinar com “ou” ou “e”.' : 'Marque mais de uma para “ou”: a pergunta aparece se qualquer uma for escolhida. Escolha aceita uma resposta só, por isso aqui não há “e”.'}</p>`}`
            : alvo ? '<p class="fx-p__apoio">Aparece quando a caixa for marcada.</p>' : ''}`
          : '<p class="fx-p__apoio">Sempre. Para mostrar só depois de uma resposta, ponha antes uma pergunta de escolha.</p>'}</div>`}
      <div class="fx-p__pe">
        <button type="button" class="fx-texto" data-q="duplicar">${icone('duplicar', 14)}Duplicar</button>
        <button type="button" class="fx-texto is-perigo" data-q="excluir">${icone('excluir', 14)}Excluir</button>
      </div>
    </aside>`;
  }

  function desenharPerguntas(corpo = pagina.querySelector('[data-corpo]')) {
    if (!corpo) return;
    const rol = corpo.querySelector('[data-folha]') ? window.scrollY : null;
    corpo.innerHTML = `<div class="fx-editor"><div class="fx-mesa">${folha()}</div>${painel()}</div>`;
    corpo.querySelectorAll('textarea').forEach(ajustarAltura);
    PE.carregarImagens(corpo);
    if (rol !== null) window.scrollTo(0, rol);
  }
  function redesenharBloco(c) {
    const el = pagina.querySelector(`.fx-q[data-k="${c._k}"]`);
    if (!el) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = bloco(c, campos.indexOf(c));
    el.replaceWith(tmp.firstElementChild);
    pagina.querySelectorAll(`.fx-q[data-k="${c._k}"] textarea`).forEach(ajustarAltura);
    PE.carregarImagens(pagina.querySelector(`.fx-q[data-k="${c._k}"]`));
  }
  function redesenharPainel() {
    const p = pagina.querySelector('[data-painel]');
    if (p) { const rolP = p.scrollTop; p.outerHTML = painel(); const n = pagina.querySelector('[data-painel]'); n.scrollTop = rolP; PE.carregarImagens(n); }
  }
  // id da coluna pelo nome (só enquanto é nova); depois de gravada não muda, para não perder as respostas antigas
  function idColuna(c, rotulo, k) {
    const base = idDe(rotulo || 'coluna').slice(0, 24) || 'coluna';
    let id = base; let n = 2;
    while (c.colunas.some((x) => x !== k && x.id === id)) id = `${base}_${n++}`;
    return id;
  }
  function redesenharPainelSe(c) {
    if (c._k !== selecionado) return;
    const p = pagina.querySelector('[data-painel]');
    p?.querySelectorAll('.fx-col__nome').forEach((el, j) => { el.textContent = c.colunas[j]?.rotulo || `Coluna ${j + 1}`; });
  }
  // as perguntas que dependem desta mostram a condição atualizada (ou o aviso, se a opção sumiu)
  function redesenharDependentes(c) { for (const x of campos) if (x.se?.campo === c.id) redesenharBloco(x); }
  function focarOpcao(c, j, noFim = false) {
    const inp = pagina.querySelector(`.fx-q[data-k="${c._k}"] [data-op="${j}"]`);
    if (!inp) return;
    inp.focus();
    if (noFim) inp.setSelectionRange(inp.value.length, inp.value.length);
  }
  function ajustarAltura(ta) {
    if (getComputedStyle(ta).fieldSizing === 'content') return; // o navegador já cresce sozinho
    ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px';
  }

  function selecionar(k, { focar = false } = {}) {
    if (selecionado === k) return;
    selecionado = k;
    PE.esquecer();
    pagina.querySelectorAll('.fp-ed-foto.is-sel').forEach((el) => el.classList.remove('is-sel'));
    pagina.querySelectorAll('.fx-q.is-sel').forEach((el) => el.classList.remove('is-sel'));
    if (k) pagina.querySelector(`.fx-q[data-k="${k}"]`)?.classList.add('is-sel');
    redesenharPainel();
    if (focar) pagina.querySelector(`.fx-q[data-k="${k}"] input, .fx-q[data-k="${k}"] textarea`)?.focus();
  }

  // menu de tipos para inserir uma pergunta numa posição
  function menuTipos(botao, pos) {
    abrirMenu(botao, TIPOS_GRUPOS.map(([g, ts]) => `<div class="fx-menu__grupo"><span>${esc(g)}</span>${ts.map((x) => `<button type="button" role="menuitem" data-tipo="${x}">${esc(NOME_TIPO[x])}</button>`).join('')}</div>`).join(''),
      (b) => novaPergunta(b.dataset.tipo, pos));
  }
  // o menu que abre junto de um botão: fecha ao escolher, ao clicar fora ou com Esc; as setas andam
  function abrirMenu(botao, html, aoEscolher) {
    fecharMenu();
    const m = document.createElement('div');
    m.className = 'fx-menu';
    m.setAttribute('role', 'menu');
    m.innerHTML = html;
    document.body.append(m);
    const r = botao.getBoundingClientRect();
    const larg = m.offsetWidth;
    const alt = m.offsetHeight;
    m.style.left = Math.max(12, Math.min(r.left, innerWidth - larg - 12)) + 'px';
    m.style.top = (r.bottom + 6 + alt > innerHeight ? Math.max(12, r.top - alt - 6) : r.bottom + 6) + window.scrollY + 'px';
    (m.querySelector('[aria-checked="true"]') || m.querySelector('button')).focus();
    m.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      fecharMenu();
      aoEscolher(b);
    });
    m.addEventListener('keydown', (ev) => {
      const bs = [...m.querySelectorAll('button')];
      const i = bs.indexOf(document.activeElement);
      if (ev.key === 'Escape') { fecharMenu(); botao.focus(); }
      if (ev.key === 'ArrowDown') { ev.preventDefault(); bs[(i + 1) % bs.length].focus(); }
      if (ev.key === 'ArrowUp') { ev.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
    });
    setTimeout(() => document.addEventListener('mousedown', fecharFora), 0);
  }
  function fecharFora(ev) { if (!ev.target.closest('.fx-menu')) fecharMenu(); }
  function fecharMenu() { document.querySelector('.fx-menu')?.remove(); document.removeEventListener('mousedown', fecharFora); }

  function novaPergunta(tipo, pos) {
    const c = { id: `novo_${Date.now()}`, _novo: true, _k: chave(), tipo, ...PADRAO[tipo]?.() };
    if (tipo === 'escolha' || tipo === 'marcar') c.opcoes = [''];
    if (tipo === 'consentimento') { c.rotulo = 'Li e aceito a política de privacidade'; c.obrig = true; }
    if (tipo === 'arquivo') { c.max_mb = 20; c.max = 1; }
    if (tipo === 'pessoas') c.colunas = COLUNAS_PESSOAS.map((k) => ({ ...k }));
    if (tipo === 'tabela') c.colunas = [{ id: 'item', rotulo: 'Item', tipo: 'texto' }, { id: 'quantidade', rotulo: 'Quantidade', tipo: 'numero' }];
    if (tipo === 'automatico') { c.fonte = 'projeto'; c.rotulo = 'Projeto'; }
    campos.splice(pos, 0, c);
    selecionado = c._k;
    mudou();
    desenharForm();
    const el = pagina.querySelector(`.fx-q[data-k="${c._k}"]`);
    el?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    el?.querySelector('input, textarea')?.focus({ preventScroll: true });
  }

  // `antesDe`: a pergunta (ou seção) que fica logo depois; null = vai para o fim. A seção leva as perguntas dela.
  function mover(c, antesDe) {
    const g = grupoDe(c);
    if (antesDe && g.includes(antesDe)) return;
    if ((campos[campos.indexOf(c) + g.length] || null) === antesDe) return;
    campos = campos.filter((x) => !g.includes(x));
    campos.splice(antesDe ? campos.indexOf(antesDe) : campos.length, 0, ...g);
    // uma condição só pode olhar para uma pergunta anterior
    for (const [k, x] of campos.entries()) if (x.se && !campos.slice(0, k).some((y) => y.id === x.se.campo)) delete x.se;
    mudou();
    desenharPerguntas();
  }

  function trocarTipo(c, tipo) {
    const fica = ['id', '_novo', '_k', 'tipo', 'rotulo', 'ajuda', 'obrig', 'se', 'texto'];
    for (const k of Object.keys(c)) if (!fica.includes(k)) delete c[k];
    c.tipo = tipo;
    Object.assign(c, PADRAO[tipo]?.());
    if (SO_EXIBICAO.includes(tipo)) delete c.obrig;
    if (tipo === 'escolha' || tipo === 'marcar') c.opcoes = [''];
    if (tipo === 'arquivo') { c.max_mb = 20; c.max = 1; }
    if (tipo === 'pessoas') c.colunas = COLUNAS_PESSOAS.map((k) => ({ ...k }));
    if (tipo === 'tabela') c.colunas = [{ id: 'item', rotulo: 'Item', tipo: 'texto' }, { id: 'quantidade', rotulo: 'Quantidade', tipo: 'numero' }];
    if (tipo === 'automatico') { c.fonte = 'projeto'; c.rotulo ||= 'Projeto'; }
    // quem dependia desta pergunta perde a condição se ela deixou de ser uma escolha
    if (!['escolha', 'marcar', 'consentimento'].includes(tipo)) for (const x of campos) if (x.se?.campo === c.id) delete x.se;
  }

  // ---------------------------------------------------------------- gravação automática

  function garantirIds() {
    const usados = new Set(campos.filter((c) => c.id && !c._novo).map((c) => c.id));
    for (const c of campos) {
      if (c.id && !c._novo) continue;
      if (!c.rotulo && !c.texto && c.tipo !== 'secao') continue; // espera ter rótulo para ganhar um id bom
      const base = idDe(c.rotulo || c.tipo);
      let id = base; let n = 2;
      while (usados.has(id)) id = `${base}_${n++}`;
      usados.add(id);
      for (const d of campos) if (d.se?.campo === c.id) d.se.campo = id;
      if (textos.confirmar_campo === c.id) textos.confirmar_campo = id;
      c.id = id;
      delete c._novo;
    }
  }
  // perguntas novas ainda sem nada escrito não vão para o servidor (ele recusaria a pergunta sem rótulo)
  // as opções em branco ficam só na tela; escolha sem nenhuma opção escrita espera
  const prontas = () => campos.filter((c) => !c._novo || c.rotulo || c.texto || c.tipo === 'secao')
    .filter((c) => c.tipo === 'paragrafo' ? (c.texto || '').trim() : (c.rotulo || '').trim())
    .map(({ _novo, _k, ...c }) => (c.opcoes ? { ...c, opcoes: [...new Set(c.opcoes.map((o) => o.trim()).filter(Boolean))] } : c))
    .map((c) => (c.colunas ? { ...c, colunas: c.colunas.filter((k) => k.id && (k.rotulo || '').trim()).map(({ _nova, ...k }) => ({ ...k, rotulo: k.rotulo.trim() })) } : c))
    .filter((c) => !c.colunas || c.colunas.length)
    .map((c) => (c.se && Array.isArray(c.se.valor) && !c.se.valor.length ? (({ se, ...x }) => x)(c) : c))
    .filter((c) => c.tipo !== 'escolha' || c.opcoes.length);

  function mudou() {
    sujo = true;
    erroGravacao = '';
    clearTimeout(salvarDepois);
    salvarDepois = setTimeout(salvar, 900);
    const g = pagina?.querySelector('[data-gravacao]');
    if (g) { g.textContent = 'Alterações por salvar'; g.classList.remove('is-erro'); }
    const p = pagina?.querySelector('[data-fx="publicar"]');
    if (p) p.disabled = false;
  }

  async function salvar() {
    clearTimeout(salvarDepois);
    if (!F || !sujo) return true;
    if (gravando) { deNovo = true; return gravando; }
    gravando = (async () => {
      atualizarGravacao();
      garantirIds();
      const f = form();
      const corpo = { versao: f.versao, campos: prontas(), ...textos, confirmar_campo: textos.confirmar_campo || null };
      sujo = false;
      const r = await api(v1(`formularios/${f.id}`), { method: 'PATCH', body: JSON.stringify(corpo) }).catch((e) => ({ status: 0, erro: e.message }));
      if (r.status === 200) {
        trocarFormulario(r.registro, { pendente: true });
        for (const c of campos) for (const k of c.colunas || []) if (k.id) delete k._nova; // colunas gravadas: o id não muda mais
        return true;
      }
      sujo = true;
      erroGravacao = r.status === 409 ? 'Outra pessoa mudou este formulário. Recarregue a página.' : r.status === 422 ? `Não salvou: ${erroDe(r)}` : 'Não salvou. Confira a conexão.';
      return false;
    })();
    const ok = await gravando;
    gravando = null;
    if (deNovo) { deNovo = false; if (sujo) return salvar(); }
    atualizarGravacao();
    return ok;
  }
  function atualizarGravacao() {
    const g = pagina?.querySelector('[data-gravacao]');
    if (g) { g.textContent = estadoGravacao(); g.classList.toggle('is-erro', !!erroGravacao); }
    const pend = pagina?.querySelector('.fx-pendente');
    if (!pend && F?.publicacao && (F.pendente || sujo)) atualizarTopo();
  }

  // prévia: grava o que falta e abre o rascunho na página (link de 1 h). A aba abre já no clique, para o
  // navegador não bloquear, e recebe o endereço quando o link chega.
  async function abrirPrevia() {
    const janela = window.open('', '_blank');
    if (janela) janela.document.title = 'Prévia…';
    if (!(await salvar())) { janela?.close(); return toque(erroGravacao || 'Não foi possível salvar antes da prévia'); }
    return previaDe(form().id, janela);
  }
  // pela lista ou pelo editor: pede o link de 1 h e abre numa aba nova (aberta já no clique, para não ser bloqueada)
  async function previaDe(id, janela = window.open('', '_blank')) {
    if (janela && !janela.document.title) janela.document.title = 'Prévia…';
    const fechar = (msg) => { janela?.close(); toque(msg); };
    const r = await api(v1(`formularios/${id}/previa`), { method: 'POST', body: '{}' });
    if (r.status !== 200 || !r.url) return fechar(`Não foi possível abrir a prévia: ${erroDe(r)}`);
    if (janela) { janela.opener = null; janela.location.replace(r.url); } else window.open(r.url, '_blank', 'noopener');
  }

  async function publicar() {
    if (!(await salvar())) return toque(erroGravacao || 'Não foi possível salvar antes de publicar');
    const f = form();
    const r = await api(v1(`formularios/${f.id}/publicar`), { method: 'POST', body: JSON.stringify({ versao: f.versao }) });
    if (r.status === 409 && r.erro === 'sem_mudanca') { toque('Nada mudou desde a última publicação'); await lerFormulario(f.id); atualizarTopo(); return; }
    if (r.status === 422 && r.erros?.length) {
      gaveta.abrir({ titulo: 'Antes de publicar', texto: 'Ajuste o que está abaixo e publique de novo.',
        corpo: `<ul class="fx-lista-erros">${r.erros.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`, acoes: acao('Entendi', { principal: true, dados: { 'fechar-gaveta': '' } }) });
      return;
    }
    if (r.status !== 200) { toque(erroDe(r)); return; }
    await lerFormulario(f.id);
    atualizarTopo();
    if (f.acesso === 'publico' && !form().aberto) {
      gaveta.abrir({ titulo: 'Publicado', texto: 'A página está pronta, mas ainda não recebe respostas. Para abrir, ligue “Recebe respostas” em Configurações.',
        acoes: `${acao('Depois', { dados: { 'fechar-gaveta': '' } })}${acao('Ir para Configurações', { principal: true, dados: { 'fx-ir-config': '' } })}` })
        .querySelector('[data-fx-ir-config]').addEventListener('click', () => { gaveta.fechar(true); aba = 'config'; desenharForm(); });
    } else {
      toque(r.casca && r.casca.ok === false && r.casca.motivo !== 'sem_token' ? 'Publicado, mas o endereço não foi criado. Publique de novo.' : 'Publicado');
    }
  }

  // ---------------------------------------------------------------- respostas

  // as respostas vêm de 100 em 100 (o servidor devolve `proximo`); "Carregar mais" junta a página seguinte
  const POR_PAGINA = 100;
  const juntar = (antes, r) => ({ ...antes, ...r, itens: [...(antes?.itens || []), ...r.itens], campos: { ...(antes?.campos || {}), ...r.campos } });

  async function lerRespostas(mais = false) {
    const de = mais && R?.proximo ? R.proximo : 0;
    const r = await api(v1(`formularios/${form().id}/respostas?limite=${POR_PAGINA}&de=${de}`));
    if (r.status !== 200) throw new Error(erroDe(r));
    R = de ? juntar(R, r) : r;
  }

  // a planilha e a ficha aberta pelo e-mail precisam de tudo (ou de uma resposta antiga): segue lendo até acabar
  async function lerRespostasAte(achou = () => false) {
    if (!R) await lerRespostas();
    while (R.proximo && !achou()) await lerRespostas(true);
  }

  const camposDa = (resp) => R?.campos?.[resp.publicacao] || I?.campos?.[resp.publicacao] || campos;

  async function lerIncompletas(mais = false) {
    const de = mais && I?.proximo ? I.proximo : 0;
    if (de) {
      const r = await api(v1(`formularios/${form().id}/respostas?estado=incompleta&limite=${POR_PAGINA}&de=${de}`));
      if (r.status !== 200) throw new Error(erroDe(r));
      I = juntar(I, r);
      return;
    }
    const [r, a] = await Promise.all([api(v1(`formularios/${form().id}/respostas?estado=incompleta&limite=${POR_PAGINA}`)), api(v1(`formularios/${form().id}/abandono?dias=30`))]);
    if (r.status !== 200) throw new Error(erroDe(r));
    I = { ...r, abandono: a.status === 200 ? a : null };
  }

  const botaoMais = (dados, total) => dados.proximo != null
    ? `<div class="fx-mais"><button type="button" class="u-botao" data-fx="mais-respostas">Carregar mais${total > dados.itens.length ? ` (${total - dados.itens.length})` : ''}</button></div>` : '';

  // onde as pessoas param: quantas chegaram a cada pergunta; a maior perda fica marcada
  function desenharAbandono(a) {
    if (!a || !a.comecaram) return '<p class="u-apoio">Ninguém começou a responder nos últimos 30 dias.</p>';
    const ps = a.perguntas;
    let pior = -1, perda = 0;
    ps.forEach((p, i) => { const d = (i ? ps[i - 1].chegaram : a.comecaram) - p.chegaram; if (d > perda) { perda = d; pior = i; } });
    const dFim = (ps.length ? ps[ps.length - 1].chegaram : a.comecaram) - a.enviaram;
    const piorFim = dFim > perda;
    const barra = (n) => `<span class="fx-funil__barra"><i style="width:${Math.round((n / a.comecaram) * 100)}%"></i></span>`;
    const linha = (rot, n, marcar, menos) => `<span class="fx-funil__rot">${esc(rot)}</span>${barra(n)}<span class="fx-funil__n${marcar ? ' is-perda' : ''}">${n}${marcar ? ` · −${menos}` : ''}</span>`;
    return `<div class="fx-funil">
      <p class="fx-funil__cab">Onde as pessoas param · últimos 30 dias · ${a.comecaram} ${a.comecaram === 1 ? 'começou' : 'começaram'}</p>
      <div class="fx-funil__grade">
        ${ps.map((p, i) => linha(`${i + 1}. ${p.rotulo}`, p.chegaram, i === pior && !piorFim && perda > 0, perda)).join('')}
        ${linha('Enviaram', a.enviaram, piorFim && dFim > 0, dFim)}
      </div>
      <p class="fx-funil__nota">Conta quem respondeu a pergunta ou alguma depois dela. Perguntas que só aparecem por condição contam todos.</p>
    </div>`;
  }

  function desenharIncompletas(corpo, seg) {
    if (!I) {
      corpo.innerHTML = '<p class="u-apoio ui-carregando">Carregando…</p>';
      lerIncompletas().then(() => { if (aba === 'respostas' && verResp === 'incompletas') desenharRespostas(corpo); })
        .catch((e) => { corpo.innerHTML = `<p class="u-apoio">Não foi possível carregar: ${esc(e.message)}</p>`; });
      return;
    }
    const cs = (r) => camposDa(r).filter((c) => !SO_EXIBICAO.includes(c.tipo));
    const parouEm = (r) => {
      const qs = cs(r);
      let ult = -1;
      qs.forEach((c, i) => { const v = r.dados[c.id]; if (v !== undefined && v !== null && v !== '' && v !== false && !(Array.isArray(v) && !v.length)) ult = i; });
      const prox = qs[ult + 1];
      return prox ? `${ult + 2}. ${prox.rotulo || prox.id}` : 'No fim, sem enviar';
    };
    const linhas = I.itens.map((r) => ({
      abre: r.id,
      celulas: [
        { html: nome(r.titulo || 'Sem nome', { contexto: r.email || '' }) },
        { html: esc(parouEm(r)) },
        { html: esc(dataHora(r.atualizado_em)), fim: true },
      ],
    }));
    const total = Math.max(F.incompletas || 0, I.itens.length);
    corpo.innerHTML = secao({
      titulo: 'Respostas', n: total, lado: seg,
      corpo: `${bandeja(desenharAbandono(I.abandono))}${bandeja(lista({
        colunas: 'minmax(0,1fr) minmax(0,1.3fr) 130px', colunasCelular: 'minmax(0,1fr) 110px',
        regua: [{ texto: 'Quem' }, { texto: 'Parou em' }, { texto: 'Última vez', fim: true }],
        linhas, vazio: 'Nenhuma resposta incompleta.',
      }))}${botaoMais(I, total)}<p class="u-apoio fx-funil__nota">Conta como incompleta quem parou há mais de 30 minutos sem enviar. Não gera aviso por e-mail e sai em 30 dias, com o que foi digitado.</p>`,
    });
  }

  // o mesmo formato da página, dos e-mails e da planilha (worker/dados/formatos.js)
  const valorTexto = (c, v, arquivos = []) => exibir(c, v, { arquivos });

  function desenharRespostas(corpo) {
    const comIncompletas = !!form().registrar_incompletas;
    if (!comIncompletas) verResp = 'enviadas';
    const nEnv = (() => { const c = F.contagem || {}; return (c.enviada?.total || 0) + (c.reaberta?.total || 0) + (c.concluida?.total || 0); })();
    const seg = comIncompletas ? segmentado([{ id: 'enviadas', rotulo: 'Enviadas', n: nEnv }, { id: 'incompletas', rotulo: 'Incompletas', n: F.incompletas || 0 }], verResp, 'respostas', 'Quais respostas') : '';
    if (verResp === 'incompletas') return desenharIncompletas(corpo, seg);
    if (!R) {
      corpo.innerHTML = '<p class="u-apoio ui-carregando">Carregando…</p>';
      lerRespostas().then(() => { if (aba === 'respostas') desenharRespostas(corpo); if (abrirResposta) { const id = abrirResposta; abrirResposta = null; fichaResposta(id); } })
        .catch((e) => { corpo.innerHTML = `<p class="u-apoio">Não foi possível carregar: ${esc(e.message)}</p>`; });
      return;
    }
    const interno = !!form().interno; // abre em Documentos, onde se preenche
    const cliente = acessoDe(form()) === 'cliente';
    // coluna Funil (0038): a etapa da oportunidade ligada; "—" = ainda não foi
    const comFunil = !cliente && !interno && (form().funil_cria !== 'nada' || R.itens.some((r) => r.pessoa_id || r.oportunidade_id));
    const linhas = R.itens.map((r) => ({
      ...(interno ? { href: `#/documentos/${r.id}` } : { abre: r.id }),
      celulas: [
        { html: nome(r.titulo || (interno ? form().nome : 'Sem nome'), { contexto: r.email || '' }) },
        { html: interno ? quando('Finalizado', 'ok') : !r.lida_em && r.estado === 'enviada' ? quando('Nova', 'atencao') : quando(ESTADOS[r.estado] || r.estado, r.estado === 'reaberta' ? 'atencao' : r.estado === 'concluida' ? 'ok' : '') },
        { html: esc(r.origem || ''), celular: false },
        ...(comFunil ? [{ html: r.etapa_funil ? quando(ETAPAS[r.etapa_funil] || r.etapa_funil, 'ok') : r.pessoa_id ? quando('Contato', 'ok') : quando('—'), celular: false }] : []),
        ...(cliente ? [{ html: r.pdf_arquivo_id ? quando(`PDF v${r.pdf_versao || 1}`, 'ok') : quando('—'), celular: false }] : []),
        { html: esc(dataHora(r.enviada_em || r.atualizado_em)), fim: true },
      ],
    }));
    const total = Math.max(nEnv, R.itens.length);
    corpo.innerHTML = secao({
      titulo: 'Respostas', n: total,
      lado: seg + (R.itens.length ? '<button type="button" class="ui-acao" data-fx="csv">Baixar planilha (CSV)</button>' : ''),
      corpo: bandeja(lista({
        colunas: `minmax(0,1fr) 120px 110px ${comFunil || cliente ? '100px ' : ''}130px`, colunasCelular: 'minmax(0,1fr) 110px',
        regua: [{ texto: cliente ? 'Cliente' : interno ? 'Nome' : 'Quem respondeu' }, { texto: 'Estado' }, { texto: interno ? '' : 'Origem', celular: false },
          ...(comFunil ? [{ texto: 'Funil', celular: false }] : []), ...(cliente ? [{ texto: 'PDF', celular: false }] : []), { texto: interno ? 'Finalizado em' : 'Enviada', fim: true }],
        linhas, vazio: form().publicado_numero ? (interno ? 'Nenhum finalizado ainda. Os que estão em preenchimento ficam em Documentos.' : 'Nenhuma resposta ainda.') : interno ? 'Publique o formulário para preencher.' : 'Publique o formulário para receber respostas.',
      })) + botaoMais(R, total),
    });
  }

  async function abrirArquivo(id, nomeArq) {
    const r = await apiBinario(`/api/v1/arquivos/${id}/conteudo`);
    if (!r.ok) { toque('Não foi possível abrir o arquivo'); return; }
    const url = URL.createObjectURL(await r.blob());
    const a = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener' });
    if (!/\.(pdf|png|jpe?g|gif|webp)$/i.test(nomeArq || '')) a.download = nomeArq || 'arquivo';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function fichaResposta(id) {
    let r = R?.itens.find((x) => x.id === id) || I?.itens.find((x) => x.id === id);
    if (!r && R?.proximo) { // aberta pelo e-mail, mais antiga que a primeira página
      await lerRespostasAte(() => R.itens.some((x) => x.id === id)).catch(() => {});
      r = R.itens.find((x) => x.id === id);
      if (r && aba === 'respostas' && verResp === 'enviadas') desenharRespostas(pagina.querySelector('[data-corpo]'));
    }
    if (!r) { toque('Resposta não encontrada (pode ter sido arquivada)'); return; }
    const cs = camposDa(r);
    const html = cs.map((c) => {
      if (c.tipo === 'secao') return !secaoTemResposta(cs, c, r.dados) ? '' : `<h4 class="fx-ficha-secao">${esc(c.rotulo)}</h4>`;
      if (SO_EXIBICAO.includes(c.tipo) && c.tipo !== 'automatico') return '';
      const v = r.dados[c.id];
      if (v === undefined) return '';
      if (ePercepcao(c.tipo)) return PE.ficha(c, v);
      if (c.tipo === 'tabela' || c.tipo === 'pessoas') {
        return `<div class="fx-ficha-tabela"><span>${esc(c.rotulo)}</span><table><thead><tr>${c.colunas.map((k) => `<th>${esc(k.rotulo)}</th>`).join('')}</tr></thead>
          <tbody>${(Array.isArray(v) ? v : []).map((l) => `<tr>${c.colunas.map((k) => `<td>${esc(exibir(k, l[k.id]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      }
      if (c.tipo === 'assinatura' && v?.arquivo) {
        return `<div class="ui-campo-ver"><span>${esc(c.rotulo)}</span><span><span class="fx-assinatura" data-assinatura="${esc(v.arquivo)}"></span>${esc(v.nome || '')}</span></div>`;
      }
      if (c.tipo === 'arquivo') {
        return `<div class="ui-campo-ver"><span>${esc(c.rotulo)}</span><span>${(v || []).map((aid) => {
          const a = r.arquivos.find((x) => x.id === aid);
          return `<button type="button" class="fx-arq" data-arq="${esc(aid)}" data-nome="${esc(a?.nome_original || '')}">${esc(a?.nome_original || 'arquivo')}</button>`;
        }).join(' ')}</span></div>`;
      }
      const t = valorTexto(c, v);
      const link = c.tipo === 'link' ? `<a href="${esc(v)}" target="_blank" rel="noopener">${esc(v)}</a>` : c.tipo === 'email' ? `<a href="mailto:${esc(v)}">${esc(v)}</a>` : esc(t).replace(/\n/g, '<br>');
      return `<div class="ui-campo-ver"><span>${esc(c.rotulo)}</span><span>${link}</span></div>`;
    }).join('');
    const cliente = !!r.link_id;
    const acoes = cliente && r.estado === 'enviada'
      ? '<button type="button" class="ui-acao" data-r="reabrir">Pedir ajuste</button><button type="button" class="ui-acao is-principal" data-r="concluir">Concluir</button>'
      : '<button type="button" class="ui-acao" data-fechar-gaveta>Fechar</button>';
    const g = gaveta.abrir({
      etiqueta: quando(ESTADOS[r.estado] || r.estado, r.estado === 'reaberta' ? 'atencao' : '', { pequeno: true }),
      titulo: r.titulo || 'Resposta',
      texto: [r.enviada_em ? `Enviada em ${dataHora(r.enviada_em)}` : 'Ainda não enviada', r.origem ? `origem: ${r.origem}` : '', r.publicacao !== form().publicado_numero ? `versão ${r.publicacao} do formulário` : ''].filter(Boolean).join(' · '),
      corpo: '<div data-extra></div>' + (html ? `<h4 class="fx-ficha-tit">Respostas</h4>${html}` : '')
        + (r.pedido_ajuste ? `<div class="fx-pedido"><b>Ajuste pedido</b><p>${esc(r.pedido_ajuste)}</p></div>` : ''),
      acoes, larga: true,
    });
    PE.carregarImagens(g);
    const extra = g.querySelector('[data-extra]');
    if (!cliente && ['enviada', 'concluida'].includes(r.estado) && (form().funil_cria !== 'nada' || r.pessoa_id || r.oportunidade_id)) blocoFunil(r, extra);
    if (cliente && (r.estado === 'concluida' || r.pdf_arquivo_id)) blocoPdf(r, extra);
    g.querySelectorAll('[data-assinatura]').forEach(async (el) => {
      const x = await apiBinario(`/api/v1/arquivos/${el.dataset.assinatura}/conteudo`).catch(() => null);
      if (!x?.ok) { el.textContent = '(desenho indisponível) '; return; }
      const img = Object.assign(document.createElement('img'), { src: URL.createObjectURL(await x.blob()), alt: 'Assinatura' });
      el.append(img);
    });
    g.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-arq]');
      if (b) return abrirArquivo(b.dataset.arq, b.dataset.nome);
      const q = ev.target.closest('[data-r]')?.dataset.r;
      if (q === 'concluir') {
        const bt = ev.target.closest('[data-r]');
        bt.disabled = true; bt.textContent = 'Concluindo…';
        const x = await api(v1(`respostas/${r.id}/concluir`), { method: 'POST', body: JSON.stringify({ versao: r.versao }) });
        if (x.status !== 200) { bt.disabled = false; bt.textContent = 'Concluir'; return toque(erroDe(x)); }
        Object.assign(r, x.registro, { dados: r.dados, arquivos: r.arquivos });
        // concluir gera o PDF e guarda no cartão do escopo
        bt.textContent = 'Gerando o PDF…';
        try {
          const ctx = await lerContextoPdf(r);
          await gerarPdf(r, ctx, ctx.cartao?.id || null);
          toque('Concluída: o PDF está no cartão');
        } catch (e) { toque('Concluída, mas o PDF não saiu: ' + e.message + '. Gere de novo na ficha.'); }
        gaveta.fechar(true); R = null; await lerFormulario(form().id); desenharForm();
      }
      if (q === 'reabrir') {
        g.querySelector('.ui-gaveta__acoes').innerHTML = `<label class="fx-p__linha fx-largo fx-campos"><span class="fx-p__rot">O que o cliente precisa ajustar?</span>
          <textarea rows="3" data-pedido placeholder="Ex.: mande também a planta do térreo."></textarea><small>Vai por e-mail para o cliente, com o link.</small></label>
          <button type="button" class="ui-acao" data-fechar-gaveta>Cancelar</button><button type="button" class="ui-acao is-principal" data-r="enviar-pedido">Enviar pedido</button>`;
        g.querySelector('[data-pedido]').focus();
      }
      if (q === 'enviar-pedido') {
        const pedido = g.querySelector('[data-pedido]').value.trim();
        if (!pedido) return g.querySelector('[data-pedido]').focus();
        const x = await api(v1(`respostas/${r.id}/reabrir`), { method: 'POST', body: JSON.stringify({ versao: r.versao, pedido }) });
        if (x.status !== 200) return toque(erroDe(x));
        toque(x.aviso?.enviados?.length ? 'Pedido enviado ao cliente' : 'Pedido registrado (o e-mail não saiu: o link não tem e-mail)');
        gaveta.fechar(true); R = null; await lerFormulario(form().id); desenharForm();
      }
    });
    if (!r.lida_em && r.estado === 'enviada') {
      const x = await api(v1(`respostas/${r.id}/lida`), { method: 'POST', body: '{}' });
      if (x.status === 200) { Object.assign(r, x.registro, { dados: r.dados, arquivos: r.arquivos }); }
    }
  }

  // ---------------------------------------------------------------- funil e PDF na ficha (0038)

  const ETAPAS = { lead: 'Lead', contato: 'Contato', briefing: 'Briefing', proposta: 'Proposta', negociacao: 'Negociação', ganha: 'Ganha', perdida: 'Perdida' };
  const ORIGENS = { landing_page: 'Landing page', site: 'Site', instagram: 'Instagram', indicacao: 'Indicação', herma: 'Herma', radar: 'Radar', outro: 'Outro' };
  const NUCLEO_NOME = Object.fromEntries(NUCLEOS);
  const fuLinha = (rot, html) => `<div class="fx-fu__linha"><span>${esc(rot)}</span><span>${html}</span></div>`;
  const fuBloco = (titulo, lado, linhas) => `<div class="fx-fu"><div class="fx-fu__cab"><h4>${esc(titulo)}</h4>${lado ? `<span>${esc(lado)}</span>` : ''}</div>${bandeja(linhas)}</div>`;
  const linkContato = (p) => `<a href="/vendas/contatos.html#${esc(p.id)}" target="_blank" rel="noopener">${esc(p.nome)}</a>`;

  async function blocoFunil(r, alvo, { novaPessoa = false, escolher = false } = {}) {
    alvo.innerHTML = '<p class="u-apoio">Conferindo o funil…</p>';
    const x = await api(v1(`respostas/${r.id}/funil`));
    if (x.status !== 200) { alvo.innerHTML = `<p class="u-apoio">Funil: ${esc(erroDe(x))}</p>`; return; }
    const ja = x.ligada || (x.cria === 'contato' && r.pessoa_id && x.pessoa);
    if (ja) {
      alvo.innerHTML = fuBloco('No funil', '', [
        x.pessoa ? fuLinha('Contato', linkContato(x.pessoa)) : '',
        x.ligada ? fuLinha('Oportunidade', `<a href="/vendas/crm.html#${esc(x.ligada.id)}" target="_blank" rel="noopener">${esc(x.ligada.titulo)}</a> · ${esc(ETAPAS[x.ligada.etapa_funil] || x.ligada.etapa_funil)}`) : '',
      ].join(''));
      return;
    }
    if (x.cria === 'nada') { alvo.innerHTML = ''; return; }
    const p = novaPessoa ? null : x.pessoa;
    const ct = x.contato;
    const o = x.oportunidade;
    const comOpo = x.cria === 'oportunidade';
    const linhas = [
      fuLinha('Contato', p
        ? `<b>Já existe</b> · ${linkContato(p)}<small>mesmo e-mail ou telefone · <button type="button" class="fx-texto" data-funil="nova-pessoa">é outra pessoa</button></small>`
        : `<b>Novo</b> · ${esc(ct.nome || ct.email || 'Sem nome')}<small>${esc([ct.email, ct.telefone].filter(Boolean).join(' · ') || 'sem e-mail nem telefone')}${x.pessoa ? ' · <button type="button" class="fx-texto" data-funil="mesma-pessoa">usar o que já existe</button>' : ' · nenhum contato com este e-mail ou telefone'}</small>`),
      comOpo ? fuLinha('Oportunidade', `<b>${esc((p ? `${p.nome} · ${o.titulo.split(' · ').slice(1).join(' · ')}` : o.titulo))}</b><small>${esc([o.nucleo_id ? `núcleo ${NUCLEO_NOME[o.nucleo_id] || o.nucleo_id}` : '', 'etapa Lead'].filter(Boolean).join(' · '))}</small>`) : '',
      comOpo ? fuLinha('Origem', `${esc(ORIGENS[o.origem] || o.origem)}${o.origem_detalhe ? ` · ${esc(o.origem_detalhe)}` : ''}${r.origem ? `<small>do link: origem=${esc(r.origem)}</small>` : ''}`) : '',
      fuLinha('Interação', `As respostas entram no histórico ${comOpo ? 'da oportunidade' : 'do contato'}, com o link desta ficha.`),
    ].join('');
    const principal = comOpo ? (p ? 'Criar a oportunidade' : 'Criar contato e oportunidade') : (p ? 'Ligar a este contato' : 'Criar o contato');
    const abertas = comOpo && p ? x.abertas : [];
    alvo.innerHTML = fuBloco('Levar ao funil', 'nada é criado até você confirmar', linhas)
      + (escolher && abertas.length
        ? `<div class="fx-fu__abertas"><p class="u-apoio">Oportunidades abertas de ${esc(p.nome)}:</p>${abertas.map((a) => `<button type="button" class="ui-acao" data-funil-opo="${esc(a.id)}">${esc(a.titulo)} · ${esc(ETAPAS[a.etapa_funil] || a.etapa_funil)}</button>`).join('')}
           <button type="button" class="fx-texto" data-funil="voltar">voltar</button></div>`
        : `<div class="fx-fu__acoes"><span class="fx-fu__principal"><button type="button" class="ui-botao-largo" data-funil="criar">${esc(principal)}</button></span>${abertas.length ? '<button type="button" class="ui-acao" data-funil="escolher">Ligar a uma que já existe</button>' : ''}</div>`);
    alvo.onclick = async (ev) => {
      const b = ev.target.closest('[data-funil], [data-funil-opo]');
      if (!b) return;
      const acaoF = b.dataset.funil;
      if (acaoF === 'nova-pessoa') return blocoFunil(r, alvo, { novaPessoa: true });
      if (acaoF === 'mesma-pessoa' || acaoF === 'voltar') return blocoFunil(r, alvo);
      if (acaoF === 'escolher') return blocoFunil(r, alvo, { escolher: true });
      b.disabled = true;
      const corpo = { versao: r.versao, nova_pessoa: novaPessoa, pessoa_id: p?.id || null, oportunidade_id: b.dataset.funilOpo || null };
      const y = await api(v1(`respostas/${r.id}/funil`), { method: 'POST', body: JSON.stringify(corpo) });
      if (y.status !== 200) { b.disabled = false; return toque(erroDe(y)); }
      Object.assign(r, y.registro, { dados: r.dados, arquivos: r.arquivos });
      r.etapa_funil = y.oportunidade_id ? (r.etapa_funil || 'lead') : null;
      toque(y.oportunidade_id ? 'No funil: contato e oportunidade' : 'Contato ligado');
      blocoFunil(r, alvo);
      if (aba === 'respostas' && verResp === 'enviadas') desenharRespostas(pagina.querySelector('[data-corpo]'));
    };
  }

  async function lerContextoPdf(r) {
    const x = await api(v1(`respostas/${r.id}/pdf`));
    if (x.status !== 200) throw new Error(erroDe(x));
    return x;
  }

  // monta o PDF (assets/formularios-pdf.js), sobe como arquivo e liga à resposta e ao cartão
  async function gerarPdf(r, ctx, cartaoId) {
    const { montarPdfResposta, subirPdf } = await import('./formularios-pdf.js');
    const versao = (r.pdf_versao || 0) + 1;
    const cartao = (cartaoId && ctx.cartoes.find((c) => c.id === cartaoId)) || ctx.cartao || null;
    const { blob, sha256 } = await montarPdfResposta({
      r, campos: camposDa(r), ctx: { ...ctx, cartao }, versao,
      lerArquivo: async (id) => { const x = await apiBinario(`/api/v1/arquivos/${id}/conteudo`); if (!x.ok) throw new Error('arquivo'); return x.blob(); },
    });
    const nomeArq = [cartao?.codigo, ctx.formulario.titulo, ctx.projeto?.nome].filter(Boolean).join(' · ').replace(/[\\/:*?"<>|]/g, '-').slice(0, 150)
      + (versao > 1 ? ` v${versao}` : '') + '.pdf';
    const arqId = await subirPdf({ api, apiBinario, blob, sha256, nome: nomeArq, dono: r.id });
    const z = await api(v1(`respostas/${r.id}/pdf`), { method: 'POST', body: JSON.stringify({ versao: r.versao, arquivo_id: arqId, cartao_id: cartao?.id || null, versao_pdf: versao }) });
    if (z.status !== 200) throw new Error(erroDe(z));
    Object.assign(r, z.registro, { dados: r.dados, arquivos: r.arquivos });
    return z;
  }

  async function blocoPdf(r, alvo, ctxPronto = null) {
    if (!ctxPronto) alvo.innerHTML = '<p class="u-apoio">Conferindo o PDF…</p>';
    let ctx = ctxPronto;
    try { ctx = ctx || await lerContextoPdf(r); } catch (e) { alvo.innerHTML = `<p class="u-apoio">PDF: ${esc(e.message)}</p>`; return; }
    const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
    const hash = String(ctx.pdf?.legenda || '').replace(/^SHA-256 /, '');
    const linhas = [
      fuLinha('Cartão', ctx.projeto
        ? `<select data-pdf-cartao aria-label="Cartão do escopo"><option value="">Sem cartão (fica no projeto)</option>${ctx.cartoes.map((c) => `<option value="${esc(c.id)}"${ctx.cartao?.id === c.id ? ' selected' : ''}>${esc([c.codigo, c.texto].filter(Boolean).join(' · '))}</option>`).join('')}</select>
           <small>${esc(ctx.projeto.nome)}${ctx.cartao?.fase_nome ? ` · ${esc(ctx.cartao.fase_nome)}` : ''}</small>`
        : 'O link não é de um projeto: o PDF fica com a resposta.'),
      fuLinha('PDF', ctx.pdf ? `<b>${esc(ctx.pdf.nome_original)}</b><small>${esc([ctx.pdf.tamanho ? kb(ctx.pdf.tamanho) : '', `versão ${ctx.versao}`, dataHora(ctx.pdf.criado_em)].filter(Boolean).join(' · '))}</small>` : 'Ainda não gerado.'),
      hash ? fuLinha('Conferência', `Assinatura SHA-256 <code>${esc(hash.slice(0, 8))} … ${esc(hash.slice(-8))}</code>, impressa no rodapé. O PDF não muda depois de gerado.`) : '',
    ].join('');
    alvo.innerHTML = fuBloco('No escopo do projeto', ctx.pdf ? 'gerado ao concluir' : '', linhas)
      + `<div class="fx-fu__acoes">${ctx.pdf ? `<span class="fx-fu__principal"><button type="button" class="ui-botao-largo" data-pdf="abrir">Abrir PDF</button></span><button type="button" class="ui-acao" data-pdf="gerar">Gerar de novo</button>`
        : '<span class="fx-fu__principal"><button type="button" class="ui-botao-largo" data-pdf="gerar">Gerar PDF</button></span>'}</div>`
      + (ctx.pdf ? '<p class="u-apoio fx-fu__nota">Pedir ajuste reabre a resposta; ao concluir de novo sai a versão seguinte, e a anterior fica guardada.</p>' : '');
    alvo.onchange = async (ev) => {
      if (!ev.target.matches('[data-pdf-cartao]')) return;
      const cid = ev.target.value || null;
      if (!ctx.pdf) { ctx = { ...ctx, cartao: ctx.cartoes.find((c) => c.id === cid) || null }; return blocoPdf(r, alvo, ctx); }
      if (!cid) return toque('Escolha um cartão');
      const y = await api(v1(`respostas/${r.id}/pdf`), { method: 'POST', body: JSON.stringify({ versao: r.versao, cartao_id: cid }) });
      if (y.status !== 200) return toque(erroDe(y));
      Object.assign(r, y.registro, { dados: r.dados, arquivos: r.arquivos });
      toque('O PDF foi para o outro cartão');
      blocoPdf(r, alvo, y);
    };
    alvo.onclick = async (ev) => {
      const b = ev.target.closest('[data-pdf]');
      if (!b) return;
      if (b.dataset.pdf === 'abrir') return abrirArquivo(ctx.pdf.id, ctx.pdf.nome_original);
      b.disabled = true; b.textContent = 'Gerando…';
      try { const z = await gerarPdf(r, ctx, ctx.cartao?.id || null); toque('PDF gerado'); blocoPdf(r, alvo, z); }
      catch (e) { b.disabled = false; b.textContent = 'Gerar PDF'; toque('O PDF não saiu: ' + e.message); }
    };
  }

  async function baixarCsv() {
    if (R.proximo) {
      toque('Juntando todas as respostas…');
      try { await lerRespostasAte(); } catch (e) { return toque('Não foi possível carregar todas: ' + e.message); }
      if (aba === 'respostas' && verResp === 'enviadas') desenharRespostas(pagina.querySelector('[data-corpo]'));
    }
    const todos = [];
    for (const n of Object.keys(R.campos).sort((a, b) => b - a)) for (const c of R.campos[n]) {
      if (!SO_EXIBICAO.includes(c.tipo) && !todos.some((x) => x.id === c.id)) todos.push(c);
    }
    const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
    const linhas = [['Enviada em', 'Estado', 'Origem', ...todos.map((c) => c.rotulo || c.id)].map(q).join(';')];
    for (const r of R.itens) {
      linhas.push([dataHora(r.enviada_em), ESTADOS[r.estado] || r.estado, r.origem || '', ...todos.map((c) => valorTexto(c, r.dados[c.id], r.arquivos))].map(q).join(';'));
    }
    const blob = new Blob(['﻿' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${form().slug}-respostas.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  // ---------------------------------------------------------------- links de cliente

  function desenharLinks(corpo) {
    const ls = F.links || [];
    const ativos = ls.filter((l) => !l.arquivado_em);
    const linhas = ativos.map((l) => ({
      celulas: [
        { html: nome(l.destinatario_nome || 'Sem nome', { contexto: l.destinatario_email || '' }) },
        { html: l.resposta_estado ? quando(ESTADOS[l.resposta_estado], l.resposta_estado === 'reaberta' ? 'atencao' : l.resposta_estado === 'concluida' ? 'ok' : '') : quando('Não abriu', '') },
        { html: l.expira_em ? esc(`vale até ${dia(l.expira_em)}`) : '', celular: false },
        { html: `<span class="fx-botoes"><button type="button" class="ui-acao" data-link="copiar" data-id="${esc(l.id)}">Copiar link</button>
          ${l.resposta_id ? `<button type="button" class="ui-acao" data-link="ver" data-rsp="${esc(l.resposta_id)}">Ver</button>` : ''}
          <button type="button" class="ui-acao" data-link="revogar" data-id="${esc(l.id)}">Revogar</button></span>`, fim: true },
      ],
    }));
    corpo.innerHTML = secao({
      titulo: 'Links', n: ativos.length,
      lado: `${acao('Novo link', { principal: true, dados: { fx: 'novo-link' }, desligada: !form().publicado_numero, titulo: form().publicado_numero ? '' : 'Publique antes de gerar links' })}`,
      corpo: bandeja(lista({
        colunas: 'minmax(0,1fr) 120px 110px 250px', colunasCelular: 'minmax(0,1fr) 110px',
        regua: [{ texto: 'Para' }, { texto: 'Resposta' }, { texto: 'Validade', celular: false }, { texto: '', fim: true }],
        linhas, vazio: form().publicado_numero ? 'Nenhum link ainda. Cada cliente recebe o seu.' : 'Publique o formulário para gerar links.',
      })),
    }) + '<p class="u-apoio fx-nota">Cada link é de uma pessoa só: quem tem o link vê e muda a resposta. Revogar fecha o link na hora.</p>';
  }

  async function gavetaLink() {
    const pr = await api(v1('projetos?limite=200'));
    const projetos = pr.status === 200 ? pr.itens.filter((p) => p.situacao !== 'cancelado') : [];
    const g = gaveta.abrir({
      titulo: 'Novo link',
      corpo: `<form class="fx-form fx-campos">
        <label class="fx-p__linha"><span class="fx-p__rot">Nome do cliente</span><input name="destinatario_nome" maxlength="160" required></label>
        <label class="fx-p__linha"><span class="fx-p__rot">E-mail</span><input name="destinatario_email" type="email" maxlength="160"><small>Para o convite e os pedidos de ajuste.</small></label>
        <label class="fx-p__linha"><span class="fx-p__rot">Projeto</span><select name="alvo_id"><option value="">nenhum</option>
          ${projetos.map((p) => `<option value="${esc(p.id)}">${esc([p.codigo, p.nome].filter(Boolean).join(' · '))}</option>`).join('')}</select></label>
        <label class="fx-p__linha"><span class="fx-p__rot">Vale até</span><input name="expira_em" type="date"><small>Vazio = não expira.</small></label>
        ${chaveLiga('name="enviar_convite"', true, 'Enviar o link por e-mail agora')}
        <p class="fx-erro" data-erro hidden></p>
      </form>`,
      acoes: '<button type="button" class="ui-acao" data-fechar-gaveta>Cancelar</button><button type="button" class="ui-acao is-principal" data-criar>Gerar link</button>',
    });
    const fm = g.querySelector('form');
    fm.destinatario_nome.focus();
    g.querySelector('[data-criar]').addEventListener('click', async () => {
      if (!fm.destinatario_nome.value.trim()) return fm.destinatario_nome.focus();
      const corpo = {
        destinatario_nome: fm.destinatario_nome.value.trim(), destinatario_email: fm.destinatario_email.value.trim() || null,
        alvo_id: fm.alvo_id.value || null, expira_em: fm.expira_em.value ? new Date(fm.expira_em.value + 'T23:59:00-03:00').toISOString() : null,
        enviar_convite: fm.enviar_convite.checked && !!fm.destinatario_email.value.trim(),
      };
      const r = await api(v1(`formularios/${form().id}/links`), { method: 'POST', body: JSON.stringify(corpo) });
      if (r.status !== 201) { const e = g.querySelector('[data-erro]'); e.textContent = erroDe(r); e.hidden = false; return; }
      const saiu = r.convite?.enviados?.length;
      gaveta.trocar({
        titulo: 'Link pronto',
        texto: corpo.enviar_convite ? (saiu ? `O convite foi enviado para ${corpo.destinatario_email}.` : 'O link foi criado, mas o e-mail não saiu. Envie o link por WhatsApp.') : 'Envie este link ao cliente.',
        corpo: `<div class="fx-url"><input readonly value="${esc(r.url)}" aria-label="Link"><button type="button" class="ui-acao is-principal" data-copiar>Copiar</button></div>`,
        acoes: '<button type="button" class="ui-acao" data-fechar-gaveta>Fechar</button>',
      }).querySelector('[data-copiar]').addEventListener('click', () => copiar(r.url));
      await lerFormulario(form().id);
      gaveta.aoFechar = () => { gaveta.aoFechar = null; if (aba === 'links') desenharForm(); };
    });
  }

  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); toque('Link copiado'); } catch { prompt('Copie o link:', texto); }
  }

  // ---------------------------------------------------------------- configurações

  // Configurações: uma linha por ajuste (nome e explicação à esquerda, controle à direita); cada mudança salva sozinha
  let cfgOutro = false;      // guarda: mostrar o campo de meses
  let cfgProgramado = null;  // situação escolhida "Programado" antes de ter datas
  const GUARDA = [[6, '6 meses'], [12, '1 ano'], [24, '2 anos'], [null, 'Sempre']];
  const quandoTexto = (iso) => new Date(iso).toLocaleString('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  function situacaoCfg(f) {
    if (!f.aberto) return 'fechado';
    if (cfgProgramado === f.id || f.abre_em || f.fecha_em) return 'programado';
    return 'aberto';
  }
  function resumoRecebimento(f) {
    if (!f.publicado_numero) return 'Ainda não publicado: publique antes de abrir.';
    const lim = f.limite_respostas ? `até ${f.limite_respostas} respostas` : 'sem limite';
    if (!f.aberto) return 'Fechado: a página mostra que não recebe respostas.';
    const agora = new Date();
    if (f.fecha_em && new Date(f.fecha_em) < agora) return `Encerrado em ${quandoTexto(f.fecha_em)}.`;
    if (f.abre_em && new Date(f.abre_em) > agora) return `Abre em ${quandoTexto(f.abre_em)}${f.fecha_em ? `, fecha em ${quandoTexto(f.fecha_em)}` : ''}, ${lim}.`;
    return `Recebendo respostas${f.fecha_em ? ` até ${quandoTexto(f.fecha_em)}` : ', sem prazo'}, ${lim}.`;
  }
  const linhaCfg = (titulo, apoio, controle, extra = '') => `<div class="fx-cfg__linha"${extra}>
      <div class="fx-cfg__nome"><p class="fx-cfg__t">${titulo}</p>${apoio ? `<p class="fx-cfg__d">${apoio}</p>` : ''}</div>
      <div class="fx-cfg__ctrl">${controle}</div></div>`;

  function desenharConfig(corpo) {
    const f = form();
    const publico = f.acesso === 'publico';
    const sit = situacaoCfg(f);
    const emails = String(f.avisar_emails || '').split(/[,;\s]+/).filter(Boolean);
    const guarda = f.guardar_meses ?? null;
    const guardaId = cfgOutro || (guarda !== null && ![6, 12, 24].includes(Number(guarda))) ? 'outro' : String(guarda ?? 'sempre');
    corpo.innerHTML = `<div class="fx-cfg fx-campos" data-config>
      ${publico ? `<h2 class="fx-cfg__sec">Recebimento</h2>
      <div class="fx-cfg__caixa">
        ${linhaCfg('Situação', esc(resumoRecebimento(f)), `
          ${f.publicado_numero ? segmentado([{ id: 'aberto', rotulo: 'Aberto' }, { id: 'programado', rotulo: 'Programado' }, { id: 'fechado', rotulo: 'Fechado' }], sit, 'cfg-situacao', 'Situação')
            : '<p class="fx-cfg__d">Publique o formulário para abrir.</p>'}
          ${f.publicado_numero && sit === 'programado' ? `<div class="fx-cfg__datas">
            <label><span>Abre em</span><input type="datetime-local" data-cfg="abre_em" value="${esc(paraLocal(f.abre_em))}"></label>
            <label><span>Fecha em</span><input type="datetime-local" data-cfg="fecha_em" value="${esc(paraLocal(f.fecha_em))}"></label>
            <p class="fx-cfg__d">Deixe uma das datas vazia para abrir já ou para não ter prazo.</p></div>` : ''}`)}
        ${linhaCfg('Limite de respostas', 'Fecha sozinho ao chegar no número.', `
          ${chaveLiga('data-cfg-limite', !!f.limite_respostas, f.limite_respostas ? 'Até' : 'Sem limite')}
          ${f.limite_respostas ? `<input type="number" min="1" data-cfg="limite_respostas" class="fx-cfg__num" value="${esc(f.limite_respostas)}" aria-label="Limite de respostas"> respostas` : ''}`)}
      </div>` : ''}

      <h2 class="fx-cfg__sec">Avisos</h2>
      <div class="fx-cfg__caixa">
        ${linhaCfg('Quem recebe', f.interno ? 'Ao finalizar, o e-mail sai com o PDF em anexo.' : 'E-mails da equipe.', `<div class="fx-cfg__emails" data-emails>
          ${emails.map((e) => `<span class="fx-cfg__chip">${esc(e)}<button type="button" data-tira-email="${esc(e)}" aria-label="Tirar ${esc(e)}">×</button></span>`).join('')}
          <input type="email" data-novo-email placeholder="${emails.length ? 'Adicionar e-mail' : 'cid@odisse.com.br'}" aria-label="Adicionar e-mail"></div>
          <p class="fx-erro" data-erro-email hidden></p>`)}
        ${linhaCfg('Quando', '', segmentado([{ id: 'cada', rotulo: f.interno ? 'Ao finalizar' : 'A cada resposta' }, { id: 'diario', rotulo: 'Resumo diário' }, { id: 'nunca', rotulo: 'Não avisar' }], f.avisar_quando || 'cada', 'cfg-quando', 'Quando avisar'))}
      </div>

      ${f.interno ? '' : `<h2 class="fx-cfg__sec">Dados</h2>
      <div class="fx-cfg__caixa">
        ${linhaCfg('Respostas incompletas', publico
          ? 'Guarda o que a pessoa preenche antes de enviar, para ver onde param. Saem em 30 dias. A política de privacidade avisa.'
          : 'O link do cliente já salva enquanto a pessoa responde. Ligado, as não enviadas aparecem em Respostas.',
          chaveLiga('data-cfg-sn="registrar_incompletas"', !!f.registrar_incompletas, 'Registrar'))}
        ${linhaCfg('Guardar respostas por', 'Depois disso, a resposta e os arquivos saem. Use o mesmo prazo no termo de consentimento.', `
          ${segmentado([...GUARDA.map(([v, r]) => ({ id: String(v ?? 'sempre'), rotulo: r })), { id: 'outro', rotulo: 'Outro' }], guardaId, 'cfg-guarda', 'Guardar respostas por')}
          ${guardaId === 'outro' ? `<div class="fx-cfg__datas"><label><span>Meses</span><input type="number" min="1" max="120" data-cfg="guardar_meses" class="fx-cfg__num" value="${esc(guarda ?? '')}"></label></div>` : ''}`)}
      </div>`}

      ${publico ? desenharCfgFunil(f) : ''}

      ${publico ? `<h2 class="fx-cfg__sec">Medição</h2>
      <div class="fx-cfg__caixa">
        ${linhaCfg('Google Analytics (GA4)', 'Conta quem abre, até que pergunta chega e quem envia. O mesmo ID das landing pages.',
          `<input data-cfg="medicao_ga4" value="${esc(f.medicao_ga4 || '')}" placeholder="G-7LPHDFTZ5T" maxlength="20" spellcheck="false" aria-label="ID do Google Analytics">`)}
        ${linhaCfg('Conversão do Google Ads', 'Disparada a cada envio. No Google Ads: Metas › Conversões › a ação › Configuração da tag, o valor de send_to.',
          `<input data-cfg="medicao_ads" value="${esc(f.medicao_ads || '')}" placeholder="AW-18312358206/rótulo" maxlength="80" spellcheck="false" aria-label="send_to da conversão do Google Ads">`)}
      </div>` : ''}

      <h2 class="fx-cfg__sec">Identificação</h2>
      <div class="fx-cfg__caixa">
        ${linhaCfg('Nome interno', 'Só a equipe vê.', `<input data-cfg="nome" value="${esc(f.nome)}" maxlength="160" required>`)}
        ${publico ? linhaCfg('Endereço', 'Se mudar, o antigo leva para o novo depois de publicar.',
          `<span class="fx-cfg__url">f.odisse.com.br/<input data-cfg="slug" value="${esc(f.slug)}" maxlength="60" required aria-label="Endereço">/</span>`) : ''}
        ${L?.grupos?.length ? linhaCfg('Grupo', 'Onde fica na lista de formulários.', `<select data-cfg="grupo">${opcoesGrupo(f.grupo_id)}</select>`) : ''}
        ${linhaCfg('Núcleo', 'De que marca é. A oportunidade do funil nasce nele.', `<select data-cfg="nucleo"><option value="">Estúdio (marca-mãe)</option>
          ${NUCLEOS.filter(([v]) => v !== 'estudio').map(([v, r]) => `<option value="${v}"${f.nucleo === v ? ' selected' : ''}>${r}</option>`).join('')}</select>`)}
      </div>
      <p class="fx-erro" data-erro hidden></p>

      ${f.arquivado_em ? `<div class="fx-cfg__fim"><p class="fx-cfg__d">Excluir apaga o formulário e as respostas de vez. Não dá para desfazer.</p>
        <button type="button" class="fx-texto is-perigo" data-fx="excluir" data-id="${esc(f.id)}">Excluir formulário</button></div>` : `<div class="fx-cfg__fim">
        <p class="fx-cfg__d">${f.interno ? 'Arquivar tira o formulário de Documentos e guarda o que já foi preenchido.' : 'Arquivar tira a página do ar e guarda as respostas.'} Dá para restaurar. Excluir apaga tudo de vez.</p>
        <span class="fx-cfg__acoes"><button type="button" class="fx-texto" data-fx="arquivar">Arquivar formulário</button>
        <button type="button" class="fx-texto is-perigo" data-fx="excluir" data-id="${esc(f.id)}">Excluir formulário</button></span></div>`}
    </div>`;
  }

  // Configurações › Funil (0038): o que a resposta cria, quando, e de quais perguntas vêm nome, e-mail e telefone
  function desenharCfgFunil(f) {
    const cria = f.funil_cria || 'nada';
    let mapa = {};
    try { mapa = JSON.parse(f.funil_campos || '{}') || {}; } catch { mapa = {}; }
    const qs = campos.filter((c) => c.id && !SO_EXIBICAO.includes(c.tipo));
    const tiposDe = { nome: ['texto', 'nome'], email: ['email'], telefone: ['telefone'] };
    const sel = (k, rot) => `<label class="fx-cfg__mapa"><span>${rot}</span><select data-cfg-funil="${k}" aria-label="${rot}">
      <option value="">Pelo tipo da pergunta</option>
      ${qs.filter((c) => tiposDe[k].includes(c.tipo)).map((c) => `<option value="${esc(c.id)}"${mapa[k] === c.id ? ' selected' : ''}>${esc(c.rotulo || c.id)}</option>`).join('')}</select></label>`;
    return `<h2 class="fx-cfg__sec">Funil</h2>
      <div class="fx-cfg__caixa">
        ${linhaCfg('O que a resposta cria', 'Candidatura cria só o contato; pedido de projeto cria contato e oportunidade.',
          segmentado([{ id: 'nada', rotulo: 'Nada' }, { id: 'contato', rotulo: 'Só contato' }, { id: 'oportunidade', rotulo: 'Contato e oportunidade' }], cria, 'cfg-funil-cria', 'O que a resposta cria'))}
        ${cria === 'nada' ? '' : `
        ${linhaCfg('Quando', 'Pela ficha: você confere e confirma em cada resposta. Sozinho: cria ao chegar.',
          segmentado([{ id: 'ficha', rotulo: 'Pela ficha' }, { id: 'sozinho', rotulo: 'Sozinho' }], f.funil_quando || 'ficha', 'cfg-funil-quando', 'Quando vai ao funil'))}
        ${linhaCfg('Quem é a pessoa', 'As perguntas que dão nome, e-mail e telefone. Mesmo e-mail ou telefone de um contato que já existe: liga a ele em vez de criar outro.',
          `<div class="fx-cfg__mapas">${sel('nome', 'Nome')}${sel('email', 'E-mail')}${sel('telefone', 'Telefone')}</div>`)}
        ${cria === 'oportunidade' ? linhaCfg('Oportunidade', 'Título: nome da pessoa · serviço. Entra na etapa Lead, no núcleo do formulário (Identificação).',
          `<input data-cfg="funil_servico" value="${esc(f.funil_servico || '')}" placeholder="${esc(f.nome)}" maxlength="80" aria-label="Serviço no título da oportunidade">`) : ''}
        ${linhaCfg('Origem', 'Vem do link do formulário. Sem origem no link, fica Site.',
          `<div class="fx-cfg__origens"><span>origem=lp-…</span><span>Landing page · o resto do nome</span><span>origem=instagram</span><span>Instagram</span>
            <span>origem=contato</span><span>Site · contato</span><span>outra</span><span>Outro · o texto do link</span></div>`)}`}
      </div>`;
  }

  // salva um ajuste; se o servidor recusar, mostra o erro e volta ao valor guardado
  async function salvarAjuste(mudancas, { redesenhar = true } = {}) {
    const f = form();
    gravando = true; atualizarTopo();
    const r = await api(v1(`formularios/${f.id}`), { method: 'PATCH', body: JSON.stringify({ versao: f.versao, ...mudancas }) });
    gravando = null;
    const corpo = pagina.querySelector('[data-corpo]');
    if (r.status !== 200) {
      atualizarTopo();
      const msg = r.status === 409 ? 'Alguém mudou este formulário. Recarregue a página.' : erroDe(r);
      if (redesenhar && corpo) desenharConfig(corpo);
      const e = corpo?.querySelector('[data-erro]');
      if (e) { e.textContent = msg; e.hidden = false; } else toque(msg);
      return false;
    }
    const slugMudou = r.registro.slug !== f.slug;
    trocarFormulario(r.registro);
    gravarCopia(`formularios:${f.id}`, F);
    atualizarTopo();
    if (slugMudou) toque('Endereço salvo. Publique para o novo valer.');
    if (redesenhar && corpo && aba === 'config') desenharConfig(corpo);
    return true;
  }

  function ligarConfig() {
    const cfg = () => pagina.querySelector('[data-config]');
    pagina.addEventListener('change', (ev) => {
      const t = ev.target;
      if (!t.closest?.('[data-config]')) return;
      if (t.dataset.cfg === 'abre_em' || t.dataset.cfg === 'fecha_em') return salvarAjuste({ [t.dataset.cfg]: deLocal(t.value) });
      if (t.dataset.cfg === 'limite_respostas' || t.dataset.cfg === 'guardar_meses') return salvarAjuste({ [t.dataset.cfg]: t.value ? Number(t.value) : null });
      if (t.dataset.cfg === 'nome') { if (!t.value.trim()) { t.value = form().nome; return; } return salvarAjuste({ nome: t.value.trim() }, { redesenhar: false }); }
      if (t.dataset.cfg === 'slug') return salvarAjuste({ slug: t.value.trim() });
      if (t.dataset.cfg === 'funil_servico') return salvarAjuste({ funil_servico: t.value.trim() || null }, { redesenhar: false });
      if (t.dataset.cfgFunil) {
        let mapa = {};
        try { mapa = JSON.parse(form().funil_campos || '{}') || {}; } catch { mapa = {}; }
        if (t.value) mapa[t.dataset.cfgFunil] = t.value; else delete mapa[t.dataset.cfgFunil];
        return salvarAjuste({ funil_campos: Object.keys(mapa).length ? mapa : null }, { redesenhar: false });
      }
      if (t.dataset.cfg === 'medicao_ga4' || t.dataset.cfg === 'medicao_ads') return salvarAjuste({ [t.dataset.cfg]: t.value.trim() || null });
      if (t.dataset.cfg === 'grupo') return salvarAjuste({ grupo_id: t.value || null }, { redesenhar: false });
      if (t.dataset.cfg === 'nucleo') return salvarAjuste({ nucleo: t.value || null }, { redesenhar: false });
      if (t.dataset.cfgSn) return salvarAjuste({ [t.dataset.cfgSn]: t.checked ? 1 : 0 });
      if (t.matches('[data-cfg-limite]')) return salvarAjuste({ limite_respostas: t.checked ? (form().limite_respostas || 100) : null });
    });
    // e-mails: Enter, vírgula ou sair do campo adiciona; × tira
    const emailsDe = () => String(form().avisar_emails || '').split(/[,;\s]+/).filter(Boolean);
    const addEmail = (inp) => {
      const novos = inp.value.split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
      if (!novos.length) return;
      const ruim = novos.find((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
      const err = cfg()?.querySelector('[data-erro-email]');
      if (ruim) { if (err) { err.textContent = `“${ruim}” não parece um e-mail.`; err.hidden = false; } return; }
      inp.value = '';
      salvarAjuste({ avisar_emails: [...new Set([...emailsDe(), ...novos])].join(', ') }).then(() => cfg()?.querySelector('[data-novo-email]')?.focus());
    };
    pagina.addEventListener('keydown', (ev) => {
      if (!ev.target.matches?.('[data-config] [data-novo-email]')) return;
      if (ev.key === 'Enter' || ev.key === ',') { ev.preventDefault(); addEmail(ev.target); }
      if (ev.key === 'Backspace' && !ev.target.value) { const l = emailsDe(); if (l.length) salvarAjuste({ avisar_emails: l.slice(0, -1).join(', ') || null }); }
    });
    pagina.addEventListener('focusout', (ev) => { if (ev.target.matches?.('[data-config] [data-novo-email]')) addEmail(ev.target); });
    pagina.addEventListener('input', (ev) => { if (ev.target.matches?.('[data-config] [data-novo-email]')) { const e = cfg()?.querySelector('[data-erro-email]'); if (e) e.hidden = true; } });
    pagina.addEventListener('click', (ev) => {
      const tira = ev.target.closest('[data-config] [data-tira-email]');
      if (tira) return salvarAjuste({ avisar_emails: emailsDe().filter((e) => e !== tira.dataset.tiraEmail).join(', ') || null });
      const seg = ev.target.closest('[data-config] [data-segmentado]');
      if (!seg) return;
      const v = seg.dataset.valor, nomeSeg = seg.dataset.segmentado, f = form();
      if (nomeSeg === 'cfg-situacao') {
        if (v === 'fechado') { cfgProgramado = null; return salvarAjuste({ aberto: 0 }); }
        if (v === 'aberto') { cfgProgramado = null; return salvarAjuste({ aberto: 1, abre_em: null, fecha_em: null }); }
        cfgProgramado = f.id;
        return f.aberto ? desenharConfig(pagina.querySelector('[data-corpo]')) : salvarAjuste({ aberto: 1 });
      }
      if (nomeSeg === 'cfg-quando') return salvarAjuste({ avisar_quando: v });
      if (nomeSeg === 'cfg-funil-cria') return salvarAjuste({ funil_cria: v });
      if (nomeSeg === 'cfg-funil-quando') return salvarAjuste({ funil_quando: v });
      if (nomeSeg === 'cfg-guarda') {
        if (v === 'outro') { cfgOutro = true; return desenharConfig(pagina.querySelector('[data-corpo]')); }
        cfgOutro = false;
        return salvarAjuste({ guardar_meses: v === 'sempre' ? null : Number(v) });
      }
    });
  }

  // apaga de vez. Com respostas, mostra quantas são e pede o nome do formulário
  async function excluirFormulario(id) {
    if (F?.formulario.id === id && !(await salvar())) return toque(erroGravacao || 'Não foi possível salvar antes');
    const r0 = await api(v1(`formularios/${id}/painel`));
    if (r0.status !== 200) return toque(`Não foi possível abrir: ${erroDe(r0)}`);
    const f = r0.formulario, n = r0.guardadas || 0, tem = n > 0;
    const quantas = f.interno ? (n === 1 ? '1 preenchimento' : `${n} preenchimentos`) : n === 1 ? '1 resposta' : `${n} respostas`;
    const g = gaveta.abrir({ titulo: 'Excluir formulário?', texto: `“${f.nome}” será apagado de vez. Não dá para restaurar.`,
      corpo: `<form class="fx-form fx-campos">${tem ? `<p class="fx-p__apoio"><b>${n === 1 ? 'Vai junto' : 'Vão junto'} ${quantas}</b>, com os arquivos enviados. A conta inclui ${f.interno ? 'os que estão em andamento' : 'as começadas e não enviadas'}. Os PDFs já guardados em projetos e o que foi para o funil continuam.</p>
        <label class="fx-p__linha"><span class="fx-p__rot">Para confirmar, escreva o nome do formulário</span><input name="confirmar" autocomplete="off" placeholder="${esc(f.nome)}"></label>`
        : `<p class="fx-p__apoio">Ele não tem respostas.${f.acesso === 'publico' && f.publicado_numero ? ' O endereço deixa de abrir.' : ''}</p>`}${f.arquivado_em ? '' : '<p class="fx-p__apoio">Para só tirar do ar, use Arquivar: dá para voltar atrás.</p>'}
        <p class="fx-erro" data-erro role="alert" hidden></p></form>`,
      acoes: acao('Cancelar', { dados: { 'fechar-gaveta': '' } }) + acao('Excluir de vez', { principal: true, dados: { sim: '' }, desligada: tem }) });
    const fm = g.querySelector('form'), bt = g.querySelector('[data-sim]'), campo = fm.elements.confirmar;
    const erro = (t) => { const p = g.querySelector('[data-erro]'); p.textContent = t; p.hidden = !t; };
    campo?.addEventListener('input', () => { bt.disabled = campo.value.trim() !== f.nome.trim(); });
    (campo || g.querySelector('.ui-gaveta__acoes [data-fechar-gaveta]')).focus();
    const apagar = async () => {
      if (bt.disabled) return;
      bt.disabled = true; bt.textContent = 'Excluindo…'; erro('');
      const r = await api(v1(`formularios/${id}/excluir`), { method: 'POST', body: JSON.stringify({ versao: f.versao, confirmar: campo?.value || '' }) });
      if (r.status !== 200) {
        bt.disabled = false; bt.textContent = 'Excluir de vez';
        return erro(r.status === 409 ? 'Alguém mudou este formulário agora. Feche e tente de novo.' : r.erro === 'confirmar' ? 'Chegou uma resposta agora. Feche e abra de novo para conferir.' : `Não foi possível excluir: ${erroDe(r)}`);
      }
      clearTimeout(salvarDepois); sujo = false;
      if (L) { L.todos = L.todos.filter((x) => x.id !== id); L.itens = L.itens.filter((x) => x.id !== id); gravarLista(); if (!L.todos.some((x) => x.arquivado_em)) verArquivados = false; }
      apagarCopia(`formularios:${id}`);
      gaveta.fechar(true); toque('Formulário excluído');
      if (F?.formulario.id === id) location.hash = '#/formularios'; else desenharLista();
    };
    bt.addEventListener('click', apagar);
    fm.addEventListener('submit', (ev) => { ev.preventDefault(); apagar(); });
  }

  async function arquivar() {
    const f = form();
    const g = gaveta.abrir({ titulo: 'Arquivar formulário?', texto: f.interno ? 'Ele deixa de aparecer em Documentos para começar um novo. O que já foi preenchido continua lá, e o formulário pode ser restaurado.' : 'A página sai do ar e os links de cliente deixam de abrir. As respostas continuam guardadas e o formulário pode ser restaurado.',
      acoes: '<button type="button" class="ui-acao" data-fechar-gaveta>Cancelar</button><button type="button" class="ui-acao is-principal" data-sim>Arquivar</button>' });
    g.querySelector('[data-sim]').addEventListener('click', async () => {
      const r = await api(v1(`formularios/${f.id}/arquivar`), { method: 'POST', body: JSON.stringify({ versao: f.versao }) });
      if (r.status !== 200) return toque(erroDe(r));
      gaveta.fechar(true); sujo = false; toque('Formulário arquivado'); location.hash = '#/formularios';
    });
  }

  // ================================================================ eventos

  const campoDe = (el) => campos.find((c) => c._k === el?.closest('.fx-q')?.dataset.k);
  const selecionada = () => campos.find((c) => c._k === selecionado);

  function ligarEventos() {
    pagina.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-fx]');
      if (b) {
        const q = b.dataset.fx;
        if (q === 'novo') return gavetaNovo();
        if (q === 'grupos') return gavetaGrupos();
        if (q === 'grupo' && b.dataset.id) { ev.preventDefault(); ev.stopPropagation(); return menuGrupo(b, b.dataset.id); }
        if (q === 'copiar-link' && b.dataset.url) { ev.preventDefault(); ev.stopPropagation(); return copiar(b.dataset.url); }
        if (q === 'preencher' && b.dataset.url) { ev.preventDefault(); ev.stopPropagation(); location.hash = b.dataset.url; return; }
        if (q === 'ver-pagina' && b.dataset.url) { ev.preventDefault(); ev.stopPropagation(); return window.open(b.dataset.url, '_blank', 'noopener'); }
        if (q === 'ver-previa' && b.dataset.id) { ev.preventDefault(); ev.stopPropagation(); return previaDe(b.dataset.id); }
        if (q === 'duplicar' && b.dataset.id) { ev.preventDefault(); ev.stopPropagation(); return gavetaDuplicar(b.dataset.id); }
        if (q === 'publicar') return publicar();
        if (q === 'previa') return abrirPrevia();
        if (q === 'csv') return baixarCsv();
        if (q === 'mais-respostas') {
          b.disabled = true; b.textContent = 'Carregando…';
          const inc = verResp === 'incompletas';
          try { await (inc ? lerIncompletas(true) : lerRespostas(true)); } catch (e) { b.disabled = false; b.textContent = 'Carregar mais'; return toque('Não foi possível carregar mais: ' + e.message); }
          return desenharRespostas(pagina.querySelector('[data-corpo]'));
        }
        if (q === 'novo-link') return gavetaLink();
        if (q === 'arquivar') return arquivar();
        if (q === 'excluir' && b.dataset.id) { ev.preventDefault(); ev.stopPropagation(); return excluirFormulario(b.dataset.id); }
        if (q === 'restaurar') {
          const r = await api(v1(`formularios/${form().id}/restaurar`), { method: 'POST', body: JSON.stringify({ versao: form().versao }) });
          if (r.status !== 200) return toque(r.status === 409 ? 'Já existe um formulário ativo com este endereço. Mude o endereço de um dos dois.' : erroDe(r));
          await lerFormulario(form().id); desenharForm(); return toque('Formulário restaurado');
        }
        return;
      }
      const segL = ev.target.closest('[data-segmentado="lista"]');
      if (segL) { verArquivados = segL.dataset.valor === 'arquivados'; return desenharLista(); }
      const segG = ev.target.closest('[data-segmentado="grupo"]');
      if (segG) { verGrupo = segG.dataset.valor; desenharLista(); pagina.querySelector(`[data-segmentado="grupo"][data-valor="${verGrupo}"]`)?.focus(); return; }
      const segR = ev.target.closest('[data-segmentado="respostas"]');
      if (segR) { verResp = segR.dataset.valor; if (verResp === 'incompletas') I = null; return desenharRespostas(pagina.querySelector('[data-corpo]')); }
      const seg = ev.target.closest('[data-segmentado="aba"]');
      if (seg) {
        if (sujo) salvar();
        aba = seg.dataset.valor;
        if (aba === 'respostas') { R = null; I = null; }
        desenharForm();
        return;
      }
      const fo = ev.target.closest('[data-fundo-op]');
      if (fo) {
        textos.fundo = fo.dataset.fundoOp;
        pagina.querySelector('[data-folha]')?.setAttribute('data-esquema', esquemaDe(textos.fundo));
        pagina.querySelectorAll('[data-fundo-op]').forEach((b) => b.setAttribute('aria-checked', String(b === fo)));
        return mudou();
      }
      const q = ev.target.closest('[data-q]');
      if (q) {
        const acaoQ = q.dataset.q;
        if (acaoQ === 'inserir') return menuTipos(q, Number(q.dataset.pos));
        if (acaoQ === 'fechar-painel') return selecionar(null);
        const c = campoDe(q) || selecionada();
        if (!c) return;
        const i = campos.indexOf(c);
        if (ePercepcao(c.tipo)) { if (c._k !== selecionado) selecionar(c._k); if (PE.clique(acaoQ, q, c)) return; }
        if (acaoQ === 'col-mais') {
          c.colunas = [...(c.colunas || []), { id: '', rotulo: '', tipo: 'texto', _nova: true }];
          mudou(); redesenharBloco(c); redesenharPainel();
          return pagina.querySelector(`.fx-q[data-k="${c._k}"] [data-col="${c.colunas.length - 1}"]`)?.focus();
        }
        if (acaoQ === 'lin-mais') {
          c.linhas = [...(c.linhas || []), ''];
          mudou(); redesenharBloco(c); redesenharPainel();
          return pagina.querySelector(`.fx-q[data-k="${c._k}"] [data-lin="${c.linhas.length - 1}"]`)?.focus();
        }
        if (acaoQ === 'lin-tirar') {
          c.linhas.splice(Number(q.dataset.linI), 1);
          if (!c.linhas.length) { delete c.linhas; delete c.acrescentar; }
          mudou(); redesenharBloco(c); redesenharPainel(); return;
        }
        if (acaoQ === 'col-tirar') {
          if ((c.colunas || []).length < 2) return;
          c.colunas.splice(Number(q.dataset.colI), 1);
          mudou(); redesenharBloco(c); redesenharPainel(); return;
        }
        if (acaoQ === 'op-mais') { c.opcoes = [...(c.opcoes || []), '']; mudou(); redesenharBloco(c); return focarOpcao(c, c.opcoes.length - 1); }
        if (acaoQ === 'op-tirar') {
          const j = Number(q.dataset.opI);
          c.opcoes.splice(j, 1);
          mudou(); redesenharBloco(c); redesenharDependentes(c); redesenharPainel();
          return focarOpcao(c, Math.max(0, j - 1));
        }
        if (acaoQ === 'subir') {
          if (c.tipo !== 'secao') return i > 0 && mover(c, campos[i - 1]);
          // passa a seção anterior inteira; antes da primeira, o que está solto no começo
          const ant = campos.slice(0, i).filter((x) => x.tipo === 'secao').pop();
          return i > 0 && mover(c, ant || campos[0]);
        }
        if (acaoQ === 'descer') {
          const prox = campos[i + grupoDe(c).length];
          return prox && mover(c, campos[campos.indexOf(prox) + (c.tipo === 'secao' ? grupoDe(prox).length : 1)] || null);
        }
        if (acaoQ === 'duplicar') {
          const g = grupoDe(c);
          const novos = new Map(g.map((x, n) => [x.id, `novo_${Date.now()}_${n}`]));
          const copias = g.map((x) => ({ ...JSON.parse(JSON.stringify(x)), id: novos.get(x.id), _novo: true, _k: chave() }));
          if (copias[0].rotulo) copias[0].rotulo += ' (cópia)';
          // dentro da seção copiada, as condições apontam para as cópias
          for (const x of copias) if (x.se && novos.has(x.se.campo)) x.se.campo = novos.get(x.se.campo);
          campos.splice(i + g.length, 0, ...copias);
          selecionado = copias[0]._k;
          mudou(); desenharPerguntas();
          return;
        }
        if (acaoQ === 'excluir') {
          const g = grupoDe(c);
          if (g.length > 1 && !q.dataset.so) {
            const n = g.length - 1;
            const gv = gaveta.abrir({ titulo: 'Excluir a seção?', texto: `Ela tem ${n} ${n === 1 ? 'item' : 'itens'}. Excluindo só o título, ${n === 1 ? 'ele passa' : 'eles passam'} para a seção anterior, se houver.`,
              acoes: `${acao('Só o título', { principal: true, dados: { so: 'titulo' } })}${acao('Título e perguntas', { dados: { so: 'tudo' } })}` });
            gv.addEventListener('click', (e) => { const o = e.target.closest('[data-so]'); if (!o) return; gaveta.fechar(true); q.dataset.so = o.dataset.so; q.click(); delete q.dataset.so; });
            return;
          }
          const saem = q.dataset.so === 'tudo' ? g : [c];
          campos = campos.filter((x) => !saem.includes(x));
          const dependentes = campos.filter((x) => saem.some((y) => y.id === x.se?.campo));
          for (const x of dependentes) delete x.se;
          if (dependentes.length) toque(`${dependentes.length === 1 ? 'Uma pergunta dependia' : `${dependentes.length} perguntas dependiam`} desta e agora aparece${dependentes.length === 1 ? '' : 'm'} sempre`);
          if (saem.some((y) => y.id === textos.confirmar_campo)) textos.confirmar_campo = '';
          selecionado = null;
          mudou(); desenharForm();
          toque(c.tipo === 'secao' ? 'Seção excluída' : 'Pergunta excluída');
          return;
        }
        return;
      }
      const blocoQ = ev.target.closest('.fx-q');
      if (blocoQ) { selecionar(blocoQ.dataset.k); return; }
      if (ev.target.closest('[data-folha]') && !ev.target.closest('input, textarea, button')) { selecionar(null); return; }
      const lk = ev.target.closest('[data-link]');
      if (lk) {
        if (lk.dataset.link === 'copiar') {
          const r = await api(v1(`formularios-links/${lk.dataset.id}/url`));
          if (r.status === 200) copiar(r.url); else toque(erroDe(r));
        }
        if (lk.dataset.link === 'ver') { aba = 'respostas'; R = null; abrirResposta = lk.dataset.rsp; desenharForm(); }
        if (lk.dataset.link === 'revogar' && !lk.dataset.certeza) {
          const g = gaveta.abrir({ titulo: 'Revogar o link?', texto: 'O link para de abrir na hora. A resposta que já existe fica guardada.',
            acoes: `${acao('Cancelar', { dados: { 'fechar-gaveta': '' } })}${acao('Revogar', { principal: true, dados: { sim: '' } })}` });
          g.querySelector('[data-sim]').addEventListener('click', () => { gaveta.fechar(true); lk.dataset.certeza = '1'; lk.click(); });
          return;
        }
        if (lk.dataset.link === 'revogar') {
          const atual = await api(v1(`formularios-links/${lk.dataset.id}`));
          if (atual.status !== 200) return toque(erroDe(atual));
          const r = await api(v1(`formularios-links/${lk.dataset.id}/arquivar`), { method: 'POST', body: JSON.stringify({ versao: atual.registro.versao }) });
          if (r.status !== 200) return toque(erroDe(r));
          toque('Link revogado'); await lerFormulario(form().id); desenharForm();
        }
        return;
      }
      const linhaR = ev.target.closest('[data-abre]');
      if (linhaR) fichaResposta(linhaR.dataset.abre);
    });

    pagina.addEventListener('focusin', (ev) => {
      const k = ev.target.closest('.fx-q')?.dataset.k;
      if (k && ev.target.matches('input, textarea')) selecionar(k);
    });

    pagina.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.target.matches('[data-abre]')) fichaResposta(ev.target.dataset.abre);
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's' && F) { ev.preventDefault(); salvar(); }
      // opções: Enter cria a próxima logo abaixo; Backspace numa vazia apaga e volta para a anterior
      if (ev.target.dataset?.op !== undefined && (ev.key === 'Enter' || (ev.key === 'Backspace' && ev.target.value === ''))) {
        const c = campoDe(ev.target);
        const j = Number(ev.target.dataset.op);
        if (!c) return;
        ev.preventDefault();
        if (ev.key === 'Enter') {
          c.opcoes.splice(j + 1, 0, '');
          mudou(); redesenharBloco(c); redesenharPainel();
          return focarOpcao(c, j + 1);
        }
        if (c.opcoes.length > 1) {
          c.opcoes.splice(j, 1);
          mudou(); redesenharBloco(c); redesenharDependentes(c); redesenharPainel();
          return focarOpcao(c, Math.max(0, j - 1), true);
        }
        return;
      }
      // textos de uma linha (título, pergunta, explicação): quebram na tela, mas Enter não cria linha nova
      if (ev.key === 'Enter' && ev.target.matches('.fx-folha__titulo')) { ev.preventDefault(); return pagina.querySelector('.fx-folha__abertura')?.focus(); }
      // Enter no rótulo vai para a explicação; na explicação, para a próxima pergunta
      if (ev.key === 'Enter' && ev.target.matches('.fx-q input, .fx-q .fx-linha')) {
        ev.preventDefault();
        const campos_ = [...pagina.querySelectorAll('.fx-q input, .fx-q textarea')];
        campos_[campos_.indexOf(ev.target) + 1]?.focus();
      }
    });

    // colar uma lista numa opção cria uma opção por linha
    pagina.addEventListener('paste', (ev) => {
      const t = ev.target;
      if (t.dataset?.op === undefined) return;
      const linhas = (ev.clipboardData?.getData('text') || '').split(/\r?\n/).map((x) => x.replace(/^\s*[-•*·\d.)]+\s+/, '').trim()).filter(Boolean);
      if (linhas.length < 2) return;
      ev.preventDefault();
      const c = campoDe(t);
      const j = Number(t.dataset.op);
      const antes = t.value.slice(0, t.selectionStart).trim();
      c.opcoes.splice(j, 1, ...(antes ? [antes + ' ' + linhas[0], ...linhas.slice(1)] : linhas));
      mudou(); redesenharBloco(c); redesenharPainel();
      focarOpcao(c, j + linhas.length - 1, true);
    });

    pagina.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.closest('[data-config]')) return;
      // texto de uma linha: quebra de linha colada vira espaço
      if (t.matches('.fx-linha') && /[\r\n]/.test(t.value)) {
        const pos = t.selectionStart;
        t.value = t.value.replace(/\s*[\r\n]+\s*/g, ' ');
        t.setSelectionRange(Math.min(pos, t.value.length), Math.min(pos, t.value.length));
      }
      if (t.matches('textarea')) ajustarAltura(t);
      if ((t.dataset.pc || t.dataset.pp) && PE.entrada(t, campoDe(t) || selecionada())) return;
      if (t.dataset.texto) { textos[t.dataset.texto] = t.value; return mudou(); }
      if (t.dataset.op !== undefined) {
        const c = campoDe(t);
        if (!c) return;
        const j = Number(t.dataset.op);
        const antes = (c.opcoes[j] || '').trim();
        c.opcoes[j] = t.value;
        // quem dependia desta opção acompanha o nome novo
        const agora = t.value.trim();
        if (antes && agora) for (const x of campos) {
          if (x.se?.campo !== c.id || typeof x.se.valor === 'boolean') continue;
          x.se.valor = Array.isArray(x.se.valor) ? x.se.valor.map((v) => (v === antes ? agora : v)) : x.se.valor === antes ? agora : x.se.valor;
        }
        redesenharDependentes(c);
        return mudou();
      }
      if (t.dataset.campo) {
        const c = campoDe(t);
        if (!c) return;
        if (t.value.trim()) c[t.dataset.campo] = t.value; else delete c[t.dataset.campo];
        return mudou();
      }
      if (t.dataset.p === 'unidade') {
        const c = selecionada();
        if (!c) return;
        if (t.value.trim()) c.unidade = t.value.trim(); else delete c.unidade;
        mudou(); redesenharBloco(c); return;
      }
      if (t.dataset.lin !== undefined) {
        const c = campoDe(t);
        if (!c?.linhas) return;
        c.linhas[Number(t.dataset.lin)] = t.value;
        return mudou();
      }
      if (t.dataset.col !== undefined) {
        const c = campoDe(t);
        if (!c) return;
        const k = c.colunas[Number(t.dataset.col)];
        k.rotulo = t.value;
        if (k._nova || !k.id) { k.id = idColuna(c, t.value, k); }
        mudou(); redesenharPainelSe(c); return;
      }
      if (t.dataset.p && !['tipo', 'obrig', 'multipla', 'acrescentar', 'formato', 'fonte', 'casas', 'unidade'].includes(t.dataset.p)) {
        const c = selecionada();
        if (!c) return;
        const k = t.dataset.p;
        if (k === 'tipos_arquivo') { const l = t.value.split(/[,\s]+/).map((x) => x.replace(/^\./, '').toLowerCase()).filter(Boolean); if (l.length) c.tipos_arquivo = l; else delete c.tipos_arquivo; }
        else if (t.value === '') delete c[k]; else c[k] = Number(t.value);
        mudou();
        redesenharBloco(c);
      }
    });

    pagina.addEventListener('change', (ev) => {
      const t = ev.target;
      if (t.closest('[data-config]')) return;
      if (t.dataset.pg) { textos[t.dataset.pg] = t.value; return mudou(); }
      if ((t.dataset.pc || t.dataset.pp) && PE.mudanca(t, campoDe(t) || selecionada())) return;
      const c = selecionada();
      if (!c) return;
      if (t.dataset.p === 'tipo') { trocarTipo(c, t.value); mudou(); desenharPerguntas(); return; }
      if (['formato', 'fonte', 'casas'].includes(t.dataset.p)) {
        const k = t.dataset.p;
        if (t.value === '' || (k === 'formato' && t.value === 'livre')) delete c[k]; else c[k] = k === 'casas' ? Number(t.value) : t.value;
        if (k === 'fonte') { const nomeFonte = Object.fromEntries(FONTES)[t.value]; if (!c.rotulo || Object.values(Object.fromEntries(FONTES)).concat(['Projeto', 'Cliente', 'Data']).includes(c.rotulo)) c.rotulo = nomeFonte.replace(/^Nome do /, '').replace(/^./, (x) => x.toUpperCase()); }
        mudou(); redesenharBloco(c); return;
      }
      if (t.dataset.colt !== undefined || t.dataset.colo !== undefined) {
        const k = c.colunas[Number(t.dataset.colt ?? t.dataset.colo)];
        if (t.dataset.colt !== undefined) k.tipo = t.value;
        else if (t.checked) k.obrig = true; else delete k.obrig;
        return mudou();
      }
      if (t.dataset.p === 'obrig' || t.dataset.p === 'multipla' || t.dataset.p === 'acrescentar') {
        if (t.checked) c[t.dataset.p] = true; else delete c[t.dataset.p];
        mudou(); redesenharBloco(c); if (t.dataset.p === 'acrescentar') redesenharPainel(); return;
      }
      if (t.dataset.semodo && c.se) {
        if (t.dataset.semodo === 'e') c.se.todas = true; else delete c.se.todas;
        mudou(); redesenharBloco(c); redesenharPainel(); return;
      }
      if (t.dataset.sev !== undefined && c.se) {
        // várias opções = "ou"; nenhuma marcada = aparece sempre
        const marcadas = [...pagina.querySelectorAll('[data-sev]:checked')].map((x) => x.dataset.sev);
        // sem nenhuma marcada, a condição fica só na tela (a pergunta aparece sempre até marcar uma)
        c.se = { campo: c.se.campo, valor: marcadas.length === 1 ? marcadas[0] : marcadas, ...(c.se.todas && marcadas.length > 1 ? { todas: true } : {}) };
        mudou(); redesenharBloco(c); redesenharPainel(); return;
      }
      if (t.dataset.se) {
        const sc = pagina.querySelector('[data-se="campo"]');
        if (!sc.value) delete c.se;
        else {
          const alvo = campos.find((x) => x.id === sc.value);
          const padrao = (alvo?.opcoes || []).map((o) => o.trim()).find(Boolean) || '__marcado';
          const val = t.dataset.se === 'valor' ? t.value : padrao;
          c.se = { campo: sc.value, valor: val === '__marcado' ? true : val };
        }
        mudou(); redesenharBloco(c); redesenharPainel();
      }
    });

    // arrastar pela alça para mudar a ordem
    let arrastando = null;
    pagina.addEventListener('dragstart', (ev) => {
      const alca = ev.target.closest?.('.fx-q__alca');
      if (!alca) return;
      arrastando = campoDe(alca);
      ev.dataTransfer.effectAllowed = 'move';
      ev.dataTransfer.setData('text/plain', arrastando?._k || '');
      const el = alca.closest('.fx-q');
      ev.dataTransfer.setDragImage(el, 20, 20);
      requestAnimationFrame(() => el.classList.add('is-arrastando'));
    });
    pagina.addEventListener('dragover', (ev) => {
      if (!arrastando) return;
      const alvo = ev.target.closest('.fx-q');
      if (!alvo) return;
      ev.preventDefault();
      const r = alvo.getBoundingClientRect();
      const antes = ev.clientY < r.top + r.height / 2;
      pagina.querySelectorAll('.fx-q.is-antes, .fx-q.is-depois').forEach((x) => x.classList.remove('is-antes', 'is-depois'));
      alvo.classList.add(antes ? 'is-antes' : 'is-depois');
    });
    pagina.addEventListener('drop', (ev) => {
      if (!arrastando) return;
      const alvo = ev.target.closest('.fx-q');
      ev.preventDefault();
      if (alvo) {
        const c = campos.find((x) => x._k === alvo.dataset.k);
        const antes = alvo.classList.contains('is-antes');
        mover(arrastando, antes ? c : campos[campos.indexOf(c) + 1] || null);
      }
      arrastando = null;
    });
    pagina.addEventListener('dragend', () => {
      arrastando = null;
      pagina.querySelectorAll('.is-arrastando, .is-antes, .is-depois').forEach((x) => x.classList.remove('is-arrastando', 'is-antes', 'is-depois'));
    });

    PE.ligar(pagina);
    ligarConfig();
  }

  // ================================================================ entrada

  return {
    async ligar(el) {
      const [, sub, id] = (location.hash.match(/^#\/formularios(?:\/([^/?]+))?(?:\/([^/?]+))?/) || []);
      const mesmo = pagina && F && sub === F.formulario.id;
      if (sujo && F && !mesmo) await salvar(); // grava o que ficou pendente antes de trocar de formulário
      fecharMenu();
      pagina = el;
      ligarEventos();
      if (sub === 'r' && id) {
        // endereço dos e-mails: descobre o formulário da resposta
        const r = await api(v1(`registros/${id}`));
        if (r.status !== 200) { pagina.innerHTML = '<p class="u-apoio">Resposta não encontrada.</p>'; return; }
        if (r.registro.interna) { location.replace(`#/documentos/${id}`); return; }
        history.replaceState(null, '', `#/formularios/${r.registro.formulario_id}`);
        aba = 'respostas'; R = null; abrirResposta = id; F = null; sujo = false;
        desenharForm();
        try { await lerFormulario(r.registro.formulario_id); } catch (e) { desenharForm(e.message); return; }
        desenharForm();
        return;
      }
      if (sub) {
        // os grupos, para Configurações, mesmo quando se entra direto num formulário
        L ||= lerCopia('formularios:lista');
        if (!L?.grupos) lerLista().catch(() => {});
        if (!mesmo) {
          F = null; R = null; I = null; verResp = 'enviadas'; sujo = false; campos = []; aba = 'perguntas'; selecionado = null; erroGravacao = '';
          const copia = lerCopia(`formularios:${sub}`);
          if (copia?.formulario) aplicarPainel(copia);
        }
        desenharForm();
        const antes = F && JSON.stringify(F);
        try { await lerFormulario(sub); } catch (e) { if (!F) desenharForm(e.message); else toque('Sem conexão: mostrando a última cópia'); return; }
        // só redesenha se mudou e se a pessoa ainda não começou a mexer (para não perder o foco no meio da escrita)
        if (!antes || (JSON.stringify(F) !== antes && !sujo)) desenharForm(); else atualizarTopo();
        return;
      }
      F = null; sujo = false;
      L ||= lerCopia('formularios:lista');
      desenharLista();
      const antesL = L && JSON.stringify(L);
      try { await lerLista(); if (JSON.stringify(L) !== antesL) desenharLista(); } catch (e) { if (!L) desenharLista(e.message); }
    },
  };
}
