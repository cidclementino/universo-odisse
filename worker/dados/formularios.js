// Formulários (0033): o substituto do Zite. Ver o cabeçalho de dados/migracoes/0033_formularios.sql.
//
// Equipe (hub, senha da equipe) — além das rotas comuns (formularios, formularios-links, respostas):
//   GET  formularios/novidades                  -> { itens: [{ formulario_id, nome, novas }] } respostas não lidas (Início)
//   POST formularios/:id/excluir { versao, confirmar? }  -> apaga de vez, com respostas e arquivos; com respostas, confirmar = o nome
//   GET  formularios/:id/painel                 -> { formulario, pendente, publicacao, contagem, links }
//   POST formularios/:id/publicar               -> retrato numerado; 409 sem_mudanca
//   POST formularios/:id/previa                 -> { token, url, expira_em } link de prévia do rascunho (1 h)
//   GET  formularios/:id/abandono?dias=30        -> { comecaram, enviaram, perguntas: [{ id, rotulo, chegaram }] } onde as pessoas param
//   GET  formularios/:id/respostas?estado=incompleta   -> rascunhos parados há mais de 30 min, com algo preenchido
//   GET  formularios/:id/respostas?estado=&de=&limite=   -> respostas com os dados (lista da tela)
//   POST formularios/:id/links { alvo_id?, destinatario_nome?, destinatario_email?, expira_em?, enviar_convite? }
//                                               -> { registro, url } link privado (só formulários de cliente)
//   GET  formularios-links/:id/url              -> { url } (para copiar de novo)
//   POST respostas/:id/lida
//   POST respostas/:id/reabrir { versao, pedido }   -> pede ajuste ao cliente (e-mail com o link)
//   POST respostas/:id/concluir { versao }
//
// Página pública (ferramenta 'formularios', Worker formularios-odisse; o hub também pode, para a prévia):
//   GET  formularios/publico/:slug                          -> o retrato publicado, se estiver aberto
//   POST formularios/publico/:slug/respostas { dados, origem?, enviar? }
//        enviar (padrão): valida e grava enviada · enviar: false: abre um rascunho para receber arquivos -> { id, chave }
//   PUT  formularios/publico/:slug/respostas/:rsp/arquivos/:campo?chave=…&nome=…   (corpo binário)
//   POST formularios/publico/:slug/respostas/:rsp/enviar { chave, dados, origem? }
//   POST formularios/publico/:slug/respostas/:rsp/salvar { chave, dados }   -> salva aos poucos (só com registrar_incompletas)
//   GET  formularios/link/:token                            -> retrato + a resposta do cliente (rascunho ou enviada)
//   GET  formularios/previa/:token                          -> o RASCUNHO, para a prévia (link de 1 h; nada se grava)
//   POST formularios/link/:token { dados, enviar? }         -> salva (rascunho) ou envia
//   PUT  formularios/link/:token/arquivos/:campo?nome=…     (corpo binário)
//   GET  formularios/(publico/:slug|link/:token|previa/:token)/imagem/:arq?variante=s|m   -> imagem de uma pergunta de percepção (0046)
//
// Avisos (correio): a cada resposta (ou no resumo diário, rotina()), à equipe em avisar_emails; confirmação a quem
// respondeu (confirmar_campo); convite e pedido de ajuste ao cliente. Quem envia é ../correio.js (injetável nos
// testes por env.correio). Falha de e-mail nunca derruba a resposta: o aviso fica pendente e a rotina tenta de novo.

import { ErroApi } from './regras.js';
import { agoraISO, novoId, normalizar } from './util.js';
import { lerTexto, lerEmail, lerTelefone, lerData, lerNumero, lerMoeda, lerCpf, lerCnpj, lerCep, exibir, formatarData, secaoTemResposta } from './formatos.js';
import { TIPOS_PERCEPCAO, ePercepcao, normalizarPercepcao, faltaParaPublicar, imagensDe, semEtiquetas, lerPercepcao, faltaNaResposta } from './percepcao.js';

export const URL_PUBLICA = 'https://f.odisse.com.br';
export const URL_HUB = 'https://universo.odisse.com.br/#/formularios';

const TIPOS_CAMPO = ['secao', 'paragrafo', 'texto', 'texto_longo', 'email', 'telefone', 'data', 'numero', 'moeda', 'cpf', 'cnpj', 'cep',
  'escolha', 'marcar', 'link', 'arquivo', 'consentimento', 'tabela', 'pessoas', 'assinatura', 'automatico', ...TIPOS_PERCEPCAO];
const SO_EXIBICAO = ['secao', 'paragrafo', 'automatico'];
const MAX_CAMPOS = 150;
const MAX_MB_PADRAO = 20;
const MAX_MB = 50;
const RASCUNHO_PUBLICO_HORAS = 48;
const INCOMPLETA_DIAS = 30;      // registrar_incompletas: a incompleta sai 30 dias depois da última mudança
const INCOMPLETA_MINUTOS = 30;   // rascunho parado há mais que isto conta como incompleta

// ---------------------------------------------------------------- utilidades

async function sha256(texto) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
function aleatorio(n = 32) {
  const A = 'abcdefghijkmnpqrstuvwxyz23456789';
  const r = crypto.getRandomValues(new Uint8Array(n));
  return [...r].map((x) => A[x % A.length]).join('');
}
const lerJson = (s, padrao) => { try { return s ? JSON.parse(s) : padrao; } catch { return padrao; } };
export const emailsDe = (s) => String(s || '').split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
const extensao = (nome) => (String(nome).toLowerCase().match(/\.([a-z0-9]{1,8})$/) || [])[1] || '';
// o token vai depois do # : não chega a nenhum servidor nem fica em registro de acesso
const urlLink = (env, token) => `${env.FORMULARIOS_URL || URL_PUBLICA}/r/#${token}`;
const urlPublica = (env, slug) => `${env.FORMULARIOS_URL || URL_PUBLICA}/${slug}/`;
const urlResposta = (id) => `${URL_HUB}/r/${id}`;
export const urlPreenchimento = (id) => `https://universo.odisse.com.br/#/documentos/${id}`; // os internos moram em Documentos (0045)

// ---------------------------------------------------------------- definição dos campos

// Confere e normaliza a lista de campos do formulário. Devolve o texto JSON pronto para gravar.
const FORMATOS_TEXTO = ['livre', 'nome', 'frase', 'maiusculas', 'minusculas'];
export const TIPOS_COLUNA = ['texto', 'nome', 'email', 'telefone', 'numero', 'moeda', 'data', 'cpf'];
export const FONTES_AUTOMATICO = ['projeto', 'cliente', 'data'];
const COLUNAS_PESSOAS = [
  { id: 'nome', rotulo: 'Nome', tipo: 'nome', obrig: true },
  { id: 'relacao', rotulo: 'Relação', tipo: 'texto' },
  { id: 'telefone', rotulo: 'Telefone', tipo: 'telefone' },
];

function validarColunas(lista, onde, erros) {
  if (!Array.isArray(lista) || !lista.length) { erros.push(`${onde}: a tabela precisa de ao menos uma coluna`); return []; }
  if (lista.length > 8) erros.push(`${onde}: no máximo 8 colunas`);
  const vistas = new Set();
  return lista.slice(0, 8).map((k, j) => {
    const id = String(k?.id || '').trim();
    if (!/^[a-z][a-z0-9_]{0,29}$/.test(id) || vistas.has(id)) erros.push(`${onde}: coluna ${j + 1} com id inválido ou repetido`);
    vistas.add(id);
    if (!String(k?.rotulo || '').trim()) erros.push(`${onde}: coluna ${j + 1} sem nome`);
    const tipo = TIPOS_COLUNA.includes(k?.tipo) ? k.tipo : 'texto';
    const n = { id, rotulo: String(k?.rotulo || '').trim().slice(0, 60), tipo };
    if (k?.obrig) n.obrig = true;
    return n;
  });
}

export function validarCampos(valor) {
  const lista = typeof valor === 'string' ? lerJson(valor, null) : valor;
  if (!Array.isArray(lista)) throw new ErroApi(422, 'Campos: precisa ser uma lista');
  if (lista.length > MAX_CAMPOS) throw new ErroApi(422, `Campos: no máximo ${MAX_CAMPOS}`);
  const vistos = new Map();
  const erros = [];
  const out = lista.map((c, i) => {
    const onde = `campo ${i + 1}${c?.rotulo ? ` (${c.rotulo})` : ''}`;
    if (!c || typeof c !== 'object') { erros.push(`${onde}: inválido`); return null; }
    const id = String(c.id || '').trim();
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(id)) erros.push(`${onde}: id com letras minúsculas, números e _`);
    else if (vistos.has(id)) erros.push(`${onde}: id "${id}" repetido`);
    if (!TIPOS_CAMPO.includes(c.tipo)) erros.push(`${onde}: tipo desconhecido (${c.tipo})`);
    const n = { id, tipo: c.tipo };
    if (c.tipo === 'paragrafo') {
      if (!String(c.texto || '').trim()) erros.push(`${onde}: parágrafo sem texto`);
      n.texto = String(c.texto || '').slice(0, 4000);
    } else if (!String(c.rotulo || '').trim()) {
      erros.push(`${onde}: falta o rótulo`);
    }
    if (c.rotulo) n.rotulo = String(c.rotulo).trim().slice(0, 300);
    if (c.ajuda) n.ajuda = String(c.ajuda).trim().slice(0, 1000);
    if (c.obrig && !SO_EXIBICAO.includes(c.tipo)) n.obrig = true;
    if (ePercepcao(c.tipo)) Object.assign(n, normalizarPercepcao(c, (m) => erros.push(`${onde}: ${m}`)));
    else if (c.max !== undefined && c.max !== null && c.max !== '') {
      const m = Number(c.max);
      if (!Number.isInteger(m) || m < 1) erros.push(`${onde}: máximo inválido`);
      else n.max = m;
    }
    if (c.tipo === 'texto' && FORMATOS_TEXTO.includes(c.formato) && c.formato !== 'livre') n.formato = c.formato;
    if (['escolha', 'marcar'].includes(c.tipo) && c.opcoes !== undefined) {
      const ops = Array.isArray(c.opcoes) ? c.opcoes.map((o) => String(o).trim()).filter(Boolean) : [];
      if (new Set(ops).size !== ops.length) erros.push(`${onde}: opções repetidas`);
      n.opcoes = ops.map((o) => o.slice(0, 200));
    }
    if (c.tipo === 'escolha') {
      if (!n.opcoes?.length) erros.push(`${onde}: escolha precisa de opções`);
      if (c.multipla) n.multipla = true;
    }
    if (['numero', 'moeda'].includes(c.tipo)) {
      for (const k of ['min', 'max_valor']) {
        if (c[k] === undefined || c[k] === null || c[k] === '') continue;
        if (!Number.isFinite(Number(c[k]))) erros.push(`${onde}: ${k === 'min' ? 'mínimo' : 'máximo'} inválido`);
        else n[k] = Number(c[k]);
      }
      if (n.min !== undefined && n.max_valor !== undefined && n.min > n.max_valor) erros.push(`${onde}: o mínimo passa do máximo`);
    }
    if (c.tipo === 'numero') {
      if (c.casas !== undefined && c.casas !== null && c.casas !== '') {
        const k = Number(c.casas);
        if (!Number.isInteger(k) || k < 0 || k > 4) erros.push(`${onde}: casas decimais de 0 a 4`);
        else n.casas = k;
      }
      if (c.unidade) n.unidade = String(c.unidade).trim().slice(0, 20);
    }
    if (c.tipo === 'arquivo') {
      if (c.tipos_arquivo) {
        const t = (Array.isArray(c.tipos_arquivo) ? c.tipos_arquivo : String(c.tipos_arquivo).split(','))
          .map((x) => String(x).trim().toLowerCase().replace(/^\./, '')).filter((x) => /^[a-z0-9]{1,8}$/.test(x));
        if (t.length) n.tipos_arquivo = t;
      }
      const mb = c.max_mb === undefined || c.max_mb === '' ? MAX_MB_PADRAO : Number(c.max_mb);
      if (!(mb > 0 && mb <= MAX_MB)) erros.push(`${onde}: tamanho máximo entre 1 e ${MAX_MB} MB`);
      n.max_mb = mb;
      n.max = Math.min(n.max || 1, 10);
    }
    if (c.tipo === 'tabela' || c.tipo === 'pessoas') {
      n.colunas = validarColunas(c.colunas?.length ? c.colunas : c.tipo === 'pessoas' ? COLUNAS_PESSOAS : null, onde, erros);
      n.max = Math.min(n.max || 20, 50);
      // linhas prontas (só tabela): a primeira coluna já vem escrita pelo estúdio; `acrescentar` deixa a pessoa pôr outras
      if (c.tipo === 'tabela' && Array.isArray(c.linhas)) {
        const ls = c.linhas.map((x) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)).filter(Boolean);
        if (new Set(ls).size !== ls.length) erros.push(`${onde}: linhas repetidas`);
        if (ls.length > 50) erros.push(`${onde}: no máximo 50 linhas prontas`);
        if (ls.length) {
          n.linhas = ls.slice(0, 50);
          if (c.acrescentar) n.acrescentar = true;
          n.max = Math.min(Math.max(n.max, n.linhas.length), 50);
        }
      }
    }
    if (c.tipo === 'consentimento' && c.texto) n.texto = String(c.texto).slice(0, 4000);
    if (c.tipo === 'automatico') {
      if (!FONTES_AUTOMATICO.includes(c.fonte)) erros.push(`${onde}: escolha de onde vem o dado (projeto, cliente ou data)`);
      n.fonte = c.fonte;
    }
    if (c.se) {
      const alvo = String(c.se.campo || '');
      if (!vistos.has(alvo)) erros.push(`${onde}: a condição precisa apontar para um campo anterior`);
      const v = c.se.valor;
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) erros.push(`${onde}: a condição precisa de um valor`);
      n.se = { campo: alvo, valor: Array.isArray(v) ? v.map(String) : (typeof v === 'boolean' ? v : String(v)) };
      // "todas" (e): só faz sentido com várias opções de caixas de marcar; sem isso vale "qualquer uma" (ou)
      if (c.se.todas === true && Array.isArray(v) && v.length > 1 && vistos.get(alvo)?.tipo === 'marcar') n.se.todas = true;
    }
    vistos.set(id, n);
    return n;
  });
  if (erros.length) throw new ErroApi(422, erros.join(' · '), { erros });
  return JSON.stringify(out);
}

// Antes de publicar: condições que apontam para uma opção que não existe mais deixariam a pergunta escondida para sempre.
export function conferirCondicoes(campos) {
  const problemas = [];
  for (const c of campos) {
    if (!c.se) continue;
    const alvo = campos.find((x) => x.id === c.se.campo);
    const nome = c.rotulo || c.id;
    if (!alvo) { problemas.push(`“${nome}” depende de uma pergunta que não existe mais`); continue; }
    if (typeof c.se.valor === 'boolean' || !alvo.opcoes?.length) continue;
    const faltam = (Array.isArray(c.se.valor) ? c.se.valor : [c.se.valor]).filter((v) => !alvo.opcoes.includes(v));
    if (faltam.length) problemas.push(`“${nome}” só aparece quando “${alvo.rotulo}” for “${faltam.join('” ou “')}”, opção que não existe mais`);
  }
  return problemas;
}

function validarSlug(s) {
  const slug = normalizar(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (slug.length < 2 || slug.length > 60) throw new ErroApi(422, 'Endereço: de 2 a 60 letras, números e hífens');
  if (['r', 'api', 'arq', 'admin', 'publico', 'link', 'previa'].includes(slug)) throw new ErroApi(422, 'Endereço: este nome é reservado');
  return slug;
}

function validarEmails(s) {
  const lista = emailsDe(s);
  const ruins = lista.filter((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  if (ruins.length) throw new ErroApi(422, `Avisar: e-mail inválido (${ruins.join(', ')})`);
  if (lista.length > 10) throw new ErroApi(422, 'Avisar: no máximo 10 e-mails');
  return lista.join(', ') || null;
}

// medição (0037): o ID do GA4 e o send_to da conversão do Google Ads; vazio = nada carrega na página
export function validarMedicao(valores) {
  if ('medicao_ga4' in valores) {
    const v = String(valores.medicao_ga4 ?? '').trim().toUpperCase();
    if (v && !/^G-[A-Z0-9]{4,15}$/.test(v)) throw new ErroApi(422, 'Google Analytics: use o ID da propriedade, como G-7LPHDFTZ5T');
    valores.medicao_ga4 = v || null;
  }
  if ('medicao_ads' in valores) {
    const v = String(valores.medicao_ads ?? '').trim();
    if (v && !/^AW-\d{6,15}\/[A-Za-z0-9_-]{6,40}$/.test(v)) throw new ErroApi(422, 'Conversão do Google Ads: use o send_to da ação, como AW-18312358206/hmLlCNLg29IcEL7SgZxE');
    valores.medicao_ads = v || null;
  }
}

// funil (0038): as perguntas de nome, e-mail e telefone; ids de pergunta ou nada (adivinha pelo tipo)
export function validarFunil(valores) {
  if ('funil_campos' in valores && valores.funil_campos !== null) {
    const o = lerJson(valores.funil_campos, null);
    if (!o || typeof o !== 'object' || Array.isArray(o)) throw new ErroApi(422, 'Perguntas do contato: formato inválido');
    const limpo = {};
    for (const k of ['nome', 'email', 'telefone']) {
      const v = String(o[k] || '').trim();
      if (!v) continue;
      if (!/^[a-z][a-z0-9_]{0,39}$/.test(v)) throw new ErroApi(422, `Perguntas do contato: ${k} inválido`);
      limpo[k] = v;
    }
    valores.funil_campos = Object.keys(limpo).length ? JSON.stringify(limpo) : null;
  }
  if ('funil_servico' in valores) valores.funil_servico = String(valores.funil_servico ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || null;
}

// regras da tabela formularios (registradas em api.js)
export const regraFormularios = {
  async criar(env, ferramenta, valores) {
    valores.slug = validarSlug(valores.slug);
    if (valores.campos) valores.campos = validarCampos(valores.campos);
    if ('avisar_emails' in valores) valores.avisar_emails = validarEmails(valores.avisar_emails);
    validarMedicao(valores);
    validarFunil(valores);
    if (valores.interno) valores.acesso = 'cliente'; // 0045: sem página nem endereço público
    if (valores.aberto) throw new ErroApi(422, 'Recebe respostas: publique o formulário antes de abrir');
    return [];
  },
  async alterar(env, ferramenta, atual, mudancas) {
    if ('slug' in mudancas) {
      mudancas.slug = validarSlug(mudancas.slug);
      if (mudancas.slug === atual.slug) delete mudancas.slug;
    }
    if ('campos' in mudancas && mudancas.campos !== null) {
      mudancas.campos = validarCampos(mudancas.campos);
      if (mudancas.campos === atual.campos) delete mudancas.campos;
    }
    if ('avisar_emails' in mudancas) {
      mudancas.avisar_emails = validarEmails(mudancas.avisar_emails);
      if (mudancas.avisar_emails === atual.avisar_emails) delete mudancas.avisar_emails;
    }
    validarMedicao(mudancas);
    validarFunil(mudancas);
    if (mudancas.aberto === 1 && !atual.publicado_numero) throw new ErroApi(422, 'Recebe respostas: publique o formulário antes de abrir');
    const abre = 'abre_em' in mudancas ? mudancas.abre_em : atual.abre_em;
    const fecha = 'fecha_em' in mudancas ? mudancas.fecha_em : atual.fecha_em;
    if (abre && fecha && fecha <= abre) throw new ErroApi(422, 'Fecha em: precisa ser depois de quando abre');
    return [];
  },
};

// conjuntos de imagens ou palavras (0046): a mesma limpeza da pergunta
function limparItens(tipo, itens) {
  const xs = typeof itens === 'string' ? lerJson(itens, null) : itens;
  const n = normalizarPercepcao(tipo === 'imagens' ? { tipo: 'nuvem_imagens', imagens: xs } : { tipo: 'nuvem_palavras', opcoes: xs }, (m) => { throw new ErroApi(422, `Conjunto: ${m}`); });
  const r = tipo === 'imagens' ? n.imagens : n.opcoes;
  if (!r.length) throw new ErroApi(422, 'Conjunto: está vazio');
  return JSON.stringify(r);
}
export const regraConjuntos = {
  async criar(env, ferramenta, valores) { valores.itens = limparItens(valores.tipo, valores.itens); return []; },
  async alterar(env, ferramenta, atual, mudancas) { if ('itens' in mudancas) mudancas.itens = limparItens(atual.tipo, mudancas.itens); return []; },
};

// ---------------------------------------------------------------- publicação

const retratoDe = (f) => ({
  slug: f.slug,
  titulo: f.titulo || f.nome,
  fundo: f.fundo || 'claro',
  descricao: f.descricao || null,
  texto_final: f.texto_final || null,
  confirmar_campo: f.confirmar_campo || null,
  campos: lerJson(f.campos, []),
});

async function ultimaPublicacao(env, formularioId, comDados = true) {
  const p = await env.DB.prepare(`SELECT numero, publicado_em, por, assinatura${comDados ? ', dados' : ''}
    FROM formularios_publicacoes WHERE formulario_id = ? ORDER BY numero DESC LIMIT 1`).bind(formularioId).first();
  if (p && comDados) p.dados = lerJson(p.dados, null);
  return p;
}

async function publicar(env, ferramenta, f, aux) {
  const retrato = retratoDe(f);
  if (!retrato.campos.some((c) => !SO_EXIBICAO.includes(c.tipo))) throw new ErroApi(422, 'O formulário ainda não tem nenhuma pergunta');
  if (retrato.confirmar_campo) {
    const c = retrato.campos.find((x) => x.id === retrato.confirmar_campo);
    if (!c || c.tipo !== 'email') throw new ErroApi(422, 'Confirmação: escolha um campo de e-mail do formulário');
  }
  const problemas = [...conferirCondicoes(retrato.campos),
    ...retrato.campos.filter((c) => ePercepcao(c.tipo) && faltaParaPublicar(c)).map((c) => `“${c.rotulo}” ${faltaParaPublicar(c)}`)];
  if (problemas.length) throw new ErroApi(422, `Antes de publicar, ajuste: ${problemas.join(' · ')}`, { erros: problemas });
  const assinatura = await sha256(JSON.stringify(retrato));
  const u = await ultimaPublicacao(env, f.id, true);
  if (u && u.assinatura === assinatura) throw new ErroApi(409, 'sem_mudanca', { detalhe: 'nada mudou desde a última publicação' });
  const numero = (u?.numero || 0) + 1;
  const agora = agoraISO();
  const extra = env.DB.prepare(`INSERT INTO formularios_publicacoes (formulario_id, numero, publicado_em, por, assinatura, dados)
    SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM formularios WHERE id = ? AND versao = ?)`)
    .bind(f.id, numero, agora, ferramenta, assinatura, JSON.stringify(retrato), f.id, f.versao + 1);
  const nova = await aux.gravar(env, ferramenta, 'formularios', f, { publicado_numero: numero }, 'alterar', { extras: [extra] });
  // página pública: a casca (o formulário já está publicado mesmo se isto falhar; publicar de novo tenta outra vez)
  let casca = null;
  if (f.acesso === 'publico') {
    try {
      casca = await gravarCasca(env, f.slug, htmlCasca(f.slug, retrato));
      // mudou o endereço: o antigo passa a levar para o novo (links já divulgados continuam valendo)
      const antigo = u?.dados?.slug;
      if (antigo && antigo !== f.slug && casca.ok) casca.antigo = await gravarCasca(env, antigo, htmlRedirecionar(f.slug));
    } catch (e) { casca = { ok: false, motivo: String(e?.message || e) }; }
  }
  return { registro: nova, publicacao: { numero, publicado_em: agora, assinatura }, casca };
}

// ---------------------------------------------------------------- excluir de vez
// A exceção a "nada se apaga", pedida pelo Cid em 17/12/2026. Sai tudo o que é só do formulário: retratos, links, respostas, os arquivos que
// as pessoas mandaram e o histórico (que guarda nomes e e-mails). Fica o que já virou outra coisa: os PDFs guardados em projetos (o dono é o
// cartão ou o projeto), contatos, oportunidades e interações do funil, e as imagens que outro formulário ou conjunto também usa.
const FORMATO_ARQ = /arq_[0-9A-Z]{26}/g;
// respostas com alguma coisa dentro: enviadas, começadas e também as arquivadas
const SQL_GUARDADAS = `SELECT count(*) AS n FROM respostas WHERE formulario_id = ? AND (estado <> 'rascunho' OR dados <> '{}')`;
const contarGuardadas = async (env, id) => (await env.DB.prepare(SQL_GUARDADAS).bind(id).first()).n;
async function excluir(env, ferramenta, f, corpo) {
  const n = await contarGuardadas(env, f.id);
  if (n && String(corpo?.confirmar ?? '').trim() !== f.nome.trim()) throw new ErroApi(422, 'confirmar', { detalhe: 'este formulário tem respostas: escreva o nome dele para excluir', respostas: n });
  const doForm = '(SELECT id FROM respostas WHERE formulario_id = ?)';
  const { results: enviados } = await env.DB.prepare(`SELECT id FROM arquivos WHERE dono_id IN ${doForm}`).bind(f.id).all();
  const { results: proprias } = await env.DB.prepare('SELECT id FROM arquivos WHERE dono_id = ?').bind(f.id).all();
  let imagens = proprias.map((x) => x.id);
  if (imagens.length) {
    const { results: usos } = await env.DB.prepare(`SELECT campos AS t FROM formularios WHERE id <> ?1 AND campos LIKE '%arq_%'
      UNION ALL SELECT dados FROM formularios_publicacoes WHERE formulario_id <> ?1 AND dados LIKE '%arq_%'
      UNION ALL SELECT itens FROM formularios_conjuntos WHERE itens LIKE '%arq_%'`).bind(f.id).all();
    const emUso = new Set(usos.flatMap((x) => String(x.t).match(FORMATO_ARQ) || []));
    imagens = imagens.filter((id) => !emUso.has(id));
  }
  const apagar = (sql) => env.DB.prepare(sql).bind(f.id);
  const lote = [
    // confere dentro do mesmo lote: se o formulário mudou ou chegou resposta no meio, o NOT NULL derruba tudo e nada se apaga
    env.DB.prepare(`UPDATE formularios SET atualizado_em = CASE WHEN versao = ? AND (${SQL_GUARDADAS}) = ? THEN atualizado_em ELSE NULL END WHERE id = ?`).bind(f.versao, f.id, n, f.id),
    ...['historico', 'versoes'].flatMap((t) => [
      apagar(`DELETE FROM ${t} WHERE registro_id IN ${doForm}`),
      apagar(`DELETE FROM ${t} WHERE registro_id IN (SELECT id FROM formularios_links WHERE formulario_id = ?)`),
      apagar(`DELETE FROM ${t} WHERE registro_id = ?`),
    ]),
    apagar('DELETE FROM busca WHERE registro_id = ?'),
    apagar(`DELETE FROM historico WHERE tabela = 'arquivos' AND registro_id IN (SELECT id FROM arquivos WHERE dono_id IN ${doForm})`),
    apagar(`DELETE FROM arquivos WHERE dono_id IN ${doForm}`),
    ...imagens.map((id) => env.DB.prepare('DELETE FROM arquivos WHERE id = ? AND dono_id = ?').bind(id, f.id)),
    apagar('DELETE FROM respostas WHERE formulario_id = ?'),
    apagar('DELETE FROM formularios_links WHERE formulario_id = ?'),
    apagar('DELETE FROM formularios_publicacoes WHERE formulario_id = ?'),
    apagar('DELETE FROM formularios WHERE id = ?'),
    env.DB.prepare(`INSERT INTO historico (registro_id, tabela, acao, por, em, mudancas) VALUES (?, 'formularios', 'arquivar', ?, ?, ?)`)
      .bind(f.id, ferramenta, agoraISO(), JSON.stringify({ excluido: true, nome: f.nome, respostas: n })),
  ];
  try { await env.DB.batch(lote); } catch (e) {
    if (/NOT NULL constraint failed: formularios\.atualizado_em/.test(String(e?.message || e))) throw new ErroApi(409, 'conflito');
    throw e;
  }
  // os conteúdos, depois do banco: se falhar aqui, sobra um arquivo sem dono, nunca um registro sem arquivo
  const chaves = [...enviados.map((x) => x.id), ...imagens].flatMap((id) => [`arq/${id}`, `arq/${id}-m`, `arq/${id}-s`]);
  try { for (let i = 0; i < chaves.length; i += 900) await env.ARQUIVOS?.delete(chaves.slice(i, i + 900)); } catch (e) { console.warn('excluir: conteúdos que sobraram', f.id, e); }
  return { excluido: f.id, respostas: n, arquivos: enviados.length + imagens.length };
}

// ---------------------------------------------------------------- casca da página (repo formularios-odisse)
// Cada formulário público tem a sua página em f.odisse.com.br/<slug>/: um index.html mínimo (título e descrição
// para as prévias de link, e o script que lê o formulário da API). Nenhum conteúdo vai para o git: só a casca.
// Com o secret FORMULARIOS_GITHUB_TOKEN (token fino só com Contents: read and write no formularios-odisse), o hub
// cria ou atualiza a casca ao publicar. Sem ele, o formulário abre em f.odisse.com.br/?f=<slug>.

const REPO_PAGINAS = 'cidclementino/formularios-odisse';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function htmlCasca(slug, retrato) {
  const titulo = retrato.titulo || 'Formulário';
  const desc = String(retrato.descricao || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)} · Odisse</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:site_name" content="Odisse">
<meta property="og:type" content="website">
<meta property="og:url" content="${URL_PUBLICA}/${esc(slug)}/">
<link rel="icon" href="https://marca.odisse.com.br/favicon/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="https://marca.odisse.com.br/v1/marca.css">
<link rel="stylesheet" href="/assets/formulario.css">
</head>
<body data-slug="${esc(slug)}" data-esquema="${retrato.fundo === 'azul' ? 'azul' : 'branco'}" data-estilo="corpo">
<main id="formulario" aria-live="polite"></main>
<script type="module" src="/assets/formulario.js"></script>
</body>
</html>
`;
}

// a página antiga, quando o endereço muda: leva para o novo, com os parâmetros do link (origem, utm)
export function htmlRedirecionar(novo) {
  const destino = `/${esc(novo)}/`;
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=${destino}">
<link rel="canonical" href="${URL_PUBLICA}${destino}">
<title>Odisse</title>
<script>location.replace('${destino}' + location.search);</script>
</head>
<body><p><a href="${destino}">Este formulário mudou de endereço.</a></p></body>
</html>
`;
}

async function gravarCasca(env, slug, html) {
  if (!env.FORMULARIOS_GITHUB_TOKEN) return { ok: false, motivo: 'sem_token', url: `${env.FORMULARIOS_URL || URL_PUBLICA}/?f=${slug}` };
  const gh = (caminho, op = {}) => fetch(`https://api.github.com/repos/${REPO_PAGINAS}/contents/${caminho}`, {
    ...op,
    headers: { Authorization: `Bearer ${env.FORMULARIOS_GITHUB_TOKEN}`, Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'universo-odisse', ...(op.headers || {}) },
  });
  const caminho = `${slug}/index.html`;
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(html)));
  const atual = await gh(caminho);
  let sha;
  if (atual.ok) {
    const j = await atual.json();
    if (String(j.content || '').replace(/\n/g, '') === b64) return { ok: true, sem_mudanca: true };
    sha = j.sha;
  } else if (atual.status !== 404) {
    return { ok: false, motivo: `GitHub respondeu ${atual.status}` };
  }
  const r = await gh(caminho, { method: 'PUT', body: JSON.stringify({ message: `casca: ${slug}`, content: b64, ...(sha ? { sha } : {}) }) });
  if (!r.ok) return { ok: false, motivo: `GitHub respondeu ${r.status}` };
  return { ok: true };
}

// ---------------------------------------------------------------- respostas: validação

function condicaoBate(c, dados) {
  if (!c.se) return true;
  const atual = dados[c.se.campo];
  const quer = Array.isArray(c.se.valor) ? c.se.valor : [c.se.valor];
  if (typeof c.se.valor === 'boolean') return !!atual === c.se.valor;
  const tem = Array.isArray(atual) ? atual.map(String) : (atual === undefined || atual === null ? [] : [String(atual)]);
  return c.se.todas ? quer.every((v) => tem.includes(String(v))) : quer.some((v) => tem.includes(String(v)));
}

const vazio = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || v === false;

// Um valor de um tipo simples (também usado nas colunas das tabelas). Lança Error com a mensagem para a pessoa.
function valorSimples(tipo, v, c = {}) {
  switch (tipo) {
    case 'texto': {
      const t = lerTexto(v, c.formato);
      if (t.length > (c.max || 300)) throw new Error(`no máximo ${c.max || 300} caracteres`);
      return t;
    }
    case 'nome': return lerTexto(v, 'nome').slice(0, 160);
    case 'texto_longo': {
      const t = String(v).replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      if (t.length > (c.max || 6000)) throw new Error(`no máximo ${c.max || 6000} caracteres`);
      return t;
    }
    case 'email': return lerEmail(v);
    case 'telefone': return lerTelefone(v);
    case 'data': return lerData(v);
    case 'numero': return lerNumero(v, { casas: c.casas ?? null, min: c.min, max: c.max_valor });
    case 'moeda': return lerMoeda(v, { min: c.min, max: c.max_valor });
    case 'cpf': return lerCpf(v);
    case 'cnpj': return lerCnpj(v);
    case 'cep': return lerCep(v);
    case 'link': {
      const s = String(v).trim();
      const u = /^https?:\/\//i.test(s) ? s : `https://${s}`;
      if (!/^https?:\/\/[^\s/$.?#][^\s]*\.[^\s]+$/i.test(u) || u.length > 500) throw new Error('endereço inválido');
      return u;
    }
    default: return null;
  }
}

// Limpa os dados contra os campos do retrato. `final`: exige os obrigatórios. Campos que não aparecem (condição)
// são descartados. `arquivosDa`: ids de arquivo que pertencem à resposta (arquivos e assinaturas).
export function validarDados(campos, dados, { final = false, arquivosDa = null } = {}) {
  const entrada = dados && typeof dados === 'object' && !Array.isArray(dados) ? dados : {};
  const out = {};
  const erros = [];
  let fora = false; // dentro de uma seção que não aparece: a condição da seção vale para tudo até a próxima
  for (const c of campos) {
    if (c.tipo === 'secao') fora = !condicaoBate(c, out);
    if (fora || SO_EXIBICAO.includes(c.tipo)) continue;
    if (!condicaoBate(c, out)) continue;
    const v = entrada[c.id];
    const rot = c.rotulo || c.id;
    const falta = () => { if (final && c.obrig) erros.push(c.tipo === 'consentimento' ? `${rot}: é preciso aceitar` : `${rot}: obrigatório`); };
    if (vazio(v)) { falta(); continue; }
    try {
      let x;
      switch (c.tipo) {
        case 'consentimento': x = v === true || v === 1 || v === '1' || v === 'sim'; break;
        case 'escolha': case 'marcar': {
          if (c.tipo === 'marcar' && !c.opcoes?.length) { x = !!(v === true || v === 1 || v === '1' || v === 'sim'); break; }
          const lista = Array.isArray(v) ? v.map(String) : [String(v)];
          if (lista.some((o) => !c.opcoes.includes(o))) throw new Error('opção inválida');
          if (c.tipo === 'escolha' && !c.multipla) {
            if (lista.length > 1) throw new Error('escolha uma opção só');
            x = lista[0];
          } else {
            x = c.opcoes.filter((o) => lista.includes(o));
          }
          break;
        }
        case 'arquivo': {
          const ids = (Array.isArray(v) ? v : [v]).map(String);
          if (ids.length > (c.max || 1)) throw new Error(`no máximo ${c.max || 1} arquivo(s)`);
          if (arquivosDa && ids.some((i) => !arquivosDa.has(i))) throw new Error('arquivo não encontrado (envie de novo)');
          x = ids; break;
        }
        case 'assinatura': {
          if (typeof v !== 'object') throw new Error('assine no quadro e escreva o nome');
          const nome = v.nome ? lerTexto(v.nome, 'nome').slice(0, 160) : '';
          const arq = v.arquivo ? String(v.arquivo) : '';
          if (!nome && !arq) { x = null; break; }
          if (!arq) throw new Error('falta a assinatura no quadro');
          if (!nome) throw new Error('falta o nome de quem assina');
          if (arquivosDa && !arquivosDa.has(arq)) throw new Error('assinatura não encontrada (assine de novo)');
          x = { nome, arquivo: arq };
          break;
        }
        case 'tabela': case 'pessoas': {
          if (!Array.isArray(v)) throw new Error('formato inválido');
          // linhas prontas: achadas pelo nome na primeira coluna (o nome é o do retrato, não o que chegou), na ordem do
          // retrato; em branco, somem, a não ser que a pergunta seja obrigatória e tenha coluna obrigatória
          const prontas = c.tipo === 'tabela' && c.linhas?.length ? c.linhas : [];
          const k0 = c.colunas[0];
          const achadas = new Map();
          const extras = [];
          v.forEach((linha, li) => {
            if (!linha || typeof linha !== 'object') return;
            const nomeL = prontas.length ? String(linha[k0.id] ?? '').replace(/\s+/g, ' ').trim() : '';
            const pronta = prontas.includes(nomeL) && !achadas.has(nomeL);
            const ondeL = pronta ? nomeL : `linha ${li + 1}`;
            const limpa = {};
            for (const k of c.colunas) {
              if (pronta && k === k0) continue;
              const cel = linha[k.id];
              if (cel === undefined || cel === null || String(cel).trim() === '') continue;
              try { limpa[k.id] = valorSimples(k.tipo, cel, k); } catch (e) { throw new Error(`${ondeL}, ${k.rotulo}: ${e.message}`); }
            }
            if (!Object.keys(limpa).length) return; // linha em branco: some
            for (const k of c.colunas) if (k.obrig && !(pronta && k === k0) && limpa[k.id] === undefined) throw new Error(`${ondeL}: falta ${k.rotulo}`);
            if (pronta) achadas.set(nomeL, { [k0.id]: nomeL, ...limpa });
            else if (!prontas.length || c.acrescentar) extras.push(limpa); // sem acrescentar, linha de fora é ignorada
          });
          if (prontas.length && c.obrig) {
            const obrigs = c.colunas.filter((k) => k !== k0 && k.obrig);
            const falta = obrigs.length ? prontas.find((p) => !achadas.has(p)) : null;
            if (falta) throw new Error(`${falta}: falta ${obrigs[0].rotulo}`);
          }
          const linhas = [...prontas.filter((p) => achadas.has(p)).map((p) => achadas.get(p)), ...extras];
          if (linhas.length > (c.max || 20)) throw new Error(`no máximo ${c.max || 20} linhas`);
          x = linhas;
          break;
        }
        default:
          if (!ePercepcao(c.tipo)) { x = valorSimples(c.tipo, v, c); break; }
          x = lerPercepcao(c, v);
          if (final && x) { const f = faltaNaResposta(c, x); if (f) throw new Error(f); }
      }
      if (!vazio(x)) out[c.id] = x;
      else falta();
    } catch (e) {
      // rascunho (link do cliente salvando aos poucos): guarda o que foi digitado como está; a conferência é no envio
      if (!final) { const bruto = JSON.stringify(v); if (bruto.length <= 20000) out[c.id] = v; continue; }
      erros.push(`${rot}: ${e.message}`);
    }
  }
  if (erros.length) throw new ErroApi(422, erros.join(' · '), { erros });
  return out;
}

// quanto já foi respondido, entre as perguntas que aparecem (as da condição e da seção que não batem ficam de fora)
export function andamento(campos, dados) {
  let fora = false; let feitas = 0; let total = 0;
  for (const c of campos) {
    if (c.tipo === 'secao') fora = !condicaoBate(c, dados);
    if (fora || SO_EXIBICAO.includes(c.tipo) || !condicaoBate(c, dados)) continue;
    total++;
    if (!vazio(dados[c.id])) feitas++;
  }
  return { feitas, total };
}

// As imagens das perguntas de percepção, para a página pública: só as que o formulário que ela mostra usa.
async function imagemDoFormulario(env, campos, id, url) {
  if (!campos.some((c) => imagensDe(c).includes(id))) throw new ErroApi(404, 'imagem não encontrada');
  if (!env.ARQUIVOS) throw new ErroApi(503, 'armazenamento de arquivos (R2) ainda não ligado');
  for (const v of { s: ['-s', '-m', ''], m: ['-m', ''] }[url.searchParams.get('variante')] || ['']) {
    const obj = await env.ARQUIVOS.get(`arq/${id}${v}`);
    if (obj) return { _resposta: new Response(obj.body, { headers: { 'Content-Type': obj.httpMetadata?.contentType || 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' } }) };
  }
  throw new ErroApi(404, 'imagem não encontrada');
}

// nome e e-mail de quem respondeu, para as listas e a confirmação
function quemRespondeu(retrato, dados) {
  const campos = retrato.campos;
  const nomeC = campos.find((c) => c.tipo === 'texto' && c.formato === 'nome')
    || campos.find((c) => c.tipo === 'texto' && /^nome/.test(c.id))
    || campos.find((c) => c.tipo === 'texto' && /nome/i.test(c.rotulo || ''));
  const emailC = campos.find((c) => c.id === retrato.confirmar_campo) || campos.find((c) => c.tipo === 'email');
  const email = emailC ? dados[emailC.id] || null : null;
  return { titulo: (nomeC && dados[nomeC.id]) || email || null, email };
}

// ---------------------------------------------------------------- respostas: leitura e gravação

async function formularioPorSlug(env, slug) {
  return env.DB.prepare('SELECT * FROM formularios WHERE slug = ? AND arquivado_em IS NULL').bind(String(slug || '')).first();
}

async function contarEnviadas(env, formularioId) {
  const r = await env.DB.prepare(`SELECT count(*) AS n FROM respostas WHERE formulario_id = ? AND arquivado_em IS NULL
    AND estado <> 'rascunho'`).bind(formularioId).first();
  return r?.n || 0;
}

// Situação de um formulário público para quem chega pelo link: aberto, ou o porquê de não estar.
async function situacaoPublica(env, f, agora = new Date().toISOString()) {
  if (!f || f.acesso !== 'publico' || !f.publicado_numero) return { aberto: false, motivo: 'nao_encontrado' };
  if (!f.aberto) return { aberto: false, motivo: 'fechado' };
  if (f.abre_em && agora < f.abre_em) return { aberto: false, motivo: 'ainda_nao_abriu', abre_em: f.abre_em };
  if (f.fecha_em && agora >= f.fecha_em) return { aberto: false, motivo: 'encerrado' };
  if (f.limite_respostas && (await contarEnviadas(env, f.id)) >= f.limite_respostas) return { aberto: false, motivo: 'encerrado' };
  return { aberto: true };
}

async function exigirAberto(env, f) {
  const s = await situacaoPublica(env, f);
  if (!s.aberto) throw new ErroApi(s.motivo === 'nao_encontrado' ? 404 : 410, s.motivo, s);
}

// Para a página: o retrato publicado, sem nada interno.
// ---------------------------------------------------------------- onde as pessoas param
// Entre as respostas começadas no período (enviadas ou incompletas com algo preenchido), quantas chegaram a cada
// pergunta do retrato atual: chegou quem respondeu aquela pergunta ou alguma depois dela; quem enviou chegou ao fim.
async function abandono(env, f, dias) {
  dias = Math.min(Math.max(dias, 1), 365);
  const pub = await ultimaPublicacao(env, f.id, true);
  const perguntas = (pub?.dados?.campos || lerJson(f.campos, [])).filter((c) => !SO_EXIBICAO.includes(c.tipo));
  const desde = new Date(Date.now() - dias * 864e5).toISOString();
  const { results } = await env.DB.prepare(`SELECT estado, dados FROM respostas WHERE formulario_id = ? AND arquivado_em IS NULL
    AND criado_em >= ? AND (estado <> 'rascunho' OR (dados <> '{}' AND atualizado_em < ?))`)
    .bind(f.id, desde, new Date(Date.now() - INCOMPLETA_MINUTOS * 60e3).toISOString()).all();
  const chegaram = perguntas.map(() => 0);
  let enviaram = 0;
  for (const r of results) {
    let ate = -1;
    if (r.estado !== 'rascunho') { ate = perguntas.length - 1; enviaram++; } else {
      const d = lerJson(r.dados, {});
      perguntas.forEach((c, i) => { if (!vazio(d[c.id])) ate = i; });
    }
    for (let i = 0; i <= ate; i++) chegaram[i]++;
  }
  return { dias, comecaram: results.length, enviaram, perguntas: perguntas.map((c, i) => ({ id: c.id, rotulo: c.rotulo || c.id, chegaram: chegaram[i] })) };
}

// ---------------------------------------------------------------- prévia do rascunho
// Link assinado (frm_id.expira.assinatura) que vale 1 h. Nada fica guardado: a assinatura é um HMAC com uma chave
// derivada da senha da equipe (trocar a senha encerra as prévias abertas). O token vai depois do # na página.
const PREVIA_SEGUNDOS = 3600;
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function assinarPrevia(env, base) {
  if (!env.UNIVERSO_SENHA) throw new ErroApi(503, 'prévia não configurada');
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(`previa-formularios:${env.UNIVERSO_SENHA}`),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(base)));
}
export async function criarPrevia(env, frmId, agora = Date.now()) {
  const exp = Math.floor(agora / 1000) + PREVIA_SEGUNDOS;
  const base = `${frmId}.${exp}`;
  const token = `${base}.${await assinarPrevia(env, base)}`;
  return { token, url: `${env.FORMULARIOS_URL || URL_PUBLICA}/previa/#${token}`, expira_em: new Date(exp * 1000).toISOString() };
}
async function lerPrevia(env, token, agora = Date.now()) {
  const [id, exp, sig] = String(token || '').split('.');
  if (!/^frm_[\w-]+$/.test(id || '') || !/^\d+$/.test(exp || '') || !sig) throw new ErroApi(404, 'nao_encontrado');
  const certo = await assinarPrevia(env, `${id}.${exp}`);
  let dif = certo.length ^ sig.length;
  for (let i = 0; i < certo.length; i++) dif |= certo.charCodeAt(i) ^ (sig.charCodeAt(i) || 0);
  if (dif) throw new ErroApi(404, 'nao_encontrado');
  if (Number(exp) * 1000 < agora) throw new ErroApi(410, 'previa_expirada');
  const f = await env.DB.prepare('SELECT * FROM formularios WHERE id = ?').bind(id).first();
  if (!f) throw new ErroApi(404, 'nao_encontrado');
  return { f, expira_em: new Date(Number(exp) * 1000).toISOString() };
}
// na prévia, o que o estúdio preencheria aparece com exemplos
const EXEMPLOS_AUTOMATICOS = { projeto: 'Casa Exemplo', cliente: 'Nome do cliente' };

export const paraPagina = (f, pub) => ({
  slug: f.slug, acesso: f.acesso, nucleo: f.nucleo, publicacao: pub.numero,
  fundo: pub.dados.fundo || 'claro',
  titulo: pub.dados.titulo, descricao: pub.dados.descricao, texto_final: pub.dados.texto_final, campos: pub.dados.campos.map(semEtiquetas),
  fecha_em: f.fecha_em,
  // medição (0037): vale na hora, não espera publicar; só no público
  ...(f.acesso === 'publico' && (f.medicao_ga4 || f.medicao_ads) ? { medicao: { ga4: f.medicao_ga4 || null, ads: f.medicao_ads || null } } : {}),
});

// (o PDF da própria resposta, com a assinatura na legenda, não é um arquivo enviado por quem respondeu)
export async function arquivosDaResposta(env, rspId) {
  const { results } = await env.DB.prepare(`SELECT id, nome_original, tipo_mime, tamanho FROM arquivos
    WHERE dono_id = ? AND arquivado_em IS NULL AND variantes IS NOT NULL AND COALESCE(legenda, '') NOT LIKE 'SHA-256 %'`).bind(rspId).all();
  return results;
}

export async function inserirResposta(env, ferramenta, valores) {
  const id = novoId('rsp');
  const agora = agoraISO();
  const linha = {
    id, criado_em: agora, atualizado_em: agora, criado_por: ferramenta, atualizado_por: ferramenta, versao: 1, arquivado_em: null,
    estado: 'rascunho', dados: '{}', ...valores,
  };
  const cols = Object.keys(linha);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO respostas (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...cols.map((k) => linha[k])),
    env.DB.prepare(`INSERT INTO historico (registro_id, tabela, acao, por, em, mudancas) VALUES (?, 'respostas', 'criar', ?, ?, ?)`)
      .bind(id, ferramenta, agora, JSON.stringify({ campos: ['estado', 'dados'] })),
  ]);
  return linha;
}

// Atualiza a resposta com trava de versão (o histórico guarda só os nomes dos campos).
// `acao` (enviar, salvar, ler, reabrir, concluir) vai dentro do registro: o histórico só aceita as ações comuns.
export async function atualizarResposta(env, ferramenta, r, mudancas, acao = 'alterar') {
  const agora = agoraISO();
  const sets = Object.keys(mudancas);
  const res = await env.DB.batch([
    env.DB.prepare(`UPDATE respostas SET ${sets.map((k) => `${k} = ?`).join(', ')}, versao = versao + 1, atualizado_em = ?,
      atualizado_por = ? WHERE id = ? AND versao = ?`).bind(...sets.map((k) => mudancas[k]), agora, ferramenta, r.id, r.versao),
    env.DB.prepare(`INSERT INTO historico (registro_id, tabela, acao, por, em, mudancas)
      SELECT ?, 'respostas', 'alterar', ?, ?, ? WHERE changes() = 1`).bind(r.id, ferramenta, agora, JSON.stringify({ acao, campos: sets })),
  ]);
  if (res[0].meta.changes !== 1) throw new ErroApi(409, 'conflito', { detalhe: 'a resposta mudou enquanto você salvava; recarregue' });
  return { ...r, ...mudancas, versao: r.versao + 1, atualizado_em: agora, atualizado_por: ferramenta };
}

// arquivos enviados mas não usados em nenhum campo ficam arquivados
export async function arquivarSoltos(env, ids, dados) {
  const usados = new Set(Object.values(dados).flat().map((v) => (v && typeof v === 'object' ? v.arquivo : v)).filter((v) => typeof v === 'string' && v.startsWith('arq_')));
  const soltos = [...ids].filter((i) => !usados.has(i));
  if (soltos.length) {
    await env.DB.prepare(`UPDATE arquivos SET arquivado_em = ? WHERE id IN (${soltos.map(() => '?').join(',')})`).bind(agoraISO(), ...soltos).run();
  }
}

// Envia (público ou link): valida contra o retrato da resposta, grava enviada e avisa.
// Dados automáticos: o que o estúdio já sabe (nome do projeto, nome do cliente, a data), preenchido pelo servidor.
export async function automaticos(env, campos, link) {
  const fontes = new Set(campos.filter((c) => c.tipo === 'automatico').map((c) => c.fonte));
  if (!fontes.size) return {};
  const v = {};
  if (fontes.has('data')) v.data = formatarData(new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10));
  if (fontes.has('cliente') && link?.destinatario_nome) v.cliente = link.destinatario_nome;
  if (fontes.has('projeto') && link?.alvo_id) {
    const a = link.alvo_id;
    let p = null;
    if (a.startsWith('prj_')) p = await env.DB.prepare('SELECT codigo, nome FROM projetos WHERE id = ?').bind(a).first();
    if (a.startsWith('esc_')) p = await env.DB.prepare('SELECT p.codigo, p.nome FROM escopo_cartoes e JOIN projetos p ON p.id = e.projeto_id WHERE e.id = ?').bind(a).first();
    if (a.startsWith('opo_')) { const o = await env.DB.prepare('SELECT titulo FROM oportunidades WHERE id = ?').bind(a).first(); if (o) p = { nome: o.titulo }; }
    if (p) v.projeto = p.nome;
  }
  return Object.fromEntries(campos.filter((c) => c.tipo === 'automatico' && v[c.fonte]).map((c) => [c.id, v[c.fonte]]));
}

async function enviarResposta(env, ferramenta, f, pub, r, dadosBrutos, origem, aux = null) {
  const ids = new Set((await arquivosDaResposta(env, r.id)).map((a) => a.id));
  const link = r.link_id ? await env.DB.prepare('SELECT * FROM formularios_links WHERE id = ?').bind(r.link_id).first() : null;
  const dados = { ...validarDados(pub.dados.campos, dadosBrutos, { final: true, arquivosDa: ids }), ...(await automaticos(env, pub.dados.campos, link)) };
  const { titulo, email } = quemRespondeu(pub.dados, dados);
  const reenvio = r.estado === 'reaberta' || (r.link_id && r.estado === 'enviada');
  const nova = await atualizarResposta(env, ferramenta, r, {
    dados: JSON.stringify(dados), estado: 'enviada', titulo, email,
    origem: origem ? String(origem).slice(0, 120) : (r.origem ?? null),
    enviada_em: agoraISO(), lida_em: null, avisado_em: null, pedido_ajuste: null,
  }, 'enviar');
  await arquivarSoltos(env, ids, dados);
  const avisos = await avisarResposta(env, f, pub, nova, { reenvio });
  // funil sozinho (0038): não derruba o envio se falhar; a ficha mostra que ainda não foi
  if (aux && !nova.link_id && f.funil_quando === 'sozinho' && ['contato', 'oportunidade'].includes(f.funil_cria)) {
    try { await levarAoFunil(env, ferramenta, f, nova, aux); } catch (e) { console.log('funil:', e?.message || e); }
  }
  return { id: nova.id, estado: nova.estado, texto_final: pub.dados.texto_final, avisos };
}

// ---------------------------------------------------------------- funil (0038)
// A resposta pública vira contato (pessoa) e, se o formulário pedir, oportunidade na etapa Lead, com as respostas numa
// interação. Pela ficha (a equipe confere: GET …/funil mostra o que seria criado e quem já existe) ou sozinho ao chegar.
// Mesmo e-mail ou telefone de uma pessoa que já existe: liga a ela em vez de criar outra.

const ORIGENS_FUNIL = ['indicacao', 'instagram', 'site', 'landing_page', 'herma', 'radar'];
export function origemFunil(origem, nomeForm) {
  const o = String(origem || '').trim().toLowerCase();
  if (!o) return { origem: 'site', origem_detalhe: `formulário ${nomeForm}`.slice(0, 200) };
  const lp = o.match(/^lp[-_](.+)$/);
  if (lp) return { origem: 'landing_page', origem_detalhe: lp[1].slice(0, 200) };
  if (o === 'contato') return { origem: 'site', origem_detalhe: 'contato' };
  if (ORIGENS_FUNIL.includes(o)) return { origem: o, origem_detalhe: null };
  return { origem: 'outro', origem_detalhe: o.slice(0, 200) };
}

// de quais perguntas vêm nome, e-mail e telefone (o que o formulário diz, senão pelo tipo)
function camposDoContato(f, campos) {
  const cfg = lerJson(f.funil_campos, {}) || {};
  const acha = (id) => (id ? campos.find((c) => c.id === id) : null);
  const nome = acha(cfg.nome) || campos.find((c) => c.tipo === 'texto' && c.formato === 'nome') || campos.find((c) => c.tipo === 'nome')
    || campos.find((c) => c.tipo === 'texto' && /^nome/.test(c.id)) || campos.find((c) => c.tipo === 'texto' && /nome/i.test(c.rotulo || ''));
  const email = acha(cfg.email) || campos.find((c) => c.tipo === 'email');
  const telefone = acha(cfg.telefone) || campos.find((c) => c.tipo === 'telefone');
  return { nome, email, telefone };
}

const soDigitos = (s) => String(s || '').replace(/\D/g, '');
const SQL_DIGITOS = (col) => `replace(replace(replace(replace(replace(replace(coalesce(${col}, ''), ' ', ''), '-', ''), '(', ''), ')', ''), '+', ''), '.', '')`;

export async function pessoaParecida(env, email, telefone) {
  const fim = soDigitos(telefone).slice(-9);
  const { results } = await env.DB.prepare(`SELECT id, nome, email, telefone, whatsapp FROM pessoas WHERE arquivado_em IS NULL AND (
      (? <> '' AND lower(email) = ?) OR (length(?) >= 8 AND (${SQL_DIGITOS('telefone')} LIKE ? OR ${SQL_DIGITOS('whatsapp')} LIKE ?)))
    ORDER BY (lower(email) = ?) DESC, atualizado_em DESC LIMIT 1`)
    .bind(email || '', String(email || '').toLowerCase(), fim, `%${fim}`, `%${fim}`, String(email || '').toLowerCase()).all();
  return results[0] || null;
}

// o que vai para o funil a partir desta resposta (sem gravar nada)
async function montarFunil(env, f, r) {
  const pub = await publicacaoDe(env, f, r.publicacao);
  const campos = pub.dados.campos;
  const dados = lerJson(r.dados, {});
  const qc = camposDoContato(f, campos);
  const nomeBruto = (qc.nome && typeof dados[qc.nome.id] === 'string' && dados[qc.nome.id].trim()) || r.titulo || null;
  let nome = nomeBruto;
  try { if (nomeBruto) nome = lerTexto(nomeBruto, 'nome') || nomeBruto; } catch { /* fica como veio */ }
  // sem pergunta escolhida, vale a primeira do tipo que a pessoa preencheu (ex.: telefone ou WhatsApp)
  const cfg = lerJson(f.funil_campos, {}) || {};
  const primeiro = (tipo) => campos.find((c) => c.tipo === tipo && dados[c.id])?.id;
  const email = (cfg.email ? dados[cfg.email] : dados[primeiro('email')]) || r.email || null;
  const telefone = (cfg.telefone ? dados[cfg.telefone] : dados[primeiro('telefone')]) || null;
  const pessoa = r.pessoa_id
    ? await env.DB.prepare('SELECT id, nome, email, telefone, whatsapp FROM pessoas WHERE id = ?').bind(r.pessoa_id).first()
    : await pessoaParecida(env, email, telefone);
  const servico = f.funil_servico || f.nome;
  const oportunidade = {
    titulo: `${(pessoa?.nome || nome || email || 'Sem nome')} · ${servico}`.slice(0, 160),
    nucleo_id: f.nucleo || null, etapa_funil: 'lead', ...origemFunil(r.origem, f.nome),
  };
  let ligada = null;
  if (r.oportunidade_id) ligada = await env.DB.prepare('SELECT id, titulo, etapa_funil FROM oportunidades WHERE id = ?').bind(r.oportunidade_id).first();
  let abertas = [];
  if (pessoa && !r.oportunidade_id) {
    abertas = (await env.DB.prepare(`SELECT id, titulo, etapa_funil FROM oportunidades WHERE arquivado_em IS NULL
      AND (cliente_id = ? OR contato_pessoa_id = ?) AND etapa_funil NOT IN ('ganha', 'perdida') ORDER BY atualizado_em DESC LIMIT 10`)
      .bind(pessoa.id, pessoa.id).all()).results;
  }
  const resumo = [`Respostas ao formulário “${pub.dados.titulo || f.nome}”${r.enviada_em ? ` em ${formatarData(r.enviada_em.slice(0, 10))}` : ''}:`, '',
    ...campos.filter((c) => !SO_EXIBICAO.includes(c.tipo) && c.tipo !== 'assinatura' && dados[c.id] !== undefined && dados[c.id] !== null && dados[c.id] !== '')
      .map((c) => `${c.rotulo || c.id}: ${exibir(c, dados[c.id], { arquivos: [] })}`),
    '', `Ficha: ${URL_HUB}/r/${r.id}`].join('\n').slice(0, 8000);
  return { cria: f.funil_cria || 'nada', quando: f.funil_quando || 'ficha', contato: { nome, email, telefone }, pessoa, oportunidade, ligada, abertas, resumo };
}

// grava: pessoa (achada, escolhida ou nova), oportunidade (nova ou escolhida) e a interação com as respostas
export async function levarAoFunil(env, ferramenta, f, r, aux, escolha = {}) {
  if (f.acesso !== 'publico') throw new ErroApi(422, 'só as respostas de formulário público vão ao funil');
  if (!['enviada', 'concluida'].includes(r.estado)) throw new ErroApi(409, 'a resposta ainda não foi enviada');
  const cria = escolha.cria || f.funil_cria;
  if (!cria || cria === 'nada') throw new ErroApi(422, 'este formulário não leva respostas ao funil (Configurações › Funil)');
  if (r.oportunidade_id || (cria === 'contato' && r.pessoa_id)) throw new ErroApi(409, 'esta resposta já está no funil');
  const m = await montarFunil(env, f, r);
  let pessoaId = r.pessoa_id || null;
  if (!pessoaId && escolha.pessoa_id) {
    const p = await env.DB.prepare('SELECT id FROM pessoas WHERE id = ? AND arquivado_em IS NULL').bind(escolha.pessoa_id).first();
    if (!p) throw new ErroApi(422, 'contato não encontrado');
    pessoaId = p.id;
  }
  if (!pessoaId && m.pessoa && !escolha.nova_pessoa) pessoaId = m.pessoa.id;
  if (!pessoaId) {
    const base = { nome: m.contato.nome || m.contato.email || 'Sem nome', email: m.contato.email || null, confirmar_novo: true };
    const tel = m.contato.telefone ? { telefone: m.contato.telefone, whatsapp: m.contato.telefone } : {};
    try { pessoaId = (await aux.criar(env, ferramenta, 'pessoas', { ...base, ...tel }, { semPermissao: true })).registro.id; }
    catch (e) { if (!tel.telefone) throw e; pessoaId = (await aux.criar(env, ferramenta, 'pessoas', base, { semPermissao: true })).registro.id; }
  }
  let opoId = null;
  if (cria === 'oportunidade') {
    if (escolha.oportunidade_id) {
      const o = await env.DB.prepare('SELECT id FROM oportunidades WHERE id = ? AND arquivado_em IS NULL').bind(escolha.oportunidade_id).first();
      if (!o) throw new ErroApi(422, 'oportunidade não encontrada');
      opoId = o.id;
    } else {
      const nomeP = (await env.DB.prepare('SELECT nome FROM pessoas WHERE id = ?').bind(pessoaId).first())?.nome;
      opoId = (await aux.criar(env, ferramenta, 'oportunidades', {
        ...m.oportunidade, titulo: `${nomeP || m.contato.nome || 'Sem nome'} · ${f.funil_servico || f.nome}`.slice(0, 160),
        cliente_id: pessoaId, contato_pessoa_id: pessoaId, observacoes: `Veio do formulário “${f.nome}”.`,
      }, { semPermissao: true })).registro.id;
    }
  }
  await aux.criar(env, ferramenta, 'interacoes', {
    sobre_id: opoId || pessoaId, pessoa_id: pessoaId, tipo: 'mensagem',
    data: new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), resumo: m.resumo,
  }, { semPermissao: true });
  const nova = await atualizarResposta(env, ferramenta, r, { pessoa_id: pessoaId, oportunidade_id: opoId }, 'funil');
  return { registro: respostaParaEquipe(nova), pessoa_id: pessoaId, oportunidade_id: opoId };
}

// ---------------------------------------------------------------- PDF da resposta do cliente (0038)
// O editor monta o PDF (jsPDF, como as propostas) ao concluir e sobe como arquivo; aqui ele fica ligado à resposta
// e ao cartão do escopo (dono do arquivo). Cada novo PDF da mesma resposta é a versão seguinte; os antigos ficam.

export async function contextoPdf(env, r) {
  const f = await env.DB.prepare('SELECT * FROM formularios WHERE id = ?').bind(r.formulario_id).first();
  const pub = await publicacaoDe(env, f, r.publicacao);
  const l = r.link_id ? await env.DB.prepare('SELECT * FROM formularios_links WHERE id = ?').bind(r.link_id).first() : null;
  const alvo = l?.alvo_id || r.projeto_id || null;
  const resp = r.responsavel_id ? await env.DB.prepare(`SELECT COALESCE(e.nome_assinatura, p.nome) AS nome FROM equipe e
    JOIN pessoas p ON p.id = e.pessoa_id WHERE e.id = ?`).bind(r.responsavel_id).first() : null;
  let projeto = null;
  let cartao = null;
  const cartaoId = r.pdf_cartao_id || (alvo?.startsWith('esc_') ? alvo : null);
  if (cartaoId) {
    cartao = await env.DB.prepare('SELECT id, projeto_id, codigo, texto, fase_nome FROM escopo_cartoes WHERE id = ?').bind(cartaoId).first();
  }
  const prjId = cartao?.projeto_id || (alvo?.startsWith('prj_') ? alvo : null);
  if (prjId) projeto = await env.DB.prepare('SELECT id, codigo, nome FROM projetos WHERE id = ?').bind(prjId).first();
  const cartoes = projeto ? (await env.DB.prepare(`SELECT id, codigo, texto, fase_nome FROM escopo_cartoes WHERE projeto_id = ?
    AND arquivado_em IS NULL ORDER BY ordem`).bind(projeto.id).all()).results : [];
  const pdf = r.pdf_arquivo_id ? await env.DB.prepare('SELECT id, nome_original, tamanho, criado_em, legenda FROM arquivos WHERE id = ?').bind(r.pdf_arquivo_id).first() : null;
  return {
    formulario: { id: f.id, nome: f.nome, titulo: pub.dados.titulo || f.nome, publicacao: r.publicacao },
    ...(r.interna ? { interna: true, nome: r.titulo || null, responsavel: resp?.nome || null } : {}),
    cliente: l?.destinatario_nome || r.titulo || null, projeto, cartao, cartoes, pdf, versao: r.pdf_versao || 0,
  };
}

async function registrarPdf(env, ferramenta, r, corpo) {
  if (!r.link_id) throw new ErroApi(422, 'só as respostas de link de cliente viram PDF');
  if (r.estado !== 'concluida') throw new ErroApi(409, 'conclua a resposta antes de gerar o PDF');
  const arq = await env.DB.prepare('SELECT * FROM arquivos WHERE id = ? AND arquivado_em IS NULL').bind(String(corpo?.arquivo_id || '')).first();
  if (!arq || arq.tipo_mime !== 'application/pdf') throw new ErroApi(422, 'PDF não encontrado');
  let cartaoId = corpo?.cartao_id || r.pdf_cartao_id || null;
  const ctx = await contextoPdf(env, r);
  if (cartaoId && !ctx.cartoes.some((c) => c.id === cartaoId)) throw new ErroApi(422, 'cartão de outro projeto');
  if (!cartaoId && ctx.cartao) cartaoId = ctx.cartao.id;
  const dono = cartaoId || ctx.projeto?.id || r.id;
  await env.DB.prepare('UPDATE arquivos SET dono_id = ?, categoria = ?, visivel_cliente = 0, atualizado_em = ? WHERE id = ?')
    .bind(dono, 'outro', agoraISO(), arq.id).run();
  const nova = await atualizarResposta(env, ferramenta, r, {
    pdf_arquivo_id: arq.id, pdf_versao: Number(corpo?.versao_pdf) || (r.pdf_versao || 0) + 1, pdf_cartao_id: cartaoId,
  }, 'pdf');
  return { registro: respostaParaEquipe(nova), ...(await contextoPdf(env, nova)) };
}

// só troca o cartão do PDF que já existe
async function moverPdf(env, ferramenta, r, cartaoId) {
  if (!r.pdf_arquivo_id) throw new ErroApi(409, 'esta resposta ainda não tem PDF');
  const ctx = await contextoPdf(env, r);
  if (!ctx.cartoes.some((c) => c.id === cartaoId)) throw new ErroApi(422, 'cartão de outro projeto');
  await env.DB.prepare('UPDATE arquivos SET dono_id = ?, atualizado_em = ? WHERE id = ?').bind(cartaoId, agoraISO(), r.pdf_arquivo_id).run();
  const nova = await atualizarResposta(env, ferramenta, r, { pdf_cartao_id: cartaoId }, 'pdf');
  return { registro: respostaParaEquipe(nova), ...(await contextoPdf(env, nova)) };
}

// Arquivo de um campo: cria o registro (dono = a resposta) e guarda no R2. Só a equipe lê depois.
export async function receberArquivo(env, ferramenta, pub, r, campoId, url, request, aux) {
  if (!env.ARQUIVOS) throw new ErroApi(503, 'armazenamento de arquivos (R2) ainda não ligado');
  const c = pub.dados.campos.find((x) => x.id === campoId && (x.tipo === 'arquivo' || x.tipo === 'assinatura'));
  if (!c) throw new ErroApi(404, 'campo de arquivo não encontrado');
  const assinatura = c.tipo === 'assinatura';
  const nome = assinatura ? 'assinatura.png' : String(url.searchParams.get('nome') || 'arquivo').replace(/[\\/\u0000-\u001f]/g, '').slice(0, 200) || 'arquivo';
  const ext = extensao(nome);
  if (c.tipos_arquivo?.length && !c.tipos_arquivo.includes(ext)) {
    throw new ErroApi(415, `${c.rotulo}: só ${c.tipos_arquivo.map((t) => t.toUpperCase()).join(', ')}`);
  }
  const max = assinatura ? 1048576 : (c.max_mb || MAX_MB_PADRAO) * 1048576;
  const declarado = Number(request.headers.get('Content-Length') || 0);
  if (declarado > max) throw new ErroApi(413, `${c.rotulo}: no máximo ${c.max_mb || MAX_MB_PADRAO} MB`);
  const ja = await env.DB.prepare(`SELECT count(*) AS n FROM arquivos WHERE dono_id = ? AND arquivado_em IS NULL`).bind(r.id).first();
  const maxTotal = pub.dados.campos.filter((x) => x.tipo === 'arquivo').reduce((s, x) => s + (x.max || 1), 0) * 2
    + pub.dados.campos.filter((x) => x.tipo === 'assinatura').length * 4;
  if ((ja?.n || 0) >= maxTotal) throw new ErroApi(429, 'arquivos demais nesta resposta');
  const corpo = await request.arrayBuffer();
  if (!corpo.byteLength) throw new ErroApi(422, 'arquivo vazio');
  if (corpo.byteLength > max) throw new ErroApi(413, `${c.rotulo}: no máximo ${assinatura ? 1 : c.max_mb || MAX_MB_PADRAO} MB`);
  // a assinatura é sempre um PNG (desenhado no quadro da página): confere a assinatura do arquivo, não o nome
  if (assinatura && ![0x89, 0x50, 0x4e, 0x47].every((b, i) => new Uint8Array(corpo)[i] === b)) throw new ErroApi(415, 'assinatura: só PNG');
  const tipo = assinatura ? 'image/png' : (request.headers.get('Content-Type') || 'application/octet-stream').slice(0, 100);
  const { registro } = await aux.criar(env, ferramenta, 'arquivos', {
    dono_id: r.id, nome_original: nome, tipo_mime: tipo, categoria: 'outro', tamanho: corpo.byteLength, legenda: campoId,
  }, { semPermissao: true });
  await env.ARQUIVOS.put(`arq/${registro.id}`, corpo, { httpMetadata: { contentType: tipo } });
  await env.DB.prepare('UPDATE arquivos SET variantes = ? WHERE id = ?').bind('g', registro.id).run();
  return { arquivo: { id: registro.id, nome: nome, tamanho: corpo.byteLength, campo: campoId } };
}

// ---------------------------------------------------------------- links de cliente

async function linkPorToken(env, token) {
  if (!/^[a-z0-9]{20,64}$/.test(String(token || ''))) throw new ErroApi(404, 'nao_encontrado');
  const l = await env.DB.prepare('SELECT * FROM formularios_links WHERE token = ?').bind(token).first();
  if (!l || l.arquivado_em) throw new ErroApi(404, 'nao_encontrado');
  if (l.expira_em && new Date().toISOString() >= l.expira_em) throw new ErroApi(410, 'expirado');
  const f = await env.DB.prepare('SELECT * FROM formularios WHERE id = ?').bind(l.formulario_id).first();
  if (!f || f.arquivado_em || !f.publicado_numero) throw new ErroApi(404, 'nao_encontrado');
  const r = await env.DB.prepare('SELECT * FROM respostas WHERE link_id = ? AND arquivado_em IS NULL').bind(l.id).first();
  return { l, f, r };
}

// O cliente responde sempre o retrato com que começou; se ainda não começou, o último publicado.
export async function publicacaoDe(env, f, numero) {
  const p = await env.DB.prepare(`SELECT numero, dados FROM formularios_publicacoes WHERE formulario_id = ? AND numero = ?`)
    .bind(f.id, numero ?? f.publicado_numero).first();
  if (!p) throw new ErroApi(404, 'nao_encontrado');
  return { numero: p.numero, dados: lerJson(p.dados, null) };
}

async function criarLink(env, ferramenta, f, corpo, aux) {
  if (f.acesso !== 'cliente' || f.interno) throw new ErroApi(422, 'links privados são só dos formulários de cliente');
  if (!f.publicado_numero) throw new ErroApi(422, 'publique o formulário antes de gerar links');
  const valores = aux.validar('formularios_links', { ...corpo, formulario_id: f.id });
  if (valores.alvo_id) await aux.conferirReferencias(env, 'formularios_links', valores);
  const id = novoId('flk');
  const token = aleatorio(32);
  const agora = agoraISO();
  const linha = { id, criado_em: agora, atualizado_em: agora, criado_por: ferramenta, atualizado_por: ferramenta, versao: 1,
    arquivado_em: null, ...valores, token };
  const cols = Object.keys(linha);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO formularios_links (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...cols.map((k) => linha[k])),
    env.DB.prepare(`INSERT INTO historico (registro_id, tabela, acao, por, em, mudancas) VALUES (?, 'formularios_links', 'criar', ?, ?, ?)`)
      .bind(id, ferramenta, agora, JSON.stringify(valores)),
  ]);
  const url = urlLink(env, token);
  let convite = null;
  if (corpo.enviar_convite) {
    if (!valores.destinatario_email) throw new ErroApi(422, 'para enviar o convite, informe o e-mail');
    convite = await despachar(env, [mensagemConvite(f, linha, url)]);
  }
  const { token: _t, ...semToken } = linha;
  return { registro: semToken, url, convite };
}

// ---------------------------------------------------------------- e-mails

const valorLegivel = (c, v, arquivos) => exibir(c, v, { arquivos });

export function textoDasRespostas(campos, dados, arquivos) {
  const linhas = [];
  for (const c of campos) {
    if (c.tipo === 'secao') { if (secaoTemResposta(campos, c, dados)) linhas.push('', `— ${c.rotulo} —`); continue; }
    if ((SO_EXIBICAO.includes(c.tipo) && c.tipo !== 'automatico') || !(c.id in dados)) continue;
    if (c.tipo === 'tabela' || c.tipo === 'pessoas') {
      linhas.push(`${c.rotulo}:`);
      for (const linha of dados[c.id]) linhas.push(`  · ${c.colunas.map((k) => exibir(k, linha[k.id])).filter(Boolean).join(' · ')}`);
      continue;
    }
    linhas.push(`${c.rotulo}: ${valorLegivel(c, dados[c.id], arquivos)}`);
  }
  return linhas.join('\n').trim();
}

function mensagemConvite(f, l, url) {
  const nome = l.destinatario_nome ? `Olá, ${l.destinatario_nome.split(' ')[0]}.` : 'Olá.';
  return {
    tipo: 'externo', para: [l.destinatario_email],
    assunto: `${f.titulo || f.nome} · Odisse`,
    texto: [nome, '', `O Odisse preparou um formulário para você: ${f.titulo || f.nome}.`,
      'Você pode responder aos poucos; o que for preenchido fica salvo.', '', url, '',
      'Odisse, Estúdio de Arquitetura e Design'].join('\n'),
  };
}

async function avisarResposta(env, f, pub, r, { reenvio = false } = {}) {
  const msgs = [];
  const dados = lerJson(r.dados, {});
  const arquivos = await arquivosDaResposta(env, r.id);
  const equipe = emailsDe(f.avisar_emails);
  const imediato = f.avisar_quando === 'cada' && equipe.length;
  if (imediato) {
    let quem = r.titulo || 'alguém';
    if (r.link_id) {
      const l = await env.DB.prepare('SELECT destinatario_nome FROM formularios_links WHERE id = ?').bind(r.link_id).first();
      quem = l?.destinatario_nome || quem;
    }
    msgs.push({
      tipo: 'equipe', para: equipe, chave: 'equipe',
      assunto: `${reenvio ? 'Resposta alterada' : 'Nova resposta'} · ${f.nome} · ${quem}`,
      texto: [`${quem} ${reenvio ? 'alterou a resposta de' : 'respondeu'} "${f.nome}".`, r.origem ? `Origem: ${r.origem}` : null, '',
        textoDasRespostas(pub.dados.campos, dados, arquivos), '', `Abrir no Universo: ${urlResposta(r.id)}`]
        .filter((x) => x !== null).join('\n'),
      responder_para: r.email || undefined,
    });
  }
  const confirmar = pub.dados.confirmar_campo && dados[pub.dados.confirmar_campo] && !reenvio;
  if (confirmar) msgs.push(mensagemConfirmacao(pub.dados, dados));
  const res = msgs.length ? await despachar(env, msgs) : { enviados: [], falhas: [] };
  // aviso à equipe resolvido: saiu agora, ou não há o que avisar já (sem e-mails ou "nunca");
  // no resumo diário, fica pendente para a rotina
  const equipeOk = imediato ? res.enviados.includes('equipe') : f.avisar_quando !== 'diario' || !equipe.length;
  if (equipeOk) await env.DB.prepare('UPDATE respostas SET avisado_em = ? WHERE id = ?').bind(agoraISO(), r.id).run();
  // confirmação que não saiu fica pendente: a rotina diária tenta de novo
  if (confirmar) await env.DB.prepare('UPDATE respostas SET confirmacao = ? WHERE id = ?').bind(res.enviados.includes('confirmacao') ? 'enviada' : 'pendente', r.id).run();
  return res;
}

const mensagemConfirmacao = (retrato, dados) => ({
  tipo: 'externo', para: [dados[retrato.confirmar_campo]], chave: 'confirmacao',
  assunto: `Recebemos sua resposta · ${retrato.titulo}`,
  texto: [retrato.texto_final || 'Recebemos sua resposta. Obrigado.', '', 'Odisse, Estúdio de Arquitetura e Design'].join('\n'),
});

// Envia pelo correio (../correio.js) ou pelo injetado nos testes. Nunca lança: devolve o que saiu e o que falhou.
export async function despachar(env, msgs) {
  let enviar = env.correio;
  if (!enviar) {
    try { enviar = (await import('../correio.js')).enviar; } catch (e) {
      return { enviados: [], falhas: msgs.map((m) => ({ chave: m.chave, erro: 'correio indisponível' })) };
    }
  }
  const enviados = [];
  const falhas = [];
  for (const m of msgs) {
    try { await enviar(env, m); enviados.push(m.chave || m.tipo); } catch (e) {
      console.warn('formularios: e-mail não saiu', m.tipo, e?.message);
      falhas.push({ chave: m.chave || m.tipo, erro: String(e?.message || e) });
    }
  }
  return { enviados, falhas };
}

// ---------------------------------------------------------------- rotina diária (cron do hub)
// 1. resumo diário (e o que não saiu na hora); 2. rascunhos públicos abandonados; 3. prazo de guarda.
export async function rotina(env, agora = new Date()) {
  const out = { resumos: 0, avisos: 0, rascunhos: 0, guardados: 0 };
  const iso = agora.toISOString();
  // 1. pendentes: tudo do resumo diário + o 'cada' que falhou há mais de 10 min
  const { results: pend } = await env.DB.prepare(`SELECT r.*, f.nome AS f_nome, f.avisar_emails, f.avisar_quando
    FROM respostas r JOIN formularios f ON f.id = r.formulario_id
    WHERE r.avisado_em IS NULL AND r.estado <> 'rascunho' AND r.arquivado_em IS NULL
      AND (f.avisar_quando = 'diario' OR (f.avisar_quando = 'cada' AND r.enviada_em < ?))
    ORDER BY r.enviada_em`).bind(new Date(agora.getTime() - 10 * 60e3).toISOString()).all();
  const porForm = new Map();
  for (const r of pend) {
    if (!porForm.has(r.formulario_id)) porForm.set(r.formulario_id, []);
    porForm.get(r.formulario_id).push(r);
  }
  for (const [, rs] of porForm) {
    const para = emailsDe(rs[0].avisar_emails);
    const marcar = () => env.DB.prepare(`UPDATE respostas SET avisado_em = ? WHERE id IN (${rs.map(() => '?').join(',')})`)
      .bind(iso, ...rs.map((r) => r.id)).run();
    if (!para.length) { await marcar(); continue; }
    const n = rs.length;
    const res = await despachar(env, [{
      tipo: 'equipe', para, chave: 'resumo',
      assunto: `${n} ${n === 1 ? 'resposta' : 'respostas'} · ${rs[0].f_nome}`,
      texto: [`Respostas de "${rs[0].f_nome}" que ainda não tinham sido avisadas:`, '',
        ...rs.map((r) => `· ${r.titulo || 'sem nome'} (${(r.enviada_em || '').slice(0, 10)}) — ${r.interna ? urlPreenchimento(r.id) : urlResposta(r.id)}`)].join('\n'),
    }]);
    if (res.enviados.length) { await marcar(); out.resumos++; out.avisos += n; }
  }
  // 1b. confirmações a quem respondeu que não saíram: tenta por 3 dias, depois desiste
  const { results: semConfirmar } = await env.DB.prepare(`SELECT r.id, r.dados, r.enviada_em, p.dados AS retrato
    FROM respostas r JOIN formularios_publicacoes p ON p.formulario_id = r.formulario_id AND p.numero = r.publicacao
    WHERE r.confirmacao = 'pendente' AND r.arquivado_em IS NULL`).all();
  out.confirmacoes = 0;
  for (const r of semConfirmar) {
    if (Date.parse(r.enviada_em) < agora.getTime() - 3 * 864e5) {
      await env.DB.prepare(`UPDATE respostas SET confirmacao = 'falhou' WHERE id = ?`).bind(r.id).run();
      continue;
    }
    const res = await despachar(env, [mensagemConfirmacao(lerJson(r.retrato, {}), lerJson(r.dados, {}))]);
    if (res.enviados.length) { await env.DB.prepare(`UPDATE respostas SET confirmacao = 'enviada' WHERE id = ?`).bind(r.id).run(); out.confirmacoes++; }
  }
  // 2. rascunhos públicos (envio de arquivos que não terminou): arquivados com os arquivos depois de 48 h; nos
  //    formulários que registram incompletas, 30 dias depois da última mudança. Os dados digitados são apagados.
  const corte = new Date(agora.getTime() - RASCUNHO_PUBLICO_HORAS * 3600e3).toISOString();
  const corteIncompleta = new Date(agora.getTime() - INCOMPLETA_DIAS * 864e5).toISOString();
  const { results: velhos } = await env.DB.prepare(`SELECT r.id FROM respostas r JOIN formularios f ON f.id = r.formulario_id
    WHERE r.link_id IS NULL AND r.interna = 0 AND r.estado = 'rascunho' AND r.arquivado_em IS NULL
      AND (CASE WHEN f.registrar_incompletas = 1 THEN r.atualizado_em < ? ELSE r.criado_em < ? END)`).bind(corteIncompleta, corte).all();
  if (velhos.length) {
    const ids = velhos.map((v) => v.id);
    const q = ids.map(() => '?').join(',');
    await env.DB.batch([
      env.DB.prepare(`UPDATE respostas SET arquivado_em = ?, dados = '{}', titulo = NULL, email = NULL WHERE id IN (${q})`).bind(iso, ...ids),
      env.DB.prepare(`UPDATE arquivos SET arquivado_em = ? WHERE dono_id IN (${q}) AND arquivado_em IS NULL`).bind(iso, ...ids),
    ]);
    out.rascunhos = ids.length;
  }
  // 3. prazo de guarda por formulário (guardar_meses): resposta e arquivos arquivados
  const { results: comPrazo } = await env.DB.prepare(`SELECT id, guardar_meses FROM formularios WHERE guardar_meses IS NOT NULL`).all();
  for (const f of comPrazo) {
    const lim = new Date(agora);
    lim.setUTCMonth(lim.getUTCMonth() - f.guardar_meses);
    const { results: vencidas } = await env.DB.prepare(`SELECT id FROM respostas WHERE formulario_id = ? AND arquivado_em IS NULL
      AND interna = 0 AND COALESCE(enviada_em, criado_em) < ?`).bind(f.id, lim.toISOString()).all();
    if (!vencidas.length) continue;
    const ids = vencidas.map((v) => v.id);
    const q = ids.map(() => '?').join(',');
    await env.DB.batch([
      env.DB.prepare(`UPDATE respostas SET arquivado_em = ? WHERE id IN (${q})`).bind(iso, ...ids),
      env.DB.prepare(`UPDATE arquivos SET arquivado_em = ? WHERE dono_id IN (${q}) AND arquivado_em IS NULL`).bind(iso, ...ids),
      ...ids.map((id) => env.DB.prepare(`INSERT INTO historico (registro_id, tabela, acao, por, em, mudancas)
        VALUES (?, 'respostas', 'arquivar', 'maquina', ?, '{"motivo":"prazo de guarda"}')`).bind(id, iso)),
    ]);
    out.guardados += ids.length;
  }
  return out;
}

// Para a Início: respostas enviadas e ainda não lidas, por formulário.
export async function novidades(env) {
  const { results } = await env.DB.prepare(`SELECT f.id AS formulario_id, f.nome, count(*) AS novas
    FROM respostas r JOIN formularios f ON f.id = r.formulario_id
    WHERE r.arquivado_em IS NULL AND r.estado = 'enviada' AND r.lida_em IS NULL
    GROUP BY f.id ORDER BY max(r.enviada_em) DESC`).all();
  return results;
}

// ---------------------------------------------------------------- rotas

export const respostaParaEquipe = (r) => ({ ...r, chave_hash: undefined, dados: lerJson(r.dados, {}) });

export async function rotasFormularios(env, ferramenta, m, partes, corpo, url, request, aux) {
  const [rota, a, b, c, d] = partes;

  // ---- página pública (e prévia do hub)
  if (rota === 'formularios' && (a === 'publico' || a === 'link' || a === 'previa')) {
    if (!['formularios', 'hub'].includes(ferramenta)) throw new ErroApi(403, 'esta ferramenta não pode ver isto');

    // prévia do rascunho: só leitura; a página confere as respostas e mostra o fim sem enviar
    if (a === 'previa') {
      if ((c && c !== 'imagem') || m !== 'GET') throw new ErroApi(405, 'a prévia não recebe respostas');
      const { f, expira_em } = await lerPrevia(env, b);
      const retrato = retratoDe(f);
      if (c) return imagemDoFormulario(env, retrato.campos, d, url);
      const auto = await automaticos(env, retrato.campos, null);
      for (const x of retrato.campos) if (x.tipo === 'automatico' && !auto[x.id] && EXEMPLOS_AUTOMATICOS[x.fonte]) auto[x.id] = EXEMPLOS_AUTOMATICOS[x.fonte];
      return { formulario: { ...paraPagina(f, { numero: 0, dados: retrato }), medicao: undefined }, aberto: true, automaticos: auto,
        previa: { salvo_em: f.atualizado_em, expira_em, publicado: !!f.publicado_numero } };
    }

    if (a === 'publico') {
      const f = await formularioPorSlug(env, b);
      if (!f || f.acesso !== 'publico' || !f.publicado_numero) throw new ErroApi(404, 'nao_encontrado');
      const pub = await publicacaoDe(env, f);
      if (!c && m === 'GET') {
        const s = await situacaoPublica(env, f);
        return { formulario: paraPagina(f, pub), ...s, url: urlPublica(env, f.slug), automaticos: await automaticos(env, pub.dados.campos, null),
          incompletas: !!f.registrar_incompletas };
      }
      if (c === 'imagem' && m === 'GET') return imagemDoFormulario(env, pub.dados.campos, d, url);
      if (c !== 'respostas') throw new ErroApi(404, 'rota não encontrada');
      await exigirAberto(env, f);
      // novo: envio direto, ou rascunho para receber arquivos
      if (!d && m === 'POST') {
        if (corpo?.enviar === false) {
          const chave = aleatorio(32);
          const r = await inserirResposta(env, ferramenta, { formulario_id: f.id, publicacao: pub.numero, chave_hash: await sha256(chave),
            origem: corpo?.origem ? String(corpo.origem).slice(0, 120) : null });
          return { id: r.id, chave, criado: true };
        }
        // valida antes de criar: nada de resposta em branco no banco
        validarDados(pub.dados.campos, corpo?.dados, { final: true, arquivosDa: new Set() });
        const r = await inserirResposta(env, ferramenta, { formulario_id: f.id, publicacao: pub.numero });
        return { ...(await enviarResposta(env, ferramenta, f, pub, r, corpo?.dados, corpo?.origem, aux)), criado: true };
      }
      // rascunho público: só com a chave
      const r = await env.DB.prepare('SELECT * FROM respostas WHERE id = ? AND formulario_id = ? AND link_id IS NULL').bind(d, f.id).first();
      const chave = m === 'PUT' ? url.searchParams.get('chave') : corpo?.chave;
      if (!r || r.arquivado_em || !r.chave_hash || r.chave_hash !== (await sha256(String(chave || '')))) throw new ErroApi(404, 'nao_encontrado');
      if (r.estado !== 'rascunho') throw new ErroApi(409, 'esta resposta já foi enviada');
      const pubR = await publicacaoDe(env, f, r.publicacao);
      if (partes[5] === 'arquivos' && partes[6] && m === 'PUT') return receberArquivo(env, ferramenta, pubR, r, partes[6], url, request, aux);
      if (partes[5] === 'enviar' && m === 'POST') return enviarResposta(env, ferramenta, f, pubR, r, corpo?.dados, corpo?.origem, aux);
      // respostas incompletas: guarda o que foi digitado como está (a conferência é no envio)
      if (partes[5] === 'salvar' && m === 'POST') {
        if (!f.registrar_incompletas) throw new ErroApi(403, 'este formulário não salva aos poucos');
        const dados = validarDados(pubR.dados.campos, corpo?.dados, { final: false });
        const { titulo, email } = quemRespondeu(pubR.dados, dados);
        const nova = await atualizarResposta(env, ferramenta, r, { dados: JSON.stringify(dados), titulo, email }, 'salvar');
        return { id: nova.id, salvo_em: nova.atualizado_em };
      }
      throw new ErroApi(404, 'rota não encontrada');
    }

    // link privado do cliente
    const { l, f, r } = await linkPorToken(env, b);
    const pub = await publicacaoDe(env, f, r?.publicacao);
    if (!c && m === 'GET') {
      return {
        formulario: paraPagina(f, pub),
        destinatario_nome: l.destinatario_nome,
        automaticos: await automaticos(env, pub.dados.campos, l),
        resposta: r ? { estado: r.estado, dados: lerJson(r.dados, {}), enviada_em: r.enviada_em, pedido_ajuste: r.pedido_ajuste,
          arquivos: (await arquivosDaResposta(env, r.id)).map((x) => ({ id: x.id, nome: x.nome_original, tamanho: x.tamanho })) } : null,
      };
    }
    if (c === 'imagem' && m === 'GET') return imagemDoFormulario(env, pub.dados.campos, d, url);
    if (r?.estado === 'concluida') throw new ErroApi(409, 'concluida', { detalhe: 'o estúdio já concluiu esta resposta' });
    const garantir = async () => r || inserirResposta(env, ferramenta, { formulario_id: f.id, publicacao: pub.numero, link_id: l.id });
    if (!c && m === 'POST') {
      const atual = await garantir();
      if (corpo?.enviar) return enviarResposta(env, ferramenta, f, pub, atual, corpo?.dados, null);
      const dados = validarDados(pub.dados.campos, corpo?.dados, { final: false });
      const nova = await atualizarResposta(env, ferramenta, atual, { dados: JSON.stringify(dados) }, 'salvar');
      return { id: nova.id, estado: nova.estado, salvo_em: nova.atualizado_em };
    }
    if (c === 'arquivos' && d && m === 'PUT') return receberArquivo(env, ferramenta, pub, await garantir(), d, url, request, aux);
    throw new ErroApi(404, 'rota não encontrada');
  }

  if (ferramenta === 'formularios') throw new ErroApi(403, 'esta ferramenta não pode ver isto');

  // ---- equipe
  if (rota === 'formularios' && a === 'novidades' && m === 'GET') {
    aux.exigir('respostas', ferramenta, 'L');
    return { itens: await novidades(env) };
  }
  if (rota === 'formularios' && a && b) {
    if (!a.startsWith('frm_')) return undefined;
    aux.exigir('formularios', ferramenta, b === 'painel' || b === 'respostas' ? 'L' : 'E');
    const f = await env.DB.prepare('SELECT * FROM formularios WHERE id = ?').bind(a).first();
    if (!f) throw new ErroApi(404, 'não encontrado');
    if (b === 'publicar' && m === 'POST') {
      if (f.arquivado_em) throw new ErroApi(409, 'formulário arquivado: restaure antes de publicar');
      if (Number(corpo?.versao) !== f.versao) throw new ErroApi(409, 'conflito', { registro: f });
      return publicar(env, ferramenta, f, aux);
    }
    if (b === 'previa' && m === 'POST') return criarPrevia(env, f.id);
    if (b === 'excluir' && m === 'POST') {
      if (Number(corpo?.versao) !== f.versao) throw new ErroApi(409, 'conflito', { registro: f });
      return excluir(env, ferramenta, f, corpo);
    }
    if (b === 'abandono' && m === 'GET') return abandono(env, f, Number(url.searchParams.get('dias')) || INCOMPLETA_DIAS);
    if (b === 'painel' && m === 'GET') {
      const u = await ultimaPublicacao(env, f.id);
      const pendente = !u || u.assinatura !== (await sha256(JSON.stringify(retratoDe(f))));
      const { results: cont } = await env.DB.prepare(`SELECT estado, count(*) AS n, sum(lida_em IS NULL) AS nao_lidas FROM respostas
        WHERE formulario_id = ? AND arquivado_em IS NULL GROUP BY estado`).bind(f.id).all();
      const { results: links } = await env.DB.prepare(`SELECT l.id, l.alvo_id, l.destinatario_nome, l.destinatario_email, l.expira_em,
        l.criado_em, l.arquivado_em, r.id AS resposta_id, r.estado AS resposta_estado, r.enviada_em
        FROM formularios_links l LEFT JOIN respostas r ON r.link_id = l.id AND r.arquivado_em IS NULL
        WHERE l.formulario_id = ? ORDER BY l.criado_em DESC LIMIT 200`).bind(f.id).all();
      return {
        guardadas: await contarGuardadas(env, f.id), // quantas respostas iriam junto se o formulário fosse excluído
        formulario: f, pendente, publicacao: u ? { numero: u.numero, publicado_em: u.publicado_em } : null,
        situacao: f.acesso === 'publico' ? await situacaoPublica(env, f) : null,
        url: f.acesso === 'publico' ? urlPublica(env, f.slug) : null,
        contagem: Object.fromEntries(cont.map((x) => [x.estado, { total: x.n, nao_lidas: x.nao_lidas }])),
        incompletas: (await env.DB.prepare(`SELECT count(*) AS n FROM respostas WHERE formulario_id = ? AND arquivado_em IS NULL
          AND estado = 'rascunho' AND dados <> '{}' AND atualizado_em < ?`).bind(f.id, new Date(Date.now() - INCOMPLETA_MINUTOS * 60e3).toISOString()).first())?.n || 0,
        links,
      };
    }
    if (b === 'respostas' && m === 'GET') {
      const p = url.searchParams;
      const conds = ['formulario_id = ?', 'arquivado_em IS NULL'];
      const args = [f.id];
      if (p.get('estado') === 'incompleta') {
        conds.push("estado = 'rascunho'", "dados <> '{}'", 'atualizado_em < ?');
        args.push(new Date(Date.now() - INCOMPLETA_MINUTOS * 60e3).toISOString());
      } else if (p.get('estado')) { conds.push('estado = ?'); args.push(p.get('estado')); } else conds.push("estado <> 'rascunho'");
      const limite = Math.min(Math.max(parseInt(p.get('limite') || '100', 10) || 100, 1), 500);
      const de = Math.max(parseInt(p.get('de') || '0', 10) || 0, 0);
      const { results } = await env.DB.prepare(`SELECT * FROM respostas WHERE ${conds.join(' AND ')}
        ORDER BY COALESCE(enviada_em, criado_em) DESC LIMIT ? OFFSET ?`).bind(...args, limite, de).all();
      const { results: arqs } = results.length ? await env.DB.prepare(`SELECT id, dono_id, nome_original, tipo_mime, tamanho FROM arquivos
        WHERE dono_id IN (${results.map(() => '?').join(',')}) AND arquivado_em IS NULL`).bind(...results.map((r) => r.id)).all() : { results: [] };
      const pubs = {};
      for (const n of new Set(results.map((r) => r.publicacao))) pubs[n] = (await publicacaoDe(env, f, n)).dados.campos;
      // coluna Funil: a etapa da oportunidade ligada (0038)
      const opoIds = [...new Set(results.map((r) => r.oportunidade_id).filter(Boolean))];
      const etapas = opoIds.length ? Object.fromEntries((await env.DB.prepare(`SELECT id, etapa_funil FROM oportunidades
        WHERE id IN (${opoIds.map(() => '?').join(',')})`).bind(...opoIds).all()).results.map((o) => [o.id, o.etapa_funil])) : {};
      return {
        itens: results.map((r) => ({ ...respostaParaEquipe(r), arquivos: arqs.filter((x) => x.dono_id === r.id),
          etapa_funil: r.oportunidade_id ? etapas[r.oportunidade_id] || null : null })),
        campos: pubs, proximo: results.length === limite ? de + limite : null,
      };
    }
    if (b === 'links' && m === 'POST') {
      if (f.arquivado_em) throw new ErroApi(409, 'formulário arquivado');
      return { ...(await criarLink(env, ferramenta, f, corpo || {}, aux)), criado: true };
    }
    return undefined; // arquivar, restaurar, historico e versoes são as rotas comuns (api.js)
  }
  if (rota === 'formularios-links' && a && b === 'url' && m === 'GET') {
    aux.exigir('formularios_links', ferramenta, 'L');
    const l = await env.DB.prepare('SELECT token FROM formularios_links WHERE id = ?').bind(a).first();
    if (!l) throw new ErroApi(404, 'não encontrado');
    return { url: urlLink(env, l.token) };
  }
  if (rota === 'respostas' && a && (b === 'funil' || b === 'pdf')) {
    aux.exigir('respostas', ferramenta, m === 'GET' ? 'L' : 'E');
    const r = await env.DB.prepare('SELECT * FROM respostas WHERE id = ?').bind(a).first();
    if (!r || r.arquivado_em) throw new ErroApi(404, 'não encontrado');
    if (b === 'funil') {
      const f = await env.DB.prepare('SELECT * FROM formularios WHERE id = ?').bind(r.formulario_id).first();
      if (m === 'GET') return montarFunil(env, f, r);
      if (m === 'POST') {
        if (Number(corpo?.versao) !== r.versao) throw new ErroApi(409, 'conflito', { registro: respostaParaEquipe(r) });
        return levarAoFunil(env, ferramenta, f, r, aux, {
          pessoa_id: corpo?.pessoa_id || null, oportunidade_id: corpo?.oportunidade_id || null, nova_pessoa: !!corpo?.nova_pessoa,
        });
      }
    }
    if (b === 'pdf') {
      if (m === 'GET') return contextoPdf(env, r);
      if (m === 'POST') {
        if (Number(corpo?.versao) !== r.versao) throw new ErroApi(409, 'conflito', { registro: respostaParaEquipe(r) });
        return corpo?.arquivo_id ? registrarPdf(env, ferramenta, r, corpo) : moverPdf(env, ferramenta, r, String(corpo?.cartao_id || ''));
      }
    }
    throw new ErroApi(405, 'método não aceito');
  }
  if (rota === 'respostas' && a && ['lida', 'reabrir', 'concluir'].includes(b) && m === 'POST') {
    aux.exigir('respostas', ferramenta, 'E');
    const r = await env.DB.prepare('SELECT * FROM respostas WHERE id = ?').bind(a).first();
    if (!r || r.arquivado_em) throw new ErroApi(404, 'não encontrado');
    if (b === 'lida') {
      if (r.lida_em) return { registro: respostaParaEquipe(r), semMudanca: true };
      return { registro: respostaParaEquipe(await atualizarResposta(env, ferramenta, r, { lida_em: agoraISO() }, 'ler')) };
    }
    if (Number(corpo?.versao) !== r.versao) throw new ErroApi(409, 'conflito', { registro: respostaParaEquipe(r) });
    if (r.interna) throw new ErroApi(422, 'os formulários do estúdio se finalizam e se reabrem em Documentos');
    if (!r.link_id) throw new ErroApi(422, 'só as respostas de link de cliente se reabrem ou concluem');
    if (r.estado !== 'enviada') throw new ErroApi(409, `a resposta está "${r.estado}"`);
    if (b === 'concluir') {
      return { registro: respostaParaEquipe(await atualizarResposta(env, ferramenta, r, { estado: 'concluida', lida_em: r.lida_em || agoraISO() }, 'concluir')) };
    }
    const pedido = String(corpo?.pedido || '').trim().slice(0, 3000);
    if (!pedido) throw new ErroApi(422, 'Pedido: diga ao cliente o que ajustar');
    const nova = await atualizarResposta(env, ferramenta, r, { estado: 'reaberta', pedido_ajuste: pedido }, 'reabrir');
    const l = await env.DB.prepare('SELECT * FROM formularios_links WHERE id = ?').bind(r.link_id).first();
    const f = await env.DB.prepare('SELECT * FROM formularios WHERE id = ?').bind(r.formulario_id).first();
    let aviso = { enviados: [], falhas: [{ chave: 'ajuste', erro: 'link sem e-mail do cliente' }] };
    if (l?.destinatario_email && !l.arquivado_em) {
      aviso = await despachar(env, [{
        tipo: 'externo', para: [l.destinatario_email], chave: 'ajuste',
        assunto: `Ajuste pedido · ${f.titulo || f.nome}`,
        texto: [l.destinatario_nome ? `Olá, ${l.destinatario_nome.split(' ')[0]}.` : 'Olá.', '',
          `O Odisse pediu um ajuste na sua resposta a "${f.titulo || f.nome}":`, '', pedido, '', urlLink(env, l.token), '',
          'Odisse, Estúdio de Arquitetura e Design'].join('\n'),
      }]);
    }
    return { registro: respostaParaEquipe(nova), aviso };
  }
  return undefined;
}
