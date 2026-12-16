// A quem o caderno se destina: ligar a um contato que já está no funil, ou criar o contato (e a oportunidade) dali mesmo.
// Nada é criado até confirmar. As regras estão no servidor (worker/dados/cadernos.js).

import { icone, segmentado, acao } from '../base/v2/componentes.js';

export const ETAPAS = { lead: 'Lead', contato: 'Contato', briefing: 'Briefing', proposta: 'Proposta', negociacao: 'Negociação', ganha: 'Ganha', perdida: 'Perdida' };
// 5583999991234 → (83) 99999-1234; número de fora do Brasil fica como está
const fone = (t) => { const d = String(t || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''), m = /^(\d{2})(\d{4,5})(\d{4})$/.exec(d); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : t || ''; };
const meio = (p) => fone(p.whatsapp || p.telefone) || p.email;
const uma = (t) => String(t || '').replace(/\s+/g, ' ').trim();

// G = o gravador do caderno · titulo() = o do caderno · aoLigar(pessoa) quando a ligação muda
export function criarFunil({ esc, api, G, titulo, aoLigar, toque }) {
  let caixa = null, S = null, tela = 'inicio', achados = null, dup = null, escolhida = null, erro = '', cria = 'oportunidade', t = null, vez = 0;
  let N = { nome: '', empresa: '', whatsapp: '', email: '', opo: '' };
  const contato = () => { if (S) return S.contato; try { const c = G.reg.contato; return typeof c === 'string' ? JSON.parse(c) : c || null; } catch { return null; } };
  const nomeOpo = (nome) => [uma(nome), uma(titulo())].filter(Boolean).join(' · ');
  const linkOpo = (o) => `<a class="ui-link" href="/vendas/crm.html#${esc(o.id)}" target="_blank" rel="noopener">${esc(o.titulo)}</a>`;
  const linkPes = (p) => `<a class="ui-link" href="/vendas/contatos.html#${esc(p.id)}" target="_blank" rel="noopener">${esc(p.nome)}</a>`;
  const sub = (...x) => { const s = x.filter(Boolean).map(esc).join(' · '); return s ? `<small>${s}</small>` : ''; };
  const ler = async (pessoa) => { const r = await api(`/api/v1/cadernos/${G.reg.id}/funil${pessoa ? `?pessoa=${encodeURIComponent(pessoa)}` : ''}`); if (r.status !== 200) throw new Error(r.erro || 'sem conexão'); return r; };
  const campo = (k, rot, attrs = '') => `<label class="em-campo">${rot}<input data-fu="${k}" autocomplete="off" value="${esc(N[k])}" ${attrs}></label>`;
  const voltar = '<button type="button" class="em-fraco" data-fa="voltar">Voltar</button>';
  const oQue = (nome) => `<div class="fu-cria">${segmentado([{ id: 'oportunidade', rotulo: nome }, { id: 'contato', rotulo: 'Só contato' }], cria, 'funil-cria', 'O que criar')}</div>${cria === 'oportunidade' ? campo('opo', 'Título da oportunidade', 'maxlength="160"') : ''}`;

  function telas() {
    const c = contato();
    if (S?.pessoa && tela === 'inicio') return `<div class="fu-quem">${linkPes(S.pessoa)}${sub(S.pessoa.organizacao, meio(S.pessoa))}</div>
      ${S.oportunidade ? `<div class="fu-quem">${linkOpo(S.oportunidade)}${sub(`Oportunidade · ${ETAPAS[S.oportunidade.etapa_funil] || S.oportunidade.etapa_funil}`)}</div>` : '<button type="button" class="em-fraco" data-fa="com-opo">Ligar ou abrir oportunidade</button>'}
      <button type="button" class="em-fraco" data-fa="desligar">Desligar do contato</button>`;
    if (tela === 'nova') return `${c ? '<p class="ap-dica">Dados do Radar. Confira antes de criar.</p>' : ''}${campo('nome', 'Nome', 'maxlength="160"')}${campo('empresa', c ? 'Imobiliária' : 'Organização', 'placeholder="Opcional" maxlength="160"')}
      ${campo('whatsapp', 'WhatsApp', 'type="tel" placeholder="(83) 99999-9999"')}${campo('email', 'E-mail', 'type="email" placeholder="Opcional"')}${oQue('Com oportunidade')}
      ${dup ? `<div class="ap-abre"><b>Já existe no funil</b>${dup.map((p) => `<button type="button" class="ap-pessoa" data-usar="${esc(p.id)}"><span>${esc(p.nome)}</span><small>${esc(meio(p) || '')}</small></button>`).join('')}<button type="button" class="em-fraco" data-fa="criar-mesmo">É outra pessoa: criar assim mesmo</button></div>` : ''}
      <div class="fu-acoes">${voltar}${acao('Criar no funil', { principal: true, dados: { fa: 'criar' } })}</div>`;
    if (tela === 'pessoa') return `<div class="fu-quem">${linkPes(escolhida.pessoa)}${sub(escolhida.pessoa.organizacao, meio(escolhida.pessoa))}</div>
      ${escolhida.abertas.length ? `<p class="ap-dica">Ligar a uma oportunidade aberta:</p>${escolhida.abertas.map((o) => `<button type="button" class="ap-pessoa" data-opo="${esc(o.id)}"><span>${esc(o.titulo)}</span><small>${esc(ETAPAS[o.etapa_funil] || o.etapa_funil)}</small></button>`).join('')}<p class="ap-dica">Ou:</p>` : ''}
      ${oQue('Nova oportunidade')}<div class="fu-acoes">${voltar}${acao('Ligar', { principal: true, dados: { fa: 'ligar' } })}</div>`;
    return `${c ? `<div class="ap-abre"><b>Do Radar</b><div class="fu-quem"><span>${esc(c.nome)}</span>${sub(c.empresa, meio(c), (c.regioes || []).join(', '))}</div>
        ${S?.parecida ? `<button type="button" class="ap-pessoa" data-usar="${esc(S.parecida.id)}"><span>${esc(S.parecida.nome)}</span><small>já está no funil</small></button>` : ''}${acao('Levar ao funil', { dados: { fa: 'radar' } })}</div>` : ''}
      <label class="em-busca" style="width:100%">${icone('busca', 14, 1.8)}<input type="search" data-fu-busca placeholder="Buscar contato no funil" aria-label="Buscar contato no funil"></label>
      <div data-achados>${listaAchados()}</div>${c ? '' : '<button type="button" class="em-botao" data-fa="nova">Novo contato</button>'}`;
  }
  const listaAchados = () => (!achados ? '' : achados.length ? achados.map((p) => `<button type="button" class="ap-pessoa" data-usar="${esc(p.id)}"><span>${esc(p.titulo)}</span></button>`).join('') : '<p class="ap-dica">Ninguém com esse nome.</p>');
  function desenhar() {
    if (!caixa?.isConnected) return;
    const a = caixa.contains(document.activeElement) ? document.activeElement.dataset.fu : null;
    caixa.innerHTML = telas() + (erro ? `<p class="fu-erro" role="alert">${esc(erro)}</p>` : '');
    if (a) caixa.querySelector(`[data-fu="${a}"]`)?.focus();
  }
  const ir = (x) => { tela = x; erro = ''; dup = null; desenhar(); };
  async function gravar(corpo) {
    await G.garantir();
    const r = await api(`/api/v1/cadernos/${G.reg.id}/funil`, { method: 'POST', body: JSON.stringify({ versao: G.reg.versao, ...corpo }) });
    if (r.status === 409 && r.erro === 'possivel_duplicado') { dup = r.candidatos.map((x) => x.registro); desenhar(); return; }
    if (r.status !== 200) throw new Error(r.erro === 'conflito' ? 'O caderno mudou em outro lugar. Recarregue a página.' : r.erro || 'sem conexão');
    G.trocar(r.registro); S = r; N.nome = ''; achados = null; escolhida = null; ir('inicio'); aoLigar(r.pessoa); toque(r.oportunidade ? 'Ligado ao funil' : 'Contato ligado');
  }
  const opo = () => (cria === 'oportunidade' ? { titulo: N.opo } : null);
  const criar = (confirmar_novo) => gravar({ nova: { nome: N.nome, empresa: N.empresa, whatsapp: N.whatsapp, email: N.email, instagram: contato()?.instagram || null }, oportunidade: opo(), confirmar_novo });
  async function escolher(id) { await G.garantir(); escolhida = await ler(id); N.opo = nomeOpo(escolhida.pessoa.nome); cria = escolhida.abertas.length ? 'contato' : 'oportunidade'; ir('pessoa'); }
  const faz = {
    voltar: () => ir('inicio'),
    nova: () => { N = { nome: '', empresa: '', whatsapp: '', email: '', opo: '' }; cria = 'oportunidade'; ir('nova'); caixa.querySelector('[data-fu="nome"]').focus(); },
    radar: () => { const c = contato(); N = { nome: c.nome || '', empresa: c.empresa && c.empresa !== c.nome ? c.empresa : '', whatsapp: fone(c.whatsapp || c.telefone), email: c.email || '', opo: nomeOpo(c.nome) }; cria = 'oportunidade'; ir('nova'); },
    criar: () => criar(false), 'criar-mesmo': () => criar(true),
    ligar: () => gravar({ pessoa_id: escolhida.pessoa.id, oportunidade: opo() }),
    'com-opo': () => escolher(S.pessoa.id),
    async desligar() { if (!confirm('Desligar o caderno deste contato?\n\nO contato e a oportunidade continuam no funil.')) return; await G.mandar({ pessoa_id: null, oportunidade_id: null }); S = null; ir('inicio'); aoLigar(null); },
  };
  return {
    // põe o bloco na tela; o que já foi lido aparece na hora
    por(el) {
      caixa = el; desenhar();
      el.addEventListener('input', (ev) => {
        const k = ev.target.dataset.fu;
        if (k) { N[k] = ev.target.value; if (k === 'nome' && !N._opo) { N.opo = nomeOpo(N.nome); const i = el.querySelector('[data-fu="opo"]'); if (i) i.value = N.opo; } if (k === 'opo') N._opo = true; }
        if (ev.target.matches('[data-fu-busca]')) {
          clearTimeout(t); const q = ev.target.value.trim(), minha = ++vez;
          t = setTimeout(async () => { const r = q.length < 2 ? null : await api(`/api/v1/busca?tabela=pessoas&q=${encodeURIComponent(q)}`).catch(() => ({})); if (minha !== vez) return; achados = r ? r.itens?.slice(0, 8) || [] : null; const a = el.querySelector('[data-achados]'); if (a) a.innerHTML = listaAchados(); }, 250);
        }
        ev.stopPropagation(); // não é campo do caderno
      });
      el.addEventListener('click', async (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        if (b.dataset.segmentado === 'funil-cria') { ev.stopPropagation(); cria = b.dataset.valor; return desenhar(); }
        const f = faz[b.dataset.fa], u = b.dataset.usar, o = b.dataset.opo; if (!f && !u && !o) return;
        ev.stopPropagation(); b.disabled = true; erro = '';
        try { if (u) await escolher(u); else if (o) await gravar({ pessoa_id: escolhida.pessoa.id, oportunidade: o }); else await f(); } catch (e) { erro = e.message; desenhar(); }
        b.disabled = false;
      });
    },
    async ler() { if (!G.reg.id || G.reg.roteiro || !(G.reg.pessoa_id || G.reg.contato)) return; try { S = await ler(); if (tela === 'inicio') desenhar(); } catch { /* sem conexão: fica a busca */ } },
  };
}
