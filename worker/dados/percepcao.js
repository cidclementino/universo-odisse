// Perguntas de percepção (0046): as que pedem um gesto em vez de um texto. Um código só para o servidor (dados/formularios.js), a
// página pública (f.odisse.com.br/assets/percepcao.js), o editor, a ficha da resposta e o PDF. Sem importações, como formatos.js.
//
// tipo             na pergunta                                                     na resposta
// nuvem_imagens    imagens [{ arquivo, nome, etiquetas? }], max, recusas, comentar  { sim: [arq], nao: [arq], comentarios: { arq: texto } }
// nuvem_palavras   opcoes, max, recusas, outra, embaralhar                          { sim: [palavra], nao: [palavra] }
// regua            pares [{ id, a, b }]                                             { idDoPar: 0 a 10 } (0 = a, 10 = b; par sem toque fica de fora)
// fichas           opcoes, total, todas                                             { item: fichas }
// dia              opcoes (lugares), de, ate, passo, pessoas, fds                   [{ nome, util: { lugar: [horas] }, fds: { … } }]
// proximidade      opcoes (ambientes), graus [junto, perto, separado]               [{ a, b, grau: 0 a 2 }]
// isto_aquilo      duplas [{ id, a: { arquivo, nome }, b }], legenda, tanto_faz     { idDaDupla: 'a' | 'b' | 'x' } (x = tanto faz)
// marcar_imagem    imagem { arquivo, nome }, marcas [gosto, incomoda], max, comentar [{ x, y, marca: 0 | 1, texto }] (x e y em % da imagem)

export const TIPOS_PERCEPCAO = ['nuvem_imagens', 'nuvem_palavras', 'regua', 'fichas', 'dia', 'proximidade', 'isto_aquilo', 'marcar_imagem'];
export const ePercepcao = (t) => TIPOS_PERCEPCAO.includes(t);
export const LIMITES = { imagens: 40, palavras: 80, regua: 12, fichas: 12, lugares: 12, ambientes: 8, duplas: 20, pontos: 20 };

const ARQ = /^arq_[0-9A-Z]{26}$/;
const ID = /^[a-z][a-z0-9_]{0,29}$/;
const limpo = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const inteiro = (v, min, max, padrao) => { const n = Math.round(Number(v)); return v === undefined || v === null || v === '' || !Number.isFinite(n) ? padrao : Math.min(Math.max(n, min), max); };
const objeto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const lista = (v) => (Array.isArray(v) ? v : []);
const imagem = (x) => (ARQ.test(x?.arquivo || '') ? { arquivo: x.arquivo, nome: limpo(x.nome, 160) } : null);

// ---------------------------------------------------------------- a pergunta
// Como nasce no editor
export const PADRAO = {
  nuvem_imagens: () => ({ imagens: [], max: 5, recusas: 3, comentar: true }),
  nuvem_palavras: () => ({ opcoes: [''], max: 5, recusas: 3, outra: true }),
  regua: () => ({ pares: [{ id: 'p1', a: '', b: '' }] }),
  fichas: () => ({ opcoes: [''], total: 10 }),
  dia: () => ({ opcoes: ['Quarto', 'Banho', 'Cozinha', 'Sala', 'Escritório', 'Fora de casa'], de: 5, ate: 23, passo: 2, pessoas: true }),
  proximidade: () => ({ opcoes: ['Cozinha', 'Sala', 'Quartos'], graus: ['Junto', 'Perto', 'Separado'] }),
  isto_aquilo: () => ({ duplas: [{ id: 'd1' }], legenda: true, tanto_faz: true }),
  marcar_imagem: () => ({ marcas: ['Gosto', 'Incomoda'], max: 8 }),
};

// Confere e normaliza. O rascunho pode estar incompleto (falta imagem, falta par): isso só impede de publicar (faltaParaPublicar).
export function normalizarPercepcao(c, erro = () => {}) {
  const n = {};
  const opcoes = (max, nome) => {
    const ops = lista(c.opcoes).map((o) => limpo(o, 60)).filter(Boolean);
    if (new Set(ops.map((o) => o.toLowerCase())).size !== ops.length) erro(`${nome} em dobro`);
    if (ops.length > max) erro(`no máximo ${max} ${nome}`);
    return ops.slice(0, max);
  };
  const comId = (xs, max, nome, ler) => {
    const vistos = new Set();
    if (lista(xs).length > max) erro(`no máximo ${max} ${nome}`);
    return lista(xs).slice(0, max).map((x) => {
      const id = String(x?.id || '');
      if (!ID.test(id) || vistos.has(id)) erro(`${nome}: id inválido ou repetido`);
      vistos.add(id);
      return { id, ...ler(x) };
    });
  };
  switch (c.tipo) {
    case 'nuvem_imagens': {
      const vistos = new Set();
      n.imagens = lista(c.imagens).map((x) => {
        const im = imagem(x);
        if (!im || vistos.has(im.arquivo)) return null;
        vistos.add(im.arquivo);
        const et = [...new Set(lista(x.etiquetas).map((e) => limpo(e, 40).toLowerCase()).filter(Boolean))].slice(0, 12);
        return et.length ? { ...im, etiquetas: et } : im;
      }).filter(Boolean);
      if (n.imagens.length > LIMITES.imagens) erro(`no máximo ${LIMITES.imagens} imagens`);
      n.max = inteiro(c.max, 1, LIMITES.imagens, 5);
      n.recusas = inteiro(c.recusas, 0, LIMITES.imagens, 0);
      if (c.comentar) n.comentar = true;
      break;
    }
    case 'nuvem_palavras':
      n.opcoes = opcoes(LIMITES.palavras, 'palavras');
      n.max = inteiro(c.max, 1, LIMITES.palavras, 5);
      n.recusas = inteiro(c.recusas, 0, LIMITES.palavras, 0);
      if (c.outra) n.outra = true;
      if (c.embaralhar) n.embaralhar = true;
      break;
    case 'regua':
      n.pares = comId(c.pares, LIMITES.regua, 'pares', (x) => ({ a: limpo(x.a, 80), b: limpo(x.b, 80) }));
      break;
    case 'fichas':
      n.opcoes = opcoes(LIMITES.fichas, 'itens');
      n.total = inteiro(c.total, 2, 30, 10);
      if (c.todas) n.todas = true;
      break;
    case 'dia':
      n.opcoes = opcoes(LIMITES.lugares, 'lugares');
      n.passo = Number(c.passo) === 1 ? 1 : 2;
      n.de = inteiro(c.de, 0, 22, 5);
      n.ate = inteiro(c.ate, 1, 24, 23);
      if (n.ate <= n.de) erro('o dia precisa terminar depois de começar');
      if (c.pessoas) n.pessoas = true;
      if (c.fds) n.fds = true;
      break;
    case 'proximidade':
      n.opcoes = opcoes(LIMITES.ambientes, 'ambientes');
      n.graus = ['Junto', 'Perto', 'Separado'].map((g, i) => limpo(c.graus?.[i], 24) || g);
      break;
    case 'isto_aquilo':
      n.duplas = comId(c.duplas, LIMITES.duplas, 'duplas', (x) => Object.fromEntries(['a', 'b'].map((k) => [k, imagem(x[k])]).filter(([, v]) => v)));
      if (c.legenda) n.legenda = true;
      if (c.tanto_faz) n.tanto_faz = true;
      break;
    case 'marcar_imagem': {
      const im = imagem(c.imagem);
      if (im) n.imagem = im;
      n.marcas = ['Gosto', 'Incomoda'].map((g, i) => limpo(c.marcas?.[i], 24) || g);
      n.max = inteiro(c.max, 1, LIMITES.pontos, 8);
      if (c.comentar) n.comentar = true;
      break;
    }
    default:
  }
  return n;
}

// O que falta para a pergunta funcionar na página ('' = nada)
export function faltaParaPublicar(c) {
  if (c.tipo === 'nuvem_imagens' && (c.imagens || []).length < 2) return 'precisa de ao menos duas imagens';
  if (['nuvem_palavras', 'fichas', 'proximidade'].includes(c.tipo) && (c.opcoes || []).length < 2) return `precisa de ao menos ${{ nuvem_palavras: 'duas palavras', fichas: 'dois itens', proximidade: 'dois ambientes' }[c.tipo]}`;
  if (c.tipo === 'dia' && !(c.opcoes || []).length) return 'precisa de ao menos um lugar';
  if (c.tipo === 'regua') return !(c.pares || []).length ? 'precisa de ao menos um par' : c.pares.some((p) => !p.a || !p.b) ? 'tem um par sem os dois lados escritos' : '';
  if (c.tipo === 'isto_aquilo') return !(c.duplas || []).length ? 'precisa de ao menos uma dupla' : c.duplas.some((d) => !d.a || !d.b) ? 'tem uma dupla sem as duas imagens' : '';
  if (c.tipo === 'marcar_imagem' && !c.imagem) return 'precisa da imagem';
  return '';
}

// as imagens que a pergunta mostra (a página pública só recebe estas)
export function imagensDe(c) {
  if (c.tipo === 'nuvem_imagens') return (c.imagens || []).map((x) => x.arquivo);
  if (c.tipo === 'isto_aquilo') return (c.duplas || []).flatMap((d) => [d.a?.arquivo, d.b?.arquivo]).filter(Boolean);
  if (c.tipo === 'marcar_imagem') return c.imagem ? [c.imagem.arquivo] : [];
  return [];
}
// para quem responde: sem as etiquetas, que são só do estúdio
export const semEtiquetas = (c) => (c.tipo === 'nuvem_imagens' ? { ...c, imagens: (c.imagens || []).map(({ etiquetas, ...x }) => x) } : c);

// ---------------------------------------------------------------- a resposta
export const horasDe = (c) => { const h = []; for (let x = c.de; x < c.ate; x += c.passo || 2) h.push(x); return h; };
export function combinacoes(ambientes) { const p = []; ambientes.forEach((a, i) => ambientes.slice(i + 1).forEach((b) => p.push([a, b]))); return p; }
export const soma = (o) => Object.values(objeto(o)).reduce((s, x) => s + x, 0);
const vazioObj = (o) => !Object.keys(o).length;

// Limpa a resposta contra a pergunta. Devolve null quando não há nada respondido; lança Error com a mensagem para a pessoa.
// O que não é da pergunta é ignorado; o que passa do limite é erro (a página não deixa chegar aí).
export function lerPercepcao(c, v) {
  if (v === undefined || v === null || v === '') return null;
  const escolhas = (validas, livre = null) => {
    const o = objeto(v);
    const pegar = (k) => [...new Set(lista(o[k]).map(String))].map((x) => (validas.includes(x) ? x : livre?.(x))).filter(Boolean);
    const sim = pegar('sim'), nao = c.recusas ? pegar('nao').filter((x) => !sim.includes(x)) : [];
    if (sim.length > c.max) throw new Error(`escolha no máximo ${c.max}`);
    if (nao.length > (c.recusas || 0)) throw new Error(`recuse no máximo ${c.recusas}`);
    return { sim, nao };
  };
  switch (c.tipo) {
    case 'nuvem_imagens': {
      const { sim, nao } = escolhas(imagensDe(c));
      if (!sim.length && !nao.length) return null;
      const comentarios = {};
      if (c.comentar) for (const id of sim) { const t = limpo(objeto(v.comentarios)[id], 300); if (t) comentarios[id] = t; }
      return { sim, nao, ...(vazioObj(comentarios) ? {} : { comentarios }) };
    }
    case 'nuvem_palavras': {
      const r = escolhas(c.opcoes, c.outra ? (x) => limpo(x, 30) : null);
      return r.sim.length || r.nao.length ? r : null;
    }
    case 'regua': {
      const o = objeto(v), r = {};
      for (const p of c.pares) if (o[p.id] !== undefined && o[p.id] !== null && o[p.id] !== '') {
        const n = Number(o[p.id]);
        if (!Number.isInteger(n) || n < 0 || n > 10) throw new Error('posição inválida');
        r[p.id] = n;
      }
      return vazioObj(r) ? null : r;
    }
    case 'fichas': {
      const o = objeto(v), r = {};
      for (const i of c.opcoes) { const n = Number(o[i] || 0); if (!Number.isInteger(n) || n < 0) throw new Error('fichas inválidas'); if (n) r[i] = n; }
      if (soma(r) > c.total) throw new Error(`são só ${c.total} fichas`);
      return vazioObj(r) ? null : r;
    }
    case 'dia': {
      const horas = horasDe(c);
      const marcas = (o) => Object.fromEntries(c.opcoes.map((l) => [l, horas.filter((h) => lista(objeto(o)[l]).map(Number).includes(h))]).filter(([, h]) => h.length));
      const r = lista(v).slice(0, c.pessoas ? 10 : 1).map((p, i) => {
        const x = { nome: limpo(p?.nome, 40) || (i ? `Pessoa ${i + 1}` : 'Eu'), util: marcas(p?.util) };
        if (c.fds) { const f = marcas(p?.fds); if (!vazioObj(f)) x.fds = f; }
        return x;
      }).filter((p) => !vazioObj(p.util) || p.fds);
      return r.length ? r : null;
    }
    case 'proximidade': {
      const r = combinacoes(c.opcoes).map(([a, b]) => {
        const x = lista(v).find((y) => (y?.a === a && y?.b === b) || (y?.a === b && y?.b === a));
        return x && [0, 1, 2].includes(x.grau) ? { a, b, grau: x.grau } : null;
      }).filter(Boolean);
      return r.length ? r : null;
    }
    case 'isto_aquilo': {
      const o = objeto(v), r = {};
      for (const d of c.duplas) if (['a', 'b'].includes(o[d.id]) || (o[d.id] === 'x' && c.tanto_faz)) r[d.id] = o[d.id];
      return vazioObj(r) ? null : r;
    }
    case 'marcar_imagem': {
      const r = lista(v).map((p) => {
        const x = Number(p?.x), y = Number(p?.y);
        if (!(x >= 0 && x <= 100 && y >= 0 && y <= 100)) throw new Error('ponto fora da imagem');
        return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, marca: p.marca === 1 ? 1 : 0, texto: limpo(p.texto, 300) };
      });
      if (r.length > c.max) throw new Error(`no máximo ${c.max} pontos`);
      return r.length ? r : null;
    }
    default: return null;
  }
}

// No envio: o que ainda falta numa resposta já limpa ('' = nada)
export function faltaNaResposta(c, x) {
  if (!x) return c.obrig ? 'obrigatório' : '';
  if (c.tipo === 'fichas' && c.todas && soma(x) < c.total) return c.total - soma(x) === 1 ? 'falta usar 1 ficha' : `falta usar ${c.total - soma(x)} fichas`;
  if (c.tipo === 'marcar_imagem' && c.comentar) { const i = x.findIndex((p) => !p.texto); if (i >= 0) return `escreva o porquê do ponto ${i + 1}`; }
  if (!c.obrig) return '';
  if (['nuvem_imagens', 'nuvem_palavras'].includes(c.tipo) && !x.sim.length) return 'escolha ao menos uma';
  if (c.tipo === 'regua') { const p = c.pares.find((q) => x[q.id] === undefined); if (p) return `falta marcar entre “${p.a}” e “${p.b}”`; }
  if (c.tipo === 'isto_aquilo') { const n = c.duplas.filter((d) => !x[d.id]).length; if (n) return n === 1 ? 'falta 1 dupla' : `faltam ${n} duplas`; }
  return '';
}

// ---------------------------------------------------------------- mostrar
export const faixa = (h, passo) => `${h}h às ${h + passo}h`;
export function nomeImagem(c, arq) {
  const i = (c.imagens || []).findIndex((x) => x.arquivo === arq);
  return i < 0 ? 'imagem' : c.imagens[i].nome || `Imagem ${i + 1}`;
}
// as etiquetas do estúdio que aparecem em mais de uma escolha, da mais repetida para a menos
export function etiquetasRepetidas(c, v) {
  const n = new Map();
  for (const id of v?.sim || []) for (const e of c.imagens?.find((x) => x.arquivo === id)?.etiquetas || []) n.set(e, (n.get(e) || 0) + 1);
  return [...n].filter(([, q]) => q > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
}
const posicao = (p, n) => (n === 5 ? `no meio, entre “${p.a}” e “${p.b}”` : `${Math.abs(n - 5) >= 4 ? 'muito ' : Math.abs(n - 5) >= 2 ? '' : 'um pouco '}mais para “${n < 5 ? p.a : p.b}” do que “${n < 5 ? p.b : p.a}”`);
const legendaDupla = (d, k, i) => d[k]?.nome || `imagem ${k === 'a' ? 1 : 2} da dupla ${i + 1}`;
export const textoDupla = (c, d, escolha) => {
  const i = c.duplas.indexOf(d);
  return escolha === 'x' ? `tanto faz entre “${legendaDupla(d, 'a', i)}” e “${legendaDupla(d, 'b', i)}”` : `“${legendaDupla(d, escolha, i)}”, e não “${legendaDupla(d, escolha === 'a' ? 'b' : 'a', i)}”`;
};
// em texto corrido, para o e-mail, a planilha e onde não há desenho
export function exibirPercepcao(c, v) {
  let x;
  try { x = lerPercepcao(c, v); } catch { return ''; }
  if (!x) return '';
  switch (c.tipo) {
    case 'nuvem_imagens': case 'nuvem_palavras': {
      const nome = (k) => (c.tipo === 'nuvem_imagens' ? nomeImagem(c, k) + (x.comentarios?.[k] ? ` (${x.comentarios[k]})` : '') : k);
      return [x.sim.map(nome).join(', '), x.nao.length ? `não quer: ${x.nao.map(nome).join(', ')}` : ''].filter(Boolean).join('; ');
    }
    case 'regua': return c.pares.filter((p) => x[p.id] !== undefined).map((p) => posicao(p, x[p.id])).join('; ');
    case 'fichas': return Object.entries(x).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n}`).join(', ');
    case 'dia': return x.map((p) => {
      const dia = (o) => Object.entries(o).map(([l, hs]) => `${l} (${hs.map((h) => faixa(h, c.passo)).join(', ')})`).join(', ');
      return `${p.nome}: ${dia(p.util)}${p.fds ? `; fim de semana: ${dia(p.fds)}` : ''}`;
    }).join('; ');
    case 'proximidade': return x.map((p) => `${p.a} e ${p.b}: ${c.graus[p.grau].toLowerCase()}`).join(', ');
    case 'isto_aquilo': return c.duplas.filter((d) => x[d.id]).map((d) => textoDupla(c, d, x[d.id])).join('; ');
    case 'marcar_imagem': return x.map((p, i) => `${i + 1}. ${c.marcas[p.marca]}${p.texto ? `: ${p.texto}` : ''}`).join('; ');
    default: return '';
  }
}

// O mosaico da nuvem de imagens: quantas das 12 colunas cada imagem ocupa, linha a linha; toda linha fecha a largura
export function mosaico(n) {
  const L = { 1: [[12]], 2: [[7, 5], [5, 7]], 3: [[5, 4, 3], [3, 5, 4]], 4: [[3, 4, 2, 3], [4, 2, 3, 3], [2, 3, 4, 3]] };
  const tam = [];
  let resta = n;
  while (resta > 0) { const q = resta === 5 ? 3 : resta === 1 ? 1 : Math.min(resta, 4); tam.push(q); resta -= q; }
  return tam.flatMap((q, i) => L[q][i % L[q].length]);
}
