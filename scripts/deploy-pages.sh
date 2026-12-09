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

# Le script ne travaille que dans sa propre copie temporaire : il ignore tout dépôt Git désigné
# par l'environnement de l'appelant.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_COMMON_DIR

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

# Une tentative de publication. Le corps s'exécute dans un sous-shell (parenthèses) :
# le changement de dossier ne sort pas de la fonction, et `set -e` y arrête la tentative
# à la première commande en échec. Pour que `set -e` reste actif, la fonction ne doit
# JAMAIS être appelée dans un `if`, un `&&`, un `||` ou un `!` (bash l'y désactive).
# Codes de retour : 0 = publié ou déjà à jour ; 75 = envoi refusé, à retenter ;
# autre = échec d'une étape (réseau, copie), à retenter aussi.
publish_once() (
  set -euo pipefail

  if [ "$MODE" = "publish" ] && [ ! -f "$SOURCE/index.html" ]; then
    echo "Erreur : $SOURCE ne contient plus d'index.html." >&2
    exit 1
  fi

  rm -rf "$WORK/site"
  if git ls-remote --exit-code --heads "$REMOTE_URL" "$BRANCH" >/dev/null 2>&1; then
    git clone --quiet --depth 1 --branch "$BRANCH" "$REMOTE_URL" "$WORK/site"
  else
    # Soit la branche n'existe pas encore (première publication), soit le dépôt distant
    # ne répond pas. On ne crée une branche neuve que si le dépôt répond bien.
    git ls-remote "$REMOTE_URL" >/dev/null 2>&1
    git init --quiet --initial-branch "$BRANCH" "$WORK/site"
    git -C "$WORK/site" remote add origin "$REMOTE_URL"
  fi

  cd "$WORK/site"
  # Garde-fou : aucune suppression en dehors de la copie de travail temporaire.
  expected="$(cd "$WORK" && pwd -P)/site"
  if [ "$(pwd -P)" != "$expected" ] || [ "$(git rev-parse --absolute-git-dir)" != "$expected/.git" ]; then
    echo "Erreur : dossier de travail ou dépôt Git inattendu ($(pwd -P))." >&2
    exit 1
  fi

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
    exit 0
  fi
  git -c user.name="github-actions[bot]" \
    -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
    commit --quiet -m "$MESSAGE"
  # Jamais d'envoi forcé : si une autre publication est passée entre-temps, on recommence.
  git push --quiet origin "$BRANCH" || exit 75
)

for attempt in 1 2 3 4; do
  # Appel nu, hors de toute condition (voir le commentaire de publish_once).
  set +e
  publish_once
  status=$?
  set -e
  if [ "$status" -eq 0 ]; then
    echo "Publication terminée."
    exit 0
  fi
  if [ "$status" -eq 75 ]; then
    echo "Envoi refusé (tentative $attempt) : nouvelle tentative."
  else
    echo "Échec d'une étape (tentative $attempt, code $status) : nouvelle tentative." >&2
  fi
  sleep $((attempt * 3))
done

echo "Erreur : publication impossible après 4 tentatives." >&2
exit 1
