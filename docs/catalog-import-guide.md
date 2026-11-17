# Guide d’import du catalogue

## Parcours administrateur

1. Ouvrir **Plantes → Administration**.
2. Choisir la source, saisir des noms ou charger un CSV/JSON de 5 Mo maximum.
3. Contrôler la prévisualisation : doublons, estimation, stratégie de fusion et obligations de licence.
4. Lancer le lot. Le serveur répond immédiatement avec un job `queued`.
5. Suivre `processed_count / total_count`, mettre en pause ou reprendre si nécessaire.
6. Examiner les erreurs sûres et les candidats; accepter ou rejeter avec une motivation.
7. Une acceptation crée seulement un brouillon. Le taxon, chaque image, chaque source et toute assertion gardent leur propre validation.

Le CSV attend le nom scientifique en première colonne. Le JSON est un tableau de chaînes ou d’objets avec `scientificName`. Pour WFO ou un grand volume GBIF, utiliser l’export officiel et une opération planifiée : l’écran n’est pas destiné à charger une distribution mondiale en mémoire.

## Résilience

Le checkpoint `nextIndex` est écrit après chaque entrée. Les transactions métier restent courtes. Une erreur 429/502/503/504 est retentée avec backoff borné puis journalisée sans réponse sensible. Un redémarrage reprend les jobs `queued/running`; une pause est respectée entre deux entrées. L’empreinte source + noms + clé d’idempotence empêche le doublon de lot.

## Commandes

- `npm run catalog:pilot` : collecte le pilote J4.1 de dix taxons dans la file de revue.
- `npm run catalog:benchmark` : mesure 100/1 000/10 000 lignes dans une table PostgreSQL temporaire.

Ni commande ne valide scientifiquement une fiche. Un import massif nécessite une validation explicite de source, licence, espace disque et plan de sauvegarde.
