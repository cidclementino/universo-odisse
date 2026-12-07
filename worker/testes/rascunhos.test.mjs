// Teste dos rascunhos de proposta no Universo (migração 0031), sobre SQLite em memória.
// Rodar: node --no-warnings worker/testes/rascunhos.test.mjs
import { criarD1 } from './d1.mjs';
import { api } from '../dados/api.js';

const DIR = decodeURIComponent(new URL('../../dados/migracoes', import.meta.url).pathname);
const env = { DB: criarD1(DIR) };
const pedir = async (m, caminho, corpo, ferr = 'vendas') => {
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

ok((await pedir('POST', 'propostas-rascunhos', { titulo: 'x' })).status === 422, 'estado é obrigatório');
const estado = { versao: 2, servicoId: 'srv_x', cliente: { nome: 'Ana' }, etapasSelecionadas: ['pet_1'] };
const a = (await chamar('POST', 'propostas-rascunhos', { titulo: 'Arquitetura · Ana', servico_id: 'srv_x', passo: 3, estado })).registro;
ok(a.id.startsWith('rpp_') && a.simulacao === 0 && a.passo === 3, 'cria o rascunho sem número, com passo');
const lido = (await chamar('GET', `propostas-rascunhos/${a.id}`)).registro;
const e = typeof lido.estado === 'string' ? JSON.parse(lido.estado) : lido.estado;
ok(e.cliente.nome === 'Ana' && e.etapasSelecionadas[0] === 'pet_1', 'devolve o estado do editor');
const a2 = (await chamar('PATCH', `propostas-rascunhos/${a.id}`, { versao: a.versao, passo: 4, estado: { ...estado, nomeProjeto: 'Casa' } })).registro;
ok(a2.versao === a.versao + 1, 'grava por cima, com versão');
ok((await pedir('PATCH', `propostas-rascunhos/${a.id}`, { versao: a.versao, passo: 5 })).status === 409, 'versão velha dá conflito');
const b = (await chamar('POST', 'propostas-rascunhos', { titulo: 'Simulação', simulacao: 1, estado: { versao: 2 } })).registro;
let lista = (await chamar('GET', 'propostas-rascunhos?limite=1')).itens;
ok(lista.length === 1 && lista[0].id === b.id, 'o mais recente vem primeiro');
await chamar('POST', `propostas-rascunhos/${a.id}/arquivar`, { versao: a2.versao });
lista = (await chamar('GET', 'propostas-rascunhos')).itens;
ok(lista.length === 1 && lista[0].id === b.id, 'arquivado (descartado ou emitido) sai da lista');
ok((await pedir('GET', 'propostas-rascunhos', null, 'hub')).status === 200, 'o hub lê');
ok((await pedir('POST', 'propostas-rascunhos', { estado: {} }, 'hub')).status === 403, 'o hub não grava');
ok((await pedir('GET', 'propostas-rascunhos', null, 'marketing')).status === 403, 'o marketing não vê');
const hist = (await chamar('GET', `propostas-rascunhos/${a.id}/historico`)).itens || [];
ok(!JSON.stringify(hist).includes('Casa'), 'o histórico não guarda o estado');
console.log('rascunhos: tudo certo');
