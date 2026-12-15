// O Estúdio › Empresa (#/empresa): dados da empresa para contratos e documentos, e os textos de
// apresentação do escritório em três tamanhos (curto, médio, longo), em português e inglês.
//
// Onde mora: banco do Universo (tabela `empresa`, registro emp_odisse, migração 0018) — é daí que o contrato lê.
// Ao salvar, a parte pública (nome, contato, endereço, textos) é copiada para o odisse.json da Marca, que o site
// e as ferramentas continuam lendo; razão social, CNPJ e demais dados jurídicos ficam só no banco.
// Desenho: blocos partidos (seção, bandeja, cartões) e a barra de salvar presa à base.
// Apresentação (0040): a foto do estúdio e os textos. O site lê a foto em empresa/publica; enviar grava na hora.
// Constituição e registros (0021): os dados jurídicos e, embaixo, os documentos de constituição e do CAU
// da PJ; a caixa Contato e sede leva os documentos da sede. Os documentos gravam sozinhos (Gaveta, assets/credenciais.js);
// os campos, pela Barra de salvar.
// Dados bancários (0027): banco, agência, conta e PIX para o pagamento dos contratos. Só no banco do Universo
// (fora da cópia pública; marketing e site não enxergam). Enquanto faltar algum, o Bloco mostra o aviso "a preencher".

import { lerCopia, gravarCopia, imagemGuardada, guardarImagem } from './memoria.js';
import { reduzir, sha256 } from './equipe.js';
import { cabecalho, secao, bandeja } from '../base/v2/componentes.js';

const SITE_API = 'https://site-odisse.reservaprojectbasework.workers.dev';

const ID = 'emp_odisse';
const COPIA = 'empresa';
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const TAMANHOS = [
  ['curto', 'Curto', 200, 'Bio de rede social, cabeçalho de proposta, cartão de visita'],
  ['medio', 'Médio', 900, 'Apresentação na proposta, ficha técnica'],
  ['longo', 'Longo', 4000, 'Página Sobre do site, portfólio'],
];
const CAMPOS = ['nome', 'nome_completo', 'nome_completo_en', 'razao_social', 'cnpj', 'inscricao_municipal', 'registro_cau', 'fundacao',
  'inscricao_estadual', 'capital_social', 'responsavel_tecnico_id',
  'email', 'telefone', 'whatsapp', 'logradouro', 'bairro', 'cidade', 'uf', 'cep', 'caixa_postal',
  'banco', 'agencia', 'conta', 'pix',
  ...TAMANHOS.flatMap(([k]) => ['texto_' + k, 'texto_' + k + '_en'])];
// o que vai para a cópia pública (odisse.json)
const PUBLICOS = new Set(['nome', 'nome_completo', 'nome_completo_en', 'email', 'telefone', 'whatsapp', 'logradouro', 'bairro', 'cidade', 'uf', 'cep',
  'caixa_postal', ...TAMANHOS.flatMap(([k]) => ['texto_' + k, 'texto_' + k + '_en'])]);

// capital social: digitado em reais, guardado em centavos
const reais = (c) => (c == null ? '' : (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const centavos = (t) => {
  const s = String(t || '').replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
  if (!s) return null;
  const n = Math.round(Number(s) * 100);
  return Number.isFinite(n) ? n : null;
};
const BANCARIOS = [['banco', 'banco'], ['agencia', 'agência'], ['conta', 'conta'], ['pix', 'chave PIX']];
const faltamBancarios = (d) => BANCARIOS.filter(([k]) => !d?.[k]).map(([, r]) => r);
const valorDe = (k, bruto) => (k === 'capital_social' ? centavos(bruto) : (String(bruto ?? '').trim() || null));

export function criarEmpresa({ esc, api, apiBinario, toque, lerOdisse, gravarOdisse, cred }) {
  let reg = null;          // registro como está no servidor
  let sujo = new Set();    // campos mudados e ainda não salvos
  window.addEventListener('beforeunload', (ev) => { if (sujo.size && location.hash.startsWith('#/empresa')) { ev.preventDefault(); ev.returnValue = ''; } });

  const campo = (k, rotulo, extra = {}) => {
    const v = reg?.[k] ?? '';
    if (extra.lista) return `<label class="u-campo"><span>${rotulo}</span><select name="${k}"><option value="">—</option>
      ${extra.lista.map((o) => `<option${v === o ? ' selected' : ''}>${o}</option>`).join('')}</select></label>`;
    return `<label class="u-campo"><span>${rotulo}</span><input name="${k}" value="${esc(v)}"${extra.tipo ? ` type="${extra.tipo}"` : ''}${extra.ph ? ` placeholder="${esc(extra.ph)}"` : ''}>
      ${extra.dica ? `<small>${extra.dica}</small>` : ''}</label>`;
  };
  const texto = (k, max, en) => {
    const nome = 'texto_' + k + (en ? '_en' : '');
    const v = reg?.[nome] ?? '';
    return `<label class="u-campo"><span class="emp-lingua">${en ? 'Inglês' : 'Português'}<small data-conta="${nome}">${v.length} / ${max}</small></span>
      <textarea name="${nome}" rows="${{ curto: 2, medio: 6, longo: 12 }[k]}" maxlength="${max}"${en ? ' placeholder="Sem tradução"' : ''}>${esc(v)}</textarea></label>`;
  };

  // ---- foto do estúdio: a página Sobre do site. Sem foto aqui, mostra a que está no site, para trazer.
  async function mostrarFoto(raiz) {
    const q = raiz.querySelector('[data-foto-estudio]'), trazer = raiz.querySelector('[data-acao="foto-site"]');
    if (reg.foto_id) {
      const u = await imagemGuardada(`foto-${reg.foto_id}-m`, () => apiBinario(`/api/v1/empresa/${ID}/foto?variante=m&f=${reg.foto_id}`));
      if (u && q.isConnected) q.style.backgroundImage = `url("${u}")`;
      return;
    }
    const f = await fotoDoSite().catch(() => null);
    if (!f || !q.isConnected) return;
    q.style.backgroundImage = `url("${f}-m")`; trazer.hidden = false;
  }
  async function fotoDoSite() {
    const d = await (await fetch(SITE_API + '/api/paginas/sobre')).json();
    return d.foto?.ref ? `${SITE_API}/img/${d.foto.ref}` : null;
  }
  async function enviarFoto(raiz, arquivo) {
    const est = raiz.querySelector('[data-foto-estado]');
    est.textContent = 'Enviando…';
    try {
      const bmp = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
      const vs = { g: await reduzir(bmp, 2400), m: await reduzir(bmp, 1200), s: await reduzir(bmp, 960) };
      bmp.close?.();
      let r = await api('/api/v1/arquivos', { method: 'POST', body: JSON.stringify({ dono_id: ID, nome_original: arquivo.name || 'estudio.jpg',
        tipo_mime: vs.g.blob.type, categoria: 'imagem', sha256: await sha256(vs.g.blob), largura: vs.g.w, altura: vs.g.h, direitos: 'livre', texto_alternativo: 'Estúdio Odisse' }) });
      let arq = r.registro?.id; // 409: a mesma foto já está no acervo
      if (r.status >= 400 && !(r.status === 409 && arq)) throw new Error(r.erro || r.status);
      if (r.status !== 409) for (const [v, x] of Object.entries(vs)) {
        const e = await apiBinario(`/api/v1/arquivos/${arq}/conteudo?variante=${v}`, { method: 'PUT', body: x.blob, headers: { 'Content-Type': x.blob.type } });
        if (!e.ok) throw new Error('envio da imagem: ' + e.status);
      }
      r = await api(`/api/v1/empresa/${ID}`, { method: 'PATCH', body: JSON.stringify({ versao: reg.versao, foto_id: arq }) });
      if (r.status >= 400) throw new Error(r.erro || r.status);
      reg = { ...reg, foto_id: r.registro.foto_id, versao: r.registro.versao, atualizado_em: r.registro.atualizado_em };
      gravarCopia(COPIA, r.registro);
      guardarImagem(`foto-${reg.foto_id}-m`, vs.m.blob);
      est.textContent = ''; raiz.querySelector('[data-acao="foto-site"]').hidden = true;
      raiz.querySelector('[data-foto-rot]').textContent = 'Trocar foto';
      mostrarFoto(raiz); toque('Foto salva. O site atualiza em 1 a 2 minutos');
    } catch (e) { est.textContent = 'Não foi possível enviar: ' + e.message; }
  }

  // qualificação da contratada, no formato da prévia "Como sai no contrato" da Equipe
  function qualificacao(d) {
    const falta = (x, rot) => x || `[${rot}]`;
    const sede = [d.logradouro, d.bairro, d.cidade && d.uf ? `${d.cidade}/${d.uf}` : d.cidade].filter(Boolean).join(', ');
    return `${falta(d.razao_social || d.nome_completo, 'razão social')}, pessoa jurídica de direito privado, inscrita no CNPJ sob o nº `
      + `${falta(d.cnpj, 'CNPJ')}${d.registro_cau ? `, registrada no CAU sob o nº ${d.registro_cau}` : ''}, com sede na ${falta(sede, 'endereço')}`
      + `${d.cep ? `, CEP ${d.cep}` : ''}, neste ato representada por seu sócio [quem assina o contrato].`;
  }

  // responsável técnico: quem tem registro no conselho (lido do quadro das Credenciais)
  function opcoesRT() {
    const eq = (cred?.lerQuadro()?.equipe || []).filter((e) => e.registro || e.id === reg?.responsavel_tecnico_id);
    const atual = reg?.responsavel_tecnico_id;
    const lista = eq.length || !atual ? eq : [{ id: atual, nome: 'pessoa da equipe' }];
    return '<option value="">—</option>' + lista.map((e) => `<option value="${esc(e.id)}"${e.id === atual ? ' selected' : ''}>${esc(e.nome)}</option>`).join('');
  }

  function ler(raiz) {
    const f = raiz.querySelector('form');
    const d = { ...reg };
    for (const k of CAMPOS) if (f.elements[k]) d[k] = valorDe(k, f.elements[k].value);
    return d;
  }

  function desenhar(raiz) {
    const cartao = (html, classe = '') => `<div class="ui-cartao pf-dentro${classe ? ' ' + classe : ''}">${html}</div>`;
    const caixa = (titulo, onde, cartoes, n = null) => secao({ titulo, n, lado: onde, corpo: bandeja(`<div class="pf-pilha">${cartoes}</div>`, { cartao: false }) });
    const NO_SITE = '<span class="ui-quando">Aparece no site</span>', INTERNO = '<span class="ui-quando">Só no Universo</span>';
    const docs = (id) => cartao(`<span class="u-rotulo">Documentos</span><div data-docs="${id}"></div>`);
    raiz.innerHTML = `${cabecalho('Empresa', reg.atualizado_em ? 'Atualizado em ' + esc(new Date(reg.atualizado_em).toLocaleDateString('pt-BR')) : '')}
      <form autocomplete="off" novalidate>
        ${secao({ titulo: 'Apresentação',
          corpo: bandeja(`<div class="emp-apres">
            ${cartao(`<div class="emp-foto" data-foto-estudio role="img" aria-label="Foto do estúdio"></div>
              <div class="pf-acoes"><label class="ui-acao eq-arquivo"><span data-foto-rot>${reg.foto_id ? 'Trocar foto' : 'Enviar foto'}</span><input type="file" accept="image/*" data-arquivo="foto"></label>
                <button type="button" class="ui-acao" data-acao="foto-site" hidden>Usar a do site</button></div>
              <small class="u-apoio" data-foto-estado></small>`)}
            ${cartao(TAMANHOS.map(([k, rotulo, max, uso]) => `<div class="emp-tamanho"><div class="emp-tamanho__cab"><span class="u-rotulo">${rotulo}</span><span class="u-apoio">${uso}</span></div>
              ${texto(k, max, false)}${texto(k, max, true)}</div>`).join(''))}</div>`, { cartao: false }) })}
        ${caixa('Nome e contato', NO_SITE, cartao(`<div class="pf-tres">${campo('nome', 'Nome curto')}${campo('nome_completo', 'Nome completo')}${campo('nome_completo_en', 'Nome completo em inglês')}
          ${campo('email', 'E-mail', { tipo: 'email' })}${campo('telefone', 'Telefone', { tipo: 'tel' })}${campo('whatsapp', 'WhatsApp', { tipo: 'tel' })}</div>`))}
        ${caixa('Sede', NO_SITE, cartao(`<div class="pf-sede">${campo('logradouro', 'Logradouro, número e sala')}${campo('bairro', 'Bairro')}${campo('cidade', 'Cidade')}
          ${campo('uf', 'UF', { lista: UFS })}${campo('cep', 'CEP')}${campo('caixa_postal', 'Caixa postal')}</div>`) + docs('sede'))}
        ${caixa('Constituição e registros', INTERNO, `<div class="pf-contrato">${cartao(`<div class="pf-duas">${campo('razao_social', 'Razão social')}${campo('cnpj', 'CNPJ', { ph: '00.000.000/0000-00' })}
          ${campo('fundacao', 'Fundação', { ph: 'AAAA' })}<label class="u-campo"><span>Capital social (R$)</span><input name="capital_social" inputmode="decimal" value="${esc(reais(reg.capital_social))}" placeholder="0,00"></label>
          ${campo('inscricao_municipal', 'Inscrição municipal')}${campo('inscricao_estadual', 'Inscrição estadual')}
          ${campo('registro_cau', 'Registro no CAU')}<label class="u-campo"><span>Responsável técnico</span><select name="responsavel_tecnico_id" data-rt>${opcoesRT()}</select></label></div>`)}
          ${cartao('<span class="u-rotulo">No contrato</span><p class="emp-qualif" data-qualif></p>', 'is-previa')}</div>` + docs('constituicao'))}
        ${caixa('Dados bancários', `<span data-falta-banco></span>${INTERNO}`, `<div class="pf-contrato">${cartao(`<div class="pf-duas">${campo('banco', 'Banco', { ph: 'BS2 – 218' })}${campo('agencia', 'Agência')}
          ${campo('conta', 'Conta corrente', { ph: '000000-0' })}${campo('pix', 'Chave PIX')}</div>`)}
          ${cartao('<span class="u-rotulo">No contrato</span><p class="emp-qualif" data-banco></p>', 'is-previa')}</div>`)}

        <div class="barra-salvar" data-barra hidden><span class="u-apoio" data-conta-mud></span><div data-msg></div>
          <button type="button" class="u-botao" data-acao="descartar">Descartar</button>
          <button type="submit" class="u-botao forte">Salvar</button></div>
      </form>`;
    mostrarFoto(raiz);
    const f = raiz.querySelector('form');
    const atualizar = () => {
      const d = ler(raiz);
      raiz.querySelector('[data-qualif]').textContent = qualificacao(d);
      const faltam = faltamBancarios(d);
      raiz.querySelector('[data-falta-banco]').innerHTML = faltam.length ? `<span class="ui-quando is-atencao">Falta ${esc(faltam.join(', '))}</span>` : '';
      raiz.querySelector('[data-banco]').textContent = `O pagamento será feito por depósito, transferência ou PIX em favor de ${d.razao_social || d.nome_completo || '[razão social]'}`
        + `, CNPJ ${d.cnpj || '[CNPJ]'}: banco ${d.banco || '[banco]'}, agência ${d.agencia || '[agência]'}, conta corrente ${d.conta || '[conta]'}`
        + `; chave PIX ${d.pix || '[chave PIX]'}.`;
      const barra = raiz.querySelector('[data-barra]');
      barra.hidden = !sujo.size;
      raiz.querySelector('[data-conta-mud]').textContent = `${sujo.size} ${sujo.size === 1 ? 'mudança não salva' : 'mudanças não salvas'}`;
    };
    const mudou = (ev) => {
      const k = ev.target.name; if (!k || !CAMPOS.includes(k)) return;
      if (valorDe(k, ev.target.value) === (reg[k] ?? null)) sujo.delete(k); else sujo.add(k);
      const conta = raiz.querySelector(`[data-conta="${k}"]`);
      if (conta) conta.textContent = `${ev.target.value.length} / ${ev.target.maxLength}`;
      atualizar();
    };
    f.addEventListener('input', mudou);
    f.addEventListener('change', mudou);
    f.addEventListener('click', async (ev) => {
      if (ev.target.closest('[data-acao="foto-site"]')) {
        try { const b = await (await fetch(await fotoDoSite())).blob(); await enviarFoto(raiz, new File([b], 'estudio.jpg', { type: b.type })); }
        catch { raiz.querySelector('[data-foto-estado]').textContent = 'Não foi possível ler a foto do site'; }
      }
    });
    f.querySelector('[data-arquivo="foto"]').addEventListener('change', (ev) => { const a = ev.target.files[0]; ev.target.value = ''; if (a) enviarFoto(raiz, a); });
    // documentos: gravam sozinhos pela Gaveta (fora da Barra de salvar)
    cred?.montar(raiz.querySelector('[data-docs="constituicao"]'), 'constituicao', ID);
    cred?.montar(raiz.querySelector('[data-docs="sede"]'), 'sede', ID);
    f.addEventListener('keydown', (ev) => { if ((ev.ctrlKey || ev.metaKey) && ev.key === 's') { ev.preventDefault(); f.requestSubmit(); } });
    raiz.querySelector('[data-acao="descartar"]').addEventListener('click', () => { sujo = new Set(); desenhar(raiz); });
    f.addEventListener('submit', async (ev) => { ev.preventDefault(); await salvar(raiz); });
    atualizar();
  }

  async function salvar(raiz) {
    if (!sujo.size) return;
    const msg = raiz.querySelector('[data-msg]');
    const d = ler(raiz);
    const corpo = { versao: reg.versao };
    for (const k of sujo) corpo[k] = d[k];
    const botao = raiz.querySelector('[type="submit"]'); botao.disabled = true;
    try {
      const r = await api(`/api/v1/empresa/${ID}`, { method: 'PATCH', body: JSON.stringify(corpo) });
      if (r.status === 409) { msg.innerHTML = '<p class="erro">Os dados mudaram em outro lugar. Recarregue a página e refaça a mudança.</p>'; return; }
      if (r.status >= 400) { msg.innerHTML = `<p class="erro">Não foi possível salvar: ${esc(r.erro || r.status)}</p>`; return; }
      const publico = [...sujo].some((k) => PUBLICOS.has(k));
      reg = r.registro; gravarCopia(COPIA, reg); sujo = new Set();
      let aviso = 'Salvo.';
      if (publico) aviso = (await espelhar()) || 'Salvo. O site atualiza em 1 a 2 minutos';
      desenhar(raiz);
      toque(aviso.startsWith('Salvo.') ? aviso.replace(/\.$/, '') : 'Salvo só no Universo');
      if (!aviso.startsWith('Salvo.')) raiz.querySelector('[data-msg]').innerHTML = `<p class="erro">${esc(aviso)}</p>`;
    } finally { botao.disabled = false; }
  }

  // cópia pública: o odisse.json da Marca (o hub faz o commit pelo servidor, como na página Marca)
  async function espelhar() {
    const atual = await api('/api/marca');
    if (atual.status !== 200 || !atual.dados) return 'Salvo no Universo, mas a cópia pública da Marca não foi atualizada (sem acesso à Marca).';
    const d = structuredClone(atual.dados);
    d.nome = reg.nome || d.nome;
    d.nome_completo = reg.nome_completo || d.nome_completo;
    d.nome_completo_en = reg.nome_completo_en || '';
    d.descricao = reg.texto_curto || d.descricao;
    d.descricao_en = reg.texto_curto_en || '';
    d.contato = { ...d.contato, email: reg.email || d.contato.email, telefone: reg.telefone || d.contato.telefone, whatsapp: 'whatsapp' in reg ? reg.whatsapp || '' : d.contato.whatsapp };
    d.endereco = { ...d.endereco, logradouro: reg.logradouro || '', bairro: reg.bairro || '', cidade: reg.cidade || '', uf: reg.uf || '',
      cep: reg.cep || '', caixa_postal: reg.caixa_postal || '' };
    d.textos = Object.fromEntries(TAMANHOS.flatMap(([k]) => [[k, reg['texto_' + k] || ''], [k + '_en', reg['texto_' + k + '_en'] || '']]));
    const r = await api('/api/marca', { method: 'PUT', body: JSON.stringify({ dados: d, sha: atual.sha }) });
    if (r.status !== 200) return `Salvo no Universo, mas a cópia pública da Marca não foi atualizada: ${r.error || r.status}.`;
    if (r.dados) gravarOdisse(r.dados);
    return null;
  }

  return {
    async ligar(raiz) {
      sujo = new Set();
      cred?.carregar().then(() => {
        const sel = raiz.isConnected && raiz.querySelector('[data-rt]');
        if (sel && !sujo.has('responsavel_tecnico_id')) sel.innerHTML = opcoesRT();
      });
      const copia = lerCopia(COPIA);
      if (copia) { reg = copia; desenhar(raiz); } else raiz.innerHTML = '<p class="u-apoio">Carregando…</p>';
      const r = await api(`/api/v1/empresa/${ID}`);
      const novo = r.registro || r;
      if (r.status !== 200 || !novo?.id) { if (!copia) raiz.innerHTML = `<p class="erro">Não foi possível ler os dados da empresa (${esc(r.erro || r.status)}).</p>`; return; }
      gravarCopia(COPIA, novo);
      if (!raiz.isConnected || sujo.size) return;
      if (!copia || JSON.stringify(copia) !== JSON.stringify(novo)) { reg = novo; desenhar(raiz); }
    },
  };
}
