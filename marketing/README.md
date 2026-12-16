# Marketing — universo.odisse.com.br/marketing/

Publicações (posts 3:4 e pins 2:3), Estratégia, Calendário editorial (com o pool de mídias) e Métricas, dentro da
casca do Universo (`/base/v2/casca.js`). `marketing.odisse.com.br` (repo marketing-odisse) só redireciona para cá;
aquele repo guarda a **API** (Worker + KV), descrita no README dele.

- **Casca:** cada página é um item do menu lateral (Publicações · Estratégia · Calendário editorial · Métricas); o
  item aceso segue a rota (`window.universoCasca.marcar`). Cada página mostra só as próprias Abas. No editor, o
  menu lateral recolhe sozinho e volta ao sair, sem gravar a escolha.
- **Entrada:** a senha do Universo (`localStorage 'universo:senha'`, a mesma `UNIVERSO_SENHA` do Worker). Sem
  senha, guarda o endereço em `sessionStorage 'universo:volta'` e vai ao Início para entrar.
- **API:** `marketing-odisse.…workers.dev` (repo marketing-odisse). O Worker importa `assets/js/grade.js`
  daquele repo: mudou a grade aqui, mude lá também.
- **Versões:** `python3 marketing/tools/versionar.py` antes de cada commit que mude JS ou CSS (import map e `?v=`
  no index.html). O service worker (`sw.js`, cache `marketing-estatico`) só vale para esta pasta.

## Publicações (`#/publicacoes/posts`, `#/publicacoes/pins`)

Nas peças da `base/v2`. Abas Posts 3:4 · Pins 2:3 → Cabeçalho → **um** cartão de criar (o núcleo se escolhe no editor)
→ Seção **Arquivo**: busca, Segmentados de núcleo, Ativas/Arquivadas, ordem e vista (Grade ou Lista).

- **Cada publicação** mostra a capa, o nome (título + código da publicação), o núcleo, os cards, a **situação no
  pool**, as datas automáticas e a ação do momento (**Enviar ao pool**, **Abrir no calendário** ou **Restaurar**). O
  menu ⋯ tem Abrir no editor, Duplicar, Baixar (.zip) e **Arquivar**.
- **Sistema anterior:** as publicações feitas antes dos universais (sem `sistema: 2`) são arquivadas sozinhas, uma vez
  (`arquivarAntigas`, ao abrir o arquivo), e ficam como **registro**: capa, nome, datas e métricas, sem abrir no editor.
- **Alterada depois do envio:** o pool é atualizado sozinho (editor e arquivo), sem mexer no que já foi publicado.
- **Segundo plano:** enviar, reenviar e baixar rodam uma publicação de cada vez, pelo mesmo `#exportador`.

## Editor (`#/p/<id>[/<card>]`)

- **Barra:** voltar, Salvo às…, núcleo e título, Salvar · Exportar card · Exportar tudo · Enviar ao pool.
- **Dados da publicação:** núcleo (lista), título, código do artefato, código da publicação; nos pins, também link de
  destino, créditos e origem. Embaixo, a situação no pool, as datas e o nome dos arquivos.
- **Dados do card:** Personalização (variante do universal, em esquemas, e a combinação de cor — só aqui), Imagens
  (trocar, remover, zoom e posição) e, nos pins, os campos do Pinterest.
- **Coluna da direita:** os universais do formato, um de cada, sempre na combinação padrão.
- **Cards** (`universais.js`): posts U-01…U-11 (1080 × 1440) e pins P-01…P-04 (1080 × 1620, exportados em 1000 ×
  1500). Posições fixas, margem 20, cabeçalho `ODISSE / NÚCLEO / ARTEFATO / TÍTULO / CÓDIGO / P001 — 008 →` (a seta
  gira no último card; os pins não têm contagem), pontos na cor do fundo. As caixas de texto não ajustam o corpo: a
  que estoura fica marcada em vermelho. O Diagrama (U-07) sai em duas cores da combinação, em pixels (`imaging.js`).
- **Arquivos:** `Título 003 - 01.jpg` por card (pin em inglês: `… - 02 EN.jpg`) e `Título 003.zip`; JPG 0,86. O card
  animado sai como `Título 003 - 01.mp4`, no mesmo .zip.
- **Card animado (vídeo):** nos universais de **uma** área de imagem, Imagens › Sequência acrescenta outras imagens
  à mesma área. Com duas ou mais, o card sai como MP4 (H.264, 30 qps, mesmo tamanho do JPG): as imagens se revezam
  em corte seco, cada uma pelo tempo escolhido (padrão 2,5 s); cabeçalho e textos ficam. Clicar numa imagem da
  sequência a mostra no card para enquadrar; Reproduzir roda a prévia. Dados: a 1ª imagem continua em `imgs.i1`, as
  seguintes em `imgs['i1~2']`, `imgs['i1~3']`…, o tempo em `card.anim.porImagem` (`video.js`). Gera no Chrome e no
  Safari (WebCodecs + `vendor/mp4-muxer.js`); sem H.264, avisa e não exporta. No pool o item guarda o MP4 e a
  miniatura da 1ª imagem; a API aceita `video/mp4` em `/api/imagens`.
- **Salvamento:** rascunho contínuo neste navegador (IndexedDB); nuvem ao criar, no Salvar (Ctrl+S), ao exportar,
  ao sair do editor e a cada 20 minutos se houver alteração.

### Pins 2:3 (Pinterest)

Segue `odisse-estrategia-pinterest.pdf`. Cada publicação de pins é um projeto (peça ou texto); o + acrescenta um pin
(P-02 A) com a pasta, o link e o tipo do pin ativo. Campos do Pinterest por pin (idioma, título, descrição, alt, pasta,
link, tipo; **+ Versão em inglês** ligada por `pin.par`). UTMs: `utm_source=pinterest`, `utm_medium=social`,
`utm_campaign=<sigla>-<projeto>`, `utm_content=<AAMMDD-NNN-sigla>[-en]`, `utm_term=<pasta>`. Lote em `.zip` com o
`textos.txt`. As **pastas do perfil** ficam em Estratégia › Plataformas › Pinterest (`cfg:pin-pastas`).

## Calendário editorial (`#/calendario`) e Estratégia (`#/estrategia`)

Nas peças da `base/v2`; o detalhe está no `marketing.md` do projeto e nos comentários de `pagina-calendario.js`,
`pagina-estrategia.js`, `plano.js`, `grade.js` e `pool.js`. Estratégia › Plataformas: plataforma › formato › tipo,
escalada por plataforma e, no Pinterest, as pastas do perfil (arrastar pela alça ou setas do teclado, dentro do
grupo).

## Padrões (`#/padroes`)

Nas peças da `base/v2`. **Combinações de cor** (10: nome, fundo e texto, com contraste e RGB), **Estilos de texto**
(Pub_título_001, Pub_título_002, Pub_corpo, Pub_rótulo: família, peso, corpo, entrelinha, tracking e caixa) e o
catálogo dos **Universais** (posts e pins, em qualquer combinação). As edições aparecem na hora, só nesta página, até
**Salvar padrões** (`padroes.js` → `cfg:padroes-cards`, versão 2, só a diferença para a fábrica de `universais.js`);
saindo sem salvar, volta o gravado. Gravados, valem para todos os cards, inclusive os que já existem.

## Métricas (`#/metricas`)

Instagram (@odisseestudio) pela API do Meta, com coleta diária no Worker. O vínculo automático de cada post com a
publicação usa o dia do item no pool (o encaixe ou a publicação confirmada); nas publicações antigas, a data
escolhida à mão. Arquivos em `assets/js/pagina-metricas.js` e `assets/js/metricas/`.

## Estrutura

```
index.html                    vistas (início, editor, padrões, calendário, estratégia, métricas)
assets/css/card.css           o card (fontes Coda e Public Sans, cabeçalho, imagens, pontos, textos)
assets/css/app.css            interface: editor e as peças mk- das páginas da v2
assets/fonts/                 Coda 800 e Public Sans 400/700 (OFL), hospedadas para a exportação
assets/js/app.js              rotas, Publicações (arquivo), editor, exportação, envio ao pool
assets/js/universais.js       universais (posts e pins), combinações, estilos de texto, desenho do card
assets/js/padroes.js · pagina-padroes.js   padrões editados (nuvem) e a página Padrões
assets/js/pinterest.js        pins: pastas, campos, UTMs, textos.txt
assets/js/pool.js             pool de mídias: itens, repetição, distribuição
assets/js/pagina-calendario.js  Calendário editorial e Pool de mídias
assets/js/plano.js · grade.js · pagina-estrategia.js   Estratégia (grade, plataformas, pautas, ciclo)
assets/js/video.js            card animado: sequência de imagens e o MP4
assets/js/nucleos.js · marks.js · imaging.js   núcleos (nome e sigla), a mão do cabeçalho (lida de marca.odisse.com.br), leitura de imagem e duas cores
assets/js/store.js · nuvem.js   IndexedDB e cliente da API
assets/js/pagina-metricas.js · metricas/   Métricas
vendor/                       html-to-image, JSZip e mp4-muxer (MIT)
tools/versionar.py            numera os arquivos para o cache
```
