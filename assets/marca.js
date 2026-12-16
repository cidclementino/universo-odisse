// Página Marca do hub (#/marca): núcleos (com os logos de cada um), cores (paleta e esquemas) e tipografia.
// Tudo vem do odisse.json (marca.odisse.com.br) e é gravado pela API do hub, que faz o commit
// no repositório marca-odisse. O Estúdio é a própria marca-mãe (nucleos[].marca_mae).
// Cada campo tem data-k com o caminho no odisse.json. O link de um núcleo é o endereço do site ou da rede dele (sites e redes), o mesmo de Perfil › Canais.

import { secao, bandeja, cabecalho, acao, gaveta } from '../base/v2/componentes.js';

// Os papéis de um esquema, na ordem da página da marca, com o contraste mínimo de cada um.
const PAPEIS = [['fundo', 'Fundo'], ['texto', 'Texto', 4.5], ['texto_secundario', 'Texto secundário', 4.5], ['superficie', 'Superfície'], ['acento', 'Acento', 3],
  ['sobre_acento', 'Texto sobre acento', 4.5], ['contorno', 'Contorno'], ['sobreposicao', 'Sobreposição']];
const OPACIDADES = [25, 50, 75, 100];

export function criarMarca({ esc, api, toque, MARCA, lerOdisse, gravarOdisse }) {
  let nucleo = 'estudio';     // o núcleo aberto
  let esquema = 'branco';     // o esquema aberto
  let edicao = null;          // { dados, sha, salvos }: o rascunho
  let sujo = false;           // mudou algo que ainda não foi salvo
  let aviso = '';             // erro na Barra de salvar
  const recentes = {};        // caminho -> blob: URL de logos recém-enviados (o Pages leva 1–2 min)
  let raiz = null;
  window.addEventListener('beforeunload', (ev) => { if (sujo && raiz?.isConnected) { ev.preventDefault(); ev.returnValue = ''; } });

  const src = (caminho) => recentes[caminho] || MARCA + caminho;

  // salvos: os esquemas como estão na marca, para marcar o que mudou e poder voltar
  const abrir = (dados, sha) => ({ dados: structuredClone(dados), sha, salvos: structuredClone(dados.esquemas || []) });
  const paleta = (d) => Object.fromEntries((d.paleta || []).map((p) => [p.id, p]));
  const contraste = (a, b) => {
    const L = (hex) => {
      const n = parseInt(hex.slice(1), 16);
      const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const [x, y] = [L(a), L(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };

  // ---- cabeçalho e partes da página --------------------------------------------

  const nucleos = () => { const ns = edicao.dados.nucleos, mae = ns.find((n) => n.marca_mae) || ns[0]; return [mae, ...ns.filter((n) => n !== mae)]; };

  const topo = () => cabecalho('Marca', '', acao('Arquivos públicos', { href: MARCA, novaAba: true }));

  // Tudo que se edita vai direto para o rascunho (edicao.dados); a Barra de salvar vale para a página inteira.
  function desenhar() {
    if (!raiz) return;
    if (!edicao?.dados) { raiz.innerHTML = cabecalho('Marca') + '<p class="u-apoio">Não foi possível ler os dados da marca.</p>'; return; }
    raiz.innerHTML = `${topo()}<form class="edicao" data-form="marca" novalidate><div data-nucleos>${nucleosHtml()}</div>${coresHtml()}${tipografiaHtml()}
      <div class="barra-salvar" data-barra${sujo || aviso ? '' : ' hidden'}>${aviso}
        <span class="u-apoio" data-nao-salvo${sujo ? '' : ' hidden'}>Mudanças não salvas</span>
        <button class="u-botao" type="button" data-acao="cancelar"${sujo ? '' : ' hidden'}>Descartar</button>
        <button class="u-botao forte" type="submit"${sujo ? '' : ' hidden'}>Salvar</button>
      </div></form>`;
  }
  function sujar() {
    const bar = raiz.querySelector('[data-barra]');
    if (!sujo) { sujo = true; aviso = ''; bar?.querySelectorAll('.ok, .erro').forEach((x) => x.remove()); }
    if (bar) { bar.hidden = false; bar.querySelectorAll('[hidden]').forEach((x) => { x.hidden = false; }); }
  }

  // ---- logos -----------------------------------------------------------------
  // A atribuição (logo principal, assinatura horizontal, selo…) é fixa e vem de `atribuicoes` no odisse.json: dita quantos logos
  // cada núcleo precisa ter e o endereço que os sites usam. O nome é livre.

  // Na tela da marca, fundo e forma vêm do esquema principal do núcleo; sem esquema escolhido, o primeiro da lista.
  const esquemaDe = (d, n, qual = 'principal') => (d.esquemas || []).find((e) => e.id === n.esquemas?.[qual]);
  const doisTons = (d, e) => (e ? `background:${hexDe(paleta(d), e.fundo)};color:${hexDe(paleta(d), e.texto)}` : '');
  const tonsDe = (d, n) => doisTons(d, esquemaDe(d, n) || d.esquemas?.[0]);
  const esquemasDe = (d, n) => [...new Set([esquemaDe(d, n) || d.esquemas?.[0], esquemaDe(d, n, 'secundario')])].filter(Boolean);
  const desenho = (p) => (p.mono ? `<span class="mascara" style="--m:url('${esc(src(p.arquivo))}')"></span>` : `<img src="${esc(src(p.arquivo))}" alt="">`);
  const pecasDe = (n) => (edicao.dados.atribuicoes || []).map((a) => {
    const p = a.id === 'selo' ? n.selo && { ...n.selo, mono: true, selo: true, k: `nucleos.${n.id}.selo.nome` }
      : ((l) => l && { ...l, k: `nucleos.${n.id}.logos.${l.id}.nome` })((n.logos || []).find((l) => l.atribuicao === a.id));
    return { atr: a, ...(p || { falta: true }) };
  });

  const logosHtml = (n) => `<div class="mc-logos">${pecasDe(n).map((p) => (p.falta
    ? `<button type="button" class="mc-logo is-falta" data-acao="logo" data-nucleo="${esc(n.id)}" data-atribuicao="${esc(p.atr.id)}">
      <span class="mc-logo__quadro">+ Enviar</span><span class="mc-logo__nome"><b>${esc(p.atr.nome)}</b><small>Falta</small></span></button>`
    : `<button type="button" class="mc-logo" data-peca="${esc(p.arquivo)}">
      <span class="mc-logo__quadro${p.mono ? ' is-mono' : ''}${p.selo ? ' is-selo' : ''}" style="${tonsDe(edicao.dados, n)}">${desenho(p)}</span>
      <span class="mc-logo__nome"><b>${esc(p.atr.nome)}</b><small data-nome>${esc(p.nome)}</small></span></button>`)).join('')}</div>`;

  function abrirPeca(arquivo) {
    const n = edicao.dados.nucleos.find((x) => pecasDe(x).some((p) => p.arquivo === arquivo));
    const p = pecasDe(n).find((x) => x.arquivo === arquivo), fundos = esquemasDe(edicao.dados, n);
    const g = gaveta.abrir({ etiqueta: `<span class="ui-etq">${esc(n.nome)}</span>`, titulo: p.atr.nome, texto: p.atr.uso,
      corpo: `<div class="mc-pv${fundos.length > 1 ? '' : ' is-uma'}">${fundos.map((e) => `<div style="${doisTons(edicao.dados, e)}">${desenho(p)}</div>`).join('')}</div>
        <label class="u-campo mc-campo"><span>Nome</span><input type="text" data-k="${esc(p.k)}" value="${esc(p.nome)}" maxlength="${p.selo ? 40 : 60}"></label>
        <div class="u-campo mc-campo"><span>Endereço</span><div class="mc-copiar"><code>${esc(MARCA.replace('https://', '') + p.arquivo)}</code><button type="button" class="ui-acao" data-copiar="${esc(MARCA + p.arquivo)}">Copiar</button></div></div>`,
      acoes: `<a class="ui-botao-largo" href="${esc(src(p.arquivo))}" download="${esc(p.arquivo.split('/').pop())}" data-baixar>Baixar SVG</a>
        <button type="button" class="ui-acao mc-larga" data-trocar-peca>Substituir arquivo</button>` });
    // logo gravado com margens sobrando (ou cortado): oferece o ajuste, pelo mesmo envio
    arquivoAtual(p.arquivo).then((t) => enquadrar(t, p.atr.id)).then((q) => {
      const cheio = p.atr.id === 'avatar' ? 1 - 3 * AFASTAMENTO_AVATAR : .92;
      if (!q?.mudou || !g.isConnected || Math.max(...q.antes) >= cheio) return;
      g.querySelector('.mc-pv')?.insertAdjacentHTML('afterend', `<div class="mc-ajuste"><span>O desenho ocupa ${pct(q.antes[0])} da largura e ${pct(q.antes[1])} da altura do arquivo.</span><button type="button" class="ui-acao" data-ajustar-peca>Ajustar às margens</button></div>`);
    }).catch(() => { /* sem medida, sem oferta */ });
    g.addEventListener('input', (ev) => {
      if (!ev.target.dataset.k) return;
      gravarCampo(ev.target);
      raiz.querySelector(`[data-peca="${CSS.escape(arquivo)}"] [data-nome]`).textContent = ev.target.value;
    });
    g.addEventListener('click', async (ev) => {
      const c = ev.target.closest('[data-copiar]');
      if (c) { try { await navigator.clipboard.writeText(c.dataset.copiar); toque('Endereço copiado'); } catch { toque('Não foi possível copiar'); } }
      if (ev.target.closest('[data-ajustar-peca]') && podeEnviar()) { gaveta.fechar(); abrirLogo(n.id, p.atr.id, p.arquivo); }
      if (ev.target.closest('[data-trocar-peca]') && podeEnviar()) { gaveta.fechar(); abrirLogo(n.id, p.atr.id); }
      const b = ev.target.closest('[data-baixar]');
      if (b) { // outro domínio: sem baixar o conteúdo antes, o navegador só abriria o arquivo
        ev.preventDefault();
        try {
          const u = URL.createObjectURL(await (await fetch(b.href)).blob());
          Object.assign(document.createElement('a'), { href: u, download: b.download }).click(); setTimeout(() => URL.revokeObjectURL(u), 2000);
        } catch { window.open(b.href, '_blank', 'noopener'); }
      }
    });
  }
  const podeEnviar = () => { if (sujo) toque('Salve as mudanças antes de enviar um logo'); return !sujo; };

  // ---- núcleos -----------------------------------------------------------------

  function nucleosHtml() {
    const d = edicao.dados, ns = nucleos(), n = ns.find((x) => x.id === nucleo) || ns[0];
    const canal = [...(n.marca_mae ? ['institucional'] : n.sites || []).map((k) => ['sites', k]), ...(n.redes || []).map((k) => ['redes', k])].find(([g, k]) => d[g] && k in d[g]);
    const par = (k, rotulo, max, linhas) => `<div class="mc-par"><b>${rotulo}</b>${['', '_en'].map((l) => {
      const v = valorEm(d, `nucleos.${n.id}.${k}${l}`);
      return `<textarea data-k="nucleos.${esc(n.id)}.${k}${l}" rows="${linhas}" maxlength="${max}" aria-label="${rotulo}, ${l ? 'inglês' : 'português'}"${l ? ' placeholder="Sem tradução em inglês"' : ''}>${esc(v)}</textarea>`;
    }).join('')}</div>`;
    return secao({ titulo: 'Núcleos', n: ns.length,
      corpo: `<div class="ui-bandeja mc-dupla"><div class="mc-escolhas" role="group" aria-label="Escolher núcleo">${ns.map((x) => `<button type="button" data-nucleo-id="${esc(x.id)}" aria-pressed="${x.id === n.id}" title="${esc(x.nome)}">${esc((x.nome || '?').replace(/^Odisse\s+/i, ''))}</button>`).join('')}<button type="button" class="mc-novo" data-acao="nucleo-novo">+ Núcleo</button></div>
      <div class="pf-pilha"><div class="ui-cartao mc-pecas"><div class="mc-pecas__cab"><b>Logos</b><small>${pecasDe(n).filter((p) => !p.falta).length} de ${pecasDe(n).length}</small></div>${logosHtml(n)}</div>
      <div class="ui-cartao mc-ficha">
        <div class="mc-par is-nome"><b>Nome</b><input type="text" data-k="nucleos.${esc(n.id)}.nome" value="${esc(n.nome)}" maxlength="60" aria-label="Nome"></div>
        ${canal ? `<div class="mc-par is-link"><b>Link</b><input type="url" data-k="${canal.map(esc).join('.')}" value="${esc(d[canal[0]][canal[1]])}" placeholder="https://" spellcheck="false" aria-label="Link"></div>` : ''}
        <div class="mc-par is-esquemas"><b>Esquemas</b>${[['principal', 'Principal'], ['secundario', 'Secundário']].map(([k, rot]) => {
          const e = (d.esquemas || []).find((x) => x.id === n.esquemas?.[k]);
          return `<label><i data-amostra="${esc(e?.id || '')}" style="${e ? varsEsquema(paleta(d), e) : ''}">${e ? 'Aa' : ''}</i><span>${rot}</span>
            <select data-k="nucleos.${esc(n.id)}.esquemas.${k}" data-esquema-nucleo="${k}"><option value="">Escolher</option>${(d.esquemas || []).map((x) => `<option value="${esc(x.id)}"${x === e ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>`;
        }).join('')}</div>
        <div class="mc-par is-regua"><span></span><span>Português</span><span>Inglês</span></div>
        ${par('descricao', 'Descrição', 400, 4)}
      </div></div></div>` });
  }

  // núcleo novo: entra no rascunho e só existe depois de salvar; os logos vêm em seguida, um por atribuição
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function novoNucleo() {
    const g = gaveta.abrir({ titulo: 'Novo núcleo', corpo: `<form class="mc-form" novalidate>
        <label class="u-campo"><span>Nome</span><input type="text" name="nome" maxlength="60" placeholder="Odisse …"></label>
        <label class="u-campo"><span>Sigla</span><input type="text" name="sigla" maxlength="3" placeholder="Duas ou três letras"></label>
        <label class="u-campo"><span>Link</span><input type="url" name="link" placeholder="https://" spellcheck="false"></label>
        <p class="erro" data-erro hidden></p></form>`,
      acoes: '<button type="button" class="ui-botao-largo" data-adicionar>Adicionar</button>' });
    const f = g.querySelector('form'), d = edicao.dados;
    f.elements.nome.focus();
    const adicionar = () => {
      const erro = (t) => { const e = g.querySelector('[data-erro]'); e.hidden = false; e.textContent = t; };
      const nome = f.elements.nome.value.trim(), sigla = f.elements.sigla.value.trim().toUpperCase(), url = f.elements.link.value.trim();
      const id = semAcento(nome).toLowerCase().replace(/^odisse\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
      if (!/^[a-z][a-z0-9-]+$/.test(id)) return erro('Escreva o nome do núcleo');
      if (d.nucleos.some((n) => n.id === id)) return erro('Já existe um núcleo com esse nome');
      if (!/^[A-Z]{2,3}$/.test(sigla)) return erro('A sigla tem duas ou três letras');
      if (d.nucleos.some((n) => n.sigla === sigla)) return erro(`A sigla ${sigla} já é de outro núcleo`);
      if (url && !/^https:\/\/[^\s]+\.[^\s]+$/.test(url)) return erro('Use o endereço completo, com https://');
      const chave = `nucleo-${id}`;
      d.sites = { ...d.sites, [chave]: url };
      d.nucleos.push({ id, nome, sigla, descricao: '', descricao_en: '', esquemas: { principal: '', secundario: '' }, sites: [chave], redes: [], logos: [] });
      nucleo = id; gaveta.fechar(); sujar();
      raiz.querySelector('[data-nucleos]').innerHTML = nucleosHtml();
    };
    f.addEventListener('submit', (ev) => { ev.preventDefault(); adicionar(); });
    g.querySelector('[data-adicionar]').addEventListener('click', adicionar);
  }

  // ---- cores -------------------------------------------------------------------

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
  const varsEsquema = (P, x) => `--f:${hexDe(P, x.fundo)};--t:${hexDe(P, x.texto)};--su:${hexDe(P, x.superficie)};--ac:${hexDe(P, x.acento)};--sa:${hexDe(P, x.sobre_acento)};--ts:${pintada(P, x.texto_secundario)};--ct:${pintada(P, x.contorno)};--so:${pintada(P, x.sobreposicao)}`;
  const salvo = (id) => (edicao.salvos || []).find((e) => e.id === id);
  const revisado = (e) => JSON.stringify(e) !== JSON.stringify(salvo(e.id));

  const paletaHtml = (d) => secao({ titulo: 'Paleta', n: (d.paleta || []).length,
    corpo: bandeja(`<div class="mc-paleta">${(d.paleta || []).map((p) => `<div class="ui-cartao mc-cor" data-cor="${esc(p.id)}">
      <label class="mc-cor__amostra" style="background:${esc(p.valor)}"><input type="color" value="${esc(p.valor.toLowerCase())}" aria-label="Escolher ${esc(p.nome)}"></label>
      <div class="mc-cor__dados"><b>${esc(p.nome)}</b><input type="text" data-k="paleta.${esc(p.id)}.valor" value="${esc(p.valor)}" maxlength="7" spellcheck="false" aria-label="Código de ${esc(p.nome)}">
      <label class="mc-cor__principal"><input type="checkbox" data-k="paleta.${esc(p.id)}.principal"${p.principal ? ' checked' : ''}>Principal</label></div></div>`).join('')}</div>`, { cartao: false }) });

  const coresHtml = () => `${paletaHtml(edicao.dados)}<div data-esquemas>${esquemasHtml(edicao.dados, paleta(edicao.dados))}</div>`;

  function esquemasHtml(d, P) {
    const todos = d.esquemas || [];
    const e = todos.find((x) => x.id === esquema) || todos[0];
    if (!e) return '';
    esquema = e.id;
    const linha = ([k, rot, min]) => {
      const derivado = typeof e[k] !== 'string';
      const contra = k === 'sobre_acento' ? e.acento : e.fundo;
      const c = min ? contraste(sobre(P, e[k], contra), hexDe(P, contra)) : 0;
      return `<li><i class="mc-ponto" style="background:linear-gradient(${pintada(P, e[k])},${pintada(P, e[k])}),${hexDe(P, e.fundo)}"></i><b>${rot}</b>
        ${min ? `<small${c < min ? ` class="is-baixo" title="Mínimo para leitura: ${String(min).replace('.', ',')}:1"` : ''}>${c < min ? 'Contraste baixo, ' : ''}${c.toFixed(1).replace('.', ',')}:1</small>` : '<small></small>'}
        ${k === 'fundo' ? `<span class="mc-fixo">${esc(P[e.fundo]?.nome)}</span>`
          : `<select data-papel="${k}" aria-label="Cor: ${rot}">${(d.paleta || []).map((p) => `<option value="${esc(p.id)}"${p.id === corDe(e[k]) ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>`}
        ${derivado ? `<select data-papel="${k}" data-opacidade aria-label="Opacidade: ${rot}">${OPACIDADES.map((o) => `<option value="${o}"${o === opDe(e[k]) ? ' selected' : ''}>${o}%</option>`).join('')}</select>` : '<span></span>'}</li>`;
    };
    return secao({ titulo: 'Esquemas', n: todos.length,
      lado: revisado(e) ? '<button type="button" class="ui-acao" data-acao="voltar-esquema">Voltar ao salvo</button>' : '',
      corpo: `<div class="ui-bandeja"><div class="mc-esq-lista" role="group" aria-label="Escolher esquema">${todos.map((x) => `<button type="button" data-esquema-id="${esc(x.id)}" aria-pressed="${x.id === e.id}" style="${varsEsquema(P, x)}">
          <span><b>Aa</b><i></i></span><small>${esc(x.nome)}${revisado(x) ? ' *' : ''}</small></button>`).join('')}</div>
        <div class="mc-esq">
          <div class="mc-esq-amostra" style="${varsEsquema(P, e)}">
            <b class="mc-esq-tit">Entre memória e potencialidade</b>
            <p>Estúdio de arquitetura e design em João Pessoa.</p>
            <p class="sec">Texto secundário</p>
            <span class="mc-esq-acento">Acento</span>
            <div class="mc-esq-contorno"></div>
            <div class="mc-esq-pares"><div class="mc-esq-sup">Superfície</div><div class="mc-esq-img"><span>Sobreposição</span></div></div>
          </div>
          <ul class="ui-cartao mc-papeis">${PAPEIS.map(linha).join('')}</ul>
        </div></div>` });
  }
  // só esta parte é redesenhada ao trocar de esquema ou de cor: o resto do formulário fica como está
  function redesenharEsquemas(foco = '') {
    const cx = raiz?.querySelector('[data-esquemas]');
    if (!cx) return;
    const P = paleta(edicao.dados);
    cx.innerHTML = esquemasHtml(edicao.dados, P);
    raiz.querySelectorAll('[data-amostra]').forEach((i) => { const e = edicao.dados.esquemas.find((x) => x.id === i.dataset.amostra); if (e) i.style.cssText = varsEsquema(P, e); });
    const n = nucleos().find((x) => x.id === nucleo) || nucleos()[0];
    raiz.querySelectorAll('[data-nucleos] [data-peca] .mc-logo__quadro').forEach((q) => { q.style.cssText = tonsDe(edicao.dados, n); });
    if (foco) cx.querySelector(foco)?.focus({ preventScroll: true });
  }

  // ---- tipografia (só leitura) ---------------------------------------------------

  function tipografiaHtml() {
    // as fontes da Hyperendoxa não entram no Universo: só aqui, para as amostras saírem com a letra certa
    if (!document.querySelector('link[data-fontes-hy]')) {
      const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: MARCA + 'v1/fontes/hyperendoxa/hyperendoxa.css' });
      l.dataset.fontesHy = ''; document.head.append(l);
    }
    const sistemas = edicao.dados.tipografia || [];
    return secao({ titulo: 'Tipografia', lado: '<span class="ui-quando">Apenas leitura</span>', corpo: bandeja(sistemas.map((t) => `<div class="ui-lista__grupo">${esc(t.nome)} <small>${esc((t.fontes || []).join(', '))}</small></div>
      <ul class="mc-estilos">${(t.estilos || []).map((e) => {
        const [menor, maior] = e.corpo || [16, 16];
        return `<li><div><b>${esc(e.nome)}</b><small>${esc(e.uso)}</small></div>
          <p style="font:${Number(e.peso)} clamp(${Number(menor)}px, 3vw, ${Number(maior)}px)/${Number(e.entrelinha)}% '${esc(e.fonte)}', var(--ui-fonte);letter-spacing:${Number(e.espacamento || 0) / 100}em;${e.caixa_alta ? 'text-transform:uppercase' : ''}">${e.id === 'botao' ? `<span class="mc-bt">${esc(e.amostra)}</span>` : esc(e.amostra)}</p>
          <span>${esc(e.fonte)} ${Number(e.peso)}<br>${menor === maior ? menor : `${menor} a ${maior}`} px${e.id === 'botao' ? `<br>Cantos boleados, ${esc(getComputedStyle(document.documentElement).getPropertyValue('--odisse-raio-botao').trim().replace('px', ' px'))}` : ''}</span></li>`;
      }).join('')}</ul>`).join('')) });
  }

  // ---- rascunho ------------------------------------------------------------------

  // caminho "nucleos.elaia.selo.nome" -> valor (nucleos, logos e paleta são listas com id)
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
  function gravarCampo(el) {
    const [o, k] = alvo(edicao.dados, el.dataset.k, true);
    if (!o) return;
    o[k] = el.type === 'checkbox' ? el.checked : el.value;
    sujar();
  }

  // abre com a cópia que o hub já tem e busca por baixo a versão do repositório (com o sha para salvar)
  async function carregar() {
    let r;
    try { r = await api('/api/marca'); } catch { r = { status: 0 }; }
    if (r.status !== 200) {
      aviso = `<p class="erro">${r.status === 401 ? 'Senha incorreta: saia e entre de novo.' : esc(r.error || 'Sem conexão com o servidor do Universo. Salvar fica indisponível.')}</p>`;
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
    if (!sujo) return;
    const botao = form.querySelector('[type=submit]');
    botao.disabled = true; botao.textContent = 'Salvando…';
    let r;
    try { r = await api('/api/marca', { method: 'PUT', body: JSON.stringify({ dados: edicao.dados, sha: edicao.sha }) }); }
    catch { r = { status: 0, error: 'Sem conexão com o servidor do Universo.' }; }
    if (r.status === 200) {
      gravarOdisse(r.dados); edicao = abrir(r.dados, r.sha); sujo = false; aviso = '';
      desenhar(); toque(r.semMudanca ? 'Nada mudou' : 'Salvo. Os sites atualizam em 1 a 2 minutos'); return;
    }
    if (r.status === 409) {
      edicao = abrir(r.dados, r.sha); sujo = false;
      aviso = '<p class="erro">Alguém salvou a marca enquanto você editava. A página foi recarregada: refaça a mudança.</p>';
    } else {
      aviso = `<p class="erro">${esc(r.error || 'Não foi possível salvar.')}</p>`;
    }
    desenhar();
  }

  // ---- envio de logo ---------------------------------------------------------

  const envio = { nucleo: null, svg: '', nomeArquivo: '', sha: null, dados: null, atribuicao: '', nome: '' };

  function svgSeguroLocal(s) {
    const t = String(s || '');
    if (!/<svg[\s>]/i.test(t)) return 'não parece um SVG';
    if (/<script|<foreignObject|<(image|iframe|object|embed)[\s>/]|\son[a-z]+\s*=|javascript:/i.test(t)) return 'tem scripts, eventos ou imagens embutidas';
    return '';
  }
  const coresDo = (svg) => [...new Set([...String(svg).matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b(?![\w-])/gi)]
    .map((m) => '#' + (m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1]).toUpperCase()))];
  const ehMono = (svg) => /currentColor/i.test(svg) && coresDo(svg).length === 0;

  // Ajusta o SVG enviado para a forma seguir a cor do esquema: o fundo que cobre o quadro sai, a cor do desenho vira
  // currentColor e o que estava na cor do fundo (o rosto dos selos) fica vazado, por uma máscara. Anota em data-caixa a
  // caixa do desenho sem as margens, que o favicon usa. Sem fundo, uma segunda cor só é vazada quando está toda dentro da
  // primeira. Com mais cores, ou com gradiente, estampa ou efeito, o arquivo fica como veio.
  // Devolve { svg, ajuste: 'cor' | 'fundo' | 'vazado' | o motivo de não ter ajustado }.
  function ajustarSvg(texto) {
    const doc = new DOMParser().parseFromString(String(texto).replace(/<!DOCTYPE[^>]*>/i, ''), 'image/svg+xml'), svg = doc.documentElement;
    const como = (ajuste) => ({ svg: texto, ajuste });
    if (svg.localName !== 'svg' || doc.querySelector('parsererror')) return como('Não foi possível ler as cores');
    if (svg.querySelector('mask')) return como(ehMono(texto) ? 'cor' : 'Tem máscara');
    if (svg.querySelector('pattern,filter')) return como('Tem estampa ou efeito');
    const num = (k) => parseFloat(svg.getAttribute(k)) || 0;
    const vb = (svg.getAttribute('viewBox') || `0 0 ${num('width')} ${num('height')}`).trim().split(/[\s,]+/).map(Number);
    const [X, Y, L, A] = vb;
    if (!(L > 0 && A > 0)) return como('Sem viewBox');

    // medir e ler as cores numa cópia fora da tela, com 1 unidade = 1 px e os estilos do arquivo isolados da página
    const casa = document.createElement('div'); casa.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;color:rgb(1,2,3)';
    const copia = document.importNode(svg, true); copia.removeAttribute('class');
    copia.setAttribute('viewBox', vb.join(' ')); copia.setAttribute('style', `position:absolute;left:0;top:0;max-width:none;width:${L}px;height:${A}px;overflow:visible`);
    casa.attachShadow({ mode: 'open' }).append(copia); document.body.append(casa);
    const originais = [...svg.querySelectorAll('*')], formas = [], fixos = [];
    const pinta = (c) => c !== 'none' && !/^rgba\(.*,\s*0\)$/.test(c);
    try {
      const r0 = copia.getBoundingClientRect();
      [...copia.querySelectorAll('*')].forEach((el, i) => {
        if (!(el instanceof SVGGraphicsElement)) return;
        const c = getComputedStyle(el), o = originais[i];
        // o que vinha das classes do arquivo passa para a própria forma, porque o <style> sai
        const fixo = { 'fill-rule': ['nonzero', c.fillRule], 'clip-rule': ['nonzero', c.clipRule], 'clip-path': ['none', c.clipPath], opacity: ['1', c.opacity], display: ['inline', c.display === 'none' ? 'none' : 'inline'],
          'stroke-width': ['1px', c.strokeWidth], 'stroke-linecap': ['butt', c.strokeLinecap], 'stroke-linejoin': ['miter', c.strokeLinejoin], 'stroke-miterlimit': ['4', c.strokeMiterlimit], 'stroke-dasharray': ['none', c.strokeDasharray],
          'font-family': ['', el.matches('text,tspan') ? c.fontFamily : ''], 'font-size': ['', el.matches('text,tspan') ? c.fontSize : ''], 'font-weight': ['', el.matches('text,tspan') ? c.fontWeight : ''] };
        fixos.push([o, Object.entries(fixo).filter(([k, [padrao, v]]) => v !== padrao && !(k.startsWith('stroke') && c.stroke === 'none')).map(([k, [, v]]) => [k, v.replace(/^url\("(#.*)"\)$/, 'url($1)')])]);
        if (!el.matches('path,rect,circle,ellipse,polygon,polyline,line,text,use') || el.closest('defs,clipPath,symbol,marker')) return;
        const r = el.getBoundingClientRect(), fill = pinta(c.fill) ? c.fill : null, stroke = pinta(c.stroke) && parseFloat(c.strokeWidth) > 0 ? c.stroke : null;
        if (c.display === 'none' || !(fill || stroke) || !(r.width || r.height)) return;
        const m = el.getScreenCTM()?.inverse(), canto = (x, y) => m && el.isPointInFill?.(new DOMPoint(r0.left + x, r0.top + y).matrixTransform(m));
        formas.push({ o, fill, stroke, cores: [fill, stroke].filter(Boolean), x: r.left - r0.left, y: r.top - r0.top, x2: r.right - r0.left, y2: r.bottom - r0.top,
          cobre: !!fill && !formas.length && [[.01, .01], [.99, .01], [.01, .99], [.99, .99]].every(([a, b]) => canto(a * L, b * A)) });
      });
    } finally { casa.remove(); }
    if (!formas.length) return como('Sem formas com cor');

    // tons quase iguais (#000 e #141414, #FFF e Branco) contam como a mesma cor
    const vistas = [], rgb = (c) => c.match(/[\d.]+/g).map(Number);
    const mesma = (c) => {
      if (!c || c.startsWith('url')) return c;
      const igual = vistas.find((v) => Math.hypot(...[0, 1, 2].map((k) => rgb(v)[k] - rgb(c)[k])) < 36);
      if (!igual) vistas.push(c);
      return igual || c;
    };
    for (const f of formas) { f.fill = mesma(f.fill); f.stroke = mesma(f.stroke); f.cores = [f.fill, f.stroke].filter(Boolean); }
    const cores = [...new Set(formas.flatMap((f) => f.cores))];
    if (cores.some((c) => c.startsWith('url'))) return como('Tem gradiente');
    const fundo = cores.length > 1 && formas[0].cobre ? formas[0] : null, resto = fundo ? formas.slice(1) : formas;
    const tintas = [...new Set(resto.flatMap((f) => f.cores))].filter((c) => c !== fundo?.fill);
    const tinta = tintas[0], cheias = resto.filter((f) => f.cores.includes(tinta));
    const dentro = (f) => cheias.some((g) => f.x >= g.x && f.y >= g.y && f.x2 <= g.x2 && f.y2 <= g.y2);
    if (tintas.length > 2 || (tintas.length === 2 && (fundo || !resto.filter((f) => !f.cores.includes(tinta)).every(dentro)))) return como(`O desenho tem ${tintas.length} cores`);
    const vazado = resto.some((f) => f.cores.some((c) => c !== tinta));

    for (const [o, lista] of fixos) {
      for (const k of ['class', 'style', 'fill', 'stroke']) o.removeAttribute(k);
      for (const [k, v] of lista) o.setAttribute(k, v);
    }
    const cor = (c) => (!c ? 'none' : !vazado ? 'currentColor' : c === tinta ? 'white' : 'black');
    for (const f of formas) { f.o.setAttribute('fill', cor(f.fill)); if (f.stroke) f.o.setAttribute('stroke', cor(f.stroke)); }
    if (fundo) { const pai = fundo.o.parentNode; fundo.o.remove(); if (pai !== svg && !pai.children.length) pai.remove(); }
    svg.querySelectorAll('style,metadata,title,desc').forEach((e) => e.remove());
    svg.querySelectorAll('defs').forEach((e) => { if (!e.children.length) e.remove(); });
    for (const k of ['class', 'style', 'fill', 'stroke']) svg.removeAttribute(k);
    svg.setAttribute('fill', 'currentColor');
    if (vazado) {
      const ns = 'http://www.w3.org/2000/svg', quadro = { x: X, y: Y, width: L, height: A };
      const id = 'vazado-' + [...String(texto)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36); // um por desenho: vários convivem na mesma página
      const por = (nome, atrs) => { const e = doc.createElementNS(ns, nome); for (const [k, v] of Object.entries(atrs)) e.setAttribute(k, v); return e; };
      const mascara = por('mask', { id, maskUnits: 'userSpaceOnUse', ...quadro }); mascara.append(...svg.childNodes);
      svg.append(mascara, por('rect', { ...quadro, mask: `url(#${id})` }));
    }
    const n = (v) => +v.toFixed(2), x = Math.min(...cheias.map((f) => f.x)), y = Math.min(...cheias.map((f) => f.y));
    svg.setAttribute('data-caixa', [x + X, y + Y, Math.max(...cheias.map((f) => f.x2)) - x, Math.max(...cheias.map((f) => f.y2)) - y].map(n).join(' '));
    const saida = new XMLSerializer().serializeToString(svg).replace(/\n\s*\n/g, '\n');
    return ehMono(saida) ? { svg: saida, ajuste: vazado ? 'vazado' : fundo ? 'fundo' : 'cor' } : como('Tem cores que não dá para ajustar');
  }

  // ---- enquadramento ----
  // Todo logo é gravado com o quadro justo ao desenho: as margens que vieram do arquivo saem e fica só o afastamento abaixo.
  // Os sites dão a altura do quadro; com ele justo, a altura pedida é a do logo. Só o quadro (viewBox) muda: o desenho não é
  // tocado, por isso não distorce. O avatar é a exceção: quadro quadrado, com o desenho centrado e o mesmo respiro do favicon.
  const AFASTAMENTO = .03;      // em cada lado, sobre o menor lado do desenho
  const AFASTAMENTO_AVATAR = .07; // em cada lado, sobre o lado do quadrado
  const numeros = (v) => { const n = String(v || '').trim().split(/[\s,]+/).map(Number); return n.length === 4 && n.every(Number.isFinite) && n[2] > 0 && n[3] > 0 ? n : null; };
  const lerSvg = (texto) => {
    const svg = new DOMParser().parseFromString(String(texto).replace(/<!DOCTYPE[^>]*>/i, ''), 'image/svg+xml').documentElement;
    return svg.localName === 'svg' && !svg.querySelector('parsererror') ? svg : null;
  };
  const quadroDe = (svg) => numeros(svg.getAttribute('viewBox')) || numeros(`0 0 ${parseFloat(svg.getAttribute('width'))} ${parseFloat(svg.getAttribute('height'))}`);

  // onde há desenho dentro do quadro [x, y, largura, altura], medido pelos pixels pintados: vale para qualquer arquivo (traço,
  // máscara, recorte, texto). Mede duas vezes; a segunda de perto, para o número sair fino.
  async function medirDesenho(svg, quadro) {
    let [x, y, l, a] = quadro;
    for (let vez = 0; vez < 2; vez++) {
      const k = 1600 / Math.max(l, a), L = Math.max(1, Math.round(l * k)), A = Math.max(1, Math.round(a * k));
      const copia = svg.cloneNode(true);
      for (const [n, v] of Object.entries({ viewBox: `${x} ${y} ${l} ${a}`, width: L, height: A, preserveAspectRatio: 'none', overflow: 'hidden' })) copia.setAttribute(n, v);
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copia)], { type: 'image/svg+xml' }));
      try {
        const im = new Image(); im.src = url; await im.decode();
        const tela = Object.assign(document.createElement('canvas'), { width: L, height: A }), c = tela.getContext('2d', { willReadFrequently: true });
        c.drawImage(im, 0, 0, L, A);
        const px = c.getImageData(0, 0, L, A).data;
        let x1 = L, y1 = A, x2 = -1, y2 = -1;
        for (let j = 0, i = 3; j < A; j++) for (let h = 0; h < L; h++, i += 4) if (px[i] > 24) { if (h < x1) x1 = h; if (h > x2) x2 = h; if (j < y1) y1 = j; if (j > y2) y2 = j; }
        if (x2 < 0) return null;
        const u = l / L, v = a / A, folga = vez ? 0 : 2; // na primeira, 2 px de sobra para a segunda não cortar a borda
        const nx = Math.max(x, x + (x1 - folga) * u), ny = Math.max(y, y + (y1 - folga) * v);
        l = Math.min(x + l, x + (x2 + 1 + folga) * u) - nx; a = Math.min(y + a, y + (y2 + 1 + folga) * v) - ny; x = nx; y = ny;
      } finally { URL.revokeObjectURL(url); }
    }
    return [x, y, l, a];
  }

  // Devolve { svg, caixa, antes, quadro, mudou }: antes = o quanto o desenho ocupava do quadro que veio (largura e altura, 0 a 1).
  async function enquadrar(texto, atribuicao) {
    const svg = lerSvg(texto), veio = svg && quadroDe(svg), caixa = veio && await medirDesenho(svg, veio);
    if (!caixa) return null;
    const [x, y, l, a] = caixa, antes = [l / veio[2], a / veio[3]], n = (v) => +v.toFixed(2);
    let quadro;
    if (atribuicao === 'avatar') {
      // avatar com fundo próprio, que já cobre o quadrado: fica como veio
      if (Math.min(...antes) > .99 && Math.abs(l / a - 1) < .02) return { svg: texto, caixa, antes, quadro: veio, mudou: false };
      const lado = Math.max(l, a) / (1 - 2 * AFASTAMENTO_AVATAR);
      quadro = [x + l / 2 - lado / 2, y + a / 2 - lado / 2, lado, lado];
    } else {
      const m = Math.min(l, a) * AFASTAMENTO;
      quadro = [x - m, y - m, l + 2 * m, a + 2 * m];
    }
    // já está justo (diferença de menos de 1% em cada lado): não mexe
    const mudou = quadro.some((v, i) => Math.abs(v - veio[i]) > Math.min(quadro[2], quadro[3]) * .01);
    if (!mudou) return { svg: texto, caixa, antes, quadro: veio, mudou };
    // a máscara dos desenhos vazados cobre o quadro antigo: acompanha o novo
    svg.querySelectorAll('mask[id^="vazado-"], rect[mask^="url(#vazado-"]').forEach((e) => ['x', 'y', 'width', 'height'].forEach((k, i) => e.setAttribute(k, n(quadro[i]))));
    // topo das maiúsculas das assinaturas (os documentos A4 alinham por ele): conta a partir do topo do quadro
    if (svg.hasAttribute('data-topo-maiusculas')) svg.setAttribute('data-topo-maiusculas', n(Number(svg.getAttribute('data-topo-maiusculas')) + veio[1] - quadro[1]));
    svg.setAttribute('viewBox', quadro.map(n).join(' '));
    svg.setAttribute('width', n(quadro[2])); svg.setAttribute('height', n(quadro[3]));
    svg.removeAttribute('preserveAspectRatio');
    svg.setAttribute('data-caixa', caixa.map(n).join(' '));
    return { svg: new XMLSerializer().serializeToString(svg), caixa, antes, quadro, mudou };
  }
  const pct = (v) => `${Math.round(v * 100)}%`;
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
    const previa = [...esquemasDe(d, n), null].map((e) => {
      const desenho = !temSvg ? '' : mono
        ? `<span class="mascara" style="--m:url('${url}')"></span>`
        : `<img src="${url}" alt="">`;
      return `<div class="pv"><div class="pv-q${e ? '' : ' xadrez'}" style="${doisTons(d, e)}">${desenho}</div><span>${esc(e ? e.nome : 'Transparência')}</span></div>`;
    }).join('');

    const conferencia = [];
    if (temSvg) {
      const ruim = svgSeguroLocal(envio.svg);
      conferencia.push(ruim ? ['erro', `Não pode ser enviado: ${ruim}.`] : ['ok', 'SVG só com desenho (sem scripts nem imagens embutidas)']);
      const q = envio.quadro, avatar = envio.atribuicao === 'avatar';
      if (!q) conferencia.push(ruim ? ['info', 'Tamanho não medido'] : ['erro', 'Não foi possível medir o desenho: confira se o arquivo tem viewBox e se há formas visíveis']);
      else {
        const afasta = avatar ? `centrado no quadrado, com ${pct(AFASTAMENTO_AVATAR)} de afastamento` : `até as margens, com ${pct(AFASTAMENTO)} de afastamento`;
        conferencia.push(['ok', q.mudou ? `Tamanho ajustado: ${Math.min(...q.antes) > .995 ? 'o desenho encostava na borda do arquivo' : `o desenho ocupava ${pct(q.antes[0])} da largura e ${pct(q.antes[1])} da altura do arquivo`}; agora vai ${afasta}, sem distorcer` : 'Tamanho certo: o desenho já vai até as margens']);
        const r = q.caixa[2] / q.caixa[3], dif = envio.atual ? r / envio.atual - 1 : 0;
        if (Math.abs(dif) > .03) conferencia.push(['info', `Na mesma altura, o desenho fica ${pct(Math.abs(dif))} mais ${dif > 0 ? 'largo' : 'estreito'} que o atual`]);
      }
      if (mono) conferencia.push(['ok', envio.ajuste === 'cor' ? 'A forma segue a cor do esquema' : envio.ajuste === 'fundo' ? 'Fundo retirado; a forma segue a cor do esquema' : 'A forma segue a cor do esquema; a segunda cor ficou vazada']);
      else if (!ruim) conferencia.push(['info', `${envio.ajuste}: mantém as cores do arquivo`]);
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
    if (temSvg && !mono && envio.atribuicao === 'selo') conferencia.push(['erro', 'O selo precisa ser de uma cor só']);
    const bloqueado = !temSvg || conferencia.some(([t]) => t === 'erro');
    const atr = d.atribuicoes.find((a) => a.id === envio.atribuicao), novo = envio.novo;

    return `<form method="dialog" class="dialogo-logo" data-form="logo">
      <div class="dl-cab"><div><span class="u-rotulo">${esc(n.nome)}</span><h2 class="u-subtitulo">${esc(atr.nome)}</h2></div>
        <button type="button" class="u-botao" data-acao="fechar-logo" aria-label="Fechar">✕</button></div>
      <label class="arquivo${temSvg ? ' cheio' : ''}">
        <input type="file" accept=".svg,image/svg+xml" data-acao="arquivo-logo">
        <span><b>${temSvg ? esc(envio.nomeArquivo) : 'Escolher um arquivo SVG'}</b><small>${temSvg ? `${(envio.svg.length / 1024).toFixed(1).replace('.', ',')} KB · clique ou arraste outro para trocar` : 'ou arraste para cá'}</small></span>
      </label>
      <div class="grupo pequeno"><span class="k">Prévia</span><div class="previas">${previa}</div></div>
      ${novo ? `<div class="c"><label for="logo-nome">Nome</label><input id="logo-nome" name="nome" value="${esc(envio.nome)}" maxlength="60"></div>` : ''}
      ${conferencia.length ? `<ul class="conferencia">${conferencia.map(([t, m]) => `<li class="conf-${t}">${icone[t]}<span>${m}</span></li>`).join('')}</ul>` : ''}
      <p class="erro" data-erro hidden></p>
      <div class="dl-acoes">
        <button type="button" class="u-botao" data-acao="fechar-logo">Cancelar</button>
        <button type="submit" class="u-botao forte"${bloqueado ? ' disabled' : ''}>${novo ? 'Enviar' : 'Substituir'}</button></div>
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
      });
      dl.addEventListener('input', (ev) => { if (ev.target.name === 'nome') envio.nome = ev.target.value; });
      dl.addEventListener('dragover', (ev) => { ev.preventDefault(); dl.classList.add('arrastando'); });
      dl.addEventListener('dragleave', () => dl.classList.remove('arrastando'));
      dl.addEventListener('drop', (ev) => { ev.preventDefault(); dl.classList.remove('arrastando'); const f = ev.dataTransfer.files[0]; if (f) lerArquivo(f); });
      dl.addEventListener('submit', (ev) => { ev.preventDefault(); enviarLogo(); });
    }
    return dl;
  }
  function redesenharDialogo() { dialogo().innerHTML = dialogoHtml(); }

  async function lerArquivo(f) {
    if (f.size > 512 * 1024) { toque('Arquivo grande demais (máximo 512 KB)'); return; }
    const texto = await f.text(), r = svgSeguroLocal(texto) ? { svg: texto, ajuste: '' } : ajustarSvg(texto);
    const q = svgSeguroLocal(r.svg) ? null : await enquadrar(r.svg, envio.atribuicao).catch(() => null);
    envio.svg = q ? q.svg : r.svg; envio.quadro = q; envio.ajuste = r.ajuste; envio.nomeArquivo = f.name;
    redesenharDialogo();
  }

  const arquivoAtual = async (arquivo) => { const r = await fetch(src(arquivo), { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); return r.text(); };

  // arquivo: o logo que já está na marca, para só ajustar o tamanho dele
  async function abrirLogo(nucleo, atribuicao, arquivo) {
    let r;
    try { r = await api('/api/marca'); } catch { r = { status: 0 }; }
    if (r.status !== 200) { toque(r.status === 401 ? 'Senha incorreta: saia e entre de novo.' : 'Não foi possível falar com o servidor do Universo.'); return; }
    Object.assign(envio, { nucleo, svg: '', ajuste: '', quadro: null, atual: 0, nomeArquivo: '', sha: r.sha, dados: r.dados, atribuicao, novo: false, nome: '' });
    const n = r.dados.nucleos.find((x) => x.id === nucleo), a = r.dados.atribuicoes.find((x) => x.id === atribuicao);
    envio.novo = atribuicao === 'selo' ? !n.selo : !(n.logos || []).some((l) => l.atribuicao === atribuicao);
    if (envio.novo) envio.nome = `${n.nome.replace(/^Odisse /, '')} ${a.nome.toLowerCase()}`;
    const dl = dialogo(); dl.innerHTML = dialogoHtml(); dl.showModal();
    if (envio.novo) return;
    const peca = atribuicao === 'selo' ? n.selo : n.logos.find((l) => l.atribuicao === atribuicao);
    try {
      const texto = await arquivoAtual(peca.arquivo), svg = lerSvg(texto), c = await medirDesenho(svg, quadroDe(svg));
      if (c) envio.atual = c[2] / c[3];
      if (arquivo) await lerArquivo(new File([texto], peca.arquivo.split('/').pop(), { type: 'image/svg+xml' }));
      else if (envio.svg) redesenharDialogo();
    } catch { if (arquivo) toque('Não foi possível ler o logo atual'); }
  }

  async function enviarLogo() {
    const dl = dialogo(), botao = dl.querySelector('[type=submit]'), erroEl = dl.querySelector('[data-erro]');
    botao.disabled = true; botao.textContent = 'Enviando…';
    const corpo = { sha: envio.sha, nucleo: envio.nucleo, atribuicao: envio.atribuicao, svg: envio.svg,
      ...(envio.novo ? { nome: envio.nome.trim() } : {}) };
    let r;
    try { r = await api('/api/marca/logo', { method: 'POST', body: JSON.stringify(corpo) }); }
    catch { r = { status: 0, error: 'Não foi possível falar com o servidor do Universo.' }; }
    if (r.status === 200) {
      recentes[r.caminho] = URL.createObjectURL(new Blob([envio.svg], { type: 'image/svg+xml' }));
      gravarOdisse(r.dados);
      if (edicao) edicao = abrir(r.dados, r.sha);
      dl.close();
      aviso = ''; desenhar(); toque(`${r.nome} enviado. Os sites atualizam em 1 a 2 minutos`); return;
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
    el.addEventListener('click', (ev) => {
      const p = ev.target.closest('[data-peca]');
      if (p) { abrirPeca(p.dataset.peca); return; }
      const n = ev.target.closest('[data-nucleo-id]');
      if (n) { nucleo = n.dataset.nucleoId; raiz.querySelector('[data-nucleos]').innerHTML = nucleosHtml(); raiz.querySelector(`[data-nucleo-id="${nucleo}"]`)?.focus({ preventScroll: true }); return; }
      const q = ev.target.closest('[data-esquema-id]');
      if (q) { esquema = q.dataset.esquemaId; redesenharEsquemas(`[data-esquema-id="${esquema}"]`); return; }
      const b = ev.target.closest('[data-acao]'); if (!b) return;
      if (b.dataset.acao === 'voltar-esquema') {
        const i = edicao.dados.esquemas.findIndex((x) => x.id === esquema);
        edicao.dados.esquemas[i] = structuredClone(salvo(esquema)); redesenharEsquemas(`[data-esquema-id="${esquema}"]`); return;
      }
      if (b.dataset.acao === 'cancelar') { sujo = false; aviso = ''; edicao = abrir(lerOdisse(), edicao?.sha); desenhar(); carregar(); }
      if (b.dataset.acao === 'nucleo-novo') novoNucleo();
      if (b.dataset.acao === 'logo' && podeEnviar()) abrirLogo(b.dataset.nucleo, b.dataset.atribuicao);
    });
    el.addEventListener('submit', (ev) => { if (ev.target.dataset.form === 'marca') { ev.preventDefault(); salvar(ev.target); } });
    el.addEventListener('keydown', (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key === 's') { const f = el.querySelector('form[data-form="marca"]'); if (f) { ev.preventDefault(); f.requestSubmit(); } }
    });
    el.addEventListener('input', (ev) => {
      const t = ev.target, cx = t.closest('[data-cor]');
      // cor: o seletor e o código andam juntos; a amostra e os esquemas acompanham
      if (cx && t.type !== 'checkbox') {
        const texto = cx.querySelector('input[type=text]'), roda = cx.querySelector('input[type=color]');
        if (t === roda) texto.value = roda.value.toUpperCase();
        const v = texto.value.trim();
        texto.classList.toggle('is-invalido', !valida(v));
        sujar();
        if (!valida(v)) return;
        if (t === texto) roda.value = v.toLowerCase();
        edicao.dados.paleta.find((p) => p.id === cx.dataset.cor).valor = v.toUpperCase();
        cx.querySelector('.mc-cor__amostra').style.background = v;
        redesenharEsquemas();
        return;
      }
      if (t.dataset.k) gravarCampo(t);
    });
    // esquema: a cor e a opacidade de cada papel vão direto para o rascunho
    el.addEventListener('change', (ev) => {
      const sn = ev.target.closest('[data-esquema-nucleo]');
      if (sn) { // o valor já foi para o rascunho no 'input'; aqui, a amostra
        raiz.querySelector('[data-nucleos]').innerHTML = nucleosHtml();
        raiz.querySelector(`[data-esquema-nucleo="${sn.dataset.esquemaNucleo}"]`)?.focus({ preventScroll: true }); return;
      }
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
