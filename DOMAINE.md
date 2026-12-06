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


---

# Mise à jour — ce que tu dois faire, précisément

## Le domaine n'est toujours pas pris

Vérifié à l'instant : `elielumeocreation.com` **et** `.fr` → aucun enregistrement, aucun
DNS. Il est donc encore libre. C'est toi qui l'achètes : je ne peux pas payer à ta place.

## La marche à suivre chez Infomaniak (recommandé : l'e-mail gratuit est inclus)

1. Va sur **infomaniak.com/fr/domaines** → tape `elielumeocreation.com` → **Ajouter au panier**.
2. Prends **1 an** pour commencer, coche le **renouvellement automatique**.
3. Fais pareil avec `elielumeocreation.fr` (optionnel, pour protéger la marque).
4. Paie. Le domaine est actif **immédiatement** (le `.fr` prend jusqu'à 30 jours de
   validation Afnic, mais fonctionne entre-temps).
5. Dans le Manager : **Domaine → Connecter un service → Mail Starter (gratuit)** →
   crée l'adresse **`hello@elielumeocreation.com`**.

## Prix réels chez Infomaniak (relevés en décembre 2026)

| Extension | 1ʳᵉ année | Renouvellement | Inclus |
|---|---|---|---|
| `.com` | 9,90 € HT (promo) | 12,19 € HT/an | 1 adresse e-mail + 1 page web + DNSSEC + WHOIS masqué |
| `.fr` | 5,10 € HT (promo) | 7,00 € HT/an | idem + protection Afnic native |

Soit **≈ 15 € la première année pour les deux**, et **≈ 19 €/an** ensuite.
Pas de hausse cachée au renouvellement : le tarif affiché est le tarif durable.

## Le piège à éviter

N'active **pas** l'hébergement web Infomaniak (5,75 €/mois) : ton site tourne sur Render
(Node + FFmpeg + disque), pas sur un hébergement mutualisé PHP. Tu paierais deux fois
pour rien. Le `Starter` gratuit (10 Mo, HTML statique) ne peut pas faire tourner ton site
non plus — il ne sert qu'à la page d'attente éventuelle.

## Après l'achat

Dis-moi simplement « c'est fait ». Je vérifie le domaine, puis je te donne les
enregistrements DNS exacts à créer chez Infomaniak pour brancher Render dessus
(un `CNAME` pour `www`, un `A`/`ALIAS` pour la racine).


---

# Amen.fr : ce qu'il faut savoir avant d'y prendre le domaine

Tarifs publics Amen relevés en décembre 2026 (`amen.fr/a-propos/tarifs/`) :

| Poste chez Amen | Prix affiché | Réalité |
|---|---|---|
| `.com` — 1ʳᵉ année | 19,90 € HT (promo « 0 € » sur la page produit) | prix d'appel |
| `.com` — **renouvellement** | **49,90 € HT/an** | + TVA 20 % → **59,88 € TTC/an** |
| `.fr` — renouvellement | 49,90 € HT/an | idem |
| Récupération d'un domaine expiré | 300,25 € HT | évite d'oublier le renouvellement |
| 3 adresses mail 2 Go | 27,80 € HT/an | incluses dans le pack domaine selon la page produit |
| Hébergement Starter | 0 € la 1ʳᵉ année puis 27,90 € HT/an | WordPress mutualisé — **inutile pour ton site** |

À noter : Amen annonce une **hausse générale de +10 % au 17 décembre 2026**, et le .fr
passe à 4,60 €/mois affiché (soit 55,20 €/an). Le figaro du renouvellement est donc
encore plus élevé que le tableau.

## Comparaison honnête

| Registrar | `.com` 1ʳᵉ année | `.com` renouvellement | E-mail inclus |
|---|---|---|---|
| **Infomaniak** (CH) | 9,90 € HT | **12,19 € HT/an** | oui, 1 adresse + service Mail Starter gratuit |
| OVHcloud (FR) | ~7-10 € | ~13-16 €/an | non (option ~1,50 €/mois) |
| Gandi (FR) | ~12 € | ~18 €/an | non |
| **Amen.fr** (FR, groupe Register.it) | 19,90 € HT | **49,90 € HT/an** | oui, 3 adresses 2 Go |

Sur 3 ans, l'écart est net :

| | Infomaniak | Amen |
|---|---|---|
| `.com` sur 3 ans (HT) | ≈ 34 € | ≈ 120 € |
| `.fr` sur 3 ans (HT) | ≈ 19 € | ≈ 150 € |
| **Les deux sur 3 ans** | **≈ 53 €** | **≈ 270 €** |

## Ce que je recommande

**Prends le domaine chez Infomaniak, pas chez Amen.** Ce n'est pas une question de
qualité de service — Amen est un registrar établi (ancienne marque FTD/France Télécom,
aujourd'hui groupe italien Register.it), avec un support téléphonique français. C'est une
question de rapport : payer 4 à 5 fois plus cher pour une ligne DNS que tu vas configurer
une fois dans ta vie ne se justifie pas quand tu démarres.

Va chez Amen si tu as **une raison précise** : tu veux du support téléphonique francophone
pour te guider pas à pas, et tu acceptes 60 € TTC/an par domaine. C'est un choix
défendable, mais tu paies du confort, pas de la technique.

---

# Et la conformité RGPD (le reste de la page Amen) ?

Amen revend, via son partenaire **Iubenda**, des générateurs de **politique de
confidentialité**, **bandeau cookies**, **CGV** et **recueil de consentement**. Deux
choses importantes :

1. **Aujourd'hui, ton site n'a besoin d'aucun bandeau cookies.** Vérifié dans le code :
   aucun Google Analytics, aucun pixel Meta, aucun trackeur tiers. Le seul stockage est
   le jeton de session (`localStorage`), qui est strictement nécessaire au
   fonctionnement — il est exempté de consentement. Un bandeau qui demande l'accord pour
   des cookies qui n'existent pas, c'est du bruit qui fait fuir.
2. **Dès que tu ajouteras un pixel Meta ou Google Analytics pour ta publicité** (et tu le
   feras), là il faudra un vrai bandeau de consentement, et il existe des solutions
   gratuites ou à quelques euros — pas besoin d'un abonnement Iubenda.

En revanche, **trois documents sont obligatoires** en France pour un SaaS payant, et il
t'en manque les trois :

| Document | Obligatoire | Où le mettre |
|---|---|---|
| Mentions légales (identité, RCS/SIREN, hébergeur, contact) | oui, LCEN art. 6 | pied de page, toutes les pages |
| CGV / CGU (prix, résiliation, rétractation, garanties) | oui, code de la consommation | page dédiée, acceptée au paiement |
| Politique de confidentialité (données, durées, sous-traitants) | oui, RGPD | page dédiée |

Ces trois pages sont dans le pied de page en `href="#"` : **elles n'existent pas**. C'est
un vrai risque (amende DGCCRF/CNIL, et surtout litige client impossible à trancher en ta
faveur). Je peux te rédiger des modèles solides, adaptés à ton activité réelle
(abonnements Stripe, sous-traitants fal.ai / OpenAI / Render / Resend), que tu relis et
qu'on publie — sans abonnement. Il te faudra juste fournir : statut juridique, SIREN,
adresse, et l'email de contact.

---

# Décision retenue : prendre chez Amen maintenant, transférer plus tard

C'est un choix valable, à condition de ne pas se laisser enfermer. Checklist du jour de
l'achat :

- [ ] Prendre **le domaine seul**. Refuser l'hébergement WordPress, le Sitebuilder, le pack
      mail payant, la protection WHOIS payante.
- [ ] `.com` uniquement pour commencer (19,90 € HT la 1ʳᵉ année). Le `.fr` à 49,90 € peut
      attendre : il n'apporte rien tant que le site n'est pas connu.
- [ ] **Titulaire = ton nom / ta société**, pas « Amen » ni un tiers. C'est le titulaire qui
      possède le domaine, pas celui qui paie. Vérifie-le sur la facture.
- [ ] Créer l'adresse `hello@` avec l'e-mail inclus (3 adresses 2 Go dans le pack).
- [ ] Noter la **date d'expiration** dans un agenda, avec un rappel 45 jours avant.
- [ ] Désactiver ou garder le renouvellement auto : s'il reste actif, tu seras prélevé
      ~60 € TTC un an plus tard même si tu comptais transférer.

## Pour transférer plus tard, sans friction

| Contrainte | Détail |
|---|---|
| `.com` : délai | transfert possible **60 jours après** l'enregistrement (verrou ICANN) |
| `.com` : durée | le transfert ajoute **1 an** au domaine, chez le nouveau registrar |
| `.fr` : délai | transférable tout de suite (Infomaniak annonce 0 jour d'attente) |
| Ce qu'il faut | déverrouiller le domaine + récupérer le **code d'autorisation (EPP/auth code)** dans l'espace client Amen |
| Coût du transfert | ~12 € chez Infomaniak, et ça remplace le renouvellement Amen à 60 € |

**Règle simple : transfère au moins 30 jours avant la date d'expiration.** Un domaine
expiré entre en « période de rédemption », et Amen facture 300 € HT pour le récupérer.

## Ce qui reste vrai quoi qu'il arrive

Le registrar ne change rien au site : le code, l'hébergement Render, Stripe et fal.ai sont
indépendants. Tu peux déménager le domaine dix fois sans retoucher une ligne.
