# ADR-0016 — Provenance et médias candidats visibles sans validation implicite

- Statut : accepté
- Date : 2026-11-02

## Contexte

Les imports scientifiques conservent les images, références et identifiants fournisseurs, mais une interface qui ne montre que les éléments déjà acceptés donne à tort l’impression que la collecte n’a rien rapporté.

## Décision

Les rôles `reviewer` et `admin` voient dans le catalogue les compteurs, miniatures et sources candidates avec leur état réel. La fiche expose explicitement les fournisseurs taxonomiques et bibliographiques ainsi que les liens officiels. Un collecteur continue de voir uniquement les espèces et contenus validés.

La miniature utilise `thumbnail_url`, puis `image_url`; `source_url` reste exclusivement le lien d’attribution et ne sert jamais comme URL d’image.

## Conséquences

- La visibilité d’un candidat ne vaut ni validation ni publication.
- Chaque image affiche son fournisseur, sa licence, son état et sa page source.
- Chaque référence affiche son API d’origine et son URL officielle.
- La recherche principale du catalogue est un champ unique, automatique et partiel sur nom scientifique, synonyme, nom local, genre et famille.
