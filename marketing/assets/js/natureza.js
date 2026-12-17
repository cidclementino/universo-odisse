// Natureza da publicação: para que ela serve. Separa o que é de uso rápido do que volta a ser mexido; serve à lista do
// editor e ao filtro do arquivo. Não aparece nos cards nem no nome dos arquivos.
// pub.natureza guarda o id ('' = sem natureza). O id não muda; o nome pode mudar.

export const GRUPOS_NATUREZA = [
  ['Volta a ser mexido', [
    ['destaque', 'Destaque', 'Fixo no perfil: apresentação, contato, núcleos'],
    ['modelo', 'Modelo', 'Base para duplicar; não se publica'],
    ['conteudo', 'Conteúdo', 'Projeto, peça ou ensaio'],
  ]],
  ['Uso rápido', [
    ['chamada', 'Chamada', 'Leva a um ensaio, site ou link novo'],
    ['anuncio', 'Anúncio', 'Produto, serviço ou lançamento'],
    ['aviso', 'Aviso', 'Recado com prazo: evento, horário, vaga'],
  ]],
];
export const NATUREZAS = GRUPOS_NATUREZA.flatMap(([, l]) => l.map(([id, nome, desc]) => ({ id, nome, desc })));
export const nomeDaNatureza = (id) => NATUREZAS.find((n) => n.id === id)?.nome || '';
