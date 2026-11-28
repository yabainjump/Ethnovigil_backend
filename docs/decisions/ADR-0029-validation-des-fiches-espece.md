# ADR-0029 — Validation des fiches d'espèce par les réviseurs

## Statut

Accepté le 28 novembre 2026, lors du premier usage de la production. L'utilisatrice a retenu :

- que **les réviseurs et l'administrateur** valident les fiches ;
- un bloc « Validation de la fiche » sur la fiche plante, décrit dans `design.md` avec son autorisation.

Cet ADR complète le référentiel botanique (ADR-0010 et suivants). Il élargit une autorisation : un réviseur peut
désormais changer le statut d'une fiche, ce que seul l'administrateur pouvait faire par l'API.

## Contexte

Une fiche d'espèce a trois statuts : `draft`, `validated` et `retired`. Le statut **validée** commande une grande
partie de la plateforme :

- les collecteurs ne voient que les fiches validées ;
- les paquets de catalogue hors ligne ne contiennent que des taxons validés ;
- les analyses in silico (J7, J8) exigent une espèce validée.

Pourtant, aucun écran ne permettait de valider une fiche. Accepter un candidat d'import crée seulement un
brouillon. Le seul chemin était `PATCH /api/v1/species/:id`, réservé à l'administrateur, qui exige de renvoyer la
fiche entière. En développement, les recettes validaient les fiches directement en base. La production, partie
d'une base vide, s'est trouvée bloquée : aucune plante ne pouvait atteindre les collecteurs ni le calcul.
L'application annonçait en outre « validée par un réviseur », en contradiction avec l'API.

## Décision

1. **Une route dédiée**, `PATCH /api/v1/species/:id/validation`, avec le corps `{ status, note? }`. Le statut
   vaut `draft`, `validated` ou `retired`, et le motif fait 1 000 caractères au plus.
   - Rôles autorisés : **réviseur et administrateur**. Un collecteur reçoit `403`, une fiche inconnue `404`.
   - La route ne touche qu'au statut et à sa décision, jamais au contenu de la fiche, qui reste modifiable par
     l'administrateur seul.
2. **Décision tracée.** Chaque changement incrémente la version de la fiche et ajoute un événement d'audit
   `validation_validated`, `validation_draft` ou `validation_retired`, avec l'auteur et la révision.
   - Rejouer la même décision ne crée ni révision ni audit.
   - Le journal d'audit ne porte toujours aucun contenu métier (ADR-0006).
3. **Motif et date sur la fiche.** La migration additive `SpeciesValidation1764200000000` ajoute à
   `botanical_species` deux colonnes : `validation_note` (texte, vide par défaut) et `validated_at`.
   - `validated_by` et `validated_at` désignent l'auteur et la date de la **dernière décision**, validation ou
     retrait.
   - Une remise en brouillon les efface : plus personne ne garantit la fiche.
   - Les fiches existantes gardent leur statut.
4. **Le motif n'est pas montré aux collecteurs.** C'est un échange entre réviseurs ; l'API le retire de la fiche
   renvoyée à un collecteur.
5. **Interface.** Le bloc « Validation de la fiche » ne s'affiche qu'en ligne, aux réviseurs et à
   l'administrateur. Il montre l'état, sa conséquence, le motif enregistré, et seulement les décisions qui
   changent l'état.

## Alternatives écartées

- **Valider en base, à la main.** Pas d'audit, pas de motif, et un geste réservé à qui a accès au serveur.
- **Réutiliser `PATCH /species/:id`.** Il faut renvoyer toute la fiche, ce qui expose à écraser une modification
  concurrente. Ouvrir cette route aux réviseurs leur aurait aussi permis de réécrire le contenu de la fiche.
- **Laisser la validation à l'administrateur seul.** C'était l'état de l'API, mais la validation scientifique
  revient aux réviseurs, comme partout ailleurs dans la plateforme (identifications, métabolites, prédictions).

## Conséquences

- Le parcours complet tient dans l'application : import, acceptation en brouillon, validation, puis analyses.
- Un retrait sort la fiche des **prochains** paquets hors ligne. Un appareil qui l'a déjà téléchargée la garde
  jusqu'à sa prochaine synchronisation du catalogue.
- La route est couverte par un test de bout en bout : droits, entrées refusées, trois décisions, audit et
  visibilité côté collecteur. Le bloc est couvert par cinq tests unitaires.
