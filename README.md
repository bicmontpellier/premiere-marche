# Site Première Marche

Site de la **promo en cours** du programme Première Marche du BIC de Montpellier : calendrier en escalier, pages de séance, infos pratiques, engagement et financement, annuaire protégé par mot de passe.

Adresse : https://bicmontpellier.github.io/premiere-marche/
Administration : https://bicmontpellier.github.io/premiere-marche/admin/

## Principe : une promo publiée à la fois

- Chaque promo est un fichier `src/promos/<identifiant>.yml` (nom, couleurs, bannière, dates, séances). Sa bannière est dans `src/promos/img/`.
- Le réglage `promo_en_cours` de `src/_data/site.json` choisit **la seule promo publiée**. Les autres restent dans le dépôt, archivées : aucune de leurs pages, images ou données n'est construite.
- L'annuaire (projets, porteurs, coordonnées) est dans le dépôt **privé** `bicmontpellier/premiere-marche-contacts`. Au déploiement, celui de la promo en cours est chiffré avec le mot de passe de la promo : le site public et ce dépôt ne contiennent jamais les coordonnées en clair.

## Nouvelle session

1. Admin > Promos : dupliquer la dernière promo, renseigner identifiant, code, nom (ou « À baptiser »), dates, couleurs, séances.
2. Dépôt privé : créer le dossier `<identifiant>/` avec `projets.yml` et `fichiers/`.
3. GitHub > Settings > Secrets > Actions : remplacer `ANNUAIRE_MOT_DE_PASSE` par le mot de passe de la nouvelle promo.
4. Admin > Réglages : choisir la nouvelle promo comme promo en cours. Le site bascule entièrement.

## Escalier

Les séances de type « marche » (ateliers) forment le parcours en marches, qui monte de gauche à droite ; la dernière est le sommet (finale).

Types de séance :

| Type | Affichage |
|---|---|
| Marche | une marche numérotée de l'escalier |
| Événement hors programme | un **palier** non numéroté, inséré à sa date entre deux marches (option « facultatif », lieu libre). Signalé en « À noter aussi » sous la prochaine marche s'il tombe avant. Daté après la finale, il passe dans « Et après » |
| En continu | une note au-dessus de l'escalier (ex. permanences experts) |
| Après la finale | une note « Et après » au-dessus de l'escalier |

La feuille de présence n'est rappelée que sur les marches (ateliers cofinancés).

Pour prévisualiser l'escalier à une autre date : ajouter `?date=2026-10-21` ou `#date-2026-10-21` à l'adresse.

## Secrets du dépôt

| Secret | Contenu |
|---|---|
| `ANNUAIRE_MOT_DE_PASSE` | mot de passe de la promo en cours (sans lui, la publication s'arrête) |
| `CONTACTS_TOKEN` | clé fine-grained, lecture seule (Contents : read) sur `premiere-marche-contacts` |

Dans le dépôt privé, le secret `SITE_TOKEN` (clé fine-grained sur `premiere-marche`, Contents : read and write) permet de republier le site à chaque modification de l'annuaire.

## Sur un poste

```
npm install
npm start            # site local, sans annuaire chiffré
npm run build        # site complet ; cherche l'annuaire dans ../premiere-marche-contacts, mot de passe de test « demo »
```

## Sécurité de l'annuaire

AES-256-GCM, clé dérivée du mot de passe (PBKDF2-SHA256, 310 000 itérations), déchiffrement dans le navigateur. C'est un verrou contre les robots et les curieux : toute personne qui connaît le mot de passe peut le transmettre. Changer de mot de passe à chaque promo.

Technique : Eleventy 3, Sveltia CMS, GitHub Actions et GitHub Pages, police Archivo (licence SIL OFL) servie par le site.
