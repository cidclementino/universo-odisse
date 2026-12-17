// Teste dos grupos de formulários (migração 0047), sobre SQLite em memória.
// Rodar: node --no-warnings worker/testes/formularios-grupos.test.mjs
import { criarD1 } from './d1.mjs';
import { api } from '../dados/api.js';

const env = { DB: criarD1(decodeURIComponent(new URL('../../dados/migracoes', import.meta.url).pathname)), UNIVERSO_SENHA: 'x', correio: async () => {} };
const pedir = async (m, caminho, corpo, ferr = 'hub') => {
  const url = new URL('https://x/api/v1/' + caminho);
  const r = await api(env, ferr, new Request(url, { method: m, body: corpo ? JSON.stringify(corpo) : undefined }), url, {});
  return { status: r.status, j: await r.json() };
};
const chamar = async (...a) => { const r = await pedir(...a); if (r.status >= 400) throw new Error(`${a[0]} ${a[1]} → ${r.status} ${JSON.stringify(r.j)}`); return r.j; };
const ok = (c, msg) => { if (!c) throw new Error('FALHOU: ' + msg); console.log('ok -', msg); };
const campos = [{ id: 'nome', tipo: 'texto', rotulo: 'Nome' }];

const eq = (await chamar('POST', 'formularios-grupos', { nome: 'Equipe', ordem: 2 })).registro;
const ca = (await chamar('POST', 'formularios-grupos', { nome: 'Captação', ordem: 1 })).registro;
ok((await chamar('GET', 'formularios-grupos')).itens.map((g) => g.nome).join() === 'Captação,Equipe', 'os grupos vêm na ordem dada');
ok((await pedir('POST', 'formularios-grupos', { nome: 'equipe' })).status === 409, 'nome repetido é recusado, sem diferença de maiúsculas');
ok((await pedir('POST', 'formularios-grupos', { nome: ' ' })).status === 422, 'grupo sem nome é recusado');

let f = (await chamar('POST', 'formularios', { nome: 'A', slug: 'a-1', campos, grupo_id: eq.id })).registro;
const g = (await chamar('POST', 'formularios', { nome: 'B', slug: 'b-1', campos })).registro;
ok(f.grupo_id === eq.id && g.grupo_id === null, 'o formulário nasce no grupo escolhido, ou sem grupo');
ok((await pedir('PATCH', `formularios/${g.id}`, { versao: g.versao, grupo_id: 'fgr_00000000000000000000000000' })).status === 422 && (await pedir('PATCH', `formularios/${g.id}`, { versao: g.versao, grupo_id: f.id })).status === 422, 'só aceita um grupo que existe');
f = (await chamar('POST', `formularios/${f.id}/publicar`, { versao: f.versao })).registro;
f = (await chamar('PATCH', `formularios/${f.id}`, { versao: f.versao, grupo_id: ca.id, aberto: 1 })).registro;
ok(f.grupo_id === ca.id && !(await chamar('GET', `formularios/${f.id}/painel`)).pendente, 'mudar de grupo não pede publicar de novo');
ok(!JSON.stringify(await chamar('GET', 'formularios/publico/a-1', null, 'formularios')).includes('fgr_') && (await pedir('GET', 'formularios-grupos', null, 'formularios')).status === 403, 'a página pública não vê o grupo');
await chamar('POST', `formularios-grupos/${ca.id}/arquivar`, { versao: ca.versao });
ok((await chamar('GET', `formularios/${f.id}`)).registro.grupo_id === null && (await chamar('GET', 'formularios-grupos')).itens.length === 1, 'excluir o grupo solta os formulários dele');
ok((await pedir('POST', 'formularios-grupos', { nome: 'Captação' })).status === 201, 'o nome de um grupo excluído pode voltar');

// ---- arquivar e restaurar o formulário: as rotas comuns também valem para ele
f = (await chamar('GET', `formularios/${f.id}`)).registro;
const lk = await chamar('POST', 'formularios', { nome: 'C', slug: 'c-1', campos, acesso: 'cliente' });
const c1 = (await chamar('POST', `formularios/${lk.registro.id}/publicar`, { versao: lk.registro.versao })).registro;
const tok = (await chamar('POST', `formularios/${c1.id}/links`, { destinatario_nome: 'X' })).url.split('#')[1];
ok((await pedir('POST', `formularios/${f.id}/arquivar`, { versao: f.versao - 1 })).status === 409, 'arquivar com versão velha é recusado');
const ar = (await chamar('POST', `formularios/${f.id}/arquivar`, { versao: f.versao })).registro;
await chamar('POST', `formularios/${c1.id}/arquivar`, { versao: c1.versao });
ok(ar.arquivado_em && (await pedir('GET', 'formularios/publico/a-1', null, 'formularios')).status === 404 && (await pedir('GET', `formularios/link/${tok}`, null, 'formularios')).status === 404, 'arquivado: a página e o link do cliente deixam de abrir');
ok((await chamar('GET', 'formularios')).itens.length === 1 && (await chamar('GET', 'formularios?arquivados=1')).itens.length === 3, 'arquivado sai da lista e aparece em Arquivados');
const rs = (await chamar('POST', `formularios/${f.id}/restaurar`, { versao: ar.versao })).registro;
ok(!rs.arquivado_em && (await pedir('GET', 'formularios/publico/a-1', null, 'formularios')).j.aberto === true, 'restaurado: a página volta como estava');
ok((await chamar('GET', `formularios/${f.id}/historico`)).itens.length > 0 && Array.isArray((await chamar('GET', `formularios/${f.id}/versoes`)).itens), 'histórico e versões respondem');
ok((await pedir('POST', `formularios/${f.id}/inventada`, {})).status === 404 && (await pedir('POST', `formularios/${f.id}/arquivar`, { versao: rs.versao }, 'formularios')).status === 403, 'rota inventada continua 404; a página pública não arquiva');
console.log('\nTudo certo.');
