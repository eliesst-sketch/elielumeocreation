# Panne : Render n'arrive pas à joindre Stripe

**Symptôme** — production `https://elielumeocreation.onrender.com` :

```json
POST /api/stripe/pay        → 502  "An error occurred with our connection to Stripe. Request was retried 3 times."
GET  /api/stripe/session/x  → 502  "An error occurred with our connection to Stripe. Request was retried 3 times."
```

Réponse en **1,7 s** (donc ce n'est pas un délai d'expiration : la connexion est
refusée immédiatement, 3 fois de suite).

**Ce qui est exclu, vérifié :**

| Hypothèse | Test | Verdict |
|---|---|---|
| Clé Stripe invalide | une clé fausse renvoie `401 authentication_error`, pas « connection » | ❌ exclu |
| Code défaillant | les mêmes paramètres passent en **HTTP 200** depuis une autre machine (10 appels sur 10) | ❌ exclu |
| Version d'API / paramètre refusé | testé avec et sans `adaptive_pricing`, avec `Stripe-Version: 2024-06-20` | ❌ exclu |
| Délai trop court | la réponse arrive en 1,7 s, très en dessous des 80 s de Stripe | ❌ exclu |
| Stripe en panne | `api.stripe.com` répond en 75 ms depuis une autre machine | ❌ exclu |
| IPv6 mal routé | forcé en IPv4 (`https.Agent({ family: 4 })`) → **toujours 502** | ❌ exclu |

**Conclusion : la sortie réseau de l'instance Render vers `api.stripe.com` est
bloquée ou filtrée.** C'est une panne d'hébergement, pas de code.

---

## Ce qu'il faut faire, dans cet ordre

### 1. Redéployer l'instance (le plus rapide, corrige souvent le cas)

Render → ton service → **Manual Deploy** → **Deploy latest commit**.
Un redéploiement recrée le conteneur sur un autre hôte : la route réseau est
souvent rétablie.

### 2. Vérifier depuis le Shell Render

Render → ton service → onglet **Shell**, puis :

```bash
node -e "fetch('https://api.stripe.com/v1/account',{headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY}}).then(r=>r.text()).then(t=>console.log(t.slice(0,200))).catch(e=>console.log('ÉCHEC',e.message))"
```

- **réponse JSON** → le réseau est bon : le problème est dans le code, dis-le-moi
- **ÉCHEC** → confirme la panne réseau de l'hébergeur

Et pour vérifier l'hypothèse DNS :

```bash
getent ahosts api.stripe.com
```

### 3. Contacter le support Render

> Our Node service in Frankfurt cannot reach `api.stripe.com`: every HTTPS
> request fails immediately with "An error occurred with our connection to
> Stripe. Request was retried 3 times." (3 retries, ~1.7 s total). The same API
> key and the same request succeed from other networks. Outbound traffic to
> `api.stripe.com` seems blocked or misrouted on our instance. Request ID from
> Stripe-side: none returned (connection never established).

### 4. Si ça persiste : migrer sur le VPS Infomaniak

Le guide `DEPLOIEMENT-INFOMANIAK.md` est prêt (13 étapes, Docker, HTTPS,
sauvegardes). Le VPS règle définitivement ce problème **et** celui du disque
persistant — sur Render free, comptes et vidéos sont effacés à chaque
redéploiement, ce qui est déjà bloquant pour vendre.

---

## En attendant : ce qui fonctionne

| Fonction | État en production |
|---|---|
| Pages, studio, back-office | ✅ |
| Génération vidéo IA (fal) | ✅ |
| Scripts (OpenAI) | ✅ |
| Paiement | ❌ bloqué par le réseau Render |
| Paiement **en local** | ✅ testé de bout en bout (29,00 €, carte 4242) |
