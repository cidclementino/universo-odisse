// ==========================================================================
// Contrato na folha da Marca (emissor de contratos, etapa 2). Monta o conteúdo do contrato no formato do montador
// de documentos da Marca, seção a seção, como diz a minuta (contrato-minuta.js):
//   dados com apos: 0 → cláusulas gerais na ordem (as N primeiras antes dos dados com apos: N) → dados com apos: 'fim'.
// O desenho (Coluna, Ficha…), a prévia e o PDF são os mesmos da proposta (PropostaDoc.montar / .pdf / .modelos).
//
//   ContratoDoc.doc(ctx)          → doc do montador
//   ContratoDoc.clausulasAtivas(ctx) → cláusulas gerais que entram, já com as marcas trocadas
//   ContratoDoc.condicoes(ctx)    → { projeto_legal, legal_executiva, despesas, co_clientes }
//   ContratoDoc.extenso(reais)    → "trinta mil reais"
//   ContratoDoc.faltasParte(p)    → o que falta na qualificação de uma parte
//
// ctx = { numero, data, modelo, previa, rubricas, empresa, socio, contratantes, proposta: { codigo, resumo },
//         gerais, opcionais, etapaAprovada, inicio, plano, despesas, especificas }
//   contratante: { tipo: 'pes', nome, sens } | { tipo: 'org', reg, rep: { nome, sens } }
// Tratamento sempre no masculino ("o CONTRATANTE"); qualificação das pessoas em forma neutra; sem testemunhas.
// ==========================================================================
const ContratoDoc = (() => {
  const d = (s) => String(s || '').replace(/\D/g, '');
  const fmtCpf = (s) => { const x = d(s); return x.length === 11 ? `${x.slice(0, 3)}.${x.slice(3, 6)}.${x.slice(6, 9)}-${x.slice(9)}` : String(s || ''); };
  const fmtCnpj = (s) => { const x = d(s); return x.length === 14 ? `${x.slice(0, 2)}.${x.slice(2, 5)}.${x.slice(5, 8)}/${x.slice(8, 12)}-${x.slice(12)}` : String(s || ''); };
  const fmtCep = (s) => { const x = d(s); return x.length === 8 ? `${x.slice(0, 2)}.${x.slice(2, 5)}-${x.slice(5)}` : String(s || ''); };
  const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dataBr = (iso) => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('pt-BR') : '';
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const dataExtenso = (iso) => { const [a, m, dia] = String(iso).split('-').map(Number); return `${dia} de ${MESES[m - 1]} de ${a}`; };
  const lista = (l) => l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}` : (l[0] || '');
  const semanas = (n) => `${String(n).replace('.', ',')} ${n === 1 ? 'semana' : 'semanas'}`;

  // ---------------------------------------------------------------- valor por extenso
  const UN = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze',
    'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
  const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
  const CEM = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
  function ate999(n) {
    if (n === 100) return 'cem';
    const c = Math.floor(n / 100), r = n % 100, p = [];
    if (c) p.push(CEM[c]);
    if (r < 20) { if (r) p.push(UN[r]); } else { p.push(DEZ[Math.floor(r / 10)] + (r % 10 ? ' e ' + UN[r % 10] : '')); }
    return p.join(' e ');
  }
  function inteiroExtenso(n) {
    if (n === 0) return 'zero';
    const grupos = [];
    for (let x = n; x > 0; x = Math.floor(x / 1000)) grupos.push(x % 1000);
    const nomes = [['', ''], ['mil', 'mil'], ['milhão', 'milhões'], ['bilhão', 'bilhões']];
    const partes = [];
    for (let i = grupos.length - 1; i >= 0; i--) {
      const g = grupos[i];
      if (!g) continue;
      const txt = i === 1 && g === 1 ? 'mil' : `${ate999(g)}${i ? ' ' + nomes[i][g === 1 ? 0 : 1] : ''}`;
      partes.push({ txt, g, i });
    }
    // "e" antes do último grupo quando ele é menor que cem ou centena redonda (mil e quinhentos; dois mil e dez)
    return partes.map((p, k) => (k && k === partes.length - 1 && p.i === 0 && (p.g < 100 || p.g % 100 === 0) ? 'e ' : '') + p.txt).join(' ')
      .replace(/ (?=e )/g, ' ');
  }
  function extenso(valor) {
    const c = Math.round(Number(valor || 0) * 100);
    const r = Math.floor(c / 100), cs = c % 100;
    const parteR = r ? `${inteiroExtenso(r)}${/(lhão|lhões)$/.test(inteiroExtenso(r)) ? ' de' : ''} ${r === 1 ? 'real' : 'reais'}` : '';
    const parteC = cs ? `${inteiroExtenso(cs)} ${cs === 1 ? 'centavo' : 'centavos'}` : '';
    return [parteR, parteC].filter(Boolean).join(' e ') || 'zero real';
  }

  // ---------------------------------------------------------------- qualificação
  const CIVIL = { solteiro: 'solteiro(a)', casado: 'casado(a)', uniao_estavel: 'em união estável', separado: 'separado(a)', divorciado: 'divorciado(a)', viuvo: 'viúvo(a)' };
  function endereco(o) {
    if (!o) return '';
    const l1 = [o.logradouro, o.numero].filter(Boolean).join(', ') + (o.complemento ? ` (${o.complemento})` : '');
    const cid = [o.cidade, o.uf].filter(Boolean).join('/');
    return [l1, o.bairro, cid, o.cep ? 'CEP ' + fmtCep(o.cep) : ''].filter(Boolean).join(', ');
  }
  function qualifPessoa(nome, s = {}) {
    const p = [String(s.nome_completo || nome || '').toUpperCase()];
    if (s.nacionalidade) p.push(`nacionalidade ${s.nacionalidade.toLowerCase()}`);
    if (s.estado_civil) p.push(CIVIL[s.estado_civil] || s.estado_civil);
    if (s.profissao) p.push(s.profissao.toLowerCase());
    if (s.cpf) p.push(`CPF nº ${fmtCpf(s.cpf)}`);
    if (s.rg) p.push(`RG nº ${s.rg}${s.rg_orgao ? ' ' + s.rg_orgao : ''}`);
    const end = endereco(s);
    if (end) p.push(`com endereço em ${end}`);
    return p.join(', ');
  }
  // campos que a qualificação completa pede (decisão do Cid, 07/12)
  const PEDE_PES = { nome_completo: 'nome completo', nacionalidade: 'nacionalidade', estado_civil: 'estado civil', profissao: 'profissão',
    cpf: 'CPF', rg: 'RG', rg_orgao: 'órgão emissor do RG', logradouro: 'logradouro', numero: 'número', bairro: 'bairro', cidade: 'cidade', uf: 'UF', cep: 'CEP' };
  const PEDE_ORG = { razao_social: 'razão social', cnpj: 'CNPJ', logradouro: 'logradouro', numero: 'número', bairro: 'bairro', cidade: 'cidade', uf: 'UF', cep: 'CEP' };
  const vazios = (o, pede) => Object.entries(pede).filter(([k]) => !String((o || {})[k] ?? '').trim()).map(([, r]) => r);
  function faltasParte(p) {
    if (!p) return ['contratante'];
    if (p.tipo === 'org') {
      const f = vazios(p.reg, PEDE_ORG);
      if (!p.rep) f.push('representante');
      else f.push(...vazios(p.rep.sens, PEDE_PES).map((x) => `${x} do representante`));
      return f;
    }
    return vazios(p.sens, PEDE_PES);
  }
  function qualifContratante(p) {
    if (p.tipo === 'org') {
      const r = p.reg || {};
      return `CONTRATANTE: ${String(r.razao_social || r.nome || '').toUpperCase()}, pessoa jurídica de direito privado, inscrita no CNPJ sob o nº ${fmtCnpj(r.cnpj)}, com sede em ${endereco(r)}, neste ato representada por ${qualifPessoa(p.rep?.nome, p.rep?.sens)}.`;
    }
    return `CONTRATANTE: ${qualifPessoa(p.nome, p.sens)}.`;
  }
  function qualifContratada(e = {}, socio = {}) {
    const cau = e.registro_cau ? `, registrada no Conselho de Arquitetura e Urbanismo sob o nº ${e.registro_cau}` : '';
    const papel = socio.tratamento === 'f' ? 'sua sócia' : 'seu sócio';
    const reg = socio.registro ? `, registro profissional ${socio.registro}` : '';
    return `CONTRATADA: ${String(e.razao_social || e.nome || '').toUpperCase()}, pessoa jurídica de direito privado, inscrita no CNPJ sob o nº ${fmtCnpj(e.cnpj)}${cau}, com sede em ${endereco(e)}, neste ato representada por ${papel} ${qualifPessoa(socio.nome, socio.sens)}${reg}.`;
  }

  // ---------------------------------------------------------------- cláusulas
  function condicoes(ctx) {
    const siglas = (ctx.proposta?.resumo?.etapas || []).map((e) => e.sigla);
    const pl = siglas.includes('PL');
    return {
      projeto_legal: pl,
      legal_executiva: pl && siglas.some((x) => ['PX', 'PE', 'DE'].includes(x)),
      despesas: (ctx.despesas || []).length > 0,
      co_clientes: (ctx.contratantes || []).length > 1,
    };
  }
  const marcas = (t, ctx) => String(t || '').replace(/\{proposta\}/g, ctx.proposta?.codigo || '—').replace(/\{etapa_aprovada\}/g, ctx.etapaAprovada || '—');
  // fixa entra sempre; opcional, se assentida (padrão = vem marcada); condição não atendida tira as duas
  function entra(c, ctx, cond = condicoes(ctx)) {
    if (c.condicao && !cond[c.condicao]) return false;
    if (c.tipo === 'fixa') return true;
    const o = ctx.opcionais || {};
    return c.id in o ? !!o[c.id] : !!c.padrao;
  }
  function clausulasAtivas(ctx) {
    const cond = condicoes(ctx);
    return (ctx.gerais || []).filter((c) => entra(c, ctx, cond)).sort((a, b) => a.secao - b.secao || a.ordem - b.ordem)
      .map((c) => ({ ...c, texto: marcas(c.texto, ctx) }));
  }

  // ---------------------------------------------------------------- dados de cada seção (ids da minuta)
  // Cada gerador devolve itens { texto, depois: [blocos] }; vazio = o dado não entra.
  const DADOS = {
    contratada: (ctx) => [{ texto: qualifContratada(ctx.empresa, ctx.socio) }],
    contratante: (ctx) => (ctx.contratantes || []).map((p) => ({ texto: qualifContratante(p) })),
    co_clientes: () => [],
    objeto: (ctx) => {
      const R = ctx.proposta?.resumo || {}, c = ctx.proposta?.calc || {};
      const im = c.imovel || {};
      const end = [[im.logradouro, im.numero].filter(Boolean).join(', ') + (im.complemento ? ` (${im.complemento})` : ''), im.bairro, im.cidadeUf].filter(Boolean).join(', ');
      const area = c.areaConstruida > 0 ? `, com área edificada prevista de ${String(c.areaConstruida).replace('.', ',')} m²` : '';
      return [{ texto: `O serviço contratado é ${[R.servico, R.tipologia].filter(Boolean).join(', ').toLowerCase() || 'de arquitetura'}${c.nomeProjeto ? `, do projeto ${c.nomeProjeto}` : ''}${area}${end ? `, no imóvel situado em ${end}` : ''}.` }];
    },
    etapas: (ctx) => {
      const R = ctx.proposta?.resumo || {};
      if (!(R.fases || []).length) return [];
      const depois = [];
      for (const f of R.fases) {
        depois.push({ tipo: 'paragrafo', texto: f.nome, negrito: true });
        depois.push({ tipo: 'lista', itens: f.etapas.map((e) => `${e.nome}${(e.entregas || []).length ? `: ${e.entregas.join('; ')}` : ''}.`) });
      }
      return [{ texto: 'O serviço compreende as etapas abaixo, com as entregas de cada uma:', depois }];
    },
    entregas: () => [],
    nao_inclui: (ctx) => {
      const l = ctx.proposta?.resumo?.naoInclui || [];
      return l.length ? [{ texto: 'Não estão incluídos no serviço:', depois: [{ tipo: 'lista', itens: l }] }] : [];
    },
    eventos: (ctx) => {
      const l = ctx.proposta?.resumo?.clausulas || [];
      return l.length ? [{ texto: 'Estão incluídas no serviço as condições abaixo:', depois: [{ tipo: 'lista', itens: l }] }] : [];
    },
    cronograma: (ctx) => {
      const etapas = (ctx.proposta?.resumo?.etapas || []).filter((e) => e.semanas > 0);
      if (!ctx.inicio || !etapas.length || typeof OdisseCalc === 'undefined') return [];
      const linhas = OdisseCalc.montarCronograma(ctx.inicio, etapas.map((e) => ({ nome: e.nome, semanas: e.semanas })));
      return [{ texto: `Os serviços seguem o cronograma abaixo, a partir de ${dataBr(ctx.inicio)}:`, depois: [{ tipo: 'tabela',
        colunas: [{ titulo: 'Etapa' }, { titulo: 'Início', largura: 96 }, { titulo: 'Fim', largura: 96 }, { titulo: 'Duração', alinhar: 'direita', largura: 96 }],
        linhas: linhas.map((l) => [l.nome, l.inicio.toLocaleDateString('pt-BR'), l.fim.toLocaleDateString('pt-BR'), semanas(l.semanas)]) }] }];
    },
    valor: (ctx) => {
      const v = ctx.plano?.valorTotal;
      return v ? [{ texto: `Pelos serviços deste contrato, o CONTRATANTE paga à CONTRATADA o valor total de ${moeda(v)} (${extenso(v)}).` }] : [];
    },
    plano: (ctx) => {
      const p = ctx.plano;
      if (!p || !p.linhas?.length) return [];
      return [{ texto: `${p.descricao}:`, depois: [{ tipo: 'tabela',
        colunas: [{ titulo: 'Parcela' }, { titulo: 'Vencimento' }, { titulo: 'Valor', alinhar: 'direita', largura: 140 }],
        linhas: p.linhas.map((l) => [l.parcela, l.vencimento, moeda(l.valor)]), total: ['Total', '', moeda(p.valorTotal)] }] }];
    },
    dados_pagamento: (ctx) => {
      const e = ctx.empresa || {};
      const conta = [e.banco, e.agencia && `agência ${e.agencia}`, e.conta && `conta ${e.conta}`].filter(Boolean).join(', ');
      const meios = [conta && `depósito ou transferência para ${conta}`, e.pix && `PIX pela chave ${e.pix}`].filter(Boolean);
      if (!meios.length) return [];
      const cartao = ctx.plano?.tipo === 'cartao' ? 'As parcelas do cartão de crédito são cobradas pelo meio indicado pela CONTRATADA. ' : '';
      return [{ texto: `${cartao}Os demais pagamentos são feitos em favor de ${e.razao_social || e.nome}, CNPJ nº ${fmtCnpj(e.cnpj)}, por ${lista(meios)}, ou por boleto bancário emitido pela CONTRATADA.` }];
    },
    despesas: (ctx) => (ctx.despesas || []).length
      ? [{ texto: 'Ficam por conta do CONTRATANTE as despesas abaixo:', depois: [{ tipo: 'lista', itens: ctx.despesas }] }] : [],
    encerramento: (ctx) => {
      const et = ctx.proposta?.resumo?.etapas || [];
      const ult = et[et.length - 1];
      return ult ? [{ texto: `Este contrato se encerra com a entrega da etapa ${ult.nome} e a quitação dos honorários.` }] : [];
    },
    assinaturas: () => [],
  };

  // ---------------------------------------------------------------- documento
  function doc(ctx) {
    const ativas = clausulasAtivas(ctx);
    const B = [];
    let n = 0;
    for (const sec of ContratoMinuta.SECOES) {
      const cl = ativas.filter((c) => c.secao === sec.n);
      const dados = sec.dados || [];
      const itens = [];
      const dadosApos = (k) => dados.filter((x) => x.apos === k).forEach((x) => itens.push(...(DADOS[x.id] ? DADOS[x.id](ctx) : [])));
      dadosApos(0);
      cl.forEach((c, i) => { itens.push({ texto: c.texto }); dadosApos(i + 1); });
      dados.filter((x) => x.apos !== 'fim' && typeof x.apos === 'number' && x.apos > cl.length).forEach((x) => itens.push(...(DADOS[x.id] ? DADOS[x.id](ctx) : [])));
      dadosApos('fim');
      if (sec.n === 14) for (const t of String(ctx.especificas || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)) itens.push({ texto: t });
      if (!itens.length) continue;
      n++;
      B.push({ tipo: 'secao', texto: `${n}. ${sec.nome}` });
      itens.forEach((it, k) => {
        B.push({ tipo: 'paragrafo', texto: `${n}.${k + 1}. ${it.texto}` });
        if (it.depois) B.push(...it.depois);
      });
    }

    const e = ctx.empresa || {}, s = ctx.socio || {};
    const rubrica = ctx.previa ? (s.tem_assinatura ? 'caixa' : undefined) : (s.equipe_id && ctx.rubricas && ctx.rubricas[s.equipe_id]) || undefined;
    const assinaturas = [{ nome: s.nome || '', cargo: `Pela CONTRATADA, ${e.razao_social || e.nome || ''}`, registro: s.registro || '', rubrica }];
    for (const p of ctx.contratantes || []) {
      if (p.tipo === 'org') assinaturas.push({ nome: p.rep?.sens?.nome_completo || p.rep?.nome || '', cargo: `Pelo CONTRATANTE, ${p.reg?.razao_social || p.reg?.nome || ''}` });
      else assinaturas.push({ nome: p.sens?.nome_completo || p.nome || '', cargo: 'CONTRATANTE', registro: p.sens?.cpf ? `CPF ${fmtCpf(p.sens.cpf)}` : '' });
    }
    const nomes = (ctx.contratantes || []).map((p) => p.tipo === 'org' ? (p.reg?.razao_social || p.reg?.nome) : (p.sens?.nome_completo || p.nome)).filter(Boolean);
    const R = ctx.proposta?.resumo || {};
    const campos = [{ rotulo: 'Contratante', valor: nomes.join('\n') || '—' }];
    if (ctx.numero) campos.push({ rotulo: 'Nº', valor: ctx.numero });
    campos.push({ rotulo: 'Data', valor: dataBr(ctx.data) }, { rotulo: 'Proposta', valor: ctx.proposta?.codigo || '—' },
      { rotulo: 'Assunto', valor: ['Contrato de prestação de serviços', R.servico, ctx.proposta?.calc?.nomeProjeto].filter(Boolean).join(' · '), largo: true });
    return {
      modelo: ctx.modelo || 'coluna', miolo: 'texto', codigo: ctx.numero || '', campos,
      titulo: 'Contrato de prestação de serviços', blocos: B,
      fecho: `${e.cidade || 'João Pessoa'}, ${dataExtenso(ctx.data)}.`, assinaturas,
    };
  }

  const nomeArquivo = (codigo, ctx) => {
    const p = (ctx.contratantes || [])[0];
    const nome = p ? (p.tipo === 'org' ? (p.reg?.nome || '') : (p.nome || '')) : '';
    return `${codigo || 'Contrato'}${nome ? '_' + nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '_') : ''}.pdf`;
  };

  return { doc, clausulasAtivas, condicoes, entra, extenso, faltasParte, qualifPessoa, endereco, nomeArquivo, fmtCpf, fmtCnpj, fmtCep, dataExtenso, PEDE_PES, PEDE_ORG };
})();
