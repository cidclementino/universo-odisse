-- Universo — migração 0033: formulários (Cid, 11/12/2026). Substitui o Zite.
--
-- Um formulário é editado no hub (rascunho vivo em `campos`) e publicado como retrato numerado
-- (formularios_publicacoes). A página pública (Worker formularios-odisse, f.odisse.com.br) só lê o retrato
-- publicado; cada resposta guarda o número do retrato que respondeu, então mudar o formulário não bagunça as
-- respostas antigas.
--
-- Dois acessos, o mesmo construtor:
--   publico  link aberto: f.odisse.com.br/<slug> (candidatura, contato, LP). Pode abrir e fechar em datas e ter
--            limite de respostas. A origem vem no link (?origem=contato).
--   cliente  link privado por pessoa e assunto (formularios_links): f.odisse.com.br/r/<token>. A resposta fica
--            ligada ao alvo (projeto, cartão do escopo, oportunidade), pode ser salva aos poucos, reaberta pela
--            equipe (pedido de ajuste) e concluída.
--
-- Campos (JSON, o mesmo vocabulário dos padrões do PGT, 0024, mais os tipos de formulário público):
--   [{ id, tipo, rotulo, ajuda?, obrig?, opcoes?, multipla?, max?, tipos_arquivo?, max_mb?, texto?, se? }]
--   tipo = secao | paragrafo | texto | texto_longo | email | telefone | data | numero | escolha | marcar | link
--          | arquivo | consentimento | tabela | pessoas | assinatura | automatico
--   se = { campo, valor } (valor ou lista de valores): o campo só aparece (e só é exigido) quando bate.
--
-- Avisos por e-mail (worker/correio.js):
--   equipe: avisar_emails (endereços verificados no Email Routing da Cloudflare), a cada resposta ou num resumo
--           diário (avisar_quando). Para os links de cliente, também quando ele conclui ou altera.
--   quem respondeu: confirmação (confirmar_campo = id do campo de e-mail) e, no link do cliente, o pedido de
--           ajuste. Sai por um serviço de envio (Resend); sem a chave, não sai e a API diz que não saiu.
--
-- Respostas guardam dados pessoais: ficam fora da busca e o histórico registra só o nome dos campos.
-- Arquivos enviados vão para o R2 privado (arquivos.dono_id = rsp_…), nunca públicos.

CREATE TABLE formularios (
  id               TEXT PRIMARY KEY CHECK (id LIKE 'frm\_%' ESCAPE '\'),
  criado_em        TEXT NOT NULL,
  atualizado_em    TEXT NOT NULL,
  criado_por       TEXT,
  atualizado_por   TEXT,
  versao           INTEGER NOT NULL DEFAULT 1,
  arquivado_em     TEXT,
  nome             TEXT NOT NULL,
  slug             TEXT NOT NULL CHECK (slug GLOB '[a-z0-9]*' AND slug NOT GLOB '*[^a-z0-9-]*'),
  acesso           TEXT NOT NULL DEFAULT 'publico' CHECK (acesso IN ('publico', 'cliente')),
  nucleo           TEXT,
  titulo           TEXT,                 -- o que a página mostra (o nome é interno)
  descricao        TEXT,                 -- texto de abertura
  texto_final      TEXT,                 -- depois de enviar
  campos           TEXT,                 -- rascunho vivo (JSON); a página lê o retrato publicado
  aberto           INTEGER NOT NULL DEFAULT 0 CHECK (aberto IN (0, 1)),   -- recebe respostas
  abre_em          TEXT,                 -- instante (UTC)
  fecha_em         TEXT,
  limite_respostas INTEGER CHECK (limite_respostas IS NULL OR limite_respostas > 0),
  avisar_emails    TEXT,                 -- e-mails da equipe, separados por vírgula
  avisar_quando    TEXT NOT NULL DEFAULT 'cada' CHECK (avisar_quando IN ('cada', 'diario', 'nunca')),
  confirmar_campo  TEXT,                 -- id do campo de e-mail que recebe a confirmação
  guardar_meses    INTEGER CHECK (guardar_meses IS NULL OR guardar_meses > 0),   -- respostas arquivadas depois disso
  publicado_numero INTEGER               -- último retrato publicado (NULL = nunca publicado)
);
CREATE UNIQUE INDEX formularios_slug ON formularios (slug) WHERE arquivado_em IS NULL;

CREATE TABLE formularios_publicacoes (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  formulario_id    TEXT NOT NULL REFERENCES formularios (id),
  numero           INTEGER NOT NULL,
  publicado_em     TEXT NOT NULL,
  por              TEXT,
  assinatura       TEXT NOT NULL,        -- SHA-256 do retrato: publicar sem mudança dá 409
  dados            TEXT NOT NULL         -- { titulo, descricao, texto_final, campos }
);
CREATE UNIQUE INDEX formularios_publicacoes_numero ON formularios_publicacoes (formulario_id, numero);

-- Links privados (acesso 'cliente'). Revogar = arquivar. O token (aleatório, 32 caracteres) é o endereço; só a
-- equipe o lê, nunca sai pela rota pública.
CREATE TABLE formularios_links (
  id               TEXT PRIMARY KEY CHECK (id LIKE 'flk\_%' ESCAPE '\'),
  criado_em        TEXT NOT NULL,
  atualizado_em    TEXT NOT NULL,
  criado_por       TEXT,
  atualizado_por   TEXT,
  versao           INTEGER NOT NULL DEFAULT 1,
  arquivado_em     TEXT,
  formulario_id    TEXT NOT NULL REFERENCES formularios (id),
  token            TEXT NOT NULL,
  alvo_id          TEXT,                 -- prj_ / esc_ / opo_ / pes_ / org_ (sem FK: qualquer tipo)
  destinatario_nome  TEXT,
  destinatario_email TEXT,
  expira_em        TEXT
);
CREATE UNIQUE INDEX formularios_links_token ON formularios_links (token);
CREATE INDEX formularios_links_form ON formularios_links (formulario_id);
CREATE INDEX formularios_links_alvo ON formularios_links (alvo_id);

CREATE TABLE respostas (
  id               TEXT PRIMARY KEY CHECK (id LIKE 'rsp\_%' ESCAPE '\'),
  criado_em        TEXT NOT NULL,
  atualizado_em    TEXT NOT NULL,
  criado_por       TEXT,
  atualizado_por   TEXT,
  versao           INTEGER NOT NULL DEFAULT 1,
  arquivado_em     TEXT,
  formulario_id    TEXT NOT NULL REFERENCES formularios (id),
  publicacao       INTEGER NOT NULL,     -- número do retrato respondido
  link_id          TEXT REFERENCES formularios_links (id),
  -- rascunho: começou (link do cliente, ou envio de arquivos no público) · enviada · reaberta: a equipe pediu
  -- ajuste · concluida: a equipe aceitou (só nos links de cliente)
  estado           TEXT NOT NULL DEFAULT 'rascunho' CHECK (estado IN ('rascunho', 'enviada', 'reaberta', 'concluida')),
  chave_hash       TEXT,                 -- continuar um rascunho público (envio de arquivos) sem link
  dados            TEXT NOT NULL DEFAULT '{}',
  titulo           TEXT,                 -- nome de quem respondeu, para as listas
  email            TEXT,                 -- para a confirmação
  origem           TEXT,
  enviada_em       TEXT,
  lida_em          TEXT,
  avisado_em       TEXT,                 -- aviso à equipe já saiu (cada ou resumo diário)
  pedido_ajuste    TEXT,                 -- o que a equipe pediu ao reabrir
  CHECK (link_id IS NOT NULL OR estado IN ('rascunho', 'enviada'))
);
CREATE INDEX respostas_form ON respostas (formulario_id, estado, enviada_em);
CREATE INDEX respostas_link ON respostas (link_id);
CREATE INDEX respostas_aviso ON respostas (avisado_em) WHERE avisado_em IS NULL;
-- um link de cliente tem uma resposta só
CREATE UNIQUE INDEX respostas_link_unica ON respostas (link_id) WHERE link_id IS NOT NULL AND arquivado_em IS NULL;
