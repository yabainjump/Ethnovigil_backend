# ADR-0003 — Relations locales et migration additive

- Statut : accepté
- Date : 26 octobre 2026

## Décision

Une enquête identifiée par UUID contient plusieurs observations. Une observation possède plusieurs usages, sources et photographies, et au plus une localisation. Les UUID sont distincts du code lisible. Chaque agrégat synchronisable porte dates, révision et état de synchronisation.

La migration du store historique `survey-drafts` est additive et idempotente : chaque ancien brouillon devient une enquête et une observation, une quittance de migration empêche les doublons, et le store d’origine demeure intact. Sur Android, l’import IndexedDB vers SQLite suit la même règle dans une transaction.

## Conséquences

Les paroles et notes historiques sont conservées sans interprétation. Aucun retour automatique vers l’ancien format n’est prévu; le store historique reste une sauvegarde locale de compatibilité en lecture.
