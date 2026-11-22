# ADR-0026 — Moteur phytochimique (J7) et consultation hors ligne des molécules

## Statut

Accepté le 21 novembre 2026, avec la demande « fais donc le J7 ». Les choix suivants ont été confirmés par l'utilisatrice :
- programme de calcul dans le dossier `science/` du dépôt serveur ;
- essai réel sur le ndolé ;
- saisie manuelle d'un métabolite par CID PubChem et DOI ;
- calcul sur un serveur hébergé et consultation des résultats hors ligne sur le téléphone, avec RDKit.js.

Cet ADR met en œuvre l'ADR-0022 pour le module 1. Il **complète son point 8** (« aucune donnée in silico n'est synchronisée ») par une copie locale en lecture seule des relations acceptées. Rien d'autre n'est remplacé.

## Contexte

Le cahier des charges in silico (§ 2.4.3) demande une recherche automatique des métabolites d'une plante, avec pour chacun :
- une fiche (identifiants, formule, masse, famille chimique, structure) ;
- une provenance et un niveau de preuve ;
- une sélection par le chercheur.

Trois constats ont guidé les choix :
- **Wikidata.** Le service de requêtes (WDQS) était dégradé le 21 novembre 2026 : une requête par minute au plus, avec des erreurs 429. Une requête en direct rendrait de plus une analyse non reproductible.
- **LOTUS.** Le jeu LOTUS publie des versions figées sur Zenodo. La version 260413 (13 avril 2026, DOI 10.5281/zenodo.19360665) est sous licence **CC BY 4.0**, et non CC0. Elle contient 674 454 triplets structure–organisme–référence et les métadonnées de 227 298 structures.
- **Synonymes.** LOTUS nomme les organismes selon sa propre taxonomie. Le ndolé du catalogue (*Vernonia amygdalina*, clé GBIF 5397785) n'y figure que sous *Gymnanthemum amygdalinum*, et le catalogue n'a aucun synonyme pour cette espèce. GBIF indique que *V. amygdalina* est un synonyme homotypique de *G. amygdalinum* (clé 3130899).

## Décision

1. **Version LOTUS figée, importée localement.** Le programme de calcul importe les fichiers Zenodo dans `lotus_releases`, `lotus_occurrences` et `lotus_structures`. Il vérifie d'abord les MD5 publiés (`science/lotus-manifest.json`) et conserve les SHA-256. L'import tient en une seule transaction et n'est pas refait pour une version déjà importée. Une analyse n'interroge jamais Wikidata en direct.
2. **Noms recherchés.** Une analyse recherche la plante sous quatre sortes de noms :
   - le nom du catalogue ;
   - les synonymes du catalogue non rejetés ;
   - si l'espèce a une clé GBIF, le nom accepté GBIF ;
   - les synonymes GBIF de rang espèce.

   Chaque relation garde le nom exact trouvé dans LOTUS et son origine (`match_kind`). Les synonymes hétérotypiques, pro parte ou non qualifiés sont signalés « à vérifier » au réviseur : ils peuvent désigner une autre plante. La liste des noms utilisés est archivée avec l'analyse.
3. **Contrôle des structures par RDKit.** Le SMILES de LOTUS est lu par RDKit 2026.09.2, puis RDKit recalcule l'InChI, l'InChIKey, la formule et la masse monoisotopique.
   - Si le squelette diffère de l'InChIKey publiée, la structure est écartée et comptée.
   - Si seule la stéréochimie ou la protonation diffère, la structure est gardée et un avertissement est affiché.

   Aucune structure n'est corrigée en silence.
4. **Modèle de données additif, côté serveur** (migration `Phytochemistry1764000000000`) :
   - `metabolites` : un par InChIKey, avec la structure canonique RDKit, les classes NPClassifier et ClassyFire reprises de LOTUS, le CID PubChem et la version de RDKit ;
   - `species_metabolite_evidence` : une ligne par couple (molécule, référence). Elle porte :
     - le niveau de preuve `reported | identified | quantified` ;
     - la source `lotus | manual` et la version LOTUS ;
     - le DOI ou la référence Wikidata, **obligatoire** (contrainte) ;
     - la partie de plante, l'extrait et la méthode ;
     - la revue `pending | accepted | rejected`, avec le réviseur et le motif.

     Une relation LOTUS est « rapportée » : la littérature la décrit, EthnoVigil ne l'a pas vérifiée expérimentalement ;
   - `insilico_analyses` : jobs `phytochemistry` et `manual_metabolite`, avec les statuts de l'ADR-0022, les paramètres (dont les noms résolus), les versions des outils, l'empreinte SHA-256 des entrées, le résumé et un message d'erreur borné ;
   - `insilico_settings` : quotas réglables par l'administrateur (1 analyse simultanée et 10 par 24 heures par défaut).

   La table `insilico_steps` de l'ADR-0022 n'est pas créée : J7 n'a qu'une étape. Elle viendra avec les étapes enchaînées de J8 et J9.
5. **Worker.** Le programme `ethnovigil_science.worker` n'a aucun port réseau. Il prend les jobs par `FOR UPDATE SKIP LOCKED` et écrit les résultats **et** le statut final dans une seule transaction. Une annulation ou une erreur ne laisse donc aucun résultat partiel.
   - Le battement et l'annulation passent par une seconde connexion.
   - Un job dont le worker a disparu depuis plus de 10 minutes est remis en file, au plus 3 fois.
   - Une analyse qui crée des relations s'arrête en `awaiting_validation`. Elle passe à `completed` quand un réviseur a examiné toutes ses relations.
6. **Saisie manuelle.** Un utilisateur connecté fournit un CID PubChem et un DOI, avec le niveau de preuve et, s'il le souhaite, la partie de plante, l'extrait et la méthode. Le worker :
   - vérifie l'existence du DOI auprès de doi.org (API des handles, valable pour tous les organismes d'enregistrement) ;
   - lit la structure dans PubChem et la contrôle avec RDKit ;
   - reprend la classe NPClassifier de LOTUS si la molécule y figure.

   La relation reste à valider.
7. **API NestJS** `/api/v1/insilico` :
   - lancement, saisie manuelle et annulation par tout utilisateur connecté, sous quotas. Une espèce non validée renvoie 400, un quota atteint 429, une analyse déjà en cours 409. Seul le demandeur ou l'administrateur peut annuler ;
   - revue groupée (500 relations au plus) par les réviseurs et l'administrateur, auditée relation par relation ;
   - réglage des quotas par l'administrateur.

   Un collecteur ne voit que les molécules acceptées et les compteurs.
8. **Consultation hors ligne en lecture seule** (complète le point 8 de l'ADR-0022) :
   - les relations **acceptées** sont jointes au détail de l'espèce (`phytochemistry`), déjà mis en cache sur l'appareil pour les espèces validées ;
   - un paquet catalogue publié expose `/catalog-packages/:id/phytochemistry`, téléchargé avec le paquet ;
   - sur l'appareil, ces données vont dans une base IndexedDB séparée, `ethnovigil-phytochemistry`. Ce sont des données publiques, sans donnée d'enquête. Il n'y a donc ni migration SQLCipher ni changement du protocole de synchronisation J3.2 ;
   - les structures 2D sont dessinées sur l'appareil par RDKit.js 2026.9.2 (WebAssembly, BSD-3-Clause), embarqué dans l'application et chargé à la première molécule. Le SVG est affiché en `data:` dans une balise `<img>`, sans script.

   Lancement, revue et saisie restent en ligne.

## Alternatives écartées

- **Requêtes SPARQL en direct sur Wikidata** : service dégradé, résultats non reproductibles, et données qui changent d'une analyse à l'autre.
- **Calcul sur le téléphone** : la base LOTUS (900 000 lignes) et RDKit Python ne tiennent pas sur l'appareil. Les quotas et la traçabilité y seraient impossibles. RDKit.js ne sert qu'au dessin.
- **Accepter automatiquement les relations LOTUS** : contraire au § 2.4.8 (validation humaine des relations plante–métabolite).
- **Faire valider les synonymes avant toute analyse** : cela bloquerait le ndolé, sans synonyme au catalogue. La provenance du nom est plutôt montrée au réviseur.
- **Stocker les molécules dans SQLCipher** : cela imposerait une migration du schéma mobile pour des données publiques, sans gain de confidentialité.

## Conséquences

- Il faut un environnement Python 3.13 avec `science/requirements.txt` (dépendances épinglées) sur le serveur de calcul, et une tâche permanente pour le worker (voir `science/README.md`). L'import LOTUS prend environ 11 minutes en développement et occupe la base PostgreSQL de l'API.
- Les relations LOTUS sont soumises à la licence CC BY 4.0. L'attribution est affichée dans la rubrique et jointe aux données hors ligne.
- L'APK grossit d'environ 7,5 Mo (RDKit_minimal.wasm).
- Un résultat dépend de GBIF pour les synonymes. Si GBIF ne répond pas, l'analyse continue avec les noms du catalogue et le signale (`gbif_unavailable`). La liste des noms utilisés est archivée.
- Une nouvelle version LOTUS s'importe à côté de l'ancienne. Les analyses passées restent liées à leur version (`lotus_release_id`, empreinte).
