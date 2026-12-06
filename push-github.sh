#!/usr/bin/env bash
# Envoie le projet Elie Lumeo Creation sur GitHub, sans texte à remplacer.
#
#   bash push-github.sh
#
# Le script te demande ton identifiant GitHub et ton jeton, puis fait tout.
# Rien n'est deviné, rien n'est écrit en dur.

set -uo pipefail

REPO="elielumeocreation"

echo
echo "=== Envoi du projet sur GitHub ==="
echo

# 1. on vérifie qu'on est bien dans le projet
if [ ! -f "server/server.js" ] || [ ! -f "render.yaml" ]; then
  echo "✘ Ce dossier n'est pas le projet."
  echo "  Place-toi dans le dossier décompressé :  cd elielumeocreation"
  exit 1
fi
echo "✔ Projet détecté : $(pwd)"

if [ ! -d ".git" ]; then
  echo "✘ Le dossier .git est absent (l'archive a peut-être été décompressée partiellement)."
  exit 1
fi
echo "✔ Historique Git présent : $(git rev-list --count HEAD) commits"

# 2. identifiant GitHub
echo
read -r -p "Ton identifiant GitHub (celui de github.com/TON-PROFIL) : " LOGIN
LOGIN="${LOGIN// /}"
if [ -z "$LOGIN" ]; then echo "✘ Identifiant vide."; exit 1; fi

# 3. jeton (saisie masquée)
echo
echo "Il faut un jeton personnel (pas ton mot de passe)."
echo "GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic)"
echo "→ Generate new token → coche « repo » → copie le jeton ghp_…"
echo
read -r -s -p "Colle ton jeton ici (il ne s'affichera pas) : " TOKEN
echo
if [ -z "$TOKEN" ]; then echo "✘ Jeton vide."; exit 1; fi

# 4. nom de la branche
git branch -M main >/dev/null 2>&1

# 5. remote
URL_CLEAN="https://github.com/${LOGIN}/${REPO}.git"
URL_PUSH="https://${LOGIN}:${TOKEN}@github.com/${LOGIN}/${REPO}.git"

git remote remove origin >/dev/null 2>&1 || true
git remote add origin "$URL_CLEAN"

echo
echo "→ Envoi vers ${URL_CLEAN} …"
echo

# 6. push avec le jeton en éphémère (écrit puis retiré de .git/config)
git remote set-url origin "$URL_PUSH"
if OUT=$(git push -u origin main 2>&1); then
  git remote set-url origin "$URL_CLEAN"   # le jeton ne reste pas dans .git/config
  echo "✔ Envoyé."
  echo
  echo "  Ton dépôt : https://github.com/${LOGIN}/${REPO}"
  echo
  echo "  Étape suivante :"
  echo "  render.com → New → Blueprint → sélectionne le dépôt"
  echo "  Render lit render.yaml et te demande les variables (FAL_KEY, STRIPE…)."
  exit 0
fi

git remote set-url origin "$URL_CLEAN"
echo "✘ Échec de l'envoi. Message de Git :"
echo
echo "$OUT" | sed 's/^/  /'
echo
case "$OUT" in
  *"Repository not found"*)
    echo "  → Le dépôt n'existe pas encore, ou le nom ne correspond pas."
    echo "    Crée-le : github.com → New repository → nom « ${REPO} » → Private"
    echo "    → ne coche AUCUNE case (README / .gitignore)."
    ;;
  *"Authentication failed"*|*"Invalid username or password"*)
    echo "  → Le jeton est refusé. Vérifie :"
    echo "    · il commence par ghp_ (jeton classic) ou github_pat_ (fine-grained)"
    echo "    · la case « repo » est cochée"
    echo "    · il n'a pas expiré"
    ;;
  *"rejected"*|*"non-fast-forward"*)
    echo "  → Le dépôt distant contient déjà des fichiers (README créé à la création)."
    echo "    Le plus simple : supprime le dépôt sur GitHub et recrée-le sans rien cocher."
    ;;
  *"Permission denied"*|*"could not read Username"*)
    echo "  → Le jeton n'a pas été transmis. Relance le script et colle-le à nouveau."
    ;;
esac
exit 1
