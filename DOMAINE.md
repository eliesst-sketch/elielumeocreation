# elielumeocreation.com — à faire avant la mise en ligne

Vérifié le 5 décembre 2026.

## 1. Le domaine est libre

| Vérification | Résultat |
|---|---|
| RDAP `.com` (Verisign, source officielle) | `404` → **aucun enregistrement** |
| RDAP `.fr` | `404` → **libre aussi** |
| DNS `elielumeocreation.com` | aucun enregistrement A |
| `http://elielumeocreation.com` | aucune réponse |

Il n'est donc **pas encore réservé**. À prendre rapidement (un domaine libre peut partir
en quelques jours), et tant qu'à faire le `.fr` en même temps pour protéger la marque.

Où l'acheter : OVH, Gandi ou Infomaniak (support FR, facture HT, interface française).
Le `.com` tourne autour de 12-15 €/an, le `.fr` 10-15 €/an.

> Attention : certains registrars affichent des prix « premier année » puis doublent au
> renouvellement. Prends l'habitude de regarder le tarif de renouvellement, pas l'offre.

## 2. Ce que j'ai déjà configuré

- `PUBLIC_URL=https://elielumeocreation.com` dans `server/.env`
  → les liens de paiement Stripe, de vérification d'e-mail et de réinitialisation de mot
  de passe pointent désormais vers ce domaine, plus vers `localhost`.
- `MAIL_FROM=Elie Lumeo Creation <hello@elielumeocreation.com>`
  → l'expéditeur des e-mails utilise le domaine (à valider côté Resend, voir §4).
- Le serveur a été redémarré : l'avertissement « PUBLIC_URL en localhost » a disparu du
  démarrage. Il ne reste que Stripe et la base de données.

## 3. Nom de marque : une décision à prendre

Le site s'appelle aujourd'hui **Elie Lumeo Creation**. Le domaine dit **Elie Elie Lumeo Creation Creation** — deux
noms différents, c'est le genre d'écart qui coûte des clients (« je cherche Elie Lumeo Creation, je
tombe sur Elie Elie Lumeo Creation Creation »).

Deux options, à trancher :

**A. Le site devient Elie Elie Lumeo Creation Creation**
- Cohérence totale domaine / marque / factures / e-mails.
- Plus personnel : ça raconte un créateur, ce qui rassure sur la qualité vidéo.
- Plus long à l'écrit, moins « startup ».

**B. La marque reste Elie Lumeo Creation, le domaine est un « nom de société »**
- Il faut alors une page claire « Elie Elie Lumeo Creation Creation, éditeur de Elie Lumeo Creation » dans les
  mentions légales, et l'e-mail `contact@elielumeocreation.com`.
- Plus court à retenir, plus facile à prononcer.

Dis-moi laquelle et je renomme partout (landing, app, back-office, e-mails, mentions
légales) — c'est un remplacement de texte + un rebuild, pas une refonte.

## 4. Une fois le domaine acheté

1. **DNS** : chez le registrar, faire pointer le domaine vers l'hébergeur
   (`CNAME`/`ALIAS` fournis par Render, ou les IP si VPS). Attendre la propagation.
2. **HTTPS** : automatique chez Render/Fly (Let's Encrypt). Vérifier que
   `https://elielumeocreation.com/api/health` répond avant d'ouvrir au public.
3. **Resend** (e-mails) : ajouter le domaine, poser les enregistrements **SPF** et
   **DKIM** fournis. Sans ça, les e-mails de vérification partent en spam et les clients
   ne peuvent pas activer leur compte.
4. **Stripe** : déclarer le webhook `https://elielumeocreation.com/api/stripe/webhook`.
   Sans ça, un client peut payer sans recevoir ses crédits.
5. **Mentions légales / CGV** : y mettre le domaine, la raison sociale et l'adresse.

## 5. Le blocage qui reste, et qui n'est pas le domaine

Avoir un nom de domaine ne fait pas rentrer d'argent. Aujourd'hui, deux choses manquent
encore, dans cet ordre d'importance :

1. **Un hébergement** (le site ne tourne que sur ma machine de test). ~7 $/mois sur Render.
2. **Stripe en réel** (`STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` vides) : aucun
   paiement ne peut être encaissé. Et **fal.ai sans solde** : aucune vraie vidéo IA ne
   peut sortir (le site bascule en mode secours « images animées »).

Le domaine, lui, est la partie la plus simple et la moins chère de l'ensemble.
