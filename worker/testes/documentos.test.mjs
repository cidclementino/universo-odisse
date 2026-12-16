// Teste dos documentos do estúdio (rascunho → emitido, numeração) e das apresentações, sobre SQLite em memória.
// Rodar: node --no-warnings worker/testes/documentos.test.mjs
import { criarD1 } from './d1.mjs';
import { api } from '../dados/api.js';
const env = { DB: criarD1(decodeURIComponent(new URL('../../dados/migracoes', import.meta.url).pathname)) };
const pedir = async (m, caminho, corpo, ferr = 'hub') => {
  const url = new URL('https://x/api/v1/' + caminho);
  const req = new Request(url, { method: m, body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'Content-Type': 'application/json' } });
  const r = await api(env, ferr, req, url, {});
  return { status: r.status, j: await r.json() };
};
const chamar = async (m, caminho, corpo, ferr) => {
  const { status, j } = await pedir(m, caminho, corpo, ferr);
  if (status >= 400) throw new Error(`${m} ${caminho} → ${status} ${JSON.stringify(j)}`);
  return j;
};
const ok = (c, msg) => { if (!c) throw new Error('FALHOU: ' + msg); console.log('ok -', msg); };

const criar = async (corpo) => (await chamar('POST', 'documentos', corpo)).registro;
const mudar = async (d, corpo, t = 'documentos') => (await chamar('PATCH', `${t}/${d.id}`, { versao: d.versao, ...corpo })).registro;
const emitir = (d) => mudar(d, { situacao: 'emitido' });

const assinaturas = [{ nome: 'Cid Clementino', cargo: 'Arquiteto e urbanista', registro: 'CAU [nº]' }];
let c1 = await criar({ tipo: 'carta', data: '2026-11-17', destinatario: 'Fulano\nCondomínio X', assunto: 'Entrega do estudo preliminar',
  corpo: 'Primeiro parágrafo.\n\nSegundo parágrafo.', assinaturas });
ok(c1.situacao === 'rascunho' && c1.codigo === null && c1.numero === null, 'nasce rascunho, sem número');
ok(c1.modelo === 'coluna' && c1.oficio === 0, 'modelo da folha por padrão, sem ofício');
ok(JSON.parse(c1.assinaturas)[0].nome === 'Cid Clementino', 'assinaturas guardadas como JSON');
c1 = await mudar(c1, { tipo: 'memorando' });
c1 = await mudar(c1, { tipo: 'carta', data: '2027-01-02' });
c1 = await mudar(c1, { data: '2026-11-17' });
ok(c1.tipo === 'carta' && c1.data === '2026-11-17', 'no rascunho, o tipo e o ano mudam à vontade');
c1 = await emitir(c1);
ok(c1.codigo === 'CA-2026-0001' && c1.numero === 1 && c1.ano === 2026 && c1.emitido_em, 'emitir numera CA-2026-0001');

const c2 = await emitir(await criar({ tipo: 'carta', oficio: true, data: '2026-12-01', referencia: 'Processo 123' }));
ok(c2.codigo === 'CA-2026-0002' && c2.oficio === 1, 'ofício usa a mesma sequência da carta');
const d1 = await criar({ tipo: 'declaracao', oficio: true, data: '2026-11-18', assunto: 'Declaração' });
ok(d1.oficio === 0 && (await emitir(d1)).codigo === 'DE-2026-0001', 'declaração tem sequência própria e nunca é ofício');
ok((await emitir(await criar({ tipo: 'memorando', data: '2027-01-05' }))).codigo === 'MI-2027-0001', 'memorando de 2027 começa do 0001');
ok((await emitir(await criar({ tipo: 'livre', data: '2026-12-16' }))).codigo === 'DO-2026-0001', 'livre: DO-2026-0001');
for (const [t, s] of [['ata', 'AT'], ['relatorio', 'RE'], ['termo', 'TE']]) ok((await emitir(await criar({ tipo: t, data: '2026-12-16' }))).codigo === s + '-2026-0001', `${t}: ${s}-2026-0001`);
ok((await pedir('POST', 'documentos', { tipo: 'bilhete' })).status === 422, 'tipo desconhecido é recusado');
ok((await criar({ tipo: 'carta', data: '2027-02-01', situacao: 'emitido' })).codigo === 'CA-2027-0001', 'criar já emitido numera na hora; a sequência recomeça no ano novo');
let of = await criar({ tipo: 'carta', oficio: 1 });
ok(/^\d{4}-\d{2}-\d{2}$/.test(of.data), 'sem data, grava a data de hoje');
of = await mudar(of, { tipo: 'livre' });
ok(of.oficio === 0, 'deixar de ser carta tira o ofício');

// emitido: travado, menos o que é interno e a primeira gravação do PDF
const tenta = (d, corpo, t = 'documentos') => pedir('PATCH', `${t}/${d.id}`, { versao: d.versao, ...corpo });
ok((await tenta(c1, { assunto: 'outro' })).status === 409, 'emitido não muda o conteúdo');
c1 = await mudar(c1, { observacoes: 'Entregue em mãos' });
const pdf = (await chamar('POST', 'arquivos', { dono_id: c1.id, nome_original: 'CA-2026-0001.pdf', tipo_mime: 'application/pdf', categoria: 'outro' })).registro;
c1 = await mudar(c1, { arquivo_pdf_id: pdf.id, assinaturas: [{ ...assinaturas[0], rubrica_id: 'arq_x' }] });
ok(c1.arquivo_pdf_id === pdf.id, 'guarda o PDF emitido e a rubrica que saiu nele');
ok((await tenta(c1, { arquivo_pdf_id: null })).status === 409, 'o PDF guardado não troca');
c1 = await mudar(c1, { situacao: 'rascunho' });
ok(c1.codigo === 'CA-2026-0001' && c1.arquivo_pdf_id === null, 'reabrir mantém o número e solta o PDF');
c1 = await mudar(c1, { assunto: 'Entrega do estudo preliminar (revisto)', data: '2026-11-20' });
ok((await tenta(c1, { data: '2027-01-02' })).status === 409, 'com número, a data não muda de ano');
ok((await tenta(c1, { tipo: 'memorando' })).status === 409, 'com número, o tipo não muda');
c1 = await emitir(c1);
ok(c1.codigo === 'CA-2026-0001', 'emitir de novo não gasta outro número');

const lista = await chamar('GET', 'documentos?tipo=carta&situacao=emitido');
ok(lista.itens.length === 3 && lista.itens.every((d) => d.tipo === 'carta'), 'lista filtra por tipo e situação');
const busca = await chamar('GET', 'documentos?q=revisto');
ok(busca.itens.length === 1 && busca.itens[0].id === c1.id, 'busca pelo assunto');
ok((await pedir('POST', 'documentos', { tipo: 'carta' }, 'marketing')).status === 403, 'o marketing não emite documentos');
ok((await pedir('GET', 'documentos', null, 'vendas')).status === 200, 'o vendas lê');

// apresentações
let a = (await chamar('POST', 'apresentacoes', {})).registro;
ok(a.paginas === '[]' && a.situacao === 'rascunho' && a.data && !('codigo' in a), 'apresentação nasce rascunho, com data e sem número');
a = await mudar(a, { titulo: 'Portfólio\ndo estúdio', paginas: [{ id: 'p1', modelo: 'capa', campos: { texto: 'Olá' } }] }, 'apresentacoes');
ok(JSON.parse(a.paginas)[0].modelo === 'capa', 'páginas guardadas como JSON');
ok(a.titulo === 'Portfólio\ndo estúdio', 'o título guarda as quebras de linha');
a = await mudar(a, { situacao: 'emitido' }, 'apresentacoes');
ok(a.emitido_em && (await tenta(a, { titulo: 'x' }, 'apresentacoes')).status === 409, 'emitida, não muda');
a = await mudar(a, { situacao: 'rascunho' }, 'apresentacoes');
const leve = (await chamar('GET', 'apresentacoes?q=portfolio&leve=1')).itens;
ok(leve.length === 1 && leve[0].n_paginas === 1 && !('paginas' in leve[0]), 'busca pelo título; a lista leve vem sem as páginas, com a contagem');
const rot = (await chamar('GET', 'apresentacoes?leve=1')).itens.filter((x) => x.roteiro);
ok(rot.length === 1 && rot[0].roteiro === 'Institucional' && rot[0].n_paginas === 14, 'o roteiro Institucional já existe, com 14 páginas');
let ri = (await chamar('GET', 'apresentacoes/' + rot[0].id)).registro;
ok(JSON.parse(ri.paginas).every((p) => p.id && p.modelo), 'as páginas do roteiro são válidas');
ok((await tenta(ri, { situacao: 'emitido' }, 'apresentacoes')).status === 422, 'roteiro não se emite');
ri = await mudar(ri, { roteiro: 'Institucional, incorporadoras' }, 'apresentacoes');
ok(ri.roteiro.endsWith('incorporadoras'), 'roteiro se ajusta como qualquer apresentação');
ok((await pedir('POST', 'apresentacoes', {}, 'marketing')).status === 403, 'o marketing não cria apresentações');
console.log('documentos: tudo certo');
