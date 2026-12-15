-- Universo — migração 0040: foto do estúdio e WhatsApp próprio na Empresa (Cid, 15/12/2026).
-- foto_id: a imagem da página Sobre do site, lida pelo Worker site-odisse em empresa/publica e empresa/:id/foto, como a
-- foto da equipe. Arquivo comum do acervo (R2).
-- whatsapp: antes saía do telefone; começa com o mesmo número e passa a ser editado à parte.
ALTER TABLE empresa ADD COLUMN foto_id TEXT REFERENCES arquivos (id);
ALTER TABLE empresa ADD COLUMN whatsapp TEXT;
UPDATE empresa SET whatsapp = telefone;
