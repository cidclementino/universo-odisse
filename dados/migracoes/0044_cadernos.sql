-- 0044 — Cadernos (16/12/2026, decisão do Cid): folhas A4 na vertical, para ler sem ninguém explicando (release, material para
-- corretores, dossiê). Entre o documento e a apresentação: o texto corre de uma folha para outra e as páginas são modelos da Marca
-- (v1/documentos/caderno.js). Como as apresentações: sem número, `paginas` só com conteúdo, imagens e PDF no R2, `roteiro` =
-- modelo de partida, que não se emite.
--   * pessoa_id e oportunidade_id: a quem o caderno se destina, no funil. Mudam mesmo depois de emitido;
--   * contato: o que veio do Radar (nome, imobiliária, telefone…) e ainda não está no funil. Some quando o contato é criado.
-- Nascem dois roteiros, Para corretores e Release institucional; daí em diante, quem muda é o estúdio, pelo Universo.

CREATE TABLE cadernos (
  id              TEXT PRIMARY KEY CHECK (id LIKE 'cad\_%' ESCAPE '\'),
  criado_em       TEXT NOT NULL,
  atualizado_em   TEXT NOT NULL,
  criado_por      TEXT,
  atualizado_por  TEXT,
  versao          INTEGER NOT NULL DEFAULT 1,
  arquivado_em    TEXT,
  titulo          TEXT,
  para            TEXT,
  tipo            TEXT,
  data            TEXT NOT NULL,
  projeto_id      TEXT,
  pessoa_id       TEXT REFERENCES pessoas (id),
  oportunidade_id TEXT REFERENCES oportunidades (id),
  contato         TEXT,
  paginas         TEXT NOT NULL,
  roteiro         TEXT,
  situacao        TEXT NOT NULL DEFAULT 'rascunho' CHECK (situacao IN ('rascunho', 'emitido')),
  emitido_em      TEXT,
  arquivo_pdf_id  TEXT REFERENCES arquivos (id)
);
CREATE INDEX cadernos_projeto ON cadernos (projeto_id) WHERE projeto_id IS NOT NULL;
CREATE INDEX cadernos_pessoa ON cadernos (pessoa_id) WHERE pessoa_id IS NOT NULL;
CREATE INDEX cadernos_oportunidade ON cadernos (oportunidade_id) WHERE oportunidade_id IS NOT NULL;

INSERT INTO cadernos (id, criado_em, atualizado_em, criado_por, atualizado_por, versao, titulo, tipo, data, paginas, situacao, roteiro)
  VALUES ('cad_roteiro_corretores', '2026-12-16T21:00:00.000Z', '2026-12-16T21:00:00.000Z', 'migracao', 'migracao', 1, 'O que cabe no seu terreno', NULL, '2026-12-16',
    '[{"id":"cor01","modelo":"capa","variante":"a","fundo":"secundario","abre":null,"campos":{"texto":"Como um estudo de viabilidade ajuda a vender, e como trabalhar conosco."},"listas":{},"fotos":{}},{"id":"cor02","modelo":"texto","variante":"a","fundo":"principal","abre":null,"campos":{"titulo":"Um terreno vale o que ele comporta","texto":"Antes da compra, o estudo reúne o que o lote permite construir, as restrições legais e a viabilidade financeira da ideia. É a etapa anterior à decisão."},"listas":{"blocos":[{"id":"c2a","tipo":"texto","lat":"Para quem vende","texto":"Um anúncio de terreno costuma dizer a metragem e o bairro. O estudo diz o que se pode fazer ali: quantos pavimentos, quanta área, que uso. Quem compra deixa de imaginar e passa a comparar."},{"id":"c2b","tipo":"imagem","lat":"Estudo de volume: o que a legislação permite, visto no quarteirão","altura":"media"},{"id":"c2c","tipo":"item","lat":"O que você recebe","texto":"Potencial construtivo do lote, em área e pavimentos"},{"id":"c2d","tipo":"item","texto":"Restrições legais que pesam na compra"},{"id":"c2e","tipo":"item","texto":"Um volume para mostrar a quem decide"},{"id":"c2f","tipo":"texto","texto":"[Condição para corretores: o que é gratuito, o que é pago e em quanto tempo sai.]"}]},"fotos":{}},{"id":"cor03","modelo":"etapas","variante":"a","fundo":"principal","abre":null,"campos":{"titulo":"Como indicar","texto":"Serve para terrenos e para prédios que podem mudar de uso."},"listas":{"etapas":[{"nome":"Você envia","texto":"Endereço e matrícula do terreno, por e-mail ou WhatsApp."},{"nome":"Nós lemos","texto":"Voltamos com uma primeira leitura do potencial construtivo.","prazo":"[Prazo]"},{"nome":"O estudo","texto":"Se o terreno tiver potencial, propomos o estudo completo a quem vende ou a quem compra.","prazo":"[Condição]"},{"nome":"A conversa","texto":"Apresentamos o resultado junto com você, para quem vai decidir."}]},"fotos":{}},{"id":"cor04","modelo":"contato","variante":"a","fundo":"principal","abre":null,"campos":{"titulo":"Tem um terreno em mente?","texto":"Envie a matrícula e o endereço, e voltamos com uma primeira leitura do potencial construtivo."},"listas":{},"fotos":{}}]', 'rascunho', 'Para corretores');

INSERT INTO cadernos (id, criado_em, atualizado_em, criado_por, atualizado_por, versao, titulo, tipo, data, paginas, situacao, roteiro)
  VALUES ('cad_roteiro_release', '2026-12-16T21:00:00.000Z', '2026-12-16T21:00:00.000Z', 'migracao', 'migracao', 1, 'Cinco anos de Odisse', 'Release', '2026-12-16',
    '[{"id":"rel01","modelo":"abertura","variante":"a","fundo":"principal","abre":null,"campos":{"titulo":"Cinco anos entre memória e potencialidade","texto":"O estúdio paraibano soma mais de 100.000 m² projetados e reúne arquitetura, interiores, objetos e pesquisa editorial."},"listas":{"blocos":[{"id":"r1a","tipo":"texto","modo":"nota","lat":"**Imprensa**\ncontato@odisse.com.br\n+55 83 99122-3088","texto":"Entendemos a arquitetura e o design como ferramentas de transformação, forjadas na tensão entre os territórios que ocupam, suas histórias e a potencialidade dos arquétipos que manifestam."},{"id":"r1b","tipo":"texto","texto":"Em nossa prática, combinamos rigor técnico, investigação histórica e sensibilidade artística. É uma combinação que se traduz em uma análise aprofundada das especificidades de cada programa, território, contexto e finalidade."}]},"fotos":{}},{"id":"rel02","modelo":"equipe","variante":"a","fundo":"principal","abre":null,"campos":{"titulo":"Quem está à frente","texto":"Cid Clementino e Nathalia Linhares conduzem pessoalmente cada projeto, do primeiro traço à entrega da obra. Ambos são arquitetos e urbanistas formados pela Universidade Federal da Paraíba.\n\nJuntos, já assinaram mais de 50 projetos, de reformas e ambientações a residências e edifícios institucionais, como a sede administrativa da VRV.\n\nEm 2023, o Odisse participou da CASACOR Paraíba, onde recebeu o prêmio de Melhor Uso de Materiais Inovadores e foi finalista do Prêmio Salão Design."},"listas":{"equipe":[{"nome":"Cid Clementino","cargo":"Coordenador criativo","texto":"Arquiteto e urbanista"},{"nome":"Nathalia Linhares","cargo":"Coordenadora executiva","texto":"Arquiteta e urbanista"}]},"fotos":{}}]', 'rascunho', 'Release institucional');
