# Données locales et synchronisation

## État implémenté aux jalons 3.2 à 5.3

Le navigateur utilise IndexedDB `ethnovigil-local` version 5. Android utilise SQLite/SQLCipher `ethnovigil` version 6. Les migrations sont additives. Les deux adaptateurs implémentent `EthnobotanyRepository` et conservent le même modèle métier et le même protocole d’outbox.

Chaque enquête et observation possède un UUID immuable, `createdAt`, `updatedAt`, une révision et `syncStatus`. Le code `ENQ-AAAA-XXXXXXXX` est lisible mais n’est pas une clé de synchronisation. Les photographies ont leur propre UUID et un SHA-256.

## Manifestations rapportées et listes contrôlées — J5

Une observation porte désormais `plantOrigins` et une liste ordonnée `adverseEvents` (50 au plus). Chaque manifestation conserve le terme exact du répondant, un usage lié facultatif, ses circonstances, sa gravité rapportée, ses conséquences et des produits concomitants typés (20 au plus). Chaque usage ajoute des parties, préparations et voies en choix multiples, les quantités, la durée et `doseStatus`. Les vocabulaires fermés sont définis côte à côte dans `field-vocabulary.ts` (frontend et backend), avec une valeur « inconnu » explicite. Voir l’ADR-0019.

- IndexedDB : version inchangée. Les manifestations restent dans la ligne d’observation; à la lecture, `normalizeObservationAggregate` complète les fiches antérieures avec des valeurs neutres.
- SQLite/SQLCipher : schéma v5 additif (`adverse_events`, colonnes JSON sur `ethnobotanical_uses` et `observations`), sans `DROP` ni `DELETE`.
- PostgreSQL : migration `AdverseManifestations1763400000000`, avec des contraintes `CHECK` sur les listes fermées.
- Synchronisation : la projection réseau retire `observationId` des manifestations. Le serveur refuse une référence d’usage inconnue, des identifiants en double, des produits sans statut `reported` ou « aucune conséquence » combinée à une autre. Le store applique ces règles avant la mise en outbox. Une clé absente (client antérieur) conserve la valeur serveur.

## Export et sauvegarde — J5.2

L’écran **Profil → ⋮ → Export et sauvegarde** produit cinq CSV compatibles Excel, calculés hors ligne : coordonnées exclues par défaut, pseudonymes facultatifs, formules neutralisées. La sauvegarde `.evbackup` chiffre en AES-GCM, avec une clé dérivée par PBKDF2 (600 000 itérations), les fiches de l’identité courante sans les octets photo. La restauration est additive et passe par le dépôt local, donc par l’outbox. Voir l’ADR-0020.

## Fiche d’enquête terrain — J5.3

Les champs de la fiche papier (ADR-0021) se placent dans les enfants existants de l’observation :

- **Observation** : numéro de fiche (facultatif, unique dans l’enquête sans tenir compte de la casse), lieux, village, saison et mois de récolte.
- **Source** : profil, sexe, âge réel et tranche d’âge de l’informateur, questions « plantes déconseillées » chez la femme enceinte et chez l’enfant, avec les plantes citées.
- **Usage** : plante seule ou en mélange, plantes et substances associées, fréquence du mélange. Nouvelles préparations (macérations à froid et alcoolique) et voies (rectale, auriculaire).
- **Manifestation** : `bodySystems` en choix multiple, délai catégorisé, dose au moment de l’effet comparée à la dose habituelle, nombre de prises, durée du traitement, âge réel (jours, mois ou années) et tranche d’âge du patient, grossesse avec mois facultatif, allaitement. Évolutions ajoutées : guérison sans séquelle, séquelles, décès. « Disparue » signifie désormais « épisode unique, ne s’est plus reproduit ».

Stockage, toujours additif :

- **IndexedDB** : version inchangée; les champs sont imbriqués dans les objets existants et complétés à la lecture par des valeurs neutres.
- **SQLite/SQLCipher v6** : une colonne JSON `fiche_details` (défaut `'{}'`) sur `observations`, `ethnobotanical_uses`, `information_sources` et `adverse_events`. Une colonne unique évite une migration native par champ ; ces valeurs sont locales et validées à la lecture.
- **PostgreSQL** : migration `FieldSheet1763600000000`, avec colonnes typées, contraintes `CHECK`, index partiel unique du numéro de fiche et index GIN sur `body_systems`. Les manifestations J5 reçoivent `body_systems = [body_system]`; `body_system` est conservé.

Règles de cohérence, appliquées par le store avant l’outbox puis vérifiées par l’API :

- la tranche d’âge est déduite de l’âge réel quand il est saisi; elle reste « inconnue » seulement si l’âge est ambigu (0 an ou 0 mois);
- `bodySystem` est le premier élément de `bodySystems`;
- les détails du mélange, les plantes citées et le mois de grossesse n’existent que si la réponse parente est « en mélange » ou « oui ».

Localités proposées : table serveur `localities` (migration `Localities1763700000000`, initialisée avec les quatre localités de la fiche), modifiable par l’administrateur. Le téléphone garde la dernière liste reçue dans `localStorage` (`ethnovigil-localities`). Ce sont des noms de lieux publics, sans donnée d’enquête, et ils restent proposés hors ligne. Sans liste reçue, les quatre localités de la fiche sont proposées.

Compatibilité : un client J5 qui n’envoie pas ces clés ne les efface pas. S’il change le système unique, la liste devient ce seul système. La sauvegarde chiffrée passe en version de contenu 2; une sauvegarde J5.2 (version 1) reste restaurable.

## Statistiques — J6

Les statistiques (ADR-0023) n’ajoutent ni table, ni store, ni migration, ni opération d’outbox. Elles sont recalculées à chaque affichage :

- sur l’appareil, à partir des fiches locales de l’identité connectée, donc aussi hors ligne ;
- sur le serveur, à partir des données synchronisées.

Les CSV produits ne contiennent ni pseudonyme, ni âge réel, ni sexe.

## Normalisation assistée — J6.1

Chaque manifestation porte, en plus du terme rapporté qui n’est jamais modifié, le terme proposé, le terme retenu et son identifiant, le statut de décision et son auteur (ADR-0024).

- **Stockage** :
  - SQLite : clés supplémentaires dans la colonne JSON `fiche_details` (schéma v6 inchangé) ;
  - IndexedDB : objets imbriqués ;
  - PostgreSQL : migration `TermNormalization1763800000000`, avec colonnes typées, clé étrangère vers `normalized_terms` et contrainte de cohérence.
- **Dictionnaire** : table serveur de référence, initialisée avec 40 termes « à valider ». Le téléphone garde la dernière liste reçue (`localStorage`, `ethnovigil-normalized-terms`). Sans liste reçue, il utilise la liste de départ embarquée, avec les mêmes identifiants. Les propositions sont calculées sur l’appareil : aucun terme rapporté n’est envoyé à un service externe.
- **Harmonisation** : la correction d’un réviseur passe par la révision de l’observation et le journal de changements J3.2. Le téléphone l’applique au prochain `pull`, sauf modification locale concurrente, qui produit un conflit à résoudre.

## Comparaison terrain/littérature — J6.2

Migration `LiteratureTerms1763900000000` : colonne facultative `documentary_assertions.normalized_term_id`, avec clé étrangère vers `normalized_terms` (ADR-0025). Elle est réservée au serveur.

La comparaison et les pistes sont recalculées à chaque demande, à partir de deux sources :
- les manifestations normalisées, rattachées à une espèce par identification validée ou par nom scientifique présumé ;
- les affirmations validées qui citent des références acceptées.

Rien n’est synchronisé vers le téléphone. L’export CSV des manifestations (J5.2) inclut désormais la décision de normalisation.

## Phytochimie — J7

Migration `Phytochemistry1764000000000`, additive et réservée au serveur (ADR-0026) :
- `lotus_releases`, `lotus_occurrences`, `lotus_structures` : copie d’une version figée de LOTUS, avec les fichiers sources, leurs MD5 et SHA-256, et les effectifs ;
- `metabolites` : un par InChIKey (contrôle de format), structure canonique RDKit, classes et CID ;
- `species_metabolite_evidence` : relation espèce–molécule par référence. Une référence (DOI ou Wikidata) est obligatoire. La ligne porte le niveau de preuve, la source, le nom trouvé et son origine, et la revue. Un index unique évite les doublons à la relance ;
- `insilico_analyses` (jobs, paramètres, versions, empreinte, résumé) et `insilico_settings` (quotas).

Le téléphone ne reçoit que les relations **acceptées**, en lecture seule :
- avec le détail d’une espèce, mis en cache comme avant ;
- avec un paquet catalogue téléchargé (`/catalog-packages/:id/phytochemistry`), rangé dans la base IndexedDB séparée `ethnovigil-phytochemistry`.

Ce sont des données publiques. Elles ne passent ni par SQLCipher ni par le protocole J3.2, et rien n’est renvoyé au serveur.

## Toxicologie — J8

Migration `Toxicity1764100000000`, additive et réservée au serveur (ADR-0027) :
- `toxicity_submissions` : lot par espèce et par outil, avec la version de l’outil, la date du calcul, le nom du fichier déposé, sa taille et son empreinte SHA-256. Un index partiel n’autorise qu’un lot en attente par espèce et par outil ;
- `toxicity_submission_molecules` : molécules réellement soumises, avec leur structure, figées à la création du lot ;
- `toxicity_predictions` : une ligne par couple (molécule, point étudié). `outcome`, `numeric_value`, `unit`, `class_label` et `probability` sont **nullables** : une valeur absente du fichier n’est jamais remplacée. La ligne d’origine est conservée dans `raw_row`, et la revue suit le même schéma qu’ailleurs.

`insilico_analyses.kind` accepte en plus `toxicity_import`.

Rien n’est synchronisé vers le téléphone : contrairement aux molécules acceptées de J7, les prédictions se lisent en ligne, avec leur contexte. Les fichiers déposés restent dans le stockage privé (`MEDIA_STORAGE_PATH`), hors racine web, et sont conservés avec leur lot.

## Rapports scientifiques — J8.1 (ADR-0030)

Migration `SpeciesReports1764300000000`, additive : table `species_reports`, une ligne par version et par espèce (`UNIQUE (species_id, version)`). Chaque ligne porte :
- le statut (brouillon, validé ou rejeté) et le format ;
- l’auteur et la date ;
- un résumé chiffré ;
- les clés, empreintes SHA-256 et tailles de trois fichiers : instantané JSON, PDF et CSV ;
- la décision du réviseur.

Une contrainte lie le statut brouillon à l’absence de décision. Les fichiers vivent sous `MEDIA_STORAGE_PATH/reports/<espèce>/<rapport>/`, hors racine web, et sont sauvegardés avec le reste du stockage privé. L’instantané ne contient que des effectifs pour le terrain : ni parole de répondant, ni alias, ni lieu. Rien n’est synchronisé vers le téléphone.

## Validation des fiches d'espèce — ADR-0029

Migration `SpeciesValidation1764200000000`, additive : `botanical_species` reçoit `validation_note` (1 000 caractères, vide par défaut) et `validated_at`. Avec `validated_by`, elles décrivent la dernière décision, validation ou retrait ; une remise en brouillon les efface. Les fiches existantes gardent leur statut. Rien ne change dans la synchronisation : une fiche validée entre dans les prochains paquets hors ligne, une fiche retirée en sort.

## Base de production — ADR-0028

En production, PostgreSQL 18 est installé dans le compte cPanel (`~/apps/ethnovigil-postgres`), ses données dans
`~/apps/ethnovigil-data/postgres`, et il ne sert que la base `ethnovigil`. Le PostgreSQL 10 du système, trop ancien
pour les migrations, n'est pas utilisé. Chaque déploiement de l'API prend un `pg_dump` avant d'appliquer les
migrations ; la sauvegarde quotidienne et la rotation restent à mettre en place.

## Évolution acceptée, non implémentée

- **Module in silico, J8.1 à J10 (ADR-0022)** : rapports, docking et IA documentaire resteront côté serveur. Seules les relations plante–métabolite acceptées de J7 sont copiées sur l’appareil, en lecture seule (ADR-0026). Le protocole J3.2 et les données d’enquête restent inchangés.

## Migration des jalons 1/1.5

La migration est additive :

1. le store `survey-drafts` reste intact;
2. chaque ancien brouillon produit une enquête UUID et une observation UUID;
3. le code historique, le nom local, la localité, les dates et les notes sont conservés;
4. une source de provenance signale l’import automatique;
5. `migration-receipts` empêche un second import du même identifiant;
6. les écritures liées sont réalisées dans une transaction.

Sur Android, l’adaptateur lit les brouillons IndexedDB encore présents dans le WebView puis applique la même conversion dans SQLite. Aucune suppression n’est effectuée après import.

## Médias et localisation

Sur Android, `Directory.Data` contient les fichiers photo privés et SQLite leurs métadonnées. Sur navigateur, `botanical-photo-blobs` contient les octets et `botanical-photos` les métadonnées. Une suppression passe par `pending-deletion` afin qu’un échec fichier ne produise pas silencieusement une métadonnée active sans contenu.

La localisation enregistre coordonnées, précision, altitude, horodatage, mode automatique/manuel et notes. Les coordonnées restent locales. Un futur export devra pouvoir réduire leur précision pour les ressources sensibles.

## Protocole de synchronisation J3.2

Chaque création, modification ou suppression synchronisable écrit la donnée locale et une opération stable dans une seule transaction. Les états sont `pending`, `syncing`, `synced`, `failed` et `conflict`. Une panne conserve l’opération avec un délai exponentiel plafonné et jitter; le redémarrage relit la même outbox. Les modifications successives encore en attente d’une même entité sont regroupées.

`POST /api/v1/sync/push` accepte au plus 50 opérations. L’UUID d’opération est la clé d’idempotence : un rejeu retourne la réponse persistée sans répéter l’écriture. L’application métier, l’audit, le journal de changements et la réponse d’idempotence sont transactionnels. Une révision de base obsolète produit un conflit durable contenant les instantanés local et serveur; aucun dernier écrivain ne gagne silencieusement.

`GET /api/v1/sync/pull` lit un journal à séquence monotone avec un curseur opaque persistant côté client. Les changements sont filtrés par propriétaire. Les suppressions sont des tombstones. Le client applique un changement distant seulement s’il n’existe aucune opération locale concurrente; sinon il conserve la version locale et crée un conflit à résoudre humainement.

```mermaid
flowchart LR
  TX[Transaction locale] --> DATA[(Données + révision)]
  TX --> OUTBOX[(Outbox persistante)]
  OUTBOX --> API[API authentifiée et idempotente]
  API --> PG[(PostgreSQL)]
  API --> ACK[Accusé + révision serveur]
  ACK --> DATA
  API --> JOURNAL[Journal + curseur]
  API --> CONFLICT[Conflit persistant]
  CONFLICT --> REVIEW[Résolution humaine]
```

Les données historiques créées avant authentification n’obtiennent pas automatiquement de propriétaire et ne sont pas envoyées. Après connexion, seules les données de l’utilisateur actif sont visibles et synchronisées. Le JWT court n’est jamais écrit dans IndexedDB, SQLite ou `localStorage` : Android le conserve dans un stockage AES-GCM protégé par le Keystore, tandis que le navigateur utilise `sessionStorage`. La déconnexion ou l’expiration retire la session et l’identité active sans supprimer les données ni l’outbox; une reconnexion au même compte reprend ses opérations.

L’inscription J4.0 exige le serveur. Elle crée un UUID utilisateur et un profil PostgreSQL minimal, mais ne déplace aucune donnée locale historique. Le profil scientifique et sa photo sont côté serveur et protégés par le JWT; ils ne font pas partie de l’outbox métier J3.2. Sur Android, un redémarrage restaure la session tant que le JWT n’est pas expiré; aucune authentification biométrique ou prolongation silencieuse n’est simulée.

Le référentiel J4.1 utilise des paquets ciblés limités aux espèces validées et non sensibles. Le navigateur les conserve dans les stores IndexedDB `catalog-packages`/`catalog-species`; Android dans les tables SQLite/SQLCipher homonymes. Un paquet est remplacé transactionnellement par version et peut être recherché hors ligne. Aucune synchronisation automatique du catalogue mondial. Les propositions, décisions, accréditations et actifs dataset restent serveur car ils exigent une autorisation et un audit en ligne; ils ne modifient pas l’outbox J3.2.

Le schéma scientifique ajoute de façon additive `species_synonyms`, `vernacular_names`, `botanical_descriptions`, `reference_images`, `scientific_sources`, `species_sources`, `documentary_assertions`, `assertion_sources`, `scientific_imports` et `scientific_import_items`. `observations.confirmed_species_id` n’est renseigné qu’après une décision d’identification humaine. La migration ne supprime ni ne réécrit les observations, enquêtes, médias, stores IndexedDB ou tables SQLite existants.

L’extension J4.1 ajoute `taxon_external_identifiers`, `taxonomic_history`, `species_distributions`, `scientific_import_errors`, `catalog_packages` et `catalog_package_species`. Le job traite un nom à la fois, écrit `checkpoint.nextIndex`, puis peut reprendre sans répéter le lot grâce à son empreinte. Les médias restent hors du flux hors ligne sauf miniature explicitement incluse à l’avenir.

J4.2 ajoute `scientific_enrichment_jobs` et `scientific_enrichment_results`. Le premier conserve sélection, fournisseurs, progression et checkpoint; le second conserve instantané versionné, proposition, sources, champs indisponibles et décision. Une acceptation est transactionnelle et refuse un instantané obsolète. Ces tables sont serveur uniquement et n’ajoutent aucune opération à l’outbox J3.2; IndexedDB, SQLite/SQLCipher, enquêtes, observations et médias ne sont pas migrés.

Les photos et leurs chemins privés restent retirés des payloads J3.2.

## Transfert des photographies J3.3

Après acceptation de l’observation, le moteur enregistre les métadonnées par `POST /api/v1/observations/:observationId/photos`, puis envoie le contenu sur `PUT .../:photoId/content`. Le serveur ne confirme `uploaded` qu’après contrôle de la signature JPEG/PNG, de la taille et du SHA-256, écriture temporaire et renommage atomique. Un rejeu identique retourne le même média sans nouvelle ligne PostgreSQL.

Les états locaux `pending`, `uploading`, `uploaded` et `error`, le nombre de tentatives et la prochaine date sont persistants. Un échec utilise un backoff exponentiel; l’action manuelle le rend immédiatement éligible. Les transferts sont séquentiels afin de borner la mémoire. `GET .../content` et `DELETE .../:photoId` exigent authentification et autorisation. Lors d’une suppression d’un média déjà envoyé, l’accusé serveur précède la suppression de l’original local; un échec conserve donc le fichier et la marque de reprise.

## Accord d'envoi d'une photographie — J11 (ADR-0035)

Chaque observation porte un booléen `aiPhotoConsent` : l'accord du répondant pour qu'une photographie de cette
plante soit envoyée à un service d'identification (point 14 de l'ADR-0035). Il vaut **faux** partout où il n'a pas
été coché, y compris pour toutes les observations collectées avant J11 — une observation pour laquelle personne n'a
rien demandé à personne n'ouvre aucune photographie à l'envoi.

- **Stockage** :
  - SQLite : clé supplémentaire dans la colonne JSON `fiche_details` (schéma v6 **inchangé**). Une colonne dédiée
    aurait demandé une migration native sur des téléphones déjà en service, pour un booléen ; la colonne JSON
    existe, et une clé absente se lit comme un refus, ce qui est la bonne réponse ;
  - IndexedDB : champ de l'objet observation, version inchangée ;
  - PostgreSQL : migration `PhotoIdentification1764800000000`, colonne `observations.ai_photo_consent boolean NOT
    NULL DEFAULT false`.
- **Synchronisation** : la charge utile d'une observation transporte `aiPhotoConsent`, facultatif. Un client qui
  ignore le champ ne retire pas un accord déjà donné et n'en invente aucun ; **retirer** l'accord demande donc
  d'envoyer `false` explicitement. L'instantané rendu par le serveur le contient toujours.
- **Ce que l'accord n'est pas** : il ne vaut ni pour l'enquête entière, ni pour une autre observation, ni pour une
  autre photographie que celles de son observation. Il ne remplace pas non plus le consentement général de
  l'enquête, qui mentionne l'envoi possible de photographies.

Les analyses elles-mêmes (`photo_identifications`) restent sur le serveur : rien n'en est synchronisé vers le
téléphone, et la fonction est absente de l'écran hors ligne.

## Dose au vocabulaire du terrain (ADR-0021 amendé)

Depuis le 13 décembre 2026, la quantité administrée et la dose prise au moment d'un effet indésirable se saisissent
en **nombre + unité**, l'unité venant d'une liste fermée de contenants (cuillère à café et à soupe, verre, verre en
bambou, tasse, bol, bouteille, calebasse, poignée, pincée, goutte), les unités métriques ne venant qu'ensuite. Le
champ libre reste à côté : il garde la formule du répondant, qui n'est jamais convertie en chiffre par le logiciel.

- **Stockage** :
  - SQLite : `administeredAmount`, `administeredUnit`, `doseAtEventAmount` et `doseAtEventUnit` rejoignent la colonne
    JSON `fiche_details` (schéma v6 **inchangé**, aucune migration native) ;
  - IndexedDB : champs des objets usage et manifestation, version inchangée ;
  - PostgreSQL : migration `DoseUnits1764900000000`, additive — `ethnobotanical_uses.administered_amount` et
    `administered_unit`, `adverse_events.dose_at_event_amount` et `dose_at_event_unit`, avec `CHECK` sur la liste et
    sur les bornes 0 à 10 000.
- **Synchronisation** : les quatre champs sont facultatifs dans la charge utile. Un client qui les ignore ne perd
  pas la dose déjà enregistrée ; `null` efface explicitement une quantité. L'instantané serveur les contient
  toujours.
- **Ce qui n'a pas été supprimé** : `plant_quantity` et `prepared_quantity` quittent l'écran de saisie mais restent
  en base, dans les exports et dans les instantanés. Retirer un champ d'un formulaire ne doit pas effacer ce que
  des enquêteurs ont déjà recueilli.

## Découpage administratif des lieux (ADR-0021 amendé)

La table `localities` porte depuis le 13 décembre 2026 un niveau (`kind`) et un parent (`parent_id`) : région,
département, arrondissement, localité. Migration `AdministrativeAreas1765000000000`, additive, qui pose aussi les
dix régions du Cameroun, le département du Ndé et ses quatre arrondissements.

- **Ce qui n'est pas stocké dans l'enquête** : rien de tout cela. Les quatre champs de lieu restent des textes
  libres, sans clé étrangère, et un lieu absent de la liste reste saisissable. Aucune migration n'est donc
  nécessaire côté SQLite ou IndexedDB, et aucune enquête existante n'est touchée.
- **Hors ligne** : l'application garde le découpage dans `localStorage` (clé `ethnovigil-areas`, 2 000 lignes au
  plus), à côté de la liste de noms déjà conservée. Sans aucune réponse du serveur, les localités de la fiche
  restent proposées.
- **Unicité** : sur le niveau, le parent et le nom — un arrondissement et son chef-lieu peuvent porter le même nom.
- **Rattachement** : les localités saisies avant l'amendement restent **sans parent**, et c'est volontaire ; les
  rattacher demande une décision humaine, pas une migration qui devinerait.

## Risques restant ouverts

- perte ou réinitialisation du secret local : atténuée par la sauvegarde chiffrée J5.2, qui exclut les photographies et dépend d’une sauvegarde effectivement réalisée par l’utilisateur;
- quotas IndexedDB, espace disque insuffisant et arrêt pendant une copie média;
- horloges clientes incorrectes;
- politique de rétention et purge ultérieure des tombstones et conflits;
- politique de sauvegarde et de rétention du répertoire média serveur;
- test des futures migrations et scénarios extrêmes du chiffrement sur appareil.
