// Teste dos Links (migração 0039), sobre SQLite em memória.
// Rodar: node --no-warnings worker/testes/links.test.mjs
import { criarD1 } from './d1.mjs';
import { api } from '../dados/api.js';
import { acharCapa } from '../dados/links.js';

const DIR = decodeURIComponent(new URL('../../dados/migracoes', import.meta.url).pathname);
const r2 = new Map();
const env = {
  DB: criarD1(DIR),
  UNIVERSO_SENHA: 'senha-de-teste',
  ARQUIVOS: { put: async (k, v) => { r2.set(k, v); }, get: async (k) => (r2.has(k) ? { body: r2.get(k), httpMetadata: { contentType: 'image/jpeg' } } : null) },
};
const pedir = async (m, caminho, corpo, ferr = 'hub') => {
  const url = new URL('https://x/api/v1/' + caminho);
  const r = await api(env, ferr, new Request(url, { method: m, body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'Content-Type': 'application/json' } }), url, {});
  const tipo = r.headers.get('Content-Type') || '';
  return { status: r.status, j: tipo.includes('json') ? await r.json() : null, r };
};
const chamar = async (m, caminho, corpo, ferr) => {
  const { status, j } = await pedir(m, caminho, corpo, ferr);
  if (status >= 400) throw new Error(`${m} ${caminho} → ${status} ${JSON.stringify(j)}`);
  return j;
};
const ok = (c, msg) => { if (!c) throw new Error('FALHOU: ' + msg); console.log('ok -', msg); };

let p = (await chamar('GET', 'links')).registro;
ok(p.slug === 'odisse' && p.rascunho.itens.length === 0 && !p.publicado, 'a página do Odisse nasce vazia, sem publicar');
ok((await chamar('GET', 'links')).registro.id === p.id, 'uma só página do Odisse');
ok((await pedir('GET', 'links/publico/odisse', null, 'links')).status === 404, 'sem publicar, não aparece');
ok((await pedir('GET', 'links', null, 'links')).status === 403 && (await pedir('GET', 'formularios', null, 'links')).status === 403, 'a página pública só vê links/publico');
ok((await pedir('POST', `links/${p.id}/publicar`, { versao: p.versao })).status === 422, 'não publica sem link');

// imagem enviada (arquivo da página)
const arq = (await chamar('POST', 'arquivos', { nome_original: 'capa.jpg', tipo_mime: 'image/jpeg', categoria: 'imagem', tamanho: 3, dono_id: p.id })).registro;
r2.set(`arq/${arq.id}`, new Uint8Array([1, 2, 3]));

const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const rascunho = {
  apoio: '  Projetos,   pesquisa e publicações. ', fundo: 'azul',
  itens: [
    { id: 'pedido', tipo: 'link', texto: 'Solicite seu projeto', url: 'f.odisse.com.br/projeto-de-arquitetura-residencial/', destaque: true },
    { id: 'outro_destaque', tipo: 'link', texto: 'Segundo destaque', url: 'https://odisse.com.br', destaque: true },
    { tipo: 'secao', texto: 'Hyperendoxa' },
    { id: 'ensaio', tipo: 'link', texto: 'Último ensaio', url: 'https://hyperendoxa.com/x', explicacao: 'Ensaio mais recente', imagem: { arquivo: arq.id } },
    { id: 'capa_fora', tipo: 'link', texto: 'Coleção', url: 'https://odisseobjetos.com', imagem: { url: 'https://odisseobjetos.com/capa.jpg' } },
    { id: 'contato', tipo: 'link', texto: 'E-mail', url: 'contato@odisse.com.br' },
    { id: 'natal', tipo: 'link', texto: 'Natal', url: 'https://odisse.com.br/natal', de: '2020-12-01', ate: '2020-12-24' },
    { id: 'hoje', tipo: 'link', texto: 'Hoje', url: 'https://odisse.com.br/hoje', de: hoje, ate: hoje },
  ],
};
ok((await pedir('PATCH', `links/${p.id}`, { versao: p.versao, rascunho: { itens: [{ tipo: 'link', texto: 'x', url: 'https://a.com', de: '2027-01-02', ate: '2027-01-01' }] } })).status === 422, 'até antes de de é recusado');
ok((await pedir('PATCH', `links/${p.id}`, { versao: p.versao, rascunho: { itens: [{ tipo: 'link', texto: 'x', url: 'https://a.com', imagem: { url: 'http://inseguro.com/a.jpg' } }] } })).status === 422, 'capa só https');
p = (await chamar('PATCH', `links/${p.id}`, { versao: p.versao, rascunho })).registro;
const it = Object.fromEntries(p.rascunho.itens.filter((x) => x.id).map((x) => [x.id, x]));
ok(p.rascunho.apoio === 'Projetos, pesquisa e publicações.' && p.rascunho.fundo === 'azul', 'apoio limpo, fundo azul');
ok(it.pedido.url === 'https://f.odisse.com.br/projeto-de-arquitetura-residencial/' && it.pedido.destaque && !it.outro_destaque.destaque, 'endereço completado; um destaque só');
ok(it.contato.url === 'mailto:contato@odisse.com.br', 'e-mail vira mailto');
ok(p.rascunho.itens[2].tipo === 'secao' && p.rascunho.itens[2].id, 'seção ganha id');
ok(!p.publicado, 'salvar não publica');

// rascunho incompleto salva, mas não publica
let p2 = (await chamar('PATCH', `links/${p.id}`, { versao: p.versao, rascunho: { ...rascunho, itens: [...rascunho.itens, { tipo: 'link', texto: 'Sem endereço' }] } })).registro;
ok((await pedir('POST', `links/${p2.id}/publicar`, { versao: p2.versao })).status === 422, 'link sem endereço não publica');
p = (await chamar('PATCH', `links/${p2.id}`, { versao: p2.versao, rascunho })).registro;
ok((await pedir('POST', `links/${p.id}/publicar`, { versao: p.versao - 1 })).status === 409, 'versão velha: conflito');
p = (await chamar('POST', `links/${p.id}/publicar`, { versao: p.versao })).registro;
ok(p.publicado_numero === 1 && p.publicado.itens.length === 8, 'publicado');

const pg = (await chamar('GET', 'links/publico/odisse', null, 'links')).pagina;
ok(pg.fundo === 'azul' && pg.itens.some((x) => x.id === 'hoje') && !pg.itens.some((x) => x.id === 'natal'), 'a página pública mostra o que está no prazo');

// cliques
await chamar('POST', 'links/publico/odisse/clique', { item: '_visita' }, 'links');
await chamar('POST', 'links/publico/odisse/clique', { item: '_visita' }, 'links');
await chamar('POST', 'links/publico/odisse/clique', { item: 'pedido' }, 'links');
ok((await pedir('POST', 'links/publico/odisse/clique', { item: 'inventado' }, 'links')).status === 422, 'clique de item desconhecido recusado');
const cl = await chamar('GET', `links/${p.id}/cliques?dias=30`);
ok(cl.visitas === 2 && cl.itens[0].item === 'pedido' && cl.itens[0].n === 1, 'visitas e cliques por link');

// imagem: só as que a página publicada usa
const im = await pedir('GET', `links/publico/odisse/imagem/${arq.id}`, null, 'links');
ok(im.status === 200 && im.r.headers.get('Cache-Control').includes('public'), 'a capa enviada sai pública, com cache longo');
const outro = (await chamar('POST', 'arquivos', { nome_original: 'privado.pdf', tipo_mime: 'application/pdf', categoria: 'outro', tamanho: 3 })).registro;
r2.set(`arq/${outro.id}`, new Uint8Array([9]));
ok((await pedir('GET', `links/publico/odisse/imagem/${outro.id}`, null, 'links')).status === 404, 'arquivo de fora da página não sai');

// og:image
ok(acharCapa('<head><meta content="/img/capa.jpg" property="og:image"><meta name="twitter:image" content="https://b.com/t.jpg"></head>', 'https://a.com/p/1') === 'https://a.com/img/capa.jpg', 'acha o og:image, relativo ao endereço');
ok(acharCapa("<meta name='twitter:image' content='https://b.com/t.jpg'>", 'https://a.com') === 'https://b.com/t.jpg', 'sem og:image, usa o twitter:image');
ok(acharCapa('<meta property="og:image" content="http://a.com/x.jpg">', 'https://a.com') === null, 'capa sem https não serve');

console.log('todos os testes dos links passaram');
