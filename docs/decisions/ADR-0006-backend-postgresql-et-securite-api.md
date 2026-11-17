# ADR-0006 — Backend PostgreSQL et frontière de sécurité API

- Statut : accepté, environnement local amendé par l’ADR-0008
- Date : 27 octobre 2026

## Décision

J3.1 utilise PostgreSQL 17, TypeORM avec migrations explicites et NestJS/Fastify. `synchronize` reste désactivé. Le schéma serveur reprend les UUID et relations locales, ajoute un propriétaire obligatoire aux enquêtes, des révisions contrôlées, des tombstones `deleted_at`, des dates serveur et un journal d’audit sans contenu métier.

L’API métier est versionnée sous `/api/v1`. Elle exige un JWT court signé côté serveur et vérifie à chaque requête que l’utilisateur est encore actif et que son rôle n’a pas changé. Les collecteurs ne voient que leurs enquêtes; les relecteurs disposent d’un accès en lecture; les administrateurs peuvent administrer les ressources. Il n’existe aucune inscription publique : les comptes sont provisionnés par une commande locale contrôlée.

Les mots de passe sont dérivés par `scrypt` avec sel aléatoire. Les secrets et URL de base viennent exclusivement de l’environnement. En production, HTTPS doit être terminé par une infrastructure de confiance et PostgreSQL doit utiliser TLS.

## Compatibilité avec le stockage local

Les tables relationnelles conservent les identifiants locaux. `sync_status` reste un état propre au client et n’est pas persisté côté serveur. `local_path` n’est jamais envoyé : la table photo contient une future clé de stockage objet, le hash et les métadonnées. Les suppressions serveur sont logiques afin de pouvoir devenir synchronisables sans effacement silencieux.

## Conséquences

Le moteur d’outbox, l’idempotence par lot, les endpoints de synchronisation, le transfert des fichiers et la résolution de conflits restent hors de J3.1. Le contrôle de révision démontré par l’API d’enquête constitue la primitive, pas encore le protocole de synchronisation J3.2.
