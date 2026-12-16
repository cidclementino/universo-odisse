-- 0045 — Formulários do estúdio (16/12/2026, decisão do Cid): terceiro acesso, só para quem entra no Universo.
--   * formularios.interno = 1: o modelo é de uso interno. Não tem página, link nem endereço público: `acesso` fica em 'cliente'
--     (a tabela tem um CHECK com os dois acessos e é referida por outras três; recriá-la só para isso não vale o risco) e quem
--     manda é `interno`.
--   * respostas.interna = 1: um preenchimento. Mora em Documentos, não na lista de modelos. Salva aos poucos ('rascunho'), sem
--     prazo, até ser finalizado ('enviada', travado); reabrir volta a 'rascunho'. `titulo` é o nome dado ao preenchimento.
--   * projeto_id e responsavel_id (equipe): a que projeto se refere e quem preenche.
-- Seções: a pergunta do tipo 'secao' passa a aceitar a condição `se`, que vale para tudo até a próxima seção (no JSON dos campos).
ALTER TABLE formularios ADD COLUMN interno INTEGER NOT NULL DEFAULT 0 CHECK (interno IN (0, 1));
ALTER TABLE respostas ADD COLUMN interna INTEGER NOT NULL DEFAULT 0 CHECK (interna IN (0, 1));
ALTER TABLE respostas ADD COLUMN projeto_id TEXT;
ALTER TABLE respostas ADD COLUMN responsavel_id TEXT;
CREATE INDEX respostas_internas ON respostas (atualizado_em) WHERE interna = 1;
