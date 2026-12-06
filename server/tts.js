/**
 * ============================================================
 *  Elie Lumeo Creation — synthèse vocale (voix off)
 * ============================================================
 *  Deux fournisseurs, choisis automatiquement :
 *
 *   1. ElevenLabs  (ELEVENLABS_API_KEY) → qualité studio, voix clonables
 *   2. Google TTS  (sans clé)           → voix neuronale correcte, gratuite
 *
 *  ⚠️ La voix gratuite est un **repli de démonstration** : elle dépend d'un
 *  service grand public (pas d'API contractuelle, pas de garantie de débit,
 *  conditions d'utilisation à vérifier). Elle dépanne pour tester le produit
 *  de bout en bout, elle ne remplace pas ElevenLabs pour de vrais clients.
 * ============================================================
 */
import fs from 'node:fs';
import path from 'node:path';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

/** Découpe un texte en morceaux ≤ 190 caractères, aux frontières de phrase. */
export function chunk(text, max = 190) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?…]+[.!?…]*\s*/g) || [clean];
  const out = [];
  let cur = '';
  for (const s of sentences) {
    if ((cur + s).length <= max) { cur += s; continue; }
    if (cur) out.push(cur.trim());
    if (s.length <= max) { cur = s; continue; }
    // phrase trop longue : coupe aux virgules puis brutalement
    let rest = s;
    while (rest.length > max) {
      let cut = rest.lastIndexOf(',', max);
      if (cut < 60) cut = rest.lastIndexOf(' ', max);
      if (cut < 60) cut = max;
      out.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1);
    }
    cur = rest;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Voix Google selon la langue du script. */
const GOOGLE_VOICE = {
  fr: { tl: 'fr', langs: [['fr-FR', 1], ['fr', 1]] },
  en: { tl: 'en', langs: [['en-US', 1], ['en', 1]] },
};

async function googleTtsChunk(text, lang = 'fr', outFile) {
  const q = encodeURIComponent(text);
  const v = GOOGLE_VOICE[lang] || GOOGLE_VOICE.fr;
  for (let attempt = 0; attempt < 4; attempt++) {
    for (const [code] of v.langs) {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${q}&tl=${code}&client=tw-ob&ttsspeed=1`;
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 30000);
      try {
        const r = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://translate.google.com/' }, signal: ctl.signal });
        const buf = Buffer.from(await r.arrayBuffer());
        if (r.ok && buf.length > 1200) {
          fs.writeFileSync(outFile, buf);
          return true;
        }
      } catch { /* retry */ } finally { clearTimeout(t); }
    }
    await sleep(1200 * (attempt + 1));
  }
  throw new Error('tts_free_failed');
}

async function elevenChunk(text, outFile) {
  const voiceId = process.env.ELEVEN_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'xi-api-key': process.env.ELEVENLABS_API_KEY },
    body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2', output_format: 'mp3_44100_128' }),
  });
  if (!r.ok) throw new Error('tts_eleven_failed_' + r.status);
  fs.writeFileSync(outFile, Buffer.from(await r.arrayBuffer()));
}

/**
 * Synthétise un texte complet en un seul MP3.
 * @returns {{file: string, provider: 'elevenlabs'|'google', chunks: number}}
 */
export async function synthesize({ text, lang = 'fr', outDir, prefix = 'voice' }) {
  const parts = chunk(text);
  if (!parts.length) throw new Error('tts_empty_text');
  const provider = process.env.ELEVENLABS_API_KEY ? 'elevenlabs' : 'google';
  const files = [];
  for (let i = 0; i < parts.length; i++) {
    const f = path.join(outDir, `${prefix}-${i}.mp3`);
    if (provider === 'elevenlabs') {
      try { await elevenChunk(parts[i], f); }
      catch (e) {
        console.warn('[tts] ElevenLabs a échoué, repli gratuit :', e.message);
        await googleTtsChunk(parts[i], lang, f);
      }
    } else {
      await googleTtsChunk(parts[i], lang, f);
    }
    files.push(f);
    if (provider === 'google') await sleep(350); // ménage le service gratuit
  }
  return { files, provider, chunks: parts.length };
}

export const QUALITY = () => (process.env.ELEVENLABS_API_KEY ? 'studio' : 'preview');
