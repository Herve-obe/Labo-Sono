#!/usr/bin/env bash
# Publie un dossier construit dans la branche gh-pages (site GitHub Pages).
#
# Usage :
#   deploy-pages.sh <dossier construit> <sous-dossier du site> <message de commit>
#   deploy-pages.sh --remove <sous-dossier du site> <message de commit>
#
# Sous-dossier vide ("") : publication à la racine du site. Tout y est remplacé,
# sauf le dossier apercu/ (aperçus des branches de lot) et le fichier .nojekyll.
# Sous-dossier non vide (par exemple apercu/lot-L0-socle) : seul ce dossier est remplacé.
#
# Appelé par l'intégration continue (.github/workflows/ci.yml), depuis la racine du dépôt.
set -euo pipefail

BRANCH="gh-pages"

if [ "${1:-}" = "--remove" ]; then
  MODE="remove"
  SOURCE=""
  TARGET="${2:?sous-dossier manquant}"
  MESSAGE="${3:?message manquant}"
else
  MODE="publish"
  SOURCE="$(cd "${1:?dossier construit manquant}" && pwd)"
  TARGET="${2-}"
  MESSAGE="${3:?message manquant}"
  if [ ! -f "$SOURCE/index.html" ]; then
    echo "Erreur : $SOURCE ne contient pas d'index.html." >&2
    exit 1
  fi
fi

# Garde-fou : le sous-dossier ne doit jamais sortir du site.
case "$TARGET" in
  /* | *..*)
    echo "Erreur : sous-dossier refusé ($TARGET)." >&2
    exit 1
    ;;
esac

# Dans l'intégration continue, l'envoi s'authentifie avec le jeton fourni par GitHub Actions.
# Sur un poste de développement, l'adresse du dépôt d'origine est utilisée telle quelle.
if [ -n "${GITHUB_TOKEN:-}" ] && [ -n "${GITHUB_REPOSITORY:-}" ]; then
  REMOTE_URL="https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
else
  REMOTE_URL="$(git remote get-url origin)"
fi
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

publish_once() {
  rm -rf "$WORK/site"
  if git ls-remote --exit-code --heads "$REMOTE_URL" "$BRANCH" >/dev/null 2>&1; then
    git clone --quiet --depth 1 --branch "$BRANCH" "$REMOTE_URL" "$WORK/site"
  else
    # Première publication : la branche n'existe pas encore.
    git init --quiet --initial-branch "$BRANCH" "$WORK/site"
    git -C "$WORK/site" remote add origin "$REMOTE_URL"
  fi

  cd "$WORK/site"
  # Pas de traitement Jekyll : les fichiers sont servis tels quels.
  touch .nojekyll

  if [ "$MODE" = "remove" ]; then
    rm -rf "./$TARGET"
  elif [ -z "$TARGET" ]; then
    find . -mindepth 1 -maxdepth 1 ! -name .git ! -name apercu ! -name .nojekyll -exec rm -rf {} +
    cp -R "$SOURCE"/. .
  else
    rm -rf "./$TARGET"
    mkdir -p "./$TARGET"
    cp -R "$SOURCE"/. "./$TARGET"/
  fi

  git add --all
  if git diff --cached --quiet; then
    echo "Rien à publier : le site est déjà à jour."
    cd - >/dev/null
    return 0
  fi
  git -c user.name="github-actions[bot]" \
    -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
    commit --quiet -m "$MESSAGE"
  local status=0
  git push --quiet origin "$BRANCH" || status=$?
  cd - >/dev/null
  return "$status"
}

# Si une autre publication est passée entre le clonage et l'envoi, on recommence.
for attempt in 1 2 3 4; do
  if publish_once; then
    echo "Publication terminée."
    exit 0
  fi
  echo "Envoi refusé (tentative $attempt) : nouvelle tentative."
  sleep $((attempt * 3))
done

echo "Erreur : publication impossible après 4 tentatives." >&2
exit 1
