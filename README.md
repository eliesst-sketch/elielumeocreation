# Elie Lumeo Creation — plateforme de vidéo IA (site + espace produit)

Deux pages, aucun build, aucune dépendance : tu ouvres, ça marche.

```
lumeo/
├── index.html                 → landing page marketing (FR)
├── app.html                   → espace produit (studio, bibliothèque, performance, facturation, réglages)
├── checkout.html              → tunnel de paiement : offre → carte → 3-D Secure → confirmation
├── admin.html                 → back-office / pilotage : MRR, churn, LTV, cohortes, simulateur
├── login.html                 → inscription / connexion (OAuth simulé, force du mot de passe, CGU)
├── server/                    → backend Express : auth + base, Stripe, génération vidéo IA
├── css/  base.css · landing.css · app.css · checkout.css
├── js/   ui.js · i18n.js · api.js · landing.js · app.js · checkout.js · admin.js
├── build.py                   → génère les versions 1 fichier
├── index.standalone.html      → landing, tout inclus (CSS+JS inline) ← à prévisualiser / déployer
├── app.standalone.html        → app, tout inclus
├── checkout.standalone.html   → paiement, tout inclus
└── admin.standalone.html      → back-office, tout inclus
```

## Voir le site

- **Version multi-fichiers** (celle à éditer) : ouvre `index.html`.
- **Version 1 fichier** (celle qui s'affiche dans l'aperçu Arena / qui s'envoie par mail) :
  `index.standalone.html` et `app.standalone.html`.
- Après chaque modification des fichiers sources : `python3 build.py` pour régénérer les `.standalone.html`.

## Ce qui est fonctionnel

**Landing** (`index.html`)
- Hero avec maquette de studio animée (scènes qui défilent, timeline, cartes flottantes)
- Sections produit, workflow, galerie de styles, calculateur de revenus **interactif**
- Tarifs avec bascule mensuel / annuel (−20 %), tarif, FAQ en accordéon, menu mobile, animations au scroll

**Espace produit** (`app.html`)
- Studio : brief, presets, 6 directions artistiques, formats 9:16 / 1:1 / 16:9, durées 8→60 s, voix off,
  coût en crédits calculé selon la durée
- Génération **simulée** : overlay avec étapes (script → storyboard → plans → voix), barre de progression,
  puis lecture d'un aperçu réellement rendu en `<canvas>` (halos, reliefs, particules, grain, sous-titres, waveform)
- Décrément des crédits, ajout de la vidéo dans la bibliothèque
- Bibliothèque avec vignettes générées, recherche, rechargement d'une vidéo dans le studio
- Templates, Performance (graphique canvas + tableau), Abonnement (crédits, carte, factures, affiliation 30 %), Paramètres
- Responsive desktop / tablette / mobile, raccourci `Espace` = play/pause

**Checkout** (`checkout.html?plan=creator|studio&cycle=month|year&promo=LUMEO20`)
- Étape 1 : choix de l'offre + bascule mensuel/annuel (−20 %) + add-on 100 crédits
- Coordonnées de facturation (e-mail et code postal validés)
- Étape 2 : carte / SEPA / PayPal — numéro validé par l'algorithme de **Luhn**, détection de marque
  (Visa / Mastercard / Amex), expiration et CVC contrôlés, champs en rouge + messages d'erreur
- Code promo **LUMEO20** (−20 % sur le premier paiement), totaux HT / TVA 20 % / TTC recalculés en direct
- Simulation d'autorisation Stripe puis **3-D Secure** (code démo `123456`), annulable
- Étape 3 : confirmation animée (confettis), référence de paiement, reçu récapitulatif
- Les crédits sont **persistés dans `localStorage`** → le studio (`app.html`) affiche le nouveau solde,
  le nouveau quota, et le plan actif (« Plan Studio · mensuel »)
- La bascule mensuel/annuel de la landing transmet le cycle choisi au checkout
- Les boutons « Recharger / changer de plan », « Passer à Studio » et « Acheter le pack » de l'app y mènent

## Réseaux sociaux & publications (`Publications` dans l'espace produit)

- Comptes **TikTok / Instagram Reels / YouTube Shorts** : états connecté / non connecté, bouton qui bascule
- Modale de publication : vidéo choisie (vignette + format), comptes de destination (ceux non connectés sont
  désactivés), créneau (*maintenant / ce soir 19 h / demain 12 h*), légende auto-générée
- File de publication (planifier, publier tout de suite, retirer), historique avec vues et statut,
  calendrier du mois avec les jours planifiés, meilleurs créneaux par réseau
- Le bouton **↗ Publier** du studio ouvre directement cette vue

### Brancher les vraies API (résumé)
| Réseau | API | Ce qu'il faut |
|---|---|---|
| TikTok | Content Posting API | app approuvée, OAuth (`video.publish`), upload direct |
| Instagram / Reels | Meta Graph API (`instagram_content_publish`) | compte pro, app Meta en revue, URL publique de la vidéo |
| YouTube Shorts | YouTube Data API v3 (`videos.insert`) | OAuth Google, quota 10 000 unités/jour |
| Planification | ton backend (cron) | stocker les posts en base, exécuter à l'heure prévue |

Important : les uploads doivent passer par **ton serveur**, jamais depuis le navigateur avec un token exposé,
et chaque plateforme impose une **revue d'application** (compte souvent 1 à 4 semaines).

## Comptes & accès (`login.html`)

- Onglets **Créer un compte / Se connecter**, OAuth Google & Apple (simulés en démo)
- Validation e-mail, **jauge de force du mot de passe**, confirmation, case CGU obligatoire
- Messages d'erreur explicites (mauvais mot de passe, e-mail déjà pris, mot de passe trop faible)
- **Garde d'accès** : `app.html` et `checkout.html` redirigent vers `login.html` sans session
- Nouveau compte = plan **Starter, 3 crédits** ; le checkout est pré-rempli avec l'e-mail et le nom
- Menu utilisateur dans la sidebar (initiales, plan, accès admin, déconnexion)
- Avec le serveur lancé : vraie inscription (scrypt + session en base). Sans serveur : session locale simulée.
- **Vérification d'e-mail** : lien signé 24 h envoyé à l'inscription, bandeau de rappel dans le studio + renvoi
- **Mot de passe oublié** : lien à usage unique de 2 h, réinitialisation + déconnexion de toutes les sessions
- Sans clé Resend, les mails s'affichent dans la console du serveur (`data/mail.log`) : les liens sont cliquables.

## Admin / Revenus (`admin.html`)

- KPI : **MRR**, ARR, churn mensuel, LTV / CAC avec sparklines
- Revenu récurrent empilé (abonnements / affiliation / packs) sur 3, 6 ou 12 mois
- **Tunnel de conversion** complet (visiteurs → inscriptions → première vidéo → payant)
- Répartition des plans, **unit economics** (marge brute, durée de vie, retour sur CAC)
- **Cohortes de rétention** en heatmap
- Derniers mouvements (nouvel abonnement, upgrade, échec de prélèvement, résiliation)
- **Simulateur de croissance** : acquisition, churn et prix → MRR/ARR à 12 mois
- Export **CSV** des données affichées, lien « Admin · Revenus » dans la sidebar du studio

## Brancher le vrai backend (`server/`)

```bash
cd server && npm install && npm run dev   # http://localhost:8787
```
- **Aucune clé nécessaire, et même de vraies vidéos** : `AI_MODE=free` (par défaut) génère
  script + images IA (Pollinations) puis monte un vrai MP4 vertical avec FFmpeg — voir
  `server/README.md` § « mode gratuit ». Sans serveur, tout reste simulé côté navigateur.
- Stripe et la voix off restent en **mode mock** sans clé.
- Le front détecte l'API (`js/api.js`) : le badge du studio passe de « Mode démo local » à **« API connectée »**,
  le paiement délègue alors à `POST /api/stripe/checkout`, et la génération lance un vrai job
  (`/api/video/generate` + polling `/api/video/:id`).
- Sans serveur (fichier ouvert en local), tout retombe proprement sur la simulation.
- **Auth + base** incluses : `POST /api/auth/register|login|logout`, sessions en base,
  mots de passe scrypt ; base **Postgres/Supabase** si `DATABASE_URL`, sinon SQLite (Node ≥ 22), sinon JSON.
- **Playground API** : <http://localhost:8787/api.html> — les 19 routes testables au clic depuis le navigateur
  (corps JSON préremplis, jeton capté au login, réponse colorée + équivalent curl). Compte de démo
  `camille@studio9.fr` / `lumeo1234` créé automatiquement au premier démarrage.
- **CORS** configurable pour appeler l'API depuis un autre domaine : `CORS_ORIGIN` dans `.env`.
- Détails, contrats, codes d'erreur, coûts réels, sécurité et checklist de production : **`server/README.md`**.

## Bilingue FR / EN

- Sélecteur **FR | EN** dans la nav de la landing, la sidebar du studio et l'en-tête du checkout
- Le choix est mémorisé (`localStorage.lumeo_lang`) et s'applique aux trois pages
- Moteur maison (`js/i18n.js`) : dictionnaire FR → EN + `MutationObserver`, donc le contenu **généré
  dynamiquement** (bibliothèque, file de publication, toasts, étapes de rendu, récap de paiement) est traduit aussi
- Les prix, libellés « / mois », totaux et TVA sont recalculés dans la bonne langue
- Pour ajouter une langue : dupliquer un bloc `add({...})` dans `js/i18n.js` (ex. `es`) et ajouter le bouton dans
  les `.lang-toggle`

### Passer du faux paiement au vrai Stripe
1. Remplace `pay()` / `finishPayment()` dans `js/checkout.js` par un `POST` vers ton backend.
2. Backend : `stripe.checkout.sessions.create({ mode: 'subscription', line_items, success_url, cancel_url })`
   → redirige sur `session.url` (ou utilise Stripe Elements + Payment Intents pour rester sur ta page).
3. Le **webhook** `checkout.session.completed` (ou `invoice.paid`) est la seule source de vérité :
   c'est lui qui crédite le compte en base — jamais le retour navigateur.
4. TVA : active Stripe Tax (TVA 20 % FR, autoliquidation UE pour les assujettis avec n° de TVA intracom).
5. Mode test d'abord avec la carte `4242 4242 4242 4242`, puis passage en production.

## Brancher une vraie IA (quand tu voudras)

Le point d'entrée est unique : `generate()` dans `js/app.js` (simulation + `finish()`).
Pour du réel, remplace la simulation par un appel à ton backend :

1. **Modèle vidéo** : fal.ai (Kling, Veo, Wan), Replicate, Runway API, Luma. Compte ~0,10 € – 0,60 €
   par clip de 5 s selon le modèle et la résolution.
2. **Script** : un LLM (Claude, GPT, Mistral) avec un prompt système « copywriter pub, hook 3 s, preuve, CTA ».
3. **Voix off** : ElevenLabs / OpenAI TTS / Azure Speech (fr-FR, multilingue).
4. **Assemblage** : FFmpeg côté serveur (concat, sous-titres `.ass`, ducking musique) ou un service type Shotstack.
5. **Paiement** : Stripe Checkout + webhook → écrire les crédits en base (Supabase/Firebase suffit au début).
   Ne JAMAIS appeler une API IA payante depuis le navigateur : clé côté serveur uniquement.

Une fonction `generate()` bien isolée = tu peux garder toute l'UI et ne changer que la couche métier.

## Déploiement

- **Netlify / Vercel / Cloudflare Pages** : glisse le dossier, c'est en ligne.
- **o2switch / OVH / Ionos** : upload FTP des 2 `.html` + dossiers `css/` et `js/`.
- Domaine : `lumeo.fr` / `.ai` / `.studio` — vérifie la disponibilité et la marque avant de communiquer.

## À personnaliser avant de publier

| Élément | Où |
|---|---|
| Nom, logo, couleurs | `css/base.css` (`:root`), `.brand` dans les deux HTML |
| Prix, plans, limites | section `#tarifs` de `index.html` + `js/app.js` (coûts en crédits) |
| Faux témoignages / logos clients | **à remplacer par de vrais avis** — sinon retirer la section (obligation légale) |
| Mentions légales, CGU, RGPD | liens du footer (à rédiger / faire rédiger) |
| Tarifs réels encaissés | brancher Stripe avant toute mise en production |

> ⚠️ Les témoignages, chiffres de performance et logos de marques présents dans la démo sont **fictifs** :
> ils servent à montrer le design. Ne les publie pas tels quels en production (pratique commerciale trompeuse).
