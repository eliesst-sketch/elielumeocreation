# Mise en ligne — la marche à suivre, dans l'ordre

Chaque étape indique **ce que tu fais**, **combien ça coûte** et **comment vérifier que
c'est fait**. Ne passe pas à l'étape suivante avant d'avoir coché la vérification :
c'est presque toujours l'étape non vérifiée qui provoque le problème suivant.

Durée totale réaliste : **une demi-journée** (hors propagation DNS).

---

## Étape 0 — Trancher le nom (5 minutes, 0 €)

Ton site s'appelle **Elie Lumeo Creation**, ton domaine **elielumeocreation.com**. Choisis :

- **A** — le site devient « Elie Elie Lumeo Creation Creation »
- **B** — la marque reste « Elie Lumeo Creation », Elie Elie Lumeo Creation Creation est le nom de l'entreprise

Réponds-moi A ou B : je renomme partout (landing, studio, e-mails, mentions légales) et
je régénère le site. **Fais-le avant d'acheter le domaine**, ça évite d'imprimer deux fois
le même nom.

✔ Vérification : une seule marque visible sur la page d'accueil.

---

## Étape 1 — Acheter le domaine (~13 €/an)

1. Va chez **OVH**, **Gandi** ou **Infomaniak**.
2. Cherche `elielumeocreation.com` (vérifié libre le 5/12/2026) et prends-le.
3. Prends aussi `elielumeocreation.fr` si tu veux protéger la marque (~12 €/an).
4. **Regarde le prix de renouvellement**, pas l'offre de la 1ʳᵉ année.
5. Refuse les options payantes proposées au passage (protection WHOIS payante, e-mail
   pro, site vitrine) : tu n'en as pas besoin aujourd'hui.

✔ Vérification : tu reçois un e-mail de confirmation, et le domaine apparaît dans ton
espace client.

---

## Étape 2 — Créditer fal.ai (10 $, ~9 €)

1. Va sur `fal.ai/dashboard/billing`.
2. Ajoute **10 $** de crédit (carte bancaire).
3. Ne touche à rien d'autre.

✔ Vérification : je lance un rendu test et il sort en vraie vidéo IA, plus en mode secours.

> 10 $ représentent environ 27 vidéos de 8 secondes. C'est assez pour tes 3 premiers
> tests et tes premières démos client. Ne recharge pas plus avant d'avoir vu la qualité.

---

## Étape 3 — Créditer OpenAI (optionnel, 5 $)

Sans crédit, le site fonctionne : les scripts viennent d'un texte de secours correct mais
génériques. Avec 5 $ (`platform.openai.com/settings/organization/billing`), les scripts
sont écrits sur mesure pour chaque client — c'est ce que tu vends.

✔ Vérification : je relance un rendu, le script change selon le prompt.

---

## Étape 4 — Créer le compte Stripe et prendre les clés (0 €)

1. `dashboard.stripe.com` → crée le compte (ou connecte-toi), en **mode test** d'abord.
2. **Développeurs → Clés API** : copie la *clé secrète* `sk_test_…`.
3. **Développeurs → Webhooks → Ajouter un endpoint** :
   - URL : `https://elielumeocreation.com/api/stripe/webhook`
   - Événements : `checkout.session.completed`, `customer.subscription.created`,
     `customer.subscription.updated`, `customer.subscription.deleted`,
     `invoice.paid`, `invoice.payment_failed`
4. Copie le *secret de signature* `whsec_…`.

Envoie-moi les deux clés **dans le chat** (je les écris dans `server/.env`, jamais
affichées ensuite) — ou colle-les toi-même dans le dashboard Render si tu préfères.

✔ Vérification : le serveur démarre sans l'avertissement `STRIPE_SECRET_KEY`, et le
preflight (`npm run preflight`) passe au vert.

> Le compte Stripe en mode réel demande une pièce d'identité et un IBAN : compte 1 à 2
> jours de validation avant le premier encaissement. Fais-le maintenant, pas le jour de
> ton lancement.

---

## Étape 5 — Mettre le code en ligne (≈ 8 €/mois)

### 5a. Pousser le code sur GitHub
1. Crée un compte GitHub si besoin, puis un dépôt **privé** nommé `elielumeocreation`.
2. Envoie-moi le dépôt (ou fais-le toi) : le dossier `lumeo/` est prêt à être poussé.
   ⚠ `server/.env` est exclu automatiquement — **ne le mets jamais** dans le dépôt.

### 5b. Déployer sur Render
1. `render.com` → **New → Blueprint** → sélectionne le dépôt.
2. Render lit `render.yaml` et propose un service web + un disque de 5 Go.
3. Renseigne les variables marquées `sync: false` :

| Variable | Valeur |
|---|---|
| `PUBLIC_URL` | `https://elielumeocreation.com` |
| `ADMIN_EMAILS` | ton e-mail (accès back-office) |
| `FAL_KEY` | la clé fal.ai |
| `OPENAI_API_KEY` | la clé OpenAI |
| `STRIPE_SECRET_KEY` | `sk_live_…` (ou `sk_test_…` pour tester) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` |
| `AI_MODE` | `paid` |
| `RESEND_API_KEY` | à créer en étape 6 |
| `DATABASE_URL` | laisser vide au début (voir étape 7) |

4. **Create** → le déploiement prend 3 à 5 minutes.

✔ Vérification : `https://<ton-service>.onrender.com/api/health` répond
`{"ok":true,...}`.

---

## Étape 6 — Brancher le domaine sur Render (10 minutes)

1. Render → ton service → **Settings → Custom Domains** → ajoute
   `elielumeocreation.com` puis `www.elielumeocreation.com`.
2. Render affiche **exactement** deux enregistrements DNS à créer.
3. Retourne chez OVH/Gandi → **Zone DNS** → crée les enregistrements indiqués
   (un `CNAME` pour `www`, un `A`/`ALIAS` pour la racine).
4. Attends la propagation (5 minutes à quelques heures).

✔ Vérification : `https://elielumeocreation.com/api/health` répond, avec un cadenas.

---

## Étape 7 — Les e-mails (SPF + DKIM) (20 minutes)

Sans ça, les e-mails de vérification partent en spam et **les clients ne peuvent pas
activer leur compte** — donc ils ne paient pas.

1. `resend.com` → crée un compte, ajoute le domaine `elielumeocreation.com`.
2. Resend donne 2 à 3 enregistrements DNS (**SPF**, **DKIM**, parfois **DMARC**) :
   recopie-les chez OVH/Gandi, exactement comme fournis.
3. Attends la validation (souvent < 1 h), puis crée une clé API `re_…`.
4. Renseigne `RESEND_API_KEY` et `MAIL_FROM` sur Render, puis redéploie.

✔ Vérification : crée un compte de test avec une vraie adresse et reçois l'e-mail de
vérification **dans la boîte de réception**, pas dans les spams.

---

## Étape 8 — La base de données (7 $/mois)

La base locale actuelle est un fichier JSON : au premier redéploiement, **tous les
comptes et paiements sont perdus**.

1. Render → **New → Postgres** → plan le moins cher.
2. Copie l'**Internal Database URL**.
3. Colle-la dans `DATABASE_URL` sur le service web, redéploie.

✔ Vérification : crée un compte, force un redéploiement, reconnecte-toi : le compte est
toujours là.

---

## Étape 9 — Le test de bout en bout (30 minutes) — **ne saute pas cette étape**

C'est le seul moment où tu sais si le site gagne de l'argent ou pas.

1. Depuis un téléphone, en 4G (pas en wifi, pas en admin) :
   ouvre `https://elielumeocreation.com`
2. Crée un compte avec une adresse e-mail réelle → vérifie l'e-mail.
3. Génère une vidéo → **regarde-la en entier**. Est-ce que tu paierais 29 € pour ça ?
4. Passe au paiement → utilise une vraie carte, paie **29 €** (en mode test d'abord).
5. Vérifie que :
   - le paiement apparaît dans Stripe,
   - les crédits arrivent dans le studio,
   - le back-office `/admin.html` affiche bien les 29 € et le nombre d'abonnés.

✔ Vérification : le back-office « Revenus » affiche un MRR de 29 € **en données réelles**
(ligne « Source » = Stripe, pas « Démo (mock) »).

**Si l'étape 3 te déçoit** : arrête-toi. Tu viens d'économiser des semaines. La qualité
du rendu est le seul point qui ne se corrige pas avec de la publicité.

---

## Étape 10 — Les 20 conversations (gratuit, et c'est l'étape décisive)

1. Liste 20 agences, freelances marketing ou e-commerçants de ta région.
2. Écris-leur un message court : *« Je lance un studio qui produit une vidéo pub verticale
   en 2 minutes. Je vous en offre une pour un de vos clients, sans engagement — en échange
   d'un avis honnête. »*
3. Livre la vidéo. Note leurs objections : c'est ta feuille de route produit.
4. À la 3ᵉ personne intéressée, facture 29 €.

✔ Vérification : **un premier paiement d'un inconnu**. C'est le seul signal qui compte.

---

## Ce qu'il ne faut pas faire maintenant

| Tentation | Pourquoi c'est une erreur aujourd'hui |
|---|---|
| Ajouter des fonctionnalités | Personne n'a encore utilisé celles qui existent |
| Acheter de la pub Meta/TikTok | Tu paierais pour découvrir que ton offre ne convient pas |
| Passer au plan Render à 25 $ | Inutile avant d'avoir 20 rendus simultanés |
| Recruter un designer / une agence | Le site est lisible et cohérent ; le problème est ailleurs |
| Recharger fal.ai de 100 $ | Commence par 10 $ et juge la qualité |

---

## Récapitulatif du budget réel

| Poste | Montant |
|---|---|
| Domaine | ~13 €/an |
| Hébergement Render | ~8 €/mois |
| Base Postgres | ~7 €/mois |
| fal.ai | 10 $ de départ |
| OpenAI | 5 $ de départ |
| **Total pour être en ligne et encaisser** | **≈ 40 € le premier mois** |

Et le seuil de rentabilité reste à **1 abonné Creator**.


---

# État final du site (6 décembre 2026) — ce qui est fait, ce qui manque

## Le code est terminé

| Domaine | État |
|---|---|
| Landing, studio, checkout, login, admin | ✅ complets et responsives |
| Génération vidéo (script → voix → plans → montage) | ✅ 3 pipelines : fal.ai payant, gratuit (Pollinations+FFmpeg), secours automatique |
| Paiement Stripe (abonnements + packs + webhook) | ✅ codé, testé en mode mock |
| Back-office (MRR, ARR, churn, cohortes, unit economics) | ✅ branché sur la base réelle, plus aucun chiffre inventé |
| Pages légales (mentions, CGV, confidentialité) | ✅ rédigées avec ton SIREN, TVA franchise en base, médiateur CM2C |
| Liens morts | ✅ aucun (vérifié par script) |
| Erreurs JavaScript | ✅ 0 sur tous les parcours testés |
| Dépôt Git + .gitignore (clés jamais versionnées) | ✅ prêt à pousser |
| Dockerfile / render.yaml / fly.toml | ✅ prêts |

## Ce qui manque — et qui n'est plus du code

### 1. Une clé fal.ai valide — cause n°1 de l'absence de vidéo
Trois clés ont été refusées en `401`. Format attendu : `key_id:key_secret`, ~72 caractères,
avec un `:`. La clé `fal_sk_…` de 39 caractères sans `:` est incomplète ou révoquée.

### 2. Du crédit chez les fournisseurs
- **fal.ai** : ~10 $ (le solde était à « Exhausted balance » lors du dernier test réussi)
- **OpenAI** : ~5 $ (les scripts tombent sinon sur le texte de secours)

### 3. Stripe en réel
`STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET` sont vides → aucun encaissement possible,
tout achat est enregistré en « Démo (mock) ». Compte 1 à 2 jours de validation d'identité.

### 4. Un hébergement
Le site tourne uniquement sur une machine de test. Render, ~8 €/mois, `render.yaml` prêt.

### 5. Un domaine + une boîte mail
`elielumeocreation.com` était libre au dernier contrôle. Nécessaire aussi pour les e-mails
de vérification (SPF/DKIM via Resend), sans quoi les comptes ne s'activent pas.

### 6. Une base Postgres
La base actuelle est un fichier JSON local : au premier redéploiement, comptes et paiements
sont perdus. ~7 €/mois.

### 7. Trois décisions administratives
- Adhésion au médiateur **CM2C** (~30 €/an) — les CGV le désignent déjà
- Création de la boîte **hello@elielumeocreation.com**
- Déclaration du vrai code d'activité (**62.01Z** ou **73.11Z**) au guichet unique INPI

## Résumé en une ligne

**Le site est fini. Il manque 40 € de services et une clé correcte pour qu'il produise et
encaisse réellement.** Tout le reste est fait, testé et versionné.
