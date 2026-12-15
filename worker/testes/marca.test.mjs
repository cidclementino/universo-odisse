// Teste das regras da Marca (worker/marca.js) sobre o odisse.json e o marca.css de verdade.
// Rodar: node --no-warnings worker/testes/marca.test.mjs [caminho do marca-odisse]
// Sem caminho, procura ../marca-odisse ao lado deste repositório; se não houver (GitHub Actions),
// lê os arquivos do repositório marca-odisse no GitHub.
import fs from 'node:fs';
import path from 'node:path';
import { aplicar, mudancas, gerarCss, validarSvg, incluirLogo, ehMono, coresDoSvg, gerarFavicon, seloMae } from '../marca.js';

const RAIZ = process.argv[2] || path.resolve(decodeURIComponent(new URL('../../../marca-odisse', import.meta.url).pathname));
const LOCAL = fs.existsSync(path.join(RAIZ, 'odisse.json'));
const ler = async (rel) => {
  if (LOCAL) return fs.readFileSync(path.join(RAIZ, rel), 'utf8');
  const r = await fetch('https://raw.githubusercontent.com/cidclementino/marca-odisse/main/' + rel);
  if (!r.ok) throw new Error(`não achei ${rel} (${r.status})`);
  return r.text();
};
console.log('marca-odisse:', LOCAL ? RAIZ : 'GitHub');
const dados = JSON.parse(await ler('odisse.json'));
const css = await ler('v1/marca.css');
const ok = (c, msg) => { if (!c) throw new Error('FALHOU: ' + msg); console.log('ok -', msg); };
const falha = (fn, trecho, msg) => {
  try { fn(); } catch (e) { ok(!trecho || e.message.includes(trecho), `${msg} (${e.message})`); return; }
  throw new Error('FALHOU (não deu erro): ' + msg);
};

// ---- o arquivo como está
ok(dados.nucleos.filter((n) => n.marca_mae).map((n) => n.id).join() === 'estudio', 'Estúdio é a marca-mãe');
ok(dados.nucleos.map((n) => n.sigla).join() === 'OE,OA,OO,EL', 'siglas OE, OA, OO, EL');
ok(dados.nucleos.map((n) => n.selo.nome).join() === 'Mão,Roda,Flor,Sol', 'selos com os nomes do manual');
const svgs = {};
// slots: o arquivo segue o id (logos) ou o núcleo (selo); é o que os sites usam e nunca muda
for (const n of dados.nucleos) {
  for (const l of n.logos) ok(l.id && l.id.startsWith(n.id + '-') && l.arquivo === `logos/odisse-${l.id}.svg`, `slot ${l.id} → ${l.arquivo}`);
  ok(n.selo.arquivo === `selos/odisse-${n.id}.svg`, `selo de ${n.id} no slot`);
}
for (const n of dados.nucleos) for (const l of [...n.logos, n.selo]) { svgs[l.arquivo] = await ler(l.arquivo); ok(svgs[l.arquivo].includes('<svg'), `existe ${l.arquivo}`); }
ok(dados.paleta.length === 10 && dados.paleta.find((p) => p.principal).id === 'azul', 'dez cores, com o Azul como principal');
// os esquemas e o CSS falam das mesmas cores
const idsCor = new Set(dados.paleta.map((p) => p.id));
for (const e of dados.esquemas) {
  const usadas = [e.fundo, e.texto, e.superficie, e.acento, e.sobre_acento, e.texto_secundario.cor, e.contorno.cor, e.sobreposicao.cor];
  ok(usadas.every((c) => idsCor.has(c)) && css.includes(`[data-esquema="${e.id}"] {\n  --fundo: var(--odisse-${e.fundo}); --texto: var(--odisse-${e.texto});`), `esquema ${e.id}`);
}
for (const st of dados.tipografia[0].estilos) ok(css.includes(`[data-estilo="${st.id}"]`), `estilo ${st.id}`);
ok(gerarCss(css, dados) === css, 'CSS já bate com o odisse.json (nada a reescrever)');
ok(ehMono(svgs['logos/odisse-estudio-01.svg']), 'logotipo (Estúdio 01) é de uma cor');
ok(!ehMono(svgs['logos/odisse-elaia-01.svg']), 'Elaia 01 tem cores próprias');
for (const t of Object.values(svgs)) validarSvg(t);
ok(true, 'todos os SVGs da marca passam na conferência');

// ---- favicon: o selo do Estúdio em Branco sobre a cor principal
ok(seloMae(dados) === 'selos/odisse-estudio.svg', 'selo da marca-mãe');
{
  const fav = gerarFavicon(svgs[seloMae(dados)], dados);
  ok(fav.includes('fill="#204263"') && fav.includes('fill="#FBF8F1"') && fav.includes('scale(0.07639) translate(-540 -540)'), 'favicon com as cores da paleta e o selo centrado');
  validarSvg(fav);
  const outro = gerarFavicon('<svg viewBox="0 0 100 50"><path fill="currentColor" d="M0 0h100v50H0z"/></svg>', dados);
  ok(outro.includes('scale(0.55) translate(-50 -25)'), 'favicon acompanha um selo de outra proporção');
}

// ---- aplicar: o arquivo inteiro de volta não muda nada
const igual = aplicar(dados, structuredClone(dados), dados.atualizado);
ok(mudancas(dados, igual).length === 0, 'reenviar igual não muda nada');
ok(JSON.stringify(igual) === JSON.stringify(dados), 'reenviar igual preserva o arquivo byte a byte');

// formulário antigo (sem paleta nem campos novos) não apaga nada
const antigo = structuredClone(dados);
delete antigo.paleta; delete antigo.esquemas; delete antigo.tipografia;
antigo.nucleos = antigo.nucleos.map(({ id, nome, conteudo }) => ({ id, nome, conteudo }));
const r0 = aplicar(dados, antigo, dados.atualizado);
ok(JSON.stringify(r0) === JSON.stringify(dados), 'formulário antigo preserva paleta, cores, selos e logos');

// paleta e cores
const m = structuredClone(dados);
m.paleta.find((p) => p.id === 'azul-claro').valor = '#c2cdd8';
m.paleta.find((p) => p.id === 'azul').nome = 'Outro nome';
m.nucleos.find((n) => n.id === 'elaia').conteudo_en = 'Essays and podcast';
m.nucleos[0].sigla = 'XX';
m.esquemas[0].fundo = 'roxo';
m.esquemas[1].acento = 'laranja';
m.esquemas[1].texto_secundario = { cor: 'branco', opacidade: '75' };
m.esquemas[1].contorno.opacidade = 100;
const r1 = aplicar(dados, m, '2026-11-14');
ok(r1.paleta.find((p) => p.id === 'azul-claro').valor === '#C2CDD8', 'valor da cor em maiúsculas');
ok(r1.paleta.find((p) => p.id === 'azul').nome === 'Azul', 'nome da cor não muda');
ok(r1.nucleos[0].sigla === 'OE', 'sigla não muda');
ok(r1.esquemas[0].fundo === 'branco', 'o fundo do esquema não muda');
ok(r1.esquemas[1].acento === 'laranja' && r1.esquemas[1].texto_secundario.opacidade === 75, 'papel e opacidade do esquema mudam');
ok(JSON.stringify(r1.esquemas.slice(2)) === JSON.stringify(dados.esquemas.slice(2)), 'os outros esquemas ficam');
ok(mudancas(dados, r1).join() === 'núcleos,paleta,esquemas', 'mudanças: ' + mudancas(dados, r1).join());
const css1 = gerarCss(css, r1);
ok(/--odisse-azul-claro:\s+#C2CDD8;/.test(css1) && /--odisse-azul:\s+#204263;/.test(css1), 'CSS: muda o azul-claro e não mexe no azul');
const azul = css1.match(/\[data-esquema="azul"\] \{[^}]*\}/)[0];
ok(azul.includes('--acento: var(--odisse-laranja);') && azul.includes('--texto-secundario: color-mix(in srgb, var(--odisse-branco) 75%, transparent);') && azul.includes('--contorno: var(--odisse-branco);'), 'CSS: papéis novos do Azul');
ok(css1.match(/\[data-esquema="bege"\] \{[^}]*\}/)[0] === css.match(/\[data-esquema="bege"\] \{[^}]*\}/)[0], 'CSS: o Bege fica igual');
ok(css1.split('\n').length === css.split('\n').length, 'CSS: mesma estrutura');

const ruim = structuredClone(dados);
ruim.paleta[0].valor = 'azul';
falha(() => aplicar(dados, ruim), 'código da cor', 'cor inválida recusada');
const ruim2 = structuredClone(dados); ruim2.esquemas[0].acento = 'roxo';
falha(() => aplicar(dados, ruim2), 'paleta', 'esquema com cor fora da paleta recusado');
const ruim3 = structuredClone(dados); ruim3.esquemas[0].contorno.opacidade = 30;
falha(() => aplicar(dados, ruim3), 'opacidade', 'opacidade fora das quatro recusada');

// ---- SVG
falha(() => validarSvg('<svg viewBox="0 0 1 1"><script>alert(1)</script></svg>'), 'scripts', 'script recusado');
falha(() => validarSvg('<svg viewBox="0 0 1 1" onload="x()"></svg>'), 'eventos', 'evento recusado');
falha(() => validarSvg('<svg viewBox="0 0 1 1"><image href="https://x/y.png"/></svg>'), 'imagens', 'imagem embutida recusada');
falha(() => validarSvg('<svg viewBox="0 0 1 1"><use href="https://x/y.svg#a"/></svg>'), 'links', 'link externo recusado');
falha(() => validarSvg('<html></html>'), 'SVG', 'não-SVG recusado');
ok(validarSvg('<?xml version="1.0"?><!-- ai --><svg viewBox="0 0 1 1"><use href="#a"/><path fill="url(#g)"/></svg>').startsWith('<svg'), 'referências internas aceitas, cabeçalho limpo');
ok(coresDoSvg('<svg fill="#4a5864"><path fill="#FFF"/></svg>').join() === '#4A5864,#FFFFFF', 'cores do SVG lidas');

// ---- logos
const mono = '<svg viewBox="0 0 10 10" fill="currentColor"><path d="M0 0h10v10z"/></svg>\n';
const cor = '<svg viewBox="0 0 10 10"><path fill="#3F4B57" d="M0 0h10v10z"/></svg>\n';
const n1 = incluirLogo(dados, { nucleo: 'elaia', modo: 'novo' }, cor, '2026-11-14');
ok(n1.caminho === 'logos/odisse-elaia-03.svg' && n1.nome === 'Elaia 03', `novo na Elaia: ${n1.caminho} · ${n1.nome}`);
const n2 = incluirLogo(dados, { nucleo: 'estudio', modo: 'novo' }, mono, '2026-11-14');
ok(n2.caminho === 'logos/odisse-estudio-06.svg' && n2.nome === 'Estúdio 06' && n2.dados.nucleos[0].logos.at(-1).id === 'estudio-06', `novo no Estúdio: ${n2.caminho} · ${n2.nome}`);
const n3 = incluirLogo(n2.dados, { nucleo: 'estudio', modo: 'novo', nome: 'Monograma' }, mono, '2026-11-14');
ok(n3.caminho === 'logos/odisse-estudio-07.svg' && n3.nome === 'Monograma', 'nome escolhido não muda o slot');
ok(n2.dados.nucleos[0].logos.at(-1).mono === true, 'peça de uma cor marcada como mono');
const s1 = incluirLogo(dados, { nucleo: 'arquitetos', modo: 'substituir', alvo: 'logos/odisse-arquitetos-01.svg' }, cor);
ok(s1.caminho === 'logos/odisse-arquitetos-01.svg' && s1.dados.nucleos[1].logos.length === 1, 'substituir mantém o caminho');
const s2 = incluirLogo(dados, { nucleo: 'estudio', modo: 'substituir', alvo: 'selos/odisse-estudio.svg' }, mono);
ok(s2.caminho === 'selos/odisse-estudio.svg', 'substituir o selo');
falha(() => incluirLogo(dados, { nucleo: 'estudio', modo: 'substituir', alvo: 'selos/odisse-estudio.svg' }, cor), 'uma cor', 'selo colorido recusado');

// renomear: só o nome muda; slot, arquivo e a ordem ficam
const rn = structuredClone(dados);
rn.nucleos[0].logos.find((l) => l.id === 'estudio-01').nome = 'Logotipo';
rn.nucleos[0].logos.find((l) => l.id === 'estudio-01').arquivo = 'logos/outro.svg';
rn.nucleos[3].selo.nome = 'Sol nascente';
const r9 = aplicar(dados, rn, dados.atualizado);
const l9 = r9.nucleos[0].logos.find((l) => l.id === 'estudio-01');
ok(l9.nome === 'Logotipo' && l9.arquivo === 'logos/odisse-estudio-01.svg', 'renomear a peça não mexe no arquivo');
ok(r9.nucleos[3].selo.nome === 'Sol nascente' && r9.nucleos[3].selo.arquivo === 'selos/odisse-elaia.svg', 'renomear o selo não mexe no arquivo');
ok(r9.nucleos[0].logos.map((l) => l.id).join() === dados.nucleos[0].logos.map((l) => l.id).join(), 'a ordem das peças fica');
falha(() => { const x = structuredClone(dados); x.nucleos[0].logos[0].nome = ' '; aplicar(dados, x); }, 'obrigatório', 'nome em branco recusado');
falha(() => incluirLogo(dados, { nucleo: 'estudio', modo: 'substituir', alvo: 'logos/odisse-elaia-01.svg' }, cor), 'peça deste núcleo', 'substituir peça de outro núcleo recusado');

console.log('\ntudo certo');
