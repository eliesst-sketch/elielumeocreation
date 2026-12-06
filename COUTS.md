# Combien coûte réellement ce site — chiffres au 5 décembre 2026

Montants en euros, TVA non comptée (elle se récupère si tu es assujetti).
Aucun de ces chiffres ne dépend de mon travail : ce sont les prix des fournisseurs.

---

## 1. Déjà payé pour construire le site : 0 €

| Poste | Coût |
|---|---|
| Développement, intégration, tests, back-office | 0 € (fait ici) |
| Polices, icônes, librairies (FFmpeg, Express…) | 0 € (open source) |

Il n'y a **aucune facture de création**. Le code existe déjà, c'est le seul poste qui
aurait coûté 3 000 à 15 000 € en agence.

---

## 2. Ce qu'il faut payer pour que le site soit en ligne et encaisse

### a) Obligatoire, que tu aies 0 ou 500 clients

| Poste | Prix | Fréquence |
|---|---|---|
| Hébergement Render (plan starter + disque 5 Go) | ~8 € | /mois |
| Nom de domaine `elielumeocreation.com` | ~13 € | /an |
| **Total fixe** | **~9,1 €/mois** | soit **~109 € la 1ʳᵉ année** |

### b) À l'usage — et c'est ça qui décide de tout

| Poste | Prix unitaire | Payé quand |
|---|---|---|
| fal.ai (Kling, 0,045 $/s) | **0,36 €** par vidéo de 8 s · 0,44 € de 10 s | à chaque rendu |
| OpenAI (`gpt-4o-mini`, script) | ~0,001 € par script | à chaque rendu |
| ElevenLabs (voix studio) | ~0,10-0,30 € par vidéo | si tu actives la clé, sinon 0 (voix démo) |
| Stripe | 1,4 % + 0,25 € par paiement | à chaque encaissement |
| Resend (e-mails) | 0 € jusqu'à 3 000 e-mails/mois | jamais en pratique au début |

---

## 3. Le total, selon ton volume de vidéos

C'est la seule question qui compte : le fixe est minuscule, la vidéo IA ne l'est pas.

| Vidéos / mois | Coût variable | **Total / mois** | Total année 1 |
|---|---|---|---|
| 0 | 0 € | **8 €** | 109 € |
| 20 | 7 € | **15 €** | 195 € |
| 50 | 18 € | **26 €** | 325 € |
| 100 | 36 € | **44 €** | 541 € |
| 200 | 72 € | **80 €** | 973 € |
| 500 | 180 € | **188 €** | 2 269 € |

> Rappel : aujourd'hui le site serait à **8 €/mois** — mais il ne produirait **aucune
> vidéo IA**, puisque le solde fal.ai est à zéro. Un rendu réel bascule en mode secours
> (images animées, coût ~0 €).

---

## 4. Le point qui change tout : une vidéo coûte plus cher qu'un abonnement

Un abonné Creator paie **29 €/mois** et a droit à 8 vidéos. Son coût maximal :

```
8 vidéos × 0,36 €      = 2,88 €   (fal.ai)
Stripe (1,4 % + 0,25 €) = 0,66 €
─────────────────────────────────
Total                   = 3,54 €   → marge 25,46 € (88 %)
```

Tant que tu vends des **abonnements**, ton coût par euro gagné reste faible.

Mais si tu vends des **vidéos à l'unité** (par exemple 4,90 € la vidéo), la vidéo te
coûte 0,36 € + 0,32 € de Stripe = 0,68 €, soit 14 % — c'est encore rentable, mais la
marge est 6 fois plus faible qu'un abonnement. **Ne descends pas sous ~2 € la vidéo à
l'unité**, sinon Stripe mange la marge.

---

## 5. À partir de combien d'abonnés tu gagnes de l'argent

| Abonnés Creator | CA | Coûts | **Bénéfice net /mois** |
|---|---|---|---|
| 0 | 0 € | 8 € | **−8 €** |
| 1 | 29 € | 11,5 € | **+17,5 €** |
| 5 | 145 € | 25,7 € | **+119 €** |
| 20 | 580 € | 78,7 € | **+501 €** |
| 100 | 2 900 € | 361,6 € | **+2 538 €** |
| 500 | 14 500 € | 1 776 € | **+12 724 €** |

**Ton premier abonné rembourse déjà le site.** Le seuil est à ~1 abonné : le risque
financier de cette activité est de l'ordre d'une dizaine d'euros par mois, pas de
milliers.

---

## 6. Ce qu'il restera à payer une fois que ça marche

| Poste | Quand | Prix |
|---|---|---|
| Base Postgres managée | dès que tu as de vrais clients (la base locale se perd au redéploiement) | 0-7 $/mois |
| ElevenLabs Starter | pour une voix off « studio » au lieu de la voix démo | ~5 $/mois |
| Render plan standard | si FFmpeg manque de RAM avec plusieurs rendus simultanés | ~25 $/mois |
| Publicité (Meta/TikTok) | **ton vrai poste de dépense** : 5 à 20 € par abonné Creator acquis | à ta main |

Le dernier point est le seul qui peut coûter cher. À 29 €/mois et 88 % de marge, tu peux
te permettre jusqu'à ~25 € d'acquisition par abonné avant de perdre de l'argent. Au-delà,
la pub te fait travailler à perte.

---

## 7. En une phrase

**Le site coûte 8 €/mois pour exister, 13 €/an pour avoir un nom, et 0,36 € chaque fois
qu'un client génère une vidéo.** Ton point d'équilibre est à 1 abonné. Tout le reste est
une question de trafic — pas de budget technique.
