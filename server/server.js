/**
 * ============================================================
 *  LUMEO — backend minimal (Express, zéro dépendance obligatoire)
 * ============================================================
 *  Deux intégrations réelles, chacune avec un mode MOCK
 *  automatique si la clé API est absente :
 *
 *   1. Stripe   → abonnement (checkout session) + packs de crédits
 *                 + webhook (seule source de vérité pour créditer)
 *   2. IA vidéo → script (LLM), plans (fal.ai / Replicate),
 *                 voix (ElevenLabs)  → renvoie un job de rendu
 *
 *  Démarrage :  cd server && npm install && npm run dev
 *  Front      :  http://localhost:8787  (sert ../ : landing, app, checkout, admin)
 * ============================================================
 */
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import https from 'node:https';
import { fileURLToPath } from 'node:url';
import { getStore, hashPassword, verifyPassword, publicUser, uid } from './db.js';
import { sendMail, templates, MOCK as MAIL_MOCK } from './mailer.js';
import { FREE, generateImage, writeScript as freeScript, musicWav, fallbackImage } from './free-ai.js';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import compression from 'compression';
import pg from 'pg';
import * as render from './render.js';
import * as tts from './tts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

/* Chargement du .env sans dépendance : `node server.js` (et donc le Dockerfile)
   doit lire la configuration exactement comme `npm start`. Les variables déjà
   présentes dans l'environnement gardent la priorité. */
const ENV_FILE = path.join(__dirname, '.env');
if (fs.existsSync(ENV_FILE)) {
  for (const line of fs.readFileSync(ENV_FILE, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    const [, k, raw] = m;
    if (process.env[k] === undefined) {
      process.env[k] = raw.replace(/^["']|["']$/g, '');
    }
  }
  console.log('[env] .env chargé');
}

const PORT = process.env.PORT || 8787;

const ENV = {
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || '',
  STRIPE_WEBHOOK_SECRET: (process.env.STRIPE_WEBHOOK_SECRET || '').replace(/\s/g, ''),
  FAL_KEY: process.env.FAL_KEY || '',
  REPLICATE_API_TOKEN: process.env.REPLICATE_API_TOKEN || '',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
  ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY || '',
  PUBLIC_URL: process.env.PUBLIC_URL || `http://localhost:${PORT}`,
};

const MOCK = {
  stripe: !ENV.STRIPE_SECRET_KEY,
  video: !(ENV.FAL_KEY || ENV.REPLICATE_API_TOKEN),
  llm: !ENV.OPENAI_API_KEY,
  tts: !ENV.ELEVENLABS_API_KEY,
};

/* Mode IA :
   - « free »  : services gratuits sans clé (images Pollinations + FFmpeg) — par défaut
                 si aucun fournisseur payant n'est configuré
   - « paid »  : fal.ai + OpenAI + ElevenLabs
   - « mock »  : aucun appel externe, tout simulé
   Forçable avec AI_MODE=free|paid|mock. */
let AI_MODE = process.env.AI_MODE
  || ((ENV.FAL_KEY || ENV.REPLICATE_API_TOKEN) ? 'paid' : 'free');

/* AI_MODE=paid sans FAL_KEY : on le dit au lieu de laisser chaque rendu échouer.
   Le serveur reste debout et bascule sur le pipeline gratuit (ou mock). */
const FAL_MODEL = process.env.FAL_MODEL || 'fal-ai/kling-video/v1/standard/text-to-video';
if (ENV.FAL_KEY && !ENV.FAL_KEY.includes(':') && !/^[a-f0-9]{32}$/i.test(ENV.FAL_KEY)) {
  console.error('[ia] FAL_KEY a un format inattendu : fal attend « key_id:key_secret » '
    + 'ou un jeton de 32 caractères hexadécimaux (clé créée depuis le dashboard fal).');
  console.error('[ia] → les appels renverront 401. Clés : https://fal.ai/dashboard/keys');
}
if (AI_MODE === 'paid' && !ENV.FAL_KEY && !ENV.REPLICATE_API_TOKEN) {
  console.error('[ia] AI_MODE=paid mais aucune clé vidéo (FAL_KEY / REPLICATE_API_TOKEN).');
  console.error('[ia] → bascule automatique sur le pipeline gratuit pour ne pas casser les rendus.');
  AI_MODE = 'free';
}
if (AI_MODE === 'paid' && ENV.REPLICATE_API_TOKEN && !ENV.FAL_KEY) {
  console.error('[ia] AI_MODE=paid avec Replicate : le connecteur implémenté appelle fal.ai.');
  console.error('[ia] → renseigne FAL_KEY, sinon les rendus échoueront.');
}

/* Stripe est optionnel : s'il n'est pas installé et qu'il n'y a pas de clé,
   on ne casse rien, le mode mock prend le relais. */
let stripe = null;
if (!MOCK.stripe) {
  try {
    const Stripe = (await import('stripe')).default;
    /* Forcer IPv4 : sur certains hébergeurs, la résolution IPv6 de
       api.stripe.com aboutit mais la connexion ne s'établit pas (« An error
       occurred with our connection to Stripe »). On garde 3 tentatives et un
       délai de 20 s, sinon la requête du client expire avant la réponse. */
    const stripeAgent = new https.Agent({ family: 4, keepAlive: true });
    stripe = new Stripe(ENV.STRIPE_SECRET_KEY, {
      apiVersion: '2024-06-20',
      maxNetworkRetries: 3,
      timeout: 20000,
      httpAgent: stripeAgent,
    });
  } catch {
    console.warn('[stripe] paquet "stripe" absent → mode mock. Lance: npm install stripe');
    MOCK.stripe = true;
  }
}

/* ------------------------- base de données ------------------------- */
/* Supabase/Postgres si DATABASE_URL, sinon SQLite (node>=22), sinon JSON.
   Voir db.js — même interface dans les 3 cas. */
const store = await getStore();
const OUT_DIR = path.join(__dirname, 'out');
fs.mkdirSync(OUT_DIR, { recursive: true });
/** FFmpeg dispo ? (détecté au démarrage, re-testé au besoin) */
const FFMPEG = await render.available();
if (AI_MODE === 'free') {
  console.log(`[ia] mode free : images Pollinations + montage ${FFMPEG ? 'FFmpeg ✔' : 'FFmpeg ✘ (rendu mock)'}`);
}
process.env.FFMPEG_OK = FFMPEG ? '1' : '0';
const ffmpegOk = () => FFMPEG || render.bin() !== null;
const PLAN_PRICES = {
  /* Grille calibrée sur les coûts fournisseurs (voir economics.js) :
     29 € / 89 € pour 8 / 25 rendus restent au-dessus de 55 % de marge brute
     même si l'abonné consomme tout son quota. Les 40 / 150 rendus d'avant
     étaient vendus à perte (−28 € et −193 € par abonné et par mois). */
  creator_month: { amount: 2900, credits: 8, name: 'Elie Lumeo Creation Creator — mensuel' },
  creator_year: { amount: 27600, credits: 96, name: 'Elie Lumeo Creation Creator — annuel' },
  studio_month: { amount: 8900, credits: 25, name: 'Elie Lumeo Creation Studio — mensuel' },
  studio_year: { amount: 85200, credits: 300, name: 'Elie Lumeo Creation Studio — annuel' },
  pack_100: { amount: 1500, credits: 100, name: 'Pack 100 crédits' },
};

/* ------------------------------ app ------------------------------ */
const app = express();
app.set('trust proxy', 1);              // derrière Railway/Render/Fly
app.use(compression());

/* En-têtes de sécurité. La CSP est volontairement permissive sur 'unsafe-inline'
   parce que les pages embarquent leurs styles/scripts (build standalone) ;
   à durcir avec des nonces si tu sers un bundle. */
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'img-src': ["'self'", 'data:', 'blob:', 'https:'],
      'media-src': ["'self'", 'blob:', 'https:'],
      'script-src': ["'self'", "'unsafe-inline'"],
      // les pages utilisent des attributs onclick="" : sans ça, tous les boutons meurent
      'script-src-attr': ["'unsafe-inline'"],
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
      'connect-src': ["'self'"],
      'frame-ancestors': ["'self'", 'https://*.e2b.app'],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

/* ---- limitation de débit : les routes qui coûtent cher (e-mails, IA) ---- */
const RL = (windowMs, max, message) => rateLimit({
  windowMs, max, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: message || 'rate_limited' },
});
const rlAuth = RL(15 * 60 * 1000, 20, 'too_many_attempts');       // login / register / forgot
const rlIA = RL(60 * 60 * 1000, 12, 'too_many_renders');          // générations vidéo
const rlGlobal = RL(60 * 1000, 300, 'rate_limited');              // garde-fou général
app.use('/api/', rlGlobal);

/* ORDRE CRITIQUE : le webhook Stripe a besoin du corps BRUT pour vérifier la
   signature. Il doit donc être enregistré AVANT express.json(), sinon req.body
   arrive déjà parsé et constructEvent() rejette tous les événements. */
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), stripeWebhook);

app.use(express.json({ limit: '1mb' }));

/* ---------------------------- CORS ----------------------------
   Ouvre l'API aux origines listées dans CORS_ORIGIN (séparées par des
   virgules) ou à toutes avec CORS_ORIGIN=*  (à éviter en production).
   Sans la variable, seules les requêtes same-origin passent : le front
   servi par ce même serveur, donc aucun réglage nécessaire en local. */
const CORS_ORIGIN = process.env.CORS_ORIGIN || '';
if (CORS_ORIGIN) {
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allow = CORS_ORIGIN === '*' ? '*' : CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
    if (origin && (allow === '*' || allow.includes(origin))) {
      res.setHeader('Access-Control-Allow-Origin', allow === '*' ? '*' : origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
}


app.use('/out', express.static(path.join(__dirname, 'out'), { maxAge: '1h' }));
app.use('/cache', express.static(path.join(__dirname, 'cache'), { maxAge: '1d' }));

/* FAILLE CORRIGÉE : ROOT est le dossier parent, qui contient aussi `server/`.
   Sans ce garde-fou, /server/data/db.json (toute la base clients) et
   /server/server.js (le code source) étaient téléchargeables en HTTP.
   Tout chemin commençant par server/, data/, .git, ou un fichier .env est refusé. */
const BLOCKED = /(^|\/)(server|data|\.git|\.env|node_modules)(\/|$)|(^|\/)\.|\.env$/i;
app.use((req, res, next) => {
  let p;
  try { p = decodeURIComponent(req.path); } catch { return res.status(400).end(); }
  if (BLOCKED.test(p)) return res.status(404).type('text/plain').send('Not found');
  next();
});

app.use(express.static(ROOT, {
  extensions: ['html'],
  dotfiles: 'deny',
  setHeaders: (res, filePath) => {
    /* ceinture et bretelles : même si un fichier interdit était servi, on le refuse */
    if (BLOCKED.test(filePath)) res.status(404).end();
  },
}));

/* Un 429 insufficient_quota (compte sans crédit) ne se répare pas en réessayant :
   on bascule sur le script de secours et on prévient une seule fois. */
let LLM_DISABLED = Boolean(globalThis.__lumeoLLMDisabled);
let LLM_DISABLED_REASON = '';
app.get('/api/health', (_req, res) => res.json({
  ok: true,
  mock: MOCK,
  ai: AI_MODE,
  video: {
    mode: AI_MODE === 'paid' ? 'fal' : AI_MODE === 'free' ? 'images+ffmpeg' : 'mock',
    model: AI_MODE === 'paid' ? FAL_MODEL : null,
    keyConfigured: Boolean(ENV.FAL_KEY),
  },
  tts: { mode: ENV.ELEVENLABS_API_KEY ? 'elevenlabs' : 'google' },
  free: { ...FREE, render: FFMPEG },
  db: store.kind,
  ts: Date.now(),
}));

/* ---------------------------- auth ---------------------------- */
function tokenOf(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : (req.query.token || null);
}

async function requireUser(req, res, next) {
  const token = tokenOf(req);
  if (!token) return res.status(401).json({ error: 'unauthorized' });
  const user = await store.userByToken(token);
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  req.user = user;
  req.token = token;
  next();
}

const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v || '');

app.post('/api/auth/register', rlAuth, async (req, res) => {
  const { email = '', password = '', name = '' } = req.body || {};
  if (!emailOk(email)) return res.status(400).json({ error: 'invalid_email' });
  if (String(password).length < 8) return res.status(400).json({ error: 'weak_password' });
  const existing = await store.findUserByEmail(email);
  if (existing) return res.status(409).json({ error: 'email_taken' });
  const displayName = name.trim() || email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const user = await store.createUser({ email, name: displayName, passwordHash: hashPassword(password) });
  const token = await store.createSession(user.id);
  await sendVerify(user);
  console.log(`[auth] inscription ${email}`);
  res.status(201).json({ token, user: publicUser(user) });
});

app.post('/api/auth/login', rlAuth, async (req, res) => {
  const { email = '', password = '' } = req.body || {};
  const user = await store.findUserByEmail(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'invalid_credentials' });
  }
  const token = await store.createSession(user.id);
  res.json({ token, user: publicUser(user) });
});

app.post('/api/auth/logout', requireUser, async (req, res) => {
  await store.deleteSession(req.token);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireUser, (req, res) => res.json({ user: publicUser(req.user) }));

app.post('/api/auth/password', requireUser, async (req, res) => {
  const { password = '' } = req.body || {};
  if (String(password).length < 8) return res.status(400).json({ error: 'weak_password' });
  await store.updateUser(req.user.id, { password_hash: hashPassword(password) });
  res.json({ ok: true });
});

/** Envoie (ou renvoie) le lien de vérification d'e-mail */
async function sendVerify(user) {
  await store.deleteTokens(user.id, 'verify');
  const token = await store.createToken(user.id, 'verify', 24);
  const url = `${ENV.PUBLIC_URL}/login.html?verify=${token}`;
  const tpl = templates.verify(user.name, url);
  try {
    await sendMail({ to: user.email, subject: tpl.subject, html: tpl.html, text: tpl.text });
  } catch (e) {
    console.error('[mail] échec envoi verification', e.message);
  }
  return token;
}

app.get('/api/auth/verify', async (req, res) => {
  const token = String(req.query.token || '');
  const user = await store.consumeToken(token, 'verify');
  if (!user) return res.status(400).json({ error: 'invalid_token' });
  await store.updateUser(user.id, { email_verified: 1 });
  console.log(`[auth] e-mail vérifié ${user.email}`);
  res.json({ ok: true, email: user.email });
});

app.post('/api/auth/resend-verification', requireUser, async (req, res) => {
  if (req.user.email_verified) return res.json({ ok: true, already: true });
  await sendVerify(req.user);
  res.json({ ok: true, mock: MAIL_MOCK });
});

/** Mot de passe oublié : réponse identique que l'e-mail existe ou non (anti-énumération) */
app.post('/api/auth/forgot', rlAuth, async (req, res) => {
  const { email = '' } = req.body || {};
  const user = emailOk(email) ? await store.findUserByEmail(email) : null;
  if (user) {
    await store.deleteTokens(user.id, 'reset');
    const token = await store.createToken(user.id, 'reset', 2);
    const url = `${ENV.PUBLIC_URL}/login.html?reset=${token}`;
    const tpl = templates.reset(user.name, url);
    try {
      await sendMail({ to: user.email, subject: tpl.subject, html: tpl.html, text: tpl.text });
    } catch (e) {
      console.error('[mail] échec envoi reset', e.message);
    }
  }
  res.json({ ok: true, mock: MAIL_MOCK });
});

/** Vérifie qu'un jeton de réinitialisation est encore valable (avant d'afficher le formulaire) */
app.get('/api/auth/reset/:token', async (req, res) => {
  const user = await store.peekToken(req.params.token, 'reset');
  if (!user) return res.status(400).json({ error: 'invalid_token' });
  res.json({ ok: true, email: user.email.replace(/^(.).*(@.*)$/, '$1•••$2') });
});

/** Applique le nouveau mot de passe + révoque toutes les sessions */
app.post('/api/auth/reset', async (req, res) => {
  const { token = '', password = '' } = req.body || {};
  if (String(password).length < 8) return res.status(400).json({ error: 'weak_password' });
  const user = await store.consumeToken(token, 'reset');
  if (!user) return res.status(400).json({ error: 'invalid_token' });
  await store.updateUser(user.id, { password_hash: hashPassword(password) });
  await store.deleteSessions(user.id);
  res.json({ ok: true, email: user.email });
});

/* Enveloppe toute route async : une exception devient une réponse JSON propre
   au lieu de faire tomber le processus (Express 4 ne rattrape pas les rejets). */
const safe = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch((err) => {
  console.error('[api]', req.method, req.originalUrl, '→', err.message);
  if (res.headersSent) return;
  const stripeErr = err.type && String(err.type).startsWith('Stripe');
  if (stripeErr) {
    /* Diagnostic : sans la cause réseau, « connection to Stripe » ne dit rien. */
    console.error('[stripe] cause:', err.code || err.type, '|', err.message,
      '| requestId:', err.requestId || '—');
  }
  res.status(stripeErr ? 502 : 500).json({
    error: stripeErr ? 'stripe_error' : 'server_error',
    message: String(err.message || err).slice(0, 300),
  });
});

/* ------------------------- 1. STRIPE ------------------------- */

/** Crée une session de paiement (abonnement ou pack) */
app.post('/api/stripe/checkout', requireUser, safe(async (req, res) => {
  const { plan = 'creator_month', promo = '' } = req.body || {};
  const price = PLAN_PRICES[plan];
  if (!price) return res.status(400).json({ error: 'unknown_plan' });
  const user = req.user;
  const email = user.email;

  if (MOCK.stripe) {
    // MOCK : on simule le succès et on crédite tout de suite
    const id = 'cs_test_' + crypto.randomBytes(8).toString('hex');
    const credits = await credit(user.id, price.credits, `mock_checkout:${id}`);
    const planName = plan.split('_')[0];
    await store.updateUser(user.id, {
      plan: planName,
      cycle: plan.endsWith('year') ? 'year' : plan.endsWith('month') ? 'month' : 'oneoff',
      quota: price.credits,
    });
    await store.addPayment({ userId: user.id, plan, amount: price.amount, provider: 'mock', externalId: id, demo: true });
    console.log(`[stripe:mock] ${user.email} → ${plan} (+${price.credits} crédits)`);
    return res.json({
      mock: true,
      id,
      url: `/checkout.html?success=1&mock=${id}&credits=${price.credits}`,
      credits,
    });
  }

  const isSubscription = plan.startsWith('creator') || plan.startsWith('studio');
  const session = await stripe.checkout.sessions.create({
    mode: isSubscription ? 'subscription' : 'payment',
    customer_email: email,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'eur',
        unit_amount: price.amount,
        /* Stripe exige ce bloc quand l'acheteur est une entreprise dans l'UE :
           il réclame alors le numéro de TVA et l'adresse. Sans lui, la page de
           paiement reste en mode « particulier » et un client pro ne peut pas
           obtenir de facture à sa raison sociale. La TVA n'est PAS collectée
           (franchise en base, art. 293 B du CGI), on demande juste les données. */
        product_data: { name: price.name, tax_code: 'txcd_10000000'  /* General — Services (code officiel Stripe) */ },
        ...(isSubscription ? { recurring: { interval: plan.endsWith('year') ? 'year' : 'month' } } : {}),
      },
    }],
    allow_promotion_codes: Boolean(promo) || true,
    /* Adaptive Pricing (activé par défaut sur les comptes Stripe récents)
       convertit le prix dans la devise détectée du visiteur — un client
       francophone voyait 32,64 $ au lieu de 29 €, avec 4 % de frais de change.
       On impose l'euro : le prix affiché est celui du site. */
    adaptive_pricing: { enabled: false },
    billing_address_collection: 'auto',
    /* `customer_update` n'est accepté qu'avec un `customer` existant : avec
       seulement `customer_email`, Stripe rejette la requête (400). */
    client_reference_id: user.id,
    metadata: { plan, user_id: user.id },
    subscription_data: isSubscription ? { metadata: { plan, user_id: user.id } } : undefined,
    success_url: `${ENV.PUBLIC_URL}/checkout.html?success=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${ENV.PUBLIC_URL}/checkout.html?canceled=1`,
  });
  console.log(`[stripe] session ${session.id} pour ${user.email}`);
  res.json({ mock: false, id: session.id, url: session.url });
}));

/**
 * Démarre le paiement.
 *
 * Deux chemins selon que l'utilisateur est connecté ou non :
 *   - connecté  → session Stripe liée à son compte (metadata.user_id) ;
 *   - visiteur  → session Stripe sans compte ; le compte est créé et rattaché
 *                 par le webhook (checkout.session.completed → customer_details.email).
 *
 * C'est le parcours qui compte : imposer une inscription AVANT le paiement fait
 * perdre la majorité des acheteurs.
 */
app.post('/api/stripe/pay', safe(async (req, res) => {
  const { plan = 'creator_month' } = req.body || {};
  const price = PLAN_PRICES[plan];
  if (!price) return res.status(400).json({ error: 'unknown_plan' });

  // utilisateur éventuellement connecté (token facultatif)
  const token = tokenOf(req);
  const me = token ? await store.userByToken(token) : null;

  const isSubscription = plan.startsWith('creator') || plan.startsWith('studio');

  if (MOCK.stripe) {
    if (!me) return res.status(401).json({ error: 'login_required', hint: 'paiement simulé : connecte-toi pour créditer le compte de démonstration' });
    const id = 'cs_test_' + crypto.randomBytes(8).toString('hex');
    const credits = await credit(me.id, price.credits, `mock_pay:${id}`);
    await store.addPayment({ userId: me.id, plan, amount: price.amount, provider: 'mock', externalId: id, demo: true });
    console.log(`[stripe:mock] ${me.email} → ${plan} (+${price.credits} crédits)`);
    return res.json({ mock: true, id, credits, url: `/checkout.html?success=1&mock=${id}&credits=${price.credits}` });
  }

  const session = await stripe.checkout.sessions.create({
    mode: isSubscription ? 'subscription' : 'payment',
    // adresse e-mail demandée par Stripe : sert à créer le compte au retour
    ...(me ? { customer_email: me.email } : {}),
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'eur',
        unit_amount: price.amount,
        /* Stripe exige ce bloc quand l'acheteur est une entreprise dans l'UE :
           il réclame alors le numéro de TVA et l'adresse. Sans lui, la page de
           paiement reste en mode « particulier » et un client pro ne peut pas
           obtenir de facture à sa raison sociale. La TVA n'est PAS collectée
           (franchise en base, art. 293 B du CGI), on demande juste les données. */
        product_data: { name: price.name, tax_code: 'txcd_10000000'  /* General — Services (code officiel Stripe) */ },
        ...(isSubscription ? { recurring: { interval: plan.endsWith('year') ? 'year' : 'month' } } : {}),
      },
    }],
    allow_promotion_codes: true,
    adaptive_pricing: { enabled: false },   // prix en euros, jamais converti
    /* 'auto' : Stripe demande l'adresse seulement si nécessaire (facture, UE).
       Jamais obligatoire pour un simple particulier. */
    billing_address_collection: 'auto',
    client_reference_id: me ? me.id : undefined,
    metadata: { plan, ...(me ? { user_id: me.id } : {}) },
    subscription_data: isSubscription ? { metadata: { plan, ...(me ? { user_id: me.id } : {}) } } : undefined,
    success_url: `${ENV.PUBLIC_URL}/checkout.html?success=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${ENV.PUBLIC_URL}/checkout.html?canceled=1`,
  });

  console.log(`[stripe] session ${session.id} · ${me ? me.email : 'visiteur'} · ${plan}`);
  res.json({ mock: false, id: session.id, url: session.url, guest: !me });
}));

/** État d'une session de paiement, pour afficher la confirmation au retour */
app.get('/api/stripe/session/:id', safe(async (req, res) => {
  const id = String(req.params.id || '');
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return res.status(400).json({ error: 'bad_session' });
  if (MOCK.stripe) {
    return res.json({ paid: true, mock: true, email: null, plan: null, credits: null });
  }
  let s;
  try {
    s = await stripe.checkout.sessions.retrieve(id, { expand: ['subscription'] });
  } catch (e) {
    /* Une session inconnue (ou une coupure réseau) ne doit pas laisser la
       requête pendue : le navigateur du client attendrait indéfiniment. */
    const introuvable = e && (e.code === 'resource_missing' || e.statusCode === 404);
    return res.status(introuvable ? 404 : 502).json({
      paid: false,
      error: introuvable ? 'session_inconnue' : 'stripe_indisponible',
      message: String(e.message || e).slice(0, 200),
    });
  }
  const paid = s.payment_status === 'paid' || s.status === 'complete';
  res.json({
    paid,
    email: s.customer_details?.email || s.customer_email || null,
    plan: s.metadata?.plan || null,
    credits: PLAN_PRICES[s.metadata?.plan || '']?.credits || null,
    mode: s.mode,
  });
}));

/** Portail client (gérer / annuler l'abonnement) */
app.post('/api/stripe/portal', requireUser, safe(async (req, res) => {
  const user = req.user;
  const customerId = user.stripe_customer_id || user.stripeCustomerId;
  if (MOCK.stripe) return res.json({ mock: true, error: 'stripe_mock' });
  if (!customerId) {
    // aucun client Stripe : l'utilisateur n'a jamais payé → rien à gérer
    return res.status(404).json({ error: 'no_subscription' });
  }
  /* On épingle la configuration créée pour le site : sans elle, Stripe utilise
     la configuration par défaut, qui n'existe pas tant qu'elle n'a pas été
     enregistrée à la main dans le tableau de bord (erreur 400 pour le client). */
  const cfg = process.env.STRIPE_PORTAL_CONFIG_ID;
  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${ENV.PUBLIC_URL}/app.html`,
    ...(cfg ? { configuration: cfg } : {}),
  });
  res.json({ mock: false, url: session.url });
}));

/** Annulation en fin de période (sans passer par le portail) */
app.post('/api/stripe/cancel', requireUser, safe(async (req, res) => {
  const subId = req.user.stripe_subscription_id;
  if (MOCK.stripe) {
    await store.updateUser(req.user.id, { plan: 'starter', cycle: 'month', quota: 3 });
    return res.json({ mock: true, ok: true });
  }
  if (!subId) return res.status(400).json({ error: 'no_subscription' });
  const sub = await stripe.subscriptions.update(subId, { cancel_at_period_end: true });
  res.json({ ok: true, cancelAt: sub.cancel_at * 1000, cancelAtPeriodEnd: sub.cancel_at_period_end });
}));

/** Webhook : SEULE source de vérité pour créditer un utilisateur */
async function stripeWebhook(req, res) {
  if (MOCK.stripe) {
    return res.json({ received: true, mock: true });
  }
  let event;
  try {
    const sig = req.headers['stripe-signature'];
    event = stripe.webhooks.constructEvent(req.body, sig, ENV.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('[stripe] signature invalide', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  const obj = event.data.object;

  /* Idempotence : Stripe peut rejouer un événement (retry, double clic).
     On mémorise les events déjà traités dans la table `events`. */
  if (await store.hasEvent && await store.hasEvent(event.id)) {
    console.log(`[stripe] événement ${event.id} déjà traité → ignoré`);
    return res.json({ received: true, duplicate: true });
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      /* Le compte est résolu dans cet ordre :
         1. client_reference_id (utilisateur connecté au moment du paiement) ;
         2. metadata.user_id ;
         3. l'e-mail saisi chez Stripe → compte créé s'il n'existe pas.
         Sans le point 3, un visiteur non inscrit pouvait payer sans jamais
         recevoir ses crédits. */
 let userId = obj.client_reference_id || obj.metadata?.user_id || null;
if (userId && !(await store.findUserById(userId))) {
  userId = null;
}
if (!userId) {        
  const buyerEmail =
    (obj.customer_details?.email || obj.customer_email || '').trim().toLowerCase();
        if (!emailOk(buyerEmail)) {
    await store.addPayment({
      userId: null,
      plan: obj.metadata?.plan || null,
      amount: obj.amount_total ?? 0,
      currency: obj.currency || 'eur',
      provider: 'stripe',
      externalId: obj.id,
      status: 'orphan',
    });
    break;
  }

  let buyer = await store.findUserByEmail(buyerEmail);
  if (!buyer) {
    buyer = await store.createUser({
      email: buyerEmail,
      name: (obj.customer_details?.name || buyerEmail.split('@')[0]).slice(0, 80),
      passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
    });
  }
  userId = buyer.id;
}
        const buyerEmail = (obj.customer_details?.email || obj.customer_email || '').trim().toLowerCase();
        if (!emailOk(buyerEmail)) {
          console.error(`[stripe] session ${obj.id} sans utilisateur identifiable → crédit impossible`);
          await store.addPayment({
            userId: null, plan: obj.metadata?.plan || null, amount: obj.amount_total ?? 0,
            currency: obj.currency || 'eur', provider: 'stripe', externalId: obj.id,
            status: 'orphan',  // argent encaissé mais aucun compte à créditer → à traiter à la main
          });
          break;
        }
        let buyer = await store.findUserByEmail(buyerEmail);
        if (!buyer) {
          // mot de passe aléatoire : jamais devinable, l'acheteur en définit un
          // via le lien « mot de passe oublié » envoyé juste après.
          buyer = await store.createUser({
            email: buyerEmail,
            name: (obj.customer_details?.name || buyerEmail.split('@')[0]).slice(0, 80),
            passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
          });
          console.log(`[stripe] compte créé à l'achat : ${buyerEmail}`);
          try {
            const resetToken = await store.createToken(buyer.id, 'reset', 2);
            const url = `${ENV.PUBLIC_URL}/login.html?reset=${resetToken}`;
            const tpl = templates.reset(buyer.name, url);
            await sendMail({ to: buyer.email, subject: tpl.subject, html: tpl.html, text: tpl.text });
          } catch (e) {
            console.warn('[stripe] mail de bienvenue non envoyé :', e.message);
          }
        }
        userId = buyer.id;
      }
      /* On ne devine plus le plan via amount_total (faux dès qu'un code promo
         est utilisé) : on le relit depuis les métadonnées de la session. */
      const planKey = obj.metadata?.plan
        || Object.keys(PLAN_PRICES).find((k) => PLAN_PRICES[k].amount === obj.amount_total)
        || 'creator_month';
      const price = PLAN_PRICES[planKey];
      if (!price) break;
      await credit(userId, price.credits, `stripe:${obj.id}`);
      await store.addPayment({
        userId, plan: planKey, amount: obj.amount_total ?? price.amount,
        currency: obj.currency || 'eur', provider: 'stripe', externalId: obj.id,
      });
      const patch = {};
      if (planKey.startsWith('creator')) { patch.plan = 'creator'; patch.cycle = planKey.endsWith('year') ? 'year' : 'month'; }
      if (planKey.startsWith('studio')) { patch.plan = 'studio'; patch.cycle = planKey.endsWith('year') ? 'year' : 'month'; }
      if (!planKey.startsWith('pack')) patch.quota = price.credits;
      if (obj.customer) patch.stripe_customer_id = obj.customer;
      if (obj.subscription) patch.stripe_subscription_id = obj.subscription;
      if (planKey.startsWith('creator') || planKey.startsWith('studio')) {
        patch.subscriptions_status = 'active';
        patch.canceled_at = null;
      }
      await store.updateUser(userId, patch);
      console.log(`[stripe] ${planKey} → +${price.credits} crédits pour ${userId}`);
      break;
    }

    case 'invoice.paid': {
      /* Renouvellement : on retrouve l'utilisateur par customer_id (fiable),
         et jamais sur la première facture (déjà créditée par checkout.session.completed). */
      const customerId = obj.customer;
      if (!customerId || obj.billing_reason === 'subscription_create') break;
      const u = await store.findUserByStripeCustomer?.(customerId);
      if (!u) { console.warn('[stripe] customer inconnu', customerId); break; }
      const planKey = Object.keys(PLAN_PRICES).find((k) => k.startsWith(u.plan) && k.endsWith(u.cycle || 'month'));
      const credits = PLAN_PRICES[planKey]?.credits ?? 40;
      await credit(u.id, credits, `stripe:invoice:${obj.id}`);
      await store.addPayment({
        userId: u.id, plan: planKey || null, amount: obj.amount_paid ?? PLAN_PRICES[planKey]?.amount ?? 0,
        currency: obj.currency || 'eur', provider: 'stripe', externalId: obj.id,
      });
      await store.updateUser(u.id, { quota: credits });
      console.log(`[stripe] renouvellement ${u.email} → +${credits} crédits`);
      break;
    }

    /* Échec de prélèvement : sans ce cas, un abonné dont la carte est refusée
       garde ses crédits et continue de générer des vidéos gratuitement. */
    case 'invoice.payment_failed': {
      const u = await store.findUserByStripeCustomer?.(obj.customer);
      if (!u) { console.warn('[stripe] payment_failed, customer inconnu', obj.customer); break; }
      const attempts = obj.attempt_count || 1;
      await store.updateUser(u.id, {
        subscriptions_status: 'past_due',
        payment_failed_at: Date.now(),
        payment_failed_attempts: attempts,
      });
      console.warn(`[stripe] prélèvement échoué ${u.email} (tentative ${attempts})`);
      /* Stripe relance automatiquement (3 tentatives par défaut). On prévient
         le client pour qu'il change de carte au lieu de perdre son accès sans
         comprendre. */
      try {
        const tpl = templates.paymentFailed?.(u.name, attempts);
        if (tpl) await sendMail({ to: u.email, subject: tpl.subject, html: tpl.html, text: tpl.text });
      } catch (e) { console.warn('[mail] payment_failed', e.message); }
      break;
    }

    /* La carte a fini par passer (souvent après relance) : on réactive les rendus. */
    case 'invoice.payment_succeeded': {
      const u = await store.findUserByStripeCustomer?.(obj.customer);
      if (u && u.subscriptions_status === 'past_due') {
        await store.updateUser(u.id, { subscriptions_status: 'active', payment_failed_at: null });
        console.log(`[stripe] paiement rétabli ${u.email}`);
      }
      break;
    }

    /* Remboursement : on garde la trace, le crédit n'est pas repris
       automatiquement (décision commerciale, à faire depuis le back-office). */
    case 'charge.refunded': {
      const u = await store.findUserByStripeCustomer?.(obj.customer);
      await store.addPayment({
        userId: u ? u.id : null, plan: null, amount: -(obj.amount_refunded || 0),
        currency: obj.currency || 'eur', provider: 'stripe', externalId: obj.id,
        status: 'refund',
      });
      console.log(`[stripe] remboursement ${(obj.amount_refunded || 0) / 100} € ${u ? u.email : '(client inconnu)'}`);
      break;
    }

    case 'customer.subscription.deleted': {
      const u = await store.findUserByStripeCustomer?.(obj.customer);
      if (u) {
        await store.updateUser(u.id, { plan: 'starter', cycle: 'month', quota: 3, subscriptions_status: 'canceled', canceled_at: Date.now() });
        console.log(`[stripe] abonnement résilié ${u.email}`);
      }
      break;
    }

    default:
      break;
  }

  await store.addEvent?.(event.id, event.type);
  res.json({ received: true });
}

async function credit(userId, amount, ref) {
  return store.addCredits(userId, amount, 'credit', ref);
}

/* --------------------- 2. GÉNÉRATION VIDÉO --------------------- */

const STYLE_PROMPTS = {
  cinematic: 'cinematic lighting, anamorphic lens, shallow depth of field, film grain',
  golden: 'golden hour sunlight, warm tones, soft volumetric haze',
  neon: 'night neon lights, teal and magenta, wet asphalt reflections',
  organic: 'natural daylight, organic textures, soft greens, minimal styling',
  retro: '1970s film look, warm faded colors, slight vignette',
  pastel: 'pastel palette, dreamy soft light, airy composition',
};

/** Quota mensuel par plan : c'est lui qui protège la marge (cf. /api/admin/unit-economics) */
const PLAN_QUOTA = { starter: 3, creator: 8, studio: 25 };
const usedThisMonth = (user) => {
  const d = new Date();
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  if (user.quota_period !== key) return 0;
  return Number(user.quota_used || 0);
};

/** POST /api/video/generate  { prompt, style, ratio, duration } */
app.post('/api/video/generate', requireUser, rlIA, async (req, res) => {
  const { prompt = '', style = 'cinematic', ratio = '9:16', duration = 15 } = req.body || {};
  const user = req.user;
  const cost = duration <= 8 ? 1 : duration <= 15 ? 2 : duration <= 30 ? 3 : 6;
  /* Abonnement impayé : on laisse une tolérance (Stripe relance 3 fois sur
     ~2 semaines) mais on n'offre pas des rendus à un compte en échec depuis
     plus de 7 jours. Sinon la carte refusée devient un abonnement gratuit. */
  if (user.subscriptions_status === 'past_due'
      && user.payment_failed_at
      && Date.now() - Number(user.payment_failed_at) > 7 * 864e5) {
    return res.status(402).json({
      error: 'payment_required',
      message: 'Ton abonnement est en attente de régularisation. Mets à jour ta carte depuis Abonnement & crédits.',
      portal: true,
    });
  }
  if (user.credits < cost) return res.status(402).json({ error: 'insufficient_credits', credits: user.credits });

  /* garde-fou anti-abus : un plan Starter ne doit pas pouvoir lancer 500 rendus
     même s'il accumule des crédits offerts */
  const d0 = new Date();
  const period = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}`;
  const quota = PLAN_QUOTA[user.plan] ?? 3;
  const used = usedThisMonth(user);
  if (used + cost > quota) {
    return res.status(429).json({
      error: 'plan_quota_reached',
      quota, used, plan: user.plan,
      message: 'Quota mensuel du plan atteint. Passe à un plan supérieur ou attends le mois prochain.',
    });
  }
  await store.updateUser(user.id, { quota_period: period, quota_used: used + cost });

  const jobId = uid('job');
  const job = {
    id: jobId, userId: user.id, prompt, style, ratio, duration, cost,
    status: 'queued', steps: [], createdAt: Date.now(), videoUrl: null,
  };
  await store.addCredits(user.id, -cost, 'job_debit', jobId);
  await store.saveJob(job);

  if (AI_MODE === 'free' && ffmpegOk()) {
    runFreePipeline(job).catch(async (err) => {
      job.status = 'failed';
      job.error = String(err.message || err);
      await credit(job.userId, job.cost, `refund:${job.id}`);
      await store.saveJob(job);
      console.error('[free] échec rendu', err.message);
    });
    return res.json({
      mock: false,
      mode: 'free',
      jobId, cost, credits: user.credits - cost, poll: `/api/video/${jobId}`,
      note: 'Rendu gratuit : images IA + montage FFmpeg. Compte 1 à 3 min (quotas anonymes).',
    });
  }

  if (MOCK.video) {
    // MOCK : on simule un rendu progressif de 6 s et on renvoie un placeholder
    const stages = ['script', 'storyboard', 'shots', 'voice', 'edit'];
    stages.forEach((stage, i) => setTimeout(async () => {
      job.steps.push({ step: stage, at: Date.now() });
      if (i === stages.length - 1) {
        job.status = 'done';
        job.videoUrl = `${ENV.PUBLIC_URL}/assets/sample.mp4`;
      }
      await store.saveJob(job);
    }, (i + 1) * 1200));
    return res.json({ mock: true, jobId, cost, credits: user.credits - cost, poll: `/api/video/${jobId}` });
  }

  // RÉEL : on lance la chaîne, chaque étape est isolée pour pouvoir la remplacer
  runRealPipeline(job).catch(async (err) => {
    /* Solde fal épuisé / clé verrouillée : plutôt que de rendre la main avec une
       erreur, on enchaîne sur le pipeline gratuit (images IA + FFmpeg) pour que
       la vidéo sorte quand même. Le job garde une trace du repli. */
    if (err.falForbidden && ffmpegOk() && !job.__freeFallback) {
      job.__freeFallback = true;
      job.fallbackReason = 'fal_forbidden';
      job.steps.push({ step: 'fallback-gratuit', at: Date.now() });
      await store.saveJob(job);
      console.warn('[fal] solde épuisé → repli sur le pipeline gratuit (images + FFmpeg)');
      job.status = 'queued';
      return runFreePipeline(job).catch(async (e2) => {
        job.status = 'failed';
        job.error = String(e2.message || e2);
        await credit(job.userId, job.cost, `refund:${job.id}`);
        await store.saveJob(job);
      });
    }
    job.status = 'failed';
    job.error = String(err.message || err);
    if (err.falForbidden) {
      job.error = 'Compte fal sans crédits ou verrouillé : ' + job.error;
      console.error('[fal] 403 — aucune nouvelle tentative. Voir https://fal.ai/dashboard/usage-billing/credits');
    }
    await credit(job.userId, job.cost, `refund:${job.id}`); // remboursement automatique
    await store.saveJob(job);
    console.error('[video] échec', err);
  });

  res.json({ mock: false, jobId, cost, credits: user.credits - cost, poll: `/api/video/${jobId}` });
});

/**
 * Pipeline SANS clé : script (texte) → images (Pollinations) → montage FFmpeg.
 * Chaque étape met à jour le job pour que le front suive l'avancement.
 */
async function runFreePipeline(job) {
  const ratio = job.ratio || '9:16';

  /* a) script — on tente le LLM gratuit, sinon on retombe sur un script local */
  job.status = 'script'; await store.saveJob(job);
  try {
    job.script = await freeScript(job.prompt, job.duration);
    job.scriptSource = 'free-llm';
  } catch (e) {
    console.warn('[free] script LLM indisponible → script local', e.message);
    job.script = {
      hook: 'Ce produit va changer ta routine.',
      scenes: [
        { visual: `${job.prompt}, wide establishing shot, natural light`, voice: 'Tu connais le problème ?' },
        { visual: `${job.prompt}, macro product shot, shallow depth of field`, voice: 'Voilà la solution.' },
        { visual: `${job.prompt}, lifestyle shot, warm tones`, voice: 'Simple, rapide, efficace.' },
        { visual: `${job.prompt}, packshot, studio lighting`, voice: 'Commande maintenant.' },
      ],
      voiceover: 'Tu connais le problème ? Voilà la solution. Simple, rapide, efficace. Commande maintenant.',
      duration: job.duration,
    };
    job.scriptSource = 'local';
  }
  job.steps.push({ step: 'script', at: Date.now() });
  await store.saveJob(job);

  /* b) voix off (ElevenLabs si clé, sinon TTS de démonstration) — c'est elle
        qui donne le tempo : on la génère avant de découper les plans */
  job.status = 'voice'; await store.saveJob(job);
  let voice = null;
  try {
    voice = await tts.synthesize({
      text: job.script.voiceover || job.script.hook || job.prompt,
      lang: 'fr',
      outDir: OUT_DIR,
      prefix: `voice-${job.id}`,
    });
    job.voiceUrl = '/out/' + path.basename(voice.files[0]);
    job.voiceProvider = voice.provider;
    job.voiceQuality = voice.provider === 'elevenlabs' ? 'studio' : 'preview';
    job.steps.push({ step: 'voice', at: Date.now() });
  } catch (e) {
    console.warn('[free] voix off indisponible :', e.message);
    job.voiceError = e.message;
  }
  const voiceDur = voice ? (await render.concatAudio(voice.files, path.join(OUT_DIR, `m-${job.id}.mp3`))) || 0 : 0;
  /* si la voix dure N secondes, on répartit N sur les scènes (borné pour
     que le plan reste regardable) */
  const perShot = voiceDur
    ? Math.max(3, Math.min(6, voiceDur / (job.script.scenes.length || 4)))
    : Math.max(3, Math.min(5, Math.round(job.duration / 4)));
  await store.saveJob(job);

  /* c) images IA, une par scène */
  job.status = 'shots';
  await store.saveJob(job);
  const styleHint = STYLE_PROMPTS[job.style] || '';
  const images = [];
  for (let i = 0; i < job.script.scenes.length; i++) {
    const scene = job.script.scenes[i];
    let img;
    try {
      img = await generateImage({
        prompt: scene.visual || job.prompt,
        style: styleHint,
        ratio,
        seed: 1000 + i,
        outDir: OUT_DIR,
      });
    } catch (e) {
      /* service d'images saturé : on ne fait pas échouer tout le rendu pour
         un plan, on le remplace par un fond aux couleurs du style */
      console.warn(`[free] plan ${i + 1} en image de secours (${e.message})`);
      img = fallbackImage({
        file: path.join(OUT_DIR, `fallback-${job.id}-${i}.jpg`),
        ratio,
        seedText: scene.visual || job.prompt,
        bin: render.bin(),
      });
    }
    images.push(img);
    job.shots = images.map((f, n) => ({
      url: (f.includes(`${path.sep}cache${path.sep}`) ? '/cache/' : '/out/') + path.basename(f),
      prompt: job.script.scenes[n]?.visual || job.prompt,
      voice: job.script.scenes[n]?.voice || '',
    }));
    await store.saveJob(job);
  }

  /* c) montage : un clip animé par image, puis assemblage */
  job.status = 'shots';
  await store.saveJob(job);
  const clips = [];
  for (let i = 0; i < images.length; i++) {
    clips.push(await render.shotClip({
      image: images[i],
      seconds: perShot,
      ratio,
      zoomDir: i % 2 === 0 ? 1 : -1,
      out: path.join(OUT_DIR, `clip-${job.id}-${i}.mp4`),
    }));
    await store.saveJob(job);
  }

  /* d) musique + assemblage final */
  job.status = 'voice';
  await store.saveJob(job);
  const totalDur = Math.max(voiceDur || 0, clips.length * perShot);
  /* la vidéo doit couvrir la voix : on rallonge les plans si besoin */
  if (voiceDur > clips.length * perShot) {
    const need = (voiceDur - clips.length * perShot) / clips.length;
    for (let i = 0; i < clips.length; i++) {
      clips[i] = await render.fitClip({ clip: clips[i], seconds: perShot + need, out: clips[i] + '.fit.mp4' });
    }
  }
  const wav = musicWav(Math.max(8, Math.ceil(totalDur)), path.join(OUT_DIR, `music-${job.id}.wav`));
  const final = path.join(OUT_DIR, `${job.id}.mp4`);
  await render.assemble({
    clips,
    voiceFiles: voice ? voice.files : [],
    music: wav,
    out: final,
    total: totalDur,
  });

  job.videoUrl = '/out/' + path.basename(final);
  job.duration = await render.duration(final);
  job.size = render.sizeOf(final);
  job.status = 'done';
  job.steps.push({ step: 'edit', at: Date.now() });
  job.note = `Images IA (Pollinations/Flux) + montage FFmpeg · voix ${job.voiceQuality === 'studio' ? 'ElevenLabs' : 'de démonstration'}. Pas de modèle image→vidéo : mouvement par zoom et coupes.`;
  await store.saveJob(job);

  /* nettoyage des intermédiaires, on garde la vidéo et les images */
  for (const c of clips) { fs.rmSync(c, { force: true }); fs.rmSync(c + '.fit.mp4', { force: true }); }
  for (const f of voice?.files || []) fs.rmSync(f, { force: true });
  fs.rmSync(wav, { force: true });
  fs.rmSync(path.join(OUT_DIR, `m-${job.id}.mp3`), { force: true });
  console.info(`[free] ${job.id} prêt (${(job.size / 1024 / 1024).toFixed(1)} Mo, ${job.duration?.toFixed(1)} s)`);
}

async function runRealPipeline(job) {
  const ratio = job.ratio || '9:16';

  /* a) script publicitaire (LLM) */
  job.status = 'script'; await store.saveJob(job);
  job.script = await writeScript(job.prompt, job.duration);
  job.steps.push({ step: 'script', at: Date.now() });
  await store.saveJob(job);

  /* b) voix off d'abord : c'est elle qui donne le tempo du montage */
  job.status = 'voice'; await store.saveJob(job);
  let voice = null;
  try {
    voice = await tts.synthesize({
      text: job.script.voiceover || job.script.hook,
      lang: /\b(the|and|with)\b/i.test(job.script.voiceover || '') ? 'en' : 'fr',
      outDir: OUT_DIR,
      prefix: `voice-${job.id}`,
    });
    job.voiceUrl = '/out/' + path.basename(voice.files[0]);
    job.voiceProvider = voice.provider;
    job.voiceQuality = voice.provider === 'elevenlabs' ? 'studio' : 'preview';
  } catch (e) {
    console.warn('[video] voix off indisponible :', e.message);
    job.voiceError = e.message;
  }
  job.steps.push({ step: 'voice', at: Date.now() });
  await store.saveJob(job);

  /* c) plans vidéo IA (fal.ai) — durée calée sur la voix off */
  job.status = 'shots'; await store.saveJob(job);
  const styleHint = STYLE_PROMPTS[job.style] || '';
  const scenes = job.script.scenes.slice(0, 6);
  const voiceDur = voice ? (await render.concatAudio(voice.files, path.join(OUT_DIR, `m-${job.id}.mp3`))) || 0 : 0;
  const perShot = voiceDur
    ? Math.max(4, Math.min(10, voiceDur / scenes.length))
    : Math.max(4, Math.round(job.duration / scenes.length));

  const clips = [];
  job.shots = [];
  for (let i = 0; i < scenes.length; i++) {
    const shot = await generateShot({
      prompt: `${scenes[i].visual}. ${styleHint}`,
      ratio,
      seconds: Math.round(perShot),
    });
    job.shots.push(shot);
    await store.saveJob(job);

    /* on télécharge le plan pour pouvoir le monter localement */
    try {
      const f = path.join(OUT_DIR, `shot-${job.id}-${i}.mp4`);
      await download(shot.url, f);
      clips.push(f);
    } catch (e) {
      console.warn('[video] téléchargement du plan échoué :', e.message);
    }
  }

  /* d) assemblage final : plans + voix off + musique */
  job.status = 'edit'; await store.saveJob(job);
  if (!clips.length) throw new Error('aucun_plan_telecharge');

  /* la vidéo doit couvrir la voix : on boucle les plans si nécessaire */
  if (voiceDur > clips.length * perShot) {
    const need = (voiceDur - clips.length * perShot) / clips.length;
    for (let i = 0; i < clips.length; i++) {
      clips[i] = await render.fitClip({ clip: clips[i], seconds: perShot + need, out: clips[i] + '.fit.mp4' });
    }
  }

  const wav = musicWav(Math.max(8, Math.ceil(voiceDur || clips.length * perShot)), path.join(OUT_DIR, `music-${job.id}.wav`));
  const final = path.join(OUT_DIR, `${job.id}.mp4`);
  await render.assemble({
    clips,
    voiceFiles: voice ? voice.files : [],
    music: wav,
    out: final,
    total: voiceDur || clips.length * perShot,
  });

  job.videoUrl = '/out/' + path.basename(final);
  job.duration = await render.duration(final);
  job.size = render.sizeOf(final);
  job.status = 'done';
  job.note = `Plans générés par ${process.env.FAL_MODEL || 'fal.ai'} · voix ${job.voiceQuality === 'studio' ? 'ElevenLabs' : 'de démonstration'} · montage FFmpeg.`;
  await store.saveJob(job);

  for (const c of clips) fs.rmSync(c, { force: true });
  for (const f of voice?.files || []) fs.rmSync(f, { force: true });
  fs.rmSync(wav, { force: true });
  fs.rmSync(path.join(OUT_DIR, `m-${job.id}.mp3`), { force: true });
  console.info(`[video] ${job.id} prêt (${job.duration?.toFixed(1)} s, ${(job.size / 1024 / 1024).toFixed(1)} Mo)`);
}

/** Télécharge un média distant dans out/ (les plans fal.ai sont servis en CDN). */
async function download(url, file) {
  const r = await fetch(url, { timeout: 120000 });
  if (!r.ok) throw new Error('download_http_' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 10000) throw new Error('download_trop_petit');
  fs.writeFileSync(file, buf);
  return file;
}

/** Script publicitaire : OpenAI si clé, sinon LLM gratuit (Pollinations). */
async function writeScript(prompt, duration) {
  if (LLM_DISABLED && !globalThis.__llmWarned) { globalThis.__llmWarned = true;
    console.warn('[llm] désactivé après erreur de quota facturation — script de secours utilisé');
  }
  if (!ENV.OPENAI_API_KEY || LLM_DISABLED) {
    try { return await freeScript(prompt, duration); }
    catch (e) {
      console.warn('[llm] gratuit indisponible, script local :', e.message);
      return localScript(prompt, duration);
    }
  }
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ENV.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `Tu es copywriter publicitaire. Réponds en JSON: {"hook":"","scenes":[{"visual":"prompt image en anglais","voice":"phrase FR"}],"voiceover":""}.
Structure: hook 3s, problème, preuve, offre, CTA. ${duration} secondes max, 3 à 5 scènes.`,
        },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!r.ok) {
    const body = await r.text().catch(() => '');
    /* quota épuisé / clé refusée : inutile de réessayer à chaque vidéo */
    if (r.status === 429 || r.status === 401 || r.status === 403) {
      LLM_DISABLED = true;
      LLM_DISABLED_REASON = r.status === 429 ? 'crédits OpenAI épuisés' : 'clé OpenAI refusée';
      console.warn(`[llm] ${LLM_DISABLED_REASON} → scripts de secours. ${body.slice(0, 160)}`);
      const fallback = await freeScript(prompt, duration).catch(() => localScript(prompt, duration));
      return fallback;
    }
    throw new Error('llm_failed_' + r.status);
  }
  const data = await r.json();
  return JSON.parse(data.choices[0].message.content);
}

function localScript(prompt, duration) {
  return {
    hook: 'Ce produit va changer ta routine.',
    scenes: [
      { visual: `${prompt}, wide establishing shot, natural light`, voice: 'Tu connais le problème ?' },
      { visual: `${prompt}, macro product shot, shallow depth of field`, voice: 'Voilà la solution.' },
      { visual: `${prompt}, lifestyle shot, warm tones`, voice: 'Simple, rapide, efficace.' },
      { visual: `${prompt}, packshot, studio lighting`, voice: 'Commande maintenant.' },
    ],
    voiceover: 'Tu connais le problème ? Voilà la solution. Simple, rapide, efficace. Commande maintenant.',
    duration,
  };
}

/**
 * Un plan vidéo IA via fal.ai — schéma vérifié sur
 * https://fal.ai/models/fal-ai/kling-video/v1/standard/text-to-video/llms.txt
 *
 *   entrée : { prompt (requis), duration: "5"|"10", aspect_ratio: "16:9"|"9:16"|"1:1",
 *              negative_prompt, cfg_scale (0-1, défaut 0.5) }
 *   sortie : { video: { url } }
 *   prix   : 0,045 $ par seconde générée
 *
 * ⚠️ `duration` est un ENUM de chaînes : envoyer 4, 6 ou 8 est refusé.
 * On arrondit donc à 5 ou 10 et on recale ensuite la durée au montage.
 */
async function generateShot({ prompt, ratio, seconds }) {
  if (!ENV.FAL_KEY) throw new Error('fal_key_absente');
  const base = process.env.FAL_API_BASE || 'https://fal.run';
  const duration = Number(seconds) > 7 ? '10' : '5';

  /* Kling rend un plan en 60 à 180 s. Sans délai explicite, undici coupe la
     connexion au bout de 300 s et le job échoue alors que fal travaille encore
     (et facture). On laisse donc 10 min, et on retente une fois en cas de
     coupure réseau passagère — sinon un client perd son crédit. */
  const DELAI_MS = Number(process.env.FAL_TIMEOUT_MS || 600000);
  const appel = () => fetch(`${base}/${FAL_MODEL}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Key ${ENV.FAL_KEY}` },
    signal: AbortSignal.timeout(DELAI_MS),
    body: JSON.stringify({
      prompt,
      duration,
      aspect_ratio: ['9:16', '16:9', '1:1'].includes(ratio) ? ratio : '9:16',
      cfg_scale: Number(process.env.FAL_CFG_SCALE || 0.5),
      negative_prompt: process.env.FAL_NEGATIVE_PROMPT || 'blur, distort, and low quality',
    }),
  });

  let r;
  try {
    r = await appel();
  } catch (e) {
    const reseau = e && (e.name === 'TimeoutError' || e.name === 'AbortError' || /fetch failed/i.test(e.message || ''));
    if (!reseau) throw e;
    console.warn(`[video] plan interrompu (${e.name || e.message}) → nouvelle tentative`);
    r = await appel();
  }

  const text = await r.text();
  if (r.status === 403) {
    /* 403 = problème de compte, pas de code : on remonte la raison telle quelle */
    let reason = text.slice(0, 300);
    try { reason = JSON.parse(text)?.detail || reason; } catch {}
    const e = new Error('fal_forbidden: ' + reason);
    e.falForbidden = true;
    throw e;
  }
  if (r.status === 401) throw new Error('fal_unauthorized: clé invalide ou révoquée');
  if (!r.ok) throw new Error(`shot_failed_${r.status} ${text.slice(0, 200)}`);

  let data;
  try { data = JSON.parse(text); } catch { throw new Error('shot_reponse_non_json'); }
  const url = data.video?.url || data.output?.video?.url || data.videos?.[0]?.url;
  if (!url) throw new Error('shot_sans_url');
  return { url, prompt, seconds: Number(duration), cost: Number(duration) * 0.045 };
}

/** GET /api/video/:id → état du job (propriétaire uniquement) */
app.get('/api/video/:id', requireUser, async (req, res) => {
  const job = await store.getJob(req.params.id);
  if (!job || job.userId !== req.user.id && job.user_id !== req.user.id) return res.status(404).json({ error: 'not_found' });
  res.json(job);
});

/* ------------------------- utilisateur ------------------------- */
app.get('/api/me', requireUser, (req, res) => res.json(publicUser(req.user)));

app.get('/api/jobs', requireUser, async (req, res) => res.json(await store.listJobs(req.user.id)));

app.post('/api/credits', requireUser, async (req, res) => {
  const { amount = 100 } = req.body || {};
  res.json({ credits: await credit(req.user.id, Number(amount), 'manual') });
});

/* ------------------------- compte de démonstration ------------------------- */
/* Créé au démarrage s'il n'existe pas : c'est le compte affiché dans login.html
   et utilisé par /api.html. Désactivable avec SEED_DEMO=0. */
async function seedDemo() {
  if (process.env.SEED_DEMO === '0') return;
  const email = 'camille@studio9.fr';
  try {
    if (await store.findUserByEmail(email)) return;
    const user = await store.createUser({
      email,
      name: 'Camille Martin',
      passwordHash: hashPassword('lumeo1234'),
    });
    await store.updateUser(user.id, { email_verified: 1, plan: 'creator', cycle: 'month', quota: 40 });
    await credit(user.id, 43, 'demo_seed');
    console.log('[seed] compte démo camille@studio9.fr / lumeo1234');
  } catch (e) {
    console.warn('[seed] ignoré :', e.message);
  }
}

/* --------------------------- back-office --------------------------- */
/* Accès : compte dont l'e-mail figure dans ADMIN_EMAILS (séparés par des
   virgules). Sans la variable, la première route renvoie 503 : on ne veut pas
   d'un back-office ouvert par défaut en production. */
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

function requireAdmin(req, res, next) {
  if (!ADMIN_EMAILS.length) return res.status(503).json({ error: 'admin_not_configured' });
  if (!ADMIN_EMAILS.includes(String(req.user.email).toLowerCase())) return res.status(403).json({ error: 'forbidden' });
  next();
}

const PLAN_MONTHLY = {
  starter: 0,
  creator: PLAN_PRICES.creator_month.amount,
  studio: PLAN_PRICES.studio_month.amount,
};

/** GET /api/admin/metrics → tout ce qu'affiche le back-office, calculé sur la vraie base */
app.get('/api/admin/metrics', requireUser, requireAdmin, safe(async (_req, res) => {
  const nowTs = Date.now();
  const DAY = 864e5;
  const users = await store.listUsers(5000);
  const payments = await store.listPayments(0);

  const activePlans = users.filter((u) => (u.plan === 'creator' || u.plan === 'studio') && u.subscriptions_status !== 'canceled');
  const mrrFromSubs = activePlans.reduce((sum, u) => {
    const monthly = PLAN_MONTHLY[u.plan] || 0;
    return sum + (u.cycle === 'year' ? Math.round(monthly / 12) : monthly);
  }, 0);

  /* revenus des 12 derniers mois (abonnements + packs, réellement encaissés) */
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(nowTs);
    d.setDate(1); d.setMonth(d.getMonth() - i); d.setHours(0, 0, 0, 0);
    const start = d.getTime();
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
    const inMonth = payments.filter((p) => p.created_at >= start && p.created_at < end);
    months.push({
      label: d.toISOString().slice(0, 7),
      amount: inMonth.reduce((s, p) => s + Number(p.amount || 0), 0),
      count: inMonth.length,
    });
  }
  const thisMonth = months[months.length - 1];

  /* churn : abonnés résiliés sur les 30 derniers jours / abonnés au début */
  const canceled30 = users.filter((u) => u.subscriptions_status === 'canceled'
    && u.canceled_at && u.canceled_at >= nowTs - 30 * DAY).length;
  const base30 = activePlans.length + canceled30;
  const churn = base30 ? (canceled30 / base30) * 100 : 0;

  /* LTV simple : revenu moyen par abonné / churn mensuel */
  const revenuePerSub = activePlans.length ? mrrFromSubs / activePlans.length : 0;
  const ltv = churn > 0 ? Math.round(revenuePerSub / (churn / 100)) : null;

  const paidUsers = new Set(payments.map((p) => p.user_id).filter(Boolean));
  const revenue = payments.reduce((s, p) => s + Number(p.amount || 0), 0);

  res.json({
    generatedAt: nowTs,
    currency: 'eur',
    totals: {
      users: users.length,
      subscribers: activePlans.length,
      payingUsers: paidUsers.size,
      revenueCents: revenue,
      payments: payments.length,
    },
    mrrCents: mrrFromSubs,
    arrCents: mrrFromSubs * 12,
    churnPct: Number(churn.toFixed(1)),
    ltvCents: ltv,
    /* CAC maximal tolérable : un tiers de la LTV (règle SaaS classique) */
    cacMaxCents: ltv ? Math.round((ltv / 3)) : null,
    months,
    thisMonth,
    plans: ['starter', 'creator', 'studio'].map((p) => ({
      plan: p,
      users: users.filter((u) => (u.plan || 'starter') === p).length,
      priceCents: PLAN_MONTHLY[p],
    })),
    /* cohortes réelles : mois d'inscription × abonnés encore actifs aujourd'hui */
    cohorts: (() => {
      const byMonth = {};
      for (const u of users) {
        const d = new Date(u.created_at);
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        byMonth[k] = byMonth[k] || { label: k, size: 0, active: 0 };
        byMonth[k].size++;
        const up = u.plan || 'starter';
        if ((up === 'creator' || up === 'studio') && u.subscriptions_status !== 'canceled') byMonth[k].active++;
      }
      return Object.values(byMonth).sort((a, b) => a.label.localeCompare(b.label)).slice(-12);
    })(),
    recentPayments: payments.slice(0, 12).map((p) => ({
      at: p.created_at, amount: p.amount, plan: p.plan, provider: p.provider,
      email: users.find((u) => u.id === p.user_id)?.email || null,
    })),
  });
}));

/** GET /api/admin/unit-economics → marge réelle par plan, à partir des coûts fournisseurs */
app.get('/api/admin/unit-economics', requireUser, requireAdmin, safe(async (_req, res) => {
  const { computeUnitEconomics } = await import('./economics.js');
  res.json(computeUnitEconomics({ planQuota: PLAN_QUOTA, prices: PLAN_PRICES, mode: AI_MODE }));
}));

/** GET /api/admin/users → liste paginée (e-mail, plan, crédits, inscription) */
app.get('/api/admin/users', requireUser, requireAdmin, safe(async (req, res) => {
  const limit = Math.min(200, Number(req.query.limit) || 50);
  const users = await store.listUsers(5000);
  res.json({
    total: users.length,
    users: users.slice(0, limit).map((u) => ({
      id: u.id, email: u.email, name: u.name, plan: u.plan, cycle: u.cycle,
      credits: u.credits, emailVerified: Boolean(u.email_verified),
      createdAt: u.created_at,
    })),
  });
}));

/* --------------------------- démarrage --------------------------- */
/* Filet de sécurité : une promesse rejetée ne doit jamais tuer le serveur. */
process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err?.message || err));
process.on('uncaughtException', (err) => console.error('[uncaughtException]', err?.message || err));

app.use((err, req, res, _next) => {
  console.error('[express]', err.message);
  if (!res.headersSent) res.status(500).json({ error: 'server_error' });
});

await seedDemo();

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  Elie Lumeo Creation server → http://localhost:${PORT}`);
  console.log('  modes :', Object.entries(MOCK).map(([k, v]) => `${k}=${v ? 'mock' : 'live'}`).join('  '));
  console.log('  ia    :', AI_MODE, FFMPEG ? '+ ffmpeg' : '(sans ffmpeg)',
    AI_MODE === 'paid' ? `· fal ${FAL_MODEL} ${ENV.FAL_KEY ? '(clé ok)' : '(SANS CLÉ)'}` : '');
  console.log('  voix  :', ENV.ELEVENLABS_API_KEY ? 'ElevenLabs (studio)' : 'Google TTS (démo)');
  console.log('  base  :', store.kind, store.kind === 'postgres' ? '(DATABASE_URL)' : '(local)');
  console.log('  front : / (landing), /app.html, /checkout.html, /admin.html');
  console.log('  cors  :', CORS_ORIGIN || 'same-origin');
  console.log('  playground : /api.html');
  const missing = [];
  if (MOCK.stripe) missing.push('STRIPE_SECRET_KEY (aucun paiement réel possible)');
  if (!ENV.STRIPE_WEBHOOK_SECRET) missing.push('STRIPE_WEBHOOK_SECRET (aucun crédit livré après paiement)');
  if (AI_MODE !== 'paid') missing.push('AI_MODE=paid + FAL_KEY (rendus gratuits : visuels IA animés, pas de vidéo IA)');
  if (!process.env.DATABASE_URL) missing.push('DATABASE_URL (base locale = perte des données au redéploiement)');
  if (!ADMIN_EMAILS.length) missing.push('ADMIN_EMAILS (back-office ouvert à personne)');
  if (!ENV.PUBLIC_URL.startsWith('http') || ENV.PUBLIC_URL.includes('localhost')) missing.push('PUBLIC_URL (liens de paiement et e-mails en localhost)');
  if (missing.length) {
    console.log('\n  ⚠ avant d\'encaisser de l\'argent, il manque :');
    missing.forEach((m) => console.log('    ·', m));
    console.log('  → détails : npm run preflight');
  }
  console.log('');
});
