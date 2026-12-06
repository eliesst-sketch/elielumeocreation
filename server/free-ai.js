/**
 * ============================================================
 *  Elie Lumeo Creation — fournisseurs IA « gratuits » (aucune clé API)
 * ============================================================
 *  Ces services publics permettent de tester la chaîne complète
 *  SANS carte bancaire ni compte :
 *
 *   - images   : Pollinations (Flux)  → image.pollinations.ai
 *   - script   : Pollinations (texte) → text.pollinations.ai/openai
 *   - musique  : aucune offre libre et fiable → piste locale
 *
 *  ⚠️  Ce ne sont PAS des API de production : quota gratuit
 *  (~1 requête / 15-45 s par IP), aucune garantie de disponibilité,
 *  conditions d'utilisation à relire. Le rendu final passe par FFmpeg
 *  (image animée + coupes + fondu + musique), donc la « vidéo IA »
 *  est en réalité du motion design à partir d'images IA — honnêtement
 *  annoncé dans l'interface.
 * ============================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

export const FREE = {
  images: true,
  text: true,
  video: false,        // pas de modèle image→vidéo gratuit et fiable
  music: false,
};

const UA = 'Elie Lumeo Creation/1.0 (demo; +https://elielumeocreation.com)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------- HTTP ------------------------------- */
async function request(url, { method = 'GET', headers = {}, body, timeout = 90000 } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    return await fetch(url, { method, headers: { 'User-Agent': UA, ...headers }, body, signal: ctl.signal });
  } finally { clearTimeout(t); }
}

/**
 * Pollinations répond 402 quand le quota anonyme est atteint, avec un délai
 * d'attente dans le message. On réessaie (backoff) au lieu d'échouer.
 */
async function retry(fn, { tries = 4, base = 12000, label = 'api' } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const out = await fn(i);
      if (out) return out;
    } catch (e) { lastErr = e; }
    const wait = base * (i + 1);
    console.warn(`[free:${label}] tentative ${i + 1}/${tries} échouée → nouvel essai dans ${Math.round(wait / 1000)} s`);
    await sleep(wait);
  }
  throw lastErr || new Error(`free_${label}_failed`);
}

/* ------------------------------ IMAGES ------------------------------ */
const RATIOS = { '9:16': [576, 1024], '16:9': [1024, 576], '1:1': [768, 768] };

/* Cache disque : les quotas anonymes sont minuscules (~1 requête/20 s), on
   ne régénère jamais une image déjà produite pour le même prompt. */
export const CACHE = path.join(path.dirname(new URL(import.meta.url).pathname), 'cache');
fs.mkdirSync(CACHE, { recursive: true });
const key = (o) => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex').slice(0, 16);

/**
 * Génère une image IA pour un prompt. Retourne un chemin local sous out/.
 */
export async function generateImage({ prompt, ratio = '9:16', seed = 0, style = '', outDir }) {
  const [w, h] = RATIOS[ratio] || RATIOS['9:16'];
  const full = [prompt, style].filter(Boolean).join(', ');
  const k = key({ full, w, h });
  const hit = path.join(CACHE, k + '.jpg');
  if (fs.existsSync(hit) && fs.statSync(hit).size > 5000) {
    console.info('[free:image] cache hit');
    return hit;
  }
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(full)}`
    + `?width=${w}&height=${h}&nologo=true&model=flux&seed=${seed}`;

  const buf = await retry(async () => {
    const r = await request(url);
    /* 402 = quota, 5xx = modèle surchargé : dans les deux cas on attend */
    if (r.status === 402 || r.status === 503 || r.status === 429) { await r.text(); return null; }
    if (!r.ok) throw new Error(`image_http_${r.status}`);
    const ct = r.headers.get('content-type') || '';
    const b = Buffer.from(await r.arrayBuffer());
    if (!ct.startsWith('image/') || b.length < 5000) throw new Error('image_invalide');
    return b;
  }, { label: 'image', tries: 6, base: 10000 });

  fs.writeFileSync(hit, buf);
  return hit;
}

/* ------------------------------- TEXTE ------------------------------ */
/**
 * Écrit le script publicitaire (hook + scènes + voix off) en JSON.
 */
export async function writeScript(prompt, duration) {
  const system = `Tu es copywriter publicitaire pour des vidéos verticales.
Réponds UNIQUEMENT en JSON valide, sans texte autour :
{"hook":"accroche 3s","scenes":[{"visual":"prompt d'image en anglais, descriptif et visuel","voice":"phrase française à dire"}],"voiceover":"texte complet de la voix off"}
Contraintes : 3 à 5 scènes, ${duration} secondes au total, structure problème → solution → preuve → appel à l'action.`;

  const out = await retry(async () => {
    const r = await request('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'openai',
        messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      }),
      timeout: 60000,
    });
    if (r.status === 402) { await r.text(); return null; }
    if (!r.ok) throw new Error('text_http_' + r.status);
    const data = await r.json();
    const txt = data.choices?.[0]?.message?.content || '';
    const json = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    if (!Array.isArray(json.scenes) || !json.scenes.length) throw new Error('script_vide');
    return json;
  }, { label: 'texte', tries: 4, base: 20000 });

  return out;
}

/* ------------------------------ MUSIQUE ----------------------------- */
/**
 * Piste de fond générée localement (aucun service tiers) : un pad
 * d'accords en boucle, doux, sans droits. Écrite en WAV puis encodée.
 */
export function musicWav(seconds = 20, file) {
  const rate = 44100;
  const n = Math.floor(rate * seconds);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  // Am - F - C - G, arpège lent + nappe
  const chords = [[220, 261.63, 329.63], [174.61, 220, 261.63], [261.63, 329.63, 392], [196, 246.94, 293.66]];
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const bar = Math.floor(t / (seconds / 4)) % 4;
    const chord = chords[bar];
    const local = t % (seconds / 4);
    let s = 0;
    chord.forEach((f, k) => {
      const env = Math.min(1, local * 4) * Math.exp(-local * 0.8);
      const trem = 1 + 0.35 * Math.sin(2 * Math.PI * (0.5 + k * 0.13) * t);
      s += Math.sin(2 * Math.PI * f * t) * 0.13 * env * trem;
      s += Math.sin(2 * Math.PI * f * 2 * t) * 0.03 * env;
    });
    const fade = Math.min(1, t / 1.5) * Math.min(1, (seconds - t) / 1.5);
    const v = Math.max(-1, Math.min(1, s * fade * 0.8));
    buf.writeInt16LE(Math.round(v * 32000), 44 + i * 2);
  }
  fs.writeFileSync(file, buf);
  return file;
}

/** Génère une image de secours si le service d'images est indisponible. */
export function fallbackImage({ file, ratio = '9:16', seedText = '', bin: ffmpegBin = 'ffmpeg' }) {
  const [w, h] = RATIOS[ratio] || RATIOS['9:16'];
  const hash = [...String(seedText)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
  const ff = ffmpegBin;
  const grad = `gradients=s=${w}x${h}:c0=0x${hsl(hash)}:c1=0x${hsl((hash + 40) % 360)}:x0=0:y0=0:x1=${w}:y1=${h}`;
  execFileSync(ff, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', grad, '-frames:v', '1', '-update', '1', file], { timeout: 30000 });
  return file;
}
function hsl(h) {
  // conversion HSV→RGB simplifiée (s=0.55, v=0.25) : fond sombre coloré
  const c = 0.55 * 0.25, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = 0.25 - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}

export { sleep };
