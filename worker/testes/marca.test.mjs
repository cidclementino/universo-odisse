// Teste das regras da Marca (worker/marca.js) sobre o odisse.json e o marca.css de verdade.
// Rodar: node --no-warnings worker/testes/marca.test.mjs [caminho do marca-odisse]
// Sem caminho, procura ../marca-odisse ao lado deste repositório; se não houver (GitHub Actions),
// lê os arquivos do repositório marca-odisse no GitHub.
import fs from 'node:fs';
import path from 'node:path';
import { aplicar, mudancas, gerarCss, validarSvg, incluirLogo, ehMono, coresDoSvg, gerarFavicon, avatarMae } from '../marca.js';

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
ok(dados.nucleos.slice(0, 4).map((n) => n.sigla).join() === 'OE,OA,OO,EL' && new Set(dados.nucleos.map((n) => n.sigla)).size === dados.nucleos.length, 'siglas OE, OA, OO, EL, sem repetição');
ok(dados.nucleos.slice(0, 4).every((n) => n.logos.some((l) => l.atribuicao === 'avatar')), 'avatar dos quatro núcleos');
ok(!dados.atribuicoes.some((a) => a.id === 'selo') && dados.nucleos.every((n) => !n.selo), 'o selo foi fundido ao avatar');
const svgs = {};
// slots: o arquivo segue o id; é o que os sites usam e nunca muda
for (const n of dados.nucleos) {
  for (const l of n.logos) ok(l.id && l.id.startsWith(n.id + '-') && l.arquivo === `logos/odisse-${l.id}.svg`, `slot ${l.id} → ${l.arquivo}`);
}
for (const n of dados.nucleos) for (const l of n.logos) { svgs[l.arquivo] = await ler(l.arquivo); ok(svgs[l.arquivo].includes('<svg'), `existe ${l.arquivo}`); }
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
ok(!ehMono('<svg viewBox="0 0 1 1"><path fill="#204263" d="M0 0"/></svg>'), 'SVG com cor escrita tem cores próprias');
for (const t of Object.values(svgs)) validarSvg(t);
ok(true, 'todos os SVGs da marca passam na conferência');

// ---- favicon: a forma do avatar do Estúdio em Branco sobre a cor principal
ok(avatarMae(dados) === 'logos/odisse-estudio-02.svg', 'avatar da marca-mãe');
{
  const azul = dados.paleta.find((p) => p.principal).valor, branco = dados.paleta.find((p) => p.id === 'branco').valor;
  const fav = gerarFavicon('<svg viewBox="0 0 1080 1080" data-caixa="340 190 400 700" fill="currentColor"><path d="M340 190h400v700H340z"/></svg>', dados);
  ok(fav.includes(`fill="${azul}"`) && fav.includes(`fill="${branco}"`) && fav.includes('scale(0.07857) translate(-540 -540)'), 'favicon com as cores da paleta e o desenho centrado pela caixa');
  validarSvg(fav);
  ok(gerarFavicon('<svg viewBox="0 0 100 50"><path fill="currentColor" d="M0 0h100v50H0z"/></svg>', dados).includes('scale(0.55) translate(-50 -25)'), 'sem a caixa, vale o viewBox');
  ok(gerarFavicon('<svg viewBox="0 0 128 128"><path fill="#204263" d="M0 0h9"/><path fill="#EBCF9E" d="M0 0h9"/></svg>', dados).includes('scale(0.5) translate(-64 -64)'), 'avatar com cores próprias ocupa o favicon inteiro');
  validarSvg(gerarFavicon(svgs[avatarMae(dados)], dados));
}

// ---- aplicar: o arquivo inteiro de volta não muda nada
const igual = aplicar(dados, structuredClone(dados), dados.atualizado);
ok(mudancas(dados, igual).length === 0, 'reenviar igual não muda nada');
ok(JSON.stringify(igual) === JSON.stringify(dados), 'reenviar igual preserva o arquivo byte a byte');

// formulário antigo (sem paleta nem campos novos) não apaga nada
const antigo = structuredClone(dados);
delete antigo.paleta; delete antigo.esquemas; delete antigo.tipografia;
antigo.nucleos = antigo.nucleos.map(({ id, nome }) => ({ id, nome }));
const r0 = aplicar(dados, antigo, dados.atualizado);
ok(JSON.stringify(r0) === JSON.stringify(dados), 'formulário antigo preserva paleta, cores e logos');

// paleta e cores
const m = structuredClone(dados);
m.paleta.find((p) => p.id === 'azul-claro').valor = '#c2cdd8';
m.paleta.find((p) => p.id === 'azul').nome = 'Outro nome';
m.nucleos.find((n) => n.id === 'elaia').descricao_en = 'Essays and podcast';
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

// texto do núcleo na página Sobre do site
const dn = structuredClone(dados);
dn.nucleos[3].descricao = 'Texto do site'; dn.nucleos[3].descricao_en = 'Site text';
const rd = aplicar(dados, dn, dados.atualizado).nucleos[3];
ok(rd.descricao === 'Texto do site' && rd.descricao_en === 'Site text' && rd.id === 'elaia', 'a descrição do núcleo é gravada em PT e EN');
falha(() => { const x = structuredClone(dados); x.nucleos[3].descricao = 'a'.repeat(401); aplicar(dados, x); }, '400', 'descrição longa demais recusada');

// WhatsApp separado do telefone
const zap = (w) => aplicar(dados, { ...structuredClone(dados), contato: { ...dados.contato, whatsapp: w } }, dados.atualizado).contato;
ok(zap('+55 83 98888-7777').whatsapp_link === 'https://wa.me/5583988887777' && zap('+55 83 98888-7777').telefone === dados.contato.telefone, 'o WhatsApp tem número próprio');
ok(zap('').whatsapp === '' && zap('').whatsapp_link === '', 'sem WhatsApp, sem link');
falha(() => zap('123'), 'WhatsApp', 'WhatsApp incompleto recusado');

// ---- logos
const mono = '<svg viewBox="0 0 10 10" fill="currentColor"><path d="M0 0h10v10z"/></svg>\n';
const cor = '<svg viewBox="0 0 10 10"><path fill="#3F4B57" d="M0 0h10v10z"/></svg>\n';
const ids = dados.atribuicoes.map((a) => a.id);
for (const n of dados.nucleos) {
  const u = n.logos.map((l) => l.atribuicao);
  ok(u.every((a) => ids.includes(a)) && new Set(u).size === u.length, `${n.id}: uma peça por atribuição`);
}
// a Elaia sem a assinatura horizontal, para o teste não depender do que já foi enviado
const semFaixa = structuredClone(dados); semFaixa.nucleos[3].logos = semFaixa.nucleos[3].logos.filter((l) => ['principal', 'avatar'].includes(l.atribuicao));
const n1 = incluirLogo(semFaixa, { nucleo: 'elaia', atribuicao: 'assinatura_horizontal', nome: 'Faixa' }, cor, '2026-11-14');
ok(n1.caminho === 'logos/odisse-elaia-assinatura-horizontal.svg', `atribuição que falta ganha o endereço dela: ${n1.caminho}`);
ok(n1.dados.nucleos[3].logos.map((l) => l.atribuicao).join() === 'principal,assinatura_horizontal,avatar' && n1.dados.nucleos[3].logos[1].nome === 'Faixa', 'entra na ordem das atribuições, com nome livre');
const s1 = incluirLogo(dados, { nucleo: 'estudio', atribuicao: 'principal' }, cor);
ok(s1.caminho === 'logos/odisse-estudio-01.svg' && s1.dados.nucleos[0].logos.length === dados.nucleos[0].logos.length && !s1.dados.nucleos[0].logos[0].mono, 'atribuição que já existe troca o arquivo no mesmo endereço');
ok(incluirLogo(dados, { nucleo: 'estudio', atribuicao: 'avatar' }, mono).caminho === 'logos/odisse-estudio-02.svg', 'substituir o avatar');
falha(() => incluirLogo(dados, { nucleo: 'estudio', atribuicao: 'selo' }, mono), 'atribuição desconhecida', 'o selo não é mais uma atribuição');
falha(() => incluirLogo(dados, { nucleo: 'estudio', atribuicao: 'outra' }, cor), 'atribuição desconhecida', 'atribuição fora da lista recusada');

// renomear: só o nome muda; slot, arquivo e a ordem ficam
const rn = structuredClone(dados);
rn.nucleos[0].logos.find((l) => l.id === 'estudio-01').nome = 'Logotipo';
rn.nucleos[0].logos.find((l) => l.id === 'estudio-01').arquivo = 'logos/outro.svg';
rn.nucleos[0].logos.find((l) => l.id === 'estudio-01').atribuicao = 'avatar'; rn.atribuicoes = [];
rn.nucleos[3].logos.find((l) => l.atribuicao === 'avatar').nome = 'Sol nascente';
const r9 = aplicar(dados, rn, dados.atualizado);
const l9 = r9.nucleos[0].logos.find((l) => l.id === 'estudio-01');
ok(l9.nome === 'Logotipo' && l9.arquivo === 'logos/odisse-estudio-01.svg', 'renomear a peça não mexe no arquivo');
ok(l9.atribuicao === 'principal' && r9.atribuicoes.length === dados.atribuicoes.length, 'a atribuição não muda pela edição');
{ const a9 = r9.nucleos[3].logos.find((l) => l.atribuicao === 'avatar'); ok(a9.nome === 'Sol nascente' && a9.arquivo === 'logos/odisse-elaia-02.svg', 'renomear o avatar não mexe no arquivo'); }
ok(r9.nucleos[0].logos.map((l) => l.id).join() === dados.nucleos[0].logos.map((l) => l.id).join(), 'a ordem das peças fica');
falha(() => { const x = structuredClone(dados); x.nucleos[0].logos[0].nome = ' '; aplicar(dados, x); }, 'obrigatório', 'nome em branco recusado');

// núcleo novo e esquemas do núcleo
const nn = structuredClone(dados);
nn.nucleos.push({ id: 'teste-novo', nome: 'Odisse Teste', sigla: 'zz', descricao: 'Texto', esquemas: { principal: 'bege', secundario: '' }, sites: ['nucleo-teste-novo'], logos: [{ id: 'x' }] });
nn.sites['nucleo-teste-novo'] = 'https://teste.odisse.com.br/';
nn.nucleos[0].esquemas = { principal: 'bege', secundario: 'azul' };
const rn2 = aplicar(dados, nn, dados.atualizado), tn = rn2.nucleos.at(-1);
ok(tn.id === 'teste-novo' && tn.sigla === 'ZZ' && tn.logos.length === 0 && tn.esquemas.principal === 'bege' && rn2.sites['nucleo-teste-novo'] === 'https://teste.odisse.com.br/', 'núcleo novo entra com sigla, link e esquema, sem logos');
ok(rn2.nucleos[0].esquemas.principal === 'bege', 'o esquema principal do núcleo muda');
ok(incluirLogo(rn2, { nucleo: 'teste-novo', atribuicao: 'avatar' }, mono).caminho === 'logos/odisse-teste-novo-avatar.svg', 'o núcleo novo recebe o avatar');
ok(aplicar(rn2, dados, dados.atualizado).nucleos.length === dados.nucleos.length + 1, 'formulário antigo não apaga núcleo novo');
falha(() => { const x = structuredClone(nn); x.nucleos.at(-1).sigla = 'OE'; aplicar(dados, x); }, 'já é de outro', 'sigla repetida recusada');
falha(() => { const x = structuredClone(nn); x.nucleos[0].esquemas.principal = 'roxo'; aplicar(dados, x); }, 'escolha um da lista', 'esquema desconhecido recusado');

console.log('\ntudo certo');
