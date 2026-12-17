// PDF da resposta, do cliente (0038) e do estúdio (0045): o Formulário padrão, montado no navegador com jsPDF (a mesma biblioteca das
// propostas). Parte da folha padrão da Marca (fundo, logo, mão, endereço e estilos de texto, todos lidos do marca.odisse), mas sem a
// coluna lateral: o conteúdo vai de margem a margem. Carrega só quando um PDF vai ser feito.
//
// Como as perguntas se distribuem: as curtas vão de duas em duas, na ordem do formulário; texto longo, tabela, arquivos e assinatura
// ocupam a largura toda, e também a curta cuja resposta passa de 2 linhas na coluna (ou a pergunta, de 3). Numa linha com perguntas de alturas
// diferentes, cada pergunta encosta na sua resposta e as respostas começam na mesma altura. Seção começa linha nova.
// Fotos aparecem inteiras, sem corte, de duas em duas, com o nome embaixo; os outros arquivos saem pelo nome.
// Devolve { blob, sha256 }: sha256 = assinatura do conteúdo da resposta (formulário, publicação e dados), impressa no fim, para conferência.
import { exibir, secaoTemResposta } from '../worker/dados/formatos.js';

const LIB = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
let preparando = null;
const preparar = () => (preparando ||= (window.jspdf ? Promise.resolve() : new Promise((ok, erro) => {
  document.head.append(Object.assign(document.createElement('script'), { src: LIB, onload: ok, onerror: () => erro(new Error('não foi possível carregar ' + LIB)) }));
})).catch((e) => { preparando = null; throw e; }));

// medidas em px de tela (folha de 794 × 1123), como em marca/v1/documentos; K leva para pt
const K = 0.75, L = 794, A = 1123, M = 40, TOPO = 150, FIM = 960, UTIL = L - 2 * M, ENTRE = 24, COL = (UTIL - ENTRE) / 2, X2 = M + COL + ENTRE;
const FOTO = { alt: 230, escala: 2.5 };
const LARGOS = ['texto_longo', 'tabela', 'pessoas', 'arquivo', 'assinatura'];

// ---- marca: fontes, cores, estilos, desenhos e endereço, lidos uma vez
const MARCA = 'https://marca.odisse.com.br/';
const pegar = async (caminho) => { const r = await fetch(MARCA + caminho); if (!r.ok) throw new Error(`não foi possível ler a marca (${caminho})`); return r; };
const base64 = async (caminho) => {
  const b = new Uint8Array(await (await pegar(caminho)).arrayBuffer());
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
};
// um desenho da marca, só o desenho (data-caixa, anotada no envio), na cor do texto, em PNG
async function desenho(arquivo, cor, { larg, alt }) {
  const svg = new DOMParser().parseFromString(await (await pegar(arquivo)).text(), 'image/svg+xml').documentElement;
  const caixa = (svg.getAttribute('data-caixa') || svg.getAttribute('viewBox')).trim().split(/[\s,]+/).map(Number);
  const l = larg || alt * caixa[2] / caixa[3], a = alt || larg * caixa[3] / caixa[2], z = 4;
  svg.setAttribute('viewBox', caixa.join(' ')); svg.setAttribute('width', l * z); svg.setAttribute('height', a * z);
  svg.setAttribute('fill', 'currentColor'); svg.setAttribute('color', `rgb(${cor})`);
  const img = new Image();
  await new Promise((ok, erro) => { img.onload = ok; img.onerror = erro; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)); });
  const tela = Object.assign(document.createElement('canvas'), { width: Math.round(l * z), height: Math.round(a * z) });
  tela.getContext('2d').drawImage(img, 0, 0, tela.width, tela.height);
  return { png: tela.toDataURL('image/png'), l, a };
}
let daMarca = null;
const lerMarca = () => (daMarca ||= (async () => {
  const [d, normal, negrito, coda] = await Promise.all([pegar('odisse.json').then((r) => r.json()), base64('v1/fontes/public-sans-400.ttf'), base64('v1/fontes/public-sans-700.ttf'), base64('v1/fontes/coda-800.ttf')]);
  const mae = d.nucleos.find((n) => n.marca_mae), e = d.esquemas.find((x) => x.id === mae.esquemas.principal);
  const rgb = (papel) => { const v = e[papel], h = parseInt(d.paleta.find((p) => p.id === (v.cor || v)).valor.slice(1), 16); return [h >> 16, (h >> 8) & 255, h & 255]; };
  const fundo = rgb('fundo');
  // a opacidade do papel, já misturada com o fundo da folha
  const cor = (papel) => { const o = (e[papel].opacidade ?? 100) / 100; return rgb(papel).map((c, i) => Math.round(c * o + fundo[i] * (1 - o))); };
  const cores = { fundo, texto: cor('texto'), secundario: cor('texto_secundario'), contorno: cor('contorno'), superficie: cor('superficie') };
  // os estilos da marca na menor medida, como na folha padrão: a folha não muda com a tela
  const tipos = d.tipografia.find((x) => x.id === 'odisse').estilos, estilos = {};
  for (const [nome, id] of [['titulo', 'titulo-secao'], ['subtitulo', 'subtitulo'], ['corpo', 'corpo'], ['apoio', 'apoio'], ['rotulo', 'rotulo']]) {
    const t = tipos.find((x) => x.id === id);
    const fam = t.fonte === 'Coda' ? ['Coda', 'normal', 1.037, 0.383] : ['PublicSans', t.peso >= 600 ? 'bold' : 'normal', 0.95, 0.225];
    estilos[nome] = { fam, tam: t.corpo[0], linha: t.corpo[0] * t.entrelinha / 100, espaco: t.corpo[0] * (t.espacamento || 0) / 100, alta: !!t.caixa_alta };
  }
  const logo = (atr) => mae.logos.find((l) => l.atribuicao === atr).arquivo;
  const [vertical, mao] = await Promise.all([desenho(logo('assinatura_vertical'), cores.texto, { larg: 180 }), desenho(logo('avatar'), cores.texto, { alt: 73 })]);
  const o = d.endereco || {}, c = d.contato || {};
  const cidade = [o.bairro, [o.cidade, o.uf].filter(Boolean).join(' – ')].filter(Boolean).join(', ');
  return { normal, negrito, coda, cores, estilos, vertical, mao, endereco: [o.logradouro, [cidade, o.cep && `CEP ${o.cep}`].filter(Boolean).join('. '), c.telefone, c.email].filter(Boolean) };
})().catch((e) => { daMarca = null; throw e; }));

async function sha256(texto) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const hora = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dataHora = (iso) => { const d = new Date(iso); return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}, ${hora(d)}`; };
const dataDaFolha = (iso) => { const d = new Date(iso); return `${d.getDate()}/${MESES[d.getMonth()]}/${d.getFullYear()}, ${hora(d)}`; };

const FOTOS = /\.(jpe?g|png|webp|gif|avif|heic|heif|bmp)$/i;
// a foto inteira, reduzida ao que o papel mostra; null = o navegador não abre este formato, e ela sai pelo nome
async function lerFoto(lerArquivo, id, fundo) {
  try {
    const b = await createImageBitmap(await lerArquivo(id));
    const r = Math.min(COL / b.width, FOTO.alt / b.height), l = b.width * r, a = b.height * r, z = Math.min(FOTO.escala, 1 / r);
    const tela = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(l * z)), height: Math.max(1, Math.round(a * z)) });
    const g = tela.getContext('2d'); g.fillStyle = `rgb(${fundo})`; g.fillRect(0, 0, tela.width, tela.height);
    g.drawImage(b, 0, 0, tela.width, tela.height); b.close?.();
    return { url: tela.toDataURL('image/jpeg', 0.85), l, a };
  } catch { return null; }
}

// Biblioteca › Modelos de documentos: cada campo diz o que ele é, para mostrar como cada tipo de resposta entra na folha. Sai do mesmo
// montador: mudou o desenho aqui, mudou lá.
const EXEMPLO = [
  ['texto', 'Pergunta de texto', 'Resposta em uma linha'], ['texto', 'Pergunta de data', '00/00/0000'],
  ['secao', 'Título da seção'],
  ['texto', 'Pergunta de número', '0,00 m'], ['texto', 'Pergunta de valor', 'R$ 0,00'],
  ['texto', 'Pergunta comprida, que precisa de duas linhas para caber inteira na largura da coluna', 'Opção escolhida'],
  ['texto', 'Pergunta curta ao lado de uma comprida', 'Primeira opção, segunda opção'],
  ['texto', 'Pergunta de e-mail', 'nome@exemplo.com'], ['texto', 'Pergunta de telefone', '(00) 00000-0000'],
  ['texto_longo', 'Pergunta de texto longo', 'A resposta longa ocupa a largura toda da folha e quantas linhas precisar. As respostas curtas vão de duas em duas, na ordem em que aparecem no formulário. Se uma delas passar de duas linhas, também ocupa a largura toda.'],
  ['secao', 'Título da seção seguinte'],
  ['tabela', 'Pergunta em tabela', [1, 2, 3].map((n) => ({ a: `Linha ${n}`, b: '00', c: 'Texto da célula' })), { colunas: [1, 2, 3].map((n) => ({ id: 'abc'[n - 1], rotulo: `Coluna ${n}`, tipo: 'texto' })) }],
  ['secao', 'Título da última seção'],
  ['arquivo', 'Pergunta de arquivo, com fotos', ['f1', 'f2']], ['arquivo', 'Pergunta de arquivo, sem fotos', ['d1']],
  ['assinatura', 'Pergunta de assinatura', { nome: 'Nome de quem assina', arquivo: 'assinatura' }],
].map(([tipo, rotulo, valor, mais], i) => ({ id: `c${i}`, tipo, rotulo, valor, ...mais }));
export async function montarPdfExemplo() {
  const { cores } = await lerMarca();
  const lerArquivo = async (id) => {
    const foto = id !== 'assinatura', t = Object.assign(document.createElement('canvas'), foto ? { width: COL * 2, height: FOTO.alt * 2 } : { width: 510, height: 168 });
    const g = t.getContext('2d');
    if (foto) {
      g.fillStyle = `rgb(${cores.superficie})`; g.fillRect(0, 0, t.width, t.height);
      await document.fonts.load('28px "Public Sans"').catch(() => {});
      Object.assign(g, { fillStyle: `rgb(${cores.texto})`, font: '28px "Public Sans", sans-serif', textAlign: 'center', textBaseline: 'middle' });
      g.fillText(`Foto ${id.slice(1)}`, t.width / 2, t.height / 2);
    } else {
      g.scale(3, 3); Object.assign(g, { strokeStyle: `rgb(${cores.texto})`, lineWidth: 1.8, lineCap: 'round', lineJoin: 'round' });
      g.stroke(new Path2D('M6 40C18 8 34 4 30 22S14 50 24 46 44 20 50 24 44 44 52 42 64 22 70 26 66 44 76 40 90 14 96 18 86 46 98 42 112 26 120 30 122 42 136 36 152 30 164 32'));
    }
    return new Promise((ok) => t.toBlob(ok));
  };
  const arquivos = [['f1', 'nome-da-foto-1.jpg'], ['f2', 'nome-da-foto-2.jpg'], ['d1', 'nome-do-arquivo.pdf']].map(([id, nome_original]) => ({ id, nome_original }));
  return (await montarPdfResposta({ campos: EXEMPLO, versao: 1, lerArquivo, exemplo: true,
    r: { id: '000000', publicacao: 1, dados: Object.fromEntries(EXEMPLO.filter((c) => c.valor).map((c) => [c.id, c.valor])), arquivos },
    ctx: { interna: true, formulario: { id: 'exemplo', titulo: 'Título do formulário' }, nome: 'Identificação do preenchimento', responsavel: 'Nome de quem preencheu', projeto: { nome: 'Nome do projeto' } } })).blob;
}

// guarda o PDF no Universo, com a assinatura na legenda, e devolve o id do arquivo
export async function subirPdf({ api, apiBinario, blob, sha256: hash, nome, dono }) {
  const c = await api('/api/v1/arquivos', { method: 'POST', body: JSON.stringify({ nome_original: nome, tipo_mime: 'application/pdf', categoria: 'outro',
    tamanho: blob.size, legenda: `SHA-256 ${hash}`, dono_id: dono }) });
  if (c.status !== 200 && c.status !== 201) throw new Error(c.erro || c.error || `erro ${c.status}`);
  const up = await apiBinario(`/api/v1/arquivos/${c.registro.id}/conteudo?variante=g`, { method: 'PUT', body: blob, headers: { 'Content-Type': 'application/pdf' } });
  if (!up.ok) throw new Error('não foi possível guardar o PDF');
  return c.registro.id;
}

// r: a resposta (com dados e arquivos); campos: do retrato que ela respondeu; ctx: GET respostas/:id/pdf;
// lerArquivo(id) → Blob (fotos e assinatura); versao: o número deste PDF; exemplo: datas e conferência em zeros (Biblioteca)
export async function montarPdfResposta({ r, campos, ctx, lerArquivo, versao, exemplo }) {
  const [marca] = await Promise.all([lerMarca(), preparar()]);
  const { cores: C, estilos: E } = marca;
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true });
  for (const [arq, dados, fam, peso] of [['PublicSans-400.ttf', marca.normal, 'PublicSans', 'normal'], ['PublicSans-700.ttf', marca.negrito, 'PublicSans', 'bold'], ['Coda-800.ttf', marca.coda, 'Coda', 'normal']]) {
    doc.addFileToVFS(arq, dados); doc.addFont(arq, fam, peso);
  }
  const hash = await sha256(JSON.stringify({ resposta: r.id, formulario: ctx.formulario.id, publicacao: r.publicacao, dados: r.dados }));

  // ---- peças, em px
  const usar = (e) => { doc.setFont(e.fam[0], e.fam[1]); doc.setFontSize(e.tam * K); };
  const linhas = (texto, e, larg) => {
    usar(e);
    const t = String(texto ?? '').trim(), alta = e.alta ? t.toUpperCase() : t;
    return doc.splitTextToSize(alta, (larg - e.espaco * Math.max(0, ...alta.split('\n').map((x) => Math.min(x.length, larg / e.tam * 2)))) * K);
  };
  const escrever = (ls, e, x, y, cor = C.texto, opcoes = {}) => {
    usar(e); doc.setTextColor(...cor);
    const [, , sobe, desce] = e.fam, base = (e.linha - (sobe + desce) * e.tam) / 2 + sobe * e.tam;
    ls.forEach((l, i) => doc.text(l, x * K, (y + base + i * e.linha) * K, { charSpace: e.espaco * K, ...opcoes }));
    return y + ls.length * e.linha;
  };
  const fio = (x, y, larg, cor) => { doc.setDrawColor(...cor); doc.setLineWidth(K); doc.line(x * K, (y + 0.5) * K, (x + larg) * K, (y + 0.5) * K); };
  const imagem = (i, tipo, x, y, l, a, nome) => doc.addImage(i, tipo, x * K, y * K, l * K, a * K, nome, 'FAST');

  // ---- folha
  let y = TOPO;
  const fundo = () => {
    doc.setFillColor(...C.fundo); doc.rect(0, 0, L * K + 1, A * K + 1, 'F');
    imagem(marca.vertical.png, 'PNG', M, M, marca.vertical.l, marca.vertical.a, 'logo');
    imagem(marca.mao.png, 'PNG', M, A - M - marca.mao.a, marca.mao.l, marca.mao.a, 'mao');
    escrever(marca.endereco, E.apoio, X2, A - 37 - marca.endereco.length * E.apoio.linha, C.secundario);
  };
  const titulo = ctx.formulario.titulo, identificacao = ctx.interna ? ctx.nome : ctx.projeto?.nome || ctx.cliente;
  let inicio = TOPO; // onde o conteúdo começa nesta folha: no começo dela, some o espaço antes do bloco
  const novaFolha = () => {
    doc.addPage(); fundo();
    y = inicio = escrever([titulo, identificacao].filter(Boolean).map((t) => linhas(t, E.apoio, UTIL)[0]), E.apoio, M, TOPO, C.secundario) + 36;
  };
  // abre o espaço `antes` e garante `alt` px na folha; sem lugar, vai para a próxima
  const abrir = (antes, alt) => { if (y + antes + alt > FIM && y > inicio) novaFolha(); else y += y > inicio ? antes : 0; };

  fundo();
  y = escrever(linhas(titulo, E.titulo, UTIL), E.titulo, M, TOPO) + 12;
  const quando = (rotulo, iso) => (exemplo ? '00/Mês/0000, 00:00' : iso ? `${rotulo}${dataDaFolha(iso)}` : null);
  const projeto = [ctx.projeto?.codigo, ctx.projeto?.nome].filter(Boolean).join(' '), cartao = ctx.cartao;
  const lados = (ctx.interna
    ? [[ctx.nome, projeto], [ctx.responsavel, quando('', r.enviada_em)]]
    : [[projeto, cartao && [cartao.codigo, cartao.texto].filter(Boolean).join(' '), cartao?.fase_nome],
      [ctx.cliente, quando('Enviada em ', r.enviada_em), r.estado === 'concluida' && quando('Concluída em ', r.atualizado_em)]])
    .map((l) => l.filter(Boolean).flatMap((t) => linhas(t, E.apoio, COL)));
  y = Math.max(...lados.map((l, i) => escrever(l, E.apoio, i ? X2 : M, y, C.secundario)));
  inicio = 0;

  // ---- perguntas e respostas
  const vazio = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
  const nomeDe = (id) => r.arquivos?.find((a) => a.id === id)?.nome_original || 'arquivo';
  let espaco = 36; // antes do próximo bloco: 36 depois do cabeçalho, 12 depois do título de seção, 20 entre perguntas
  let par = [];
  const pergunta = (c, larg) => linhas(c.rotulo || c.id, E.apoio, larg);
  const fecharPar = () => {
    if (!par.length) return;
    const p = Math.max(...par.map((q) => q.p.length)) * E.apoio.linha, a = Math.max(...par.map((q) => q.a.length)) * E.corpo.linha;
    abrir(espaco, p + 2 + a);
    par.forEach((q, i) => {
      escrever(q.p, E.apoio, i ? X2 : M, y + p - q.p.length * E.apoio.linha, C.secundario);
      escrever(q.a, E.corpo, i ? X2 : M, y + p + 2);
    });
    y += p + 2 + a; espaco = 20; par = [];
  };
  // a pergunta de um bloco largo, com lugar para pelo menos `junto` px do que vem embaixo dela
  const abrirLargo = (c, junto) => {
    fecharPar();
    const ls = pergunta(c, UTIL);
    abrir(espaco, ls.length * E.apoio.linha + junto);
    y = escrever(ls, E.apoio, M, y, C.secundario); espaco = 20;
  };
  const textoLargo = (c, ls) => {
    abrirLargo(c, 2 + Math.min(ls.length, 2) * E.corpo.linha);
    y += 2;
    for (const l of ls) { if (y + E.corpo.linha > FIM) novaFolha(); y = escrever([l], E.corpo, M, y); }
  };

  function tabela(c, valores) {
    const n = c.colunas.length, lc = UTIL / n, util = (i) => lc - (i < n - 1 ? (n > 4 ? 12 : 24) : 0);
    const cab = c.colunas.map((k, i) => linhas(k.rotulo, E.rotulo, util(i))), altCab = Math.max(...cab.map((x) => x.length)) * E.rotulo.linha + 14;
    const corpo = valores.map((v) => c.colunas.map((k, i) => linhas(exibir(k, v[k.id]) || '—', E.apoio, util(i))));
    const alt = (l) => Math.max(...l.map((x) => x.length)) * E.apoio.linha + 14;
    const cabecalho = () => { cab.forEach((x, i) => escrever(x, E.rotulo, M + i * lc, y + altCab - 7 - x.length * E.rotulo.linha, C.secundario)); y += altCab; fio(M, y, UTIL, C.texto); y += 1; };
    abrirLargo(c, 4 + altCab + corpo.slice(0, 2).reduce((s, l) => s + alt(l) + 1, 0));
    y += 4; cabecalho();
    for (const l of corpo) {
      if (y + alt(l) > FIM) { novaFolha(); cabecalho(); }
      l.forEach((x, i) => escrever(x, E.apoio, M + i * lc, y + 7));
      y += alt(l); fio(M, y, UTIL, C.contorno); y += 1;
    }
  }

  async function arquivos(c, ids) {
    const todos = ids.map((id) => ({ id, nome: nomeDe(id) }));
    const fotos = [], outros = [];
    for (const a of todos) {
      const f = lerArquivo && FOTOS.test(a.nome) ? await lerFoto(lerArquivo, a.id, C.fundo) : null;
      if (f) fotos.push({ ...a, ...f }); else outros.push(a);
    }
    if (!fotos.length) return textoLargo(c, outros.flatMap((a) => linhas(a.nome, E.corpo, UTIL)));
    const legenda = (f) => linhas(f.nome, E.apoio, COL).slice(0, 2);
    const altDe = (p) => Math.max(...p.map((f) => f.a)) + 6 + Math.max(...p.map((f) => legenda(f).length)) * E.apoio.linha;
    const pares = []; for (let i = 0; i < fotos.length; i += 2) pares.push(fotos.slice(i, i + 2));
    abrirLargo(c, 8 + altDe(pares[0]));
    y += 8;
    pares.forEach((p, n) => {
      if (n) abrir(16, altDe(p));
      p.forEach((f, i) => { imagem(f.url, 'JPEG', i ? X2 : M, y, f.l, f.a, f.id); escrever(legenda(f), E.apoio, i ? X2 : M, y + f.a + 6, C.secundario); });
      y += altDe(p);
    });
    outros.flatMap((a) => linhas(a.nome, E.corpo, UTIL)).forEach((l, i) => { abrir(i ? 0 : 12, E.corpo.linha); y = escrever([l], E.corpo, M, y); });
  }

  async function assinatura(c, v) {
    abrirLargo(c, 12 + 56 + 4 + 9 + E.corpo.linha + E.apoio.linha);
    y += 12;
    if (v.arquivo && lerArquivo) {
      try {
        const b = await createImageBitmap(await lerArquivo(v.arquivo)), k = Math.min(COL / b.width, 56 / b.height);
        const t = Object.assign(document.createElement('canvas'), { width: b.width, height: b.height }); t.getContext('2d').drawImage(b, 0, 0);
        imagem(t.toDataURL('image/png'), 'PNG', M, y + 56 - b.height * k, b.width * k, b.height * k, v.arquivo);
      } catch { /* sem o desenho, fica o nome */ }
    }
    y += 60; fio(M, y, COL, C.texto); y += 9;
    if (v.nome) y = escrever(linhas(v.nome, E.corpo, UTIL), E.corpo, M, y);
    const em = exemplo ? '00/00/0000, 00:00' : r.enviada_em && dataHora(r.enviada_em);
    if (em) y = escrever([`Assinado na página em ${em}`], E.apoio, M, y, C.secundario);
  }

  for (const c of campos) {
    if (c.tipo === 'secao') {
      if (!secaoTemResposta(campos, c, r.dados)) continue;
      fecharPar();
      const ls = linhas(c.rotulo, E.subtitulo, UTIL);
      // o título nunca fica sozinho na base da folha: só entra se couber também o começo da primeira pergunta respondida
      const prox = campos.slice(campos.indexOf(c) + 1).find((x) => x.tipo !== 'paragrafo' && !vazio(r.dados[x.id]));
      const comFoto = prox?.tipo === 'arquivo' && [].concat(r.dados[prox.id]).some((id) => FOTOS.test(nomeDe(id)));
      abrir(36, ls.length * E.subtitulo.linha + 12 + (comFoto ? 320 : { tabela: 160, pessoas: 160, assinatura: 170 }[prox?.tipo] || 110));
      y = escrever(ls, E.subtitulo, M, y); espaco = 12; continue;
    }
    if (c.tipo === 'paragrafo') continue;
    const v = r.dados[c.id];
    if (vazio(v)) continue;
    if (c.tipo === 'tabela' || c.tipo === 'pessoas') { tabela(c, v); continue; }
    if (c.tipo === 'arquivo') { await arquivos(c, Array.isArray(v) ? v : [v]); continue; }
    if (c.tipo === 'assinatura') { await assinatura(c, v); continue; }
    const texto = exibir(c, v, { arquivos: r.arquivos || [] }), q = { p: pergunta(c, COL), a: linhas(texto, E.corpo, COL) };
    if (LARGOS.includes(c.tipo) || q.a.length > 2 || q.p.length > 3) { textoLargo(c, linhas(texto, E.corpo, UTIL)); continue; }
    par.push(q);
    if (par.length === 2) fecharPar();
  }
  fecharPar();

  // ---- conferência, no fim, e o número das páginas
  const conf = [`Publicação ${r.publicacao} do formulário, resposta ${r.id}, versão ${versao} do PDF.`,
    `Conferência: SHA-256 ${exemplo ? '00000000…00000000' : `${hash.slice(0, 8)}…${hash.slice(-8)}`}`].flatMap((t) => linhas(t, E.apoio, UTIL));
  abrir(36, conf.length * E.apoio.linha);
  escrever(conf, E.apoio, M, y, C.secundario);
  const n = doc.getNumberOfPages();
  for (let p = 1; n > 1 && p <= n; p++) { doc.setPage(p); escrever([`Página ${p} de ${n}`], E.apoio, L - M, A - 37 - E.apoio.linha, C.secundario, { align: 'right' }); }
  return { blob: doc.output('blob'), sha256: hash };
}
