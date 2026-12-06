# Elie Lumeo Creation

Studio de génération de vidéos publicitaires verticales assisté par IA :
script, plans vidéo, voix off et montage automatique.

- `index.html` — page publique
- `app.html` — studio de création
- `checkout.html` — paiement Stripe
- `admin.html` — back-office revenus (données réelles)
- `server/` — API Node (Express), pipelines fal.ai / gratuit / mock

## Déploiement

Voir `DEPLOIEMENT.md` (Render, Docker, domaine, Stripe, e-mails).

## Local

```bash
cd server
cp .env.example .env   # renseigner les clés
npm install
npm start              # http://localhost:8787
```

## Documentation

| Fichier | Contenu |
|---|---|
| `PLAN-DE-LANCEMENT.md` | étapes de mise en ligne, ce qui manque |
| `DEPLOIEMENT.md` | Render pas à pas, pannes courantes |
| `DOMAINE.md` | registrar, DNS, transfert |
| `COUTS.md` | coûts réels, seuil de rentabilité |
| `server/README.md` | API, schémas fal, webhooks |
