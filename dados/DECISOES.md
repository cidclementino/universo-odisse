# Dados do Universo — como é e por quê

Retrato da estrutura de dados **como ela é hoje**, por assunto. O histórico (quando e em que ordem cada coisa entrou)
fica no git e nas migrações (`dados/migracoes/`, o contrato entre as ferramentas). O desenho tabela por tabela está no
doc "dados" do projeto.

## Onde cada coisa mora

| O quê | Onde | Por quê |
|---|---|---|
| Registros e vínculos | D1 `universo` (um banco só) | As ligações cruzam ferramentas (proposta ↔ projeto ↔ cliente ↔ publicação) e são editadas de qualquer lado. O D1 não cruza bancos; vários bancos virariam sincronização. |
| Arquivos | R2 privado `universo-arquivos`, chave `arq/<id>[-m\|-s]` | O caminho não diz a quem o arquivo pertence: reatrelar não move nada. |
| Cópias do banco | R2 privado `universo-copias`, `d1/AAAA-MM-DD.sql.gz` | Os repositórios são públicos: cópia nunca vai para o git. |
| Métricas coletadas, sessões, cache | KV | Rápido e descartável. |
| Tabelas normativas (CUB, normas) | git, versionadas | Públicas, mudam por versão; a proposta registra qual versão usou. |

## Porta única

O Worker `universo-hub` é a única porta do D1 e do R2 (`/api/v1`). Validação, permissões e histórico ficam num lugar só.

- As telas (todas em universo.odisse.com.br) entram com a senha da equipe (`UNIVERSO_SENHA`), a mesma em todos os Workers.
- Rotinas do GitHub Actions entram com um token de máquina (`MAQUINA_TOKEN`), separado de senha de pessoa.
- Os Workers das ferramentas falam com o hub por service binding com ponto de entrada nomeado (`Vendas`, `Projetos`,
  `Radar`, `Site`, `Marketing`, `Fornecedores`). Esses pontos não são acessíveis pela internet; cada um tem as
  permissões da sua ferramenta (`worker/dados/esquema.js`, `editaveis_por`, `linhas_restritas`).

Compromissos aceitos: o hub é ponto único de falha para os dados comuns; mudança de estrutura passa sempre por este
repositório; rotas versionadas.

## Convenções

- **id = prefixo do tipo + ULID** (`org_01…`): único no Universo inteiro; o prefixo diz a tabela, o que permite
  referências "a qualquer tipo" (vínculos, interações) e a rota `registros/:id`. Sementes usam ids legíveis (`srv_ne`).
- **Nada se apaga**: `arquivado_em` (exceção: excluir um formulário, ver Grupos de formulários). "Único" vale só entre ativos (índices únicos parciais).
- **`versao` em todo registro**: salvar com versão velha dá 409 em vez de sobrescrever.
- **Ausência = NULL**, nunca um valor padrão que pareça dado.
- **Dinheiro em centavos**, **dias em AAAA-MM-DD no fuso de Brasília**, instantes em UTC.
- **Relação que define o registro = coluna** com chave estrangeira; **relação que só acrescenta = `vinculos`**.
- **Sequências no D1** (propostas, contratos, projetos, documentos), incrementadas dentro do banco.
- **Códigos com o ano antes do número**: projeto `OA-AAAA-NNN` (recomeça a cada ano), proposta `PC-AAAA-NNNN` e
  contrato `CT-AAAA-NNNN` (número único que não recomeça). Códigos já impressos em PDF ficam como saíram.

## Escolhas que não são óbvias

- **Sem FTS5**: o D1 não exporta bancos com tabelas virtuais, e a cópia depende da exportação. A busca usa a tabela
  `busca` (texto sem acento, `LIKE` por termo).
- **Histórico × versões × revisões**: histórico = auditoria campo a campo; versões = retrato restaurável de conteúdo
  rico (10 por registro, edições de 10 min agrupadas); revisões = decisão humana pendente (duplicados).
- **Duplicados de contatos**: cada campo (nome normalizado, CNPJ, e-mail, telefone) é classificado em bate / ausente /
  conflito. Bate sem conflito → 409 `possivel_duplicado` (a tela oferece usar o existente; `confirmar_novo: true`
  cria mesmo assim). Bate com conflito → cria e abre uma revisão. "É o mesmo" junta os dois: o escolhido fica, recebe
  tudo o que apontava para o outro, e o outro é arquivado.
- **Dados sensíveis** (`pessoas_sensiveis`: CPF, RG, nascimento, endereço residencial, qualificação para contrato)
  numa tabela à parte, lida um a um, só pelo vendas e pelo hub. O histórico registra o nome dos campos, nunca o valor;
  cada leitura vira `ler_sensivel`. Nunca entram na busca.
- **Arquivos imutáveis**: cada variante (`g` 2400 px, `m` 1200 px, `s` 960 px) sobe uma vez; trocar = arquivo novo
  (cache de um ano). Mesmo sha256 não entra duas vezes. Arquivo `protegido` (assinaturas) não sai pela rota comum.
- **Autoria**: só os sócios usam, com a senha da equipe; `criado_por`/`historico.por` gravam a ferramenta.
- **O SQLite não muda CHECK nem tira NOT NULL** de coluna existente: quando isso é preciso, a migração refaz a tabela
  com os mesmos dados.

## Comercial (casa: /vendas/)

- **Oportunidade é o centro do funil**; proposta e interação penduram nela. Titular = organização ou pessoa
  (`cliente_id`); quem fala com o estúdio = `contato_pessoa_id`. `etapa_desde` e `fechada_em` são gravados pela API.
- **Co-clientes** (casal, sócios) em `vinculos` (papel `cliente`); "tornar titular" troca o `cliente_id` e inverte os
  vínculos. Oportunidades de um contato = titular, co-cliente ou pessoa de contato.
- **Atuações** (pessoa ↔ organização): "encerrar" grava `ate`; "tirar" arquiva. Papel `corretor` para o Radar.
- **Próxima ação** = a da interação mais recente; interação sem próxima ação limpa a pendência.
- **Revisão de proposta** = mesmo número, revisão seguinte (`-R1`); as anteriores abertas passam a "substituída".
- **PDF congelado**: o PDF enviado fica no R2 (`arquivo_pdf_id`); daí em diante título, valor, cálculo e referências
  travam (409 `proposta_congelada`). Mudou, é revisão.
- **Referências do cálculo**: cada proposta grava os números dos retratos publicados (Bases, PGT, Honorários) e a
  região e competência do CUB. As importadas do vendas antigo dizem que essas versões não foram registradas.
- **Simulação** (`propostas.simulacao = 1`): orçamento sem cliente nem oportunidade (CHECK no banco); consome número
  como qualquer proposta; não entra no funil; o PDF sai marcado "Simulação".
- **Endereço do orçamento é do imóvel** (vai para `projetos_local`), nunca dos dados sensíveis.
- **Contrato**: 15 seções fixas; dados vêm das outras ferramentas na hora de emitir (`vendas/contrato-minuta.js`),
  cláusulas dos eventos do PGT ficam em `pgt_eventos.clausula`, cláusulas gerais e despesas reembolsáveis no Gestor de
  cláusulas (`clausulas`, grupos `geral` e `despesa`). Evento marcado sem texto = cláusula a redigir.
- Códigos de origem no texto do WhatsApp: `[LP-<página>]` e `[Herma <lote>]`; o funil reconhece ao colar.

## Radar (casa: /radar/, Worker radar-odisse)

- O Radar leva corretores aos Contatos (papel `corretor`, imobiliária como organização). **Uma oportunidade por
  terreno, com o corretor como titular** (`origem = radar`); quando rende um cliente, abre-se a oportunidade do cliente,
  ligada à do corretor por `vinculos` papel `derivada_de`.
- O ponto `Radar` cria e lê pessoas, organizações, atuações e oportunidades; não vê propostas, contratos, interações
  nem dados sensíveis.

## Projetos, equipe e horas (casa: /projetos/)

- **Projeto nasce da assinatura do contrato principal**: no mesmo lote, cria o projeto, o escopo, o local do imóvel e os
  co-clientes, marca a proposta como aceita e a oportunidade como ganha. Índice único em `projetos.contrato_id`.
  Aditivo aponta para um projeto que existe. Cadastro manual (projetos anteriores ao Universo) aceita o código antigo;
  a sequência do ano sobe até ele.
- **Local do imóvel** (`projetos_local`): endereço exato, só vendas e Projetos. Bairro, cidade e UF ficam no projeto.
- **Horas**: a etapa precisa ser do mesmo projeto (API e gatilho no banco).
- **Marketing** vê do projeto só o que é público e muda só o `nome_publico`.
- **Suspensão** do projeto (`projetos.suspensoes`) congela o calendário do escopo.

## PGT, Serviços e Honorários (casa: /projetos/ e /vendas/)

- **Cadeia Serviços → PGT → Escopo**: os Serviços dizem o que forma o preço (categoria e uso da tipologia, CUB, fator do
  CAU, índice de complexidade); o PGT diz o que se faz (fases › etapas › entregas e eventos, materiais); o Escopo é a
  cópia contratada para um projeto. Vocabulário da NBR 16636 (fase › etapa), com sigla e nome do Odisse e a
  correspondência na NBR.
- **Serviço em fluxo ou em ilha**: em fluxo, entra no plano comum e marca P/O/— em cada cartão; em ilha, tem plano
  próprio (`pgt_etapas.servico_id`). Trocar a dinâmica não apaga nada. Em fluxo, o serviço pede tipologia.
- **Índice de complexidade**: padrão por serviço (`ic_padrao`); em fluxo, cada categoria pode ter o seu (`bases_ic`).
- **Pertinência**: P (vem marcado), O (opcional), sem linha (não se aplica); nos eventos, também S (perpétuo). A
  pertinência da etapa é calculada das entregas.
- **Tipologia = uso dentro de uma categoria** (o uso tem CUB e fator do CAU).
- **Prazo vem das entregas**: duração em turnos (1 turno = 4 h; 1 semana = 10 turnos), pessoas e prazo fixo; a etapa
  soma as entregas que valem (o grupo que corre junto conta a mais longa) e os eventos com tempo do estúdio.
- **Eventos** (`pgt_eventos`): tipo, se o cliente e terceiros participam, de quem é o tempo, duração, cláusula.
  **Decisão** = 2 a 4 resultados, cada um libera cartões suspensos. **Encerramento** = registro único, ativado na
  última etapa contratada.
- **Sequência**: entregas e eventos dividem a `ordem` dentro da etapa; `junto_anterior` = corre junto com o anterior.
  O código do cartão (CE-03) não é gravado: sai da sigla da etapa + posição.
- **Materiais**: link ou **padrão** (formulário, checklist ou modelo feito no Universo, `pgt_modelos`), ligado a
  quantos cartões for preciso; mudou o padrão, mudou em todos.
- **Projetos = estrutura, vendas = custo**: preço dos serviços, pesos das fases, fatores das etapas, entrada e
  cláusulas formam o retrato `honorarios`, editado só no vendas. O Projetos lê.
- **Preço por fase e etapa**: cada fase tem peso por serviço (`pgt_fases_servicos`, fases do fluxo somam 100); a etapa
  tem fator 1 ou 2 e leva fator ÷ soma dos fatores das etapas contratadas da fase. Fase de acréscimo (Obra) vai além
  dos 100%. **"Só tal fase"**: as fases do fluxo não contratadas antes de uma contratada somam uma lacuna, e uma fração
  dela (`acrescimo_lacuna`, padrão 0,5) entra como acréscimo. Ilhas têm preço único.
- **Rascunho × publicado**: as tabelas são o rascunho vivo; publicar grava um retrato numerado em `pgt_publicacoes`
  (tipos `bases`, `pgt`, `honorarios`), que é o que o vendas lê. "Pendente" compara a assinatura SHA-256 do rascunho
  com a do último retrato; publicar sem mudança dá 409.

## Escopo do projeto (casa: /projetos/)

- Lista de etapas, entregas e eventos contratados, copiada do PGT publicado, cada cartão com a sua duração.
- **Calendário calculado**: início + durações em dias úteis, os que correm juntos no mesmo intervalo; nenhum estado
  gravado no cartão. Fica em dia mudando a duração ou movendo (`folga`: hiato; negativa = paralelo).
- **Andamento**: cartões da etapa em paralelo (`junto_anterior`, também entre eventos e camadas) ou em sequência;
  seleção com buracos reorganiza a pilha; `trocar` inverte dois cartões.
- **Alterações** (`escopo_alteracoes`) guardam tudo o que muda: natureza `aditivo`, `prazo` ou `extra`. Base dos aditivos.
- **Materiais do cartão**: os do PGT vêm sozinhos; `escopo_cartoes.materiais` acrescenta ou tira; material novo criado
  no cartão entra no banco do PGT. Mexer em materiais não entra nas Alterações. (A confirmar com o Cid.)
- O calendário tem uma cópia no hub (`worker/dados/calendario.js`) para a Início: mudou em `projetos/escopo.js`, mude lá.

## Estúdio: Empresa, Equipe, Credenciais, Documentos (casa: hub)

- **Empresa** (`emp_odisse`, um registro): identidade jurídica, contato, endereço, textos de apresentação, dados
  bancários, responsável técnico (aponta para a Equipe). Ao salvar, o hub copia a parte pública para o `odisse.json` da
  Marca, que o site lê.
- **Equipe**, cadastro comum que todas as ferramentas leem. **Sócio é estado, cargo é opção**: `socio` decide custo por
  hora e representação legal; cargo e título vêm das listas `cargos` e `titulos` (forma masculina, feminina, inglesa),
  e o `tratamento` escolhe a forma. **Quem assina o quê** (`assina`): RRT exige registro no conselho (com UF:
  "CAU/PB A123456-7"); contrato exige sócio. `papel` só para leitura antiga.
- **Assinatura manuscrita**: PNG no R2, arquivo `protegido`, só por `equipe/:id/assinatura` num uso permitido, sem
  cache, cada leitura no histórico; entra só na emissão.
- **Site**: o ponto `Site` lê `equipe/publica` e as fotos; mudou a equipe, o hub pede a regeneração das páginas.
- **Credenciais** (`credenciais`): cada documento mora com o dono (empresa, pessoa da equipe, projeto). Catálogo de
  tipos no código (`worker/dados/credenciais.js`), sem CHECK. Vencido gera aviso na Início até ser substituído
  (`substitui_id`, uma vez só). Senhas de portais nunca entram.
- **Documentos** (carta, ofício, declaração, memorando): o banco guarda só o conteúdo; a folha é desenhada pela Marca.
  Uma folha só, a padrão, para documentos avulsos, propostas, contratos e balanços de KPIs: a identificação sai sem rótulos, em ordem
  fixa (interlocutor; assunto; referência; local, data e validade; tipo e código), e item vazio não aparece. Nos bancos, o nome
  dela continua `coluna`. A Ficha fica para fichas, levantamentos e materiais do PGT. Memorando não tem "De": quem assina já diz.
  Ofício é opção da carta. Numeração por sigla e ano (`CA-2026-0001`). Só a marca-mãe no timbrado. Folhas em branco
  não viram registro.
- **Textos dos Canais** (`ferramentas_textos`): descrição editada por cima do `ferramentas.json`.

## Acervo de imagens (casa: hub)

- **Um banco só**: imagens de projetos, objetos e coleções; `galeria` liga cada imagem a um ou mais alvos. Mídias com
  dono (fotos da equipe, PDFs) ficam fora da lista.
- **`publica`**, ligado à mão: toda imagem nasce restrita e só fica pública com `direitos = 'livre'` (API e gatilho).
- O marketing e o site só enxergam as públicas. O site serve `/img/a-<arq>` pedindo ao hub (1 dia na borda).
- Imagem enviada pelo editor do site entra pública e ligada ao projeto. (A confirmar com o Cid.)

## Financeiro (casa: hub)

- **Despesas fixas** (`despesas_fixas`): grupo `geral` ou `pessoal`; moeda `brl` ou `usd` (dólar convertido pela PTAX
  do dia nas somas, marcado como previsão); periodicidade mensal, trimestral, semestral ou anual.
- **Valor vigente + histórico** (`despesas_fixas_valores`, com o mês desde quando vale): a previsão de meses passados
  usa o valor da época. **Valor que varia**: o cadastrado é a estimativa; o real do mês fica em `despesas_fixas_meses`.
- **Simulação**: fica fora das contas reais até ser efetivada; uma conta real não volta a ser simulação.
- Encerrar = `fim`; arquivar = cadastrada por engano.

## Formulários (casa: hub, #/formularios; página pública em f.odisse.com.br)

- **Substitui o Zite.** Um construtor só para dois acessos: **público** (link aberto `f.odisse.com.br/<slug>`:
  candidatura, contato, LP; a origem vem no link) e **cliente** (link privado por pessoa e assunto,
  `f.odisse.com.br/r/#<token>`: depois do #, o token não chega a servidor nenhum, ligado a projeto, cartão do escopo, oportunidade ou contato). Os sites só apontam
  para o link: nada de formulário embutido no código deles.
- **Vocabulário de campos dos padrões do PGT** (0024) mais os tipos de formulário público (e-mail, telefone, link,
  arquivo, consentimento, parágrafo). Condição simples por campo (`se: { campo, valor }`): fora da condição, o campo
  some e deixa de ser exigido.
- **Rascunho × publicado**, como no PGT: `formularios.campos` é o rascunho vivo; publicar grava um retrato numerado
  (`formularios_publicacoes`, assinatura SHA-256; sem mudança = 409). A página só lê o retrato, e cada resposta guarda
  o número do retrato que respondeu. Só abre (`aberto`) depois de publicado; datas e limite de respostas encerram
  sozinhos.
- **Página pública** no repo `formularios-odisse` (GitHub Pages + Worker `formularios-odisse`, que confere o
  Turnstile e fala com o hub pelo ponto `Formularios`). Ao publicar um formulário público, o hub grava a casca
  `<slug>/index.html` (só título, descrição e o script; `FORMULARIOS_GITHUB_TOKEN`), como o servicos faz com as LPs.
- **Respostas** só nascem pela página (ponto de entrada `Formularios`, ferramenta `formularios`, que não vê mais nada
  da API). Dados pessoais: fora da busca, histórico só com o nome dos campos. Arquivos no R2 privado com
  `dono_id = rsp_…`; tipo e tamanho conferidos por campo (padrão 20 MB, máximo 50).
- **Envio com arquivo no público**: rascunho com chave (só quem começou continua) → arquivos → enviar. Rascunho
  abandonado é arquivado com os arquivos depois de 48 h. **Prazo de guarda** por formulário (`guardar_meses`).
- **Link do cliente**: uma resposta por link; salva aos poucos sem exigir obrigatórios; a equipe **reabre** com um
  pedido de ajuste (vai por e-mail ao cliente) ou **conclui** (trava). Revogar = arquivar o link; `expira_em` encerra.
- **Avisos por e-mail** (`worker/correio.js`): à equipe (`avisar_emails`) a cada resposta ou num resumo diário (cron
  do hub); confirmação a quem respondeu (`confirmar_campo`); convite e pedido de ajuste ao cliente. Tudo pelo Resend
  (`RESEND_API_KEY`), do subdomínio `avisos.odisse.com.br`: o DNS do odisse.com.br fica no Registro.br e o e-mail no
  Google Workspace, e o Email Routing da Cloudflare brigaria com os dois. E-mail que falha não derruba a resposta: o aviso à equipe fica pendente e a rotina diária
  tenta de novo. As respostas novas também aparecem na Início.
- **Editor** (`assets/formularios.js`, Estúdio › Formulários): a folha (o formulário como a pessoa vê, escrito direto
  nela) e o painel da pergunta selecionada (tipo, obrigatória, opções, limites, quando aparece); o rascunho grava sozinho e
  Publicar grava o retrato; respostas (ficha, arquivos, planilha CSV, pedir ajuste e concluir), links de cliente e configurações. O
  e-mail de aviso abre a resposta em `#/formularios/r/<rsp_id>`.
- **Formatos** (`worker/dados/formatos.js`, um código só para o servidor, a página pública e o editor): nome próprio,
  e-mail em minúsculas, telefone guardado como +55DDDNÚMERO (aceita internacional), CPF e CNPJ (inclusive o alfanumérico
  de 2026) com dígitos conferidos, CEP, número em pt-BR (casas e unidade), moeda em reais, data dd/mm/aaaa. A página
  mascara enquanto se digita e confere ao sair do campo; o servidor confere de novo. No rascunho do link de cliente, o
  que não passa fica guardado como foi digitado e só é conferido no envio.
- **Tabela e pessoas**: colunas com tipo (os mesmos formatos), obrigatórias por linha; linhas em branco somem.
  **Linhas prontas** (só tabela, `linhas` + `acrescentar`): o editor escreve o nome de cada linha na primeira coluna; a
  pessoa preenche o resto e, com `acrescentar`, põe outras. O servidor acha a linha pronta pelo nome (o do retrato vale),
  guarda na ordem do formulário e descarta a pronta em branco; pergunta obrigatória com coluna obrigatória exige todas.
  **Assinatura**: desenhada na página (PNG, traço escuro, até 1 MB, conferido pela assinatura do arquivo) + nome.
  **Dado do estúdio** (`automatico`): projeto e cliente do link, data do envio, preenchidos pelo servidor.
- **Condições**: uma ou várias opções da pergunta-alvo; várias valem como “ou” (qualquer uma) ou, em caixas de marcar,
  como “e” (`se.todas`: todas marcadas). Renomear uma opção leva junto as perguntas que dependem dela; opção apagada vira aviso no editor e
  impede publicar. **Endereço mudado**: o antigo passa a levar ao novo (casca de redirecionamento).
- **Confirmação** a quem respondeu: se falhar, a rotina diária tenta por 3 dias (`respostas.confirmacao`, 0035).
- **Prévia do rascunho**: “Ver prévia” no editor grava o que falta e abre `f.odisse.com.br/previa/#<token>`, o rascunho
  desenhado pela página de verdade. O token (`frm_id.expira.HMAC`, chave derivada de `UNIVERSO_SENHA`) vale 1 h e não
  fica guardado; a rota `formularios/previa/:token` só lê. Enviar confere as respostas e mostra o fim, sem gravar nada;
  arquivos e assinatura ficam no navegador; o “Dado do estúdio” aparece com exemplos. `previa` é endereço reservado.
- **Respostas incompletas** (0036, `registrar_incompletas`, chave em Configurações, por formulário): no público, a página
  salva aos poucos o que a pessoa preenche (o rascunho com chave dos arquivos, criado com Turnstile na primeira resposta;
  `…/respostas/:rsp/salvar`, sem conferir formatos). Incompleta = rascunho com algo preenchido, parado há mais de 30 min;
  não gera aviso. Em Respostas: Enviadas | Incompletas, com “onde as pessoas param” (`formularios/:id/abandono`: quantas
  chegaram a cada pergunta do retrato atual). Sai 30 dias depois da última mudança, arquivada e com os dados apagados
  (desligado: o rascunho público sai em 48 h, como antes). No link do cliente o rascunho já salvava; a chave só mostra.
  O aviso a quem responde fica na política de privacidade do odisse.com.br (texto no painel do portfolio).
- **Medição** (0037, `medicao_ga4`, `medicao_ads`, Configurações › Medição, só público): a página carrega o gtag e manda
  os eventos que o Fillout mandava (`formulario_iniciado`, `formulario_etapa` com `step_id` = a pergunta, `formulario_enviado`)
  e a conversão do Google Ads no envio (`transaction_id` = a resposta). Vale na hora; a prévia não mede. As landing pages
  usam o linker com f.odisse.com.br para o gclid chegar.
- **Funil** (0038, Configurações › Funil, só público): `funil_cria` (nada, só contato, contato e oportunidade),
  `funil_quando` (pela ficha: a equipe confere e confirma; sozinho: ao chegar), `funil_campos` (de quais perguntas vêm
  nome, e-mail e telefone; vazio = pelo tipo) e `funil_servico` (título "Nome · serviço"). Mesmo e-mail ou telefone de
  uma pessoa que já existe liga a ela. A oportunidade nasce em Lead, no núcleo do formulário, com a origem do link
  (`lp-x` = Landing page · x; sem origem = Site) e as respostas numa interação com o link da ficha. Na resposta:
  `pessoa_id`, `oportunidade_id`; a lista mostra a etapa. Sozinho que falha não derruba o envio.
- **PDF no cartão** (0038, link de cliente): concluir gera o PDF no navegador (`assets/formularios-pdf.js`, jsPDF como
  as propostas) com a assinatura SHA-256 do conteúdo no rodapé, sobe como arquivo e o liga ao cartão do escopo do link
  (dono do arquivo; sem cartão, o projeto). `pdf_versao` conta: pedir ajuste e concluir de novo = versão seguinte, a
  anterior fica. O cartão mostra os PDFs em Projetos › Escopo › "Respostas do cliente".

## Seções e formulários do estúdio (0045)

- **Seção** é uma pergunta como as outras, opcional, inserida onde se quiser: só o título (e o apoio), sem fio. Agrupa o que vem depois dela, até a
  próxima. Mover ou duplicar leva o grupo; excluir pergunta se vai só o título ou tudo. A condição (`se`) de uma seção vale para o grupo, na
  página, no editor e no servidor. Seção sem resposta não sai no PDF, no e-mail nem na ficha.
- **Terceiro acesso, Estúdio** (`formularios.interno`): só para quem entra no Universo. No banco, `acesso` continua `cliente` e quem manda é
  `interno`; não gera página, link nem endereço. **O modelo mora em Formulários; o preenchimento, em Documentos** (cartão Novo formulário e Arquivo).
- **Preenchimento** = resposta com `interna` = 1 (`worker/dados/preenchimentos.js`, `assets/preenchimentos.js`). Salva sozinho, sem prazo e fora da
  limpeza diária. Finalizar confere as obrigatórias, trava, gera o PDF (no projeto, se houver) e manda o e-mail com o PDF em anexo a quem está em
  Avisos. Reabrir libera; finalizar de novo gera a versão seguinte, e a anterior fica guardada.
- **Quem preenche** sai do cadastro da Equipe: a senha do Universo é uma só, então a pessoa se escolhe (o navegador lembra).
- O **Formulário padrão** (o papel do PDF, o mesmo das respostas de cliente) segue a folha padrão da Marca, sem a coluna lateral: o conteúdo vai
  de margem a margem. Perguntas curtas em duas colunas, na ordem do formulário, com a pergunta logo acima da resposta; texto longo, tabela,
  arquivos e assinatura na largura toda, assim como a resposta curta que passa de 2 linhas na coluna. Fotos aparecem inteiras, duas por linha,
  com o nome embaixo; formato que o navegador não abre (HEIC, em geral) sai só pelo nome. Está em Biblioteca › Modelos de documentos, com
  conteúdo genérico e a prévia tirada do próprio montador (`montarPdfExemplo`, `assets/formularios-pdf.js`).
- As perguntas são desenhadas por `f.odisse.com.br/assets/campos.js`, o mesmo módulo da página pública, dentro de um shadow root.

## Perguntas de percepção (0046)

- Oito tipos para captar o que o cliente não põe em palavras: **nuvem de imagens, nuvem de palavras, régua entre opostos, distribuir pontos, isto ou
  aquilo, marcar na imagem** (grupo Percepção) e **linha do dia, proximidade entre ambientes** (Uso da casa). Valem nos três acessos.
- Regras num lugar só, `worker/dados/percepcao.js` (sem importações): limites, o que se guarda, o que falta, o texto do e-mail e da planilha. Usam-no o
  servidor, a página (`formularios-odisse/assets/percepcao.js`), o editor e a ficha (`assets/formularios-percepcao.js`) e o PDF.
- **Escolher e recusar têm limites separados**, com contador; passar do limite pede para tirar uma. A nuvem de imagens é a única pergunta que vai de borda
  a borda da página (a referência é a largura da página, ou da folha em Documentos).
- **Sem resposta não é neutro**: régua em que ninguém mexeu fica tracejada e não conta como meio; par de ambientes em branco é "tanto faz".
- **Imagens** no R2, em três tamanhos, com `dono_id` = o formulário. A página lê por `formularios/(publico|link|previa)/…/imagem/:arq`, que só entrega as
  que aquele formulário usa. **Etiquetas são só do estúdio**: não vão para a página nem para o PDF; a ficha mostra as que se repetem nas escolhas.
- **Conjuntos** (`formularios_conjuntos`): imagens ou palavras guardadas para juntar a outra pergunta. É cópia: mudar o conjunto não mexe nos formulários.
- O rascunho pode estar incompleto; publicar é que confere (duas imagens, pares escritos, duplas com as duas imagens).
- Ainda não há comparação entre quem respondeu (onde concordam e divergem): é a etapa seguinte.

## Grupos de formulários (0047)

- A lista de Estúdio › Formulários se separa por grupo e se filtra no segmentado ao lado do título. **Cada formulário fica em um grupo só**, ou em
  "Sem grupo". Quem precisar de dois tópicos por formulário pede etiquetas, que desfazem a separação da lista.
- É organização da equipe: `formularios.grupo_id` não entra no retrato, então mudar de grupo não pede publicar de novo nem aparece para quem responde.
- Excluir um grupo é arquivá-lo: um gatilho no banco solta os formulários dele. Nome repetido é recusado (sem diferença de maiúsculas).
- **Excluir um formulário apaga de vez** (`formularios/:id/excluir`): retratos, links, respostas, arquivos enviados e histórico. Com respostas, pede o
  nome dele. Ficam os PDFs guardados em projetos, o que já foi ao funil e as imagens usadas por outro formulário ou conjunto. Sobra uma linha no
  histórico com o nome e quantas respostas havia. Só em Configurações e na lista de Arquivados; no dia a dia, arquivar é o caminho.

## Como mudar a estrutura

1. Nova migração em `dados/migracoes/NNNN_nome.sql` (nunca editar uma já aplicada).
2. Atualizar `worker/dados/esquema.js` (campos, permissões, prefixos).
3. Testar: `cd worker && node --test testes/*.test.mjs` (o banco dos testes nasce das migrações).
4. Atualizar este documento (o estado novo, não o histórico) e o doc "dados" do projeto.
5. Push em `main`: o workflow aplica a migração e publica.

## Links (0039)

- **Página de links** em links.odisse.com.br, no lugar do Linktree. Editor no Universo (Estúdio › Links,
  `assets/links.js`), regras em `worker/dados/links.js`; página e porta pública no repositório `links-odisse`
  (GitHub Pages + Worker `links-odisse`, ponto de entrada `Links`). Conteúdo no banco, nada no git.
- Como os formulários: rascunho gravado sozinho, "Publicar" põe no ar. Itens: seção ou link; link com explicação,
  **destaque** (o botão cheio, no topo; um só), **capa 16:9** (enviada, ou a capa do próprio link lida do og:image)
  e **prazo** (de/até: campanhas entram e saem sozinhas). Link novo entra na própria folha: o fio com + entre dois links
  e depois do último de cada seção (a seção vazia mostra a espera tracejada). Cada link é o botão secundário da Marca;
  a seta → segue no Odisse e ↗ abre um site de fora. Topo = assinatura da Marca; base = redes do `odisse.json`.
- Links do próprio Odisse levam `origem=links` (formulários, funil, métricas). Visitas e cliques contados por dia,
  sem cookies (aba Cliques).

## Foto do estúdio, WhatsApp e textos do site (0040)

- `empresa.foto_id`: a foto do estúdio, enviada em Perfil › Empresa. O site lê em `empresa/publica` e `empresa/:id/foto`
  (Worker `site-odisse`, `/img/u-emp_odisse-<arq>`). Sem foto, o site usa a que está guardada nele.
- `empresa.whatsapp`: número próprio, separado do telefone (começou igual). Vazio = os sites não mostram WhatsApp.
- Texto longo da Empresa → texto do Sobre. `nucleos[].descricao` e `descricao_en` (odisse.json, Perfil › Marca › Núcleos) → núcleos do
  Sobre, com o endereço do site ou da rede do núcleo. No painel do site fica só o texto de cada link.
- Endereços de sites e redes: em Perfil › Canais; o do núcleo, também em Marca › Núcleos (o mesmo valor no odisse.json).
- Logos por atribuição: a lista fixa `atribuicoes` do odisse.json dita quais logos cada núcleo precisa ter, e é por ela que sites e
  ferramentas devem achar a peça. O nome é livre; a atribuição não se edita no painel. O selo foi
  fundido ao avatar (dez/2026): o símbolo de cada núcleo é só o avatar, com o arquivo e o quadro dele; quem usa ajusta o tamanho.

## Documentos escritos na folha e apresentações (0041)

- **Escreve-se na própria página.** Nada de formulário ao lado de uma prévia nem de marcas no texto: a folha que se vê é a do PDF
  (mesmo montador da Marca) e cada item dela é um campo. O vazio aparece em azul ("+ Local") e não sai no PDF. Os dados que valem no
  documento todo também ficam no painel da direita, nos dois sentidos.
- **Rascunho sem número.** O documento se grava sozinho e só recebe número ao ser emitido; até lá, tipo e data mudam à vontade.
  Emitir trava o conteúdo e guarda o PDF (R2, `arquivo_pdf_id`, dono = o documento). Reabrir volta a rascunho com o mesmo número; emitir
  de novo guarda outro PDF e o anterior continua em `arquivos`. Tipo novo: **Livre** (`DO-AAAA-NNNN`).
- O corpo continua guardado como texto (`texto-blocos.js`): `\` no fim da linha = quebra dentro do parágrafo; negrito também em trechos.
- **Apresentações** (`apresentacoes`, `apr_`): sem número, identificadas por nome e data. `paginas` guarda só conteúdo (modelo, variante,
  fundo, seção que abre, textos, listas e imagens); posição e estilo são da Marca (`v1/documentos/apresentacao.js`). Trocar de modelo leva o
  conteúdo, porque os nomes dos campos se repetem.
- **Índice automático**: a página marcada como "Abre seção" entra nele e dá nome ao topo das seguintes. Número e página saem sozinhos.
- Imagens: enviadas ali (R2, três tamanhos, `dono_id` = a apresentação, fora do Acervo) ou escolhidas no Acervo.
- **Ata** (`AT`), **Relatório** (`RE`) e **Termo** (`TE`) (0042): a ata e o relatório nascem com as seções; o termo, com textos de partida
  (encerramento, uso de imagens, entrega). O que fica vazio não sai no PDF, nem a seção que só tinha itens vazios. Em ata e termo, quem
  assina sem rubrica ganha uma linha para assinar à mão. Parecer e laudo são relatórios. Aditivo não é documento avulso: pertence ao contrato.
  A lista de tipos mora só no código (`TIPOS_DOCUMENTO`), sem CHECK no banco.
- **Vinte modelos de página**, em cinco grupos. No **Desenho**, a planta é uma imagem (escala e norte vêm nela) e as bolinhas dos ambientes se
  marcam no editor, em % da imagem: trocar o arquivo mantém as marcas. **Tabela** aceita colar da planilha e fica embaixo ou ao lado do título. **Cronograma** sai das datas de
  início e fim de cada linha. **Equipe** copia do cadastro; mudar o cadastro depois não muda a página.
- **Roteiros** (0043): apresentação com `roteiro` (nome) é um modelo de partida, editado no mesmo editor e nunca emitido. Começar dele copia as
  páginas. Qualquer apresentação pode ser salva como roteiro. O Institucional nasceu na migração; o conteúdo é do estúdio.

## Cadernos (0044)

- **Entre o documento e a apresentação.** Folhas A4 na vertical, para ler sem ninguém explicando: release, material para corretores, dossiê.
  Tabela `cadernos` (`cad_`), com as regras das apresentações: sem número, grava sozinho, emitir trava e guarda o PDF, aceita roteiro.
- **O texto corre.** Em Abertura e Texto, o conteúdo é uma lista de blocos (`listas.blocos`) e a Marca (`v1/documentos/caderno.js`) decide em
  quantas folhas cabe. Uma página do caderno pode ocupar várias folhas do PDF; índice e numeração contam folhas. "+ Página" no meio do texto o divide.
- **O resto é modelo fixo**, como nas apresentações. **Etapas** vai de 2 a 8, com ou sem número, para qualquer processo, não só obra.
- **Contato.** `pessoa_id` e `oportunidade_id` ligam o caderno ao funil; `contato` guarda o que veio do Radar até lá. `POST cadernos/:id/funil`
  liga a quem já existe ou cria pessoa, organização e oportunidade de uma vez. Telefone ou e-mail já cadastrado devolve 409 com os candidatos:
  quem decide se é outra pessoa é quem está na tela. Pode ser feito depois de emitir. Desligar não apaga nada do funil.
- **Do Radar**, o corretor chega ao editor por `sessionStorage`, nunca pelo endereço. Nada entra no funil sem confirmação.
- **Blocos do texto:** além de parágrafo, lista, citação, nota, imagem e tabela, há **Verificação** (item com caixa, vazia ou marcada, e uma explicação
  menor; escrever "[ ] " também abre) e **Trecho** (texto pronto para copiar, num fundo claro, com a conta de caracteres ao lado). A tabela pode ter
  título, nota e a primeira coluna em negrito.
- **Núcleos** não tem lista própria: a página mostra os que existirem na Marca, com nome, avatar, texto, link e cores de lá. Mudou na Marca, muda no
  rascunho; o emitido fica como saiu, no PDF.
- **Copiar texto** leva o caderno em texto puro, para o corpo do e-mail ou a imprensa.
- Roteiros de partida: Para corretores e Release institucional. Prazos e condições vêm entre colchetes; emitir com colchetes avisa antes.
