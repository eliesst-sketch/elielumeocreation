# Elie Lumeo Creation — mise en production

Cette page dit **exactement** ce qui est prêt, ce qui manque et ce que ça coûte.

## 1. État réel du produit

| Brique | État | Bloquant pour vendre ? |
|---|---|---|
| Front (landing, studio, checkout, admin) | ✅ fonctionnel, responsive vérifié | non |
| Auth (inscription, login, reset, vérif e-mail) | ✅ réel, scrypt + sessions | non |
| Paiement Stripe | ✅ code testé (webhook signé, idempotence, renouvellements) | **oui** : clés + webhook |
| Livraison des crédits | ✅ uniquement au webhook (jamais côté client) | non |
| Quotas par plan | ✅ 3 / 8 / 25 rendus par mois | non |
| Génération vidéo | ✅ `AI_MODE=paid` configuré, chaîne testée de bout en bout ; il manque **la clé** | **oui** : coller `FAL_KEY` |
| Voix off | ✅ générée (Google TTS gratuit, ElevenLabs si clé), mixée dans la vidéo | non |
| E-mails transactionnels | ✅ Resend, 24 h / 2 h, anti-énumération | oui : domaine vérifié |
| Back-office revenus | ✅ chiffres réels calculés sur les paiements | non |
| Sécurité | ✅ CSP, rate-limit, quotas, erreurs API propres | non |
| Base de données | ⚠️ locale (JSON) par défaut | **oui** : `DATABASE_URL` |

## 2. Les tarifs ne permettaient pas de gagner d'argent

Le calcul est fait par le code (`economics.js`, exposé sur `GET /api/admin/unit-economics`),
avec les coûts fournisseurs : fal.ai/Kling ≈ 0,10 $/seconde de vidéo, script OpenAI < 0,01 $,
ElevenLabs ≈ 0,02 $, Stripe 1,5 % + 0,25 €.

**Ancienne grille** (40 et 150 rendus) :

| Plan | Prix | Coût max du quota | Marge |
|---|---|---|---|
| Creator | 29 € | 56,30 € | **−27,99 €** |
| Studio | 89 € | 280,14 € | **−192,72 €** |

Chaque abonné consommant son quota faisait **perdre de l'argent**. Nouvelle grille, appliquée
partout (landing, checkout, serveur) :

| Plan | Prix | Quota | Coût max (quota plein) | Marge brute |
|---|---|---|---|---|
| Starter | 0 € | 3 rendus | 2,29 € | offert (acquisition) |
| Creator | 29 € | **8 rendus/mois** | 6,11 € | **22,21 € · 77 %** |
| Studio | 89 € | **25 rendus/mois** | 23,69 € | **63,73 € · 72 %** |

Seuil de rentabilité : **2 abonnés Creator** couvrent les 25 €/mois de frais fixes (hypothèse
la plus défavorable : quota consommé à 100 %).

Si tu veux revenir à des quotas plus généreux, baisse le coût de production avant
(`FAL_MODEL` moins cher, quasi-static mode de Kling ≈ 0,05 $/s) — sinon tu vends à perte.

## 2 quater-bis. Schéma fal vérifié (Kling 1.0 standard)

Source : `https://fal.ai/models/fal-ai/kling-video/v1/standard/text-to-video/llms.txt`

| Champ | Type | Contrainte réelle |
|---|---|---|
| `prompt` | string | **requis** |
| `duration` | enum **chaîne** | `"5"` ou `"10"` — **pas un nombre libre** |
| `aspect_ratio` | enum | `"16:9"` (défaut), `"9:16"`, `"1:1"` |
| `negative_prompt` | string | défaut `blur, distort, and low quality` |
| `cfg_scale` | float | 0 → 1, défaut `0.5` |
| `enable_safety_checker` | bool | défaut `true` |

Sortie : `{ "video": { "url": "https://v2.fal.media/files/….mp4" } }`
Prix : **0,045 $ par seconde générée** (5 s ≈ 0,225 $, 10 s ≈ 0,45 $).

Le code appliquait `duration: "4"` / `"6"` / `"8"` : **l'API l'aurait rejeté**. Il arrondit
désormais à `"5"` ou `"10"` (seuil à 7 s), puis recale la durée exacte au montage FFmpeg.
`FAL_CFG_SCALE` et `FAL_NEGATIVE_PROMPT` sont réglables par variable d'environnement.

Un `403` (solde épuisé, compte verrouillé) **n'est jamais réessayé** : le message de fal est
remonté tel quel dans le job, et le lien de facturation est loggé.

---

## 2 quinquies. Passer en `AI_MODE=paid` (clé fal.ai)

La configuration est **déjà en place** dans `server/.env` :

```env
AI_MODE=paid
FAL_KEY=            # ← il ne manque que ça
FAL_MODEL=fal-ai/kling-video/v1/standard/text-to-video
```

### Il ne reste qu'une action : coller la clé

1. <https://fal.ai/dashboard/keys> → *Create key* → format `key_id:key_secret`
2. `server/.env` → `FAL_KEY=xxxxxxxx:yyyyyyyy`
3. `npm start` → la ligne de démarrage doit afficher :
   `ia : paid + ffmpeg · fal fal-ai/kling-video/v1/… (clé ok)` et `modes : video=live`
4. Premier rendu de test à coût minimal : `duration: 8` (1 crédit, ~0,40 $ chez fal).

### Tant que la clé est vide, rien ne casse

`AI_MODE=paid` sans `FAL_KEY` **ne fait pas échouer les rendus** : le serveur le signale
au démarrage et retombe automatiquement sur le pipeline gratuit (visuels IA + FFmpeg).
Vérifié : démarrage, génération, vidéo avec voix off — tout continue de fonctionner.

### La chaîne payante est testée sans dépenser un centime

`tools/mock-fal-server.js` simule l'API fal (même contrat, même format de réponse) :

```bash
# terminal 1 — faux fal.ai (rend de vrais MP4 via FFmpeg)
FFMPEG_BIN=$(node -e "import('ffmpeg-static').then(m=>console.log(m.default))") \
  node tools/mock-fal-server.js 9001

# terminal 2 — le serveur, branché sur le faux fal
AI_MODE=paid FAL_KEY=fake FAL_API_BASE=http://127.0.0.1:9001 node server.js
```

Résultat du test complet : **4 plans générés, téléchargés, montés avec la voix off et la
musique → MP4 de 16 s avec piste audio (−19,2 dB)**. La seule différence avec le vrai fal
sera le contenu des plans.

`FAL_API_BASE` sert uniquement à ça (tester) ; en production, laisse-la vide.

---

## 3. Mise en ligne (30 min)

```bash
# 1. base de données (obligatoire : sinon tout est perdu au redéploiement)
#    Supabase → Project Settings → Database → Connection string
DATABASE_URL=postgres://...

# 2. variables d'environnement minimales
PUBLIC_URL=https://ton-domaine.fr
ADMIN_EMAILS=ton@email.fr
SEED_DEMO=0
AI_MODE=paid
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
FAL_KEY=...
RESEND_API_KEY=...
MAIL_FROM=Elie Lumeo Creation <hello@ton-domaine.fr>

# 3. vérifier AVANT d'ouvrir au public
npm run preflight        # teste chaque clé auprès du fournisseur
npm run stripe:test      # rejoue 7 scénarios de webhook signés
```

Déploiement prêt à l'emploi :

- **Docker** : `Dockerfile` (Node 22 + FFmpeg + healthcheck) → `docker build -t lumeo . && docker run -p 8080:8080 --env-file server/.env lumeo`
- **Render** : `render.yaml` (Docker, disque persistant pour `/app/server/out`, healthcheck)
- **Fly.io** : `fly.toml` (Paris, 1 Go de RAM pour FFmpeg, volume `lumeo_out`)

## 4. Ce qui manque encore pour être « opérationnel et rentable »

- [x] **Voix off** : générée et mixée (Google TTS gratuit ; ElevenLabs pour la qualité studio).
- [ ] Voix studio / clonage : `ELEVENLABS_API_KEY` (la voix gratuite suffit à tester, pas à vendre).
- [ ] **Vidéo IA réelle** : `AI_MODE=paid` est déjà actif dans `.env`, il ne reste que `FAL_KEY`
      (voir § « Passer en AI_MODE=paid »). Le pipeline complet est testé avec `tools/mock-fal-server.js`.
- [ ] **Domaine + TLS** (obligatoire pour Stripe live et pour Resend).
- [ ] **Mentions légales, CGV, RGPD** : obligation légale en France avant tout encaissement.
      Registre des traitements, droit à l'effacement, DPA avec Stripe/fal/Resend.
- [ ] **Retirer les témoignages et logos fictifs** de la landing (pratique commerciale trompeuse).
- [ ] Sauvegardes base (quotidiennes) + monitoring (Sentry) + alerte sur échec de rendu.
- [ ] Plafond de dépense chez fal.ai et OpenAI (garde-fou anti-abus).

## 5. Après la mise en ligne : les 3 chiffres à regarder

1. **Marge brute par abonné** (panneau « Unit economics » du back-office) : doit rester > 70 %.
2. **Coût de rendu réel** vs hypothèse : à mettre à jour dans `economics.js` dès la première facture.
3. **Taux de conversion essai → payant** : c'est lui qui décide du budget d'acquisition.

Le back-office (`admin.html`) affiche ces chiffres **calculés sur la base réelle** dès que
`ADMIN_EMAILS` est renseigné ; sinon il reste explicitement en mode démonstration avec un bandeau.

---

# Elie Lumeo Creation — backend & intégrations réelles

Ce dossier transforme la maquette en produit **branchable** : Stripe pour encaisser, une chaîne IA pour générer la vidéo.
**Sans clé API, tout tourne en mode mock** — tu peux donc tout tester dès maintenant, sans compte.

```bash
cd server
npm install
cp .env.example .env      # optionnel : remplis les clés quand tu les as
npm run dev               # → http://localhost:8787
```

Le serveur sert aussi le front (landing, studio, checkout, admin) : ouvre `http://localhost:8787`.
Le badge du studio passe de **« Mode démo local »** à **« API connectée »** quand l'API répond.

**Pour tester l'API en direct :** <http://localhost:8787/api.html> — playground des 19 routes
(boutons, corps JSON préremplis, jeton capté automatiquement au login, réponse colorée, équivalent curl).
Le compte de démo `camille@studio9.fr` / `lumeo1234` est créé au premier démarrage (seed, `SEED_DEMO=0` pour le désactiver).

---

## 1. Stripe — encaisser

### Ce qui est déjà écrit
- `POST /api/stripe/checkout` → crée une **Checkout Session** (abonnement ou paiement unique pour un pack)
- `POST /api/stripe/portal` → **portail client** (changer de carte, annuler)
- `POST /api/stripe/webhook` → reçoit `checkout.session.completed`, `invoice.paid`, `customer.subscription.deleted`
- Crédit des crédits **uniquement via le webhook** (jamais via le retour navigateur) + remboursement auto si un rendu échoue

### Mise en route (30 min)
1. Crée un compte sur [dashboard.stripe.com](https://dashboard.stripe.com) → mode **Test**.
2. `STRIPE_SECRET_KEY=sk_test_...` dans `.env`, puis `npm install stripe`.
3. En local, installe le CLI Stripe et lance :
   ```bash
   stripe login
   stripe listen --forward-to localhost:8787/api/stripe/webhook
   ```
   Copie le `whsec_...` affiché dans `STRIPE_WEBHOOK_SECRET`.
4. Teste avec la carte `4242 4242 4242 4242` (date future, CVC quelconque).
5. En production : ajoute l'endpoint `https://ton-domaine/api/stripe/webhook` dans le dashboard,
   active **Stripe Tax** (TVA 20 % FR, autoliquidation UE avec n° de TVA intracom), puis passe en clés `sk_live_`.

> ⚠️ Avec `express.json()` global, le webhook doit recevoir le **corps brut** : c'est déjà géré
> (`express.raw` est monté avant le parser JSON, sur cette route uniquement).

### Ce qu'il reste à adapter
- `PLAN_PRICES` : mets tes vrais prix (ou, mieux, crée des *Products/Prices* dans Stripe et utilise leurs `price_id`).
- `getUser()` : remplace le fichier `db.json` par **Supabase/Postgres** (tables `users`, `credits_ledger`, `jobs`).
- Ajoute l'authentification (Clerk, Supabase Auth, Auth.js) : aujourd'hui tout est branché sur `demo-user`.

---

## 2. Génération vidéo — la chaîne réelle

```
prompt ──► LLM (script + storyboard) ──► modèle vidéo (plans) ──► TTS (voix) ──► FFmpeg (assemblage)
```

- **Script** : `writeScript()` → OpenAI `gpt-4o-mini` en JSON (hook, scènes, voix off). Remplaçable par Claude/Mistral.
- **Plans** : `generateShot()` → **fal.ai** (`fal-ai/kling-video/v1/standard/text-to-video` par défaut).
  Autres modèles utiles : Veo 3, Wan 2.2, Hailuo. Change `FAL_MODEL` pour basculer.
- **Voix** : `synthesize()` → ElevenLabs `eleven_multilingual_v2` (fr-FR impeccable), écrit un MP3 dans `out/`.
- **Assemblage** : non inclus volontairement — c'est 30 lignes de FFmpeg (`concat`, sous-titres `.ass`, ducking musique).
  Alternative managée : Shotstack ou Creatomate si tu ne veux pas gérer FFmpeg.

### Coûts indicatifs (ordre de grandeur 2026)
| Poste | Prix | Pour une vidéo 15 s |
|---|---|---|
| LLM (script) | ~0,002 € / 1k tokens | ≈ 0,01 € |
| Plans (4 × 5 s) | 0,10 – 0,60 € / clip | 0,40 – 2,40 € |
| Voix off | ~0,15 € / 1k caractères | ≈ 0,05 € |
| Rendu / stockage | S3 + CPU | ≈ 0,02 € |
| **Total** | | **≈ 0,5 – 2,5 €** |

À comparer aux **29 €/mois pour 40 vidéos** du plan Creator → marge brute > 85 % tant que le coût moyen
reste sous ~0,65 €. C'est le chiffre à surveiller dans la page **Admin → Unit economics**.

### Sécurité (non négociable)
- Aucune clé API dans le navigateur. Le front appelle **ton** serveur, qui appelle les fournisseurs.
- Idempotence : un webhook peut arriver deux fois → clé unique `(provider, event_id)` dans le ledger.
- Rate limit par utilisateur (ex. 10 rendus / heure) et file d'attente (BullMQ/Redis) dès que tu dépasses ~20 rendus simultanés.
- Vérifie les droits d'usage commercial du modèle vidéo choisi avant de vendre les rendus (certains l'interdisent).

---

## 2 bis. Auth & base de données

**Comptes** (`server.js` → `/api/auth/*`)
- `register` : e-mail validé, mot de passe ≥ 8 caractères, **scrypt** + sel aléatoire (jamais en clair)
- `login` : comparaison à temps constant (`timingSafeEqual`), jeton de session aléatoire 256 bits
- `logout`, `me`, `password` (changement)
- Toutes les routes métier (`/api/video/*`, `/api/stripe/*`, `/api/me`) exigent `Authorization: Bearer <token>`
- Sessions de 30 jours en base → révocables, contrairement à un JWT stateless non révoquable

**Base** (`server/db.js`) — 3 modes, même interface :
| Mode | Déclencheur | Usage |
|---|---|---|
| Postgres / **Supabase** | `DATABASE_URL=postgres://...` | production |
| **SQLite** (`node:sqlite`) | automatique si Node ≥ 22 | dev local sans rien installer |
| **JSON** | fallback | zéro dépendance |

Tables créées automatiquement : `users`, `sessions`, `credits_ledger`, `jobs`.
Le **ledger de crédits** est la pièce comptable : chaque mouvement (achat, rendu, remboursement)
est une ligne immuable — c'est ce qui permet de réconcilier avec Stripe.

Supabase, pas à pas :
1. Crée un projet → **Project Settings → Database → Connection string (URI)**
2. `DATABASE_URL=postgresql://postgres:[mdp]@db.[ref].supabase.co:5432/postgres`
3. `npm install pg` (le driver n'est chargé que si la variable existe)
4. `npm run dev` → la ligne `base : postgres (DATABASE_URL)` doit s'afficher

En production, garde aussi : `helmet`, rate-limit sur `/api/auth/*` (5 tentatives / 15 min),
vérification d'e-mail (lien signé), et rotation des sessions.

## 2 ter. E-mails : vérification & mot de passe oublié

**Fournisseur** : [Resend](https://resend.com) (2 min, gratuit jusqu'à 3 000 mails/mois).
```bash
RESEND_API_KEY=re_...
MAIL_FROM="Elie Lumeo Creation <hello@ton-domaine.fr>"   # le domaine doit être vérifié chez Resend
```
Sans clé, mode **mock** : le mail complet (avec le lien cliquable) est affiché dans la console du serveur
et journalisé dans `data/mail.log` — pratique pour tester les liens en local.

**Vérification d'e-mail**
1. À l'inscription → jeton signé 24 h (`tokens` en base) + mail « Confirme ton adresse »
2. Lien → `GET /api/auth/verify?token=…` → `email_verified = 1`
3. Tant que ce n'est pas fait, le studio affiche un **bandeau** avec « Renvoyer le lien »
   (`POST /api/auth/resend-verification`)

**Mot de passe oublié**
1. `POST /api/auth/forgot` → **réponse identique que l'e-mail existe ou non** (anti-énumération)
2. Mail avec jeton **2 h**, usage unique
3. `GET /api/auth/reset/:token` vérifie la validité avant d'afficher le formulaire
4. `POST /api/auth/reset` → nouveau mot de passe **+ révocation de toutes les sessions** (déconnexion partout)
5. Le jeton est marqué consommé : un rejeu renvoie `400`

**Durcissement à ajouter en production** : rate-limit par IP *et* par e-mail sur `/api/auth/forgot`
(3/heure), Turnstile/hCaptcha sur l'inscription, et alerte si > N resets sur un même domaine.

## 2 bis-1. Voix off — ce qui marche vraiment

| Fournisseur | Clé requise | Qualité | État |
|---|---|---|---|
| ElevenLabs | `ELEVENLABS_API_KEY` | studio, clonage de voix | ✅ code prêt (fallback auto si échec) |
| Google TTS | aucune | correcte, robotique | ✅ **activé par défaut**, testé |

La voix off est générée **avant** les plans : c'est elle qui donne le tempo. Le texte est
découpé en morceaux de 190 caractères (limite du service), synthétisé, réassemblé, puis :

- si la voix dure plus longtemps que la vidéo → les plans sont rallongés (`fitClip`) pour
  qu'aucune phrase ne soit coupée ;
- mixage final : voix à 1.0, musique à 0.12, fondus d'entrée/sortie (FFmpeg `amix`).

Écouter un extrait : `../voix-off-demo.mp3`.

> ⚠️ La voix gratuite est un **repli de démonstration** : service grand public, pas d'API
> contractuelle, pas de garantie de débit, conditions d'utilisation à vérifier. Pour vendre,
> prends ElevenLabs (≈ 0,02 $ par rendu).

## 2 bis-2. Vidéo IA — l'état exact

**Aucun service de génération vidéo ne fonctionne sans clé.** Vérifié :

| Service | Test | Résultat |
|---|---|---|
| fal.ai (Kling / Veo / Wan) | `POST fal.run/…` | `401` sans clé |
| Replicate | `GET /v1/account` | `401` sans jeton |
| Pollinations video | `gen.pollinations.ai/video` | `401` — « A valid API key is required » |

Le connecteur fal.ai est **écrit et branché** : `generateShot()` télécharge les plans, la voix
off est calée dessus, et l'assemblage FFmpeg produit un vrai MP4 (ce n'était pas le cas avant :
l'ancienne version renvoyait seulement l'URL du premier plan, sans montage ni audio).

Dès que `FAL_KEY` est renseignée et `AI_MODE=paid`, la chaîne complète tourne :
script (OpenAI ou gratuit) → voix off → plans vidéo fal → montage → MP4.

En mode gratuit, l'honnêteté est dans l'interface : la landing dit « visuels générés par IA,
animés et montés automatiquement — ce n'est pas encore de la vidéo générée plan par plan ».

---

## 2 bis-3. Mode gratuit (`AI_MODE=free`) — la IA tourne sans aucune clé

Le backend génère de **vraies vidéos** sans compte ni carte bancaire, grâce à deux briques :

| Étape | Service | Ce qui se passe |
|---|---|---|
| Script publicitaire | `text.pollinations.ai` (gratuit) | hook + 4 scènes + texte de voix off, en JSON |
| Images des plans | `image.pollinations.ai` (Flux, gratuit) | une image 576×1024 par scène |
| Montage | **FFmpeg local** | zoom « Ken Burns » par plan, coupes, fondus, musique d'ambiance générée localement |

```bash
npm install          # ffmpeg-static est inclus : aucun binaire à installer
npm start            # → « ia : free + ffmpeg »
```

Résultat mesuré pendant les tests : **16 s de vidéo 1080×1920 en ~2 min**, avec audio,
1,7 Mo, lisible dans le navigateur et téléchargeable. Le studio affiche la vidéo dans
l'aperçu avec un bouton **Télécharger** (avant, le rendu serveur était seulement journalisé
en console).

### Ce que ce mode fait — et ne fait pas

- ✅ De vrais appels IA, de vraies images, un vrai fichier vidéo monté.
- ⚠️ **Pas de modèle image→vidéo** : le mouvement vient du zoom et des coupes, pas d'une
  génération de mouvement. C'est du motion design à partir d'images IA, pas de la vidéo IA
  au sens strict. À annoncer honnêtement sur la landing.
- ⚠️ Quotas anonymes très bas (~1 requête / 20-45 s par IP, réponses `402`). Le code réessaie
  avec un backoff et **met les images en cache disque** (`cache/`) : une même scène n'est
  jamais repayée. Un rendu de 4 plans prend donc 1 à 3 min la première fois, puis ~15 s.
- ⚠️ Ces API gratuites n'offrent aucune garantie de service : à ne pas mettre derrière des
  clients payants. Pour la production, `AI_MODE=paid` (fal.ai + OpenAI + ElevenLabs).

### Voix off

Aucune offre TTS gratuite et fiable n'a pu être validée (quotas, qualité, conditions).
Le texte de la voix off est généré et affiché scène par scène, mais **n'est pas encore
prononcé** : la musique de fond est synthétisée localement. Pour l'activer, remplis
`ELEVENLABS_API_KEY` (le code de synthèse existe déjà dans `server.js`).

---

## 2 quater. Passer en réel — mode d'emploi

### Étape 1 : comprendre les 5 modes indépendants

Chaque intégration bascule **toute seule** dès que sa clé est présente. Tu peux encaisser en vrai
tout en gardant le rendu vidéo en mock, etc.

| Variable | Sans clé (mock) | Avec clé |
|---|---|---|
| `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` | paiement simulé, crédits ajoutés immédiatement | vraie page Stripe, crédits **uniquement** au webhook |
| `FAL_KEY` | placeholder `/assets/sample.mp4` | vrais plans vidéo générés |
| `OPENAI_API_KEY` | script générique de 4 scènes | script publicitaire réel |
| `ELEVENLABS_API_KEY` | pas de voix | voix off MP3 |
| `RESEND_API_KEY` | mail dans la console + `data/mail.log` | vrais e-mails |

### Étape 2 : vérifier les clés avant de lancer

```bash
cp .env.example .env          # remplis les valeurs
npm run preflight             # teste chaque clé auprès du fournisseur
```

`preflight` ne se contente pas de dire « présente / absente » : il **appelle** chaque API et remonte
le message d'erreur réel (clé révoquée, domaine Resend non vérifié, compte Stripe qui ne peut pas
encaisser, portail client non configuré, devise du compte différente de l'euro, `MAIL_FROM` sur un
domaine non vérifié…). Il n'affiche jamais une clé en entier et sort en code 1 s'il reste un blocage.

### Étape 3 : Stripe pas à pas

1. **Dashboard → Developers → API keys** → copier la clé `sk_test_…` dans `STRIPE_SECRET_KEY`.
2. **Webhook en local** : `npm run stripe:listen` (CLI Stripe) → copier le `whsec_…` affiché
   dans `STRIPE_WEBHOOK_SECRET`. En prod : *Developers → Webhooks → Add endpoint* sur
   `https://ton-domaine/api/stripe/webhook`, événements `checkout.session.completed`,
   `invoice.paid`, `customer.subscription.deleted`.
3. **Portail client** : *Settings → Billing → Customer portal → Save* (sans ça `/api/stripe/portal` échoue).
4. Payer avec la carte de test `4242 4242 4242 4242`, date future, CVC quelconque.
5. Vérifier dans les logs : `[stripe] creator_month → +40 crédits pour u_…`.

**Tester la logique du webhook sans compte Stripe** (signatures reconstruites en local) :

```bash
# terminal 1
STRIPE_SECRET_KEY=sk_test_dummy STRIPE_WEBHOOK_SECRET=whsec_testsecret npm start
# terminal 2
STRIPE_WEBHOOK_SECRET=whsec_testsecret npm run stripe:test
```

Ce script vérifie 7 cas : achat avec code promo (le plan vient des métadonnées, plus du montant),
rejeu du même événement (idempotence), première facture ignorée, renouvellement crédité, client
inconnu ignoré, résiliation qui rétrograde en Starter, signature invalide rejetée en 400.

### Ce qui a été corrigé pour le mode réel

- **Webhook totalement cassé** : `express.json()` était monté avant `express.raw()`, donc le corps
  arrivait déjà parsé et `constructEvent()` rejetait **tous** les événements. En réel, personne
  n'aurait jamais reçu ses crédits après paiement.
- **Plan faux avec code promo** : il était déduit de `amount_total` ; il est maintenant lu dans les
  métadonnées de la session (23,20 € donnait « pack » au lieu de Creator).
- **Renouvellement jamais crédité** : la recherche se faisait par e-mail, inexistant sur les
  factures d'abonnement ; elle passe par `stripe_customer_id` (nouvelle colonne + table `events`).
- **Le processus mourait** sur une erreur Stripe (clé refusée) : routes enveloppées, réponse
  `502 stripe_error`, `unhandledRejection` capté.
- **Portail client inopérant** : le code lisait `user.stripeCustomerId` alors que la base stocke
  `stripe_customer_id`.

### Ce qui reste à faire de ton côté

- [ ] Les clés (je ne peux pas les saisir à ta place ni les tester à l'aveugle)
- [ ] `PUBLIC_URL=https://ton-domaine` — sinon les retours Stripe et les liens de mail pointent vers `localhost`
- [ ] `SEED_DEMO=0` et `DATABASE_URL` (Postgres/Supabase) en production
- [ ] Un vrai domaine vérifié chez Resend (SPF/DKIM) avant d'envoyer des mails à de vrais clients

---

## 3. API exposée (résumé)

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/health` | état, modules en mock, type de base |
| POST | `/api/auth/register` | `{ email, password, name }` → `{ token, user }` |
| POST | `/api/auth/login` | `{ email, password }` → `{ token, user }` |
| POST | `/api/auth/logout` | révoque la session |
| GET | `/api/auth/me` | utilisateur courant |
| POST | `/api/auth/password` | changement de mot de passe (connecté) |
| GET | `/api/auth/verify?token=` | confirme l'e-mail |
| POST | `/api/auth/resend-verification` | renvoie le lien de confirmation |
| POST | `/api/auth/forgot` | envoie le lien de réinitialisation |
| GET | `/api/auth/reset/:token` | vérifie un jeton de réinitialisation |
| POST | `/api/auth/reset` | applique le nouveau mot de passe |
| GET | `/api/me` | utilisateur courant (crédits, plan) |
| POST | `/api/stripe/checkout` | `{ plan: "creator_month" \| "studio_year" \| "pack_100" }` → `{ url }` |
| POST | `/api/stripe/portal` | ouvre le portail client |
| POST | `/api/stripe/cancel` | résilie en fin de période (`cancel_at_period_end`) |
| POST | `/api/stripe/webhook` | événements Stripe (source de vérité) |
| POST | `/api/video/generate` | `{ prompt, style, ratio, duration }` → `{ jobId, poll }` |
| GET | `/api/video/:id` | avancement du job (`queued → script → shots → voice → done`) |
| POST | `/api/credits` | ajout manuel (admin) |

### Détail des contrats

**Authentification** — le jeton est un Bearer opaque (32 octets, table `sessions`, 30 jours).
À envoyer dans `Authorization: Bearer <token>`, ou en `?token=` (pour les liens de test/curl).
Sans jeton valide : `401 { "error": "unauthorized" }`.

**Codes d'erreur utilisés**

| Code | Statut | Quand |
|---|---|---|
| `invalid_email` | 400 | e-mail mal formé |
| `weak_password` | 400 | moins de 8 caractères |
| `email_taken` | 409 | compte déjà existant |
| `invalid_credentials` | 401 | mauvais couple e-mail/mot de passe |
| `invalid_token` | 400 | jeton de vérification/reset expiré ou déjà consommé |
| `unauthorized` | 401 | jeton de session absent ou révoqué |
| `unknown_plan` | 400 | clé de tarif inconnue |
| `insufficient_credits` | 402 | solde inférieur au coût du rendu (`credits` renvoyé) |
| `not_found` | 404 | job inexistant ou appartenant à un autre compte |

**`POST /api/video/generate`** → `202`-like (200) avec `{ mock, jobId, cost, credits, poll }`.
Coût en crédits selon `duration` : `≤8s → 1`, `≤15s → 2`, `≤30s → 3`, `>30s → 6` (débité immédiatement,
remboursé automatiquement si la chaîne réelle échoue). `job.status` : `queued → script → storyboard → shots → voice → done | failed`.

**`POST /api/stripe/checkout`** → `{ mock, id, url }`. En mock, l'URL pointe vers
`/checkout.html?success=1&credits=…` et le compte est crédité **tout de suite** ; avec une clé Stripe,
l'URL est celle de Stripe et les crédits ne sont ajoutés qu'à la réception du **webhook signé**.

**CORS** — par défaut l'API n'accepte que la même origine (le front servi par ce serveur).
Pour l'appeler depuis un autre domaine (autre port en dev, sous-domaine front) :
`CORS_ORIGIN=http://localhost:5173,https://app.lumeo.ai` (ou `*` en test seulement).

---

## 3 bis. Utiliser l'API depuis du code

```bash
# Récupérer un jeton
TOKEN=$(curl -s localhost:8787/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"camille@studio9.fr","password":"lumeo1234"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')

# Lancer un rendu puis sonder l'état
curl -s localhost:8787/api/video/generate -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"kombucha artisanal, lumière du matin","ratio":"9:16","duration":15}'
curl -s localhost:8787/api/video/job_xxxx -H "Authorization: Bearer $TOKEN"
```

Même chose en JS (le client du front, `../js/api.js`, encapsule déjà tout ça) :

```js
const api = {
  token: localStorage.getItem('lumeo_token'),
  call(path, { method = 'GET', body } = {}) {
    return fetch('/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(this.token ? { Authorization: 'Bearer ' + this.token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || r.status), { status: r.status, data: d }); return d; });
  },
};
await api.call('/video/generate', { method: 'POST', body: { prompt: '...', duration: 15 } });
```

---

## 4. Checklist de mise en production

- [ ] Passer `SEED_DEMO=0` (sinon le compte `camille@studio9.fr` est recréé à chaque démarrage)
- [ ] Renseigner `CORS_ORIGIN` si le front est sur un autre domaine, sinon le laisser vide
- [ ] Rate-limit sur `/api/auth/forgot` et `/api/auth/login` (aucun n'est en place pour l'instant)
- [ ] Lancer `npm run preflight` puis `npm run stripe:test` avant d'ouvrir au public
- [ ] Clés Stripe live + webhook signé + Stripe Tax activé
- [ ] Mentions légales, CGU, politique de confidentialité, **RGPD** (registre, DPA fournisseurs, droit à l'effacement)
- [ ] Fichier `robots.txt` : `Disallow: /admin` (la page admin est déjà en `noindex`)
- [ ] Remplacer les témoignages et logos fictifs par de vrais contenus (ou les retirer)
- [ ] Monitoring (Sentry), sauvegardes base, alertes sur taux d'échec des rendus
- [ ] Limite de dépense chez chaque fournisseur IA (garde-fou anti-abus)
