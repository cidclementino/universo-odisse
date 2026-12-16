// Teste dos formulários do estúdio (migração 0045): seções com condição, preenchimento, finalizar, PDF e e-mail.
// Rodar: node --no-warnings worker/testes/preenchimentos.test.mjs
import { criarD1 } from './d1.mjs';
import { api } from '../dados/api.js';
import { rotina, novidades, validarDados } from '../dados/formularios.js';

const r2 = new Map(); const correio = [];
const env = {
  DB: criarD1(decodeURIComponent(new URL('../../dados/migracoes', import.meta.url).pathname)), UNIVERSO_SENHA: 'x',
  ARQUIVOS: { put: async (k, v) => { r2.set(k, v); }, get: async (k) => (r2.has(k) ? { body: r2.get(k), httpMetadata: {} } : null) },
  correio: async (_e, m) => { correio.push(m); },
};
const pedir = async (m, caminho, corpo, ferr = 'hub', bin) => {
  const url = new URL('https://x/api/v1/' + caminho);
  const r = await api(env, ferr, new Request(url, { method: m, body: bin ?? (corpo ? JSON.stringify(corpo) : undefined),
    headers: { 'Content-Type': bin ? 'application/pdf' : 'application/json', ...(bin ? { 'Content-Length': String(bin.byteLength) } : {}) } }), url, {});
  return { status: r.status, j: await r.json() };
};
const chamar = async (...a) => { const r = await pedir(...a); if (r.status >= 400) throw new Error(`${a[0]} ${a[1]} → ${r.status} ${JSON.stringify(r.j)}`); return r.j; };
const ok = (c, msg) => { if (!c) throw new Error('FALHOU: ' + msg); console.log('ok -', msg); };

const CAMPOS = [
  { id: 'data', tipo: 'data', rotulo: 'Data', obrig: true },
  { id: 'tem', tipo: 'escolha', rotulo: 'Tem construção?', opcoes: ['Sim', 'Não'], obrig: true },
  { id: 's_obra', tipo: 'secao', rotulo: 'Construção', se: { campo: 'tem', valor: 'Sim' } },
  { id: 'estado', tipo: 'texto', rotulo: 'Estado', obrig: true },
  { id: 's_fotos', tipo: 'secao', rotulo: 'Fotos' },
  { id: 'fotos', tipo: 'arquivo', rotulo: 'Fotos', max: 3 },
];
ok(!('estado' in validarDados(CAMPOS, { data: '2026-12-16', tem: 'Não', estado: 'x' }, { final: true })), 'seção que não aparece: as perguntas dela não são exigidas nem guardadas');
let erro = null; try { validarDados(CAMPOS, { data: '2026-12-16', tem: 'Sim' }, { final: true }); } catch (e) { erro = e.message; }
ok(/Estado/.test(erro), 'seção que aparece: volta a exigir');

// modelo
let f = (await chamar('POST', 'formularios', { nome: 'Visita técnica', slug: 'visita-tecnica', acesso: 'publico', interno: 1, campos: CAMPOS, avisar_emails: 'equipe@odisse.com.br' })).registro;
ok(f.interno === 1 && f.acesso === 'cliente', 'modelo interno nunca é público');
ok((await pedir('POST', 'preenchimentos', { formulario_id: f.id })).status === 422, 'não se preenche antes de publicar');
f = (await chamar('POST', `formularios/${f.id}/publicar`, { versao: f.versao })).registro;
ok((await pedir('GET', 'formularios/publico/visita-tecnica', null, 'formularios')).status === 404, 'não abre na página pública');
ok((await pedir('POST', `formularios/${f.id}/links`, {})).status === 422, 'não gera link de cliente');
ok((await pedir('GET', 'preenchimentos', null, 'formularios')).status === 403, 'a página pública não alcança os preenchimentos');

const eqp = (await chamar('GET', `preenchimentos/modelo/${f.id}`)).equipe;
ok(eqp.length >= 1 && eqp.every((e) => e.id.startsWith('eqp_') && e.nome), 'lista da equipe vem do cadastro');
const prj = (await env.DB.prepare('SELECT id FROM projetos LIMIT 1').first())?.id || null;

// preencher aos poucos
let r = (await chamar('POST', 'preenchimentos', { formulario_id: f.id, titulo: ' Lote  14 ', responsavel_id: eqp[0].id, projeto_id: prj, dados: {} })).registro;
ok(r.estado === 'rascunho' && r.titulo === 'Lote 14', 'nasce em preenchimento');
ok((await pedir('PATCH', `preenchimentos/${r.id}`, { versao: r.versao, responsavel_id: 'eqp_nao' })).status === 422, 'quem preenche precisa existir');
const antes = r.versao;
r = (await chamar('PATCH', `preenchimentos/${r.id}`, { versao: r.versao, dados: { tem: 'Sim' } })).registro;
ok((await pedir('PATCH', `preenchimentos/${r.id}`, { versao: antes, dados: {} })).j.erro === 'conflito', 'duas telas ao mesmo tempo: avisa');
let l = await chamar('GET', 'preenchimentos');
ok(l.itens[0].feitas === 1 && l.itens[0].total === 4 && l.itens[0].responsavel === eqp[0].nome && l.modelos.length === 1, 'lista com andamento, quem preenche e os modelos');
await rotina(env, new Date(Date.now() + 400 * 864e5));
ok((await chamar('GET', `preenchimentos/${r.id}`)).registro.dados.tem === 'Sim', 'a limpeza diária não apaga o que está em preenchimento');

// finalizar
ok((await pedir('POST', `preenchimentos/${r.id}/finalizar`, { versao: r.versao, dados: { tem: 'Sim' } })).status === 422, 'não finaliza com obrigatória faltando');
const up = await chamar('PUT', `preenchimentos/${r.id}/arquivos/fotos?nome=a.jpg`, null, 'hub', new Uint8Array([1, 2, 3]));
r = (await chamar('POST', `preenchimentos/${r.id}/finalizar`, { versao: r.versao, dados: { data: '2026-12-16', tem: 'Sim', estado: 'Bom', fotos: [up.arquivo.id] } })).registro;
ok(r.estado === 'enviada' && r.enviada_em, 'finaliza');
ok((await pedir('PATCH', `preenchimentos/${r.id}`, { versao: r.versao, dados: {} })).status === 409, 'finalizado fica travado');
ok(!(await novidades(env)).length, 'não conta como resposta nova na Início');
ok(!correio.length, 'o e-mail espera o PDF');

const pdf = async () => {
  const a = (await chamar('POST', 'arquivos', { nome_original: 'v.pdf', tipo_mime: 'application/pdf', categoria: 'outro', tamanho: 4, legenda: 'SHA-256 abc', dono_id: r.id })).registro;
  await chamar('PUT', `arquivos/${a.id}/conteudo?variante=g`, null, 'hub', new Uint8Array([37, 80, 68, 70]));
  return a.id;
};
let p = await chamar('POST', `preenchimentos/${r.id}/pdf`, { versao: r.versao, arquivo_id: await pdf() });
ok(p.interna && p.responsavel === eqp[0].nome && p.versao === 1, 'PDF guardado, com quem preencheu');
ok(correio.length === 1 && correio[0].para[0] === 'equipe@odisse.com.br' && correio[0].anexos[0].conteudo.byteLength === 4 && correio[0].texto.includes('#/documentos/' + r.id), 'e-mail com o PDF em anexo');
ok((await chamar('GET', `preenchimentos/${r.id}`)).arquivos.length === 1, 'o PDF não se mistura aos arquivos da resposta');

// reabrir e finalizar de novo
r = (await chamar('POST', `preenchimentos/${r.id}/reabrir`, { versao: p.registro.versao })).registro;
ok(r.estado === 'rascunho' && r.dados.estado === 'Bom', 'reabre com as respostas');
r = (await chamar('POST', `preenchimentos/${r.id}/finalizar`, { versao: r.versao, dados: { data: '2026-12-16', tem: 'Não' } })).registro;
p = await chamar('POST', `preenchimentos/${r.id}/pdf`, { versao: r.versao, arquivo_id: await pdf() });
ok(p.versao === 2 && /alterado/.test(correio[1].assunto), 'segunda versão do PDF, com novo e-mail');
ok((await pedir('POST', `respostas/${r.id}/concluir`, { versao: p.registro.versao })).status === 422, 'não passa pelas ações do cliente');
await chamar('POST', `preenchimentos/${r.id}/arquivar`, { versao: p.registro.versao });
ok(!(await chamar('GET', 'preenchimentos')).itens.length, 'arquivado sai da lista');
