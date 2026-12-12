-- Universo — migração 0038: a resposta vai ao funil e a resposta do cliente vira PDF no cartão (Cid, 12/12/2026).
-- Funil (por formulário público): funil_cria = o que a resposta cria (nada, só o contato, contato e oportunidade);
-- funil_quando = pela ficha (a equipe confere e confirma) ou sozinho (ao chegar); funil_campos = de quais perguntas
-- vêm nome, e-mail e telefone ({"nome":"…","email":"…","telefone":"…"}; vazio = adivinha pelo tipo); funil_servico =
-- o nome do serviço no título da oportunidade ("Maria Silva · Projeto residencial").
-- Na resposta: pessoa_id e oportunidade_id ligados (a coluna Funil da lista mostra a etapa).
-- PDF (link de cliente): ao concluir, o editor gera o PDF e guarda no R2; o arquivo fica com dono = o cartão do escopo
-- (ou o projeto, se o link não for de cartão). pdf_versao conta os PDFs da resposta (pedir ajuste e concluir de novo = 2).
ALTER TABLE formularios ADD COLUMN funil_cria TEXT NOT NULL DEFAULT 'nada' CHECK (funil_cria IN ('nada', 'contato', 'oportunidade'));
ALTER TABLE formularios ADD COLUMN funil_quando TEXT NOT NULL DEFAULT 'ficha' CHECK (funil_quando IN ('ficha', 'sozinho'));
ALTER TABLE formularios ADD COLUMN funil_campos TEXT;
ALTER TABLE formularios ADD COLUMN funil_servico TEXT;
ALTER TABLE respostas ADD COLUMN pessoa_id TEXT;
ALTER TABLE respostas ADD COLUMN oportunidade_id TEXT;
ALTER TABLE respostas ADD COLUMN pdf_arquivo_id TEXT;
ALTER TABLE respostas ADD COLUMN pdf_versao INTEGER NOT NULL DEFAULT 0;
ALTER TABLE respostas ADD COLUMN pdf_cartao_id TEXT;
CREATE INDEX respostas_oportunidade ON respostas (oportunidade_id) WHERE oportunidade_id IS NOT NULL;
