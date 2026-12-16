// Descrições editadas das ferramentas e canais (tabela ferramentas_textos, 0017; usadas também no Início) e a página
// Perfil › Canais: os sites e as redes do estúdio. O endereço mora no odisse.json da marca (sites e redes), de onde os
// sites leem; a descrição, em ferramentas_textos. Tudo se edita na própria linha: grava ao sair do campo ou no Enter, Esc
// desfaz. Nas redes, escreve-se o @ (ou cola-se o link) e o endereço se monta (canais-enderecos.js). A última linha de
// cada lista adiciona; o × tira, com alguns segundos para desfazer. Canal que outra parte do sistema usa não sai.

import { lerCopia, gravarCopia } from './memoria.js';
import { cabecalho, secao, bandeja, lista, nome, acao, campoLinha, seletorLinha, erroLinha, tirar } from '../base/v2/componentes.js';
import { REDES, curto, usuarioDe, lerEndereco, reconhecer, chaveDe } from './canais-enderecos.js';

const COPIA = 'ferramentas:textos';

// descrições editadas por cima do mapa (também usadas no Início)
export function aplicarTextos(mapa, textos) {
  const por = new Map((textos || []).map((t) => [t.chave, t]));
  for (const f of mapa.itens) {
    if (f.descricao_mapa === undefined) f.descricao_mapa = f.descricao;
    const t = por.get(f.id);
    f.descricao = t ? t.descricao : f.descricao_mapa;
  }
}
export const textosGuardados = () => lerCopia(COPIA) || [];

// chave no odisse.json -> item do ferramentas.json (nome, descrição e painel); estes sites são fixos
const SITES = { institucional: 'site', projetos: 'landing-pages', herma: 'herma', objetos: 'objetos' };
const COLUNAS = 'minmax(150px,1fr) minmax(0,1.6fr) minmax(0,1.5fr) 150px';
const ESPERA = 6000; // tempo para desfazer a remoção
const vazia = () => ({ rede: '', nome: '', descricao: '', endereco: '' });

export function criarCanais({ esc, api, toque, lerMapa, lerOdisse, gravarOdisse }) {
  let textos = textosGuardados(), raiz = null;
  const novo = { sites: vazia(), redes: vazia() }; // o que está escrito na linha de adicionar
  const saindo = new Map(); // id -> temporizador da remoção

  function canais() {
    const d = lerOdisse() || {}, mapa = lerMapa();
    const texto = (id, padrao) => textos.find((t) => t.chave === id)?.descricao || padrao || '';
    const doNucleo = (g, k) => d.nucleos?.find((n) => n[g]?.includes(k));
    const proprio = (k) => d.nomes_canais?.[k];
    const sites = Object.entries(d.sites || {}).map(([k, url]) => {
      const f = mapa.itens.find((i) => i.id === SITES[k]) || {};
      return { id: SITES[k] || 'site-' + k, grupo: 'sites', k, url, nome: f.nome || proprio(k) || doNucleo('sites', k)?.nome || k,
        descricao: texto(SITES[k] || 'site-' + k, f.descricao_mapa ?? f.descricao), extra: f.extra?.[0], fixo: !!SITES[k] || !!doNucleo('sites', k) };
    });
    const redes = Object.entries(d.redes || {}).map(([k, url]) => ({ id: 'rede-' + k, grupo: 'redes', k, url, usuario: usuarioDe(k, url),
      nome: REDES[k]?.nome || proprio(k) || k, descricao: texto('rede-' + k, REDES[k]?.descricao), fixo: !!doNucleo('redes', k) }));
    return { sites, redes };
  }
  const achar = (id) => { const { sites, redes } = canais(); return [...sites, ...redes].find((c) => c.id === id); };
  const valorDe = (c) => c.usuario || curto(c.url);

  // ---- desenho
  const linha = (c) => (saindo.has(c.id)
    ? { dados: { canal: c.id }, celulas: [{ inteira: true, html: `<div class="can-saindo"><span>Removendo ${esc(c.nome)}…</span>${acao('Desfazer', { dados: { desfazer: c.id } })}</div>` }] }
    : { dados: { canal: c.id }, celulas: [
      { html: nome(c.nome) },
      { apoio: true, html: campoLinha({ campo: 'descricao', valor: c.descricao, rotulo: `O que é: ${c.nome}`, dica: 'Descrever', mudo: true, max: 120 }) },
      { html: campoLinha({ campo: 'endereco', valor: valorDe(c), rotulo: `${c.usuario ? 'Usuário' : 'Endereço'}: ${c.nome}`, dica: 'Sem endereço', fixo: c.usuario ? '@' : '', previa: c.grupo === 'redes' }) },
      { fim: true, html: `<span class="can-acoes">${c.fixo ? '' : tirar(`Remover ${c.nome}`, { tirar: c.id })}${c.extra ? acao('Painel', { href: c.extra.url, novaAba: true }) : ''}${c.url ? acao('Abrir', { href: c.url, novaAba: true }) : ''}</span>` },
    ] });

  function linhaNova(g, redes) {
    const n = novo[g], livre = g === 'sites' || n.rede === 'outra';
    const opcoes = [['', 'Nova rede'], ...Object.keys(REDES).filter((k) => !redes.some((r) => r.k === k)).map((k) => [k, REDES[k].nome]), ['outra', 'Outra…']];
    return { nova: true, dados: { novo: g }, celulas: [
      { html: livre ? campoLinha({ campo: 'nome', valor: n.nome, rotulo: 'Nome', dica: g === 'sites' ? 'Novo site' : 'Nome da rede', max: 40 }) : seletorLinha({ campo: 'rede', valor: n.rede, opcoes, rotulo: 'Rede' }) },
      { apoio: true, html: campoLinha({ campo: 'descricao', valor: n.descricao, rotulo: 'O que é', dica: 'O que é', max: 120 }) },
      { html: campoLinha({ campo: 'endereco', valor: n.endereco, rotulo: livre ? 'Endereço' : 'Usuário', dica: livre ? 'Endereço' : 'usuário, ou cole o link', fixo: livre ? '' : '@', previa: !livre }) },
      { fim: true, html: acao('Adicionar', { dados: { adicionar: g } }) },
    ] };
  }

  // redesenha sem perder o campo em que se está escrevendo
  function desenhar() {
    if (!raiz?.isConnected) return;
    const a = raiz.contains(document.activeElement) ? document.activeElement : null;
    const dono = a?.closest('[data-canal], [data-novo]');
    const foco = a?.dataset.campo && dono && { onde: dono.dataset.canal ? `[data-canal="${dono.dataset.canal}"]` : `[data-novo="${dono.dataset.novo}"]`, campo: a.dataset.campo, valor: a.value, em: a.selectionStart };
    const { sites, redes } = canais();
    const caixa = (g, titulo, itens, coluna) => secao({ titulo, n: itens.filter((c) => !saindo.has(c.id)).length, corpo: bandeja(lista({ empilha: true, colunas: COLUNAS,
      regua: [{ texto: 'Canal' }, { texto: 'O que é' }, { texto: coluna }, { texto: '' }], linhas: [...itens.map(linha), linhaNova(g, redes)] })) });
    pausado = true;
    raiz.innerHTML = cabecalho('Canais') + caixa('sites', 'Sites', sites, 'Endereço') + caixa('redes', 'Redes e publicações', redes, 'Usuário');
    pausado = false;
    const el = foco && raiz.querySelector(`${foco.onde} [data-campo="${foco.campo}"]`);
    if (el) { if (el.matches('input')) el.value = foco.valor; el.focus(); if (foco.em != null) el.setSelectionRange?.(foco.em, foco.em); }
  }
  let pausado = false; // trocar o HTML tira o foco do campo: isso não é "sair do campo"

  // ---- gravação: uma por vez, sempre sobre a versão mais nova do odisse.json
  let fila = Promise.resolve();
  const naFila = (f) => (fila = fila.then(f, f));
  const gravarMarca = (mudar, remover) => naFila(async () => {
    for (let vez = 0; ; vez += 1) {
      const m = await api('/api/marca');
      if (m.status !== 200) throw new Error(m.error || 'Sem acesso à marca. Tente de novo.');
      mudar?.(m.dados);
      const r = await api('/api/marca', { method: 'PUT', body: JSON.stringify({ dados: m.dados, sha: m.sha, remover }) });
      if (r.status === 409 && vez < 2) continue;
      if (r.status !== 200) throw new Error(r.status === 409 ? 'A marca mudou enquanto salvava. Tente de novo.' : r.error || 'Não foi possível salvar.');
      return gravarOdisse(r.dados);
    }
  });
  // sem texto, a descrição editada sai e volta a padrão
  const gravarDescricao = (chave, descricao) => naFila(async () => {
    const t = textos.find((x) => x.chave === chave);
    if (!t && !descricao) return;
    const r = !descricao ? await api(`/api/v1/ferramentas-textos/${t.id}/arquivar`, { method: 'POST', body: JSON.stringify({ versao: t.versao }) })
      : t ? await api(`/api/v1/ferramentas-textos/${t.id}`, { method: 'PATCH', body: JSON.stringify({ versao: t.versao, descricao }) })
        : await api('/api/v1/ferramentas-textos', { method: 'POST', body: JSON.stringify({ chave, descricao }) });
    if (r.status >= 400) throw new Error(r.error || r.erro || 'Não foi possível salvar a descrição.');
    textos = [...textos.filter((x) => x.chave !== chave), ...(descricao ? [r.registro] : [])];
    gravarCopia(COPIA, textos); aplicarTextos(lerMapa(), textos);
  });
  const motivo = (e) => (e instanceof TypeError ? 'Sem conexão com o servidor do Universo.' : e.message);
  const campoDe = (id, campo) => raiz.querySelector(`[data-canal="${id}"] [data-campo="${campo}"]`);

  async function salvar(input) {
    const id = input.closest('[data-canal]').dataset.canal, campo = input.dataset.campo, c = achar(id);
    if (!c || saindo.has(id)) return;
    const escrito = input.value.replace(/\s+/g, ' ').trim();
    if (escrito === (campo === 'descricao' ? c.descricao : valorDe(c))) { input.value = escrito; erroLinha(input); return; }
    let gravar;
    if (campo === 'descricao') gravar = () => gravarDescricao(id, escrito);
    else {
      const r = lerEndereco(c.grupo === 'redes' ? c.k : '', escrito);
      if (r.erro) { erroLinha(input, r.erro); return; }
      if (curto(r.url) === curto(c.url)) { input.value = valorDe(c); erroLinha(input); return; }
      gravar = () => gravarMarca((d) => { d[c.grupo][c.k] = r.url; });
    }
    erroLinha(input);
    try { await gravar(); } catch (e) { const el = campoDe(id, campo); if (el) { el.value = escrito; erroLinha(el, motivo(e)); } else toque(motivo(e)); return; }
    // a linha se refaz (Abrir aponta para o endereço novo), a não ser que outro erro esteja à mostra
    if (raiz.querySelector('.ui-edita__erro')) { const el = campoDe(id, campo); if (el && el !== document.activeElement) el.value = campo === 'descricao' ? achar(id).descricao : valorDe(achar(id)); const ab = raiz.querySelector(`[data-canal="${id}"] .can-acoes a:last-child`); if (ab) ab.href = achar(id).url; } else desenhar();
    toque('Salvo');
  }

  async function adicionar(g) {
    const n = novo[g], linhaEl = raiz.querySelector(`[data-novo="${g}"]`), campo = (c) => linhaEl.querySelector(`[data-campo="${c}"]`);
    const recusar = (c, texto) => { erroLinha(campo(c), texto); campo(c).focus(); };
    const livre = g === 'sites' || n.rede === 'outra', d = lerOdisse() || {};
    if (!livre) colado(campo('endereco'));
    if (linhaEl.querySelector('.is-erro [data-campo="endereco"]')) return campo('endereco').focus();
    if (!livre && !n.rede) return recusar('rede', 'Escolha a rede.');
    const k = livre ? chaveDe(n.nome) : n.rede;
    if (livre && !n.nome.trim()) return recusar('nome', 'Dê um nome.');
    if (livre && !k) return recusar('nome', 'Use ao menos uma letra.');
    const { sites, redes } = canais(), igual = (c) => c.k === k || c.nome.toLowerCase() === n.nome.trim().toLowerCase();
    if (livre && ([...sites, ...redes].some(igual) || (g === 'redes' && Object.hasOwn(REDES, k)))) return recusar('nome', g === 'redes' && Object.hasOwn(REDES, k) && !d.redes?.[k] ? `Escolha ${REDES[k].nome} na lista.` : 'Já existe um canal com este nome.');
    const r = lerEndereco(livre ? '' : k, n.endereco);
    if (r.erro) return recusar('endereco', r.erro);
    const b = linhaEl.querySelector('[data-adicionar]'); b.disabled = true; b.textContent = 'Salvando…';
    const descricao = n.descricao.replace(/\s+/g, ' ').trim(), nomeNovo = n.nome.trim();
    try {
      await gravarMarca((x) => { x[g] = { ...x[g], [k]: r.url }; if (livre) x.nomes_canais = { ...x.nomes_canais, [k]: nomeNovo }; });
    } catch (e) { desenhar(); const el = raiz.querySelector(`[data-novo="${g}"] [data-campo="endereco"]`); if (el) erroLinha(el, motivo(e)); return; }
    novo[g] = vazia();
    document.activeElement?.closest?.('[data-novo]') && document.activeElement.blur();
    let aviso = 'Adicionado';
    if (descricao) try { await gravarDescricao((g === 'sites' ? 'site-' : 'rede-') + k, descricao); } catch { aviso = 'Adicionado, mas a descrição não foi salva'; }
    desenhar(); toque(aviso);
  }

  function remover(id) {
    const c = achar(id);
    if (!c || c.fixo || saindo.has(id)) return;
    saindo.set(id, setTimeout(async () => {
      try { await gravarMarca(null, [`${c.grupo}.${c.k}`]); toque(`${c.nome} removido`); } catch (e) { toque(motivo(e)); }
      saindo.delete(id); desenhar();
    }, ESPERA));
    desenhar();
  }

  // ---- edição
  function previa(input) { // o endereço que se forma, ao lado do campo
    const el = input.parentElement.querySelector('[data-previa]');
    if (!el) return;
    const n = input.closest('[data-novo]'), rede = n ? novo.redes.rede : achar(input.closest('[data-canal]').dataset.canal)?.k;
    const r = rede && input.value.trim() ? lerEndereco(rede, input.value) : {};
    el.textContent = r.url && usuarioDe(rede, r.url) ? curto(r.url) : '';
  }
  // link colado na linha de adicionar: a rede se escolhe sozinha e fica só o usuário
  function colado(el) {
    const n = novo.redes, k = n.rede === 'outra' ? '' : reconhecer(el.value);
    if (!k) return;
    if (Object.hasOwn(lerOdisse()?.redes || {}, k)) { erroLinha(el, `${REDES[k].nome} já está na lista.`); return; }
    n.rede = k; raiz.querySelector('[data-novo="redes"] select').value = k;
    const u = usuarioDe(k, lerEndereco(k, el.value).url);
    if (u) n.endereco = el.value = u;
  }
  function escrever(ev) {
    const el = ev.target, g = el.closest('[data-novo]')?.dataset.novo, campo = el.dataset.campo;
    if (!campo) return;
    erroLinha(el);
    if (g) {
      const n = novo[g]; n[campo] = el.value;
      if (campo === 'rede') {
        desenhar();
        const linhaEl = raiz.querySelector('[data-novo="redes"]');
        linhaEl.querySelector(`[data-campo="${n.rede === 'outra' ? 'nome' : 'endereco'}"]`).focus();
        return;
      }
      if (g === 'redes' && campo === 'endereco' && ev.inputType !== 'insertText') colado(el); // digitando, só ao sair do campo ou no Enter
    }
    if (campo === 'endereco') previa(el);
  }

  function ligar(alvo) {
    raiz = alvo;
    desenhar();
    raiz.addEventListener('input', escrever);
    raiz.addEventListener('focusin', (ev) => { if (ev.target.dataset.campo === 'endereco') previa(ev.target); });
    raiz.addEventListener('focusout', (ev) => { 
      if (pausado) return;
      if (ev.target.matches('[data-canal] input')) salvar(ev.target);
      else if (ev.target.matches('[data-novo="redes"] [data-campo="endereco"]')) colado(ev.target);
    });
    raiz.addEventListener('keydown', (ev) => {
      const el = ev.target, g = el.closest('[data-novo]')?.dataset.novo;
      if (!el.matches('input[data-campo]')) return;
      if (ev.key === 'Enter') { ev.preventDefault(); if (g) adicionar(g); else el.blur(); }
      if (ev.key === 'Escape') {
        if (g) { novo[g] = vazia(); el.blur(); desenhar(); return; }
        const c = achar(el.closest('[data-canal]').dataset.canal);
        el.value = el.dataset.campo === 'descricao' ? c.descricao : valorDe(c); erroLinha(el); el.blur();
      }
    });
    raiz.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (b?.dataset.adicionar) adicionar(b.dataset.adicionar);
      else if (b?.dataset.tirar) remover(b.dataset.tirar);
      else if (b?.dataset.desfazer) { clearTimeout(saindo.get(b.dataset.desfazer)); saindo.delete(b.dataset.desfazer); desenhar(); }
    });
    // confere por baixo, direto do repositório (a cópia e o Pages podem atrasar) e só redesenha se algo mudou
    naFila(async () => {
      const m = await api('/api/marca');
      if (m.status !== 200 || JSON.stringify(m.dados) === JSON.stringify(lerOdisse())) return;
      gravarOdisse(m.dados); desenhar();
    }).catch(() => {});
    api('/api/v1/ferramentas-textos?limite=200').then((r) => {
      if (r.status !== 200 || !Array.isArray(r.itens) || JSON.stringify(r.itens) === JSON.stringify(textos)) return;
      textos = r.itens; gravarCopia(COPIA, textos); desenhar();
    }).catch(() => {});
  }

  return { ligar };
}
