// PDF da resposta, do cliente (0038) e do estúdio (0045): montado no navegador com jsPDF + autotable (as mesmas bibliotecas das propostas,
// em /vendas/pdf.js). A Public Sans, as cores (esquema principal do Estúdio) e o logo vêm da marca. Carrega só quando um PDF vai ser feito.
// Devolve { blob, sha256 }: sha256 = assinatura do conteúdo da resposta (formulário, publicação e dados), impressa no
// rodapé para conferência.
import { exibir, secaoTemResposta } from '../worker/dados/formatos.js';

const LIBS = [
  ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', () => window.jspdf],
  ['https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js', () => window.jspdf?.jsPDF?.API?.autoTable],
];
let preparando = null;
const script = (src) => new Promise((ok, erro) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => erro(new Error('não foi possível carregar ' + src));
  document.head.appendChild(s);
});
const preparar = () => (preparando ||= (async () => { for (const [src, pronto] of LIBS) if (!pronto()) await script(src); })()
  .catch((e) => { preparando = null; throw e; }));

const SO_EXIBICAO = ['secao', 'paragrafo'];
const W = 595.28, H = 841.89, ME = 48, MD = 48, LARG = W - ME - MD;

// ---- marca: fonte, cores e logo, lidos uma vez
const MARCA = 'https://marca.odisse.com.br/';
const pegar = async (caminho) => { const r = await fetch(MARCA + caminho); if (!r.ok) throw new Error(`não foi possível ler a marca (${caminho})`); return r; };
const base64 = async (caminho) => {
  const b = new Uint8Array(await (await pegar(caminho)).arrayBuffer());
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
};
let daMarca = null;
const lerMarca = () => (daMarca ||= (async () => {
  const [d, normal, negrito] = await Promise.all([pegar('odisse.json').then((r) => r.json()), base64('v1/fontes/public-sans-400.ttf'), base64('v1/fontes/public-sans-700.ttf')]);
  const mae = d.nucleos.find((n) => n.marca_mae), e = d.esquemas.find((x) => x.id === mae.esquemas.principal);
  // a cor de um papel sobre o papel branco da folha: a opacidade do papel, vezes `forca`, já misturada
  const cor = (papel, forca = 1) => {
    const v = e[papel], o = (v.opacidade ?? 100) / 100 * forca, h = parseInt(d.paleta.find((p) => p.id === (v.cor || v)).valor.slice(1), 16);
    return [h >> 16, (h >> 8) & 255, h & 255].map((c) => Math.round(c * o + 255 * (1 - o)));
  };
  const cores = { texto: cor('texto'), secundario: cor('texto_secundario'), contorno: cor('contorno', 0.6), superficie: cor('superficie', 0.3) };
  // o logo principal, na cor do texto, em PNG de 4×
  const svg = new DOMParser().parseFromString(await (await pegar(mae.logos.find((l) => l.atribuicao === 'principal').arquivo)).text(), 'image/svg+xml').documentElement;
  const [, , vl, va] = svg.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number), alt = 15, larg = alt * vl / va;
  svg.setAttribute('width', larg * 4); svg.setAttribute('height', alt * 4); svg.setAttribute('color', `rgb(${cores.texto})`);
  const img = new Image();
  await new Promise((ok, erro) => { img.onload = ok; img.onerror = erro; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)); });
  const tela = Object.assign(document.createElement('canvas'), { width: Math.round(larg * 4), height: alt * 4 });
  tela.getContext('2d').drawImage(img, 0, 0, tela.width, tela.height);
  return { normal, negrito, cores, estudio: [d.nome_completo, `${d.endereco.cidade}, ${d.endereco.uf}`], logo: { png: tela.toDataURL('image/png'), larg, alt } };
})().catch((e) => { daMarca = null; throw e; }));

async function sha256(texto) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const dataHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

// Biblioteca › Modelos de documentos: o papel com dados de exemplo, saído do mesmo montador. Mudou o desenho aqui, mudou lá.
const EXEMPLO = {
  campos: [
    { id: 'data', tipo: 'data', rotulo: 'Data da visita' }, { id: 'quem', tipo: 'texto', rotulo: 'Quem acompanhou' },
    { id: 's1', tipo: 'secao', rotulo: 'Primeira seção' },
    { id: 'escolha', tipo: 'escolha', rotulo: 'Uma escolha', opcoes: ['Opção'] }, { id: 'medida', tipo: 'numero', rotulo: 'Uma medida', casas: 2, unidade: 'm' },
    { id: 'texto', tipo: 'texto_longo', rotulo: 'Uma resposta longa' },
    { id: 's2', tipo: 'secao', rotulo: 'Segunda seção' },
    { id: 'tabela', tipo: 'tabela', rotulo: 'Uma tabela', colunas: [{ id: 'a', rotulo: 'Item', tipo: 'texto' }, { id: 'b', rotulo: 'Quantidade', tipo: 'numero' }, { id: 'c', rotulo: 'Observação', tipo: 'texto' }] },
    { id: 'assinatura', tipo: 'assinatura', rotulo: 'Assinatura' },
  ],
  dados: { data: '2026-01-15', quem: 'Nome de quem acompanhou', escolha: 'Opção escolhida', medida: 12.4,
    texto: 'A resposta ocupa quantas linhas precisar, na coluna da direita, e a pergunta fica ao lado, à esquerda.',
    tabela: [{ a: 'Primeiro item', b: 2, c: 'Observação do item' }, { a: 'Segundo item', b: 1 }, { a: 'Terceiro item', b: 4 }], assinatura: { nome: 'Nome de quem assina' } },
};
export const montarPdfExemplo = async () => (await montarPdfResposta({ campos: EXEMPLO.campos, versao: 1,
  r: { id: 'exemplo', publicacao: 1, estado: 'enviada', enviada_em: '2026-01-15T18:30:00.000Z', dados: EXEMPLO.dados, arquivos: [] },
  ctx: { interna: true, formulario: { id: 'exemplo', titulo: 'Título do formulário' }, nome: 'Nome do preenchimento', responsavel: 'Nome de quem preencheu', projeto: { nome: 'Nome do projeto', codigo: '' } } })).blob;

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
// lerArquivo(id) → Blob (para a assinatura); versao: o número deste PDF
export async function montarPdfResposta({ r, campos, ctx, lerArquivo, versao }) {
  const [marca] = await Promise.all([lerMarca(), preparar()]);
  const { texto: TINTA, secundario: SUAVE, contorno: LINHA, superficie: BANDEJA } = marca.cores;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const fonte = 'PublicSans';
  doc.addFileToVFS('PublicSans-400.ttf', marca.normal); doc.addFont('PublicSans-400.ttf', fonte, 'normal');
  doc.addFileToVFS('PublicSans-700.ttf', marca.negrito); doc.addFont('PublicSans-700.ttf', fonte, 'bold');
  const f = (peso = 'normal', tam = 9.5, cor = TINTA) => { doc.setFont(fonte, peso); doc.setFontSize(tam); doc.setTextColor(...cor); };
  const assinatura = await sha256(JSON.stringify({ resposta: r.id, formulario: ctx.formulario.id, publicacao: r.publicacao, dados: r.dados }));
  const BASE = H - 64; // onde o corpo para, acima do rodapé
  let y = 0;

  const desenharTopo = () => {
    doc.addImage(marca.logo.png, 'PNG', ME, 39, marca.logo.larg, marca.logo.alt, 'logo', 'FAST');
    f('normal', 7.5, SUAVE); doc.text(marca.estudio, W - MD, 46, { align: 'right' });
    doc.setDrawColor(...TINTA); doc.setLineWidth(0.8); doc.line(ME, 66, W - MD, 66);
  };
  const topo = () => { desenharTopo(); y = 90; };
  const cabe = (alt) => { if (y + alt > BASE) { doc.addPage(); topo(); } };

  topo();
  const cartao = ctx.cartao;
  f('bold', 7, SUAVE);
  doc.text(ctx.interna ? 'FORMULÁRIO DO ESTÚDIO' : `RESPOSTA DO CLIENTE${cartao?.codigo ? ` · ${cartao.codigo}` : ''}`, ME, y, { charSpace: 0.6 });
  y += 20;
  f('bold', 18, TINTA);
  const titulo = doc.splitTextToSize(ctx.formulario.titulo, LARG);
  doc.text(titulo, ME, y);
  y += titulo.length * 21 + 8;

  // quadro com projeto, cliente, cartão e datas
  const cols = ctx.interna ? [
    ['Identificação', ctx.nome || '—', ''],
    ['Projeto', ctx.projeto?.nome || '—', ctx.projeto?.codigo || ''],
    ['Quem preencheu', ctx.responsavel || '—', ''],
    ['Finalizado', r.enviada_em ? dataHora(r.enviada_em).slice(0, 10) : '—', r.enviada_em ? dataHora(r.enviada_em).slice(-5) : ''],
  ] : [
    ['Projeto', ctx.projeto?.nome || '—', ctx.projeto?.codigo || ''],
    ['Cliente', ctx.cliente || '—', ''],
    ['Cartão do escopo', cartao ? `${cartao.codigo ? cartao.codigo + ' ' : ''}${cartao.texto}` : '—', cartao?.fase_nome || ''],
    ['Enviada · concluída', r.enviada_em ? dataHora(r.enviada_em).slice(0, 10) : '—',
      [r.enviada_em ? dataHora(r.enviada_em).slice(-5) : '', r.atualizado_em && r.estado === 'concluida' ? dataHora(r.atualizado_em).slice(-5) : ''].filter(Boolean).join(' · ')],
  ];
  const cw = LARG / 4;
  doc.setFillColor(...BANDEJA); doc.rect(ME, y, LARG, 50, 'F');
  cols.forEach(([rot, val, sub], i) => {
    const x = ME + 10 + i * cw;
    f('normal', 6.8, SUAVE); doc.text(rot, x, y + 14);
    f('bold', 8.5, TINTA); doc.text(doc.splitTextToSize(val, cw - 14)[0], x, y + 27);
    if (sub) { f('normal', 7.2, SUAVE); doc.text(doc.splitTextToSize(sub, cw - 14)[0], x, y + 39); }
  });
  y += 66;

  // perguntas e respostas
  const COL = 150;
  for (const c of campos) {
    if (c.tipo === 'secao') {
      if (!secaoTemResposta(campos, c, r.dados)) continue;
      cabe(44); y += 18; f('bold', 11, TINTA); doc.text(c.rotulo || '', ME, y); y += 12; continue;
    }
    if (SO_EXIBICAO.includes(c.tipo)) continue;
    const v = r.dados[c.id];
    if (v === undefined || v === null || v === '') continue;
    if (c.tipo === 'tabela' || c.tipo === 'pessoas') {
      const linhas = Array.isArray(v) ? v : [];
      if (!linhas.length) continue;
      cabe(40);
      y += 10; f('bold', 8.5, TINTA); doc.text(c.rotulo || '', ME, y + 4); y += 10;
      doc.autoTable({
        startY: y, margin: { left: ME, right: MD, top: 90, bottom: H - BASE },
        head: [c.colunas.map((k) => k.rotulo)], body: linhas.map((l) => c.colunas.map((k) => exibir(k, l[k.id]) || '—')),
        styles: { font: fonte, fontSize: 8, textColor: TINTA, cellPadding: { top: 4, bottom: 4, left: 0, right: 8 }, lineColor: LINHA, lineWidth: { bottom: 0.6 } },
        headStyles: { font: fonte, fontStyle: 'normal', fontSize: 7, textColor: SUAVE, fillColor: false, lineWidth: { bottom: 0.8 }, lineColor: LINHA },
        theme: 'plain', didDrawPage: (d) => { if (d.pageNumber > 1) desenharTopo(); },
      });
      y = doc.lastAutoTable.finalY + 12;
      continue;
    }
    if (c.tipo === 'assinatura') {
      cabe(96);
      y += 10;
      if (v.arquivo && lerArquivo) {
        try {
          const blob = await lerArquivo(v.arquivo);
          const url = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(blob); });
          doc.addImage(url, 'PNG', ME, y, 170, 51);
        } catch { /* sem o desenho, fica o nome */ }
      }
      doc.setDrawColor(...TINTA); doc.setLineWidth(0.6); doc.line(ME, y + 54, ME + 230, y + 54);
      f('normal', 7.5, SUAVE);
      doc.text(`${v.nome || ''}${r.enviada_em ? ` · assinado na página em ${dataHora(r.enviada_em)}` : ''}`, ME, y + 66);
      y += 84;
      continue;
    }
    const texto = c.tipo === 'arquivo'
      ? (v || []).map((id) => r.arquivos?.find((a) => a.id === id)?.nome_original || 'arquivo').join(', ')
      : exibir(c, v, { arquivos: r.arquivos || [] });
    f('normal', 8.5, TINTA);
    const linhasV = doc.splitTextToSize(String(texto), LARG - COL - 12);
    f('normal', 8.5, SUAVE);
    const linhasR = doc.splitTextToSize(c.rotulo || c.id, COL - 8);
    const alt = Math.max(linhasV.length, linhasR.length) * 11.5 + 12;
    cabe(alt);
    doc.text(linhasR, ME, y + 11);
    f('normal', 8.5, TINTA); doc.text(linhasV, ME + COL + 12, y + 11);
    y += alt;
    doc.setDrawColor(...LINHA); doc.setLineWidth(0.6); doc.line(ME, y - 3, W - MD, y - 3);
  }

  // rodapé em todas as páginas
  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    doc.setPage(p);
    doc.setDrawColor(...LINHA); doc.setLineWidth(0.6); doc.line(ME, H - 46, W - MD, H - 46);
    f('normal', 6.8, SUAVE);
    doc.text(`Formulário “${ctx.formulario.titulo}”, publicação nº ${r.publicacao} · resposta ${r.id} · versão ${versao} do PDF`, ME, H - 34, { maxWidth: LARG - 170 });
    doc.text(`SHA-256 ${assinatura.slice(0, 8)}…${assinatura.slice(-8)} · ${p}/${n}`, W - MD, H - 34, { align: 'right' });
  }
  return { blob: doc.output('blob'), sha256: assinatura };
}
