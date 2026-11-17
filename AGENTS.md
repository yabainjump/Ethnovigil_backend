# Consignes permanentes — EthnoVigil

## Processus obligatoire

1. Lire ce fichier, puis uniquement les documents utiles à la tâche.
2. Examiner le code et les tests existants avant de modifier quoi que ce soit.
3. Vérifier que la demande respecte le périmètre et les décisions approuvées.
4. Implémenter uniquement les changements autorisés.
5. Exécuter les vérifications proportionnées au changement.
6. Mettre à jour la documentation et, si nécessaire, `docs/project-status.md`.
7. Créer un ADR pour toute décision structurante ou difficile à inverser.

Ne jamais inventer un résultat de test, recopier de gros blocs de code dans la documentation, ni modifier silencieusement une décision approuvée.

## Références à consulter

- UI, accessibilité ou ergonomie : `design.md` et le composant concerné. Ne jamais modifier `design.md` sans autorisation explicite.
- Architecture ou API : `docs/architecture.md` et les ADR applicables.
- Données, stockage ou synchronisation : `docs/data-and-sync.md`.
- Tests ou livraison : `docs/testing.md`.
- Reprise du projet et priorités : `docs/project-status.md`.
- Besoin métier : `Cahier_des_charges_fonctionnel.docx` et `Document_descriptif_projet.docx`, seulement si nécessaire à la tâche.

## Conventions techniques

- Frontend : Angular/Ionic standalone, TypeScript strict, signaux et composants réutilisables.
- Backend : NestJS/Fastify, couches contrôleur/service/repository dès qu’une ressource métier est ajoutée, DTO validés et erreurs non sensibles.
- API : REST sous `/api`; aucune route métier publique sans décision d’authentification et d’autorisation.
- Stockage actuel : `SurveyRepository` sur IndexedDB. Ne pas contourner cette abstraction.
- Préserver la compatibilité hors ligne et les données existantes. Ne jamais supprimer une base, un store ou une migration sans plan de sauvegarde, migration testée et autorisation.
- Ne pas implémenter SQLite, PostgreSQL, synchronisation ou IA avant leur jalon approuvé.

## Sécurité et qualité

- Ne jamais versionner secrets, `.env`, clés, keystores, données d’enquête ou exports réels.
- Valider et borner toute entrée aux frontières frontend/backend; ne pas journaliser de données personnelles ou de contenu d’enquête.
- Conserver les paroles du répondant sans interprétation automatique; les inférences scientifiques ou IA exigent une validation humaine.
- Pour une modification TypeScript générale : `npm run lint`, tests ciblés puis `npm test`, et `npm run build` si le chemin de production change.
- Pour Android : `npm run android:build`; un APK compilé n’équivaut pas à un test sur appareil.
- Pour les dépendances : exécuter les audits runtime séparément des dépendances de développement et documenter les exceptions.

## ADR et documentation

Créer un ADR dans `docs/decisions/` lorsqu’un choix modifie un contrat public, un modèle de données, une frontière de sécurité, une technologie structurante, une stratégie de stockage/synchronisation ou une décision déjà approuvée. Une correction locale réversible ne nécessite pas d’ADR.

Mettre à jour les documents touchés dans la même modification. Pour économiser les tokens et le temps, rechercher d’abord les sections pertinentes, ne pas relire tous les documents pour une correction mineure et résumer les preuves plutôt que dupliquer le code.
