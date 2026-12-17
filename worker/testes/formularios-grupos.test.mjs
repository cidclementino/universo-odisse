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

// ---- excluir de vez
const r2 = new Map();
env.ARQUIVOS = { put: async (k, v) => { r2.set(k, v); }, get: async (k) => (r2.has(k) ? { body: r2.get(k), httpMetadata: {} } : null), delete: async (ks) => { for (const k of [].concat(ks)) r2.delete(k); } };
const contar = async (sql, ...a) => (await env.DB.prepare(`SELECT count(*) AS n FROM ${sql}`).bind(...a).first()).n;
const img = async (dono) => { const a = (await chamar('POST', 'arquivos', { dono_id: dono, nome_original: 'a.jpg', tipo_mime: 'image/jpeg', categoria: 'imagem' })).registro.id; r2.set(`arq/${a}`, 1); r2.set(`arq/${a}-m`, 1); return a; };
let x = (await chamar('POST', 'formularios', { nome: 'Some ', slug: 'some', acesso: 'cliente', campos })).registro;
const [i1, i2, i3] = [await img(x.id), await img(x.id), await img(x.id)];
x = (await chamar('PATCH', `formularios/${x.id}`, { versao: x.versao, campos: [{ id: 'q', tipo: 'nuvem_imagens', rotulo: 'Q', max: 1, imagens: [{ arquivo: i1 }, { arquivo: i2 }, { arquivo: i3 }] }, { id: 'anexo', tipo: 'arquivo', rotulo: 'Anexo' }] })).registro;
const outro = (await chamar('POST', 'formularios', { nome: 'Fica', slug: 'fica', campos: [{ id: 'q', tipo: 'nuvem_imagens', rotulo: 'Q', max: 1, imagens: [{ arquivo: i1 }] }] })).registro;
await chamar('POST', 'formularios-conjuntos', { nome: 'Fica', tipo: 'imagens', itens: [{ arquivo: i2 }] });
x = (await chamar('POST', `formularios/${x.id}/publicar`, { versao: x.versao })).registro;
const lx = (await chamar('POST', `formularios/${x.id}/links`, { destinatario_nome: 'Pessoa Teste', destinatario_email: 'p@exemplo.com' })).url.split('#')[1];
const url = new URL(`https://x/api/v1/formularios/link/${lx}/arquivos/anexo?nome=a.pdf`);
const up = await (await api(env, 'formularios', new Request(url, { method: 'PUT', body: new Uint8Array([1, 2]), headers: { 'Content-Type': 'application/pdf' } }), url, {})).json();
await chamar('POST', `formularios/link/${lx}`, { dados: { q: { sim: [i1] }, anexo: [up.arquivo.id] }, enviar: true }, 'formularios');
const rx = (await chamar('GET', `formularios/${x.id}/respostas`)).itens[0];
// um PDF que já foi para o projeto não é mais da resposta
const pdf = (await chamar('POST', 'arquivos', { dono_id: rx.id, nome_original: 'a.pdf', tipo_mime: 'application/pdf', categoria: 'outro' })).registro.id;
await env.DB.prepare("UPDATE arquivos SET dono_id = 'prj_x' WHERE id = ?").bind(pdf).run(); r2.set(`arq/${pdf}`, 1);
ok((await chamar('GET', `formularios/${x.id}/painel`)).guardadas === 1, 'o painel diz quantas respostas iriam junto');
const sem = await pedir('POST', `formularios/${x.id}/excluir`, { versao: x.versao });
ok(sem.status === 422 && sem.j.erro === 'confirmar' && sem.j.respostas === 1 && (await pedir('POST', `formularios/${x.id}/excluir`, { versao: x.versao, confirmar: 'Outro' })).status === 422, 'com respostas, só exclui com o nome do formulário');
ok((await pedir('POST', `formularios/${x.id}/excluir`, { versao: x.versao - 1, confirmar: 'Some' })).status === 409 && (await pedir('POST', `formularios/${x.id}/excluir`, { versao: x.versao, confirmar: 'Some' }, 'formularios')).status === 403, 'versão velha e página pública não excluem');
// uma resposta que chega no meio: nada se apaga
const batch = env.DB.batch;
env.DB.batch = async (s) => { env.DB.batch = batch; await env.DB.prepare("INSERT INTO respostas (id, criado_em, atualizado_em, formulario_id, publicacao, estado, dados) VALUES ('rsp_meio', 'a', 'a', ?, 1, 'enviada', '{}')").bind(x.id).run(); return batch(s); };
ok((await pedir('POST', `formularios/${x.id}/excluir`, { versao: x.versao, confirmar: 'Some' })).status === 409 && (await contar('respostas WHERE formulario_id = ?', x.id)) === 2, 'chegou resposta no meio da exclusão: recusa e nada se apaga');
await env.DB.prepare("DELETE FROM respostas WHERE id = 'rsp_meio'").run();
const ex = await chamar('POST', `formularios/${x.id}/excluir`, { versao: x.versao, confirmar: 'Some' });
ok(ex.respostas === 1 && ex.arquivos === 2 && (await pedir('GET', `formularios/${x.id}`)).status === 404 && (await pedir('GET', `formularios/link/${lx}`, null, 'formularios')).status === 404, 'excluído: o formulário e o link não existem mais');
ok(!(await contar('respostas WHERE formulario_id = ?', x.id)) && !(await contar('formularios_links WHERE formulario_id = ?', x.id)) && !(await contar('formularios_publicacoes WHERE formulario_id = ?', x.id)) && !(await contar('busca WHERE registro_id = ?', x.id)) && !(await contar("historico WHERE mudancas LIKE '%exemplo.com%'")), 'sem sobras: respostas, links, retratos, busca e histórico com dados pessoais');
ok(!r2.has(`arq/${up.arquivo.id}`) && !r2.has(`arq/${i3}-m`) && r2.has(`arq/${i1}`) && r2.has(`arq/${i2}`) && r2.has(`arq/${pdf}`) && (await contar('arquivos WHERE id IN (?, ?, ?)', i1, i2, pdf)) === 3, 'ficam o PDF do projeto e as imagens que outro formulário ou conjunto usa');
ok((await contar("historico WHERE registro_id = ? AND mudancas LIKE '%excluido%'", x.id)) === 1 && (await chamar('GET', `formularios/${outro.id}`)).registro.nome === 'Fica', 'sobra uma linha no histórico, e o outro formulário está intacto');
const v = (await chamar('POST', 'formularios', { nome: 'Vazio', slug: 'some', campos })).registro;
ok((await chamar('POST', `formularios/${v.id}/excluir`, { versao: v.versao })).respostas === 0, 'o endereço fica livre, e sem respostas não pede o nome');
console.log('\nTudo certo.');
