// Teste dos Formulários (migração 0033), sobre SQLite em memória.
// Rodar: node --no-warnings worker/testes/formularios.test.mjs
import { criarD1 } from './d1.mjs';
import { api } from '../dados/api.js';
import { rotina, novidades, htmlCasca } from '../dados/formularios.js';

const DIR = decodeURIComponent(new URL('../../dados/migracoes', import.meta.url).pathname);
const r2 = new Map();
const correio = [];
let correioFalha = false;
const env = {
  DB: criarD1(DIR),
  ARQUIVOS: { put: async (k, v) => { r2.set(k, v); }, get: async (k) => (r2.has(k) ? { body: r2.get(k), httpMetadata: {} } : null) },
  correio: async (_env, m) => { if (correioFalha) throw new Error('fora do ar'); correio.push(m); },
};
const pedir = async (m, caminho, corpo, ferr = 'hub', { binario, tipo } = {}) => {
  const url = new URL('https://x/api/v1/' + caminho);
  const req = new Request(url, {
    method: m,
    body: binario ?? (corpo ? JSON.stringify(corpo) : undefined),
    headers: { 'Content-Type': tipo || 'application/json', ...(binario ? { 'Content-Length': String(binario.byteLength) } : {}) },
  });
  const r = await api(env, ferr, req, url, {});
  return { status: r.status, j: await r.json() };
};
const chamar = async (m, caminho, corpo, ferr, op) => {
  const { status, j } = await pedir(m, caminho, corpo, ferr, op);
  if (status >= 400) throw new Error(`${m} ${caminho} → ${status} ${JSON.stringify(j)}`);
  return j;
};
const ok = (c, msg) => { if (!c) throw new Error('FALHOU: ' + msg); console.log('ok -', msg); };
const pub = (caminho, corpo, m = 'POST', op) => pedir(m, caminho, corpo, 'formularios', op);

// ---- construir a candidatura
const CAMPOS = [
  { id: 'apresentacao', tipo: 'paragrafo', texto: 'Conte um pouco sobre você.' },
  { id: 'nome', tipo: 'texto', rotulo: 'Nome completo', obrig: true },
  { id: 'email', tipo: 'email', rotulo: 'E-mail', obrig: true },
  { id: 'area', tipo: 'escolha', rotulo: 'Área', opcoes: ['Arquitetura', 'Design de objetos', 'Outra'], obrig: true },
  { id: 'qual', tipo: 'texto', rotulo: 'Qual?', obrig: true, se: { campo: 'area', valor: 'Outra' } },
  { id: 'portfolio', tipo: 'arquivo', rotulo: 'Portfólio', tipos_arquivo: ['pdf'], max_mb: 1, obrig: true },
  { id: 'lgpd', tipo: 'consentimento', rotulo: 'Aceito a política de privacidade', obrig: true },
];

ok((await pedir('POST', 'formularios', { nome: 'X', slug: 'x1', campos: [{ id: 'a', tipo: 'escolha', rotulo: 'A' }] })).status === 422, 'escolha sem opções é recusada');
ok((await pedir('POST', 'formularios', { nome: 'X', slug: 'x2', campos: [{ id: 'b', tipo: 'texto', rotulo: 'B', se: { campo: 'zz', valor: 'x' } }] })).status === 422, 'condição apontando para campo inexistente é recusada');
ok((await pedir('POST', 'formularios', { nome: 'X', slug: 'r', campos: [] })).status === 422, 'endereço reservado é recusado');
ok((await pedir('POST', 'formularios', { nome: 'X', slug: 'x3', avisar_emails: 'ok@odisse.com.br, ruim' })).status === 422, 'e-mail de aviso inválido é recusado');

const f0 = (await chamar('POST', 'formularios', {
  nome: 'Candidatura 2027', slug: 'Candidatura Estágio', titulo: 'Trabalhe no Odisse', texto_final: 'Obrigado! Respondemos em até 15 dias.',
  campos: CAMPOS, avisar_emails: 'Cid@odisse.com.br; nathalia@odisse.com.br', confirmar_campo: 'email', guardar_meses: 12,
})).registro;
ok(f0.slug === 'candidatura-estagio' && f0.avisar_emails === 'cid@odisse.com.br, nathalia@odisse.com.br', 'endereço e e-mails normalizados');
ok((await pedir('PATCH', `formularios/${f0.id}`, { versao: f0.versao, aberto: 1 })).status === 422, 'não abre sem publicar');
ok((await pub('formularios/publico/candidatura-estagio', null, 'GET')).status === 404, 'não publicado não aparece');

let painel = await chamar('GET', `formularios/${f0.id}/painel`);
ok(painel.pendente && !painel.publicacao, 'painel: pendente, nunca publicado');
const pb = await chamar('POST', `formularios/${f0.id}/publicar`, { versao: f0.versao });
ok(pb.publicacao.numero === 1 && pb.casca.motivo === 'sem_token' && pb.casca.url.endsWith('/?f=candidatura-estagio'), 'publica o retrato 1 (sem token, a página abre por ?f=)');
ok((await pedir('POST', `formularios/${f0.id}/publicar`, { versao: pb.registro.versao })).status === 409, 'publicar sem mudança dá 409');
let f = (await chamar('PATCH', `formularios/${f0.id}`, { versao: pb.registro.versao, aberto: 1 })).registro;

// ---- página pública
const g = await pub('formularios/publico/candidatura-estagio', null, 'GET');
ok(g.j.formulario.fundo === 'claro', 'fundo claro por padrão');
ok(g.status === 200 && g.j.aberto && g.j.formulario.campos.length === 7 && !('avisar_emails' in g.j.formulario), 'página lê o retrato, sem nada interno');
ok((await pub('formularios', null, 'GET')).status === 403 && (await pub('pessoas', null, 'GET')).status === 403, 'a página pública não vê o resto da API');

// fundo: muda o rascunho; a página só troca depois de publicar
{
  const fz = (await chamar('PATCH', `formularios/${f.id}`, { versao: f.versao, fundo: 'azul' })).registro;
  ok((await pub('formularios/publico/candidatura-estagio', null, 'GET')).j.formulario.fundo === 'claro', 'fundo novo não vale antes de publicar');
  ok((await pedir('PATCH', `formularios/${f.id}`, { versao: fz.versao, fundo: 'verde' })).status === 422, 'fundo só claro ou azul');
  f = (await chamar('PATCH', `formularios/${f.id}`, { versao: fz.versao, fundo: 'claro' })).registro;
}

// envio direto sem o arquivo obrigatório: recusado, nada gravado
const semArq = await pub('formularios/publico/candidatura-estagio/respostas', { dados: { nome: 'Ana', email: 'ana@x.com', area: 'Arquitetura', lgpd: true } });
ok(semArq.status === 422 && /Portfólio/.test(semArq.j.erro), 'obrigatório faltando é recusado');
ok((await pub('formularios/publico/candidatura-estagio/respostas', { dados: { nome: 'Ana', email: 'ana@x.com', area: 'Outra', portfolio: [], lgpd: true } })).j.erro.includes('Qual?'), 'campo condicional vira obrigatório quando a condição bate');

// fluxo com arquivo: rascunho → arquivo → enviar
const rasc = (await pub('formularios/publico/candidatura-estagio/respostas', { enviar: false, origem: 'contato' })).j;
ok(rasc.id.startsWith('rsp_') && rasc.chave.length === 32, 'rascunho público devolve a chave');
const pdf = new TextEncoder().encode('%PDF-1.4 teste');
ok((await pub(`formularios/publico/candidatura-estagio/respostas/${rasc.id}/arquivos/portfolio?chave=errada&nome=p.pdf`, null, 'PUT', { binario: pdf, tipo: 'application/pdf' })).status === 404, 'sem a chave certa, nada');
ok((await pub(`formularios/publico/candidatura-estagio/respostas/${rasc.id}/arquivos/portfolio?chave=${rasc.chave}&nome=p.docx`, null, 'PUT', { binario: pdf })).status === 415, 'tipo de arquivo fora da lista é recusado');
ok((await pub(`formularios/publico/candidatura-estagio/respostas/${rasc.id}/arquivos/portfolio?chave=${rasc.chave}&nome=grande.pdf`, null, 'PUT', { binario: new Uint8Array(2 * 1048576) })).status === 413, 'arquivo acima do limite é recusado');
const up = (await pub(`formularios/publico/candidatura-estagio/respostas/${rasc.id}/arquivos/portfolio?chave=${rasc.chave}&nome=Portfolio Ana.pdf`, null, 'PUT', { binario: pdf, tipo: 'application/pdf' })).j;
ok(up.arquivo.id.startsWith('arq_') && r2.has(`arq/${up.arquivo.id}`), 'arquivo vai para o R2, dono = a resposta');
const env1 = await pub(`formularios/publico/candidatura-estagio/respostas/${rasc.id}/enviar`, {
  chave: rasc.chave, dados: { nome: 'Ana Souza', email: 'ANA@x.com', area: 'Outra', qual: 'Paisagismo', portfolio: [up.arquivo.id], lgpd: true, intruso: 'x' },
});
ok(env1.status === 200 && env1.j.estado === 'enviada' && env1.j.texto_final.startsWith('Obrigado'), 'resposta enviada, com o texto final');
const eq = correio.find((m) => m.tipo === 'equipe');
ok(eq && eq.para.length === 2 && /Ana Souza/.test(eq.assunto) && /Portfolio Ana\.pdf/.test(eq.texto) && /Origem: contato/.test(eq.texto) && eq.responder_para === 'ana@x.com', 'aviso à equipe com as respostas, o arquivo, a origem e responder-para');
ok(correio.some((m) => m.tipo === 'externo' && m.para[0] === 'ana@x.com' && /Respondemos/.test(m.texto)), 'confirmação a quem respondeu');
ok((await pub(`formularios/publico/candidatura-estagio/respostas/${rasc.id}/enviar`, { chave: rasc.chave, dados: {} })).status === 409, 'não se envia duas vezes');

// a equipe lê
const lista = await chamar('GET', `formularios/${f.id}/respostas`);
const r1 = lista.itens[0];
ok(lista.itens.length === 1 && r1.titulo === 'Ana Souza' && r1.dados.qual === 'Paisagismo' && !('intruso' in r1.dados) && r1.arquivos.length === 1 && r1.avisado_em, 'lista da equipe: dados limpos, arquivo, avisada');
ok(lista.campos[1].length === 7, 'lista traz os campos do retrato respondido');
ok((await novidades(env)).length === 1, 'Início: uma resposta nova');
await chamar('POST', `respostas/${r1.id}/lida`, {});
ok((await novidades(env)).length === 0, 'lida sai das novidades');
const busca = await chamar('GET', 'busca?q=souza');
ok(!busca.itens.some((i) => i.tabela === 'respostas'), 'respostas ficam fora da busca');
const hist = await chamar('GET', `respostas/${r1.id}/historico`);
ok(hist.itens.every((h) => !JSON.stringify(h.mudancas || {}).includes('Paisagismo')), 'histórico sem os valores');

// mudar o formulário não mexe nas respostas antigas
const novosCampos = [...CAMPOS.slice(0, 4), { id: 'cidade', tipo: 'texto', rotulo: 'Cidade' }, CAMPOS[6]];
f = (await chamar('PATCH', `formularios/${f.id}`, { versao: f.versao, campos: novosCampos })).registro;
painel = await chamar('GET', `formularios/${f.id}/painel`);
ok(painel.pendente && painel.publicacao.numero === 1, 'rascunho mudado fica pendente');
f = (await chamar('POST', `formularios/${f.id}/publicar`, { versao: f.versao })).registro;
await pub('formularios/publico/candidatura-estagio/respostas', { dados: { nome: 'Bia', email: 'bia@x.com', area: 'Arquitetura', cidade: 'Recife', lgpd: true } });
const l2 = await chamar('GET', `formularios/${f.id}/respostas`);
ok(l2.itens.length === 2 && l2.campos[1] && l2.campos[2] && l2.itens.find((x) => x.titulo === 'Ana Souza').publicacao === 1, 'cada resposta com o seu retrato');

// limite, datas e fechamento
f = (await chamar('PATCH', `formularios/${f.id}`, { versao: f.versao, limite_respostas: 2 })).registro;
ok((await pub('formularios/publico/candidatura-estagio', null, 'GET')).j.motivo === 'encerrado', 'limite atingido encerra');
ok((await pub('formularios/publico/candidatura-estagio/respostas', { dados: {} })).status === 410, 'encerrado não recebe');
f = (await chamar('PATCH', `formularios/${f.id}`, { versao: f.versao, limite_respostas: null, abre_em: new Date(Date.now() + 864e5).toISOString() })).registro;
ok((await pub('formularios/publico/candidatura-estagio', null, 'GET')).j.motivo === 'ainda_nao_abriu', 'ainda não abriu');
ok((await pedir('PATCH', `formularios/${f.id}`, { versao: f.versao, fecha_em: new Date().toISOString() })).status === 422, 'fecha antes de abrir é recusado');
f = (await chamar('PATCH', `formularios/${f.id}`, { versao: f.versao, abre_em: null })).registro;

// avisos: falha de e-mail não derruba a resposta; a rotina tenta de novo
correioFalha = true;
const r3 = await pub('formularios/publico/candidatura-estagio/respostas', { dados: { nome: 'Caio', email: 'caio@x.com', area: 'Arquitetura', lgpd: true } });
ok(r3.status === 201 && r3.j.avisos.falhas.length === 2, 'e-mail fora do ar: resposta gravada, a API diz o que não saiu');
correioFalha = false;
const antes = correio.length;
const rot0 = await rotina(env, new Date(Date.now() + 11 * 60e3));
ok(rot0.resumos === 1 && correio.length === antes + 1 && /Caio/.test(correio.at(-1).texto), 'rotina reenvia o aviso que não saiu');

// resumo diário
f = (await chamar('PATCH', `formularios/${f.id}`, { versao: f.versao, avisar_quando: 'diario' })).registro;
const antes2 = correio.length;
await pub('formularios/publico/candidatura-estagio/respostas', { dados: { nome: 'Davi', email: 'davi@x.com', area: 'Arquitetura', lgpd: true } });
ok(correio.length === antes2 + 1 && correio.at(-1).tipo === 'externo', 'no resumo diário, só a confirmação sai na hora');
const rot1 = await rotina(env);
ok(rot1.resumos === 1 && /1 resposta · Candidatura 2027/.test(correio.at(-1).assunto), 'resumo diário à equipe');

// rascunho público abandonado e prazo de guarda
const abandonado = (await pub('formularios/publico/candidatura-estagio/respostas', { enviar: false })).j;
const rot2 = await rotina(env, new Date(Date.now() + 49 * 3600e3));
ok(rot2.rascunhos === 1, 'rascunho público abandonado é arquivado depois de 48 h');
const rot3 = await rotina(env, new Date(Date.now() + 400 * 864e5));
ok(rot3.guardados === 4 && (await chamar('GET', `formularios/${f.id}/respostas`)).itens.length === 0, 'prazo de guarda arquiva as respostas');
ok(!!(await chamar('GET', `arquivos/${up.arquivo.id}`)).registro.arquivado_em, 'e os arquivos delas');
void abandonado;

// ---- formulário de cliente (link privado)
const prj = (await chamar('POST', 'projetos', { nome: 'Casa Teste', codigo: 'OA-2025-031' }, 'projetos')).registro;
let fc = (await chamar('POST', 'formularios', {
  nome: 'Briefing residencial', slug: 'briefing', acesso: 'cliente', avisar_emails: 'cid@odisse.com.br',
  campos: [
    { id: 'moradores', tipo: 'numero', rotulo: 'Quantas pessoas moram', obrig: true, min: 1 },
    { id: 'ambientes', tipo: 'marcar', rotulo: 'Ambientes', opcoes: ['Sala', 'Cozinha', 'Varanda'] },
    { id: 'plantas', tipo: 'arquivo', rotulo: 'Plantas atuais', max: 3 },
  ],
})).registro;
ok((await pedir('POST', `formularios/${fc.id}/links`, { alvo_id: prj.id })).status === 422, 'link só depois de publicar');
fc = (await chamar('POST', `formularios/${fc.id}/publicar`, { versao: fc.versao })).registro;
ok((await pub('formularios/publico/briefing', null, 'GET')).status === 404, 'formulário de cliente não tem página pública');
ok((await pedir('POST', `formularios/${f.id}/links`, {})).status === 422, 'formulário público não gera link privado');
const antes3 = correio.length;
const lk = await chamar('POST', `formularios/${fc.id}/links`, { alvo_id: prj.id, destinatario_nome: 'Marina Costa', destinatario_email: 'marina@x.com', enviar_convite: true });
const token = lk.url.split('/r/#')[1];
ok(lk.url.startsWith('https://f.odisse.com.br/r/#') && !('token' in lk.registro) && correio.length === antes3 + 1 && correio.at(-1).texto.includes(lk.url), 'link criado, convite enviado com o endereço');
ok((await chamar('GET', `formularios-links/${lk.registro.id}/url`)).url === lk.url, 'a equipe recupera o link');

const v0 = (await pub(`formularios/link/${token}`, null, 'GET')).j;
ok(v0.destinatario_nome === 'Marina Costa' && v0.resposta === null, 'cliente abre o link');
const s1 = await pub(`formularios/link/${token}`, { dados: { ambientes: ['Varanda', 'Sala'] } });
ok(s1.status === 200 && s1.j.estado === 'rascunho', 'salva aos poucos (sem exigir obrigatórios)');
const upc = (await pub(`formularios/link/${token}/arquivos/plantas?nome=planta.pdf`, null, 'PUT', { binario: pdf, tipo: 'application/pdf' })).j;
const v1 = (await pub(`formularios/link/${token}`, null, 'GET')).j;
ok(v1.resposta.dados.ambientes.join() === 'Sala,Varanda' && v1.resposta.arquivos.length === 1, 'rascunho volta com os dados e o arquivo');
ok((await pub(`formularios/link/${token}`, { enviar: true, dados: { ambientes: ['Sala'] } })).status === 422, 'enviar exige os obrigatórios');
const antes4 = correio.length;
const e1 = await pub(`formularios/link/${token}`, { enviar: true, dados: { moradores: 4, ambientes: ['Sala'], plantas: [upc.arquivo.id] } });
ok(e1.status === 200 && e1.j.estado === 'enviada' && correio.length === antes4 + 1 && /Marina Costa/.test(correio.at(-1).assunto), 'cliente envia; equipe avisada com o nome do link');

const rc = (await chamar('GET', `formularios/${fc.id}/respostas`)).itens[0];
ok((await pedir('POST', `respostas/${rc.id}/reabrir`, { versao: rc.versao })).status === 422, 'reabrir pede o que ajustar');
const re = await chamar('POST', `respostas/${rc.id}/reabrir`, { versao: rc.versao, pedido: 'Mande também a planta do térreo.' });
ok(re.registro.estado === 'reaberta' && re.aviso.enviados.includes('ajuste') && correio.at(-1).para[0] === 'marina@x.com' && correio.at(-1).texto.includes('térreo'), 'pedido de ajuste vai ao cliente');
ok((await pub(`formularios/link/${token}`, null, 'GET')).j.resposta.pedido_ajuste.includes('térreo'), 'cliente vê o pedido');
await pub(`formularios/link/${token}`, { enviar: true, dados: { moradores: 5, ambientes: ['Sala'], plantas: [upc.arquivo.id] } });
ok(/Resposta alterada/.test(correio.at(-1).assunto), 'reenvio avisa como alteração');
const rc2 = (await chamar('GET', `formularios/${fc.id}/respostas`)).itens[0];
await chamar('POST', `respostas/${rc2.id}/concluir`, { versao: rc2.versao });
ok((await pub(`formularios/link/${token}`, { dados: { moradores: 1 } })).status === 409, 'concluída não aceita mais mudanças');

const lk2 = (await chamar('POST', `formularios/${fc.id}/links`, { destinatario_nome: 'Outro' })).registro;
await chamar('POST', `formularios-links/${lk2.id}/arquivar`, { versao: lk2.versao });
const tk2 = (await chamar('GET', `formularios-links/${lk2.id}/url`)).url.split('/r/#')[1];
ok((await pub(`formularios/link/${tk2}`, null, 'GET')).status === 404, 'link revogado deixa de abrir');
ok((await pub('formularios/link/naoexiste12345678901234', null, 'GET')).status === 404, 'token desconhecido: 404');
const lk3 = await chamar('POST', `formularios/${fc.id}/links`, { expira_em: new Date(Date.now() - 1000).toISOString() });
ok((await pub(`formularios/link/${lk3.url.split('/r/#')[1]}`, null, 'GET')).status === 410, 'link vencido: 410');
ok((await pedir('POST', 'respostas', {})).status === 405, 'respostas só nascem pela página');

const casca = htmlCasca('candidatura', { titulo: 'Trabalhe <no> Odisse', descricao: 'Linha 1\nLinha "2"' });
ok(casca.includes('<title>Trabalhe &lt;no&gt; Odisse · Odisse</title>') && casca.includes('Linha 1 Linha &quot;2&quot;') && casca.includes('data-slug="candidatura"'), 'casca da página: título e descrição escapados');
console.log('todos os testes dos formulários passaram');
