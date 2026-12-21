# Universo

O hub que reúne todas as ferramentas do **Odisse, Estúdio de Arquitetura e Design**. Publicado em **https://universo.odisse.com.br** (GitHub Pages).

Cada ferramenta continua no seu próprio repositório e endereço. O Universo dá a elas três coisas em comum: a porta de entrada, o menu e a camada de interface.

## Seções

O menu lateral (`ferramentas.json › menu`) tem no topo **Início**, **KPIs** e **Financeiro**; depois as ferramentas por
grupo (Comercial, Produção, Produtos, Marketing), que moram nas suas pastas; e o grupo **Estúdio**, com as páginas do hub:

| Seção | Natureza | Rota |
|---|---|---|
| **Início** | O que importa hoje | `#/` |
| **KPIs** | Números do mês e balanço | `#/kpis` |
| **Financeiro** | Despesas fixas e previsão de custos do ano | `#/financeiro` |
| **Perfil** | Quem somos, em abas: Empresa · Equipe · Marca · Canais · Credenciais. A Equipe (pessoas, cargos, títulos, registro, foto, assinatura, bios) é lida por todas as ferramentas; a Marca edita o `odisse.json` em PT/EN e recebe logos (no envio, o quadro do SVG é ajustado ao desenho, com 3% de afastamento; avatar, quadrado com 7%) | `#/empresa`, `#/equipe`, `#/marca`, `#/canais`, `#/credenciais` |
| **Formulários** | Candidaturas, contato e o que o cliente responde: editor, respostas e links (página pública em f.odisse.com.br, repo `formularios-odisse`) | `#/formularios` |
| **Links** | A página de links (pública em links.odisse.com.br) | `#/links` |
| **Biblioteca** | O que se reutiliza, em abas: Modelos de documentos · Estrutura de pastas · Padrões de interface | `#/biblioteca`, `#/pastas`, `#/padroes` |
| **Acervo de imagens** | O banco único de imagens de projetos, objetos e coleções; página própria no menu (grupo Estúdio). Cria projeto vazio para ligar imagens de um projeto que ainda não está na plataforma | `#/acervo` |
| Documentos | Cartas, ofícios, declarações, memorandos, atas, relatórios, termos e textos livres, escritos direto na folha; formulários do estúdio, preenchidos aos poucos; apresentações montadas com os modelos da Marca; arquivo de rascunhos e emitidos | `#/documentos` |

O Mapa de preços (`#/precos`) também é página do hub, embora apareça no grupo Comercial. Endereços antigos
(`#/ferramentas`, `#/estudio`, `#/emissao`) levam à página nova.

Os endereços das redes em Canais e os dados em Marca vêm do `odisse.json` da marca (fonte única); não se repetem aqui.
Em Canais tudo se edita na própria linha: nas redes, o @ ou o link colado (`assets/canais-enderecos.js`). A última linha de cada
lista adiciona um canal; o de nome livre guarda o nome em `nomes_canais`. O × remove (`PUT /api/marca` com `remover`), menos os
sites do sistema e os canais ligados a um núcleo. Teste: `worker/testes/canais.test.mjs`.

## O que tem aqui

| Caminho | Conteúdo |
|---|---|
| `index.html`, `assets/hub.js`, `assets/hub.css` | As páginas do hub (uma por rota). Cada página tem o seu arquivo em `assets/` (`inicio.js`, `kpis.js`, `financeiro.js`, `empresa.js`, `equipe.js`, `marca.js`, `ferramentas.js` = Canais, `credenciais.js`, `formularios.js`, `links.js`, `documentos.js`, `acervo.js`, `pastas.js`, `padroes.js`, `precos.js`), baixado só quando a página abre |
| `assets/equipe.js` | Página Equipe: lista, ficha da pessoa (foto, cargo, registro, quem assina, assinatura manuscrita, bios do site) e listas de cargos e títulos |
| `assets/memoria.js` | Cópias locais das leituras (a página abre na hora com a última cópia e confere por baixo) e imagens guardadas no navegador pelo id do arquivo. **Regra para todas as páginas:** nada de recarregar tudo do zero |
| `assets/documentos.js` | Página Documentos: início e arquivo; abre os editores. O desenho das páginas vem da Marca (`marca.odisse.com.br/v1/documentos/`) |
| `assets/emissor-documento.js` | Editor da folha padrão: cada item da folha é um campo; o texto é uma lista de blocos (`texto-blocos.js` faz a ida e a volta com o texto guardado) |
| `assets/emissor-apresentacao.js` | Editor de apresentações: fita de páginas, página editável, modelos, imagens, tela cheia |
| `assets/emissor-tipos.js` | Estrutura da ata e do relatório, textos de partida do termo e as dicas dos campos vazios |
| `assets/preenchimentos.js` | Preencher um formulário do estúdio em Documentos; as perguntas são desenhadas pelo módulo da página pública (`formularios-odisse/assets/campos.js`) |
| `assets/emissor-comum.js`, `assets/emissor.css` | O que os dois têm em comum: texto com negrito, desfazer, gravação sozinha, PDF guardado no R2 |
| `ferramentas.json` | **O mapa do Universo:** menu lateral, seções, ramos, grupos e itens. Alimenta o menu (casca da `base/v2`), o "Ir para" e as páginas do hub |
| `base/v1/universo.css` | Camada de interface das ferramentas internas (botões, campos, tabelas, cartões) |
| `base/v1/cliente.js` | O cliente da API de dados das telas antigas do vendas e do projetos (pelo Worker de cada ferramenta), as cópias locais (mesmo lugar das do hub, `universo:copia:`) e formatos. O "Sair" apaga a senha e as cópias |
| `base/v1/telas.css` | A parte comum das telas antigas do vendas e do projetos (variáveis, botões, campos, tabelas, avisos). Cada ferramenta põe o próprio CSS depois |
| `base/v1/assinantes.js` | Seletor de quem assina (módulo): equipe com foto, nome e registro, vários assinantes, último lembrado, pessoa de fora. Devolve a cópia que o documento guarda; a rubrica entra só na emissão |

A marca (cores, fonte, logos, dados institucionais) **não** fica aqui: vem de [marca.odisse.com.br](https://marca.odisse.com.br) (repositório `marca-odisse`), que também atende os sites públicos.

## Como ligar uma ferramenta ao Universo

Desde 24/11/2026 as telas de todas as ferramentas moram aqui, cada uma na sua pasta (`/vendas/`, `/projetos/`,
`/radar/`, `/catalogo/`, `/marketing/`), com a senha única do Universo (`localStorage 'universo:senha'`). Cada
ferramenta carrega a casca da `base/v2` (menu lateral, "Ir para" e painel), dizendo qual item do menu acender:

```html
<script src="/base/v2/casca.js" data-item="funil" data-classe="ferramenta-vendas"></script>
```

Sem senha, a ferramenta guarda o endereço em `sessionStorage 'universo:volta'` e vai ao Início para entrar; o Início
traz de volta.

Os sites públicos (odisse.com.br, projetos, servicos, Herma) **não** usam `universo.css` nem a casca; usam só a marca.

## Padrão novo: `base/v2` (Cid, 23–24/11/2026)

Menu lateral por função, topo com "Ir para" (Ctrl K) e o conteúdo num painel branco sobre a ardósia. As peças têm um código só:

```html
<link rel="stylesheet" href="https://marca.odisse.com.br/v1/marca.css">
<link rel="stylesheet" href="https://universo.odisse.com.br/base/v2/universo.css">
<script type="module">
  import { montarCasca, numeros, lista, gaveta } from 'https://universo.odisse.com.br/base/v2/componentes.js';
  const casca = await montarCasca({ conteudo: document.querySelector('main') }); // menu lido de ferramentas.json › menu
</script>
```

- **Mexeu no padrão, mexeu em todas as páginas**: as páginas chamam as funções de `componentes.js` e não redesenham as peças `ui-*` no próprio CSS (o teste `worker/testes/v2-sem-sobrescrita.test.mjs` barra o deploy). Variação é opção da função.
- **Cores por função** (`--ui-fundo`, `--ui-texto`, `--ui-bandeja`…), raios concêntricos (12 → 8 → 4), alturas fixas (topo 44, menu 30, linha 42).
- **Menu**: `ferramentas.json › menu` (topo, grupos, Documentos). Contagens e a árvore de projetos vêm da leitura da Início.
- O catálogo vivo fica em Biblioteca › Padrões de interface. Todas as ferramentas já estão na casca da `v2`; a `base/v1/universo.css` segue para as classes `u-*` das telas antigas, restilizadas pela `ponte-v1.css`.

## Adicionar ou mudar um item

Editar `ferramentas.json`. Campos de cada item: `id`, `nome`, `descricao`, `secao`, `ramo` (só nas Ferramentas: marketing, comercial, produção, gestão — vira o rótulo do cartão; a página é uma grade só, na ordem de `ramos`) ou `grupo` (Canais e Biblioteca), `url`, `hosts` (endereços que identificam a ferramenta, para a barra marcar a seção certa), `extra` (links secundários, ex.: o painel do site), `acesso` (`interna` ou `publica`) e `status` (`no-ar` ou `em-breve`). Itens em breve aparecem nas páginas, mas não no menu "Ir para". O menu lateral da v2 tem a sua ordem e os seus nomes curtos em `menu`.

## Regras

- **Versão no caminho.** Ajustes compatíveis entram na versão atual (`base/v2/`). Renomear ou remover classe, variável ou atributo = pasta nova (`base/v3/`); a anterior continua no ar até nenhuma ferramenta depender dela (a `v1` segue pelas classes `u-*` das telas antigas).
- **Prefixos.** Peças da `base/v2` começam com `.ui-`; as classes antigas da `base/v1`, com `.u-`. Assim não colidem com o CSS de cada ferramenta.

## Próximos passos

Fornecedores · plataforma do cliente · login por pessoa (hoje é a senha única da equipe).

## API do hub (`worker/`)

Cloudflare Worker `universo-hub` (https://universo-hub.reservaprojectbasework.workers.dev), publicado pelo GitHub Actions (`.github/workflows/worker.yml`) a cada mudança em `worker/` ou `dados/migracoes/`.

- `GET /api/marca` e `PUT /api/marca`: lê e grava o `odisse.json` do repositório `marca-odisse`. Cada gravação é um commit ("Dados: … (pelo Universo)"); se a paleta, os papéis ou as cores dos núcleos mudarem, o mesmo commit reescreve os valores do `v1/marca.css`.
- `POST /api/marca/logo`: recebe um SVG (conferido: só desenho, sem scripts, imagens embutidas ou links externos), acrescenta ou substitui uma peça de um núcleo e atualiza a lista de logos no `odisse.json`, tudo num commit ("Logo: … (pelo Universo)").
- `/api/v1/equipe/…`: equipe comum a todas as ferramentas (quadro, seletor de quem assina, parte pública para o site, foto e assinatura manuscrita protegida). Ver `worker/dados/equipe.js` e a seção da 0011 no `dados/DECISOES.md`.
- Regras puras da Marca em `worker/marca.js`; teste: `node --no-warnings worker/testes/marca.test.mjs ../marca-odisse`.
- Página Marca no navegador: `assets/marca.js` (leitura, edição com a chave PT/EN, paleta, envio de logo).
- Salvar a Marca ou enviar/substituir uma logo também pede a publicação do odisse.com.br (`pedirSite`, em `worker/index.js`), que traz da marca a logo, a mão, o nome, o contato e as redes. Trocar o avatar do Estúdio ou a paleta refaz o `favicon.svg`; os PNG e o `.ico` saem dele, no próprio marca-odisse.
- O SVG enviado é ajustado no navegador (`ajustarSvg`, em `assets/marca.js`): sai o fundo que cobre o quadro, o que estava na cor do fundo fica vazado e a forma passa a `currentColor`, para seguir o esquema principal do núcleo na tela da Marca. Desenho com mais cores, gradiente ou efeito fica como veio, e o diálogo avisa.
- `/api/v1/…`: **API de dados**, a única porta do banco D1 `universo` e do R2 `universo-arquivos`. Rotas em `worker/dados/api.js`; tabelas, campos e permissões por ferramenta em `worker/dados/esquema.js`; estrutura em `dados/migracoes/`; porquês em [`dados/DECISOES.md`](dados/DECISOES.md).
- Secrets do repositório: `CLOUDFLARE_API_TOKEN` (precisa de Workers Scripts, D1 e Workers R2 Storage: Edit), `CLOUDFLARE_ACCOUNT_ID`, `UNIVERSO_SENHA` (senha da equipe), `MAQUINA_TOKEN` (rotinas automáticas), `MARCA_GITHUB_TOKEN` (token fine-grained do GitHub, só para `marca-odisse`, Contents: Read and write), `RESEND_API_KEY` (avisos por e-mail dos formulários, `worker/correio.js`) e `FORMULARIOS_GITHUB_TOKEN` (cria as páginas dos formulários no `formularios-odisse` ao publicar).
- Cópia semanal do banco: `.github/workflows/copia.yml` (domingo de madrugada) → R2 `universo-copias`, guardada por 90 dias.

### Ligar uma ferramenta à API de dados

No `wrangler.toml` da ferramenta (mesma conta da Cloudflare):

```toml
[[services]]
binding = "UNIVERSO"
service = "universo-hub"
entrypoint = "Vendas"   # ou Projetos, Fornecedores, Marketing
```

E no Worker da ferramenta: `env.UNIVERSO.fetch('https://universo/api/v1/organizacoes?q=pedra')`. Sem senha: o ponto de entrada só é acessível por outro Worker da conta, e já carrega as permissões da ferramenta.
