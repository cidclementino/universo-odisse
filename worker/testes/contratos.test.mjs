// Teste do emissor de contratos (migração 0029), sobre SQLite em memória.
// Rodar: node --no-warnings worker/testes/contratos.test.mjs
import { criarD1 } from './d1.mjs';
import { api } from '../dados/api.js';

const r2 = new Map();
const ARQUIVOS = {
  put: async (k, corpo, o) => { r2.set(k, { corpo: new Uint8Array(corpo instanceof ArrayBuffer ? corpo : corpo.buffer ? corpo : corpo), tipo: o?.httpMetadata?.contentType }); },
  get: async (k) => (r2.has(k) ? { body: r2.get(k).corpo, httpMetadata: { contentType: r2.get(k).tipo } } : null),
};
const env = { DB: criarD1(decodeURIComponent(new URL('../../dados/migracoes', import.meta.url).pathname)), ARQUIVOS };
const pedir = async (m, caminho, corpo, ferr = 'vendas', bruto = null) => {
  const url = new URL('https://x/api/v1/' + caminho);
  const req = new Request(url, { method: m, body: bruto || (corpo ? JSON.stringify(corpo) : undefined),
    headers: { 'Content-Type': bruto ? 'application/pdf' : 'application/json' } });
  const r = await api(env, ferr, req, url, {});
  const tipo = r.headers.get('Content-Type') || '';
  return { status: r.status, j: tipo.includes('json') ? await r.json() : null };
};
const chamar = async (m, caminho, corpo, ferr) => {
  const { status, j } = await pedir(m, caminho, corpo, ferr);
  if (status >= 400) throw new Error(`${m} ${caminho} → ${status} ${JSON.stringify(j)}`);
  return j;
};
const falha = async (m, caminho, corpo, ferr) => (await pedir(m, caminho, corpo, ferr)).status;
const ok = (c, msg) => { if (!c) throw new Error('FALHOU: ' + msg); console.log('ok -', msg); };

// organização contratante com endereço da sede (0029) e representante
const org = (await chamar('POST', 'organizacoes', { nome: 'Lins Incorporações', razao_social: 'Lins Incorporações Ltda.', cnpj: '11222333000181',
  logradouro: 'Av. Epitácio Pessoa', numero: '1000', bairro: 'Tambaú', cidade: 'João Pessoa', uf: 'PB', cep: '58039000' })).registro;
ok(org.logradouro === 'Av. Epitácio Pessoa' && org.cep === '58039000', 'organização guarda o endereço da sede');
ok((await chamar('GET', 'organizacoes/' + org.id, null, 'marketing')).registro.logradouro === undefined, 'marketing não vê o endereço da organização');

await chamar('POST', 'propostas/numeracao', { minimo: 20 });
const opo = (await chamar('POST', 'oportunidades', { titulo: 'Sede Lins', cliente_id: org.id, nucleo_id: 'arquitetos', etapa_funil: 'proposta' })).registro;
const ppt = (await chamar('POST', 'propostas', { oportunidade_id: opo.id, titulo: 'Projeto Comercial', valor_total: 3000000, situacao: 'enviada' })).registro;
const sim = (await chamar('POST', 'propostas', { simulacao: 1, titulo: 'teste' })).registro;

// a página Contratos: a proposta enviada aparece para emitir; simulação não
let pg = await chamar('GET', 'comercial/contratos');
ok(pg.para_emitir.some((p) => p.id === ppt.id && p.cliente_nome === 'Lins Incorporações') && !pg.para_emitir.some((p) => p.id === sim.id),
  'proposta enviada aparece para emitir, com o cliente; simulação não');
ok(await falha('GET', 'comercial/contratos', null, 'marketing') === 403, 'marketing não lê a página Contratos');

// emitir: contrato 'enviado' com o retrato; a proposta vira aceita no mesmo lote
const conteudo = { plano: { tipo: 'entrada_boletos', parcelas: 4 }, opcionais: { vcl_c06_05: true }, etapa_aprovada: 'Concepção Básica', honorarios: 1 };
const ctr = (await chamar('POST', 'contratos', { proposta_id: ppt.id, situacao: 'enviado', valor_total: 3000000, conteudo })).registro;
ok(/^CT-\d{4}-\d{4}$/.test(ctr.codigo) && ctr.situacao === 'enviado' && ctr.emitido_em, 'emitir numera, marca enviado e a data da emissão');
ok(JSON.parse(ctr.conteudo).plano.parcelas === 4, 'retrato das escolhas guardado');
ok((await chamar('GET', 'propostas/' + ppt.id)).registro.situacao === 'aceita', 'proposta passa a aceita ao emitir o contrato');
ok(await falha('POST', 'contratos', { proposta_id: ppt.id, situacao: 'enviado' }) === 409, 'segundo contrato para a mesma proposta: recusado');
ok(await falha('POST', 'contratos', { proposta_id: sim.id, situacao: 'enviado' }) === 422, 'simulação não vira contrato');
pg = await chamar('GET', 'comercial/contratos');
ok(!pg.para_emitir.some((p) => p.id === ppt.id) && pg.contratos[0].id === ctr.id && pg.contratos[0].proposta_codigo === ppt.codigo,
  'com contrato, a proposta sai de "para emitir" e o contrato aparece com a proposta');

// PDF congelado
const pdf = new TextEncoder().encode('%PDF-1.4 teste');
const arqErrado = (await chamar('POST', 'arquivos', { dono_id: ppt.id, nome_original: 'x.pdf', tipo_mime: 'application/pdf', categoria: 'pdf_proposta' })).registro;
ok(await falha('PATCH', 'contratos/' + ctr.id, { versao: ctr.versao, arquivo_pdf_id: arqErrado.id }) === 422, 'PDF de outra categoria ou dono: recusado');
const arq = (await chamar('POST', 'arquivos', { dono_id: ctr.id, nome_original: ctr.codigo + '.pdf', tipo_mime: 'application/pdf', categoria: 'contrato' })).registro;
ok(await falha('PATCH', 'contratos/' + ctr.id, { versao: ctr.versao, arquivo_pdf_id: arq.id }) === 422, 'PDF sem conteúdo enviado: recusado');
await pedir('PUT', `arquivos/${arq.id}/conteudo?variante=g`, null, 'vendas', pdf);
const c1 = (await chamar('PATCH', 'contratos/' + ctr.id, { versao: ctr.versao, arquivo_pdf_id: arq.id })).registro;
ok(c1.arquivo_pdf_id === arq.id, 'PDF emitido guardado no contrato');
ok(await falha('PATCH', 'contratos/' + ctr.id, { versao: c1.versao, valor_total: 1 }) === 409, 'congelado: valor não muda');
ok(await falha('PATCH', 'contratos/' + ctr.id, { versao: c1.versao, conteudo: { x: 1 } }) === 409, 'congelado: retrato não muda');

// cancelar e emitir outro
const c2 = (await chamar('PATCH', 'contratos/' + ctr.id, { versao: c1.versao, situacao: 'cancelado' })).registro;
ok(c2.situacao === 'cancelado', 'contrato emitido pode ser cancelado');
const ctrB = (await chamar('POST', 'contratos', { proposta_id: ppt.id, situacao: 'enviado', valor_total: 2900000, conteudo })).registro;
ok(ctrB.numero === ctr.numero + 1, 'cancelado, a proposta aceita outro contrato com número novo');

// registrar assinado: cria o projeto e ganha a oportunidade
const arqB = (await chamar('POST', 'arquivos', { dono_id: ctrB.id, nome_original: 'assinado.pdf', tipo_mime: 'application/pdf', categoria: 'contrato' })).registro;
await pedir('PUT', `arquivos/${arqB.id}/conteudo?variante=g`, null, 'vendas', pdf);
const cb = (await chamar('PATCH', 'contratos/' + ctrB.id, { versao: ctrB.versao, situacao: 'assinado', assinado_em: '2026-12-08', arquivo_assinado_id: arqB.id,
  projeto: { nome: 'Sede Lins', inicio: '2026-12-10', etapas: [{ nome: 'Levantamento', semanas: 2 }, { nome: 'Concepção Esquemática', semanas: 3 }] } })).registro;
ok(cb.situacao === 'assinado' && cb.projeto_id && cb.assinado_em === '2026-12-08', 'registrar assinado cria o projeto');
ok((await chamar('GET', 'oportunidades/' + opo.id)).registro.etapa_funil === 'ganha', 'oportunidade ganha');
ok(await falha('PATCH', 'contratos/' + ctrB.id, { versao: cb.versao, situacao: 'cancelado' }) === 409, 'contrato assinado não se cancela');
pg = await chamar('GET', 'comercial/contratos');
const linha = pg.contratos.find((c) => c.id === ctrB.id);
ok(linha.projeto_codigo && linha.projeto_nome === 'Sede Lins' && linha.cliente_nome === 'Lins Incorporações', 'a lista traz o projeto criado');

// o caminho antigo (Funil: registrar já assinado) continua valendo
const opo3 = (await chamar('POST', 'oportunidades', { titulo: 'Outra', cliente_id: org.id, etapa_funil: 'negociacao' })).registro;
const ppt3 = (await chamar('POST', 'propostas', { oportunidade_id: opo3.id, titulo: 'Interiores', valor_total: 500000, situacao: 'enviada' })).registro;
const c3 = (await chamar('POST', 'contratos', { proposta_id: ppt3.id, situacao: 'assinado', assinado_em: '2026-12-01', projeto: { nome: 'Loja' } })).registro;
ok(c3.situacao === 'assinado' && c3.projeto_id, 'registrar direto no Funil continua criando o projeto');
console.log('contratos: tudo certo');
