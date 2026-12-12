# ADR-0033 — Métabolites les mieux documentés d'une plante, et références ouvrables (J9 redéfini)

## Statut

**Accepté le 12 décembre 2026** par l'utilisatrice (« je valide l'ADR-0033 »), après la réponse de l'encadrement
scientifique aux questions du J9. Mis en œuvre le même jour — voir « Implémentation » en fin de document.

L'encadrement a écarté le docking pour cette thèse :

> « On n'a pas forcément besoin du docking pour faire ça. On peut le garder pour après. Pour l'instant,
> concentrons-nous sur les métabolites les plus présents, c'est ça la priorité. »

et rappelé le partage des rôles :

> « Ce que je veux d'abord, c'est que l'application nous aide à trouver les métabolites secondaires les plus présents
> dans la plante. Après, on prend ces métabolites-là et on va faire nous-mêmes la toxicologie de réseau sur ProTox. »
>
> « EthnoVigil n'est pas censée (du moins pour l'instant) pouvoir faire une étude in silico seule. »

L'[ADR-0031](ADR-0031-docking-moleculaire.md) passe donc en **Reporté**. Le présent ADR le remplace comme contenu du
jalon J9. Il met en œuvre l'étape **II.3.4.2 du protocole de thèse** (« Identification et curation des métabolites
secondaires », p. 39) et prépare l'étape II.3.4.4, que l'équipe scientifique exécute elle-même sur ProTox.

Deux points ont été tranchés par l'utilisatrice le même jour, après qu'ils lui ont été soumis :

- « les plus présents » signifie **les mieux documentés** — le composé que le plus d'articles rapportent pour cette
  plante — et non les plus abondants en masse, que les bases publiques ne donnent presque jamais ;
- **toutes les molécules citées** sont conservées : « toutes les molécules citées sur une plante ». Le classement
  est un **ordre**, jamais un filtre, et aucun « top N » n'est appliqué ;
- **l'article doit être vérifiable**, et son lien ouvrable si possible.

## Contexte

Ce que J7 ([ADR-0026](ADR-0026-moteur-phytochimique.md)) écrit déjà, et qui n'est pas à refaire :

- une ligne par couple **(molécule, référence)** dans `species_metabolite_evidence`, avec le niveau de preuve
  (`reported`, `identified`, `quantified`), la source (`lotus` ou `manual`), la partie de plante, l'extrait, la
  méthode, et une revue humaine (`pending`, `accepted`, `rejected`) ;
- une **référence obligatoire** : DOI ou identifiant Wikidata, sous contrainte de base ;
- le **nom sous lequel la plante a été trouvée** et son origine (`match_kind`), ce qui distingue un composé rapporté
  sous le nom accepté de l'espèce d'un composé rapporté seulement sous un synonyme à vérifier. Le protocole exige
  précisément cette distinction (p. 39 : « la présence d'un composé dans une espèce rapportée par la littérature ne
  signifierait pas nécessairement qu'il est présent dans l'échantillon végétal effectivement utilisé ») ;
- côté écran, un lien déjà ouvrable vers `doi.org` ou vers Wikidata dans la fiche de chaque molécule ;
- côté J8 ([ADR-0027](ADR-0027-toxicologie-import-controle.md)), un lot figé de molécules, son export
  `smiles,inchikey,name` — le format que ProTox attend — et l'import contrôlé du fichier de résultats.

Ce qui manque, et que cet ADR ajoute :

1. les molécules sont triées par niveau de preuve puis par famille chimique, **pas par le nombre d'articles** qui
   les rapportent. Rien ne dit à l'écran lesquelles sont les mieux établies ;
2. le nombre de sources n'apparaît que replié, dans un bloc « N source(s) et identifiants » ;
3. une référence venue de LOTUS **n'est pas vérifiée** : `reference_checked` reste faux. Seule la saisie manuelle
   d'un chercheur interroge `doi.org`. Un DOI mort ou mal recopié dans la source passerait donc inaperçu ;
4. beaucoup de références LOTUS n'ont **que** l'identifiant Wikidata : le lien ouvre une fiche Wikidata, pas
   l'article.

## Décision

1. **Un classement documentaire, nommé pour ce qu'il est.** Les molécules d'une plante sont ordonnées par le
   **nombre d'articles distincts** qui les rapportent pour cette plante, le plus cité d'abord. L'intitulé affiché
   est « cité par N articles » ou « N articles ». Les mots **abondance**, **teneur**, **concentration** et
   **principal** sont interdits dans cette rubrique : rien ici ne mesure une quantité. Un libellé fixe l'accompagne :
   « Ce classement compte les publications qui rapportent la molécule dans cette plante. Il ne dit pas en quelle
   quantité elle y est présente. »

2. **Ce qui compte pour un article.** Une référence est comptée une fois par **DOI** distinct ; à défaut de DOI, par
   **identifiant Wikidata** distinct. Deux lignes qui portent le même DOI — par exemple deux parties de plante
   décrites dans le même article — comptent pour **un** article, et les deux lignes restent visibles. Seules les
   relations **acceptées en revue** sont comptées ; les relations en attente sont comptées à part et annoncées
   (« 3 articles, et 2 relations encore à examiner »), pour qu'une liste incomplète ne se fasse pas passer pour une
   liste arrêtée. Une relation rejetée ne compte jamais.

3. **L'espèce exacte ne se confond pas avec un nom voisin.** Le décompte sépare les articles trouvés sous le **nom
   accepté** de l'espèce de ceux trouvés sous un **synonyme à vérifier**. Le classement se fait d'abord sur les
   premiers ; les seconds s'affichent à côté, sous la forme « dont 2 sous un nom à vérifier ». Le protocole demande
   cette distinction, et elle ne doit pas disparaître dans une somme.

4. **Départage, à nombre d'articles égal** : le niveau de preuve le plus fort (`quantified`, puis `identified`, puis
   `reported`), puis le nom de la molécule. Ce départage est documenté à l'écran, en une phrase.

5. **Aucune coupe.** Toutes les molécules citées restent présentes, dans la fiche, dans le rapport et dans le lot
   soumis à l'outil de toxicité. Aucun seuil, aucun « top N », aucun masquage des molécules peu citées : seul
   l'ordre change. Si l'équipe veut plus tard n'en soumettre qu'une partie, ce sera une sélection faite à la main et
   consignée, pas une règle du logiciel.

6. **Chaque référence est ouvrable.** Une relation affiche un lien unique, dans cet ordre de préférence :
   `https://doi.org/<doi>` quand le DOI existe, sinon `https://www.wikidata.org/wiki/<identifiant>`. Le lien ouvre un
   nouvel onglet, sans transmettre de référent. Le DOI reste visible en clair à côté du lien, pour être recopié dans
   une bibliographie.

7. **Chaque référence est vérifiée, sans qu'un échec ne détruise rien.** Un job `reference_check` demande à
   `doi.org` si le DOI se résout, pour les relations qui n'ont pas encore été vérifiées, par lots bornés et au
   rythme déjà appliqué aux sources publiques. Trois états s'affichent : **lien vérifié le JJ mois AAAA**, **lien
   non vérifié** (contrôle pas encore fait, ou service indisponible), **lien introuvable** (`doi.org` ne connaît pas
   ce DOI). Un lien introuvable **n'écarte pas la relation** et ne change pas son classement : il est signalé au
   réviseur, qui décide. `doi.org` peut être en panne ; une panne n'est pas un verdict sur un article.

8. **Modèle de données : un seul ajout, additif.** `species_metabolite_evidence.reference_checked_at`
   (`timestamptz`, nullable) pour la date du contrôle, à côté du `reference_checked` existant, et
   `reference_check_result` (`varchar`, nullable : `resolved`, `not_found`) pour en distinguer l'issue. Aucune table
   n'est créée, aucun compte n'est stocké : le nombre d'articles se calcule à la lecture, afin qu'il ne puisse
   jamais contredire les relations.

9. **Où le classement apparaît.** Dans la fiche plante (rubrique phytochimie), dans la revue, dans le rapport par
   plante de l'[ADR-0030](ADR-0030-rapports-scientifiques.md) — rubrique métabolites, avec une colonne « Articles »
   — et dans le CSV documentaire du rapport. **Le fichier destiné à ProTox n'est pas touché** : il garde ses
   colonnes `smiles,inchikey,name`, dans le nouvel ordre, parce que c'est une entrée d'outil et non un document.

10. **Rien n'est déduit de ce classement.** Il n'est ni une mesure, ni une preuve d'implication dans un effet
    indésirable. Le rapprochement avec les manifestations rapportées reste le travail de l'équipe scientifique, sur
    ProTox et SwissTargetPrediction, conformément au protocole (§ II.3.4.3 et II.3.4.4). La plateforme n'exécute
    aucun modèle de prédiction et n'interprète aucun résultat.

## Conséquences

- La fiche plante répond enfin à la question posée par l'encadrement : quelles molécules la littérature rapporte-t-elle
  le plus souvent pour cette plante.
- Le dossier documentaire devient vérifiable article par article, ce qui est la condition posée par l'utilisatrice.
- Le reste de la démarche in silico — cibles, voies, toxicité — n'entre pas dans l'application et reste entre les
  mains de l'équipe, comme le demande l'encadrement.
- `docs/architecture.md`, `docs/backend-api.md`, `docs/testing.md`, `docs/project-status.md` et, sur autorisation du
  12 décembre 2026, `design.md` ont été mis à jour à l'implémentation.
- L'ADR-0031 reste disponible, sans modification de fond, si le docking est demandé plus tard.

## Points restés ouverts

- **Les références sans DOI.** Beaucoup de relations LOTUS ne portent qu'un identifiant Wikidata. Retrouver leur DOI
  demanderait d'interroger Wikidata, que l'ADR-0026 évite en direct pour cause de service dégradé et de
  reproductibilité. Première étape retenue : afficher le lien Wikidata, qui mène à la fiche de l'article et porte
  souvent son DOI. Un enrichissement par lots, à partir d'une version figée, pourra être décidé ensuite.
- **Le volume du contrôle des DOI.** Une plante bien étudiée peut porter plusieurs centaines de relations. Le
  contrôle est donc une tâche de fond bornée, jamais une attente à l'écran.

## Implémentation — 12 décembre 2026

### Ce qui a été écrit

| Point de la décision | Où il vit |
| --- | --- |
| Comptage des articles et tri | `ethnovigil_backend/src/insilico/phytochemistry-read.ts`, fonction `countArticles` |
| Relations en attente annoncées à part | même fichier, option `{ withPending: true }`, appelée par `species.service.ts` et `insilico.repository.ts` |
| Colonnes de l'état du lien | migration `1764400000000-reference-check.ts` |
| Contrôle des liens | `ethnovigil_backend/science/ethnovigil_science/references.py`, moteur `reference_check` |
| Déclenchement du contrôle | `POST /api/v1/insilico/reference-checks`, réservé à `reviewer` et `admin` |
| Affichage du classement | `ethnovigil_frontend/src/app/features/plants/molecule-card.component.*` |
| Phrase explicative et bouton | `phytochemistry-panel.component.html` |
| Classement dans les rapports | `src/reports/report-model.ts`, `report-pdf.ts`, `report-csv.ts` |

Le comptage ne retient que les relations **acceptées**, dédoublonne par DOI puis par identifiant Wikidata, et sépare
les articles trouvés sous un nom à vérifier (synonymes GBIF) de ceux trouvés sous le nom de l'espèce. Le départage se
fait par niveau de preuve, puis par articles incertains, puis par nom. Aucune coupe n'est appliquée : toutes les
molécules citées restent affichées.

Le contrôle des liens traite au plus 300 références par exécution et s'arrête après cinq échecs réseau consécutifs.
Quand doi.org ne répond pas, **rien n'est écrit** : l'état reste « non vérifié », jamais « introuvable ». Un lien
introuvable n'écarte pas la relation, il l'annote.

Trois bornes ont été ajoutées en cours d'implémentation :

- la migration **conserve** `toxicity_import` dans la contrainte `insilico_analyses_kind_check`, que la rédaction
  initiale aurait supprimé ;
- l'ordre des références d'une molécule est devenu déterministe (`ORDER BY e.species_id, m.inchikey, e.created_at,
  e.reference_doi NULLS LAST, e.id`) : deux références créées dans la même milliseconde s'affichaient dans un ordre
  dépendant du plan d'exécution, ce qu'un rapport archivé ne peut pas tolérer ;
- le fichier destiné à ProTox n'a pas été touché : il reste `smiles,inchikey,name`.

### Vérifications exécutées

| Vérification | Résultat |
| --- | --- |
| `npm run lint` (backend) | sans avertissement |
| `npm test` (backend) | 63 tests, 16 fichiers — 6 ajoutés sur `countArticles` et le tri |
| `npm run test:e2e` (backend) | 27 tests, dont la route `reference-checks` (403 / 400 / 201) |
| `npm run build` (backend) | succès |
| `pytest tests/` (worker) | 39 tests, 4 ajoutés sur `run_reference_check` |
| `npm run lint` (frontend) | sans avertissement |
| `npm test` (frontend) | 135 tests, 32 fichiers — 4 ajoutés sur la carte molécule |
| `npm run build` (frontend) | succès |
| `npm run db:migrate` | `ReferenceCheck1764400000000` exécutée sur la base de travail et sur le schéma de recette |

Vérification à l'écran, sur le schéma de recette, avec dix relations de démonstration supprimées ensuite : le
classement s'affiche dans le bon ordre (une molécule citée par trois articles, dont un sous un nom à vérifier, puis
celles citées par deux, puis une molécule sans article et dotée d'une relation encore à examiner), la phrase
explicative et le bouton de contrôle sont présents, aucune erreur de console. Le contrôle des liens a ensuite été
lancé sur ces douze références : les deux DOI réels sont passés à « lien vérifié le 12 décembre 2026 », les dix DOI
fabriqués à « lien introuvable sur doi.org », et aucune relation n'a été écartée.

### Ce qui n'est pas vérifié

- Aucune plante réelle n'a encore été soumise au contrôle des liens : le volume annoncé (plusieurs centaines de
  références) n'a pas été mesuré sur un cas réel.
- Le classement n'a été vu que sur des données de démonstration. Son rendu sur une plante réellement validée, avec
  ses molécules acceptées, dépend de la revue scientifique en attente.
