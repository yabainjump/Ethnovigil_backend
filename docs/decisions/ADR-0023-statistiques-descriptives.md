# ADR-0023 — Statistiques descriptives de terrain (J6)

## Statut

Accepté le 20 novembre 2026. La porteuse du projet a approuvé le découpage (J6, puis J6.1 et J6.2) et le calcul « serveur + local ». Les définitions de comptage ci-dessous restent révisables par l'équipe de recherche avant l'analyse finale.

## Contexte

Le cahier des charges demande des statistiques descriptives simples (§ 25), des associations plante–manifestation filtrables (§ 21) et un tableau de bord chercheur (§ 31). Il réserve aux priorités ultérieures la normalisation par IA (§ 9), les doublons (§ 23), la comparaison avec la littérature (§ 20) et les signaux (§ 22). L'enquêteur doit pouvoir consulter ses chiffres hors ligne. Les chercheurs, eux, ont besoin d'une vue de toute l'étude, qui n'existe que sur le serveur.

## Décision

1. **Un seul calcul, copié des deux côtés.** La fonction pure `computeFieldStatistics` est copiée côte à côte, comme les tranches d'âge : `ethnovigil_frontend/src/app/core/statistics/field-statistics.ts` et `ethnovigil_backend/src/statistics/field-statistics.ts`. Le téléphone et le serveur comptent donc de la même façon. Chaque copie a ses tests.
2. **Deux périmètres.**
   - « Mes fiches » est calculé sur l'appareil, hors ligne, à partir des fiches de l'identité connectée.
   - « Toute l'étude » est calculé sur le serveur (`GET /api/v1/statistics`) à partir des données synchronisées, pour les réviseurs et l'administrateur. Un collecteur qui appelle cette route n'obtient que ses propres enquêtes : le périmètre dépend du rôle, jamais d'un paramètre.
3. **Rien n'est stocké.** Les statistiques sont recalculées à chaque demande, sans table, sans cache et sans migration. Le serveur charge au plus 50 000 observations (`413` au-delà). Si l'étude grandit, il faudra passer à une agrégation SQL.
4. **Définitions de comptage.**
   - **Plante** : nom scientifique présumé s'il est saisi, sinon nom local. Le regroupement ignore la casse, les espaces multiples, les guillemets et la ponctuation finale. La base du nom est affichée.
   - **Espèces identifiées** : noms scientifiques présumés distincts des fiches dont le statut d'identification est « Confirmée ». **Espèces validées** (serveur seulement) : espèces distinctes du catalogue retenues par un réviseur (J4).
   - **Répondants** : pseudonymes distincts par enquête. Une source sans pseudonyme compte pour un répondant.
   - **Terme rapporté** : regroupé selon la même règle que les plantes, **sans normalisation** (J6.1).
   - **Associations plante–manifestation** : couples plante–terme distincts. Les couples plante–système sont aussi présentés.
   - **Parts** : chaque tableau indique son dénominateur (observations, usages, sources ou manifestations). Les choix multiples (systèmes, parties, préparations, voies) peuvent faire dépasser 100 %. Une manifestation sans système coché compte comme « non classé ».
5. **Filtres du § 21** : plante, terme, système, localité, partie utilisée, préparation et voie. Les filtres sur le terme et le système retiennent les manifestations correspondantes, et les observations qui en ont au moins une. Les choix proposés dans les filtres viennent de l'ensemble non filtré.
6. **Présentation.**
   - Barres horizontales et tableaux uniquement, sans diagramme circulaire ni bibliothèque de graphiques, par décision du 20 novembre 2026.
   - Un avertissement permanent rappelle que les effectifs décrivent des déclarations, sans causalité ni toxicité, et qu'un effectif inférieur à 5 demande de la prudence.
   - Le mot « signal » n'est pas employé avant J6.2.
7. **Export.** Trois CSV au format long (fréquences, plantes, associations) reprennent les filtres actifs et les conventions J5.2 (BOM, `;`, formules neutralisées). Aucune donnée personnelle n'y figure : pas de pseudonyme, pas d'âge réel, pas de sexe.

## Alternatives écartées

- **Agrégation SQL seulement** : elle aurait exigé un second calcul en TypeScript pour le téléphone, avec un risque de définitions divergentes. À reconsidérer au-delà de 50 000 observations.
- **Statistiques précalculées et synchronisées** : nouvelle entité, invalidation à chaque modification, et chiffres périmés hors ligne.
- **Bibliothèque de graphiques** : poids ajouté au téléphone, accessibilité plus difficile, et sans gain pour des fréquences simples.

## Conséquences

- Toute modification d'une définition doit être reportée dans les deux copies, avec leurs tests.
- J6.1 (normalisation des termes, doublons) changera le regroupement des termes. Les exports devront alors indiquer s'ils portent sur les termes rapportés ou normalisés.
- J6.2 réutilisera les associations pour la comparaison terrain/littérature et les pistes à investiguer.
