# ADR-0013 — Import scientifique contrôlé et provenance

- Statut : accepté
- Date : 2026-10-30

## Contexte

Le référentiel botanique doit intégrer des taxons, illustrations et références réelles sans transformer un résultat externe, un titre bibliographique ou une photographie en fait scientifique validé.

## Décision

Les imports externes sont des **candidats** immuablement rattachés à un lot et à un demandeur. GBIF fournit la proposition taxonomique, Wikimedia Commons des liens d’illustration et Europe PMC des métadonnées bibliographiques. Chaque objet reste `pending` jusqu’à une décision humaine motivée et auditée. L’acceptation d’un candidat crée seulement une espèce `draft`; elle ne valide ni le taxon, ni ses images, ni les sources, ni une allégation.

Les assertions documentaires sont normalisées et exigent au moins une source précise déjà acceptée. Le titre ou le résumé d’un article ne génère jamais automatiquement une indication, une efficacité, une toxicité ou une causalité. Les fichiers image ne sont pas aspirés : le pilote conserve URL source, URL d’image, auteur, licence et attribution; une copie locale future exigera une empreinte SHA-256 et une clé de stockage.

## Conséquences

- L’import est reproductible et idempotent par empreinte du lot.
- Les rôles `reviewer` et `admin` révisent; seul `admin` lance un import.
- Les espèces validées restent disponibles hors ligne via le cache de référence; la file de revue reste serveur.
- Un fournisseur indisponible produit un item en erreur sans valider de donnée partielle.

