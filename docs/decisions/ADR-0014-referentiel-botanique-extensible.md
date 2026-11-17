# ADR-0014 — Référentiel botanique extensible et synchronisation sélective

- Statut : accepté
- Date : 2026-10-31

## Contexte

Le cadrage initial visait un petit pilote de 50 à 200 espèces. Cette valeur ne doit plus devenir une limite métier : les sources autorisées et les capacités mesurées doivent permettre une croissance progressive, sans téléchargement aveugle d’un catalogue mondial.

## Décision

Le catalogue central PostgreSQL n’a pas de plafond métier arbitraire. Les limites `pageSize <= 100`, fichier d’interface de 5 Mo et lot de transport borné sont des garde-fous opérationnels, pas une capacité maximale. Les imports sont des jobs persistants, idempotents, paginés ou traités entrée par entrée, avec checkpoint, pause, reprise, backoff et rapport d’erreurs.

Les connecteurs sont indépendants. Les recherches ciblées utilisent les API publiques; les volumes importants passent par les distributions officielles WFO, les téléchargements GBIF ou les exports autorisés. POWO et African Plant Database restent manuels tant qu’aucun accès automatisé et droit de réutilisation applicables ne sont documentés.

Android ne reçoit jamais le catalogue complet. Un administrateur publie des paquets ciblés par région, famille ou besoin; le client les télécharge page par page dans SQLite/SQLCipher. La synchronisation des enquêtes J3 reste inchangée.

## Conséquences

- Les identifiants internes UUID restent stables; les identifiants fournisseurs sont normalisés et versionnés.
- Une modification taxonomique et toute provenance sont historisées.
- Les médias restent des liens et miniatures par défaut; une copie privée exige licence, empreinte, taille et attribution.
- Les candidats restent soumis à validation scientifique humaine avant publication.
- Les paliers 100, 1 000 et 10 000 servent à mesurer la capacité, jamais à déclencher automatiquement un import massif.
- J4.2 ne démarre pas avant validation humaine du pilote J4.1.
