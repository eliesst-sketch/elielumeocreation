#!/usr/bin/env node
/**
 * Faux serveur fal.ai — pour tester le pipeline payant SANS compte ni argent.
 *
 * Il répond à `POST /<model>` comme le vrai fal.run :
 *   { video: { url } }  → un petit MP4 généré par FFmpeg
 * et sert ce MP4 sur /files/:id.
 *
 *   node tools/mock-fal-server.js 9001
 *   FAL_API_BASE=http://localhost:9001 FAL_KEY=fake AI_MODE=paid npm start
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const PORT = Number(process.argv[2] || 9001);
const DUR = Number(process.env.MOCK_FAL_DUR || 4);
const FF = process.env.FFMPEG_BIN || 'ffmpeg';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'falfake-'));
const colors = ['0x1b2a4a', '0x2a1b3a', '0x14342a', '0x3a2418', '0x1a1a2e', '0x2e1a28'];
let n = 0;

function makeClip(i) {
  const file = path.join(dir, `shot-${i}.mp4`);
  const c = colors[i % colors.length];
  // 4 s de dégradé + mouvement lent : de quoi tester concat et audio
  execFileSync(FF, [
    '-y', '-loglevel', 'error',
    '-f', 'lavfi', '-i', `gradients=s=720x1280:c0=${c}:c1=0x000000:d=${DUR}`,
    '-t', String(DUR), '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    file,
  ], { timeout: 60000 });
  return file;
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname.startsWith('/files/')) {
    const f = path.join(dir, path.basename(url.pathname));
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nope'); }
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': fs.statSync(f).size });
    return fs.createReadStream(f).pipe(res);
  }
  if (req.method === 'POST') {
    // vérifie la présence de l'en-tête d'autorisation, comme le vrai fal
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Key ')) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ detail: 'Unauthorized' }));
    }
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      n++;
      let prompt = 'sans prompt';
      try { prompt = JSON.parse(body).prompt || prompt; } catch {}
      const file = makeClip(n);
      const host = `http://127.0.0.1:${PORT}`;
      console.log(`[fal-fake] plan ${n} · ${prompt.slice(0, 50)}`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ video: { url: `${host}/files/${path.basename(file)}` }, seed: n }));
    });
    return;
  }
  res.writeHead(404); res.end();
}).listen(PORT, '0.0.0.0', () => console.log(`[fal-fake] http://localhost:${PORT} (durée ${DUR}s par plan)`));
