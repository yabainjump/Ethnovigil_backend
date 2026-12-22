# Architecture d’EthnoVigil

## Vue d’ensemble implémentée

```mermaid
flowchart LR
  UI[Ionic / Angular] --> STORE[SurveyStoreService]
  STORE --> PORT[EthnobotanyRepository]
  PORT -->|navigateur| IDB[(IndexedDB v5 + outbox)]
  PORT -->|Android| SQL[(SQLite / SQLCipher v6 + outbox)]
  UI --> CAMERA[Camera / Filesystem privé]
  UI --> GPS[Geolocation]
  UI --> SYNC[Moteur push/pull]
  SYNC --> API[NestJS / Fastify /api/v1]
  API --> PG[(PostgreSQL 18 natif)]
```

Le frontend reste autonome et offline-first. `main.ts` sélectionne IndexedDB dans le navigateur et SQLite chiffré sur Android. Le moteur commun vérifie réellement l’API, pousse l’outbox authentifiée, tire le journal serveur puis transfère les médias dont l’observation est synchronisée. Les originaux restent dans le stockage privé local après succès.

J4.0 ajoute une identité par téléphone E.164 aux nouveaux comptes, tout en conservant l’e-mail des comptes historiques. Le compte d’authentification, le profil scientifique facultatif et le statut d’accréditation sont des notions séparées. L’inscription publique attribue exclusivement `collector`; les rôles élevés et vérifications restent administratifs. La navigation démarre sur le login sans session, ou directement sur le tableau de bord lorsqu’un JWT encore valide est restauré depuis le stockage sécurisé Android. Voir les ADR 0010 et 0012.

Le parcours profil sépare désormais strictement la consultation (`/profile`, intégrée aux onglets principaux) de l’édition (`/profile/edit`, écran autonome). La consultation agrège uniquement les données réelles du profil, du stockage local, de la synchronisation et des accréditations; elle ne fabrique ni score de fiabilité ni certificat. L’édition conserve les champs réglementaires en lecture seule et renvoie vers la procédure dédiée de justificatifs.

J4.1–J4.3 ajoutent un référentiel botanique versionné, des propositions distinctes des décisions scientifiques et un registre de préparation dataset. Les espèces validées peuvent être mises en cache hors ligne; aucune observation n’est convertie implicitement en taxon. Les rôles `reviewer` et `admin` motivent les décisions, tandis que seul `admin` gère le catalogue, les rôles et les actifs dataset. Aucun modèle IA n’est déclaré disponible. Voir l’ADR-0011.

J4.1 est consolidé par un modèle normalisé : taxon, synonymes, noms vernaculaires contextualisés, description, images de référence, sources, assertions sourcées et lots d’import. Le pipeline GBIF/Wikimedia Commons/Europe PMC produit uniquement une file de candidats. L’acceptation du candidat crée un brouillon; chaque image, source et assertion conserve son propre état de revue, son réviseur, sa date et sa justification. La fiche distingue la bibliographie candidate des affirmations validées. Voir l’ADR-0013 et `scientific-source-policy.md`.

J4.2 enrichit uniquement les taxons déjà présents. Deux tables additives séparent les jobs/checkpoints des propositions par taxon. GBIF, iNaturalist, Europe PMC, PubMed et Crossref alimentent un instantané comparatif; l’écriture métier n’intervient qu’après décision motivée et contrôle optimiste de `botanical_species.version`. Les médias, observations, assertions et dépôts IndexedDB/SQLCipher restent hors de ce flux. Voir l’ADR-0017.

J5 place au centre de la fiche les manifestations rapportées par le répondant, en complément des usages structurés par listes contrôlées. Ce sont des enfants de l’agrégat observation, synchronisés par le même protocole J3.2. Aucune normalisation automatique, causalité ou toxicité n’est inférée ; la normalisation assistée relève de J6, sous validation humaine. J5.2 ajoute un export CSV et une sauvegarde chiffrée, calculés sur l’appareil, sans nouvelle route serveur. Voir les ADR 0019 et 0020.

La file de candidats est paginée et filtrée côté serveur par lot et statut. Une acceptation groupée explicite et motivée peut traiter jusqu’à 500 correspondances exactes par transaction; les ambiguïtés restent individuelles et aucun contenu n’est validé ou publié par cette action. Voir l’ADR-0015.

Pour les réviseurs et administrateurs, le catalogue rend visibles les médias et références candidates avec leur statut et leur fournisseur; les collecteurs restent limités au contenu accepté. Les miniatures utilisent l’URL média et la page source demeure un lien d’attribution distinct. La recherche principale est un champ unique avec correspondance partielle sur les différents noms taxonomiques. Voir l’ADR-0016.

L’ADR-0014 retire le plafond métier historique de 50–200 espèces. Le catalogue central est paginé et indexé (`pg_trgm`), les identifiants fournisseurs et l’historique taxonomique sont normalisés, et les imports sont des jobs PostgreSQL avec checkpoint, pause/reprise, idempotence et erreurs bornées. GBIF, iNaturalist, Wikimedia, Europe PMC et PubMed sont des adaptateurs indépendants; WFO utilise ses distributions officielles, tandis que POWO/APD restent manuels sans droit d’automatisation confirmé. Les gros volumes utilisent des exports officiels, jamais un jeu mondial en mémoire.

Android ne synchronise pas le catalogue central complet. `catalog_packages` publie des sous-ensembles validés par région, famille ou besoin; le client les télécharge page par page dans SQLite/SQLCipher. Ce canal de référence est indépendant de l’outbox enquêtes/observations J3.2.

La projection réseau retire les clés étrangères locales redondantes des objets imbriqués (`observationId` des usages, sources et coordonnées) avant validation par l’API; le modèle SQLite/IndexedDB reste inchangé. Une opération acceptée ou en conflit conserve sa réponse idempotente. Une opération rejetée, qui n’a produit aucune mutation serveur, peut être revalidée sous le même UUID après correction du payload. L’action utilisateur « synchroniser maintenant » rend immédiatement les échecs éligibles, tandis que les reprises automatiques conservent leur backoff.

## Domaine et interface

- Une `Survey` possède un UUID immuable, un code lisible, des données territoriales, un statut, une révision et un état de synchronisation.
- Une enquête contient plusieurs `BotanicalObservation`. Une observation contient plusieurs usages, sources et photographies, ainsi qu’au plus une localisation.
- Les routes distinguent création, consultation et modification. Depuis J5, le formulaire botanique comporte sept étapes adaptées au mobile : identification, description, usages, manifestations, photos, localisation, sources et notes.
- `SurveyStoreService` orchestre les signaux Angular et le port de persistance. Les adaptateurs n’exposent aucun type de stockage à l’interface.
- Les statistiques du tableau de bord proviennent uniquement des données locales. Une plante distincte n’est comptée que si son identification est marquée `confirmed` et possède un nom scientifique.
- Le tableau de bord agrège le profil actif, l’état réseau/API, le résumé de synchronisation, les enquêtes et observations locales ainsi que le cache botanique. Les cartes de plantes utilisent les photographies privées déjà stockées sur l’appareil et révoquent leurs URL temporaires; aucun indicateur, alerte ou résultat d’IA fictif n’est affiché.
- **Page d’accueil publique (web), 3 décembre 2026.** `features/landing/` présente l’outil et mène à la connexion ou à l’inscription. Elle occupe la racine `/` du site lorsque `publicLandingGuard` (un `canMatch`) constate une plateforme web et aucune session ; sinon la route suivante s’applique comme avant : tableau de bord pour une session ouverte, connexion dans l’application Android. `/accueil` l’affiche dans tous les cas. Elle ne lit aucune donnée d’étude et n’appelle pas l’API : ses chiffres décrivent des fonctions livrées, sa maquette de téléphone est marquée comme illustration, et sa démonstration exécute `bestProposal` sur le dictionnaire de départ dans le navigateur, sans rien enregistrer. Ses visuels sont en SVG et CSS, sans image ni police tierce, ce qui respecte la CSP du déploiement (ADR-0028). La page est découpée en sous-composants pour rester sous le budget de 4 ko de style par composant. Son en-tête montre le logo et le nom sans la mention « CM », que l’en-tête de l’application conserve (`design.md` §5.1). Pendant la visite, le titre du document et la couleur de barre du navigateur (`theme-color`, vert forêt) sont ceux de la page, puis rendus à l’application à sa sortie ; les balises d’aperçu des liens sont statiques dans `index.html` (voir `deployment.md`, « Aperçu des liens »).
- **Animations de la page d’accueil.** Entrée du hero (titre mot à mot, feuilles qui poussent puis se balancent, maquette en perspective), parallaxe au défilement, barre de progression de lecture, inclinaison et halo qui suivent la souris, apparitions au défilement (`IntersectionObserver`) et illustrations qui se dessinent. Seuls `transform` et `opacity` sont animés en continu, pour les téléphones d’entrée de gamme. Les écouteurs de défilement et de pointeur sont posés hors du template, passifs et lus une fois par image : ils ne déclenchent pas la détection de changements. Les effets de pointeur sont réservés à un pointeur précis (`pointer: fine`), et `prefers-reduced-motion` affiche directement l’état final, sans mouvement. Les styles d’animation partagés sont dans `landing-motion.scss` ; le décor et l’illustration du hero sont des composants à part, toujours pour le budget de style.
- Les écrans authentification, accueil, enquêtes, observation, référentiel, analyse et profil partagent les tokens visuels issus de la maquette Figma : vert `#006851`, surfaces menthe, cartes blanches, rayons et navigation mobile cohérents. Cette couche de présentation ne modifie ni les ports de stockage, ni l’outbox, ni les contrats REST; les exemples chiffrés de la maquette ne sont jamais injectés dans les données réelles.

## Persistance

IndexedDB `ethnovigil-local` est en version 5 sans supprimer `survey-drafts`. Il ajoute `sync-outbox`, `sync-state`, `sync-conflicts` et les états de transfert média aux stores métier existants ; les manifestations J5 sont imbriquées dans la ligne d’observation. SQLite/SQLCipher est en version 6 avec les mêmes responsabilités, des colonnes additives de révision serveur, propriétaire, tombstone et reprise photo, le cache botanique (v4), la table `adverse_events` (v5) et une colonne JSON `fiche_details` par table d’agrégat pour les champs de la fiche terrain (v6). L’ouverture réconcilie la connexion native avec le contexte JavaScript, ce qui permet un redémarrage propre après rechargement de la WebView.

Android utilise la base `ethnovigil` et les migrations de `sqlite-migrations.ts`. Les contraintes SQL imposent clés primaires, unicité des codes, plages GPS, statuts et clés étrangères. Les écritures d’un agrégat et la migration historique sont transactionnelles.

L’écriture métier et l’opération d’outbox sont atomiques. Une donnée historique sans propriétaire reste locale et n’est jamais mise en file automatiquement. Les données associées à un compte ne sont visibles que sous cette identité active. Les décisions détaillées se trouvent dans les ADR 0002 à 0007.

## Photographies et GPS

Camera permet la prise de vue et le choix dans la galerie. Filesystem copie les fichiers Android sous `Directory.Data`; la base conserve les métadonnées et le SHA-256. Le navigateur conserve un `Blob` séparé dans IndexedDB. Les aperçus utilisent des URL temporaires révoquées à la fermeture de l’écran.

J3.3 ajoute un état média persistant et une reprise après interruption. Pour la limite de 12 Mo, le client recommence le fichier complet sous le même UUID. Le backend valide la signature JPEG/PNG, la taille et SHA-256, écrit un temporaire puis renomme atomiquement sous `MEDIA_STORAGE_PATH`. Ce répertoire n’est ni public ni versionné; PostgreSQL ne conserve que les métadonnées et la clé relative. Toute lecture ou suppression passe par l’API authentifiée et les contrôles de propriété. Voir l’ADR-0009.

Geolocation ne demande la permission que lorsque l’utilisateur déclenche la capture. La saisie manuelle reste disponible, avec validation des plages latitude/longitude. Aucune carte ou API distante n’est nécessaire.

## Backend et frontières de sécurité

Le backend NestJS/Fastify conserve le préfixe `/api`, CORS explicite, validation globale et erreurs non sensibles. Les routes métier `/api/v1` utilisent un JWT court, vérifient l’utilisateur actif en base et appliquent propriété et rôles `collector`, `reviewer`, `admin`. `sync/push` déduplique chaque UUID d’opération dans une transaction; `sync/pull` expose un journal monotone filtré par propriétaire. L’inscription publique, limitée, crée exclusivement un collecteur non vérifié; seuls les administrateurs peuvent changer un rôle, depuis la console `/tranquil` (ADR-0032), dont toutes les routes répondent `404` à tout autre appelant.

PostgreSQL 18.3 s’exécute comme service Windows natif sur `127.0.0.1:5432`; aucun conteneur n’intervient dans l’exploitation ou les tests. PostgreSQL reprend les UUID et relations locales. Il ajoute propriété, dates serveur, tombstones, audit et contrôle optimiste de révision. TypeORM fonctionne uniquement par migrations versionnées avec `synchronize=false`. Les E2E utilisent le schéma réservé `ethnovigil_e2e`, vérifient ce schéma avant tout nettoyage et ne touchent donc pas aux tables de recette. Les détails sont dans les ADR 0006 à 0008 et `backend-api.md`.

Pour la recette Android LAN, le backend reste lié à `127.0.0.1:3000`. Un proxy Node HTTPS local, lié uniquement à l’adresse Wi-Fi courante, relaie `3443` vers le backend. Son certificat serveur est signé par une autorité de recette générée dans le magasin Windows; les artefacts privés restent sous `.local/`, hors Git. Seul le variant Android debug accepte une autorité installée par l’utilisateur. Le variant release conserve les seules autorités système et le HTTP clair reste interdit.

Sur Android, SQLCipher utilise un secret aléatoire conservé par le plugin, les fichiers sont privés, `allowBackup=false` et le HTTP clair est interdit. IndexedDB n’est pas chiffré par l’application. Aucun secret, contenu d’enquête ou média réel ne doit être versionné ou journalisé.

## Limites

- Aucun stockage public, octet photo en PostgreSQL ou reconnaissance IA. Les données métier utilisent J3.2; les médias suivent le protocole séparé J3.3.
- Aucun service worker : le démarrage web à froid hors ligne n’est pas garanti.
- La recette Android réelle du jalon 2 est clôturée avec les réserves manuelles consignées dans `testing.md`.
- Android conserve le JWT court dans un stockage AES-GCM adossé au Keystore; le navigateur le limite à `sessionStorage`. Une reconnexion reste requise après expiration, faute de jeton de renouvellement révocable. La sauvegarde chiffrée et la restauration additive existent depuis J5.2 (ADR-0020) ; il n’existe pas de révocation hors ligne.

## Saisie alignée sur la fiche terrain — J5.3

La fiche papier « ethnobotanique et phytovigilance » ajoute le profil de l’informateur, le lieu et la période de récolte, les mélanges, la dose au moment de l’effet, des systèmes touchés multiples, le délai catégorisé et le profil du patient. L’ADR-0021 les range dans les enfants existants de l’agrégat observation (observation, source, usage, manifestation), sans nouvelle entité synchronisée.

- Stockage additif : migration PostgreSQL `FieldSheet1763600000000` (colonnes typées et contraintes `CHECK`), SQLite v6 (colonne JSON `fiche_details`), IndexedDB inchangé (objets imbriqués).
- Une seule définition des tranches d’âge, copiée côte à côte (`age-groups.ts` frontend et backend) : la tranche se déduit de l’âge réel quand il est saisi, et l’API refuse une tranche incohérente.
- Compatibilité J5 : une clé absente conserve la valeur serveur; `bodySystem` reste le premier élément de `bodySystems`.
- Export : tranche d’âge par défaut; âge réel, sexe, grossesse et allaitement seulement sur choix explicite.

La correspondance champ par champ est dans `cahier-des-charges-fiche-terrain-addendum.md`.

## Statistiques descriptives — J6

L’ADR-0023 définit un calcul unique, `computeFieldStatistics`, copié côte à côte dans le frontend (`core/statistics`) et le backend (`src/statistics`) :

- le téléphone l’applique hors ligne aux fiches de l’identité connectée (« Mes fiches ») ;
- l’API l’applique aux données synchronisées (`GET /api/v1/statistics`), pour toute l’étude ou pour le seul collecteur selon le rôle.

Rien n’est stocké ni synchronisé. L’écran `/statistics` est ouvert depuis l’onglet Analyse. Il présente des totaux, des tableaux de fréquence en barres, les plantes classées, les associations plante–manifestation, les filtres du cahier des charges § 21 et un export CSV au format long.

## Normalisation assistée — J6.1

L’ADR-0024 ajoute un dictionnaire de termes normalisés (table serveur, cache local) et un moteur de proposition déterministe, `term-normalization.ts`, copié côte à côte comme les statistiques. Il n’y a pas d’IA : aucune parole de répondant ne quitte l’application.

- L’enquêteur décide sur la fiche, hors ligne.
- Un réviseur harmonise toute l’étude depuis `/normalization`. La correction est publiée dans le journal de synchronisation.
- L’administrateur gère le dictionnaire depuis `/terms-admin`.
- Les statistiques ajoutent les termes normalisés et les doublons possibles de noms de plantes (§ 23).

## Comparaison terrain/littérature — J6.2

L’ADR-0025 rend la base bibliographique J4 utilisable :
- la fiche plante permet aux réviseurs d’accepter une référence, de rédiger une affirmation et de la valider ;
- une affirmation peut désigner un terme du dictionnaire J6.1.

Le module serveur `literature` (contrôleur, service, dépôt et fonctions pures `literature-comparison.ts`) compare, par espèce, les manifestations normalisées du terrain et les affirmations validées. Il produit aussi les pistes à investiguer, consultables dans `/literature` (réviseurs, administrateur). Le tableau de bord des statistiques compte les fiches à vérifier et les pistes.

## Moteur phytochimique — J7

L’ADR-0026 met en œuvre le module 1 de l’ADR-0022. Il comprend trois parties :
- **Programme de calcul** `ethnovigil_backend/science/` (Python 3.13, RDKit 2026.09.2, psycopg 3), sans port réseau :
  - `lotus_import` importe une version figée de LOTUS (Zenodo, empreintes vérifiées) ;
  - `worker` prend les jobs `insilico_analyses` par `FOR UPDATE SKIP LOCKED` et exécute `phytochemistry` (noms et synonymes du catalogue et de GBIF, occurrences LOTUS, contrôle RDKit) ou `manual_metabolite` (DOI vérifié par doi.org, structure PubChem contrôlée par RDKit). Résultats et statut final sont écrits dans une seule transaction.
- **Module NestJS** `insilico` : lancement sous quotas, annulation, revue groupée et réglages. Le détail d’une espèce et les paquets catalogue exposent les relations acceptées (`phytochemistry-read.ts`).
- **Frontend** : rubrique `app-phytochemistry-panel` et carte `app-molecule-card` sur la fiche plante. `MoleculeRendererService` charge RDKit.js (WebAssembly, copié dans `assets/rdkit`) à la première molécule. Le cache `ethnovigil-phytochemistry` (IndexedDB) garde les molécules des paquets téléchargés.

## Rapports scientifiques — J8.1

L’ADR-0030 ajoute le module `reports` au serveur :
- `report-model.ts` assemble l’instantané des douze rubriques, par une fonction pure ;
- `report-pdf.ts` le rend avec `pdfkit` et la police DejaVu Sans ;
- `report-csv.ts` le rend en CSV long ;
- `reports.repository.ts` lit les données en réutilisant le calcul descriptif J6, les affirmations J6.2, les métabolites J7 et les prédictions J8 ;
- `reports.service.ts` archive chaque version dans le stockage privé.

Côté application, `app-species-reports` est la rubrique de la fiche plante, et `ReportsService` enregistre les fichiers par `DataExportService.saveBlob`.

## Mise en production — ADR-0028

Le déploiement visé est un VPS administré par cPanel, avec Apache en frontal :

- **deux sous-domaines** : l'un sert le build statique de l'application, l'autre ne contient qu'un `.htaccess`
  de proxy vers l'API. Les chemins publics gardent le préfixe `/api` ;
- **trois processus PM2** : `ethnovigil-postgres` (PostgreSQL 18 installé dans le compte, `127.0.0.1:5433`,
  car celui du système est en version 10), `ethnovigil-api` (NestJS lié à `127.0.0.1`) et `ethnovigil-science`
  (worker Python, aucun port). Ni l'API ni la base ne sont joignables depuis l'extérieur ;
- **des scripts lancés à la main, depuis `~`**, comme pour Tinguilin : `setup-ethnovigil-postgres.sh` une fois,
  puis `deploy-ethnovigil-backend.sh`,
  `deploy-ethnovigil-science.sh` et `deploy-ethnovigil-frontend.sh`, versionnés dans `deploy/` du dépôt backend
  et copiés dans le dossier personnel du compte. Aucun déploiement n'est déclenché par un `push`, et les
  migrations sont précédées d'un `pg_dump`.

La marche à suivre est dans `docs/deployment.md`.

## Toxicologie prédictive — J8

L’ADR-0027 met en œuvre le module 2 de l’ADR-0022, par **import contrôlé** : aucun outil de prédiction n’offre aujourd’hui un accès automatisé couvrant les points demandés, et la plateforme n’exécute aucun modèle de toxicité.

- **Serveur** : module `insilico` étendu (`toxicity.controller`, `toxicity.service`, `toxicity.repository`). Il fige la liste des molécules d’un lot, reçoit le fichier de résultats en `text/csv`, l’enregistre dans le stockage privé réutilisé des photographies (`PrivateFileStorageService`) et crée un job `toxicity_import`.
- **Serveur de calcul** : `ethnovigil_science.toxicity` relit le fichier, vérifie son empreinte, rattache chaque ligne à sa molécule, puis écrit les prédictions en attente de validation. Le format de chaque outil est décrit dans `science/toxicity-profiles.json`, pas dans le code.
- **Frontend** : `app-toxicity-panel` sur la fiche plante — étapes guidées, liste des molécules du lot avec leur dépôt, tableaux par famille de points, revue groupée. En ligne uniquement.

**Un fichier par molécule (amendement de l’ADR-0027, 22 décembre 2026).** Le premier fichier réel de ProTox 3.0 a montré que son interface web n’accepte **qu’une molécule à la fois** et que son export **ne la nomme pas** ; le script d’API, qui produisait la colonne `input`, répond 404. La molécule est donc désignée **au dépôt** — `PUT /v1/insilico/toxicity/submissions/:id/molecules/:metaboliteId/results` —, et non lue dans le fichier. Conséquences sur la chaîne :

- `toxicity_submission_molecules` porte désormais son propre fichier (empreinte, clé d’objet, taille, job, dates), par une migration **additive** ; les colonnes de fichier du lot restent et servent aux fichiers qui couvrent plusieurs molécules.
- Un lot est créé sur une **sélection** de molécules acceptées (`metaboliteIds`), et reçoit un fichier après l’autre ; il devient « à valider » dès le premier fichier lu, sans cesser d’en accepter.
- `parse_results` accepte un `bound_metabolite_id` : la colonne `input` n’est alors plus exigée. **Garde-fou** : dès qu’une ligne nomme une entrée, elle doit nommer celle-là — une autre molécule comme une structure inconnue font écarter la ligne, qui est comptée (`mismatchedRows`). C’est ce qui empêche un fichier déposé au mauvais endroit d’attribuer silencieusement une toxicité à la mauvaise molécule.
- L’ancien format à colonne `input` reste lu : si le script d’API revient, rien ne change.

Les éléments communs aux moteurs (erreurs, résultat, versions, lecture de l’espèce) vivent dans `ethnovigil_science.analysis`, et la table des moteurs dans `ethnovigil_science.engines`.

## Console d’administration `/tranquil` — ADR-0032

Une console web réservée à l’administrateur rassemble les tâches de pilotage qui n’avaient pas d’écran : rôles et activation des comptes, quotas d’analyses, quota d’aide documentaire, publication des paquets du catalogue, suivi des files de revue, de la synchronisation et du journal d’audit. Elle est décrite à l’écran dans `design.md` et côté API dans `backend-api.md`.

**Adresse et visibilité.** L’écran occupe `/tranquil` et le serveur `/api/v1/tranquil/…`, plutôt que `/admin` : les robots qui balaient les adresses d’administration courantes ne trouvent rien. Ce préfixe n’est pas un secret — il figure dans le code JavaScript servi au navigateur — et ne protège donc rien par lui-même.

**Une seule garde.** `TranquilGuard` délègue à `AuthGuard` (jeton signé et non expiré, compte actif, rôle relu en base) puis exige le rôle `admin`. Tout refus, quelle qu’en soit la cause, lève `NotFoundException` : la réponse est celle d’une adresse inexistante, jamais `401` ni `403`. `RolesGuard` n’est volontairement pas utilisé ici, car son `403` confirmerait que la route existe. Côté frontend, `tranquilGuard` est un `canMatch` : la section n’est mise en correspondance que sur le web et pour un administrateur connecté ; sinon la route générique prend le relais et affiche « page introuvable ».

**Lecture seule par défaut.** Le dépôt de la console interroge la base en lecture par requêtes SQL explicites, sans créer aucune table : tout ce qu’elle affiche existait déjà, y compris les envois de synchronisation rejetés, lus dans `sync_operations.response`. Les deux seules écritures — changement de rôle, activation d’un compte — passent par une transaction qui prend un verrou applicatif, relit la cible, applique des règles pures (`tranquil-rules.ts`) puis écrit une ligne d’audit. Les garde-fous refusent, avec un `409`, de modifier son propre rôle et de retirer le dernier administrateur actif. Une décision rejouée ne crée pas de seconde ligne d’audit.

**Écrite en Angular seul.** La console n’utilise aucun composant d’Ionic : elle porte son propre défilement, ses icônes sont des tracés SVG et ses confirmations reposent sur l’élément `dialog` du navigateur. Elle reste dans la même application Angular, sous le même routeur, et garde les couleurs et la typographie de `design.md` ; l’application de terrain, elle, demeure entièrement Ionic. Ce choix ne touche ni route, ni contrat d’API, ni règle d’autorisation (amendement de l’ADR-0032).

**Ce que la console ne montre jamais.** Aucune parole de répondant, aucun contenu de fiche, aucune coordonnée GPS, aucun instantané de synchronisation. Les dépenses d’IA n’y figurent pas non plus : elles se suivent dans les consoles d’Anthropic et d’OpenRouter. Ce qui s’y règle, ce sont des bornes d’exécutions, jamais des montants : les quotas d’analyses de l’application, depuis J10 le quota d’aide documentaire, qui compte extractions et synthèses ensemble (ADR-0034, point 9), et depuis J11 celui des identifications par photo (ADR-0035, point 13). Les trois vivent dans la même table de réglages, avec des compteurs distincts, parce qu’une analyse in silico dépense du CPU, qu’un appel d’IA dépense de l’argent, et qu’une photographie n’est pas demandée par les mêmes personnes qu’un article.

## Évolution acceptée : module d’analyse in silico — J7, J8, J8.1, J9 redéfini, J10 livrés et J11 écrit

```mermaid
flowchart LR
  UI[Ionic / Angular<br/>rubrique « Analyse in silico »] -->|JWT| API[NestJS /api/v1<br/>auth, rôles, audit]
  API --> PG[(PostgreSQL<br/>catalogue + tables in silico + jobs)]
  W[Worker Python ethnovigil_science<br/>phytochimie · toxicologie · docking] -->|prend les jobs, écrit résultats| PG
  W --> FS[(Stockage privé<br/>structures, poses, rapports)]
  W -->|données publiques uniquement| EXT[LOTUS · PubChem · RCSB PDB · outils de prédiction]
  APP[Collecte terrain hors ligne] -. inchangée .-> API
```

L’ADR-0022, accepté le 20 novembre 2026, garde l’interface Angular/Ionic et NestJS comme seule API publique, et ajoute un worker Python sans port public pour RDKit, AutoDock Vina et les adaptateurs de prédiction. Les tâches longues passent par des jobs PostgreSQL, sur le modèle J4.1/J4.2, sans Redis ni Celery en phase 1. La plante analysée est un taxon validé du catalogue. Les données de terrain n’y sont rapprochées que par une identification confirmée (`confirmed_species_id`). Chaque résultat conserve sa source, son niveau de preuve, l’outil, la version, les paramètres et la validation humaine. Aucun score n’est inventé et aucune causalité n’est conclue. Le calcul est en ligne. Depuis J7 (ADR-0026), les relations plante–métabolite acceptées sont aussi consultables hors ligne, en lecture seule. La synchronisation des enquêtes n’est pas modifiée. Les exigences sont résumées dans `cahier-des-charges-in-silico-addendum.md`.

**J9, docking : reporté le 12 décembre 2026 (ADR-0031).** L’encadrement scientifique ne le demande pas — le protocole de thèse décrit une toxicologie des réseaux menée par l’équipe sur SwissADME, SwissTargetPrediction et ProTox. Le jalon devient le **classement des métabolites les mieux documentés** d’une plante, à partir des relations que J7 écrit déjà, et leur soumission par lot aux outils que l’équipe utilise, comme en J8. Aucun code de docking n’a été écrit ; la conception ci-dessous reste valable le jour où il sera demandé.

**J9 livré le 12 décembre 2026 (ADR-0033) : métabolites les mieux documentés, et références ouvrables.** Les molécules acceptées d’une plante sont classées par **nombre d’articles distincts** qui les rapportent — un article étant identifié par son DOI, à défaut par son identifiant Wikidata. Ce compte dit combien de publications rapportent la molécule, jamais en quelle quantité elle est présente : l’abondance mesurée est hors de portée des bases publiques. Seules les relations acceptées comptent ; celles qui restent à examiner sont annoncées à part, et les articles trouvés sous un synonyme GBIF sont comptés séparément, sous la mention « nom à vérifier ». Le classement est un ordre, pas un filtre : aucune molécule citée n’est écartée, et rien n’en est déduit. Le calcul se fait en lecture, dans `phytochemistry-read.ts`, sans table ni colonne de résultat. Un nouveau job `reference_check`, réservé aux réviseurs, demande à doi.org si chaque référence s’ouvre et consigne l’issue dans `reference_checked_at` et `reference_check_result` : un lien introuvable annote la relation, il ne l’écarte jamais, et un service indisponible n’écrit rien. Le fichier destiné à ProTox reste inchangé (`smiles,inchikey,name`).

**J10, premier livrable, le 12 décembre 2026 (ADR-0034) : extraction documentaire assistée.** Un modèle de langage relit le **résumé autorisé** d’une source scientifique déjà acceptée et **propose** des affirmations documentaires pour une espèce validée. Il n’écrit aucune donnée nouvelle : les propositions entrent dans `documentary_assertions` au statut `pending`, par le chemin que J4.2 a posé, et c’est le réviseur qui tranche depuis l’écran existant. Ce qui sort du serveur est borné par une liste blanche — nom de l’espèce, synonymes, métadonnées de la source, résumé autorisé — et aucune table d’enquête n’est lue par cette couche ; trois tests le gardent, dont un qui relit les sources. Chaque proposition doit citer un passage qui se retrouve dans le texte envoyé, sinon le serveur l’écarte avant la revue : c’est ce qui élimine les énoncés inventés. Deux fournisseurs sont possibles derrière une même interface, l’API Claude d’Anthropic et OpenRouter, choisis par configuration ; les clés vivent dans l’environnement du serveur. L’appel passe par un job, verrouillé en base par `FOR UPDATE SKIP LOCKED`, jamais par une attente à l’écran.

**J10, second livrable, le 12 décembre 2026 (ADR-0034) : synthèse par plante.** Un modèle organise en trois sections — usages rapportés, données expérimentales et cliniques, signaux de sécurité — les affirmations documentaires qu’un réviseur a **déjà acceptées** pour une plante, plus les métabolites acceptés. Il n’ajoute aucun fait : chaque section doit citer un passage retrouvé dans un énoncé validé, sinon le serveur l’écarte. La liste blanche du point 3 a été étendue pour cela, par décision explicite, aux affirmations acceptées ; les interdits restent entiers, `normalized_terms` comprise. Production et validation sont deux fichiers distincts : celui qui appelle le fournisseur n’a aucun chemin pour écrire la décision du réviseur, et un test relit les sources pour le garantir. Une synthèse n’entre dans un rapport qu’après avoir été acceptée ; elle y est alors **figée** avec le modèle et la date, dans un instantané passé au format `ethnovigil-rapport-2`. Un rapport archivé avant cette date se relit inchangé, et une synthèse acceptée plus tard n’altère aucun rapport déjà produit. Ce que les affirmations validées ne couvrent pas est **compté** par le serveur, catégorie par catégorie, et nommé dans le rapport : une absence se dit, elle ne se devine pas. Les deux livrables partagent une **borne par personne** (point 9) : extractions et synthèses sont comptées ensemble, parce que ce qu’il faut borner est la dépense chez le fournisseur et non le type d’appel ; l’index d’unicité, lui, borne la plante.

**J11 écrit le 13 décembre 2026 (ADR-0035) : identification assistée par photographie.** Un modèle multimodal regarde la photographie d’une plante et rend **au plus cinq pistes**, avec pour chacune ce qui, sur l’image, soutient ou contredit l’hypothèse. Il ne rend jamais d’identification, aucun pourcentage de confiance, et « photo insuffisante » est une réponse valable que le serveur impose quand plus rien n’est retenu. C’est la première fonction par laquelle une donnée de terrain quitte le serveur, et la frontière de l’ADR-0034 est amendée en conséquence : « aucune donnée de terrain, sauf les pixels d’une photographie botanique, nettoyés, sur demande explicite ». Quatre choses la conditionnent, et chacune est vérifiée deux fois — à la demande, puis avant l’envoi : l’accord du répondant, coché **observation par observation** et faux par défaut, un type de vue botanique, un transfert achevé, un quota de dix analyses par collecteur et par jour. Le nettoyage de l’image ne dépend d’aucune bibliothèque native : le serveur reconstruit le fichier en ne gardant que les segments nécessaires au décodage, puis **relit son propre résultat** et refuse l’envoi s’il y subsiste un seul segment. Ce qui est parti est consigné avant l’appel — empreinte de l’image nettoyée, taille, noms des segments retirés — de sorte qu’un appel en échec laisse quand même la trace de ce qui a quitté la machine. Retenir une piste reste un geste humain : le collecteur crée une proposition d’identification qui cite l’analyse, et un réviseur tranche ; une espèce absente du catalogue ne peut pas être confirmée tant que sa fiche n’existe pas. `POST /v1/ai/predict` continue de répondre `503` : il désigne le modèle entraîné de l’ADR-0011, qui n’existe toujours pas.

**Conception du docking, en attente (ADR-0031).** La cible protéique vient de RCSB PDB (CC0) et n’est jamais choisie automatiquement : un réviseur l’enregistre avec une hypothèse documentée, puis la valide. Le site de liaison est obligatoire et explicite, déduit d’un ligand co-cristallisé ou saisi ; un docking aveugle est refusé. Les ligands sont les molécules déjà acceptées en phytochimie, figées à la création du lot comme en J8. Le worker Python exécute AutoDock Vina 1.2.6 avec Meeko pour la préparation, et archive entrées, paramètres, graine, versions et poses dans le stockage privé (ADR-0009). Le calcul est **borné** parce que le VPS est partagé (ADR-0028) : chaque docking garde un seul cœur, non pour la charge mais parce que Vina perd son déterminisme au-delà, et le parallélisme porte sur les couples molécule × cible, deux à la fois au départ, sous verrou PostgreSQL, en priorité basse, avec durée maximale par couple, exhaustivité et taille de lot bornées, réglables dans `insilico_settings`. Le nombre de couples simultanés n’est relevé qu’après un chronométrage réel, et la taille du VPS doit d’abord être consignée dans `deployment.md`. Un lot terminé attend la validation motivée d’un réviseur avant d’alimenter la rubrique 7 des rapports (ADR-0030). La visualisation 3D s’appuie sur `3dmol`, servi par le site lui-même pour rester dans la CSP. Aucune donnée de docking n’est synchronisée vers le téléphone. Un **classement par cible** est produit, sur accord de l’encadrement scientifique, encadré par cinq conditions : re-docking du ligand natif comme témoin avec son RMSD, efficacité du ligand affichée à côté du score brut, aucune comparaison entre cibles, liste arrêtée et motivée par un réviseur, et l’intitulé « molécules retenues pour examen expérimental ». Aucun seuil d’affinité n’est présenté comme favorable.
