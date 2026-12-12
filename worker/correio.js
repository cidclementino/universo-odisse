// Correio do hub: os e-mails que o Universo manda (por ora, os avisos dos formulários, dados/formularios.js).
//
// Dois caminhos, porque a Cloudflare só entrega de graça para endereços verificados:
//   equipe   binding send_email CORREIO (Email Routing de odisse.com.br). Cada destinatário precisa estar
//            verificado em Email Routing › Destination addresses. Remetente: CORREIO_DE (padrão abaixo),
//            que precisa ser um endereço de odisse.com.br.
//   externo  quem respondeu e clientes: serviço de envio (Resend), com o secret RESEND_API_KEY e o domínio
//            odisse.com.br verificado lá. Sem a chave, o envio falha com uma mensagem clara (a resposta é gravada
//            do mesmo jeito; a API devolve o que não saiu).
//
// mensagem = { tipo: 'equipe' | 'externo', para: [e-mails], assunto, texto, responder_para? }

import { EmailMessage } from 'cloudflare:email';

const DE = 'Odisse <formularios@odisse.com.br>';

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

export async function enviar(env, m) {
  const de = env.CORREIO_DE || DE;
  if (m.tipo === 'equipe') {
    if (!env.CORREIO) throw new Error('envio para a equipe não configurado (binding send_email CORREIO)');
    for (const para of m.para) {
      await env.CORREIO.send(new EmailMessage(enderecoDe(de), para, mime({ de, para, ...m })));
    }
    return;
  }
  if (!env.RESEND_API_KEY) throw new Error('envio externo não configurado (secret RESEND_API_KEY)');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: de, to: m.para, subject: m.assunto, text: m.texto, reply_to: m.responder_para || undefined }),
  });
  if (!r.ok) throw new Error(`Resend respondeu ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
