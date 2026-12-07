-- Universo — migração 0031: rascunhos de proposta no Universo.
-- Antes o rascunho ficava só no navegador (localStorage); agora fica aqui, um só para a equipe (Cid, 07/12/2026),
-- sem número (a numeração PC-AAAA-NNNN continua só na emissão, em `propostas`), visível de qualquer computador.
--   Começar outra proposta arquiva o rascunho aberto (o editor garante um só aberto).
--   * estado = o retrato do editor (JSON), como o `calculo` das propostas;
--   * passo = em que passo do Assistente parou; titulo e servico_id = o que o quadro "Rascunho" mostra;
--   * descartar ou emitir = arquivar (arquivado_em).
CREATE TABLE propostas_rascunhos (
  id               TEXT PRIMARY KEY CHECK (id LIKE 'rpp\_%' ESCAPE '\'),
  criado_em        TEXT NOT NULL,
  atualizado_em    TEXT NOT NULL,
  criado_por       TEXT,
  atualizado_por   TEXT,
  versao           INTEGER NOT NULL DEFAULT 1,
  arquivado_em     TEXT,
  titulo           TEXT,
  servico_id       TEXT,
  simulacao        INTEGER NOT NULL DEFAULT 0 CHECK (simulacao IN (0, 1)),
  oportunidade_id  TEXT REFERENCES oportunidades (id),
  proposta_id      TEXT REFERENCES propostas (id),   -- já numerada, com o PDF ainda por gerar
  passo            INTEGER NOT NULL DEFAULT 0,
  estado           TEXT NOT NULL
);
CREATE INDEX propostas_rascunhos_abertos ON propostas_rascunhos (arquivado_em, atualizado_em);
