# Déploiement sur un VPS Infomaniak — guide pas à pas

> **Pourquoi ce guide ?** Sur Render (plan free), le disque persistant est impossible :
> **tous les comptes et toutes les vidéos sont effacés à chaque redéploiement**.
> Un VPS Infomaniak garde tout, pour moins cher, et tu peux y brancher Docker.

---

## 1. Quelle offre choisir (vérifié novembre 2026)

| Offre | Prix | Ce que ça donne | Verdict |
|---|---|---|---|
| **VPS Lite 4 vCPU / 8 Go / 160 Go** | **18 CHF/mois** (~20 €) | SSH root, Docker possible, trafic illimité 500 Mb/s | ✅ **le bon choix** |
| VPS Lite 2 vCPU / 4 Go / 60 Go | 7,20 CHF/mois | Docker passe, mais FFmpeg sur 4 plans sera juste | ⚠ acceptable pour tester |
| Cloud Server 4 vCPU / 12 Go | 29 €/mois | SLA 99,99 %, snapshot inclus | 💰 inutile au début |
| Hébergement Web mutualisé | 5,75 €/mois | PHP/MySQL, Node.js **sans Docker, sans FFmpeg** | ❌ **ne convient pas** |

**Trois pièges à connaître avant de payer :**

1. **Le prix affiché est mensuel mais l'engagement est annuel** — les 12 mois sont prélevés d'un coup. Pour le 4 vCPU/8 Go : ~216 CHF d'un seul coup, pas 18 € par mois.
2. **VPS Lite = non managé.** Personne ne configure ton serveur à ta place. Ce guide le fait, mais tu dois savoir lire un message d'erreur.
3. **Pas de snapshot sur VPS Lite.** Aucune sauvegarde automatique : si tu casses quelque chose, c'est perdu. Étape 7 y remédie.

**Pourquoi 8 Go de RAM ?** Le rendu vidéo lance FFmpeg sur 4 plans en parallèle. Sur 2 Go, le processus est tué et le client reçoit une vidéo cassée. C'est le seul poste où économiser coûte un client.

---

## 2. Commander le serveur

1. infomaniak.com → **Manager** → créer un compte (ou se connecter).
2. **Commander** → **VPS Lite** → configuration **4 vCPU / 8 Go / 160 Go**.
3. **Système** : **Ubuntu 24.04 LTS** (le plus documenté, Docker officiel).
4. **Clé SSH** : n'en crée pas ici, tu la fourniras à l'étape 3. Choisis l'authentification par mot de passe pour la première connexion.
5. Payer, puis attendre l'e-mail « serveur prêt » (2 à 5 minutes).

Tu reçois : une **adresse IP** (ex. `185.194.xx.xx`) et un **mot de passe root**.

---

## 3. Première connexion et sécurisation

Depuis ton ordinateur (PowerShell sous Windows, Terminal sous Mac) :

```bash
ssh root@ADRESSE_IP
```

Puis, sur le serveur, **dans cet ordre** :

```bash
# 3.1 mises à jour
apt update && apt upgrade -y

# 3.2 utilisateur dédié (ne jamais travailler en root)
adduser lumeo
usermod -aG sudo lumeo

# 3.3 pare-feu : on n'ouvre que le strict nécessaire
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# 3.4 mises à jour de sécurité automatiques
apt install -y unattended-upgrades
dpkg-reconfigure --priority=low unattended-upgrades

# 3.5 échanger le mot de passe contre une clé SSH (depuis TON ordinateur)
exit
```

Sur **ton ordinateur**, génère une clé et envoie-la :

```bash
ssh-keygen -t ed25519 -C "lumeo-vps"        # Entrée trois fois
ssh-copy-id lumeo@ADRESSE_IP                 # demande le mot de passe de lumeo
ssh lumeo@ADRESSE_IP                         # doit entrer SANS mot de passe
```

Puis **désactive le mot de passe** (sinon les robots testent root en boucle) :

```bash
# de retour sur le serveur, en tant que lumeo :
sudo sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
sudo sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config
sudo systemctl restart ssh
```

⚠️ **Avant de fermer la session** : ouvre un deuxième terminal et vérifie que `ssh lumeo@IP` passe toujours. Si tu te trompes ici, tu perds l'accès au serveur.

---

## 4. Installer Docker

```bash
sudo apt install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo usermod -aG docker lumeo
# se déconnecter / reconnecter pour que le groupe prenne effet
```

Vérification : `docker run --rm hello-world` doit afficher « Hello from Docker! ».

---

## 5. Récupérer le code

```bash
sudo mkdir -p /opt/lumeo && sudo chown lumeo:lumeo /opt/lumeo
git clone https://github.com/eliesst-sketch/elielumeocreation.git /opt/lumeo
cd /opt/lumeo
```

---

## 6. Le fichier `.env` (les clés, sur le serveur uniquement)

```bash
nano /opt/lumeo/server/.env
```

Contenu (remplace les valeurs entre `< >`) :

```ini
NODE_ENV=production
PORT=8080
PUBLIC_URL=https://elielumeocreation.com
ADMIN_EMAILS=<ton@email.fr>
AI_MODE=paid
FAL_KEY=<ta clé fal, 72 caractères avec le :>
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
RESEND_API_KEY=
OPENAI_API_KEY=
```

Puis **protéger le fichier** :

```bash
chmod 600 /opt/lumeo/server/.env
```

> Le `.gitignore` empêche déjà ce fichier de partir sur GitHub : il ne vit que sur le serveur.

---

## 7. Lancer le site (avec redémarrage automatique)

Remplacer le dernier bloc du `Dockerfile` par un `docker-compose.yml`, qui gère **le disque persistant** et **le redémarrage après reboot** :

```bash
nano /opt/lumeo/docker-compose.yml
```

```yaml
services:
  lumeo:
    build: .
    container_name: lumeo
    restart: unless-stopped
    ports:
      - "8080:8080"
    env_file: ./server/.env
    volumes:
      # base clients + vidéos générées : SURVIVENT aux mises à jour
      - lumeo-data:/app/server/data
    shm_size: 256m
volumes:
  lumeo-data:
```

```bash
cd /opt/lumeo
docker compose up -d --build      # ~4 minutes la première fois (FFmpeg)
docker compose logs -f            # Ctrl+C pour sortir
```

Tu dois voir :
```
Elie Lumeo Creation server → http://localhost:8080
```

---

## 8. Nginx + HTTPS (le cadenas)

Attends que le domaine pointe vers le serveur (étape 9) **avant** cette étape.

```bash
sudo apt install -y nginx
sudo tee /etc/nginx/sites-available/lumeo > /dev/null <<'EOF'
server {
    listen 80;
    server_name elielumeocreation.com www.elielumeocreation.com;

    client_max_body_size 200M;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        # les rendus vidéo peuvent dépasser 5 minutes
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }
}
EOF
sudo ln -sf /etc/nginx/sites-available/lumeo /etc/nginx/sites-enabled/lumeo
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Puis le certificat gratuit :

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d elielumeocreation.com -d www.elielumeocreation.com
```

Certbot configure HTTPS et **renouvelle automatiquement**. Vérifie avec : `sudo certbot renew --dry-run`.

---

## 9. Brancher le domaine (Amen.fr)

Dans le Manager Infomaniak, note l'**IP publique** du VPS. Puis chez Amen.fr → ton domaine → **Zone DNS** :

| Type | Nom | Valeur | TTL |
|---|---|---|---|
| A | `@` | `ADRESSE_IP` | 300 |
| A | `www` | `ADRESSE_IP` | 300 |

⚠️ **Supprime tout enregistrement A ou CNAME existant** sur `@` et `www` (Amen place souvent une page de parking par défaut : elle empêcherait ton site de s'afficher).

Propagation : 5 minutes à 24 h. Vérifie avec `dig elielumeocreation.com +short` — tu dois voir ton IP.

---

## 10. Sauvegardes (indispensable : VPS Lite n'en a pas)

Un script quotidien qui exporte la base et les vidéos, à garder **hors du serveur**.

```bash
nano /opt/lumeo/backup.sh
```

```bash
#!/usr/bin/env bash
set -euo pipefail
DEST=/opt/backups
mkdir -p "$DEST"
docker run --rm -v lumeo_lumeo-data:/data -v "$DEST":/backup alpine \
  tar czf "/backup/lumeo-$(date +%F).tar.gz" -C /data .
find "$DEST" -name 'lumeo-*.tar.gz' -mtime +14 -delete
```

```bash
chmod +x /opt/lumeo/backup.sh
sudo crontab -e
# ajouter cette ligne (tous les jours à 4 h du matin) :
0 4 * * * /opt/lumeo/backup.sh
```

**Teste une restauration une fois** — une sauvegarde jamais testée n'est pas une sauvegarde.

---

## 11. Mettre à jour le site

```bash
cd /opt/lumeo
git pull
docker compose up -d --build
```

Le volume `lumeo-data` n'est pas touché : **les comptes et les vidéos restent**.

---

## 12. Coût réel mensuel

| Poste | Montant |
|---|---|
| VPS Lite 4 vCPU / 8 Go | ~20 € |
| Domaine `.com` (déjà commandé) | ~1 €/mois |
| fal.ai (à l'usage, ~0,37 €/vidéo vendue 29 €) | variable |
| Stripe (1,5 % + 0,25 € par paiement) | variable |
| **Fixe** | **~21 €/mois** |

Contre ~8 € sur Render Starter **sans disque persistant fiable** et avec 15 minutes de mise en veille. À partir de quelques clients, le VPS est le bon choix.

---

## 13. Ce qui reste à faire après le déploiement

| Étape | Bloquant pour |
|---|---|
| Clés Stripe (`sk_test_…` puis `sk_live_…`) | encaisser |
| Webhook Stripe → `https://elielumeocreation.com/api/stripe/webhook` | livrer les crédits après paiement |
| Resend + SPF/DKIM | les clients activent leur compte |
| 5 $ de crédit OpenAI | scripts sur mesure |

Contrôle final, depuis n'importe quel ordinateur :

```bash
node server/check-deploy.js https://elielumeocreation.com
```

16 points vérifiés, dont la fermeture de `/server/data/db.json` et l'état réel de fal/Stripe.
