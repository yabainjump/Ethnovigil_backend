# ADR-0002 — SQLite chiffré sur Android

- Statut : accepté
- Date : 26 octobre 2026

## Décision

Utiliser `@capacitor-community/sqlite` 8.1.1 sur Android, derrière `EthnobotanyRepository`. La base `ethnovigil` emploie des migrations SQL versionnées, les clés étrangères et SQLCipher en mode `secret`. Le secret aléatoire de 256 bits est généré à la première ouverture puis confié au stockage sécurisé du plugin; aucune clé n’est présente dans le dépôt. Le navigateur conserve IndexedDB et n’est pas présenté comme chiffré applicativement.

## Conséquences

Le projet natif dépend de SQLCipher et doit être synchronisé après chaque évolution de plugin. La perte des données applicatives ou du secret rend la base irrécupérable en l’absence d’un futur mécanisme d’export. Les tests automatisés valident le schéma, tandis que l’ouverture SQLCipher doit encore être éprouvée sur un appareil Android réel.
