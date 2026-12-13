// Card animado: várias imagens que se revezam na mesma área do card, exportado como vídeo MP4 (H.264, corte seco).
// Por enquanto só nos universais de UMA área de imagem.
//
// Dados: a 1ª imagem continua em card.imgs.i1 (o card parado é o de sempre); as seguintes ficam em
// card.imgs['i1~2'], card.imgs['i1~3']… (mesmo formato: { ref, w, h, x, y, z }). Assim o rascunho, a nuvem
// (refsDe), o tratamento do Diagrama e o controle de repetição do pool já as enxergam sem mudança.
// O tempo de cada imagem: card.anim = { porImagem } (segundos).
// Trocar para um universal de várias áreas guarda as imagens seguintes, mas o card volta a sair como JPG.

import { slotsV2 } from './universais.js';

export const POR_IMAGEM = 2.5;  // padrão, em segundos
export const POR_IMAGEM_MIN = 1;
export const POR_IMAGEM_MAX = 10;
export const FPS = 30;
/** Duração mínima do vídeo em cada rede (Instagram: carrossel; Pinterest: pin de vídeo). */
export const MINIMO = { '3x4': 3, pin: 4 };

/** A área de imagem que pode alternar (só quando o universal tem uma área só), ou null. */
export function slotAnimavel(card) {
  const s = slotsV2(card);
  return s.length === 1 ? s[0][0] : null;
}

/** Chave do quadro n (0 = a 1ª imagem, a de sempre). */
export const chaveQuadro = (slot, n) => (n === 0 ? slot : `${slot}~${n + 1}`);
/** Número do quadro de uma chave ('i1' → 0, 'i1~3' → 2), ou -1 se não for quadro. */
export function numeroQuadro(chave) {
  const m = /^(i\d+)(?:~(\d+))?$/.exec(chave || '');
  return m ? (m[2] ? Number(m[2]) - 1 : 0) : -1;
}

/** As imagens do card, em ordem (vazia se o universal tem mais de uma área). */
export function quadros(card) {
  const slot = slotAnimavel(card);
  if (!slot || !card.imgs?.[slot]) return [];
  const out = [];
  for (let n = 0; card.imgs[chaveQuadro(slot, n)]; n++) out.push(card.imgs[chaveQuadro(slot, n)]);
  return out;
}

export const ehAnimado = (card) => quadros(card).length > 1;
export const porImagem = (card) => card?.anim?.porImagem ?? POR_IMAGEM;
export const duracao = (card) => quadros(card).length * porImagem(card);

/** Regrava a sequência (sem buracos), na ordem dada. */
export function gravarQuadros(card, lista) {
  const slot = slotAnimavel(card);
  if (!slot) return;
  for (const k of Object.keys(card.imgs)) if (k === slot || k.startsWith(`${slot}~`)) delete card.imgs[k];
  lista.filter(Boolean).forEach((im, n) => { card.imgs[chaveQuadro(slot, n)] = im; });
}

/** Cópia rasa do card mostrando o quadro n na área de imagem (para desenhar e exportar). */
export function cardNoQuadro(card, n) {
  const slot = slotAnimavel(card);
  const im = slot && card.imgs[chaveQuadro(slot, n)];
  return im ? { ...card, imgs: { ...card.imgs, [slot]: im } } : card;
}

// ---- Codificação --------------------------------------------------------------
// WebCodecs (VideoEncoder) + mp4-muxer (vendor/mp4-muxer.js, window.Mp4Muxer). H.264 é o que Instagram e Pinterest
// aceitam: no Chrome e no Safari funciona; no Firefox depende do sistema (sem H.264, avisa e não exporta).

const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']; // High, Main, Baseline — nível 4.0

async function configuracao(w, h) {
  if (typeof window.VideoEncoder === 'undefined' || !window.Mp4Muxer) return null;
  for (const codec of CODECS) {
    const cfg = { codec, width: w, height: h, bitrate: 8_000_000, framerate: FPS, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch { /* próximo */ }
  }
  return null;
}

export class SemVideo extends Error {
  constructor() {
    super('sem-h264');
    this.aviso = 'Este navegador não gera vídeo MP4 (H.264). Exporte pelo Chrome ou pelo Safari atualizados.';
  }
}

/** Este navegador gera o MP4? (para avisar antes) */
export const suportado = async (w = 1080, h = 1440) => !!(await configuracao(w, h));

/**
 * Um quadro por canvas, cada um parado `segundos`, em corte seco. Cada troca de imagem é quadro-chave.
 * Devolve um Blob video/mp4.
 */
export async function codificarMp4(canvases, { segundos = POR_IMAGEM } = {}) {
  const { width: w, height: h } = canvases[0];
  const cfg = await configuracao(w, h);
  if (!cfg) throw new SemVideo();
  const { Muxer, ArrayBufferTarget } = window.Mp4Muxer;
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: w, height: h, frameRate: FPS }, fastStart: 'in-memory' });
  let falha = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { falha = e; } });
  enc.configure(cfg);
  const porQuadro = Math.max(1, Math.round(segundos * FPS));
  const passo = 1e6 / FPS;
  let t = 0;
  for (const cv of canvases) {
    for (let k = 0; k < porQuadro; k++, t++) {
      const fr = new VideoFrame(cv, { timestamp: Math.round(t * passo), duration: Math.round(passo) });
      enc.encode(fr, { keyFrame: k === 0 });
      fr.close();
      if (falha) throw falha;
      if (enc.encodeQueueSize > 6) await new Promise((ok) => enc.addEventListener('dequeue', ok, { once: true }));
    }
  }
  await enc.flush();
  enc.close();
  if (falha) throw falha;
  muxer.finalize();
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}
