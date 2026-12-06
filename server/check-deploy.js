#!/usr/bin/env node
/**
 * Vérifie un déploiement Elie Lumeo Creation de bout en bout.
 *
 *   node check-deploy.js https://elielumeocreation.com
 *
 * Ne modifie rien, ne consomme aucun crédit de rendu. Sort en code 1 si un
 * contrôle critique échoue, pour pouvoir l'utiliser dans un cron ou une CI.
 */
import { setTimeout as sleep } from 'node:timers/promises';

const base = (process.argv[2] || 'http://localhost:8787').replace(/\/$/, '');
const results = [];
const t = (s) => new Intl.NumberFormat('fr-FR').format(Math.round(s)) + ' ms';

function record(level, name, detail) {
  results.push({ level, name, detail });
  const icon = level === 'ok' ? '✔' : level === 'warn' ? '⚠' : '✘';
  console.log(`${icon} ${name}${detail ? ' — ' + detail : ''}`);
}

async function req(path, opts = {}) {
  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout || 20000);
  try {
    const r = await fetch(base + path, { ...opts, signal: ctrl.signal, redirect: 'manual' });
    const ms = Date.now() - started;
    let body = null;
    const ct = r.headers.get('content-type') || '';
    if (ct.includes('json')) body = await r.json().catch(() => null);
    else body = await r.text().catch(() => '');
    return { status: r.status, ok: r.ok, headers: r.headers, body, ms };
  } finally {
    clearTimeout(timer);
  }
}

console.log(`\nContrôle de ${base}\n${'─'.repeat(52)}`);

/* 1. le site répond */
try {
  const r = await req('/');
  if (r.ok && String(r.body).includes('Elie Lumeo')) record('ok', 'Page d’accueil', `${r.status} en ${t(r.ms)}`);
  else record('fail', 'Page d’accueil', `HTTP ${r.status} — contenu inattendu`);
} catch (e) {
  record('fail', 'Page d’accueil', 'injoignable : ' + e.message);
  console.log('\nLe serveur ne répond pas. Arrêt du contrôle.');
  process.exit(1);
}

/* 2. HTTPS et redirection */
if (base.startsWith('https://')) {
  record('ok', 'HTTPS', 'URL sécurisée');
} else {
  try {
    const plain = await req('/');
    record('warn', 'HTTPS', 'tu testes en http:// — en production, le cadenas est obligatoire');
  } catch { record('warn', 'HTTPS', 'non vérifié'); }
}

/* 3. santé de l'API et configuration interne */
let health = null;
try {
  const r = await req('/api/health');
  health = r.body;
  if (r.ok && health?.ok) {
    record('ok', 'API /api/health', `ia=${health.ai}`);
    const v = health.video || {};
    if (health.ai === 'paid' && v.mode === 'fal') record('ok', 'Moteur vidéo', 'fal.ai actif');
    else record('warn', 'Moteur vidéo', `mode ${v.mode || '?'} — pas de vraie vidéo IA`);
    if (health.mock?.stripe) record('warn', 'Paiement', 'Stripe en mode mock — aucun encaissement possible');
    else record('ok', 'Paiement', 'Stripe configuré');
    if (health.mock?.llm) record('warn', 'Scripts', 'clé OpenAI absente — textes de secours');
    else record('ok', 'Scripts', 'OpenAI configuré');
    if (health.mock?.tts) record('warn', 'Voix off', 'ElevenLabs absent — voix de démonstration');
    else record('ok', 'Voix off', 'ElevenLabs configuré');
  } else {
    record('fail', 'API /api/health', `HTTP ${r.status}`);
  }
} catch (e) {
  record('fail', 'API /api/health', e.message);
}

/* 4. SÉCURITÉ : les fichiers internes doivent être inaccessibles */
const secrets = ['/server/data/db.json', '/server/server.js', '/server/.env', '/server/package.json'];
let leak = false;
for (const p of secrets) {
  try {
    const r = await req(p);
    if (r.status === 200) { record('fail', `Fuite : ${p}`, 'ACCESSIBLE — critique'); leak = true; }
  } catch { /* injoignable = ok */ }
}
if (!leak) record('ok', 'Sécurité', 'base de données et code source inaccessibles');

/* 5. pages essentielles */
for (const [p, needle, label] of [
  ['/app.html', 'Studio', 'Studio'],
  ['/admin.html', 'Back-office', 'Back-office'],
  ['/checkout.html', 'Paiement', 'Page de paiement'],
  ['/mentions-legales.html', '493 704 068', 'Mentions légales'],
  ['/cgv.html', 'Conditions générales de vente', 'CGV'],
  ['/confidentialite.html', 'RGPD', 'Confidentialité'],
  ['/simulateur-revenus.html', 'bénéfice', 'Simulateur'],
]) {
  try {
    const r = await req(p);
    const okContent = typeof r.body === 'string' && r.body.includes(needle);
    if (r.ok && okContent) record('ok', label, p);
    else record('fail', label, `HTTP ${r.status}${okContent ? '' : ' — contenu inattendu'}`);
  } catch (e) { record('fail', label, e.message); }
}

/* 6. l'API admin doit refuser sans jeton */
try {
  const r = await req('/api/admin/metrics');
  if (r.status === 401 || r.status === 403) record('ok', 'API admin protégée', `HTTP ${r.status} sans jeton`);
  else record('fail', 'API admin protégée', `HTTP ${r.status} — devrait refuser`);
} catch (e) { record('warn', 'API admin protégée', e.message); }

/* 7. configuration laissée par défaut */
if (health) {
  const url = health.publicUrl || '';
  if (url.includes('localhost')) record('warn', 'PUBLIC_URL', 'encore en localhost — liens de paiement cassés');
}

/* 8. un e-mail de vérification part-il ? (sans créer de compte) */
try {
  const r = await req('/api/health');
  if (r.body?.mock?.mail !== false && r.body?.mail?.mock) record('warn', 'E-mails', 'service d’envoi en mode mock');
} catch { /* ignoré */ }

/* bilan */
const fails = results.filter((r) => r.level === 'fail');
const warns = results.filter((r) => r.level === 'warn');
console.log('─'.repeat(52));
console.log(`${results.filter((r) => r.level === 'ok').length} OK · ${warns.length} avertissement(s) · ${fails.length} échec(s)\n`);
if (fails.length) {
  console.log('À corriger en priorité :');
  fails.forEach((f) => console.log('  ✘ ' + f.name + (f.detail ? ' — ' + f.detail : '')));
  console.log('');
  process.exit(1);
}
if (warns.length) {
  console.log('Non bloquant, mais à traiter avant de vendre :');
  warns.forEach((w) => console.log('  ⚠ ' + w.name + (w.detail ? ' — ' + w.detail : '')));
  console.log('');
}
process.exit(0);
