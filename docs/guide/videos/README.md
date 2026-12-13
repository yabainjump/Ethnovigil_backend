# Guide vidéo d'EthnoVigil

Des mini-vidéos, une par geste, filmées dans l'application telle qu'elle fonctionne. Chaque rôle a son
dossier, et chaque dossier ses deux langues. Aucune n'excède une minute : on peut en regarder une avant
de partir sur le terrain, sans attendre un film entier.

| Rôle | Dossier | Ce qu'on y voit |
| --- | --- | --- |
| Enquêteur — Manuela Ndongo | [`enqueteur/`](enqueteur/) | Se connecter, créer une enquête, documenter une plante, dire l'usage et la dose, consigner la source, photographier, envoyer. |
| Réviseur — Michaella Kouamouo | [`reviseur/`](reviseur/) | Recevoir les fiches, harmoniser les termes rapportés, examiner les molécules trouvées dans la littérature, lire toute l'étude. |
| Administrateur — Husein Menakam | [`administrateur/`](administrateur/) | La console, les comptes et leurs rôles, les lieux proposés aux enquêteurs, le journal des décisions. |

Dans chaque dossier : `fr/` pour le français, `en/` pour l'anglais, et dans chacun un `README.md` qui
liste les vidéos avec leur durée et leur poids.

## Ce qu'il faut savoir avant de les montrer

- **L'application est en français.** Les vidéos anglaises montrent les mêmes écrans et les mêmes gestes,
  avec des légendes anglaises. Traduire l'interface elle-même est un autre chantier.
- **Il n'y a pas de voix.** Les légendes sont incrustées en bas de l'image ; une salle bruyante ou un
  téléphone sans écouteurs ne change rien.
- **Les données sont fictives.** Une enquête du Ndé, une plante appelée « Ngoyè », un usage digestif, un
  répondant désigné par un pseudonyme. Rien de tout cela ne documente un savoir thérapeutique réel, et
  aucune fiche de terrain véritable n'apparaît à l'écran.
- **Format `.webm`.** Il se lit dans tous les navigateurs récents et sur Android, mais pas dans
  PowerPoint ni dans WhatsApp. Pour l'un de ces deux usages, il faudra convertir en `.mp4` avec un
  `ffmpeg` complet, qui n'est pas installé sur la machine de tournage.

## Où sont les fichiers

**Les vidéos ne sont pas versionnées** : elles pèsent plusieurs mégaoctets chacune et se retournent en une
commande. Dans un dépôt fraîchement cloné, ces dossiers ne contiennent donc que leurs index. Les fichiers
eux-mêmes vivent sur la machine qui a servi au tournage, et se partagent comme n'importe quel fichier.

## Pour les refaire

L'atelier de tournage est dans [`tools/video-guide/`](../../../tools/video-guide/), avec son mode d'emploi.
Les vidéos ne sont pas montées à la main : un scénario décrit les gestes et les légendes, un navigateur les
joue, un fichier par étape en sort. Changer un écran de l'application, c'est donc pouvoir retourner la
vidéo correspondante sans tout refaire.

## Les guides écrits

Ils restent le document de référence et vont plus loin que les vidéos :

- [`EthnoVigil-guide-utilisation.pdf`](../EthnoVigil-guide-utilisation.pdf) — le parcours complet, écran par écran.
- [`EthnoVigil-roles-utilisateurs.pdf`](../EthnoVigil-roles-utilisateurs.pdf) — ce que chaque rôle peut faire, et ce qu'il ne peut pas.
