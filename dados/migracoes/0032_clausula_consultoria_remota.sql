-- Universo — migração 0032: duração das reuniões da Consultoria Remota na cláusula do evento (Cid, 07/12/2026: 45 min).
-- Só troca o texto se ele ainda for o original da 0008 (o que foi editado no Gestor de cláusulas fica como está).
UPDATE pgt_eventos SET clausula = 'Inclui N reuniões online de até 45 minutos.', versao = versao + 1, atualizado_em = '2026-12-07T13:00:00.000Z', atualizado_por = 'migracao'
  WHERE id = 'pev_cr_m01' AND clausula = 'Inclui N reuniões online de até X minutos';
