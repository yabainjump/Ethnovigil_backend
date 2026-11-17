# ADR-0017 — Enrichissement scientifique par propositions révisées

## Statut

Accepté techniquement le 2 novembre 2026. L’exécution d’un pilote réel reste soumise à une autorisation explicite.

## Contexte

Le référentiel J4.1 contient déjà taxons, synonymes, images candidates, sources et provenance. J4.2 doit compléter les fiches existantes sans écraser une décision humaine, télécharger de nouveau les images ni transformer une publication trouvée en assertion scientifique.

## Décision

- Un enrichissement est un job borné, idempotent et reprenable avec checkpoint par taxon.
- GBIF propose la taxonomie; iNaturalist propose un identifiant complémentaire; Europe PMC, PubMed et Crossref proposent uniquement des métadonnées bibliographiques.
- Chaque résultat conserve l’instantané courant, les changements proposés, la provenance, les champs indisponibles et son état de revue.
- Seuls `reviewer` et `admin` peuvent consulter et décider; seul `admin` peut lancer, interrompre ou reprendre un job.
- Une acceptation verrouille la version du taxon, applique les champs bornés dans une transaction et écrit l’audit. Une proposition obsolète est refusée.
- Les images, observations, assertions documentaires, données hors ligne et logique de synchronisation ne sont pas modifiées.

## Conséquences

Le schéma ajoute `scientific_enrichment_jobs` et `scientific_enrichment_results`. La volumétrie est limitée par `SCIENTIFIC_ENRICHMENT_BATCH_MAX`; l’interface pilote limite volontairement la sélection à dix taxons. Un import massif ou un lancement réel n’est jamais automatique.
