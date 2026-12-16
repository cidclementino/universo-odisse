// Com o que cada tipo de documento começa: estrutura (ata, relatório) e textos de partida (termo).
// O formato é o do texto guardado (texto-blocos.js). O que ficar vazio não sai no PDF, nem o título da seção que só tem
// itens vazios. Trecho entre colchetes = para completar; ao emitir um termo, o que sobrar é avisado.

export const ESTRUTURAS = {
  ata: `# Participantes

| Nome | Papel |
|---|---|
|  |  |
|  |  |

# Pauta

1.${' '}

# Decisões

-${' '}

# Pendências

| O quê | Quem | Até quando |
|---|---|---|
|  |  |  |
|  |  |  |`,
  relatorio: `# Objetivo

\\

# Método

\\

# Análise

\\

# Conclusão

\\

# Recomendações

-${' '}`,
};

// dica de um campo vazio logo abaixo de uma seção
export const DICAS = {
  pauta: 'Assunto tratado', decisões: 'O que ficou decidido', objetivo: 'O que este relatório responde, e para quem', método: 'Como foi feito: vistoria, medições, documentos consultados',
  análise: 'O que foi observado', conclusão: 'A resposta, em um ou dois parágrafos', recomendações: 'O que fazer, em ordem de prioridade',
};

// itens que estes tipos não costumam ter: só aparecem na folha se já estiverem preenchidos
export const SEM = { ata: ['interlocutor', 'saudacao', 'fecho'], relatorio: ['saudacao', 'fecho'], termo: ['interlocutor', 'saudacao', 'fecho'] };

export const TERMOS = {
  encerramento: { nome: 'Encerramento', assunto: 'Termo de encerramento do serviço', corpo: `Pelo presente termo, **[nome do cliente]** e **Odisse, Estúdio de Arquitetura e Design** dão por encerrado o serviço de [serviço], referente ao projeto [nome do projeto], contratado em [data do contrato].

Foram entregues:

- [entrega]
- [entrega]

Pagamentos: [quitados, ou o que falta, com valor e data].

As condições do contrato que valem depois do encerramento, como direitos autorais e responsabilidade técnica, continuam em vigor.` },
  imagens: { nome: 'Uso de imagens', assunto: 'Autorização de uso de imagens', corpo: `Eu, **[nome do cliente]**, responsável pelo imóvel em [endereço], autorizo o **Odisse, Estúdio de Arquitetura e Design** a produzir e a usar imagens do projeto e da obra.

A autorização vale para:

- Portfólio e site do estúdio
- Redes sociais
- Publicações, prêmios e exposições

O nome do cliente e o endereço do imóvel [podem, ou não podem] ser divulgados.

A autorização é gratuita, vale por prazo [indeterminado, ou até a data] e pode ser revogada por escrito para usos futuros.` },
  entrega: { nome: 'Entrega', assunto: 'Termo de entrega', corpo: `Nesta data, o **Odisse, Estúdio de Arquitetura e Design** entrega a **[nome do cliente]** os itens abaixo, referentes ao projeto [nome do projeto]:

| Item | Formato | Quantidade |
|---|---|---|
|  |  |  |
|  |  |  |

Quem recebe confere a quantidade e o formato. O conteúdo pode ser analisado em até [prazo].` },
};
