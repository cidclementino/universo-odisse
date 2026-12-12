-- Universo — migração 0035: a confirmação a quem respondeu passa a ser reenviada se falhar (Cid, 12/12/2026).
-- pendente: ainda não saiu (a rotina diária tenta de novo por 3 dias) · enviada · falhou: desistiu depois de 3 dias.
-- NULL: o formulário não pede confirmação (ou a resposta é anterior a esta migração).
ALTER TABLE respostas ADD COLUMN confirmacao TEXT CHECK (confirmacao IS NULL OR confirmacao IN ('pendente', 'enviada', 'falhou'));
CREATE INDEX respostas_confirmacao ON respostas (confirmacao) WHERE confirmacao = 'pendente';
