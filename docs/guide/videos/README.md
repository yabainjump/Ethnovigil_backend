# Guide vidéo d'EthnoVigil

Des mini-vidéos, une par geste, filmées dans l'application telle qu'elle fonctionne, et commentées par
une voix. Chaque rôle a son dossier, et chaque dossier ses deux langues. Elles se regardent une par une,
avant de partir sur le terrain, sans attendre un film entier.

| Rôle | Dossier | Ce qu'on y voit |
| --- | --- | --- |
| Enquêteur — Manuela Ndongo | [`enqueteur/`](enqueteur/) | Se connecter, créer une enquête, documenter une plante, dire l'usage et la dose, consigner la source, photographier, envoyer. |
| Réviseur — Michaella Kouamouo | [`reviseur/`](reviseur/) | Recevoir les fiches, harmoniser les termes rapportés, examiner les molécules trouvées dans la littérature, lire toute l'étude. |
| Administrateur — Husein Menakam | [`administrateur/`](administrateur/) | La console, les comptes et leurs rôles, les lieux proposés aux enquêteurs, le journal des décisions. |
| Science et IA — Michaella Kouamouo | [`science/`](science/) | Valider une fiche d’espèce, chercher les molécules dans LOTUS, trancher molécule par molécule, l’aide documentaire, la synthèse par plante, le rapport. |

Dans chaque dossier : `fr/` pour le français, `en/` pour l'anglais, et dans chacun un `README.md` qui
liste les vidéos avec leur durée et leur poids.

## Ce qu'il faut savoir avant de les montrer

- **L'application est en français.** Les vidéos anglaises montrent les mêmes écrans et les mêmes gestes,
  avec des légendes anglaises. Traduire l'interface elle-même est un autre chantier.
- **Une voix dit les légendes**, et elles restent incrustées en bas de l'image : on peut donc les
  regarder sans le son, dans une salle bruyante ou sur un téléphone sans écouteurs. C'est une voix
  de synthèse de Windows — Julie en français, Zira en anglais —, produite sur la machine de tournage
  sans qu'aucun texte ne parte sur un service distant.
- **Les données du terrain sont fictives.** Une enquête du Ndé, une plante appelée « Ngoyè », un usage
  digestif, un répondant désigné par un pseudonyme. Rien de tout cela ne documente un savoir
  thérapeutique réel, et aucune fiche de terrain véritable n'apparaît à l'écran.
- **Le volet scientifique, lui, n'est pas simulé.** Dans le dossier `science/`, le calcul tourne
  vraiment (503 relations molécule-espèce trouvées dans LOTUS pour le goyavier), la source citée est
  un article réel en accès ouvert sous licence `cc by`, et les propositions du modèle de langage sont
  de vrais appels, facturés, dont la réponse apparaît à l'image telle qu'elle est arrivée. Ce que les
  vidéos montrent là s'est réellement produit le 13 décembre 2026.
- **Deux formats possibles.** Le tournage produit du `.webm` (VP9), qui se lit dans tous les navigateurs
  récents et sur Android, mais ni dans PowerPoint ni dans WhatsApp. Pour ces deux-là, `npm run convert`
  dans l'atelier écrit un `.mp4` (H.264) à côté de chaque vidéo, sans toucher à l'original. La commande
  réclame un `ffmpeg` complet : celui livré avec Playwright, qui sert à compresser les prises, n'encode
  que le VP9.

## Où sont les fichiers

**Les vidéos ne sont pas versionnées**, ni les `.webm` ni les `.mp4` : elles pèsent plusieurs mégaoctets
chacune et se retournent en une commande. Dans un dépôt fraîchement cloné, ces dossiers ne contiennent donc
que leurs index. Les fichiers eux-mêmes vivent sur la machine qui a servi au tournage, et se partagent
comme n'importe quel fichier.

## Pour les refaire

L'atelier de tournage est dans [`tools/video-guide/`](../../../tools/video-guide/), avec son mode d'emploi.
Les vidéos ne sont pas montées à la main : un scénario décrit les gestes et les légendes, un navigateur les
joue, un fichier par étape en sort. Changer un écran de l'application, c'est donc pouvoir retourner la
vidéo correspondante sans tout refaire.

## Ce que le guide ne montre pas

- **La toxicologie prédictive (J8)** : elle demande un vrai fichier de résultats ProTox, que personne
  n'a encore produit. Le format de lecture n'a jamais été confronté à un fichier réel.
- **L'identification d'une plante par photo (J11)** : elle demande une photographie de plante
  camerounaise et l'accord du répondant coché sur l'observation.
- **Le téléphone** : tout est filmé dans un navigateur de bureau, en 1280 × 720. Aucune vidéo ne montre
  l'application sur Android.

## Les guides écrits

Ils restent le document de référence et vont plus loin que les vidéos :

- [`EthnoVigil-guide-utilisation.pdf`](../EthnoVigil-guide-utilisation.pdf) — le parcours complet, écran par écran.
- [`EthnoVigil-roles-utilisateurs.pdf`](../EthnoVigil-roles-utilisateurs.pdf) — ce que chaque rôle peut faire, et ce qu'il ne peut pas.
