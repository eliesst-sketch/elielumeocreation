/* ================= LUMEO STUDIO (démo simulée) ================= */
const tr = (fr) => (window.LumeoI18n ? window.LumeoI18n.t(fr) : fr);

const PALETTES = {
  'Cinématique':   ['#2a1650', '#7c5cff', '#ff4d9d'],
  'Golden hour':   ['#3a2210', '#ffc457', '#ff6b6b'],
  'Néon nocturne': ['#06121f', '#2fe3c9', '#3b82f6'],
  'Organic':       ['#0d2418', '#6ee7b7', '#facc15'],
  'Rétro 70\'s':   ['#3d2418', '#e07a5f', '#ffd6a5'],
  'Pastel':        ['#2b1f3a', '#ff9ecd', '#c084fc'],
};
const DUR_COST = { 8: 1, 15: 2, 30: 3, 60: 6 };

const state = {
  view: 'create',
  style: 'Cinématique',
  ratio: '9:16',
  dur: 15,
  voice: '🇫🇷 Léa · chaleureuse',
  credits: 120,
  quota: 150,
  generated: 30,
  library: [],
  playing: false,
  clock: 0,
  last: 0,
  raf: null,
  rendering: false,
};

/* ---------------- navigation ---------------- */
function go(v) {
  state.view = v;
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === 'view-' + v));
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  document.getElementById('side').classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (v === 'library') renderLibrary();
  if (v === 'analytics') drawChart();
  if (v === 'billing') renderInvoices();
  if (v === 'templates') renderTemplates();
  if (v === 'publish') initPublish();
  document.dispatchEvent(new CustomEvent('lumeo:view', { detail: { view: v } }));
}
function toggleSide() { document.getElementById('side').classList.toggle('open'); }
document.querySelectorAll('.nav-item').forEach(b => b.addEventListener('click', () => go(b.dataset.view)));

/* ---------------- prompt helpers ---------------- */
const PROMPTS = [
  'Une pub pour une gourde isotherme qui garde l\'eau glacée 24 h. Cible : sportifs urbains, ton énergique, ambiance fin de journée en ville.',
  'Une créatrice filme son bureau à la maison et présente une crème hydratante bio. Ton complice, lumière naturelle, format UGC face caméra.',
  'Promo flash −40 % sur des baskets running. Compte à rebours, plans dynamiques, couleurs vives, urgence et appel à l\'action clair.',
  'L\'histoire d\'une marque de café familial depuis 1987. Grain filmique, voix chaude, images de torréfaction lentes et artisanales.',
];
function fillPrompt(i) { document.getElementById('prompt').value = PROMPTS[i]; updateCount(); }
function updateCount() {
  const v = document.getElementById('prompt').value.length;
  document.getElementById('pcount').textContent = v;
  document.getElementById('pcount').style.color = v > 560 ? '#ff8fb1' : '';
}
document.getElementById('prompt').addEventListener('input', updateCount);

/* option groups */
function bindGroup(id, fn) {
  const host = document.getElementById(id);
  if (!host) return;
  host.addEventListener('click', (e) => {
    const b = e.target.closest('.opt, .ratio, .dur');
    if (!b || !host.contains(b)) return;
    host.querySelectorAll('.opt, .ratio, .dur').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    fn(b.textContent.trim(), b);
  });
}
bindGroup('styles', (txt) => { state.style = txt.replace(/\s+/g, ' ').trim(); });
bindGroup('ratios', (txt, b) => { state.ratio = b.dataset.r; resizeStage(); updateFmt(); });
bindGroup('durs', (txt, b) => { state.dur = +b.dataset.d; updateCost(); resizeStage(); updateFmt(); });
bindGroup('voices', (txt) => { state.voice = txt; });

function updateCost() {
  document.getElementById('cost').textContent = DUR_COST[state.dur] || 2;
}
function updateFmt() {
  document.getElementById('stage-fmt').textContent = `• ${state.ratio.replace(':', ':')} · 1080p`;
}

/* ---------------- stage sizing ---------------- */
const stage = document.getElementById('stage');
const cv = document.getElementById('cv');

function resizeStage() {
  const panelW = stage.parentElement.clientWidth || 560;
  const [w, h] = state.ratio.split(':').map(Number);
  const maxH = 430;
  let width = panelW, height = panelW * h / w;
  if (height > maxH) { height = maxH; width = maxH * w / h; }
  stage.style.width = Math.round(width) + 'px';
  stage.style.height = Math.round(height) + 'px';
  stage.style.marginInline = 'auto';
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(width * dpr);
  cv.height = Math.round(height * dpr);
}
window.addEventListener('resize', () => { resizeStage(); if (state.view === 'analytics') drawChart(); });

/* ---------------- scene drawing ---------------- */
function lerp(a, b, t) { return a + (b - a) * t; }
function mix(c1, c2, t) {
  const p = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const a = p(c1), b = p(c2);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

function drawScene(ctx, W, H, t, pal, sceneIndex) {
  const [dark, mid, hot] = pal;
  ctx.clearRect(0, 0, W, H);

  // background
  const bg = ctx.createLinearGradient(0, 0, W * .3, H);
  bg.addColorStop(0, mix(dark, mid, 0.25));
  bg.addColorStop(0.6, dark);
  bg.addColorStop(1, '#05040a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // moving glow
  const gx = W * (0.35 + 0.28 * Math.sin(t * 0.55 + sceneIndex));
  const gy = H * (0.32 + 0.14 * Math.cos(t * 0.42));
  const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(W, H) * 0.62);
  glow.addColorStop(0, mid + 'cc');
  glow.addColorStop(0.42, hot + '55');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';

  // hills / product silhouette depending on scene
  for (let layer = 0; layer < 3; layer++) {
    const base = H * (0.62 + layer * 0.11);
    const amp = H * (0.05 + layer * 0.02);
    const speed = 0.25 + layer * 0.12;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += W / 48) {
      const y = base + Math.sin(x / W * 5.4 + t * speed + layer * 2) * amp
                     + Math.sin(x / W * 11 - t * speed * .6) * amp * .35;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = mix(dark, '#000000', 0.18 + layer * 0.22);
    ctx.fill();
  }

  // floating particles
  for (let i = 0; i < 26; i++) {
    const seed = i * 12.9898;
    const px = ((Math.sin(seed) * 43758.5453) % 1 + 1) % 1;
    const py = ((Math.sin(seed * 1.7) * 24634.6345) % 1 + 1) % 1;
    const x = px * W + Math.sin(t * 0.6 + i) * W * 0.02;
    const y = ((py * H - t * (12 + (i % 5) * 9)) % H + H) % H;
    const r = 1 + (i % 3) * 0.9;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${0.10 + (i % 4) * 0.06})`;
    ctx.fill();
  }

  // central "product" hero shape
  const cx = W / 2, cy = H * 0.44;
  const s = Math.min(W, H);
  ctx.save();
  ctx.translate(cx, cy + Math.sin(t * 1.1) * s * 0.012);
  const pg = ctx.createLinearGradient(-s * .12, -s * .18, s * .12, s * .18);
  pg.addColorStop(0, mid);
  pg.addColorStop(1, hot);
  ctx.fillStyle = pg;
  ctx.beginPath();
  const w0 = s * (0.13 + 0.015 * Math.sin(t * 0.8));
  const h0 = s * 0.23;
  roundRect(ctx, -w0 / 2, -h0 / 2, w0, h0, w0 * 0.28);
  ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  roundRect(ctx, -w0 * 0.18, -h0 * 0.32, w0 * 0.16, h0 * 0.5, w0 * 0.08);
  ctx.fill();
  ctx.restore();

  // light sweep
  const sweep = ((t * 0.28) % 1) * W * 1.6 - W * 0.3;
  const sg = ctx.createLinearGradient(sweep, 0, sweep + W * 0.35, H * 0.5);
  sg.addColorStop(0, 'rgba(255,255,255,0)');
  sg.addColorStop(0.5, 'rgba(255,255,255,.10)');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, W, H);

  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.78);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,.62)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // grain
  ctx.globalAlpha = 0.045;
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * W, y = Math.random() * H;
    ctx.fillStyle = Math.random() > .5 ? '#fff' : '#000';
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* overlay : safe zones + captions */
function drawOverlay(ctx, W, H, t, opts) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const fs = Math.round(13 * dpr);
  ctx.font = `600 ${fs}px Inter, system-ui, sans-serif`;
  ctx.textBaseline = 'middle';

  // caption pill
  const words = [tr('GARDE FROID'), tr('24 HEURES'), tr('ZÉRO PLASTIQUE'), tr('COMMANDE TON pack')];
  const idx = Math.min(words.length - 1, Math.floor((t / (state.dur / 4)) % 4));
  const label = words[idx];
  const tw = ctx.measureText(label).width;
  const padX = 12 * dpr, ph = 30 * dpr;
  const bx = W / 2 - tw / 2 - padX, by = H * 0.70;
  ctx.fillStyle = 'rgba(8,6,14,.62)';
  roundRect(ctx, bx, by, tw + padX * 2, ph, ph / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.fillText(label, W / 2, by + ph / 2 + 0.5);

  // brand watermark
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.font = `700 ${Math.round(11 * dpr)}px Inter, system-ui, sans-serif`;
  ctx.fillText('LUMEO', 14 * dpr, 20 * dpr);

  // voice waveform (bottom)
  const n = 34, bw = W * 0.8 / n;
  for (let i = 0; i < n; i++) {
    const amp = (0.25 + 0.75 * Math.abs(Math.sin(i * 0.7 + t * 6))) * H * 0.028;
    ctx.fillStyle = `rgba(${Math.min(255,124 + i * 4)},${92 + i * 3},255,.55)`;
    ctx.fillRect(W * 0.1 + i * bw, H * 0.955 - amp / 2, bw * 0.55, amp);
  }
}

/* ---------------- render loop ---------------- */
function loop(now) {
  const ctx = cv.getContext('2d');
  const dt = state.last ? (now - state.last) / 1000 : 0;
  state.last = now;
  if (state.playing) {
    state.clock += dt;
    if (state.clock > state.dur) state.clock = 0;
    document.getElementById('scrub-fill').style.width = (state.clock / state.dur * 100) + '%';
    document.getElementById('time').textContent = fmtTime(state.clock) + ' / ' + fmtTime(state.dur);
  }
  if (state.generated <= 30) {
    ctx.clearRect(0, 0, cv.width, cv.height);
  } else {
    const pal = PALETTES[state.style] || PALETTES['Cinématique'];
    const sceneIndex = Math.floor((state.clock / (state.dur / 4)) % 4);
    drawScene(ctx, cv.width, cv.height, now / 1000, pal, sceneIndex);
  }
  if (state.generated > 30) drawOverlay(ctx, cv.width, cv.height, state.clock, {});
  state.raf = requestAnimationFrame(loop);
}
function fmtTime(s) { const m = Math.floor(s / 60), r = Math.floor(s % 60); return m + ':' + String(r).padStart(2, '0'); }

/* ---------------- generation ---------------- */
const STEPS = ['Analyse du brief…', 'Écriture du script publicitaire…', 'Composition du storyboard…', 'Génération des plans…', 'Synthèse voix off…', 'Montage & étalonnage…'];

function generate() {
  if (state.rendering) return;
  const cost = DUR_COST[state.dur] || 2;
  if (state.credits < cost) { toast('Plus assez de crédits — recharge dans Abonnement', 'warn'); go('billing'); return; }
  const prompt = document.getElementById('prompt').value.trim();
  if (prompt.length < 12) { toast('Décris un peu plus ton produit (12 caractères min.)', 'warn'); return; }

  state.rendering = true;
  const btn = document.getElementById('gen-btn');
  btn.disabled = true;
  btn.innerHTML = tr('Génération en cours…');

  document.getElementById('stage-empty').style.display = 'none';
  document.getElementById('stage-hud').style.display = 'none';
  document.getElementById('stage-tag').textContent = tr('Rendu');
  document.getElementById('stage-tag').className = 'tag tag-pink';

  const overlay = document.createElement('div');
  overlay.className = 'render-overlay';
  overlay.innerHTML = `
    <div>
      <div class="ring"></div>
      <h4 id="ro-title">${tr('Analyse du brief…')}</h4>
      <p id="ro-det">${state.style} · ${state.ratio} · ${state.dur} s</p>
      <div class="render-bar"><i id="ro-bar"></i></div>
      <div class="render-steps" id="ro-steps">${STEPS.map((s, i) => `<span class="${i === 0 ? 'on' : ''}">${i + 1}</span>`).join('')}</div>
    </div>`;
  stage.appendChild(overlay);

  let p = 0;
  const total = 4200;
  const start = performance.now();

  // Si le backend est joignable, on lance un vrai job en parallèle (mock côté serveur inclus)
  if (window.LumeoApi) {
    window.LumeoApi.generate(
      { prompt, style: state.style, ratio: state.ratio, duration: state.dur },
      (job) => {
        const map = { script: 1, storyboard: 2, shots: 3, voice: 4, edit: 5 };
        const step = map[job.status] || 0;
        const title = document.getElementById('ro-title');
        if (title && STEPS[step]) title.textContent = tr(STEPS[step]);
      }
    ).then((job) => {
      if (job && job.videoUrl) {
        console.info('[Elie Lumeo Creation] rendu serveur prêt :', job.videoUrl);
        showRenderedVideo(job);
      }
    });
  }
  const tick = () => {
    const el = performance.now() - start;
    p = Math.min(100, el / total * 100);
    document.getElementById('ro-bar').style.width = p + '%';
    const si = Math.min(STEPS.length - 1, Math.floor(p / (100 / STEPS.length)));
    document.getElementById('ro-title').textContent = tr(STEPS[si]);
    document.querySelectorAll('#ro-steps span').forEach((s, i) => s.classList.toggle('on', i <= si));
    if (p < 100) requestAnimationFrame(tick);
    else finish();
  };
  requestAnimationFrame(tick);

  function finish() {
    overlay.remove();
    state.rendering = false;
    btn.disabled = false;
    btn.innerHTML = tr('Générer la vidéo');
    state.credits -= cost;
    state.generated++;
    try { localStorage.setItem('lumeo_credits', String(state.credits)); } catch (e) {}
    updateCredits();
    document.getElementById('stage-tag').textContent = tr('Prêt');
    document.getElementById('stage-tag').className = 'tag tag-aqua';
    document.getElementById('stage-hud').style.display = 'flex';
    state.clock = 0;
    state.playing = true;
    document.getElementById('play-btn').innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';

    const title = cleanTitle(prompt);
    state.library.unshift({
      id: Date.now(),
      titleRaw: title,
      title: tr(title),
      style: state.style,
      ratio: state.ratio,
      dur: state.dur,
      date: 'À l\'instant',
      status: 'Publiée',
      pal: PALETTES[state.style] || PALETTES['Cinématique'],
    });
    document.getElementById('lib-count').textContent = state.library.length;
    toast(tr('Vidéo générée · ') + state.dur + ' s · ' + state.ratio, 'ok');
  }
}

/* Affiche la vraie vidéo produite par le backend dans la scène de prévisualisation.
   Le rendu mock (canvas) reste le fallback quand aucun serveur ne répond. */
function showRenderedVideo(job) {
  const stage = document.getElementById('stage');
  if (!stage) return;
  let old = document.getElementById('stage-live');
  if (old) old.remove();

  const box = document.createElement('div');
  box.id = 'stage-live';
  box.className = 'stage-live';
  box.innerHTML = `
    <video src="${job.videoUrl}" controls autoplay muted loop playsinline></video>
    <div class="stage-live-bar">
      <span>${job.scriptSource === 'free-llm' ? tr('Script IA') : tr('Script')} · ${(job.shots || []).length} ${tr('plans')} · ${job.fallbackReason === 'fal_forbidden' ? tr('mode secours : images IA animées') : 'FFmpeg'}</span>
      <a href="${job.videoUrl}" download>${tr('Télécharger')}</a>
    </div>`;
  stage.appendChild(box);
  document.getElementById('stage-empty').style.display = 'none';
  document.getElementById('stage-hud').style.display = 'none';
  document.getElementById('stage-tag').textContent = 'IA';
  document.getElementById('stage-tag').className = 'tag tag-aqua';
}

function cleanTitle(p) {
  let t = p.replace(/^(une|un|des|le|la|les)\s+/i, '');
  t = t.split(/[.,!?]/)[0];
  t = t.length > 62 ? t.slice(0, 59) + '…' : t;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function updateCredits() {
  const val = state.credits;
  const quota = Math.max(state.quota, val, 1);
  document.getElementById('credits-val').textContent = val;
  document.getElementById('credits-mobile').textContent = val;
  document.getElementById('credits-bar').style.width = Math.min(100, val / quota * 100) + '%';
  const qEl = document.querySelector('.credit-box .row b');
  if (qEl) qEl.innerHTML = `<span id="credits-val">${val}</span> / ${quota}`;
  const bc = document.getElementById('bill-credits');
  if (bc) {
    const used = Math.max(0, quota - val);
    bc.textContent = used;
    const bq = document.getElementById('bill-quota');
    if (bq) bq.textContent = quota;
    document.getElementById('bill-bar').style.width = Math.min(100, used / quota * 100) + '%';
  }
}

/* ---------------- player ---------------- */
function togglePlay() {
  if (state.generated <= 30) { toast('Génère d\'abord une vidéo', 'warn'); return; }
  state.playing = !state.playing;
  document.getElementById('play-btn').innerHTML = state.playing
    ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
    : '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="m8 5 11 7-11 7V5Z"/></svg>';
}
function seek(e) {
  const r = e.currentTarget.getBoundingClientRect();
  state.clock = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * state.dur;
}
function publish() {
  if (state.generated <= 30) { toast('Génère d\'abord une vidéo', 'warn'); return; }
  go('publish');
  setTimeout(() => openPublish(), 120);
}
function topUp() {
  state.credits += 100;
  try { localStorage.setItem('lumeo_credits', String(state.credits)); } catch (e) {}
  updateCredits();
  toast('+100 crédits ajoutés (démo)', 'ok');
}
/* ---------- portail client Stripe ---------- */
async function openBillingPortal() {
  const msg = document.getElementById('portal-msg');
  if (!window.LumeoApi || !(await window.LumeoApi.probe())) {
    if (msg) msg.textContent = 'Gestion de la carte disponible une fois le site en ligne avec le paiement activé.';
    return;
  }
  if (msg) msg.textContent = 'Ouverture du portail sécurisé…';
  const r = await window.LumeoApi.portal();
  if (!r || r.error || !r.url) {
    if (msg) {
      msg.textContent = r && r.error === 'stripe_mock'
        ? 'Paiement en mode démonstration : le portail n\'existe pas encore.'
        : 'Portail indisponible : aucun abonnement actif sur ce compte.';
    }
  }
}

function copyLink() {
  copyText('https://elielumeocreation.com/?ref=camille');
  toast('Lien d\'affiliation copié', 'ok');
}
function resetAll() {
  state.clock = 0; state.playing = false;
  document.getElementById('prompt').value = PROMPTS[0];
  updateCount();
  toast('Studio réinitialisé', 'ok');
}

/* ---------------- library ---------------- */
const SEED = [
  { id: 1, title: 'Gourde isotherme 24 h — hook “chaleur de ouf”', style: 'Cinématique', ratio: '9:16', dur: 15, date: 'Hier', status: 'Publiée', pal: PALETTES['Cinématique'] },
  { id: 2, title: 'Crème hydratante bio — UGC face caméra', style: 'Organic', ratio: '9:16', dur: 30, date: 'Il y a 2 j', status: 'Publiée', pal: PALETTES['Organic'] },
  { id: 3, title: 'Baskets running −40 % — promo flash', style: 'Néon nocturne', ratio: '9:16', dur: 15, date: 'Il y a 3 j', status: 'Brouillon', pal: PALETTES['Néon nocturne'] },
  { id: 4, title: 'Café artisanal depuis 1987 — brand story', style: 'Rétro 70\'s', ratio: '16:9', dur: 60, date: 'Il y a 4 j', status: 'Publiée', pal: PALETTES['Rétro 70\'s'] },
  { id: 5, title: 'Sérum vitamine C — packshot luxe', style: 'Golden hour', ratio: '1:1', dur: 8, date: 'Il y a 6 j', status: 'Publiée', pal: PALETTES['Golden hour'] },
  { id: 6, title: 'Abonnement box beauté — unboxing pastel', style: 'Pastel', ratio: '9:16', dur: 30, date: 'Il y a 8 j', status: 'Publiée', pal: PALETTES['Pastel'] },
];

function renderLibrary() {
  if (!state.libSeeded) { state.library = [...SEED]; state.libSeeded = true; document.getElementById('lib-count').textContent = String(state.library.length); }
  const q = (document.getElementById('lib-search').value || '').toLowerCase();
  const list = state.library.filter(v => v.title.toLowerCase().includes(q) || v.style.toLowerCase().includes(q));
  const grid = document.getElementById('lib-grid');
  if (!list.length) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><b>Aucun résultat</b>Essaie un autre mot-clé.</div>`;
    return;
  }
  grid.innerHTML = list.map(v => `
    <div class="vid-card" onclick="openVideo(${v.id})">
      <div class="vid-thumb">
        <canvas data-pal='${JSON.stringify(v.pal)}' data-seed="${v.id}"></canvas>
        <span class="stat-badge" style="${v.status === 'Brouillon' ? 'color:#ffd08a' : ''}">${v.status}</span>
        <span class="dur-badge">${v.dur} s</span>
      </div>
      <div class="vid-meta">
        <h4>${v.title}</h4>
        <div class="row"><span>${v.style} · ${v.ratio}</span><span>${v.date}</span></div>
      </div>
    </div>`).join('');
  grid.querySelectorAll('canvas').forEach(c => {
    const pal = JSON.parse(c.dataset.pal);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = 420 * dpr / 2; c.height = 236 * dpr / 2;
    const ctx = c.getContext('2d');
    drawScene(ctx, c.width, c.height, (Number(c.dataset.seed) * 3.7) % 20, pal, Number(c.dataset.seed) % 4);
  });
}
function openVideo(id) {
  const v = state.library.find(x => x.id === id);
  if (!v) return;
  state.style = v.style; state.dur = v.dur; state.ratio = v.ratio;
  document.querySelectorAll('#styles .opt').forEach(o => o.classList.toggle('on', o.textContent.trim() === v.style));
  document.querySelectorAll('#durs .dur').forEach(o => o.classList.toggle('on', +o.dataset.d === v.dur));
  document.querySelectorAll('#ratios .ratio').forEach(o => o.classList.toggle('on', o.dataset.r === v.ratio));
  go('create');
  resizeStage(); updateCost(); updateFmt();
  document.getElementById('stage-empty').style.display = 'none';
  document.getElementById('stage-hud').style.display = 'flex';
  if (state.generated <= 30) state.generated++;
  state.clock = 0; state.playing = true;
  toast('« ' + v.title.slice(0, 32) + '… » chargée dans le studio', 'ok');
}

/* ---------------- templates ---------------- */
const TEMPLATES = [
  { t: 'Hook choc 3 s', d: 'Problème brutal + solution immédiate. Idéal TikTok Ads.', tag: 'Convertis', c: PALETTES['Néon nocturne'], pal: 'Néon nocturne' },
  { t: 'UGC face caméra', d: 'Un créateur parle à la caméra, style authentique.', tag: 'UGC', c: PALETTES['Organic'], pal: 'Organic' },
  { t: 'Unboxing ASMR', d: 'Plans macro, sons de matière, lumière douce.', tag: 'E-commerce', c: PALETTES['Pastel'], pal: 'Pastel' },
  { t: 'Avant / Après', d: 'Split screen et transition satisfaisante.', tag: 'Skincare', c: PALETTES['Golden hour'], pal: 'Golden hour' },
  { t: 'Promo compte à rebours', d: 'Urgence, prix barré, CTA plein écran.', tag: 'Promo', c: PALETTES['Rétro 70\'s'], pal: 'Rétro 70\'s' },
  { t: 'Brand story 60 s', d: 'Récit d\'origine, grain filmique, voix chaude.', tag: 'Marque', c: PALETTES['Cinématique'], pal: 'Cinématique' },
];
function renderTemplates() {
  const g = document.getElementById('tpl-grid');
  if (g.dataset.done) return;
  g.dataset.done = '1';
  g.innerHTML = TEMPLATES.map((x, i) => `
    <div class="tpl" onclick="useTemplate(${i})">
      <div class="cover" style="background:linear-gradient(150deg,${x.c[0]},${x.c[1]} 55%,${x.c[2]})">
        <span class="tag tag-aqua">${x.tag}</span>
      </div>
      <h4>${x.t}</h4>
      <p>${x.d}</p>
    </div>`).join('');
}
function useTemplate(i) {
  const t = TEMPLATES[i];
  state.style = t.pal;
  document.querySelectorAll('#styles .opt').forEach(o => o.classList.toggle('on', o.textContent.replace(/\s+/g,' ').trim() === t.pal));
  go('create');
  document.getElementById('prompt').value = t.t + ' — ' + t.d + ' Décris ici ton produit et ta promesse principale.';
  updateCount();
  toast('Template « ' + t.t + ' » chargé', 'ok');
}


/* ================= RÉSEAUX & PUBLICATIONS ================= */

const NETWORKS = [
  { id: 'tiktok', name: 'TikTok', handle: '@studio9.officiel', connected: true,
    color: '#111', icon: '<svg width="17" height="17" viewBox="0 0 24 24" fill="#fff"><path d="M16.5 3h-2.7v11.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.2a5.3 5.3 0 1 0 4.5 5.2V8.6c.9.7 2 1.1 3.2 1.2V7.1a3.6 3.6 0 0 1-3.2-3.5V3Z"/></svg>' },
  { id: 'instagram', name: 'Instagram Reels', handle: '@studio9.fr', connected: true,
    color: 'linear-gradient(140deg,#f9ce34,#ee2a7b 55%,#6228d7)', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1.2" fill="#fff" stroke="none"/></svg>' },
  { id: 'youtube', name: 'YouTube Shorts', handle: '@studio9', connected: false,
    color: '#ff0033', icon: '<svg width="17" height="17" viewBox="0 0 24 24" fill="#fff"><path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8C22 15.2 22 12 22 12s0-3.2-.4-4.8ZM10 15.2V8.8L15.5 12 10 15.2Z"/></svg>' },
];

const pubState = {
  queue: [
    { id: 'q1', title: 'Crème hydratante bio — UGC face caméra', when: 'Ce soir · 19 h 00', status: 'plan', targets: ['tiktok', 'instagram'], pal: ['#0d2418', '#6ee7b7', '#facc15'] },
    { id: 'q2', title: 'Baskets running −40 % — promo flash', when: 'Demain · 12 h 00', status: 'plan', targets: ['tiktok'], pal: ['#06121f', '#2fe3c9', '#3b82f6'] },
  ],
  history: [
    { title: 'Gourde isotherme 24 h — hook chaleur', targets: ['tiktok', 'instagram'], date: 'Hier · 19 h 02', views: '82 k', status: 'En ligne' },
    { title: 'Sérum vitamine C — packshot luxe', targets: ['instagram'], date: 'Il y a 2 j', views: '54 k', status: 'En ligne' },
    { title: 'Café artisanal — brand story', targets: ['youtube', 'instagram'], date: 'Il y a 3 j', views: '31 k', status: 'En ligne' },
    { title: 'Box beauté — unboxing pastel', targets: ['tiktok'], date: 'Il y a 5 j', views: '128 k', status: 'En ligne' },
  ],
  selected: [],
  timing: 'now',
  video: null,
};

function pfIcon(net, size) {
  const n = NETWORKS.find((x) => x.id === net);
  const px = size || 26;
  return `<span style="width:${px}px;height:${px}px;border-radius:7px;display:grid;place-items:center;background:${n.color}">${n.icon}</span>`;
}

function renderAccounts() {
  const host = document.getElementById('acct-grid');
  if (!host) return;
  host.innerHTML = NETWORKS.map((n) => `
    <div class="acct ${n.connected ? '' : 'off'}">
      <span class="pf">${n.icon.replace('width="17" height="17"', 'width="18" height="18"')}</span>
      <div class="l">
        <b>${n.name}</b>
        <small>${n.connected ? n.handle : 'Non connecté'}</small>
      </div>
      <span class="state ${n.connected ? 'on' : 'no'}">${n.connected ? 'Actif' : 'Off'}</span>
      <button class="btn btn-ghost btn-sm" onclick="toggleAccount('${n.id}')">${n.connected ? 'Gérer' : 'Connecter'}</button>
    </div>`).join('');
}

function toggleAccount(id) {
  const n = NETWORKS.find((x) => x.id === id);
  if (!n) return;
  n.connected = !n.connected;
  if (!n.connected) pubState.selected = pubState.selected.filter((x) => x !== id);
  renderAccounts();
  renderPubAccounts();
  toast(n.name + (n.connected ? ' connecté · studio9' : ' déconnecté'), n.connected ? 'ok' : 'warn');
}

function renderQueue() {
  const host = document.getElementById('queue');
  if (!host) return;
  const cnt = document.getElementById('queue-count');
  if (cnt) cnt.textContent = pubState.queue.length + ' ' + tr('en attente');
  if (!pubState.queue.length) {
    host.innerHTML = `<div class="empty" style="padding:34px 16px"><b>File vide</b>Planifie une vidéo pour la voir ici.</div>`;
    return;
  }
  host.innerHTML = pubState.queue.map((q) => `
    <div class="post-row">
      <div class="thumb"><canvas data-pal='${JSON.stringify(q.pal)}' data-seed="${q.id.length * 7}"></canvas></div>
      <div class="l">
        <b>${q.title}</b>
        <small>${q.when} <span class="pf-dots">${q.targets.map((t) => `<span class="pf-dot ${t === 'tiktok' ? 'tt' : t === 'instagram' ? 'ig' : 'yt'}">${t === 'tiktok' ? 'TT' : t === 'instagram' ? 'IG' : 'YT'}</span>`).join('')}</span></small>
      </div>
      <span class="st-badge st-plan">${tr('Planifiée')}</span>
      <button class="icon-mini" title="Publier maintenant" onclick="publishNow('${q.id}')">▶</button>
      <button class="icon-mini" title="Retirer" onclick="removeQueued('${q.id}')">✕</button>
    </div>`).join('');
  host.querySelectorAll('canvas').forEach((c) => {
    const pal = JSON.parse(c.dataset.pal);
    c.width = 128; c.height = 88;
    drawScene(c.getContext('2d'), 128, 88, 3.4, pal, 1);
  });
}

function renderHistory() {
  const body = document.getElementById('history-body');
  if (!body) return;
  body.innerHTML = pubState.history.map((h) => `
    <tr>
      <td><b>${h.title}</b></td>
      <td><span class="pf-dots">${h.targets.map((t) => `<span class="pf-dot ${t === 'tiktok' ? 'tt' : t === 'instagram' ? 'ig' : 'yt'}">${t === 'tiktok' ? 'TT' : t === 'instagram' ? 'IG' : 'YT'}</span>`).join('')}</span></td>
      <td>${h.date}</td>
      <td>${h.views}</td>
      <td><span class="st-badge st-done">${tr(h.status)}</span></td>
    </tr>`).join('');
}

function renderCalendar() {
  const cal = document.getElementById('cal');
  if (!cal) return;
  const planned = [3, 8, 12, 17, 21, 26];
  let html = '';
  for (let i = 1; i <= 28; i++) {
    const has = planned.includes(i);
    const today = i === 5;
    html += `<div class="cal-cell ${has ? 'has' : ''} ${today ? 'today' : ''}">${i}</div>`;
  }
  cal.innerHTML = html;
}

/* ---------- modal ---------- */
function openPublish(videoId) {
  const v = videoId ? (state.library.find((x) => x.id === videoId) || state.library[0]) : (state.library[0] || { title: 'Gourde isotherme 24 h — hook chaleur', pal: PALETTES['Cinématique'], dur: 15, ratio: '9:16' });
  pubState.video = v;
  pubState.selected = NETWORKS.filter((n) => n.connected).map((n) => n.id).slice(0, 2);
  if (!pubState.selected.length) pubState.selected = ['tiktok'];

  document.getElementById('pub-chosen').innerHTML = `
    <div class="pub-chosen">
      <div class="thumb"><canvas id="pub-canvas"></canvas></div>
      <div><b>${v.title}</b><small>${v.dur || 15} s · ${v.ratio || '9:16'} · 1080p</small></div>
    </div>`;
  const c = document.getElementById('pub-canvas');
  c.width = 148; c.height = 100;
  drawScene(c.getContext('2d'), 148, 100, 2.2, v.pal || PALETTES['Cinématique'], 2);

  renderPubAccounts();
  document.getElementById('pub-modal').classList.add('open');
}
function renderPubAccounts() {
  const host = document.getElementById('pub-accounts');
  if (!host) return;
  host.innerHTML = NETWORKS.map((n) => {
    const on = pubState.selected.includes(n.id);
    return `<span class="acct-chip ${on ? 'on' : ''} ${n.connected ? '' : 'dis'}" onclick="${n.connected ? `toggleTarget('${n.id}')` : `toast('Connecte ${n.name} d\\'abord','warn')`}">
      ${n.icon.replace('width="17" height="17"', 'width="13" height="13"')} ${n.name.split(' ')[0]}
    </span>`;
  }).join('');
}
function toggleTarget(id) {
  pubState.selected = pubState.selected.includes(id)
    ? pubState.selected.filter((x) => x !== id)
    : [...pubState.selected, id];
  renderPubAccounts();
}
function closePublish() { document.getElementById('pub-modal').classList.remove('open'); }

document.getElementById('pub-timing') && document.getElementById('pub-timing').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-t]');
  if (!b) return;
  [...document.getElementById('pub-timing').children].forEach((x) => x.classList.remove('on'));
  b.classList.add('on');
  pubState.timing = b.dataset.t;
});

function confirmPublish() {
  if (!pubState.selected.length) { toast('Choisis au moins un compte', 'warn'); return; }
  const when = pubState.timing === 'now' ? tr('À l\'instant') : pubState.timing === 'evening' ? tr('Ce soir · 19 h 00') : tr('Demain · 12 h 00');
  const title = pubState.video ? pubState.video.title : 'Vidéo sans titre';
  const pal = (pubState.video && pubState.video.pal) || PALETTES['Cinématique'];

  if (pubState.timing === 'now') {
    pubState.history.unshift({ title, targets: [...pubState.selected], date: 'À l\'instant', views: '0', status: 'En ligne' });
    renderHistory();
    toast(tr('Publié sur ') + pubState.selected.length + tr(' compte(s) · en ligne'), 'ok');
  } else {
    pubState.queue.unshift({ id: 'q' + Date.now(), title, when, status: 'plan', targets: [...pubState.selected], pal });
    renderQueue();
    toast(tr('Publication planifiée · ') + tr(when), 'ok');
  }
  closePublish();
}

function publishNow(id) {
  const i = pubState.queue.findIndex((q) => q.id === id);
  if (i < 0) return;
  const q = pubState.queue[i];
  pubState.queue.splice(i, 1);
  pubState.history.unshift({ title: q.title, targets: q.targets, date: 'À l\'instant', views: '0', status: 'En ligne' });
  renderQueue(); renderHistory();
  toast(tr('Publication envoyée · ') + q.targets.length + tr(' compte(s)'), 'ok');
}
function removeQueued(id) {
  pubState.queue = pubState.queue.filter((q) => q.id !== id);
  renderQueue();
  toast(tr('Retiré de la file'), 'warn');
}

function initPublish() {
  renderAccounts();
  renderQueue();
  renderHistory();
  renderCalendar();
}

/* ---------------- analytics chart ---------------- */
function drawChart() {
  const c = document.getElementById('chart');
  if (!c) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = c.parentElement.clientWidth - 40, h = 220;
  c.width = w * dpr; c.height = h * dpr;
  c.style.width = w + 'px'; c.style.height = h + 'px';
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const views = [], convs = [];
  for (let i = 0; i < 30; i++) {
    views.push(6 + Math.sin(i * 0.5) * 3 + Math.random() * 4 + i * 0.55);
    convs.push(1.2 + Math.sin(i * 0.75 + 1) * 0.8 + Math.random() * 0.7 + i * 0.09);
  }
  const maxV = Math.max(...views) * 1.1, maxC = Math.max(...convs) * 1.15;
  const pad = { l: 8, r: 8, t: 10, b: 22 };
  const cw = (w - pad.l - pad.r) / 30;

  // grid
  ctx.strokeStyle = 'rgba(255,255,255,.06)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (h - pad.t - pad.b) * i / 4;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
  }

  // bars
  views.forEach((v, i) => {
    const bh = (v / maxV) * (h - pad.t - pad.b);
    const x = pad.l + i * cw + cw * 0.22;
    const bw = cw * 0.56;
    const g = ctx.createLinearGradient(0, h - pad.b - bh, 0, h - pad.b);
    g.addColorStop(0, 'rgba(140,110,255,.95)');
    g.addColorStop(1, 'rgba(124,92,255,.18)');
    ctx.fillStyle = g;
    const y = h - pad.b - bh;
    const r = Math.min(4, bw / 2);
    ctx.beginPath();
    ctx.moveTo(x, h - pad.b);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.lineTo(x + bw - r, y);
    ctx.quadraticCurveTo(x + bw, y, x + bw, y + r);
    ctx.lineTo(x + bw, h - pad.b);
    ctx.closePath();
    ctx.fill();
  });

  // conversions line
  ctx.beginPath();
  convs.forEach((v, i) => {
    const x = pad.l + i * cw + cw / 2;
    const y = h - pad.b - (v / maxC) * (h - pad.t - pad.b);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.strokeStyle = '#2fe3c9';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // labels
  ctx.fillStyle = 'rgba(255,255,255,.32)';
  ctx.font = '10px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ['1 nov', '8 nov', '15 nov', '22 nov', '30 nov'].forEach((d, i) => {
    const x = pad.l + (i * 7.25) * cw + cw / 2;
    ctx.fillText(d, Math.max(26, Math.min(x, w - 26)), h - 6);
  });
  ctx.textAlign = 'start';

  // top table
  const rows = [
    ['Gourde isotherme — hook chaleur', '128 k', '4,8 %', '4,2×'],
    ['Baskets running −40 %', '96 k', '3,9 %', '3,4×'],
    ['Crème bio — UGC face caméra', '74 k', '3,1 %', '2,8×'],
    ['Sérum vitamine C — packshot', '51 k', '2,6 %', '2,1×'],
  ];
  document.getElementById('top-body').innerHTML = rows.map(r =>
    `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td><td style="color:#7ff0e0;font-weight:600">${r[3]}</td></tr>`).join('');
}

/* ---------------- invoices ---------------- */
function renderInvoices() {
  const host = document.getElementById('invoices');
  if (host.dataset.done) return;
  host.dataset.done = '1';
  const rows = [
    ['12 déc. 2026', 'Creator — mensuel', '29,00 €'],
    ['12 nov. 2026', 'Creator — mensuel', '29,00 €'],
    ['12 oct. 2026', 'Creator — mensuel', '29,00 €'],
    ['12 sept. 2026', 'Creator — mensuel + pack 100', '44,00 €'],
  ];
  host.innerHTML = rows.map(([d, l, a]) => `
    <div class="invoice-row">
      <div class="l"><b>${l}</b><small>${d} · payée</small></div>
      <div style="display:flex;align-items:center;gap:14px">
        <b style="color:var(--txt);font-weight:600">${a}</b>
        <span class="dl" onclick="toast('Téléchargement de la facture (démo)','ok')">PDF</span>
      </div>
    </div>`).join('');
}

/* ---------------- boot ---------------- */
window.addEventListener('load', () => {
  try {
    const c = Number(localStorage.getItem('lumeo_credits'));
    if (!Number.isNaN(c) && c > 0) state.credits = c;
    const qt = Number(localStorage.getItem('lumeo_quota'));
    if (!Number.isNaN(qt) && qt > 0) state.quota = qt;
    const plan = localStorage.getItem('lumeo_plan');
    const cycle = localStorage.getItem('lumeo_cycle');
    const uname = document.getElementById('user-plan');
    const showCycle = cycle && !['free', 'gratuit', ''].includes(cycle);
    if (uname) uname.textContent = (plan ? tr('Plan ') + plan : tr('Plan Creator')) + (showCycle ? ' · ' + tr(cycle) : '');
    if (window.LumeoAuth) window.LumeoAuth.hydrate();
  } catch (e) {}
  // si le backend répond, les crédits viennent de la base (pas du localStorage)
  if (window.LumeoApi) {
    window.LumeoApi.me().then((me) => {
      if (!me) return;
      state.credits = me.credits;
      state.quota = me.quota || state.quota;
      if (me.plan) localStorage.setItem('lumeo_plan', me.plan[0].toUpperCase() + me.plan.slice(1));
      if (me.cycle) localStorage.setItem('lumeo_cycle', me.cycle);
      updateCredits();
      if (window.LumeoAuth) window.LumeoAuth.hydrate();
    });
  }

  updateCount();
  updateCost();
  updateFmt();
  resizeStage();
  updateCredits();
  document.getElementById('lib-count').textContent = '6';
  requestAnimationFrame(loop);
});
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && state.view === 'create' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); togglePlay(); }
  if (e.key === 'Escape') document.getElementById('side').classList.remove('open');
});


/* re-rendu des vues dynamiques au changement de langue */
document.addEventListener('lumeo:lang', () => {
  if (state.view === 'library') renderLibrary();
  if (state.view === 'publish') initPublish();
  if (state.view === 'analytics') drawChart();
  if (state.view === 'billing') renderInvoices();
  if (state.view === 'templates') renderTemplates();
});
