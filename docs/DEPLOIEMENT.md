# Déploiement

## Comment ça marche

À chaque commit poussé sur `main` ou sur une branche de lot (`lot/...`), GitHub Actions (`.github/workflows/ci.yml`) :

1. vérifie le projet : types, style, tests unitaires, parcours Playwright ;
2. si tout est au vert, construit l'application et la range dans la branche `gh-pages` (`scripts/deploy-pages.sh`).

| Branche        | Dossier dans `gh-pages` | Adresse                                                      |
| -------------- | ----------------------- | ------------------------------------------------------------ |
| `main`         | racine                  | `https://herve-obe.github.io/Labo-Sono/`                     |
| `lot/L0-socle` | `apercu/lot-L0-socle/`  | `https://herve-obe.github.io/Labo-Sono/apercu/lot-L0-socle/` |
| `lot/<nom>`    | `apercu/lot-<nom>/`     | `https://herve-obe.github.io/Labo-Sono/apercu/lot-<nom>/`    |

L'aperçu d'une branche de lot est retiré quand la branche est supprimée. Aucun secret n'est nécessaire.

## Réglage à faire une seule fois par Hervé : activer GitHub Pages

Sans ce réglage, les adresses ci-dessus répondent « 404 : There isn't a GitHub Pages site here ».

Les libellés sont donnés en français, puis en anglais entre parenthèses, selon la langue de ton compte GitHub.

1. Ouvre `https://github.com/Herve-obe/Labo-Sono` dans ton navigateur, connecté à ton compte.
2. Sous le nom du dépôt, clique sur l'onglet **Paramètres** (**Settings**). S'il n'apparaît pas, clique sur le menu **...** à droite des onglets, puis sur **Paramètres**.
3. Dans la colonne de gauche, section « Code, planification et automatisation » (« Code, planning, and automation »), clique sur **Pages**.
4. Sous « Génération et déploiement » (« Build and deployment »), dans le menu **Source**, choisis **Déployer à partir d'une branche** (**Deploy from a branch**).
5. Juste en dessous, dans le menu déroulant de la branche (il affiche « Aucun » ou « None »), choisis **gh-pages**.
6. Dans le menu déroulant du dossier, laisse **/ (root)**.
7. Clique sur **Enregistrer** (**Save**).
8. Attends quelques minutes, puis ouvre `https://herve-obe.github.io/Labo-Sono/apercu/lot-L0-socle/`. Si la page « 404 » s'affiche encore, attends quelques minutes et recharge la page.

Ne coche rien d'autre sur cette page (pas de domaine personnalisé).

À savoir :

- l'adresse racine `https://herve-obe.github.io/Labo-Sono/` répondra « 404 » tant qu'aucun lot n'est fusionné dans `main`. Ce n'est pas une panne : avant la fusion, seule l'adresse d'aperçu existe ;
- les libellés français ci-dessus sont ceux de la documentation de GitHub en français. Si ton écran est en anglais, suis les libellés entre parenthèses.

## Point à vérifier après l'activation

La documentation de GitHub indique que les commits poussés par un workflow avec le jeton `GITHUB_TOKEN` ne déclenchent pas de construction GitHub Pages. Notre déploiement pousse dans `gh-pages` avec ce jeton. Je n'ai pas pu vérifier le comportement réel tant que Pages n'est pas activé sur ce dépôt.

- À l'activation (étape 7), GitHub devrait publier l'état courant de `gh-pages`, et le premier aperçu s'afficher. C'est une hypothèse, non vérifiée sur ce dépôt : si l'aperçu ne s'affiche pas après dix minutes, dis-le-moi.
- Au commit suivant, on contrôle que le site se met bien à jour. Si ce n'est pas le cas, le déploiement sera basculé sur la publication officielle par GitHub Actions (source « GitHub Actions » dans le même écran), en gardant `gh-pages` comme stockage des aperçus. Ce changement touche `ci.yml` et te demandera un nouveau clic dans le même écran (menu **Source**), que je te décrirai.

## Sources

- GitHub Docs, « Configuring a publishing source for your GitHub Pages site », consulté le 09/12/2026 : https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- Version française de la même page : https://docs.github.com/fr/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
