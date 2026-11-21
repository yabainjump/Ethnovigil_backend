# ADR-0025 — Comparaison terrain/littérature et pistes à investiguer (J6.2)

## Statut

Accepté le 21 novembre 2026, avec la demande de terminer J6. Les seuils des pistes et la règle de rattachement par nom présumé restent révisables par l'équipe de recherche.

## Contexte

Le cahier des charges demande :
- une base bibliographique par plante, avec références (§ 18 et 19) ;
- une comparaison entre les manifestations du terrain et celles de la littérature (§ 20) ;
- une liste prudente de signaux (§ 22) ;
- un tableau de bord chercheur (§ 31).

Depuis J4, le serveur a les tables `scientific_sources`, `documentary_assertions` et `assertion_sources`, avec revue humaine. Mais aucun écran ne permettait de valider une référence ou de saisir une affirmation. Et une affirmation, rédigée en texte libre, n'était pas comparable aux manifestations normalisées de J6.1.

## Décision

1. **Saisie de la littérature.** Sur la fiche plante, une section « Base bibliographique », réservée aux réviseurs et à l'administrateur, permet de :
   - accepter ou rejeter une référence, avec un motif ;
   - ajouter une affirmation (catégorie, nature de la preuve, texte, population, références acceptées, page et passage) ;
   - valider ou rejeter une affirmation.

   Seules les affirmations validées et les références acceptées servent à la comparaison.
2. **Lien avec le dictionnaire.** La migration `LiteratureTerms1763900000000` ajoute `documentary_assertions.normalized_term_id`, facultatif, avec une clé étrangère vers `normalized_terms`. Une affirmation de catégorie effet indésirable ou toxicité peut ainsi désigner le même terme que les manifestations normalisées. Une affirmation sans terme reste affichée, mais n'est pas comparée automatiquement.
3. **Rattachement du terrain à une espèce.** Une observation est rattachée en priorité par l'identification validée (`confirmed_species_id`, J4). À défaut, elle l'est par son nom scientifique présumé, s'il est identique au nom accepté ou à un synonyme du catalogue, casse ignorée. Les deux origines sont comptées et affichées séparément. Seules les manifestations normalisées (acceptées ou corrigées) sont comparées, et les autres sont dénombrées.
4. **Comparaison (§ 20).** Pour chaque espèce, les termes sont répartis en trois groupes :
   - retrouvés dans les deux sources ;
   - rapportés seulement sur le terrain ;
   - documentés seulement dans la littérature.

   Chaque terme indique ses effectifs (manifestations, fiches, part d'identification présumée) et les affirmations avec leurs références (auteurs, année, revue, DOI, page). Un avertissement rappelle que le rapprochement ne démontre ni causalité ni toxicité.
5. **Pistes à investiguer (§ 22).** Trois règles déterministes, avec des seuils explicites :
   - **association fréquente** : au moins 3 manifestations d'un même système sur au moins 2 fiches ;
   - **rapporté mais non documenté** : au moins 2 manifestations d'un terme absent de la littérature validée ;
   - **cas sévère, avec séquelles ou décès** : examen individuel.

   La formulation est imposée (« mérite une investigation complémentaire »). Le mot « toxique » et toute affirmation de cause sont proscrits.
6. **Tableau de bord chercheur (§ 31).** Les statistiques ajoutent « Fiches à vérifier », c'est-à-dire les fiches ayant au moins une manifestation à normaliser. En vue étude, elles ajoutent aussi « Pistes à investiguer », qui ouvre l'écran de comparaison.
7. **Accès.** Comparaison et pistes (`/api/v1/literature/*`) sont réservées aux réviseurs et à l'administrateur, et calculées en mémoire, au plus 50 000 manifestations. Rien n'est stocké, rien n'est synchronisé, et aucune donnée ne quitte le serveur.

## Compléments de J6

- **Export CSV des manifestations** : il gagne les colonnes de normalisation (terme normalisé, statut, auteur, terme proposé).
- **Filtre des statistiques** : on peut filtrer par terme normalisé.
- **Conflit** : une harmonisation par un réviseur, concurrente d'une modification hors ligne, produit un conflit durable. Le cas est vérifié par un test de bout en bout.

## Alternatives écartées

- **Comparaison du texte libre des affirmations avec les termes rapportés** : elle serait fragile et invérifiable. Le lien explicite au dictionnaire est relu par un humain.
- **Rattachement automatique par nom local** : un même nom local peut désigner plusieurs espèces (§ 23).
- **Score de signal statistique (disproportionnalité)** : il est inadapté aux effectifs d'une thèse et donnerait une fausse impression de preuve.

## Conséquences

- La qualité de la comparaison dépend du travail de revue : références acceptées, affirmations rattachées à un terme, identifications validées.
- Les seuils des pistes figurent dans `literature-comparison.ts` ; les modifier exige de mettre à jour les tests et cet ADR.
