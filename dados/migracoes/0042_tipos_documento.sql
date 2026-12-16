-- 0042 — Ata (AT), Relatório (RE) e Termo (TE) entre os documentos (16/12/2026, decisão do Cid).
-- A lista de tipos passa a morar só no código (TIPOS_DOCUMENTO, worker/dados/esquema.js), que já recusa tipo
-- desconhecido: sem o CHECK aqui, um tipo novo não pede outra cópia da tabela.

CREATE TABLE documentos_nova (
  id              TEXT PRIMARY KEY CHECK (id LIKE 'doc\_%' ESCAPE '\'),
  criado_em       TEXT NOT NULL,
  atualizado_em   TEXT NOT NULL,
  criado_por      TEXT,
  atualizado_por  TEXT,
  versao          INTEGER NOT NULL DEFAULT 1,
  arquivado_em    TEXT,
  numero          INTEGER,
  ano             INTEGER,
  codigo          TEXT,
  tipo            TEXT NOT NULL,
  modelo          TEXT NOT NULL DEFAULT 'coluna' CHECK (modelo IN ('coluna', 'ficha')),
  oficio          INTEGER NOT NULL DEFAULT 0 CHECK (oficio IN (0, 1)),
  situacao        TEXT NOT NULL DEFAULT 'rascunho' CHECK (situacao IN ('rascunho', 'emitido')),
  emitido_em      TEXT,
  arquivo_pdf_id  TEXT REFERENCES arquivos (id),
  data            TEXT NOT NULL,
  local           TEXT,
  destinatario    TEXT,
  remetente       TEXT,
  assunto         TEXT,
  referencia      TEXT,
  titulo          TEXT,
  saudacao        TEXT,
  corpo           TEXT,
  fecho           TEXT,
  assinaturas     TEXT,
  anexos          TEXT,
  projeto_id      TEXT,
  observacoes     TEXT,
  CHECK (situacao = 'rascunho' OR codigo IS NOT NULL)
);
INSERT INTO documentos_nova (id, criado_em, atualizado_em, criado_por, atualizado_por, versao, arquivado_em, numero, ano, codigo, tipo, modelo, oficio, situacao, emitido_em, arquivo_pdf_id, data, local, destinatario, remetente, assunto, referencia, titulo, saudacao, corpo, fecho, assinaturas, anexos, projeto_id, observacoes)
  SELECT id, criado_em, atualizado_em, criado_por, atualizado_por, versao, arquivado_em, numero, ano, codigo, tipo, modelo, oficio, situacao, emitido_em, arquivo_pdf_id, data, local, destinatario, remetente, assunto, referencia, titulo, saudacao, corpo, fecho, assinaturas, anexos, projeto_id, observacoes FROM documentos;
DROP TABLE documentos;
ALTER TABLE documentos_nova RENAME TO documentos;
CREATE UNIQUE INDEX documentos_codigo ON documentos (codigo) WHERE codigo IS NOT NULL;
CREATE INDEX documentos_tipo ON documentos (tipo) WHERE arquivado_em IS NULL;
CREATE INDEX documentos_projeto ON documentos (projeto_id) WHERE projeto_id IS NOT NULL;
