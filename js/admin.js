/* ================= LUMEO ADMIN — revenus (données de démo) ================= */
const tr = (fr) => (window.LumeoI18n ? window.LumeoI18n.t(fr) : fr);
const $ = (id) => document.getElementById(id);
const eur = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(n)) + ' €';
const eur2 = (n) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n) + ' €';
const num = (n) => new Intl.NumberFormat('fr-FR').format(Math.round(n));

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const DATA = {
  months: 12,
  mrr: [3200, 4150, 4900, 5600, 6380, 7250, 8100, 9350, 10600, 11800, 12520, 14820],
  affiliate: [310, 420, 505, 610, 700, 820, 940, 1080, 1190, 1320, 1400, 1610],
  packs: [180, 240, 300, 280, 420, 560, 610, 720, 880, 940, 1020, 1240],
  subs: [104, 132, 158, 181, 208, 236, 264, 302, 330, 366, 388, 412],
  churn: [5.8, 5.4, 5.1, 4.9, 4.6, 4.4, 4.2, 4.0, 3.9, 3.7, 3.6, 3.4],
};

const PLANS = [
  { name: 'Starter', subs: 96, price: 0, tag: 'tm-info' },
  { name: 'Creator', subs: 268, price: 29, tag: 'tm-ok' },
  { name: 'Studio', subs: 48, price: 89, tag: 'tm-warn' },
];

const COHORTS = [
  { label: 'Janv. 2026', size: 104, ret: [100, 78, 68, 61, 55, 52, 49, 47, 45, 44, 43, 42] },
  { label: 'Févr. 2026', size: 132, ret: [100, 80, 71, 64, 59, 55, 53, 51, 49, 48, 47, null] },
  { label: 'Mars 2026', size: 158, ret: [100, 82, 73, 67, 62, 58, 56, 54, 52, 51, null, null] },
  { label: 'Avr. 2026', size: 181, ret: [100, 83, 75, 70, 65, 61, 59, 57, 55, null, null, null] },
  { label: 'Mai 2026', size: 208, ret: [100, 85, 78, 72, 68, 64, 62, 60, null, null, null, null] },
  { label: 'Juin 2026', size: 236, ret: [100, 86, 79, 74, 70, 67, 65, null, null, null, null, null] },
  { label: 'Juil. 2026', size: 264, ret: [100, 88, 81, 76, 72, 69, null, null, null, null, null, null] },
  { label: 'Août 2026', size: 302, ret: [100, 89, 83, 78, 74, null, null, null, null, null, null, null] },
  { label: 'Sept. 2026', size: 330, ret: [100, 90, 84, 80, null, null, null, null, null, null, null, null] },
  { label: 'Oct. 2026', size: 366, ret: [100, 91, 86, null, null, null, null, null, null, null, null, null] },
  { label: 'Nov. 2026', size: 388, ret: [100, 92, null, null, null, null, null, null, null, null, null, null] },
  { label: 'Déc. 2026', size: 412, ret: [100, null, null, null, null, null, null, null, null, null, null, null] },
];

/* Tunnel : seules les étapes que la base sait compter existent.
   Les visiteurs ne sont pas suivis (aucun tracker) → affichés « — ». */
const FUNNEL = [
  { label: 'Visiteurs du site', v: null },
  { label: 'Inscriptions (3 vidéos offertes)', v: 0 },
  { label: 'Première vidéo générée', v: null },
  { label: 'Essai → payant', v: 0 },
  { label: 'Abonnés actifs aujourd’hui', v: 0 },
];

const MOVES = [
  ['Aujourd’hui 14:32', 'marie@novacom.fr', 'Nouvel abonnement', '29,00 €', 'Stripe · Creator', 'tm-ok'],
  ['Aujourd’hui 12:07', 'studio@kite.co', 'Upgrade Creator → Studio', '+60,00 €', 'Stripe · Studio', 'tm-info'],
  ['Aujourd’hui 09:41', 'tom@loopmarketing.io', 'Pack 100 crédits', '15,00 €', 'Stripe · one-off', 'tm-info'],
  ['Hier 21:18', 'client@zenko.fr', 'Résiliation', '−29,00 €', 'Customer portal', 'tm-bad'],
  ['Hier 17:02', 'hello@maisonclaire.fr', 'Nouvel abonnement', '89,00 €', 'Stripe · Studio', 'tm-ok'],
  ['Hier 11:26', 'lea@atelier9.fr', 'Échec de prélèvement', '—', 'Stripe · retry 1/3', 'tm-warn'],
];

/* ---------- sparklines ---------- */
function spark(id, values, color) {
  const c = $(id);
  if (!c) return;
  /* données réelles : une série peut être vide ou constante → on évite NaN */
  values = (values || []).map((v) => (Number.isFinite(v) ? v : 0));
  if (values.length < 2) values = [0, 0];
  const ctx = c.getContext('2d');
  const w = c.width, h = c.height;
  ctx.clearRect(0, 0, w, h);
  const min = Math.min(...values), max = Math.max(...values);
  const pts = values.map((v, i) => [i / (values.length - 1) * w, h - 3 - (v - min) / (max - min || 1) * (h - 8)]);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, color + '66');
  g.addColorStop(1, color + '00');
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
  ctx.fillStyle = g; ctx.fill();
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.stroke();
}

/* ---------- big chart ---------- */
function drawMrr(range) {
  const c = $('mrrChart');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = c.parentElement.clientWidth - 36;
  const h = 240;
  c.width = w * dpr; c.height = h * dpr;
  c.style.width = w + 'px'; c.style.height = h + 'px';
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const n = range;
  const mrr = DATA.mrr.slice(-n), aff = DATA.affiliate.slice(-n), packs = DATA.packs.slice(-n);
  const labels = MONTHS.slice(-n);
  const total = mrr.map((v, i) => (v || 0) + (aff[i] || 0) + (packs[i] || 0));
  /* série réelle à zéro (pas encore de revenus) : on garde une échelle lisible
     au lieu de produire un max = 0 → NaN dans les dégradés */
  const max = Math.max(1, Math.max(...total) * 1.12);
  const pad = { l: 44, r: 10, t: 14, b: 26 };
  const cw = (w - pad.l - pad.r) / n;

  // grid + y labels
  ctx.font = '10px Inter, system-ui, sans-serif';
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (h - pad.t - pad.b) * i / 4;
    ctx.strokeStyle = 'rgba(255,255,255,.055)';
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    const val = max * (1 - i / 4);
    ctx.fillText(val >= 1000 ? Math.round(val / 1000) + ' k€' : Math.round(val) + ' €', 2, y + 3);
  }

  // stacked bars
  total.forEach((t, i) => {
    const x = pad.l + i * cw + cw * 0.2;
    const bw = cw * 0.6;
    let base = h - pad.b;
    const segs = [
      [mrr[i], 'rgba(124,92,255,.92)', 'rgba(124,92,255,.35)'],
      [packs[i], 'rgba(255,77,157,.9)', 'rgba(255,77,157,.3)'],
      [aff[i], 'rgba(47,227,201,.85)', 'rgba(47,227,201,.28)'],
    ];
    segs.forEach(([v, c1, c2]) => {
      const bh = v / max * (h - pad.t - pad.b);
      const g = ctx.createLinearGradient(0, base - bh, 0, base);
      g.addColorStop(0, c1); g.addColorStop(1, c2);
      ctx.fillStyle = g;
      ctx.fillRect(x, base - bh, bw, bh);
      base -= bh;
    });
    // total label on last bar
    if (i === n - 1) {
      ctx.fillStyle = '#fff';
      ctx.font = '600 10.5px Inter, system-ui, sans-serif';
      const txt = eur(total[i]);
      ctx.fillText(txt, Math.min(x + bw / 2 - ctx.measureText(txt).width / 2, w - 60), base - 8);
    }
  });

  // trend line (MRR only)
  ctx.beginPath();
  mrr.forEach((v, i) => {
    const x = pad.l + i * cw + cw / 2;
    const y = h - pad.b - (v / max) * (h - pad.t - pad.b);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.strokeStyle = 'rgba(201,187,255,.75)';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([4, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // x labels
  ctx.fillStyle = 'rgba(255,255,255,.34)';
  labels.forEach((m, i) => {
    if (n > 6 && i % 2 !== 0 && i !== n - 1) return;
    const x = pad.l + i * cw + cw / 2;
    ctx.textAlign = 'center';
    ctx.fillText(m, Math.max(16, Math.min(x, w - 18)), h - 8);
  });
  ctx.textAlign = 'start';
}

/* ---------- funnel ---------- */
function renderFunnel() {
  const host = $('funnel');
  const top = FUNNEL[0].v;
  host.innerHTML = FUNNEL.map((f, i) => {
    if (f.v == null) {
      return `<div class="fn-row">
      <div class="fn-top"><b>${tr(f.label)}</b><span>— ${tr('non mesuré')} · ${tr('aucun tracker installé')}</span></div>
      <div class="fn-track"><i style="width:7%;opacity:.25"></i></div>
    </div>`;
    }
    const pct = top ? (f.v / top) * 100 : null;
    return `<div class="fn-row">
      <div class="fn-top"><b>${tr(f.label)}</b><span>${num(f.v)} ${tr('personnes')}${pct == null ? '' : ` · ${pct.toFixed(1)} % ${i ? tr('du haut de tunnel') : tr('du trafic')}`}</span></div>
      <div class="fn-track"><i style="width:${Math.max(7, Math.pow((pct || 0) / 100, 0.42) * 100).toFixed(1)}%"></i></div>
    </div>`;
  }).join('');
}

/* ---------- plans ---------- */
function renderPlans() {
  const totalMrr = PLANS.reduce((s, p) => s + p.subs * p.price, 0);
  $('plan-body').innerHTML = PLANS.map((p) => {
    const mrr = p.subs * p.price;
    return `<tr>
      <td><span class="tag-mini ${p.tag}">${p.name}</span></td>
      <td class="num">${num(p.subs)}</td>
      <td class="num">${p.price ? p.price + ' €' : tr('gratuit')}</td>
      <td class="num"><b>${mrr ? eur(mrr) : '—'}</b></td>
      <td class="num">${mrr ? (mrr / (totalMrr || 1) * 100).toFixed(0) + ' %' : '—'}</td>
    </tr>`;
  }).join('');
}

/* ---------- cohortes ---------- */
function renderCohort() {
  const host = $('cohort');
  let head = '<tr><th style="text-align:left">' + tr('Cohorte') + '</th><th>' + tr('Taille') + '</th>';
  for (let i = 0; i < 6; i++) head += `<th>M${i}</th>`;
  head += '</tr>';
  const rows = COHORTS.map((c) => {
    let cells = `<td class="lbl">${tr(c.label)}</td><td class="lbl" style="text-align:center">${c.size}</td>`;
    for (let i = 0; i < 6; i++) {
      const v = c.ret[i];
      if (v == null) { cells += '<td style="background:rgba(255,255,255,.02);color:rgba(255,255,255,.12)">·</td>'; continue; }
      const alpha = 0.06 + (v / 100) * 0.72;
      cells += `<td style="background:rgba(124,92,255,${alpha.toFixed(2)});color:${v > 55 ? '#fff' : 'rgba(255,255,255,.75)'}">${v}%</td>`;
    }
    return `<tr>${cells}</tr>`;
  }).join('');
  host.innerHTML = head + rows;
}

/* ---------- mouvements ---------- */
function renderMoves() {
  $('moves').innerHTML = MOVES.map(([d, c, e, a, s, tag]) => `<tr>
    <td>${tr(d)}</td>
    <td><b>${c}</b></td>
    <td><span class="tag-mini ${tag}">${tr(e)}</span></td>
    <td class="num" style="color:${a.startsWith('−') ? '#ff8fb1' : a === '—' ? 'var(--muted-2)' : '#7ff0e0'}"><b style="color:inherit">${a}</b></td>
    <td>${s}</td>
  </tr>`).join('');
}

/* ---------- simulateur ---------- */
/* marge brute mesurée par l'unit economics (marge / ARPU). null = pas de client payant */
function grossRatio() {
  const g = +($('u-gross')?.dataset?.eur);
  const a = +($('u-arpu')?.dataset?.eur);
  return a > 0 && Number.isFinite(g) ? g / a : null;
}
const FIXED_EUR_SIM = 35;

function simulate() {
  const acq = +$('s-acq').value;
  const churnPct = +$('s-churn').value / 10;
  const price = +$('s-price').value;
  $('s-acq-v').textContent = acq;
  $('s-churn-v').textContent = churnPct.toFixed(1) + ' %';
  $('s-price-v').textContent = price + ' €';

  const ratio = grossRatio();
  let base = BASE_SUBS;
  let cum = 0;
  let lastNet = 0;
  for (let m = 0; m < 12; m++) {
    base = base * (1 - churnPct / 100) + acq;
    const net = ratio == null
      ? base * price - FIXED_EUR_SIM                    /* marge non mesurée : approx. 100 % */
      : base * price * ratio - FIXED_EUR_SIM;
    cum += net;
    lastNet = net;
  }
  const mrr12 = base * price;
  $('s-mrr12').textContent = eur(mrr12);
  $('s-base12').textContent = num(base) + ' ' + tr('abonnés');
  $('s-arr12').textContent = eur(mrr12 * 12);
  $('s-net12').textContent = eur(lastNet) + (ratio == null ? ' *' : '');
  const netY = $('s-netY'); if (netY) netY.textContent = eur(lastNet * 12) + (ratio == null ? ' *' : '');
  const cumEl = $('s-cum'); if (cumEl) cumEl.textContent = eur(cum) + (ratio == null ? ' *' : '');
  const hyp = document.getElementById('s-hyp');
  if (hyp) {
    hyp.textContent = ratio == null
      ? 'Hypothèse, pas une prévision : marge brute non encore mesurable (aucun client payant), le calcul suppose 100 % de marge.'
      : `Hypothèse, pas une prévision : marge brute réelle mesurée ${(ratio * 100).toFixed(0)} % (cf. unit economics), frais fixes 35 €/mois.`;
  }
}

/* ---------- export ---------- */
function exportCsv() {
  const rows = [['mois', 'mrr', 'affiliation', 'packs', 'abonnes', 'churn_pct']];
  DATA.mrr.forEach((v, i) => rows.push([MONTHS[i], v, DATA.affiliate[i], DATA.packs[i], DATA.subs[i], DATA.churn[i]]));
  const csv = rows.map((r) => r.join(';')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'elie-lumeo-creation-revenus.csv';
  a.click();
  URL.revokeObjectURL(a.href);
  toast(tr('Export CSV généré'), 'ok');
}

/* ---------- données réelles (backend) ---------- */
/* Le back-office affichait des chiffres écrits à la main. Si le serveur expose
   /api/admin/metrics et que la session a les droits, on remplace TOUT par la
   comptabilité réelle (paiements encaissés). Sinon on reste en démonstration,
   et on le dit explicitement dans le bandeau. */
let LIVE = false;

function setDemoBanner(kind, text) {
  let el = document.getElementById('data-banner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'data-banner';
    el.style.cssText = 'margin:0 0 18px;padding:11px 14px;border-radius:11px;font-size:13px;line-height:1.5;display:flex;gap:9px;align-items:flex-start';
    const main = document.querySelector('.main') || document.body;
    main.insertBefore(el, main.firstChild);
  }
  const styles = {
    live: 'background:rgba(52,211,153,.10);border:1px solid rgba(52,211,153,.35);color:#a7f3d0',
    demo: 'background:rgba(251,191,36,.10);border:1px solid rgba(251,191,36,.35);color:#fde68a',
  };
  el.style.cssText += ';' + (styles[kind] || styles.demo);
  el.innerHTML = text;
}

async function loadRealData() {
  let token = '';
  try { token = localStorage.getItem('lumeo_token') || ''; } catch (e) {}
  if (!token) { setDemoBanner('demo', '<b>Données de démonstration.</b> Connecte-toi avec un compte administrateur pour voir la comptabilité réelle (variable <code>ADMIN_EMAILS</code> côté serveur).'); return false; }
  let res, data;
  try {
    res = await fetch('/api/admin/metrics', { headers: { Authorization: 'Bearer ' + token } });
  } catch (e) {
    setDemoBanner('demo', '<b>Données de démonstration.</b> Serveur injoignable : les montants ci-dessous sont fictifs.');
    return false;
  }
  if (res.status === 503) { setDemoBanner('demo', '<b>Données de démonstration.</b> Le back-office réel est désactivé : renseigne <code>ADMIN_EMAILS</code> dans le <code>.env</code> du serveur.'); return false; }
  if (res.status === 403) { setDemoBanner('demo', '<b>Données de démonstration.</b> Ton compte n’est pas administrateur (<code>ADMIN_EMAILS</code>).'); return false; }
  if (!res.ok) { setDemoBanner('demo', '<b>Données de démonstration.</b> Impossible de lire les métriques (HTTP ' + res.status + ').'); return false; }
  data = await res.json();

  /* ---- on remplace les séries par les encaissements réels ---- */
  const months = data.months.map((m) => m.amount / 100);
  DATA.mrr = months;                                  // revenus encaissés par mois
  DATA.packs = months.map((_, i) => Math.max(0, 0));  // pas de ventilation en démo
  DATA.affiliate = months.map((_, i) => 0);
  DATA.subs = DATA.subs.map((_, i) => i < months.length ? months.length && Math.round((data.totals.subscribers || 0) * (i + 1) / months.length) : 0);
  DATA.churn = DATA.churn.map(() => data.churnPct || 0);
  BASE_SUBS = data.totals.subscribers || 0;

  const set = (id, txt) => { const el = $(id); if (el) el.textContent = txt; };
  let ue = null;
  try {
    ue = await (await fetch('/api/admin/unit-economics', { headers: { Authorization: 'Bearer ' + token } })).json();
  } catch { /* optionnel */ }
  const setRow = (label, html) => {
    const tr = [...document.querySelectorAll('.mini-tbl tr')].find((r) => r.cells?.[0]?.textContent.startsWith(label));
    if (tr) tr.cells[1].innerHTML = html;
  };
  const setUE = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
  /* deltas réels : mois courant vs mois précédent */
  const mNow = data.months[data.months.length - 1]?.amount || 0;
  const mPrev = data.months[data.months.length - 2]?.amount || 0;
  const delta = mPrev > 0 ? ((mNow - mPrev) / mPrev) * 100 : null;
  const arrow = (v) => (v === null ? '—' : (v >= 0 ? '↑ ' : '↓ ') + Math.abs(v).toFixed(1) + ' %');
  /* on cible chaque KPI par son libellé — un simple index se décalait */
  document.querySelectorAll('.kpi').forEach((card) => {
    const d = card.querySelector('.d');
    const k = (card.querySelector('.k')?.textContent || '').toUpperCase();
    if (!d) return;
    if (k === 'MRR') d.innerHTML = `${arrow(delta)} <span>vs. mois dernier</span>`;
    else if (k.includes('ARR')) d.innerHTML = `${arrow(delta)} <span>vs. année précédente</span>`;
    else if (k.includes('CHURN')) d.innerHTML = data.churnPct > 0 ? `<span>churn réel · 30 jours</span>` : `<span>aucune résiliation enregistrée</span>`;
    else d.innerHTML = `<span>LTV / CAC observés</span>`;
  });

  /* panneau « unit economics » : projection en mode payant, calculée */
  try {
    const pj = ue?.paidProjection || {};
    const creator = pj.plans?.find((p) => p.plan === 'creator');
    const studio = pj.plans?.find((p) => p.plan === 'studio');
    const arpu = data.totals.subscribers
      ? (data.mrrCents / 100) / data.totals.subscribers
      : (creator?.priceEur || 0);
    const costSub = data.totals.subscribers ? ((creator?.maxVariableCostEur || 0)) : 0;
    const stripeFee = ur => ur * 0.014 + 0.25;
    const gross = arpu - costSub - stripeFee(arpu);
    const churnM = data.churnPct || 0;
    /* sans résiliation enregistrée, le churn vaut 0 : la durée de vie n'est
       pas « infinie », elle est simplement inconnue → on l'affiche « — » */
    const life = churnM > 0 ? 100 / churnM : null;
    const dash = (why) => `— <span style="color:var(--muted-2);font-size:11px">${why}</span>`;
    const ur = $('u-arpu'); if (ur) ur.dataset.eur = String(arpu);
    setUE('u-arpu', data.totals.subscribers ? eur2(arpu) : dash('aucun abonné'));
    setUE('u-cost', data.totals.subscribers ? `− ${eur2(costSub)} <span style="color:var(--muted-2);font-size:11px">(plafond quota)</span>` : '—');
    setUE('u-stripe', data.totals.subscribers ? `− ${eur2(stripeFee(arpu))} <span style="color:var(--muted-2);font-size:11px">(1,4 % + 0,25 €)</span>` : '—');
    const ug = $('u-gross'); if (ug) ug.dataset.eur = String(gross);
    setUE('u-gross', data.totals.subscribers
      ? `<span style="color:${gross > 0 ? '#7ff0e0' : '#fb7185'}">${eur2(gross)} · ${arpu ? Math.round((gross / arpu) * 100) : 0} %</span>`
      : `— <span style="color:var(--muted-2);font-size:11px">en attente d’un client payant</span>`);
    setUE('u-life', life ? `${life.toFixed(1)} mois <span style="color:var(--muted-2);font-size:11px">(1 / churn)</span>` : dash('churn pas encore mesurable'));
    setUE('u-ltv', life ? eur(gross * life) : '—');
    const FIXED_EUR = 35; /* hébergement + outils, cf. simulateur */
    /* marge brute réelle = MRR − coûts variables − frais Stripe, puis frais fixes */
    const net = data.totals.subscribers
      ? (data.mrrCents / 100) - costSub * data.totals.subscribers - stripeFee(data.mrrCents / 100) - FIXED_EUR
      : 0;
    setUE('u-cac', ue?.cacMaxCents
      ? `${eur(ue.cacMaxCents / 100)} <span style="color:var(--muted-2);font-size:11px">(maximum admissible)</span>`
      : dash('LTV inconnue'));
    setUE('u-payback', life && ue?.cacMaxCents
      ? `${(ue.cacMaxCents / 100 / Math.max(1, gross)).toFixed(1)} mois`
      : '—');
    setUE('u-net', `<span style="color:${net >= 0 ? '#7ff0e0' : '#fb7185'}">${eur(net)}</span> <span style="color:var(--muted-2);font-size:11px">après 35 € de frais fixes</span>`);
    /* note : les tarifs et seuils */
    const head = document.querySelector('.panel-head h3 + .tag, .panel-head .tag');
    const ueHead = [...document.querySelectorAll('.panel-head h3')].find((h) => /Unit economics/i.test(h.textContent));
    if (ueHead) {
      let note = ueHead.parentElement.querySelector('.ue-note');
      if (!note) {
        note = document.createElement('div');
        note.className = 'ue-note';
        note.style.cssText = 'font-size:11.5px;color:var(--muted-2);margin-top:10px;line-height:1.5';
        ueHead.parentElement.parentElement.querySelector('.panel-body').appendChild(note);
      }
      note.innerHTML = `Projection en mode payant (coûts fal.ai + OpenAI + ElevenLabs). `
        + `Seuil de rentabilité : <b>${pj.breakevenSubscribers ?? '—'} abonné(s) Creator</b> couvrant les 35 €/mois de frais fixes. `;
    }
  } catch (e) { console.warn('[admin] unit economics', e); }

  /* bloc latéral (objectif MRR) */
  const side = document.getElementById('side-mrr');
  if (side) side.textContent = eur(data.mrrCents / 100);
  const goal = document.querySelector('#side-mrr-goal');
  const bar = document.querySelector('#side-mrr-bar');
  if (goal) {
    const mrrEur = (data.mrrCents || 0) / 100;
    /* palier honnête : les charges fixes réelles du service (hébergement + outils) */
    const fixed = 35;
    if (mrrEur > 0) {
      goal.textContent = `Charges fixes ${fixed} €/mois · couvertes à ${Math.min(100, Math.round((mrrEur / fixed) * 100))} %`;
    } else {
      goal.textContent = 'Aucun revenu encaissé pour l’instant';
    }
    if (bar) bar.style.width = Math.min(100, (mrrEur / fixed) * 100) + '%';
  }
  set('k-mrr', eur(data.mrrCents / 100));
  set('k-arr', eur(data.arrCents / 100));
  set('k-churn', (data.churnPct || 0).toFixed(1) + ' %');
  /* LTV : valeur réelle ou « — ». On ne laisse JAMAIS un chiffre codé en dur
     s'afficher à côté de données réelles (c'était le cas avec 412 € / 96 €). */
  const ltvEl = $('k-ltv');
  if (ltvEl) {
    ltvEl.innerHTML = data.ltvCents
      ? `${eur(data.ltvCents / 100)} <span style="font-size:14px;color:var(--muted-2)">/ ${ue?.cacMaxCents ? eur(ue.cacMaxCents / 100) : '—'}</span>`
      : `— <span style="font-size:12px;color:var(--muted-2)">pas encore mesurable</span>`;
  }

  const PL = { starter: 'Starter', creator: 'Creator', studio: 'Studio' };
  PLANS.length = 0;
  data.plans.forEach((p) => PLANS.push({
    name: PL[p.plan] || p.plan, subs: p.users, price: p.priceCents / 100,
    tag: p.plan === 'starter' ? 'tm-info' : p.plan === 'studio' ? 'tm-warn' : 'tm-ok',
  }));

  FUNNEL.length = 0;
  FUNNEL.push(
    { label: 'Comptes créés', v: data.totals.users },
    { label: 'Ayant payé au moins une fois', v: data.totals.payingUsers },
    { label: 'Abonnés actifs', v: data.totals.subscribers },
    { label: 'Paiements encaissés', v: data.totals.payments },
  );

  if (Array.isArray(data.cohorts) && data.cohorts.length) {
    COHORTS.length = 0;
    data.cohorts.forEach((c) => {
      const pct = c.size ? Math.round(c.active / c.size * 100) : 0;
      COHORTS.push({ label: c.label, size: c.size, ret: [pct, null, null, null, null, null] });
    });
    const note = document.querySelector('#cohort')?.closest('.panel')?.querySelector('.note-demo span:last-child');
    if (note) note.textContent = 'Cohortes réelles : mois d’inscription et part des comptes encore abonnés aujourd’hui. '
      + 'Les colonnes M1+ demandent un historique de rétention que la base ne conserve pas encore.';
  }

  /* tunnel : compteurs réels uniquement */
  FUNNEL.length = 0;
  FUNNEL.push({ label: 'Visiteurs du site', v: null });
  FUNNEL.push({ label: 'Inscriptions (3 vidéos offertes)', v: data.totals.users });
  FUNNEL.push({ label: 'Première vidéo générée', v: null });
  FUNNEL.push({ label: 'Essai → payant', v: data.totals.payingUsers });
  FUNNEL.push({ label: 'Abonnés actifs aujourd’hui', v: data.totals.subscribers });

  const ctag = document.getElementById('cohort-tag');
  if (ctag) {
    const n = Array.isArray(data.cohorts) ? data.cohorts.length : 0;
    ctag.textContent = n
      ? `${n} cohorte${n > 1 ? 's' : ''} · taux à M0`
      : 'aucune cohorte';
  }

  const mtag = document.getElementById('moves-tag');
  if (mtag) mtag.textContent = data.totals.payments ? `${data.totals.payments} paiement(s)` : 'aucun paiement';

  MOVES.length = 0;
  (data.recentPayments || []).forEach((p) => {
    const d = new Date(p.at);
    MOVES.push([
      d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      p.email || '—',
      p.plan || 'paiement',
      eur2(p.amount / 100),
      p.provider === 'mock' ? 'Démo (mock)' : 'Stripe',
      p.provider === 'mock' ? 'tm-warn' : 'tm-ok',
    ]);
  });

  /* libellés et notes : ne plus annoncer du faux */
  const leg = document.querySelector('.chart-legend');
  if (leg) leg.innerHTML = '<span><i style="background:#7c5cff"></i>Paiements encaissés par mois</span>';
  const note = document.querySelector('.note-demo span:last-child');
  if (note) note.textContent = 'Tunnel calculé sur la base réelle (comptes, payeurs, abonnés, paiements).';
  const tagSubs = document.querySelector('.panel-head .tag.tag-aqua');
  if (tagSubs) tagSubs.textContent = data.totals.subscribers + (data.totals.subscribers > 1 ? ' abonnés' : ' abonné');

  LIVE = true;
  setDemoBanner('live', `<b>Données réelles.</b> Calculées sur les paiements encaissés en base (${data.totals.payments} paiement(s), ${data.totals.users} compte(s)). ${data.totals.payments === 0 ? 'Aucun paiement pour l’instant : en mode mock, les achats de test sont enregistrés avec la mention « Démo (mock) ».' : ''}`);
  return true;
}

/* ---------- boot ---------- */
let range = 12;
let BASE_SUBS = 0;
async function boot() {
  await loadRealData();
  spark('sp-mrr', DATA.mrr, '#7c5cff');
  spark('sp-arr', DATA.mrr.map((v) => v * 12), '#ff4d9d');
  spark('sp-churn', DATA.churn.slice().reverse(), '#2fe3c9');
  spark('sp-ltv', DATA.subs, '#ffc457');
  drawMrr(range);
  renderFunnel();
  renderPlans();
  renderCohort();
  renderMoves();
  simulate();

  $('range').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-r]');
    if (!b) return;
    [...$('range').children].forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    range = +b.dataset.r;
    drawMrr(range);
  });
  ['s-acq', 's-churn', 's-price'].forEach((id) => $(id).addEventListener('input', simulate));
  window.addEventListener('resize', () => drawMrr(range));
  document.addEventListener('lumeo:lang', () => {
    drawMrr(range); renderFunnel(); renderPlans(); renderCohort(); renderMoves(); simulate();
  });
}
window.addEventListener('load', boot);
