# Sources scientifiques externes

État vérifié le 31 octobre 2026. Les secrets restent exclusivement dans l’environnement du backend.

| Source | Données et méthode | Authentification | Limites / droits | État EthnoVigil |
|---|---|---|---|---|
| [World Flora Online](https://worldfloraonline.org/downloadData) | Backbone taxonomique officiel versionné, Darwin Core, DOI | non | distribution annoncée CC0; conserver version et DOI | import de distribution préparé; aucun endpoint non documenté inventé |
| [GBIF API](https://techdocs.gbif.org/en/openapi/) | correspondance taxonomique et occurrences publiques; téléchargements structurés pour le volume | recherche publique; `GBIF_USERNAME` et `GBIF_PASSWORD` pour téléchargements | gérer 429; préférer un download avec DOI aux boucles longues | public fonctionnel; téléchargement authentifié prêt à configurer |
| [iNaturalist](https://www.inaturalist.org/pages/api%2Brecommended%2Bpractices) | taxons et observations publics ciblés; exports/jeu GBIF pour le volume | public; `INATURALIST_ACCESS_TOKEN` seulement si une fonction l’exige | environ 1 req/s, 10 000/jour et réponse 429; licence par observation/média | taxonomie publique fonctionnelle; médias non aspirés automatiquement |
| [POWO / Kew](https://www.kew.org/science/collections-and-resources/data-and-digital/terms-of-use) | contrôle complémentaire selon les jeux et droits réellement accordés | selon accord | ne pas supposer une API ou une redistribution libre | manuel uniquement |
| [African Plant Database](https://africanplantdatabase.ch/) | vérification complémentaire africaine | non documentée pour automatisation | accord requis avant automatisation/redistribution | manuel uniquement |
| [Wikimedia Commons](https://www.mediawiki.org/wiki/API%3AImageinfo) | URL source/originale, miniature, auteur, licence, attribution, MIME, taille, SHA-1 | non | User-Agent requis; licence vérifiée fichier par fichier | public fonctionnel; uniquement CC0, domaine public ou CC BY candidats |
| [PubMed / NCBI](https://www.ncbi.nlm.nih.gov/books/NBK25497/) | ESearch et ESummary, PMID, titre, auteurs, revue, année | public; `NCBI_API_KEY` facultative | 3 req/s sans clé, 10 req/s avec clé; métadonnées seulement | public fonctionnel |
| [Europe PMC](https://europepmc.org/RestfulWebService) | métadonnées bibliographiques | non | aucun texte intégral téléchargé | public fonctionnel |
| [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) | DOI, titre, auteurs, revue, année et URL officielle | public; `CROSSREF_MAILTO` recommandé | client identifié, cache et backoff; métadonnées seulement, aucun résumé recopié | public fonctionnel pour les recherches ciblées |
| AJOL, herbiers, thèses, OMS | extension par adaptateur ou import manuel | variable | vérifier droits et accès avant activation | extension prévue, inactive |

## Sources et outils envisagés pour le module in silico

Liste issue du cahier des charges in silico (v1.0, § 2.4.3 à 2.4.5 et 2.4.12). Depuis J7 (ADR-0026), LOTUS, PubChem, RDKit, GBIF (synonymes) et doi.org sont intégrés ; les autres ne le sont pas. Les conditions d’accès, licences, quotas et droits d’automatisation ci-dessous sont des indications à reconfirmer sur la documentation officielle au moment de l’intégration (ADR-0022). Elles n’ont pas été vérifiées le 19 novembre 2026.

| Source ou outil | Rôle prévu | Accès envisagé | Indication de licence, à reconfirmer | État EthnoVigil |
|---|---|---|---|---|
| [LOTUS, version figée 260413](https://zenodo.org/records/19360665) | Relations espèce–métabolite et références | Fichiers Zenodo (DOI 10.5281/zenodo.19360665) importés après contrôle des MD5. Pas de SPARQL en direct : le service Wikidata était limité à 1 requête par minute (429) le 21 novembre 2026 | **CC BY 4.0** (vérifié sur Zenodo le 21 novembre 2026), attribution affichée | Intégré (J7) |
| [PubChem PUG-REST](https://pubchem.ncbi.nlm.nih.gov/docs/pug-rest) | Structure, nom et InChIKey d’un CID saisi à la main | Une requête par saisie ; 5 requêtes par seconde et 30 s par requête au plus (limites publiées), le worker se limite à 4 par seconde | Données publiques ; conditions propres à certains déposants | Intégré (J7, saisie manuelle) |
| [doi.org, API des handles](https://www.doi.org/the-identifier/resources/factsheets/doi-resolution-documentation) | Existence d’un DOI saisi à la main | Une requête par saisie | Métadonnées publiques | Intégré (J7) |
| [RCSB Protein Data Bank](https://www.rcsb.org/pages/usage-policy) | Structures protéiques et métadonnées des cibles de docking | API de données et téléchargement de fichiers, sans authentification | Archive et API en **CC0 1.0** (vérifié le 10 décembre 2026) ; attribution aux auteurs de la structure encouragée, non obligatoire. Les champs venant de ressources tierces intégrées gardent leur licence d'origine (DrugBank en CC BY-NC) et ne sont pas repris | Retenu pour J9 (ADR-0031) |
| [ProTox 3.0](https://tox.charite.de/protox3/) | Prédictions toxicologiques (aiguë, organe, mutagénicité, cancérogénicité, cytochromes) | **Manuel** : le chercheur lance l’outil et dépose son fichier de résultats dans EthnoVigil (ADR-0027). Le script d’interrogation annoncé par la FAQ renvoie 404, et le formulaire web garde le choix des modèles dans le navigateur. Limite annoncée : 250 requêtes par jour et par adresse IP | Service réservé aux usages académiques et non commerciaux ; site sous CC BY-ND 4.0 (vérifié le 25 novembre 2026). Citation : Banerjee P. et coll., *Nucleic Acids Research*, 2024 | Import contrôlé (J8) |
| [TEST, US EPA](https://epa.gov/chemical-research/toxicity-estimation-software-tool-test) | Dose létale orale chez le rat, test d’Ames, toxicité du développement | Logiciel local, installateur Windows ; ligne de commande non documentée | Aucun fichier de licence dans le dépôt (vérifié le 25 novembre 2026) | Écarté en J8 : ne couvre ni l’hépato-, ni la néphro-, ni la cancérogénicité |
| SwissADME | Propriétés physicochimiques et pharmacocinétiques (pas de toxicité) | Serveur web : accès automatisable à confirmer | Conditions d’usage à obtenir | Envisagé ; manuel tant que l’automatisation n’est pas autorisée |
| RDKit 2026.09.2 et RDKit.js 2026.9.2 | Contrôle des structures (worker) ; dessin 2D hors ligne (application) | Bibliothèque Python ; WebAssembly embarqué | BSD-3-Clause | Intégré (J7) |
| [AutoDock Vina](https://github.com/ccsb-scripps/AutoDock-Vina) 1.2.6 | Moteur de docking, dans le worker Python | Exécutable local, aucun appel réseau | **Apache 2.0** (vérifié le 10 décembre 2026). Paquet `conda-forge/vina`, installable sans root | Retenu pour J9 (ADR-0031) |
| [Meeko](https://github.com/forlilab/Meeko) | Préparation du ligand (RDKit → PDBQT) et relecture des poses | Bibliothèque Python locale, aucun appel réseau | Logiciel libre, voie d'installation recommandée par la documentation de Vina (vérifié le 10 décembre 2026) | Retenu pour J9 (ADR-0031) |
| Mol* | Visualisation 3D dans l’interface | Composant web chargé à la demande | Licence annoncée MIT | Envisagé, non intégré |
| [OpenRouter](https://openrouter.ai/docs/guides/privacy/zdr) | Couche IA documentaire (module 4) uniquement, modèle recommandé `anthropic/claude-opus-5.5` | API depuis le backend, clé `OPENROUTER_API_KEY` | Payant au jeton. Imposer la rétention nulle (ZDR), au niveau du compte et de chaque requête, et laisser la journalisation des prompts désactivée. Vérifié le 19 novembre 2026 : la ZDR ne couvre que l’inférence chez le fournisseur, pas les outils ni les plugins | Retenu le 19 novembre 2026, non intégré (J10) |

Règle commune : seules des données scientifiques publiques (nom scientifique, identifiants, structures) sont envoyées. Aucune donnée d’enquête, aucun verbatim et aucune donnée personnelle ne sort de la plateforme.

## Configuration

Variables facultatives dans `.env`, jamais dans le frontend ni Git :

```text
GBIF_USERNAME=
GBIF_PASSWORD=
NCBI_API_KEY=
NCBI_EMAIL=
NCBI_TOOL=ethnovigil
CROSSREF_MAILTO=
INATURALIST_ACCESS_TOKEN=
SCIENTIFIC_REQUEST_DELAY_MS=350
SCIENTIFIC_ENRICHMENT_BATCH_MAX=50
SCIENTIFIC_PROVIDERS=gbif,inaturalist,europe_pmc,pubmed,crossref
```

Sans clé, GBIF, iNaturalist et NCBI fonctionnent en mode public dans leurs limites. POWO/APD signalent `manual_only`. Aucun connecteur ne doit contourner un quota ou une restriction.

## Comptes et accords restant nécessaires

- Pilote ciblé actuel : aucun compte ni clé requis.
- Téléchargement massif GBIF : compte GBIF et variables `GBIF_USERNAME`/`GBIF_PASSWORD` requis; ne pas le lancer sans validation du volume.
- NCBI : `NCBI_API_KEY` facultative pour passer de 3 à 10 requêtes/s.
- Crossref : aucune clé requise; `CROSSREF_MAILTO` identifie le client pour le pool poli.
- iNaturalist : jeton facultatif uniquement pour une future fonction officielle qui l’exige; les recherches actuelles restent publiques.
- POWO/Kew et African Plant Database : autorisation/méthode officielle à obtenir avant toute automatisation ou redistribution.
- Publication du pilote : validation scientifique et contrôle juridique des médias requis.
