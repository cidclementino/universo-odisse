-- Universo — migração 0030: textos das cláusulas dos eventos do PGT que estavam sem texto (Cid, 07/12/2026).
--
-- Redigidos pelo Claude a partir da minuta e das cláusulas gerais (0027, tiradas dos contratos de 2023) e mostrados
-- ao Cid para revisão. Só preenchem o texto onde ele ainda está vazio: o que já foi redigido no Gestor de cláusulas
-- fica como está, e nenhum evento é marcado ou desmarcado como cláusula (a marca é do PGT). Os textos servem à
-- proposta (lista "Condições incluídas") e ao contrato (seção 3), por isso falam de "o cliente" e "o Odisse".
-- N no texto vira a quantidade informada na proposta. Chegam às propostas novas depois de Publicar versão dos
-- Honorários. Eventos internos do estúdio (revisões internas, leitura do edital) ficam sem texto: não são cláusula.
-- Reunião de início com o cliente
UPDATE pgt_eventos SET clausula = 'Inclui uma reunião de início com o cliente, para alinhar o escopo, o cronograma e os canais de comunicação do projeto.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_lv_m01' AND (clausula IS NULL OR trim(clausula) = '');
-- Preenchimento do questionário pelo cliente
UPDATE pgt_eventos SET clausula = 'O cliente preenche o questionário de briefing enviado pelo Odisse; o prazo do Programa conta a partir do recebimento do questionário preenchido.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_pp_m01' AND (clausula IS NULL OR trim(clausula) = '');
-- Reunião de briefing
UPDATE pgt_eventos SET clausula = 'Inclui uma reunião de briefing com o cliente, para levantar o programa de necessidades.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_pp_m02' AND (clausula IS NULL OR trim(clausula) = '');
-- Apresentação do programa e das diretrizes
UPDATE pgt_eventos SET clausula = 'Inclui a apresentação ao cliente do programa de necessidades e das diretrizes do projeto.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_pp_m03' AND (clausula IS NULL OR trim(clausula) = '');
-- Apresentação do relatório de viabilidade
UPDATE pgt_eventos SET clausula = 'Inclui a apresentação ao cliente do relatório do estudo de viabilidade.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_ev_m02' AND (clausula IS NULL OR trim(clausula) = '');
-- Apresentação do relatório de viabilidade (cópia na ilha)
UPDATE pgt_eventos SET clausula = 'Inclui a apresentação ao cliente do relatório do estudo de viabilidade.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_cv_m02' AND (clausula IS NULL OR trim(clausula) = '');
-- Apresentação da Concepção Esquemática
UPDATE pgt_eventos SET clausula = 'Inclui uma apresentação da Concepção Esquemática ao cliente, em reunião presencial ou online.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_ce_m02' AND (clausula IS NULL OR trim(clausula) = '');
-- Reunião de pré-lançamento com complementares
UPDATE pgt_eventos SET clausula = 'Inclui uma reunião com os projetistas complementares contratados pelo cliente, antes do lançamento dos projetos complementares.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_cb_m02' AND (clausula IS NULL OR trim(clausula) = '');
-- Apresentação da Concepção Básica
UPDATE pgt_eventos SET clausula = 'Inclui uma apresentação da Concepção Básica ao cliente, em reunião presencial ou online.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_cb_m04' AND (clausula IS NULL OR trim(clausula) = '');
-- Submissão ao concurso
UPDATE pgt_eventos SET clausula = 'O Odisse submete o trabalho ao concurso no prazo e na forma pedidos pelo edital.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_cb_m08' AND (clausula IS NULL OR trim(clausula) = '');
-- Resultado do concurso
UPDATE pgt_eventos SET clausula = 'O resultado do concurso é decisão da comissão julgadora e não altera os honorários acordados.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_cb_m09' AND (clausula IS NULL OR trim(clausula) = '');
-- Reunião de início com complementares
UPDATE pgt_eventos SET clausula = 'Inclui uma reunião de início com os projetistas complementares contratados pelo cliente.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_px_m01' AND (clausula IS NULL OR trim(clausula) = '');
-- Apresentação do pré-executivo ao cliente
UPDATE pgt_eventos SET clausula = 'Inclui uma apresentação do Pré-Executivo ao cliente.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_px_m05' AND (clausula IS NULL OR trim(clausula) = '');
-- Validação final de especificações com o cliente
UPDATE pgt_eventos SET clausula = 'Inclui uma reunião com o cliente para a validação final das especificações, antes do fechamento do Projeto Executivo.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_pe_m01' AND (clausula IS NULL OR trim(clausula) = '');
-- Apresentação do Projeto Executivo
UPDATE pgt_eventos SET clausula = 'Inclui uma apresentação do Projeto Executivo ao cliente.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_pe_m03' AND (clausula IS NULL OR trim(clausula) = '');
-- Aprovação do Projeto Executivo
UPDATE pgt_eventos SET clausula = 'O Detalhamento começa depois da aprovação formal do Projeto Executivo pelo cliente.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_pe_m05' AND (clausula IS NULL OR trim(clausula) = '');
-- Reunião de início de obra com a construtora
UPDATE pgt_eventos SET clausula = 'Inclui uma reunião de início de obra com o cliente e a construtora, para a apresentação do projeto à equipe da obra.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_as_m01' AND (clausula IS NULL OR trim(clausula) = '');
-- Reunião com fornecedores
UPDATE pgt_eventos SET clausula = 'Inclui até N reuniões com fornecedores durante a obra.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_as_m04' AND (clausula IS NULL OR trim(clausula) = '');
-- Vistoria de conclusão da obra
UPDATE pgt_eventos SET clausula = 'Inclui uma vistoria de conclusão da obra, com a lista do que estiver em desacordo com o projeto.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_as_m05' AND (clausula IS NULL OR trim(clausula) = '');
-- Vistoria de levantamento do construído
UPDATE pgt_eventos SET clausula = 'Inclui uma vistoria da obra concluída, para o levantamento do que foi construído (as built).', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_ab_m01' AND (clausula IS NULL OR trim(clausula) = '');
-- Entrega do as built e do manual
UPDATE pgt_eventos SET clausula = 'Inclui a entrega do as built e do manual de uso e manutenção do imóvel.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_ab_m02' AND (clausula IS NULL OR trim(clausula) = '');
-- Envio do relatório de orientações
UPDATE pgt_eventos SET clausula = 'Inclui o envio de um relatório escrito com as orientações da consultoria.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_cr_m02' AND (clausula IS NULL OR trim(clausula) = '');
-- Vistoria técnica
UPDATE pgt_eventos SET clausula = 'Inclui uma vistoria técnica no imóvel para a elaboração do laudo.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_lr_m01' AND (clausula IS NULL OR trim(clausula) = '');
-- Envio do laudo
UPDATE pgt_eventos SET clausula = 'Inclui a entrega do laudo técnico assinado pelo responsável técnico.', versao = versao + 1, atualizado_em = '2026-12-07T12:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_lr_m02' AND (clausula IS NULL OR trim(clausula) = '');
