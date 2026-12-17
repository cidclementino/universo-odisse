// As perguntas de percepção no Universo (0046): como se montam (na folha e no painel do editor) e como se leem na ficha da resposta.
// Quem chama é o assets/formularios.js; as regras são as de worker/dados/percepcao.js, as mesmas do servidor e da página.
//
// Na folha (data-q, data-op, data-pc): palavras, itens, lugares, ambientes, opostos, legendas e imagens. No painel: limites e chaves.
// As imagens vão para o R2 do Universo em três tamanhos (dono = o formulário); a página só recebe as que ele usa.

import { ePercepcao, PADRAO, LIMITES, mosaico, horasDe, combinacoes, lerPercepcao, nomeImagem, etiquetasRepetidas, textoDupla, faixa, soma } from '../worker/dados/percepcao.js';
import { imagemGuardada, guardarImagem } from './memoria.js';
import { prepararImagem } from '../base/v1/imagens.js';
import { icone, toque, gaveta, acao } from '../base/v2/componentes.js';

export { ePercepcao, PADRAO };
export const TIPOS_P = [['nuvem_imagens', 'Nuvem de imagens'], ['nuvem_palavras', 'Nuvem de palavras'], ['regua', 'Régua entre opostos'], ['fichas', 'Distribuir pontos'],
  ['isto_aquilo', 'Isto ou aquilo'], ['marcar_imagem', 'Marcar na imagem'], ['dia', 'Linha do dia'], ['proximidade', 'Proximidade entre ambientes']];
export const GRUPOS_P = [['Percepção', ['nuvem_imagens', 'nuvem_palavras', 'regua', 'fichas', 'isto_aquilo', 'marcar_imagem']], ['Uso da casa', ['dia', 'proximidade']]];

// as que se escrevem como lista na folha (data-op, os mesmos atalhos das opções: Enter, Backspace, colar)
const LISTA = { nuvem_palavras: ['Palavra', 'palavra'], fichas: ['Item', 'item'], dia: ['Lugar', 'lugar'], proximidade: ['Ambiente', 'ambiente'] };
const MAX_LISTA = { nuvem_palavras: LIMITES.palavras, fichas: LIMITES.fichas, dia: LIMITES.lugares, proximidade: LIMITES.ambientes };

export function criarPercepcao({ esc, api, apiBinario, formularioId, aoMudar, campoDe, campos }) {
  const v1 = (c) => '/api/v1/' + c;
  const url = (id, v) => imagemGuardada(`arq:${id}-${v}`, () => apiBinario(`/api/v1/arquivos/${id}/conteudo?variante=${v}`));
  const img = (id, v = 'm', alt = '') => `<img data-pimg="${esc(id)}" data-v="${v}" alt="${esc(alt)}">`;
  function carregarImagens(raiz) {
    raiz?.querySelectorAll('img[data-pimg]:not([src])').forEach(async (el) => {
      const u = await url(el.dataset.pimg, el.dataset.v).catch(() => null);
      if (u) el.src = u; else el.alt = 'imagem indisponível';
    });
  }
  let aberta = null;    // a imagem escolhida na nuvem, para escrever a descrição e as etiquetas no painel
  let enviando = 0;
  let conjuntos = null; // { imagens: [...], palavras: [...] }, lidos na primeira vez que o painel precisa

  // ================================================================ na folha

  const botao = (q, texto, attrs = '') => `<button type="button" class="fx-bt fx-adicionar" data-estilo="botao" data-q="${q}" ${attrs}>${icone('mais', 14, 2)}${texto}</button>`;
  const abas = (a, b) => `<p class="fp-ed-abas"><b>${a}</b>${b ? `<span>${b}</span>` : ''}</p>`;
  const listaFolha = (c) => {
    const [N, n] = LISTA[c.tipo], ops = c.opcoes || [];
    return `<ul class="fx-ops is-edicao fp-ed-lista${c.tipo === 'nuvem_palavras' ? ' is-nuvem' : ''}">${ops.map((o, i) => `<li><input data-op="${i}" value="${esc(o)}" size="${Math.max(o.length, 7)}" placeholder="${N} ${i + 1}" aria-label="${N} ${i + 1}" maxlength="60">
        ${c.tipo === 'fichas' ? `<span class="fp-ed-q">${'<i></i>'.repeat(Math.min(c.total || 10, 10))}</span>` : ''}<button type="button" class="fx-op__tirar" data-q="op-tirar" data-op-i="${i}" aria-label="Tirar ${esc(o || `${n} ${i + 1}`)}">${icone('fechar', 12, 2.2)}</button></li>`).join('')}
      ${ops.length < MAX_LISTA[c.tipo] ? `<li class="fx-op__mais"><button type="button" data-estilo="apoio" data-q="op-mais">${icone('mais', 12, 2.2)}Adicionar ${n}</button></li>` : ''}</ul>`;
  };
  // um lugar de imagem: a imagem, ou o convite para escolher
  const lugar = (im, dados, texto) => (im
    ? `<div class="fp-ed-lugar">${img(im.arquivo, 'm', im.nome)}<label class="fp-ed-trocar" data-estilo="apoio">Trocar<input type="file" accept="image/*" data-pc="lugar" ${dados}></label></div>`
    : `<label class="fp-ed-lugar is-vazio" data-estilo="apoio"><span>${texto}</span><input type="file" accept="image/*" data-pc="lugar" ${dados}></label>`);

  function previa(c) {
    const limite = (n, t) => (c.recusas ? `${t} 0 de ${c.recusas}` : '');
    switch (c.tipo) {
      case 'nuvem_imagens': {
        const ims = c.imagens || [], sp = mosaico(ims.length);
        return `${abas(`Me atrai 0 de ${c.max || 5}`, limite(0, 'Não quero'))}
          ${ims.length ? `<div class="fp-ed-fotos">${ims.map((im, i) => `<div class="fp-ed-foto${aberta === im.arquivo ? ' is-sel' : ''}" style="--col:${sp[i]}" draggable="true" data-foto="${esc(im.arquivo)}">
            <button type="button" data-q="foto-abrir" aria-label="${esc(nomeImagem(c, im.arquivo))}">${img(im.arquivo)}</button>
            <button type="button" class="fp-ed-x" data-q="foto-tirar" aria-label="Tirar ${esc(nomeImagem(c, im.arquivo))}">${icone('fechar', 12, 2.2)}</button></div>`).join('')}</div>` : ''}
          <label class="fx-bt fx-adicionar fp-ed-enviar${enviando ? ' is-ocupado' : ''}" data-estilo="botao">${icone('mais', 14, 2)}${enviando ? `Enviando ${enviando}…` : 'Adicionar imagens'}<input type="file" accept="image/*" multiple data-pc="fotos"></label>`;
      }
      case 'nuvem_palavras': return `${abas(`Tem a ver 0 de ${c.max || 5}`, limite(0, 'Não tem'))}${listaFolha(c)}`;
      case 'fichas': return `<p class="fp-ed-resta">Restam ${c.total || 10} fichas</p>${listaFolha(c)}`;
      case 'dia': return `${listaFolha(c)}<p class="fp-ed-nota" data-estilo="apoio">Cada lugar vira uma linha com ${horasDe({ de: 5, ate: 23, passo: 2, ...c }).length} quadros, das ${c.de ?? 5}h às ${c.ate ?? 23}h.</p>`;
      case 'proximidade': {
        const n = combinacoes((c.opcoes || []).filter((o) => o.trim())).length;
        return `${listaFolha(c)}<p class="fp-ed-nota" data-estilo="apoio">${n === 1 ? '1 par' : `${n} pares`} para responder: ${(c.graus || []).map(esc).join(', ')}.${n > 15 ? ' É bastante; com até 6 ambientes cansa menos.' : ''}</p>`;
      }
      case 'regua': return `<div class="fp-ed-reguas">${(c.pares || []).map((p, i) => `<div class="fp-ed-regua"><span></span><div>
          <input data-pc="par" data-i="${i}" data-l="a" value="${esc(p.a)}" placeholder="Aberta" aria-label="Par ${i + 1}, um lado" maxlength="80"><input data-pc="par" data-i="${i}" data-l="b" value="${esc(p.b)}" placeholder="Reservada" aria-label="Par ${i + 1}, o oposto" maxlength="80"></div>
          <button type="button" class="fx-op__tirar" data-q="par-tirar" data-i="${i}" aria-label="Tirar o par ${i + 1}">${icone('fechar', 12, 2.2)}</button></div>`).join('')}</div>
        ${(c.pares || []).length < LIMITES.regua ? `<p class="fx-op__mais"><button type="button" data-estilo="apoio" data-q="par-mais">${icone('mais', 12, 2.2)}Adicionar par</button></p>` : ''}`;
      case 'isto_aquilo': return `<div class="fp-ed-duplas">${(c.duplas || []).map((d, i) => `<div class="fp-ed-dupla">${['a', 'b'].map((k) => `<div>${lugar(d[k], `data-i="${i}" data-l="${k}"`, 'Escolher imagem')}
          ${d[k] ? `<input data-pc="legenda" data-i="${i}" data-l="${k}" value="${esc(d[k].nome)}" placeholder="Legenda" aria-label="Legenda da imagem ${k === 'a' ? 1 : 2}, dupla ${i + 1}" maxlength="160">` : ''}</div>`).join('')}
          <button type="button" class="fx-op__tirar" data-q="dupla-tirar" data-i="${i}" aria-label="Tirar a dupla ${i + 1}">${icone('fechar', 12, 2.2)}</button></div>`).join('')}</div>
        ${(c.duplas || []).length < LIMITES.duplas ? botao('dupla-mais', 'Adicionar dupla') : ''}`;
      case 'marcar_imagem': return `${abas(esc(c.marcas?.[0] || 'Gosto'), esc(c.marcas?.[1] || 'Incomoda'))}${lugar(c.imagem, '', 'Escolher a imagem: uma foto do lugar ou uma planta')}`;
      default: return '';
    }
  }

  // ================================================================ no painel

  const linha = (rotulo, controle, ajuda = '') => `<label class="fx-p__linha"><span class="fx-p__rot">${esc(rotulo)}</span>${controle}${ajuda ? `<small>${esc(ajuda)}</small>` : ''}</label>`;
  const chave = (k, on, rotulo) => `<label class="fx-chave"><input type="checkbox" data-pp="${k}"${on ? ' checked' : ''}><span class="fx-chave__trilho" aria-hidden="true"></span>${esc(rotulo)}</label>`;
  const num = (k, v, min, max) => `<input type="number" data-pp="${k}" min="${min}" max="${max}" value="${esc(v ?? '')}">`;
  const bloco = (titulo, ...c) => `<div class="fx-p__bloco"><h3 class="fx-p__sub">${titulo}</h3>${c.join('')}</div>`;
  const apoio = (t) => `<p class="fx-p__apoio">${t}</p>`;
  const limites = (c, max) => [linha('Pode escolher até', num('max', c.max, 1, max)), chave('recusa', c.recusas, 'Pode marcar o que não quer'), c.recusas ? linha('Até quantas recusas', num('recusas', c.recusas, 1, max)) : ''];
  function blocoConjunto(tipo) {
    const cs = conjuntos?.[tipo];
    if (!cs) { lerConjuntos(); return ''; }
    return `${cs.length ? linha('Juntar um conjunto guardado', `<select data-pp="conjunto"><option value="">Escolher…</option>${cs.map((x) => `<option value="${esc(x.id)}">${esc(x.nome)} (${x.itens.length})</option>`).join('')}</select>`) : ''}
      <button type="button" class="ui-acao fp-ed-guardar" data-q="conjunto-guardar">Guardar como conjunto</button>`;
  }

  function painel(c) {
    switch (c.tipo) {
      case 'nuvem_imagens': {
        const n = (c.imagens || []).length, im = (c.imagens || []).find((x) => x.arquivo === aberta);
        return bloco('Escolhas', ...limites(c, LIMITES.imagens), chave('comentar', c.comentar, 'Pede um comentário em cada escolhida'))
          + bloco('Imagens', apoio(n ? `${n === 1 ? '1 imagem' : `${n} imagens`}. Arraste na folha para mudar a ordem e clique numa para escrever a descrição e as etiquetas.` : 'Adicione as imagens na folha, várias de uma vez.'), blocoConjunto('imagens'))
          + (im ? bloco('Imagem selecionada', `<div class="fp-ed-sel">${img(im.arquivo, 's')}<span>${esc(nomeImagem(c, im.arquivo))}</span></div>`,
            linha('Descrição', `<input data-pp="foto-nome" value="${esc(im.nome)}" maxlength="160" placeholder="Pátio com palmeira">`, 'Aparece no PDF e para quem usa leitor de tela.'),
            linha('Etiquetas do estúdio', `<input data-pp="foto-etiquetas" value="${esc((im.etiquetas || []).join(', '))}" placeholder="luz natural, madeira">`, 'Separe com vírgula. O cliente não vê; na resposta, mostram o que se repete nas escolhas.')) : '');
      }
      case 'nuvem_palavras': return bloco('Escolhas', ...limites(c, LIMITES.palavras), chave('outra', c.outra, 'Pode escrever outra palavra'), chave('embaralhar', c.embaralhar, 'Embaralhar para cada pessoa'))
        + bloco('Palavras', apoio('Escreva na folha. Enter cria a próxima; colar uma lista cria uma por linha.'), blocoConjunto('palavras'));
      case 'regua': return apoio('Os dois lados se escrevem na folha. Uma régua em que ninguém mexeu fica sem resposta: não conta como meio.');
      case 'fichas': return bloco('Fichas', linha('Quantas fichas', num('total', c.total, 2, 30)), chave('todas', c.todas, 'Precisa usar todas')) + apoio('Os itens se escrevem na folha.');
      case 'isto_aquilo': return apoio('As imagens e as legendas ficam na folha. A pessoa vê uma dupla por vez.') + chave('legenda', c.legenda, 'Mostrar a legenda') + chave('tanto_faz', c.tanto_faz, 'Pode responder “Tanto faz”');
      case 'marcar_imagem': return (c.imagem ? bloco('Imagem', linha('Descrição', `<input data-pp="imagem-nome" value="${esc(c.imagem.nome)}" maxlength="160" placeholder="Sala atual">`, 'Para quem usa leitor de tela.')) : '')
        + bloco('Pontos', `<div class="fx-p__duas">${linha('Primeira marca', `<input data-pp="marca-0" value="${esc(c.marcas?.[0] || '')}" maxlength="24" placeholder="Gosto">`)}${linha('Segunda marca', `<input data-pp="marca-1" value="${esc(c.marcas?.[1] || '')}" maxlength="24" placeholder="Incomoda">`)}</div>`,
          linha('Até quantos pontos', num('max', c.max, 1, LIMITES.pontos)), chave('comentar', c.comentar, 'O comentário é obrigatório'));
      case 'dia': {
        const h = (de, ate, v) => Array.from({ length: ate - de + 1 }, (_, i) => de + i).map((x) => `<option value="${x}"${x === v ? ' selected' : ''}>${x}h</option>`).join('');
        return bloco('Horários', `<div class="fx-p__duas">${linha('Começa', `<select data-pp="de">${h(0, 22, c.de ?? 5)}</select>`)}${linha('Termina', `<select data-pp="ate">${h(1, 24, c.ate ?? 23)}</select>`)}</div>`,
          linha('Cada quadro vale', `<select data-pp="passo"><option value="2"${c.passo !== 1 ? ' selected' : ''}>2 horas</option><option value="1"${c.passo === 1 ? ' selected' : ''}>1 hora</option></select>`, c.passo === 1 ? 'No celular, quadros de 2 horas são mais fáceis de tocar.' : ''))
          + chave('pessoas', c.pessoas, 'Pode adicionar pessoas') + chave('fds', c.fds, 'Separar o fim de semana');
      }
      case 'proximidade': return bloco('Respostas', ...[0, 1, 2].map((i) => linha(['Bem próximos', 'No meio', 'Distantes'][i], `<input data-pp="grau-${i}" value="${esc(c.graus?.[i] || '')}" maxlength="24" placeholder="${['Junto', 'Perto', 'Separado'][i]}">`))) + apoio('Os ambientes se escrevem na folha. Par em branco quer dizer “tanto faz”.');
      default: return '';
    }
  }

  // ================================================================ conjuntos

  async function lerConjuntos() {
    if (conjuntos) return;
    conjuntos = {}; // pedindo
    const r = await api(v1('formularios-conjuntos?limite=200')).catch(() => ({ status: 0 }));
    const todos = (r.itens || []).map((x) => ({ ...x, itens: typeof x.itens === 'string' ? JSON.parse(x.itens) : x.itens }));
    conjuntos = { imagens: todos.filter((x) => x.tipo === 'imagens'), palavras: todos.filter((x) => x.tipo === 'palavras') };
    aoMudar(null, { soPainel: true });
  }
  function guardarConjunto(c) {
    const tipo = c.tipo === 'nuvem_imagens' ? 'imagens' : 'palavras';
    const itens = tipo === 'imagens' ? c.imagens : (c.opcoes || []).map((o) => o.trim()).filter(Boolean);
    if (!itens?.length) return toque(tipo === 'imagens' ? 'Adicione imagens antes' : 'Escreva as palavras antes');
    const g = gaveta.abrir({ titulo: 'Guardar como conjunto', texto: `Guarda uma cópia ${tipo === 'imagens' ? `das ${itens.length} imagens, com descrições e etiquetas,` : `das ${itens.length} palavras`} para usar em outras perguntas.`,
      corpo: '<div class="fx-campos"><label class="fx-p__linha"><span class="fx-p__rot">Nome</span><input data-nome maxlength="80" placeholder="Casa, atmosferas"></label></div>',
      acoes: acao('Cancelar', { dados: { 'fechar-gaveta': '' } }) + acao('Guardar', { principal: true, dados: { sim: '' } }) });
    const nome = g.querySelector('[data-nome]');
    nome.focus();
    const guardar = async () => {
      if (!nome.value.trim()) return nome.focus();
      const r = await api(v1('formularios-conjuntos'), { method: 'POST', body: JSON.stringify({ nome: nome.value.trim(), tipo, itens }) });
      if (r.status !== 201 && r.status !== 200) return toque('Não foi possível guardar: ' + (r.erro || r.status));
      gaveta.fechar(true); toque('Conjunto guardado'); conjuntos = null; lerConjuntos();
    };
    g.querySelector('[data-sim]').addEventListener('click', guardar);
    nome.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); guardar(); } });
  }
  function juntarConjunto(c, id) {
    const x = [...(conjuntos?.imagens || []), ...(conjuntos?.palavras || [])].find((y) => y.id === id);
    if (!x) return;
    if (x.tipo === 'imagens') { const tem = new Set((c.imagens || []).map((i) => i.arquivo)); c.imagens = [...(c.imagens || []), ...x.itens.filter((i) => !tem.has(i.arquivo))].slice(0, LIMITES.imagens); }
    else { const ops = (c.opcoes || []).filter((o) => o.trim()), tem = new Set(ops.map((o) => o.toLowerCase())); c.opcoes = [...ops, ...x.itens.filter((o) => !tem.has(o.toLowerCase()))].slice(0, LIMITES.palavras); }
    aoMudar(c);
  }

  // ================================================================ imagens

  async function subir(arquivo) {
    const x = await prepararImagem(arquivo);
    const r = await api(v1('arquivos'), { method: 'POST', body: JSON.stringify({ dono_id: formularioId(), nome_original: arquivo.name.slice(0, 200), tipo_mime: x.tipo, categoria: 'imagem', largura: x.largura, altura: x.altura }) });
    if (!r.registro) throw new Error(r.erro || `erro ${r.status}`);
    const id = r.registro.id;
    for (const v of ['g', 'm', 's']) {
      const p = await apiBinario(`/api/v1/arquivos/${id}/conteudo?variante=${v}`, { method: 'PUT', body: x[v].blob, headers: { 'Content-Type': x[v].blob.type } });
      if (!p.ok) throw new Error(`envio: ${p.status}`);
      guardarImagem(`arq:${id}-${v}`, x[v].blob);
    }
    return { arquivo: id, nome: '' };
  }
  async function subirVarias(c, arquivos) {
    const ims = [...arquivos].filter((f) => f.type.startsWith('image/'));
    const cabem = LIMITES.imagens - (c.imagens || []).length;
    if (!ims.length) return toque('Escolha arquivos de imagem');
    if (ims.length > cabem) toque(`Cabem mais ${cabem}: o limite é ${LIMITES.imagens} imagens`);
    const fila = ims.slice(0, cabem);
    enviando += fila.length; aoMudar(c, { semGravar: true });
    for (const f of fila) {
      try { const im = await subir(f); c.imagens = [...(c.imagens || []), im]; } catch (e) { toque(`${f.name}: ${e.message}`); }
      enviando--; aoMudar(c);
    }
  }
  async function porNoLugar(c, t) {
    const f = t.files[0];
    if (!f) return;
    const caixa = t.closest('.fp-ed-lugar');
    caixa?.classList.add('is-ocupado');
    try {
      const im = await subir(f);
      if (c.tipo === 'marcar_imagem') c.imagem = { ...im, nome: c.imagem?.nome || '' };
      else { const d = c.duplas[Number(t.dataset.i)], k = t.dataset.l; if (d) d[k] = { ...im, nome: d[k]?.nome || '' }; }
      aoMudar(c);
    } catch (e) { caixa?.classList.remove('is-ocupado'); toque(`Não foi possível enviar: ${e.message}`); }
  }

  // ================================================================ eventos (o editor passa primeiro por aqui; true = era daqui)

  const novoId = (xs, p) => { let n = 1; while (xs.some((x) => x.id === p + n)) n++; return p + n; };
  function clique(acaoQ, q, c) {
    const i = Number(q.dataset.i);
    switch (acaoQ) {
      case 'foto-abrir': { const a = q.closest('[data-foto]').dataset.foto; aberta = aberta === a ? null : a; aoMudar(c, { semGravar: true }); return true; }
      case 'foto-tirar': { const a = q.closest('[data-foto]').dataset.foto; c.imagens = c.imagens.filter((x) => x.arquivo !== a); if (aberta === a) aberta = null; aoMudar(c); return true; }
      case 'par-mais': c.pares = [...(c.pares || []), { id: novoId(c.pares || [], 'p'), a: '', b: '' }]; aoMudar(c, { focar: `[data-pc="par"][data-i="${c.pares.length - 1}"]` }); return true;
      case 'par-tirar': c.pares.splice(i, 1); aoMudar(c); return true;
      case 'dupla-mais': c.duplas = [...(c.duplas || []), { id: novoId(c.duplas || [], 'd') }]; aoMudar(c); return true;
      case 'dupla-tirar': c.duplas.splice(i, 1); aoMudar(c); return true;
      case 'conjunto-guardar': guardarConjunto(c); return true;
      default: return false;
    }
  }
  // enquanto se escreve: muda o dado sem redesenhar o que está sendo escrito
  function entrada(t, c) {
    if (!c || !ePercepcao(c.tipo)) return false;
    if (t.dataset.pc === 'par') { c.pares[Number(t.dataset.i)][t.dataset.l] = t.value; aoMudar(c, { semDesenhar: true }); return true; }
    if (t.dataset.pc === 'legenda') { c.duplas[Number(t.dataset.i)][t.dataset.l].nome = t.value; aoMudar(c, { semDesenhar: true }); return true; }
    const k = t.dataset.pp;
    if (!k || t.type === 'checkbox' || t.tagName === 'SELECT') return false;
    const im = () => (c.imagens || []).find((x) => x.arquivo === aberta);
    if (k === 'foto-nome') { if (im()) { im().nome = t.value; const s = t.closest('[data-painel]')?.querySelector('.fp-ed-sel span'); if (s) s.textContent = nomeImagem(c, aberta); } }
    else if (k === 'foto-etiquetas') { const l = t.value.split(',').map((x) => x.trim()).filter(Boolean); if (im()) { if (l.length) im().etiquetas = l; else delete im().etiquetas; } }
    else if (k === 'imagem-nome') c.imagem.nome = t.value;
    else if (k.startsWith('marca-') || k.startsWith('grau-')) { const [n, i] = k.split('-'), lista = n === 'marca' ? 'marcas' : 'graus'; c[lista] = [...(c[lista] || [])]; c[lista][Number(i)] = t.value; }
    else if (t.value !== '') c[k] = Math.min(Math.max(Math.round(Number(t.value)) || 1, Number(t.min)), Number(t.max));
    aoMudar(c, { soFolha: true });
    return true;
  }
  function mudanca(t, c) {
    if (t.dataset.pc === 'fotos') { const fs = [...t.files]; t.value = ''; if (c) subirVarias(c, fs); return true; }
    if (t.dataset.pc === 'lugar') { if (c) porNoLugar(c, t); return true; }
    if (!c || !ePercepcao(c.tipo) || !t.dataset.pp) return false;
    const k = t.dataset.pp;
    if (k === 'conjunto') { juntarConjunto(c, t.value); return true; }
    if (k === 'recusa') { if (t.checked) c.recusas = 3; else c.recusas = 0; aoMudar(c); return true; }
    if (t.type === 'checkbox') { if (t.checked) c[k] = true; else delete c[k]; aoMudar(c); return true; }
    if (t.tagName === 'SELECT') {
      c[k] = Number(t.value);
      if (c.ate <= c.de) { if (k === 'de') c.ate = Math.min(c.de + 2, 24); else c.de = Math.max(c.ate - 2, 0); }
      aoMudar(c); return true;
    }
    return true; // os campos de texto já entraram em `entrada`
  }
  // ordem das imagens: arrastar na folha; arquivos soltos na folha entram na nuvem
  function ligar(pagina) {
    let levando = null;
    pagina.addEventListener('dragstart', (ev) => {
      const f = ev.target.closest?.('[data-foto]');
      if (!f) return;
      levando = { c: campoDe(f), a: f.dataset.foto };
      ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', levando.a);
    });
    const alvoDe = (ev) => ev.target.closest?.('[data-foto]');
    pagina.addEventListener('dragover', (ev) => {
      const solto = !levando && ev.dataTransfer?.types?.includes('Files') && ev.target.closest?.('.fx-q.is-nuvem_imagens');
      const f = levando && alvoDe(ev);
      if (!f && !solto) return;
      ev.preventDefault();
      pagina.querySelectorAll('.fp-ed-foto.is-alvo').forEach((x) => x.classList.remove('is-alvo'));
      if (f) f.classList.add('is-alvo');
    });
    pagina.addEventListener('drop', (ev) => {
      const q = !levando && ev.dataTransfer?.files?.length && ev.target.closest?.('.fx-q.is-nuvem_imagens');
      if (q) { ev.preventDefault(); return subirVarias(campoDe(q), ev.dataTransfer.files); }
      const f = levando && alvoDe(ev);
      if (f && campoDe(f) === levando.c && f.dataset.foto !== levando.a) {
        ev.preventDefault();
        const xs = levando.c.imagens, de = xs.findIndex((x) => x.arquivo === levando.a), para = xs.findIndex((x) => x.arquivo === f.dataset.foto);
        xs.splice(para, 0, ...xs.splice(de, 1));
        aoMudar(levando.c);
      }
      levando = null;
    });
    pagina.addEventListener('dragend', () => { levando = null; pagina.querySelectorAll('.fp-ed-foto.is-alvo').forEach((x) => x.classList.remove('is-alvo')); });
  }

  // ================================================================ na ficha da resposta

  function ficha(c, v) {
    let x = null;
    try { x = lerPercepcao(c, v); } catch { x = null; }
    if (!x) return '';
    const foto = (a, t = '') => `<figure>${img(a, 's', nomeImagem(c, a))}${t ? `<figcaption>${esc(t)}</figcaption>` : ''}</figure>`;
    const p = (t) => `<p class="u-apoio">${t}</p>`;
    const miolo = {
      nuvem_imagens: () => {
        const et = etiquetasRepetidas(c, x);
        return `${x.sim.length ? `${p('Me atrai')}<div class="fp-ver-fotos">${x.sim.map((a) => foto(a, x.comentarios?.[a] || '')).join('')}</div>` : ''}
          ${x.nao.length ? `${p('Não quer')}<div class="fp-ver-fotos is-nao">${x.nao.map((a) => foto(a)).join('')}</div>` : ''}
          ${et.length ? `${p('O que se repete nas escolhas')}<p>${et.map(([e, n]) => `${esc(e)} (${n})`).join(', ')}</p>` : ''}`;
      },
      nuvem_palavras: () => `${x.sim.length ? `<p class="fp-ver-forte">${x.sim.map(esc).join(', ')}</p>` : ''}${x.nao.length ? `<p><s>${x.nao.map(esc).join('</s>, <s>')}</s></p>` : ''}`,
      regua: () => `<div class="fp-ver-reguas">${c.pares.map((q) => `<span>${esc(q.a)}</span><span class="fp-ver-regua">${x[q.id] === undefined ? '' : `<i style="left:${x[q.id] * 10}%"></i>`}</span><span>${esc(q.b)}${x[q.id] === undefined ? '<small>sem resposta</small>' : ''}</span>`).join('')}</div>`,
      fichas: () => `<div class="fp-ver-fichas">${c.opcoes.map((o) => [o, x[o] || 0]).sort((a, b) => b[1] - a[1]).map(([o, n]) => `<span>${esc(o)}</span><span>${'<i></i>'.repeat(n)}</span><span>${n}</span>`).join('')}</div>${p(`${soma(x)} de ${c.total} fichas usadas`)}`,
      dia: () => {
        const hs = horasDe(c);
        const grade = (k) => `<div class="fp-ver-dia" style="--horas:${hs.length}"><span></span>${hs.map((h) => `<small>${h}h</small>`).join('')}${c.opcoes.map((l) => `<span>${esc(l)}</span>${hs.map((h) => {
          const quem = x.map((y, i) => [y, i]).filter(([y]) => (y[k]?.[l] || []).includes(h));
          return `<span class="fp-ver-dia__c" title="${esc(quem.length ? `${quem.map(([y]) => y.nome).join(', ')}: ${l}, ${faixa(h, c.passo)}` : '')}">${quem.map(([, i]) => `<i class="p${i % 5}"></i>`).join('')}</span>`;
        }).join('')}`).join('')}</div>`;
        return `${c.fds ? p('Dia de semana') : ''}${grade('util')}${x.some((y) => y.fds) ? p('Fim de semana') + grade('fds') : ''}<p class="fp-ver-leg">${x.map((y, i) => `<span><i class="p${i % 5}"></i>${esc(y.nome)}</span>`).join('')}</p>`;
      },
      proximidade: () => {
        const A = c.opcoes, g = (a, b) => x.find((y) => y.a === a && y.b === b)?.grau;
        return `<div class="fp-ver-matriz" style="--n:${A.length - 1}"><span></span>${A.slice(0, -1).map((a) => `<small>${esc(a)}</small>`).join('')}${A.slice(1).map((b, j) => `<span>${esc(b)}</span>${A.slice(0, -1).map((a, i) => (i <= j
          ? `<span class="fp-ver-grau g${g(a, b) ?? ''}">${g(a, b) === undefined ? '' : esc(c.graus[g(a, b)])}</span>` : '<span></span>')).join('')}`).join('')}</div>${x.length < combinacoes(A).length ? p('Quadro vazio: tanto faz.') : ''}`;
      },
      isto_aquilo: () => `<div class="fp-ver-fotos">${c.duplas.filter((d) => x[d.id]).map((d) => (x[d.id] === 'x'
        ? `<figure><span class="fp-ver-2">${img(d.a.arquivo, 's')}${img(d.b.arquivo, 's')}</span><figcaption>${esc(textoDupla(c, d, 'x').replace(/^t/, 'T'))}</figcaption></figure>` : foto(d[x[d.id]].arquivo, textoDupla(c, d, x[d.id])))).join('')}</div>`,
      marcar_imagem: () => `<div class="fp-ver-marcada">${img(c.imagem.arquivo, 'm', c.imagem.nome)}${x.map((q, i) => `<b class="m${q.marca}" style="left:${q.x}%;top:${q.y}%">${i + 1}</b>`).join('')}</div>
        <ol class="fp-ver-pontos">${x.map((q, i) => `<li><b class="m${q.marca}">${i + 1}</b><span><small>${esc(c.marcas[q.marca])}</small>${esc(q.texto || 'Sem comentário')}</span></li>`).join('')}</ol>`,
    }[c.tipo]();
    return `<div class="fp-ver"><span class="fp-ver__p">${esc(c.rotulo)}</span>${miolo}</div>`;
  }

  return { previa, painel, clique, entrada, mudanca, ligar, ficha, carregarImagens, esquecer: () => { aberta = null; } };
}
