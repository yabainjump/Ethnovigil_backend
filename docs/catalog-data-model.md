# Modèle relationnel du référentiel extensible

`botanical_species` porte l’UUID stable, le nom accepté, la classification et l’état de validation. Les observations de terrain restent dans `observations` et ne deviennent jamais des taxons.

Relations principales :

- `species_synonyms`, `vernacular_names`, `botanical_descriptions`, `species_distributions` : noms, langues, morphologie, habitat et distribution;
- `taxon_external_identifiers`, `taxonomic_history` : identifiants fournisseur et évolution taxonomique;
- `reference_images` : média, miniature, auteur, licence, empreinte/taille/format et états de téléchargement/revue;
- `scientific_sources`, `species_sources` : bibliographie/provenance;
- `documentary_assertions`, `assertion_sources` : usages, précautions, interactions et toxicités rapportées, toujours reliés à une source acceptée;
- `scientific_imports`, `scientific_import_items`, `scientific_import_errors` : jobs, checkpoints, candidats et erreurs;
- `scientific_enrichment_jobs`, `scientific_enrichment_results` : enrichissement des taxons existants, instantanés comparatifs, provenance et revue;
- `catalog_packages`, `catalog_package_species` : paquets hors ligne sélectifs;
- `observations.confirmed_species_id` : lien facultatif établi uniquement après décision humaine.

Les index B-tree insensibles à la casse couvrent famille/genre, et `pg_trgm` accélère noms scientifiques, synonymes et noms vernaculaires. Les listes sont toujours paginées. Les contraintes fournisseur + identifiant et lot + nom rendent les rejouements idempotents.
