# ADR-0011 — Référentiel, validation humaine et pipeline IA

- Statut : accepté
- Date : 30 octobre 2026

## Décision

J4 sépare quatre domaines : le catalogue botanique, les observations de terrain, les propositions d’identification et les décisions scientifiques. Une espèce du catalogue n’est jamais créée à partir d’une observation sans import ou saisie administrative contrôlée. Un collecteur propose; seul `reviewer` ou `admin` décide et motive. Une accréditation vérifiée ne change jamais automatiquement le rôle.

Le référentiel PostgreSQL conserve noms scientifiques, synonymes, noms locaux, morphologie, références, état et version. Les entrées validées sont mises en cache hors ligne dans un IndexedDB distinct contenant uniquement des données de référence publiques; les données d’enquête restent dans `EthnobotanyRepository` et SQLCipher.

Le pipeline IA associe uniquement une photo privée déjà transférée à une espèce validée, une licence et une base de consentement. Le SHA-256 interdit les doublons. La séparation train/validation/test est déterministe par observation afin que les images d’une même observation ne traversent pas les ensembles. Un contrôle humain accepte ou rejette chaque actif.

## Limite scientifique

Aucun modèle n’est livré faute de dataset camerounais validé et mesuré. L’endpoint de prédiction retourne explicitement `503`; l’interface affiche l’indisponibilité. Aucun score simulé ou nom botanique inventé n’est présenté.

## Conséquences

Les justificatifs et médias restent privés. Toutes les propositions, décisions, modifications de rôle et opérations dataset sont auditées par UUID d’acteur. Le futur choix d’un modèle ou d’une infrastructure d’entraînement exigera un nouvel ADR et une validation scientifique.
