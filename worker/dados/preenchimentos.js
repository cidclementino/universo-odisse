// Preenchimentos (0045): os formulários que o próprio estúdio preenche, em Documentos. O modelo é um formulário com
// `interno` = 1, feito no mesmo construtor; cada preenchimento é uma resposta com `interna` = 1. Só a equipe (hub) chega aqui.
//
//   GET   preenchimentos                      -> { itens, modelos, equipe }
//   POST  preenchimentos { formulario_id, titulo?, projeto_id?, responsavel_id?, dados? }   -> { registro }
//   GET   preenchimentos/modelo/:frm          -> { formulario, automaticos, equipe } (para começar um, antes de existir)
//   GET   preenchimentos/:id                  -> { registro, formulario, automaticos, arquivos, equipe }
//   PATCH preenchimentos/:id { versao, … }    -> salva como está, sem exigir obrigatórias (só enquanto não finalizado)
//   PUT   preenchimentos/:id/arquivos/:campo?nome=   (corpo binário)
//   POST  preenchimentos/:id/finalizar { versao, dados }   -> confere tudo e trava
//   POST  preenchimentos/:id/reabrir { versao }            -> o PDF anterior fica guardado; finalizar de novo gera outro
//   POST  preenchimentos/:id/arquivar { versao }
//   GET   preenchimentos/:id/pdf              -> o que o PDF mostra
//   POST  preenchimentos/:id/pdf { versao, arquivo_id }    -> guarda o PDF (no projeto, se houver) e manda o e-mail com ele
//
// O e-mail vai para quem está em Configurações › Avisos do modelo, como nos outros formulários. Sai junto com o PDF; se o PDF não
// chegar, a rotina diária avisa sem ele.

import { ErroApi } from './regras.js';
import { agoraISO } from './util.js';
import { validarDados, automaticos, andamento, publicacaoDe, arquivosDaResposta, arquivarSoltos, inserirResposta, atualizarResposta,
  receberArquivo, contextoPdf, respostaParaEquipe, paraPagina, textoDasRespostas, emailsDe, despachar, urlPreenchimento } from './formularios.js';

const lerJson = (s, padrao) => { try { return s ? JSON.parse(s) : padrao; } catch { return padrao; } };
const MAX_ANEXO = 15 * 1048576; // o limite do serviço de envio é maior, mas muita caixa de entrada recusa acima disso

const equipeAtiva = async (env) => (await env.DB.prepare(`SELECT e.id, COALESCE(e.nome_assinatura, p.nome) AS nome FROM equipe e
  JOIN pessoas p ON p.id = e.pessoa_id WHERE e.ativo = 1 AND e.arquivado_em IS NULL ORDER BY e.ordem, e.criado_em`).all()).results;

async function lista(env) {
  const { results } = await env.DB.prepare(`SELECT r.id, r.titulo, r.estado, r.versao, r.formulario_id, r.publicacao, r.projeto_id, r.responsavel_id,
      r.enviada_em, r.atualizado_em, r.pdf_arquivo_id, r.dados, f.nome AS formulario, COALESCE(j.nome, j.codigo) AS projeto,
      COALESCE(e.nome_assinatura, p.nome) AS responsavel
    FROM respostas r JOIN formularios f ON f.id = r.formulario_id LEFT JOIN projetos j ON j.id = r.projeto_id
    LEFT JOIN equipe e ON e.id = r.responsavel_id LEFT JOIN pessoas p ON p.id = e.pessoa_id
    WHERE r.interna = 1 AND r.arquivado_em IS NULL ORDER BY r.atualizado_em DESC LIMIT 500`).all();
  const retratos = new Map();
  for (const r of results) {
    const k = `${r.formulario_id}:${r.publicacao}`;
    if (!retratos.has(k)) retratos.set(k, (await publicacaoDe(env, { id: r.formulario_id }, r.publicacao)).dados.campos);
  }
  const { results: modelos } = await env.DB.prepare(`SELECT id, nome FROM formularios WHERE interno = 1 AND arquivado_em IS NULL
    AND publicado_numero IS NOT NULL ORDER BY nome`).all();
  return {
    itens: results.map(({ dados, ...r }) => ({ ...r, ...andamento(retratos.get(`${r.formulario_id}:${r.publicacao}`), lerJson(dados, {})) })),
    modelos,
  };
}

async function modeloInterno(env, id) {
  const f = await env.DB.prepare('SELECT * FROM formularios WHERE id = ? AND interno = 1').bind(String(id || '')).first();
  if (!f) throw new ErroApi(404, 'formulário não encontrado');
  if (f.arquivado_em) throw new ErroApi(409, 'este formulário foi arquivado');
  if (!f.publicado_numero) throw new ErroApi(422, 'publique o formulário antes de preencher');
  return f;
}

// nome, projeto e quem preenche: o que vier no corpo, conferido
async function identificacao(env, corpo) {
  const v = {};
  if ('titulo' in corpo) v.titulo = String(corpo.titulo ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) || null;
  for (const [k, tabela, rotulo] of [['projeto_id', 'projetos', 'Projeto'], ['responsavel_id', 'equipe', 'Quem preenche']]) {
    if (!(k in corpo)) continue;
    v[k] = corpo[k] ? String(corpo[k]) : null;
    if (v[k] && !(await env.DB.prepare(`SELECT 1 FROM ${tabela} WHERE id = ?`).bind(v[k]).first())) throw new ErroApi(422, `${rotulo}: não encontrado`);
  }
  return v;
}

const linkDo = (r) => ({ alvo_id: r.projeto_id || null }); // para o “Dado do estúdio”: projeto e data

async function avisar(env, f, pub, r, ctx, arq) {
  const para = emailsDe(f.avisar_emails);
  if (r.avisado_em || !para.length || f.avisar_quando === 'nunca') {
    if (!r.avisado_em) await env.DB.prepare('UPDATE respostas SET avisado_em = ? WHERE id = ?').bind(agoraISO(), r.id).run();
    return { enviados: [], falhas: [], sem_destino: !para.length };
  }
  if (f.avisar_quando === 'diario') return { enviados: [], falhas: [], no_resumo: true };
  let anexos;
  if (arq.tamanho <= MAX_ANEXO) {
    const obj = await env.ARQUIVOS?.get(`arq/${arq.id}`);
    if (obj) anexos = [{ nome: arq.nome_original, conteudo: await new Response(obj.body).arrayBuffer() }];
  }
  const nome = r.titulo || f.nome;
  const res = await despachar(env, [{
    tipo: 'equipe', para, chave: 'equipe', anexos,
    assunto: `${(r.pdf_versao || 1) > 1 ? 'Formulário alterado' : 'Formulário finalizado'} · ${f.nome} · ${nome}`,
    texto: [`"${nome}" foi finalizado.`, ctx.projeto ? `Projeto: ${ctx.projeto.nome}` : null, ctx.responsavel ? `Quem preencheu: ${ctx.responsavel}` : null,
      anexos ? 'O PDF está em anexo.' : 'O PDF está no Universo.', '', textoDasRespostas(pub.dados.campos, lerJson(r.dados, {}), await arquivosDaResposta(env, r.id)), '',
      `Abrir no Universo: ${urlPreenchimento(r.id)}`].filter((x) => x !== null).join('\n'),
  }]);
  if (res.enviados.length) await env.DB.prepare('UPDATE respostas SET avisado_em = ? WHERE id = ?').bind(agoraISO(), r.id).run();
  return res;
}

export async function rotasPreenchimentos(env, ferramenta, m, partes, corpo, url, request, aux) {
  const [, id, acao, campo] = partes;
  aux.exigir('respostas', ferramenta, m === 'GET' ? 'L' : 'E');
  corpo ||= {};

  if (!id && m === 'GET') return lista(env);
  if (!id && m === 'POST') {
    const f = await modeloInterno(env, corpo.formulario_id);
    const pub = await publicacaoDe(env, f);
    const r = await inserirResposta(env, ferramenta, { formulario_id: f.id, publicacao: pub.numero, interna: 1, ...(await identificacao(env, corpo)),
      dados: JSON.stringify(validarDados(pub.dados.campos, corpo.dados, { final: false })) });
    return { registro: respostaParaEquipe(r), criado: true };
  }
  if (id === 'modelo' && m === 'GET') {
    const f = await modeloInterno(env, acao);
    const pub = await publicacaoDe(env, f);
    return { formulario: { id: f.id, nome: f.nome, ...paraPagina(f, pub) }, automaticos: await automaticos(env, pub.dados.campos, null), equipe: await equipeAtiva(env) };
  }

  const r = await env.DB.prepare('SELECT * FROM respostas WHERE id = ? AND interna = 1').bind(String(id)).first();
  if (!r || r.arquivado_em) throw new ErroApi(404, 'não encontrado');
  const f = await env.DB.prepare('SELECT * FROM formularios WHERE id = ?').bind(r.formulario_id).first();
  const pub = await publicacaoDe(env, f, r.publicacao);
  const campos = pub.dados.campos;

  if (!acao && m === 'GET') {
    const equipe = await equipeAtiva(env);
    // quem preencheu e já saiu da equipe continua aparecendo neste
    if (r.responsavel_id && !equipe.some((e) => e.id === r.responsavel_id)) {
      const e = await env.DB.prepare('SELECT e.id, COALESCE(e.nome_assinatura, p.nome) AS nome FROM equipe e JOIN pessoas p ON p.id = e.pessoa_id WHERE e.id = ?').bind(r.responsavel_id).first();
      if (e) equipe.push(e);
    }
    return { registro: respostaParaEquipe(r), formulario: { id: f.id, nome: f.nome, ...paraPagina(f, pub) }, equipe,
      automaticos: await automaticos(env, campos, linkDo(r)), arquivos: await arquivosDaResposta(env, r.id), avisa: emailsDe(f.avisar_emails).length };
  }
  if (acao === 'pdf' && m === 'GET') return contextoPdf(env, r);

  const aberto = () => { if (r.estado !== 'rascunho') throw new ErroApi(409, 'finalizado', { detalhe: 'reabra para alterar' }); };
  if (acao === 'arquivos' && campo && m === 'PUT') { aberto(); return receberArquivo(env, ferramenta, pub, r, campo, url, request, aux); }

  if (Number(corpo.versao) !== r.versao) throw new ErroApi(409, 'conflito', { registro: respostaParaEquipe(r) });
  if (!acao && m === 'PATCH') {
    aberto();
    const v = await identificacao(env, corpo);
    if ('dados' in corpo) v.dados = JSON.stringify(validarDados(campos, corpo.dados, { final: false }));
    return { registro: respostaParaEquipe(Object.keys(v).length ? await atualizarResposta(env, ferramenta, r, v, 'salvar') : r) };
  }
  if (m !== 'POST') throw new ErroApi(405, 'método não aceito');
  if (acao === 'finalizar') {
    aberto();
    const v = await identificacao(env, corpo);
    const ids = new Set((await arquivosDaResposta(env, r.id)).map((a) => a.id));
    const dados = { ...validarDados(campos, corpo.dados ?? lerJson(r.dados, {}), { final: true, arquivosDa: ids }), ...(await automaticos(env, campos, linkDo({ ...r, ...v }))) };
    const agora = agoraISO();
    const nova = await atualizarResposta(env, ferramenta, r, { ...v, dados: JSON.stringify(dados), estado: 'enviada', enviada_em: agora, lida_em: agora, avisado_em: null }, 'finalizar');
    await arquivarSoltos(env, ids, dados);
    return { registro: respostaParaEquipe(nova) };
  }
  if (acao === 'reabrir') {
    if (r.estado === 'rascunho') throw new ErroApi(409, 'este formulário já está aberto');
    return { registro: respostaParaEquipe(await atualizarResposta(env, ferramenta, r, { estado: 'rascunho', enviada_em: null, pdf_arquivo_id: null }, 'reabrir')) };
  }
  if (acao === 'arquivar') {
    return { registro: respostaParaEquipe(await atualizarResposta(env, ferramenta, r, { arquivado_em: agoraISO() }, 'arquivar')) };
  }
  if (acao === 'pdf') {
    if (r.estado !== 'enviada') throw new ErroApi(409, 'finalize antes de gerar o PDF');
    const arq = await env.DB.prepare('SELECT * FROM arquivos WHERE id = ? AND arquivado_em IS NULL').bind(String(corpo.arquivo_id || '')).first();
    if (!arq || arq.tipo_mime !== 'application/pdf' || arq.dono_id !== r.id) throw new ErroApi(422, 'PDF não encontrado');
    await env.DB.prepare('UPDATE arquivos SET dono_id = ?, visivel_cliente = 0, atualizado_em = ? WHERE id = ?').bind(r.projeto_id || r.id, agoraISO(), arq.id).run();
    const nova = await atualizarResposta(env, ferramenta, r, { pdf_arquivo_id: arq.id, pdf_versao: (r.pdf_versao || 0) + 1 }, 'pdf');
    const ctx = await contextoPdf(env, nova);
    return { registro: respostaParaEquipe(nova), ...ctx, aviso: await avisar(env, f, pub, nova, ctx, arq) };
  }
  throw new ErroApi(404, 'rota não encontrada');
}
