// Teste do conversor de texto em blocos (assets/texto-blocos.js), usado pelos Documentos do Universo.
// Rodar: node --no-warnings worker/testes/texto-blocos.test.mjs
import { textoEmBlocos, blocosDoEditor, textoDosBlocos, semVazios } from '../../assets/texto-blocos.js';

const ok = (c, msg) => { if (!c) throw new Error('FALHOU: ' + msg); console.log('ok -', msg); };
const json = (x) => JSON.stringify(x);

// texto simples continua igual ao de antes: parágrafos por linha em branco, linhas seguidas juntas
ok(json(textoEmBlocos('Primeira linha\ncontinua aqui.\n\nSegundo parágrafo.')) === json(['Primeira linha continua aqui.', 'Segundo parágrafo.']),
  'texto simples vira parágrafos (como antes)');
ok(textoEmBlocos('').length === 0 && textoEmBlocos(null).length === 0, 'vazio não gera bloco');

const b = textoEmBlocos(`# Escopo
Texto da seção
logo abaixo.
- Levantamento
- Análise do entorno
  com continuação recuada
1. Primeira rodada
2) Segunda rodada

> Nota pequena
> em duas linhas.

**Esta proposta tem validade de 30 dias.**`);
ok(b[0].tipo === 'secao' && b[0].texto === 'Escopo', 'seção com #');
ok(b[1] === 'Texto da seção logo abaixo.', 'parágrafo colado à seção');
ok(b[2].tipo === 'lista' && !b[2].numerada && b[2].itens.length === 2, 'lista com travessão');
ok(b[2].itens[1] === 'Análise do entorno com continuação recuada', 'continuação recuada junta ao item');
ok(b[3].tipo === 'lista' && b[3].numerada && b[3].itens[1] === 'Segunda rodada', 'lista numerada (1. e 2))');
ok(b[4].tipo === 'nota' && b[4].texto === 'Nota pequena em duas linhas.', 'nota com >');
ok(b[5].tipo === 'paragrafo' && b[5].negrito && b[5].texto.startsWith('Esta proposta'), 'parágrafo em negrito com **');

const t = textoEmBlocos(`| Etapa | Prazo | Parcela |
|---|---:|:---:|
| Concepção | 3 semanas | 20% |
| Executivo | 6 semanas | 40% |
|---|---|---|
| Total | 9 semanas | 60% |`)[0];
ok(t.tipo === 'tabela' && t.colunas.map((c) => c.titulo).join() === 'Etapa,Prazo,Parcela', 'tabela com cabeçalho');
ok(t.colunas[1].alinhar === 'direita' && t.colunas[2].alinhar === 'centro' && t.colunas[0].alinhar === 'esquerda', 'alinhamento pelos dois-pontos');
ok(t.linhas.length === 2 && t.linhas[1][0] === 'Executivo', 'linhas do corpo');
ok(json(t.total) === json(['Total', '9 semanas', '60%']), 'linha de total depois do segundo |---|');

const s = textoEmBlocos('| a | b |\n| c | d |')[0];
ok(s.colunas.every((c) => !c.titulo) && s.linhas.length === 2 && !s.total, 'tabela sem cabeçalho');

// editor na folha: o texto guardado volta igual
const sem = (bs) => bs.map(({ id, ...x }) => x);
const ida = [
  { tipo: 'texto', texto: 'Um trecho em **negrito** e outro **também**, com\nquebra de linha.' }, { tipo: 'texto', texto: '**Tudo em negrito**' },
  { tipo: 'texto', texto: '- isto não é lista\n1. nem isto' }, { tipo: 'secao', texto: 'Seção' },
  { tipo: 'item', texto: 'um' }, { tipo: 'item', texto: 'dois\nem duas linhas' }, { tipo: 'numero', texto: 'primeiro' }, { tipo: 'numero', texto: 'segundo' },
  { tipo: 'nota', texto: 'Nota\nem duas linhas' },
  { tipo: 'tabela', colunas: [{ titulo: 'A|B', alinhar: 'esquerda' }, { titulo: 'C', alinhar: 'direita' }], linhas: [['x', ''], ['', '']], total: ['Total', '2'] },
  { tipo: 'tabela', colunas: [{ titulo: '', alinhar: 'esquerda' }, { titulo: '', alinhar: 'centro' }], linhas: [['a', 'b']], total: null },
];
const volta = sem(blocosDoEditor(textoDosBlocos(ida)));
ida.forEach((x, i) => ok(json(volta[i]) === json(x), `ida e volta: ${x.tipo} ${i}` + (json(volta[i]) === json(x) ? '' : `\n  ${json(x)}\n  ${json(volta[i])}`)));
ok(textoDosBlocos(blocosDoEditor(textoDosBlocos(ida))) === textoDosBlocos(ida), 'o texto guardado é estável');
ok(textoEmBlocos('**a** b **c**')[0] === '**a** b **c**', 'dois trechos em negrito não viram um parágrafo só');
ok(textoDosBlocos([{ tipo: 'texto', texto: '  ' }, { tipo: 'texto', texto: 'x' }]) === 'x', 'bloco vazio não é guardado');

// estruturas (ata, relatório): o vazio volta igual ao reabrir e não sai na folha
const { ESTRUTURAS, TERMOS } = await import('../../assets/emissor-tipos.js');
for (const [k, e] of [...Object.entries(ESTRUTURAS), ...Object.entries(TERMOS).map(([a, b]) => [a, b.corpo])]) {
  const t = textoDosBlocos(blocosDoEditor(e));
  ok(json(sem(blocosDoEditor(t.trim()))) === json(sem(blocosDoEditor(e))), `estrutura ${k}: ida e volta`);
}
ok(semVazios(textoEmBlocos(ESTRUTURAS.ata)).length === 0 && semVazios(textoEmBlocos(ESTRUTURAS.relatorio)).length === 0, 'estrutura sem preencher não sai na folha');
ok(semVazios(textoEmBlocos('# Só título\n\n# Outra\n\ntexto')).length === 3, 'título sozinho, escrito por alguém, fica');
console.log('texto-blocos: tudo certo');
