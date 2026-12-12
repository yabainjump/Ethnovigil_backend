# Addendum au cahier des charges — Module d’analyse in silico

Reçu le 19 novembre 2026 : « Cahier des charges fonctionnel et technique — Module d’analyse in silico », version 1.0 (§ 2.4.1 à 2.4.19). Cet addendum résume les exigences, les relie à l’existant et propose un découpage en jalons. L’architecture est décrite dans l’ADR-0022, acceptée le 20 novembre 2026. Son implémentation correspond aux jalons J7 à J10.

## Objectif

Relier, pour une plante enregistrée, les données de terrain (usages, manifestations rapportées) aux métabolites secondaires documentés, aux prédictions toxicologiques et, lorsque c’est justifié, au docking moléculaire. Ces informations sont présentées comme des **pistes d’investigation**, jamais comme des conclusions.

## Exigences retenues

| Module (§) | Exigence | Points d’attention |
|---|---|---|
| 1. Métabolites (2.4.3) | Recherche automatique des métabolites d’une plante (LOTUS, PubChem, littérature), fiche par composé (nom, famille chimique, formule, masse, CID, structures 2D/3D, partie végétale, origine, extrait, méthode, référence), sélection par le chercheur | Distinguer **rapporté**, **identifié expérimentalement** et **quantifié** ; provenance et niveau de preuve pour chaque relation plante–métabolite ; synonymes botaniques |
| 2. Toxicologie (2.4.4) | Prédictions automatiques (toxicité aiguë, hépato-, néphro-, cytotoxicité, mutagénicité, génotoxicité, cancérogénicité) sur les molécules sélectionnées | Ne jamais inventer un score, une classe ou une confiance absents de la sortie du modèle. Afficher le modèle, sa version, la date et les limites. Une prédiction négative n’exclut pas un risque. SwissADME n’est pas un outil de toxicité |
| 3. Docking (2.4.5) | Sélection de molécules et de cibles (RCSB PDB) justifiée par une hypothèse documentée, préparation reproductible, exécution (AutoDock Vina ou équivalent), résultats complets et visualisation 3D | Aucun choix définitif de cible sans validation humaine. Un score de docking ne prouve ni liaison, ni activité, ni toxicité. Les paramètres sont archivés |
| 4. IA (2.4.6) | Aide documentaire, extraction, classification, résumés, comparaison terrain / in silico, hypothèses, synthèse par plante | L’IA ne calcule rien et n’invente ni publication, ni métabolite, ni score. Les références sont vérifiables, la validation humaine est obligatoire, aucune causalité n’est affirmée |
| 5. Mise en relation (2.4.7) | Fiche intégrée par plante : ethnobotanique, phytovigilance, phytochimie, toxicologie, docking ; synthèse des concordances, discordances et données manquantes | Le module ne conclut jamais qu’un métabolite est responsable d’une manifestation |
| Hybride (2.4.8) | Automatiser les opérations techniques ; validation humaine de l’identité botanique, des relations plante–métabolite, des molécules, des cibles, des paramètres, de l’interprétation et des rapports | Statuts d’analyse : en attente, en cours, en attente de validation, terminée, échouée, annulée. Il faut pouvoir relancer, comparer et télécharger |
| Interface (2.4.9) | Rubrique « Analyse in silico » dans la fiche plante ; tableau de bord des compteurs ; tableaux, graphiques, fiches moléculaires, structures 2D/3D | Accessible à des chercheurs non bio-informaticiens |
| Rapports (2.4.10) | Rapport par plante (12 rubriques), en PDF, Excel et CSV | Distinguer visuellement les données documentaires, les prédictions et les résultats expérimentaux |
| Traçabilité (2.4.11) | Pour chaque analyse : plante, métabolite, source, structure, modèle et version, logiciel et version, paramètres, date, résultats, lanceur, validation | Les anciennes analyses restent consultables et explicables |
| Sécurité (2.4.13) | Authentification, rôles, protection et sauvegarde, traçabilité, pseudonymisation des participants, éthique des savoirs traditionnels | Les données d’enquête ne quittent pas la plateforme vers des services tiers (voir ADR-0022) |
| Non négociables (2.4.16) | Dix principes : aucun résultat fictif ou préenregistré présenté comme calculé, une source par molécule, modèle cité, paramètres de docking conservés, aucune toxicité déduite du docking seul, aucune causalité in silico, limites affichées, vérifiabilité, reproductibilité, séparation documentaire / prédictif / expérimental | Les mêmes principes s’appliquent déjà à EthnoVigil (ADR-0011) |
| Recette (2.4.18) | Démonstration complète sur au moins une plante et plusieurs molécules réelles | Le jeu de démonstration est identifié comme tel (§ 2.4.17) |

## Ancrage dans l’existant

- **La « plante enregistrée » est un taxon du catalogue** (`botanical_species`, J4.1). Les synonymes et l’historique taxonomique y sont déjà gérés. Le module part donc d’une identité botanique validée, pas d’un nom saisi sur le terrain.
- **Le lien avec le terrain passe par l’identification validée** : `observations.confirmed_species_id`, renseigné par une décision de réviseur (J4). Une observation seulement présumée n’alimente pas la fiche intégrée.
- **Les jobs J4.1/J4.2** (checkpoint, reprise, erreurs bornées, propositions puis décisions motivées) sont le modèle à réutiliser pour les recherches et calculs longs.
- **La validation humaine motivée** existe déjà pour les rôles `reviewer` et `admin`. Le module y ajoute la validation des molécules, des cibles et des rapports.
- **ADR-0011 reste en vigueur** pour la reconnaissance d’images : aucun modèle n’est disponible. La couche IA documentaire du module 4 est un sujet distinct, qui fera l’objet de son propre ADR.

## Prérequis

1. J5.3 (ADR-0021) et J6 (statistiques descriptives) : la fiche intégrée a besoin des manifestations structurées par plante, système, délai et gravité.
2. Revue scientifique des identifications : sans `confirmed_species_id`, aucune donnée de terrain ne peut être rapprochée.
3. Vérification des conditions d’accès et des licences de chaque source et outil (`external-data-sources.md`), avant toute intégration automatisée.
4. Choix d’hébergement du calcul : le docking demande beaucoup de CPU et ne tourne pas sur le téléphone. OpenRouter, retenu pour l’IA, ne l’exécute pas.

## Découpage proposé

La phase 1 du cahier des charges (« version fonctionnelle pour la thèse ») est découpée pour livrer des résultats réels à chaque étape :

| Jalon | Contenu | Correspondance |
|---|---|---|
| J7 | Moteur phytochimique : recherche LOTUS/PubChem, structures, familles chimiques, provenance et niveau de preuve, sélection et validation par le chercheur, archivage. **Livré le 21 novembre 2026 (ADR-0026)** | Phase 1, points 1, 2, 4 et 5 |
| J8 | Moteur toxicologique : prédictions sur les molécules validées, résultats tracés (modèle, version, date). **Livré le 25 novembre 2026 par import contrôlé (ADR-0027)**, faute d’accès automatisé disponible. Rapports reportés à J8.1 (PDF et CSV) | Phase 1, points 3 et 6 |
| J8.1 | Rapports par plante, douze rubriques, en PDF et CSV, natures de données distinguées. **Livré le 28 novembre 2026 (ADR-0030)** : instantané figé, versions archivées, validation par un réviseur ; docking et synthèse IA indiqués « non réalisés » jusqu’à J9 et J10 | Phase 1, point 6 |
| J9 | **Redéfini le 12 décembre 2026, sur réponse de l’encadrement** : le docking est reporté sans être rejeté (il ne figure pas au protocole de thèse) et le jalon devient le classement des métabolites les mieux documentés d’une plante, pour que l’équipe mène elle-même la toxicologie des réseaux. Conception du docking conservée pour plus tard (ADR-0031) : cible et site de liaison validés par un humain, AutoDock Vina et Meeko dans le worker, calcul borné sur le serveur partagé et parallèle au niveau des couples, poses archivées, classement par cible encadré (témoin re-docké, efficacité du ligand, réviseur qui arrête la liste) mais aucun seuil d'affinité présenté comme favorable | Phase 1 si faisable, sinon phase 2 |
| J10 | Couche IA documentaire et synthèse assistée, sous validation humaine ; fiche intégrée complète. **ADR-0034 proposé le 12 décembre 2026** : le modèle propose des affirmations `pending` citant un passage du texte envoyé, un réviseur tranche | Module 4 et module 5, phase 2 |

Les fonctions de la phase 3 (données de chromatographie, HPLC, LC-MS/MS, GC-MS, travail collaboratif) restent hors périmètre. L’architecture ne doit pas les empêcher.

## Points tranchés le 19 novembre 2026

1. **Lancement des analyses** : ouvert à **tout utilisateur connecté**, enquêteurs compris. Des quotas par utilisateur et l’audit du lanceur encadrent ce choix (ADR-0022).
2. **Démonstration** (§ 2.4.18) : recette sur **3 à 5 plantes bien connues** de l’équipe de recherche.
3. **Hébergement du calcul** (décision du 20 novembre 2026) : un **VPS Hostinger**, à mettre en place au moment du déploiement. Les offres d’hébergement web et Cloud ne conviennent pas : pas de PostgreSQL, pas de processus permanent, requêtes limitées à 120 secondes.
4. **Couche IA** : via **OpenRouter** ou, depuis l’arbitrage du 12 décembre 2026, via l’**API Claude d’Anthropic**, les deux derrière une même couche et choisis par configuration (ADR-0034, proposé). Le modèle recommandé est Claude Opus 5.5. La règle d’envoi est inchangée : uniquement des données scientifiques publiques. La rétention nulle reste imposée à OpenRouter (ADR-0022) ; la rétention standard d’Anthropic est acceptée parce qu’aucune donnée du terrain ne sort du serveur, garantie portée par une liste blanche et un test. Un modèle de langage ne fournit que du texte. Il ne remplace pas le calcul de toxicologie et de docking.

## Points retenus par défaut le 20 novembre 2026

Ces choix ont été approuvés avec l’ADR-0022.

1. **Découpage** : J7 métabolites, J8 toxicologie et rapports, J9 métabolites les mieux documentés, J10 IA documentaire et fiche intégrée. Le docking, d’abord prévu en J9, est reporté : l’encadrement scientifique ne le demande pas pour cette thèse et il pourrait faire l’objet d’un travail distinct.
2. **Validation** : réservée aux rôles `reviewer` et `admin`, comme pour les identifications.
3. **Taille du VPS** : KVM 4 recommandé (4 vCPU, 16 Go). Les coûts récurrents, VPS et OpenRouter, sont à déclarer (§ 2.4.17).

## Reste à fournir

- **Noms des 3 à 5 plantes de démonstration**, avant J7. Chacune doit exister dans le catalogue avec une identité validée.
