// Formatos e normalização dos formulários: um código só para o servidor (dados/formularios.js), a página pública
// (f.odisse.com.br importa este arquivo de universo.odisse.com.br/worker/dados/formatos.js) e o editor.
// Só importa percepcao.js, ao lado: roda igual no Worker e no navegador.
//
// ler*     texto que a pessoa digitou → valor guardado (lança Error com a mensagem para a pessoa)
// formatar* valor guardado → texto para mostrar (página, e-mail, ficha, planilha)
// mascara  formata enquanto se digita (CPF, CNPJ, CEP, telefone, moeda)

import { ePercepcao, exibirPercepcao } from './percepcao.js';

export const digitos = (s) => String(s ?? '').replace(/\D/g, '');
export const espacos = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- texto
const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'di', 'du', 'del', 'van', 'von', 'la', 'le']);
// Nome próprio: "MARIA DA SILVA" e "maria da silva" → "Maria da Silva"; "d'ávila" → "D'Ávila"; hífens respeitados.
export function nomeProprio(s) {
  return espacos(s).toLocaleLowerCase('pt-BR').split(' ').map((p, i) => {
    if (i > 0 && PARTICULAS.has(p)) return p;
    return p.split('-').map((q) => q.replace(/^(d')?(\p{L})/u, (_m, d, l) => (d ? "D'" : '') + l.toLocaleUpperCase('pt-BR'))).join('-');
  }).join(' ');
}
export function lerTexto(s, formato = 'livre') {
  const t = espacos(s);
  if (formato === 'nome') return nomeProprio(t);
  if (formato === 'maiusculas') return t.toLocaleUpperCase('pt-BR');
  if (formato === 'minusculas') return t.toLocaleLowerCase('pt-BR');
  if (formato === 'frase') return t ? t[0].toLocaleUpperCase('pt-BR') + t.slice(1) : t;
  return t;
}

// ---------------------------------------------------------------- documentos
export function cpfValido(d) {
  d = digitos(d);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}
// CNPJ numérico e alfanumérico (Receita Federal, a partir de julho de 2026): 12 caracteres [0-9A-Z] + 2 dígitos.
const limparCnpj = (s) => String(s ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
export function cnpjValido(s) {
  const c = limparCnpj(s);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(.)\1{13}$/.test(c)) return false;
  const dv = (n) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = pesos.reduce((t, p, i) => t + (c.charCodeAt(i) - 48) * p, 0);
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}
export const formatarCpf = (d) => (d = digitos(d)).length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : String(d);
export const formatarCnpj = (s) => { const c = limparCnpj(s); return c.length === 14 ? `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}` : c; };
export const formatarCep = (d) => (d = digitos(d)).length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : String(d);

export function lerCpf(s) {
  if (!cpfValido(s)) throw new Error('CPF inválido: confira os números');
  return formatarCpf(s);
}
export function lerCnpj(s) {
  if (!cnpjValido(s)) throw new Error('CNPJ inválido: confira os números');
  return formatarCnpj(s);
}
export function lerCep(s) {
  const d = digitos(s);
  if (d.length !== 8) throw new Error('CEP precisa de 8 números');
  return formatarCep(d);
}

// ---------------------------------------------------------------- telefone
// Guardado no formato internacional: +5583999990000. Sem código de país, é do Brasil.
export function lerTelefone(s) {
  const bruto = String(s ?? '').trim();
  let d = digitos(bruto);
  const internacional = bruto.startsWith('+') || bruto.startsWith('00');
  if (bruto.startsWith('00')) d = d.slice(2);
  if (!internacional) {
    if (d.length === 10 || d.length === 11) d = '55' + d;
    else if (!(d.startsWith('55') && (d.length === 12 || d.length === 13))) throw new Error('telefone com DDD: (83) 99999-0000');
  }
  if (d.startsWith('55')) {
    const n = d.slice(4);
    if (!(d.length === 12 || d.length === 13) || Number(d.slice(2, 4)) < 11) throw new Error('telefone com DDD: (83) 99999-0000');
    if (n.length === 9 && n[0] !== '9') throw new Error('celular começa com 9');
  } else if (d.length < 8 || d.length > 15) {
    throw new Error('telefone internacional incompleto');
  }
  return '+' + d;
}
export function formatarTelefone(v) {
  const d = digitos(v);
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) {
    const n = d.slice(4);
    return `(${d.slice(2, 4)}) ${n.slice(0, n.length - 4)}-${n.slice(-4)}`;
  }
  return d ? '+' + d : '';
}

// ---------------------------------------------------------------- números (pt-BR)
// Aceita "1.234,56", "1234,56", "1234.56", "1 234". Com vírgula, ela é o decimal e os pontos são milhar.
// Sem vírgula, um ponto só seguido de 1, 2 ou 4+ dígitos é decimal; 3 dígitos depois do ponto é milhar.
export function lerNumero(s, { casas = null, min = null, max = null } = {}) {
  if (typeof s === 'number') { if (!Number.isFinite(s)) throw new Error('número inválido'); return arredondar(s, casas, min, max); }
  let t = String(s ?? '').trim().replace(/\s/g, '').replace(/^R\$/i, '').replace(/%$/, '');
  if (!/^[-+]?[\d.,]+$/.test(t)) throw new Error('só números');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if ((t.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  if (!Number.isFinite(n)) throw new Error('número inválido');
  return arredondar(n, casas, min, max);
}
function arredondar(n, casas, min, max) {
  const v = casas === null || casas === undefined ? n : Math.round(n * 10 ** casas) / 10 ** casas;
  if (min !== null && min !== undefined && v < min) throw new Error(`no mínimo ${formatarNumero(min)}`);
  if (max !== null && max !== undefined && v > max) throw new Error(`no máximo ${formatarNumero(max)}`);
  return v;
}
export const formatarNumero = (n, casas = null, unidade = '') => {
  if (n === null || n === undefined || n === '') return '';
  const t = Number(n).toLocaleString('pt-BR', casas === null ? { maximumFractionDigits: 6 } : { minimumFractionDigits: casas, maximumFractionDigits: casas });
  return unidade ? `${t} ${unidade}` : t;
};
export const lerMoeda = (s, o = {}) => lerNumero(s, { ...o, casas: 2 });
export const formatarMoeda = (n) => (n === null || n === undefined || n === '' ? '' : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));

// ---------------------------------------------------------------- datas
// Aceita AAAA-MM-DD e DD/MM/AAAA; guarda AAAA-MM-DD.
export function lerData(s) {
  const t = String(s ?? '').trim();
  let a; let m; let d;
  let x = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (x) [, a, m, d] = x;
  else if ((x = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) [, d, m, a] = x;
  else throw new Error('data no formato dd/mm/aaaa');
  const iso = `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const dt = new Date(iso + 'T12:00:00Z');
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== iso) throw new Error('data inexistente');
  return iso;
}
export const formatarData = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(String(iso)) ? String(iso).split('-').reverse().join('/') : String(iso ?? ''));

// ---------------------------------------------------------------- e-mail
export function lerEmail(s) {
  const t = String(s ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t) || t.length > 160) throw new Error('e-mail inválido');
  return t;
}

// ---------------------------------------------------------------- máscaras ao digitar
export function mascara(tipo, v) {
  const s = String(v ?? '');
  if (tipo === 'cpf') {
    const d = digitos(s).slice(0, 11);
    return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2');
  }
  if (tipo === 'cnpj') {
    const c = limparCnpj(s).slice(0, 14);
    let o = c.slice(0, 2);
    if (c.length > 2) o += '.' + c.slice(2, 5);
    if (c.length > 5) o += '.' + c.slice(5, 8);
    if (c.length > 8) o += '/' + c.slice(8, 12);
    if (c.length > 12) o += '-' + c.slice(12);
    return o;
  }
  if (tipo === 'cep') { const d = digitos(s).slice(0, 8); return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d; }
  if (tipo === 'telefone') {
    if (s.trim().startsWith('+') && !s.trim().startsWith('+55')) return s;
    let d = digitos(s);
    if (d.startsWith('55') && d.length > 11) d = d.slice(2);
    d = d.slice(0, 11);
    if (d.length <= 2) return d ? `(${d}` : '';
    const n = d.slice(2);
    const corte = n.length > 8 ? 5 : 4;
    return `(${d.slice(0, 2)}) ${n.length > corte ? n.slice(0, corte) + '-' + n.slice(corte) : n}`;
  }
  if (tipo === 'moeda') {
    const d = digitos(s).replace(/^0+(?=\d)/, '');
    if (!d) return '';
    const n = Number(d) / 100;
    return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return s;
}

// ---------------------------------------------------------------- mostrar um valor guardado
export function exibir(campo, v, { arquivos = [] } = {}) {
  if (v === undefined || v === null || v === '') return '';
  const t = campo?.tipo;
  if (ePercepcao(t)) return exibirPercepcao(campo, v);
  if (t === 'telefone') return formatarTelefone(v);
  if (t === 'moeda') return formatarMoeda(v);
  if (t === 'numero') return formatarNumero(v, campo.casas ?? null, campo.unidade || '');
  if (t === 'data') return formatarData(v);
  if (t === 'consentimento' || (t === 'marcar' && !campo.opcoes?.length)) return v ? 'sim' : 'não';
  if (t === 'arquivo') return (Array.isArray(v) ? v : [v]).map((id) => arquivos.find((a) => a.id === id)?.nome_original || id).join(', ');
  if (t === 'assinatura') return v.nome ? `${v.nome} (assinado)` : '';
  if (t === 'tabela' || t === 'pessoas') {
    const cols = campo.colunas || [];
    return (Array.isArray(v) ? v : []).map((linha) => cols.map((c) => exibir(c, linha[c.id])).filter(Boolean).join(', ')).join('; ');
  }
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

// a seção que não apareceu (ou ficou sem nenhuma resposta) não sai no PDF, no e-mail nem na ficha
export function secaoTemResposta(campos, secao, dados) {
  for (let i = campos.indexOf(secao) + 1; i < campos.length && campos[i].tipo !== 'secao'; i++) {
    const v = dados[campos[i].id];
    if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)) return true;
  }
  return false;
}
