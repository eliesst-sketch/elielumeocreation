# ============================================================
#  Lumeo — image de production
#  FFmpeg est installé dans l'image : le montage vidéo en dépend.
# ============================================================
FROM node:22-bookworm-slim

# ffmpeg + polices pour les sous-titres éventuels
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# dépendances d'abord (cache de couche)
COPY server/package*.json ./server/
RUN cd server && npm ci --omit=dev

# code applicatif (le serveur sert aussi le front : ../)
COPY server ./server
# Les pages HTML à la racine. `COPY *.css *.js ./` ferait échouer le build si aucun
# fichier ne correspond (il n'y en a plus à la racine) : on ne copie que le HTML.
COPY *.html ./
COPY css ./css
COPY js ./js

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

# vérification de santé par l'hébergeur
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

WORKDIR /app/server
CMD ["node", "server.js"]
