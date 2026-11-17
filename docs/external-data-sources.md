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
