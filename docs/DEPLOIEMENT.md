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

### Version locale (depuis le lot L1)

`pnpm build` construit deux choses et les range dans `packages/app/dist`, le dossier publié :

- la PWA, comme au lot L0 ;
- la version locale : un seul fichier, `telecharger/labo-sono.html` (environ 0,74 Mo), qui s'ouvre par double-clic depuis un disque dur ou une clé USB, sans serveur et sans Internet.

Chaque site publié (racine et aperçus) porte donc son propre fichier, à l'adresse du site suivie de `telecharger/labo-sono.html`. Le lien « Télécharger la version locale », en bas à droite de l'application, y mène. Le fichier n'est pas gardé dans le cache hors ligne de la PWA : il faut une connexion pour le télécharger, plus aucune ensuite. Pour mettre à jour la version locale, on télécharge le nouveau fichier et on remplace l'ancien (D-020, D-026, D-032).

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

## Vérifié après l'activation (09/12/2026)

GitHub Pages a été activé par Hervé. Constaté ensuite :

- l'aperçu `apercu/lot-L0-socle/` répond et sert le dernier déploiement ;
- après la fusion du lot L0 dans `main`, la racine du site a répondu moins de deux minutes après la fin du déploiement ;
- chaque envoi du workflow dans `gh-pages` déclenche bien la publication (exécution « pages build and deployment » visible dans l'onglet Actions). La documentation de GitHub indique que les commits poussés avec le jeton `GITHUB_TOKEN` ne déclenchent pas de construction ; sur ce dépôt, la publication se fait. Si elle cessait un jour, le repli serait la source « GitHub Actions » dans le même écran de réglage.

## Sources

- GitHub Docs, « Configuring a publishing source for your GitHub Pages site », consulté le 09/12/2026 : https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- Version française de la même page : https://docs.github.com/fr/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
