# Mise en ligne sur Render — pas à pas

Durée réelle : **20 à 30 minutes**, hors propagation du domaine.
Coût : **~8 $/mois** (service 7 $ + disque 5 Go).

---

## Avant de commencer : ce qu'il faut avoir sous la main

| Élément | Où le trouver | Obligatoire |
|---|---|---|
| Compte GitHub | github.com | oui |
| Compte Render | render.com (connexion via GitHub) | oui |
| `FAL_KEY` | fal.ai/dashboard/keys — format `id:secret`, 72 car. | oui pour la vidéo IA |
| `OPENAI_API_KEY` | platform.openai.com | recommandé |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | dashboard.stripe.com | oui pour encaisser |
| `RESEND_API_KEY` | resend.com | oui pour les e-mails de vérification |
| Le domaine acheté | Amen / Infomaniak | recommandé |

---

## Étape 1 — Pousser le code sur GitHub (5 min)

Le dépôt Git local est déjà initialisé et commité (`/home/user/lumeo`).

1. Crée un dépôt **privé** sur github.com, nommé `elielumeocreation`, **sans** README
   ni .gitignore (ils existent déjà).
2. Depuis le dossier `lumeo/`, pousse :

```bash
git remote add origin https://github.com/<ton-compte>/elielumeocreation.git
git branch -M main
git push -u origin main
```

✔ **Vérification** : sur GitHub, tu vois `index.html`, `server/`, `render.yaml`…
et **aucun fichier `.env`** (il est dans `.gitignore` — les clés ne partent jamais).

> ⚠️ Si `server/.env` apparaît dans le dépôt, supprime-le immédiatement et change toutes
> tes clés : elles seraient publiques.

---

## Étape 2 — Créer le service sur Render (10 min)

1. render.com → **New → Blueprint** → autorise GitHub → choisis ton dépôt.
2. Render lit `render.yaml` et propose : un service web Docker + un disque de 5 Go monté
   sur `/app/server/data`.
3. Clique **Apply**. Le premier build prend 4 à 6 minutes (installation de FFmpeg).
4. Le build échouera ou démarrera en mode dégradé : c'est normal, les variables manquent.
   Passe à l'étape 3 **sans supprimer le service**.

✔ **Vérification** : dans les logs, tu vois `Elie Lumeo Creation server → http://localhost:8080`
puis `Your service is live 🎉`.

---

## Étape 3 — Renseigner les variables (5 min)

Render → ton service → **Environment**. Copie ces valeurs :

| Variable | Valeur exacte |
|---|---|
| `PUBLIC_URL` | `https://elielumeocreation.com` (ou l'URL `.onrender.com` en attendant) |
| `ADMIN_EMAILS` | ton e-mail — celui qui aura accès à `/admin.html` |
| `AI_MODE` | `paid` (déjà dans le blueprint) |
| `FAL_KEY` | la clé fal complète |
| `OPENAI_API_KEY` | la clé OpenAI |
| `STRIPE_SECRET_KEY` | `sk_test_…` puis `sk_live_…` |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` |
| `RESEND_API_KEY` | `re_…` |
| `MAIL_FROM` | `Elie Lumeo Creation <hello@elielumeocreation.com>` |
| `DATABASE_URL` | **laisser vide** — la base JSON vit sur le disque persistant |

Clique **Save Changes** → Render redéploie automatiquement.

✔ **Vérification** : ouvre `https://<ton-service>.onrender.com/api/health` →
`{"ok":true,...}`. Puis l'accueil s'affiche.

---

## Étape 4 — Brancher le domaine (10 min + attente)

1. Render → **Settings → Custom Domains** → ajoute `elielumeocreation.com`
   puis `www.elielumeocreation.com`.
2. Render affiche **deux enregistrements DNS** à créer. Note-les exactement.
3. Chez ton registrar (Amen/Infomaniak) → **Zone DNS** :
   - un **CNAME** `www` → la valeur Render
   - un **A** (ou ALIAS) sur la racine `@` → l'IP Render
4. Attends la propagation (5 min à quelques heures). Render émet le certificat HTTPS
   automatiquement (Let's Encrypt).

✔ **Vérification** : `https://elielumeocreation.com/api/health` répond, avec le cadenas.

---

## Étape 5 — Les e-mails (15 min)

Sans cette étape, **les clients ne reçoivent pas l'e-mail de vérification et ne peuvent
pas activer leur compte** — donc ils ne paient pas.

1. resend.com → **Domains → Add Domain** → `elielumeocreation.com`
2. Resend fournit 2 à 3 enregistrements (**SPF**, **DKIM**, parfois **DMARC**).
   Recopie-les chez ton registrar.
3. Attends le statut **Verified** (souvent < 1 h).
4. **API Keys** → crée une clé `re_…` → colle dans `RESEND_API_KEY` sur Render.

✔ **Vérification** : inscris-toi avec une vraie adresse et reçois l'e-mail **dans la boîte
de réception**, pas dans les spams.

---

## Étape 6 — Le webhook Stripe (5 min)

1. dashboard.stripe.com → **Développeurs → Webhooks → Ajouter un endpoint**
2. URL : `https://elielumeocreation.com/api/stripe/webhook`
3. Événements à cocher :
   `checkout.session.completed`, `customer.subscription.created`,
   `customer.subscription.updated`, `customer.subscription.deleted`,
   `invoice.paid`, `invoice.payment_failed`
4. Copie le **secret de signature** `whsec_…` → `STRIPE_WEBHOOK_SECRET` sur Render.

✔ **Vérification** : depuis Stripe, clique **Send test webhook** → réponse **200**.

---

## Étape 7 — Le test de bout en bout (15 min)

À faire **depuis un téléphone en 4G**, jamais en admin, jamais en local.

1. Ouvre le site, crée un compte avec une vraie adresse e-mail.
2. Reçois et clique le lien de vérification.
3. Génère une vidéo → **regarde-la en entier**. Est-ce que tu paierais 29 € pour ça ?
4. Paie avec une vraie carte (ou `4242 4242 4242 4242` en mode test Stripe).
5. Vérifie les trois choses suivantes :

| À vérifier | Où |
|---|---|
| Le paiement apparaît | dashboard.stripe.com → Paiements |
| Les crédits arrivent dans le studio | app.html → compteur de crédits |
| Le back-office affiche 29 € en réel | admin.html → source « Stripe », **pas** « Démo (mock) » |

✔ **C'est bon quand** le back-office affiche un MRR de 29 € avec la mention « Stripe ».

---

## Le contrôle automatique (30 secondes)

Après chaque déploiement, lance :

```bash
cd server && node check-deploy.js https://elielumeocreation.com
```

Il vérifie 16 points sans rien modifier et sans consommer de crédit : pages, API, sécurité
(fuites de fichiers), protections d'accès, et l'état réel de fal/Stripe/OpenAI. Il sort en
code 1 si un point critique échoue.

Exemple de sortie sur l'environnement local :

```
✔ Page d’accueil — 200 en 50 ms
✔ API /api/health — ia=paid
✔ Moteur vidéo — fal.ai actif
⚠ Paiement — Stripe en mode mock — aucun encaissement possible
✔ Sécurité — base de données et code source inaccessibles
✔ API admin protégée — HTTP 401 sans jeton
```

---

## Contrôle de sécurité manuel (2 min)

Ces URL doivent **toutes** répondre `404` en production. Si l'une répond `200`, le site
expose tes données : coupe le service et signale-le immédiatement.

```bash
for U in /server/data/db.json /server/server.js /server/.env /server/package.json; do
  printf "%-26s → " "$U"; curl -s -o /dev/null -w "%{http_code}\n" "https://elielumeocreation.com$U"
done
```

| Réponse attendue | Signification |
|---|---|
| `404` partout | ✔ correct |
| `200` sur `db.json` | **toute la base clients est téléchargeable** — critique |

---

## Si ça casse : les 5 pannes les plus probables

| Symptôme | Cause | Solution |
|---|---|---|
| Le service redémarre pendant un rendu | FFmpeg manque de RAM sur le plan starter | passer au plan **standard** (25 $) |
| `403 Exhausted balance` | solde fal à zéro | recharger sur fal.ai/dashboard/billing |
| Accueil OK mais `502` sur un rendu | le disque n'est pas monté | vérifier que le mount path est bien `/app/server/data` |
| E-mails en spam | SPF/DKIM non validés | refaire l'étape 5 |
| Paiement encaissé mais aucun crédit | webhook pas configuré | refaire l'étape 6 |

**Logs en direct** : Render → ton service → **Logs**. Tout ce qui compte y est écrit :
`[fal]`, `[llm]`, `[stripe]`, `[free]`.

---

## Après la mise en ligne

- Les vidéos sont stockées sur le disque de 5 Go. À ~8 Mo par vidéo, compte **600 rendus**
  avant saturation — surveille, et purge les plus anciens.
- La base est un fichier JSON sur ce même disque : elle survit aux redéploiements, mais
  elle ne survit **pas** à une suppression du service. Fais un export régulier
  (`admin.html` → Export CSV) et migre vers Postgres quand tu dépasses ~500 comptes.
- `SEED_DEMO=0` est déjà positionné : aucun compte de démonstration n'est créé en prod.

---

## Paiement : ce qui a été ajouté (décembre 2026)

Le tunnel de paiement a été revu pour supprimer les causes d'échec réelles.

**1. Payer sans créer de compte.** `checkout.html` n'est plus réservé aux
utilisateurs connectés. Le webhook Stripe crée le compte à partir de l'e-mail
saisi chez Stripe, crédite les crédits, et envoie un lien de définition de mot
de passe (via Resend).

**2. Aucune donnée de carte ne transite par le site.** Les champs carte/IBAN ne
sont plus affichés : le bouton « Payer » redirige vers la page Stripe hébergée.
En mode aperçu local (sans serveur), un panneau de démonstration s'affiche avec
un avertissement explicite.

**3. Le reçu dit la vérité.** Au retour de Stripe, le site interroge
`GET /api/stripe/session/:id` : si Stripe n'a pas encaissé (`payment_status`
≠ `paid`), l'écran de succès n'est **pas** affiché. Plus de « paiement confirmé »
sur un paiement en attente.

**4. Paiement orphelin tracé.** Une session payée sans e-mail ni compte est
enregistrée en base avec `status = 'orphan'` et une ligne dans les logs — plus
d'argent encaissé dans le vide sans trace.

**5. Prix nets, sans TVA.** Franchise en base (art. 293 B du CGI) : la ligne TVA
affiche « TVA non applicable » et le total est le prix net. Aucun « TTC ».

### Ce qu'il te reste à faire côté Stripe

| Étape | Où | Valeur |
|---|---|---|
| Clé secrète | Stripe → Developers → API keys | `sk_test_…` (puis `sk_live_…` après vérification d'identité) |
| Webhook | Stripe → Developers → Webhooks → Add endpoint | URL : `https://elielumeocreation.com/api/stripe/webhook` |
| Événements à cocher | sur ce webhook | `checkout.session.completed`, `invoice.paid`, `customer.subscription.deleted` |
| Secret de signature | affiché après création du webhook | `whsec_…` → variable `STRIPE_WEBHOOK_SECRET` |

Sans le webhook, l'argent est encaissé mais **aucun crédit n'est livré** : c'est
la variable la plus importante du projet.

### Test de bout en bout, sans argent réel

```bash
cd server
STRIPE_SECRET_KEY=sk_test_… STRIPE_WEBHOOK_SECRET=whsec_… npm run stripe:test
```

7 scénarios signés HMAC : checkout, rejeu (idempotence), première facture,
renouvellement, client inconnu, résiliation, signature invalide.
