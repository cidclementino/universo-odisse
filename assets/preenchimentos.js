// Preenchimento de um formulário do estúdio (#/documentos/novo-formulario/<frm_id> · #/documentos/rsp_…).
//
// O modelo é montado em Estúdio › Formulários, com o acesso Estúdio; aqui ele se preenche. Salva sozinho enquanto se escreve e
// espera o tempo que for; Finalizar confere as obrigatórias, trava, gera o PDF e manda o e-mail a quem está nos Avisos do modelo.
// Reabrir libera a edição; finalizar de novo gera a versão seguinte do PDF.
// As perguntas são desenhadas pelo módulo da página pública (f.odisse.com.br/assets/campos.js), com o CSS dela, dentro de um shadow
// root: o mesmo desenho e as mesmas regras, sem que um CSS alcance o outro. Rotas: worker/dados/preenchimentos.js.

import { acao, icone, gaveta, toque } from '../base/v2/componentes.js';
import { imagemGuardada } from './memoria.js';
import { gravador, ESTADOS, lerProjetos, nomeArquivo } from './emissor-comum.js';

const PAGINA = 'https://f.odisse.com.br/assets/';
const FOLHAS = ['https://marca.odisse.com.br/v1/marca.css', PAGINA + 'formulario.css'];
// a folha dentro do Universo; finalizada, some o que só serve para escrever
const CSS_FOLHA = `:host { display: block; } .fo-tela { padding: 56px 48px 64px; box-sizing: border-box; border-radius: 10px; min-height: 420px; }
  .fo-tela:not(.is-pronta) { visibility: hidden; }
  .is-travada :is(.fo-botao, .fo-tirar, .fo-obrig, .fo-assinatura__quadro, .fo-assinatura__pe) { display: none; }
  .is-travada ::placeholder { color: transparent; }
  @media (max-width: 640px) { .fo-tela { padding: 32px 22px 40px; } }`;
const QUEM = 'universo:quem-preenche'; // o último escolhido neste navegador
const lembrado = () => { try { return localStorage.getItem(QUEM) || ''; } catch { return ''; } };
const erroDe = (r) => r.detalhe || r.erro || r.error || (r.status ? `erro ${r.status}` : 'sem conexão');

export async function abrir(raiz, ctx, { id, modelo }) {
  const { api } = ctx;
  const [d, projetos, pagina] = await Promise.all([
    api(`/api/v1/preenchimentos/${id || 'modelo/' + encodeURIComponent(modelo || '')}`).catch((e) => ({ status: 0, erro: e.message })),
    lerProjetos(api), import(PAGINA + 'campos.js'),
  ]);
  if (d.status !== 200) throw new Error(erroDe(d));
  return editar(raiz, ctx, d, projetos, pagina);
}

function editar(raiz, ctx, d, projetos, { el, paragrafos, montarCampos, SO_EXIBICAO }) {
  const { esc, api, apiBinario } = ctx;
  const { formulario: F, equipe } = d;
  const reg = d.registro || { estado: 'rascunho', titulo: '', projeto_id: null, dados: {}, formulario_id: F.id,
    responsavel_id: equipe.some((e) => e.id === lembrado()) ? lembrado() : null };
  let M = { titulo: reg.titulo || '', projeto_id: reg.projeto_id || null, responsavel_id: reg.responsavel_id || null };
  const pronto = reg.estado === 'enviada';
  let campos = null, ocupado = false;

  const G = gravador({ api, tabela: 'preenchimentos', reg,
    ler: () => ({ ...(G.reg.id ? {} : { formulario_id: F.id }), ...M, dados: campos.valores() }),
    aoEstado: (e, x) => { const s = $('[data-estado]'); if (!s) return; s.textContent = e === 'salvo' ? `Salvo às ${x}` : ESTADOS[e]; s.classList.toggle('is-erro', e === 'erro' || e === 'conflito'); s.title = e === 'erro' ? x : ''; },
    aoCriar: (r) => { if (location.hash.startsWith('#/documentos/novo-formulario')) history.replaceState(null, '', '#/documentos/' + r.id); lateral(); } });

  raiz.innerHTML = `<div class="em em--form">
    <header class="em-barra"><div><a class="em-volta" href="#/documentos">${icone('anterior', 14)}Documentos</a><span class="em-estado" data-estado role="status"></span></div>
      <div class="em-nome"><span>Formulário</span><b data-titulo></b></div><div class="em-acoes" data-acoes></div></header>
    <div class="em-corpo em-corpo--doc"><div class="em-mesa"><div class="em-ficha" data-ficha></div></div>
      <aside class="em-lado" aria-label="Dados do preenchimento" data-lado></aside></div></div>`;
  const $ = (s) => raiz.querySelector(s);

  // ------------------------------------------------------------ a folha
  const sombra = $('[data-ficha]').attachShadow({ mode: 'open' });
  const links = FOLHAS.map((href) => Object.assign(document.createElement('link'), { rel: 'stylesheet', href }));
  const prontas = Promise.all(links.map((l) => new Promise((ok) => { l.onload = ok; l.onerror = ok; })));
  // o dado que vem do projeto acompanha a escolha ao lado; a data é a de quando se finaliza
  const nomeProjeto = () => projetos.find((p) => p.id === M.projeto_id)?.nome;
  const autos = F.campos.filter((c) => c.tipo === 'automatico');
  const valorAuto = (c) => (pronto ? reg.dados[c.id] : c.fonte === 'projeto' ? nomeProjeto() : d.automaticos[c.id]) || (c.fonte === 'projeto' ? 'Escolha o projeto ao lado' : '—');
  campos = montarCampos(F.campos, reg.dados || {}, {
    automaticos: Object.fromEntries(autos.map((c) => [c.id, valorAuto(c)])),
    arquivosIniciais: (d.arquivos || []).map((a) => ({ id: a.id, nome: a.nome_original, tamanho: a.tamanho })),
    imagem: (id_, v) => imagemGuardada(`arq:${id_}-${v}`, () => apiBinario(`/api/v1/arquivos/${id_}/conteudo?variante=${v}`)),
    mudou: () => { campos.aplicarCondicoes(); if (pronto) return; G.mudou(); andamento(); },
    enviarArquivo: async (campo, arq, aoProgredir) => {
      await G.garantir();
      const r = await apiBinario(`/api/v1/preenchimentos/${G.reg.id}/arquivos/${campo}?nome=${encodeURIComponent(arq.name)}`, { method: 'PUT', body: arq, headers: { 'Content-Type': arq.type || 'application/octet-stream' } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(erroDe({ ...j, status: r.status }));
      aoProgredir?.(1);
      return j;
    },
  });
  const tela = el('div', { class: `fo-tela${pronto ? ' is-travada' : ''}`, 'data-esquema': F.fundo === 'azul' ? 'azul' : 'branco', 'data-estilo': 'corpo' },
    el('section', { class: 'fo-abertura' }, el('h1', {}, F.titulo), ...(F.descricao ? paragrafos(F.descricao, 'introducao') : [])),
    el('form', { novalidate: true, inert: pronto, onsubmit: (ev) => ev.preventDefault() }, campos.no));
  sombra.append(...links, Object.assign(document.createElement('style'), { textContent: CSS_FOLHA }), tela);
  prontas.then(() => { tela.classList.add('is-pronta'); andamento(); });

  // ------------------------------------------------------------ ao lado
  const blocoDe = (id) => tela.querySelector(`[data-campo="${CSS.escape(id)}"]`);
  const vazio = (v) => v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && !v.length) || (typeof v === 'object' && ('nome' in v || 'arquivo' in v) && !v.nome && !v.arquivo);
  // por seção, quantas das perguntas que aparecem já têm resposta
  function contar() {
    const v = campos.valores();
    const partes = []; let p = { id: null, rotulo: '', feitas: 0, total: 0 };
    partes.push(p);
    for (const c of F.campos) {
      if (blocoDe(c.id)?.hidden) continue;
      if (c.tipo === 'secao') { p = { id: c.id, rotulo: c.rotulo, feitas: 0, total: 0 }; partes.push(p); continue; }
      if (SO_EXIBICAO.includes(c.tipo)) continue;
      p.total++; if (!vazio(v[c.id])) p.feitas++;
    }
    return partes.filter((x) => x.id || x.total);
  }
  function andamento() {
    const c = $('[data-andamento]');
    if (!c) return;
    const partes = contar(), com = partes.some((x) => x.id);
    const soma = partes.reduce((s, x) => [s[0] + x.feitas, s[1] + x.total], [0, 0]);
    c.innerHTML = `<div class="em-sec__cab"><h2>${com ? 'Seções' : 'Andamento'}</h2><small>${soma[0]} de ${soma[1]}</small></div>`
      + (com ? `<div class="em-partes">${partes.map((x) => `<button type="button" data-ir="${esc(x.id || '')}"><span>${esc(x.rotulo || 'Início')}</span><small>${x.total ? `${x.feitas} de ${x.total}` : ''}</small></button>`).join('')}</div>` : '');
  }
  const opcoes = (l, v, nada) => `<option value="">${nada}</option>${l.map((x) => `<option value="${esc(x.id)}"${x.id === v ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}`;
  function lateral() {
    const trava = pronto ? ' disabled' : '';
    $('[data-titulo]').textContent = M.titulo || F.nome;
    const l = $('[data-lado]');
    l.innerHTML = `<section class="em-sec"><div class="em-sec__cab"><h2>Preenchimento</h2><small>${pronto ? 'Finalizado' : 'Em preenchimento'}</small></div>
        <label class="em-campo">Nome<input data-m="titulo" value="${esc(M.titulo)}" maxlength="200" placeholder="${esc(F.nome)}"${trava}></label>
        <label class="em-campo">Projeto<select data-m="projeto_id"${trava}>${opcoes(projetos, M.projeto_id, 'Nenhum')}</select></label>
        <label class="em-campo">Quem preenche<select data-m="responsavel_id"${trava}>${opcoes(equipe, M.responsavel_id, 'Escolher')}</select></label></section>
      <section class="em-sec" data-andamento></section>
      ${pronto && d.arquivos?.length ? `<section class="em-sec"><div class="em-sec__cab"><h2>Arquivos</h2><small>${d.arquivos.length}</small></div>
        <div class="em-partes">${d.arquivos.map((a) => `<button type="button" data-arq="${esc(a.id)}"><span>${esc(a.nome_original)}</span><small>Abrir</small></button>`).join('')}</div></section>` : ''}
      <p class="u-apoio em-nota">${pronto ? 'Para mudar algo, reabra. Ao finalizar de novo sai outra versão do PDF, e a anterior fica guardada.'
        : `Salva sozinho, e pode ficar para depois. Finalizar confere as obrigatórias, gera o PDF e ${d.avisa === 0 ? 'guarda no Universo' : 'manda por e-mail'}.`}</p>
      ${G.reg.id ? '<button type="button" class="em-fraco" data-f="arquivar">Excluir preenchimento</button>' : ''}`;
    andamento();
  }
  function barra() {
    $('[data-acoes]').innerHTML = pronto
      ? `${acao('Reabrir', { dados: { f: 'reabrir' } })}${acao(G.reg.pdf_arquivo_id ? 'Abrir PDF' : 'Gerar PDF', { principal: true, dados: { f: G.reg.pdf_arquivo_id ? 'abrir-pdf' : 'gerar-pdf' } })}`
      : `${acao('Salvar e sair', { dados: { f: 'sair' } })}${acao('Finalizar', { principal: true, dados: { f: 'finalizar' } })}`;
  }

  raiz.addEventListener('input', (ev) => {
    const k = ev.target.dataset?.m;
    if (!k) return;
    M = { ...M, [k]: ev.target.value || (k === 'titulo' ? '' : null) };
    if (k === 'titulo') $('[data-titulo]').textContent = M.titulo || F.nome;
    if (k === 'responsavel_id') { try { localStorage.setItem(QUEM, M.responsavel_id || ''); } catch { /* sem lembrança */ } }
    if (k === 'projeto_id') for (const c of autos) { const v = blocoDe(c.id)?.querySelector('.fo-valor'); if (v) v.textContent = valorAuto(c); }
    G.mudou();
  });

  // ------------------------------------------------------------ ações
  const reabrirTela = () => { if (location.hash === '#/documentos/' + G.reg.id && raiz.isConnected) ctx.recarregar(); };
  const acionar = async (rota, corpo = {}) => {
    const r = await api(`/api/v1/preenchimentos/${G.reg.id}/${rota}`, { method: 'POST', body: JSON.stringify({ versao: G.reg.versao, ...corpo }) }).catch((e) => ({ status: 0, erro: e.message }));
    if (r.status !== 200) throw Object.assign(new Error(r.erro === 'conflito' ? 'Este formulário foi mudado em outro lugar. Recarregue a página.' : erroDe(r)), { erros: r.erros });
    G.trocar(r.registro);
    return r;
  };
  const abrirArquivo = async (id) => {
    const aba = window.open('', '_blank');
    const r = await apiBinario(`/api/v1/arquivos/${id}/conteudo`).catch(() => null);
    if (!r?.ok) { aba?.close(); return toque('Não foi possível abrir o arquivo'); }
    const u = URL.createObjectURL(await r.blob());
    if (aba) aba.location.replace(u); else window.open(u, '_blank');
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  };
  async function gerarPdf() {
    const c = await api(`/api/v1/preenchimentos/${G.reg.id}/pdf`);
    if (c.status !== 200) throw new Error(erroDe(c));
    const arqs = await api(`/api/v1/preenchimentos/${G.reg.id}`);
    const { montarPdfResposta, subirPdf } = await import('./formularios-pdf.js');
    const versao = (G.reg.pdf_versao || 0) + 1;
    const { blob, sha256 } = await montarPdfResposta({ r: { ...G.reg, arquivos: arqs.arquivos || [] }, campos: F.campos, ctx: c, versao,
      lerArquivo: async (id) => { const x = await apiBinario(`/api/v1/arquivos/${id}/conteudo`); if (!x.ok) throw new Error('arquivo'); return x.blob(); } });
    const nome = nomeArquivo(F.nome, G.reg.titulo !== F.nome && G.reg.titulo, c.projeto?.nome, versao > 1 && `v${versao}`);
    const r = await acionar('pdf', { arquivo_id: await subirPdf({ api, apiBinario, blob, sha256, nome, dono: G.reg.id }) });
    return r.aviso.enviados.length ? 'PDF enviado por e-mail' : r.aviso.falhas.length ? 'o e-mail não saiu agora e será tentado de novo amanhã'
      : r.aviso.no_resumo ? 'o aviso vai no resumo diário' : r.aviso.sem_destino ? 'PDF guardado; nenhum e-mail cadastrado em Avisos, no modelo' : 'PDF guardado';
  }
  // a assinatura só desenhada sobe agora, e a resposta passa a apontar para ela
  async function levarAssinatura() {
    const antes = JSON.stringify(campos.valores());
    await campos.prepararEnvio();
    if (JSON.stringify(campos.valores()) !== antes) G.mudou();
  }
  async function finalizar() {
    if (!campos.conferir()) return toque('Faltam respostas: veja o que está marcado');
    await levarAssinatura();
    await G.garantir();
    try { await acionar('finalizar', { ...M, dados: campos.valores() }); }
    catch (e) { const sobra = campos.mostrarErros(e.erros); throw e.erros && !sobra.length ? new Error('confira o que está marcado') : e; }
    await terminar('Finalizado');
  }
  async function terminar(feito) {
    let msg;
    $('[data-estado]').textContent = 'Gerando o PDF…';
    try { msg = `${feito}: ${await gerarPdf()}`; } catch (e) { console.warn('PDF', e); msg = `${feito}, mas o PDF não saiu (${e.message}). Use “Gerar PDF”.`; }
    toque(msg);
    reabrirTela();
  }
  const ACOES = {
    async sair() { await levarAssinatura(); if (G.sujo || G.reg.id) await G.agora(); location.hash = '#/documentos'; },
    finalizar,
    'gerar-pdf': () => terminar('Pronto'),
    'abrir-pdf': () => abrirArquivo(G.reg.pdf_arquivo_id),
    async reabrir() { await acionar('reabrir'); reabrirTela(); },
    arquivar() {
      const g = gaveta.abrir({ titulo: 'Excluir este preenchimento?', texto: 'Ele sai de Documentos, com as respostas. O modelo continua em Formulários.',
        acoes: `${acao('Cancelar', { dados: { 'fechar-gaveta': '' } })}${acao('Excluir', { principal: true, dados: { sim: '' } })}` });
      g.querySelector('[data-sim]').addEventListener('click', async () => {
        try { if (!pronto) await G.agora(); await acionar('arquivar'); G.parar(); gaveta.fechar(true); toque('Preenchimento excluído'); location.hash = '#/documentos'; } catch (e) { toque('Não foi possível excluir: ' + e.message); }
      });
    },
  };
  raiz.addEventListener('click', async (ev) => {
    const ir = ev.target.closest('[data-ir]');
    if (ir) { (ir.dataset.ir ? blocoDe(ir.dataset.ir) : tela).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    const a = ev.target.closest('[data-arq]');
    if (a) return abrirArquivo(a.dataset.arq);
    const b = ev.target.closest('[data-f]');
    if (!b || ocupado) return;
    ocupado = true; $('.em').classList.add('is-ocupado');
    try { await ACOES[b.dataset.f](); } catch (e) { toque('Não deu certo: ' + e.message); }
    ocupado = false; $('.em')?.classList.remove('is-ocupado');
  });
  raiz.addEventListener('keydown', (ev) => { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); if (!pronto) G.agora().catch(() => {}); } });

  lateral(); barra();
  return {
    sujo: () => !pronto && G.sujo,
    // saiu por outro caminho: a assinatura só desenhada também vai
    sair: async () => { if (pronto || G.parado || ocupado) return; try { await levarAssinatura(); await G.agora(); } catch (e) { console.warn('preenchimento', e); } },
  };
}
