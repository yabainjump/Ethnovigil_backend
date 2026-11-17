# Enrichissement scientifique J4.2

## Fonctionnement

Dans **Administration du référentiel**, la section Enrichissement scientifique affiche les compteurs, les taxons brouillons sélectionnables et les jobs. Un administrateur sélectionne au plus dix plantes dans l’interface, prévisualise les fournisseurs et le nombre estimé de requêtes, puis confirme le lancement. Cette action collecte des propositions; elle ne publie rien.

Le job avance taxon par taxon, enregistre un checkpoint et respecte le délai configuré. Il peut être mis en pause, repris ou relancé uniquement pour ses erreurs. Une empreinte associant taxons, fournisseurs et clé d’idempotence empêche un double lancement identique.

## Revue

La file paginée compare chaque valeur courante à la valeur proposée, affiche les sources et signale les champs indisponibles. Une justification est obligatoire pour accepter ou rejeter. L’acceptation échoue si la version du taxon a changé depuis la proposition.

Les synonymes et références acceptés restent eux-mêmes `pending` dans leurs tables spécialisées. L’enrichissement ne crée aucune assertion d’usage, d’efficacité ou d’innocuité et ne télécharge aucune image.

## Configuration

- `SCIENTIFIC_PROVIDERS` : connecteurs autorisés, dont `gbif` obligatoire pour la normalisation;
- `SCIENTIFIC_REQUEST_DELAY_MS` : délai entre deux taxons;
- `SCIENTIFIC_ENRICHMENT_BATCH_MAX` : plafond serveur, 50 par défaut;
- `NCBI_TOOL`, `NCBI_EMAIL`, `NCBI_API_KEY` : identification E-utilities;
- `CROSSREF_MAILTO` : identification du client Crossref.

Le pilote réel de dix taxons a été exécuté le 17 novembre 2026 (`npm run catalog:enrichment-pilot`, rapport `j4.2-pilot-report.md`) : ses propositions attendent une revue humaine. Ne pas lancer d’autre lot réel avant accord scientifique et juridique. Pour un volume important, utiliser un jeu officiel versionné et une procédure distincte; ne pas contourner les quotas des API de recherche.
