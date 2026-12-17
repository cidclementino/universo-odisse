-- 0046 — Perguntas de percepção nos formulários (16/12/2026, decisão do Cid): nuvem de imagens, nuvem de palavras, régua entre opostos,
-- distribuir pontos, isto ou aquilo, marcar na imagem, linha do dia e proximidade entre ambientes. As perguntas e as respostas cabem no JSON
-- que já existe (formularios.campos, respostas.dados); ver worker/dados/percepcao.js. As imagens vão para o R2 (arquivos.dono_id = frm_…).
--   formularios_conjuntos: imagens ou palavras guardadas para começar outra pergunta sem montar tudo de novo. É cópia: mudar o conjunto não
--   mexe nos formulários que saíram dele.
CREATE TABLE formularios_conjuntos (
  id               TEXT PRIMARY KEY CHECK (id LIKE 'fcj\_%' ESCAPE '\'),
  criado_em        TEXT NOT NULL,
  atualizado_em    TEXT NOT NULL,
  criado_por       TEXT,
  atualizado_por   TEXT,
  versao           INTEGER NOT NULL DEFAULT 1,
  arquivado_em     TEXT,
  nome             TEXT NOT NULL,
  tipo             TEXT NOT NULL CHECK (tipo IN ('imagens', 'palavras')),
  itens            TEXT NOT NULL CHECK (json_valid(itens))   -- imagens: [{ arquivo, nome, etiquetas? }] · palavras: [texto]
);
CREATE INDEX formularios_conjuntos_tipo ON formularios_conjuntos (tipo, nome);
