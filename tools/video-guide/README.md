# Guide vidéo d'EthnoVigil — atelier de tournage

Cet outil filme l'application telle qu'elle est, sans montage : un navigateur pilote les écrans,
une bannière affiche la légende, et chaque étape produit un fichier séparé. Il n'ajoute aucune voix
hors champ : il n'y a pas d'outil de synthèse vocale sur la machine, et les légendes incrustées
tiennent ce rôle. L'interface de l'application étant en français, la version anglaise montre
les mêmes gestes avec des légendes anglaises.

## Ce qu'il faut avant de tourner

1. **Une base de démonstration**, jamais la base de travail. Ici : le schéma `ethnovigil_demo`
   de la base `ethnovigil_recettes`, créé puis migré avec
   `DATABASE_URL="<base>?options=-c%20search_path%3Dethnovigil_demo" npm run db:migrate`.
2. **Trois comptes** créés avec `npm run user:create` sur cette URL, puis dotés d'un numéro de
   téléphone : Manuela Ndongo (enquêteur), Michaella Kouamouo (réviseur), Husein Menakam
   (administrateur).
3. **Le backend** démarré sur ce schéma (port 3000) et **le frontend** servi (port 4200).
4. **Le mot de passe de démonstration** dans `EVG_PASSWORD`. Il ne doit jamais être écrit dans le
   dépôt ni prononcé dans une vidéo ; les scénarios montrent le champ, jamais son contenu en clair.

Le navigateur et `ffmpeg` viennent du cache Playwright déjà présent (`ms-playwright`). Seul
`playwright-core` est installé ici : le paquet complet n'est pas nécessaire.

## Tourner

```bash
EVG_PASSWORD='…' node record.mjs --role collector --lang fr
EVG_PASSWORD='…' node record.mjs --role collector --lang en
EVG_PASSWORD='…' node record.mjs --role reviewer --lang fr --only 03   # une seule étape
```

- `--role` : `collector`, `reviewer`, `admin`.
- `--lang` : `fr` ou `en`.
- `--only <préfixe>` : rejoue une étape sans refaire la série ; le profil du navigateur est
  conservé, donc l'étape retrouve ce que la précédente a laissé.
- `--out <dossier>` : par défaut `docs/guide/videos`.

Une série complète repart d'un profil neuf. Si une étape casse, le tournage s'arrête, laisse une
capture dans `.record/<rôle>-<langue>/` et ne publie rien pour cette étape.

## Pourquoi un fichier par étape

Le brouillon d'une fiche vit dans IndexedDB, dans le profil du navigateur. Les étapes partagent
donc le profil (`.profile/<rôle>-<langue>`) mais pas le contexte : fermer le contexte termine la
vidéo, rouvrir le profil retrouve les données. Chaque mini-vidéo ouvre la fiche là où la
précédente l'a laissée et se termine par un enregistrement.

## Poids des fichiers

Playwright écrit un VP9 généreux (≈ 65 Ko par seconde). Chaque vidéo est ré-encodée à
15 images/seconde et CRF 40 : environ dix fois moins lourd, sans que le texte de l'écran devienne
flou. Le format reste `.webm`, le seul que sache écrire le `ffmpeg` livré avec Playwright ; il se
lit dans tous les navigateurs récents et sur Android, mais pas dans PowerPoint ni dans WhatsApp.
Pour obtenir du `.mp4`, il faudrait installer un `ffmpeg` complet (avec H.264) sur la machine.

## Données montrées

Toutes les saisies sont fictives : une enquête du Ndé, une plante nommée « Ngoyè », un usage
digestif, un pseudonyme de répondant. Elles illustrent l'interface et ne documentent aucun savoir
thérapeutique. `seed-demo.mjs` recopie en plus le référentiel scientifique public du schéma de
travail (espèces, métabolites) pour que les écrans d'analyse ne soient pas vides.
