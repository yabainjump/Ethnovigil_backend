# ADR-0001 — Architecture initiale offline-first

- Statut : Accepté pour les fondations du jalon 1
- Date : 2026-10-26

## Contexte

EthnoVigil doit permettre une collecte de terrain utilisable sans réseau tout en préparant une future centralisation. Le même socle UI doit servir le navigateur et Android, sans coupler le domaine à un moteur de stockage.

## Options considérées

1. Application web Ionic/Angular avec stockage abstrait, API NestJS séparée et enveloppe Capacitor.
2. Application Android native et frontend web séparé, avec deux interfaces à maintenir.
3. Application toujours connectée, dont le backend serait immédiatement la source unique.

## Décision

Retenir Ionic 9 / Angular 21 / Capacitor 8 pour le client, NestJS 12 / Fastify pour l’API REST et une abstraction Repository pour la persistance locale. IndexedDB est l’adaptateur actuel. Le backend ne reçoit pas encore les données métier.

SQLite sur Android, PostgreSQL côté serveur et la synchronisation restent des orientations, pas des choix d’implémentation approuvés par cet ADR.

## Justification

Cette option mutualise l’interface, permet une collecte locale dès le premier jalon, garde le stockage remplaçable et évite de simuler une synchronisation avant que ses règles de sécurité et de conflit soient définies.

## Conséquences

- Le domaine doit dépendre des interfaces Repository, jamais directement d’IndexedDB.
- L’indisponibilité du backend ne doit pas bloquer une opération locale.
- Le navigateur sans service worker et l’APK n’ont pas les mêmes garanties de démarrage hors ligne.
- Le passage à SQLite et PostgreSQL nécessitera de nouveaux ADR pour le plugin, les migrations, le modèle serveur, l’authentification et le protocole de synchronisation.
- Les données locales sensibles imposent des protections Android, une politique de sauvegarde et, avant déploiement terrain, une décision de chiffrement.
