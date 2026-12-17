// Esquema da API de dados: o que cada tabela aceita e quem pode ver ou editar.
// Espelha dados/migracoes/*.sql — mudou a migração, muda aqui também.
//
// Permissões por ferramenta: 'E' edita, 'L' lê, ausente = não vê.
// `campos_restritos`: ferramenta que só enxerga alguns campos (ex.: marketing vê só o nome).

const T = (tipo, extra = {}) => ({ tipo, ...extra });
// 'corretor' (0014): corretor de imóveis trazido pelo Radar
const PAPEIS_ATUACAO = ['atendente', 'vendedor', 'representante', 'socio', 'funcionario', 'contato', 'corretor'];

// Prefixos de id já existentes no banco e a tabela de cada um.
// Prefixos de tabelas futuras (prj, frn, ped, obj, col, pub, cot…) entram com as migrações delas.
export const PREFIXOS = {
  org: 'organizacoes',
  pes: 'pessoas',
  atu: 'atuacoes',
  int: 'interacoes',
  eqp: 'equipe',
  sin: 'sinteses',
  arq: 'arquivos',
  vin: 'vinculos',
  rev: 'revisoes',
  opo: 'oportunidades',
  ppt: 'propostas',
  ctr: 'contratos',
  prj: 'projetos',
  eta: 'etapas',
  hor: 'horas',
  srv: 'bases_servicos',
  tca: 'bases_categorias',
  tus: 'bases_usos',
  pfa: 'pgt_fases',
  pet: 'pgt_etapas',
  pen: 'pgt_entregaveis',
  pev: 'pgt_eventos',
  pma: 'pgt_materiais',
  pmo: 'pgt_modelos',   // padrões de material (0024)
  doc: 'documentos',
  apr: 'apresentacoes', // 0041
  cad: 'cadernos',      // 0044
  crg: 'cargos',
  tit: 'titulos',
  frt: 'ferramentas_textos',
  emp: 'empresa',
  vcl: 'vendas_clausulas',
  // Acervo (0020): banco único de imagens
  col: 'colecoes',
  obj: 'objetos',
  gal: 'galeria',
  // Credenciais (0021)
  cre: 'credenciais',
  // Escopo do Projeto (0023)
  esc: 'escopo_cartoes',
  eal: 'escopo_alteracoes',
  // Financeiro (0025)
  dfx: 'despesas_fixas',
  // Rascunhos de proposta (0031)
  rpp: 'propostas_rascunhos',
  // Formulários (0033)
  frm: 'formularios',
  flk: 'formularios_links',
  rsp: 'respostas',
  fcj: 'formularios_conjuntos', // 0046
  fgr: 'formularios_grupos', // 0047
  // Links (0039)
  lnk: 'links_paginas',
};

// Ferramentas que podem chamar a API. 'hub' = o próprio Universo (senha da equipe);
// 'maquina' = rotinas do GitHub Actions (token próprio); 'site' = odisse.com.br (0011: só o que é público
// da equipe, pelas rotas equipe/publica e equipe/:id/foto); 'radar' = radar.odisse (0014: cria contatos —
// pessoa, imobiliária e atuação de corretor — e oportunidades de terreno; não vê dados sensíveis nem propostas).
// 'servicos' = servicos.odisse (0022: só a lista dos serviços do PGT, pela rota bases/lista).
// 'formularios' = f.odisse.com.br (0033: só as rotas formularios/publico/… e formularios/link/…, ver formularios.js).
// 'links' = links.odisse.com.br (0039: só as rotas links/publico/…, ver links.js).
export const FERRAMENTAS = ['hub', 'vendas', 'projetos', 'fornecedores', 'marketing', 'site', 'maquina', 'radar', 'servicos', 'formularios', 'links'];

const NUCLEOS = ['estudio', 'arquitetos', 'objetos', 'elaia'];
export const ETAPAS_FUNIL = ['lead', 'contato', 'briefing', 'proposta', 'negociacao', 'ganha', 'perdida'];
export const SITUACOES_PROPOSTA = ['rascunho', 'enviada', 'aceita', 'recusada', 'expirada', 'substituida'];
export const SITUACOES_PROJETO = ['ativo', 'pausado', 'concluido', 'cancelado'];
export const SITUACOES_ETAPA = ['prevista', 'em_andamento', 'em_aprovacao', 'concluida'];
// Comercial: casa no vendas; o hub e o Projetos leem.
const COMERCIAL = { hub: 'L', vendas: 'E', projetos: 'L', maquina: 'E' };

// Produção (0004): casa na ferramenta Projetos (producao.odisse); o vendas cria o projeto ao
// registrar o contrato assinado (regras.js), sem precisar de permissão de edição aqui.
const PRODUCAO = { hub: 'L', vendas: 'L', projetos: 'E', fornecedores: 'L', marketing: 'L', maquina: 'E' };
// o que o marketing enxerga de um projeto (nada de cliente, valores ou observações internas)
const PROJETO_PUBLICO = ['codigo', 'nome', 'nome_publico', 'nucleo_id', 'tipologia', 'area_m2', 'bairro', 'cidade', 'uf',
  'situacao', 'inicio', 'fim', 'publicavel'];

// Bases e PGT (0005): editados nas páginas Bases e PGT da ferramenta Projetos; o vendas lê.
// Exceção (0006): os campos de custo (preço do serviço, parcela da fase) são editados pelo vendas,
// na página Honorários; os pesos das etapas têm rota própria (pgt.js).
const PGT = { hub: 'E', vendas: 'L', projetos: 'E', maquina: 'E' };
export const GRUPOS_TIPOLOGIA = ['residencial', 'comercial', 'institucional', 'diversos'];
export const TIPOS_MATERIAL = ['modelo', 'formulario', 'checklist', 'referencia'];
export const TIPOS_EVENTO = ['reuniao', 'apresentacao', 'envio', 'aprovacao', 'ajuste', 'visita', 'protocolo', 'revisao', 'encerramento'];
export const TIPOS_DOCUMENTO = ['carta', 'declaracao', 'memorando', 'ata', 'relatorio', 'termo', 'livre'];
export const SIGLAS_DOCUMENTO = { carta: 'CA', declaracao: 'DE', memorando: 'MI', ata: 'AT', relatorio: 'RE', termo: 'TE', livre: 'DO' };
export const TEMPOS_EVENTO = ['estudio', 'cliente', 'terceiros', 'pontual'];
// Equipe (0011): o que cada pessoa pode assinar e os conselhos profissionais.
export const USOS_ASSINATURA = ['proposta', 'contrato', 'documento', 'rrt'];
export const CONSELHOS = { cau: 'CAU', crea: 'CREA', abd: 'ABD' };
export const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR',
  'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'];
// o que as ferramentas que só leem a equipe enxergam (sem custo por hora e sem o id da assinatura)
const EQUIPE_LEITURA = ['pessoa_id', 'papel', 'ativo', 'socio', 'tratamento', 'cargo_id', 'titulo_id', 'nome_assinatura',
  'conselho', 'registro', 'registro_uf', 'foto_id', 'assina', 'bio_pt', 'bio_en', 'publico', 'ordem', 'desde', 'ate'];
// listas de cargos e títulos: o hub edita, todas leem
const LISTAS_EQUIPE = { hub: 'E', vendas: 'L', projetos: 'L', fornecedores: 'L', marketing: 'L', site: 'L', maquina: 'E' };

const TODOS_E = { hub: 'E', vendas: 'E', projetos: 'E', fornecedores: 'E', marketing: 'E', maquina: 'E' };
// Acervo (0020): casa no hub (Biblioteca); o Projetos e o marketing também editam; o vendas lê.
// O site não entra aqui: tem rotas próprias (acervo/site/…, ver acervo.js), só com as imagens públicas.
const ACERVO = { hub: 'E', vendas: 'L', projetos: 'E', marketing: 'E', maquina: 'E' };
// o marketing só enxerga as mídias públicas (as restritas não aparecem no Construtor)
const SO_PUBLICAS = "(t.categoria NOT IN ('imagem', 'video') OR t.publica = 1)";

// Empresa sem os dados bancários (0027): o que marketing e site enxergam.
const EMPRESA_PUBLICA = ['nome', 'nome_completo', 'nome_completo_en', 'razao_social', 'cnpj', 'inscricao_municipal', 'registro_cau',
  'inscricao_estadual', 'capital_social', 'responsavel_tecnico_id', 'fundacao', 'email', 'telefone', 'whatsapp', 'logradouro', 'bairro', 'cidade',
  'uf', 'cep', 'caixa_postal', 'texto_curto', 'texto_curto_en', 'texto_medio', 'texto_medio_en', 'texto_longo', 'texto_longo_en', 'foto_id'];

export const TABELAS = {
  organizacoes: {
    prefixo: 'org',
    campos: {
      nome: T('texto', { obrig: true, max: 160, rotulo: 'Nome' }),
      razao_social: T('texto', { max: 200, rotulo: 'Razão social' }),
      cnpj: T('cnpj', { rotulo: 'CNPJ' }),
      tipo: T('lista', { valores: ['empresa', 'escritorio', 'orgao_publico', 'outro'], rotulo: 'Tipo' }),
      email: T('email', { rotulo: 'E-mail' }),
      telefone: T('telefone', { rotulo: 'Telefone' }),
      site: T('url', { rotulo: 'Site' }),
      instagram: T('arroba', { rotulo: 'Instagram' }),
      cidade: T('texto', { max: 80, rotulo: 'Cidade' }),
      uf: T('uf', { rotulo: 'UF' }),
      // 0029: endereço da sede (qualificação da organização contratante no contrato)
      logradouro: T('texto', { max: 160, rotulo: 'Logradouro' }),
      numero: T('texto', { max: 20, rotulo: 'Número' }),
      complemento: T('texto', { max: 80, rotulo: 'Complemento' }),
      bairro: T('texto', { max: 80, rotulo: 'Bairro' }),
      cep: T('cep', { rotulo: 'CEP' }),
      observacoes: T('textoLongo', { max: 4000, rotulo: 'Observações' }),
    },
    permissoes: { hub: 'E', vendas: 'E', projetos: 'L', fornecedores: 'E', marketing: 'L', maquina: 'E', radar: 'E' },
    campos_restritos: { marketing: ['nome'] },
    filtros: ['tipo', 'cidade', 'uf', 'cnpj', 'email'],
    ordem: 'nome',
    busca: (r) => ({ titulo: r.nome, partes: [r.nome, r.razao_social, r.cnpj, r.email, r.telefone, r.instagram, r.cidade, r.uf] }),
    duplicados: ['cnpj', 'email', 'telefone'],
  },

  pessoas: {
    prefixo: 'pes',
    campos: {
      nome: T('texto', { obrig: true, max: 160, rotulo: 'Nome' }),
      apelido: T('texto', { max: 80, rotulo: 'Apelido' }),
      email: T('email', { rotulo: 'E-mail' }),
      telefone: T('telefone', { rotulo: 'Telefone' }),
      whatsapp: T('telefone', { rotulo: 'WhatsApp' }),
      instagram: T('arroba', { rotulo: 'Instagram' }),
      observacoes: T('textoLongo', { max: 4000, rotulo: 'Observações' }),
    },
    permissoes: { hub: 'E', vendas: 'E', projetos: 'L', fornecedores: 'E', marketing: 'L', maquina: 'E', radar: 'E' },
    campos_restritos: { marketing: ['nome'] },
    filtros: ['email'],
    ordem: 'nome',
    busca: (r) => ({ titulo: r.nome, partes: [r.nome, r.apelido, r.email, r.telefone, r.whatsapp, r.instagram] }),
    duplicados: ['email', 'telefone', 'whatsapp'],
  },

  // Restrita: o vendas (clientes) e o hub (dados para contrato da equipe, 0013). Mesmo id da pessoa.
  // Nunca entra na busca nem no histórico com valor; cada leitura vai para o histórico.
  pessoas_sensiveis: {
    prefixo: 'pes',
    id_da_tabela: 'pessoas',
    sensivel: true,
    campos: {
      nome_completo: T('texto', { max: 200, rotulo: 'Nome completo' }),
      nacionalidade: T('texto', { max: 60, rotulo: 'Nacionalidade' }),
      estado_civil: T('lista', { valores: ['solteiro', 'casado', 'uniao_estavel', 'separado', 'divorciado', 'viuvo'], rotulo: 'Estado civil' }),
      profissao: T('texto', { max: 120, rotulo: 'Profissão' }),
      cpf: T('cpf', { rotulo: 'CPF' }),
      rg: T('texto', { max: 30, rotulo: 'RG' }),
      rg_orgao: T('texto', { max: 30, rotulo: 'Órgão emissor do RG' }),
      nascimento: T('data', { rotulo: 'Nascimento' }),
      logradouro: T('texto', { max: 160, rotulo: 'Logradouro' }),
      numero: T('texto', { max: 20, rotulo: 'Número' }),
      complemento: T('texto', { max: 80, rotulo: 'Complemento' }),
      bairro: T('texto', { max: 80, rotulo: 'Bairro' }),
      cidade: T('texto', { max: 80, rotulo: 'Cidade' }),
      uf: T('uf', { rotulo: 'UF' }),
      cep: T('cep', { rotulo: 'CEP' }),
    },
    permissoes: { vendas: 'E', hub: 'E' },
    filtros: [],
    ordem: 'id',
  },

  atuacoes: {
    prefixo: 'atu',
    campos: {
      pessoa_id: T('ref', { obrig: true, prefixos: ['pes'], rotulo: 'Pessoa' }),
      organizacao_id: T('ref', { obrig: true, prefixos: ['org'], rotulo: 'Organização' }),
      papel: T('lista', { obrig: true, valores: PAPEIS_ATUACAO, rotulo: 'Papel' }),
      cargo: T('texto', { max: 80, rotulo: 'Cargo' }),
      desde: T('data', { rotulo: 'Desde' }),
      ate: T('data', { rotulo: 'Até' }),
      principal: T('sn', { rotulo: 'Principal' }),
      observacoes: T('textoLongo', { max: 2000, rotulo: 'Observações' }),
    },
    imutaveis: ['pessoa_id', 'organizacao_id'],
    permissoes: { hub: 'E', vendas: 'E', projetos: 'L', fornecedores: 'E', maquina: 'E', radar: 'E' },
    filtros: ['pessoa_id', 'organizacao_id', 'papel'],
    ordem: 'criado_em',
  },

  interacoes: {
    prefixo: 'int',
    campos: {
      sobre_id: T('ref', { obrig: true, prefixos: ['org', 'pes', 'opo', 'frn', 'ped', 'prj'], rotulo: 'Sobre' }),
      pessoa_id: T('ref', { prefixos: ['pes'], rotulo: 'Com quem' }),
      tipo: T('lista', { obrig: true, valores: ['reuniao', 'ligacao', 'mensagem', 'email', 'visita'], rotulo: 'Tipo' }),
      data: T('data', { obrig: true, rotulo: 'Data' }),
      resumo: T('textoLongo', { max: 8000, rotulo: 'Resumo' }),
      proxima_acao: T('texto', { max: 200, rotulo: 'Próxima ação' }),
      proxima_acao_em: T('data', { rotulo: 'Data da próxima ação' }),
    },
    permissoes: { hub: 'L', vendas: 'E', projetos: 'L', fornecedores: 'E', maquina: 'E' },
    filtros: ['sobre_id', 'pessoa_id', 'tipo'],
    ordem: 'data DESC',
  },

  // Equipe (0001 + 0011): cadastro comum, editado na página Equipe do hub. Sócio é estado; cargo e título
  // vêm das listas `cargos` e `titulos`, na forma do `tratamento`. `papel` é antigo: a API o mantém em dia
  // (regras.js). A assinatura manuscrita não é campo: entra e sai pelas rotas equipe/:id/assinatura.
  equipe: {
    prefixo: 'eqp',
    campos: {
      pessoa_id: T('ref', { obrig: true, prefixos: ['pes'], rotulo: 'Pessoa' }),
      papel: T('lista', { valores: ['socio', 'arquiteto', 'estagiario', 'colaborador'], rotulo: 'Papel' }),
      ativo: T('sn', { rotulo: 'Ativo' }),
      custo_hora: T('centavos', { rotulo: 'Custo por hora' }),
      socio: T('sn', { rotulo: 'Sócio' }),
      tratamento: T('lista', { valores: ['m', 'f'], rotulo: 'Tratamento' }),
      cargo_id: T('ref', { prefixos: ['crg'], rotulo: 'Cargo' }),
      titulo_id: T('ref', { prefixos: ['tit'], rotulo: 'Título profissional' }),
      nome_assinatura: T('texto', { max: 120, rotulo: 'Nome na assinatura' }),
      conselho: T('lista', { valores: Object.keys(CONSELHOS), rotulo: 'Conselho' }),
      registro: T('registro', { rotulo: 'Registro no conselho' }),
      registro_uf: T('lista', { valores: UFS, rotulo: 'UF do registro' }),
      foto_id: T('ref', { prefixos: ['arq'], rotulo: 'Foto' }),
      assina: T('conjunto', { valores: USOS_ASSINATURA, rotulo: 'Pode assinar' }),
      bio_pt: T('textoLongo', { max: 2000, rotulo: 'Bio (português)' }),
      bio_en: T('textoLongo', { max: 2000, rotulo: 'Bio (inglês)' }),
      publico: T('sn', { rotulo: 'Aparece no site' }),
      ordem: T('inteiro', { min: 0, max: 999, rotulo: 'Ordem' }),
      desde: T('data', { rotulo: 'Na equipe desde' }),
      ate: T('data', { rotulo: 'Na equipe até' }),
    },
    imutaveis: ['pessoa_id'],
    padroes: { ativo: 1, socio: 0, publico: 0 },
    // A página da equipe saiu do Projetos: ele lê tudo e só muda o custo por hora.
    permissoes: { hub: 'E', projetos: 'L', vendas: 'L', fornecedores: 'L', marketing: 'L', maquina: 'E' },
    editaveis_por: { projetos: ['custo_hora'] },
    campos_restritos: { vendas: EQUIPE_LEITURA, fornecedores: EQUIPE_LEITURA, marketing: EQUIPE_LEITURA },
    filtros: ['papel', 'ativo', 'socio', 'cargo_id', 'publico'],
    ordem: 'ordem, criado_em',
  },

  cargos: {
    prefixo: 'crg',
    campos: {
      nome_m: T('texto', { obrig: true, max: 80, rotulo: 'Nome (masculino)' }),
      nome_f: T('texto', { obrig: true, max: 80, rotulo: 'Nome (feminino)' }),
      nome_en: T('texto', { max: 80, rotulo: 'Nome (inglês)' }),
      ordem: T('inteiro', { min: 0, max: 999, rotulo: 'Ordem' }),
    },
    permissoes: LISTAS_EQUIPE,
    filtros: [],
    ordem: 'ordem, nome_m',
  },

  // 0018: dados da empresa (O Estúdio › Empresa). Um registro (emp_odisse); contrato e documentos leem daqui.
  empresa: {
    prefixo: 'emp',
    campos: {
      nome: T('texto', { obrig: true, max: 60, rotulo: 'Nome curto' }),
      nome_completo: T('texto', { max: 160, rotulo: 'Nome completo' }),
      nome_completo_en: T('texto', { max: 160, rotulo: 'Nome completo (inglês)' }),
      razao_social: T('texto', { max: 200, rotulo: 'Razão social' }),
      cnpj: T('texto', { max: 20, rotulo: 'CNPJ' }),
      inscricao_municipal: T('texto', { max: 40, rotulo: 'Inscrição municipal' }),
      registro_cau: T('texto', { max: 40, rotulo: 'Registro no CAU (PJ)' }),
      // 0021: Constituição e registros
      inscricao_estadual: T('texto', { max: 40, rotulo: 'Inscrição estadual' }),
      capital_social: T('centavos', { rotulo: 'Capital social' }),
      responsavel_tecnico_id: T('ref', { prefixos: ['eqp'], rotulo: 'Responsável técnico no CAU' }),
      fundacao: T('texto', { max: 10, rotulo: 'Fundação' }),
      email: T('texto', { max: 120, rotulo: 'E-mail' }),
      telefone: T('texto', { max: 40, rotulo: 'Telefone' }),
      whatsapp: T('texto', { max: 40, rotulo: 'WhatsApp' }), // 0040: separado do telefone
      logradouro: T('texto', { max: 200, rotulo: 'Logradouro, número e sala' }),
      bairro: T('texto', { max: 80, rotulo: 'Bairro' }),
      cidade: T('texto', { max: 80, rotulo: 'Cidade' }),
      uf: T('texto', { max: 2, rotulo: 'UF' }),
      cep: T('texto', { max: 12, rotulo: 'CEP' }),
      caixa_postal: T('texto', { max: 20, rotulo: 'Caixa postal' }),
      texto_curto: T('textoLongo', { max: 200, rotulo: 'Texto curto' }),
      texto_curto_en: T('textoLongo', { max: 200, rotulo: 'Texto curto (inglês)' }),
      texto_medio: T('textoLongo', { max: 900, rotulo: 'Texto médio' }),
      texto_medio_en: T('textoLongo', { max: 900, rotulo: 'Texto médio (inglês)' }),
      texto_longo: T('textoLongo', { max: 4000, rotulo: 'Texto longo' }),
      texto_longo_en: T('textoLongo', { max: 4000, rotulo: 'Texto longo (inglês)' }),
      foto_id: T('ref', { prefixos: ['arq'], rotulo: 'Foto do estúdio' }), // 0040: a imagem da página Sobre
      // 0027: dados bancários para o pagamento dos contratos (marketing e site não enxergam)
      banco: T('texto', { max: 80, rotulo: 'Banco' }),
      agencia: T('texto', { max: 20, rotulo: 'Agência' }),
      conta: T('texto', { max: 30, rotulo: 'Conta' }),
      pix: T('texto', { max: 120, rotulo: 'Chave PIX' }),
    },
    permissoes: { hub: 'E', vendas: 'L', projetos: 'L', marketing: 'L', site: 'L', maquina: 'E' },
    campos_restritos: { marketing: EMPRESA_PUBLICA, site: EMPRESA_PUBLICA },
    filtros: [],
    ordem: 'nome',
  },

  // 0017: descrição de cada ferramenta editada no hub (lápis na página Ferramentas); chave = id no ferramentas.json
  ferramentas_textos: {
    prefixo: 'frt',
    campos: {
      chave: T('texto', { obrig: true, max: 40, rotulo: 'Ferramenta' }),
      descricao: T('texto', { obrig: true, max: 120, rotulo: 'Descrição' }),
    },
    permissoes: { hub: 'E', maquina: 'E' },
    filtros: [],
    ordem: 'chave',
  },

  titulos: {
    prefixo: 'tit',
    campos: {
      nome_m: T('texto', { obrig: true, max: 80, rotulo: 'Nome (masculino)' }),
      nome_f: T('texto', { obrig: true, max: 80, rotulo: 'Nome (feminino)' }),
      nome_en: T('texto', { max: 80, rotulo: 'Nome (inglês)' }),
      ordem: T('inteiro', { min: 0, max: 999, rotulo: 'Ordem' }),
    },
    permissoes: LISTAS_EQUIPE,
    filtros: [],
    ordem: 'ordem, nome_m',
  },

  sinteses: {
    prefixo: 'sin',
    campos: {
      alvo_id: T('ref', { obrig: true, prefixos: ['prj', 'obj', 'col'], rotulo: 'Projeto, objeto ou coleção' }),
      idioma: T('lista', { obrig: true, valores: ['pt', 'en'], rotulo: 'Idioma' }),
      texto: T('textoLongo', { obrig: true, max: 6000, rotulo: 'Texto' }),
    },
    imutaveis: ['alvo_id', 'idioma'],
    versoes: true,
    permissoes: { hub: 'E', vendas: 'L', projetos: 'E', marketing: 'E', maquina: 'E' },
    filtros: ['alvo_id', 'idioma'],
    ordem: 'criado_em',
  },

  arquivos: {
    prefixo: 'arq',
    campos: {
      dono_id: T('ref', { prefixos: ['ppt', 'ctr', 'cot', 'ped', 'prj', 'opo', 'org', 'pes', 'eqp', 'cre', 'rsp', 'esc', 'lnk', 'emp', 'doc', 'apr', 'cad', 'frm'], rotulo: 'Documento de' }),
      nome_original: T('texto', { obrig: true, max: 200, rotulo: 'Nome do arquivo' }),
      tipo_mime: T('texto', { obrig: true, max: 100, rotulo: 'Tipo' }),
      tamanho: T('inteiro', { min: 0, rotulo: 'Tamanho' }),
      sha256: T('texto', { max: 64, rotulo: 'Assinatura' }),
      categoria: T('lista', { obrig: true, valores: ['pdf_proposta', 'contrato', 'cotacao', 'imagem', 'video', 'desenho', 'outro'], rotulo: 'Categoria' }),
      visivel_cliente: T('sn', { rotulo: 'Visível ao cliente' }),
      largura: T('inteiro', { min: 1, rotulo: 'Largura' }),
      altura: T('inteiro', { min: 1, rotulo: 'Altura' }),
      duracao: T('real', { rotulo: 'Duração' }),
      texto_alternativo: T('texto', { max: 300, rotulo: 'Texto alternativo' }),
      legenda: T('texto', { max: 300, rotulo: 'Legenda' }),
      credito: T('texto', { max: 120, rotulo: 'Crédito' }),
      data_captura: T('data', { rotulo: 'Data da foto' }),
      direitos: T('lista', { valores: ['livre', 'uso_interno', 'aguarda_autorizacao'], rotulo: 'Direitos' }),
      origem_drive: T('texto', { max: 400, rotulo: 'Caminho no Drive' }),
      // 0020: disponível para o site e afins; só com direitos livres (regras.js e gatilho no banco)
      publica: T('sn', { rotulo: 'Pública' }),
    },
    // variantes é preenchido pela API ao receber o conteúdo; não vem do formulário
    imutaveis: ['sha256', 'tipo_mime', 'categoria'],
    padroes: { visivel_cliente: 0, publica: 0 },
    permissoes: TODOS_E,
    linhas_restritas: { marketing: SO_PUBLICAS },
    // o editor do site muda só a descrição das imagens públicas (rotas acervo/site, acervo.js)
    editaveis_por: { site: ['texto_alternativo'] },
    filtros: ['dono_id', 'categoria', 'sha256', 'publica'],
    ordem: 'criado_em DESC',
    busca: (r) => ({ titulo: r.nome_original, partes: [r.nome_original, r.legenda, r.texto_alternativo, r.credito] }),
  },

  // ---------------------------------------------------------------- acervo (0020)
  colecoes: {
    prefixo: 'col',
    campos: {
      nome: T('texto', { obrig: true, max: 160, rotulo: 'Nome' }),
      nucleo_id: T('lista', { valores: NUCLEOS, rotulo: 'Núcleo' }),
      descricao: T('textoLongo', { max: 4000, rotulo: 'Descrição' }),
    },
    permissoes: ACERVO,
    filtros: ['nucleo_id'],
    ordem: 'nome',
    busca: (r) => ({ titulo: r.nome, partes: [r.nome, r.descricao] }),
  },

  objetos: {
    prefixo: 'obj',
    campos: {
      nome: T('texto', { obrig: true, max: 160, rotulo: 'Nome' }),
      nome_publico: T('texto', { max: 160, rotulo: 'Nome público' }),
      colecao_id: T('ref', { prefixos: ['col'], rotulo: 'Coleção' }),
      nucleo_id: T('lista', { valores: NUCLEOS, rotulo: 'Núcleo' }),
      descricao: T('textoLongo', { max: 4000, rotulo: 'Descrição' }),
      publicavel: T('sn', { rotulo: 'Pode ser publicado' }),
    },
    padroes: { nucleo_id: 'objetos', publicavel: 0 },
    permissoes: ACERVO,
    filtros: ['colecao_id', 'nucleo_id'],
    ordem: 'nome',
    busca: (r) => ({ titulo: r.nome, partes: [r.nome, r.nome_publico, r.descricao] }),
  },

  // imagem ↔ projeto, objeto ou coleção (uma imagem pode estar em vários)
  // Credenciais (0021): documentos que editais e concursos pedem; o tipo vem do catálogo em credenciais.js
  credenciais: {
    prefixo: 'cre',
    campos: {
      dono_id: T('ref', { obrig: true, prefixos: ['emp', 'eqp', 'prj'], rotulo: 'De quem é' }),
      tipo: T('texto', { obrig: true, max: 40, rotulo: 'Documento' }),
      titulo: T('texto', { max: 160, rotulo: 'Detalhe' }),
      numero: T('texto', { max: 80, rotulo: 'Número' }),
      emitido_em: T('data', { rotulo: 'Emitido em' }),
      vence_em: T('data', { rotulo: 'Vence em' }),
      arquivo_id: T('ref', { prefixos: ['arq'], rotulo: 'Arquivo' }),
      observacao: T('textoLongo', { max: 1000, rotulo: 'Observação' }),
      substitui_id: T('ref', { prefixos: ['cre'], rotulo: 'Substitui' }),
    },
    imutaveis: ['dono_id', 'tipo', 'substitui_id'],
    // documentos da empresa e da equipe (identidade incluída): só o hub, por ora
    permissoes: { hub: 'E', maquina: 'E' },
    filtros: ['dono_id', 'tipo'],
    ordem: 'vence_em, criado_em',
  },
  // Financeiro › Despesas fixas (0025): só o hub. A leitura juntada e o lote ficam em financeiro.js;
  // os valores ao longo do tempo (despesas_fixas_valores) são gravados pela regra, no mesmo lote.
  // historico_sem_valores: o histórico guarda só o nome dos campos mudados (há pró-labore e salários aqui).
  despesas_fixas: {
    prefixo: 'dfx',
    campos: {
      nome: T('texto', { obrig: true, max: 120, rotulo: 'Despesa' }),
      grupo: T('lista', { valores: ['geral', 'pessoal'], rotulo: 'Grupo' }),
      categoria: T('texto', { max: 60, rotulo: 'Categoria' }),
      moeda: T('lista', { valores: ['brl', 'usd'], rotulo: 'Moeda' }),
      valor: T('centavos', { obrig: true, rotulo: 'Valor' }),
      periodicidade: T('lista', { valores: ['mensal', 'trimestral', 'semestral', 'anual'], rotulo: 'Periodicidade' }),
      dia: T('inteiro', { obrig: true, min: 1, max: 31, rotulo: 'Dia do vencimento' }),
      mes: T('inteiro', { min: 1, max: 12, rotulo: 'Mês do pagamento' }),
      forma: T('lista', { valores: ['boleto', 'debito', 'cartao', 'pix', 'transferencia'], rotulo: 'Forma de pagamento' }),
      fornecedor: T('texto', { max: 120, rotulo: 'Fornecedor' }),
      inicio: T('data', { rotulo: 'Início' }),
      fim: T('data', { rotulo: 'Fim' }),
      reajuste_mes: T('inteiro', { min: 1, max: 12, rotulo: 'Mês do reajuste' }),
      reajuste_indice: T('texto', { max: 40, rotulo: 'Índice do reajuste' }),
      observacoes: T('textoLongo', { max: 2000, rotulo: 'Observações' }),
      arquivo_id: T('ref', { prefixos: ['arq'], rotulo: 'Contrato ou comprovante' }),
      // 0026: simulação (fora das contas reais; efetivar = 0; real não volta a ser simulação)
      simulada: T('sn', { rotulo: 'Simulação' }),
      // 0026: valor varia de mês para mês (o valor é a estimativa; o real de cada mês em despesas_fixas_meses)
      variavel: T('sn', { rotulo: 'Valor varia' }),
    },
    padroes: { grupo: 'geral', moeda: 'brl', periodicidade: 'mensal', simulada: 0, variavel: 0 },
    permissoes: { hub: 'E' },
    historico_sem_valores: true,
    filtros: ['grupo', 'categoria'],
    ordem: 'grupo, categoria, nome',
  },
  // Escopo do Projeto (0023): sem rotas comuns; tudo passa por escopo/:prj (escopo.js)
  escopo_cartoes: {
    prefixo: 'esc',
    campos: {
      projeto_id: T('ref', { obrig: true, prefixos: ['prj'], rotulo: 'Projeto' }),
      tipo: T('lista', { obrig: true, valores: ['etapa', 'entrega', 'evento'], rotulo: 'Tipo' }),
      etapa_id: T('ref', { prefixos: ['esc'], rotulo: 'Etapa' }),
      texto: T('texto', { obrig: true, max: 400, rotulo: 'Texto' }),
      dias: T('inteiro', { min: 1, max: 400, rotulo: 'Dias' }),
      folga: T('inteiro', { min: -400, max: 400, rotulo: 'Folga' }),
      observacoes: T('textoLongo', { max: 4000, rotulo: 'Observações' }),
    },
    permissoes: { hub: 'L', vendas: 'L', projetos: 'E', maquina: 'E' },
    filtros: ['projeto_id'],
    ordem: 'ordem',
  },
  escopo_alteracoes: {
    prefixo: 'eal',
    campos: {
      projeto_id: T('ref', { obrig: true, prefixos: ['prj'], rotulo: 'Projeto' }),
      motivo: T('textoLongo', { max: 2000, rotulo: 'Motivo' }),
    },
    permissoes: { hub: 'L', vendas: 'L', projetos: 'E', maquina: 'E' },
    filtros: ['projeto_id'],
    ordem: 'em',
  },

  galeria: {
    prefixo: 'gal',
    campos: {
      arquivo_id: T('ref', { obrig: true, prefixos: ['arq'], rotulo: 'Imagem' }),
      alvo_id: T('ref', { obrig: true, prefixos: ['prj', 'obj', 'col'], rotulo: 'Projeto, objeto ou coleção' }),
      ordem: T('inteiro', { min: 0, max: 99999, rotulo: 'Ordem' }),
      destaque: T('sn', { rotulo: 'Destaque' }),
    },
    imutaveis: ['arquivo_id', 'alvo_id'],
    padroes: { destaque: 0 },
    permissoes: ACERVO,
    filtros: ['arquivo_id', 'alvo_id'],
    ordem: 'criado_em',
  },

  vinculos: {
    prefixo: 'vin',
    campos: {
      de_id: T('ref', { obrig: true, prefixos: Object.keys(PREFIXOS), rotulo: 'De' }),
      para_id: T('ref', { obrig: true, prefixos: Object.keys(PREFIXOS), rotulo: 'Para' }),
      papel: T('texto', { obrig: true, max: 40, rotulo: 'Papel' }),
      observacao: T('texto', { max: 300, rotulo: 'Observação' }),
    },
    imutaveis: ['de_id', 'para_id', 'papel'],
    permissoes: TODOS_E,
    filtros: ['de_id', 'para_id', 'papel'],
    ordem: 'criado_em',
  },

  revisoes: {
    prefixo: 'rev',
    campos: {
      situacao: T('lista', { valores: ['pendente', 'mesmo', 'diferentes'], rotulo: 'Situação' }),
    },
    so_leitura_na_criacao: true, // criadas pela própria API (checagem de duplicados)
    permissoes: { hub: 'E', vendas: 'E', fornecedores: 'E', maquina: 'E' },
    filtros: ['situacao', 'tipo'],
    ordem: 'criado_em DESC',
  },

  // ---------------------------------------------------------------- comercial (0002)
  oportunidades: {
    prefixo: 'opo',
    campos: {
      titulo: T('texto', { obrig: true, max: 160, rotulo: 'Título' }),
      cliente_id: T('ref', { prefixos: ['org', 'pes'], rotulo: 'Cliente (titular)' }),
      contato_pessoa_id: T('ref', { prefixos: ['pes'], rotulo: 'Pessoa de contato' }),
      projeto_id: T('ref', { prefixos: ['prj'], rotulo: 'Projeto (ampliação ou aditivo)' }),
      nucleo_id: T('lista', { valores: NUCLEOS, rotulo: 'Núcleo' }),
      origem: T('lista', { valores: ['indicacao', 'instagram', 'site', 'landing_page', 'herma', 'radar', 'outro'], rotulo: 'Origem' }),
      origem_detalhe: T('texto', { max: 200, rotulo: 'Detalhe da origem' }),
      etapa_funil: T('lista', { valores: ETAPAS_FUNIL, rotulo: 'Etapa do funil' }),
      valor_estimado: T('centavos', { rotulo: 'Valor estimado' }),
      motivo_perda: T('texto', { max: 300, rotulo: 'Motivo da perda' }),
      responsavel_id: T('ref', { prefixos: ['eqp'], rotulo: 'Responsável' }),
      observacoes: T('textoLongo', { max: 8000, rotulo: 'Observações' }),
    },
    padroes: { etapa_funil: 'lead' },
    // o Radar abre oportunidades de terreno (titular = o corretor); propostas e contratos ele não vê
    permissoes: { ...COMERCIAL, radar: 'E' },
    filtros: ['etapa_funil', 'nucleo_id', 'cliente_id', 'contato_pessoa_id', 'origem', 'responsavel_id', 'projeto_id'],
    ordem: 'atualizado_em DESC',
    busca: (r) => ({ titulo: r.titulo, partes: [r.titulo, r.origem_detalhe, r.observacoes] }),
  },

  // numero, revisao, codigo e importada_de são gravados pela API (ver regras.js).
  propostas: {
    prefixo: 'ppt',
    campos: {
      // obrigatória, menos em simulação (regras.js)
      oportunidade_id: T('ref', { prefixos: ['opo'], rotulo: 'Oportunidade' }),
      simulacao: T('sn', { rotulo: 'Simulação' }),
      titulo: T('texto', { max: 200, rotulo: 'Título' }),
      data: T('data', { rotulo: 'Data da proposta' }),
      valor_total: T('centavos', { rotulo: 'Valor total' }),
      situacao: T('lista', { valores: SITUACOES_PROPOSTA, rotulo: 'Situação' }),
      enviada_em: T('data', { rotulo: 'Enviada em' }),
      validade: T('data', { rotulo: 'Validade' }),
      calculo: T('json', { max: 400000, rotulo: 'Cálculo' }),
      referencias: T('json', { max: 20000, rotulo: 'Referências' }),
      arquivo_pdf_id: T('ref', { prefixos: ['arq'], rotulo: 'PDF' }),
    },
    imutaveis: ['oportunidade_id', 'simulacao'],
    // depois que o PDF é congelado, o que foi para o cliente não muda: mudou, é revisão nova
    congelado: { quando: 'arquivo_pdf_id', campos: ['titulo', 'data', 'valor_total', 'calculo', 'referencias', 'arquivo_pdf_id', 'validade'] },
    padroes: { situacao: 'rascunho', simulacao: 0 },
    versoes: true,
    permissoes: COMERCIAL,
    filtros: ['oportunidade_id', 'situacao', 'numero', 'codigo', 'importada_de', 'simulacao'],
    ordem: 'numero DESC, revisao DESC',
    busca: (r) => ({ titulo: `${r.codigo}${r.simulacao ? ' · simulação' : ''}${r.titulo ? ' · ' + r.titulo : ''}`, partes: [r.codigo, r.titulo, r.simulacao ? 'simulacao' : ''] }),
  },

  // Rascunhos de proposta (0031): o editor grava aqui enquanto a proposta não é emitida; descartar ou
  // emitir = arquivar. Um só aberto (Cid, 07/12/2026: o editor arquiva o anterior); o histórico guarda só os nomes dos campos.
  propostas_rascunhos: {
    prefixo: 'rpp',
    campos: {
      titulo: T('texto', { max: 200, rotulo: 'Título' }),
      servico_id: T('texto', { max: 60, rotulo: 'Serviço' }),
      simulacao: T('sn', { rotulo: 'Simulação' }),
      oportunidade_id: T('ref', { prefixos: ['opo'], rotulo: 'Oportunidade' }),
      proposta_id: T('ref', { prefixos: ['ppt'], rotulo: 'Proposta numerada' }),
      passo: T('inteiro', { min: 0, max: 50, rotulo: 'Passo' }),
      estado: T('json', { obrig: true, max: 400000, rotulo: 'Estado do editor' }),
    },
    padroes: { simulacao: 0, passo: 0 },
    permissoes: { hub: 'L', vendas: 'E', maquina: 'E' },
    historico_sem_valores: true,
    filtros: ['oportunidade_id', 'proposta_id', 'simulacao'],
    ordem: 'atualizado_em DESC',
    busca: (r) => ({ titulo: `Rascunho${r.titulo ? ' · ' + r.titulo : ''}`, partes: [r.titulo] }),
  },

  contratos: {
    prefixo: 'ctr',
    campos: {
      tipo: T('lista', { valores: ['principal', 'aditivo'], rotulo: 'Tipo' }),
      proposta_id: T('ref', { prefixos: ['ppt'], rotulo: 'Proposta' }),
      projeto_id: T('ref', { prefixos: ['prj'], rotulo: 'Projeto' }),
      situacao: T('lista', { valores: ['rascunho', 'enviado', 'assinado', 'encerrado', 'cancelado'], rotulo: 'Situação' }),
      valor_total: T('centavos', { rotulo: 'Valor total' }),
      assinado_em: T('data', { rotulo: 'Assinado em' }),
      arquivo_assinado_id: T('ref', { prefixos: ['arq'], rotulo: 'Contrato assinado' }),
      observacoes: T('textoLongo', { max: 4000, rotulo: 'Observações' }),
      // 0029: emissor de contratos — o PDF emitido (congelado) e o retrato das escolhas, sem dados pessoais
      emitido_em: T('data', { rotulo: 'Emitido em' }),
      arquivo_pdf_id: T('ref', { prefixos: ['arq'], rotulo: 'PDF emitido' }),
      conteudo: T('json', { max: 200000, rotulo: 'Retrato do contrato' }),
    },
    imutaveis: ['tipo'],
    // depois que o PDF é congelado, o que foi para o cliente não muda: para mudar, cancela-se e emite-se outro
    congelado: { quando: 'arquivo_pdf_id', campos: ['proposta_id', 'valor_total', 'conteudo', 'emitido_em', 'arquivo_pdf_id'] },
    padroes: { tipo: 'principal', situacao: 'rascunho' },
    permissoes: { hub: 'L', vendas: 'E', projetos: 'E', maquina: 'E' },
    filtros: ['proposta_id', 'projeto_id', 'situacao', 'tipo', 'numero'],
    ordem: 'numero DESC',
    busca: (r) => ({ titulo: r.codigo, partes: [r.codigo, r.observacoes] }),
  },

  // ---------------------------------------------------------------- produção (0004)
  // codigo, ano e numero são gravados pela API (regras.js): AAAA-NNN, recomeçando a cada ano.
  projetos: {
    prefixo: 'prj',
    campos: {
      nome: T('texto', { obrig: true, max: 160, rotulo: 'Nome' }),
      nome_publico: T('texto', { max: 160, rotulo: 'Nome público' }),
      nucleo_id: T('lista', { valores: NUCLEOS, rotulo: 'Núcleo' }),
      cliente_id: T('ref', { prefixos: ['org', 'pes'], rotulo: 'Cliente (titular)' }),
      oportunidade_id: T('ref', { prefixos: ['opo'], rotulo: 'Oportunidade' }),
      servico: T('texto', { max: 120, rotulo: 'Serviço' }),
      tipologia: T('texto', { max: 200, rotulo: 'Tipologia' }),
      area_m2: T('real', { rotulo: 'Área (m²)' }),
      bairro: T('texto', { max: 80, rotulo: 'Bairro' }),
      cidade: T('texto', { max: 80, rotulo: 'Cidade' }),
      uf: T('uf', { rotulo: 'UF' }),
      situacao: T('lista', { valores: SITUACOES_PROJETO, rotulo: 'Situação' }),
      inicio: T('data', { rotulo: 'Início' }),
      previsao_fim: T('data', { rotulo: 'Previsão de fim' }),
      fim: T('data', { rotulo: 'Fim' }),
      responsavel_id: T('ref', { prefixos: ['eqp'], rotulo: 'Responsável' }),
      publicavel: T('sn', { rotulo: 'Pode ser publicado' }),
      observacoes: T('textoLongo', { max: 8000, rotulo: 'Observações' }),
    },
    padroes: { situacao: 'ativo' },
    permissoes: PRODUCAO,
    campos_restritos: { marketing: PROJETO_PUBLICO },
    // ferramenta que só lê, mas pode mudar estes campos
    editaveis_por: { marketing: ['nome_publico'] },
    filtros: ['situacao', 'nucleo_id', 'cliente_id', 'oportunidade_id', 'contrato_id', 'responsavel_id', 'ano', 'codigo'],
    ordem: 'ano DESC, numero DESC',
    busca: (r) => ({ titulo: `${r.codigo} · ${r.nome}`, partes: [r.codigo, r.nome, r.nome_publico, r.servico, r.tipologia, r.bairro, r.cidade] }),
  },

  // Restrita: vendas e Projetos. Mesmo id do projeto. Fora da busca.
  projetos_local: {
    prefixo: 'prj',
    id_da_tabela: 'projetos',
    campos: {
      logradouro: T('texto', { max: 160, rotulo: 'Logradouro' }),
      numero: T('texto', { max: 20, rotulo: 'Número' }),
      complemento: T('texto', { max: 80, rotulo: 'Complemento' }),
      cep: T('cep', { rotulo: 'CEP' }),
      referencias: T('textoLongo', { max: 2000, rotulo: 'Referências de acesso' }),
    },
    permissoes: { vendas: 'E', projetos: 'E', maquina: 'E' },
    filtros: [],
    ordem: 'id',
  },

  etapas: {
    prefixo: 'eta',
    campos: {
      projeto_id: T('ref', { obrig: true, prefixos: ['prj'], rotulo: 'Projeto' }),
      ordem: T('inteiro', { obrig: true, min: 0, max: 999, rotulo: 'Ordem' }),
      nome: T('texto', { obrig: true, max: 120, rotulo: 'Nome' }),
      fase: T('texto', { max: 120, rotulo: 'Fase' }),
      ref_vendas: T('texto', { max: 80, rotulo: 'Etapa no vendas' }),
      semanas: T('real', { rotulo: 'Semanas' }),
      situacao: T('lista', { valores: SITUACOES_ETAPA, rotulo: 'Situação' }),
      inicio_previsto: T('data', { rotulo: 'Início previsto' }),
      fim_previsto: T('data', { rotulo: 'Fim previsto' }),
      inicio: T('data', { rotulo: 'Início' }),
      fim: T('data', { rotulo: 'Fim' }),
      percentual_pagamento: T('real', { rotulo: 'Percentual do pagamento' }),
      observacoes: T('textoLongo', { max: 4000, rotulo: 'Observações' }),
    },
    imutaveis: ['projeto_id'],
    padroes: { situacao: 'prevista' },
    permissoes: PRODUCAO,
    campos_restritos: { marketing: ['projeto_id', 'ordem', 'nome', 'fase', 'situacao'] },
    filtros: ['projeto_id', 'situacao'],
    ordem: 'projeto_id, ordem',
  },

  horas: {
    prefixo: 'hor',
    campos: {
      equipe_id: T('ref', { obrig: true, prefixos: ['eqp'], rotulo: 'Quem' }),
      projeto_id: T('ref', { obrig: true, prefixos: ['prj'], rotulo: 'Projeto' }),
      etapa_id: T('ref', { prefixos: ['eta'], rotulo: 'Etapa' }),
      cartao_id: T('ref', { prefixos: ['esc'], rotulo: 'Etapa do escopo' }),   // 0023
      data: T('data', { obrig: true, rotulo: 'Dia' }),
      minutos: T('inteiro', { obrig: true, min: 1, max: 1440, rotulo: 'Duração (minutos)' }),
      descricao: T('textoLongo', { max: 2000, rotulo: 'O que foi feito' }),
    },
    permissoes: { hub: 'L', projetos: 'E', maquina: 'E' },
    filtros: ['equipe_id', 'projeto_id', 'etapa_id', 'data'],
    ordem: 'data DESC, criado_em DESC',
  },

  // ---------------------------------------------------------------- Bases (0005)
  // sigla em maiúsculas e ic_ajustes/ic_preset conferidos em regras.js
  bases_servicos: {
    prefixo: 'srv',
    campos: {
      sigla: T('texto', { obrig: true, max: 4, rotulo: 'Sigla' }),
      nome: T('texto', { obrig: true, max: 120, rotulo: 'Nome' }),
      descricao: T('textoLongo', { max: 2000, rotulo: 'Descrição' }),
      ordem: T('inteiro', { min: 0, max: 999, rotulo: 'Ordem' }),
      modificador: T('real', { rotulo: 'Modificador' }),
      // 0022: serviço em fluxo (plano comum, pede tipologia) ou em ilha (plano próprio); pede_tipologia acompanha
      dinamica: T('lista', { valores: ['fluxo', 'ilha'], rotulo: 'Dinâmica' }),
      pede_tipologia: T('sn', { rotulo: 'Pede tipologia' }),
      com_preco: T('sn', { rotulo: 'Tem preço' }),
      preco_por_etapa: T('sn', { rotulo: 'Preço repartido por etapa' }),
      ic_ajustes: T('json', { max: 4000, rotulo: 'Ajustes do índice de complexidade' }),
      ic_padrao: T('json', { max: 4000, rotulo: 'Índice de complexidade do serviço' }),
      observacoes: T('textoLongo', { max: 4000, rotulo: 'Observações' }),
    },
    padroes: { dinamica: 'fluxo', pede_tipologia: 1, com_preco: 1, preco_por_etapa: 0 },
    permissoes: PGT,
    editaveis_por: { vendas: ['modificador', 'com_preco', 'preco_por_etapa'] },
    filtros: [],
    ordem: 'ordem, nome',
  },

  bases_categorias: {
    prefixo: 'tca',
    campos: {
      grupo: T('lista', { obrig: true, valores: GRUPOS_TIPOLOGIA, rotulo: 'Grupo' }),
      nome: T('texto', { obrig: true, max: 120, rotulo: 'Nome' }),
      ordem: T('inteiro', { min: 0, max: 999, rotulo: 'Ordem' }),
      ic_preset: T('json', { max: 4000, rotulo: 'Índice de complexidade' }),
      observacoes: T('textoLongo', { max: 4000, rotulo: 'Observações' }),
    },
    permissoes: PGT,
    filtros: ['grupo'],
    ordem: 'ordem, nome',
  },

  bases_usos: {
    prefixo: 'tus',
    campos: {
      categoria_id: T('ref', { obrig: true, prefixos: ['tca'], rotulo: 'Categoria' }),
      item: T('texto', { max: 20, rotulo: 'Item do CAU' }),
      descricao: T('texto', { obrig: true, max: 300, rotulo: 'Descrição' }),
      categoria_cau: T('inteiro', { min: 1, max: 4, rotulo: 'Categoria do fator percentual (CAU)' }),
      cub_codigo: T('texto', { max: 20, rotulo: 'Código do CUB' }),
      cub_referencia: T('real', { rotulo: 'CUB de referência' }),
      fator_adequacao: T('real', { rotulo: 'Fator de adequação' }),
      ordem: T('inteiro', { min: 0, max: 999, rotulo: 'Ordem' }),
      observacoes: T('textoLongo', { max: 4000, rotulo: 'Observações' }),
    },
    permissoes: PGT,
    filtros: ['categoria_id'],
    ordem: 'categoria_id, ordem',
  },

  // ---------------------------------------------------------------- PGT (0005)
  pgt_fases: {
    prefixo: 'pfa',
    campos: {
      nome: T('texto', { obrig: true, max: 80, rotulo: 'Nome' }),
      ordem: T('inteiro', { min: 0, max: 999, rotulo: 'Ordem' }),
      ilha: T('sn', { rotulo: 'Fora do fluxo (ilha)' }),
      solta: T('sn', { rotulo: 'Só agrupa etapas avulsas' }),
      travado: T('sn', { rotulo: 'Travada' }),
      parcela: T('real', { rotulo: 'Parcela do pagamento' }),   // sem uso desde 0015 (pagamento = entrada + peso das fases)
      acrescimo: T('sn', { rotulo: 'Acréscimo (fora dos 100%)' }),
      descricao: T('textoLongo', { max: 2000, rotulo: 'Descrição' }),
    },
    padroes: { ilha: 0, solta: 0, travado: 0, acrescimo: 0 },
    permissoes: PGT,
    editaveis_por: { vendas: ['parcela', 'acrescimo'] },
    filtros: [],
    ordem: 'ordem',
  },

  pgt_etapas: {
    prefixo: 'pet',
    campos: {
      fase_id: T('ref', { obrig: true, prefixos: ['pfa'], rotulo: 'Fase' }),
      sigla: T('texto', { obrig: true, max: 4, rotulo: 'Sigla' }),
      nome: T('texto', { obrig: true, max: 120, rotulo: 'Nome' }),
      ordem: T('inteiro', { min: 0, max: 999, rotulo: 'Ordem' }),
      nbr_nome: T('texto', { max: 120, rotulo: 'Nome na NBR' }),
      nbr_sigla: T('texto', { max: 20, rotulo: 'Sigla na NBR' }),
      nbr_nota: T('texto', { max: 300, rotulo: 'Nota sobre a NBR' }),
      descricao: T('textoLongo', { max: 4000, rotulo: 'Descrição (contrato)' }),
      semanas_base: T('real', { rotulo: 'Semanas' }),
      travado: T('sn', { rotulo: 'Travada' }),
      servico_id: T('ref', { prefixos: ['srv'], rotulo: 'Serviço (etapa de ilha)' }),
    },
    padroes: { travado: 0 },
    permissoes: PGT,
    filtros: ['fase_id'],
    ordem: 'ordem',
  },

  pgt_entregaveis: {
    prefixo: 'pen',
    campos: {
      etapa_id: T('ref', { obrig: true, prefixos: ['pet'], rotulo: 'Etapa' }),
      texto: T('texto', { obrig: true, max: 400, rotulo: 'Texto (contrato)' }),
      ordem: T('inteiro', { min: 0, max: 999, rotulo: 'Ordem' }),
      observacoes: T('textoLongo', { max: 4000, rotulo: 'Observações' }),
      prazo_turnos: T('real', { min: 0.5, max: 40, rotulo: 'Prazo (turnos)' }),
      pessoas: T('inteiro', { min: 1, max: 20, rotulo: 'Pessoas' }),
      prazo_fixo: T('sn', { rotulo: 'Prazo fixo' }),
      junto_anterior: T('sn', { rotulo: 'Corre junto com a anterior' }),
      travado: T('sn', { rotulo: 'Travado' }),
    },
    padroes: { pessoas: 1, prazo_fixo: 0, junto_anterior: 0, travado: 0 },
    permissoes: PGT,
    filtros: ['etapa_id'],
    ordem: 'etapa_id, ordem',
  },

  // Eventos (0008): marcos de controle do fluxo, na mesma sequência das entregas da etapa.
  // O Encerramento (encerramento = 1) é único e tem instâncias (JSON de etapas); conferido em regras.js.
  // Decisão (0009): JSON [{ id, nome, libera: [pen_/pev_…] }]; conferido em regras.js.
  pgt_eventos: {
    prefixo: 'pev',
    campos: {
      etapa_id: T('ref', { obrig: true, prefixos: ['pet'], rotulo: 'Etapa' }),
      nome: T('texto', { obrig: true, max: 200, rotulo: 'Nome' }),
      tipo: T('lista', { obrig: true, valores: TIPOS_EVENTO, rotulo: 'Tipo' }),
      cliente: T('sn', { rotulo: 'Com o cliente' }),
      terceiros: T('sn', { rotulo: 'Com terceiros' }),
      tempo: T('lista', { valores: TEMPOS_EVENTO, rotulo: 'De quem é o tempo' }),
      prazo_turnos: T('real', { min: 0.5, max: 40, rotulo: 'Duração (turnos)' }),
      quantidade: T('inteiro', { min: 1, max: 99, rotulo: 'Quantidade incluída' }),
      clausula: T('textoLongo', { max: 1000, rotulo: 'Cláusula' }),             // texto: redigido no vendas (Gestor de cláusulas)
      clausula_marcada: T('sn', { rotulo: 'É cláusula' }),                         // 0019: a marca fica no PGT
      observacoes: T('textoLongo', { max: 4000, rotulo: 'Observações' }),
      ordem: T('inteiro', { min: 0, max: 9999, rotulo: 'Ordem' }),
      travado: T('sn', { rotulo: 'Travado' }),
      instancias: T('json', { rotulo: 'Etapas onde o encerramento pode ficar' }),
      decisao: T('json', { max: 8000, rotulo: 'Decisão (resultados e cartões relacionados)' }),
    },
    padroes: { cliente: 0, terceiros: 0, tempo: 'pontual', travado: 0, clausula_marcada: 0 },
    permissoes: PGT,
    // 0019: o texto da cláusula também se edita no vendas (Contratos › Gestor de cláusulas)
    editaveis_por: { vendas: ['clausula'] },
    filtros: ['etapa_id', 'tipo'],
    ordem: 'etapa_id, ordem',
  },
  pgt_materiais: {
    prefixo: 'pma',
    campos: {
      alvo_id: T('ref', { obrig: true, prefixos: ['pet', 'pen', 'pev'], rotulo: 'Etapa, entrega ou evento' }),
      tipo: T('lista', { obrig: true, valores: TIPOS_MATERIAL, rotulo: 'Tipo' }),
      nome: T('texto', { obrig: true, max: 160, rotulo: 'Nome' }),
      descricao: T('textoLongo', { max: 2000, rotulo: 'Descrição' }),
      link: T('url', { rotulo: 'Link' }),
      arquivo_id: T('ref', { prefixos: ['arq'], rotulo: 'Arquivo' }),
      ordem: T('inteiro', { min: 0, max: 999, rotulo: 'Ordem' }),
      modelo_id: T('ref', { prefixos: ['pmo'], rotulo: 'Padrão' }),   // 0024: ligação a um padrão
    },
    permissoes: PGT,
    filtros: ['alvo_id', 'tipo', 'modelo_id'],
    ordem: 'alvo_id, ordem',
  },

  // ---------------------------------------------------------------- padrões de material (0024)
  pgt_modelos: {
    prefixo: 'pmo',
    campos: {
      nome: T('texto', { obrig: true, max: 160, rotulo: 'Nome' }),
      tipo: T('lista', { valores: ['formulario', 'checklist', 'modelo'], rotulo: 'Tipo' }),
      descricao: T('textoLongo', { max: 2000, rotulo: 'Descrição' }),
      folha: T('lista', { valores: ['coluna', 'ficha'], rotulo: 'Folha' }),
      miolo: T('lista', { valores: ['texto', 'vazio', 'pontos'], rotulo: 'Miolo' }),
      preenche: T('lista', { valores: ['estudio', 'cliente', 'ambos'], rotulo: 'Quem preenche' }),
      prova: T('sn', { rotulo: 'Vira prova do cartão' }),
      campos: T('json', { max: 60000, rotulo: 'Campos' }),
      ordem: T('inteiro', { min: 0, max: 9999, rotulo: 'Ordem' }),
    },
    padroes: { tipo: 'formulario', folha: 'ficha', miolo: 'texto', preenche: 'estudio', prova: 1, ordem: 0 },
    permissoes: PGT,
    filtros: ['tipo'],
    ordem: 'ordem, nome',
  },

  // ---------------------------------------------------------------- cláusulas do vendas (0019)
  // Despesas reembolsáveis e, depois, cláusulas gerais do contrato. Casa: vendas › Contratos › Gestor de cláusulas.
  // Entram no retrato dos Honorários (pgt.js); a proposta lê da versão publicada.
  vendas_clausulas: {
    prefixo: 'vcl',
    campos: {
      grupo: T('lista', { obrig: true, valores: ['despesa', 'geral'], rotulo: 'Grupo' }),
      texto: T('textoLongo', { obrig: true, max: 2000, rotulo: 'Texto' }),
      padrao: T('sn', { rotulo: 'Marcada por padrão' }),
      ordem: T('inteiro', { min: 0, max: 9999, rotulo: 'Ordem' }),
      // 0027: cláusulas gerais do contrato (grupo 'geral') — seção 1–15, nome curto, fixa/opcional e condição
      secao: T('inteiro', { min: 1, max: 15, rotulo: 'Seção do contrato' }),
      titulo: T('texto', { max: 80, rotulo: 'Nome curto' }),
      tipo: T('lista', { valores: ['fixa', 'opcional'], rotulo: 'Fixa ou opcional' }),
      condicao: T('lista', { valores: ['projeto_legal', 'legal_executiva', 'despesas', 'co_clientes'], rotulo: 'Só entra quando' }),
    },
    padroes: { padrao: 1, ordem: 0, tipo: 'opcional' },
    permissoes: { hub: 'E', vendas: 'E', projetos: 'L', maquina: 'E' },
    filtros: ['grupo'],
    ordem: 'grupo, ordem',
  },

  // ---------------------------------------------------------------- documentos (0010)
  // Carta (com a opção ofício), declaração, memorando, ata, relatório, termo e livre. O conteúdo fica aqui; o desenho da folha vem da Marca
  // (v1/documentos/). Nasce rascunho; numero, ano, codigo e emitido_em são gravados pela API ao emitir (0041, regras.js).
  documentos: {
    prefixo: 'doc',
    campos: {
      tipo: T('lista', { obrig: true, valores: TIPOS_DOCUMENTO, rotulo: 'Tipo' }),
      modelo: T('lista', { valores: ['coluna', 'ficha'], rotulo: 'Modelo da folha' }),
      oficio: T('sn', { rotulo: 'Ofício' }),
      situacao: T('lista', { valores: ['rascunho', 'emitido'], rotulo: 'Situação' }),
      arquivo_pdf_id: T('ref', { prefixos: ['arq'], rotulo: 'PDF emitido' }),
      data: T('data', { rotulo: 'Data' }),
      local: T('texto', { max: 80, rotulo: 'Local' }),
      destinatario: T('textoLongo', { max: 1000, rotulo: 'Para' }),
      remetente: T('textoLongo', { max: 400, rotulo: 'De' }),
      assunto: T('texto', { max: 300, rotulo: 'Assunto' }),
      referencia: T('texto', { max: 300, rotulo: 'Referência' }),
      titulo: T('texto', { max: 160, rotulo: 'Título' }),
      saudacao: T('texto', { max: 200, rotulo: 'Saudação' }),
      corpo: T('textoLongo', { max: 60000, rotulo: 'Texto' }),
      fecho: T('texto', { max: 200, rotulo: 'Fecho' }),
      assinaturas: T('json', { max: 4000, rotulo: 'Assinaturas' }),
      anexos: T('textoLongo', { max: 2000, rotulo: 'Anexos' }),
      projeto_id: T('ref', { prefixos: ['prj'], rotulo: 'Projeto' }),
      observacoes: T('textoLongo', { max: 4000, rotulo: 'Observações internas' }),
    },
    padroes: { modelo: 'coluna', oficio: 0, situacao: 'rascunho' },
    versoes: true,
    permissoes: { hub: 'E', vendas: 'L', projetos: 'L', maquina: 'E' },
    filtros: ['tipo', 'modelo', 'situacao', 'ano', 'projeto_id', 'codigo'],
    ordem: 'criado_em DESC',
    busca: (r) => ({ titulo: [r.codigo, r.assunto || r.titulo].filter(Boolean).join(' · '),
      partes: [r.codigo, r.assunto, r.titulo, r.destinatario, r.remetente, r.referencia] }),
  },

  // ---------------------------------------------------------------- apresentações (0041)
  // Páginas montadas com os modelos da Marca (v1/documentos/apresentacao.js). Sem número: nome e data.
  apresentacoes: {
    prefixo: 'apr',
    campos: {
      titulo: T('textoLongo', { max: 300, rotulo: 'Título' }), // quebras valem na capa
      para: T('texto', { max: 300, rotulo: 'Para' }),
      tipo: T('texto', { max: 80, rotulo: 'Tipo na capa' }),
      data: T('data', { rotulo: 'Data' }),
      projeto_id: T('ref', { prefixos: ['prj'], rotulo: 'Projeto' }),
      paginas: T('json', { max: 600000, rotulo: 'Páginas' }),
      roteiro: T('texto', { max: 60, rotulo: 'Nome do roteiro' }), // 0043: com nome, é um modelo de partida, não uma apresentação
      situacao: T('lista', { valores: ['rascunho', 'emitido'], rotulo: 'Situação' }),
      arquivo_pdf_id: T('ref', { prefixos: ['arq'], rotulo: 'PDF emitido' }),
    },
    padroes: { situacao: 'rascunho', paginas: '[]' },
    versoes: true,
    leve: { sem: ['paginas'], com: 'json_array_length(t.paginas) AS n_paginas' },
    permissoes: { hub: 'E', vendas: 'L', projetos: 'L', maquina: 'E' },
    filtros: ['situacao', 'projeto_id'],
    ordem: 'atualizado_em DESC',
    busca: (r) => ({ titulo: (r.titulo || 'Apresentação sem título').replace(/\s+/g, ' '), partes: [r.titulo, r.para, r.tipo] }),
  },

  // ---------------------------------------------------------------- cadernos (0044)
  // Folhas A4 na vertical, com os modelos da Marca (v1/documentos/caderno.js). Ligar ao funil: worker/dados/cadernos.js.
  cadernos: {
    prefixo: 'cad',
    campos: {
      titulo: T('textoLongo', { max: 300, rotulo: 'Título' }),
      para: T('textoLongo', { max: 300, rotulo: 'Para' }),
      tipo: T('texto', { max: 80, rotulo: 'Tipo na capa' }),
      data: T('data', { rotulo: 'Data' }),
      projeto_id: T('ref', { prefixos: ['prj'], rotulo: 'Projeto' }),
      pessoa_id: T('ref', { prefixos: ['pes'], rotulo: 'Contato' }),
      oportunidade_id: T('ref', { prefixos: ['opo'], rotulo: 'Oportunidade' }),
      contato: T('json', { max: 4000, rotulo: 'Contato do Radar' }),
      paginas: T('json', { max: 600000, rotulo: 'Páginas' }),
      roteiro: T('texto', { max: 60, rotulo: 'Nome do roteiro' }),
      situacao: T('lista', { valores: ['rascunho', 'emitido'], rotulo: 'Situação' }),
      arquivo_pdf_id: T('ref', { prefixos: ['arq'], rotulo: 'PDF emitido' }),
    },
    padroes: { situacao: 'rascunho', paginas: '[]' },
    versoes: true,
    leve: { sem: ['paginas', 'contato'], com: 'json_array_length(t.paginas) AS n_paginas' },
    permissoes: { hub: 'E', vendas: 'L', projetos: 'L', maquina: 'E' },
    filtros: ['situacao', 'projeto_id', 'pessoa_id', 'oportunidade_id'],
    ordem: 'atualizado_em DESC',
    busca: (r) => ({ titulo: (r.titulo || 'Caderno sem título').replace(/\s+/g, ' '), partes: [r.titulo, r.para, r.tipo] }),
  },

  // ---------------------------------------------------------------- formulários (0033)
  // Casa: hub (/formularios/). A página pública (ferramenta 'formularios') só usa as rotas de formularios.js.
  // `campos` é o rascunho vivo; publicar grava o retrato (formularios_publicacoes) que a página lê.
  formularios: {
    prefixo: 'frm',
    campos: {
      nome: T('texto', { obrig: true, max: 160, rotulo: 'Nome' }),
      slug: T('texto', { obrig: true, max: 60, rotulo: 'Endereço' }),
      acesso: T('lista', { valores: ['publico', 'cliente'], rotulo: 'Acesso' }),
      nucleo: T('lista', { valores: NUCLEOS, rotulo: 'Núcleo' }),
      fundo: T('lista', { valores: ['claro', 'azul'], rotulo: 'Fundo' }), // 0034
      titulo: T('texto', { max: 200, rotulo: 'Título na página' }),
      descricao: T('textoLongo', { max: 6000, rotulo: 'Abertura' }),
      texto_final: T('textoLongo', { max: 3000, rotulo: 'Depois de enviar' }),
      campos: T('json', { max: 60000, rotulo: 'Campos' }),
      aberto: T('sn', { rotulo: 'Recebe respostas' }),
      abre_em: T('instante', { rotulo: 'Abre em' }),
      fecha_em: T('instante', { rotulo: 'Fecha em' }),
      limite_respostas: T('inteiro', { min: 1, max: 100000, rotulo: 'Limite de respostas' }),
      avisar_emails: T('texto', { max: 600, rotulo: 'Avisar (e-mails)' }),
      avisar_quando: T('lista', { valores: ['cada', 'diario', 'nunca'], rotulo: 'Quando avisar' }),
      confirmar_campo: T('texto', { max: 40, rotulo: 'Confirmação para o e-mail do campo' }),
      guardar_meses: T('inteiro', { min: 1, max: 120, rotulo: 'Guardar respostas por (meses)' }),
      registrar_incompletas: T('sn', { rotulo: 'Registrar respostas incompletas' }), // 0036
      interno: T('sn', { rotulo: 'Só do estúdio' }), // 0045
      grupo_id: T('ref', { prefixos: ['fgr'], rotulo: 'Grupo' }), // 0047
      medicao_ga4: T('texto', { max: 20, rotulo: 'Google Analytics (GA4)' }), // 0037
      medicao_ads: T('texto', { max: 80, rotulo: 'Conversão do Google Ads' }), // 0037
      funil_cria: T('lista', { valores: ['nada', 'contato', 'oportunidade'], rotulo: 'O que a resposta cria' }), // 0038
      funil_quando: T('lista', { valores: ['ficha', 'sozinho'], rotulo: 'Quando vai ao funil' }), // 0038
      funil_campos: T('json', { max: 400, rotulo: 'Perguntas do contato' }), // 0038
      funil_servico: T('texto', { max: 80, rotulo: 'Serviço (título da oportunidade)' }), // 0038
    },
    imutaveis: ['acesso', 'interno'],
    padroes: { acesso: 'publico', interno: 0, aberto: 0, avisar_quando: 'cada', fundo: 'claro', registrar_incompletas: 0, funil_cria: 'nada', funil_quando: 'ficha' },
    versoes: true,
    permissoes: { hub: 'E', maquina: 'E' },
    filtros: ['acesso', 'interno', 'slug', 'nucleo'],
    ordem: 'nome',
    busca: (r) => ({ titulo: r.nome, partes: [r.nome, r.titulo, r.slug] }),
  },
  // Links privados (acesso 'cliente'): criados por POST formularios/:id/links (gera o token). Revogar = arquivar.
  formularios_links: {
    prefixo: 'flk',
    campos: {
      formulario_id: T('ref', { obrig: true, prefixos: ['frm'], rotulo: 'Formulário' }),
      alvo_id: T('ref', { prefixos: ['prj', 'esc', 'opo', 'pes', 'org'], rotulo: 'Sobre' }),
      destinatario_nome: T('texto', { max: 160, rotulo: 'Para' }),
      destinatario_email: T('email', { rotulo: 'E-mail' }),
      expira_em: T('instante', { rotulo: 'Vale até' }),
    },
    imutaveis: ['formulario_id', 'alvo_id'],
    so_leitura_na_criacao: true,
    permissoes: { hub: 'E', maquina: 'E' },
    filtros: ['formulario_id', 'alvo_id'],
    ordem: 'criado_em DESC',
  },
  // Os grupos da lista de formulários (0047). Arquivar solta os formulários do grupo (gatilho no banco).
  formularios_grupos: {
    prefixo: 'fgr',
    campos: {
      nome: T('texto', { obrig: true, max: 40, rotulo: 'Nome do grupo' }),
      ordem: T('inteiro', { min: 0, max: 999, rotulo: 'Ordem' }),
    },
    padroes: { ordem: 0 },
    permissoes: { hub: 'E', maquina: 'E' },
    filtros: [],
    ordem: 'ordem, nome',
  },
  // Imagens ou palavras guardadas para começar outra pergunta de percepção (0046). Os itens são conferidos em formularios.js.
  formularios_conjuntos: {
    prefixo: 'fcj',
    campos: {
      nome: T('texto', { obrig: true, max: 80, rotulo: 'Nome' }),
      tipo: T('lista', { obrig: true, valores: ['imagens', 'palavras'], rotulo: 'Tipo' }),
      itens: T('json', { obrig: true, max: 30000, rotulo: 'Itens' }),
    },
    imutaveis: ['tipo'],
    permissoes: { hub: 'E', maquina: 'E' },
    filtros: ['tipo'],
    ordem: 'nome',
  },
  // Respostas: criadas só pela página pública; o estado muda pelas ações (formularios.js). Dados pessoais:
  // fora da busca, histórico sem valores.
  respostas: {
    prefixo: 'rsp',
    campos: {
      titulo: T('texto', { max: 200, rotulo: 'Quem respondeu' }),
    },
    so_leitura_na_criacao: true,
    historico_sem_valores: true,
    permissoes: { hub: 'E', maquina: 'E' },
    filtros: ['formulario_id', 'estado', 'link_id'],
    ordem: 'criado_em DESC',
  },
};

// Rotas da API → tabela. Pessoas sensíveis têm rota própria, pendurada na pessoa.
export const ROTAS = {
  organizacoes: 'organizacoes',
  pessoas: 'pessoas',
  'pessoas-sensiveis': 'pessoas_sensiveis',
  atuacoes: 'atuacoes',
  interacoes: 'interacoes',
  equipe: 'equipe',
  cargos: 'cargos',
  titulos: 'titulos',
  'ferramentas-textos': 'ferramentas_textos',
  empresa: 'empresa',
  sinteses: 'sinteses',
  arquivos: 'arquivos',
  vinculos: 'vinculos',
  revisoes: 'revisoes',
  oportunidades: 'oportunidades',
  propostas: 'propostas',
  contratos: 'contratos',
  projetos: 'projetos',
  'projetos-local': 'projetos_local',
  etapas: 'etapas',
  horas: 'horas',
  'bases-servicos': 'bases_servicos',
  'bases-categorias': 'bases_categorias',
  'bases-usos': 'bases_usos',
  'pgt-fases': 'pgt_fases',
  'pgt-etapas': 'pgt_etapas',
  'pgt-entregaveis': 'pgt_entregaveis',
  'pgt-eventos': 'pgt_eventos',
  'pgt-materiais': 'pgt_materiais',
  'pgt-modelos': 'pgt_modelos',
  documentos: 'documentos',
  apresentacoes: 'apresentacoes',
  cadernos: 'cadernos',
  'vendas-clausulas': 'vendas_clausulas',
  colecoes: 'colecoes',
  objetos: 'objetos',
  galeria: 'galeria',
  credenciais: 'credenciais',
  'despesas-fixas': 'despesas_fixas',
  'propostas-rascunhos': 'propostas_rascunhos',
  formularios: 'formularios',
  'formularios-links': 'formularios_links',
  respostas: 'respostas',
  'formularios-conjuntos': 'formularios_conjuntos',
  'formularios-grupos': 'formularios_grupos',
};

export const COMUNS = ['id', 'criado_em', 'atualizado_em', 'criado_por', 'atualizado_por', 'versao', 'arquivado_em'];
