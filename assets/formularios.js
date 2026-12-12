// Estúdio › Formulários (#/formularios): o editor dos formulários do Odisse (substitui o Zite).
//
//   #/formularios             lista: os formulários, o que está no ar e as respostas novas
//   #/formularios/<frm_id>    um formulário: Perguntas · Respostas · Links (só de cliente) · Configurações
//   #/formularios/r/<rsp_id>  abre a resposta (é o endereço dos e-mails de aviso)
//
// Regras e rotas no servidor: worker/dados/formularios.js e dados/DECISOES.md › Formulários. A página pública
// é f.odisse.com.br (repo formularios-odisse). O que se edita aqui é o rascunho; "Publicar" grava o retrato que a
// página mostra, e cada resposta fica com o retrato que respondeu.

import { cabecalho, numeros, segmentado, secao, lista, bandeja, nome, etiqueta, quando, gaveta, toque, icone } from '../base/v2/componentes.js';

const PUBLICA = 'https://f.odisse.com.br';
const TIPOS = [
  ['texto', 'Texto curto'], ['texto_longo', 'Texto longo'], ['email', 'E-mail'], ['telefone', 'Telefone'],
  ['escolha', 'Escolha'], ['marcar', 'Caixas de marcar'], ['data', 'Data'], ['numero', 'Número'], ['link', 'Link'],
  ['arquivo', 'Arquivo'], ['consentimento', 'Consentimento (LGPD)'], ['secao', 'Seção (título)'], ['paragrafo', 'Parágrafo de texto'],
  ['tabela', 'Lista de itens'], ['pessoas', 'Lista de pessoas'], ['assinatura', 'Assinatura (nome digitado)'],
];
const NOME_TIPO = Object.fromEntries(TIPOS);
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

export function criarFormularios({ esc, api, apiBinario }) {
  let pagina = null;
  let L = null;          // lista: { itens, novas: { frm_id: n } }
  let F = null;          // formulário aberto: o painel (formulario, pendente, publicacao, situacao, url, contagem, links)
  let campos = [];       // rascunho das perguntas, editado aqui
  let sujo = false;      // perguntas ou textos da página mudaram e não foram salvos
  let aba = 'perguntas';
  let R = null;          // respostas: { itens, campos }
  let abrirResposta = null;

  const v1 = (c) => '/api/v1/' + c;
  const erroDe = (r) => r.erro || r.error || `erro ${r.status}`;
  const avisarSaida = (ev) => { if (sujo) { ev.preventDefault(); ev.returnValue = ''; } };
  window.addEventListener('beforeunload', avisarSaida);

  // ================================================================ lista

  async function lerLista() {
    const [a, b] = await Promise.all([api(v1('formularios?limite=200')), api(v1('formularios/novidades'))]);
    if (a.status !== 200) throw new Error(erroDe(a));
    L = { itens: a.itens, novas: Object.fromEntries((b.itens || []).map((x) => [x.formulario_id, x.novas])) };
  }

  function situacaoDe(f) {
    if (!f.publicado_numero) return ['Não publicado', ''];
    if (f.acesso === 'cliente') return ['Por link', 'ok'];
    if (!f.aberto) return ['Fechado', ''];
    if (f.fecha_em && new Date(f.fecha_em) < new Date()) return ['Encerrado', ''];
    if (f.abre_em && new Date(f.abre_em) > new Date()) return [`Abre ${dia(f.abre_em)}`, 'atencao'];
    return ['No ar', 'ok'];
  }

  function desenharLista(erro) {
    const lado = `<button type="button" class="u-botao forte" data-fx="novo">${icone('mais', 14, 2)} Novo formulário</button>`;
    if (!L) { pagina.innerHTML = cabecalho('Formulários', '', lado) + `<p class="u-apoio ui-carregando">${erro ? 'Não foi possível carregar: ' + esc(erro) : 'Carregando…'}</p>`; return; }
    const noAr = L.itens.filter((f) => situacaoDe(f)[0] === 'No ar').length;
    const novas = Object.values(L.novas).reduce((s, n) => s + n, 0);
    const linhas = L.itens.map((f) => {
      const [sit, tom] = situacaoDe(f);
      const n = L.novas[f.id] || 0;
      return {
        href: `#/formularios/${f.id}`,
        celulas: [
          { html: nome(f.nome, { contexto: f.acesso === 'publico' ? `f.odisse.com.br/${f.slug}` : 'link privado por cliente' }) },
          { html: etiqueta(f.acesso === 'publico' ? 'Público' : 'Cliente'), celular: false },
          { html: quando(sit, tom) },
          { html: n ? quando(`${n} ${n === 1 ? 'nova' : 'novas'}`, 'atencao') : '', fim: true },
        ],
      };
    });
    pagina.innerHTML = cabecalho('Formulários', 'Candidaturas, contato e o que o cliente responde sobre o projeto', lado)
      + numeros([
        { rotulo: 'No ar', valor: noAr, apoio: 'públicos recebendo respostas' },
        { rotulo: 'Respostas novas', valor: novas, apoio: novas ? 'ainda não lidas' : 'nada por ler', tom: novas ? 'problema' : '' },
        { rotulo: 'Formulários', valor: L.itens.length, apoio: `${L.itens.filter((f) => f.acesso === 'cliente').length} de cliente` },
      ], { estatico: true })
      + secao({ titulo: 'Todos', n: L.itens.length, corpo: bandeja(lista({
        colunas: 'minmax(0,1fr) 90px 110px 90px', colunasCelular: 'minmax(0,1fr) 100px 80px',
        regua: [{ texto: 'Formulário' }, { texto: 'Acesso', celular: false }, { texto: 'Situação' }, { texto: '', fim: true }],
        linhas, vazio: 'Nenhum formulário ainda. Comece por "Novo formulário".',
      })) });
  }

  function gavetaNovo() {
    const g = gaveta.abrir({
      titulo: 'Novo formulário',
      corpo: `<form class="fx-form" data-novo>
        <label class="u-campo"><span>Nome</span><input name="nome" required maxlength="160" placeholder="Candidatura 2027"></label>
        <label class="u-campo"><span>Acesso</span><select name="acesso">
          <option value="publico">Público: um link aberto (candidatura, contato, landing page)</option>
          <option value="cliente">Cliente: um link privado para cada pessoa (briefing, levantamento)</option></select>
          <small>Não muda depois de criado.</small></label>
        <label class="u-campo" data-endereco><span>Endereço</span><input name="slug" maxlength="60" placeholder="candidatura">
          <small>f.odisse.com.br/<b data-ver>…</b>/</small></label>
        <p class="fx-erro" data-erro hidden></p>
      </form>`,
      acoes: '<button type="button" class="u-botao" data-fechar-gaveta>Cancelar</button><button type="button" class="u-botao forte" data-criar>Criar</button>',
    });
    const fm = g.querySelector('form');
    let mexeuSlug = false;
    const ver = () => { g.querySelector('[data-ver]').textContent = slugDe(fm.slug.value || fm.nome.value) || '…'; };
    fm.nome.addEventListener('input', () => { if (!mexeuSlug) fm.slug.value = slugDe(fm.nome.value); ver(); });
    fm.slug.addEventListener('input', () => { mexeuSlug = true; ver(); });
    fm.acesso.addEventListener('change', () => { g.querySelector('[data-endereco] small').innerHTML = fm.acesso.value === 'publico'
      ? 'f.odisse.com.br/<b data-ver></b>/' : 'Nome interno (o cliente recebe um link privado)'; ver(); });
    fm.nome.focus();
    const criar = async () => {
      if (!fm.nome.value.trim()) return fm.nome.focus();
      const corpo = { nome: fm.nome.value.trim(), acesso: fm.acesso.value, slug: slugDe(fm.slug.value || fm.nome.value),
        campos: [{ id: 'nome', tipo: 'texto', rotulo: 'Nome completo', obrig: true }, { id: 'email', tipo: 'email', rotulo: 'E-mail', obrig: true }] };
      const r = await api(v1('formularios'), { method: 'POST', body: JSON.stringify(corpo) });
      if (r.status !== 201) { const e = g.querySelector('[data-erro]'); e.textContent = erroDe(r); e.hidden = false; return; }
      gaveta.fechar(true);
      location.hash = `#/formularios/${r.registro.id}`;
    };
    g.querySelector('[data-criar]').addEventListener('click', criar);
    fm.addEventListener('submit', (ev) => { ev.preventDefault(); criar(); });
  }

  // ================================================================ formulário

  async function lerFormulario(id) {
    const r = await api(v1(`formularios/${id}/painel`));
    if (r.status !== 200) throw new Error(erroDe(r));
    F = r;
    if (!sujo) campos = JSON.parse(F.formulario.campos || '[]');
  }
  const form = () => F.formulario;
  function trocarFormulario(registro, extra = {}) {
    F = { ...F, formulario: registro, ...extra };
  }

  function cabecalhoForm() {
    const f = form();
    const [sit, tom] = situacaoDe(f);
    const pub = F.publicacao ? `publicado ${dataHora(F.publicacao.publicado_em)}` : 'nunca publicado';
    const pend = (F.pendente || sujo) && F.publicacao ? ` · ${quando('alterações por publicar', 'atencao', { pequeno: true })}` : '';
    const link = f.acesso === 'publico' ? ` · <a href="${esc(urlForm(f))}" target="_blank" rel="noopener">${esc(urlForm(f).replace('https://', ''))}</a>` : '';
    const lado = `<span class="fx-botoes">
      ${f.acesso === 'publico' && f.publicado_numero ? `<a class="u-botao" href="${esc(urlForm(f))}" target="_blank" rel="noopener">${icone('fora', 13)} Abrir</a>` : ''}
      <button type="button" class="u-botao" data-fx="salvar" ${sujo ? '' : 'disabled'}>${sujo ? 'Salvar' : 'Salvo'}</button>
      <button type="button" class="u-botao forte" data-fx="publicar" ${!F.pendente && !sujo && F.publicacao ? 'disabled' : ''}>Publicar</button></span>`;
    return `<p class="fx-volta"><a href="#/formularios">${icone('anterior', 12, 2.2)} Formulários</a></p>`
      + cabecalho(f.nome, `${quando(sit, tom)} ${etiqueta(f.acesso === 'publico' ? 'Público' : 'Cliente')} · ${pub}${pend}${link}`, lado);
  }

  function desenharForm(erro) {
    if (!F) { pagina.innerHTML = `<p class="fx-volta"><a href="#/formularios">${icone('anterior', 12, 2.2)} Formulários</a></p><p class="u-apoio ui-carregando">${erro ? 'Não foi possível carregar: ' + esc(erro) : 'Carregando…'}</p>`; return; }
    const f = form();
    const c = F.contagem || {};
    const nResp = (c.enviada?.total || 0) + (c.reaberta?.total || 0) + (c.concluida?.total || 0);
    const novas = c.enviada?.nao_lidas || 0;
    const opcoes = [
      { id: 'perguntas', rotulo: 'Perguntas', n: campos.filter((x) => !SO_EXIBICAO.includes(x.tipo)).length },
      { id: 'respostas', rotulo: 'Respostas', n: novas ? `${novas} novas` : nResp },
      ...(f.acesso === 'cliente' ? [{ id: 'links', rotulo: 'Links', n: (F.links || []).filter((l) => !l.arquivado_em).length }] : []),
      { id: 'config', rotulo: 'Configurações' },
    ];
    pagina.innerHTML = cabecalhoForm() + `<div class="fx-abas">${segmentado(opcoes, aba, 'aba', 'Partes do formulário')}</div><div data-corpo></div>`;
    const corpo = pagina.querySelector('[data-corpo]');
    if (aba === 'perguntas') desenharPerguntas(corpo);
    if (aba === 'respostas') desenharRespostas(corpo);
    if (aba === 'links') desenharLinks(corpo);
    if (aba === 'config') desenharConfig(corpo);
  }

  function marcarSujo() {
    if (sujo) return;
    sujo = true;
    const b = pagina.querySelector('[data-fx="salvar"]');
    if (b) { b.disabled = false; b.textContent = 'Salvar'; }
    const p = pagina.querySelector('[data-fx="publicar"]');
    if (p) p.disabled = false;
  }

  // ---------------------------------------------------------------- perguntas

  const condicionaveis = (ate) => campos.slice(0, ate).filter((c) => (c.tipo === 'escolha' && c.opcoes?.length) || c.tipo === 'marcar' || c.tipo === 'consentimento');

  function cartaoCampo(c, i) {
    const t = c.tipo;
    const opcoes = ['escolha', 'marcar'].includes(t);
    const temRotulo = t !== 'paragrafo';
    const resposta = !SO_EXIBICAO.includes(t);
    const cond = condicionaveis(i);
    const alvo = c.se ? campos.find((x) => x.id === c.se.campo) : null;
    const valoresAlvo = alvo ? (alvo.opcoes?.length ? alvo.opcoes : ['__marcado']) : [];
    const valorSe = c.se ? (typeof c.se.valor === 'boolean' ? '__marcado' : Array.isArray(c.se.valor) ? c.se.valor[0] : c.se.valor) : '';
    return `<article class="fx-cartao${t === 'secao' ? ' is-secao' : ''}" data-i="${i}">
      <div class="fx-cartao__topo">
        <span class="fx-num">${resposta ? campos.slice(0, i + 1).filter((x) => !SO_EXIBICAO.includes(x.tipo)).length : '·'}</span>
        <select data-k="tipo" aria-label="Tipo">${TIPOS.map(([v, r]) => `<option value="${v}"${v === t ? ' selected' : ''}>${r}</option>`).join('')}</select>
        ${resposta ? `<label class="fx-obrig"><input type="checkbox" data-k="obrig"${c.obrig ? ' checked' : ''}> obrigatória</label>` : '<span></span>'}
        <span class="fx-mover">
          <button type="button" class="fx-ic" data-mover="-1" aria-label="Subir"${i === 0 ? ' disabled' : ''}>↑</button>
          <button type="button" class="fx-ic" data-mover="1" aria-label="Descer"${i === campos.length - 1 ? ' disabled' : ''}>↓</button>
          <button type="button" class="fx-ic" data-duplicar aria-label="Duplicar">⧉</button>
          <button type="button" class="fx-ic" data-tirar aria-label="Excluir">×</button></span>
      </div>
      ${temRotulo ? `<input class="fx-rotulo" data-k="rotulo" value="${esc(c.rotulo || '')}" placeholder="${t === 'secao' ? 'Título da seção' : 'Pergunta'}" maxlength="300" aria-label="Pergunta">` : ''}
      ${t === 'paragrafo' || t === 'consentimento' ? `<textarea data-k="texto" rows="3" placeholder="${t === 'paragrafo' ? 'Texto que aparece no formulário' : 'Texto do termo (ex.: como os dados serão usados e por quanto tempo)'}">${esc(c.texto || '')}</textarea>` : ''}
      ${t !== 'paragrafo' ? `<input class="fx-ajuda" data-k="ajuda" value="${esc(c.ajuda || '')}" placeholder="Explicação curta (opcional)" maxlength="1000" aria-label="Explicação">` : ''}
      ${opcoes ? `<label class="u-campo fx-opcoes"><span>Opções, uma por linha${t === 'marcar' ? ' (vazio = uma caixa só, sim ou não)' : ''}</span>
        <textarea data-k="opcoes" rows="${Math.max(3, (c.opcoes || []).length + 1)}">${esc((c.opcoes || []).join('\n'))}</textarea></label>` : ''}
      <div class="fx-extras">
        ${t === 'escolha' ? `<label><input type="checkbox" data-k="multipla"${c.multipla ? ' checked' : ''}> aceita mais de uma</label>` : ''}
        ${t === 'arquivo' ? `<label>Tipos <input data-k="tipos_arquivo" value="${esc((c.tipos_arquivo || []).join(', '))}" placeholder="pdf, jpg" size="12"></label>
          <label>Até <input type="number" data-k="max_mb" value="${esc(c.max_mb ?? 20)}" min="1" max="50" class="fx-curto"> MB</label>
          <label>Até <input type="number" data-k="max" value="${esc(c.max ?? 1)}" min="1" max="10" class="fx-curto"> arquivo(s)</label>` : ''}
        ${t === 'texto' || t === 'texto_longo' ? `<label>Até <input type="number" data-k="max" value="${esc(c.max ?? '')}" min="1" class="fx-medio" placeholder="${t === 'texto' ? 300 : 6000}"> caracteres</label>` : ''}
        ${t === 'numero' ? `<label>De <input type="number" data-k="min" value="${esc(c.min ?? '')}" class="fx-medio"></label><label>até <input type="number" data-k="max_valor" value="${esc(c.max_valor ?? '')}" class="fx-medio"></label>` : ''}
        ${cond.length && t !== 'secao' ? `<label class="fx-se">Só aparece se
          <select data-se="campo"><option value="">sempre aparece</option>${cond.map((x) => `<option value="${esc(x.id)}"${c.se?.campo === x.id ? ' selected' : ''}>${esc(x.rotulo || x.id)}</option>`).join('')}</select>
          ${alvo ? `for <select data-se="valor">${valoresAlvo.map((v) => `<option value="${esc(v)}"${v === valorSe ? ' selected' : ''}>${v === '__marcado' ? 'marcado' : esc(v)}</option>`).join('')}</select>` : ''}</label>` : ''}
      </div>
    </article>`;
  }

  function desenharPerguntas(corpo) {
    const f = form();
    const emails = campos.filter((c) => c.tipo === 'email');
    corpo.innerHTML = `<div class="fx-editor">
      <section class="fx-pagina-textos">
        <label class="u-campo"><span>Título na página</span><input data-f="titulo" value="${esc(f.titulo || '')}" placeholder="${esc(f.nome)}" maxlength="200"></label>
        <label class="u-campo"><span>Abertura</span><textarea data-f="descricao" rows="3" placeholder="O que é este formulário, para quem, prazos">${esc(f.descricao || '')}</textarea></label>
      </section>
      <div class="fx-lista" data-lista>${campos.map(cartaoCampo).join('')}</div>
      <div class="fx-mais">
        <select data-novo-tipo aria-label="Tipo da pergunta nova">${TIPOS.map(([v, r]) => `<option value="${v}">${r}</option>`).join('')}</select>
        <button type="button" class="u-botao" data-fx="mais">${icone('mais', 13, 2)} Adicionar</button>
      </div>
      <section class="fx-pagina-textos">
        <label class="u-campo"><span>Depois de enviar</span><textarea data-f="texto_final" rows="2" placeholder="Recebemos sua resposta. Obrigado.">${esc(f.texto_final || '')}</textarea>
          <small>Aparece na tela e vai na confirmação por e-mail.</small></label>
        ${emails.length ? `<label class="u-campo"><span>Confirmação por e-mail</span><select data-f="confirmar_campo">
          <option value="">não enviar</option>${emails.map((c) => `<option value="${esc(c.id)}"${f.confirmar_campo === c.id ? ' selected' : ''}>para o e-mail de "${esc(c.rotulo)}"</option>`).join('')}</select></label>` : ''}
      </section>
    </div>`;
  }

  // lê o cartão de volta para o objeto do campo
  function lerCartao(art) {
    const i = Number(art.dataset.i);
    const c = { ...campos[i] };
    const v = (k) => art.querySelector(`[data-k="${k}"]`);
    c.tipo = v('tipo').value;
    for (const k of ['rotulo', 'ajuda', 'texto']) if (v(k)) { const x = v(k).value; if (x.trim()) c[k] = x; else delete c[k]; }
    if (v('obrig')) { if (v('obrig').checked) c.obrig = true; else delete c.obrig; }
    if (v('opcoes')) c.opcoes = v('opcoes').value.split('\n').map((x) => x.trim()).filter(Boolean);
    if (v('multipla')) { if (v('multipla').checked) c.multipla = true; else delete c.multipla; }
    if (v('tipos_arquivo')) { const t = v('tipos_arquivo').value.split(/[,\s]+/).map((x) => x.replace(/^\./, '').toLowerCase()).filter(Boolean); if (t.length) c.tipos_arquivo = t; else delete c.tipos_arquivo; }
    for (const k of ['max_mb', 'max', 'min', 'max_valor']) if (v(k)) { const x = v(k).value; if (x !== '') c[k] = Number(x); else delete c[k]; }
    const sc = art.querySelector('[data-se="campo"]');
    if (sc) {
      if (!sc.value) delete c.se;
      else {
        const sv = art.querySelector('[data-se="valor"]');
        const alvo = campos.find((x) => x.id === sc.value);
        const padrao = alvo?.opcoes?.length ? alvo.opcoes[0] : '__marcado';
        const val = sv && c.se?.campo === sc.value ? sv.value : padrao;
        c.se = { campo: sc.value, valor: val === '__marcado' ? true : val };
      }
    }
    campos[i] = c;
    return c;
  }

  // ids estáveis: o campo novo ganha o id pelo rótulo na primeira gravação; depois não muda
  function garantirIds() {
    const usados = new Set(campos.filter((c) => c.id && !c._novo).map((c) => c.id));
    for (const c of campos) {
      if (c.id && !c._novo) continue;
      const base = idDe(c.rotulo || c.tipo);
      let id = base; let n = 2;
      while (usados.has(id)) id = `${base}_${n++}`;
      usados.add(id);
      const antigo = c.id;
      c.id = id;
      delete c._novo;
      for (const d of campos) if (d.se?.campo === antigo) d.se.campo = id;
    }
  }

  const limparParaGravar = () => campos.map(({ _novo, ...c }) => c);

  async function salvar({ silencioso = false } = {}) {
    if (aba === 'perguntas') pagina.querySelectorAll('.fx-cartao').forEach(lerCartao);
    garantirIds();
    const f = form();
    const corpo = { versao: f.versao, campos: limparParaGravar() };
    pagina.querySelectorAll('[data-f]').forEach((el) => { corpo[el.dataset.f] = el.value; });
    const r = await api(v1(`formularios/${f.id}`), { method: 'PATCH', body: JSON.stringify(corpo) });
    if (r.status === 409) { toque('Alguém mudou este formulário. Recarregue a página.'); return false; }
    if (r.status !== 200) { toque(erroDe(r)); return false; }
    sujo = false;
    trocarFormulario(r.registro, { pendente: true });
    campos = JSON.parse(r.registro.campos || '[]');
    if (!silencioso) { toque('Rascunho salvo'); desenharForm(); }
    return true;
  }

  async function publicar() {
    if (sujo && !(await salvar({ silencioso: true }))) return;
    const f = form();
    const r = await api(v1(`formularios/${f.id}/publicar`), { method: 'POST', body: JSON.stringify({ versao: f.versao }) });
    if (r.status === 409 && r.erro === 'sem_mudanca') { toque('Nada mudou desde a última publicação'); await lerFormulario(f.id); desenharForm(); return; }
    if (r.status !== 200) { toque(erroDe(r)); return; }
    await lerFormulario(f.id);
    desenharForm();
    if (f.acesso === 'publico' && !form().aberto) {
      gaveta.abrir({ titulo: 'Publicado', texto: 'O formulário está publicado, mas ainda não recebe respostas. Para abrir, ligue "Recebe respostas" em Configurações.',
        acoes: '<button type="button" class="u-botao" data-fechar-gaveta>Depois</button><button type="button" class="u-botao forte" data-fx-ir-config>Ir para Configurações</button>' })
        .querySelector('[data-fx-ir-config]').addEventListener('click', () => { gaveta.fechar(true); aba = 'config'; desenharForm(); });
    } else {
      toque(r.casca && r.casca.ok === false && r.casca.motivo !== 'sem_token' ? 'Publicado (a página do endereço não foi criada; publique de novo)' : 'Publicado');
    }
  }

  // ---------------------------------------------------------------- respostas

  async function lerRespostas() {
    const r = await api(v1(`formularios/${form().id}/respostas?limite=500`));
    if (r.status !== 200) throw new Error(erroDe(r));
    R = r;
  }

  const camposDa = (resp) => R?.campos?.[resp.publicacao] || campos;

  function valorTexto(c, v, arquivos = []) {
    if (v === undefined || v === null || v === '') return '';
    if (c.tipo === 'arquivo') return (v || []).map((id) => arquivos.find((a) => a.id === id)?.nome_original || id).join(', ');
    if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : x)).join(c.tipo === 'tabela' || c.tipo === 'pessoas' ? '; ' : ', ');
    if (typeof v === 'boolean') return v ? 'sim' : 'não';
    if (c.tipo === 'data') return v.split('-').reverse().join('/');
    return String(v);
  }

  function desenharRespostas(corpo) {
    if (!R) {
      corpo.innerHTML = '<p class="u-apoio ui-carregando">Carregando…</p>';
      lerRespostas().then(() => { if (aba === 'respostas') desenharRespostas(corpo); if (abrirResposta) { const id = abrirResposta; abrirResposta = null; fichaResposta(id); } })
        .catch((e) => { corpo.innerHTML = `<p class="u-apoio">Não foi possível carregar: ${esc(e.message)}</p>`; });
      return;
    }
    const cliente = form().acesso === 'cliente';
    const linhas = R.itens.map((r) => ({
      abre: r.id,
      celulas: [
        { html: nome(r.titulo || 'Sem nome', { contexto: r.email || '' }) },
        { html: !r.lida_em && r.estado === 'enviada' ? quando('Nova', 'atencao') : quando(ESTADOS[r.estado] || r.estado, r.estado === 'reaberta' ? 'atencao' : r.estado === 'concluida' ? 'ok' : '') },
        { html: esc(r.origem || ''), celular: false },
        { html: esc(dataHora(r.enviada_em || r.atualizado_em)), fim: true },
      ],
    }));
    corpo.innerHTML = secao({
      titulo: 'Respostas', n: R.itens.length,
      lado: R.itens.length ? '<button type="button" class="u-botao" data-fx="csv">Baixar planilha (CSV)</button>' : '',
      corpo: bandeja(lista({
        colunas: 'minmax(0,1fr) 120px 110px 130px', colunasCelular: 'minmax(0,1fr) 110px',
        regua: [{ texto: cliente ? 'Cliente' : 'Quem respondeu' }, { texto: 'Estado' }, { texto: 'Origem', celular: false }, { texto: 'Enviada', fim: true }],
        linhas, vazio: form().publicado_numero ? 'Nenhuma resposta ainda.' : 'Publique o formulário para receber respostas.',
      })),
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
    let r = R?.itens.find((x) => x.id === id);
    if (!r) { toque('Resposta não encontrada (pode ter sido arquivada)'); return; }
    const cs = camposDa(r);
    const html = cs.map((c) => {
      if (c.tipo === 'secao') return `<h4 class="fx-ficha-secao">${esc(c.rotulo)}</h4>`;
      if (SO_EXIBICAO.includes(c.tipo)) return '';
      const v = r.dados[c.id];
      if (v === undefined) return '';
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
      ? '<button type="button" class="u-botao" data-r="reabrir">Pedir ajuste</button><button type="button" class="u-botao forte" data-r="concluir">Concluir</button>'
      : '<button type="button" class="u-botao" data-fechar-gaveta>Fechar</button>';
    const g = gaveta.abrir({
      etiqueta: quando(ESTADOS[r.estado] || r.estado, r.estado === 'reaberta' ? 'atencao' : '', { pequeno: true }),
      titulo: r.titulo || 'Resposta',
      texto: [r.enviada_em ? `Enviada em ${dataHora(r.enviada_em)}` : 'Ainda não enviada', r.origem ? `origem: ${r.origem}` : '', r.publicacao !== form().publicado_numero ? `versão ${r.publicacao} do formulário` : ''].filter(Boolean).join(' · '),
      corpo: html + (r.pedido_ajuste ? `<div class="fx-pedido"><b>Ajuste pedido</b><p>${esc(r.pedido_ajuste)}</p></div>` : ''),
      acoes, larga: true,
    });
    g.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-arq]');
      if (b) return abrirArquivo(b.dataset.arq, b.dataset.nome);
      const q = ev.target.closest('[data-r]')?.dataset.r;
      if (q === 'concluir') {
        const x = await api(v1(`respostas/${r.id}/concluir`), { method: 'POST', body: JSON.stringify({ versao: r.versao }) });
        if (x.status !== 200) return toque(erroDe(x));
        toque('Resposta concluída'); gaveta.fechar(true); R = null; await lerFormulario(form().id); desenharForm();
      }
      if (q === 'reabrir') {
        g.querySelector('.ui-gaveta__acoes').innerHTML = `<label class="u-campo fx-largo"><span>O que o cliente precisa ajustar?</span>
          <textarea rows="3" data-pedido placeholder="Ex.: mande também a planta do térreo."></textarea><small>Vai por e-mail para o cliente, com o link.</small></label>
          <button type="button" class="u-botao" data-fechar-gaveta>Cancelar</button><button type="button" class="u-botao forte" data-r="enviar-pedido">Enviar pedido</button>`;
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

  function baixarCsv() {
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
        { html: `<span class="fx-botoes"><button type="button" class="u-botao fx-mini" data-link="copiar" data-id="${esc(l.id)}">Copiar link</button>
          ${l.resposta_id ? `<button type="button" class="u-botao fx-mini" data-link="ver" data-rsp="${esc(l.resposta_id)}">Ver</button>` : ''}
          <button type="button" class="u-botao fx-mini perigo" data-link="revogar" data-id="${esc(l.id)}">Revogar</button></span>`, fim: true },
      ],
    }));
    corpo.innerHTML = secao({
      titulo: 'Links', n: ativos.length,
      lado: `<button type="button" class="u-botao forte" data-fx="novo-link" ${form().publicado_numero ? '' : 'disabled title="Publique antes de gerar links"'}>${icone('mais', 13, 2)} Novo link</button>`,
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
      corpo: `<form class="fx-form">
        <label class="u-campo"><span>Nome do cliente</span><input name="destinatario_nome" maxlength="160" required></label>
        <label class="u-campo"><span>E-mail</span><input name="destinatario_email" type="email" maxlength="160"><small>Para o convite e os pedidos de ajuste.</small></label>
        <label class="u-campo"><span>Projeto</span><select name="alvo_id"><option value="">nenhum</option>
          ${projetos.map((p) => `<option value="${esc(p.id)}">${esc([p.codigo, p.nome].filter(Boolean).join(' · '))}</option>`).join('')}</select></label>
        <label class="u-campo"><span>Vale até</span><input name="expira_em" type="date"><small>Vazio = não expira.</small></label>
        <label class="fx-opcao"><input type="checkbox" name="enviar_convite" checked> enviar o link por e-mail agora</label>
        <p class="fx-erro" data-erro hidden></p>
      </form>`,
      acoes: '<button type="button" class="u-botao" data-fechar-gaveta>Cancelar</button><button type="button" class="u-botao forte" data-criar>Gerar link</button>',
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
        corpo: `<div class="fx-url"><input readonly value="${esc(r.url)}" aria-label="Link"><button type="button" class="u-botao forte" data-copiar>Copiar</button></div>`,
        acoes: '<button type="button" class="u-botao" data-fechar-gaveta>Fechar</button>',
      }).querySelector('[data-copiar]').addEventListener('click', () => copiar(r.url));
      await lerFormulario(form().id);
      gaveta.aoFechar = () => { gaveta.aoFechar = null; if (aba === 'links') desenharForm(); };
    });
  }

  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); toque('Link copiado'); } catch { prompt('Copie o link:', texto); }
  }

  // ---------------------------------------------------------------- configurações

  function desenharConfig(corpo) {
    const f = form();
    const publico = f.acesso === 'publico';
    corpo.innerHTML = `<form class="fx-config" data-config novalidate>
      <section class="fx-bloco"><h2 class="fx-h">Identificação</h2>
        <label class="u-campo"><span>Nome interno</span><input name="nome" value="${esc(f.nome)}" maxlength="160" required></label>
        ${publico ? `<label class="u-campo"><span>Endereço</span><input name="slug" value="${esc(f.slug)}" maxlength="60" required>
          <small>f.odisse.com.br/${esc(f.slug)}/ · mudar o endereço tira o link antigo do ar na próxima publicação.</small></label>` : ''}
        <label class="u-campo"><span>Núcleo</span><select name="nucleo"><option value="">Estúdio (marca-mãe)</option>
          ${NUCLEOS.filter(([v]) => v !== 'estudio').map(([v, r]) => `<option value="${v}"${f.nucleo === v ? ' selected' : ''}>${r}</option>`).join('')}</select>
          <small>Define a cor da faixa no topo da página.</small></label>
      </section>
      ${publico ? `<section class="fx-bloco"><h2 class="fx-h">Recebimento</h2>
        <label class="fx-opcao"><input type="checkbox" name="aberto"${f.aberto ? ' checked' : ''}${f.publicado_numero ? '' : ' disabled'}> <b>Recebe respostas</b>${f.publicado_numero ? '' : ' (publique antes)'}</label>
        <div class="fx-duas">
          <label class="u-campo"><span>Abre em</span><input type="datetime-local" name="abre_em" value="${esc(paraLocal(f.abre_em))}"></label>
          <label class="u-campo"><span>Fecha em</span><input type="datetime-local" name="fecha_em" value="${esc(paraLocal(f.fecha_em))}"></label>
        </div>
        <label class="u-campo"><span>Limite de respostas</span><input type="number" name="limite_respostas" min="1" value="${esc(f.limite_respostas ?? '')}" class="fx-medio"><small>Vazio = sem limite.</small></label>
      </section>` : ''}
      <section class="fx-bloco"><h2 class="fx-h">Avisos por e-mail</h2>
        <label class="u-campo"><span>Avisar</span><input name="avisar_emails" value="${esc(f.avisar_emails || '')}" placeholder="cid@odisse.com.br, nathalia@odisse.com.br"><small>E-mails da equipe, separados por vírgula.</small></label>
        <label class="u-campo"><span>Quando</span><select name="avisar_quando">
          ${[['cada', 'a cada resposta'], ['diario', 'num resumo por dia (de manhã)'], ['nunca', 'não avisar']].map(([v, r]) => `<option value="${v}"${f.avisar_quando === v ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
      </section>
      <section class="fx-bloco"><h2 class="fx-h">Guarda dos dados</h2>
        <label class="u-campo"><span>Guardar respostas por</span><span class="fx-linha"><input type="number" name="guardar_meses" min="1" max="120" value="${esc(f.guardar_meses ?? '')}" class="fx-medio"> meses</span>
          <small>Depois disso, a resposta e os arquivos saem da lista. Vazio = guardar. Diga o mesmo prazo no termo de consentimento.</small></label>
      </section>
      <div class="fx-acoes-config">
        <button type="submit" class="u-botao forte">Salvar configurações</button>
        <button type="button" class="u-botao perigo" data-fx="arquivar">Arquivar formulário</button>
      </div>
      <p class="fx-erro" data-erro hidden></p>
    </form>`;
  }

  async function salvarConfig(fm) {
    const f = form();
    const corpo = { versao: f.versao, nome: fm.nome.value.trim(), nucleo: fm.nucleo.value || null,
      avisar_emails: fm.avisar_emails.value, avisar_quando: fm.avisar_quando.value, guardar_meses: fm.guardar_meses.value || null };
    if (fm.slug) corpo.slug = fm.slug.value;
    if (fm.aberto) {
      corpo.aberto = fm.aberto.checked ? 1 : 0;
      corpo.abre_em = deLocal(fm.abre_em.value);
      corpo.fecha_em = deLocal(fm.fecha_em.value);
      corpo.limite_respostas = fm.limite_respostas.value || null;
    }
    const r = await api(v1(`formularios/${f.id}`), { method: 'PATCH', body: JSON.stringify(corpo) });
    const e = fm.querySelector('[data-erro]');
    if (r.status !== 200) { e.textContent = r.status === 409 ? 'Alguém mudou este formulário. Recarregue a página.' : erroDe(r); e.hidden = false; return; }
    const slugMudou = r.registro.slug !== f.slug;
    await lerFormulario(f.id);
    toque(slugMudou ? 'Salvo. Publique para o endereço novo valer.' : 'Configurações salvas');
    desenharForm();
  }

  async function arquivar() {
    const f = form();
    const g = gaveta.abrir({ titulo: 'Arquivar formulário?', texto: 'A página sai do ar e os links de cliente deixam de abrir. As respostas continuam guardadas e o formulário pode ser restaurado.',
      acoes: '<button type="button" class="u-botao" data-fechar-gaveta>Cancelar</button><button type="button" class="u-botao forte" data-sim>Arquivar</button>' });
    g.querySelector('[data-sim]').addEventListener('click', async () => {
      const r = await api(v1(`formularios/${f.id}/arquivar`), { method: 'POST', body: JSON.stringify({ versao: f.versao }) });
      if (r.status !== 200) return toque(erroDe(r));
      gaveta.fechar(true); sujo = false; toque('Formulário arquivado'); location.hash = '#/formularios';
    });
  }

  // ================================================================ eventos

  function ligarEventos() {
    pagina.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-fx]');
      if (b) {
        const q = b.dataset.fx;
        if (q === 'novo') return gavetaNovo();
        if (q === 'salvar') return salvar();
        if (q === 'publicar') return publicar();
        if (q === 'csv') return baixarCsv();
        if (q === 'novo-link') return gavetaLink();
        if (q === 'arquivar') return arquivar();
        if (q === 'mais') {
          pagina.querySelectorAll('.fx-cartao').forEach(lerCartao);
          const tipo = pagina.querySelector('[data-novo-tipo]').value;
          const novo = { id: `novo_${Date.now()}`, _novo: true, tipo };
          if (['escolha', 'marcar'].includes(tipo)) novo.opcoes = tipo === 'escolha' ? ['Opção 1', 'Opção 2'] : [];
          if (tipo === 'consentimento') { novo.rotulo = 'Li e aceito a política de privacidade'; novo.obrig = true; }
          campos.push(novo);
          marcarSujo();
          const corpo = pagina.querySelector('[data-corpo]');
          desenharPerguntas(corpo);
          const ult = corpo.querySelector('.fx-cartao:last-child');
          ult?.scrollIntoView({ block: 'center', behavior: 'smooth' });
          (ult?.querySelector('.fx-rotulo') || ult?.querySelector('textarea'))?.focus({ preventScroll: true });
        }
        return;
      }
      const seg = ev.target.closest('[data-segmentado="aba"]');
      if (seg) {
        if (aba === 'perguntas') pagina.querySelectorAll('.fx-cartao').forEach(lerCartao);
        aba = seg.dataset.valor;
        if (aba === 'respostas') R = null;
        desenharForm();
        return;
      }
      const cartao = ev.target.closest('.fx-cartao');
      if (cartao) {
        const i = Number(cartao.dataset.i);
        const mv = ev.target.closest('[data-mover]');
        if (mv || ev.target.closest('[data-duplicar]') || ev.target.closest('[data-tirar]')) {
          pagina.querySelectorAll('.fx-cartao').forEach(lerCartao);
          if (mv) {
            const j = i + Number(mv.dataset.mover);
            [campos[i], campos[j]] = [campos[j], campos[i]];
            // uma condição só pode olhar para um campo anterior
            for (const [k, c] of campos.entries()) if (c.se && !campos.slice(0, k).some((x) => x.id === c.se.campo)) delete c.se;
          } else if (ev.target.closest('[data-duplicar]')) {
            const copia = JSON.parse(JSON.stringify(campos[i]));
            copia.id = `novo_${Date.now()}`; copia._novo = true;
            if (copia.rotulo) copia.rotulo += ' (cópia)';
            campos.splice(i + 1, 0, copia);
          } else {
            const id = campos[i].id;
            campos.splice(i, 1);
            for (const c of campos) if (c.se?.campo === id) delete c.se;
          }
          marcarSujo();
          desenharPerguntas(pagina.querySelector('[data-corpo]'));
        }
        return;
      }
      const lk = ev.target.closest('[data-link]');
      if (lk) {
        if (lk.dataset.link === 'copiar') {
          const r = await api(v1(`formularios-links/${lk.dataset.id}/url`));
          if (r.status === 200) copiar(r.url); else toque(erroDe(r));
        }
        if (lk.dataset.link === 'ver') { aba = 'respostas'; R = null; abrirResposta = lk.dataset.rsp; desenharForm(); }
        if (lk.dataset.link === 'revogar') {
          const atual = await api(v1(`formularios-links/${lk.dataset.id}`));
          if (atual.status !== 200) return toque(erroDe(atual));
          const r = await api(v1(`formularios-links/${lk.dataset.id}/arquivar`), { method: 'POST', body: JSON.stringify({ versao: atual.registro.versao }) });
          if (r.status !== 200) return toque(erroDe(r));
          toque('Link revogado'); await lerFormulario(form().id); desenharForm();
        }
        return;
      }
      const linha = ev.target.closest('[data-abre]');
      if (linha) fichaResposta(linha.dataset.abre);
    });
    pagina.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.target.matches('[data-abre]')) fichaResposta(ev.target.dataset.abre);
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's' && F) { ev.preventDefault(); if (sujo) salvar(); }
    });
    // qualquer mudança nas perguntas ou nos textos da página
    pagina.addEventListener('input', (ev) => {
      if (ev.target.closest('[data-config]')) return;
      if (ev.target.closest('.fx-cartao, .fx-pagina-textos')) marcarSujo();
    });
    pagina.addEventListener('change', (ev) => {
      const art = ev.target.closest('.fx-cartao');
      if (art && (ev.target.matches('[data-k="tipo"], [data-se], [data-k="opcoes"]'))) {
        pagina.querySelectorAll('.fx-cartao').forEach(lerCartao);
        const c = campos[Number(art.dataset.i)];
        if (ev.target.matches('[data-k="tipo"]')) {
          // trocou o tipo: fica o que vale para qualquer pergunta; o resto (opções, limites de arquivo…) sai
          const fica = ['id', '_novo', 'tipo', 'rotulo', 'ajuda', 'obrig', 'se', 'texto'];
          for (const k of Object.keys(c)) if (!fica.includes(k)) delete c[k];
          if (['escolha', 'marcar'].includes(c.tipo)) c.opcoes = c.tipo === 'escolha' ? ['Opção 1', 'Opção 2'] : [];
        }
        marcarSujo();
        desenharPerguntas(pagina.querySelector('[data-corpo]'));
      }
    });
    pagina.addEventListener('submit', (ev) => {
      const fm = ev.target.closest('[data-config]');
      if (fm) { ev.preventDefault(); salvarConfig(fm); }
    });
  }

  // ================================================================ entrada

  return {
    async ligar(el) {
      const [, sub, id] = (location.hash.match(/^#\/formularios(?:\/([^/?]+))?(?:\/([^/?]+))?/) || []);
      const mesmo = pagina && F && sub === F.formulario.id;
      pagina = el;
      ligarEventos();
      if (sub === 'r' && id) {
        // endereço dos e-mails: descobre o formulário da resposta
        const r = await api(v1(`registros/${id}`));
        if (r.status !== 200) { pagina.innerHTML = '<p class="u-apoio">Resposta não encontrada.</p>'; return; }
        history.replaceState(null, '', `#/formularios/${r.registro.formulario_id}`);
        aba = 'respostas'; R = null; abrirResposta = id; F = null; sujo = false;
        desenharForm();
        try { await lerFormulario(r.registro.formulario_id); } catch (e) { desenharForm(e.message); return; }
        desenharForm();
        return;
      }
      if (sub) {
        if (!mesmo) { F = null; R = null; sujo = false; campos = []; aba = 'perguntas'; }
        desenharForm();
        try { await lerFormulario(sub); } catch (e) { F = null; desenharForm(e.message); return; }
        desenharForm();
        return;
      }
      F = null; sujo = false;
      desenharLista();
      try { await lerLista(); desenharLista(); } catch (e) { desenharLista(e.message); }
    },
    temAlteracoes: () => sujo,
  };
}
