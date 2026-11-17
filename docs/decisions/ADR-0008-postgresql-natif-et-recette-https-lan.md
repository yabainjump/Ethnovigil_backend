# ADR-0008 — PostgreSQL natif et recette HTTPS LAN

- Statut : accepté
- Date : 29 octobre 2026

## Contexte

L’environnement J3.1 initial utilisait temporairement PostgreSQL 17 dans Docker sur le port 5433. La recette finale J3 doit fonctionner sans Docker avec PostgreSQL 18 installé nativement sous Windows, tout en protégeant la base de recette des nettoyages E2E et en conservant HTTPS obligatoire sur Android.

## Décision

Le développement local utilise le service Windows PostgreSQL 18 sur `127.0.0.1:5432`. TypeORM conserve les migrations explicites et `synchronize=false`. Les E2E dérivent leur connexion de l’environnement, créent le schéma réservé `ethnovigil_e2e` et vérifient `current_schema()` avant tout `TRUNCATE`.

Le backend reste lié à la boucle locale. Pour la recette Android uniquement, un proxy Node HTTPS se lie à l’IPv4 LAN courante et relaie vers `127.0.0.1:3000`. Un script PowerShell 7 génère une autorité locale et un certificat IP dans le magasin de l’utilisateur Windows; les exports et secrets temporaires restent dans `.local/`, ignoré par Git. L’autorité est installée manuellement uniquement sur le téléphone de recette. La confiance envers les autorités utilisateur reste limitée au variant debug Android.

## Conséquences

Docker et le port 5433 ne font plus partie de la procédure J3. Les tests E2E peuvent s’exécuter contre l’instance native sans supprimer les données de recette. La confiance locale doit être retirée des appareils après recette; elle ne constitue pas une solution TLS de production. PostgreSQL n’est jamais exposé au LAN.
