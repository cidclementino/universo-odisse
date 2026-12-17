// Teste das perguntas de percepção (migração 0046), sobre SQLite em memória.
// Rodar: node --no-warnings worker/testes/percepcao.test.mjs
import { criarD1 } from './d1.mjs';
import { api } from '../dados/api.js';
import { validarCampos, validarDados } from '../dados/formularios.js';
import { exibir } from '../dados/formatos.js';
import { mosaico, etiquetasRepetidas, faltaParaPublicar, PADRAO, TIPOS_PERCEPCAO, normalizarPercepcao } from '../dados/percepcao.js';

const DIR = decodeURIComponent(new URL('../../dados/migracoes', import.meta.url).pathname);
const r2 = new Map();
const env = { DB: criarD1(DIR), UNIVERSO_SENHA: 'x', ARQUIVOS: { put: async (k, v) => { r2.set(k, v); }, get: async (k) => (r2.has(k) ? { body: r2.get(k), httpMetadata: { contentType: 'image/jpeg' } } : null) }, correio: async () => {} };
const bruto = (m, caminho, corpo, ferr = 'hub', tipo = 'application/json') => {
  const url = new URL('https://x/api/v1/' + caminho);
  return api(env, ferr, new Request(url, { method: m, body: corpo instanceof Uint8Array ? corpo : corpo ? JSON.stringify(corpo) : undefined, headers: { 'Content-Type': tipo } }), url, {});
};
const pedir = async (...a) => { const r = await bruto(...a); return { status: r.status, j: await r.json() }; };
const chamar = async (...a) => { const r = await pedir(...a); if (r.status >= 400) throw new Error(`${a[0]} ${a[1]} → ${r.status} ${JSON.stringify(r.j)}`); return r.j; };
const ok = (c, msg) => { if (!c) throw new Error('FALHOU: ' + msg); console.log('ok -', msg); };
const erro = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
const ler = (c, v, op = { final: true }) => validarDados(JSON.parse(validarCampos([{ id: 'q', rotulo: 'Q', ...c }])), { q: v }, op).q;
const A = (n) => 'arq_' + String(n).padStart(26, '0');

// ---- desenho e padrões
for (let n = 1; n <= 40; n++) {
  const m = mosaico(n); let s = 0;
  const fecha = m.every((x) => { s += x; if (s > 12) return false; if (s === 12) s = 0; return true; }) && s === 0;
  if (m.length !== n || !fecha) throw new Error(`mosaico de ${n}: ${m}`);
}
ok(true, 'mosaico: de 1 a 40 imagens, toda linha fecha a largura');
ok(TIPOS_PERCEPCAO.every((t) => { JSON.parse(validarCampos([{ id: 'q', rotulo: 'Q', tipo: t, ...PADRAO[t]() }])); return true; }), 'a pergunta recém-criada, ainda vazia, salva como rascunho');
ok(TIPOS_PERCEPCAO.filter((t) => t !== 'dia' && t !== 'proximidade').every((t) => faltaParaPublicar({ tipo: t, ...normalizarPercepcao({ tipo: t, ...PADRAO[t]() }) })), 'e não publica enquanto falta imagem, palavra ou par');

// ---- nuvens
const NI = { tipo: 'nuvem_imagens', max: 2, recusas: 1, comentar: true, imagens: [{ arquivo: A(1), nome: 'Pátio', etiquetas: ['Luz Natural', 'luz natural', 'externo'] }, { arquivo: A(2), nome: 'Varanda', etiquetas: ['luz natural'] }, { arquivo: A(3) }, { arquivo: 'javascript:1' }] };
const ni = JSON.parse(validarCampos([{ id: 'q', rotulo: 'Q', ...NI }]))[0];
ok(ni.imagens.length === 3 && ni.imagens[0].etiquetas.length === 2, 'nuvem de imagens: só arquivos do Universo; etiquetas sem repetição');
const vi = ler(NI, { sim: [A(1), A(2), 'x'], nao: [A(3), A(1)], comentarios: { [A(1)]: ' a  luz ', [A(3)]: 'nada' } });
ok(vi.sim.length === 2 && vi.nao.join() === A(3) && JSON.stringify(vi.comentarios) === JSON.stringify({ [A(1)]: 'a luz' }), 'guarda escolhidas, recusadas e só o comentário das escolhidas');
ok(/no máximo 2/.test(erro(() => ler(NI, { sim: [A(1), A(2), A(3)] }))), 'passar do limite de escolhas é erro');
ok(ler({ ...NI, recusas: 0 }, { sim: [A(1)], nao: [A(2)] }).nao.length === 0, 'sem recusa na pergunta, a recusa é ignorada');
ok(exibir(ni, vi) === 'Pátio (a luz), Varanda; não quer: Imagem 3', 'em texto: nomes, comentário e recusa');
ok(JSON.stringify(etiquetasRepetidas(ni, vi)) === '[["luz natural",2]]', 'etiquetas que se repetem nas escolhas');
const NP = { tipo: 'nuvem_palavras', opcoes: ['Solar', 'Cru', 'Leve'], max: 2, recusas: 1 };
ok(ler({ ...NP, outra: true }, { sim: ['Solar', '  Com  cheiro de mato '] }).sim[1] === 'Com cheiro de mato' && ler(NP, { sim: ['Solar', 'Inventada'] }).sim.length === 1, 'palavra própria só quando a pergunta deixa');
ok(/em dobro/.test(erro(() => validarCampos([{ id: 'q', rotulo: 'Q', ...NP, opcoes: ['Solar', 'solar'] }]))), 'palavra repetida é recusada');
ok(/escolha ao menos uma/.test(erro(() => ler({ ...NP, obrig: true }, { sim: [], nao: ['Cru'] }))), 'obrigatória: só recusar não basta');

// ---- régua, fichas
const RG = { tipo: 'regua', obrig: true, pares: [{ id: 'p1', a: 'Aberta', b: 'Reservada' }, { id: 'p2', a: 'Poucas cores', b: 'Muitas cores' }] };
ok(/falta marcar entre “Poucas cores”/.test(erro(() => ler(RG, { p1: 0 }))), 'régua obrigatória: par sem toque conta como falta, não como meio');
ok(JSON.stringify(ler({ ...RG, obrig: false }, { p1: 0, zz: 3 })) === '{"p1":0}', 'régua: o zero vale e par desconhecido sai');
ok(exibir(RG, { p1: 0, p2: 5 }) === 'muito mais para “Aberta” do que “Reservada”; no meio, entre “Poucas cores” e “Muitas cores”', 'régua em texto');
const FI = { tipo: 'fichas', opcoes: ['Custo', 'Prazo', 'Conforto'], total: 5 };
ok(/são só 5 fichas/.test(erro(() => ler(FI, { Custo: 3, Prazo: 3 }))), 'fichas: não passa do total');
ok(/falta usar 2 fichas/.test(erro(() => ler({ ...FI, todas: true }, { Custo: 3 }))) && ler(FI, { Custo: 3, Prazo: 0 }).Custo === 3, 'fichas: usar todas só quando a pergunta pede');
ok(exibir(FI, { Custo: 1, Conforto: 4 }) === 'Conforto: 4, Custo: 1', 'fichas em texto, da maior para a menor');

// ---- dia, proximidade
const DI = { tipo: 'dia', opcoes: ['Cozinha', 'Sala'], de: 5, ate: 11, passo: 2, pessoas: true };
const vd = ler(DI, [{ nome: 'Eu', util: { Cozinha: [7, 8, 5], Lua: [5] } }, { nome: '', util: {} }, { nome: '', util: { Sala: [9] } }]);
ok(vd.length === 2 && vd[0].util.Cozinha.join() === '5,7' && vd[1].nome === 'Pessoa 3', 'dia: só os horários e lugares da pergunta; pessoa sem nada sai');
ok(ler({ ...DI, pessoas: false }, vd).length === 1 && exibir(DI, vd).startsWith('Eu: Cozinha (5h às 7h, 7h às 9h)'), 'dia: uma pessoa só, quando a pergunta não deixa acrescentar');
ok(/terminar depois/.test(erro(() => validarCampos([{ id: 'q', rotulo: 'Q', ...DI, de: 12, ate: 10 }]))), 'dia que termina antes de começar é recusado');
const PX = { tipo: 'proximidade', opcoes: ['Cozinha', 'Sala', 'Quartos'] };
const vp = ler(PX, [{ a: 'Sala', b: 'Cozinha', grau: 0 }, { a: 'Sala', b: 'Quartos', grau: 2 }, { a: 'Sala', b: 'Lua', grau: 1 }, { a: 'Cozinha', b: 'Quartos', grau: 9 }]);
ok(vp.length === 2 && vp[0].a === 'Cozinha' && exibir(JSON.parse(validarCampos([{ id: 'q', rotulo: 'Q', ...PX }]))[0], vp) === 'Cozinha e Sala: junto, Sala e Quartos: separado', 'proximidade: pares na ordem da pergunta');

// ---- isto ou aquilo, marcar na imagem
const IA = { tipo: 'isto_aquilo', tanto_faz: true, duplas: [{ id: 'd1', a: { arquivo: A(1), nome: 'Luz que entra' }, b: { arquivo: A(2), nome: 'Luz na medida' } }, { id: 'd2', a: { arquivo: A(3) }, b: { arquivo: A(4) } }] };
ok(/falta 1 dupla/.test(erro(() => ler({ ...IA, obrig: true }, { d1: 'a' }))) && ler({ ...IA, obrig: true }, { d1: 'a', d2: 'x' }).d2 === 'x', 'isto ou aquilo: “tanto faz” conta como resposta');
ok(exibir(IA, { d1: 'b', d2: 'x' }) === '“Luz na medida”, e não “Luz que entra”; tanto faz entre “imagem 1 da dupla 2” e “imagem 2 da dupla 2”', 'isto ou aquilo em texto');
const MI = { tipo: 'marcar_imagem', imagem: { arquivo: A(5), nome: 'Sala' }, max: 2, comentar: true };
ok(/porquê do ponto 2/.test(erro(() => ler(MI, [{ x: 10.04, y: 20, marca: 1, texto: 'x' }, { x: 1, y: 1 }]))), 'marcar na imagem: cobra o comentário quando a pergunta pede');
ok(/fora da imagem/.test(erro(() => ler(MI, [{ x: 120, y: 2, texto: 'x' }]))) && ler({ ...MI, comentar: false }, [{ x: 10.04, y: 20, marca: 1 }])[0].x === 10, 'ponto fora da imagem é recusado');
ok(ler({ ...MI }, [{ x: 1, y: 1 }], { final: false }).length === 1, 'no rascunho, o incompleto fica guardado');

// ---- do editor à página: imagens e etiquetas
const f = (await chamar('POST', 'formularios', { nome: 'Percepção', slug: 'percepcao', campos: [{ id: 'nome', tipo: 'texto', rotulo: 'Nome' }] })).registro;
const subir = async () => {
  const a = (await chamar('POST', 'arquivos', { dono_id: f.id, nome_original: 'a.jpg', tipo_mime: 'image/jpeg', categoria: 'imagem' })).registro.id;
  for (const v of ['g', 'm']) await chamar('PUT', `arquivos/${a}/conteudo?variante=${v}`, new Uint8Array([1, 2, v === 'g' ? 3 : 4]), 'hub', 'image/jpeg');
  return a;
};
const [a1, a2, solta] = [await subir(), await subir(), await subir()];
const campos = [{ id: 'nuvem', tipo: 'nuvem_imagens', rotulo: 'Nuvem', max: 1, imagens: [{ arquivo: a1, nome: 'Um', etiquetas: ['segredo'] }] }];
let x = (await chamar('PATCH', `formularios/${f.id}`, { versao: f.versao, campos })).registro;
const p1 = await pedir('POST', `formularios/${f.id}/publicar`, { versao: x.versao });
ok(p1.status === 422 && /duas imagens/.test(p1.j.erro), 'publicar com uma imagem só é recusado, com o motivo');
campos[0].imagens.push({ arquivo: a2, nome: 'Dois', etiquetas: ['segredo'] });
x = (await chamar('PATCH', `formularios/${f.id}`, { versao: x.versao, campos })).registro;
x = (await chamar('POST', `formularios/${f.id}/publicar`, { versao: x.versao })).registro;
await chamar('PATCH', `formularios/${f.id}`, { versao: x.versao, aberto: 1 });
const pg = await chamar('GET', 'formularios/publico/percepcao', null, 'formularios');
ok(!JSON.stringify(pg).includes('segredo') && pg.formulario.campos[0].imagens.length === 2, 'as etiquetas do estúdio não vão para a página');
const im = await bruto('GET', `formularios/publico/percepcao/imagem/${a1}?variante=s`, null, 'formularios');
ok(im.status === 200 && new Uint8Array(await im.arrayBuffer())[2] === 4 && /immutable/.test(im.headers.get('Cache-Control')), 'a página lê a imagem (sem a pequena, vem a média)');
ok((await bruto('GET', `formularios/publico/percepcao/imagem/${solta}`, null, 'formularios')).status === 404 && (await bruto('GET', `arquivos/${a1}/conteudo`, null, 'formularios')).status === 403, 'só as imagens que o formulário usa, e só por essa rota');
const tok = (await chamar('POST', `formularios/${f.id}/previa`, {})).token;
ok((await bruto('GET', `formularios/previa/${tok}/imagem/${a2}`, null, 'formularios')).status === 200 && !JSON.stringify(await chamar('GET', `formularios/previa/${tok}`, null, 'formularios')).includes('segredo'), 'a prévia também lê as imagens, sem as etiquetas');
const env1 = await pedir('POST', 'formularios/publico/percepcao/respostas', { dados: { nuvem: { sim: [a2], nao: [] } } }, 'formularios');
const rs = await chamar('GET', `formularios/${f.id}/respostas`);
ok(env1.status === 201 && rs.itens[0].dados.nuvem.sim[0] === a2 && JSON.stringify(rs.campos).includes('segredo'), 'a resposta chega, e o estúdio vê as etiquetas');

// ---- conjuntos
const cj = (await chamar('POST', 'formularios-conjuntos', { nome: 'Atmosferas', tipo: 'imagens', itens: campos[0].imagens })).registro;
ok(JSON.parse(cj.itens).length === 2 && (await chamar('GET', 'formularios-conjuntos?tipo=imagens')).itens.length === 1, 'guarda um conjunto de imagens e lista por tipo');
ok((await pedir('POST', 'formularios-conjuntos', { nome: 'Vazio', tipo: 'palavras', itens: [' '] })).status === 422 && (await pedir('GET', 'formularios-conjuntos', null, 'formularios')).status === 403, 'conjunto vazio é recusado; a página pública não vê os conjuntos');
console.log('\nTudo certo.');
