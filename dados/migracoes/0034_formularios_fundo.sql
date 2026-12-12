-- Universo — migração 0034: fundo da página do formulário (Cid, 12/12/2026).
-- A página pública segue as publicações (Coda nos títulos, Public Sans no resto) e escolhe o fundo:
-- 'claro' (Papel, #FBF8F1) ou 'azul' (Azul, #1F4A73). Entra no retrato publicado: muda na próxima publicação.
ALTER TABLE formularios ADD COLUMN fundo TEXT NOT NULL DEFAULT 'claro' CHECK (fundo IN ('claro', 'azul'));
