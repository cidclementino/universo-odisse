// Marca: regras puras (sem rede), usadas pelo Worker e pelos testes.
//   aplicar(atual, novo)       -> odisse.json validado (o formulário do hub manda o arquivo inteiro)
//   mudancas(antes, depois)    -> o que mudou, para a mensagem do commit
//   gerarCss(css, dados)       -> marca.css com os valores da paleta e os papéis de cada esquema
//   validarSvg(texto)          -> o SVG enviado, conferido (ou erro com o motivo)
//   incluirLogo(dados, pedido) -> { dados, caminho } com a peça nova ou substituída
//   gerarFavicon(selo, dados)  -> favicon.svg: o selo do Estúdio em Branco sobre a cor principal
//
// Princípios: ids de núcleo e de cor nunca mudam (os sites e o CSS dependem deles); campos que o
// formulário não conhece são preservados; textos que se traduzem têm a versão `_en` ao lado.
// Logos e selos: o arquivo é o slot e nunca muda (logos/odisse-<id>.svg, com id = estudio-01, elaia-02…;
// selos/odisse-<núcleo>.svg). O código dos sites aponta para o arquivo; o nome é só de exibição e se renomeia.

export const txt = (v, max, obrig = false, nome = 'campo') => {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (obrig && !s) throw new Error(`${nome}: obrigatório`);
  if (s.length > max) throw new Error(`${nome}: no máximo ${max} caracteres`);
  return s;
};

// texto com parágrafos (linha em branco entre eles): não junta as linhas como txt()
const paragrafos = (v, max, nome) => {
  const s = String(v ?? '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (s.length > max) throw new Error(`${nome}: no máximo ${max} caracteres`);
  return s;
};

export const link = (v, nome) => {
  const s = txt(v, 300, false, nome);
  if (s && !/^https:\/\/[^\s/$.?#][^\s]*$/i.test(s)) throw new Error(`${nome}: precisa começar com https://`);
  return s;
};

const hex = (v, nome) => {
  const s = String(v ?? '').trim().toUpperCase();
  const curto = s.match(/^#([0-9A-F])([0-9A-F])([0-9A-F])$/);
  if (curto) return '#' + curto.slice(1).map((c) => c + c).join('');
  if (!/^#[0-9A-F]{6}$/.test(s)) throw new Error(`${nome}: use o código da cor, ex. #204263`);
  return s;
};

export function hojeBrasilia(agora = Date.now()) {
  return new Date(agora - 3 * 3600e3).toISOString().slice(0, 10);
}

const PAPEIS_COR = ['texto', 'superficie', 'acento', 'sobre_acento'];
const PAPEIS_DERIVADOS = ['texto_secundario', 'contorno', 'sobreposicao'];

export function aplicar(atual, novo, hoje = hojeBrasilia()) {
  const d = structuredClone(atual);
  d.nome = txt(novo.nome ?? d.nome, 60, true, 'Nome');
  d.nome_completo = txt(novo.nome_completo ?? d.nome_completo, 120, true, 'Nome completo');
  d.nome_completo_en = txt(novo.nome_completo_en ?? d.nome_completo_en, 120, false, 'Nome completo (inglês)');
  d.descricao = txt(novo.descricao ?? d.descricao, 400, true, 'Descrição');
  d.descricao_en = txt(novo.descricao_en ?? d.descricao_en, 400, false, 'Descrição (inglês)');
  // 0018: textos de apresentação, editados em O Estúdio › Empresa e copiados aqui para o site ler
  const t = novo.textos ?? d.textos;
  if (t) {
    const lim = { curto: 200, medio: 900, longo: 4000 };
    d.textos = {};
    for (const [k, max] of Object.entries(lim)) {
      d.textos[k] = paragrafos(t[k], max, `Texto ${k}`);
      d.textos[k + '_en'] = paragrafos(t[k + '_en'], max, `Texto ${k} (inglês)`);
    }
  }

  const fundVindos = novo.fundadores ?? d.fundadores;
  const fund = (Array.isArray(fundVindos) ? fundVindos : String(fundVindos || '').split(/\n|,/))
    .map((f) => txt(f, 80, false, 'Fundadores')).filter(Boolean);
  if (!fund.length) throw new Error('Fundadores: informe ao menos um nome');
  d.fundadores = fund;

  const c = novo.contato || d.contato || {};
  const email = txt(c.email, 120, true, 'E-mail');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('E-mail: endereço inválido');
  const telefone = txt(c.telefone, 40, true, 'Telefone');
  const digitos = telefone.replace(/\D/g, '');
  if (digitos.length < 10 || digitos.length > 15) throw new Error('Telefone: número incompleto (use +55 DDD número)');
  // WhatsApp sai do telefone: um número só, sem chance de ficarem diferentes
  d.contato = { ...d.contato, email, telefone, whatsapp: digitos, whatsapp_link: 'https://wa.me/' + digitos };

  const e = novo.endereco || d.endereco || {};
  d.endereco = {
    ...d.endereco,
    logradouro: txt(e.logradouro, 160, true, 'Logradouro'),
    bairro: txt(e.bairro, 80, true, 'Bairro'),
    cidade: txt(e.cidade, 80, true, 'Cidade'),
    uf: txt(e.uf, 2, true, 'UF').toUpperCase(),
    cep: txt(e.cep, 12, true, 'CEP'),
    caixa_postal: txt(e.caixa_postal, 20, false, 'Caixa postal'),
  };

  for (const grupo of ['redes', 'sites']) {
    const vindo = novo[grupo] || d[grupo] || {};
    d[grupo] = { ...d[grupo] };
    for (const k of Object.keys(d[grupo])) d[grupo][k] = link(vindo[k], `${grupo}.${k}`);
  }

  // paleta: id, nome e paletas fixos (viram variáveis do CSS); valor e "principal" mudam.
  // A tipografia passa intacta: o formulário não a edita.
  if (Array.isArray(d.paleta)) {
    const vindas = Object.fromEntries((novo.paleta || []).map((p) => [p.id, p]));
    d.paleta = d.paleta.map((p) => {
      const v = vindas[p.id] || p;
      return { ...p, valor: hex(v.valor ?? p.valor, `Cor ${p.nome}`), principal: !!(v.principal ?? p.principal) };
    });
  }

  // esquemas: id, nome e fundo fixos (o fundo dá nome ao esquema); os outros papéis escolhem uma cor da paleta
  if (Array.isArray(d.esquemas)) {
    const ids = new Set((d.paleta || []).map((p) => p.id));
    const cor = (v, padrao, onde) => {
      const id = String(v ?? padrao);
      if (!ids.has(id)) throw new Error(`${onde}: escolha uma cor da paleta`);
      return id;
    };
    const vindos = Object.fromEntries((novo.esquemas || []).map((e) => [e.id, e]));
    d.esquemas = d.esquemas.map((e) => {
      const v = vindos[e.id] || e, out = { ...e };
      for (const k of PAPEIS_COR) out[k] = cor(v[k], e[k], `Esquema ${e.nome}`);
      for (const k of PAPEIS_DERIVADOS) {
        const opacidade = Number(v[k]?.opacidade ?? e[k].opacidade);
        if (![25, 50, 75, 100].includes(opacidade)) throw new Error(`Esquema ${e.nome}: a opacidade é 25, 50, 75 ou 100`);
        out[k] = { ...e[k], cor: cor(v[k]?.cor, e[k].cor, `Esquema ${e.nome}`), opacidade };
      }
      return out;
    });
  }

  // núcleos: ids e siglas fixos (os sites e os códigos dependem deles)
  const vindos = Object.fromEntries((novo.nucleos || []).map((n) => [n.id, n]));
  d.nucleos = d.nucleos.map((n) => {
    const v = vindos[n.id] || n;
    const out = {
      ...n,
      nome: txt(v.nome ?? n.nome, 60, true, `Núcleo ${n.id}`),
      conteudo: txt(v.conteudo ?? n.conteudo, 120, false, `Conteúdo de ${n.nome}`),
    };
    if ('conteudo_en' in n || 'conteudo_en' in v) out.conteudo_en = txt(v.conteudo_en ?? n.conteudo_en, 120, false, `Conteúdo de ${n.nome} (inglês)`);
    if (n.selo) {
      const vs = v.selo || {};
      out.selo = {
        ...n.selo,
        nome: txt(vs.nome ?? n.selo.nome, 40, true, `Nome do selo de ${n.nome}`),
        uso: txt(vs.uso ?? n.selo.uso, 160, false, `Uso do selo ${n.selo.nome}`),
        uso_en: txt(vs.uso_en ?? n.selo.uso_en, 160, false, `Uso do selo ${n.selo.nome} (inglês)`),
      };
    }
    // logos: só o nome muda aqui, achado pelo slot (id); arquivo, id e mono só mudam pelo envio (incluirLogo)
    if (n.logos) {
      const vl = Object.fromEntries((Array.isArray(v.logos) ? v.logos : []).filter((l) => l && l.id).map((l) => [l.id, l]));
      out.logos = n.logos.map((l) => ({ ...l, nome: txt(vl[l.id]?.nome ?? l.nome, 60, true, `Nome da peça ${l.id}`) }));
    }
    return out;
  });

  d.atualizado = hoje;
  return d;
}

export function mudancas(antes, depois) {
  const out = [];
  const nomes = { nome: 'nome', nome_completo: 'nome completo', nome_completo_en: 'nome em inglês', descricao: 'descrição',
    descricao_en: 'descrição em inglês', fundadores: 'fundadores', contato: 'contato', endereco: 'endereço',
    redes: 'redes', sites: 'sites', nucleos: 'núcleos', paleta: 'paleta', esquemas: 'esquemas', textos: 'textos de apresentação' };
  for (const [k, n] of Object.entries(nomes)) if (JSON.stringify(antes[k]) !== JSON.stringify(depois[k])) out.push(n);
  return out;
}

// O CSS não é refeito: só os valores das linhas conhecidas mudam, o resto do arquivo fica igual.
export function gerarCss(css, dados) {
  let s = css;
  for (const p of dados.paleta || []) {
    s = s.replace(new RegExp(`(--odisse-${p.id}:\\s*)#[0-9A-Fa-f]{3,8}(\\s*;)`), `$1${p.valor}$2`);
  }
  const cor = (id) => `var(--odisse-${id})`;
  const derivado = (x) => (x.opacidade === 100 ? cor(x.cor) : `color-mix(in srgb, ${cor(x.cor)} ${x.opacidade}%, transparent)`);
  for (const e of dados.esquemas || []) {
    s = s.replace(new RegExp(`(\\[data-esquema="${e.id}"\\] \\{)[^}]*\\}`), `$1
  --fundo: ${cor(e.fundo)}; --texto: ${cor(e.texto)};
  --superficie: ${cor(e.superficie)}; --acento: ${cor(e.acento)}; --sobre-acento: ${cor(e.sobre_acento)};
  --texto-secundario: ${derivado(e.texto_secundario)};
  --contorno: ${derivado(e.contorno)};
  --sobreposicao: ${derivado(e.sobreposicao)};
}`);
  }
  return s;
}

// ---- SVG ------------------------------------------------------------------
// Só desenho: nada que rode código, busque coisas fora ou embuta imagens.

export const SVG_MAX = 512 * 1024;

export function validarSvg(texto) {
  let s = String(texto ?? '');
  if (!s.trim()) throw new Error('arquivo vazio');
  if (s.length > SVG_MAX) throw new Error('arquivo grande demais (máximo 512 KB)');
  if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw new Error('o SVG tem declarações (DOCTYPE/ENTITY); exporte de novo sem elas');
  s = s.replace(/^﻿/, '').replace(/<\?xml[^>]*\?>/gi, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  if (!/^<svg[\s>]/i.test(s) || !/<\/svg>\s*$/i.test(s)) throw new Error('não parece um SVG');
  const proibidos = [
    [/<script/i, 'scripts'],
    [/<foreignObject/i, 'foreignObject'],
    [/<(image|iframe|object|embed|audio|video)[\s>/]/i, 'imagens ou mídias embutidas'],
    [/\son[a-z]+\s*=/i, 'eventos (onclick etc.)'],
    [/javascript:/i, 'links javascript:'],
    [/(xlink:)?href\s*=\s*["']\s*(?!#)/i, 'links para fora do arquivo'],
    [/@import/i, '@import'],
    [/url\(\s*["']?\s*(?!#)/i, 'url() para fora do arquivo'],
  ];
  for (const [re, nome] of proibidos) if (re.test(s)) throw new Error(`o SVG tem ${nome}; só desenho é aceito`);
  if (!/viewBox\s*=/i.test(s) && !(/\swidth\s*=/i.test(s) && /\sheight\s*=/i.test(s))) throw new Error('o SVG precisa de viewBox');
  return s + '\n';
}

// SVG de uma cor: desenha em currentColor (ou não define cor nenhuma).
export function ehMono(svg) {
  const cores = coresDoSvg(svg);
  return /currentColor/i.test(svg) && cores.length === 0;
}

export function coresDoSvg(svg) {
  const achadas = new Set();
  for (const m of String(svg).matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b(?![\w-])/gi)) {
    let h = m[1].toUpperCase();
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    achadas.add('#' + h);
  }
  return [...achadas];
}

// O favicon acompanha o selo do Estúdio e a paleta: 55 de 64 no lado maior do desenho, centrado.
export const FAVICON = 'favicon/favicon.svg';
export const seloMae = (dados) => dados.nucleos.find((n) => n.marca_mae)?.selo?.arquivo;
export function gerarFavicon(selo, dados) {
  const abre = selo.match(/<svg\b[^>]*>/i)[0];
  const num = (k) => +((abre.match(new RegExp(`\\s${k}\\s*=\\s*"([\\d.]+)`)) || [])[1] || 0);
  const vb = (abre.match(/viewBox\s*=\s*"([^"]+)"/i) || [])[1];
  const [x, y, w, h] = vb ? vb.trim().split(/[\s,]+/).map(Number) : [0, 0, num('width'), num('height')];
  if (!(w > 0 && h > 0)) throw new Error('o SVG do selo precisa de viewBox');
  const dentro = selo.slice(selo.indexOf(abre) + abre.length, selo.lastIndexOf('</svg>')).trim();
  const fundo = dados.paleta.find((p) => p.principal).valor;
  const tinta = dados.paleta.find((p) => p.id === 'branco').valor;
  const n = (v) => +v.toFixed(5);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="${fundo}"/>
  <g fill="${tinta}" color="${tinta}" transform="translate(32 32) scale(${n(55 / Math.max(w, h))}) translate(${n(-(x + w / 2))} ${n(-(y + h / 2))})">${dentro}</g>
</svg>
`;
}

// pedido: { nucleo, modo: 'novo'|'substituir', alvo?, nome? }
export function incluirLogo(atual, pedido, svg, hoje = hojeBrasilia()) {
  const d = structuredClone(atual);
  const n = d.nucleos.find((x) => x.id === pedido.nucleo);
  if (!n) throw new Error('núcleo desconhecido');
  n.logos = n.logos || [];
  const mono = ehMono(svg);

  if (pedido.modo === 'substituir') {
    const alvo = String(pedido.alvo || '');
    const peca = n.logos.find((l) => l.arquivo === alvo);
    const ehSelo = n.selo?.arquivo === alvo;
    if (!peca && !ehSelo) throw new Error('escolha uma peça deste núcleo para substituir');
    if (ehSelo && !mono) throw new Error('o selo precisa ser de uma cor só (currentColor)');
    if (peca) {
      if (mono) peca.mono = true; else delete peca.mono;
      if (pedido.nome) peca.nome = txt(pedido.nome, 60, true, 'Nome da peça');
    }
    d.atualizado = hoje;
    return { dados: d, caminho: alvo, nome: peca ? peca.nome : `Selo ${n.selo.nome}` };
  }

  if (pedido.modo !== 'novo') throw new Error('modo desconhecido');
  // slot novo: o número seguinte ao maior já usado no núcleo (um slot nunca é reaproveitado)
  const nums = n.logos.map((l) => +((String(l.id || '').match(/-(\d+)$/) || [])[1] || 0));
  const prox = String(Math.max(0, ...nums) + 1).padStart(2, '0');
  const id = `${n.id}-${prox}`;
  const caminho = `logos/odisse-${id}.svg`;
  // nome de exibição, se vier em branco: o núcleo e o número do slot (Estúdio 06, Elaia 03…)
  const prefixo = n.marca_mae ? 'Estúdio' : n.nome.replace(/^Odisse /, '');
  const nome = txt(pedido.nome || `${prefixo} ${prox}`, 60, true, 'Nome da peça');
  n.logos.push(mono ? { id, nome, arquivo: caminho, mono: true } : { id, nome, arquivo: caminho });
  d.atualizado = hoje;
  return { dados: d, caminho, nome };
}
