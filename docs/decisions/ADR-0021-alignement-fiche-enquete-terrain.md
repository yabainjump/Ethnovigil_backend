# ADR-0021 — Alignement du modèle de saisie sur la fiche d’enquête terrain (J5.3)

## Statut

Accepté le 20 novembre 2026 (proposé le 19 novembre 2026). Il intègre les arbitrages de l’équipe de recherche, détaillés dans `cahier-des-charges-fiche-terrain-addendum.md`. L’implémentation correspond au jalon J5.3.

## Contexte

L’équipe de recherche a transmis la fiche papier « Fiche d’enquête ethnobotanique et de phytovigilance » (version du 10 novembre 2026). Le modèle J5/J5.1 (ADR-0019) en couvre une partie, mais il ne représente ni le profil de l’informateur, ni le lieu et la période de récolte, ni les mélanges, ni la dose au moment de l’effet, ni le profil du patient. Il ne permet pas non plus un choix multiple de systèmes touchés. Sans ces champs, la saisie numérique ne peut pas remplacer la fiche, et les statistiques J6 ne peuvent pas croiser profil, mélange, dose et gravité.

## Décision

**Unité de saisie.** Une fiche correspond à une observation (un entretien, une plante) dans une enquête (la mission de terrain). Il n’y a pas de nouvelle entité synchronisée : les champs s’ajoutent aux enfants existants de l’agrégat observation, qui garde le protocole de synchronisation J3.2.

- **Observation** : numéro de fiche facultatif (unique dans l’enquête), lieux de récolte (choix multiple), village ou lieu-dit, saison et mois de récolte.
- **Source (informateur)** : profil de l’informateur, sexe, âge réel en années (facultatif, borné de 0 à 120), tranche d’âge, réponses « plantes déconseillées chez la femme enceinte » et « chez l’enfant » (oui, non, ne sait pas, non abordé).
- **Usage** : statut de mélange (seule, avec d’autres plantes, avec d’autres substances), noms des plantes associées (texte borné), substances (miel, sel, citron, alcool, autre), fréquence du mélange (toujours, souvent, parfois, inconnue). Valeurs ajoutées aux listes existantes : macération à froid dans l’eau, macération alcoolique, voies rectale et auriculaire.
- **Manifestation** : `bodySystems` en choix multiple, catégorie de délai (immédiat, précoce, tardif, inconnu), quantité prise au moment de l’effet, comparaison à la dose habituelle, nombre de prises avant l’effet, durée du traitement en jours, âge réel du patient (facultatif, valeur et unité jours, mois ou années), tranche d’âge du patient, grossesse (mois facultatif) et allaitement. Valeurs ajoutées à l’évolution : guérison sans séquelle, séquelles, décès. « Disparue » reste une valeur distincte : épisode unique, qui ne s’est plus reproduit. Les systèmes hépatique et digestif restent séparés.

**Tranches d’âge.** Une seule liste sert à l’informateur et au patient : nouveau-né, nourrisson, petit enfant, enfant, adolescent, puis des tranches de 5 ans, et inconnue. Les bornes figurent dans l’addendum, en attente de confirmation. Si l’âge réel est saisi, la tranche en est déduite par un calcul déterministe, partagé entre frontend et backend, et l’API refuse une tranche incohérente avec l’âge. Les statistiques J6 utilisent uniquement la tranche.

**Listes.** Les nouvelles listes suivent la convention J5.1 : valeurs stables en anglais côté données, libellés français, « inconnu » par défaut, et une seule source commune entre `field-vocabulary.ts` frontend et backend. Une valeur existante n’est ni supprimée ni renommée côté données : seuls les libellés peuvent évoluer.

**Compatibilité.** Le stockage est additif sur les trois bases : migration PostgreSQL additive, SQLite/SQLCipher v6, IndexedDB imbriqué dans la ligne d’observation sans nouveau store. La règle de l’ADR-0019 s’applique : une clé absente d’un client antérieur n’efface rien. `bodySystem` (choix unique) est conservé, lu et écrit pour les anciens clients. Sa valeur initialise `bodySystems`, et l’API garde les deux cohérents tant que des clients J5 existent.

**Protection des données.** Sexe, âge, grossesse et allaitement sont des données de santé ou d’identification indirecte.

- Aucun nom de personne n’est collecté : l’informateur reste désigné par son pseudonyme.
- L’export CSV propose, comme pour le GPS, la tranche d’âge, l’âge réel ou l’exclusion. Par défaut, seule la tranche est exportée, et l’âge réel n’apparaît que sur choix explicite. Sexe, grossesse et allaitement sont exclus par défaut des jeux partagés.
- Ces champs ne sont jamais journalisés. Ils restent chiffrés sur Android (SQLCipher) et dans la sauvegarde J5.2.

## Alternatives écartées

- **Entité « informateur » partagée entre observations** : elle déduplique les personnes, mais impose un nouveau type d’entité synchronisée, des conflits supplémentaires et une réidentification plus facile. Le pseudonyme suffit au comptage par enquête.
- **Recopier les cases de la fiche en texte libre** : c’est inexploitable statistiquement, et contraire à J5.1.

## Conséquences

- Le formulaire d’observation garde ses 7 étapes. Les nouveaux champs s’insèrent dans Identification, Usages, Manifestations et Sources. L’ordre de la fiche papier doit rester reconnaissable pour l’enquêteur.
- Le formulaire et les écrans concernés demanderont une mise à jour de `design.md`, à autoriser au moment de l’implémentation.
- Les CSV J5.2 gagneront des colonnes, et la sauvegarde chiffrée incrémentera sa version de contenu.
- J6 pourra produire les répartitions par profil d’informateur, groupe de patient, mélange, délai, dose et gravité.

## Mise en œuvre — 20 novembre 2026

Implémenté au jalon J5.3, conformément à la décision, avec ces précisions :

- **SQLite v6** : les champs de la fiche sont regroupés dans une colonne JSON `fiche_details` par table d'agrégat plutôt qu'en colonnes séparées. La migration native reste minimale, et les valeurs sont bornées à la lecture par les mêmes fonctions de normalisation que l'IndexedDB. PostgreSQL garde des colonnes typées avec contraintes `CHECK`.
- **Valeur « guérison sans séquelle »** : stockée `recovered`, pour tenir dans la colonne `evolution` existante (`varchar(16)`) sans en changer le type.
- **Localités** : liste proposée en suggestion dans le formulaire d'enquête, avec saisie libre conservée. Elle est modifiable par l'administrateur (ressource `/api/v1/localities`, ajout, ordre, désactivation, sans suppression) et gardée sur le téléphone pour le hors-ligne. La localité d'une enquête reste un texte, sans clé vers cette liste.
- **Définitions de la gravité** : non affichées, par décision du 20 novembre 2026. Les trois niveaux restent proposés sans aide contextuelle.
- **Numéro de fiche** : unicité vérifiée dans le store local, par l'API (`duplicate_form_number`) et par un index partiel PostgreSQL, sans tenir compte de la casse.

## Amendement du 13 décembre 2026 — la dose se dit en contenants, pas en millilitres

Demandé par la responsable du projet après relecture de l'écran de saisie, et tranché par elle le même jour.

**Constat.** L'étape « Quantité et dose » demandait trois quantités en texte libre — quantité de plante utilisée,
quantité préparée, quantité administrée — alors que la fiche d'enquête papier n'en demande qu'une, avec ses
propres exemples : « 1 verre, une cuillère, 2 fois par jour », et « 2 verres en bambou, 1 cuillère à soupe » pour
la dose prise au moment d'un effet indésirable. Personne au village ne pèse la plante préparée ni ne chiffre une
décoction en litres : les deux premières quantités appelaient une précision que l'enquête ne peut pas obtenir, et
la troisième, laissée en texte libre, ne se comparait pas d'une fiche à l'autre.

**Décision.**

1. La quantité administrée devient **un nombre facultatif et une unité choisie dans une liste fermée**, suivis
   d'un champ libre « dans ses mots », qui garde la formule du répondant sans l'interpréter. Même forme pour la
   dose prise au moment de l'effet indésirable.
2. La liste part des **contenants du terrain** — cuillère à café, cuillère à soupe, verre, verre en bambou, tasse,
   bol, bouteille, calebasse, poignée, pincée, goutte — et ne propose les unités métriques qu'ensuite, pour les
   rares cas mesurés. « Non précisée » est la valeur par défaut, et « autre (à préciser) » ferme la liste.
3. **Quantité de plante utilisée** et **quantité préparée** quittent la saisie. Elles **ne sont pas supprimées** :
   colonnes, exports et instantanés les conservent, parce qu'un changement d'écran ne doit pas effacer ce qui a
   déjà été recueilli. Ce choix, entre l'effacement par migration et le retrait de l'écran, est celui de la
   responsable du projet.

**Conséquences.** Deux colonnes par table (`administered_amount` et `administered_unit` sur `ethnobotanical_uses`,
`dose_at_event_amount` et `dose_at_event_unit` sur `adverse_events`), ajoutées par migration additive ; côté
téléphone, les quatre champs rejoignent la colonne JSON `fiche_details`, donc **sans migration SQLite**. Les CSV
gagnent quatre colonnes. Une fiche antérieure se relit sans quantité chiffrée et avec l'unité « non précisée » :
aucune valeur n'est devinée à partir du texte libre. Les répartitions de J6 pourront enfin compter les doses par
contenant, à condition de rappeler qu'un verre n'est pas une mesure étalonnée.

## Amendement du 13 décembre 2026 — le découpage administratif se choisit en cascade

Demandé par la responsable du projet le même jour, en regardant l'écran de création d'une enquête : la localité
proposait des pastilles, mais région, département et arrondissement restaient trois champs libres — d'où un
« ouest » en minuscule, qu'aucune règle n'empêchait.

**Décision.** Les quatre niveaux — région, département, arrondissement, localité — reçoivent des propositions, et
choisir un niveau ne propose plus que **ses enfants**. La table `localities` porte ce découpage : elle gagne un
niveau (`kind`) et un parent (`parent_id`), et **garde son nom**, parce que la renommer casserait l'adresse
`/api/v1/localities` et le cache des téléphones sans rien apporter.

**Ce qui ne change pas.** Une enquête garde quatre champs **texte** ; aucune clé étrangère ne la relie à cette
table. Un enquêteur peut toujours écrire un lieu absent de la liste : sur le terrain, un découpage incomplet ne
doit jamais empêcher d'enregistrer une fiche. Les propositions sont une aide, pas une contrainte.

**Règles.** Un lieu se range sous le niveau juste au-dessus — un arrondissement sous un département, jamais sous
une région — et une région n'a pas de parent ; le service le vérifie et répond `400`, la base le vérifie aussi.
L'unicité portait sur le nom seul, ce qui interdisait qu'un arrondissement et son chef-lieu s'appellent tous deux
Bangangté : elle porte désormais sur le **niveau, le parent et le nom**. Un niveau supérieur laissé vide ou absent
de la liste ne filtre rien, et les lieux sans parent restent proposés : mieux vaut tout proposer que faire
disparaître les localités saisies avant cet amendement.

**Données posées par la migration.** Les dix régions du Cameroun, le département du **Ndé** sous l'Ouest, et ses
quatre arrondissements — Bangangté, Bazou, Tonga, Bassamba. Les localités déjà saisies **ne sont pas rattachées** :
une migration qui devinerait qu'un village dépend de tel arrondissement écrirait une information que personne n'a
vérifiée. Ce rattachement se fait depuis la console, lieu par lieu.
