-- Universo — migração 0036: respostas incompletas (Cid, 12/12/2026).
-- Ligado por formulário: a página pública salva aos poucos o que a pessoa preenche (rascunho com chave, o mesmo dos
-- arquivos), para o estúdio ver onde as pessoas param. A incompleta é o rascunho parado há mais de 30 min; sai
-- (arquivada e com os dados apagados) 30 dias depois da última mudança. Sem isso, o rascunho público continua saindo
-- em 48 h. A política de privacidade do odisse.com.br avisa que o preenchimento é guardado.
ALTER TABLE formularios ADD COLUMN registrar_incompletas INTEGER NOT NULL DEFAULT 0 CHECK (registrar_incompletas IN (0, 1));
CREATE INDEX respostas_rascunhos ON respostas (formulario_id, atualizado_em) WHERE estado = 'rascunho';
