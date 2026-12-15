// Página Marca do hub (#/marca): paleta, esquemas, núcleos (PT/EN) e envio de logos.
// Tudo vem do odisse.json (marca.odisse.com.br) e é gravado pela API do hub, que faz o commit
// no repositório marca-odisse. O Estúdio é a própria marca-mãe (nucleos[].marca_mae).

import { secao, bandeja, lista, link } from '../base/v2/componentes.js';

// Os papéis de um esquema, na ordem da página da marca. min: contraste mínimo contra o quê.
const PAPEIS = [
  ['Par principal', [['fundo', 'Fundo', 'Área dominante; dá nome ao esquema'], ['texto', 'Texto', 'Títulos e corpo', 4.5]]],
  ['Complemento', [['superficie', 'Superfície', 'Caixas e painéis'], ['acento', 'Acento', 'Botões e marcações', 3], ['sobre_acento', 'Texto sobre acento', 'Dentro do acento', 4.5]]],
  ['Derivados', [['texto_secundario', 'Texto secundário', 'Legendas e apoio', 4.5], ['contorno', 'Contorno', 'Linhas e divisões'], ['sobreposicao', 'Sobreposição', 'Sobre imagens']]],
];
const OPACIDADES = [25, 50, 75, 100];
const NOMES_REDES = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', substack: 'Substack' };
const NOMES_SITES = { institucional: 'Site institucional', projetos: 'Landing pages', herma: 'Herma', objetos: 'Loja' };
const CADEADO = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const MAIS = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

export function criarMarca({ esc, api, toque, MARCA, lerOdisse, gravarOdisse }) {
  let lang = 'pt';
  let edicao = null;          // { dados, sha }: a ficha sempre aberta
  let sujo = false;           // mudou algo que ainda não foi salvo
  let aviso = '';             // mensagem acima do conteúdo (ok/erro)
  const recentes = {};        // caminho -> blob: URL de logos recém-enviados (o Pages leva 1–2 min)
  let raiz = null;
  let esquema = 'branco';     // o esquema aberto na edição

  const src = (caminho) => recentes[caminho] || MARCA + caminho;
  const en = () => lang === 'en';

  // salvos: os esquemas como estão na marca, para marcar o que mudou e poder voltar
  const abrir = (dados, sha) => ({ dados: structuredClone(dados), sha, salvos: structuredClone(dados.esquemas || []) });
  const paleta = (d) => Object.fromEntries((d.paleta || []).map((p) => [p.id, p]));
  const escura = (hex) => {
    const n = parseInt(String(hex || '#FFFFFF').slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] < 0.3;
  };
  const contraste = (a, b) => {
    const L = (hex) => {
      const n = parseInt(hex.slice(1), 16);
      const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const [x, y] = [L(a), L(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };

  // ---- peças -------------------------------------------------------------

  // Cada peça mora num slot (o arquivo, fixo: é o que os sites usam); o nome se renomeia aqui, no campo
  // embaixo da peça, e vai junto com o resto ao salvar. k: caminho do nome no odisse.json.
  function peca({ caminho, nome, mono, k, rotulo = '' }) {
    const quadro = mono
      ? `<div class="quadro mono"><span class="mascara" style="--m:url('${esc(src(caminho))}')"></span></div>`
      : `<div class="quadro"><img src="${esc(src(caminho))}" alt="${esc(nome)}" loading="lazy"></div>`;
    const slot = caminho.replace(/^(logos|selos)\/odisse-/, '').replace(/\.svg$/, '');
    return `<div class="peca">${quadro}<div class="n">${rotulo ? `<span class="peca-rot">${rotulo}</span>` : ''}
      <input type="text" class="peca-nome" data-k="${esc(k)}" value="${esc(nome)}" aria-label="Nome da peça ${esc(slot)}" maxlength="${rotulo ? 40 : 60}"${en() ? ' readonly' : ''}>
      <a href="${esc(src(caminho))}" download title="Slot ${esc(slot)}: o endereço não muda quando o nome muda">baixar</a></div></div>`;
  }

  const novaPeca = (n) => `<button type="button" class="nova-peca" data-acao="logo" data-nucleo="${esc(n.id)}">${MAIS}Enviar logo</button>`;

  function pecas(n) {
    const lista = (n.logos || []).map((l) => peca({ caminho: l.arquivo, nome: l.nome, mono: l.mono, k: `nucleos.${n.id}.logos.${l.id}.nome` }));
    if (n.selo) lista.push(peca({ caminho: n.selo.arquivo, nome: n.selo.nome, mono: true, k: `nucleos.${n.id}.selo.nome`, rotulo: 'Selo' }).replace('class="quadro mono"', 'class="quadro mono selo"'));
    return `<div class="pecas-grade">${lista.join('')}${novaPeca(n)}</div>`;
  }

  const doNucleo = (d, grupo) => new Set(d.nucleos.filter((n) => !n.marca_mae).flatMap((n) => n[grupo] || []));

  // ---- edição --------------------------------------------------------------
  // Cada campo tem data-k com o caminho no odisse.json. Em inglês, os traduzíveis apontam para a
  // chave `_en` e o resto fica travado (igual nas duas línguas).

  function inp(k, rotulo, valor, { trad = false, tipo = 'text', area = false, largo = false, dica = '', trava = false } = {}) {
    const chave = trad && en() ? k + '_en' : k;
    const travado = trava || (en() && !trad);
    const val = trad && en() ? valorEm(edicao.dados, chave) : valor;
    const id = 'c-' + chave.replace(/[^a-z0-9]/gi, '-');
    const ctrl = area
      ? `<textarea id="${id}" data-k="${esc(chave)}" rows="3"${travado ? ' readonly' : ''}>${esc(val)}</textarea>`
      : `<input id="${id}" type="${tipo}" data-k="${esc(chave)}" value="${esc(val)}"${travado ? ' readonly' : ''}${trad && en() && !val ? ' class="vazio" placeholder="Sem tradução ainda"' : ''}>`;
    const marca = trad ? ` <span class="lingua${en() ? ' en' : ''}">${en() ? 'EN' : 'PT'}</span>`
      : travado ? ` <span class="trava">${CADEADO}${trava ? 'fixo' : 'igual nas duas línguas'}</span>` : '';
    const orig = trad && en() && valor ? `<span class="orig">PT · ${esc(valor)}</span>` : '';
    return `<div class="c${largo ? ' largo' : ''}${travado ? ' travado' : ''}"><label for="${id}">${esc(rotulo)}${marca}</label>${ctrl}${orig}${dica ? `<small>${esc(dica)}</small>` : ''}</div>`;
  }

  // Ficha da Marca: o mesmo sistema de caixas da Empresa e da Equipe. Sempre editável; a barra de
  // salvar aparece quando algo muda. Uma caixa por núcleo (a marca-mãe primeiro) e uma de paleta e tipografia.
  function edicaoHtml() {
    const d = edicao.dados, P = paleta(d);
    const mae = d.nucleos.find((n) => n.marca_mae) || d.nucleos[0];
    const ordem = [mae, ...d.nucleos.filter((n) => n !== mae)];
    const sitesNuc = doNucleo(d, 'sites'), redesNuc = doNucleo(d, 'redes');
    const caixa = (n) => {
      const ehMae = n === mae;
      const canais = [
        ...(ehMae ? Object.keys(d.sites || {}).filter((k) => !sitesNuc.has(k)) : n.sites || []).map((k) => inp(`sites.${k}`, NOMES_SITES[k] || k, d.sites[k], { tipo: 'url' })),
        ...(ehMae ? Object.keys(d.redes || {}).filter((k) => !redesNuc.has(k)) : n.redes || []).map((k) => inp(`redes.${k}`, NOMES_REDES[k] || k, d.redes[k], { tipo: 'url' })),
      ].join('');
      return secao({ titulo: n.nome, n: n.sigla || null, classe: 'ui-secao mc-nucleo',
        lado: ehMae ? '<span class="ui-etq">marca-mãe</span>' : '',
        corpo: bandeja(`<div class="ui-cartao mc-dentro"><div class="eq-duas">
          <div class="eq-col">${inp(`nucleos.${n.id}.nome`, 'Nome', n.nome)}
            ${inp(`nucleos.${n.id}.conteudo`, 'Conteúdo', n.conteudo, { trad: true, area: true })}
            ${n.selo ? inp(`nucleos.${n.id}.selo.uso`, `Uso do selo ${n.selo.nome}`, n.selo.uso, { trad: true, area: true }) : ''}</div>
          <div class="eq-col"><span class="u-rotulo mc-rot">${ehMae ? 'Sites e redes da marca' : 'Canais do núcleo'}</span>
            ${canais || '<p class="u-apoio">Usa os canais da marca-mãe.</p>'}</div>
        </div></div><div class="ui-cartao mc-dentro mc-segundo">
        <div class="mc-logos-cab"><span class="u-rotulo">Logos e selo</span><span class="u-apoio">${(n.logos || []).length + (n.selo ? 1 : 0)} peças, SVG</span></div>
          ${pecas(n)}</div>`, { cartao: false }) });
    };

    return `<form class="edicao eq-ficha" data-form="marca" novalidate>
      ${paletaHtml(d, P)}
      <div data-esquemas>${esquemasHtml(d, P)}</div>
      ${secao({ titulo: 'Tipografia', n: 'Coda e Public Sans', lado: link('Ver os estilos', MARCA + '#tipografia'),
        corpo: bandeja(`<div class="mc-dentro mc-tipo"><div class="g">Arquitetura e design entre memória e potencialidade</div>
          <p>Projetos de arquitetura, interiores, objetos autorais e pesquisa editorial.</p></div>`) })}
      ${ordem.map(caixa).join('')}

      <div class="barra-salvar" data-barra${sujo || aviso ? '' : ' hidden'}>
        ${aviso}
        <span class="u-apoio">Salvar grava no repositório marca-odisse, com histórico. Os sites atualizam em 1 a 2 minutos.</span>
        <button class="u-botao" type="button" data-acao="cancelar">Descartar</button>
        <button class="u-botao forte" type="submit">Salvar</button>
      </div>
    </form>`;
  }

  // ---- paleta e esquemas -----------------------------------------------------

  const paletaHtml = (d, P) => secao({ titulo: 'Paleta', n: (d.paleta || []).length,
    lado: '<span class="ui-quando">O nome é fixo: os sites leem --odisse-&lt;nome&gt;</span>',
    corpo: bandeja(`<div class="linhas-cor">${lista({ colunas: '32px minmax(110px,1fr) 190px 120px minmax(190px,1fr) 70px', colunasCelular: '32px minmax(0,1fr) 170px',
      regua: [{ texto: '' }, { texto: 'Cor' }, { texto: 'Código' }, { texto: 'Paletas', celular: false }, { texto: 'Contraste', celular: false }, { texto: 'Principal', fim: true, celular: false }],
      linhas: (d.paleta || []).map((p) => ({ celulas: [
        { html: `<i class="mc-cor" data-viva="${esc(p.id)}" style="background:${esc(p.valor)}"></i>` },
        { html: `<b>${esc(p.nome)}</b>` },
        { html: `<div class="valor-cor" data-cor="${esc(p.id)}"><input type="color" aria-label="Escolher ${esc(p.nome)}" value="${esc(p.valor.toLowerCase())}"${en() ? ' disabled' : ''}>
          <input type="text" aria-label="Código de ${esc(p.nome)}" data-k="paleta.${esc(p.id)}.valor" value="${esc(p.valor)}"${en() ? ' readonly' : ''}></div>` },
        { html: `<span class="ui-quando">${(p.paletas || [1]).join(' e ')}</span>`, celular: false },
        { html: `<span class="ui-quando" data-contraste="${esc(p.id)}">${contrasteTexto(p.valor, P)}</span>`, celular: false },
        { html: `<input type="checkbox" aria-label="${esc(p.nome)} é cor principal" data-k="paleta.${esc(p.id)}.principal"${p.principal ? ' checked' : ''}${en() ? ' disabled' : ''}>`, fim: true, celular: false },
      ] })) })}</div>`) });

  const corDe = (v) => (typeof v === 'string' ? v : v?.cor);
  const opDe = (v) => (typeof v === 'string' ? 100 : v?.opacidade ?? 100);
  const valida = (h) => /^#[0-9A-F]{6}$/i.test(h || '');
  const hexDe = (P, v) => (valida(P[corDe(v)]?.valor) ? P[corDe(v)].valor : '#000000');
  const pintada = (P, v) => `color-mix(in srgb, ${hexDe(P, v)} ${opDe(v)}%, transparent)`;
  // a cor como se vê sobre o fundo do esquema (para o contraste dos derivados)
  function sobre(P, v, fundo) {
    const a = parseInt(hexDe(P, v).slice(1), 16), b = parseInt(hexDe(P, fundo).slice(1), 16), o = opDe(v) / 100;
    return '#' + [16, 8, 0].map((d) => Math.round(((a >> d) & 255) * o + ((b >> d) & 255) * (1 - o)).toString(16).padStart(2, '0')).join('');
  }
  const salvo = (id) => (edicao.salvos || []).find((e) => e.id === id);
  const revisado = (e) => JSON.stringify(e) !== JSON.stringify(salvo(e.id));

  function esquemasHtml(d, P) {
    const todos = d.esquemas || [];
    const e = todos.find((x) => x.id === esquema) || todos[0];
    if (!e) return '';
    esquema = e.id;
    const trava = en() ? ' disabled' : '';
    const linha = ([k, rot, uso, min]) => {
      const derivado = typeof e[k] !== 'string';
      const contra = k === 'sobre_acento' ? e.acento : e.fundo;
      const c = min ? contraste(sobre(P, e[k], contra), hexDe(P, contra)) : 0;
      const nota = min ? `<small class="${c < min ? 'is-baixo' : ''}">Contraste ${c.toFixed(1).replace('.', ',')}:1${c < min ? `, abaixo de ${String(min).replace('.', ',')}:1` : ''}</small>` : '';
      return `<li><i class="mc-cor" style="background:linear-gradient(${pintada(P, e[k])},${pintada(P, e[k])}),${hexDe(P, e.fundo)}"></i>
        <div class="mc-papel"><b>${rot}</b><small>${uso}</small>${nota}</div>
        <div class="mc-escolha">${k === 'fundo' ? `<span class="ui-quando">${esc(P[e.fundo]?.nome)}</span>`
          : `<select data-papel="${k}" aria-label="Cor: ${rot}"${trava}>${(d.paleta || []).map((p) => `<option value="${esc(p.id)}"${p.id === corDe(e[k]) ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>`}
          ${derivado ? `<select data-papel="${k}" data-opacidade aria-label="Opacidade: ${rot}"${trava}>${OPACIDADES.map((o) => `<option value="${o}"${o === opDe(e[k]) ? ' selected' : ''}>${o}%</option>`).join('')}</select>` : ''}</div></li>`;
    };
    const vars = `--f:${hexDe(P, e.fundo)};--t:${hexDe(P, e.texto)};--su:${hexDe(P, e.superficie)};--ac:${hexDe(P, e.acento)};--sa:${hexDe(P, e.sobre_acento)};--ts:${pintada(P, e.texto_secundario)};--ct:${pintada(P, e.contorno)};--so:${pintada(P, e.sobreposicao)}`;
    const nRev = todos.filter(revisado).length;
    return secao({ titulo: 'Esquemas', n: nRev ? `${todos.length}, ${nRev} ${nRev === 1 ? 'mudou' : 'mudaram'}` : todos.length, lado: link('Ver na página da marca', MARCA + '#esquemas'),
      corpo: `<div class="ui-bandeja mc-esquemas">
        <div class="ui-cartao mc-esq-lista" role="group" aria-label="Escolher esquema">${todos.map((x) => `<button type="button" data-esquema-id="${esc(x.id)}" aria-pressed="${x.id === e.id}">
          <i style="background:${hexDe(P, x.fundo)};color:${hexDe(P, x.texto)}">Aa</i><span>${esc(x.nome)}</span>${revisado(x) ? '<em title="Mudou e ainda não foi salvo">mudou</em>' : ''}</button>`).join('')}</div>
        <div class="mc-esq-amostra" style="${vars}">
          <b class="mc-esq-tit">${esc(e.nome)}</b>
          <p class="sec">Texto secundário, para legendas e apoio.</p>
          <p>Estúdio de arquitetura e design em João Pessoa.</p>
          <span class="mc-esq-acento">Acento</span>
          <div class="mc-esq-contorno">Contorno</div>
          <div class="mc-esq-sup">Superfície, para caixas e painéis.</div>
          <div class="mc-esq-img"><span>Sobreposição na imagem</span></div>
        </div>
        <div class="ui-cartao mc-esq-papeis">${PAPEIS.map(([g, ps]) => `<div class="ui-lista__grupo">${g}</div><ul>${ps.map(linha).join('')}</ul>`).join('')}
          ${revisado(e) && !en() ? `<div class="mc-esq-volta"><button type="button" class="ui-acao" data-acao="voltar-esquema">Voltar ao salvo</button></div>` : ''}</div>
      </div>` });
  }
  // só esta parte é redesenhada ao trocar de esquema ou de cor: o resto do formulário fica como está
  function redesenharEsquemas(foco = '') {
    const cx = raiz?.querySelector('[data-esquemas]');
    if (!cx) return;
    cx.innerHTML = esquemasHtml(edicao.dados, paleta(edicao.dados));
    if (foco) cx.querySelector(foco)?.focus();
  }
  function sujar() {
    if (!sujo) { sujo = true; aviso = ''; }
    const bar = raiz.querySelector('[data-barra]'); if (bar) bar.hidden = false;
  }

  function contrasteTexto(valor, P) {
    if (!/^#[0-9A-F]{6}$/i.test(valor)) return '';
    const a = contraste(valor, P.branco?.valor || '#FBF8F1'), b = contraste(valor, P.azul?.valor || '#204263');
    const f = (x) => x.toFixed(1).replace('.', ',');
    return `Branco ${f(a)}:1, Azul ${f(b)}:1`;
  }

  // caminho "nucleos.elaia.cores.painel" -> valor (nucleos e paleta são listas com id)
  function alvo(d, caminho, criar = false) {
    const partes = caminho.split('.');
    let o = d;
    for (let i = 0; i < partes.length - 1; i++) {
      const p = partes[i];
      if (Array.isArray(o)) o = o.find((x) => x.id === p);
      else { if (o[p] == null && criar) o[p] = {}; o = o[p]; }
      if (o == null) return [null, null];
    }
    return [o, partes.at(-1)];
  }
  function valorEm(d, caminho) { const [o, k] = alvo(d, caminho); return o ? (o[k] ?? '') : ''; }

  function colher(form) {
    form.querySelectorAll('[data-k]').forEach((el) => {
      if (el.readOnly || el.disabled) return;
      const [o, k] = alvo(edicao.dados, el.dataset.k, true);
      if (!o) return;
      if (el.type === 'checkbox') o[k] = el.checked;
      else if (el.dataset.k === 'fundadores') o[k] = el.value.split(',').map((s) => s.trim()).filter(Boolean);
      else o[k] = el.value;
    });
  }

  // ---- montagem --------------------------------------------------------------

  function cabecalho() {
    const b = (l) => `<button type="button" data-lang="${l}" class="${lang === l ? 'on' : ''}" aria-pressed="${lang === l}">${l.toUpperCase()}</button>`;
    return `<div class="cab"><div><div class="titulo-linha"><h1 class="u-titulo">Marca</h1>
      <div class="chave-lingua" role="group" aria-label="Língua do conteúdo">${b('pt')}${b('en')}</div></div></div>
      <div class="lado acoes-cab"><a class="u-botao" href="${MARCA}" target="_blank" rel="noopener">Arquivos públicos ↗</a></div></div>`;
  }

  function desenhar() {
    if (!raiz) return;
    if (!edicao?.dados) { raiz.innerHTML = cabecalho() + '<p class="u-apoio">Não foi possível ler os dados da marca.</p>'; return; }
    raiz.innerHTML = cabecalho() + edicaoHtml();
  }

  // abre com a cópia que o hub já tem e busca por baixo a versão do repositório (com o sha para salvar)
  async function carregar() {
    let r;
    try { r = await api('/api/marca'); } catch { r = { status: 0 }; }
    if (r.status !== 200) {
      aviso = `<p class="erro">${r.status === 401 ? 'Senha incorreta: saia e entre de novo.' : esc(r.error || 'Não foi possível falar com o servidor do Universo; salvar fica indisponível.')}</p>`;
      if (!sujo) desenhar();
      return;
    }
    const mudou = JSON.stringify(r.dados) !== JSON.stringify(edicao?.dados);
    const salvos = structuredClone(r.dados.esquemas || []);
    gravarOdisse(r.dados);
    if (sujo) { edicao.sha = r.sha; edicao.salvos = salvos; return; }
    edicao = { dados: r.dados, sha: r.sha, salvos };
    if (mudou) desenhar();
  }

  async function salvar(form) {
    colher(form);
    const botao = form.querySelector('[type=submit]');
    botao.disabled = true; botao.textContent = 'Salvando…';
    let r;
    try { r = await api('/api/marca', { method: 'PUT', body: JSON.stringify({ dados: edicao.dados, sha: edicao.sha }) }); }
    catch { r = { status: 0, error: 'Não foi possível falar com o servidor do Universo.' }; }
    if (r.status === 200) {
      gravarOdisse(r.dados); edicao = abrir(r.dados, r.sha); sujo = false;
      aviso = r.semMudanca ? '<p class="ok">Nada mudou.</p>'
        : `<p class="ok">Salvo: ${esc((r.mudou || []).join(', '))}. Os sites atualizam em 1 a 2 minutos.${r.commit ? ` <a href="${esc(r.commit)}" target="_blank" rel="noopener">ver alteração</a>` : ''}</p>`;
      desenhar(); toque(r.semMudanca ? 'Nada mudou' : 'Salvo'); return;
    }
    if (r.status === 409) {
      edicao = abrir(r.dados, r.sha); sujo = false;
      aviso = '<p class="erro">Alguém salvou a marca enquanto você editava. O formulário foi recarregado com a versão atual; refaça sua alteração.</p>';
    } else {
      aviso = `<p class="erro">${esc(r.error || 'Não foi possível salvar.')}</p>`;
    }
    desenhar();
    raiz.querySelector('.barra-salvar')?.scrollIntoView({ block: 'end' });
  }

  // ---- envio de logo ---------------------------------------------------------

  const envio = { nucleo: null, svg: '', nomeArquivo: '', sha: null, dados: null, modo: 'novo', alvo: '', nome: '' };

  function svgSeguroLocal(s) {
    const t = String(s || '');
    if (!/<svg[\s>]/i.test(t)) return 'não parece um SVG';
    if (/<script|<foreignObject|<(image|iframe|object|embed)[\s>/]|\son[a-z]+\s*=|javascript:/i.test(t)) return 'tem scripts, eventos ou imagens embutidas';
    return '';
  }
  const coresDo = (svg) => [...new Set([...String(svg).matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b(?![\w-])/gi)]
    .map((m) => '#' + (m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1]).toUpperCase()))];
  const ehMono = (svg) => /currentColor/i.test(svg) && coresDo(svg).length === 0;
  const proporcao = (svg) => {
    const vb = String(svg).match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
    return vb ? [+vb[1], +vb[2]] : null;
  };
  const distancia = (a, b) => {
    const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
    return Math.hypot((x >> 16) - (y >> 16), ((x >> 8) & 255) - ((y >> 8) & 255), (x & 255) - (y & 255));
  };

  function dialogoHtml() {
    const d = envio.dados, P = paleta(d), n = d.nucleos.find((x) => x.id === envio.nucleo);
    const temSvg = !!envio.svg;
    const mono = temSvg && ehMono(envio.svg);
    const url = temSvg ? URL.createObjectURL(new Blob([envio.svg], { type: 'image/svg+xml' })) : '';
    if (dialogoHtml.url) URL.revokeObjectURL(dialogoHtml.url);
    dialogoHtml.url = url;
    const fundos = [...['branco', 'bege', 'azul'].map((id) => [P[id]?.nome, P[id]?.valor]).filter(([, v]) => v), ['Transparência', null]];
    const previa = fundos.map(([rot, cor]) => {
      const tinta = cor && escura(cor) ? '#FBF8F1' : '#141414';
      const desenho = !temSvg ? '' : mono
        ? `<span class="mascara" style="--m:url('${url}');color:${tinta}"></span>`
        : `<img src="${url}" alt="">`;
      return `<div class="pv"><div class="pv-q${cor ? '' : ' xadrez'}" style="${cor ? `background:${cor}` : ''}">${desenho}</div><span>${esc(rot)}</span></div>`;
    }).join('');

    const conferencia = [];
    if (temSvg) {
      const ruim = svgSeguroLocal(envio.svg);
      conferencia.push(ruim ? ['erro', `Não pode ser enviado: ${ruim}.`] : ['ok', 'SVG só com desenho (sem scripts nem imagens embutidas)']);
      const pr = proporcao(envio.svg);
      if (pr) conferencia.push(Math.abs(pr[0] - pr[1]) < 0.5 ? ['ok', `Proporção quadrada (${pr[0]} × ${pr[1]})`] : ['info', `Proporção ${pr[0]} × ${pr[1]} (não quadrada)`]);
      else conferencia.push(['erro', 'Sem viewBox: exporte de novo com viewBox']);
      if (mono) conferencia.push(['ok', 'Uma cor só (currentColor): assume a cor do fundo, como o Estúdio 01 e os selos']);
      const fora = coresDo(envio.svg).filter((h) => !Object.values(P).some((p) => p.valor.toUpperCase() === h));
      for (const h of fora) {
        const perto = Object.values(P).sort((a, b) => distancia(a.valor, h) - distancia(b.valor, h))[0];
        conferencia.push(['aviso', `Usa ${h}, que não está na paleta (mais perto: ${esc(perto.nome)} ${esc(perto.valor)}). <button type="button" class="link" data-trocar="${h}" data-por="${esc(perto.valor)}">trocar por ${esc(perto.nome)}</button>`]);
      }
    }
    const icone = { ok: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2F6FAF" stroke-width="2.4" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
      aviso: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8A5A2B" stroke-width="2.4" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg>',
      info: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#5B6773" stroke-width="2.4" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
      erro: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#A4473B" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' };
    const bloqueado = !temSvg || conferencia.some(([t]) => t === 'erro');
    const alvos = [...(n.logos || []).map((l) => [l.arquivo, l.nome]), ...(n.selo ? [[n.selo.arquivo, 'Selo ' + n.selo.nome]] : [])];

    return `<form method="dialog" class="dialogo-logo" data-form="logo">
      <div class="dl-cab"><div><span class="u-rotulo">${esc(n.nome)}</span><h2 class="u-subtitulo">Enviar logo</h2></div>
        <button type="button" class="u-botao" data-acao="fechar-logo" aria-label="Fechar">✕</button></div>
      <label class="arquivo${temSvg ? ' cheio' : ''}">
        <input type="file" accept=".svg,image/svg+xml" data-acao="arquivo-logo">
        <span><b>${temSvg ? esc(envio.nomeArquivo) : 'Escolher um arquivo SVG'}</b><small>${temSvg ? `${(envio.svg.length / 1024).toFixed(1).replace('.', ',')} KB · clique ou arraste outro para trocar` : 'ou arraste para cá'}</small></span>
      </label>
      <div class="grupo pequeno"><span class="k">Prévia</span><div class="previas">${previa}</div>
        <small class="u-apoio">Um SVG de uma cor só (currentColor) acompanha o fundo; um com cores próprias aparece como está.</small></div>
      <div class="grupo pequeno"><span class="k">Este arquivo</span>
        <div class="modos">
          <label class="modo${envio.modo === 'novo' ? ' on' : ''}"><input type="radio" name="modo" value="novo"${envio.modo === 'novo' ? ' checked' : ''}>
            <span><b>Acrescenta uma peça</b><small>Entra na lista do ${esc(n.nome.replace(/^Odisse /, ''))} com nome novo</small></span></label>
          <label class="modo${envio.modo === 'substituir' ? ' on' : ''}"><input type="radio" name="modo" value="substituir"${envio.modo === 'substituir' ? ' checked' : ''}>
            <span><b>Substitui uma peça</b><small>Mesmo endereço; os sites trocam sozinhos</small></span></label>
        </div>
        ${envio.modo === 'novo'
          ? `<div class="c"><label for="logo-nome">Nome da peça</label><input id="logo-nome" name="nome" value="${esc(envio.nome)}" placeholder="Em branco: o próximo número da série"></div>`
          : `<div class="c"><label for="logo-alvo">Peça a substituir</label><select id="logo-alvo" name="alvo">${alvos.map(([a, nm]) => `<option value="${esc(a)}"${a === envio.alvo ? ' selected' : ''}>${esc(nm)}</option>`).join('')}</select></div>`}
      </div>
      ${conferencia.length ? `<ul class="conferencia">${conferencia.map(([t, m]) => `<li class="conf-${t}">${icone[t]}<span>${m}</span></li>`).join('')}</ul>` : ''}
      <p class="erro" data-erro hidden></p>
      <div class="dl-acoes"><span class="u-apoio">Grava no marca-odisse, com histórico</span>
        <button type="button" class="u-botao" data-acao="fechar-logo">Cancelar</button>
        <button type="submit" class="u-botao forte"${bloqueado ? ' disabled' : ''}>Enviar</button></div>
    </form>`;
  }

  function dialogo() {
    let dl = document.getElementById('dialogo-logo');
    if (!dl) {
      dl = document.createElement('dialog'); dl.id = 'dialogo-logo'; dl.className = 'u-cartao';
      document.body.appendChild(dl);
      dl.addEventListener('click', (ev) => {
        if (ev.target === dl || ev.target.closest('[data-acao="fechar-logo"]')) { ev.preventDefault(); dl.close(); return; }
        const tb = ev.target.closest('[data-trocar]');
        if (tb) { envio.svg = envio.svg.replace(new RegExp(tb.dataset.trocar.slice(1), 'gi'), tb.dataset.por.slice(1)); redesenharDialogo(); }
      });
      dl.addEventListener('change', (ev) => {
        const t = ev.target;
        if (t.matches('[data-acao="arquivo-logo"]') && t.files[0]) return lerArquivo(t.files[0]);
        if (t.name === 'modo') { envio.modo = t.value; if (envio.modo === 'substituir' && !envio.alvo) envio.alvo = alvoPadrao(); redesenharDialogo(); }
        if (t.name === 'alvo') envio.alvo = t.value;
      });
      dl.addEventListener('input', (ev) => { if (ev.target.name === 'nome') envio.nome = ev.target.value; });
      dl.addEventListener('dragover', (ev) => { ev.preventDefault(); dl.classList.add('arrastando'); });
      dl.addEventListener('dragleave', () => dl.classList.remove('arrastando'));
      dl.addEventListener('drop', (ev) => { ev.preventDefault(); dl.classList.remove('arrastando'); const f = ev.dataTransfer.files[0]; if (f) lerArquivo(f); });
      dl.addEventListener('submit', (ev) => { ev.preventDefault(); enviarLogo(); });
    }
    return dl;
  }
  const alvoPadrao = () => { const n = envio.dados.nucleos.find((x) => x.id === envio.nucleo); return n.logos?.[0]?.arquivo || n.selo?.arquivo || ''; };
  function redesenharDialogo() { dialogo().innerHTML = dialogoHtml(); }

  async function lerArquivo(f) {
    if (f.size > 512 * 1024) { toque('Arquivo grande demais (máximo 512 KB)'); return; }
    envio.svg = await f.text(); envio.nomeArquivo = f.name;
    redesenharDialogo();
  }

  async function abrirLogo(nucleo) {
    let r;
    try { r = await api('/api/marca'); } catch { r = { status: 0 }; }
    if (r.status !== 200) { toque(r.status === 401 ? 'Senha incorreta: saia e entre de novo.' : 'Não foi possível falar com o servidor do Universo.'); return; }
    Object.assign(envio, { nucleo, svg: '', nomeArquivo: '', sha: r.sha, dados: r.dados, modo: 'novo', alvo: '', nome: '' });
    const dl = dialogo(); dl.innerHTML = dialogoHtml(); dl.showModal();
  }

  async function enviarLogo() {
    const dl = dialogo(), botao = dl.querySelector('[type=submit]'), erroEl = dl.querySelector('[data-erro]');
    botao.disabled = true; botao.textContent = 'Enviando…';
    const corpo = { sha: envio.sha, nucleo: envio.nucleo, modo: envio.modo, svg: envio.svg,
      ...(envio.modo === 'novo' ? { nome: envio.nome.trim() } : { alvo: envio.alvo || alvoPadrao() }) };
    let r;
    try { r = await api('/api/marca/logo', { method: 'POST', body: JSON.stringify(corpo) }); }
    catch { r = { status: 0, error: 'Não foi possível falar com o servidor do Universo.' }; }
    if (r.status === 200) {
      recentes[r.caminho] = URL.createObjectURL(new Blob([envio.svg], { type: 'image/svg+xml' }));
      gravarOdisse(r.dados);
      if (edicao) edicao = abrir(r.dados, r.sha);
      dl.close();
      aviso = `<p class="ok">${esc(r.nome)} enviado (${esc(r.caminho)}). Os sites atualizam em 1 a 2 minutos.${r.commit ? ` <a href="${esc(r.commit)}" target="_blank" rel="noopener">ver alteração</a>` : ''}</p>`;
      desenhar(); return;
    }
    if (r.status === 409) { envio.sha = r.sha; envio.dados = r.dados; }
    erroEl.hidden = false;
    erroEl.textContent = r.status === 409 ? 'A marca mudou enquanto você enviava. Confira e envie de novo.' : (r.error || 'Não foi possível enviar.');
    botao.disabled = false; botao.textContent = 'Enviar';
  }

  // ---- eventos -------------------------------------------------------------

  function ligar(el) {
    raiz = el;
    aviso = ''; sujo = false;
    edicao = abrir(lerOdisse(), null);
    desenhar();
    carregar();
    el.addEventListener('click', async (ev) => {
      const l = ev.target.closest('[data-lang]');
      if (l) {
        const form = el.querySelector('form[data-form="marca"]');
        if (form && edicao) colher(form);
        lang = l.dataset.lang; desenhar(); return;
      }
      const cor = ev.target.closest('.cor[data-c]');
      if (cor) { try { await navigator.clipboard.writeText(cor.dataset.c); toque('Copiado: ' + cor.dataset.c); } catch { toque(cor.dataset.c); } return; }
      const q = ev.target.closest('[data-esquema-id]');
      if (q) { esquema = q.dataset.esquemaId; redesenharEsquemas(`[data-esquema-id="${esquema}"]`); return; }
      const b = ev.target.closest('[data-acao]'); if (!b) return;
      if (b.dataset.acao === 'voltar-esquema') {
        const i = edicao.dados.esquemas.findIndex((x) => x.id === esquema);
        edicao.dados.esquemas[i] = structuredClone(salvo(esquema)); redesenharEsquemas(`[data-esquema-id="${esquema}"]`); return;
      }
      if (b.dataset.acao === 'cancelar') { sujo = false; aviso = ''; edicao = abrir(lerOdisse(), edicao?.sha); desenhar(); carregar(); }
      if (b.dataset.acao === 'logo') abrirLogo(b.dataset.nucleo);
    });
    el.addEventListener('submit', (ev) => { if (ev.target.dataset.form === 'marca') { ev.preventDefault(); salvar(ev.target); } });
    el.addEventListener('keydown', (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key === 's') { const f = el.querySelector('form[data-form="marca"]'); if (f) { ev.preventDefault(); f.requestSubmit(); } }
    });
    // cor: o seletor nativo e o código andam juntos; a amostra, o contraste e os esquemas acompanham
    el.addEventListener('input', (ev) => {
      if (ev.target.closest('form[data-form="marca"]')) sujar();
      const cx = ev.target.closest('.valor-cor[data-cor]');
      if (!cx) return;
      const texto = cx.querySelector('input[type=text]'), roda = cx.querySelector('input[type=color]'), id = cx.dataset.cor;
      if (ev.target === roda) texto.value = roda.value.toUpperCase();
      const v = texto.value.trim();
      if (!valida(v)) return;
      if (ev.target === texto) roda.value = v.toLowerCase();
      edicao.dados.paleta.find((p) => p.id === id).valor = v.toUpperCase();
      const P = paleta(edicao.dados);
      el.querySelector(`[data-viva="${id}"]`).style.background = v;
      edicao.dados.paleta.forEach((p) => { const t = el.querySelector(`[data-contraste="${p.id}"]`); if (t) t.textContent = contrasteTexto(p.valor, P); });
      redesenharEsquemas();
    });
    // esquema: a cor e a opacidade de cada papel vão direto para o rascunho
    el.addEventListener('change', (ev) => {
      const s = ev.target.closest('select[data-papel]');
      if (!s) return;
      const e = edicao.dados.esquemas.find((x) => x.id === esquema), k = s.dataset.papel, op = 'opacidade' in s.dataset;
      if (op) e[k].opacidade = Number(s.value);
      else if (typeof e[k] === 'string') e[k] = s.value;
      else e[k].cor = s.value;
      sujar();
      redesenharEsquemas(`select[data-papel="${k}"]${op ? '[data-opacidade]' : ':not([data-opacidade])'}`);
    });
  }

  return { ligar };
}
