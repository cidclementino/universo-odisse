// PDF da resposta do cliente (0038): montado no navegador com jsPDF + autotable (as mesmas bibliotecas das propostas,
// em /vendas/pdf.js) e a Inter embutida. Carrega só quando um PDF vai ser feito. Desenho: Formulários › "O PDF (A4)".
// Devolve { blob, sha256 }: sha256 = assinatura do conteúdo da resposta (formulário, publicação e dados), impressa no
// rodapé para conferência.
import { exibir } from '../worker/dados/formatos.js';

const LIBS = [
  ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', () => window.jspdf],
  ['https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js', () => window.jspdf?.jsPDF?.API?.autoTable],
  ['/vendas/fonts-inter.js?v=31c6429b0b', () => typeof INTER_REGULAR_B64 !== 'undefined'], // eslint-disable-line no-undef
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
const TINTA = [46, 48, 54], SUAVE = [91, 103, 115], LINHA = [231, 235, 239], ARDOSIA = [63, 75, 87], BANDEJA = [242, 244, 246];

async function sha256(texto) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const dataHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

// r: a resposta (com dados e arquivos); campos: do retrato que ela respondeu; ctx: GET respostas/:id/pdf;
// lerArquivo(id) → Blob (para a assinatura); versao: o número deste PDF
export async function montarPdfResposta({ r, campos, ctx, lerArquivo, versao }) {
  await preparar();
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  /* global INTER_REGULAR_B64, INTER_BOLD_B64 */
  let fonte = 'helvetica';
  if (typeof INTER_REGULAR_B64 !== 'undefined') {
    doc.addFileToVFS('Inter-Regular.ttf', INTER_REGULAR_B64); doc.addFont('Inter-Regular.ttf', 'Inter', 'normal');
    doc.addFileToVFS('Inter-Bold.ttf', INTER_BOLD_B64); doc.addFont('Inter-Bold.ttf', 'Inter', 'bold');
    fonte = 'Inter';
  }
  const f = (peso = 'normal', tam = 9.5, cor = TINTA) => { doc.setFont(fonte, peso); doc.setFontSize(tam); doc.setTextColor(...cor); };
  const assinatura = await sha256(JSON.stringify({ resposta: r.id, formulario: ctx.formulario.id, publicacao: r.publicacao, dados: r.dados }));
  const BASE = H - 64; // onde o corpo para, acima do rodapé
  let y = 0;

  const desenharTopo = () => {
    f('bold', 12, TINTA); doc.text('ODISSE', ME, 52, { charSpace: 2.2 });
    f('normal', 7.5, SUAVE); doc.text(['Odisse, Estúdio de Arquitetura e Design', 'João Pessoa, PB'], W - MD, 46, { align: 'right' });
    doc.setDrawColor(...ARDOSIA); doc.setLineWidth(1.1); doc.line(ME, 66, W - MD, 66);
  };
  const topo = () => { desenharTopo(); y = 90; };
  const cabe = (alt) => { if (y + alt > BASE) { doc.addPage(); topo(); } };

  topo();
  const cartao = ctx.cartao;
  f('bold', 7, SUAVE);
  doc.text(`RESPOSTA DO CLIENTE${cartao?.codigo ? ` · ${cartao.codigo}` : ''}`, ME, y, { charSpace: 0.6 });
  y += 20;
  f('bold', 18, TINTA);
  const titulo = doc.splitTextToSize(ctx.formulario.titulo, LARG);
  doc.text(titulo, ME, y);
  y += titulo.length * 21 + 8;

  // quadro com projeto, cliente, cartão e datas
  const cols = [
    ['Projeto', ctx.projeto?.nome || '—', ctx.projeto?.codigo || ''],
    ['Cliente', ctx.cliente || '—', ''],
    ['Cartão do escopo', cartao ? `${cartao.codigo ? cartao.codigo + ' ' : ''}${cartao.texto}` : '—', cartao?.fase_nome || ''],
    ['Enviada · concluída', r.enviada_em ? dataHora(r.enviada_em).slice(0, 10) : '—',
      [r.enviada_em ? dataHora(r.enviada_em).slice(-5) : '', r.atualizado_em && r.estado === 'concluida' ? dataHora(r.atualizado_em).slice(-5) : ''].filter(Boolean).join(' · ')],
  ];
  const cw = LARG / 4;
  doc.setFillColor(...BANDEJA); doc.roundedRect(ME, y, LARG, 50, 4, 4, 'F');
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
      cabe(30); y += 8; f('bold', 9.5, TINTA); doc.text(c.rotulo || '', ME, y); y += 12; continue;
    }
    if (SO_EXIBICAO.includes(c.tipo)) continue;
    const v = r.dados[c.id];
    if (v === undefined || v === null || v === '') continue;
    if (c.tipo === 'tabela' || c.tipo === 'pessoas') {
      const linhas = Array.isArray(v) ? v : [];
      if (!linhas.length) continue;
      cabe(40);
      f('bold', 8.5, TINTA); doc.text(c.rotulo || '', ME, y + 4); y += 10;
      doc.autoTable({
        startY: y, margin: { left: ME, right: MD, top: 90, bottom: H - BASE },
        head: [c.colunas.map((k) => k.rotulo)], body: linhas.map((l) => c.colunas.map((k) => exibir(k, l[k.id]) || '—')),
        styles: { font: fonte, fontSize: 8, textColor: TINTA, cellPadding: { top: 4, bottom: 4, left: 0, right: 8 }, lineColor: LINHA, lineWidth: { bottom: 0.6 } },
        headStyles: { font: fonte, fontStyle: 'normal', fontSize: 7, textColor: SUAVE, fillColor: false, lineWidth: { bottom: 0.8 }, lineColor: [211, 217, 223] },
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
