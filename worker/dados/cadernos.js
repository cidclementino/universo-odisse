// Cadernos (0044) e o funil: ligar um caderno a um contato que já existe, ou criar o contato (e a oportunidade) a partir dele.
//
//   GET  cadernos/:id/funil[?pessoa=pes_…]  -> { contato, pessoa, oportunidade, abertas }
//          contato = o que veio do Radar e ainda não está no funil; com ?pessoa, a leitura é dela, sem gravar nada
//   POST cadernos/:id/funil { versao, pessoa_id | nova: { nome, empresa, whatsapp, telefone, email, instagram }, confirmar_novo,
//          oportunidade: null | 'opo_…' | { titulo } }
//          409 possivel_duplicado { candidatos } se já houver alguém com o mesmo telefone, e-mail ou nome
// Desligar é um PATCH comum: { pessoa_id: null, oportunidade_id: null }.
//
// Mesmas regras do resto do Universo: o corretor do Radar é o titular da oportunidade e a imobiliária entra como organização
// ligada a ele; fora do Radar, com organização, ela é a titular (como em vendas/crm.html).

import { ErroApi } from './regras.js';
import { normalizar } from './util.js';
import { pessoaParecida } from './formularios.js';

const PESSOA = 'id, nome, email, telefone, whatsapp, instagram, arquivado_em';
const lerPessoa = (env, id) => (id ? env.DB.prepare(`SELECT ${PESSOA},
  (SELECT g.nome FROM atuacoes a JOIN organizacoes g ON g.id = a.organizacao_id WHERE a.pessoa_id = pessoas.id AND a.arquivado_em IS NULL
     AND a.ate IS NULL AND g.arquivado_em IS NULL ORDER BY a.principal DESC, a.criado_em LIMIT 1) AS organizacao
  FROM pessoas WHERE id = ?`).bind(id).first() : null);
const abertasDe = async (env, id) => (await env.DB.prepare(`SELECT id, titulo, etapa_funil FROM oportunidades WHERE arquivado_em IS NULL
  AND (cliente_id = ?1 OR contato_pessoa_id = ?1) AND etapa_funil NOT IN ('ganha', 'perdida') ORDER BY atualizado_em DESC LIMIT 10`).bind(id).all()).results;
const lerContato = (c) => { try { return (typeof c.contato === 'string' ? JSON.parse(c.contato) : c.contato) || null; } catch { return null; } };
const linha = (t) => String(t || '').replace(/\s+/g, ' ').trim();

async function situacao(env, c, pedida) {
  const contato = lerContato(c);
  const id = pedida || c.pessoa_id;
  const pessoa = await lerPessoa(env, id);
  if (pedida && (!pessoa || pessoa.arquivado_em)) throw new ErroApi(404, 'contato não encontrado');
  const oportunidade = c.oportunidade_id && !pedida
    ? await env.DB.prepare('SELECT id, titulo, etapa_funil FROM oportunidades WHERE id = ?').bind(c.oportunidade_id).first() : null;
  const parecida = !id && contato ? await pessoaParecida(env, contato.email, contato.whatsapp || contato.telefone) : null;
  return { contato, pessoa, oportunidade, abertas: pessoa && !oportunidade ? await abertasDe(env, pessoa.id) : [], parecida };
}

async function organizacaoDe(env, ferramenta, nome, aux) {
  const ja = await env.DB.prepare("SELECT registro_id AS id FROM busca WHERE tabela = 'organizacoes' AND chave = ? AND arquivado = 0 LIMIT 1").bind(normalizar(nome)).first();
  return ja?.id || (await aux.criar(env, ferramenta, 'organizacoes', { nome, confirmar_novo: true }, { semPermissao: true })).registro.id;
}

async function levar(env, ferramenta, c, corpo, aux) {
  if (Number(corpo?.versao) !== c.versao) throw new ErroApi(409, 'conflito', { registro: c });
  if (c.arquivado_em) throw new ErroApi(409, 'registro arquivado: restaure antes de editar');
  if (c.roteiro) throw new ErroApi(422, 'um roteiro não vai ao funil: comece um caderno a partir dele');
  const contato = lerContato(c), doRadar = !!contato?.radar_id;
  // confere tudo antes de gravar qualquer coisa
  const o = corpo.oportunidade ?? null;
  if (typeof o === 'string') {
    const x = await env.DB.prepare('SELECT id FROM oportunidades WHERE id = ? AND arquivado_em IS NULL').bind(o).first();
    if (!x) throw new ErroApi(422, 'oportunidade não encontrada');
  } else if (o && !linha(o.titulo)) throw new ErroApi(422, 'Título da oportunidade: obrigatório');
  let pessoaId = corpo.pessoa_id || null, orgId = null;
  if (pessoaId) {
    const p = await lerPessoa(env, pessoaId);
    if (!p || p.arquivado_em) throw new ErroApi(422, 'contato não encontrado');
  } else {
    const n = corpo.nova || {}, empresa = linha(n.empresa);
    const campos = { nome: linha(n.nome), email: n.email || null, whatsapp: n.whatsapp || null, telefone: n.telefone || n.whatsapp || null, instagram: n.instagram || null };
    aux.validar('pessoas', campos);
    if (!corpo.confirmar_novo) {
      const p = await pessoaParecida(env, campos.email, campos.telefone);
      if (p) throw new ErroApi(409, 'possivel_duplicado', { candidatos: [{ registro: p }] });
    }
    pessoaId = (await aux.criar(env, ferramenta, 'pessoas', { ...campos, confirmar_novo: !!corpo.confirmar_novo }, { semPermissao: true })).registro.id;
    if (empresa && normalizar(empresa) !== normalizar(campos.nome)) {
      orgId = await organizacaoDe(env, ferramenta, empresa, aux);
      await aux.criar(env, ferramenta, 'atuacoes', { pessoa_id: pessoaId, organizacao_id: orgId, papel: doRadar ? 'corretor' : 'contato' }, { semPermissao: true });
    }
  }
  let opoId = typeof o === 'string' ? o : null;
  if (o && !opoId) {
    opoId = (await aux.criar(env, ferramenta, 'oportunidades', {
      titulo: linha(o.titulo).slice(0, 160), cliente_id: doRadar ? pessoaId : orgId || pessoaId, contato_pessoa_id: pessoaId, nucleo_id: 'arquitetos', etapa_funil: 'lead',
      origem: doRadar ? 'radar' : null, origem_detalhe: doRadar ? 'corretor' : null, observacoes: `Aberta pelo caderno “${linha(c.titulo) || 'Sem título'}”.`,
    }, { semPermissao: true })).registro.id;
  }
  const nova = await aux.gravar(env, ferramenta, 'cadernos', c, { pessoa_id: pessoaId, oportunidade_id: opoId, contato: null }, 'alterar');
  return { registro: nova, ...(await situacao(env, nova)) };
}

export async function rotasCadernos(env, ferramenta, m, partes, corpo, url, aux) {
  const [, id, acao] = partes;
  if (acao !== 'funil') return undefined;
  aux.exigir('cadernos', ferramenta, m === 'GET' ? 'L' : 'E');
  const c = await env.DB.prepare('SELECT * FROM cadernos WHERE id = ?').bind(id).first();
  if (!c) throw new ErroApi(404, 'não encontrado');
  if (m === 'GET') return situacao(env, c, url.searchParams.get('pessoa'));
  if (m === 'POST') return levar(env, ferramenta, c, corpo || {}, aux);
  throw new ErroApi(405, 'método não aceito');
}
