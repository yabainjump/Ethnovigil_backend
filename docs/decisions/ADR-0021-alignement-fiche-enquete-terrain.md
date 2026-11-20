# ADR-0021 — Alignement du modèle de saisie sur la fiche d’enquête terrain (J5.3)

## Statut

Accepté le 20 novembre 2026 (proposé le 19 novembre 2026). Il intègre les arbitrages de l’équipe de recherche, détaillés dans `cahier-des-charges-fiche-terrain-addendum.md`. L’implémentation correspond au jalon J5.3.

## Contexte

L’équipe de recherche a transmis la fiche papier « Fiche d’enquête ethnobotanique et de phytovigilance » (version du 10 novembre 2026). Le modèle J5/J5.1 (ADR-0019) en couvre une partie, mais il ne représente ni le profil de l’informateur, ni le lieu et la période de récolte, ni les mélanges, ni la dose au moment de l’effet, ni le profil du patient. Il ne permet pas non plus un choix multiple de systèmes touchés. Sans ces champs, la saisie numérique ne peut pas remplacer la fiche, et les statistiques J6 ne peuvent pas croiser profil, mélange, dose et gravité.

## Décision

**Unité de saisie.** Une fiche correspond à une observation (un entretien, une plante) dans une enquête (la mission de terrain). Il n’y a pas de nouvelle entité synchronisée : les champs s’ajoutent aux enfants existants de l’agrégat observation, qui garde le protocole de synchronisation J3.2.

- **Observation** : numéro de fiche facultatif (unique dans l’enquête), lieux de récolte (choix multiple), village ou lieu-dit, saison et mois de récolte.
- **Source (informateur)** : profil de l’informateur, sexe, âge réel en années (facultatif, borné de 0 à 120), tranche d’âge, réponses « plantes déconseillées chez la femme enceinte » et « chez l’enfant » (oui, non, ne sait pas, non abordé).
- **Usage** : statut de mélange (seule, avec d’autres plantes, avec d’autres substances), noms des plantes associées (texte borné), substances (miel, sel, citron, alcool, autre), fréquence du mélange (toujours, souvent, parfois, inconnue). Valeurs ajoutées aux listes existantes : macération à froid dans l’eau, macération alcoolique, voies rectale et auriculaire.
- **Manifestation** : `bodySystems` en choix multiple, catégorie de délai (immédiat, précoce, tardif, inconnu), quantité prise au moment de l’effet, comparaison à la dose habituelle, nombre de prises avant l’effet, durée du traitement en jours, âge réel du patient (facultatif, valeur et unité jours, mois ou années), tranche d’âge du patient, grossesse (mois facultatif) et allaitement. Valeurs ajoutées à l’évolution : guérison sans séquelle, séquelles, décès. « Disparue » reste une valeur distincte : épisode unique, qui ne s’est plus reproduit. Les systèmes hépatique et digestif restent séparés.

**Tranches d’âge.** Une seule liste sert à l’informateur et au patient : nouveau-né, nourrisson, petit enfant, enfant, adolescent, puis des tranches de 5 ans, et inconnue. Les bornes figurent dans l’addendum, en attente de confirmation. Si l’âge réel est saisi, la tranche en est déduite par un calcul déterministe, partagé entre frontend et backend, et l’API refuse une tranche incohérente avec l’âge. Les statistiques J6 utilisent uniquement la tranche.

**Listes.** Les nouvelles listes suivent la convention J5.1 : valeurs stables en anglais côté données, libellés français, « inconnu » par défaut, et une seule source commune entre `field-vocabulary.ts` frontend et backend. Une valeur existante n’est ni supprimée ni renommée côté données : seuls les libellés peuvent évoluer.

**Compatibilité.** Le stockage est additif sur les trois bases : migration PostgreSQL additive, SQLite/SQLCipher v6, IndexedDB imbriqué dans la ligne d’observation sans nouveau store. La règle de l’ADR-0019 s’applique : une clé absente d’un client antérieur n’efface rien. `bodySystem` (choix unique) est conservé, lu et écrit pour les anciens clients. Sa valeur initialise `bodySystems`, et l’API garde les deux cohérents tant que des clients J5 existent.

**Protection des données.** Sexe, âge, grossesse et allaitement sont des données de santé ou d’identification indirecte.

- Aucun nom de personne n’est collecté : l’informateur reste désigné par son pseudonyme.
- L’export CSV propose, comme pour le GPS, la tranche d’âge, l’âge réel ou l’exclusion. Par défaut, seule la tranche est exportée, et l’âge réel n’apparaît que sur choix explicite. Sexe, grossesse et allaitement sont exclus par défaut des jeux partagés.
- Ces champs ne sont jamais journalisés. Ils restent chiffrés sur Android (SQLCipher) et dans la sauvegarde J5.2.

## Alternatives écartées

- **Entité « informateur » partagée entre observations** : elle déduplique les personnes, mais impose un nouveau type d’entité synchronisée, des conflits supplémentaires et une réidentification plus facile. Le pseudonyme suffit au comptage par enquête.
- **Recopier les cases de la fiche en texte libre** : c’est inexploitable statistiquement, et contraire à J5.1.

## Conséquences

- Le formulaire d’observation garde ses 7 étapes. Les nouveaux champs s’insèrent dans Identification, Usages, Manifestations et Sources. L’ordre de la fiche papier doit rester reconnaissable pour l’enquêteur.
- Le formulaire et les écrans concernés demanderont une mise à jour de `design.md`, à autoriser au moment de l’implémentation.
- Les CSV J5.2 gagneront des colonnes, et la sauvegarde chiffrée incrémentera sa version de contenu.
- J6 pourra produire les répartitions par profil d’informateur, groupe de patient, mélange, délai, dose et gravité.

## Mise en œuvre — 20 novembre 2026

Implémenté au jalon J5.3, conformément à la décision, avec ces précisions :

- **SQLite v6** : les champs de la fiche sont regroupés dans une colonne JSON `fiche_details` par table d'agrégat plutôt qu'en colonnes séparées. La migration native reste minimale, et les valeurs sont bornées à la lecture par les mêmes fonctions de normalisation que l'IndexedDB. PostgreSQL garde des colonnes typées avec contraintes `CHECK`.
- **Valeur « guérison sans séquelle »** : stockée `recovered`, pour tenir dans la colonne `evolution` existante (`varchar(16)`) sans en changer le type.
- **Localités** : liste proposée en suggestion dans le formulaire d'enquête, avec saisie libre conservée. Elle est modifiable par l'administrateur (ressource `/api/v1/localities`, ajout, ordre, désactivation, sans suppression) et gardée sur le téléphone pour le hors-ligne. La localité d'une enquête reste un texte, sans clé vers cette liste.
- **Définitions de la gravité** : non affichées, par décision du 20 novembre 2026. Les trois niveaux restent proposés sans aide contextuelle.
- **Numéro de fiche** : unicité vérifiée dans le store local, par l'API (`duplicate_form_number`) et par un index partiel PostgreSQL, sans tenir compte de la casse.
