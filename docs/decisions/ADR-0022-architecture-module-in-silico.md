# ADR-0022 — Architecture du module d’analyse in silico

## Statut

Proposé le 19 novembre 2026. En attente d’approbation. Il ne remplace aucune décision acceptée. S’il est accepté, il complète les ADR 0001, 0006, 0008, 0011 et 0018.

## Contexte

Le cahier des charges du module in silico (v1.0, § 2.4.12) propose des pistes : React ou Next.js, Python/FastAPI, Celery et Redis, stockage S3, Docker, PostGIS. Il autorise explicitement le développeur à proposer une architecture adaptée. EthnoVigil a déjà une pile acceptée et en service : Angular/Ionic, NestJS/Fastify, PostgreSQL natif sans conteneur, JWT, rôles, audit et jobs PostgreSQL avec checkpoint. Les outils scientifiques visés, en revanche, sont surtout disponibles en Python ou en exécutables natifs : RDKit, AutoDock Vina, adaptateurs de prédiction.

## Décision proposée

1. **Interface et API inchangées.** Les écrans in silico sont ajoutés au frontend Angular/Ionic existant, en rubrique « Analyse in silico » de la fiche plante. NestJS reste **la seule API publique** : authentification, rôles, propriété, validation des entrées, audit et lecture des résultats. Aucune réécriture en React ou FastAPI.
2. **Moteur scientifique séparé, en Python.** Un service worker (`ethnovigil_science`) contient trois moteurs indépendants : phytochimique, toxicologique et modélisation moléculaire. Il n’expose **aucun port public** et ne reçoit aucune requête du navigateur ou du téléphone. Il est exécuté nativement dans un environnement Python isolé, en cohérence avec l’ADR-0008. Le conteneur reste une option de déploiement, à décider.
3. **Tâches longues par PostgreSQL d’abord.** NestJS crée une analyse et ses étapes dans des tables de jobs, sur le modèle J4.1/J4.2. Le worker les prend par verrouillage (`FOR UPDATE SKIP LOCKED`), écrit checkpoints, résultats et erreurs bornées, et l’interface suit l’état par l’API. Celery et Redis ne sont pas introduits en phase 1. Le contrat de job permet de les ajouter plus tard sans toucher l’API ni l’interface.
4. **Statuts d’analyse** : `pending`, `running`, `awaiting_validation`, `completed`, `failed`, `cancelled`, conformes au § 2.4.8. Une étape qui produit une sélection (molécules, cibles) s’arrête en `awaiting_validation` jusqu’à la décision motivée d’un utilisateur habilité.
5. **Modèle de données additif**, côté serveur uniquement, relié à `botanical_species` :
   - `metabolites` (identifiants chimiques, formule, masse, structure canonique, famille) ;
   - `species_metabolite_evidence` (niveau de preuve `reported | identified | quantified`, source, référence, partie végétale, extrait, méthode, statut de revue) ;
   - `insilico_analyses` et `insilico_steps` ;
   - `toxicity_predictions` (paramètre, sortie brute du modèle, classe, score et confiance **nullables, jamais remplis par défaut**, modèle, version, paramètres) ;
   - `docking_targets`, `docking_runs` (ligand, cible, PDB, site de liaison, paramètres, graine, version du logiciel, scores et poses) ;
   - `insilico_reports` et décisions de validation, auditées par UUID d’acteur.
6. **Reproductibilité.** Chaque calcul conserve les empreintes SHA-256 de ses entrées, la version exacte de l’outil, les paramètres complets et la graine aléatoire éventuelle. Les fichiers produits (SDF, PDBQT, poses, rapports) vont dans un stockage privé hors racine web, comme les médias (ADR-0009), derrière une abstraction qui pourra viser un stockage compatible S3.
7. **Rapports.** Ils sont générés côté serveur, en PDF, CSV et Excel, avec trois sections visuellement distinctes : documentaire, prédictif, expérimental. Les conventions CSV de J5.2 sont réutilisées.
8. **Hors ligne.** Le module est en ligne uniquement et réservé aux rôles scientifiques. Aucune donnée in silico n’est synchronisée vers SQLCipher ou IndexedDB. La collecte de terrain hors ligne n’est pas affectée.
9. **Sources externes et confidentialité.** Les moteurs n’envoient à des services tiers que des données publiques : nom scientifique, identifiants et structures chimiques. Aucune donnée d’enquête, verbatim ou donnée personnelle ne sort. Chaque source ou outil est activé seulement après vérification de ses conditions d’accès, de sa licence et de ses limites (`external-data-sources.md`). Un outil sans accès automatisable autorisé reste manuel, comme POWO et APD.
10. **IA.** La couche IA documentaire (module 4) fera l’objet d’un ADR dédié : fournisseur, données envoyées, citations vérifiables, validation humaine. Tant qu’il n’est pas accepté, aucune synthèse IA n’est produite, et l’interface l’indique, comme pour l’ADR-0011.

## Alternatives écartées

- **Réécrire la plateforme en React/Next.js et FastAPI** : cela jetterait une base testée et recettée (offline-first, synchronisation, sécurité), pour un bénéfice limité au calcul, qui reste de toute façon en Python dans le worker.
- **Calcul dans NestJS** : RDKit et Vina n’ont pas d’intégration Node fiable. Un calcul long bloquerait l’API.
- **Celery et Redis dès la phase 1** : deux services de plus à exploiter, alors que PostgreSQL suffit au volume d’une thèse et offre déjà des jobs transactionnels.
- **Appel direct des services scientifiques depuis le frontend** : impossible à tracer et à sécuriser, et contraire aux quotas.

## Conséquences

- Il faut un troisième composant : dépôt `ethnovigil_science` ou dossier du backend. C’est à trancher, en cohérence avec l’ADR-0018.
- Les migrations PostgreSQL sont additives. Les tables in silico ne touchent ni les enquêtes ni le protocole de synchronisation.
- Les nouveaux écrans demanderont une mise à jour autorisée de `design.md`.
- Le docking exige une machine de calcul dimensionnée. Son coût et son hébergement doivent être déclarés (§ 2.4.17).
- Tests : chaque moteur est testé hors réseau sur des fixtures d’entrée et de sortie réelles et identifiées. La recette du § 2.4.18 s’exécute sur au moins une plante réelle et plusieurs molécules, sans aucune valeur fictive présentée comme calculée.
