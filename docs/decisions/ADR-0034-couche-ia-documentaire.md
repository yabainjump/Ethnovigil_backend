# ADR-0034 — Couche IA documentaire : extraction assistée et synthèse par plante (J10)

## Statut

**Accepté le 12 décembre 2026** par l'utilisatrice (« je valide l'ADR-0034 »), après la livraison de J9. Les trois
questions laissées ouvertes ont été tranchées le même jour : résumé autorisé seul, synthèse figée, pas d'estimation
de coût. Elles sont devenues les points 13 à 15 de la décision.

## Contexte

Le module 4 du cahier des charges (§ 2.4.6) demande une aide documentaire : extraction, classification, résumés,
comparaison terrain / in silico, hypothèses et synthèse par plante. L'ADR-0011 a écarté la reconnaissance d'images
faute de modèle validé, et a renvoyé la couche documentaire à son propre ADR : c'est celui-ci.

Trois choses existent déjà et ne sont pas à refaire :

- **Les affirmations documentaires** (`documentary_assertions`, J4.2) : énoncé, catégorie, nature de preuve, partie de
  plante, préparation, voie, dose, durée, population, puis un statut `pending` / `accepted` / `rejected`, une note de
  revue et le réviseur qui a tranché. Chaque affirmation est reliée à ses sources par `assertion_sources`, qui porte
  le **passage pertinent** et la page.
- **Les sources scientifiques** (`scientific_sources`) : auteurs, année, titre, revue, DOI, PMID, licence, droits, et
  un champ `authorized_abstract` — le texte que la licence autorise à conserver.
- **Les rapports par plante** (J8.1, ADR-0030), dont la rubrique de synthèse indique « non réalisée » en attendant
  J10.

L'IA n'a donc rien à inventer : elle a un formulaire à remplir, une source à citer et un réviseur devant elle.

Les arbitrages du 12 décembre 2026, pris par l'utilisatrice, sont repris ici sans être rouverts : l'API Claude
d'Anthropic est **ajoutée** à côté d'OpenRouter, qui n'est pas retiré ; la rétention standard d'Anthropic est acceptée
à condition que le code interdise tout envoi de donnée du terrain ; les clés restent dans l'environnement du serveur ;
la console ne suit pas les dépenses d'IA.

## Décision

1. **Deux livrables, dans cet ordre.** D'abord l'**extraction documentaire assistée** : à partir d'une source
   scientifique déjà enregistrée, le modèle propose des affirmations documentaires pour une espèce. Ensuite la
   **synthèse par plante**, qui alimente la rubrique restée vide des rapports. Le second ne commence pas avant que le
   premier soit vérifié.

2. **Une sortie de modèle n'est jamais une donnée.** Toute proposition entre en base avec
   `verification_status = 'pending'` et n'apparaît nulle part comme établie tant qu'un réviseur ne l'a pas acceptée.
   Le code n'écrit jamais `accepted` au nom d'un modèle. C'est la règle du cahier des charges — « la validation
   humaine est obligatoire » — et elle est vérifiée par un test.

3. **Liste blanche de ce qui peut partir.** Le serveur n'envoie au fournisseur que : le nom scientifique de l'espèce
   et ses synonymes, les métadonnées de la source (auteurs, année, titre, revue, DOI), son `authorized_abstract`, et
   les métabolites acceptés avec leur référence. **Ne partent jamais** : enquêtes, observations, manifestations,
   paroles de répondants, parties de ces paroles, noms locaux relevés sur le terrain, positions, photos, identités
   d'enquêteurs ou de répondants, et le contenu des tables `surveys`, `observations`, `adverse_events`, `uses`,
   `locations`, `botanical_photos`, `users`, `user_profiles`. La construction de la requête passe par une seule
   fonction, qui n'accepte que les champs de la liste blanche ; un test relit le source pour vérifier qu'aucune autre
   table n'y est lue.

4. **Deux fournisseurs, une seule couche.** Une interface commune, deux adaptateurs : l'API Claude d'Anthropic
   (SDK officiel `@anthropic-ai/sdk`) et OpenRouter (HTTP). Le fournisseur se choisit par configuration
   (`AI_PROVIDER=anthropic|openrouter`), sans changement de code. Le modèle par défaut est **Claude Opus 5.5**
   (`claude-opus-5-5` chez Anthropic, `anthropic/claude-opus-5.5` chez OpenRouter). Aucun appel ne part du téléphone
   ni du navigateur.

5. **Rétention.** Pour OpenRouter, l'ADR-0022 ne change pas : routage vers des fournisseurs à rétention nulle,
   journalisation des prompts désactivée. Pour l'API Claude, la **rétention standard d'Anthropic est acceptée**, parce
   que le point 3 garantit que seules des données scientifiques publiques sortent du serveur. Si cette garantie devait
   être levée un jour, cet arbitrage tomberait avec elle.

6. **Clés.** `ANTHROPIC_API_KEY` et `OPENROUTER_API_KEY` vivent dans l'environnement du serveur, jamais dans Git,
   jamais dans une réponse d'API, jamais dans un journal. Une clé absente désactive la fonction et renvoie un message
   clair, sans détail technique.

7. **Traçabilité.** Chaque proposition conserve le fournisseur, le modèle, sa version telle que renvoyée par l'API, la
   date, l'empreinte SHA-256 du texte envoyé et l'identifiant de la réponse. Un réviseur peut donc toujours savoir
   d'où vient une phrase, et la même source relue plus tard est comparable.

8. **Rien sans passage à l'appui.** Une proposition qui ne cite pas un extrait présent dans le texte envoyé est
   rejetée par le serveur avant d'atteindre la revue : le passage est recherché dans le texte source, et l'absence
   vaut refus. Cela écarte mécaniquement les énoncés inventés, qui sont le risque principal de cette couche.

9. **Tâche de fond, bornée.** L'appel passe par un job, comme les moteurs J7 et J8, jamais par une attente à l'écran.
   Bornes retenues : un seul job d'extraction en cours par couple espèce–référence, texte envoyé limité, nombre de
   propositions par exécution limité, délai d'attente et nombre de tentatives bornés. Pour la synthèse, dont l'entrée
   est la plante entière et non une référence, la borne porte sur l'espèce : une synthèse à la fois.

   **Un quota par utilisateur réutilise le mécanisme de `insilico_settings`** plutôt que d'en créer un autre, et il
   est appliqué aux deux livrables depuis le 12 décembre 2026. La table de réglages de J7, son écran dans la console
   et son verrou transactionnel existent et répondent exactement au besoin : une table et un écran de plus
   n'auraient rien borné davantage, et auraient donné deux endroits où régler la même sorte de limite. Deux colonnes
   y sont donc ajoutées par une migration **additive** — `max_active_ai_per_user`, 1 par défaut, et
   `max_daily_ai_per_user`, 20 par défaut, toutes deux bornées en base par un `CHECK` — plus deux index par
   demandeur et date, qui servent exactement le comptage fait avant chaque mise en file. Aucune colonne n'est
   supprimée, aucune valeur existante n'est touchée. Une ligne de réglages absente ne lève pas la borne : le service
   retombe sur les mêmes défauts que la migration.

   **Compteurs distincts de ceux de J7, dans la même table.** Une analyse in silico dépense le CPU du serveur de
   calcul, un appel d'IA dépense de l'argent chez un fournisseur. Partager les mêmes valeurs ferait qu'une analyse
   phytochimique en cours empêcherait une extraction documentaire, ce qui n'a aucun sens pour la personne qui
   travaille. **Extractions et synthèses, en revanche, sont comptées ensemble** : ce qui doit être borné est la
   dépense, pas le type d'appel, et deux compteurs séparés laisseraient dépenser le double sans qu'aucune borne soit
   franchie. Une demande en échec compte — elle a coûté un appel, ou au moins une tentative — et la fenêtre
   journalière glisse sur 24 heures.

   **Ce qui fait tenir la borne.** Le décompte, le verrou et l'écriture de la demande sont dans la même transaction :
   hors transaction, le verrou serait relâché avant l'insertion et deux demandes simultanées franchiraient la borne
   ensemble. Le verrou est un `pg_advisory_xact_lock` par personne, dans un espace de nommage `ai:` distinct de celui
   de J7, sans quoi lancer une analyse bloquerait une extraction. Le refus est un **`429`** nommant la borne
   atteinte, et la décision elle-même vient de `quotaError`, la fonction pure déjà écrite et déjà testée pour J7. Les
   deux aperçus d'IA renvoient les bornes et la consommation de la personne connectée, pour que l'écran dise ce qui
   reste avant qu'un refus ne surprenne. Les bornes se règlent dans la console, sur une route dédiée plutôt que par
   un champ ajouté à celle de J7 — les deux quotas ne bornent pas la même ressource, et étendre un contrat déjà
   utilisé exposerait J7 à une régression pour rien — et tout changement est audité sous l'action
   `ai_quota_updated`. Conformément au point 15, ce quota se compte en exécutions et n'affiche aucun montant.

10. **Affichage.** Une proposition non validée porte partout la mention « proposé par un modèle de langage, à
    vérifier », avec le nom du modèle et la date. Dans les rapports, la rubrique de synthèse n'est écrite que si un
    réviseur l'a validée ; sans validation, elle garde son « non réalisée ». Aucune synthèse n'affirme de causalité
    entre une plante et une manifestation.

11. **Ce que la couche IA ne fait pas.** Elle ne calcule aucune prédiction, ne produit aucun score, n'invente ni
    publication, ni métabolite, ni DOI, ne modifie aucune donnée existante et ne reformule jamais la parole d'un
    répondant. Elle ne décide pas non plus du classement de J9, qui reste un comptage.

12. **Pas de suivi des dépenses dans la console** (`/tranquil`), conformément à l'arbitrage du 12 décembre : les
    consoles des fournisseurs le font déjà.

## Conséquences

- Le travail de saisie des affirmations documentaires, aujourd'hui entièrement manuel, devient une revue : le
  réviseur corrige et tranche au lieu de tout taper. Le temps gagné est réel, le pouvoir de décision ne change pas.
- La rubrique de synthèse des rapports cesse d'être vide, sans que le rapport affirme quoi que ce soit qu'un humain
  n'ait validé.
- Une dépendance externe payante s'ajoute, à déclarer avec les coûts récurrents (§ 2.4.17 du cahier des charges).
- Une table nouvelle sera nécessaire pour les exécutions et leur traçabilité ; les affirmations proposées réutilisent
  `documentary_assertions` sans changer sa forme.
- `docs/architecture.md`, `docs/backend-api.md`, `docs/security.md`, `docs/testing.md` et `docs/project-status.md`
  ont été mis à jour à l'implémentation. `design.md` reste à modifier, une fois l'autorisation demandée.

## Points tranchés le 12 décembre 2026

13. **Le modèle ne lit que l'`authorized_abstract`.** Aucun dépôt de texte intégral n'est ouvert : pas de fichier à
    stocker, pas de licence à vérifier à chaque dépôt, et un texte dont les droits sont déjà connus. Une source sans
    résumé autorisé ne peut tout simplement pas être extraite, et l'écran le dit. Ce choix borne la richesse des
    affirmations proposées, ce qui est assumé : un résumé suffit à proposer l'énoncé, la partie de plante et la
    population, et le réviseur complète le reste depuis l'article qu'il a sous les yeux.

14. **La synthèse validée est figée dans le rapport archivé.** Elle y est copiée telle quelle, avec le modèle et la
    date, comme le reste de l'instantané (ADR-0030). Une synthèse refaite n'altère aucun rapport déjà archivé : elle
    exige une nouvelle version du rapport. Un rapport se relit donc toujours à l'identique.

15. **Aucune estimation de coût n'est affichée.** Ni avant le lancement, ni dans la console : le suivi reste entier
    du côté des consoles des fournisseurs, comme pour les autres dépenses. Le quota par utilisateur du point 9 est
    la seule borne visible, et il se compte en exécutions, pas en argent.

## Implémentation — 12 décembre 2026 (premier livrable : extraction documentaire)

### Ce qui a été écrit

| Point de la décision | Où il vit |
| --- | --- |
| Liste blanche de ce qui part (point 3) | `ethnovigil_backend/src/ai/ai-extraction.prompt.ts`, seul constructeur du texte envoyé |
| Deux fournisseurs, une couche (point 4) | `src/ai/ai-provider.ts`, `AnthropicProvider` et `OpenRouterProvider` |
| Clés en environnement (point 6) | `src/config/environment.ts`, `AI_PROVIDER`, `AI_MODEL`, `AI_TIMEOUT_MS`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` |
| Traçabilité (point 7) | migration `1764500000000-ai-documentary.ts`, tables `ai_extractions` et `ai_extraction_assertions` |
| Rien sans passage à l'appui (point 8) | `containsPassage` et `parseProposals`, appelés avant toute écriture |
| Tâche de fond bornée (point 9) | `src/ai/ai-extraction.service.ts`, verrou `FOR UPDATE SKIP LOCKED` et index partiel d'unicité |
| Quota par utilisateur (point 9) | `src/ai/ai-quota.service.ts` et migration `1764700000000-ai-quota.ts`, qui décomptent et bornent les deux livrables ensemble |
| Affichage (point 10) | `ethnovigil_frontend/src/app/features/plants/ai-assistance-labels.ts` et `literature-editor.component.*` |
| Résumé autorisé seul (point 13) | `readInput`, qui refuse une source sans `authorized_abstract` d'au moins 200 caractères |

`documentary_assertions` n'a pas changé de forme : une proposition y entre par le chemin ordinaire, avec son statut
`pending` par défaut, et `ai_extraction_assertions` dit seulement qu'un modèle l'a rédigée. L'écran de revue est
celui de J4.2, enrichi de la mention du modèle et du passage cité ; la validation passe par les routes existantes.

Le fournisseur Anthropic demande un repli côté serveur (`fallbacks: 'default'`) : un résumé d'article de
toxicologie parle de poisons et d'effets indésirables, et un classificateur de sécurité peut décliner la demande.
Un refus non rattrapé devient un échec d'extraction, consigné sans détail technique.

### Vérifications exécutées

| Vérification | Résultat |
| --- | --- |
| `npm run lint` (backend) | sans avertissement |
| `npm test` (backend) | 85 tests, 19 fichiers — 22 ajoutés en 3 fichiers |
| `npm run test:e2e` (backend) | 27 tests, dont les trois issues de `POST /api/v1/ai/extractions` |
| `npm run build` (backend) | succès |
| `npm audit --omit=dev` | 0 vulnérabilité après l'ajout de `@anthropic-ai/sdk` 1.20.0 |
| `npm run lint` (frontend) | sans avertissement |
| `npm test` (frontend) | 142 tests, 33 fichiers — 7 ajoutés |
| `npm run build` (frontend) | succès |
| `npm run db:migrate` | `AiDocumentary1764500000000` exécutée sur la base de travail et sur le schéma de recette |

Trois tests portent la garantie du point 3 : `ai-whitelist.spec.ts` relit les sources et échoue si une table
d'enquête y entre, si une affirmation y est écrite comme acceptée, ou si un détail du fournisseur peut remonter ;
`ai-extraction.spec.ts` vérifie qu'un passage inventé, une catégorie inconnue ou une réponse illisible sont
écartés ; `ai-extraction-write.spec.ts` exécute le flux complet contre une base factice et vérifie ce qui est
réellement écrit, sans appeler aucun fournisseur.

### Ce qui n'est pas vérifié

- **Aucun appel réel n'a été fait** : aucune clé n'est configurée sur cette machine, et aucun test n'en exige. La
  qualité des propositions sur un vrai résumé reste donc inconnue, de même que le coût d'une extraction.
- L'écran n'a pas été examiné en situation, faute de source portant un résumé autorisé dans la base de recette.
### Ce qui empêche aujourd'hui tout usage réel

Relevé en base le 12 décembre 2026, après l'implémentation : les 3 212 sources scientifiques enregistrées sont
toutes `pending`, **aucune ne porte de résumé**, et aucune espèce n'est encore validée. Les trois conditions de
l'extraction manquent donc toutes les trois.

La cause est dans les connecteurs de J4.2, et elle est délibérée : Europe PMC et PubMed n'importent que les
métadonnées (« full text not downloaded »), Crossref ne copie pas le résumé (« abstract not copied »). Le champ
`authorized_abstract` n'est rempli par aucun import ; seule une saisie manuelle peut le remplir, et aucun écran ne
le propose.

## Amendement du 12 décembre 2026 : d'où viennent les résumés

Les deux voies envisagées ont été **retenues toutes les deux** par l'utilisatrice, le même jour, et implémentées
ensemble. Elles ne se recouvrent pas : l'import couvre les articles ouverts, la saisie couvre le reste.

13. **Saisie manuelle par un réviseur.** `PUT /api/v1/species/sources/:sourceId/abstract` enregistre le résumé que
    le réviseur recopie, et les droits sous lesquels il le conserve. C'est lui qui atteste, pas le serveur : la
    citation d'un résumé relève de sa responsabilité professionnelle, comme la citation d'un passage dans une
    affirmation. Un résumé vide efface le champ. L'écran place la saisie dans un pli, sous chaque référence, pour ne
    pas alourdir la revue.

14. **Import depuis Europe PMC, sous condition de licence.** Le connecteur demande désormais `resultType=core`, qui
    renvoie le résumé, l'accès ouvert et la licence. Le résumé n'est conservé que si l'article est en **accès
    ouvert** *et* porte une **licence libre nommée** (`cc0`, `cc by` et ses variantes, domaine public). Europe PMC
    renvoie le résumé de presque tous les articles, y compris sous droits réservés : le renvoyer n'est pas
    l'autoriser. Tout refus est consigné en clair dans `rights` — « résumé non conservé (licence « … ») » ou
    « (article non ouvert) » — pour rester vérifiable. La longueur est bornée à 12 000 caractères, afin qu'un texte
    intégral ne passe pas pour un résumé. Un import n'écrase jamais une saisie manuelle existante.

La règle de licence vit dans une seule fonction, `decideAbstract`, testée à part : c'est elle qui décide, et elle
seule.

## Vérification du premier livrable — 12 décembre 2026

Le point 1 de la décision subordonne la synthèse par plante à la vérification de l'extraction. Faute de clé d'API, la
vérification a porté sur tout ce qui n'exige pas d'appel au modèle. Elle a servi à quelque chose : **quatre défauts**
ont été trouvés, dont trois dans le code livré le matin même.

**Ce que l'import ramène réellement.** Le connecteur Europe PMC a été exercé contre l'API publique sur dix espèces du
catalogue : **31 résumés conservés sur 80 références, soit 39 %**. Le préalable posé par l'amendement est donc levé
pour de bon : l'import seul alimente deux références sur cinq, sans saisie manuelle.

**Les quatre défauts, corrigés :**

1. Le motif de refus nommait la licence même quand la licence était libre et que seul l'accès ouvert manquait — onze
   références sur quatre-vingts. Un refus légitime passait pour une erreur. Le motif nomme désormais la cause réelle.
2. Les titres et les résumés gardaient leur balisage (« &lt;i&gt; », « <i> »). Outre l'affichage, cela menaçait
   directement le point 8 : un passage cité sans balisage ne se retrouve pas dans le texte envoyé, et le garde-fou
   aurait écarté des propositions correctes. Le nettoyage vit dans `cleanScientificText` ; il retire une mise en forme
   et décode des entités, sans changer un mot.
3. Un délai dépassé faisait perdre l'espèce entière, l'exception traversant la boucle de reprise. Les réponses étant
   plus lourdes depuis que l'import demande les résumés, le cas s'est produit sur une espèce parmi huit.
4. L'enregistrement d'un résumé sur une source inexistante répondait `200`, et renvoyait `length: 1`. Le réviseur
   voyait « Résumé enregistré » sans que rien ne le soit. La cause est générale et dépasse J10 : `DataSource.query`
   rend les lignes pour un `SELECT` ou un `INSERT … RETURNING`, mais la paire `[lignes, nombre]` pour un
   `UPDATE … RETURNING`. Huit autres emplacements du projet lisaient ce résultat de la même façon fautive. La lecture
   passe désormais par `src/database/returning.ts`.

## Première extraction réelle — 12 décembre 2026

Une clé a été posée le même jour, et l'extraction est passée sur le schéma de recette, sur un vrai article en accès
ouvert (*Alstonia boonei*, toxicité hépatorénale d'un produit de médecine traditionnelle, `cc by`).

- **2 propositions, 0 écartée, 12,9 secondes**, 2 527 caractères envoyés ; modèle, version, identifiant de réponse et
  empreinte conservés comme le demande le point 7.
- Les deux propositions sont entrées **`pending`** (point 2), et **les deux passages cités se retrouvent mot pour mot
  dans le résumé envoyé** (point 8). Le garde-fou n'a donc rien écarté, et n'a rien écarté à tort.
- Les énoncés conservent les nuances de l'article : l'hépatotoxicité est attribuée au produit et à ses trois plantes,
  non à l'espèce seule, et la mention « chez des modèles animaux » est préservée. Une des deux catégories se discute,
  ce qui est précisément le travail du réviseur.

**Un défaut est apparu au moment même où la clé a été posée** : la recette de bout en bout **empruntait la clé du
fichier `.env` de la machine**. Elle comptait sur son absence pour garantir qu'aucun appel distant ne parte d'un test
— garantie qui est tombée sans que personne y touche, et un test aurait pu déclencher un appel facturé. La recette
force désormais les deux clés à vide, et un test échoue si ces lignes disparaissent. Cela complète le point 6 : une
clé absente désactive la fonction, mais encore faut-il que la recette ne s'en procure pas une.

**Ce qui reste avant d'ouvrir le second livrable** : la qualité n'est jugée que sur un article et deux propositions.
Une dizaine d'extractions sur des résumés variés, et le regard d'un pharmacologue sur ce qu'elles proposent, diraient
si l'aide tient sur la durée. L'écran n'a toujours pas été vu en situation.

### Points restés ouverts

- `design.md` décrit le bloc d'aide documentaire depuis le 12 décembre 2026, avec l'autorisation reçue.
- La qualité des propositions a été mesurée le même jour sur neuf extractions réelles (section suivante). Elle
  reste jugée par l'assistant seul : le regard d'un pharmacologue est nécessaire avant tout usage en thèse.
- Le second livrable — la synthèse par plante dans les rapports (points 1 et 14) — n'est pas commencé : l'ADR
  demande que l'extraction soit vérifiée d'abord.

## Série d'extractions et réglage du prompt — 12 décembre 2026

Neuf espèces, neuf résumés réels obtenus par le connecteur, sur le schéma de recette. Mesure et chiffres complets
dans `docs/testing.md`; ce qui relève de la décision est consigné ici.

**Le garde-fou du point 8 tient.** Sur 37 puis 39 propositions, aucune n'a été écartée pour citation absente, et
aucune reformulation n'a été relevée : les passages cités se retrouvent dans le texte envoyé, aux espaces près
pour huit d'entre eux. Le point 8 ne protège donc pas d'un défaut théorique — il n'a simplement rien eu à
écarter, ce qui est le résultat attendu et non une preuve qu'il serait inutile.

**Le vocabulaire de J4.2 ne couvre pas ce que l'aide documentaire lit.** Les neuf catégories de
`documentary_assertions` ont été écrites pour l'enquête de terrain : usage rapporté, préparation traditionnelle,
effet indésirable chez une personne. Les articles que l'import ramène sont majoritairement de la pharmacologie
expérimentale — cellules, rongeurs, bioessais. Trois réglages successifs du prompt l'ont montré : définir
`therapeutic_indication` comme réservée à l'humain fait tomber la série de 37 à 2 propositions, en supprimant des
articles entièrement exploitables.

**Décision de formulation, sans changement de schéma.** `therapeutic_indication` couvre l'effet thérapeutique
recherché ou observé, et `evidence_nature` dit chez qui : `experimental` quand ce n'est pas l'humain. Le prompt
exige en outre que l'énoncé nomme le sujet de l'observation. Aucune catégorie n'a été ajoutée, aucun contrat
public ni modèle de données n'est touché, donc aucun ADR nouveau n'est requis — mais le sens d'une catégorie est
désormais fixé par ce document et par `src/ai/ai-extraction-prompt.spec.ts`, qui échoue si une catégorie du schéma
n'est plus définie pour le modèle.

**Limite assumée.** Une activité contre un insecte ou une bactérie n'a pas de case juste dans J4.2. Elle est
rangée en `therapeutic_indication` avec son sujet nommé, et non plus en `toxicity` comme le prompt d'origine le
laissait faire — ce dernier point était le défaut le plus gênant de la série, puisqu'une activité larvicide lue
vite devient « plante toxique ». Si ce cas devient fréquent, une catégorie supplémentaire se discutera par ADR.

**Ce que la série ne tranche pas.** Le tri des sources reste au réviseur : un article de zootechnie avicole a
produit huit propositions fidèles mais sans valeur pour une thèse de pharmacovigilance humaine. Aucune des
propositions de la série n'a été acceptée ; toutes sont restées `pending`, dans le schéma de recette.

## Amendement du 12 décembre 2026 : ce qu'une synthèse a le droit de lire

Le point 3 est une liste blanche fermée, et elle ne nommait pas les affirmations documentaires. Écrire une synthèse
par plante à partir des seuls résumés d'articles était possible, mais revenait à ignorer le travail de validation
du réviseur et à redire, moins bien, ce que les affirmations acceptées disent déjà.

**Décision, prise par la responsable du projet après que les deux options lui ont été présentées.** La liste
blanche du point 3 est étendue, pour la synthèse seulement, aux **affirmations documentaires dont un réviseur a
accepté la vérification** — énoncé, catégorie, nature de preuve, population, partie de plante, et la référence de
leurs sources acceptées — ainsi qu'aux métabolites dont la relation à l'espèce est acceptée. Rien d'autre ne
change : les interdits du point 3 restent entiers, `normalized_terms` comprise, parce que le dictionnaire de
normalisation porte du vocabulaire relevé sur le terrain.

**Ce qui rend l'extension défendable** : une affirmation documentaire ne contient que ce qu'une publication dit, et
elle a été relue une par une par un humain avant d'être acceptée. Elle ne porte ni parole de répondant, ni nom
local, ni lieu, ni identité. La synthèse part donc d'un savoir déjà public et déjà validé, et non de données
d'enquête.

**Ce qui le vérifie** : `ai-whitelist.spec.ts` relit `ai-synthesis.service.ts` et `ai-synthesis-review.service.ts`
et échoue si une table hors de cette liste y est nommée. Sans cette extension du test, la garantie du point 3
n'aurait couvert que l'extraction, et la synthèse aurait pu envoyer n'importe quoi sans qu'un test le dise.

## Implémentation — 12 décembre 2026 (second livrable : synthèse par plante)

**Ce qui a été écrit.** Une table, `ai_syntheses`, où `status` dit où en est l'exécution et `review_status` ce
qu'un humain a décidé — deux colonnes distinctes, parce que ce sont deux faits distincts. Une contrainte de base,
`ai_syntheses_review_complete`, refuse une décision sans auteur ni date : une synthèse ne peut pas devenir acceptée
par accident. Le texte produit est conservé là, et non dans `documentary_assertions` : une synthèse n'est pas une
affirmation documentaire, elle n'a ni source ni passage unique, et la confondre avec une affirmation la ferait
entrer dans les comparaisons terrain/littérature de J6.2, où elle n'a rien à faire.

**La production et la validation sont deux fichiers.** `ai-synthesis.service.ts` appelle le fournisseur et n'a
aucun chemin pour écrire `review_status` ni `reviewed_by` ; `ai-synthesis-review.service.ts` tranche et n'appelle
aucun fournisseur. Un test relit les deux sources et le vérifie. Le point 10 n'est donc pas une intention : le code
qui parle au modèle est structurellement incapable de faire entrer sa propre sortie dans un rapport.

**Trois sections, pas quatre.** Le modèle rédige `traditional`, `experimental` et `safety`. Une quatrième rubrique
« ce que les sources ne disent pas » avait été envisagée et écartée : une section d'absences ne peut citer aucun
passage, donc le garde-fou du point 8 ne la protégerait pas. Les lacunes sont **comptées** par le serveur
(`coverageOf`), catégorie par catégorie, et le rapport les nomme. Un comptage, jamais une inférence.

**Le point 8 appliqué à une synthèse.** Le texte citable est fait des seuls énoncés validés — ni la consigne, ni
les noms de molécules, ni le nom de l'espèce. Une section qui ne retrouve aucun passage dans ces énoncés est
écartée avant la revue. Une phrase de synthèse s'appuie donc toujours sur un énoncé qu'un humain a déjà accepté.

**Le point 14 appliqué.** `ReportSnapshot` passe au format `ethnovigil-rapport-2` et porte la synthèse acceptée au
moment où le rapport est produit. Un rapport archivé avant cette date n'a pas le champ et se relit inchangé : la
rubrique 8 y garde son « non réalisée ». Une synthèse acceptée plus tard n'altère aucun rapport déjà produit — il
en faut une nouvelle version. Vérifié de bout en bout contre PostgreSQL : un rapport produit avant l'acceptation
continue de rendre « Non réalisée » après elle.

**Ce que le rapport dit de la rubrique 8.** Le modèle, le nombre d'affirmations validées utilisées, la date
d'acceptation, et les catégories dans lesquelles aucune affirmation n'a été validée. La limite correspondante
remplace l'ancienne, qui annonçait la synthèse comme non réalisée au jalon J10 ; celle du docking reste.

**La portée exacte du garde-fou, à ne pas surestimer.** Pour une affirmation documentaire, le point 8 vérifie la
proposition entière : un énoncé, un passage. Pour une synthèse, il vérifie qu'une section **cite au moins un**
passage retrouvé dans les énoncés validés — pas que chaque phrase de la section soit couverte, ni que le passage
cité porte précisément sur ce que la phrase affirme. Une section pourrait donc mêler une citation exacte et une
phrase qui va au-delà. Une vérification phrase par phrase a été écartée : elle transformerait la synthèse en liste
de citations, ce qui lui ôterait sa raison d'être. C'est pourquoi la validation humaine reste obligatoire, et
pourquoi l'écran de revue montre au réviseur les passages cités sous chaque section plutôt que de les cacher. Le
garde-fou écarte ce qui ne s'appuie sur rien ; il ne dispense pas de lire.

### Points restés ouverts après le second livrable

- La qualité des synthèses a été mesurée le 12 décembre 2026 sur trois appels réels (section ci-dessous). Ce qui
  reste non mesuré est la qualité jugée par un pharmacologue : la lecture rapportée est celle d'un lecteur
  attentif, pas celle d'un spécialiste du domaine.
- L'écran de revue de la synthèse n'a pas été vu en situation, pour la même raison que l'écran d'aide
  documentaire : il n'existe pas encore de compte utilisable avec une plante validée et des affirmations acceptées.
- Le quota par utilisateur du point 9, qui ne bornait pas la synthèse, l'a été le 12 décembre 2026 : il borne
  désormais les deux livrables, extractions et synthèses comptées ensemble. L'index qui garantit une seule synthèse
  à la fois par plante reste en place ; il borne la plante, le quota borne la personne.

## Première série de synthèses réelles — 12 décembre 2026

Trois synthèses passées sur `claude-opus-5-5`, sur un schéma dédié `ethnovigil_synthese` et jamais sur la base de
travail : valider une espèce et accepter des affirmations sont des décisions de réviseur. Les 21 affirmations
semées ne sont pas inventées — ce sont celles que la série d'extractions du même jour a réellement produites sur
des résumés réels, acceptées pour que la synthèse ait de quoi partir. Chiffres complets dans `docs/testing.md`.

**Le garde-fou du point 8 tient aussi pour la synthèse.** Sur 17 passages cités par les six sections produites,
les 17 se retrouvent mot pour mot dans les énoncés validés, et aucune section n'a été écartée. Comme pour
l'extraction, ce n'est pas la preuve que le garde-fou serait inutile : il n'a rien eu à écarter.

**Le modèle ne dépasse pas ce qu'on lui donne.** Chaque section nomme le sujet de l'observation dans les termes
des énoncés — in vitro sur les souches 3D7 et DD2, chez la souris, chez le poulet de chair — dit quand l'effet est
attribué à une association et non à la plante seule, et laisse au conditionnel les conclusions des auteurs. Deux
sections vont jusqu'à écrire que les affirmations fournies ne disent rien de la transposition à l'organisme, ni
d'aucune observation chez l'humain. C'est exactement la prudence que le point 8 et le prompt exigent.

**Deux sections sur trois à chaque fois, et c'est le comportement voulu.** Aucune des trois synthèses n'a produit
les trois sections. Chaque absence s'explique par les affirmations disponibles : ni *Moringa oleifera* ni
*Rauvolfia vomitoria* n'avait d'affirmation d'usage traditionnel, donc aucune section d'usages rapportés n'a été
écrite ; pour *Azadirachta indica*, les quatre affirmations d'interaction — des synergies antipaludiques mesurées
in vitro — ont été rangées dans la section expérimentale et non dans les signaux de sécurité, ce qui est le
classement juste. Une synthèse qui aurait rempli les trois sections dans ces conditions aurait ajouté des faits.

**Ce que la mesure révèle de la base, et non du modèle.** La section des usages rapportés n'apparaît que si des
affirmations d'usage traditionnel ont été validées, et l'import bibliographique en produit peu : les articles
ramenés sont de la pharmacologie expérimentale. Une synthèse reflète donc la composition de la base documentaire
de la plante, jamais la plante elle-même. La note de couverture, qui nomme les catégories vides, est ce qui
empêche de confondre les deux ; elle est produite par le serveur et jamais demandée au modèle.

**Durées et volumes.** 15,0 s, 15,3 s et 21,6 s par synthèse, 8 626 caractères envoyés au total pour les trois.
Les titres des trois sections ne viennent pas du modèle : ils sont posés à la lecture par `SECTION_TITLES`, et
seuls la clé de section, le texte et les passages cités sont stockés.
