# Guide vidéo d'EthnoVigil — atelier de tournage

Cet outil filme l'application telle qu'elle est, sans montage : un navigateur pilote les écrans,
une bannière affiche la légende, une voix la dit, et chaque étape produit un fichier séparé.
L'interface de l'application étant en français, la version anglaise montre les mêmes gestes avec
des légendes et une voix anglaises.

## La voix

Les légendes sont dites par une voix de synthèse de Windows, **hors ligne** : aucun texte ne quitte
la machine, et rien n'est facturé. Julie en français, Zira en anglais — deux voix féminines, choisies
après écoute le 13 décembre 2026. `EVG_VOICE_FR` et `EVG_VOICE_EN` en désignent d'autres parmi celles
qu'énumère `(New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices()`.

La narration est synthétisée **avant** de filmer, et c'est elle qui donne le rythme : une légende
reste affichée le temps que sa phrase soit dite, plus un souffle. Chaque phrase note l'instant où
elle apparaît, et le montage la repose exactement là dans la bande-son. Une vidéo dure donc environ
moitié plus qu'en version muette. `--muet` rend l'ancien comportement : légendes seules, durée
devinée d'après la longueur du texte.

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

Le navigateur vient du cache Playwright déjà présent (`ms-playwright`). Le `ffmpeg` qui s'y trouve
ne sait écrire ni son ni H.264 : `ffmpeg-static`, installé ici, s'en charge. Seul `playwright-core`
est installé pour le pilotage ; le paquet complet n'est pas nécessaire.

## Tourner

```bash
EVG_PASSWORD='…' node record.mjs --role collector --lang fr
EVG_PASSWORD='…' node record.mjs --role collector --lang en
EVG_PASSWORD='…' node record.mjs --role reviewer --lang fr --only 03   # une seule étape
```

- `--role` : `collector`, `reviewer`, `admin`, `science`.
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
15 images/seconde et CRF 40, la voix en Opus à 64 kb/s : environ dix fois moins lourd, sans que le
texte de l'écran devienne flou. Le `.webm` se lit dans tous les navigateurs récents et sur Android,
mais pas dans PowerPoint ni dans WhatsApp, d'où la conversion ci-dessous.

## Convertir en MP4

```bash
npm run convert                              # toutes les vidéos
node convert.mjs --role reviseur --lang en   # un seul dossier
node convert.mjs --force                     # refaire même si le .mp4 existe
```

Un `.mp4` (H.264, CRF 26, `faststart`) est écrit à côté de chaque `.webm`, qui n'est pas touché ;
une vidéo déjà convertie et plus récente que sa source est sautée. Ni les `.webm` ni les `.mp4` ne
sont versionnés.

La commande réclame un `ffmpeg` complet, que celui de Playwright n'est pas : il n'encode que le VP9
et le PNG. Au choix, `npm install ffmpeg-static` ici — rien n'est installé sur la machine — ou
`winget install Gyan.FFmpeg`. Un `ffmpeg` déjà présent ailleurs se désigne par
`EVG_FFMPEG='<chemin>'`. Sans aucun des trois, la commande explique quoi faire et s'arrête sans
rien écrire.

## Le volet scientifique

`--role science` filme ce que les trois rôles laissaient dehors : valider une fiche d'espèce,
chercher les molécules dans LOTUS, trancher molécule par molécule, l'aide documentaire, la synthèse
par plante et le rapport. **Rien n'y est simulé** : le moteur de calcul tourne vraiment, et les
appels au modèle de langage sont de vrais appels, facturés.

Il lui faut donc, en plus du reste :

1. **Le moteur de calcul** en marche, sur le même schéma :
   `DATABASE_URL="<base>?options=-c%20search_path%3Dethnovigil_demo" python -m ethnovigil_science.worker`
   (l'environnement est dans `.tools/science-venv`, voir `ethnovigil_backend/science/README.md`).
2. **Les données LOTUS de l'espèce filmée**, que `seed-demo.mjs` recopie depuis le schéma de travail
   — `EVG_LOTUS_TAXON` choisit l'espèce, par défaut *Psidium guajava*, que LOTUS documente bien.
3. **Une source acceptée portant un résumé autorisé**, sans quoi l'aide documentaire n'a rien à lire.
4. **Une clé d'IA configurée** sur le serveur. Chaque prise des étapes 04 et 05 dépense un appel réel.

Entre deux langues, `node seed-demo.mjs --reset-science` remet la fiche en brouillon, les molécules
en attente, et efface propositions et synthèses : sans cela, la seconde série trouverait le travail
déjà fait et les boutons absents. Les sources et LOTUS, eux, sont conservés.

## Données montrées

Toutes les saisies sont fictives : une enquête du Ndé, une plante nommée « Ngoyè », un usage
digestif, un pseudonyme de répondant. Elles illustrent l'interface et ne documentent aucun savoir
thérapeutique. `seed-demo.mjs` recopie en plus le référentiel scientifique public du schéma de
travail (espèces, métabolites) pour que les écrans d'analyse ne soient pas vides.
