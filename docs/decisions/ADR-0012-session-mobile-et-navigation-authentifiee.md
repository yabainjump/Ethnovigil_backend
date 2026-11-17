# ADR-0012 — Session mobile et navigation authentifiée

- Statut : accepté
- Date : 30 octobre 2026

## Contexte

Le JWT court était uniquement en mémoire. Après chaque redémarrage Android, l’application ouvrait un tableau de bord public contenant un appel à connexion, ce qui ne correspondait pas au parcours attendu d’une application authentifiée.

## Décision

Toutes les routes fonctionnelles sont protégées. Sans session valide, le démarrage ouvre `/auth/login`; avec une session valide, les routes de connexion et d’inscription redirigent vers `/dashboard`. Le profil reste une page dédiée, accessible depuis l’en-tête, et n’est plus développé dans l’accueil.

Sur Android, le JWT court, l’identité minimale et le profil déjà reçu sont persistés avec `@aparajita/capacitor-secure-storage` 8.0.1 : chiffrement AES-GCM et clé Android Keystore. Le navigateur utilise seulement `sessionStorage`, jamais `localStorage`, afin de ne pas prétendre fournir le même niveau de protection. Le mot de passe n’est jamais conservé.

Au démarrage, une session dont l’expiration JWT est dépassée est supprimée. La fermeture volontaire de session ou un vrai HTTP 401 supprime également le stockage sécurisé et l’identité de synchronisation, sans effacer les données métier ni l’outbox.

## Limites

Cette décision restaure seulement un JWT encore valide; elle n’ajoute pas de jeton de renouvellement longue durée. Une reconnexion reste donc requise après expiration. Un futur mécanisme de renouvellement révocable nécessitera un modèle serveur, une rotation des jetons et un nouvel ADR.
