-- Universo — migração 0029: emissor de contratos (Cid, 07/12/2026; etapa 2 do emissor).
--
-- Caminho do contrato principal: proposta aceita → rascunho (só neste computador, como o da proposta) → Emitir
-- (numera CT-AAAA-NNNN, congela o PDF no R2, situação 'enviado') → Registrar assinado (cria o projeto, regras.js).
--   emitido_em      data da emissão;
--   arquivo_pdf_id  o PDF emitido, como foi para o cliente (categoria 'contrato', dono = o contrato). Depois dele,
--                   valor, retrato e PDF não mudam: para mudar, cancela-se o contrato e emite-se outro;
--   conteudo        retrato JSON das escolhas do emissor (plano de pagamento, cláusulas assentidas, etapa aprovada,
--                   início, sócio que assina, folha, versão dos Honorários). Sem dados pessoais: a qualificação fica
--                   nos Contatos (pessoas_sensiveis) e no PDF.
-- Decisões do Cid (07/12): sem testemunhas (assinatura eletrônica); foro em João Pessoa; contratante com qualificação
-- completa, pedida no emissor quando o gerador de propostas não a pediu e gravada nos Contatos.
ALTER TABLE contratos ADD COLUMN emitido_em TEXT;
ALTER TABLE contratos ADD COLUMN arquivo_pdf_id TEXT REFERENCES arquivos (id);
ALTER TABLE contratos ADD COLUMN conteudo TEXT;

-- Organização contratante: endereço da sede, para a qualificação no contrato (cidade e UF já existiam).
ALTER TABLE organizacoes ADD COLUMN logradouro TEXT;
ALTER TABLE organizacoes ADD COLUMN numero TEXT;
ALTER TABLE organizacoes ADD COLUMN complemento TEXT;
ALTER TABLE organizacoes ADD COLUMN bairro TEXT;
ALTER TABLE organizacoes ADD COLUMN cep TEXT;
