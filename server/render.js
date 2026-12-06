/**
 * ============================================================
 *  Elie Lumeo Creation — assemblage vidéo local avec FFmpeg
 * ============================================================
 *  Transforme des images IA fixes en un clip vertical animé :
 *    · léger zoom / travelling (effet « Ken Burns ») par plan
 *    · coupes franches entre les plans
 *    · fondus d'ouverture et de fermeture
 *    · piste musicale de fond, mixée en douceur
 *
 *  FFmpeg n'est pas fourni : `npm i ffmpeg-static` (ou installe-le
 *  dans le PATH). Sans binaire, `available()` renvoie false et le
 *  serveur retombe sur le rendu mock — jamais d'erreur silencieuse.
 * ============================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

let cachedBin;

/** Cherche FFmpeg : ffmpeg-static, puis le PATH. */
export async function available() {
  if (cachedBin !== undefined) return Boolean(cachedBin);
  const candidates = [];
  try {
    const mod = await import('ffmpeg-static');
    if (mod?.default) candidates.push(mod.default);
  } catch { /* pas installé */ }
  candidates.push('ffmpeg');
  for (const bin of candidates) {
    try {
      await run(bin, ['-version'], { timeout: 10000 });
      cachedBin = bin;
      return true;
    } catch { /* suivant */ }
  }
  cachedBin = null;
  return false;
}

export const bin = () => cachedBin;

const SIZES = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080] };

/**
 * Un plan : image fixe → clip animé de `seconds` secondes.
 * zoompan donne le mouvement, format=yuv420p garantit la compatibilité navigateur.
 */
export async function shotClip({ image, seconds = 4, ratio = '9:16', out, zoomDir = 1 }) {
  const [w, h] = SIZES[ratio] || SIZES['9:16'];
  const fps = 30;
  const frames = Math.round(seconds * fps);
  // zoom lent 1.0 → 1.12 (ou l'inverse), centré
  const z = zoomDir >= 0
    ? `min(zoom+0.0012,1.12)`
    : `if(eq(on,1),1.12,max(zoom-0.0012,1.0))`;
  const vf = [
    `scale=${w}:${h}:force_original_aspect_ratio=increase`,
    `crop=${w}:${h}`,
    `zoompan=z='${z}':d=${frames}:s=${w}x${h}:fps=${fps}`,
    `format=yuv420p`,
  ].join(',');

  await run(bin(), [
    '-y', '-loop', '1', '-i', image,
    '-t', String(seconds),
    '-vf', vf,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-movflags', '+faststart',
    out,
  ], { timeout: 120000, maxBuffer: 1 << 24 });
  return out;
}

/**
 * Concatène les plans, ajoute la voix off et la musique, écrit le fichier final.
 *
 * Mixage : voix en avant (1.0), musique très en dessous (0.12) et fondue
 * d'ouverture/fermeture. La durée finale suit la voix off quand elle existe,
 * sinon la somme des plans.
 */
export async function assemble({ clips, voiceFiles = [], music, out, fade = 0.4, total }) {
  const list = out + '.txt';
  fs.writeFileSync(list, clips.map((c) => `file '${c.replace(/'/g, "'\\''")}'`).join('\n'));

  let dur = total || clips.length * 4;
  if (voiceFiles.length) {
    const d = await concatAudio(voiceFiles, out + '.voice.mp3');
    if (d) dur = d;
  }

  const vfade = `[0:v]fade=t=in:st=0:d=${fade},fade=t=out:st=${Math.max(0, dur - fade).toFixed(2)}:d=${fade},format=yuv420p[v]`;
  const args = ['-y', '-f', 'concat', '-safe', '0', '-i', list];
  const inputs = [];
  let idx = 1;

  let voiceIdx = null;
  if (voiceFiles.length) {
    args.push('-i', out + '.voice.mp3');
    voiceIdx = idx++;
  }
  let musicIdx = null;
  if (music) {
    args.push('-i', music);
    musicIdx = idx++;
  }

  const filters = [vfade];
  const mix = [];
  if (voiceIdx !== null) {
    filters.push(`[${voiceIdx}:a]aresample=44100,volume=1.0,adelay=200|200[vox]`);
    mix.push('[vox]');
  }
  if (musicIdx !== null) {
    filters.push(`[${musicIdx}:a]aresample=44100,volume=0.12,afade=t=in:st=0:d=1.2,afade=t=out:st=${Math.max(0, dur - 1.5).toFixed(2)}:d=1.5[mus]`);
    mix.push('[mus]');
  }
  if (mix.length === 1) {
    filters.push(`${mix[0]}anull[a]`);
  } else if (mix.length > 1) {
    filters.push(`${mix.join('')}amix=inputs=${mix.length}:duration=longest:dropout_transition=0:normalize=0[a]`);
  }

  if (mix.length) {
    args.push('-filter_complex', filters.join(';'), '-map', '[v]', '-map', '[a]', '-shortest', '-c:a', 'aac', '-b:a', '160k');
  } else {
    args.push('-filter_complex', vfade, '-map', '[v]');
  }
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out);

  await run(bin(), args, { timeout: 240000, maxBuffer: 1 << 24 });
  fs.rmSync(list, { force: true });
  fs.rmSync(out + '.voice.mp3', { force: true });
  return out;
}

/** Assemble les morceaux de voix off en un seul fichier, renvoie sa durée. */
export async function concatAudio(files, out) {
  if (files.length === 1) {
    fs.copyFileSync(files[0], out);
  } else {
    const list = out + '.txt';
    fs.writeFileSync(list, files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'));
    await run(bin(), ['-y', '-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'libmp3lame', '-b:a', '128k', out], { timeout: 120000 });
    fs.rmSync(list, { force: true });
  }
  return duration(out);
}

/**
 * Allonge un plan pour couvrir `seconds` : si la voix off dure plus longtemps
 * que la vidéo, on boucle une image plutôt que de couper la phrase.
 */
export async function fitClip({ clip, seconds, out }) {
  const d = (await duration(clip)) || 0;
  if (d >= seconds - 0.05) return clip;
  const list = out + '.loop.txt';
  fs.writeFileSync(list, `file '${clip.replace(/'/g, "'\\''")}'\nfile '${clip.replace(/'/g, "'\\''")}'\nfile '${clip.replace(/'/g, "'\\''")}'`);
  await run(bin(), ['-y', '-f', 'concat', '-safe', '0', '-i', list, '-t', String(seconds), '-c', 'copy', out], { timeout: 120000 });
  fs.rmSync(list, { force: true });
  return out;
}

/** Durée d'un média (secondes). */
export async function duration(file) {
  try {
    const { stderr } = await run(bin(), ['-i', file], { timeout: 20000 }).catch((e) => ({ stderr: e.stderr || '' }));
    const m = String(stderr).match(/Duration: (\d+):(\d+):([\d.]+)/);
    if (!m) return null;
    return (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]);
  } catch { return null; }
}

export function sizeOf(file) {
  try { return fs.statSync(file).size; } catch { return 0; }
}
