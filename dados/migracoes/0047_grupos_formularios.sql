-- 0047 — Grupos de formulários (17/12/2026, decisão do Cid): a lista de Estúdio › Formulários se separa e se filtra por tópico.
-- Cada formulário fica em um grupo só, ou em nenhum. É organização da equipe: não entra no retrato publicado nem aparece para quem responde.
CREATE TABLE formularios_grupos (
  id               TEXT PRIMARY KEY CHECK (id LIKE 'fgr\_%' ESCAPE '\'),
  criado_em        TEXT NOT NULL,
  atualizado_em    TEXT NOT NULL,
  criado_por       TEXT,
  atualizado_por   TEXT,
  versao           INTEGER NOT NULL DEFAULT 1,
  arquivado_em     TEXT,
  nome             TEXT NOT NULL,
  ordem            INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX formularios_grupos_nome ON formularios_grupos (nome COLLATE NOCASE) WHERE arquivado_em IS NULL;
ALTER TABLE formularios ADD COLUMN grupo_id TEXT;
CREATE INDEX formularios_grupo ON formularios (grupo_id);
-- excluir (arquivar) um grupo solta os formulários dele
CREATE TRIGGER formularios_grupos_solta AFTER UPDATE OF arquivado_em ON formularios_grupos
WHEN NEW.arquivado_em IS NOT NULL AND OLD.arquivado_em IS NULL
BEGIN UPDATE formularios SET grupo_id = NULL WHERE grupo_id = NEW.id; END;
