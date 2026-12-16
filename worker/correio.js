// Correio do hub: os e-mails que o Universo manda (por ora, os avisos dos formulários, dados/formularios.js).
//
// Tudo sai pelo Resend (secret RESEND_API_KEY), do subdomínio de envio avisos.odisse.com.br, verificado lá com
// registros no DNS do Registro.br. O odisse.com.br continua com o DNS no Registro.br e o e-mail no Google Workspace:
// nada disso muda. Sem a chave, o envio falha com uma mensagem clara (a resposta é gravada do mesmo jeito; a API
// devolve o que não saiu e a rotina diária tenta de novo os avisos da equipe).
// Alternativa guardada: se um dia o hub tiver o binding send_email CORREIO (Email Routing / Email Service da
// Cloudflare), os avisos da equipe saem por ele.
//
// mensagem = { tipo: 'equipe' | 'externo', para: [e-mails], assunto, texto, responder_para?, anexos?: [{ nome, conteudo: ArrayBuffer }] }
// Com anexo, sai sempre pelo Resend.

import { EmailMessage } from 'cloudflare:email';

const DE = 'Odisse <formularios@avisos.odisse.com.br>';

const b64 = (s) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};
const cabecalho = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const enderecoDe = (s) => (String(s).match(/<([^>]+)>/) || [null, s])[1].trim();

function mime({ de, para, assunto, texto, responder_para }) {
  const dominio = enderecoDe(de).split('@')[1] || 'odisse.com.br';
  const nomeDe = String(de).match(/^(.*?)\s*</)?.[1];
  const linhas = [
    `From: ${nomeDe ? `${cabecalho(nomeDe)} <${enderecoDe(de)}>` : de}`,
    `To: ${para}`,
    `Subject: ${cabecalho(assunto)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${dominio}>`,
    responder_para ? `Reply-To: ${responder_para}` : null,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(texto).replace(/(.{76})/g, '$1\r\n'),
  ].filter((x) => x !== null);
  return linhas.join('\r\n');
}

const b64Bytes = (buf) => {
  const u = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < u.length; i += 8192) bin += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(bin);
};

export async function enviar(env, m) {
  const de = env.CORREIO_DE || DE;
  if (m.tipo === 'equipe' && env.CORREIO && !m.anexos?.length) {
    for (const para of m.para) {
      await env.CORREIO.send(new EmailMessage(enderecoDe(de), para, mime({ de, para, ...m })));
    }
    return;
  }
  if (!env.RESEND_API_KEY) throw new Error('envio de e-mail não configurado (secret RESEND_API_KEY)');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: de, to: m.para, subject: m.assunto, text: m.texto, reply_to: m.responder_para || undefined,
      attachments: m.anexos?.length ? m.anexos.map((a) => ({ filename: a.nome, content: b64Bytes(a.conteudo) })) : undefined }),
  });
  if (!r.ok) throw new Error(`Resend respondeu ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
