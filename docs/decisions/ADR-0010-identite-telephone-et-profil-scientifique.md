# ADR-0010 — Identité téléphone et profil scientifique

- Statut : accepté
- Date : 30 octobre 2026
- Remplace : interdiction d’inscription publique de l’ADR-0006

## Décision

J4.0 ouvre une inscription publique limitée au rôle `collector`. Le téléphone normalisé E.164 devient l’identifiant principal des nouveaux comptes; les comptes historiques conservent leur connexion par e-mail. Une inscription ne peut jamais attribuer les rôles `reviewer` ou `admin`, ni un statut professionnel vérifié.

Le mot de passe est dérivé par scrypt avec sel aléatoire. Les réponses de connexion restent génériques et les tentatives sont limitées par une clé hachée IP–identifiant. Cette limite en mémoire convient à l’instance locale unique; un déploiement distribué devra la remplacer par un mécanisme partagé au proxy ou en base.

Le profil scientifique est facultatif et séparé du compte d’authentification. Le téléphone ne peut pas être modifié directement depuis le profil sans futur parcours de revalidation. La photo de profil est privée, bornée à 5 Mo, limitée à JPEG/PNG et servie uniquement par une route authentifiée. Les accréditations ne sont jamais auto-déclarées comme vérifiées.

## Données et compatibilité

La migration `IdentityProfiles1761811200000` est additive : elle rend l’e-mail facultatif, ajoute les champs d’identité et crée un profil minimal pour chaque compte existant. Elle ne modifie ni propriétaires, ni enquêtes, ni observations, ni médias, ni outbox.

La déconnexion retire l’identité locale active sans effacer ses données. Une reconnexion au même compte réactive son périmètre; aucune donnée historique sans propriétaire n’est attribuée implicitement. La persistance sécurisée ultérieure du JWT court sur Android est définie par l’ADR-0012.

## Conséquences

Les conditions acceptées sont horodatées et versionnées. Les créations de compte, modifications de profil, photos et changements de mot de passe alimentent l’audit sans journaliser les valeurs sensibles. L’OTP, la récupération SMS et la biométrie restent absents tant qu’une intégration réelle et testée n’est pas approuvée.
