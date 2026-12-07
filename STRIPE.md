# Créer le compte Stripe — guide pour ELISHOP

> Ce guide te fait ouvrir le compte qui encaisse les paiements d'elielumeocreation.com.
> Compte-le **30 à 40 minutes** au calme, plus 1 à 3 jours d'attente.
> Ne saute pas l'étape 6 : c'est là que 9 personnes sur 10 se bloquent.

---

## 0. Avant de commencer — rassemble ces informations

Sans ces éléments sous les yeux, tu abandonneras au milieu du formulaire et il
faudra tout reprendre.

| À avoir | La valeur (déjà dans tes pages légales) |
|---|---|
| SIRET | `493 704 068 00029` (14 chiffres) |
| Nom d'activité | ELISHOP · Elie Tadlaoui |
| Adresse professionnelle | 60 rue François Ier, 75008 Paris |
| Code APE | 46,49Z — commerce de gros non spécialisé |
| Ton nom civil exact | Elie Tadlaoui (orthographe de la carte d'identité) |
| Date de naissance | celle de ta carte d'identité |
| Téléphone mobile | pour recevoir le code de vérification |
| Adresse personnelle | celle du compte bancaire |
| IBAN (RIB) | voir avertissement ci-dessous |
| Site en ligne | `https://elielumeocreation.onrender.com` (ou ton domaine) |

**⚠️ Le RIB — le point qui bloque le plus souvent :**
Stripe ne verse l'argent que sur un **compte au nom du titulaire du compte
Stripe**. Si le RIB est au nom de quelqu'un d'autre, ou au nom d'une société
alors que ton compte Stripe est en entreprise individuelle, la vérification
échoue. Utilise un compte à ton nom (Elie Tadlaoui) et idéalement dédié à
l'activité — c'est aussi ce que recommande l'URSSAF pour un entrepreneur
individuel.

---

## 1. Créer le compte

1. Va sur **https://stripe.com/fr** → **S'inscrire** (en haut à droite).
2. **E-mail** : `hello@elielumeocreation.com` — utilise l'adresse professionnelle,
   pas une adresse personnelle. Tu ne pourras plus la changer facilement.
3. **Mot de passe** robuste → note-le dans ton gestionnaire de mots de passe.
4. **Pays** : **France**.

Un e-mail de confirmation arrive → clique le lien.

> **Astuce** : si tu as déjà un compte Stripe pour une autre activité, tu peux
> en créer un second avec la même adresse e-mail, ou ajouter « ELISHOP » comme
> second profil d'entreprise. Le plus simple au début : un compte dédié, ça tient
> une comptabilité propre.

---

## 2. Type d'entreprise

Stripe te demande d'abord **ce que tu es** :

```
☐ Société (SARL, SAS, SASU, EURL…)
☑ Entreprise individuelle / Entrepreneur individuel   ← TON CAS
☐ Association, ONG
☐ Indépendant exerçant sous une autre forme
```

Puis :

| Champ | Ce que tu mets |
|---|---|
| Pays de l'activité | France |
| Adresse de l'activité | 60 rue François Ier, 75008 Paris |
| Site web de l'activité | l'URL exacte de ton site, **sans** `/app.html` ni paramètres |
| Description de l'activité | « Création de vidéos publicitaires assistées par intelligence artificielle, vendues à l'unité et par abonnement » |

**Le site doit être accessible.** Stripe ouvre ton URL pour vérifier que le site
sert bien l'activité décrite. Un site en 404 fait refuser le compte. Ton site
est en ligne : c'est bon.

---

## 3. Enregistrement de l'activité

Stripe demande le **SIRET**. Celui d'ELISHOP :

```
49370406800029
```

Il vérifie ce numéro auprès des bases publiques (INSEE/SIRENE). Si le nom
retourné est « ELISHOP » et que tu as déclaré « Elie Tadlaoui », c'est cohérent :
c'est bien le même établissement.

| Champ | Ce que tu mets |
|---|---|
| Numéro SIRET | `49370406800029` |
| Nom commercial | Elie Lumeo Creation |
| Forme juridique | Entrepreneur individuel |
| Activité | commerce de gros non spécialisé / services numériques |

---

## 4. Représentant légal (toi)

| Champ | Ce que tu mets |
|---|---|
| Prénom / Nom | Elie Tadlaoui — orthographe exacte de la pièce d'identité |
| Date de naissance | jour, mois, année |
| Adresse personnelle | ton domicile |
| Téléphone | ton portable — un SMS de code arrive |
| Fonction | Titulaire / Représentant légal |

**Règle absolue** : ces informations doivent **correspondre exactement** à ta
pièce d'identité. Une différence d'orthographe suffit à faire échouer la
vérification et à retarder le tout d'une semaine.

---

## 5. Compte bancaire (versements)

| Champ | Ce que tu mets |
|---|---|
| Titulaire du compte | Elie Tadlaoui |
| IBAN | `FR76 3000 …` |
| Confirmation IBAN | le même |

Stripe envoie ensuite **un micro-virement de quelques centimes** intitulé
`STIPE` ou similaire, avec un code à 4 chiffres dans le libellé. Tu entres ce
code pour valider le compte. Ça prend 1 à 3 jours ouvrés.

> Tant que ce code n'est pas saisi, **les virements ne partent pas** : les
> paiements sont encaissés mais restent chez Stripe. À faire dès le premier jour.

---

## 6. TVA — la case qui te concerne directement

Tu es en **franchise en base de TVA (art. 293 B du CGI)**. Tu ne collectes aucune
TVA et tu ne la factures pas. Donc :

| Question de Stripe | Ta réponse |
|---|---|
| Êtes-vous assujetti à la TVA ? | **Enregistré mais non assujetti** / *franchise en base* |
| Numéro de TVA intracommunautaire | **laisse vide** — tu n'en as pas |
| Activer **Stripe Tax** | **NON.** Stripe Tax calcule et collecte de la TVA : l'activer te ferait facturer une TVA que tu n'as pas le droit de percevoir |

C'est une erreur courante et elle se voit sur les factures envoyées aux clients :
n'invente jamais de TVA. Ton site affiche déjà « TVA non applicable — art. 293 B
du CGI », c'est cohérent avec cette réponse.

---

## 7. Vérification d'identité

Deux méthodes :

| Méthode | Délai | Comment |
|---|---|---|
| **Selfie + photo de pièce** (recommandé) | quelques minutes | Stripe t'envoie un lien sur ton téléphone, tu photographies ta pièce et ton visage |
| Envoi de deux documents | 1 à 3 jours | Pièce d'identité **+** justificatif de domicile de moins de 6 mois |

**Règles pour réussir du premier coup :**
- éclaire-toi **de face**, pas de lumière dans le dos
- pose la pièce à plat sur une table, ne couvre **rien** avec les doigts
- photo **en couleur**, nette, tous les bords visibles
- pas de scan en noir et blanc, pas de photocopie
- retire lunettes de soleil, masque, casquette

Les documents s'envoient **uniquement depuis le tableau de bord Stripe**.
Jamais par e-mail — Stripe n'accepte pas les envois par mail.

---

## 8. Une fois activé : on reste en MODE TEST

Quand ton compte est vérifié, Stripe en haut du tableau de bord te propose un
interrupteur **« Mode test »**. **Activé-le.** Tant qu'il est activé, aucun argent
réel ne circule : tu peux cliquer « Payer 29 € » autant de fois que tu veux.

### Récupérer les deux clés (mode test)

1. **Développeurs** → **Clés API**
2. La ligne **Clé secrète** → **Révéler** → la chaîne commence par `sk_test_`
3. Copie-la dans Render → Environment → `STRIPE_SECRET_KEY`

La « clé publiable » (`pk_test_…`) n'est pas nécessaire : le paiement passe par
la page hébergée Stripe, pas par un formulaire du site.

### Créer le webhook (indispensable)

Sans lui, l'argent est encaissé mais **aucun crédit n'est livré au client.**

1. **Développeurs** → **Webhooks** → **Ajouter un endpoint**
2. **URL** : `https://  elielumeocreation.onrender.com/api/stripe/webhook`
   (ou ton domaine. Attention : **pas** de `/` à la fin)
3. **Événements à écouter** → ces trois exactement :
   - `checkout.session.completed`
   - `invoice.paid`
   - `customer.subscription.deleted`
4. **Ajouter** → la page affiche un **secret de signature** commençant par `whsec_`
5. Copie-le → Render → Environment → `STRIPE_WEBHOOK_SECRET`

### Tester un paiement complet

Sur ton site, ouvre `/checkout.html`, clique « Payer 29 € », et saisis sur la
page Stripe :

| Champ | Valeur de test |
|---|---|
| Numéro de carte | `4242 4242 4242 4242` |
| Date d'expiration | n'importe quelle date future, ex. `12 / 34` |
| CVC | n'importe quels 3 chiffres, ex. `123` |
| Code postal | n'importe lequel, ex. `75008` |

Cartes de test utiles :
- `4242 4242 4242 4242` → paiement accepté
- `4000 0025 0000 3155` → demande une authentification 3-D Secure
- `4000 0000 0000 9995` → refusé (fonds insuffisants)

Vérifie ensuite dans **Développeurs → Webhooks → ton endpoint** que l'événement
est en `200`. Puis dans ton back-office, que le compte a bien reçu ses crédits.

---

## 9. Passer en mode réel (plus tard, quand tout marche en test)

1. Termine la vérification d'identité si ce n'est pas fait (elle débloque le
   mode réel).
2. Désactive le **Mode test**.
3. **Développeurs → Clés API** → récupère `sk_live_…` → remplace `STRIPE_SECRET_KEY`
   dans Render.
4. **Webhooks** → crée un **second** endpoint, mêmes trois événements, même URL,
   en mode réel → récupère le nouveau `whsec_…` → remplace `STRIPE_WEBHOOK_SECRET`.
   ⚠️ Les secrets de test et de production sont **différents** : si tu gardes le
   secret de test en production, tous les webhooks seront rejetés (erreur 400) et
   aucun crédit ne sera livré.
5. Fais un vrai achat à 1 € (crée un code promo temporaire) sur ton propre site,
   avec ta vraie carte, pour vérifier de bout en bout.

---

## 10. Les frais Stripe (pour ta compta)

| Type | Tarif France |
|---|---|
| Carte européenne | 1,5 % + 0,25 € |
| Carte hors Europe | 3,5 % + 0,25 € |
| Prélèvement SEPA | 0,35 € (plafonné) |
| Virement vers ton compte | gratuit |
| Abonnement mensuel | aucun |

Sur une vidéo vendue 29 € : **≈ 0,69 €** de frais Stripe. Ces frais se déduisent
de ton chiffre d'affaires, ils sont à suivre en comptabilité.

---

## 11. Ce qui te fera refuser (à éviter)

| Erreur | Conséquence |
|---|---|
| Site en ligne inaccessible ou vide | « nous ne pouvons pas vérifier votre activité » |
| Nom ou adresse différent de la pièce d'identité | vérification rejetée |
| RIB au nom d'un tiers ou d'une société | versements bloqués |
| Activer Stripe Tax sans être assujetti | TVA facturée à tort au client |
| Copier le `whsec_` de test en production | webhooks rejetés, crédits jamais livrés |
| Utiliser `sk_test_` en production | « votre paiement a échoué » chez tous les clients |

---

## 12. Aide

- Chat Stripe en anglais 24 h/24 (bulle en bas à droite du tableau de bord) —
  répond en quelques minutes, c'est le plus rapide.
- La vérification d'identité est faite par Stripe, pas par toi : ne relance pas
  l'envoi dix fois, attends 24 h avant de recommencer.
