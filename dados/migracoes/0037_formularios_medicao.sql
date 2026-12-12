-- Universo — migração 0037: medição dos formulários públicos (Cid, 12/12/2026).
-- Com os formulários saindo do Fillout, a página f.odisse.com.br passa a disparar o que o Fillout disparava:
-- GA4 (formulario_iniciado, formulario_etapa por pergunta, formulario_enviado) e a conversão do Google Ads no envio.
-- Por formulário: medicao_ga4 = 'G-…'; medicao_ads = 'AW-…/rótulo' (o send_to da ação de conversão). Vazio = nada
-- carrega na página. Vale na hora (não entra no retrato publicado).
ALTER TABLE formularios ADD COLUMN medicao_ga4 TEXT CHECK (medicao_ga4 IS NULL OR medicao_ga4 GLOB 'G-[A-Z0-9]*');
ALTER TABLE formularios ADD COLUMN medicao_ads TEXT CHECK (medicao_ads IS NULL OR medicao_ads GLOB 'AW-[0-9]*/*');
