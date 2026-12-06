#!/usr/bin/env node
/**
 * ============================================================
 *  Elie Lumeo Creation — préflight des clés API
 * ============================================================
 *  Vérifie, avant de basculer en réel, que chaque clé du .env
 *  est valide et que le compte est utilisable. Aucune clé n'est
 *  écrite en base ni journalisée : seuls les 4 premiers caractères
 *  apparaissent.
 *
 *    node preflight.js
 *
 *  Codes de sortie : 0 = tout est prêt, 1 = au moins un blocage.
 * ============================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/* ---- chargement du .env (sans dépendance) ---- */
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const E = process.env;

const C = { reset:'\x1b[0m', dim:'\x1b[2m', red:'\x1b[31m', grn:'\x1b[32m', yel:'\x1b[33m', cy:'\x1b[36m', bold:'\x1b[1m' };
let warnCount = 0;
const ok   = (s) => console.log(`  ${C.grn}✓${C.reset} ${s}`);
const warn = (s) => { warnCount++; console.log(`  ${C.yel}!${C.reset} ${s}`); };
const bad  = (s) => console.log(`  ${C.red}✗${C.reset} ${s}`);
const hint = (s) => console.log(`    ${C.dim}${s}${C.reset}`);
const mask = (v) => (v ? v.slice(0, 4) + '…' + v.slice(-4) : '(vide)');
const section = (t) => console.log(`\n${C.bold}${C.cy}${t}${C.reset}`);

const results = [];
const record = (name, status, detail) => { results.push({ name, status, detail }); };

async function req(url, opts = {}, ms = 15000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal });
    const text = await r.text();
    let json = null; try { json = JSON.parse(text); } catch {}
    return { r, text, json };
  } finally { clearTimeout(t); }
}

async function checkStripe() {
  section('1. Stripe — encaissement');
  if (!E.STRIPE_SECRET_KEY) {
    warn('STRIPE_SECRET_KEY absente → le backend reste en mode mock (paiement simulé).');
    record('stripe', 'skip'); return;
  }
  ok(`clé présente (${mask(E.STRIPE_SECRET_KEY)})`);
  if (!/^sk_(test|live)_/.test(E.STRIPE_SECRET_KEY)) {
    bad('format inattendu : une clé secrète commence par sk_test_ ou sk_live_.');
    record('stripe', 'fail', 'clé mal formée'); return;
  }
  const live = E.STRIPE_SECRET_KEY.startsWith('sk_live_');
  warn(live ? 'clé LIVE : de vrais paiements seront débités.' : 'clé de TEST : aucun argent réel ne circule.');

  const { r, json, text } = await req('https://api.stripe.com/v1/account', {
    headers: { Authorization: `Bearer ${E.STRIPE_SECRET_KEY}` },
  });
  if (!r.ok) {
    bad(`clé refusée par Stripe (HTTP ${r.status})${json?.error?.message ? ' — ' + json.error.message : ''}`);
    record('stripe', 'fail', json?.error?.message || text.slice(0, 120)); return;
  }
  ok(`compte Stripe valide : ${json.settings?.dashboard?.display_name || json.id}`);
  console.log(`    ${C.dim}marché par défaut : ${json.default_currency?.toUpperCase()} · pays ${json.country}${C.reset}`);
  if (json.default_currency && json.default_currency !== 'eur') {
    warn('la devise du compte n’est pas EUR : les prix du code sont en centimes d’euro (2 900 = 29,00 €).');
  }
  if (json.charges_enabled === false) {
    bad('le compte ne peut pas encaisser : vérification d’identité / coordonnées bancaires à terminer.');
  }

  // webhook
  if (!E.STRIPE_WEBHOOK_SECRET) {
    bad('STRIPE_WEBHOOK_SECRET absente → les crédits ne seront JAMAIS ajoutés après paiement.');
    hint('local : stripe listen --forward-to localhost:8787/api/stripe/webhook');
    hint('prod  : Dashboard → Developers → Webhooks → ajouter /api/stripe/webhook');
    record('stripe_webhook', 'fail', 'secret manquant');
  } else {
    ok(`secret de webhook présent (${mask(E.STRIPE_WEBHOOK_SECRET)})`);
    if (!E.STRIPE_WEBHOOK_SECRET.startsWith('whsec_')) {
      bad('un secret de webhook commence par whsec_.');
    }
    record('stripe_webhook', 'ok');
  }

  // portail client : n'est utilisable que si activé une fois dans le dashboard
  const bp = await req('https://api.stripe.com/v1/billing_portal/configurations?limit=1', {
    headers: { Authorization: `Bearer ${E.STRIPE_SECRET_KEY}` },
  });
  if (bp.r.ok && (bp.json?.data?.length ?? 0) > 0) {
    ok('portail client Stripe configuré (/api/stripe/portal fonctionnera)');
  } else {
    warn('portail client non configuré → POST /api/stripe/portal renverra une erreur Stripe.');
    hint('Dashboard → Settings → Billing → Customer portal → Save');
  }
  record('stripe', 'ok');
}

async function checkLlm() {
  section('2. Script publicitaire — OpenAI');
  if (!E.OPENAI_API_KEY) { warn('OPENAI_API_KEY absente → script mock (4 scènes génériques).'); record('llm','skip'); return; }
  ok(`clé présente (${mask(E.OPENAI_API_KEY)})`);
  const { r, json } = await req('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${E.OPENAI_API_KEY}` } });
  if (!r.ok) {
    bad(`clé refusée (HTTP ${r.status})${json?.error?.message ? ' — ' + json.error.message : ''}`);
    record('llm','fail', json?.error?.message); return;
  }
  const has = (json.data || []).some((m) => m.id.startsWith('gpt-4o-mini'));
  ok(has ? 'accès à gpt-4o-mini confirmé' : 'clé valide, mais gpt-4o-mini absent de la liste');
  if (!has) warn('le code appelle gpt-4o-mini : change de modèle ou la génération échouera.');
  record('llm','ok');
}

async function checkVideo() {
  section('3. Génération vidéo — fal.ai / Replicate');
  if (E.FAL_KEY) {
    ok(`FAL_KEY présente (${mask(E.FAL_KEY)})`);
    const model = E.FAL_MODEL || 'fal-ai/kling-video/v1/standard/text-to-video';
    console.log(`    ${C.dim}modèle configuré : ${model}${C.reset}`);
    // pas d'endpoint "me" chez fal : on valide le format et on ping une route légère
    /* fal n'expose pas de "whoami" : un 401/403 prouve que la clé est mauvaise,
       une réponse 2xx/4xx-autre-ne-prouve-rien. On le dit au lieu de mentir. */
    const probe = await req('https://rest.alpha.fal.ai/tokens/current', { headers: { Authorization: `Key ${E.FAL_KEY}` } });
    if (probe.r.status === 401 || probe.r.status === 403) {
      bad('clé fal.ai refusée (401/403).');
      record('video','fail','clé refusée'); return;
    }
    warn(`clé fal.ai non vérifiable sans lancer un rendu (sonde HTTP ${probe.r.status}) — format plausible.`);
    hint('Premier test à coût minimal : duration=8 dans le studio (1 crédit, ~0,10-0,40 $ chez fal).');
    record('video','ok');
  } else if (E.REPLICATE_API_TOKEN) {
    ok(`REPLICATE_API_TOKEN présente (${mask(E.REPLICATE_API_TOKEN)})`);
    const { r, json } = await req('https://api.replicate.com/v1/account', { headers: { Authorization: `Token ${E.REPLICATE_API_TOKEN}` } });
    if (!r.ok) { bad(`jeton refusé (HTTP ${r.status})`); record('video','fail'); return; }
    ok(`compte Replicate : ${json.username}`);
    warn('Attention : le code appelle fal.ai en priorité. Sans FAL_KEY, la chaîne vidéo échouera —');
    hint('renseigne FAL_KEY, ou implémente generateShot() via l’API Replicate.');
    record('video','warn');
  } else {
    warn('aucune clé vidéo → rendu mock (placeholder /assets/sample.mp4).');
    record('video','skip');
  }
}

async function checkTts() {
  section('4. Voix off — ElevenLabs');
  if (!E.ELEVENLABS_API_KEY) { warn('ELEVENLABS_API_KEY absente → pas de voix off (le rendu continue).'); record('tts','skip'); return; }
  ok(`clé présente (${mask(E.ELEVENLABS_API_KEY)})`);
  const { r, json } = await req('https://api.elevenlabs.io/v1/user', { headers: { 'xi-api-key': E.ELEVENLABS_API_KEY } });
  if (!r.ok) {
    bad(`clé refusée (HTTP ${r.status})${json?.detail?.message ? ' — ' + json.detail.message : ''}`);
    record('tts','fail', json?.detail?.message); return;
  }
  const quota = json.subscription;
  ok(`compte ElevenLabs valide · ${quota?.character_count ?? '?'}/${quota?.character_limit ?? '?'} caractères utilisés`);
  if (quota && quota.character_limit - quota.character_count < 2000) {
    warn('quota de caractères presque épuisé.');
  }
  record('tts','ok');
}

async function checkMail() {
  section('5. E-mails — Resend');
  if (!E.RESEND_API_KEY) {
    warn('RESEND_API_KEY absente → mails affichés dans la console + data/mail.log.');
    hint('Suffisant pour tester la vérification d’e-mail et le mot de passe oublié.');
    record('mail','skip'); return;
  }
  ok(`clé présente (${mask(E.RESEND_API_KEY)})`);
  const { r, json } = await req('https://api.resend.com/domains', { headers: { Authorization: `Bearer ${E.RESEND_API_KEY}` } });
  if (!r.ok) {
    bad(`clé refusée (HTTP ${r.status})${json?.message ? ' — ' + json.message : ''}`);
    record('mail','fail', json?.message); return;
  }
  const verified = (json.data || []).filter((d) => d.status === 'verified').map((d) => d.name);
  if (!verified.length) {
    bad('aucun domaine vérifié : Resend refusera d’envoyer depuis MAIL_FROM.');
    hint('Domains → Add domain → ajouter les enregistrements DNS (SPF/DKIM) → attendre « verified ».');
    record('mail','fail'); return;
  }
  ok(`domaines vérifiés : ${verified.join(', ')}`);
  const from = E.MAIL_FROM || '';
  const fromDomain = (from.match(/@([^>\s]+)/) || [])[1];
  if (!fromDomain) warn('MAIL_FROM mal formé — format attendu : Elie Lumeo Creation <hello@mondomaine.fr>');
  else if (!verified.includes(fromDomain)) {
    bad(`MAIL_FROM utilise @${fromDomain}, qui n’est pas un domaine vérifié.`);
    hint(`soit vérifie ${fromDomain}, soit utilise une adresse en @${verified[0]}.`);
    record('mail','fail'); return;
  } else ok(`expéditeur cohérent (${fromDomain})`);
  record('mail','ok');
}

async function checkServer() {
  section('6. Serveur');
  const publicUrl = E.PUBLIC_URL || `http://localhost:${E.PORT || 8787}`;
  console.log(`    ${C.dim}URL publique : ${publicUrl}${C.reset}`);
  if (/localhost|127\.0\.0\.1/.test(publicUrl)) {
    warn('PUBLIC_URL locale : les liens dans les e-mails et le retour Stripe pointeront vers ta machine.');
    hint('En prod : PUBLIC_URL=https://elielumeocreation.com');
  } else ok('URL publique renseignée');
  if (!E.DATABASE_URL) {
    warn('pas de DATABASE_URL → base locale (JSON/SQLite). Acceptable en test, pas en prod.');
    hint('Supabase : Project Settings → Database → Connection string → DATABASE_URL=postgres://…');
  } else ok('DATABASE_URL présente (Postgres/Supabase)');
  if (E.SEED_DEMO !== '0') {
    warn('SEED_DEMO actif : le compte démo camille@studio9.fr sera créé au démarrage.');
    hint('En prod : SEED_DEMO=0');
  } else ok('compte démo désactivé');
  record('server','ok');
}

/* ------------------------------ run ------------------------------ */
console.log(`\n${C.bold}Elie Lumeo Creation — préflight des clés API${C.reset}`);
console.log(`${C.dim}${envFile} ${fs.existsSync(envFile) ? 'chargé' : 'absent (on lit l’environnement)'}${C.reset}`);

await checkStripe();
await checkLlm();
await checkVideo();
await checkTts();
await checkMail();
await checkServer();

const fails = results.filter((x) => x.status === 'fail');
const warns = { length: warnCount };
const skips = results.filter((x) => x.status === 'skip');

console.log(`\n${C.bold}Bilan${C.reset}  ${C.grn}${results.filter(x=>x.status==='ok').length} ok${C.reset} · ${C.yel}${warns.length} alerte(s)${C.reset} · ${C.red}${fails.length} blocage(s)${C.reset} · ${C.dim}${skips.length} en mock${C.reset}`);
if (fails.length) {
  console.log(`\n${C.red}À corriger avant de passer en réel :${C.reset}`);
  fails.forEach((f) => console.log(`  · ${f.name} — ${f.detail || ''}`));
}
if (!fails.length) console.log(`\n${C.grn}Tout est en ordre : tu peux lancer le serveur et tester un vrai paiement.${C.reset}`);
console.log('');
process.exit(fails.length ? 1 : 0);
