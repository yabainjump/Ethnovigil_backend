# Politique des sources scientifiques et des images

## Sources autorisées

- Taxonomie : GBIF Species API, identifiant et URL du taxon conservés. POWO peut servir au contrôle humain complémentaire; aucune extraction automatisée n’est mise en œuvre sans accord distinct.
- Bibliographie : Europe PMC, PubMed et Crossref pour les métadonnées et liens officiels. Aucun résumé ou texte intégral n’est recopié automatiquement; les doublons sont rapprochés d’abord par DOI, puis PMID, puis titre/année.
- Images : Wikimedia Commons uniquement lorsque la métadonnée annonce CC0, domaine public ou CC BY. La licence, son URL, le créateur, l’attribution et la page source sont obligatoires.

## Règles permanentes

1. Respecter les conditions du fournisseur, identifier le client, limiter les appels et ne pas contourner les quotas.
2. Ne pas télécharger de texte intégral ni recopier de contenu protégé. Les métadonnées ne deviennent pas une preuve scientifique.
3. Ne pas accepter automatiquement un nom, un synonyme, une image, une source ou une assertion.
4. Une assertion doit distinguer témoignage traditionnel, observation de terrain, résultat expérimental, clinique ou autorité de sécurité, et citer une source acceptée avec passage/page si disponible.
5. Afficher explicitement qu’un usage rapporté ne démontre ni efficacité, ni causalité, ni innocuité.
6. Rejeter les images sans attribution ou licence compatible; ne jamais considérer une photo Wikimedia comme preuve d’identification de l’espèce observée.

## Catalogue extensible

Les API de recherche servent aux lots ciblés. Un volume important doit employer une distribution WFO versionnée, un téléchargement GBIF avec DOI ou un export explicitement autorisé. Aucun quota ne doit être contourné et aucun endpoint non documenté ne doit être inventé. Les résultats iNaturalist, Wikimedia, PubMed et Europe PMC restent des candidats; les données POWO/APD restent manuelles sans accord applicable. Voir `external-data-sources.md` et `catalog-licensing.md`.

## Pilote contrôlé

Le lot initial comporte `Prunus africana`, `Garcinia kola`, `Alstonia boonei`, `Voacanga africana` et `Rauvolfia vomitoria`. L’import technique est prêt, mais sa création en base exige un administrateur actif. Tant que ce rôle n’existe pas, aucun candidat n’est injecté et aucune donnée réelle n’est simulée.

J4.2 n’exécute aucun lot au démarrage. L’administrateur doit prévisualiser puis lancer explicitement une sélection bornée; toute proposition reste soumise à une décision humaine motivée.
