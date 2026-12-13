-- Universo — migração 0039: Links do Odisse, a página de links em links.odisse.com.br (Cid, 13/12/2026).
-- Como os formulários: rascunho editado no Universo (Estúdio › Links), publicado quando a equipe publica; a página
-- pública (repositório links-odisse) lê o publicado pelo Worker links-odisse. Conteúdo no banco, não no git.
-- rascunho/publicado = JSON { apoio, fundo, itens: [{ id, tipo: 'secao'|'link', texto, url, explicacao, destaque,
-- imagem: { arquivo } | { url }, de, ate }] } (ver worker/dados/links.js). Cliques contados por item e dia;
-- item '_visita' = a página foi aberta.
CREATE TABLE links_paginas (
  id TEXT PRIMARY KEY,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  criado_por TEXT,
  atualizado_por TEXT,
  versao INTEGER NOT NULL DEFAULT 1,
  slug TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  rascunho TEXT NOT NULL DEFAULT '{}',
  publicado TEXT,
  publicado_em TEXT,
  publicado_numero INTEGER NOT NULL DEFAULT 0,
  arquivado_em TEXT
);
CREATE TABLE links_cliques (
  pagina_id TEXT NOT NULL,
  item TEXT NOT NULL,
  dia TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (pagina_id, item, dia)
);
