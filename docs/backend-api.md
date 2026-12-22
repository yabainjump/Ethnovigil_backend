# API backend — J4.0 à J4.3

## Frontière HTTP

Toutes les routes sont sous `/api`. La santé `GET /api/health` reste publique. Les routes métier sont versionnées sous `/api/v1`, acceptent uniquement des entrées validées et nécessitent `Authorization: Bearer <token>`, sauf l’inscription et la connexion.

| Méthode | Route | Autorisation | Résultat |
|---|---|---|---|
| POST | `/api/v1/auth/register` | publique, limitée | compte `collector` par téléphone E.164 et jeton court |
| POST | `/api/v1/auth/login` | publique, limitée | jeton court; réponse générique et non mise en cache |
| GET | `/api/v1/auth/me` | utilisateur actif | identité et rôle courants |
| GET/PATCH | `/api/v1/users/me/profile` | utilisateur actif | lit ou modifie son profil facultatif |
| PUT/GET | `/api/v1/users/me/profile/photo` | utilisateur actif | photo privée JPEG/PNG, 5 Mo maximum |
| POST | `/api/v1/users/me/password` | utilisateur actif | change le mot de passe après vérification de l’actuel |
| GET/POST | `/api/v1/accreditations` | utilisateur actif | historique personnel et soumission non vérifiée |
| PUT/GET | `/api/v1/accreditations/:id/document` | propriétaire ou relecteur autorisé | justificatif privé PDF/JPEG/PNG |
| GET/PATCH | `/api/v1/accreditations/queue`, `/:id/review` | reviewer/admin | revue motivée sans attribution de rôle |
| GET | `/api/v1/species` | authentifiée | catalogue filtré; collecteur limité aux espèces validées |
| POST/PATCH | `/api/v1/species`, `/:id` | admin | catalogue versionné et import contrôlé |
| POST/GET/PATCH | `/api/v1/identifications/...` | selon rôle | proposition, file, historique et décision motivée |
| GET/POST/PATCH | `/api/v1/ai/readiness`, `/dataset/...` | reviewer/admin | préparation dataset, qualité et manifeste |
| POST | `/api/v1/ai/predict` | authentifiée | `503` tant qu’aucun modèle validé n’est intégré |
| GET/PATCH | `/api/v1/tranquil/...` | admin | console d’administration (ADR-0032); tout autre appelant reçoit `404` |
| GET | `/api/v1/surveys` | authentifiée | enquêtes autorisées, 200 maximum |
| POST | `/api/v1/surveys` | collecteur/admin | crée un UUID client stable |
| GET | `/api/v1/surveys/:id` | propriétaire, relecteur ou admin | enquête autorisée |
| PATCH | `/api/v1/surveys/:id` | propriétaire ou admin | mise à jour si `expectedRevision` correspond |
| GET | `/api/v1/surveys/:surveyId/observations` | accès à l’enquête | observations et relations |
| GET | `/api/v1/surveys/:surveyId/observations/:id` | accès à l’enquête | observation et relations |
| POST | `/api/v1/surveys/:surveyId/observations` | propriétaire ou admin | observation, usages, sources et GPS atomiques |
| POST | `/api/v1/sync/push` | collecteur/admin | applique jusqu’à 50 opérations idempotentes |
| GET | `/api/v1/sync/pull?cursor=0&limit=100` | authentifiée | journal autorisé et prochain curseur |

**J5 (ADR-0019)** : une observation (REST ou `sync/push`) accepte les champs facultatifs `plantOrigins` et `adverseEvents`, et pour chaque usage `plantParts`, `preparationMethods`, `administrationRoutes`, `plantQuantity`, `preparedQuantity`, `administeredQuantity`, `useDuration` et `doseStatus`. Depuis l'amendement du 13 décembre 2026 de l'ADR-0021, un usage accepte aussi `administeredAmount` (nombre facultatif, 0 à 10 000, `null` l'efface) et `administeredUnit` (liste fermée de contenants du terrain, défaut `unknown`), et une manifestation `doseAtEventAmount` et `doseAtEventUnit`. `plantQuantity` et `preparedQuantity` ne sont plus saisis sur l'écran mais restent acceptés, stockés et renvoyés. Les valeurs hors des listes fermées sont refusées. En synchronisation, une incohérence renvoie `rejected` avec l’un des codes `unknown_related_use`, `duplicate_use_id`, `duplicate_adverse_event_id`, `concomitant_products_without_report` ou `contradictory_consequences` ; en REST, elle renvoie `400`. Une clé absente conserve la valeur existante, et une liste vide efface. Les instantanés de synchronisation et les lectures REST incluent ces champs.

**J5.3 (ADR-0021)** : champs facultatifs supplémentaires, avec la même règle « clé absente = valeur conservée » (`null` efface un nombre).

| Niveau | Champs |
|---|---|
| Observation | `formNumber`, `harvestPlaces`, `harvestVillage`, `harvestSeason`, `harvestMonth` |
| Source | `informantProfile`, `informantSex`, `informantAgeYears`, `informantAgeGroup`, `pregnancyAdvice`, `pregnancyAdvicePlants`, `childAdvice`, `childAdvicePlants` |
| Usage | `mixtureStatus`, `mixturePlants`, `mixtureSubstances`, `mixtureFrequency` |
| Manifestation | `bodySystems`, `onsetCategory`, `doseAtEvent`, `doseComparison`, `intakesBeforeEvent`, `treatmentDurationDays`, `patientAgeValue`, `patientAgeUnit`, `patientAgeGroup`, `pregnancy`, `pregnancyMonth`, `breastfeeding` |

En synchronisation, une incohérence renvoie `rejected` avec l’un des codes suivants : `inconsistent_age_group`, `invalid_patient_age`, `pregnancy_month_without_pregnancy`, `contradictory_body_systems`, `inconsistent_body_system` (`bodySystem` doit être le premier élément de `bodySystems`), `mixture_details_without_mixture`, `advice_plants_without_yes` ou `duplicate_form_number` (numéro de fiche déjà utilisé dans l’enquête, sans tenir compte de la casse). En REST, elle renvoie `400`, ou `409` pour un numéro de fiche en double.

Une révision obsolète renvoie `409`. Un collecteur hors périmètre reçoit `403`; une ressource inexistante `404`. Les propriétés inconnues, UUID invalides, textes hors bornes et coordonnées invalides sont rejetés avec `400`. Les erreurs `500` ne divulguent ni requête SQL ni contenu métier.

### Photographies privées J3.3

- `POST /api/v1/observations/:observationId/photos` enregistre idempotemment UUID, type, MIME, taille, SHA-256, date et légende.
- `PUT /api/v1/observations/:observationId/photos/:photoId/content` accepte uniquement un corps `image/jpeg` ou `image/png` de 12 Mo maximum et confirme après vérification d’intégrité.
- `GET .../:photoId/content` diffuse le fichier avec cache privé désactivé; `DELETE .../:photoId` applique une suppression logique puis retire l’objet privé.

Toutes ces routes exigent un JWT et le droit d’accès à l’observation. `MEDIA_STORAGE_PATH` doit désigner un répertoire persistant, sauvegardé, hors racine web et inaccessible au serveur statique.

Chaque résultat de `sync/push` est `accepted`, `rejected` ou `conflict`. Un rejeu du même `operationId` retourne exactement le résultat durable initial. `sync/pull` ne renvoie que les données autorisées et représente les suppressions par `action=delete` avec un instantané nul. L’inscription publique ne crée que des collecteurs non vérifiés; aucun média n’est public.

## Développement local

Depuis `ethnovigil_backend` :

```powershell
Copy-Item .env.example .env
# Remplacer les trois secrets/valeurs de démonstration dans .env.
# Démarrer le service Windows PostgreSQL 18, puis vérifier le port 5432.
npm run db:migrate
npm run user:create
npm run start:dev
```

`DATABASE_URL` cible l’instance PostgreSQL 18 native sur `127.0.0.1:5432`. `npm run test:e2e` crée ses tables dans le seul schéma `ethnovigil_e2e` et refuse son nettoyage si le schéma actif ne correspond pas. Docker n’est pas utilisé.

### Recette HTTPS sur téléphone dans le LAN

1. Lancer le backend sur `127.0.0.1:3000`.
2. Depuis PowerShell 7 et `ethnovigil_backend`, exécuter `./scripts/start-https-lan.ps1`. Le script choisit l’IPv4 LAN active, génère ou réutilise une autorité locale dans le magasin Windows et lance le proxy sur cette seule adresse, port `3443`.
3. Installer manuellement et uniquement sur le téléphone de recette le fichier `.local/https/ethnovigil-local-ca.cer`. Le build debug accepte les autorités utilisateur; le build release ne les accepte pas.
4. Construire une **version de développement** de l’application : le réglage de l’adresse n’existe pas en production, où elle est fixée à la compilation. Installer l’APK par `adb install -r` afin de préserver SQLite, puis renseigner l’URL affichée par le script dans Profil → ⋮ → Synchronisation.
5. Si le port n’est pas déjà joignable, autoriser uniquement TCP 3443 sur le profil de pare-feu privé et retirer cette règle après la recette. Ne jamais exposer PostgreSQL au téléphone.

Le téléphone et l’ordinateur doivent être sur le même réseau. `localhost` désignerait le téléphone. Le HTTP clair reste interdit dans tous les variants.

## Production, sauvegarde et restauration

La mise en production effective est décrite pas à pas dans [`deployment.md`](deployment.md) (ADR-0028). Utiliser `ethnovigil_backend/production.env.example` comme liste de variables; sur le VPS cPanel actuel, elles vivent dans le `.env` du dépôt déployé, protégé en `chmod 600` et absent de Git. Exécuter `npm run db:migrate` comme étape contrôlée avant le démarrage; ne jamais activer `synchronize`. Terminer HTTPS au proxy/ingress, limiter les tentatives de connexion à ce niveau et restreindre PostgreSQL au réseau privé.

Sauvegarde logique : `pg_dump --format=custom --file=ethnovigil.dump "$env:DATABASE_URL"`. Restaurer d’abord dans une base vide de validation avec `pg_restore --clean --if-exists --no-owner --dbname "$env:RESTORE_DATABASE_URL" ethnovigil.dump`, vérifier migrations, contraintes et comptages, puis planifier la restauration de production. Chiffrer le fichier, limiter sa rétention et tester régulièrement la procédure. Sauvegarder `MEDIA_STORAGE_PATH` séparément, en conservant les clés relatives et en vérifiant les SHA-256 PostgreSQL après restauration.
# Référentiel scientifique J4.1

- `GET /api/v1/species` : recherche et filtres famille, genre, nom local, région, source, statut, photographie et documentation; réponse `{ items, page, pageSize, total, pages }`, `pageSize` 1–100; un collecteur ne voit que les espèces validées.
- `GET /api/v1/species/:id` et `GET /api/v1/species/:id/comparison` : fiche sourcée, fournisseurs externes explicites et comparaison prudente terrain/documentation; les candidats sont réservés aux reviewer/admin.
- `GET /api/v1/species/coverage/report` : couverture scientifique pour reviewer/admin.
- `POST /api/v1/scientific-imports/preview` : déduplication, estimation et contrôles licence avant lot, admin.
- `POST /api/v1/scientific-imports` : crée un job progressif (`queued`) de noms validés, réservé à admin; la taille de transport n’est pas un plafond du catalogue.
- `GET /api/v1/scientific-imports` et `/connectors` : progression/historique et état des adaptateurs, reviewer/admin.
- `PATCH /api/v1/scientific-imports/:id/pause|resume` : pause et reprise au prochain checkpoint, admin.
- `GET /api/v1/scientific-imports/items?importId=&status=&page=&pageSize=` : file paginée avec compteurs par état; `status` accepte `all`, `reviewable`, `accepted`, `rejected` ou `error`, reviewer/admin.
- `PATCH /api/v1/scientific-imports/items/:id` : décision individuelle motivée, reviewer/admin.
- `PATCH /api/v1/scientific-imports/items/batch-accept` : acceptation motivée de 500 correspondances exactes au plus pour un lot; crée uniquement des brouillons ou des liens vers des taxons existants, sans publication, reviewer/admin.

## Enrichissement scientifique J4.2

- `GET /api/v1/scientific-enrichments/dashboard` et `GET /api/v1/scientific-enrichments` : compteurs et jobs, reviewer/admin.
- `POST /api/v1/scientific-enrichments/preview` : taxons, fournisseurs, requêtes estimées et ressources inchangées, admin.
- `POST /api/v1/scientific-enrichments` : crée ou retrouve un job idempotent borné, admin.
- `PATCH /api/v1/scientific-enrichments/:id/pause|resume|cancel|retry-errors` : pilotage explicite, admin.
- `GET /api/v1/scientific-enrichments/results?jobId=&status=&page=&pageSize=` : propositions paginées et comparaison, reviewer/admin.
- `PATCH /api/v1/scientific-enrichments/results/:id/review` : décision motivée `accepted` ou `rejected`; une proposition obsolète renvoie 409, reviewer/admin.
- `POST /api/v1/species/:id/assertions` et routes de revue images/assertions/sources : contenu normalisé, source acceptée obligatoire et audit.
- `PATCH /api/v1/species/:id/validation` `{ status: 'draft' | 'validated' | 'retired', note? }` (ADR-0029) : réviseur ou administrateur (`403` sinon), motif de 1 000 caractères au plus (`400`), fiche inconnue `404`. Ne touche que le statut. Incrémente la version et ajoute un audit `validation_<statut>`, sauf si la même décision est rejouée. Renvoie `{ id, validationStatus, validationNote, validatedBy, validatedAt, version }`. Le motif (`validation_note`) est retiré de la fiche servie à un collecteur.
**Rapports scientifiques par plante (J8.1, ADR-0030)**, réservés aux réviseurs et à l’administrateur (`403` sinon) :
  - `GET /api/v1/species/:id/reports` : versions archivées, de la plus récente à la plus ancienne, avec statut, auteur, décision, résumé et empreintes ;
  - `POST /api/v1/species/:id/reports` : produit une nouvelle version, en brouillon. Fiche non validée `400`, fiche inconnue `404`. Fige l’instantané des données, rend le PDF et le CSV, et audite `report_generated` ;
  - `PATCH /api/v1/reports/:id/review` `{ decision: 'validated' | 'rejected', note? }` : refait le PDF et le CSV depuis le même instantané, avec le tampon. Une version déjà examinée renvoie `409` ;
  - `GET /api/v1/reports/:id/pdf` et `GET /api/v1/reports/:id/csv` : fichiers archivés, servis seulement si leur empreinte est intacte, avec `ETag` sha256 et `Cache-Control: private, no-store`.

Les erreurs externes sont bornées et ne renvoient ni secret ni contenu scientifique sensible. Les routes d’import ne sont jamais publiques.

- `GET /api/v1/catalog-packages` : paquets publiés ciblés; admin voit aussi les brouillons.
- `POST /api/v1/tranquil/catalog-packages` et `PATCH /api/v1/tranquil/catalog-packages/:id/publish` : création et matérialisation d’un paquet, admin (déplacées par l’ADR-0032).
- `GET /api/v1/catalog-packages/:id/species` : contenu paginé d’un paquet publié pour cache local.

**Lieux proposés (J5.3, ADR-0021, amendé le 13 décembre 2026)** : `GET /api/v1/localities` renvoie les lieux actifs à tout compte connecté, **du niveau le plus large au plus fin** (région, département, arrondissement, localité), puis par position. Chaque élément porte `id`, `name`, `position`, `active`, `kind` et `parentId`. Les routes suivantes sont réservées à l’administrateur : `GET /api/v1/localities/all` (actifs et désactivés), `POST /api/v1/localities` (`name` de 1 à 160 caractères visibles, `position` facultative de 0 à 10 000, `kind` facultatif parmi `region`, `department`, `subdivision`, `locality` — défaut `locality` —, `parentId` facultatif) et `PATCH /api/v1/localities/:id` (`name`, `position`, `active`, `parentId` ; `null` détache). Un rattachement incohérent renvoie `400` (`area_parent_wrong_level`, `area_region_has_no_parent`), un parent inconnu `404`, et un nom déjà présent **au même niveau sous le même parent** `409` — le même nom reste donc possible à deux niveaux, comme l’arrondissement de Bangangté et son chef-lieu. Il n’y a pas de suppression : un lieu est désactivé. Chaque écriture est auditée (`entity_type = locality`). Les quatre champs de lieu d’une enquête restent des **textes libres**, sans lien vers cette table : les propositions aident la saisie, elles ne la contraignent pas.

**Statistiques descriptives (J6, ADR-0023)** : `GET /api/v1/statistics` exige une session. Le périmètre dépend du rôle : toute l’étude pour un réviseur ou l’administrateur (`scope: "study"`), ses propres enquêtes pour un collecteur (`scope: "own"`). Le client ne peut pas le choisir.

- **Filtres facultatifs** : `plant`, `locality`, `term` (clés renvoyées dans `options`), `bodySystem`, `plantPart`, `preparation`, `route` (valeurs des listes contrôlées). Une valeur hors liste ou un paramètre inconnu renvoie `400`.
- **Réponse** :
  - `totals` : enquêtes, observations, plantes, espèces identifiées sur la fiche, espèces validées par un réviseur, répondants, manifestations, observations avec manifestation, associations plante–terme ;
  - `denominators` et `frequencies` : 13 tableaux, avec effectif et part ;
  - `plants` (classement), `systemAssociations`, `termAssociations` et `options`.
- **Calcul** : en mémoire avec le module partagé, sans stockage, au plus 50 000 observations (`413` au-delà).

**Normalisation assistée (J6.1, ADR-0024)** :

- **Dictionnaire** : `GET /api/v1/normalized-terms` renvoie les termes actifs (`id`, `label`, `bodySystem`, `synonyms`, `active`, `reviewed`) à tout compte connecté. Routes réservées à l’administrateur : `GET /api/v1/normalized-terms/all`, `POST /api/v1/normalized-terms` (`label`, `bodySystem`, `synonyms` facultatifs, 50 au plus, 120 caractères chacun) et `PATCH /api/v1/normalized-terms/:id` (`label`, `bodySystem`, `synonyms`, `active`, `reviewed`). Un libellé en double, casse ignorée, renvoie `409`. Il n’y a pas de suppression, et les écritures sont auditées.
- **Décision par manifestation** : champs facultatifs `proposedTerm`, `normalizedTerm`, `normalizedTermId`, `normalizationStatus` (`pending`, `accepted`, `modified`, `refused`) et `normalizationBy` (`none`, `collector`, `reviewer`). Une clé absente conserve la valeur serveur. En synchronisation, une incohérence renvoie `inconsistent_normalization`, et un terme inconnu `unknown_normalized_term` (`400` en REST).
- **Harmonisation** (réviseur, administrateur) : `GET /api/v1/normalization/terms` liste les termes rapportés de l’étude, regroupés comme dans les statistiques, avec effectifs, décisions et proposition du dictionnaire. `POST /api/v1/normalization/apply` (`termKey`, `normalizedTermId` ou `null` pour « aucun terme ») met à jour toutes les manifestations de ce terme. Chaque observation touchée change de révision et entre dans le journal `sync/pull`. Un terme inconnu ou inactif renvoie `400`, et un terme absent de l’étude `404`.
- `GET /api/v1/statistics` ajoute le tableau `frequencies.normalizedTerms` et la liste `duplicates` (doublons possibles de noms de plantes).

**Comparaison terrain/littérature (J6.2, ADR-0025)** :

- **Affirmations documentaires** : `POST /api/v1/species/:id/assertions` (réviseur, administrateur) accepte en plus `normalizedTermId` (terme actif du dictionnaire, sinon `400`), `relevantPassage` et `relevantPage`. Chaque référence citée doit être acceptée (`PATCH /api/v1/species/sources/:sourceId/review`). L’affirmation est validée par `PATCH /api/v1/species/:id/assertions/:assertionId`.
- **Comparaison** (réviseur, administrateur, sinon `403`) :
  - `GET /api/v1/literature/species` : espèces reliées au terrain (identification validée ou nom présumé) ou documentées, avec leurs effectifs ;
  - `GET /api/v1/literature/species/:id` : termes retrouvés dans les deux sources, terrain seul, littérature seule, et affirmations sans terme, avec leurs références (`404` sans donnée) ;
  - `GET /api/v1/literature/signals` : pistes à investiguer (`frequent-system`, `undocumented-term`, `serious-outcome`).

**Phytochimie in silico (J7, ADR-0026)**, routes authentifiées. Le calcul est fait par le worker `science/`, qui n’a pas de port réseau :
  - `GET /api/v1/insilico/species/:id` : compteurs, version LOTUS, quotas, analyses récentes et molécules acceptées, classées par nombre d’articles distincts qui les rapportent (ADR-0033) ; les molécules à valider sont réservées aux réviseurs et à l’administrateur. Un collecteur reçoit `404` pour une espèce non validée ;
  - `POST /api/v1/insilico/analyses` `{ speciesId, useGbifSynonyms? }` : tout utilisateur connecté. Espèce non validée `400`, quota atteint `429`, analyse déjà en file ou en cours `409` ;
  - `POST /api/v1/insilico/manual-metabolites` `{ speciesId, pubchemCid, referenceDoi, evidenceLevel, plantPart?, extractType?, method?, note? }` : DOI et CID validés à l’entrée (`400`), puis vérifiés par le worker ;
  - `PATCH /api/v1/insilico/analyses/:id/cancel` : demandeur ou administrateur (`403` sinon, `409` si l’analyse est finie) ;
  - `PATCH /api/v1/insilico/evidence/review` `{ ids (1 à 500), decision, note? }` : réviseurs et administrateur, audité par relation. Une analyse dont toutes les relations sont examinées passe à `completed` ;
  - `POST /api/v1/insilico/reference-checks` `{ speciesId }` : réviseurs et administrateur (`403` sinon), `400` si l’identifiant n’est pas un UUID. Met en file un job `reference_check` qui demande à doi.org si chaque référence encore non vérifiée de l’espèce s’ouvre (ADR-0033). Au plus 300 références par exécution ; un service indisponible n’écrit rien, et un lien introuvable annote la relation sans jamais l’écarter ;
  - `GET|PATCH /api/v1/tranquil/insilico/settings` : quotas par utilisateur, administrateur seulement (déplacées par l’ADR-0032) ;
  - `GET /api/v1/catalog-packages/:id/phytochemistry?page=` : molécules acceptées des espèces d’un paquet publié, par 20 espèces, pour la consultation hors ligne. Le détail `GET /api/v1/species/:id` contient aussi `phytochemistry`.

**Aide documentaire (J10, ADR-0034)**, routes authentifiées, réservées aux réviseurs et à l’administrateur (`403` sinon). Le serveur n’envoie au fournisseur d’IA que des données scientifiques publiques : nom de l’espèce, ses synonymes, métadonnées de la source et son résumé autorisé. Aucune donnée de terrain ne sort :
  - `POST /api/v1/ai/extractions` `{ speciesId, sourceId }` : met en file une extraction. `400` si l’espèce n’est pas validée, si la source n’est pas acceptée ou si son `authorized_abstract` fait moins de 200 caractères ; `409` si une extraction est déjà en cours pour ce couple ; quota atteint `429` ; `503` si aucune clé n’est configurée. Le modèle propose au plus 12 affirmations `pending` dans `documentary_assertions` ; une proposition dont le passage ne se retrouve pas dans le texte envoyé est écartée avant d’atteindre la revue ;
  - `GET /api/v1/ai/extractions/species/:id` : fournisseur, modèle, disponibilité, 20 dernières exécutions et propositions encore à examiner, avec leur passage cité, plus `quota` — les deux bornes et ce que la personne connectée a déjà consommé, pour que l’écran dise ce qui reste avant qu’un refus ne surprenne.
- **Synthèse par plante** (J10, second livrable, ADR-0034 ; réviseur et administrateur) :
  - `POST /api/v1/ai/syntheses` `{ speciesId }` : met en file une synthèse. `400` si l’espèce n’est pas validée ou si elle compte moins de trois affirmations acceptées ; `409` si une synthèse est déjà en cours pour cette plante ; quota atteint `429` ; `503` si aucune clé n’est configurée. Le modèle lit les affirmations **acceptées** et les métabolites acceptés, jamais les résumés ni le terrain, et rédige trois sections ; une section qui ne cite pas un passage retrouvé dans un énoncé validé est écartée avant la revue ;
  - `GET /api/v1/ai/syntheses/configuration` : fournisseur, modèle, disponibilité et bornes ;
  - `GET /api/v1/ai/syntheses/species/:id` : les 20 dernières exécutions avec leurs sections, la couverture comptée par le serveur, `current`, la synthèse acceptée que le prochain rapport figera (`null` s’il n’y en a pas), et `quota`, comme l’aperçu des extractions ;
  - `PUT /api/v1/ai/syntheses/:id/review` `{ decision: accepted|rejected, note? }` : la décision du réviseur. `404` si la synthèse est inconnue ; `400` si elle a déjà été tranchée ou si son exécution n’a pas abouti. Une décision est définitive : refaire la synthèse est une nouvelle exécution. Deux entrées d’audit possibles, `synthesis_accepted` et `synthesis_rejected`.
- **Quota d’aide documentaire** (point 9 de l’ADR-0034) : il borne les deux routes de demande ensemble, extractions et synthèses confondues, parce que ce qu’il faut borner est la dépense chez le fournisseur et non le type d’appel. Une demande en échec compte, et la fenêtre journalière glisse sur 24 heures. Ses compteurs sont distincts de ceux des analyses de J7 : une analyse in silico dépense du CPU, un appel d’IA dépense de l’argent.
  - `GET|PATCH /api/v1/tranquil/ai/settings` : les deux bornes du quota d’aide documentaire, administrateur seulement. Corps du `PATCH` `{ maxActivePerUser, maxDailyPerUser }`, les deux obligatoires et entiers, respectivement de 1 à 20 et de 1 à 500 — mêmes plages que les quotas d’analyses ; hors plage ou absent, `400`. La réponse rend les deux bornes enregistrées, et le changement est audité sous l’action `ai_quota_updated`. Comme pour toute la console, `TranquilGuard` répond **`404`** à un appelant qui n’est pas administrateur, jamais `403` : ces routes ne confirment pas leur existence. Aucun montant n’est réglé ni affiché ici (point 15).

  La validation d’une proposition passe par la route existante `PATCH /api/v1/species/:id/assertions/:assertionId` : rien n’est accepté au nom d’un modèle.

**Identification assistée par photo (J11, ADR-0035)**, routes authentifiées. C’est la seule fonction par laquelle une donnée de terrain quitte le serveur : les pixels d’une photographie botanique, nettoyés de tous leurs segments non essentiels, accompagnés d’un texte fixe qui ne porte aucune valeur de la base. Rien d’autre ne part — ni nom local, ni enquête, ni observation, ni répondant, ni localité, ni date, ni enquêteur, pas même le pays :
  - `POST /api/v1/ai/photo-identifications` `{ observationId, photoId }` : collecteur propriétaire de l’enquête et administrateur (`403` pour un réviseur, qui n’a pas recueilli l’accord du répondant). Met une analyse en file et rend la main. `503` si aucune clé n’est configurée — vérifié **avant** tout le reste ; `404` si la photographie est inconnue de cette observation ; `403` si l’enquête appartient à quelqu’un d’autre, ou si `observations.ai_photo_consent` est faux (point 14) ; `400 photo_not_botanical_view` si la vue n’est pas l’une de `whole-plant`, `leaf`, `flower`, `fruit`, `bark`, `root` ; `400 photo_not_uploaded` si le transfert n’est pas achevé ; `409` si une analyse est déjà en file pour cette photographie ; `429` quand le quota du point 13 est atteint. Un refus n’écrit aucune ligne et ne planifie aucun appel ;
  - `GET /api/v1/ai/photo-identifications/observations/:id` : fournisseur, modèle, disponibilité, nombre maximal de pistes, vues acceptées, l’avertissement permanent du point 9, `quota`, et les 50 dernières analyses de l’observation — statut, niveau en mots, note, candidats, nombre de candidats écartés par le serveur, noms des segments de métadonnées retirés et taille réellement envoyée. `403` tant que l’accord du répondant n’est pas donné : sans lui, la fonction n’existe pas pour cette observation.
  - `GET|PATCH /api/v1/tranquil/ai/photo-settings` : les deux bornes du quota de photos, administrateur seulement (`404` sinon, comme toute la console). Corps du `PATCH` `{ maxActivePerUser, maxDailyPerUser }`, entiers de 1 à 10 et de 1 à 100 ; valeurs par défaut 1 et 10, conformément au point 13. Compteurs **distincts** de ceux de l’aide documentaire, dans la même table de réglages : les deux ne bornent pas la même dépense et ne servent pas les mêmes personnes. Audité sous l’action `ai_photo_quota_updated`.

  Ce que le serveur **ne** fait **pas** : il n’écrit aucune proposition d’identification et ne touche jamais à `identification_status` ni à `confirmed_species_id`. Pour retenir une piste, le collecteur crée une proposition par la route existante `POST /api/v1/identifications/observations/:id/proposals`, qui accepte désormais un `photoIdentificationId` facultatif — refusé (`400`) si le nom proposé n’est pas, mot pour mot, l’un des candidats rendus par cette analyse, pour qu’un lien n’attribue jamais au modèle un nom qu’il n’a pas écrit. Une proposition dont l’espèce n’est pas au catalogue reste en attente : `PATCH /api/v1/identifications/:id/decision` ne peut la confirmer que sur une espèce **validée** (point 15).

  La synchronisation transporte l’accord : la charge utile d’une observation accepte `aiPhotoConsent` (booléen, facultatif). Absent, il ne retire pas un accord déjà donné et n’en crée aucun ; le retirer demande donc d’envoyer `false`.

  Le résumé que l’extraction lit vient de deux sources, et d’aucune autre :
  - `PUT /api/v1/species/sources/:sourceId/abstract` `{ abstract, rights? }` : saisie par un réviseur, au plus 20 000 caractères ; une chaîne vide efface le champ. Le réviseur atteste des droits sous lesquels il conserve le texte. Réponse `{ id, length }`, où `length` est la longueur réellement enregistrée ; `404` pour une source inconnue ;
  - l’import Europe PMC (`resultType=core`), qui ne conserve le résumé que pour un article en accès ouvert sous licence libre nommée. Tout refus est écrit en clair dans `rights`, et un import n’écrase jamais une saisie manuelle. Mesuré le 12 décembre 2026 sur quatre-vingts références réelles : **deux références sur cinq** ramènent un résumé conservable. Les titres et résumés importés sont débarrassés de leur balisage (`cleanScientificText`), sans quoi un passage cité par le modèle ne se retrouverait pas dans le texte envoyé.

  Les quatre routes de revue du catalogue — image, affirmation, source, résumé — renvoient un objet et répondent `404` pour un identifiant inconnu. Jusqu’au 12 décembre 2026 elles renvoyaient un tableau d’une ligne et répondaient `200` même quand rien n’était modifié : `DataSource.query` rend les lignes pour un `SELECT` ou un `INSERT … RETURNING`, mais la paire `[lignes, nombre]` pour un `UPDATE … RETURNING`. La lecture passe désormais par `src/database/returning.ts`. Même correction pour `PATCH /api/v1/scientific-imports/:id/pause|resume` et `PATCH /api/v1/scientific-enrichments/:id/pause|resume|cancel`, qui répondent `400` lorsque le travail n’est pas dans un état qui l’autorise, au lieu de confirmer une opération sans effet.

**Toxicologie prédictive (J8, ADR-0027)**, routes authentifiées. Le serveur n’exécute aucun modèle et n’appelle aucun service de prédiction :
  - `GET /api/v1/insilico/toxicity/species/:id` : avertissement, compteurs, lots et prédictions acceptées ; les prédictions à valider sont réservées aux réviseurs et à l’administrateur ;
  - `POST /api/v1/insilico/toxicity/submissions` `{ speciesId, tool, toolVersion, predictedOn?, note?, metaboliteIds? }` : fige les molécules du lot. Sans `metaboliteIds`, toutes les molécules acceptées du dossier ; avec, seulement celles-là (200 au plus), un identifiant qui n’est pas une molécule acceptée de l’espèce étant refusé `400`. Espèce non validée ou sans molécule acceptée `400`, lot déjà en attente pour cette espèce et cet outil `409` ;
  - `GET /api/v1/insilico/toxicity/submissions/:id/molecules` : fichier CSV des molécules à soumettre (`smiles,inchikey,name`) ;
  - `GET /api/v1/insilico/toxicity/submissions/:id/molecule-files` : état du lot molécule par molécule — structure à soumettre, nom et empreinte du fichier déposé, dates de dépôt et de lecture, état du job, nombre de prédictions ;
  - `PUT /api/v1/insilico/toxicity/submissions/:id/molecules/:metaboliteId/results?fileName=&sha256=` : dépôt du fichier **d’une molécule** du lot, en `text/csv` (ADR-0027 amendé le 22 décembre 2026 — l’export de ProTox ne nomme pas sa molécule, l’adresse la désigne). Mêmes contrôles que ci-dessous ; molécule absente du lot `404`. Un lot `awaiting_validation` accepte toujours ces dépôts. Crée un job `toxicity_import` portant `{ submissionId, metaboliteId, fileName }` ;
  - `PUT /api/v1/insilico/toxicity/submissions/:id/results?fileName=&sha256=` : dépôt d’un fichier couvrant **tout le lot**, en `text/csv`, 4 Mo au plus (`413`). Réservé aux fichiers dont une colonne nomme chaque molécule. L’empreinte déclarée est vérifiée (`400`), le dépôt est réservé au demandeur ou à l’administrateur (`403`), et un lot déjà validé le refuse (`409`). Crée le job `toxicity_import` ;
  - `PATCH /api/v1/insilico/toxicity/submissions/:id/cancel` : demandeur ou administrateur ;
  - `PATCH /api/v1/insilico/toxicity/predictions/review` `{ ids (1 à 1000), decision, note? }` : réviseurs et administrateur, audité par prédiction. Un lot entièrement examiné passe à `completed`.
- **Statistiques** : `GET /api/v1/statistics` accepte le filtre `normalizedTerm`, et ses totaux ajoutent `manifestationsToNormalize` et `observationsToVerify`.

**Console d'administration (ADR-0032)**, sous `/api/v1/tranquil`, réservée à l'administrateur. Une seule garde (`TranquilGuard`) y applique les contrôles habituels — jeton signé et non expiré, compte actif, rôle relu en base — puis exige le rôle `admin`. **Tout refus renvoie un `404` identique à celui d'une adresse inexistante**, jamais `401` ni `403` : ces routes ne confirment pas leur existence. Le préfixe n'est pas un secret, il figure dans le code servi au navigateur ; la protection reste entièrement portée par la garde.

- `GET /overview` : effectifs par domaine (comptes, collecte, revues, calcul, synchronisation) pour les tuiles.
- `GET /reviews` : les neuf files de revue, avec effectif, demande la plus ancienne et jours d'attente. Lecture seule : la console ne décide à la place d'aucun réviseur.
- `GET /users?page=&pageSize=&query=&role=&active=` : comptes paginés (nom, contact, rôle, activité, profil vérifié, date d'inscription).
- `PATCH /users/:id/role` `{ role }` et `PATCH /users/:id/activation` `{ active }` : audités, `404` si le compte est inconnu, `409` si un garde-fou refuse — agir sur son propre compte, ou retirer son rôle ou son activité au dernier administrateur actif. Un verrou consultatif PostgreSQL sérialise ces actions, sans quoi deux administrateurs agissant au même instant pourraient laisser la plateforme sans administrateur. Rejouer la même décision ne produit aucun audit.
- `GET /compute` : analyses et lots de prédictions en cours ou en échec récent ; `GET|PATCH /insilico/settings` : quotas d'analyses de l'application ; `GET|PATCH /ai/settings` : quota d'aide documentaire (J10, ADR-0034), compteurs distincts, en exécutions et jamais en montants ; `GET|PATCH /ai/photo-settings` : quota d'identification par photo (J11, ADR-0035), compteurs encore distincts.
- `GET /sync` : conflits et envois refusés, en **métadonnées seulement** (compte, type, date, code). Les instantanés conservés pour résoudre un conflit ne sortent jamais de la base.
- `GET /audit?page=&pageSize=&entityType=&from=&to=` : journal paginé, et la liste des types d'éléments présents pour alimenter le filtre.
- `POST /catalog-packages`, `PATCH /catalog-packages/:id/publish` : paquets du catalogue hors ligne.

Aucune réponse de ce préfixe ne porte de parole de répondant, de contenu de fiche ni de coordonnée. La liste des comptes contient des données personnelles : elle n'a pas d'export et reste servie en `no-store`, comme toute l'API.
