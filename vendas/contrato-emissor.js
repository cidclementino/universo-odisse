// ==========================================================================
// Emissor de contratos (vendas › Contratos, aba Contratos). Caminho do contrato principal:
//   proposta enviada ou aceita → rascunho (neste computador, sem dados pessoais) → Emitir (numera CT-AAAA-NNNN,
//   congela o PDF no R2, a proposta passa a aceita) → Registrar assinado (cria o projeto, regras.js do Universo).
// Página: #contratos = lista (Para emitir · Contratos); #emitir/<ppt_…> = editor em passos corridos com a Barra de
// emitir presa à base, como na proposta. A qualificação completa das partes (Cid, 07/12) é pedida no passo Partes
// quando a proposta não a trouxe e vai para os Contatos (pessoas_sensiveis, organizações, atuações), nunca para a
// cópia local. Documento: contrato-doc.js (conteúdo) + folhas da Marca (PropostaDoc.montar / .pdf).
// Peças da v2 (base/v2/componentes.js) na lista; o formulário usa os campos do vendas, como o da proposta.
// ==========================================================================
const Emissor = (() => {
  let V = null, DATA = null, CAT = null, PAGINA = null, filtro = 'todos';
  const RASC = (ppt) => `vendas:contrato:${ppt}`;
  const lerRasc = (ppt) => { try { return JSON.parse(localStorage.getItem(RASC(ppt)) || 'null'); } catch (_) { return null; } };
  const gravarRasc = (ppt, r) => { try { localStorage.setItem(RASC(ppt), JSON.stringify(r)); } catch (_) { /* cheio: segue */ } };
  const apagarRasc = (ppt) => { try { localStorage.removeItem(RASC(ppt)); } catch (_) { /* segue */ } };
  const hojeIso = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const somaDias = (iso, n) => { const x = new Date(iso + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const somaMeses = (iso, n) => { const x = new Date(iso + 'T12:00:00'); x.setMonth(x.getMonth() + n); return x.toISOString().slice(0, 10); };
  const dataBr = (iso) => iso ? new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('pt-BR') : '—';
  const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const e = (s) => escHtml(s);
  const erroDe = (x) => (x && x.dados && Array.isArray(x.dados.erros) && x.dados.erros.length) ? x.dados.erros.join(' · ') : (x && x.message) || 'erro desconhecido';
  const SITUACAO = { rascunho: ['Rascunho', ''], enviado: ['Emitido', 'atencao'], assinado: ['Assinado', 'ok'], encerrado: ['Encerrado', ''], cancelado: ['Cancelado', ''] };

  async function pecas() { if (!V) V = await import('/base/v2/componentes.js'); return V; }
  async function dados() {
    if (!DATA) DATA = await OdisseData.load();
    if (!CAT) CAT = await Catalogo.carregar();
    return { DATA, CAT };
  }

  // =================================================================== lista
  async function abrirLista() {
    const caixa = document.getElementById('ct-lista');
    document.getElementById('ct-editor').hidden = true;
    caixa.hidden = false;
    document.querySelector('.ct-abas').hidden = false;
    await pecas();
    try {
      PAGINA = await comCopia('contratos:pagina', () => Universo.get('comercial/contratos'), (novo) => { PAGINA = novo; desenharLista(); });
    } catch (x) {
      caixa.innerHTML = V.cabecalho('Contratos') + `<p class="small muted">Não consegui ler os contratos (${e(erroDe(x))}). Confira se a migração 0029 do Universo já está no ar.</p>`;
      return;
    }
    desenharLista();
    let aviso = null; try { aviso = sessionStorage.getItem('vendas:contrato-emitido'); sessionStorage.removeItem('vendas:contrato-emitido'); } catch (_) { /* segue */ }
    if (aviso) V.toque(`${aviso} emitido: PDF guardado no Universo e baixado`);
  }

  function desenharLista() {
    const caixa = document.getElementById('ct-lista');
    if (!PAGINA || caixa.hidden) return;
    const pe = PAGINA.para_emitir || [], ct = PAGINA.contratos || [];
    const rascunhos = pe.filter((p) => lerRasc(p.id));
    const urgente = (rascunhos[0] || pe[0] || {}).id;
    const linhasPe = pe.map((p) => {
      const r = lerRasc(p.id);
      return { celulas: [
        { html: V.nome(p.codigo, { contexto: p.data ? dataBr(p.data) : '' }), celular: false },
        { html: V.nome(p.cliente_nome || '—', { contexto: p.titulo || '' }) },
        { html: `<span class="tabular">${e(fmtCentavos(p.valor_total))}</span>`, celular: false, fim: true },
        { html: r ? V.quando('rascunho', 'hora', { pequeno: true }) : V.etiqueta(p.situacao === 'aceita' ? 'aceita' : 'enviada'), celular: false },
        { html: V.acao(r ? 'Continuar' : 'Emitir contrato', { href: `#emitir/${p.id}`, principal: p.id === urgente }), fim: true },
      ] };
    });
    const conta = (s) => ct.filter((c) => s === 'todos' || c.situacao === s).length;
    const visiveis = ct.filter((c) => filtro === 'todos' || c.situacao === filtro);
    const primeiroEmitido = (visiveis.find((c) => c.situacao === 'enviado') || {}).id;
    const linhasCt = visiveis.map((c) => {
      const [rot, tom] = SITUACAO[c.situacao] || [c.situacao, ''];
      const quando = c.situacao === 'assinado' ? `${rot} em ${dataBr(c.assinado_em)}` : c.situacao === 'enviado' ? `${rot} em ${dataBr(c.emitido_em || c.criado_em)}` : rot;
      const acao = c.situacao === 'enviado' ? V.acao('Registrar assinado', { dados: { assinar: c.id }, principal: c.id === primeiroEmitido })
        : c.projeto_id ? V.acao(c.projeto_codigo || 'Projeto', { href: `/projetos/#/projeto/${c.projeto_id}` }) : '';
      return { abre: c.id, celulas: [
        { html: V.nome(c.codigo, { contexto: c.tipo === 'aditivo' ? 'aditivo' : '' }), celular: false },
        { html: V.nome(c.cliente_nome || '—', { contexto: [c.proposta_codigo, c.projeto_nome || c.proposta_titulo].filter(Boolean).join(' · ') }) },
        { html: `<span class="tabular">${e(fmtCentavos(c.valor_total))}</span>`, celular: false, fim: true },
        { html: V.quando(quando, tom, { pequeno: true }), celular: false },
        { html: acao, fim: true },
      ] };
    });
    const colunas = 'minmax(120px, 150px) minmax(0, 1fr) 120px 170px 160px';
    const celular = 'minmax(0, 1fr) auto';
    caixa.innerHTML = V.cabecalho('Contratos')
      + V.secao({ titulo: 'Para emitir', n: pe.length || null, corpo: V.bandeja(V.lista({ colunas, colunasCelular: celular,
        regua: [{ texto: 'Proposta', celular: false }, { texto: 'Cliente' }, { texto: 'Valor', celular: false, fim: true }, { texto: 'Situação', celular: false }, { texto: '', fim: true }],
        linhas: linhasPe, vazio: 'Nenhuma proposta enviada ou aceita esperando contrato.' }), { cartao: false }) })
      + V.secao({ titulo: 'Contratos', n: ct.length || null,
        lado: V.segmentado([{ id: 'todos', rotulo: 'Todos', n: conta('todos') }, { id: 'enviado', rotulo: 'Emitidos', n: conta('enviado') },
          { id: 'assinado', rotulo: 'Assinados', n: conta('assinado') }, { id: 'cancelado', rotulo: 'Cancelados', n: conta('cancelado') }], filtro, 'ct-filtro', 'Situação'),
        corpo: V.bandeja(V.lista({ colunas, colunasCelular: celular,
          regua: [{ texto: 'Contrato', celular: false }, { texto: 'Cliente' }, { texto: 'Valor', celular: false, fim: true }, { texto: 'Situação', celular: false }, { texto: '', fim: true }],
          linhas: linhasCt, vazio: filtro === 'todos' ? 'Nenhum contrato ainda.' : 'Nenhum contrato nesta situação.' }), { cartao: false }) })
      + `<section class="ct-notas">
        <div><p class="ct-notas__titulo">Para emitir</p><p>Propostas enviadas ou aceitas que ainda não têm contrato. Emitir contrato abre o rascunho, que fica neste computador até a emissão; os dados pessoais das partes vão direto para os Contatos.</p></div>
        <div><p class="ct-notas__titulo">Emitir</p><p>Numera o contrato, guarda o PDF no Universo como foi para o cliente, marca a proposta como aceita e baixa o PDF. Depois disso o contrato não muda: para corrigir, abra-o e use Cancelar e emitir outro.</p></div>
        <div><p class="ct-notas__titulo">Registrar assinado</p><p>Com o contrato assinado eletronicamente, registre a data (e, se quiser, o PDF assinado): o Universo cria o projeto com as etapas e o cronograma da proposta e marca a oportunidade como ganha.</p></div>
        <div><p class="ct-notas__titulo">Cláusulas</p><p>O texto das cláusulas vem da última versão publicada no <a href="#clausulas">Gestor de cláusulas</a>. Sem testemunhas (assinatura eletrônica) e com foro em João Pessoa.</p></div>
      </section>`;
    caixa.querySelectorAll('[data-segmentado="ct-filtro"]').forEach((b) => b.onclick = () => { filtro = b.dataset.valor; desenharLista(); });
    caixa.querySelectorAll('[data-assinar]').forEach((b) => b.onclick = (ev) => { ev.stopPropagation(); gavetaAssinar(ct.find((c) => c.id === b.dataset.assinar)); });
    caixa.querySelectorAll('[data-abre]').forEach((l) => {
      const abrir = (ev) => { if (ev.target.closest('a, button')) return; gavetaContrato(ct.find((c) => c.id === l.dataset.abre)); };
      l.onclick = abrir;
      l.onkeydown = (ev) => { if (ev.key === 'Enter') abrir(ev); };
    });
  }

  async function baixar(id, nome) {
    const blob = await Universo.baixarArquivo(id);
    baixarBlob(blob, nome);
  }

  function gavetaContrato(c) {
    if (!c) return;
    const [rot, tom] = SITUACAO[c.situacao] || [c.situacao, ''];
    const acoes = [
      c.arquivo_pdf_id ? V.acao('Baixar PDF emitido', { dados: { pdf: c.arquivo_pdf_id } }) : '',
      c.arquivo_assinado_id ? V.acao('Baixar PDF assinado', { dados: { pdf: c.arquivo_assinado_id, assinado: '1' } }) : '',
      c.situacao === 'enviado' ? V.acao('Registrar assinado', { dados: { assinar: c.id }, principal: true }) : '',
      ['enviado', 'rascunho'].includes(c.situacao) && c.proposta_id ? V.acao('Cancelar e emitir outro', { dados: { refazer: c.id } }) : '',
    ].join('');
    const g = V.gaveta.abrir({
      etiqueta: V.quando(rot, tom, { pequeno: true }), titulo: c.codigo,
      campos: [['Cliente', e(c.cliente_nome || '—')], ['Proposta', e(c.proposta_codigo || '—')], ['Valor', e(fmtCentavos(c.valor_total))],
        ['Emitido em', e(dataBr(c.emitido_em))], ['Assinado em', e(c.assinado_em ? dataBr(c.assinado_em) : '—')],
        ['Projeto', c.projeto_id ? V.link(`${c.projeto_codigo || ''} ${c.projeto_nome || ''}`.trim() || 'Abrir', `/projetos/#/projeto/${c.projeto_id}`) : '—']],
      acoes,
    });
    g.querySelectorAll('[data-pdf]').forEach((b) => b.onclick = async () => {
      b.disabled = true;
      try { await baixar(b.dataset.pdf, `${c.codigo}${b.dataset.assinado ? '_assinado' : ''}.pdf`); } catch (x) { V.toque('Não consegui baixar: ' + erroDe(x)); }
      b.disabled = false;
    });
    const a = g.querySelector('[data-assinar]');
    if (a) a.onclick = () => gavetaAssinar(c);
    const r = g.querySelector('[data-refazer]');
    if (r) r.onclick = () => refazer(c);
  }

  // Cancela o contrato emitido e reabre o rascunho com as mesmas escolhas.
  async function refazer(c) {
    if (!confirm(`Cancelar ${c.codigo} e abrir um rascunho novo com as mesmas escolhas? O número ${c.codigo} não volta a ser usado.`)) return;
    try {
      const atual = await Universo.ler('contratos', c.id);
      await Universo.alterar('contratos', c.id, { versao: atual.versao, situacao: 'cancelado' });
      const k = atual.conteudo ? (typeof atual.conteudo === 'string' ? JSON.parse(atual.conteudo) : atual.conteudo) : {};
      gravarRasc(c.proposta_id, { plano: k.plano ? { tipo: k.plano.tipo, parcelas: k.plano.parcelas, primeiroVenc: k.plano.primeiroVenc, marcos: k.plano.marcos } : null,
        opcionais: k.opcionais || {}, etapaAprovada: k.etapa_aprovada || '', inicio: k.inicio || '', especificas: k.especificas || '', modelo: k.modelo || 'coluna',
        socio: k.socio_equipe_id || '' });
      V.gaveta.fechar(true);
      location.hash = `#emitir/${c.proposta_id}`;
    } catch (x) { V.toque('Não consegui cancelar: ' + erroDe(x)); }
  }

  // Registrar o contrato assinado: data, PDF assinado (opcional), nome do projeto e início. Cria o projeto.
  async function gavetaAssinar(c) {
    if (!c) return;
    let k = {};
    try { const a = await Universo.ler('contratos', c.id); k = a.conteudo ? (typeof a.conteudo === 'string' ? JSON.parse(a.conteudo) : a.conteudo) : {}; c = { ...c, versao: a.versao }; }
    catch (_) { /* segue com o que a lista tem */ }
    let ppt = null;
    try { ppt = c.proposta_id ? await Universo.ler('propostas', c.proposta_id) : null; } catch (_) { /* segue */ }
    const calc = ppt && ppt.calculo ? (typeof ppt.calculo === 'string' ? JSON.parse(ppt.calculo) : ppt.calculo) : {};
    const g = V.gaveta.abrir({
      etiqueta: V.quando('Emitido', 'atencao', { pequeno: true }), titulo: `Registrar ${c.codigo} assinado`,
      texto: 'O Universo cria o projeto com as etapas e o cronograma da proposta e marca a oportunidade como ganha.',
      campos: [
        ['Assinado em', `<span class="field"><input type="date" id="as-data" value="${hojeIso()}"></span>`],
        ['PDF assinado', '<span class="field"><input type="file" id="as-arquivo" accept="application/pdf"></span>'],
        ['Nome do projeto', `<span class="field"><input type="text" id="as-nome" value="${e(calc.nomeProjeto || c.proposta_titulo || '')}"></span>`],
        ['Início', `<span class="field"><input type="date" id="as-inicio" value="${e(k.inicio || calc.dataInicio || hojeIso())}"></span>`],
        ['', '<span id="as-erro" class="small"></span>'],
      ],
      acoes: V.acao('Registrar assinado', { dados: { ok: '1' }, principal: true }) + V.acao('Voltar', { dados: { volta: '1' } }),
    });
    g.querySelector('[data-volta]').onclick = () => gavetaContrato(c);
    const b = g.querySelector('[data-ok]');
    b.onclick = async () => {
      const erro = g.querySelector('#as-erro');
      const data = g.querySelector('#as-data').value;
      if (!data) { erro.textContent = 'Informe a data da assinatura.'; return; }
      b.disabled = true; b.textContent = 'Registrando…';
      try {
        const { DATA: dt } = await dados();
        const corpo = { versao: c.versao, situacao: 'assinado', assinado_em: data };
        const arq = g.querySelector('#as-arquivo').files[0];
        if (arq) corpo.arquivo_assinado_id = (await Universo.enviarArquivo(arq, { dono_id: c.id, nome_original: arq.name || `${c.codigo}_assinado.pdf`, categoria: 'contrato' })).id;
        if (ppt) corpo.projeto = Comercial.dadosDoProjeto(ppt, dt, { nome: g.querySelector('#as-nome').value.trim() || null, inicio: g.querySelector('#as-inicio').value || null });
        const r = await Universo.alterar('contratos', c.id, corpo);
        V.gaveta.fechar(true);
        V.toque(`${c.codigo} assinado: projeto criado`);
        PAGINA = await Universo.get('comercial/contratos'); gravarCopia('contratos:pagina', PAGINA); desenharLista();
        return r;
      } catch (x) {
        erro.textContent = 'Não consegui registrar: ' + erroDe(x);
        b.disabled = false; b.textContent = 'Registrar assinado';
      }
    };
  }

  // =================================================================== editor
  let E = null, R = null, PPT = '', emitindo = false, erroEmitir = '', tPrevia = null, assinaturaPrevia = '', folhasPrevia = null;

  async function abrirEditor(pptId) {
    PPT = pptId;
    const caixa = document.getElementById('ct-editor');
    document.getElementById('ct-lista').hidden = true;
    document.querySelector('.ct-abas').hidden = true;
    caixa.hidden = false;
    caixa.innerHTML = '<p class="small muted">Lendo a proposta, as partes e as cláusulas…</p>';
    await pecas();
    try { E = await carregarEditor(pptId); }
    catch (x) { caixa.innerHTML = `${trilha('Emitir contrato')}${V.cabecalho('Emitir contrato')}<p class="small muted">Não consegui abrir o emissor (${e(erroDe(x))}).</p>`; return; }
    R = Object.assign(padraoRasc(E), lerRasc(pptId) || {});
    if (!R.plano) R.plano = padraoRasc(E).plano;
    folhasPrevia = null; assinaturaPrevia = ''; erroEmitir = '';
    desenharEditor();
  }

  async function carregarEditor(pptId) {
    const [{ DATA: dt, CAT: cat }, ppt] = await Promise.all([dados(), Universo.ler('propostas', pptId)]);
    if (ppt.simulacao) throw new Error('simulação não vira contrato');
    const calc = ppt.calculo ? (typeof ppt.calculo === 'string' ? JSON.parse(ppt.calculo) : ppt.calculo) : {};
    if (!calc.resumo) throw new Error('esta proposta é anterior ao PGT e não tem o resumo das etapas; abra uma revisão dela antes');
    const opo = ppt.oportunidade_id ? await Universo.ler('oportunidades', ppt.oportunidade_id) : null;
    const [vinc, emp, ass] = await Promise.all([
      opo ? Universo.listar('vinculos', { de_id: opo.id, papel: 'cliente' }).then((r) => r.itens).catch(() => []) : [],
      Universo.listar('empresa', {}).then((r) => r.itens[0] || {}).catch(() => ({})),
      Universo.get('equipe/assinantes', { para: 'contrato' }).then((r) => r.itens || []).catch(() => []),
    ]);
    const ids = [opo && opo.cliente_id, ...vinc.map((v) => v.para_id)].filter(Boolean);
    const contratantes = await Promise.all([...new Set(ids)].map(lerParte));
    const despIds = (calc.despesasReembolsaveisSelecionadas || []).map(Catalogo.idDespesa).filter(Boolean);
    const despesas = Catalogo.despesas().filter((x) => despIds.includes(x.id)).map((x) => x.texto);
    return { ppt, calc, resumo: calc.resumo, opo, empresa: emp, assinantes: ass.filter((a) => a.socio), contratantes, despesas,
      gerais: cat.gerais || [], honorarios: cat.versoes.honorarios.numero, socios: {} };
  }

  async function lerParte(id) {
    if (id.startsWith('org_')) {
      const reg = await Universo.ler('organizacoes', id);
      const atu = (await Universo.listar('atuacoes', { organizacao_id: id }).catch(() => ({ itens: [] }))).itens.filter((a) => !a.arquivado_em);
      const pessoas = await Promise.all(atu.map((a) => Universo.talvez('pessoas', a.pessoa_id).then((p) => p && { ...p, papel: a.papel })));
      const reps = pessoas.filter(Boolean);
      const escolhido = reps.find((p) => p.papel === 'representante') || reps.find((p) => p.papel === 'socio') || null;
      const rep = escolhido ? { id: escolhido.id, nome: escolhido.nome, sens: (await Universo.talvez('pessoas-sensiveis', escolhido.id)) || null, existe: true } : null;
      if (rep) { rep.existe = !!rep.sens; rep.sens = rep.sens || {}; }
      return { id, tipo: 'org', reg, reps, rep, sujo: {}, repSujo: {} };
    }
    const p = await Universo.ler('pessoas', id);
    const sens = await Universo.talvez('pessoas-sensiveis', id);
    return { id, tipo: 'pes', nome: p.nome, reg: p, sens: sens || {}, existe: !!sens, sujo: {} };
  }

  function padraoRasc(Ed) {
    const c = Ed.calc;
    const inicio = c.dataInicio && c.dataInicio >= hojeIso() ? c.dataInicio : hojeIso();
    const etapas = Ed.resumo.etapas || [];
    const cb = etapas.find((x) => x.sigla === 'CB') || etapas.find((x) => /concep/i.test(x.nome)) || etapas[0];
    return {
      plano: { tipo: 'entrada_boletos', parcelas: Math.min(4, c.maxParcelasBoleto || 8), primeiroVenc: somaDias(inicio, 30), marcos: null },
      opcionais: {}, etapaAprovada: cb ? cb.nome : '', inicio, especificas: '', modelo: c.modeloDocumento || 'coluna',
      socio: (Ed.assinantes[0] || {}).id || '',
    };
  }
  const salvarRasc = () => { const { _contratoId, _codigo, _emitidoEm, ...resto } = R; gravarRasc(PPT, { ...resto, _contratoId, _codigo, _emitidoEm }); };

  // ---------------------------------------------------------------- pagamento
  function marcosPadrao() {
    const c = E.calc, vf = E.ppt.valor_total / 100;
    const pct = c.pctEntrada != null ? c.pctEntrada : 0.35;
    const etapas = (E.resumo.fases || []).flatMap((f) => f.etapas);
    const soma = etapas.reduce((s, x) => s + (x.valor || 0), 0);
    const resto = 100 - Math.round(pct * 100);
    const l = [{ descricao: 'na assinatura do contrato', pct: Math.round(pct * 100) }];
    let acum = 0;
    etapas.forEach((x, i) => {
      const p = i === etapas.length - 1 ? resto - acum : Math.round(resto * (soma > 0 ? (x.valor || 0) / soma : 1 / etapas.length));
      acum += p;
      l.push({ descricao: `na entrega da etapa ${x.nome}`, pct: p });
    });
    return vf ? l : l.slice(0, 1);
  }
  function plano() {
    const c = E.calc, vf = E.ppt.valor_total / 100, p = R.plano || {};
    const tipo = p.tipo || 'entrada_boletos';
    if (tipo === 'avista') {
      const desc = c.descontoAvista != null ? c.descontoAvista : 0.08;
      const v = Math.round(vf * (1 - desc) * 100) / 100;
      return { tipo, valorTotal: v, descricao: `O pagamento é feito à vista, com desconto de ${Math.round(desc * 100)}%, na assinatura do contrato`,
        linhas: [{ parcela: 'Parcela única', vencimento: 'na assinatura do contrato', valor: v }] };
    }
    if (tipo === 'cartao') {
      const n = p.parcelas || 1;
      const j = ((DATA && DATA.jurosParcelamento) || []).find((x) => x.parcelas === n);
      const total = Math.round(vf * (1 + (j ? j.juros : 0)) * 100) / 100;
      return { tipo, parcelas: n, valorTotal: total, descricao: `O pagamento é feito no cartão de crédito, em ${n} ${n === 1 ? 'parcela' : 'parcelas'}${j && j.juros ? ', com os encargos do parcelamento incluídos' : ''}`,
        linhas: [{ parcela: `${n}× de ${moeda(total / n)}`, vencimento: 'a partir da assinatura do contrato', valor: total }] };
    }
    if (tipo === 'marcos') {
      const marcos = p.marcos && p.marcos.length ? p.marcos : marcosPadrao();
      let acum = 0;
      const linhas = marcos.map((m, i) => {
        const v = i === marcos.length - 1 ? Math.round((vf - acum) * 100) / 100 : Math.round(vf * (m.pct || 0)) / 100;
        acum += v;
        return { parcela: `${i + 1}ª (${m.pct || 0}%)`, vencimento: m.descricao, valor: v };
      });
      return { tipo, marcos, valorTotal: vf, descricao: 'O pagamento é feito por marcos do serviço, como abaixo', linhas,
        soma: marcos.reduce((s, m) => s + (Number(m.pct) || 0), 0) };
    }
    const pct = c.pctEntrada != null ? c.pctEntrada : 0.35;
    const n = p.parcelas || 4;
    const ent = Math.round(vf * pct * 100) / 100;
    const parc = Math.round(((vf - ent) / n) * 100) / 100;
    const linhas = [{ parcela: 'Entrada', vencimento: 'na assinatura do contrato', valor: ent }];
    for (let i = 0; i < n; i++) {
      linhas.push({ parcela: `${i + 1}ª de ${n}`, vencimento: dataBr(somaMeses(p.primeiroVenc || somaDias(R.inicio, 30), i)),
        valor: i === n - 1 ? Math.round((vf - ent - parc * (n - 1)) * 100) / 100 : parc });
    }
    return { tipo: 'entrada_boletos', parcelas: n, primeiroVenc: p.primeiroVenc, valorTotal: vf, linhas,
      descricao: `O pagamento é feito com entrada de ${Math.round(pct * 100)}% na assinatura do contrato e o restante em ${n} ${n === 1 ? 'boleto' : 'boletos mensais'}` };
  }

  // ---------------------------------------------------------------- contexto do documento
  function socioEscolhido() {
    const a = E.assinantes.find((x) => x.id === R.socio);
    if (!a) return null;
    return { equipe_id: a.id, nome: a.nome_assinatura || a.nome, registro: a.registro_formatado || a.registro || '', tratamento: a.tratamento, tem_assinatura: !!a.tem_assinatura,
      sens: E.socios[a.id] || {} };
  }
  function partesDoc() {
    return E.contratantes.map((p) => p.tipo === 'org'
      ? { tipo: 'org', reg: p.reg, rep: p.rep ? { nome: p.rep.nome, sens: p.rep.sens } : null }
      : { tipo: 'pes', nome: p.nome, sens: p.sens });
  }
  function contexto({ numero = '', data = hojeIso(), previa = true, rubricas = {} } = {}) {
    return {
      numero, data, previa, rubricas, modelo: R.modelo, empresa: E.empresa, socio: socioEscolhido() || {}, contratantes: partesDoc(),
      proposta: { codigo: E.ppt.codigo, resumo: E.resumo, calc: E.calc }, gerais: E.gerais, opcionais: R.opcionais,
      etapaAprovada: R.etapaAprovada, inicio: R.inicio, plano: plano(), despesas: E.despesas, especificas: R.especificas,
    };
  }

  // ---------------------------------------------------------------- o que falta
  function faltas() {
    const f = [];
    const emp = E.empresa || {};
    const empFalta = ['razao_social', 'cnpj', 'logradouro', 'cidade', 'uf', 'cep'].filter((k) => !emp[k]);
    if (empFalta.length) f.push({ passo: 'partes', texto: `Empresa: ${empFalta.join(', ').replace(/_/g, ' ')} (Perfil › Empresa)` });
    if (!emp.pix && !(emp.banco && emp.conta)) f.push({ passo: 'partes', texto: 'Empresa: dados bancários ou chave PIX (Perfil › Empresa)' });
    const s = socioEscolhido();
    if (!s) f.push({ passo: 'partes', texto: E.assinantes.length ? 'Escolha o sócio que assina pela contratada' : 'Nenhum sócio pode assinar contrato (Perfil › Equipe › Pode assinar: contrato)' });
    else {
      const fs = ContratoDoc.faltasParte({ tipo: 'pes', sens: s.sens });
      if (fs.length) f.push({ passo: 'partes', texto: `${s.nome}: ${fs.join(', ')} (Perfil › Equipe › Dados para contrato)` });
    }
    if (!E.contratantes.length) f.push({ passo: 'partes', texto: 'A oportunidade da proposta não tem cliente' });
    E.contratantes.forEach((p) => {
      const fp = ContratoDoc.faltasParte(p.tipo === 'org' ? { tipo: 'org', reg: p.reg, rep: p.rep } : { tipo: 'pes', sens: p.sens });
      if (fp.length) f.push({ passo: 'partes', texto: `${p.tipo === 'org' ? p.reg.nome : p.nome}: ${fp.join(', ')}` });
    });
    if (!R.inicio) f.push({ passo: 'dados', texto: 'Data de início do serviço' });
    const pl = plano();
    if (pl.tipo === 'marcos' && Math.abs(pl.soma - 100) > 0.01) f.push({ passo: 'pagamento', texto: `As parcelas somam ${pl.soma}%: precisam somar 100%` });
    if (pl.tipo === 'entrada_boletos' && !R.plano.primeiroVenc) f.push({ passo: 'pagamento', texto: 'Vencimento do primeiro boleto' });
    if (!E.gerais.length) f.push({ passo: 'clausulas', texto: 'Publique os Honorários com as cláusulas do contrato (Gestor de cláusulas)' });
    return f;
  }

  // ---------------------------------------------------------------- desenho
  const trilha = (atual) => `<nav class="u-trilha" aria-label="Você está em"><a href="#contratos">Contratos</a><span class="sep">/</span><span aria-current="page">${e(atual)}</span></nav>`;
  const campo = (rot, html, cls = '') => `<div class="field ${cls}"><label class="field__label">${e(rot)}</label>${html}</div>`;
  const entrada = (attrs, valor, tipo = 'text') => `<input type="${tipo}" ${attrs} value="${e(valor ?? '')}">`;
  const CIVIS = [['', '—'], ['solteiro', 'Solteiro(a)'], ['casado', 'Casado(a)'], ['uniao_estavel', 'União estável'], ['separado', 'Separado(a)'], ['divorciado', 'Divorciado(a)'], ['viuvo', 'Viúvo(a)']];

  function formPessoa(chave, s, { titulo = '' } = {}) {
    const v = (k) => s[k] ?? '';
    const civil = `<select data-q="${chave}" data-k="estado_civil">${CIVIS.map(([k, r]) => `<option value="${k}" ${v('estado_civil') === k ? 'selected' : ''}>${r}</option>`).join('')}</select>`;
    const marca = (k) => String(v(k)).trim() ? '' : ' ct-ed__falta';
    return `${titulo ? `<p class="ct-ed__sub">${e(titulo)}</p>` : ''}
      ${campo('Nome completo', entrada(`data-q="${chave}" data-k="nome_completo"`, v('nome_completo')), marca('nome_completo'))}
      <div class="row-3">${campo('Nacionalidade', entrada(`data-q="${chave}" data-k="nacionalidade" placeholder="brasileira"`, v('nacionalidade')), marca('nacionalidade'))}
        ${campo('Estado civil', civil, marca('estado_civil'))}
        ${campo('Profissão', entrada(`data-q="${chave}" data-k="profissao"`, v('profissao')), marca('profissao'))}</div>
      <div class="row-3">${campo('CPF', entrada(`data-q="${chave}" data-k="cpf" inputmode="numeric"`, v('cpf') ? ContratoDoc.fmtCpf(v('cpf')) : ''), marca('cpf'))}
        ${campo('RG', entrada(`data-q="${chave}" data-k="rg"`, v('rg')), marca('rg'))}
        ${campo('Órgão emissor', entrada(`data-q="${chave}" data-k="rg_orgao" placeholder="SSP/PB"`, v('rg_orgao')), marca('rg_orgao'))}</div>
      ${formEndereco(chave, s)}`;
  }
  function formEndereco(chave, s) {
    const v = (k) => s[k] ?? '';
    const marca = (k) => String(v(k)).trim() ? '' : ' ct-ed__falta';
    return `<div class="row-3">${campo('CEP', entrada(`data-q="${chave}" data-k="cep" inputmode="numeric" data-cep`, v('cep') ? ContratoDoc.fmtCep(v('cep')) : ''), marca('cep'))}
        ${campo('Logradouro', entrada(`data-q="${chave}" data-k="logradouro"`, v('logradouro')), 'ct-ed__largo' + marca('logradouro'))}</div>
      <div class="row-3">${campo('Número', entrada(`data-q="${chave}" data-k="numero"`, v('numero')), marca('numero'))}
        ${campo('Complemento', entrada(`data-q="${chave}" data-k="complemento"`, v('complemento')))}
        ${campo('Bairro', entrada(`data-q="${chave}" data-k="bairro"`, v('bairro')), marca('bairro'))}</div>
      <div class="row-2">${campo('Cidade', entrada(`data-q="${chave}" data-k="cidade"`, v('cidade')), marca('cidade'))}
        ${campo('UF', entrada(`data-q="${chave}" data-k="uf" maxlength="2"`, v('uf')), marca('uf'))}</div>`;
  }

  function htmlPartes() {
    const emp = E.empresa || {};
    const s = socioEscolhido();
    const opcoesSocio = E.assinantes.map((a) => `<option value="${a.id}" ${a.id === R.socio ? 'selected' : ''}>${e(a.nome_assinatura || a.nome)}${a.registro_formatado || a.registro ? ' · ' + e(a.registro_formatado || a.registro) : ''}</option>`).join('');
    const contratada = `<div class="ct-ed__parte">
        <p class="ct-ed__papel">Contratada</p>
        <p class="ct-ed__resumo"><b>${e(emp.razao_social || emp.nome || 'Empresa sem razão social')}</b>${emp.cnpj ? ` · CNPJ ${e(ContratoDoc.fmtCnpj(emp.cnpj))}` : ''}<br>
          <span class="small muted">${e(ContratoDoc.endereco(emp) || 'sem endereço')}${emp.pix || emp.banco ? ' · dados bancários cadastrados' : ''}</span></p>
        ${campo('Sócio que assina pela contratada', E.assinantes.length ? `<select id="ed-socio"><option value="">—</option>${opcoesSocio}</select>` : '<p class="small muted">Nenhum sócio marcado para assinar contratos na Equipe.</p>')}
        ${s ? `<p class="small muted">${e(ContratoDoc.qualifPessoa(s.nome, s.sens))}${s.registro ? ', ' + e(s.registro) : ''}. Os dados da empresa e do sócio se editam em <a href="/#/perfil">Perfil</a>.</p>` : ''}
      </div>`;
    const partes = E.contratantes.map((p, i) => {
      const papel = E.contratantes.length > 1 ? `Contratante ${i + 1}` : 'Contratante';
      if (p.tipo === 'pes') {
        return `<div class="ct-ed__parte" data-parte="${p.id}"><p class="ct-ed__papel">${papel} · pessoa física</p>
          <p class="ct-ed__resumo"><b>${e(p.nome)}</b> <a class="small" href="contatos.html#${p.id}">ficha nos Contatos</a></p>
          ${formPessoa(p.id, p.sens)}</div>`;
      }
      const r = p.reg;
      const v = (k) => r[k] ?? '';
      const marca = (k) => String(v(k)).trim() ? '' : ' ct-ed__falta';
      const reps = p.reps.map((x) => `<option value="${x.id}" ${p.rep && p.rep.id === x.id ? 'selected' : ''}>${e(x.nome)} · ${e(x.papel)}</option>`).join('');
      return `<div class="ct-ed__parte" data-parte="${p.id}"><p class="ct-ed__papel">${papel} · pessoa jurídica</p>
        <p class="ct-ed__resumo"><b>${e(r.nome)}</b> <a class="small" href="contatos.html#${p.id}">ficha nos Contatos</a></p>
        <div class="row-2">${campo('Razão social', entrada(`data-org="${p.id}" data-k="razao_social"`, v('razao_social')), marca('razao_social'))}
          ${campo('CNPJ', entrada(`data-org="${p.id}" data-k="cnpj" inputmode="numeric"`, v('cnpj') ? ContratoDoc.fmtCnpj(v('cnpj')) : ''), marca('cnpj'))}</div>
        ${formEndereco('org:' + p.id, r)}
        ${campo('Representante legal', `<select data-rep="${p.id}"><option value="">—</option>${reps}<option value="+">+ Cadastrar representante</option></select>`, p.rep ? '' : 'ct-ed__falta')}
        ${p.rep && !p.rep.id ? campo('Nome do representante', entrada(`data-repnome="${p.id}"`, p.rep.nome)) : ''}
        ${p.rep ? formPessoa('rep:' + p.id, p.rep.sens, { titulo: `Qualificação de ${p.rep.nome || 'representante'}` }) : ''}
      </div>`;
    }).join('');
    return contratada + partes + '<p class="field__hint">Os campos destacados faltam para a qualificação completa. O que você preencher aqui vai para os Contatos ao salvar o rascunho ou ao emitir; nada disso fica guardado neste computador.</p>';
  }

  function htmlDados() {
    const usa = ContratoDoc.clausulasAtivas(contexto()).length && (E.gerais || []).some((c) => /\{etapa_aprovada\}/.test(c.texto) && ContratoDoc.entra(c, contexto()));
    const etapas = E.resumo.etapas || [];
    return `<div class="row-2">${campo('Início do serviço', entrada('id="ed-inicio"', R.inicio, 'date'))}
        ${usa ? campo('Etapa cuja aprovação trava as soluções', `<select id="ed-etapa">${etapas.map((x) => `<option ${x.nome === R.etapaAprovada ? 'selected' : ''}>${e(x.nome)}</option>`).join('')}</select>`) : ''}</div>
      ${campo('Disposições específicas deste contrato (opcional)', `<textarea id="ed-especificas" rows="3" placeholder="Cada parágrafo vira um item da seção Encerramento e disposições gerais.">${e(R.especificas || '')}</textarea>`)}`;
  }

  function htmlPagamento() {
    const c = E.calc, pl = plano();
    const tipos = [['entrada_boletos', 'Entrada + boletos'], ['avista', 'À vista'], ['cartao', 'Cartão de crédito'], ['marcos', 'Por marcos']];
    let extra = '';
    if (pl.tipo === 'entrada_boletos') {
      const max = Math.max(c.maxParcelasBoleto || 8, 10);
      extra = `<div class="row-2">${campo('Boletos depois da entrada', `<select id="ed-parcelas">${Array.from({ length: max }, (_, i) => i + 1).map((n) => `<option value="${n}" ${n === pl.parcelas ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}
        ${campo('Vencimento do primeiro boleto', entrada('id="ed-venc"', R.plano.primeiroVenc || '', 'date'))}</div>`;
    } else if (pl.tipo === 'cartao') {
      const opts = ((DATA && DATA.jurosParcelamento) || []).filter((x) => x.parcelas <= (c.maxParcelasCartao || 8));
      extra = campo('Parcelas no cartão', `<select id="ed-parcelas">${opts.map((x) => `<option value="${x.parcelas}" ${x.parcelas === pl.parcelas ? 'selected' : ''}>${x.parcelas}× · ${moeda(E.ppt.valor_total / 100 * (1 + x.juros))}</option>`).join('')}</select>`);
    } else if (pl.tipo === 'marcos') {
      extra = `<div class="ct-ed__marcos">${pl.marcos.map((m, i) => `<div class="ct-ed__marco">
          <input type="number" min="0" max="100" step="1" data-marco-pct="${i}" value="${m.pct}" aria-label="Percentual da parcela ${i + 1}"><span class="small muted">%</span>
          <input type="text" data-marco-desc="${i}" value="${e(m.descricao)}" aria-label="Quando vence a parcela ${i + 1}"></div>`).join('')}
        <p class="field__hint">Soma: <b>${pl.soma}%</b>${Math.abs(pl.soma - 100) > 0.01 ? ' (precisa dar 100%)' : ''}. <button type="button" class="btn-link" id="ed-marcos-padrao">Voltar à divisão pelas etapas</button></p></div>`;
    }
    return `<p class="ct-ed__total">Valor do contrato <b>${moeda(pl.valorTotal)}</b> <span class="small muted">· proposta ${e(E.ppt.codigo)}: ${e(fmtCentavos(E.ppt.valor_total))}</span></p>
      ${campo('Forma de pagamento', `<div class="seletor" role="group" aria-label="Forma de pagamento">${tipos.map(([k, r]) => `<button type="button" data-plano="${k}" class="${k === pl.tipo ? 'is-on' : ''}" aria-pressed="${k === pl.tipo}">${r}</button>`).join('')}</div>`)}
      ${extra}
      <table class="ct-ed__tabela"><thead><tr><th>Parcela</th><th>Vencimento</th><th class="tabular">Valor</th></tr></thead>
        <tbody>${pl.linhas.map((l) => `<tr><td>${e(l.parcela)}</td><td>${e(l.vencimento)}</td><td class="tabular">${moeda(l.valor)}</td></tr>`).join('')}</tbody></table>`;
  }

  function htmlClausulas() {
    const ctx = contexto();
    const cond = ContratoDoc.condicoes(ctx);
    const COND = ContratoMinuta.CONDICOES;
    const porSecao = ContratoMinuta.SECOES.map((sec) => {
      const l = (E.gerais || []).filter((c) => c.secao === sec.n && c.tipo !== 'fixa').sort((a, b) => a.ordem - b.ordem);
      if (!l.length) return '';
      return `<div class="ct-ed__secao"><p class="ct-ed__sub">${sec.n}. ${e(sec.nome)}</p>${l.map((c) => {
        const foraCond = c.condicao && !cond[c.condicao];
        const on = ContratoDoc.entra(c, ctx);
        const trava = foraCond;
        return `<label class="check-row ct-ed__cl${foraCond ? ' ct-ed__cl--fora' : ''}"><input type="checkbox" data-opcional="${c.id}" ${on ? 'checked' : ''} ${trava ? 'disabled' : ''}>
          <span class="check-row__box"><svg viewBox="0 0 20 20" fill="none"><path d="M4 10l4 4 8-8" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
          <span class="check-row__text small"><b>${e(c.titulo || 'Cláusula')}</b>${c.condicao ? ` <span class="etq etq--opcional">${e(COND[c.condicao] || c.condicao)}</span>` : ''}<br>
          <span class="muted">${e(c.texto.replace(/\{proposta\}/g, E.ppt.codigo).replace(/\{etapa_aprovada\}/g, R.etapaAprovada || '—'))}</span></span></label>`;
      }).join('')}</div>`;
    }).join('');
    const ev = E.resumo.clausulas || [];
    const fixas = (E.gerais || []).filter((c) => c.tipo === 'fixa').length;
    return `${fixas ? `<p class="small muted">${fixas} cláusulas fixas entram sempre e aparecem na prévia, no passo 5. Aqui ficam as que se escolhem em cada contrato e as que entram conforme o contrato.</p>` : ''}
      ${ev.length ? `<div class="ct-ed__secao"><p class="ct-ed__sub">Da proposta ${e(E.ppt.codigo)} (seção Escopo)</p><ul class="ct-ed__lista">${ev.map((t) => `<li>${e(t)}</li>`).join('')}</ul></div>` : ''}
      ${porSecao || '<p class="small muted">As cláusulas do contrato ainda não foram publicadas (Gestor de cláusulas › Publicar versão).</p>'}`;
  }

  function htmlRevisao() {
    const f = faltas();
    return `${f.length ? `<div class="field-group pendencias"><p class="ct-ed__sub">Falta para emitir</p>${f.map((x) => `<button type="button" class="pendencia" data-ir="${x.passo}">${e(x.texto)}</button>`).join('')}</div>` : ''}
      <div class="previa-doc__barra"><span class="field__label" style="margin:0">Folha</span><div class="seletor" id="ed-modelos" role="group" aria-label="Folha do documento"></div>
        <span class="field__hint" style="margin:0">${R._codigo ? `Contrato ${e(R._codigo)}.` : 'Sem número: ele só é gerado ao emitir.'} A rubrica entra só no documento emitido.</span></div>
      <div class="previa-doc" id="ed-previa"><p class="small muted">Montando a prévia…</p></div>`;
  }

  const PASSOS = [
    { id: 'partes', titulo: 'Partes', html: htmlPartes },
    { id: 'dados', titulo: 'Dados do contrato', html: htmlDados },
    { id: 'pagamento', titulo: 'Pagamento', html: htmlPagamento },
    { id: 'clausulas', titulo: 'Cláusulas', html: htmlClausulas },
    { id: 'revisao', titulo: 'Revisão e PDF', html: htmlRevisao },
  ];

  function desenharEditor() {
    const caixa = document.getElementById('ct-editor');
    const cliente = E.contratantes.map((p) => p.tipo === 'org' ? p.reg.nome : p.nome).join(', ');
    caixa.innerHTML = `<div class="ct-ed">${trilha(R._codigo || `Contrato da proposta ${E.ppt.codigo}`)}
      ${V.cabecalho(R._codigo ? `Contrato ${R._codigo}` : 'Emitir contrato', e(`${E.ppt.codigo} · ${cliente || 'sem cliente'} · ${E.resumo.servico || E.ppt.titulo || ''}`))}
      ${PASSOS.map((p, i) => `<section class="ct-ed__passo" id="passo-${p.id}"><h2 class="ct-ed__titulo"><span class="ct-ed__num">${i + 1}</span>${e(p.titulo)}</h2><div class="ct-ed__corpo" data-corpo="${p.id}">${p.html()}</div></section>`).join('')}
      <div class="orc-emitir" id="ed-emitir" role="region" aria-label="Emitir"></div></div>`;
    ligarEditor();
    barra();
    previa(true);
  }
  function redesenhar(...ids) {
    for (const id of ids) {
      const p = PASSOS.find((x) => x.id === id);
      const alvo = document.querySelector(`[data-corpo="${id}"]`);
      if (!p || !alvo) continue;
      if (id === 'revisao') { const pr = document.getElementById('ed-previa'); const f = pr && pr.firstElementChild; alvo.innerHTML = p.html(); if (f && folhasPrevia) document.getElementById('ed-previa').replaceChildren(folhasPrevia); }
      else alvo.innerHTML = p.html();
    }
    ligarEditor();
    barra();
  }

  function ligarEditor() {
    const raiz = document.getElementById('ct-editor');
    const socio = raiz.querySelector('#ed-socio');
    if (socio) socio.onchange = async () => { R.socio = socio.value; salvarRasc(); await lerSocio(); redesenhar('partes', 'revisao'); previa(); };
    // qualificação: pessoa (id), representante (rep:org), endereço da organização (org:id)
    raiz.querySelectorAll('[data-q]').forEach((inp) => {
      inp.oninput = inp.onchange = () => {
        const [k1, k2] = inp.dataset.q.includes(':') ? inp.dataset.q.split(':') : ['pes', inp.dataset.q];
        const p = E.contratantes.find((x) => x.id === k2);
        let v = inp.value;
        if (['cpf', 'cep'].includes(inp.dataset.k)) v = v.replace(/\D/g, '');
        if (inp.dataset.k === 'uf') v = v.toUpperCase();
        if (k1 === 'pes') { p.sens[inp.dataset.k] = v; p.sujo[inp.dataset.k] = true; }
        if (k1 === 'rep') { p.rep.sens[inp.dataset.k] = v; p.repSujo[inp.dataset.k] = true; }
        if (k1 === 'org') { p.reg[inp.dataset.k] = v; p.sujo[inp.dataset.k] = true; }
        inp.closest('.field')?.classList.toggle('ct-ed__falta', !String(v).trim() && inp.dataset.k !== 'complemento');
        if (inp.dataset.k === 'cep' && v.length === 8 && inp.dataset.cep !== undefined && typeof consultarCep === 'function') completarCep(inp, k1, p, v);
        barra(); previa();
      };
    });
    raiz.querySelectorAll('[data-org]').forEach((inp) => {
      inp.oninput = () => {
        const p = E.contratantes.find((x) => x.id === inp.dataset.org);
        p.reg[inp.dataset.k] = inp.dataset.k === 'cnpj' ? inp.value.replace(/\D/g, '') : inp.value;
        p.sujo[inp.dataset.k] = true;
        inp.closest('.field')?.classList.toggle('ct-ed__falta', !inp.value.trim());
        barra(); previa();
      };
    });
    raiz.querySelectorAll('[data-rep]').forEach((sel) => {
      sel.onchange = async () => {
        const p = E.contratantes.find((x) => x.id === sel.dataset.rep);
        if (sel.value === '+') p.rep = { id: null, nome: '', sens: {}, existe: false };
        else if (!sel.value) p.rep = null;
        else {
          const x = p.reps.find((r) => r.id === sel.value);
          const sens = await Universo.talvez('pessoas-sensiveis', x.id);
          p.rep = { id: x.id, nome: x.nome, sens: sens || {}, existe: !!sens };
        }
        p.repSujo = {};
        redesenhar('partes', 'revisao'); previa();
      };
    });
    raiz.querySelectorAll('[data-repnome]').forEach((inp) => {
      inp.oninput = () => { const p = E.contratantes.find((x) => x.id === inp.dataset.repnome); p.rep.nome = inp.value; barra(); previa(); };
    });
    const ini = raiz.querySelector('#ed-inicio');
    if (ini) ini.onchange = () => { R.inicio = ini.value; salvarRasc(); redesenhar('pagamento', 'revisao'); previa(); };
    const et = raiz.querySelector('#ed-etapa');
    if (et) et.onchange = () => { R.etapaAprovada = et.value; salvarRasc(); redesenhar('clausulas'); previa(); };
    const esp = raiz.querySelector('#ed-especificas');
    if (esp) esp.oninput = () => { R.especificas = esp.value; salvarRasc(); previa(); };
    raiz.querySelectorAll('[data-plano]').forEach((b) => b.onclick = () => {
      const t = b.dataset.plano;
      R.plano = { ...R.plano, tipo: t };
      if (t === 'cartao') R.plano.parcelas = Math.min(R.plano.parcelas || 1, E.calc.maxParcelasCartao || 8);
      if (t === 'marcos' && !(R.plano.marcos && R.plano.marcos.length)) R.plano.marcos = marcosPadrao();
      salvarRasc(); redesenhar('pagamento', 'revisao'); previa();
    });
    const parc = raiz.querySelector('#ed-parcelas');
    if (parc) parc.onchange = () => { R.plano.parcelas = Number(parc.value); salvarRasc(); redesenhar('pagamento', 'revisao'); previa(); };
    const venc = raiz.querySelector('#ed-venc');
    if (venc) venc.onchange = () => { R.plano.primeiroVenc = venc.value; salvarRasc(); redesenhar('pagamento', 'revisao'); previa(); };
    raiz.querySelectorAll('[data-marco-pct]').forEach((inp) => inp.onchange = () => {
      R.plano.marcos[Number(inp.dataset.marcoPct)].pct = Number(inp.value) || 0; salvarRasc(); redesenhar('pagamento', 'revisao'); previa();
    });
    raiz.querySelectorAll('[data-marco-desc]').forEach((inp) => inp.onchange = () => {
      R.plano.marcos[Number(inp.dataset.marcoDesc)].descricao = inp.value.trim() || 'a combinar'; salvarRasc(); redesenhar('pagamento'); previa();
    });
    const mp = raiz.querySelector('#ed-marcos-padrao');
    if (mp) mp.onclick = () => { R.plano.marcos = marcosPadrao(); salvarRasc(); redesenhar('pagamento', 'revisao'); previa(); };
    raiz.querySelectorAll('[data-opcional]').forEach((cb) => cb.onchange = () => {
      R.opcionais = { ...R.opcionais, [cb.dataset.opcional]: cb.checked }; salvarRasc(); redesenhar('dados', 'clausulas'); previa();
    });
    raiz.querySelectorAll('[data-ir]').forEach((b) => b.onclick = () => {
      const alvo = document.getElementById('passo-' + b.dataset.ir);
      if (alvo) alvo.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
    desenharModelos();
  }

  async function completarCep(inp, k1, p, cep) {
    const r = await consultarCep(cep);
    if (!r) return;
    const alvo = k1 === 'rep' ? p.rep.sens : k1 === 'org' ? p.reg : p.sens;
    const sujo = k1 === 'rep' ? p.repSujo : p.sujo;
    for (const k of ['logradouro', 'bairro', 'cidade', 'uf']) if (!String(alvo[k] || '').trim() && r[k]) { alvo[k] = r[k]; sujo[k] = true; }
    redesenhar('partes', 'revisao'); previa();
  }

  let modelos = null;
  async function desenharModelos() {
    const box = document.getElementById('ed-modelos');
    if (!box) return;
    modelos = modelos || await PropostaDoc.modelos();
    box.innerHTML = modelos.map((m) => `<button type="button" data-modelo="${e(m.id)}" class="${m.id === R.modelo ? 'is-on' : ''}" aria-pressed="${m.id === R.modelo}" title="${e(m.descricao || '')}">${e(m.nome)}</button>`).join('');
    box.querySelectorAll('[data-modelo]').forEach((b) => b.onclick = () => { R.modelo = b.dataset.modelo; salvarRasc(); desenharModelos(); previa(true); });
  }

  function escalar() {
    const alvo = document.getElementById('ed-previa');
    if (alvo) alvo.style.setProperty('--k', String(Math.min(0.8, ((alvo.clientWidth || 794) - 24) / 794)));
  }
  window.addEventListener('resize', escalar);
  function previa(agora) {
    clearTimeout(tPrevia);
    tPrevia = setTimeout(async () => {
      if (!E || document.getElementById('ct-editor').hidden) return;
      const ctx = contexto({ numero: R._codigo || '', data: R._emitidoEm || hojeIso() });
      const d = ContratoDoc.doc(ctx);
      const assinatura = JSON.stringify(d);
      const alvo = document.getElementById('ed-previa');
      if (assinatura === assinaturaPrevia && folhasPrevia) { if (alvo && !alvo.contains(folhasPrevia)) { alvo.replaceChildren(folhasPrevia); escalar(); } return; }
      try {
        const nova = document.createElement('div');
        nova.className = 'previa-doc__folhas';
        nova.style.cssText = 'position:fixed;left:-20000px;top:0;width:794px;';
        document.body.append(nova);
        await PropostaDoc.montar(nova, d);
        nova.style.cssText = '';
        folhasPrevia = nova; assinaturaPrevia = assinatura;
        const a2 = document.getElementById('ed-previa');
        if (a2) { a2.replaceChildren(nova); escalar(); } else nova.remove();
      } catch (x) {
        const a2 = document.getElementById('ed-previa');
        if (a2 && !folhasPrevia) a2.innerHTML = `<p class="small muted">Ainda não dá para montar a prévia (${e(x.message)}).</p>`;
      }
    }, agora ? 0 : 700);
  }

  function barra() {
    const bar = document.getElementById('ed-emitir');
    if (!bar) return;
    const f = faltas();
    const rot = R._codigo ? `Gerar o PDF de ${R._codigo}` : 'Emitir contrato';
    bar.innerHTML = `<span class="orc-emitir__estado">${erroEmitir ? `<span class="orc-emitir__erro">${e(erroEmitir)}</span>`
        : f.length ? `<button type="button" class="orc-emitir__falta" id="ed-falta">Falta ${f.length} ${f.length === 1 ? 'item' : 'itens'} para emitir</button>` : 'Tudo preenchido.'}
        <span class="orc-emitir__salvo">Rascunho neste computador; dados pessoais nos Contatos.</span></span>
      <button type="button" class="orc-emitir__btn" id="ed-salvar">Salvar rascunho</button>
      <button type="button" class="orc-emitir__btn orc-emitir__btn--forte" id="ed-ok" ${f.length || emitindo ? 'disabled' : ''}>${emitindo ? 'Emitindo…' : e(rot)}</button>`;
    const fb = document.getElementById('ed-falta');
    if (fb) fb.onclick = () => document.getElementById('passo-revisao').scrollIntoView({ block: 'start' });
    document.getElementById('ed-salvar').onclick = async () => {
      try { await salvarContatos(); salvarRasc(); location.hash = '#contratos'; }
      catch (x) { erroEmitir = 'Não consegui gravar nos Contatos: ' + erroDe(x); barra(); }
    };
    document.getElementById('ed-ok').onclick = emitir;
  }

  async function lerSocio() {
    const a = E.assinantes.find((x) => x.id === R.socio);
    if (!a || E.socios[a.id]) return;
    E.socios[a.id] = (await Universo.talvez('pessoas-sensiveis', a.pessoa_id).catch(() => null)) || {};
  }

  // ---------------------------------------------------------------- gravar nos Contatos
  const SENS = ['nome_completo', 'nacionalidade', 'estado_civil', 'profissao', 'cpf', 'rg', 'rg_orgao', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'cep'];
  const ORG = ['razao_social', 'cnpj', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'cep'];
  const so = (o, ks, sujo) => Object.fromEntries(ks.filter((k) => sujo[k]).map((k) => [k, String(o[k] ?? '').trim() || null]));
  async function gravarSens(id, sens, sujo, existe) {
    const m = so(sens, SENS, sujo);
    if (!Object.keys(m).length) return { sens, existe };
    const atual = existe ? await Universo.talvez('pessoas-sensiveis', id) : null;
    const reg = atual ? await Universo.alterar('pessoas-sensiveis', id, { versao: atual.versao, ...m }) : await Universo.criar('pessoas-sensiveis', { id, ...m });
    return { sens: { ...sens, ...reg }, existe: true };
  }
  async function salvarContatos() {
    for (const p of E.contratantes) {
      if (p.tipo === 'pes') {
        const r = await gravarSens(p.id, p.sens, p.sujo, p.existe);
        Object.assign(p, { sens: r.sens, existe: r.existe, sujo: {} });
        continue;
      }
      const m = so(p.reg, ORG, p.sujo);
      if (Object.keys(m).length) { const atual = await Universo.ler('organizacoes', p.id); p.reg = await Universo.alterar('organizacoes', p.id, { versao: atual.versao, ...m }); p.sujo = {}; }
      if (p.rep && !p.rep.id && p.rep.nome.trim()) {
        const pes = await Universo.criar('pessoas', { nome: p.rep.nome.trim() });
        await Universo.criar('atuacoes', { pessoa_id: pes.id, organizacao_id: p.id, papel: 'representante' });
        p.rep.id = pes.id; p.reps.push({ ...pes, papel: 'representante' });
        p.repSujo = Object.fromEntries(SENS.map((k) => [k, !!p.rep.sens[k]]));
      }
      if (p.rep && p.rep.id) { const r = await gravarSens(p.rep.id, p.rep.sens, p.repSujo, p.rep.existe); Object.assign(p.rep, { sens: r.sens, existe: r.existe }); p.repSujo = {}; }
    }
  }

  // ---------------------------------------------------------------- emitir
  async function rubrica(ctrId) {
    const s = socioEscolhido();
    if (!s || !s.tem_assinatura) return {};
    try {
      const res = await Universo.bruto(`equipe/${s.equipe_id}/assinatura?uso=contrato&registro=${encodeURIComponent(ctrId)}`);
      const blob = await res.blob();
      const url = await new Promise((ok, erro) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = erro; f.readAsDataURL(blob); });
      return { [s.equipe_id]: url };
    } catch (x) { console.warn('rubrica', x); return {}; }
  }
  function retrato() {
    const pl = plano();
    const cond = ContratoDoc.condicoes(contexto());
    return {
      proposta: E.ppt.codigo, honorarios: E.honorarios, modelo: R.modelo, inicio: R.inicio, etapa_aprovada: R.etapaAprovada, especificas: R.especificas || '',
      socio_equipe_id: R.socio, plano: { tipo: pl.tipo, parcelas: pl.parcelas || null, primeiroVenc: R.plano.primeiroVenc || null, marcos: pl.marcos || null,
        descricao: pl.descricao, linhas: pl.linhas, valorTotal: pl.valorTotal },
      opcionais: Object.fromEntries((E.gerais || []).filter((c) => c.tipo === 'opcional').map((c) => [c.id, ContratoDoc.entra(c, contexto(), cond)])),
      clausulas: ContratoDoc.clausulasAtivas(contexto()).map((c) => c.id),
      contratantes: E.contratantes.map((p) => ({ id: p.id, representante_id: p.rep ? p.rep.id : null })),
    };
  }
  async function emitir() {
    if (emitindo || faltas().length) return;
    emitindo = true; erroEmitir = ''; barra();
    try {
      await salvarContatos();
      if (!R._contratoId) {
        const ctr = await Universo.criar('contratos', { proposta_id: E.ppt.id, tipo: 'principal', situacao: 'enviado', valor_total: centavos(plano().valorTotal), conteudo: retrato() });
        Object.assign(R, { _contratoId: ctr.id, _codigo: ctr.codigo, _emitidoEm: ctr.emitido_em || hojeIso() });
        salvarRasc();
      }
      const ctx = contexto({ numero: R._codigo, data: R._emitidoEm, previa: false, rubricas: await rubrica(R._contratoId) });
      const blob = await PropostaDoc.pdf(ContratoDoc.doc(ctx));
      const nome = ContratoDoc.nomeArquivo(R._codigo, ctx);
      const atual = await Universo.ler('contratos', R._contratoId);
      if (!atual.arquivo_pdf_id) {
        const arq = await Universo.enviarArquivo(blob, { dono_id: R._contratoId, nome_original: nome, categoria: 'contrato' });
        await Universo.alterar('contratos', R._contratoId, { versao: atual.versao, arquivo_pdf_id: arq.id });
      }
      baixarBlob(blob, nome);
      const codigo = R._codigo;
      apagarRasc(PPT);
      emitindo = false;
      try { sessionStorage.setItem('vendas:contrato-emitido', codigo); } catch (_) { /* segue */ }
      try { localStorage.removeItem('vendas:copia:contratos:pagina'); } catch (_) { /* segue */ }
      location.hash = '#contratos';
    } catch (x) {
      console.error(x);
      erroEmitir = `Não consegui emitir: ${erroDe(x)}. Tente de novo.`;
      emitindo = false;
      barra();
      redesenhar('revisao');
    }
  }

  // ---------------------------------------------------------------- rota
  async function rota() {
    const h = location.hash.slice(1);
    if (h.startsWith('emitir/')) {
      const id = decodeURIComponent(h.slice(7));
      await abrirEditor(id);
      await lerSocio().catch(() => {});
      if (E) { redesenhar('partes', 'revisao'); previa(); }
      window.scrollTo(0, 0);
      return true;
    }
    E = null;
    await abrirLista();
    return false;
  }

  return { rota, abrirLista };
})();
