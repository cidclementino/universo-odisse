-- 0041 — Documentos escritos na folha e apresentações (16/12/2026, decisões do Cid).
--   documentos
--     * rascunho antes de número: o documento nasce rascunho, se salva sozinho e só recebe número ao ser emitido
--       (regras.js). numero, ano e codigo ficam vazios até lá;
--     * tipo 'livre' (DO-AAAA-NNNN): a folha padrão sem tratamento de carta. O tipo muda enquanto não há número;
--     * situacao 'rascunho' | 'emitido' · emitido_em · arquivo_pdf_id = o PDF como saiu (R2, dono = o documento).
--       Reabrir um emitido volta a rascunho com o mesmo número; emitir de novo guarda outro PDF, e o anterior
--       continua em arquivos;
--     * o título da declaração passa a ser o assunto, como nos outros tipos.
--     Os documentos que já existem têm número: entram como emitidos (sem PDF guardado; ele é feito na primeira vez
--     que alguém baixar).
--   apresentacoes
--     * páginas A4 na horizontal, montadas com os modelos da Marca (v1/documentos/apresentacao.js). Aqui fica só o
--       conteúdo: `paginas` é a lista de páginas (modelo, variante, fundo, seção que abre, textos e imagens);
--     * sem número: identificada pelo nome e pela data;
--     * as imagens ficam no R2 (arquivos, categoria imagem), nunca no JSON.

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
  tipo            TEXT NOT NULL CHECK (tipo IN ('carta', 'declaracao', 'memorando', 'livre')),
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
INSERT INTO documentos_nova (id, criado_em, atualizado_em, criado_por, atualizado_por, versao, arquivado_em, numero, ano, codigo,
    tipo, modelo, oficio, situacao, emitido_em, data, local, destinatario, remetente, assunto, referencia, titulo, saudacao, corpo,
    fecho, assinaturas, anexos, projeto_id, observacoes)
  SELECT id, criado_em, atualizado_em, criado_por, atualizado_por, versao, arquivado_em, numero, ano, codigo,
    tipo, modelo, oficio, 'emitido', criado_em, data, local, destinatario, remetente,
    COALESCE(assunto, CASE WHEN tipo = 'declaracao' THEN titulo END), referencia, titulo, saudacao, corpo,
    fecho, assinaturas, anexos, projeto_id, observacoes
  FROM documentos;
DROP TABLE documentos;
ALTER TABLE documentos_nova RENAME TO documentos;
CREATE UNIQUE INDEX documentos_codigo ON documentos (codigo) WHERE codigo IS NOT NULL;
CREATE INDEX documentos_tipo ON documentos (tipo) WHERE arquivado_em IS NULL;
CREATE INDEX documentos_projeto ON documentos (projeto_id) WHERE projeto_id IS NOT NULL;

CREATE TABLE apresentacoes (
  id              TEXT PRIMARY KEY CHECK (id LIKE 'apr\_%' ESCAPE '\'),
  criado_em       TEXT NOT NULL,
  atualizado_em   TEXT NOT NULL,
  criado_por      TEXT,
  atualizado_por  TEXT,
  versao          INTEGER NOT NULL DEFAULT 1,
  arquivado_em    TEXT,
  titulo          TEXT,
  para            TEXT,
  tipo            TEXT,                  -- o que aparece na capa: Portfólio, Proposta, Memorial…
  data            TEXT NOT NULL,
  projeto_id      TEXT,
  paginas         TEXT NOT NULL,
  situacao        TEXT NOT NULL DEFAULT 'rascunho' CHECK (situacao IN ('rascunho', 'emitido')),
  emitido_em      TEXT,
  arquivo_pdf_id  TEXT REFERENCES arquivos (id)
);
CREATE INDEX apresentacoes_projeto ON apresentacoes (projeto_id) WHERE projeto_id IS NOT NULL;
