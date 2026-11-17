# ADR-0007 — Synchronisation offline-first idempotente

- Statut : accepté
- Date : 27 octobre 2026

## Décision

J3.2 utilise une outbox persistante dans chaque adaptateur local. Toute mutation métier et son opération sont écrites atomiquement. Les UUID d’opération restent stables pendant les reprises et servent de clés d’idempotence à `sync/push`. Le serveur conserve la réponse de la première application, un journal monotone destiné à `sync/pull` et les conflits de révision.

Les réponses `accepted` et `conflict` sont immuables au rejeu. Une réponse `rejected` peut être remplacée après une nouvelle validation du même UUID d’opération, car ce statut garantit qu’aucune mutation métier ni entrée du journal n’a été créée. Le client projette son agrégat vers le contrat réseau en retirant les clés étrangères locales redondantes des objets imbriqués, sans modifier son schéma persistant. Une relance manuelle rend immédiatement les opérations échouées éligibles; les relances automatiques gardent le backoff.

Le client pousse avant de tirer. Il applique un changement distant seulement sans mutation locale concurrente. Sinon, il conserve les deux instantanés et exige une résolution humaine. Les suppressions circulent sous forme de tombstones. Les erreurs réseau utilisent un backoff exponentiel avec jitter.

L’isolation repose sur l’utilisateur authentifié des deux côtés. Les opérations restent associées à leur propriétaire et reprennent après sa reconnexion. Les données historiques sans propriétaire sont préservées, restent locales et ne sont jamais envoyées implicitement. Les photographies et chemins locaux sont exclus du protocole jusqu’à J3.3. La règle initiale de JWT uniquement en mémoire est remplacée pour Android par l’ADR-0012; elle ne change ni l’outbox ni l’isolation des comptes.

## Conséquences

IndexedDB passe en version 3 et SQLite/SQLCipher en version 2 par migrations additives. PostgreSQL ajoute les tables `sync_operations`, `sync_changes` et `sync_conflicts`. La reprise après arrêt ne crée pas de doublon, mais les conflits ne sont pas fusionnés automatiquement. Le build Android debug peut faire confiance à une autorité installée par l’utilisateur pour une recette HTTPS LAN; la production conserve les seules autorités système et interdit toujours le HTTP clair.
