# Plan d'intégration Stripe — elielumeocreation.com

> Rédigé après audit du code réel (7 décembre 2026). Aucun chiffre inventé :
> ce qui n'est pas implémenté est marqué **absent**.

---

## 1. Ce que l'audit dit, honnêtement

| Produit demandé | Présent dans le code ? | Détail |
|---|---|---|
| **Payments** | ✅ oui | `POST /api/stripe/pay` → Checkout Session hébergée (mode `payment` et `subscription`) |
| **Billing** | ✅ partiellement | abonnements via Checkout + `POST /api/stripe/portal` (portail client) + `POST /api/stripe/cancel` |
| **Connect** | ❌ **absent** | aucune trace de `stripe.accounts`, `accountLinks` ni `transfers` |
| **Invoicing** | ❌ absent | Stripe émet ses propres reçus ; pas d'`invoiceItems` ni de facture PDF maison |
| **Tax** | ❌ **ne pas activer** | franchise en base, art. 293 B du CGI — aucune TVA à collecter |

**Verdict :** l'intégration Payments + Billing est faite et testée
(7 scénarios de webhook signés HMAC). Les trois autres produits demandés ne
correspondent **pas** à ton modèle économique. Détail plus bas.

**Version d'API SDK installée** : `stripe@16.9.0`, `apiVersion: '2024-06-20'`.

---

## 2. Le plan, par ordre de valeur

### Étape 1 — Stabiliser ce qui existe (priorité absolue)

Rien ne sert d'ajouter des produits Stripe tant que l'encaissement n'a pas été
vérifié sur un vrai compte.

| # | Action | Pourquoi |
|---|---|---|
| 1.1 | Créer le compte Stripe (voir `STRIPE.md`) | sans lui : mode mock, zéro encaissement |
| 1.2 | Poser `STRIPE_SECRET_KEY` (`sk_test_…`) dans Render | bascule le site en paiement réel (test) |
| 1.3 | Créer le webhook + `STRIPE_WEBHOOK_SECRET` | **sans lui, le client paie et ne reçoit rien** |
| 1.4 | Paiement de bout en bout avec `4242 4242 4242 4242` | valide les 6 routes et les 3 événements |
| 1.5 | Vérifier la livraison des crédits dans le back-office | c'est la seule chose que le client voit |

**Critère de réussite** : un paiement test augmente les crédits du compte, et
l'événement apparaît en `200` dans Stripe → Développeurs → Webhooks.

### Étape 2 — Abonnements : ce qui manque encore

| Manque | Impact client | Correctif |
|---|---|---|
| Aucun e-mail de confirmation d'achat | le client paie sans reçu | **à faire côté Stripe** : Paramètres → E-mails clients → reçus automatiques (aucun code) |
| Pas de gestion des échecs de paiement | abonnement impayé → crédits conservés | écouter `invoice.payment_failed` → passer `subscriptions_status = 'past_due'` et bloquer les rendus |
| Pas de relance avant échéance | surprise au prélèvement | `invoice.upcoming` → e-mail J-7 |
| Aucun historique de factures côté client | demande de justificatif | ✅ **fait** : bouton « Gérer ma carte et mes factures » dans `app.html` → portail Stripe hébergé |

### Étape 3 — Ce qu'il ne faut PAS faire

**Tax — ne l'active pas.** Tu es en franchise en base (art. 293 B du CGI). Stripe
Tax collecte de la TVA : activé, il te ferait facturer une taxe que tu n'as pas
le droit de percevoir, et tes factures deviendraient fausses. Ton site affiche
déjà « TVA non applicable — art. 293 B du CGI ».

**Connect — ne l'active pas.** Connect sert à encaisser **pour le compte de
tiers** (marketplace, plateforme de vente). Tu vends tes propres vidéos : il n'y
a aucun tiers à payer. L'activer ajoute des obligations KYC pour chaque
« compte connecté » et un second niveau de frais, pour zéro bénéfice.

**Invoicing — utile seulement si un client demande une facture à son nom.**
Stripe émet déjà un reçu par paiement. Si un professionnel exige une facture
avec son numéro de TVA et sa raison sociale, alors oui : Stripe Invoicing
(ou de simples PDF depuis le back-office) devient pertinent. Pas avant.

### Étape 4 — Options réellement utiles à ton échelle

| Produit | Quand | Effort |
|---|---|---|
| **Payment Links** | pour vendre sans passer par `checkout.html` (réseaux sociaux, DM) | 10 min, aucun code |
| **Promotion codes** | déjà actif (`allow_promotion_codes: true`) : crée des codes dans Stripe | 5 min |
| **Stripe Radar** (anti-fraude) | inclus par défaut ; active « bloquer les cartes à risque élevé » | 5 min |
| **Tax** | **jamais** tant que tu es en franchise | — |
| **Connect** | seulement si tu deviens une place de marché | — |

---

## 3. Corrections à faire dans le code (avant ouverture commerciale)

| # | Problème | Correction |
|---|---|---|
| 3.1 | `invoice.payment_failed` non écouté | ✅ **fait** : statut `past_due`, e-mail `paymentFailed`, blocage des rendus après 7 jours (`POST /api/video/generate` → `402 payment_required`) |
| 3.2 | Aucun plafond de rendus par période | un abonné Creator (8 crédits) peut rejouer des rendus si un job échoue sans débiter : vérifier le débit à la **création** du job, pas à la fin |
| 3.3 | Pas de trace d'un remboursement | écouter `charge.refunded` → recréditer/débitter le journal |
| 3.4 | `apiVersion` figée à `2024-06-20` | à garder : ne pas monter de version sans relire les changements |

---

## 4. Outils demandés : ce qui a pu être installé ici

| Étape demandée | Résultat réel |
|---|---|
| `npm install -g @stripe/cli` | ✅ installé (v1.56.0) — mais dans **cet environnement**, pas sur ta machine |
| `stripe agent setup` | ⚠️ exécuté : « No supported AI coding clients detected » — cette CLI installe des *skills* pour Claude Code / Cursor / Codex, pas pour moi |
| outil MCP `stripe_implementation_planner` | ❌ **indisponible** : aucun serveur MCP Stripe n'est branché sur cette conversation. Ce plan a donc été écrit à la main, après lecture du code |

**Pour toi, sur ta machine** (si tu veux les skills Stripe) :
```bash
npm install -g @stripe/cli
stripe login          # ouvre le navigateur, te connecte à ton compte
stripe listen --forward-to localhost:8787/api/stripe/webhook
```
`stripe listen` est l'outil le plus utile : il rejoue les vrais événements Stripe
sur ton serveur local, avec un `whsec_` temporaire — c'est ainsi qu'on débogue un
webhook sans déployer à chaque essai.

---

## 4 bis. État après la session de code du 7 décembre

Fait aujourd'hui, sans aucune clé Stripe :

- **`invoice.payment_failed`** → `subscriptions_status = 'past_due'`, tentatives
  comptées, e-mail « Ta carte a été refusée » (modèle `paymentFailed`).
- **`invoice.payment_succeeded`** → retour à `active`, efface l'échec.
- **`charge.refunded`** → ligne de paiement négative, statut `refund`.
- **Rendus bloqués** après 7 jours de `past_due` (`402 payment_required`) : une
  carte refusée ne devient plus un abonnement gratuit.
- **Adresse de facturation** : `billing_address_collection: 'auto'` + `tax_code`
  sur les deux sessions — un client entreprise peut obtenir une facture à sa
  raison sociale, sans qu'aucune TVA soit collectée (293 B).
- **Portail client exposé** dans `app.html` : bouton réel, plus de carte
  « VISA •••• 4242 / CAMILLE MARTIN » inventée.
- **Test étendu à 10 scénarios** (contre 7) : `npm run stripe:test`.

Non fait, volontairement : Connect, Tax, Invoicing (voir §3).

## 5. Ordre d'exécution recommandé

```
1. Compte Stripe + vérification d'identité      (1 à 3 jours d'attente)  → STRIPE.md
2. sk_test + webhook + secret dans Render       (20 min)
3. Paiement test 4242 sur le site en ligne      (10 min)
4. invoice.payment_failed + past_due            (1 h de code)
5. Portail client exposé dans app.html          (1 h)
6. Passer en sk_live après un vrai test à 1 €
```

Les étapes 1 à 3 sont bloquantes. Les étapes 4 et 5 se font pendant l'attente de
vérification : c'est du temps gratuit.

---

## 6. Ce que le test sur le VRAI compte Stripe a révélé (7 déc.)

Trois bugs que seule une vraie clé permettait de voir — aucun n'était visible en mode mock :

| Bug | Symptôme client | Correction |
|---|---|---|
| **Adaptive Pricing actif** | un visiteur francophone voyait **32,64 $** au lieu de **29,00 €**, avec 4 % de frais de change | `adaptive_pricing: { enabled: false }` sur les deux routes |
| **`tax_code` inexistant** | la création de session échouait en 500 | `txcd_10000000` (code officiel) |
| **`customer_update` sans `customer`** | Stripe refusait la requête (400) puis la route restait pendue | option retirée + route passée dans `safe()` |

Vérifié après correction : session `cs_test_b0iF6…` → `currency: eur`, `amount_total: 2900`,
`adaptive_pricing: {"enabled": false}`, `presentment_details: undefined`, page Stripe en français à **29,00 €**.

**Chaîne de livraison validée avec un événement Stripe réel** (pas simulé) :
`stripe trigger checkout.session.completed` → `stripe listen` → `POST /api/stripe/webhook` → **200** → +8 crédits (67 → 75).

**Deux secrets à ne pas confondre :**

| Contexte | Secret à utiliser |
|---|---|
| Webhook déployé sur Render | celui du tableau de bord Stripe (`we_1UjrFd…`) |
| Test local avec `stripe listen` | celui affiché par la commande (`whsec_506c…`) |

Utiliser le secret de `stripe listen` en production fait rejeter **tous** les événements (400).


---

## 7. Ce qui a été ACTIVÉ sur ton compte Stripe (7 déc.)

Tout ce qui pouvait être configuré par API l'a été sur le compte `acct_1Uj0RlB04qvyKFbd`
(environnement de **test**). Vérifié ensuite en exécutant réellement l'appel.

| Action | Méthode | Résultat |
|---|---|---|
| Compte marchand | lecture | ✅ `charges_enabled: true`, `payouts_enabled: true`, détails soumis, **aucun champ requis** |
| Webhook de production | API | ✅ `we_1UjrFd…` → `/api/stripe/webhook`, 5 événements, `status: enabled` |
| Portail client | API | ✅ configuration `bpc_1Ujrjv…` créée (factures, changement de carte, résiliation) et **testée** : session ouverte |
| Paiement réel (test) | API | ✅ `pi_3UjrkE…` → **succeeded**, 29,00 EUR encaissés avec la carte 4242 |

**Ce qui ne peut PAS être fait par API — à faire à la main dans le tableau de bord :**

| À activer | Où | Pourquoi c'est important |
|---|---|---|
| Reçus par e-mail | Paramètres → E-mails clients → « Successful payments » | sans ça, le client paie et ne reçoit aucun justificatif |
| Vérification d'identité (mode live) | Paramètres → Détails de l'entreprise | `pk_live_` existe mais les champs `representative.*` et `external_account` ne sont pas renseignés : **le compte n'est pas encore habilité à encaisser en réel** |
| Domaine du site | Paramètres → Marque → Domaine | affiche ton logo/nom sur la page de paiement |

**Portail client :** renseigner `STRIPE_PORTAL_CONFIG_ID=bpc_1UjrjvB04qvyKFbdF9B9E3YA`
dans Render, sinon `POST /api/stripe/portal` renvoie une erreur 400 au client.
