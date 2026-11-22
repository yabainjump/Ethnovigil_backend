# ADR-0022 — Architecture du module d’analyse in silico

## Statut

Accepté le 20 novembre 2026 (proposé le 19 novembre 2026). Il ne remplace aucune décision acceptée. Il complète les ADR 0001, 0006, 0008, 0011 et 0018. L’implémentation correspond aux jalons J7 à J10. Le module 1 (J7) est mis en œuvre par l’ADR-0026, qui complète le point 8 par une consultation hors ligne, en lecture seule, des relations plante–métabolite acceptées.

## Contexte

Le cahier des charges du module in silico (v1.0, § 2.4.12) propose des pistes : React ou Next.js, Python/FastAPI, Celery et Redis, stockage S3, Docker, PostGIS. Il autorise explicitement le développeur à proposer une architecture adaptée. EthnoVigil a déjà une pile acceptée et en service : Angular/Ionic, NestJS/Fastify, PostgreSQL natif sans conteneur, JWT, rôles, audit et jobs PostgreSQL avec checkpoint. Les outils scientifiques visés, en revanche, sont surtout disponibles en Python ou en exécutables natifs : RDKit, AutoDock Vina, adaptateurs de prédiction.

## Décision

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
8. **Accès et hors ligne.** Décision du 19 novembre 2026 : **tout utilisateur connecté peut lancer une analyse**, y compris un enquêteur. Les validations (molécules, cibles, paramètres, interprétation, rapports) sont réservées aux rôles `reviewer` et `admin`. Parce que le calcul et l’IA ont un coût, chaque utilisateur a un quota d’analyses simultanées et quotidiennes, réglable par l’administrateur, et toute analyse est rattachée à son lanceur dans l’audit. Le module est en ligne uniquement. Aucune donnée in silico n’est synchronisée vers SQLCipher ou IndexedDB. La collecte de terrain hors ligne n’est pas affectée.
9. **Sources externes et confidentialité.** Les moteurs n’envoient à des services tiers que des données publiques : nom scientifique, identifiants et structures chimiques. Aucune donnée d’enquête, verbatim ou donnée personnelle ne sort. Chaque source ou outil est activé seulement après vérification de ses conditions d’accès, de sa licence et de ses limites (`external-data-sources.md`). Un outil sans accès automatisable autorisé reste manuel, comme POWO et APD.
10. **IA.** Le fournisseur retenu le 19 novembre 2026 est **OpenRouter**, passerelle qui donne accès à plusieurs modèles de langage par une seule API. Le modèle recommandé est Claude Opus 5.5 (`anthropic/claude-opus-5.5`).
    - OpenRouter sert **uniquement** au module 4 : recherche documentaire, extraction, résumés, comparaison et aide à la rédaction. Il ne remplace ni les moteurs phytochimique, toxicologique et de docking, ni leur hébergement. Un modèle de langage ne calcule ni prédiction toxicologique ni score de docking, et toute valeur de ce type venant de lui est rejetée.
    - L’appel part du backend seulement. La clé `OPENROUTER_API_KEY` reste dans l’environnement du serveur, jamais dans le frontend ni dans Git.
    - Le compte impose le routage vers des fournisseurs à **rétention nulle** (ZDR), et la journalisation des prompts reste désactivée.
    - Seules des données scientifiques publiques sont envoyées, jamais un verbatim, une donnée d’enquête ou une donnée personnelle.
    - Chaque réponse est archivée avec le modèle exact, la date, le prompt et les références citées. Une référence est vérifiée dans PubMed, Europe PMC ou Crossref avant affichage, et la validation humaine reste obligatoire.

    Un ADR dédié, rédigé à J10, fixera les prompts, le format de sortie, les coûts et la procédure de changement de modèle. D’ici là, aucune synthèse IA n’est produite, et l’interface l’indique, comme pour l’ADR-0011.

## Alternatives écartées

- **Réécrire la plateforme en React/Next.js et FastAPI** : cela jetterait une base testée et recettée (offline-first, synchronisation, sécurité), pour un bénéfice limité au calcul, qui reste de toute façon en Python dans le worker.
- **Calcul dans NestJS** : RDKit et Vina n’ont pas d’intégration Node fiable. Un calcul long bloquerait l’API.
- **Celery et Redis dès la phase 1** : deux services de plus à exploiter, alors que PostgreSQL suffit au volume d’une thèse et offre déjà des jobs transactionnels.
- **Appel direct des services scientifiques depuis le frontend** : impossible à tracer et à sécuriser, et contraire aux quotas.

## Conséquences

- Il faut un troisième composant : dépôt `ethnovigil_science` ou dossier du backend. C’est à trancher, en cohérence avec l’ADR-0018.
- Les migrations PostgreSQL sont additives. Les tables in silico ne touchent ni les enquêtes ni le protocole de synchronisation.
- Les nouveaux écrans demanderont une mise à jour autorisée de `design.md`.
- Le docking exige une machine de calcul dimensionnée. Son coût et son hébergement doivent être déclarés (§ 2.4.17). OpenRouter ne couvre pas ce besoin. Décision du 20 novembre 2026 : le worker sera hébergé sur un **VPS Hostinger** sous Linux, avec 4 vCPU et 16 Go recommandés (KVM 4), mis en place au déploiement.
  - Le worker est limité à 2 ou 3 cœurs et à une seule analyse lourde à la fois.
  - S’il partage la machine avec l’API, il pourra être déplacé ailleurs sans changer l’API.
  - Les offres d’hébergement web et Cloud de Hostinger sont écartées : elles n’ont pas PostgreSQL et ne permettent ni processus permanent ni requête de plus de 120 secondes.
- La consommation OpenRouter est facturée au nombre de jetons. Elle est plafonnée par le crédit du compte et par les quotas par utilisateur.
- Tests : chaque moteur est testé hors réseau sur des fixtures d’entrée et de sortie réelles et identifiées. La recette du § 2.4.18 s’exécute sur au moins une plante réelle et plusieurs molécules, sans aucune valeur fictive présentée comme calculée.
