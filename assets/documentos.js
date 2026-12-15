// Página Documentos do hub (#/documentos): emitir carta (com a opção ofício), declaração e memorando,
// e baixar as folhas em branco. O conteúdo fica no banco do Universo (/api/v1/documentos); o desenho
// da folha vem da Marca (marca.odisse.com.br/v1/documentos/documentos.js), que todas as ferramentas usam.
//
// Rotas: #/documentos (lista) · #/documentos/novo/<tipo>[?modelo=ficha] · #/documentos/<id>
//
// Quem assina: seletor comum (base/v1/assinantes.js) com a equipe que pode assinar documentos. O documento guarda a
// cópia de cada assinante. A rubrica (iniciais) sai abaixo da identificação: na prévia, só a caixa do lugar dela;
// a imagem é lida da Equipe só ao baixar o PDF (cada leitura vai para o histórico).

import { seletorAssinantes } from '../base/v1/assinantes.js';
import { lerCopia, gravarCopia, apagarCopia, igual, imagemGuardada } from './memoria.js';
import { textoEmBlocos } from './texto-blocos.js';

const MONTADOR = 'https://marca.odisse.com.br/v1/documentos/documentos.js';

const TIPOS = {
  carta: { nome: 'Carta', sigla: 'CA' },
  oficio: { nome: 'Ofício', sigla: 'CA', tipo: 'carta', oficio: 1 },
  declaracao: { nome: 'Declaração', sigla: 'DE' },
  memorando: { nome: 'Memorando', sigla: 'MI' },
};
const NOME_TIPO = (d) => (d.tipo === 'carta' && d.oficio ? 'Ofício' : TIPOS[d.tipo]?.nome || d.tipo);
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const hoje = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const porExtenso = (d) => { if (!d) return ''; const [a, m, dia] = d.split('-').map(Number); return `${dia} de ${MESES[m - 1]} de ${a}`; };
const curta = (d) => (d ? d.split('-').reverse().join('/') : '');

// Registro do banco → conteúdo para o montador da Marca. É aqui que o tipo decide os campos;
// a folha (Coluna ou Ficha) é só formatação. `rubricas` (equipe_id → endereço da imagem) só na emissão;
// sem ele, quem tem rubrica aparece com a caixa do lugar dela.
export function paraMontador(d, rubricas = null) {
  const ficha = d.modelo === 'ficha';
  const data = ficha ? curta(d.data) : [d.local, porExtenso(d.data)].filter(Boolean).join(', ');
  const num = { rotulo: 'Nº', valor: d.codigo || 'ao salvar' };
  const c = [];
  if (d.tipo === 'carta') {
    c.push({ rotulo: 'Para', valor: d.destinatario || '' }, { rotulo: 'Data', valor: data }, num);
    if (d.oficio && d.referencia) c.push({ rotulo: 'Referência', valor: d.referencia, largo: true });
    if (d.assunto) c.push({ rotulo: 'Assunto', valor: d.assunto, largo: true });
  } else if (d.tipo === 'memorando') {
    c.push({ rotulo: 'Para', valor: d.destinatario || '' }, { rotulo: 'De', valor: d.remetente || '' }, { rotulo: 'Data', valor: data }, num);
    if (d.assunto) c.push({ rotulo: 'Assunto', valor: d.assunto, largo: true });
  } else {
    c.push({ rotulo: 'Data', valor: data }, num);
    if (d.destinatario) c.splice(0, 0, { rotulo: 'Para', valor: d.destinatario });
  }
  let ass = [];
  try { ass = typeof d.assinaturas === 'string' ? JSON.parse(d.assinaturas) : d.assinaturas || []; } catch { ass = []; }
  return {
    modelo: d.modelo || 'coluna', miolo: 'texto', codigo: d.codigo || '', campos: c,
    titulo: d.tipo === 'declaracao' ? (d.titulo || 'Declaração') : d.titulo || '',
    saudacao: d.saudacao || '', blocos: textoEmBlocos(d.corpo), fecho: d.fecho || '',
    assinaturas: ass.map((a) => ({ nome: a.nome, cargo: a.cargo, registro: a.registro,
      rubrica: !a.equipe_id || !a.rubrica ? undefined : rubricas ? rubricas[a.equipe_id] : 'caixa' })),
    anexos: d.oficio ? d.anexos || '' : '',
  };
}

// Folhas em branco (sem número): para baixar e usar fora do Universo.
const BRANCAS = [
  { id: 'coluna', nome: 'Coluna em branco', desc: 'Comunicados e textos livres.', doc: { modelo: 'coluna', miolo: 'vazio' } },
  { id: 'ficha', nome: 'Ficha em branco', desc: 'Tabela de campos para preencher à mão.', doc: { modelo: 'ficha', miolo: 'vazio',
    campos: [{ rotulo: 'Para', valor: '' }, { rotulo: 'Data', valor: '' }, { rotulo: 'Nº', valor: '' }, { rotulo: 'Assunto', valor: '', largo: true }] } },
  { id: 'levantamento', nome: 'Levantamento', desc: 'Ficha com quadrícula de pontos de 5 mm.', doc: { modelo: 'ficha', miolo: 'pontos',
    campos: [{ rotulo: 'Projeto', valor: '' }, { rotulo: 'Ambiente', valor: '' }, { rotulo: 'Data', valor: '' }, { rotulo: 'Folha', valor: '' }] } },
];

// Modelo das folhas (lista de Documentos): um documento de exemplo com todos os blocos, montado pelo mesmo
// caminho dos documentos de verdade (texto → blocos → montador da Marca). É aqui que o modelo é visto e conferido.
const EXEMPLO = `Este texto mostra todos os blocos que as folhas aceitam. O mesmo desenho vale para cartas, propostas, contratos e qualquer documento das ferramentas.

# Seção
Título de seção: nunca fica sozinho na base da folha.

- Lista com travessão
- Item longo, que quebra em mais de uma linha e mantém o recuo do texto alinhado depois do travessão
1. Lista numerada
2. A numeração sai em ordem

# Tabela
| Etapa | Prazo | Parcela |
|---|---:|---:|
| Concepção Esquemática | 3 semanas | 20% |
| Concepção Básica | 4 semanas | 25% |
| Projeto Legal | 2 semanas | 15% |
| Projeto Executivo | 6 semanas | 40% |
|---|---|---|
| Total | 15 semanas | 100% |

> Nota: texto pequeno, para ressalvas e observações.

**Parágrafo em negrito, para destaques como a validade da proposta.**`;
const MARCAS = [
  ['(linha em branco)', 'novo parágrafo'], ['# Título', 'seção'], ['- item', 'lista com travessão'], ['1. item', 'lista numerada'],
  ['| a | b |', 'tabela (linhas seguidas)'], ['|---|---:|', 'na 2ª linha: cabeçalho; ---: à direita, :---: ao centro'],
  ['|---| antes da última', 'última linha vira o total'], ['> texto', 'nota (texto pequeno)'], ['**texto**', 'parágrafo em negrito'],
];

const CAMPOS = { // o que cada tipo mostra no formulário
  carta: ['modelo', 'oficio', 'data', 'local', 'destinatario', 'referencia', 'assunto', 'saudacao', 'corpo', 'fecho', 'assinaturas', 'anexos', 'observacoes'],
  declaracao: ['modelo', 'data', 'local', 'destinatario', 'titulo', 'corpo', 'fecho', 'assinaturas', 'observacoes'],
  memorando: ['modelo', 'data', 'remetente', 'destinatario', 'assunto', 'corpo', 'assinaturas', 'observacoes'],
};
const ROTULOS = {
  destinatario: ['Para', 'Uma informação por linha: nome, cargo, organização, endereço.'],
  remetente: ['De', ''], referencia: ['Referência', 'Processo, protocolo ou documento a que o ofício responde.'],
  assunto: ['Assunto', ''], titulo: ['Título', ''], saudacao: ['Saudação', 'Ex.: Prezado(a) Fulano,'],
  corpo: ['Texto', 'Parágrafos separados por linha em branco. No começo da linha: # seção · - lista · 1. lista numerada · | tabela | · > nota · **negrito**. Ver “Modelo das folhas” na Biblioteca.'],
  fecho: ['Fecho', 'Ex.: Atenciosamente,'], anexos: ['Anexos', 'Um por linha.'], local: ['Local', ''],
  observacoes: ['Observações internas', 'Não aparecem no documento.'],
};

export function criarDocumentos({ esc, api, apiBinario, toque, lerOdisse }) {
  let avisoSaida = () => false;
  window.addEventListener('beforeunload', (ev) => { if (avisoSaida()) { ev.preventDefault(); ev.returnValue = ''; } });
  let copia = null; // conteúdo levado pelo Duplicar até o editor novo
  let mod = null; // módulo da Marca
  let rec = null;
  const carregarMontador = async () => {
    if (!mod) { mod = await import(MONTADOR); rec = await mod.recursos(); }
    return mod;
  };

  // ---- lista ----------------------------------------------------------------
  async function lista(raiz) {
    avisoSaida = () => false;
    raiz.innerHTML = `<div class="cab"><div><h1 class="u-titulo">Emissão de documentos avulsos</h1></div>
        <div class="acoes-cab">${Object.entries(TIPOS).map(([id, t]) => `<a class="u-botao" href="#/documentos/novo/${id}">+ ${t.nome}</a>`).join('')}
          <a class="u-botao" href="#/biblioteca">Modelos</a></div></div>
      <section class="bloco"><span class="u-rotulo">Emitidos</span>
        <div class="docs-filtros"><label class="u-campo"><span>Tipo</span><select data-f="tipo"><option value="">Todos</option>
          <option value="carta">Carta e ofício</option><option value="declaracao">Declaração</option><option value="memorando">Memorando</option></select></label>
          <label class="u-campo"><span>Buscar</span><input type="search" data-f="q" placeholder="código, assunto, destinatário"></label></div>
        <div data-lista><p class="u-apoio">Carregando…</p></div></section>`;
    const caixa = raiz.querySelector('[data-lista]');
    const carregar = async () => {
      const p = new URLSearchParams({ limite: '200' });
      const tipo = raiz.querySelector('[data-f="tipo"]').value, q = raiz.querySelector('[data-f="q"]').value.trim();
      if (tipo) p.set('tipo', tipo);
      if (q) p.set('q', q);
      // sem filtro: mostra na hora a última lista guardada e confere por baixo
      const chave = 'documentos:lista' + (p.toString() === 'limite=200' ? '' : ':' + p);
      const copia = lerCopia(chave);
      if (copia) desenhar(copia);
      const r = await api('/api/v1/documentos?' + p);
      if (r.status !== 200) { if (!copia) caixa.innerHTML = `<p class="u-apoio">Não foi possível ler os documentos (${esc(r.erro || r.status)}).</p>`; return; }
      if (!tipo && !q) gravarCopia(chave, r.itens);
      if (!copia || !igual(copia, r.itens)) desenhar(r.itens);
    };
    const desenhar = (itens) => {
      if (!itens.length) { caixa.innerHTML = '<p class="u-apoio">Nenhum documento ainda.</p>'; return; }
      const r = { itens };
      caixa.innerHTML = `<table class="u-tabela docs-tabela"><thead><tr><th>Nº</th><th>Tipo</th><th>Assunto</th><th>Para</th><th>Data</th></tr></thead><tbody>
        ${r.itens.map((d) => `<tr data-id="${esc(d.id)}"><td><a href="#/documentos/${esc(d.id)}">${esc(d.codigo)}</a></td><td>${esc(NOME_TIPO(d))}</td>
          <td>${esc(d.assunto || d.titulo || '')}</td><td>${esc((d.destinatario || '').split('\n')[0])}</td><td>${esc(curta(d.data))}</td></tr>`).join('')}
        </tbody></table>`;
    };
    let t;
    raiz.querySelectorAll('[data-f]').forEach((i) => i.addEventListener('input', () => { clearTimeout(t); t = setTimeout(carregar, 250); }));
    carregar();
  }

  // Rubricas para a emissão, uma leitura por assinante, ligada ao documento no histórico.
  // A primeira emissão guarda no documento qual rubrica saiu (rubrica_id); as seguintes pedem essa mesma,
  // mesmo que a pessoa tenha trocado a rubrica depois. Quem não tem rubrica sai só com o nome.
  // Devolve { urls, ass } — ass traz os rubrica_id novos, quando houver, para gravar no documento.
  async function lerRubricas(d) {
    let ass = [];
    try { ass = JSON.parse(d.assinaturas || '[]'); } catch { ass = []; }
    const urls = {}, faltou = [];
    let novos = false;
    for (const a of ass) {
      if (!a.equipe_id || !a.rubrica || urls[a.equipe_id]) continue;
      const fixa = a.rubrica_id ? `&arquivo=${encodeURIComponent(a.rubrica_id)}` : '';
      const r = await apiBinario(`/api/v1/equipe/${a.equipe_id}/assinatura?uso=documento&registro=${encodeURIComponent(d.id)}${fixa}`);
      if (!r.ok) { faltou.push(a.nome); continue; }
      urls[a.equipe_id] = URL.createObjectURL(await r.blob());
      const saiu = r.headers.get('X-Rubrica');
      if (saiu && !a.rubrica_id) { a.rubrica_id = saiu; novos = true; }
    }
    if (faltou.length) toque(`Sem rubrica no PDF: ${faltou.join(', ')} (não encontrada na Equipe).`);
    return { urls, ass: novos ? ass : null };
  }

  // ---- editor ---------------------------------------------------------------
  async function editor(raiz, id, novoTipo, base) {
    let reg;
    if (id) {
      // documento já aberto antes: abre na hora pela cópia e confere por baixo (redesenha só se mudou)
      const copia = lerCopia('documentos:' + id);
      const buscar = api('/api/v1/documentos/' + id);
      if (copia) {
        reg = copia;
        buscar.then((r) => {
          if (r.status !== 200) return;
          gravarCopia('documentos:' + id, r.registro);
          if (!igual(r.registro, copia) && raiz.isConnected && location.hash.startsWith('#/documentos/' + id) && !avisoSaida()) editorCom(raiz, r.registro);
        });
        return editorCom(raiz, reg);
      }
      raiz.innerHTML = '<p class="u-apoio">Carregando…</p>';
      const r = await buscar;
      if (r.status !== 200) { raiz.innerHTML = `<p class="u-apoio">Documento não encontrado (${esc(r.erro || r.status)}).</p>`; return; }
      reg = r.registro;
      gravarCopia('documentos:' + id, reg);
    } else {
      const t = TIPOS[novoTipo] || TIPOS.carta;
      const odisse = lerOdisse();
      reg = { tipo: t.tipo || novoTipo, oficio: t.oficio || 0, modelo: new URLSearchParams(location.hash.split('?')[1] || '').get('modelo') || 'coluna',
        data: hoje(), local: odisse?.endereco?.cidade || 'João Pessoa', assinaturas: '[]',
        saudacao: '', fecho: (t.tipo || novoTipo) === 'carta' ? 'Atenciosamente,' : '', titulo: novoTipo === 'declaracao' ? 'Declaração' : '' };
      if (base) Object.assign(reg, base, { id: undefined, codigo: undefined, numero: undefined, versao: undefined, data: hoje() });
    }
    return editorCom(raiz, reg, base);
  }

  function editorCom(raiz, reg, base) {
    let assin = [];
    try { assin = JSON.parse(reg.assinaturas || '[]'); } catch { assin = []; }
    // o seletor não conhece rubrica_id: quem continua com a mesma cópia mantém a rubrica da primeira emissão
    const comRubricaFixa = (lista) => {
      let antes = [];
      try { antes = JSON.parse(reg.assinaturas || '[]'); } catch { antes = []; }
      return lista.map((a) => {
        if (!a.equipe_id || a.rubrica_id) return a;
        const o = antes.find((x) => x.equipe_id === a.equipe_id && x.rubrica_id);
        return o && ['nome', 'cargo', 'registro', 'rubrica'].every((k) => (o[k] ?? '') === (a[k] ?? '')) ? { ...a, rubrica_id: o.rubrica_id } : a;
      });
    };
    let sujo = false;
    const campos = CAMPOS[reg.tipo];

    const campo = (k) => {
      const v = reg[k] ?? '';
      if (k === 'modelo') return `<div class="u-campo"><span>Folha</span><div class="docs-escolha">
        ${['coluna', 'ficha'].map((m) => `<label><input type="radio" name="modelo" value="${m}"${reg.modelo === m ? ' checked' : ''}> ${m === 'coluna' ? 'Coluna' : 'Ficha'}</label>`).join('')}</div></div>`;
      if (k === 'oficio') return `<label class="docs-check"><input type="checkbox" name="oficio"${reg.oficio ? ' checked' : ''}> Ofício (acrescenta referência e anexos)</label>`;
      if (k === 'data') return `<label class="u-campo"><span>Data</span><input type="date" name="data" value="${esc(v)}" required></label>`;
      if (k === 'assinaturas') return `<div class="u-campo"><span>Assinaturas</span><div data-assin></div>
        <small>A rubrica de quem tem iniciais na Equipe sai abaixo da identificação, só no PDF.</small></div>`;
      const [rot, ajuda] = ROTULOS[k] || [k, ''];
      const oficioSo = ['referencia', 'anexos'].includes(k) ? ` data-oficio${reg.oficio ? '' : ' hidden'}` : '';
      const longo = ['destinatario', 'remetente', 'corpo', 'anexos', 'observacoes'].includes(k);
      return `<label class="u-campo"${oficioSo}><span>${esc(rot)}</span>${longo
        ? `<textarea name="${k}" rows="${k === 'corpo' ? 14 : 3}">${esc(v)}</textarea>`
        : `<input name="${k}" value="${esc(v)}">`}${ajuda ? `<small>${esc(ajuda)}</small>` : ''}</label>`;
    };

    raiz.innerHTML = `<div class="cab"><div><nav class="u-trilha" aria-label="Caminho"><a href="#/documentos">Emissão de documentos avulsos</a></nav>
        <h1 class="u-titulo">${esc(NOME_TIPO(reg))} ${reg.codigo ? esc(reg.codigo) : '<span class="u-apoio">· novo</span>'}</h1></div>
        <div class="acoes-cab"><span class="u-apoio" data-estado></span>
          <button class="u-botao" data-acao="duplicar"${reg.id ? '' : ' hidden'}>Duplicar</button>
          <button class="u-botao perigo" data-acao="arquivar"${reg.id ? '' : ' hidden'}>Arquivar</button>
          <button class="u-botao" data-acao="pdf">Baixar PDF</button>
          <button class="u-botao forte" data-acao="salvar">${reg.id ? 'Salvar' : 'Salvar e numerar'}</button></div></div>
      <div class="docs-editor"><form class="docs-form" autocomplete="off">${campos.map(campo).join('')}</form>
        <div class="docs-previa"><div class="docs-escala"><div data-folhas></div></div></div></div>`;

    const form = raiz.querySelector('form');
    const estado = raiz.querySelector('[data-estado]');
    const caixaAssin = raiz.querySelector('[data-assin]');
    if (caixaAssin) {
      seletorAssinantes(caixaAssin, {
        uso: 'documento',
        valor: assin,
        novo: !reg.id && !base,
        // a lista de quem assina vem na hora da cópia guardada; a nova fica para a próxima vez
        carregar: async () => {
          const copia = lerCopia('equipe:assinantes:documento');
          const nova = api('/api/v1/equipe/assinantes?para=documento').then((r) => {
            if (r.status !== 200) throw new Error(r.erro || String(r.status));
            gravarCopia('equipe:assinantes:documento', r.itens);
            return r.itens;
          });
          if (copia) { nova.catch(() => {}); return copia; }
          return nova;
        },
        foto: (p) => imagemGuardada(`foto-${p.foto_id}-s`, () => apiBinario(`/api/v1/equipe/${p.id}/foto?variante=s&f=${p.foto_id}`)),
        aoMudar: (lista) => { assin = lista; mudou(); },
      });
    }

    const ler = () => {
      const f = new FormData(form);
      const d = { ...reg };
      for (const k of campos) {
        if (k === 'assinaturas') d.assinaturas = JSON.stringify(comRubricaFixa(assin.filter((a) => a.equipe_id || a.nome || a.cargo || a.registro)));
        else if (k === 'oficio') d.oficio = form.elements.oficio.checked ? 1 : 0;
        else d[k] = (f.get(k) ?? '').toString();
      }
      return d;
    };

    // prévia: montada em tamanho real e reduzida por transformação (a paginação é a mesma do PDF)
    const caixaFolhas = raiz.querySelector('[data-folhas]');
    const escala = raiz.querySelector('.docs-escala');
    let tPrevia, rodada = 0;
    const previa = async () => {
      const minha = ++rodada;
      try {
        const m = await carregarMontador();
        const n = await m.montar(caixaFolhas, paraMontador(ler()), rec);
        if (minha !== rodada) return;
        const k = Math.min(1, (escala.parentElement.clientWidth - 2) / 794);
        caixaFolhas.style.transform = `scale(${k})`;
        escala.style.height = `${(n * 1123 + (n - 1) * 24) * k}px`;
      } catch (e) {
        caixaFolhas.innerHTML = `<p class="u-apoio">Não foi possível montar a prévia: ${esc(e.message)}</p>`;
      }
    };
    const mudou = () => { sujo = true; estado.textContent = 'não salvo'; clearTimeout(tPrevia); tPrevia = setTimeout(previa, 250); };
    form.addEventListener('input', (ev) => {
      if (ev.target.name === 'oficio') form.querySelectorAll('[data-oficio]').forEach((x) => { x.hidden = !ev.target.checked; });
      if (ev.target.closest('[data-assin]')) return; // o seletor avisa pelo aoMudar
      mudou();
    });
    window.addEventListener('resize', () => { clearTimeout(tPrevia); tPrevia = setTimeout(previa, 150); }, { once: true });

    const salvar = async () => {
      const d = ler();
      const corpo = {};
      for (const k of campos) corpo[k] = d[k] === '' ? null : d[k];
      corpo.oficio = d.oficio ? 1 : 0;
      let r;
      if (reg.id) r = await api('/api/v1/documentos/' + reg.id, { method: 'PATCH', body: JSON.stringify({ versao: reg.versao, ...corpo }) });
      else r = await api('/api/v1/documentos', { method: 'POST', body: JSON.stringify({ tipo: reg.tipo, ...corpo }) });
      if (r.status === 409 && r.erro === 'conflito') { toque('Alguém salvou este documento antes. Recarregue a página.'); return null; }
      if (r.status >= 400) { toque('Não foi possível salvar: ' + (r.erro || r.status) + (r.campo ? ` (${r.campo})` : '')); return null; }
      const novo = !reg.id;
      reg = r.registro; sujo = false; estado.textContent = 'salvo';
      gravarCopia('documentos:' + reg.id, reg); apagarCopia('documentos:lista');
      if (novo) { history.replaceState(null, '', '#/documentos/' + reg.id); editor(raiz, reg.id); return reg; }
      return reg;
    };

    raiz.querySelector('.acoes-cab').addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-acao]');
      if (!b) return;
      b.disabled = true;
      try {
        if (b.dataset.acao === 'salvar') { if (await salvar()) toque('Salvo'); }
        if (b.dataset.acao === 'pdf') {
          if (!reg.id || sujo) {
            if (!confirm(reg.id ? 'Salvar as mudanças antes de baixar o PDF?' : 'Para ter número, o documento precisa ser salvo. Salvar e numerar agora?')) return;
            if (!(await salvar())) return;
          }
          const m = await carregarMontador();
          const { urls: rubricas, ass } = await lerRubricas(reg);
          if (ass) {
            // primeira emissão: o documento passa a guardar qual rubrica saiu
            const r = await api('/api/v1/documentos/' + reg.id, { method: 'PATCH', body: JSON.stringify({ versao: reg.versao, assinaturas: JSON.stringify(ass) }) });
            if (r.status < 400) { reg = r.registro; assin = ass; gravarCopia('documentos:' + reg.id, reg); }
          }
          try {
            await m.imprimir(paraMontador(reg, rubricas), rec, `${reg.codigo} ${reg.assunto || reg.titulo || NOME_TIPO(reg)}`.trim());
          } finally { Object.values(rubricas).forEach((u) => URL.revokeObjectURL(u)); }
        }
        if (b.dataset.acao === 'duplicar') {
          if (sujo && !confirm('As mudanças não salvas vão só para a cópia. Continuar?')) return;
          copia = ler(); sujo = false;
          location.hash = `#/documentos/novo/${reg.tipo === 'carta' && reg.oficio ? 'oficio' : reg.tipo}`;
        }
        if (b.dataset.acao === 'arquivar') {
          if (!confirm(`Arquivar ${reg.codigo}? O número não volta a ser usado.`)) return;
          const r = await api(`/api/v1/documentos/${reg.id}/arquivar`, { method: 'POST', body: JSON.stringify({ versao: reg.versao }) });
          if (r.status >= 400) toque('Não foi possível arquivar: ' + (r.erro || r.status));
          else { apagarCopia('documentos:' + reg.id); apagarCopia('documentos:lista'); location.hash = '#/documentos'; }
        }
      } finally { b.disabled = false; }
    });
    avisoSaida = () => sujo;
    previa();
  }

  // ---- Biblioteca › Modelos de documentos ------------------------------------------
  // Cada modelo em uma caixa (o sistema de caixas da Equipe): a 1ª folha em miniatura, montada pela Marca com um
  // texto de exemplo, e embaixo Baixar PDF (janela de impressão → Salvar como PDF) e, nos tipos, Usar este modelo.
  const ASSINA_EX = [{ equipe_id: 'exemplo', rubrica: true, nome: 'Nome de quem assina', cargo: 'Cargo', registro: 'CAU/PB A000000-0' }];
  const PARAGRAFOS_EX = 'Primeiro parágrafo do texto, com o assunto do documento apresentado de forma direta.\n\nSegundo parágrafo, com os detalhes, prazos ou condições.\n\nTerceiro parágrafo, para encerrar.';
  const MODELOS = [
    { id: 'carta', nome: 'Carta', desc: 'Correspondência numerada (CA).', usar: 'carta',
      reg: { tipo: 'carta', destinatario: 'Nome do destinatário\nCargo\nOrganização', assunto: 'Assunto da carta', saudacao: 'Prezados,', corpo: PARAGRAFOS_EX, fecho: 'Atenciosamente,' } },
    { id: 'oficio', nome: 'Ofício', desc: 'Carta a órgão público, com referência e anexos.', usar: 'oficio',
      reg: { tipo: 'carta', oficio: 1, destinatario: 'Ao Senhor\nNome do destinatário\nÓrgão', referencia: 'Processo nº 0000/2026', assunto: 'Assunto do ofício', saudacao: 'Senhor(a),', corpo: PARAGRAFOS_EX, fecho: 'Respeitosamente,', anexos: 'Planta de situação\nMemorial descritivo' } },
    { id: 'declaracao', nome: 'Declaração', desc: 'Declaração assinada pelo estúdio (DE).', usar: 'declaracao',
      reg: { tipo: 'declaracao', titulo: 'Declaração', corpo: 'Declaramos, para os devidos fins, que o texto da declaração entra aqui.\n\nPor ser verdade, firmamos a presente.', fecho: '' } },
    { id: 'memorando', nome: 'Memorando', desc: 'Comunicação interna (MI).', usar: 'memorando',
      reg: { tipo: 'memorando', remetente: 'Coordenação', destinatario: 'Equipe', assunto: 'Assunto do memorando', corpo: PARAGRAFOS_EX } },
    ...BRANCAS.map((b) => ({ id: b.id, nome: b.nome, desc: b.desc, doc: b.doc })),
  ];
  const docDoModelo = (x) => x.doc || paraMontador({ modelo: 'coluna', codigo: `${TIPOS[x.usar]?.sigla || 'CA'}-2026-0000`, data: hoje(), local: 'João Pessoa', assinaturas: ASSINA_EX, ...x.reg });

  async function ligarModelos(raiz) {
    if (!raiz) return;
    raiz.innerHTML = `<section class="bloco"><span class="u-rotulo">Modelos de documentos</span>
      <div class="modelos-grade">${MODELOS.map((x) => `<article class="u-cartao modelo-doc" data-modelo-id="${x.id}">
        <div class="modelo-folha"><div class="modelo-escala" data-folha></div></div>
        <div class="modelo-txt"><b>${esc(x.nome)}</b><span class="u-apoio">${esc(x.desc)}</span></div>
        <div class="modelo-acoes"><button type="button" class="u-botao" data-baixar="${x.id}">Baixar PDF</button>
          ${x.usar ? `<a class="u-botao" href="#/documentos/novo/${x.usar}">Usar este modelo</a>` : ''}</div></article>`).join('')}</div></section>
      <section class="bloco"><details class="docs-modelo" data-modelo><summary><span class="u-rotulo">Modelo das folhas</span>
          <span class="u-apoio">Blocos do texto (seção, lista, tabela, nota) e como escrevê-los. Vale para todos os documentos do estúdio.</span></summary>
        <div class="docs-modelo-grade"><div class="docs-modelo-guia">
          <div class="docs-escolha" role="radiogroup"><label><input type="radio" name="modelo-ex" value="coluna" checked> Coluna</label>
            <label><input type="radio" name="modelo-ex" value="ficha"> Ficha</label></div>
          <table class="u-tabela docs-marcas"><thead><tr><th>No começo da linha</th><th>Vira</th></tr></thead><tbody>
            ${MARCAS.map(([a, b]) => `<tr><td><code>${esc(a)}</code></td><td>${esc(b)}</td></tr>`).join('')}</tbody></table>
          <label class="u-campo"><span>Texto de exemplo</span><textarea rows="16" data-exemplo>${esc(EXEMPLO)}</textarea>
            <small>Edite para testar; nada é salvo.</small></label></div>
          <div class="docs-modelo-previa"><div class="docs-escala"><div class="docs-modelo-folhas" data-folhas-ex></div></div></div></div></details></section>`;
    raiz.querySelectorAll('[data-baixar]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { const m = await carregarMontador(); const x = MODELOS.find((y) => y.id === b.dataset.baixar); await m.imprimir(docDoModelo(x), rec, `odisse-modelo-${x.id}`); }
      catch (e) { toque('Não foi possível montar o modelo: ' + e.message); }
      b.disabled = false;
    }));
    // modelo das folhas: montado só quando aberto (carrega a Marca só se for ver)
    const det = raiz.querySelector('[data-modelo]');
    const folhasEx = raiz.querySelector('[data-folhas-ex]');
    let tEx, rodadaEx = 0;
    const montarEx = async () => {
      const minha = ++rodadaEx;
      try {
        const m = await carregarMontador();
        const modelo = raiz.querySelector('[name="modelo-ex"]:checked').value;
        const doc = paraMontador({ tipo: 'carta', modelo, codigo: 'CA-2026-0000', data: hoje(), local: 'João Pessoa',
          destinatario: 'Nome do destinatário\nCargo\nOrganização', assunto: 'Modelo das folhas: todos os blocos', saudacao: 'Prezados,',
          corpo: raiz.querySelector('[data-exemplo]').value, fecho: 'Atenciosamente,',
          assinaturas: [{ equipe_id: 'exemplo', rubrica: true, nome: 'Nome de quem assina', cargo: 'Cargo', registro: 'CAU/PB A000000-0' }] });
        const n = await m.montar(folhasEx, doc, rec);
        if (minha !== rodadaEx) return;
        const porLinha = Math.min(n, 2), larg = porLinha * 794 + (porLinha - 1) * 24, linhas = Math.ceil(n / porLinha);
        const k = Math.min(1, (folhasEx.parentElement.parentElement.clientWidth - 2) / larg);
        Object.assign(folhasEx.style, { width: larg + 'px', transform: `scale(${k})` });
        folhasEx.parentElement.style.height = `${(linhas * 1123 + (linhas - 1) * 24) * k}px`;
      } catch (e) { folhasEx.innerHTML = `<p class="u-apoio">Não foi possível montar o modelo: ${esc(e.message)}</p>`; }
    };
    det.addEventListener('toggle', () => { if (det.open) montarEx(); });
    det.addEventListener('input', () => { clearTimeout(tEx); tEx = setTimeout(montarEx, 250); });
    // miniaturas: só a 1ª folha de cada modelo, em escala, uma de cada vez
    try {
      const m = await carregarMontador();
      for (const x of MODELOS) {
        const art = raiz.querySelector(`[data-modelo-id="${x.id}"]`);
        if (!art || !raiz.isConnected) return;
        const alvo = art.querySelector('[data-folha]'), caixa = alvo.parentElement;
        await m.montar(alvo, docDoModelo(x), rec);
        const k = caixa.clientWidth / 794;
        Object.assign(alvo.style, { width: '794px', transform: `scale(${k})` });
        caixa.style.height = `${1123 * k}px`;
      }
    } catch (e) { raiz.querySelectorAll('[data-folha]').forEach((f) => { f.innerHTML = '<p class="u-apoio">Prévia indisponível.</p>'; }); }
  }

  return {
    ligarModelos,
    ligar(raiz) {
      const partes = location.hash.split('?')[0].split('/').slice(2); // ['novo','carta'] | ['doc_…'] | []
      if (partes[0] === 'novo') { const base = copia; copia = null; return editor(raiz, null, partes[1] || 'carta', base); }
      if (partes[0]) return editor(raiz, partes[0]);
      return lista(raiz);
    },
  };
}
