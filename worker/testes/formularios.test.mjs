// Teste dos Formulários (migração 0033), sobre SQLite em memória.
// Rodar: node --no-warnings worker/testes/formularios.test.mjs
import { criarD1 } from './d1.mjs';
import { api } from '../dados/api.js';
import { rotina, novidades, htmlCasca, htmlRedirecionar, validarCampos, validarDados } from '../dados/formularios.js';

const DIR = decodeURIComponent(new URL('../../dados/migracoes', import.meta.url).pathname);
const r2 = new Map();
const correio = [];
let correioFalha = false;
const env = {
  DB: criarD1(DIR),
  UNIVERSO_SENHA: 'senha-de-teste',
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
ok(rot0.resumos === 1 && rot0.confirmacoes === 1 && correio.length === antes + 2 && correio.slice(antes).some((m) => m.tipo === 'equipe' && /Caio/.test(m.texto))
  && correio.slice(antes).some((m) => m.tipo === 'externo' && m.para[0] === 'caio@x.com'), 'rotina reenvia o aviso e a confirmação que não saíram');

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


// ---- formatos, tabelas, assinatura e automáticos (0035)
{
  let ft = (await chamar('POST', 'formularios', { nome: 'Cadastro', slug: 'cadastro', avisar_emails: 'cid@odisse.com.br', confirmar_campo: 'email', campos: [
    { id: 'nome', tipo: 'texto', rotulo: 'Nome', formato: 'nome', obrig: true },
    { id: 'email', tipo: 'email', rotulo: 'E-mail', obrig: true },
    { id: 'cpf', tipo: 'cpf', rotulo: 'CPF' },
    { id: 'cnpj', tipo: 'cnpj', rotulo: 'CNPJ' },
    { id: 'cep', tipo: 'cep', rotulo: 'CEP' },
    { id: 'tel', tipo: 'telefone', rotulo: 'WhatsApp' },
    { id: 'area', tipo: 'numero', rotulo: 'Área', casas: 1, unidade: 'm²', min: 10 },
    { id: 'verba', tipo: 'moeda', rotulo: 'Verba' },
    { id: 'quando', tipo: 'data', rotulo: 'Quando' },
    { id: 'moradores', tipo: 'pessoas', rotulo: 'Quem mora' },
    { id: 'ambientes', tipo: 'tabela', rotulo: 'Ambientes', colunas: [{ id: 'amb', rotulo: 'Ambiente', tipo: 'texto', obrig: true }, { id: 'm2', rotulo: 'Área', tipo: 'numero' }], max: 3 },
    { id: 'ass', tipo: 'assinatura', rotulo: 'Assinatura' },
    { id: 'hoje', tipo: 'automatico', rotulo: 'Data', fonte: 'data' },
  ] })).registro;
  ok(JSON.parse(ft.campos).find((c) => c.id === 'moradores').colunas.map((c) => c.id).join() === 'nome,relacao,telefone', 'pessoas nasce com nome, relação e telefone');
  ok((await pedir('PATCH', `formularios/${ft.id}`, { versao: ft.versao, campos: [{ id: 'x', tipo: 'automatico', rotulo: 'X', fonte: 'lua' }] })).status === 422, 'automático só de fontes conhecidas');
  ft = (await chamar('POST', `formularios/${ft.id}/publicar`, { versao: ft.versao })).registro;
  ft = (await chamar('PATCH', `formularios/${ft.id}`, { versao: ft.versao, aberto: 1 })).registro;
  const ruim = await pub('formularios/publico/cadastro/respostas', { dados: { nome: 'x', email: 'a@b.co', cpf: '111.111.111-11', cnpj: '11.222.333/0001-80', tel: '9999', area: '5', quando: '31/02/2027' } });
  const er = ruim.j.erros.join(' | ');
  ok(/CPF: CPF inválido/.test(er) && /CNPJ: CNPJ inválido/.test(er) && /WhatsApp: telefone/.test(er) && /Área: no mínimo 10/.test(er) && /Quando: data inexistente/.test(er), 'CPF, CNPJ, telefone, mínimo e data conferidos');
  const rs = (await pub('formularios/publico/cadastro/respostas', { enviar: false })).j;
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 0]);
  ok((await pub(`formularios/publico/cadastro/respostas/${rs.id}/arquivos/ass?chave=${rs.chave}`, null, 'PUT', { binario: new TextEncoder().encode('não sou png'), tipo: 'image/png' })).status === 415, 'assinatura só aceita PNG de verdade');
  const asa = (await pub(`formularios/publico/cadastro/respostas/${rs.id}/arquivos/ass?chave=${rs.chave}`, null, 'PUT', { binario: png, tipo: 'image/png' })).j.arquivo;
  ok((await pub(`formularios/publico/cadastro/respostas/${rs.id}/enviar`, { chave: rs.chave, dados: { nome: 'a', email: 'a@b.co', ass: { nome: '', arquivo: asa.id } } })).j.erro.includes('nome de quem assina'), 'assinatura pede o nome também');
  const linhaRuim = await pub(`formularios/publico/cadastro/respostas/${rs.id}/enviar`, { chave: rs.chave, dados: { nome: 'a', email: 'a@b.co', ambientes: [{ m2: '12' }] } });
  ok(/Ambientes: linha 1: falta Ambiente/.test(linhaRuim.j.erro), 'coluna obrigatória conferida linha a linha');
  const okr = await pub(`formularios/publico/cadastro/respostas/${rs.id}/enviar`, { chave: rs.chave, dados: {
    nome: 'MARIA DE FÁTIMA  silva', email: 'Maria@X.com', cpf: '52998224725', cnpj: '12abc34501de35', cep: '58000000', tel: '83 99999 0000',
    area: '120,57', verba: 'R$ 150.000,00', quando: '05/03/2027',
    moradores: [{ nome: 'joão  pedro', relacao: 'filho', telefone: '' }, { nome: '', relacao: '', telefone: '' }],
    ambientes: [{ amb: 'Sala', m2: '32,5' }, { amb: '', m2: '' }], ass: { nome: 'maria de fátima silva', arquivo: asa.id }, hoje: 'forjado' } });
  ok(okr.status === 200, 'envio com tudo normalizado');
  const d = (await chamar('GET', `formularios/${ft.id}/respostas`)).itens[0].dados;
  ok(d.nome === 'Maria de Fátima Silva' && d.email === 'maria@x.com' && d.cpf === '529.982.247-25' && d.cnpj === '12.ABC.345/01DE-35' && d.cep === '58000-000'
    && d.tel === '+5583999990000' && d.area === 120.6 && d.verba === 150000 && d.quando === '2027-03-05', 'nome, e-mail, documentos, telefone, número, moeda e data normalizados');
  ok(d.moradores.length === 1 && d.moradores[0].nome === 'João Pedro' && d.ambientes.length === 1 && d.ambientes[0].m2 === 32.5, 'linhas em branco somem; células normalizadas');
  ok(d.ass.nome === 'Maria de Fátima Silva' && d.ass.arquivo === asa.id, 'assinatura guarda o nome e o desenho');
  ok(/^\d{2}\/\d{2}\/\d{4}$/.test(d.hoje), 'automático vem do servidor, não do navegador');
  const aviso = correio.findLast((m) => m.tipo === 'equipe');
  ok(aviso.texto.includes('WhatsApp: (83) 99999-0000') && aviso.texto.includes('Área: 120,6 m²') && aviso.texto.includes('· João Pedro · filho'), 'e-mail mostra os valores formatados');

  // confirmação que falhou: pendente, reenviada pela rotina
  correioFalha = true;
  await pub('formularios/publico/cadastro/respostas', { dados: { nome: 'Rui', email: 'rui@x.com' } });
  correioFalha = false;
  const n0 = correio.length;
  const rt = await rotina(env, new Date(Date.now() + 11 * 60e3));
  ok(rt.confirmacoes === 1 && correio.slice(n0).some((m) => m.tipo === 'externo' && m.para[0] === 'rui@x.com'), 'confirmação que não saiu é reenviada pela rotina');

  // condição apontando para opção apagada: não publica
  let fq = (await chamar('POST', 'formularios', { nome: 'Cond', slug: 'cond', campos: [
    { id: 'a', tipo: 'escolha', rotulo: 'A', opcoes: ['Sim', 'Outra'] }, { id: 'b', tipo: 'texto', rotulo: 'B', se: { campo: 'a', valor: 'Outra' } }] })).registro;
  fq = (await chamar('PATCH', `formularios/${fq.id}`, { versao: fq.versao, campos: [
    { id: 'a', tipo: 'escolha', rotulo: 'A', opcoes: ['Sim', 'Outro'] }, { id: 'b', tipo: 'texto', rotulo: 'B', se: { campo: 'a', valor: 'Outra' } }] })).registro;
  const cp = await pedir('POST', `formularios/${fq.id}/publicar`, { versao: fq.versao });
  ok(cp.status === 422 && /“B” só aparece quando “A” for “Outra”/.test(cp.j.erro), 'condição sem a opção impede publicar, com o porquê');

  // automático do link de cliente: projeto e cliente
  let fa = (await chamar('POST', 'formularios', { nome: 'Vistoria', slug: 'vistoria', acesso: 'cliente', campos: [
    { id: 'proj', tipo: 'automatico', rotulo: 'Projeto', fonte: 'projeto' }, { id: 'cli', tipo: 'automatico', rotulo: 'Cliente', fonte: 'cliente' },
    { id: 'ok', tipo: 'marcar', rotulo: 'Tudo certo' }] })).registro;
  fa = (await chamar('POST', `formularios/${fa.id}/publicar`, { versao: fa.versao })).registro;
  const pj = (await chamar('POST', 'projetos', { nome: 'Casa Aurora', codigo: 'OA-2024-009' }, 'projetos')).registro;
  const la = await chamar('POST', `formularios/${fa.id}/links`, { alvo_id: pj.id, destinatario_nome: 'Lia Moura' });
  const tka = la.url.split('/r/#')[1];
  ok((await pub(`formularios/link/${tka}`, null, 'GET')).j.automaticos.proj === 'Casa Aurora', 'o cliente vê o nome do projeto');
  await pub(`formularios/link/${tka}`, { enviar: true, dados: { ok: true } });
  const da = (await chamar('GET', `formularios/${fa.id}/respostas`)).itens[0].dados;
  ok(da.proj === 'Casa Aurora' && da.cli === 'Lia Moura', 'resposta guarda projeto e cliente');
}
const redir = htmlRedirecionar('candidatura-2027');
ok(redir.includes("location.replace('/candidatura-2027/' + location.search)") && redir.includes('noindex'), 'endereço antigo leva ao novo, com os parâmetros');

const casca = htmlCasca('candidatura', { titulo: 'Trabalhe <no> Odisse', descricao: 'Linha 1\nLinha "2"' });
ok(casca.includes('<title>Trabalhe &lt;no&gt; Odisse · Odisse</title>') && casca.includes('Linha 1 Linha &quot;2&quot;') && casca.includes('data-slug="candidatura"'), 'casca da página: título e descrição escapados');
// condição "todas" (e) com caixas de marcar; "qualquer uma" (ou) é o padrão
{
  const cs = JSON.parse(validarCampos([
    { id: 'usos', tipo: 'marcar', rotulo: 'Usos', opcoes: ['Morar', 'Trabalhar', 'Alugar'] },
    { id: 'misto', tipo: 'texto', rotulo: 'Misto', obrig: true, se: { campo: 'usos', valor: ['Morar', 'Trabalhar'], todas: true } },
    { id: 'algum', tipo: 'texto', rotulo: 'Algum', obrig: true, se: { campo: 'usos', valor: ['Morar', 'Trabalhar'] } },
  ]));
  ok(cs[1].se.todas === true && !cs[2].se.todas, 'condição guarda "todas" só quando pedido');
  const falta = (dados) => { try { validarDados(cs, dados, { final: true }); return []; } catch (e) { return e.message; } };
  ok(!String(falta({ usos: ['Morar'], algum: 'x' })).includes('Misto'), '"todas": uma opção só não mostra a pergunta');
  ok(String(falta({ usos: ['Morar', 'Trabalhar'], algum: 'x' })).includes('Misto'), '"todas": com as duas marcadas, a pergunta aparece e é exigida');
  ok(String(falta({ usos: ['Trabalhar'] })).includes('Algum'), '"qualquer uma": uma opção basta');
  const esc = JSON.parse(validarCampos([
    { id: 'a', tipo: 'escolha', rotulo: 'A', opcoes: ['X', 'Y'] },
    { id: 'b', tipo: 'texto', rotulo: 'B', se: { campo: 'a', valor: ['X', 'Y'], todas: true } }]));
  ok(!esc[1].se.todas, 'escolha (uma resposta) não aceita "todas"');
}
// prévia do rascunho: link assinado de 1 h, mostra o rascunho (não o publicado) e não recebe respostas
{
  const fp = (await chamar('POST', 'formularios', { nome: 'Prévia', slug: 'previa-teste', acesso: 'publico',
    campos: [{ id: 'nome', tipo: 'texto', rotulo: 'Nome' }, { id: 'proj', tipo: 'automatico', rotulo: 'Projeto', fonte: 'projeto' }] })).registro;
  ok((await pedir('POST', 'formularios', { nome: 'Y', slug: 'previa', campos: [] })).status === 422, '"previa" é endereço reservado');
  const pv = await chamar('POST', `formularios/${fp.id}/previa`, {});
  ok(pv.url.includes('/previa/#') && pv.token.startsWith(fp.id + '.'), 'link de prévia com o token depois do #');
  const vista = await pub(`formularios/previa/${pv.token}`, null, 'GET');
  ok(vista.status === 200 && vista.j.formulario.campos.length === 2 && vista.j.previa && vista.j.automaticos.proj === 'Casa Exemplo', 'prévia mostra o rascunho nunca publicado, com exemplos do estúdio');
  const [id, exp, sig] = pv.token.split('.');
  ok((await pub(`formularios/previa/${id}.${exp}.${sig.slice(0, -2)}xx`, null, 'GET')).status === 404, 'prévia com assinatura errada não abre');
  ok((await pub(`formularios/previa/${id}.${Number(exp) + 10}.${sig}`, null, 'GET')).status === 404, 'prévia com prazo mexido não abre');
  ok((await pub(`formularios/previa/${pv.token}`, { dados: {} }, 'POST')).status === 405, 'prévia não recebe respostas');
  const velho = (await import('../dados/formularios.js')).criarPrevia;
  const antigo = await velho(env, fp.id, Date.now() - 2 * 3600e3);
  ok((await pub(`formularios/previa/${antigo.token}`, null, 'GET')).status === 410, 'prévia vencida avisa que expirou');
}
// respostas incompletas: salva aos poucos só com a chave ligada; lista, onde param e a saída em 30 dias
{
  const CS = [{ id: 'nome', tipo: 'texto', rotulo: 'Nome', formato: 'nome', obrig: true }, { id: 'email', tipo: 'email', rotulo: 'E-mail', obrig: true },
    { id: 'area', tipo: 'numero', rotulo: 'Área', obrig: true }];
  let fi = (await chamar('POST', 'formularios', { nome: 'Incompletas', slug: 'incompletas', acesso: 'publico', campos: CS })).registro;
  fi = (await chamar('POST', `formularios/${fi.id}/publicar`, { versao: fi.versao })).registro;
  fi = (await chamar('PATCH', `formularios/${fi.id}`, { versao: fi.versao, aberto: 1 })).registro;
  const base = 'formularios/publico/incompletas/respostas';
  const r1 = (await pub(base, { enviar: false })).j;
  ok((await pub(`${base}/${r1.id}/salvar`, { chave: r1.chave, dados: { nome: 'ana' } })).status === 403, 'sem a chave ligada, não salva aos poucos');
  ok((await pub('formularios/publico/incompletas', null, 'GET')).j.incompletas === false, 'a página sabe que não salva');
  fi = (await chamar('PATCH', `formularios/${fi.id}`, { versao: fi.versao, registrar_incompletas: 1 })).registro;
  ok((await pub('formularios/publico/incompletas', null, 'GET')).j.incompletas === true, 'ligado: a página salva aos poucos');
  ok((await pub(`${base}/${r1.id}/salvar`, { chave: 'errada', dados: { nome: 'ana' } })).status === 404, 'salvar exige a chave do rascunho');
  const sv = await pub(`${base}/${r1.id}/salvar`, { chave: r1.chave, dados: { nome: 'ana souza', email: 'ana@' } });
  ok(sv.status === 200, 'salva o que foi digitado, mesmo com e-mail incompleto');
  const r2 = (await pub(base, { enviar: false })).j;
  await pub(`${base}/${r2.id}/salvar`, { chave: r2.chave, dados: { nome: 'Bia' } });
  const r3 = (await pub(base, { enviar: false })).j; // abriu e não preencheu nada: não conta
  await pub(base, { dados: { nome: 'Caio', email: 'caio@x.com', area: '120' } });
  // ainda não passou meia hora: nada é incompleta
  ok((await chamar('GET', `formularios/${fi.id}/respostas?estado=incompleta`)).itens.length === 0, 'rascunho recente ainda não é incompleta');
  await env.DB.prepare(`UPDATE respostas SET atualizado_em = ? WHERE id IN (?, ?, ?)`).bind(new Date(Date.now() - 40 * 60e3).toISOString(), r1.id, r2.id, r3.id).run();
  const inc = await chamar('GET', `formularios/${fi.id}/respostas?estado=incompleta`);
  ok(inc.itens.length === 2 && inc.itens.some((x) => x.titulo === 'Ana Souza'), 'incompletas: as paradas com algo preenchido, com o nome');
  ok((await chamar('GET', `formularios/${fi.id}/painel`)).incompletas === 2, 'painel conta as incompletas');
  const ab = await chamar('GET', `formularios/${fi.id}/abandono`);
  ok(ab.comecaram === 3 && ab.enviaram === 1 && ab.perguntas.map((x) => x.chegaram).join() === '3,2,1', 'onde param: 3 no nome, 2 no e-mail, 1 na área');
  // 30 dias depois da última mudança: sai e os dados são apagados
  await rotina(env, new Date(Date.now() + 3 * 864e5));
  ok((await chamar('GET', `formularios/${fi.id}/respostas?estado=incompleta`)).itens.length === 2, 'ligado: a incompleta fica mais que 48 h');
  await rotina(env, new Date(Date.now() + 31 * 864e5));
  const apagada = await env.DB.prepare('SELECT dados, titulo, arquivado_em FROM respostas WHERE id = ?').bind(r1.id).first();
  ok(apagada.arquivado_em && apagada.dados === '{}' && apagada.titulo === null, 'depois de 30 dias a incompleta sai com os dados apagados');
}
// ---- tabela com linhas prontas e respostas em páginas
{
  const colunas = [{ id: 'amb', rotulo: 'Ambiente', tipo: 'texto', obrig: true }, { id: 'qtd', rotulo: 'Pontos', tipo: 'numero', obrig: true }];
  ok((await pedir('POST', 'formularios', { nome: 'Rep', slug: 'rep', campos: [{ id: 't', tipo: 'tabela', rotulo: 'T', colunas, linhas: ['Sala', 'Sala'] }] })).status === 422, 'linhas prontas repetidas não passam');
  let fl = (await chamar('POST', 'formularios', { nome: 'Pontos', slug: 'pontos', campos: [
    { id: 'nome', tipo: 'texto', rotulo: 'Nome', obrig: true },
    { id: 'pts', tipo: 'tabela', rotulo: 'Pontos de luz', colunas, linhas: [' Sala ', 'Cozinha', ''], max: 1 },
    { id: 'fixa', tipo: 'tabela', rotulo: 'Fixa', colunas, linhas: ['Quarto', 'Banho'], obrig: true },
    { id: 'gente', tipo: 'pessoas', rotulo: 'Gente', linhas: ['x'] },
  ] })).registro;
  const cs = JSON.parse(fl.campos);
  const pts = cs.find((c) => c.id === 'pts');
  ok(pts.linhas.join() === 'Sala,Cozinha' && pts.max === 2 && !pts.acrescentar, 'linhas prontas limpas; o máximo cobre as prontas');
  ok(!cs.find((c) => c.id === 'gente').linhas, 'lista de pessoas não tem linhas prontas');
  fl = (await chamar('PATCH', `formularios/${fl.id}`, { versao: fl.versao, campos: cs.map((c) => (c.id === 'pts' ? { ...c, acrescentar: true, max: 3 } : c)) })).registro;
  fl = (await chamar('POST', `formularios/${fl.id}/publicar`, { versao: fl.versao })).registro;
  fl = (await chamar('PATCH', `formularios/${fl.id}`, { versao: fl.versao, aberto: 1 })).registro;
  const falta = await pub('formularios/publico/pontos/respostas', { dados: { nome: 'Ana', fixa: [{ amb: 'Quarto', qtd: '2' }] } });
  ok(falta.status === 422 && /Fixa: Banho: falta Pontos/.test(falta.j.erro), 'obrigatória: toda linha pronta precisa das colunas obrigatórias');
  const env1 = await pub('formularios/publico/pontos/respostas', { dados: { nome: 'Ana',
    pts: [{ amb: 'Varanda', qtd: '1' }, { amb: 'Cozinha', qtd: '3' }, { amb: 'Sala', qtd: '' }],
    fixa: [{ amb: 'Banho', qtd: '1' }, { amb: 'Quarto', qtd: '2' }, { amb: 'Garagem', qtd: '9' }] } });
  ok(env1.j.estado === 'enviada', 'envio com linhas prontas');
  const dl = (await chamar('GET', `formularios/${fl.id}/respostas`)).itens[0].dados;
  ok(dl.pts.map((l) => `${l.amb}:${l.qtd}`).join() === 'Cozinha:3,Varanda:1', 'pronta em branco some; acrescentada vem depois das prontas');
  ok(dl.fixa.map((l) => l.amb).join() === 'Quarto,Banho', 'na ordem do formulário; sem acrescentar, linha de fora é ignorada');

  // mais de uma página de respostas
  for (let i = 0; i < 4; i++) await pub('formularios/publico/pontos/respostas', { dados: { nome: `P${i}`, fixa: [{ amb: 'Quarto', qtd: '1' }, { amb: 'Banho', qtd: '1' }] } });
  const p1 = await chamar('GET', `formularios/${fl.id}/respostas?limite=2`);
  const p3 = await chamar('GET', `formularios/${fl.id}/respostas?limite=2&de=4`);
  ok(p1.itens.length === 2 && p1.proximo === 2 && p3.itens.length === 1 && p3.proximo === null, 'respostas em páginas, com o próximo');
}
// ---- medição (0037): GA4 e conversão do Google Ads na página pública
{
  let fm = (await chamar('POST', 'formularios', { nome: 'Med', slug: 'med', campos: [{ id: 'nome', tipo: 'texto', rotulo: 'Nome' }] })).registro;
  ok((await pedir('PATCH', `formularios/${fm.id}`, { versao: fm.versao, medicao_ga4: 'UA-123' })).status === 422, 'GA4 só aceita G-…');
  ok((await pedir('PATCH', `formularios/${fm.id}`, { versao: fm.versao, medicao_ads: 'AW-123' })).status === 422, 'Ads pede o send_to com rótulo');
  fm = (await chamar('PATCH', `formularios/${fm.id}`, { versao: fm.versao, medicao_ga4: ' g-7lphdftz5t ', medicao_ads: 'AW-18312358206/hmLlCNLg29IcEL7SgZxE' })).registro;
  ok(fm.medicao_ga4 === 'G-7LPHDFTZ5T', 'GA4 limpo e em maiúsculas');
  fm = (await chamar('POST', `formularios/${fm.id}/publicar`, { versao: fm.versao })).registro;
  fm = (await chamar('PATCH', `formularios/${fm.id}`, { versao: fm.versao, aberto: 1 })).registro;
  const pg = (await pub('formularios/publico/med', null, 'GET')).j;
  ok(pg.formulario.medicao.ga4 === 'G-7LPHDFTZ5T' && pg.formulario.medicao.ads.startsWith('AW-18312358206/'), 'a página recebe a medição');
  const pv = (await chamar('POST', `formularios/${fm.id}/previa`, {}));
  const tk = pv.url.split('#')[1];
  ok(!(await pub(`formularios/previa/${tk}`, null, 'GET')).j.formulario.medicao, 'a prévia não leva a medição');
  fm = (await chamar('PATCH', `formularios/${fm.id}`, { versao: fm.versao, medicao_ga4: '', medicao_ads: null })).registro;
  ok(!(await pub('formularios/publico/med', null, 'GET')).j.formulario.medicao, 'vazio: nada vai para a página');
}
// ---- funil e PDF no cartão (0038)
{
  let ff = (await chamar('POST', 'formularios', { nome: 'Pedido residencial', slug: 'pedido-res', nucleo: 'arquitetos', campos: [
    { id: 'nome', tipo: 'texto', rotulo: 'Qual o seu nome?', obrig: true },
    { id: 'email', tipo: 'email', rotulo: 'E-mail' },
    { id: 'zap', tipo: 'telefone', rotulo: 'WhatsApp' },
    { id: 'onde', tipo: 'texto', rotulo: 'Onde fica?' },
  ] })).registro;
  ok((await pedir('PATCH', `formularios/${ff.id}`, { versao: ff.versao, funil_campos: { nome: 'Nome Ruim' } })).status === 422, 'perguntas do contato conferidas');
  ff = (await chamar('PATCH', `formularios/${ff.id}`, { versao: ff.versao, funil_cria: 'oportunidade', funil_servico: ' Projeto  residencial ' })).registro;
  ok(ff.funil_servico === 'Projeto residencial' && ff.funil_quando === 'ficha', 'serviço limpo; padrão pela ficha');
  ff = (await chamar('POST', `formularios/${ff.id}/publicar`, { versao: ff.versao })).registro;
  ff = (await chamar('PATCH', `formularios/${ff.id}`, { versao: ff.versao, aberto: 1 })).registro;
  const r1 = (await pub('formularios/publico/pedido-res/respostas', { dados: { nome: 'maria silva', email: 'maria@x.com', zap: '83 99999 0000', onde: 'Cabedelo' }, origem: 'lp-residencial' })).j;
  const prev = await chamar('GET', `respostas/${r1.id}/funil`);
  ok(!prev.pessoa && prev.contato.nome === 'Maria Silva' && prev.oportunidade.origem === 'landing_page' && prev.oportunidade.origem_detalhe === 'residencial'
    && prev.oportunidade.titulo === 'Maria Silva · Projeto residencial' && prev.oportunidade.nucleo_id === 'arquitetos', 'prévia do funil: contato novo, origem da LP, título com o serviço');
  let rr = (await chamar('GET', `formularios/${ff.id}/respostas`)).itens.find((x) => x.id === r1.id);
  const lev = await chamar('POST', `respostas/${r1.id}/funil`, { versao: rr.versao });
  const opo = await env.DB.prepare('SELECT * FROM oportunidades WHERE id = ?').bind(lev.oportunidade_id).first();
  const pes = await env.DB.prepare('SELECT * FROM pessoas WHERE id = ?').bind(lev.pessoa_id).first();
  const it = await env.DB.prepare('SELECT * FROM interacoes WHERE sobre_id = ?').bind(opo.id).first();
  ok(pes.email === 'maria@x.com' && pes.telefone === '5583999990000' && opo.cliente_id === pes.id && opo.etapa_funil === 'lead' && opo.origem === 'landing_page',
    'cria a pessoa e a oportunidade na etapa Lead');
  ok(it && /Onde fica\?: Cabedelo/.test(it.resumo) && it.resumo.includes(`/r/${r1.id}`), 'as respostas entram numa interação, com o link da ficha');
  rr = (await chamar('GET', `formularios/${ff.id}/respostas`)).itens.find((x) => x.id === r1.id);
  ok(rr.etapa_funil === 'lead' && (await pedir('POST', `respostas/${r1.id}/funil`, { versao: rr.versao })).status === 409, 'a lista mostra a etapa; não leva duas vezes');
  // mesma pessoa pelo telefone, em outro formato; modo sozinho
  ff = (await chamar('PATCH', `formularios/${ff.id}`, { versao: ff.versao, funil_quando: 'sozinho' })).registro;
  const r2 = (await pub('formularios/publico/pedido-res/respostas', { dados: { nome: 'Maria S.', zap: '(83) 99999-0000' }, origem: 'instagram' })).j;
  const d2 = await env.DB.prepare('SELECT pessoa_id, oportunidade_id FROM respostas WHERE id = ?').bind(r2.id).first();
  const o2 = await env.DB.prepare('SELECT origem FROM oportunidades WHERE id = ?').bind(d2.oportunidade_id).first();
  ok(d2.pessoa_id === lev.pessoa_id && d2.oportunidade_id && d2.oportunidade_id !== lev.oportunidade_id && o2.origem === 'instagram',
    'sozinho: ao chegar, liga ao contato que já existe (mesmo telefone) e abre a oportunidade');

  // PDF: link de cliente de um cartão do escopo
  const prj = (await chamar('POST', 'projetos', { nome: 'Casa Aurora PDF', codigo: 'OA-2026-901' }, 'projetos')).registro;
  const agora = new Date().toISOString();
  for (const [id, ord, cod] of [['esc_TESTE1', 1, 'CE-03'], ['esc_TESTE2', 2, 'CE-04']]) {
    await env.DB.prepare(`INSERT INTO escopo_cartoes (id, criado_em, atualizado_em, projeto_id, tipo, ordem, codigo, texto, fase_nome)
      VALUES (?, ?, ?, ?, 'entrega', ?, ?, 'Levantamento', 'Estudo preliminar')`).bind(id, agora, agora, prj.id, ord, cod).run();
  }
  let fc = (await chamar('POST', 'formularios', { nome: 'Levantamento', slug: 'levantamento-pdf', acesso: 'cliente', campos: [{ id: 'area', tipo: 'texto', rotulo: 'Área' }] })).registro;
  fc = (await chamar('POST', `formularios/${fc.id}/publicar`, { versao: fc.versao })).registro;
  const lk = await chamar('POST', `formularios/${fc.id}/links`, { alvo_id: 'esc_TESTE1', destinatario_nome: 'Lia Moura' });
  const tkc = lk.url.split('/r/#')[1];
  await pub(`formularios/link/${tkc}`, { enviar: true, dados: { area: '360 m²' } });
  let rc = (await chamar('GET', `formularios/${fc.id}/respostas`)).itens[0];
  const ctx0 = await chamar('GET', `respostas/${rc.id}/pdf`);
  ok(ctx0.cartao.codigo === 'CE-03' && ctx0.projeto.nome === 'Casa Aurora PDF' && ctx0.cartoes.length === 2 && ctx0.cliente === 'Lia Moura', 'contexto do PDF: cartão do link, projeto e cartões');
  const arq = (await chamar('POST', 'arquivos', { nome_original: 'CE-03.pdf', tipo_mime: 'application/pdf', categoria: 'outro', tamanho: 10 })).registro;
  ok((await pedir('POST', `respostas/${rc.id}/pdf`, { versao: rc.versao, arquivo_id: arq.id })).status === 409, 'PDF só depois de concluir');
  rc = (await chamar('POST', `respostas/${rc.id}/concluir`, { versao: rc.versao })).registro;
  const reg = await chamar('POST', `respostas/${rc.id}/pdf`, { versao: rc.versao, arquivo_id: arq.id });
  ok(reg.registro.pdf_versao === 1 && reg.pdf.id === arq.id && (await env.DB.prepare('SELECT dono_id FROM arquivos WHERE id = ?').bind(arq.id).first()).dono_id === 'esc_TESTE1',
    'o PDF fica no cartão, versão 1');
  const mv = await chamar('POST', `respostas/${rc.id}/pdf`, { versao: reg.registro.versao, cartao_id: 'esc_TESTE2' });
  ok(mv.cartao.codigo === 'CE-04' && (await env.DB.prepare('SELECT dono_id FROM arquivos WHERE id = ?').bind(arq.id).first()).dono_id === 'esc_TESTE2', 'outro cartão leva o PDF junto');
  ok((await pedir('POST', `respostas/${rc.id}/pdf`, { versao: mv.registro.versao, cartao_id: 'esc_NAOEXISTE' })).status === 422, 'cartão de fora do projeto recusado');
}
console.log('todos os testes dos formulários passaram');
