# Tests et vérifications

## Identification par photo (ADR-0035, J11) — 2026-12-13

**Ce que ces tests gardent, et qui ne doit pas dépendre de la bonne volonté d'un modèle.** Trois garanties de l'ADR sont tenues par le code, pas par la consigne, et chacune a son test.

**Le nettoyage de l'image** — `src/ai/ai-photo-image.spec.ts`, 10 cas. Les images de test sont **fabriquées porteuses** d'une position GPS (`N 3.8480 E 11.5021`) et d'un numéro de série d'appareil, et le test vérifie que ces chaînes **ne sont plus dans les octets** après nettoyage. Il vérifie aussi que les pixels sont conservés, que les segments retirés sont nommés (`APP0`, `APP1`, `APP2`, `APP13`, `COM` pour un JPEG ; `eXIf`, `tEXt`, `tIME` pour un PNG), qu'une relecture du résultat ne trouve plus rien, et que les formats inconnus, tronqués ou trop lourds sont refusés plutôt que tronqués. Contrôle fait en plus sur de **vraies images** : un JPEG de 262 145 octets devient 262 067 (APP0 et APP1 retirés), un PNG de 190 251 ne bouge pas faute de segment à retirer, et les deux se rouvrent identiques en 1440×1000.

**La lecture de la réponse** — `src/ai/ai-photo-prompt.spec.ts`, 16 cas. Au plus cinq candidats (point 3) ; tout candidat qui chiffre une confiance est **écarté, non corrigé** (point 4), y compris quand le chiffre est glissé dans le nom ou dans ce qui contredit ; `photo_insuffisante` vide la liste même si le modèle l'a remplie ; un candidat sans nom ou sans appui est écarté ; les doublons aussi ; et quand plus rien n'est retenu, la réponse **redevient** `photo_insuffisante`. Une réponse illisible n'est pas une erreur du serveur : c'est une analyse sans résultat. La consigne elle-même est relue : elle ne contient aucun mot de terrain, aucune interpolation, et porte l'avertissement du point 9, qui ne promet rien.

**Le flux complet** — `src/ai/ai-photo-write.spec.ts`, 12 cas, contre une base et un disque factices. Le test **examine les octets réellement passés au fournisseur** et vérifie que la position GPS n'y est pas. Il vérifie aussi que le seul texte envoyé est celui du fichier de consigne, que la trace de ce qui est parti (empreinte de l'image **nettoyée**, taille, segments retirés) est écrite **avant** l'appel, qu'aucune requête ne touche `identification_proposals` ni le statut d'identification d'une observation, et que rien ne part quand l'accord a été retiré entre la demande et l'envoi, quand la vue n'est pas botanique, ou quand le fichier sur le disque ne correspond plus à l'empreinte déclarée.

**La frontière** — `src/ai/ai-whitelist.spec.ts`, étendu. L'identification par photo est la seule partie de la couche IA autorisée à lire des tables d'enquête, et le test borne cette autorisation : cinq tables nommément, et **aucun champ de terrain** — 23 colonnes interdites, de `local_name` à `caption` en passant par `latitude` —, `SELECT *` interdit, un seul chemin d'encodage d'image, et aucune écriture de décision.

**De bout en bout contre PostgreSQL** : un test qui parcourt toute l'échelle des refus — 503 sans clé, 403 pour un réviseur, 403 sans accord du répondant, 400 pour une vue « autre », 400 pour un transfert inachevé, 404 pour une photographie inconnue, 400 pour un corps incomplet, 429 sur chacune des deux bornes — et **s'arrête là**. Aucun cas ne mène à une analyse acceptée : une analyse acceptée partirait vers un fournisseur distant, et une recette ne doit jamais pouvoir dépenser d'argent. L'accord est posé par la **synchronisation**, comme sur le terrain, et le test vérifie que l'instantané rendu le contient, et qu'une observation dont la charge utile ne le mentionne pas reste à `false`. Les deux routes de console sont vérifiées comme celles de J10 : `404` hors administrateur, bornes refusées hors plage, et les quotas d'aide documentaire laissés intacts.

**Un défaut d'outillage trouvé et corrigé au passage** : le test J8 fabriquait son InChIKey en remplaçant chaque chiffre du suffixe aléatoire par un « Q », si bien qu'un suffixe entièrement numérique donnait `QQQQQQQQQQQQQQ`. La table `metabolites` n'étant pas vidée entre deux passages, deux recettes ont fini par se heurter sur `metabolites_inchikey_key` — ce qui s'est produit ce jour-là, après une dizaine de passages, et faisait échouer un test sans rapport avec J11. Le suffixe passe désormais par une empreinte dont les chiffres deviennent des lettres distinctes.

**Côté écran** : `src/app/core/models/ai-photo.model.spec.ts`, 15 cas sur les fonctions pures. L'écran ne propose la fonction que là où le serveur l'accepterait, dans le même ordre de refus ; la racine y est acceptée comme l'écorce, et les vues viennent du serveur plutôt que d'une liste en dur ; le consentement **n'y figure pas**, parce que sans lui le panneau n'existe pas — ce que le gabarit tient par un `@if (consent())` et non par un bouton grisé. Les messages d'erreur reprennent ceux que le serveur écrit en français et traduisent ses codes ; aucun ne laisse passer de détail technique.

**Résultats réels** : backend `npm run lint` sans avertissement, `npm run typecheck` sans erreur, `npm test` **223 tests (31 fichiers)**, `npm run test:e2e` **30 tests** contre PostgreSQL, `npm run build` réussi. Frontend : lint propre, `tsc --noEmit -p tsconfig.app.json` et `-p tsconfig.spec.json` tous deux à zéro erreur, `npm test` **180 tests (35 fichiers)**, build de production à 1,26 Mo / 247,98 kB, sans dépassement de budget.

**Ce qui n'est pas testé, et doit être dit** : aucun appel réel n'a été fait à un modèle multimodal. La fonction n'a donc jamais rendu une seule piste sur une vraie photographie de plante camerounaise. Tant que cette mesure n'a pas été faite, on sait que le serveur n'envoie que des pixels et n'accepte qu'une réponse conforme — on ne sait rien de la qualité des réponses, et l'ADR-0035 ne prétend rien à ce sujet.

## Quota de la couche IA (point 9 de l'ADR-0034) — 2026-12-12

**Ce que la mesure a corrigé dans la conception.** Le message de refus était d'abord construit en collant « (s) » au nom passé à `quotaError`, ce qui donnait « Limite de 2 demande d'aide documentaire(s) simultanée(s) atteinte. » — grammaticalement bancal dès que le nom fait plus d'un mot. Le nom porte désormais son propre pluriel (`demande(s) d'aide documentaire`), et le message de J7 reste identique au caractère près, ce qu'un test fige.

**Unitaire** : `src/ai/ai-quota.spec.ts` (9 cas) couvre le comptage commun aux extractions et aux synthèses, le verrou pris dans la transaction de l'appelant, les deux bornes, les messages exacts et le repli quand la ligne de réglages est absente — une ligne effacée ne lève pas la borne. `src/ai/ai-whitelist.spec.ts` relit en plus `ai-quota.service.ts` : le quota ne peut lire que `insilico_settings`, `ai_extractions`, `ai_syntheses` et `audit_events`.

**De bout en bout contre PostgreSQL**, un test dense qui mesure plutôt qu'il ne suppose :

1. **L'ordre réel est 503 avant 429.** Les deux `start()` vérifient qu'un fournisseur est configuré *avant* tout comptage. En recette, où les deux clés sont vides par construction, une demande s'arrête donc en 503 quelle que soit la borne. C'est mesuré et consigné dans le test, parce que le plan initial supposait l'inverse.
2. **Le 429 est atteint sans qu'aucun appel distant ne soit possible.** Une clé fictive est posée le temps des trois assertions de refus, puis remise à vide dans un `finally`. Le refus est levé dans la transaction, avant l'`INSERT`, avant le `setImmediate(drain)` et avant toute instanciation de fournisseur ; aucun planificateur ne draine la file de son côté. L'aperçu rejoué après coup vérifie que la recette a retrouvé son état, clés vides et aide indisponible.
3. **Les deux fonctions partagent bien un compteur** : une synthèse laissée en file fait refuser une extraction, avec le message `Limite de 1 demande(s) d'aide documentaire simultanée(s) atteinte.`, et la demande de synthèse reçoit le même refus. La borne par 24 heures refuse de son côté en citant sa propre valeur.
4. **Un refus n'écrit rien** : aucune ligne d'exécution après le 429.
5. **Les routes de console** : `GET /api/v1/tranquil/ai/settings` rend les deux bornes à l'administrateur et **404** au réviseur ; le `PATCH` refuse `{0, 20}`, `{1, 9999}`, `{21, 20}` et une propriété inconnue en `400`, enregistre `{2, 7}` et le relit identique, **laisse intacts les quotas d'analyses de J7** — même table, colonnes distinctes — et écrit exactement une entrée d'audit `ai_quota_updated`.
6. **Le champ `quota` est présent dans les deux aperçus**, avec ses quatre nombres.

**Trois défauts de mon implémentation trouvés par ces vérifications, et corrigés** : les deux specs d'écriture construisaient encore les services avec un seul argument, alors qu'ils prennent désormais `AiQuotaService` (4 erreurs de type, invisibles pour vitest qui ne vérifie pas les types) ; et `src/tranquil/tranquil.guard.spec.ts` ne fournissait pas ce service à son module de test (3 tests en échec). C'est le script `npm run typecheck`, ajouté le même jour, qui a rendu les quatre premières visibles.

**Côté écran** : le refus 429 n'était pas traité — il s'affichait « Action impossible : vérifiez la connexion au serveur », ce qui envoyait chercher la panne au mauvais endroit. Les messages de refus sont sortis du composant dans une fonction pure `assistanceErrorMessage`, testée sans monter la couche HTTP d'Angular. Deux codes reprennent désormais le message du serveur, parce que lui seul sait de quoi il parle : le 429, qui nomme la borne, et le **409**, qui venait d'être trouvé faux — il annonçait une extraction en cours pour une référence alors que le même code signale aussi une synthèse en cours pour la plante.

**Deux défauts d'affichage corrigés en même temps**, tous deux vérifiés avant d'être crus :

- la classe `caution` n'avait **aucune règle** dans la feuille de l'éditeur de littérature, et Angular encapsule les styles par composant : les quatre mises en garde de cet écran s'affichaient en gris, y compris celle du premier livrable que `design.md` décrivait déjà en ambre. La règle ajoutée porte deux sélecteurs, car `.row small` l'emportait sur `.caution` seule ; la cascade a été résolue sur la feuille **réellement compilée** par Angular, le CSSOM de jsdom ignorant la spécificité et ne pouvant donc pas servir d'arbitre ;
- le bouton « Proposer une synthèse » s'affichait alors que l'aperçu n'avait pas chargé, sans qu'on sache si la fonction est configurée. Le couple bouton/empêchement n'apparaît plus qu'une fois l'aperçu connu ; le titre et la phrase d'ouverture, eux, restent toujours à l'écran, comme `design.md` l'exige.

**Résultats réels** : backend `npm run lint` sans avertissement, `npm run typecheck` sans erreur, `npm test` **180 tests (28 fichiers)**, `npm run test:e2e` **29 tests** contre PostgreSQL, `npm run build` réussi. Frontend : lint propre, `tsc --noEmit -p tsconfig.app.json` et `-p tsconfig.spec.json` tous deux à zéro erreur, `npm test` **165 tests (34 fichiers)**, build de production à 1,26 Mo sans dépassement de budget.

**Piège d'outillage relevé** : `npx tsc --noEmit` sans `-p` au frontend sort 405 erreurs qui n'en sont pas — le `tsconfig.json` racine ne déclare pas les globales de vitest, donc chaque spec du dépôt se plaint de `describe` et `expect`. Les deux projets réels sont `tsconfig.app.json` et `tsconfig.spec.json` ; ce sont eux qu'il faut vérifier.

**Réglables depuis la console**, et non seulement par l'API : un bloc « Quotas d'aide documentaire » a été ajouté sous celui des quotas d'analyses, avec les mêmes éléments et un texte qui dit ce qui les sépare — l'un borne la dépense chez le fournisseur d'IA, l'autre protège le serveur de calcul. Cinq tests gardent ce qui compte : les deux jeux de bornes se chargent sans se confondre, enregistrer l'un n'écrit pas sur l'autre, l'écran retient ce que le serveur a réellement enregistré plutôt que ce qui a été demandé, un échec ne prétend pas avoir enregistré, et un « Enregistré. » resté affiché ne peut pas laisser croire à un enregistrement qui n'a pas eu lieu.

**Écart relevé et non corrigé** : le champ « Analyses par 24 heures » de J7 porte `max="200"` alors que son DTO accepte 500. L'écart est antérieur à J10 et n'a pas été touché ; le champ correspondant de l'IA porte bien `max="500"`, conforme à son DTO.

## Synthèses réelles par plante — 2026-12-12

Trois synthèses passées contre `claude-opus-5-5`, sur un schéma dédié `ethnovigil_synthese` créé et migré comme celui de la recette. Jamais sur la base de travail : valider une espèce et accepter des affirmations sont des décisions de réviseur, que je n'ai pas prises sur des données réelles. Les 21 affirmations semées sont celles que la série d'extractions du même jour a réellement produites (passe 4), acceptées pour que la synthèse ait de quoi partir — une synthèse jugée sur des énoncés inventés ne dirait rien de sa qualité.

| Espèce | Affirmations | Catégories semées | Sections | Écartées | Durée |
| --- | --- | --- | --- | --- | --- |
| *Azadirachta indica* | 6 | usage traditionnel, indication, interaction | 2 | 0 | 15,3 s |
| *Moringa oleifera* | 8 | indication, toxicité | 2 | 0 | 21,6 s |
| *Rauvolfia vomitoria* | 7 | indication, toxicité | 2 | 0 | 15,0 s |

**Le garde-fou du point 8 n'a rien eu à écarter** : les **17** passages cités par les six sections se retrouvent tous mot pour mot dans les énoncés validés (17/17), et aucune section n'a été rejetée. 8 626 caractères envoyés au total pour les trois appels.

**La prudence attendue est au rendez-vous.** Chaque section nomme le sujet de l'observation dans les termes des énoncés — « in vitro […] contre les souches 3D7 et DD2 », « chez des souris porteuses d'un cancer colorectal », « chez le poulet de chair » —, dit quand l'effet est attribué à une association plutôt qu'à la plante seule (« L'effet est attribué à l'association et non à la plante seule »), et laisse au conditionnel les conclusions des auteurs. Deux sections écrivent d'elles-mêmes que les affirmations fournies ne disent rien de la transposition à l'organisme, ni d'aucune observation chez l'humain.

**Aucune synthèse n'a produit les trois sections, et chaque absence s'explique.** Ni *Moringa* ni *Rauvolfia* n'avait d'affirmation d'usage traditionnel, donc aucune section d'usages rapportés n'a été écrite. Pour *Azadirachta*, les quatre interactions — des synergies antipaludiques mesurées in vitro — ont été rangées dans la section expérimentale et non dans les signaux de sécurité, ce qui est le classement juste : une synergie mesurée n'est pas un signal de sécurité. Remplir les trois sections dans ces conditions aurait voulu dire ajouter des faits.

**Ce que la mesure dit de la base plutôt que du modèle** : la section des usages rapportés n'apparaît que si des affirmations d'usage traditionnel ont été validées, et l'import bibliographique en produit peu, les articles ramenés étant de la pharmacologie expérimentale. La note de couverture produite par le serveur, qui nomme les catégories vides, est ce qui empêche de lire une synthèse comme un portrait de la plante.

**L'écran de revue a été vu en situation le même jour**, pour la première fois depuis le début de J10 : le serveur a été lancé sur ce schéma de mesure et la fiche plante ouverte dans un navigateur piloté, avec un compte réviseur réel. Ce qui a été relevé dans le DOM, et non seulement sur une image : la rubrique affiche le quota (« Vos demandes assistées : 0/1 en cours · 3/20 sur 24 h »), le compte rendu (« Synthèse à relire : 2 sections, à partir de 8 affirmations validées. Elle n'entrera dans aucun rapport avant d'être acceptée. »), la mention « Proposé par un modèle de langage (claude-opus-5-5) · à vérifier avant d'entrer dans un rapport », les titres des sections retenues, les passages cités sur fond ambre léger suivis de « énoncé validé », la note de couverture nommant les catégories vides, et les deux boutons de décision. **Les quatre mises en garde sont bien rendues en ambre** — couleur calculée `rgb(113, 77, 24)`, graisse 600 —, ce qui vérifie dans un vrai navigateur la correction de style décrite plus haut. **Aucune erreur de console.** Le contraste de cet ambre sur blanc est de 7,56:1, au-delà du seuil AAA.

**Non vérifié, et c'est la limite qui reste** : aucun pharmacologue n'a relu ces six sections. Le jugement rapporté ici est celui d'un lecteur attentif, pas d'un spécialiste du domaine.

**Un faux défaut écarté en cours de mesure** : le titre des sections apparaît absent quand on lit la colonne `sections` directement en base. C'est voulu — `readSections` le pose à la lecture depuis `SECTION_TITLES`, de sorte qu'un modèle ne choisisse jamais le titre d'une rubrique de rapport. Seuls la clé de section, le texte et les passages cités sont stockés.

## Second livrable de J10 : synthèse par plante — 2026-12-12

La synthèse organise des affirmations **déjà acceptées** par un réviseur. Elle n'a pas été exercée contre un vrai modèle : la recette force les clés à vide, par construction, et aucune plante de la base de travail n'a les trois affirmations acceptées que la synthèse exige. Ce qui a donc été vérifié est tout le reste — la liste blanche, le garde-fou, la décision du réviseur, la contrainte de base et l'entrée dans le rapport.

**Ce que la liste blanche garantit maintenant.** `ai-whitelist.spec.ts` relit `ai-synthesis.service.ts` et `ai-synthesis-review.service.ts` en plus du service d'extraction : une table hors de la liste autorisée fait échouer la suite. Sans cette extension, la garantie du point 3 n'aurait couvert que l'extraction, et la synthèse aurait pu envoyer n'importe quoi sans qu'un test le dise. Le même fichier vérifie que la production **ne peut pas** écrire `review_status` ni `reviewed_by`, ni toucher `documentary_assertions` : le point 10 cesse d'être une intention.

**Un défaut trouvé par ce test, dans le test lui-même.** Le premier motif écrit interdisait `review_status = 'accepted'` dans le service de production. Il échouait, à juste titre : la synthèse **lit** légitimement les sources et les relations acceptées. Le motif a été resserré sur l'écriture (`SET … review_status`), ce qui est l'interdit réel. Un garde-fou trop large aurait été désactivé tôt ou tard ; mieux vaut qu'il dise exactement ce qu'il protège.

**Le garde-fou du point 8 appliqué à une synthèse.** Le texte citable est fait des seuls énoncés validés. Les tests figent les cas qui comptent : une section qui cite un énoncé validé est retenue ; une section qui cite une phrase vraisemblable mais que personne n'a validée est écartée ; une section qui ne cite que la consigne ou un nom de molécule est écartée ; sur plusieurs passages, seuls les retrouvables sont conservés ; une section vide est admise sans compter comme écartée ; une section inconnue ou rendue deux fois est écartée ; les sections sont remises dans l'ordre du rapport.

**Ce que ce garde-fou ne fait pas, et qu'il serait trompeur de laisser croire.** Il exige qu'une section cite **au moins un** passage retrouvé dans les énoncés validés. Il ne vérifie ni que chaque phrase de la section soit couverte, ni que le passage cité porte sur ce que la phrase affirme. Une section peut donc mêler une citation exacte et une phrase qui va au-delà. Une vérification phrase par phrase a été écartée parce qu'elle réduirait la synthèse à une liste de citations. La validation humaine reste donc indispensable, et l'écran de revue affiche les passages cités sous chaque section pour que le réviseur puisse confronter l'un à l'autre.

**Trois sections, pas quatre.** Une rubrique « ce que les sources ne disent pas » a été envisagée et écartée : une section d'absences ne pouvant citer aucun passage, le garde-fou ne la protégerait pas. Les lacunes sont comptées par le serveur, catégorie par catégorie, et le test vérifie que les neuf catégories se répartissent entre couvertes et manquantes sans perte ni doublon.

**Vérifié de bout en bout contre PostgreSQL**, avec une synthèse posée à la main faute de clé : refus au collecteur sur la demande comme sur la décision, `400` sur un corps invalide et sur une décision inconnue, `503` sans clé, `404` sur une synthèse inconnue, `400` sur une synthèse déjà tranchée, une seule entrée d'audit `synthesis_accepted`, et surtout deux faits :

1. **La base refuse une décision sans auteur ni date.** Un `UPDATE` direct posant `review_status = 'accepted'` sans `reviewed_by` est rejeté par la contrainte `ai_syntheses_review_complete`. Une synthèse ne peut pas devenir acceptée par accident, même en contournant le service.
2. **Un rapport déjà produit n'est pas altéré** (point 14). Le rapport de version 2, produit avant l'acceptation, continue de rendre « Non réalisée : aucune synthèse validée par un réviseur » après elle ; la version 3, produite après, porte le texte de la synthèse, le nom du modèle et les catégories sans affirmation validée. La relecture d'un instantané de **format 1**, qui n'a pas le champ, est vérifiée sans base : le CSV et le PDF se rendent sans erreur et gardent le « non réalisée ».

**Un test existant mis à jour, non contourné** : la recette attendait `format: 'ethnovigil-rapport-1'`. L'instantané porte désormais une rubrique de plus, donc le format passe à `2` et le test le dit.

**Résultats réels** : backend `npm run lint` sans avertissement, `npm test` **170 tests (27 fichiers)** contre 133 avant, `npm run test:e2e` **28 tests** contre PostgreSQL, `npm run build` réussi. Frontend : lint, `tsc --noEmit` sans erreur hors fichiers de test, **155 tests (34 fichiers)** contre 148 avant, build de production réussi sans dépassement de budget.

**Faiblesse de l'outillage relevée en passant** : les fichiers `*.spec.ts` sont exclus de `tsconfig.build.json`, donc jamais vérifiés par le compilateur, et vitest ne vérifie pas les types. Un champ manquant dans la fabrique d'un test passait inaperçu. `npx tsc --noEmit -p tsconfig.json` les couvre et a trouvé quatre erreurs de type dans le travail du jour, toutes corrigées ; il restait **cinq erreurs préexistantes** dans `test/app.e2e-spec.ts`, sur les appels `.parse()` de supertest ; elles ont été corrigées le même jour en typant la réponse avec `Response` de supertest, et un script `npm run typecheck` rend la vérification reproductible.

**Non vérifié au moment de cette entrée** : la qualité des synthèses sur des appels réels, l'écran de revue en situation, et le quota par utilisateur du point 9. Les deux premiers points et le quota ont été traités le même jour ; voir les sections du 12 décembre 2026 sur le quota et sur les synthèses réelles, en tête de ce document. L'écran de revue reste, lui, non vu en situation.

## Série d'extractions réelles et réglage du prompt — 2026-12-12

Après la première extraction, une série a été passée sur **neuf espèces** du catalogue, chacune avec un résumé d'article obtenu par le connecteur et autorisé par la licence. Toujours sur le schéma de recette `ethnovigil_e2e`. Le but était de juger la qualité, pas de valider des affirmations : rien n'a été écrit dans la base de travail.

**Première passe, prompt d'origine** : 37 propositions, **0 écartée par le garde-fou du point 8**, 28 502 caractères envoyés, durées de 2,9 s à 20,2 s (médiane 16,7 s). Trente-et-un passages cités se retrouvent à l'identique dans le résumé envoyé ; les six autres ne diffèrent que par des espaces, et `containsPassage` les accepte. **Aucune reformulation, aucune citation inventée** sur 37 propositions.

**Ce que la série montre de bon** : aucune invention ; l'attribution est explicite (« Selon le résumé », « Les auteurs concluent ») ; les chiffres sont fidèles ; le modèle s'abstient quand le résumé est hors sujet (*Prunus africana* et *Voacanga africana* : zéro proposition, ce qui est la bonne réponse) ; et il distingue un usage rapporté d'un résultat expérimental.

**Trois confusions, régulières et non aléatoires** : un protocole d'extraction au méthanol rangé en `preparation` (qui désigne une préparation traditionnelle) ; des résultats sur cellules ou sur rongeur rangés en `therapeutic_indication` sans que le sujet soit nommé ; et, plus gênant, une activité larvicide contre *Anopheles* rangée en `toxicity` — lu vite, cela se retourne en « plante toxique ».

**Le réglage a demandé trois passes, dont deux fautives.** Les propositions sont comptées sur les mêmes couples espèce/source à chaque fois.

| Prompt | Propositions | Ce que la mesure a appris |
|---|---|---|
| d'origine | 37 | les trois confusions ci-dessus |
| + définition des catégories, périmètre « usage humain » | **2** | correction trop forte : sept espèces sur neuf tombent à zéro, dont des articles entièrement exploitables |
| périmètre remplacé par « nomme le sujet de l'étude » | 10 | les dix propositions sont justes, mais trois espèces restent à zéro |
| + `therapeutic_indication` élargie au modèle expérimental | 39 | réglage retenu |

La deuxième passe est l'enseignement principal. Exiger que tout concerne l'usage humain a supprimé des résultats pharmacologiques réels — *Carica papaya* sur cellules humaines de cancer colorectal, *Garcinia kola* chez le rat — parce que **les neuf catégories de `documentary_assertions` viennent de J4.2, écrites pour l'enquête de terrain, et aucune ne nomme une activité pharmacologique expérimentale**. Le modèle, privé de case, s'abstenait. La correction n'a pas été d'ajouter une catégorie, ce qui aurait changé un contrat public pour un besoin de formulation, mais de reconnaître que `evidenceNature` porte déjà la distinction : `therapeutic_indication` couvre l'effet recherché ou observé, et la nature de preuve dit chez qui.

**État du réglage retenu** : 39 propositions, 0 écartée, 31 passages exacts sur 39 (les 8 autres aux espaces près). Les trois confusions ont disparu : plus aucune `preparation` abusive, plus aucune activité contre un insecte rangée en toxicité, et chaque énoncé nomme son sujet (« Chez le poulet de chair », « sur des larves d'*Anopheles arabiensis* », « dans des cellules humaines »). La règle d'attribution produit des énoncés comme « le résumé attribue au traitement associant les alcaloïdes et le 5-fluorouracile, et non aux alcaloïdes seuls ».

**Ce qui reste imparfait, et qui ne se règle pas par le prompt :**

- Une activité larvicide se range désormais en `therapeutic_indication`, ce qui n'est pas juste non plus : le vocabulaire de J4.2 n'a pas de case pour elle. Elle n'est plus présentée comme une toxicité, et le sujet est nommé, donc le réviseur voit ce dont il s'agit. Une catégorie supplémentaire se discuterait, avec un ADR, si ce cas devenait fréquent.
- *Moringa oleifera* rend huit propositions tirées d'un article de zootechnie avicole. L'extraction est fidèle ; c'est la **source** qui n'a pas sa place dans une thèse de pharmacovigilance humaine. Le tri des sources appartient au réviseur, et l'écran de revue est fait pour ça.
- La qualité n'a été jugée que par l'assistant, sur neuf résumés. **Le regard d'un pharmacologue reste nécessaire**, et aucune de ces propositions n'a été acceptée : toutes sont restées `pending`, dans le schéma de recette.

**Nouveau test** : `src/ai/ai-extraction-prompt.spec.ts` (4 cas) lie le prompt au schéma — une catégorie ajoutée à `ASSERTION_CATEGORIES` sans définition dans le prompt fait échouer la suite — et fige les règles que ces mesures ont coûté à établir. Il ne juge pas la qualité des extractions, qui demande des appels réels et facturés.

**Résultats réels** : backend `npm run lint` sans avertissement, `npm test` **129 tests (24 fichiers)** puis **133 tests (25 fichiers)** avec le nouveau fichier, `npm run test:e2e` **28 tests** contre PostgreSQL, `npm run build` réussi.

**Instabilité e2e, non élucidée.** Un premier passage de `npm run test:e2e`, lancé immédiatement après `npm test`, a rendu « 1 failed | 27 passed » sans que le nom du test ait été capturé. **Cinq relances consécutives ont rendu 28 tests au vert**, dont quatre avec la sortie enregistrée sur disque. L'échec n'a pas été reproduit. C'est le second incident de ce genre le même jour, les deux fois sur un premier passage suivant une autre commande npm ; l'hypothèse d'un délai dépassé à froid n'est pas démontrée. Consigné plutôt que passé sous silence.

**Coût** : quatre séries de neuf appels réels, plus la première extraction, soit une quarantaine d'appels sur `claude-opus-5-5`. Non mesurable depuis l'application (point 15 de l'ADR-0034) ; il se lit dans la console du fournisseur.

## Première extraction documentaire réelle — 2026-12-12

Une clé `ANTHROPIC_API_KEY` a été posée dans le `.env` de la machine de développement. L'extraction a été passée sur le **schéma de recette** `ethnovigil_e2e`, jamais sur les données de travail : une espèce validée et une source acceptée y ont été semées, la source portant un vrai résumé d'article en accès ouvert sous `cc by`, obtenu par le connecteur lui-même.

- Article : « Complementary and Alternative Medicine-Induced Combined Hepatorenal Toxicity: A Case Report. » (2025, `cc by`, 1 366 caractères), *Alstonia boonei*.
- Exécution : statut `completed`, modèle `claude-opus-5-5`, version renvoyée `claude-opus-5-5`, identifiant de réponse conservé, **2 527 caractères envoyés**, **2 propositions, 0 écartée**, **12,9 secondes**.
- Les deux propositions sont entrées en `pending` (point 2 de l'ADR-0034), et **les deux passages cités se retrouvent mot pour mot dans le résumé envoyé** (point 8) — le garde-fou n'a donc rien eu à écarter, et n'a pas écarté à tort.
- Qualité, à dire d'œil sur deux propositions : les énoncés sont fidèles et conservent les nuances de l'article — l'hépatotoxicité est attribuée au produit et à ses trois plantes, pas à *Alstonia boonei* seule, et la mention « chez des modèles animaux » est préservée. En revanche la seconde proposition est rangée en `preparation` alors qu'elle énonce la composition d'un produit : la catégorie se discute, et c'est exactement ce qu'un réviseur corrige.
- Coût : non mesurable depuis l'application, le point 15 de l'ADR ayant écarté tout suivi des dépenses. Il se lit dans la console du fournisseur. Ordre de grandeur de l'entrée : 2 527 caractères.

**Défaut trouvé par cette mise en service, corrigé le jour même.** Poser la clé a suffi à faire échouer un test de bout en bout : la recette attendait `503` sur `POST /api/v1/ai/extractions` et recevait `404`, parce qu'elle **empruntait la clé du `.env` de la machine**. Un test aurait donc pu déclencher un appel distant réel et facturé. La recette force désormais `ANTHROPIC_API_KEY` et `OPENROUTER_API_KEY` à vide, comme elle force déjà l'URL de la base et le secret JWT, et `ai-whitelist.spec.ts` échoue si ces deux lignes disparaissent.

**Défaut trouvé en préparant cet appel.** `claim()` lisait `rows[0]` d'un `UPDATE … RETURNING` : sur une file vide, cela donne un tableau vide, toujours vrai, et `drain()` serait entré dans une boucle sans fin au premier passage à vide. Le bouchon de test rendait `[]`, ce que PostgreSQL ne fait jamais, de sorte que rien ne le montrait. Deux tests reproduisent désormais la vraie forme, file vide et file d'un élément. Les cinq traitements manuels du même piège dans `insilico/` et `toxicity/` passent par le même utilitaire : il ne reste plus un seul endroit où le motif soit recopié à la main.

**Résultats réels** : backend `npm run lint` sans avertissement, `npm test` **129 tests (24 fichiers)**, `npm run test:e2e` **28 tests** contre PostgreSQL, `npm run build` réussi.

**Instabilité non élucidée** : lors d'un passage de `npm test` lancé pendant un `nest build` concurrent, un fichier de test sur vingt-quatre a échoué sans que la sortie ait pu être capturée. Quatre relances, dont une volontairement sous charge concurrente, ont toutes rendu 128 tests au vert. L'échec n'a pas été reproduit ni identifié ; il est consigné ici plutôt que passé sous silence.

**Non vérifié** : l'écran d'aide documentaire n'a toujours pas été vu en situation, et la qualité des propositions n'est jugée que sur un article et deux propositions. Une mesure utile demanderait une dizaine d'extractions sur des résumés variés, et le regard d'un pharmacologue sur ce que le modèle propose.

## Vérification du premier livrable de J10 — 2026-12-12

L'ADR-0034 subordonne la synthèse par plante à la vérification de l'extraction. Faute de clé d'API, la vérification a porté sur ce qui ne dépend pas d'un appel au modèle : ce que l'import ramène réellement, et ce que le serveur fait du résumé.

**Mesure réelle de l'import Europe PMC.** Le connecteur a été exercé hors serveur contre l'API publique, sur dix espèces du catalogue tirées de la base de travail (script de recette jeté, aucune écriture) : **31 résumés conservés sur 80 références, soit 39 %**. Les motifs de refus se répartissent en 36 « article non en accès ouvert ; licence non indiquée », 11 « article non en accès ouvert » (licence libre mais article fermé) et 2 « aucun résumé fourni ». L'import seul alimente donc deux références sur cinq, ce qui rend J10 utilisable sans saisie manuelle systématique.

**Quatre défauts trouvés par cette mesure, tous corrigés :**

1. *Motif de refus trompeur.* Un article sous `cc by` mais fermé affichait « résumé non conservé (licence « cc by ») », laissant croire à une erreur. Le motif nomme désormais la cause réelle, et les deux causes quand les deux manquent. Onze références sur quatre-vingts étaient dans ce cas.
2. *Balisage conservé dans les titres et les résumés.* Europe PMC renvoie « &lt;i&gt;Acacia senegal&lt;/i&gt; » et « <i>In Vitro</i> », parfois dans la même réponse. Le réviseur lisait ce balisage, et surtout le modèle le recevait : un passage cité sans balisage ne se retrouve pas dans le texte envoyé, et le garde-fou du point 8 de l'ADR-0034 aurait écarté des propositions correctes. `cleanScientificText` retire la mise en forme et décode les entités, sans changer un mot ; appliqué aux titres des trois connecteurs bibliographiques et au résumé conservé.
3. *Un délai dépassé faisait perdre l'espèce entière.* L'exception traversait la boucle de reprise de `ProviderHttpService`, qui ne réessayait que sur certains codes HTTP. Depuis que l'import demande les résumés, les réponses sont plus lourdes : le cas s'est produit sur une espèce parmi huit. Un délai dépassé ou une coupure réseau se réessaient désormais comme un 503.
4. *Faux succès à l'enregistrement d'un résumé.* `PUT /api/v1/species/sources/:id/abstract` répondait `200` pour une source inexistante, et renvoyait `length: 1` au lieu de la longueur du texte. Cause : `DataSource.query` rend les lignes pour un `SELECT` ou un `INSERT … RETURNING`, mais la paire `[lignes, nombre]` pour un `UPDATE … RETURNING` — les quatre formes ont été relevées côte à côte contre PostgreSQL 18. `result[0]` était donc un tableau, toujours vrai même vide, de sorte que le `404` ne se déclenchait jamais. Le réviseur voyait « Résumé enregistré » sans que rien ne le soit. Le même motif existait sur trois autres routes de revue (image, affirmation, source) et sur cinq routes de pause ou reprise de travaux, où une opération sans effet passait pour un succès : neuf emplacements en tout, désormais lus par `src/database/returning.ts`.

**Nouveaux tests** : `src/database/returning.spec.ts` (7 cas, les quatre formes de résultat figées), `src/species/connectors/scientific-text.spec.ts` (11 cas, dont « p &lt; 0.05 » qui ne doit pas être pris pour une balise), `authorized-abstract.spec.ts` (+4 cas sur les motifs et le nettoyage), `provider-http.service.spec.ts` (+3 cas sur la reprise), et dans `test/app.e2e-spec.ts` la saisie du résumé de bout en bout : refus au collecteur, borne de 20 000 caractères, `404` sur source inconnue, longueur réellement enregistrée, droits conservés d'un enregistrement à l'autre, deux entrées d'audit.

**Résultats réels** : backend `npm run lint` sans avertissement, `npm test` **126 tests (24 fichiers)**, `npm run test:e2e` **28 tests** contre PostgreSQL, `npm run build` réussi. Frontend inchangé.

**Non vérifié** : aucun appel au modèle n'a encore été passé, faute de clé — la qualité des propositions, le coût et la durée d'une extraction restent inconnus. L'écran d'aide documentaire n'a pas été vu en situation : la base de travail ne contient aucune espèce validée ni source acceptée, et valider une espèce est une décision de réviseur qui n'est pas celle de l'assistant.

## Photo de profil et comptes créés en ligne de commande — 2026-12-12

- Régression prouvée avant correction : avec `src/users/profiles.service.ts` remis à son état d'origine, le nouveau cas de bout en bout échoue sur `expected 400, got 500`, et le journal montre `GET /api/v1/users/me/profile/photo failed with 500`. Avec le correctif, il passe.
- Nouveaux tests : `src/users/profile-photo.spec.ts` (3 cas — création de la ligne `user_profiles` manquante et écriture réelle du fichier, ligne déjà présente, refus 401 d'un compte inconnu ou désactivé sans écrire de fichier), `src/users/display-name.spec.ts` (6 cas sur la déduction du prénom et du nom, dont le nom en un seul mot et la longueur des colonnes), `ethnovigil_frontend/src/app/features/profile/profile-photo-labels.spec.ts` (6 cas, dont l'absence de code de statut et d'adresse technique dans les messages affichés), et un cas de régression dans `test/app.e2e-spec.ts` sur un compte administrateur semé sans ligne de profil.
- Backend : `npm run lint` réussi ; `npm test` 101 tests (22 fichiers) ; `npm run test:e2e` 28 tests contre PostgreSQL, schéma `ethnovigil_e2e` ; `npm run build` réussi.
- Frontend : `npm run lint` réussi ; `npm test` 148 tests (34 fichiers) ; `npm run build` réussi.
- La fonction de message d'erreur n'importe pas `HttpErrorResponse` et lit `status` par typage structurel : importer `@angular/common/http` dans un test tire `PlatformLocation`, que le compilateur de test refuse de compiler à la volée. Même contrainte que `ai-assistance-labels.ts`.
- Non vérifié : aucun envoi réel depuis un navigateur ni depuis un appareil Android ; le chemin `<input type="file" capture="user">` vers l'appareil photo Android ; les droits d'écriture du dossier `profiles/` sous le `MEDIA_STORAGE_PATH` de production.

## Profil distinct de l’édition — 2026-10-31

- `npm run lint` : réussi.
- `npm test -- --watch=false` : 23 tests réussis.
- `npm run build` : réussi pour les routes `/profile` et `/profile/edit`.
- `npm run android:build` : réussi; APK debug de 18 381 122 octets, SHA-256 `2DEBCCFE1D581791AEB578DC0793000602FE688E29E24A2FD6942C2DF6D308C6`.
- Aucun test, installation ou changement de données sur téléphone n’a été effectué; la recette visuelle reste manuelle.

## Recette automatisée J4.1 — 2026-10-30

- Backend : lint et build réussis; 12 tests unitaires réussis.
- Frontend : lint et build réussis; 23 tests réussis.
- API E2E : 13 scénarios réussis sur le schéma isolé `ethnovigil_e2e`, dont import candidat, refus collecteur, revue motivée, création en brouillon et bibliographie encore `pending`.
- Migration `ScientificCatalog1761825600000` appliquée avec succès sur PostgreSQL, sans suppression de données.
- Le lancement du pilote réel s’est arrêté avant tout import avec `An active administrator is required`. C’est un garde-fou attendu : aucune identité technique ou élévation de rôle n’a été inventée.
- `npm run android:build` réussi : APK debug de 18 381 045 octets, SHA-256 `9C95257E485DA367685D45E2FC20E20C8B8877E10132E7CAE747C2C23FECCDF6`.
- Aucun test ni installation sur téléphone n’a été exécuté pour cette livraison, conformément à la demande de recette manuelle.

## Stratégie

La pyramide comprend des tests unitaires frontend/backend, un test E2E HTTP du backend, les linters, les builds de production et un build Android debug. Les tests du jalon 2 ciblent la migration additive, les relations, les transactions IndexedDB, les médias, les coordonnées et le schéma SQLite.

## Commandes

```powershell
npm run lint
npm test
npm run build
npm --prefix ethnovigil_frontend audit --omit=dev
npm --prefix ethnovigil_backend audit --omit=dev
npm --prefix ethnovigil_frontend audit
npm --prefix ethnovigil_backend audit
npm run android:setup-jdk
npm run android:build
```

## Couverture automatisée

- Frontend : création, modification, recherche et rejet d’un doublon d’enquête; plusieurs observations et compteur parent; usages, source, GPS et Blob photo; migration v1 vers v2 sans suppression du store historique; statistiques réelles; validation GPS manuelle; présence des tables, clés étrangères et index des migrations SQLite; création du composant racine.
- Backend unitaire : réponse du service de santé et validation des variables réseau.
- Backend E2E : `GET /api/health` et absence de chaîne de requête dans une réponse 404.
- Lint : sources Angular/templates et sources/tests NestJS.
- Build : bundles Angular production et compilation TypeScript NestJS.

## Résultats du jalon 2 — 26 octobre 2026

Cette section doit être mise à jour uniquement avec les commandes réellement terminées. L’environnement utilisé est Windows, Node.js 22.22.0, npm 10.9.4, Android SDK 36. Le JDK Android est le Temurin 21 local téléchargé avec vérification SHA-256 par `scripts/setup-jdk21.ps1`.

- `npm run lint` : réussi pour Angular/templates et NestJS.
- `npm test` : réussi — frontend 9 tests, backend unitaire 8 tests, backend E2E 2 tests.
- `npm run build` : réussi pour les bundles Angular de production et NestJS.
- API compilée lancée sur `127.0.0.1:3101` : `GET /api/health` a répondu 200 avec l’origine CORS attendue.
- audits runtime (`--omit=dev`) : 0 vulnérabilité frontend et 0 backend.
- audits complets : 0 vulnérabilité backend; 5 alertes frontend uniquement dans l’outillage de développement (4 modérées, 1 haute), via `undici`/`@angular/build` et `uuid`/`xcode`/`@capacitor/cli`. Les corrections proposées par npm imposent des changements de version incompatibles; aucun `audit fix --force` n’a été appliqué.
- `npm run android:setup-jdk` : réussi, Temurin 21.0.12.1 installé dans `.tools/jdk-21` après vérification SHA-256.
- `npm run android:build` : réussi avec Gradle 8.14.3, Capacitor 8.5.3, `compileSdk/targetSdk 36`, `minSdk 24` et les quatre plugins SQLite/Camera/Filesystem/Geolocation. APK debug final généré (18 113 330 octets; SHA-256 `E5F1E4A8CAF0C9477973C4AE5717234F3484685B647B1CC06FC6BC3D0212A5B1`).

Le build Android signale l’avertissement Gradle généré par Capacitor sur `flatDir`, des opérations Java non vérifiées dans le plugin SQLite et l’impossibilité de retirer les symboles de certaines bibliothèques natives dont `libsqlcipher.so`; ces avertissements n’ont pas empêché l’assemblage debug.

## Recette finale du jalon 2 — 27 octobre 2026

- `npm run lint` : réussi pour Angular/templates et NestJS.
- `npm test` : réussi — frontend 14 tests, backend unitaire 8 tests, backend E2E 2 tests.
- `npm run build` : réussi pour Angular et NestJS.
- `npm run android:build` : réussi; APK `ethnovigil-jalon2-recette.apk` de 18 357 903 octets, SHA-256 `DB795B5019DB77DE522DD74BE602AD7A75E78453A4BC4B9CDD2F46D693DF2834`.
- IndexedDB : deux photos et leurs blobs restent lisibles après fermeture et réouverture du repository; les relations GPS et les observations restent couvertes.
- SQLite Android réel : SQLCipher, migrations et ouverture ont réussi. Après installation par mise à jour, création hors ligne, ajout caméra/galerie et capture GPS, puis arrêt forcé et redémarrage toujours hors ligne, la base contenait 2 enquêtes, 2 observations, 3 photos actives, 2 localisations et 3 liens photo valides. Les 3 fichiers privés correspondants étaient présents; aucune donnée antérieure n’a été effacée.
- Deux défauts SQLite Android ont été reproduits et corrigés : transactions `run()` imbriquées, puis `INSERT OR REPLACE` incompatible avec une photo référencée par `ON DELETE RESTRICT`.
- La création hors ligne, la caméra, la galerie, le GPS réel, plusieurs photos et la persistance après redémarrage ont été exercés sur le téléphone physique avec le dernier APK de recette. La modification finale demandée après ce redémarrage et l’incrément de révision associé n’ont pas été observés. La consultation visuelle explicite des deux miniatures et de leur plein écran après redémarrage n’a pas non plus été confirmée, même si les métadonnées, relations et fichiers ont été relus.

## Procédures manuelles recommandées

### Navigateur

1. Créer une enquête, deux observations et un usage; fermer puis rouvrir le navigateur et vérifier toutes les relations.
2. Modifier une enquête et une observation, puis rechercher par code, titre, enquêteur et lieu.
3. Ajouter, consulter puis supprimer une photo et vérifier sa disparition après rechargement.
4. Capturer une position si le navigateur l’autorise puis tester une saisie manuelle invalide et valide.
4. Arrêter le backend : la création/modification doit rester disponible et l’API apparaître indisponible.
5. Avec l’application déjà chargée, passer le navigateur hors ligne et refaire les étapes locales.
6. Fermer tous les onglets, rester hors ligne et tester un démarrage à froid; noter que ce scénario web n’est pas garanti sans service worker.

### Android réel

1. Installer `ethnovigil_frontend/android/app/build/outputs/apk/debug/ethnovigil-jalon2-recette.apk` avec `adb install -r` afin de préserver les données, puis vérifier l’ouverture de la base SQLCipher.
2. Démarrer en mode avion, créer/modifier/rechercher, prendre plusieurs photos, capturer le GPS, puis forcer l’arrêt et redémarrer.
3. Migrer une installation contenant un brouillon 1/1.5 et vérifier l’enquête importée ainsi que la conservation de l’ancienne donnée.
4. Refuser puis accorder séparément les permissions caméra et GPS; tester stockage presque plein et arrêt pendant une photo.
5. Vérifier qu’aucun trafic HTTP clair n’est permis et que l’app n’entre pas dans une sauvegarde système.

## Clôture du jalon 2

Le jalon 2 est techniquement clôturé avec une réserve de recette manuelle : persistance des enquêtes, observations, photographies et coordonnées GPS démontrée sur Android hors ligne après redémarrage; automatisation, builds et intégrité relationnelle validés. Restent à confirmer lors d’une prochaine session appareil la dernière modification d’observation avec incrément de révision, ainsi que l’affichage plein écran des deux photos après redémarrage.

## Non vérifié

Un build APK ne constitue pas un test sur appareil. La résistance à la suppression de données par le système, aux quotas, à un disque plein, à un arrêt pendant une transaction et à une migration future doit encore être validée. Aucun test de charge, accessibilité automatisée ou sécurité dynamique n’est actuellement configuré.

## Résultats J3.1 — 27 octobre 2026

- PostgreSQL 17 a démarré avec Docker Compose sur `127.0.0.1:5433`; le contrôle de santé du conteneur est positif.
- La migration initiale a été appliquée, annulée, puis réappliquée avec succès sur cette base locale de test.
- La commande contrôlée de création d’utilisateur a créé un administrateur de test sans journaliser son mot de passe.
- `npm run lint` : réussi pour Angular/templates et NestJS.
- `npm test` : réussi — frontend 14 tests, backend unitaire 11 tests, backend E2E PostgreSQL 5 tests.
- Les E2E couvrent santé publique, erreurs épurées, authentification requise, rejet des identifiants invalides, jeton valide, isolation entre collecteurs, rejet des propriétés inconnues, création/lecture d’enquête, conflit de révision et observation relationnelle avec usage, source et GPS.
- `npm run build` : réussi pour Angular et NestJS.
- Audits runtime frontend et backend : 0 vulnérabilité.

Le transfert photo, le moteur de synchronisation, les tests de charge, le durcissement dynamique et la connexion depuis un téléphone ne font pas partie de J3.1.

## Résultats J3.2 — 27 octobre 2026

- `npm run lint` : réussi pour Angular/templates et NestJS.
- Frontend : 20 tests réussis dans 8 fichiers. Ils couvrent notamment l’outbox IndexedDB persistante, 10 observations hors ligne, l’écriture SQLite donnée + outbox dans une transaction, la normalisation usages/sources/GPS au pull, l’isolation des comptes, les tombstones, l’interruption réseau et l’expiration de session.
- Backend : 11 tests unitaires et 6 E2E réussis. Le scénario E2E synchronise une enquête et 10 observations, rejoue les mêmes UUID sans doublon, vérifie le pull et l’isolation, puis produit un conflit de révision et une suppression propagée.
- `npm run db:revert` puis `npm run db:migrate` : migration `OfflineSync1761543600000` annulée et réappliquée avec succès sur PostgreSQL local.
- `npm run build` : réussi pour Angular production et NestJS.
- Audits runtime frontend et backend : 0 vulnérabilité.
- `npm run android:build` : réussi après renommage du module client. APK debug de 18 106 003 octets, SHA-256 `9CC18D1F63C2E24D64268BE0BC1961F31609E0537CE97A7E4E1E95E6640CCE9A`.
- Le manifeste debug fusionné référence la configuration de confiance LAN et conserve `usesCleartextTraffic=false`. Cette confiance supplémentaire est absente du variant release.

L’APK est disponible sous `ethnovigil_frontend/android/app/build/outputs/apk/debug/app-debug.apk`. La procédure HTTPS LAN est décrite dans `backend-api.md`. Aucune observation réelle existante ne doit être utilisée pour cette recette.

### Reprise sur PostgreSQL natif — 29 octobre 2026

- Service Windows PostgreSQL 18 actif sur `127.0.0.1:5432`; version serveur vérifiée : 18.3.
- Base de recette `ethnovigil_recettes` : migrations `InitialSchema1761540000000` et `OfflineSync1761543600000` présentes; `npm run db:migrate` confirme qu’aucune migration n’est en attente.
- Les E2E ne forcent plus l’ancienne instance Docker `5433`. Ils migrent et nettoient uniquement le schéma `ethnovigil_e2e`, avec un garde-fou exécuté avant `TRUNCATE`.
- `npm run test:e2e` : 6 tests réussis sur PostgreSQL natif.
- Proxy LAN : certificat IP régénéré pour l’adresse DHCP courante, chaîne validée, `GET /api/health` a répondu 200 et le téléphone a établi une connexion HTTPS au port 3443.
- Un collecteur fictif de recette a été créé par `npm run user:create`; son secret aléatoire n’a pas été affiché et reste protégé localement par DPAPI.
- `npm run lint` : réussi pour Angular, templates et NestJS; frontend 21 tests réussis, backend 11 tests unitaires et 7 E2E réussis.
- `npm run build` et `npm run android:build` : réussis. APK debug de 18 106 003 octets, SHA-256 `9CC18D1F63C2E24D64268BE0BC1961F31609E0537CE97A7E4E1E95E6640CCE9A`.
- `adb install -r` : mise à jour réussie sur le SM-S9180 sans désinstallation; la date d’installation initiale du 27 octobre est conservée.

### Recette Android J3.2 — 29 octobre 2026

- Téléphone physique SM-S9180 : connexion avec un collecteur fictif, création entièrement hors ligne d’une enquête et de 10 observations, arrêt forcé puis réouverture toujours hors ligne; les données SQLCipher ont persisté.
- Premier push : l’enquête a été acceptée et les 10 observations rejetées sans mutation serveur. La trace ciblée et le test de contrat ont isolé la présence des clés locales `observationId` dans les objets imbriqués, interdites par les DTO réseau stricts.
- Après projection réseau corrigée et mise à jour APK par `adb install -r`, la relance manuelle a repris les mêmes UUID d’opération. PostgreSQL contient 1 enquête, 10 observations distinctes, 10 sources, 11 opérations acceptées, 0 rejetée et 11 changements.
- Une seconde synchronisation n’a modifié aucun compteur (`1 / 10 / 11 / 11`), preuve du rejeu idempotent. Un second client authentifié a tiré 11 changements avec 11 UUID distincts et `hasMore=false`.
- Aucun secret, contenu d’enquête, photo ou clé SQLCipher n’a été journalisé; aucune base n’a été supprimée ou réinitialisée.

J3.2 est clôturé. Les validations automatisées finales et le hash de l’APK sont consignés après leur dernière exécution dans ce document.

Validation finale : lint frontend/backend réussi; frontend 21/21, backend unitaire 11/11 et E2E 7/7; builds frontend, backend et Android réussis. APK debug : 18 125 060 octets, SHA-256 `657C856CA97DCCDDD3AEB3F7DD4A9D638B97449BFE30574CBE85FAC0C4CEC54A`.

## Résultats J3.3 — 30 octobre 2026

- Frontend : migration SQLite additive v3, compatibilité IndexedDB v4, états média persistants, sélection après synchronisation de l’observation, envoi métadonnées puis binaire, succès, reprise manuelle et interruption réseau sans expiration de session couverts. 23 tests réussissent.
- Backend : l’E2E enregistre une photo fictive, refuse un contenu dont la signature/intégrité ne correspond pas, accepte le contenu valide, rejoue sans doublon, retélécharge les mêmes octets, refuse un autre collecteur et supprime sans exposition publique. 8 E2E réussissent; 11 tests unitaires restent verts.
- Les routes bornent le contenu à 12 Mo. JPEG/PNG, taille et SHA-256 sont vérifiés avant le statut `uploaded`; l’écriture utilise un temporaire privé puis un renommage atomique.
- Sur le téléphone physique, trois photos fictives d’une même observation ont été transférées après reconnexion : trois UUID distincts, trois statuts `uploaded`, tailles et SHA-256 identiques entre fichiers privés et métadonnées. Un rejeu a conservé exactement trois lignes et le téléchargement authentifié a restitué les mêmes octets. La coupure a laissé les médias relançables; l’expiration observée provenait réellement du JWT de 900 secondes, et non d’une erreur réseau reclassée à tort.
- Le scénario volumétrique final de 10 photos réparties entre plusieurs observations reste une recette manuelle de charge; il ne bloque pas les garanties fonctionnelles et d’intégrité déjà couvertes automatiquement et sur appareil.
- Lint frontend/backend, builds frontend/backend et build Android réussissent. APK J3.3 installé par `adb install -r` sur le SM-S9180 : 18 126 329 octets, SHA-256 `5917FAEE6EE002440D6B40490F309D871BAD4DCD6121FBECB2F9CDA259F794B7`. Au premier démarrage, SQLCipher a appliqué la migration additive de la version 2 vers la version 3 sans réinitialisation.

## Validation automatisée J4.0 — 30 octobre 2026

- Migration PostgreSQL `IdentityProfiles1761811200000` appliquée sur la base existante sans suppression; un profil minimal est créé pour les comptes historiques.
- Backend : 12 tests unitaires réussissent, dont la limitation d’authentification; inscription téléphone E.164, rôle `collector`, refus générique du doublon, connexion historique par e-mail, profil isolé, photo privée, changement de mot de passe et audit sont validés par 9 scénarios E2E.
- Frontend : lint et build réussis; les 23 tests de non-régression restent verts. Les maquettes ont guidé les écrans sans reprendre leurs identités, accréditations ou statistiques fictives.
- Aucune vérification SMS, biométrie, récupération de compte ou accréditation n’est présentée comme opérationnelle.
- Build Android J4.0 réussi : APK debug de 18 377 516 octets, SHA-256 `97B7F7A6951E9A69C1434E6FED6546A43064E99318DD6111D715321875F8C2A8`. Installation par mise à jour réussie sur le SM-S9180, sans désinstallation. L’activité principale démarre sans erreur native, Capacitor ou SQLite; les routes Angular connexion et inscription affichent sur appareil leurs titres, téléphone, lien d’inscription, politique de confidentialité et avertissement de rôle collecteur.

## Validation automatisée J4.1–J4.3 — 30 octobre 2026

- Migration additive : tables accréditations, espèces, propositions d’identification et actifs dataset appliquées sans modifier les enquêtes existantes.
- Backend : justificatif privé et revue autorisée, permissions catalogue, proposition et décision humaine, photo dataset, déduplication SHA-256, split déterministe, manifeste et refus `503` de prédiction non disponible couverts par E2E.
- Frontend : catalogue avec recherche et cache hors ligne, formulaire d’accréditation, file de validation et indicateurs de préparation IA compilés; aucune espèce, accréditation ou prédiction fictive n’est préchargée.
- Validation finale : lint et build frontend/backend réussis; 23 tests frontend, 12 tests backend unitaires et 12 E2E PostgreSQL réussis. Les audits runtime frontend/backend signalent 0 vulnérabilité.
- Les migrations `Jalon4Science1761814800000` et `Jalon4SpeciesConstraints1761818400000` sont appliquées sans suppression. La seconde impose l’unicité insensible à la casse des noms scientifiques non retirés.
- `npm run android:build` : réussi. APK debug de 18 380 524 octets, SHA-256 `217F7F3FAB5A48553B35691E6C411E1A20647AA61A7EA34436E2AE33E196774D`.
- `adb install -r` : réussi sur le SM-S9180. Le démarrage conserve les données locales; l’accueil indique l’API disponible. Les écrans Plantes et Analyse s’affichent, présentent respectivement le référentiel vide sans contenu inventé et l’obligation d’authentification pour une décision scientifique.
- L’API finale redémarrée répond `200` sur `http://127.0.0.1:3000/api/health` et via le proxy téléphone `https://192.168.1.154:3443/api/health`.

## Référentiel extensible J4.1 — 31 octobre 2026

- Migration `ExtensibleScientificCatalog1761832800000` appliquée sur PostgreSQL existant sans suppression; testée aussi depuis un schéma E2E isolé.
- Pilote réel : 10 noms, 10 correspondances GBIF exactes, 10 identifiants iNaturalist, 0 erreur; candidats laissés `pending`.
- Médias : 18 candidats Wikimedia compatibles ont leurs auteur/licence/attribution/URL/miniature/métadonnées; aucun original téléchargé.
- Bibliographie : métadonnées Europe PMC/PubMed candidates uniquement, sans texte intégral ni inférence scientifique.
- Résilience : test unitaire du retry 429 puis succès, non-retry 403, checkpoint après chaque item, pause/reprise et empreinte idempotente implémentés.
- Capacité réelle isolée : 100, 1 000 et 10 000 lignes dans une table PostgreSQL temporaire; recherche à 10 000 en 10,35 ms, dernière page OFFSET en 54,65 ms. Voir `catalog-capacity-plan.md`.
- Contrats : recherche paginée et permissions import/paquets couvertes par E2E; cache sélectif IndexedDB et SQLite v4 additif.
- Les appels réels du pilote sont séparés des tests simulés. Aucune importation mondiale et aucun test appareil n’ont été exécutés.
- Résultat automatisé final : frontend 23/23, backend unitaire 14/14, backend E2E 14/14; lint frontend/backend et builds de production réussis.
- `npm run android:build` : réussi; APK debug de 18 381 122 octets, SHA-256 `FEA714ABC95F3DA579A26B745AC80F31EE5710DBA512E7A57551019FF1CADC70`. Il n’a pas été installé ni testé sur appareil dans cette recette.

## Navigation et session Android J4 — 30 octobre 2026

- Sans session, toutes les routes fonctionnelles redirigent vers `/auth/login`; une session encore valide redirige login/inscription vers `/dashboard`.
- Le profil est une page dédiée accessible depuis l’en-tête. La carte détaillée du profil et le formulaire de connexion secondaire ont été retirés respectivement du tableau de bord et de l’écran Synchronisation.
- Android conserve la session via `@aparajita/capacitor-secure-storage` 8.0.1; le mot de passe n’est jamais stocké. Le navigateur utilise seulement `sessionStorage`.
- Lint et compilation frontend réussis. Le build Android réussit et inclut le plugin de stockage sécurisé. APK : 18 380 891 octets, SHA-256 `E86D490C6CF08702CF0CD8C3F6BA7696C14CEE7E1C03C33A192E9846869B4EAE`.
- L’APK a été installé par `adb install -r` sur le SM-S9180 afin de préserver les données, sans être ouvert ni testé automatiquement. La vérification login → dashboard → redémarrage → profil reste à effectuer par l’utilisateur.

## Enrichissement scientifique J4.2 — 2 novembre 2026

- Backend unitaire : 20 tests réussis. Les propositions exactes/ambiguës, champs indisponibles, absence d’images générées, déduplication bibliographique et formats `Retry-After` sont couverts.
- Backend E2E : 16 scénarios réussis dans le schéma isolé. Le collecteur est refusé, la prévisualisation admin reste non destructive, l’acceptation reviewer est auditée et conserve le nombre d’images.
- Frontend : 28 tests réussis; lint et build de production réussis. La section existante d’administration affiche dashboard, lot pilote borné, progression, filtres et comparaison.
- Aucun connecteur réel, lot pilote J4.2, build Android ou test sur téléphone n’a été lancé pendant cette recette.

## Clôture J4 et jalon 5 — 17 novembre 2026

- Base de travail : sauvegardes `pg_dump` avant chaque migration (`.local/backups/`, ignoré par Git), puis migrations `ScientificEnrichment` et `AdverseManifestations` appliquées. Après migration : 3 enquêtes, 12 observations et 298 taxons intacts.
- Pilote J4.2 réel : 10 taxons, 0 erreur, 10 propositions `review_pending`, aucune décision automatique (voir `j4.2-pilot-report.md`).
- Backend unitaire : 24 tests réussis, dont les règles d’agrégat J5 (références, conservation pour client antérieur, ordre et verbatim).
- Backend E2E : 17 scénarios réussis. Le scénario J5 couvre la synchronisation de deux manifestations avec usage lié et produit concomitant, la conservation lors d’une mise à jour par un client antérieur à J5 (avec détachement du lien vers un usage retiré), quatre rejets explicites, l’effacement par liste vide et la création/lecture REST.
- Frontend : 41 tests réussis. Ils couvrent la persistance IndexedDB et le compteur, la lecture des fiches antérieures, les colonnes SQLite explicites, la migration v5 sans opération destructive, la projection réseau, la cohérence locale, le CSV (BOM, `;`, injection de formules, GPS, pseudonymes), le chiffrement (aller-retour, phrase erronée, altération, paramètres invalides), la validation stricte de la sauvegarde et le sélecteur à pastilles.
- `npm run lint`, `ng build` de production et audits runtime frontend/backend (0 vulnérabilité) réussis.
- Non vérifié sur appareil : saisie complète d’une manifestation, migration SQLCipher v4 → v5 sur le téléphone, écriture dans `Documents/EthnoVigil`, sélection d’un fichier `.evbackup` dans la WebView et restauration sur appareil vierge. Voir la recette du 19 novembre ci-dessous.

## Recette Android J5 — 19 novembre 2026

Appareil : SM-S9180 (Android 17), application installée le 27 octobre, dernière mise à jour le 1er novembre. Pilotage par le débogueur de la WebView debug (CDP via `adb forward`), adb en Wi-Fi après des coupures USB répétées, API par le proxy HTTPS LAN. Seules des données fictives ont été saisies, avec un compte collecteur dédié (+237600000519).

- Avant la mise à jour : copie de `ethnovigilSQLite.db` (chiffrée, hors dépôt) avec SHA-256 identique à l’appareil. Schéma v4 : 5 enquêtes, 14 observations, 14 sources, 2 localisations, 6 photos, 19 opérations `synced`.
- `adb install -r` de l’APK J5 : au premier démarrage, migration v4 → v5 appliquée, table `adverse_events` créée et mêmes comptes dans toutes les tables. Date d’installation initiale conservée.
- Connexion admin par e-mail saisi avec majuscules et espaces : réussie (correctif `normalizeIdentifier`). Le tableau de bord ne déborde plus (document 384 px pour une fenêtre de 384 px) et affiche le nom d’affichage. Connexion collecteur par numéro local `6 00 00 05 19` réussie.
- Saisie dans l’interface d’une observation avec un usage (Feuille, Décoction, Orale, dose renseignée) et deux manifestations. La première est liée à l’usage, de gravité légère, avec la conséquence « Arrêt de la plante ». La seconde a la conséquence « Aucune » et un médicament concomitant. Les lignes SQLCipher sont conformes, puis synchronisées automatiquement. PostgreSQL contient les 2 manifestations ordonnées, le lien vers l’usage, le produit concomitant et `{leaf}/{decoction}/{oral}`.
- Export des 5 CSV dans `Documents/EthnoVigil` (seulement les données du collecteur). Le fichier des manifestations commence par un BOM UTF-8, utilise CRLF et `;`, et s’ouvre dans Excel avec 28 colonnes, 3 lignes et des accents intacts.
- Sauvegarde chiffrée de 4 610 octets : enveloppe `format/version/createdAt/kdf/cipher/data`, sans aucun texte en clair. Restauration additive : 0 ajout, 2 fiches déjà présentes ignorées. Une phrase erronée est refusée sans modifier les données. Le fichier a été injecté dans l’input : le sélecteur natif Android n’a pas été piloté.
- Défaut trouvé puis corrigé : un rechargement de la WebView laissait la connexion SQLite native ouverte, `createConnection` échouait (« Connection ethnovigil already exists ») et l’application restait blanche. `openSqliteConnection` vérifie désormais la cohérence JS/natif avant l’ouverture. Après mise à jour, le rechargement redémarre normalement et les données sont intactes.
- Corrections mineures : le titre du formulaire d’observation affiche « Nouvelle observation », et les noms de fichiers exportés utilisent l’heure locale de l’appareil au lieu de l’heure UTC.
- Frontend : lint et 45 tests réussis, build Android réussi. Les fichiers exportés et la sauvegarde de recette ont été supprimés du téléphone après vérification.
- Non vérifié : sélection d’un `.evbackup` par le sélecteur de fichiers natif et restauration sur un appareil vierge. Reste aussi la valeur longue « Autres produits rapportés », tronquée dans son `ion-select`.

## Jalon J5.3, fiche terrain — 20 novembre 2026

Vérifications automatisées (lancées depuis un chemin `D:\…` : avec un chemin `d:\…` en minuscule, Vitest échoue à charger son exécuteur, sans rapport avec le code) :

- `npm run lint` : réussi, frontend et backend.
- Frontend `npm test -- --watch=false` : 13 fichiers, 56 tests réussis. Ils couvrent les tranches d’âge, la normalisation des fiches J5, la colonne SQLite `fiche_details`, la migration v6, l’export (tranche par défaut, âge réel et données sensibles sur option, un en-tête par cellule), et la restauration d’une sauvegarde de contenu version 1.
- Backend `npm test` : 7 fichiers, 28 tests réussis (règles de cohérence J5.3, conservation des valeurs pour un client J5).
- Backend `npm run test:e2e` (PostgreSQL) : 18 tests réussis. Au premier passage, lancé juste après les tests unitaires, deux tests sans rapport avec J5.3 (import scientifique et synchronisation de dix observations) avaient dépassé la limite de 5 s ; ils ont réussi au second passage. Le nouveau test couvre synchronisation, conservation pour un client J5, huit rejets de cohérence et l’unicité du numéro de fiche.
- `npm run build` : réussi, sans dépassement de budget après réduction des styles du formulaire.
- `npm run db:migrate` : migration `FieldSheet1763600000000` appliquée sur la base locale ; les deux manifestations J5 existantes ont reçu `body_systems` à partir de `body_system`.

Recette Android sur SM-S9180 (USB, API par le proxy HTTPS LAN, compte collecteur fictif, données fictives) :

- Avant mise à jour : copie de `ethnovigilSQLite.db` hors dépôt (225 280 octets, SHA-256 `A78DF66A…`).
- `adb install -r` : migration v5 → v6 appliquée au démarrage ; colonnes `fiche_details` présentes sur les quatre tables ; comptes conservés (6 enquêtes, 15 observations, 15 sources, 2 localisations, 6 photos, 2 manifestations, 21 opérations `synced`).
- Saisie par le formulaire réel : numéro de fiche, suggestion « Medumba », lieux de récolte, village, saison et mois ; macération à froid, voie rectale, mélange (plantes, miel et citron, souvent) ; systèmes Digestif et Hépatique, délai précoce, dose supérieure, 3 prises, 4 jours, âge réel 8 mois (tranche « Nourrisson » déduite et signalée), guérison sans séquelle ; informatrice tradipraticienne de 47 ans (tranche 45–49 déduite), plantes déconseillées chez la femme enceinte citées. « Non classé » n’est pas proposé en pastille ; le mois de grossesse reste masqué tant que la grossesse n’est pas « Oui ».
- Stockage local, puis synchronisation acceptée (outbox `synced`). PostgreSQL contient toutes les valeurs, avec `body_system = digestive` maintenu pour les clients J5.
- Réouverture de la fiche : toutes les valeurs sont restituées.
- Numéro de fiche en double (casse différente) : enregistrement refusé, retour à l’étape 1 et message sous le champ. Ce message ne s’affichait pas dans la première version, parce que l’erreur posée sur le contrôle était recalculée au changement d’étape ; corrigé, puis revérifié sur l’appareil.
- Export CSV par défaut : la tranche d’âge est présente ; l’âge réel, le sexe, la grossesse et l’allaitement sont absents ; colonne « Digestif | Hépatique ». Les fichiers ont été supprimés du téléphone après contrôle.

Non vérifié sur l’appareil : export avec âges réels et données sensibles (couvert par les tests), restauration d’une sauvegarde J5.2 (couverte par les tests). Limite d’affichage connue : le libellé long de la tranche d’âge est tronqué dans la liste déroulante fermée, comme « Autres produits rapportés » en J5.

## Clôture du jalon 5 — 20 novembre 2026

- Liste de localités modifiable par l’administrateur :
  - E2E PostgreSQL (19 tests réussis) : lecture par un collecteur, `401` sans session, `403` pour l’écriture par un collecteur et pour la liste complète par un réviseur, création, doublon `409` casse ignorée, nom vide `400`, désactivation et audit.
  - Frontend : 14 fichiers, 59 tests réussis, dont la liste de repli, le cache hors ligne et l’absence d’appel sans session.
- Téléphone SM-S9180 :
  - une localité ajoutée par l’administrateur apparaît dans les suggestions du formulaire d’enquête, puis disparaît après sa désactivation ;
  - le cache local est mis à jour.
- Écran d’administration (navigateur, 384 px, compte admin) :
  - lien « Gérer les localités » visible dans Plus ;
  - liste ordonnée, localité désactivée barrée ;
  - doublon refusé avec « Cette localité existe déjà. » ;
  - aucun débordement horizontal.
  - Défaut trouvé et corrigé : le formulaire d’ajout, sans `[formGroup]`, rechargeait la page.
  - Défaut toujours présent sur le téléphone : l’APK installé ce jour contient encore ce défaut. La correction n’y sera visible qu’avec la prochaine compilation.
- Restauration avec le sélecteur de fichiers natif d’Android (contrôle manuel resté ouvert en J5) :
  - sauvegarde créée sur le téléphone (1 enquête, 2 observations, contenu version 2) ;
  - le sélecteur s’ouvre par un vrai toucher et le fichier est choisi par l’utilisateur ;
  - déchiffrement et restauration additive réussis : 3 éléments déjà présents, rien d’écrasé ;
  - toucher le fichier depuis l’application « Mes fichiers » de Samsung affiche « aucune application ne peut ouvrir ce type de fichier ». Une indication est ajoutée à l’écran.
- Restauration sur appareil vierge :
  - application web, Chrome headless avec un profil neuf (IndexedDB vide), synchronisation bloquée pour ne rien télécharger du serveur ;
  - 1 enquête et 2 observations restaurées, avec numéro de fiche, mélange et tranche d’âge de l’informateur.
  - Un premier essai sans blocage avait d’abord téléchargé les fiches par la synchronisation : il ne testait donc pas un appareil vierge.
- Fichiers de sauvegarde et profils de navigateur de test supprimés après contrôle. La localité de test « Bamena » reste désactivée dans la base locale.
- La valeur longue d’un `ion-select` passe désormais à la ligne (style global), au lieu d’être tronquée.

## Jalon J6, statistiques descriptives — 20 et 21 novembre 2026

- `npm run lint` : réussi, frontend et backend.
- Frontend `npm test -- --watch=false` : 17 fichiers, 69 tests réussis. Ils couvrent :
  - les définitions de comptage (regroupement des textes, plante par nom scientifique présumé ou nom local, répondants, dénominateurs, choix multiples, « non classé ») ;
  - les filtres du § 21 ;
  - le calcul local « Mes fiches » ;
  - l’appel serveur avec les seuls filtres renseignés ;
  - les trois CSV ;
  - les nombres au format français.
- Backend `npm test` : 8 fichiers, 29 tests réussis, dont la copie serveur du module.
- Backend `npm run test:e2e` (PostgreSQL) : 20 tests réussis.
  - Le nouveau test vérifie `401` sans session, le périmètre `own`/`study` selon le rôle, et des totaux identiques aux comptages SQL (observations, manifestations, filtre « hépatique »). Il vérifie aussi les filtres par plante et par terme, et le refus `400` d’une valeur hors liste ou d’un paramètre inconnu.
  - Défaut trouvé et corrigé au passage : le test des localités n’était pas rejouable sur la base E2E conservée ; le nom ajouté est désormais unique à chaque passage.
- `npm run build` : réussi, sans dépassement de budget.
- Navigateur (Chrome headless, profil neuf, 384 et 320 px), avec un compte collecteur puis l’administrateur :
  - entrée « Ouvrir les statistiques » visible dans Analyse ;
  - collecteur : 1 enquête, 2 observations, 3 manifestations, 3 associations, sans sélecteur « Toute l’étude » ; le filtre « Hépatique » ramène à 1 observation et 1 manifestation ;
  - administrateur : les vues « Mes fiches » et « Toute l’étude » donnent les mêmes totaux (4 enquêtes, 14 observations), avec la tuile « Espèces validées » côté serveur ;
  - aucun débordement horizontal.
  - Défaut trouvé et corrigé : libellé « Toute l’étude » tronqué dans le sélecteur.
- Téléphone SM-S9180, serveur rendu injoignable (proxy arrêté) : l’écran calcule hors ligne les mêmes totaux que le navigateur, et le tableau des systèmes indique son dénominateur.
  - Défaut trouvé : pourcentages au format anglais (`66.7%`). Corrigé (`66,7 %`) et couvert par un test ; la correction n’a pas été revérifiée sur le téléphone.

## Jalon J6.1, normalisation assistée et doublons — 21 novembre 2026

- `npm run lint` : réussi, frontend et backend.
- Frontend `npm test -- --watch=false` : 19 fichiers, 78 tests réussis. Ils couvrent :
  - les exemples du § 9 proposés par la liste de départ ;
  - la comparaison sans casse, accents ni apostrophes ;
  - l’absence de proposition sous le seuil ou pour un terme désactivé ;
  - les identifiants uniques de la liste ;
  - la cohérence de la décision (pas de terme retenu sans acceptation ou correction) ;
  - le terme rapporté jamais modifié ;
  - les termes normalisés dans les statistiques et les doublons possibles ;
  - le dictionnaire embarqué hors ligne, remplacé par la liste du serveur.
- Backend `npm test` : 9 fichiers, 31 tests réussis, dont les copies serveur du moteur et des doublons.
- Backend `npm run test:e2e` (PostgreSQL) : 21 tests réussis. Le nouveau test couvre :
  - dictionnaire : liste de départ, `403` pour un collecteur, création avec synonymes nettoyés, doublon `409`, système invalide `400` ;
  - décision synchronisée, avec les rejets `inconsistent_normalization` et `unknown_normalized_term` ;
  - conservation de la décision pour un client antérieur ;
  - harmonisation par un réviseur (`403` pour un collecteur, terme corrigé, terme inconnu `400`, terme absent `404`) ;
  - publication dans le journal de synchronisation avec la nouvelle révision ;
  - tableau des termes normalisés et liste des doublons dans les statistiques.
- `npm run build` et `npm run android:build` : réussis.
- `npm run db:migrate` : migration `TermNormalization1763800000000` appliquée sur la base locale (40 termes de départ).
- Navigateur (Chrome headless, 384 px) :
  - enquêteur : « « mal au ventre » » donne la proposition « Douleur abdominale » (Digestif, à valider). Après acceptation, le système Digestif est proposé puis coché ; le terme rapporté reste inchangé. Rien n’est enregistré.
  - administrateur : le dictionnaire affiche les 40 termes ; l’entrée « Harmoniser les termes » est visible dans Analyse ; les termes de l’étude sont listés ; l’harmonisation de « le ventre brûle » (fictif) a retenu « Brûlures d’estomac » ;
  - aucun débordement.
  - Défauts trouvés et corrigés : espaces supprimés entre éléments (« Douleur abdominale(Digestif ») et guillemets en double sur l’écran du réviseur.
- Téléphone SM-S9180 :
  - après connexion, la synchronisation a reçu l’harmonisation du réviseur : statut « accepted », auteur réviseur, nouvelle révision. La fiche affiche « Retenu : Brûlures d’estomac · harmonisé par un réviseur ».
  - Serveur coupé : le dictionnaire en cache (40 termes) propose « Prurit (Cutané) » pour « ça gratte partout ». Rien n’est enregistré.

## Clôture du jalon 6 (J6.2, comparaison terrain/littérature) — 21 novembre 2026

- `npm run lint` : réussi, frontend et backend.
- Frontend `npm test -- --watch=false` : 19 fichiers, 79 tests réussis. Ils couvrent le filtre par terme normalisé, les compteurs « à normaliser » et « fiches à vérifier », et les colonnes de normalisation de l’export.
- Backend `npm test` : 10 fichiers, 33 tests réussis. Ils couvrent la comparaison (deux sources, terrain seul, littérature seule, affirmations sans terme, manifestations non normalisées) et les pistes (seuils, formulation sans « toxique »).
- Backend `npm run test:e2e` (PostgreSQL) : 22 tests réussis. Le nouveau test parcourt la chaîne complète :
  - affirmation refusée tant que la référence n’est pas acceptée ;
  - terme inconnu `400` ; collecteur `403` ;
  - validation de l’affirmation ;
  - deux fiches rattachées par nom présumé (casse différente) ;
  - comparaison : « Diarrhée » dans les deux sources, « Vomissements » terrain seul, « Jaunisse » littérature seule, références avec auteurs, année, DOI et page ;
  - pistes : cas sévère, association fréquente, terme non documenté.

  Le test J6.1 couvre en plus le conflit entre une harmonisation par un réviseur et une modification hors ligne : `revision_conflict`, sans rien écraser.
- `npm run build`, `npm run android:build` et `npm run db:migrate` (`LiteratureTerms1763900000000`) : réussis.
- Navigateur (Chrome headless, 384 px, administrateur), sur une espèce et une référence fictives créées puis supprimées :
  - acceptation de la référence, affirmation « Diarrhée » enregistrée puis validée depuis la fiche plante ;
  - espèce listée dans « Terrain et littérature » : « Documentées, non rapportées (1) » ;
  - tuiles « Fiches à vérifier » (1) et « Pistes à investiguer » (0) ;
  - aucun débordement.
  - Constat, antérieur à J6.2 : la fiche plante met 7 à 9 s à s’afficher, alors que l’API répond en environ 2 s. Une fois, en navigation interne, elle ne s’est pas affichée en 60 s ; elle s’est affichée en chargement direct de l’adresse. Cause non identifiée, à investiguer.
- Téléphone SM-S9180, avec l’APK final et le compte administrateur, déconnecté ensuite :
  - écran des localités : doublon refusé avec message, sans rechargement de la page ;
  - statistiques : pourcentages au format français (« 66,7 % ») et tuiles « Fiches à vérifier » et « Pistes à investiguer » ;
  - aucun débordement.

## Jalon J7, moteur phytochimique — 21 et 22 novembre 2026

- `npm run lint` : réussi, frontend et backend.
- Frontend `npm test -- --watch=false` : 20 fichiers, 82 tests réussis. Le nouveau fichier couvre :
  - le résumé d’une analyse, avec le nom trouvé, les structures écartées et l’indisponibilité de GBIF ;
  - la saisie manuelle ;
  - les messages de refus (quota, analyse déjà en cours, réseau).
- Backend `npm test` : 11 fichiers, 36 tests réussis. Ils couvrent :
  - les quotas simultanés et sur 24 heures ;
  - la forme canonique d’un DOI ;
  - le regroupement des relations par molécule (niveau le plus fort, avertissements internes masqués).
- Backend `npm run test:e2e` (PostgreSQL) : 23 tests réussis. Le nouveau test parcourt la chaîne J7 :
  - réglage des quotas : collecteur `403`, valeur hors bornes `400` ;
  - lancement : sans jeton `401`, espèce en brouillon `400`, champ inconnu `400`, quota atteint `429`, analyse déjà en file `409` ;
  - annulation : par un autre utilisateur `403`, par le demandeur, puis une seconde fois `409` ;
  - saisie manuelle : DOI ou niveau invalide `400`, DOI normalisé ;
  - visibilité des molécules à valider selon le rôle, revue par un collecteur `403`, lot vide `400` ;
  - acceptation : l’analyse passe à `completed`, avec audit ;
  - molécule présente dans le détail de l’espèce et dans le paquet catalogue.
- Programme de calcul, `python -m pytest` : 21 tests réussis, dont 5 sur PostgreSQL (schéma E2E, transaction annulée). Ils couvrent :
  - les 35 structures LOTUS réelles du ndolé : RDKit retrouve exactement l’InChIKey, la formule et la masse publiées ;
  - le rejet d’un squelette différent et le signalement d’une stéréochimie différente ;
  - la résolution GBIF *Vernonia amygdalina* → *Gymnanthemum amygdalinum* (réponses GBIF réelles) ;
  - le contrôle des MD5 et la lecture des fichiers au format Zenodo ;
  - l’analyse du ndolé : 48 relations « rapportées » en attente, idempotence et empreinte identique à la relance, aucun résultat sans les synonymes GBIF ;
  - le refus d’une espèce non validée ;
  - l’annulation sans résultat partiel ;
  - la saisie manuelle : quercétine, DOI vérifié, classe NPClassifier reprise de LOTUS, DOI inconnu refusé.
- Import réel de LOTUS 260413 (`lotus_import`) : MD5 vérifiés, 674 422 occurrences et 227 298 structures en 11 min 18 s.
- Worker réel (`--once`, schéma E2E) : saisie de la quercétine (CID 5280343), avec PubChem et doi.org en direct. Résultat : `awaiting_validation`, versions et empreinte archivées.
- Essai réel sur le ndolé, base de développement, GBIF en direct, dans une transaction annulée :
  - 18 noms recherchés ;
  - 48 occurrences, 35 structures, toutes valides, 48 relations ;
  - 4,7 s ;
  - empreinte `f82fe1ac…`.
- `npm run build`, `npm run android:build` et `npm run db:migrate` (`Phytochemistry1764000000000`) : réussis. L’APK contient `RDKit_minimal.js` et `RDKit_minimal.wasm`.
- Navigateur (Chrome headless, 384 px, administrateur), avec le worker en boucle :
  - sur une espèce fictive créée puis supprimée :
    - saisie manuelle de la quercétine, traitée par le worker en 4 à 8 s ;
    - carte dessinée par RDKit.js ;
    - acceptation groupée : « 1 molécule(s) acceptée(s) » ;
    - API bloquée : fiche et molécule affichées hors ligne, structure redessinée sur l’appareil ;
  - sur le ndolé, passé en « validée » le temps de l’essai puis remis en brouillon :
    - analyse lancée depuis l’interface et traitée en 9 s ;
    - 35 molécules à valider, dessinées ;
    - même empreinte que l’essai précédent ;
  - aucun débordement.
- Constat antérieur à J7, **corrigé le 13 décembre 2026** : pendant la recette, la fiche plante a mis 5 à 10 s à revenir. Mesurée seule, elle répond en 0,1 s (1,7 s au premier appel après redémarrage), et ses requêtes SQL prennent environ 200 ms au total. Le délai de 10 s du frontend affichait alors « Fiche indisponible ».
  - **Mesuré de nouveau le 13 décembre 2026**, pendant le tournage du guide vidéo, sur la base de démonstration : entre le clic sur une carte d'espèce et l'affichage du panneau de phytochimie, **9,4 s** ; les molécules suivent 0,4 s plus tard. La même fiche demandée directement à l'API revient en **24 à 35 ms** (475 ms au premier appel). Le temps n'est donc pas passé dans le serveur ni dans PostgreSQL, mais dans le navigateur. L'écran « Fiche indisponible » est apparu **par intermittence** dans les mêmes conditions — une fois sur trois environ, un rechargement suffisant à le faire disparaître.
  - **Cause établie puis corrigée**, le même jour : voir « Fiche d'espèce — l'écran d'échec disait le faux » plus bas. La lenteur du navigateur, elle, reste ouverte.
- Téléphone SM-S9180 (25 novembre 2026). APK J7 installé par `adb install -r`, sans perte de données. API par le proxy HTTPS local et `adb reverse`, compte administrateur déconnecté ensuite, adresse du serveur d’origine remise. Espèce et paquet fictifs créés puis supprimés, sur le serveur comme sur le téléphone :
  - fiche plante : rubrique affichée en 3,3 s, quotas lisibles ;
  - saisie manuelle de la quercétine depuis le téléphone, traitée par le worker en 5,6 s, structure dessinée par RDKit.js sur l’appareil ;
  - acceptation groupée : « 1 molécule acceptée » ;
  - hors ligne (tunnel coupé, application redémarrée) : fiche en 1,5 s, quercétine dessinée sur l’appareil, avec formule, famille, niveau de preuve et attribution ;
  - paquet catalogue téléchargé : « 1 taxon(s) enregistrés hors ligne, avec leurs molécules acceptées », molécule présente dans `ethnovigil-phytochemistry` ;
  - plante jamais ouverte en ligne, hors ligne : fiche résumée depuis le paquet, avec sa note, et molécule dessinée ;
  - ndolé (vue réviseur) : 35 molécules à valider, les 12 premières dessinées en 3,7 à 5 s, lancement refusé avec explication tant que l’espèce est en brouillon ;
  - aucun débordement (384 px).
- Défaut trouvé sur le téléphone, puis corrigé : en thème sombre, le WebView Android dessinait les cases à cocher natives non cochées en carrés gris foncé pleins, confondus avec des cases cochées. Un style explicite et commun est ajouté dans `global.scss` (case blanche à bord gris, verte avec coche une fois cochée, contour de focus). Il vaut aussi pour la base bibliographique et l’enrichissement. Vérifié sur le téléphone : case vide blanche, case cochée verte, compteur « 1/35 » puis « 0/35 », carte sélectionnée encadrée. Aucune décision n’a été enregistrée.

## Jalon J8, toxicologie prédictive — 25 novembre 2026

- `npm run lint` : réussi, frontend et backend.
- Frontend `npm test -- --watch=false` : 21 fichiers, 84 tests réussis. Le nouveau fichier couvre le nettoyage du nom de fichier déposé (seul le dernier segment est gardé, aucun chemin ne part vers le serveur) et les messages de refus.
- Backend `npm test` : 12 fichiers, 41 tests réussis. Ils couvrent le fichier de molécules à soumettre (échappement des virgules), l'empreinte du lot indépendante de l'ordre, le regroupement par molécule et le fait qu'une valeur absente reste nulle.
- Backend `npm run test:e2e` (PostgreSQL) : 24 tests réussis. Le nouveau test parcourt la chaîne J8 :
  - création du lot : sans jeton `401`, espèce en brouillon `400`, espèce sans molécule acceptée `400`, outil inconnu `400`, second lot `409` ;
  - fichier des molécules servi en `text/csv`, contenant la structure et l'InChIKey figés ;
  - dépôt : par un tiers `403`, extension refusée `400`, empreinte fausse `400`, puis dépôt réussi avec création du job `toxicity_import` ;
  - visibilité selon le rôle, revue par un collecteur `403`, lot vide `400` ;
  - acceptation : le lot passe à `completed`, avec audit par prédiction ;
  - valeurs conservées telles quelles : `1234 mg/kg` avec sa confiance, et un point sans confiance qui reste nul ;
  - lot terminé refusant un nouveau fichier `409`, puis nouveau lot possible.
- Serveur de calcul, `python -m pytest` : 35 tests réussis, dont 10 sur PostgreSQL. Les nouveaux couvrent :
  - la lecture de chaque famille de points (aiguë, organe, effets, cytochromes, voies) ;
  - une confiance absente qui reste nulle, et une probabilité hors bornes écartée ;
  - la classe de toxicité gardée comme libellé, jamais prise pour une dose ;
  - le rapprochement par structure recalculée : la même molécule écrite autrement est reconnue, une autre molécule ne l'est pas ;
  - les fichiers refusés plutôt que devinés (sans en-tête, colonnes manquantes, vide) ;
  - le séparateur point-virgule, la virgule décimale et les lignes de commentaire précédant l'en-tête ;
  - en base : import complet, fichier ne correspondant pas au lot, fichier illisible, fichier altéré ou absent (empreinte vérifiée), espèce non validée.
- `npm run build`, `npm run android:build` et `npm run db:migrate` (`Toxicity1764100000000`) : réussis.
- Navigateur (Chrome headless, 384 px, administrateur), avec le serveur de calcul en boucle, sur une espèce fictive créée puis supprimée :
  - lot créé avec 1 molécule acceptée ; liste servie avec structure, InChIKey et nom ;
  - fichier de résultats déposé depuis l'interface, lu par le serveur de calcul en 4,4 à 4,7 s ;
  - 6 prédictions affichées par famille, dans l'ordre : « LD50 1 234 mg/kg · confiance 67 % », « Predicted Toxicity Class 4 », « Hepatotoxicity Inactif · confiance 55 % », « Cytotoxicity Inactif · **confiance non fournie** », « Mutagenicity Actif », « CYP3A4 Actif » ;
  - la ligne d'une molécule absente du lot (éthanol) a été écartée et comptée ;
  - provenance affichée : « ProTox 3.0 (Charité Berlin) · version 3.0 · calculé le 25/11/2026 » ;
  - acceptation groupée, puis 6 prédictions validées ;
  - aucun débordement.
- Défauts trouvés pendant la recette, puis corrigés :
  - l'en-tête d'autorisation était étalé au lieu d'être complété, ce qui empêchait tout dépôt de fichier ;
  - la classe de toxicité était cherchée dans la colonne du résultat au lieu de celle du point étudié ;
  - le rapprochement échouait si l'outil renvoyait la structure écrite autrement : l'empreinte des structures soumises est maintenant recalculée ;
  - des noms de points étaient coupés en plein milieu dans le tableau, et la provenance était répétée à chaque famille.
- **Non vérifié** : le profil de lecture de ProTox 3.0 a été écrit d'après la FAQ publique du service, pas d'après un fichier réel. Le séparateur et la casse exacte des en-têtes ne sont pas documentés. La première utilisation réelle devra confirmer le format, et corriger `science/toxicity-profiles.json` si nécessaire.
- **Non vérifié** : test sur téléphone, reporté à J8.1 à la demande de l'utilisatrice. Le dépôt d'un fichier depuis Android passe par le sélecteur de fichiers du système et n'a pas encore été exercé.

## Mise en production sur le VPS cPanel — 28 novembre 2026

ADR-0028, `docs/deployment.md`. Deux temps : une recette complète en conteneur, puis le déploiement réel.

**Recette en conteneur AlmaLinux 8**, sous un compte sans root qui reproduit `yabain`. Le démon PM2 y est démarré par Node 20, comme celui de Tinguilin sur le VPS.
- `setup-ethnovigil-postgres.sh` : PostgreSQL 18.7 installé depuis conda-forge, sur `127.0.0.1:5433`. Le rejeu ne change rien et ne réaffiche pas le mot de passe.
- Backend : 15 migrations, `pg_trgm` 1.6, sauvegarde `pg_dump` 18 prise avant de migrer. L'API tourne sur Node 22.23.5 malgré le démon lancé par Node 20.
- Calcul et front : worker en ligne, site publié.
- Une connexion réseau sans mot de passe à la base est refusée.
- `pm2 kill` puis `pm2 resurrect` relancent les trois processus. Le second déploiement prend une nouvelle sauvegarde et répond « No migrations are pending ».

**Sur le VPS** (AlmaLinux 8, cPanel, shell `jailshell`, PostgreSQL du système en version 10, pas de `sudo`) :
- PostgreSQL 18 installé dans le compte. Backend en ligne : `https://api.ethnovigil.yaba-in.com/api/health` répond `200` à travers le proxy Apache.
- Worker en ligne, et site publié : `/` et `/tabs/dashboard` répondent `200`.
- Compte administrateur créé.
- LOTUS 260413 importé : MD5 conformes, 674 422 occurrences et 227 298 structures.
- En-têtes : CSP avec `'wasm-unsafe-eval'` et `connect-src` limité à l'API, HSTS, `X-Frame-Options: DENY`. Le `.wasm` est servi en `application/wasm`.
- CORS : l'origine du site est acceptée, une origine inconnue est refusée.
- Les ports 3020 (API) et 5433 (base) n'écoutent que sur `127.0.0.1`.

Écarts trouvés et corrigés pendant le déploiement :
- **PostgreSQL du système en version 10**, trop ancien pour les migrations : PostgreSQL 18 est installé dans le compte (ADR-0028, point 13).
- **Contrôle du worker par `kill -0`** : il échouait sous `jailshell`, car la session SSH ne voit pas les processus lancés par le démon PM2. Il passe désormais par `pm2 jlist`, testé sur cinq cas simulés.
- **Cache hérité** : le `.htaccess` du site principal de `public_html` impose `no-store` et `Expires 0` aux sous-dossiers. Le `.wasm` recevait donc deux `Cache-Control` contradictoires. Nos deux `.htaccess` annulent cet héritage (`Header unset`, `ExpiresActive Off`). Le correctif et sa contre-épreuve ont été vérifiés dans Apache 2.4.

**Recette de persistance** (même conteneur, le 28 novembre 2026). Des données témoins ont été déposées entre deux déploiements complets (backend, calcul, front) :
- conservés : une photo d'enquête et un fichier de résultats sous `MEDIA_STORAGE_PATH`, un fichier LOTUS, un compte en base, et un fichier posé à la main dans chacun des deux dépôts (les scripts n'utilisent plus `git clean`) ;
- `.env` : inchangé (même empreinte SHA-256), toujours en `600`, sauvegardé à chaque passage dans `~/backups/ethnovigil/env` (dossier en `700`). Sur 25 passages simulés, seules les 20 dernières copies sont gardées, et la dernière est identique à l'original ;
- journaux : ils sont dans `~/apps/ethnovigil-data/logs`, le dépôt n'a plus de dossier `logs/`. Hors Git, il ne reste que `.env`, `dist/`, `node_modules/` et les caches de compilation ;
- l'API tourne toujours sur Node 22.23.5 après sa suppression et son redémarrage par PM2 ;
- une branche piégée contenant un `.env` est refusée (code 1), et le `.env` de production reste intact.

**Politique de sécurité dans le navigateur** (28 novembre 2026). Sur le site publié, la console signalait un gestionnaire d'événement en ligne bloqué. Angular insérait les styles critiques et chargeait la feuille complète par `media="print" onload="this.media='all'"`. Bloqué par `script-src`, ce `onload` laissait la feuille réservée à l'impression, et la page s'affichait en Times New Roman. Les autres messages de la console venaient d'extensions du navigateur (`content.js`, `adblock-…`).
- Correction : `inlineCritical: false` dans la configuration de production.
- Vérification dans Chrome sans extension, avec la politique exacte du serveur, sur `/`, `/tabs/dashboard` et `/login` : aucune violation, aucune erreur, feuille de style appliquée à l'écran, police Inter chargée.
- Contre-épreuve avec l'ancien chargement : feuille réservée à l'impression, Times New Roman, une violation.

**Échec de tous les tests en local, résolu le 28 novembre 2026.** Depuis le 26 novembre, tous les fichiers de test échouaient avant de démarrer, au frontend (« Vitest failed to find the runner ») comme au serveur (« Cannot read properties of undefined (reading 'config') »). Le code n'y était pour rien. Sous Windows, quand le dossier courant commence par une lettre de lecteur en minuscule (`d:\`, ce que fournissent l'éditeur et Git Bash), Vite charge Vitest deux fois.
- Preuve : depuis `D:\`, 41/41 tests du serveur et 84/84 du frontend passent ; depuis `d:\`, 10 fichiers sur 12 échouent au serveur.
- Correction : `tools/run-with-upper-drive.mjs`, dans chaque dépôt, remet la lettre en majuscule avant de lancer Vitest ou Angular. `npm test` et `npm run test:e2e` passent par lui.
- Vérification : la commande racine `npm test`, lancée depuis `d:\`, passe entièrement : frontend 22 fichiers, serveur 41 tests, bout en bout 25 tests.

**Validation des fiches d'espèce (ADR-0029)** :
- un test de bout en bout couvre les droits (collecteur `403`, sans jeton `401`), les entrées refusées (statut inconnu, motif trop long, fiche inconnue), la validation, la décision rejouée sans nouvelle révision, la visibilité côté collecteur sans le motif, la remise en brouillon, le retrait et les trois événements d'audit ;
- cinq tests unitaires couvrent le bloc : décisions proposées selon l'état, motif et date affichés, motif nettoyé, motif trop long refusé sans appel, erreurs en français ;
- lint et build de production réussis.

**Logo officiel** (28 novembre 2026). Il est extrait de la planche fournie (variante en haut à gauche, environ 190 px), remis rond (la planche était étirée en largeur d'environ 12 %), et décliné en 30 fichiers. L'écran de connexion et l'écran d'inscription ont été contrôlés dans Chrome, avec la CSP de production : le logo est chargé, aucune erreur. Les icônes Android ont été simulées sous trois formes (rond, carré arrondi, goutte) : le disque reste entier. `npm run android:build` a réussi ; l'APK contient la nouvelle icône, les écrans de démarrage et le logo. Cet APK est antérieur à l'intercepteur de session : il faut le recompiler avant la recette sur téléphone.

**Photographies du catalogue et session expirée** (28 novembre 2026), deux défauts vus dans la console du site publié :
- Les photographies de référence, servies par Wikimedia Commons, étaient bloquées par `img-src`. Seuls `upload.wikimedia.org` et `thumb.wikimedia.org` sont désormais autorisés. Vérifié dans Chrome : deux images Wikimedia chargées, une image d'un autre site bloquée.
- Le jeton expirait au bout de 15 minutes. Seule la synchronisation réagissait au 401, et le profil, les accréditations et l'envoi de photo échouaient en silence. L'intercepteur `session-expiry` ferme désormais la session et renvoie à la connexion. Quatre tests unitaires le couvrent : 401 sur un écran en ligne ; connexion, inscription et synchronisation laissées à leur propre gestion ; autres erreurs, autres serveurs et session déjà fermée ignorés. La session passe à 12 heures (ADR-0028, point 14).
- Suite complète, lancée depuis `d:\` : frontend 93 tests, serveur 41, bout en bout 25. Lint et build de production réussis.

**Onglet Profil, menu ⋮ et adresse du serveur** (28 novembre 2026) :
- L'onglet « Plus » devient « Profil ». Ce que contenait « Plus » passe dans un menu ⋮ ouvert par `PopoverController`. Un `ion-popover` écrit directement dans le gabarit s'ouvrait vide dans cette application ; le contrôleur, avec un composant de menu dédié, rend correctement les entrées.
- Parcours vérifié dans Chrome, sur une version de développement avec une session factice d'administrateur : `/dashboard` → onglet Profil (`/profile`) → menu ⋮ → Synchronisation (`/sync`) → retour (`/profile`) → onglet Accueil (`/dashboard`), sans aucune erreur. Le menu montre ses cinq entrées, dont les deux réservées à l'administrateur. Une session factice incomplète (profil sans tous ses champs) faisait échouer le routeur, sur l'ancienne version comme sur la nouvelle : ce n'était pas lié aux changements.
- Le réglage « Serveur » n'existe plus qu'en version de développement. En production, une adresse enregistrée auparavant sur l'appareil est effacée (`resolveApiUrl`, trois tests).
- Suite frontend : 96 tests réussis. Lint et build de production réussis.

Non vérifié à ce stade : la connexion dans le navigateur, le dessin des structures et le traitement d'une analyse par le worker, la synchronisation de l'APK avec la production, le redémarrage réel du VPS.

## Jalon J8.1, rapports scientifiques par plante — 28 novembre 2026

ADR-0030. Données de test fictives, construites pour vérifier la forme du rapport.

- **Tests unitaires du serveur** (5) :
  - le terrain n'y figure qu'en effectifs, sans verbatim, ni alias, ni localité ;
  - une valeur ou une confiance absente reste « non renseignée » ;
  - un résultat clinique publié relève de la nature « expérimental » ;
  - le CSV porte le BOM, le séparateur `;`, les cinq natures et la mention « Non réalisé » pour le docking, avec les formules neutralisées ;
  - le PDF de 120 métabolites aux noms grecs fait plusieurs pages et embarque DejaVu Sans.
- **Test de bout en bout** (PostgreSQL) :
  - collecteur `403`, sans jeton `401`, fiche en brouillon `400`, fiche inconnue `404` ;
  - production en version 1, brouillon ;
  - PDF servi avec `ETag`, nom de fichier et empreinte conformes, CSV avec BOM et mention « Brouillon » ;
  - décision invalide `400` ;
  - validation par l'administrateur : même empreinte de données, nouvelle empreinte du PDF ;
  - seconde décision `409`, nouvelle production en version 2, liste ordonnée ;
  - audit : deux `report_generated`, un `report_validated`.
- **Examen visuel d'un PDF d'exemple** (43 métabolites, 5 prédictions), converti en images avec PyMuPDF : 6 pages avec pied de page et pagination. Corrigés pendant l'examen :
  - les pieds de page créaient chacun une page vide ;
  - le texte des encadrés était écrit deux fois ;
  - la date de validation s'affichait au format ISO ;
  - le rang, le statut taxonomique et les analyses étaient en anglais ;
  - la masse s'écrivait avec un point.

  Le texte extrait confirme la présence des lettres grecques, l'absence du verbatim et la mention « Non réalisé à ce stade ».
- **Rubrique de la fiche** : cinq tests unitaires (versions et statuts, production réservée aux fiches validées, production puis validation, erreurs en français, nom de fichier).
- **Suite complète** : frontend 101 tests, serveur 46, bout en bout 26. Lint et build de production réussis. Audit des dépendances d'exécution du serveur : aucune vulnérabilité.

Non vérifié à ce stade : la production d'un rapport en production, sur une plante validée avec ses métabolites et ses prédictions ; l'enregistrement du PDF sur Android.


## Dose au vocabulaire du terrain — 13 décembre 2026

**Frontend, `dose-units.spec.ts` (8 cas)** : l'ordre de la liste (les contenants du village avant le métrique,
« non précisée » en tête, « autre » en dernier), les libellés français, une fiche antérieure relue **sans**
quantité chiffrée ni unité devinée à partir du texte libre, la décimale conservée, une quantité hors bornes ou de
mauvais type écartée plutôt que tronquée, une unité inconnue ramenée à « non précisée » sans refuser la fiche, les
deux quantités retirées de l'écran toujours lues, et la même règle appliquée à la dose prise au moment de l'effet.

**Backend, `observation-aggregate.spec.ts` (2 cas ajoutés, 10 au total)** : un client qui n'envoie pas les
nouveaux champs n'efface pas la dose déjà enregistrée ; une valeur explicite l'écrase ; `null` l'efface ; un usage
inconnu démarre à « non précisée ».

**Recette de bout en bout** : la dose du terrain traverse la synchronisation — `administeredAmount: 1.5` et
`administeredUnit: 'bamboo-glass'` sont relus dans l'instantané serveur avec la formule « un verre bien rempli ».

Suites exécutées : backend lint, `typecheck`, **225 tests (31 fichiers)**, **30 de bout en bout** contre
PostgreSQL, build ; frontend lint, les deux `tsc` sans erreur, **188 tests (36 fichiers)**, build de production.
La migration `DoseUnits1764900000000` est appliquée à la base de travail.

**Vérifié dans un navigateur le 13 décembre 2026**, pendant le tournage du guide vidéo : la dose saisie à
l'écran — quantité `1`, unité « Verre en bambou », et la formule « un verre en bambou, le matin » — est arrivée
au serveur sous `administered_amount = 1`, `administered_unit = 'bamboo-glass'` et `administered_quantity`
inchangé, après un vrai passage par la synchronisation.

**Non vérifié** : l'écran n'a pas été ouvert sur un téléphone depuis ce changement, et la charge utile de
synchronisation n'est pas validée champ par champ (`@IsObject()`) — une unité hors liste n'est arrêtée que par la
contrainte `CHECK` de PostgreSQL, comme les autres listes fermées depuis J5.

## Découpage administratif en cascade — 13 décembre 2026

**Backend, `localities.service.spec.ts` (6 cas)** : l'ordre des niveaux et le parent attendu de chacun ; un lieu
rattaché au niveau juste au-dessus ; le refus d'un parent du mauvais niveau, d'un parent sur une région et d'un
parent inconnu ; un lieu **sans** parent accepté, parce qu'une enquête ne doit pas attendre une carte complète ;
le tri du plus large au plus fin ; un niveau inconnu relu comme localité plutôt que la ligne perdue.

**Frontend, `locality.service.spec.ts` (6 cas ajoutés)** : seuls les enfants du lieu choisi au-dessus sont
proposés ; la casse et les accents du niveau supérieur sont ignorés ; un niveau supérieur vide ou inconnu propose
tout plutôt que rien ; les lieux sans parent restent proposés ; le découpage est gardé pour le hors-ligne et seules
les localités alimentent la liste de noms ; une ligne sans niveau est lue comme une localité.

**Recette de bout en bout** : contre PostgreSQL, la liste commence par les dix régions, le Ndé est rattaché à
l'Ouest, ses quatre arrondissements sont là, un village se range sous un arrondissement, un arrondissement sous une
région est refusé (`400`), une région avec parent aussi, et le même nom est accepté à deux niveaux mais refusé deux
fois au même (`409`).

Suites exécutées : backend lint, `typecheck`, **231 tests (32 fichiers)**, **30 de bout en bout**, build ; frontend
lint, les deux `tsc` sans erreur, **194 tests (36 fichiers)**, build de production à 1,26 Mo / 248,15 kB. Les
migrations `DoseUnits1764900000000` et `AdministrativeAreas1765000000000` sont appliquées à la base de travail, et
le découpage y a été relu en SQL : 10 régions, 1 département, 4 arrondissements, 5 localités sans parent.

**Vérifié dans un navigateur le 13 décembre 2026**, pendant le tournage du guide vidéo. La cascade a été jouée
d'un bout à l'autre sans aucune frappe : « Ouest » puis « Ndé » puis « Bangangté » puis « Banekane », et
l'enquête est arrivée au serveur avec `region = 'Ouest'`, `department = 'Ndé'`, `subdivision = 'Bangangté'`,
`locality = 'Banekane'`. La console des lieux a servi à ajouter le **Haut-Nkam** comme département de l'Ouest,
relu en SQL avec le bon parent. Deux pièges rencontrés et corrigés, côté tournage et non côté application :
viser « Ouest » par un texte contenu attrape « Nord-Ouest », et une région sans département proposé retombe
volontairement sur la liste complète — comportement voulu, mais trompeur si l'on choisit mal la région.

**Non vérifié** : aucun des deux écrans n'a été ouvert sur un téléphone depuis ce changement.

## Guide vidéo des trois rôles — 13 décembre 2026

Quarante-huit mini-vidéos montrent, écran après écran, ce que fait chacun des quatre volets : **8 pour l'enquêteur,
5 pour le réviseur, 5 pour l'administrateur, 6 pour la science et l'IA**, en français puis en anglais. **2 378 secondes
en tout, soit quarante minutes** ; 32 Mo en `.webm` et 37 Mo en `.mp4`. Elles vivent dans
`docs/guide/videos/<volet>/<langue>/`, chaque dossier portant un `README.md` qui liste ses fichiers avec leur durée et
leur poids dans les deux formats.

**Elles parlent.** Chaque légende est dite par une voix de synthèse de Windows — Julie en français, Zira en anglais,
choisies après écoute par la responsable —, produite sur la machine de tournage : aucun texte ne part sur un service
distant et rien n'est facturé. La narration est synthétisée **avant** de filmer, et c'est elle qui donne le rythme :
une légende reste affichée le temps que sa phrase soit dite, plus un souffle, au lieu d'une durée devinée d'après la
longueur du texte. Chaque phrase note l'instant où elle apparaît, et le montage la repose exactement là dans la
bande-son. Les vidéos durent de ce fait environ moitié plus qu'en version muette.

**Méthode.** L'atelier de tournage est dans `tools/video-guide/` : un script par rôle décrit les étapes, et chaque
étape est enregistrée séparément par un navigateur piloté (Playwright, Chromium du cache local). Le profil du
navigateur est conservé d'une étape à l'autre, sans quoi le brouillon d'enquête — qui vit dans IndexedDB —
disparaîtrait entre deux vidéos. Les légendes, le badge du rôle, le curseur et le halo de clic sont dessinés dans la
page par un script injecté : rien n'est monté après coup, et aucune voix n'est enregistrée. Les vidéos sont
ré-encodées en VP9 à la fin de chaque prise, ce qui divise leur poids par dix sans perte visible (2 063 Ko → 192 Ko
sur la première).

**Données.** Le tournage se fait sur le schéma **`ethnovigil_demo`** d'une base locale, jamais sur la base de travail
ni sur celle de recette : les vingt-quatre migrations y ont été appliquées, puis le référentiel scientifique public y
a été recopié (298 espèces, 35 métabolites, 48 relations à valider, 5 manifestations), les colonnes nommant une
personne étant vidées. Trois comptes fictifs y ont été créés — Manuela Ndongo (collecteur), Michaella Kouamouo
(réviseur), Husein Menakam (administrateur) —, leur mot de passe passant par la variable `EVG_PASSWORD` : il n'entre
ni dans le dépôt ni dans une vidéo, et le bouton qui révèle le mot de passe n'est jamais actionné à l'écran. Les
fiches saisies à l'image sont inventées de bout en bout.

**Ce que le tournage a vérifié, en plus de produire les vidéos.** Les deux amendements du jour sont exercés à l'écran
et jusqu'en base : la **dose en contenants** (quantité 1, unité « Verre en bambou », champ libre « un verre en bambou,
le matin », arrivée serveur en `administered_unit = 'bamboo-glass'`) et la **cascade de lieux** (Ouest → Ndé →
Bangangté → Banekane sans aucune frappe, puis l'ajout du département du Haut-Nkam par la console). La synchronisation
de l'enquêteur dépose bien l'enquête et son observation sur le serveur ; l'écran d'harmonisation des termes montre les
regroupements et les propositions du dictionnaire ; le panneau de phytochimie annonce « À valider (35 molécules) ».

**Trois défauts trouvés pendant le tournage.**

- La fiche plante met **9,4 secondes** à afficher son panneau pendant une navigation chargée, pour une API mesurée à
  24-35 ms (475 ms au premier appel) : la requête ne part qu'après plusieurs secondes, le retard est donc côté
  navigateur. L'écran « Fiche indisponible » apparaît par intermittence dans les mêmes conditions, ce qui a fait
  échouer une campagne entière. Le constat est consigné au point 7 de `docs/project-status.md` ; le script de tournage
  recharge la page au bout de vingt secondes plutôt que d'abandonner.
- L'écran d'administration des lieux s'intitulait « Localités », mot qui ne correspond à rien de ce que la console
  permet ; il est devenu **« Lieux proposés »**.
- Un défaut de l'outil, pas de l'application, mais qui en dit long : viser « Ouest » par un texte simplement contenu
  attrape **« Nord-Ouest »**, et le Haut-Nkam a d'abord été rattaché à la mauvaise région. La ligne fautive a été
  supprimée en base et la vidéo retournée. C'est le même piège que la section précédente signale pour la saisie.

**Volet scientifique filmé en situation réelle — 13 décembre 2026.** Un quatrième dossier, `science/`,
montre ce que les trois premiers laissaient dehors : valider une fiche d'espèce, chercher les molécules,
trancher, puis l'aide documentaire et la synthèse. **Rien n'y est simulé**, et les traces en base le
prouvent : la fiche du goyavier est passée en `validated` avec le motif tapé à l'écran, signée et
horodatée ; l'analyse in silico a tourné dans le moteur Python et rendu **503 relations
molécule-espèce** sous le nom de l'espèce et ses synonymes GBIF ; six relations ont été acceptées par
les clics de la vidéo ; **deux appels réels** à `claude-opus-5-5` ont produit sept propositions
d'affirmations, **aucune écartée par le garde-fou du passage cité** ; quatre ont été validées à
l'écran, et la synthèse par plante en a tiré **deux sections à partir de sept affirmations validées**.
La source est un article réel, *Evaluation of the Pharmacological Potential of Psidium guajava (Guava)
and Its Anticancer Effect*, en accès ouvert sous licence `cc by`, dont le résumé de 1 768 caractères a
été conservé selon la règle de J10.

**Quatre constats sur l'application, trouvés en filmant** :

- **L'écran d'échec de la fiche accusait la connexion à tort.** Le constat initial — « aucune requête
  ne part vers le serveur » — était **faux** : la mesure du 13 décembre, reprise au banc, montre que la
  requête part bien (1,0 à 1,3 s après l'ouverture) et aboutit. Ce qui manquait, c'est le temps : au-delà
  du délai de 10 s, le frontend abandonnait et affichait « Reconnectez-vous ou ouvrez une fiche déjà mise
  en cache », sans aucun bouton pour réessayer. Corrigé le jour même (section dédiée plus bas).
- **Le cache peut afficher un état périmé** : une fiche remise en brouillon côté serveur continuait de
  s'afficher « Validée » tant que le profil n'était pas rafraîchi.
- **Une décision de revue sans motif échoue en silence** : le composant exige un motif d'au moins trois
  caractères et, sans lui, **aucune requête ne part** — le bouton paraît sans effet. Le refus vient du
  code de l'écran, avant tout appel.
- **L'extraction et la synthèse sont asynchrones et ne rafraîchissent pas l'écran** : l'application
  écrit elle-même « rechargez la fiche dans un instant ». C'est assumé, mais la vidéo doit recharger
  pour montrer le résultat.

**Fiche d'espèce — l'écran d'échec disait le faux (13 décembre 2026).** Le défaut signalé pendant le tournage a été
instruit au banc, sur la base de démonstration, profil navigateur neuf et session complète, avant toute modification.

- **Conditions normales : aucun défaut.** Connexion à l'écran puis ouverture d'une fiche jamais consultée : requête
  partie à 3,2 s, réponse 200 à 4,1 s, fiche affichée à 5,9 s. Session déposée d'avance et ouverture directe : fiche
  affichée en **2,4 s**. Le constat « aucune requête ne part » ne s'est pas reproduit, et ne tient pas.
- **Mécanisme isolé** en retenant la seule réponse de `GET /v1/species/:id`, le serveur répondant par ailleurs
  normalement : à **6 s** de retard la fiche s'affiche (9,6 s) ; à **11 s** de retard l'écran bascule sur
  « Fiche indisponible » à 13,7 s, alors que la réponse du serveur était en chemin. Le coupable est donc le
  `timeout(10000)` de `speciesDetail`, pas le réseau ni la session.
- **Ce que l'écran faisait de mal** : un dépassement de délai, une panne de réseau, un 404 et un refus d'autorisation
  aboutissaient tous au même message, « Reconnectez-vous ou ouvrez une fiche déjà mise en cache », et à une impasse —
  aucun moyen de réessayer sans recharger la page à la main.
- **Correction** : les causes sont distinguées (`classifySpeciesDetailFailure`), le message dit laquelle, le délai de
  la fiche passe à **20 s** — c'est l'écran le plus lourd de l'application, et la cible est un réseau mobile — et
  l'écran d'échec porte un bouton **« Réessayer »** lorsque la fiche peut encore arriver. Une absence de réseau échoue
  immédiatement (`status 0`) et ne subit pas le nouveau délai : le repli hors ligne reste instantané.
- **Vérifié après correction, au même banc** : réponse retardée de 11 s → la fiche s'affiche (l'ancien symptôme a
  disparu) ; réponse retenue au-delà du délai → « Fiche trop longue à venir », explication juste, bouton présent, et
  **le clic ramène la fiche** ; réseau coupé → « Aucun réseau joignable », sans accuser la session.
- **Tests ajoutés** : `science-api.service.spec.ts` (5 cas, classement des causes et seuil du délai) et
  `plant-detail.page.spec.ts` (5 cas, message par cause, présence ou absence du bouton, reprise après un nouvel essai).
- **Suites après la correction** (frontend seul) : lint « All files pass linting », les deux `tsc` à zéro erreur,
  **204 tests (38 fichiers)**, build de production à 1,26 Mo / 248,07 kB.
- **Non vérifié** : l'écran n'a pas été rouvert sur un téléphone ni sur Android depuis la correction, et la lenteur de
  9,4 s côté navigateur, qui est la cause première, n'est pas traitée.

**Session enregistrée illisible — l'application ne démarrait plus du tout (13 décembre 2026).** Défaut trouvé en
instrumentant le précédent, et sans rapport avec lui.

- `restoreSession` lisait `stored.user.id` sans vérifier que `user` existe. Or c'est un initialiseur d'application
  (`provideAppInitializer` dans `main.ts`) : l'exception faisait échouer l'amorçage, donc **écran entièrement blanc
  sur tous les écrans**, pas seulement la fiche. Rien ne s'affichait, aucun message, aucune route.
- **Le défaut se reproduisait à chaque ouverture**, la session fautive étant relue : sur un navigateur il fallait vider
  `sessionStorage` à la main ; sur Android, où la session persiste dans le stockage sécurisé, l'application serait
  restée inutilisable jusqu'à réinstallation.
- **Mesuré au banc avant correction** : session sans `user`, profil navigateur neuf, ouverture d'une fiche →
  `TypeError: Cannot read properties of undefined (reading 'id')` à 0,8 s, puis **écran vide encore à 18 s**, aucune
  requête, aucun repli.
- **Correction** : la forme de la session est validée avant usage (`validStoredSession`, exactement ce qu'écrit
  `persistSession`), et plus aucune exception ne sort de `restoreSession` — une session illisible est traitée comme une
  session absente, donc fermée. Un stockage local en panne ne bloque plus le démarrage non plus.
- **Vérifié au même banc après correction**, trois sessions fautives — sans identité ni profil, tronquée à mi-écriture,
  illisible : l'application démarre dans les trois cas, atterrit sur `/auth/login` et **ne lève aucune erreur**.
- **Tests ajoutés** : `auth-session.service.spec.ts` (6 cas, formes acceptées et refusées, réouverture d'une session
  complète, fermeture d'une session incomplète, stockage en panne).
- **Suites** : lint « All files pass linting », les deux `tsc` à zéro erreur, **210 tests (39 fichiers)**, build de
  production à 1,26 Mo / 248,20 kB.
- **Non vérifié** : le cas n'a pas été rejoué sur Android, où le stockage sécurisé remplace `sessionStorage`.

**J8 — le premier fichier réel de ProTox a démenti le format attendu (22 décembre 2026).** Le profil de lecture
attendait depuis le 25 novembre d'être confronté à un vrai fichier. C'est fait, et il a fallu plus qu'une correction
de données : voir l'amendement de l'ADR-0027.

- **Ce que le fichier réel porte** : `Classification`, `Target`, `Shorthand`, `Prediction`, `Probability`. Le format
  à cinq colonnes de la FAQ, avec sa colonne `input`, est celui du **script d'API**. Ce script n'existe plus :
  `comptox.charite.de/protox3/protox3_api.py` **redirige en 301** vers `tox.charite.de`, qui répond **404**. Vérifié
  par deux requêtes le 22 décembre 2026.
- **Le formulaire web n'accepte qu'une molécule** : `Tamoxifen,Aspirin is not a valid Pubchem-Name`. Son export ne
  nomme donc jamais sa molécule — il n'a pas à le faire.
- **Refus mesuré avant toute modification** : passé dans le vrai parseur, le fichier est refusé par les deux profils
  avec le code `missing_columns:input`.
- **Ce qu'une simple correction de profil a suffi à régler** : en ajoutant `classification` aux en-têtes reconnus et
  ses six valeurs, **45 lignes sur 45 sont lues, 0 écartée, 0 inclassée**, et les familles tombent juste — organe 5,
  points d'étude 8, voies 12, événements initiateurs 14, métabolisme 6. L'ancien format reste accepté.
- **Ce qu'elle ne pouvait pas régler** : la colonne `input` est exigée par le code. D'où le dépôt par molécule.
- **Garde-fou, et un trou que les tests ont trouvé.** Première écriture : une ligne nommant une **autre** molécule du
  lot était écartée, mais une ligne nommant une structure **inconnue** était quand même attribuée à la molécule du
  dépôt. Le test sur base l'a montré (`DID NOT RAISE`). Règle resserrée : dès qu'une ligne nomme une entrée, elle
  doit nommer **celle-là**, sinon elle est écartée et comptée (`mismatchedRows`).
- **Deux familles absentes de l'export** : ni toxicité aiguë (DL50, classe), ni les 16 cibles — le bouton n'exporte
  que le tableau des modèles additionnels. Rien ne les remplace, et un test le garde.
- **Jeu de test réel** : `fixtures/protox3_web_tamoxifen.csv`, 45 prédictions, avec sa provenance et une mise en
  garde sur ce que valent ses valeurs. Le fichier fictif d'origine reste, pour l'ancien format.
- **Suites** : moteur de calcul **46 tests** (39 avant) ; backend lint propre, **234 tests (32 fichiers)**,
  **30 de bout en bout** contre PostgreSQL, build ; frontend lint propre, les deux `tsc` à zéro erreur,
  **219 tests (40 fichiers)**, build de production à 1,26 Mo / 248,17 kB.
- **Non vérifié, et c'est l'essentiel** : **aucun dépôt réel n'a été fait depuis l'écran**. La chaîne complète —
  créer un lot sur une sélection, copier une structure, déposer le fichier de sa molécule, voir les prédictions
  arriver en revue — n'a été exercée que par les tests, jamais dans un navigateur ni sur un téléphone. La migration
  n'est appliquée qu'au schéma de recette.
- **Deux défauts préexistants rencontrés en vérifiant**, sans rapport avec ce travail, **corrigés ensuite à la
  demande** (voir la section suivante).

**Deux défauts préexistants de l'outillage de test — 22 décembre 2026.** Trouvés en vérifiant J8, sans rapport avec
lui, corrigés sur demande.

- **`npm run typecheck` du backend sortait 5 erreurs TS2783** dans `src/localities/localities.service.spec.ts`. Le
  faux dépôt y rendait `{ id: 'new-1', active: true, position: 0, parentId: null, kind: 'locality', ...entity }` :
  comme `entity` est typé `LocalityEntity`, les cinq valeurs par défaut étaient **systématiquement écrasées**, donc
  mortes. L'intention — compléter ce que la base aurait posé elle-même — est rétablie en ne comblant que ce qui
  manque (`entity.id ?? 'new-1'`, etc.). Aucun test n'inspectait la valeur rendue, seulement l'entité transmise :
  le comportement observé ne change pas. `typecheck` est désormais à **zéro erreur**.
- **Un test de bout en bout des localités échouait** (`1 failed | 29 passed`), et le mécanisme mérite d'être noté
  parce qu'il est piégeux. Le test lit l'état de la liste **au début**, puis crée deux lieux : le premier, qu'il
  désactive, et — depuis le découpage en cascade du 13 décembre — un **village qui reste actif**. Ce village n'était
  jamais supprimé. Une fuite pareille ne gêne donc **jamais le passage qui la produit**, seulement le suivant : d'où
  un test vert le 13 décembre et rouge le 22, le village oublié s'intercalant devant « Bangangté » dans les quatre
  premiers lieux. Relevé en base : **57 localités « Bamena <hex> »**, du 20 novembre au 13 décembre — 56 inactives,
  **1 active**, et c'est cette seule-là qui cassait l'assertion.
  - **Correction** : le test efface les reliquats `^Bamena [0-9a-f]{8}` **à son début**, plutôt qu'à sa fin — ainsi
    il rattrape aussi ceux des passages d'avant et redevient indépendant de l'historique. Le « Bamena » du
    découpage livré n'a pas de suffixe et n'est pas touché ; vérifié avant la correction qu'aucune autre table ne
    référence `localities`, seule sa propre colonne `parent_id` le fait.
  - **Vérifié** : premier passage **30 tests au vert**, les localités passant de 77 à 22 lignes (57 effacées, 2
    recréées par le passage lui-même), le « Bamena » livré intact ; **second passage consécutif également au vert**,
    ce qui est la preuve que la fuite ne mord plus — c'est exactement ce qui échouait avant.
- **Suites après ces deux corrections** : backend lint propre, `typecheck` **sans erreur**, **234 tests
  (32 fichiers)**, **30 de bout en bout** contre PostgreSQL, build.

**Décision de revue sans motif — le clic paraissait sans effet (22 décembre 2026).** Troisième des quatre constats du
tournage, instruit dans le code avant toute modification.

- **Le refus n'était pas silencieux, il était hors de l'écran.** La carte « Base bibliographique » porte son champ
  « Motif de décision » **en tête**, et ses boutons de décision bien plus bas — après les références à examiner, le
  formulaire d'affirmation, l'aide documentaire, la file d'affirmations et la synthèse. Le message, lui, s'écrivait
  **en pied de carte** (`@if (error())`), à un endroit qu'aucun des deux ne touche. Un réviseur qui clique « Valider »
  au milieu d'une file voyait donc : rien. Le serveur, lui, n'était jamais appelé — ce que le relevé réseau du
  tournage montrait, et qui était correct.
- **Mécanisme** : `note()` levait `new Error('note')` depuis l'intérieur de `run()`, dont le `catch` passait l'erreur à
  `assistanceErrorMessage`, qui la traduisait en message d'écran. Le texte existait donc bien ; sa place était fausse.
  C'est un cas où une erreur attrapée et traduite est **pire qu'une exception** : elle fait croire au code que
  l'utilisateur a été prévenu.
- **Correction** : la vérification quitte le gestionnaire d'erreur et passe **avant l'appel** (`requireNote()`), le
  refus s'écrit **sous le champ** qu'il concerne (`role="alert"`), et le réviseur y est **ramené** — défilement puis
  `setFocus()` sur l'`ion-input`. Un succès resté affiché est effacé d'abord, pour qu'un « Affirmation validée. » de
  l'action précédente ne passe pas pour celui de ce clic-ci. Le refus se lève dès que le motif suffit, pas à la
  première frappe. Le libellé du champ dit désormais « obligatoire » ; la borne reste celle du serveur, trois
  caractères espaces retirés (`ReviewCatalogItemDto`).
- **Portée** : les trois décisions de cette carte — référence, affirmation, synthèse par plante. La synthèse y gagne
  une garantie qu'elle n'avait pas : son DTO (`ReviewSynthesisDto`) rend le motif **facultatif** côté serveur, alors
  que l'écran l'exige. L'écart est conservé tel quel, l'écran étant le plus strict des deux.
- **Régression prouvée avant d'être corrigée** : avec le seul affichage remis à son état d'origine — message en pied de
  carte, sans retour au champ — **3 des 5 cas de `literature-editor.component.spec.ts` échouent**
  (`expected '' to contain '3 caractères'`, l'alerte sous le champ étant absente). Les cinq passent après.
- **Tests ajoutés** : `literature-editor.component.spec.ts` (5 cas : rien n'est envoyé, l'alerte est bien le frère
  suivant du champ, défilement et focus appelés, espaces et deux lettres refusés pour les trois décisions, succès
  précédent effacé, levée du refus au bon seuil, envoi du motif nettoyé) et deux cas dans
  `ai-assistance-labels.spec.ts` pour `decisionNote`.
- **Suites** : lint « All files pass linting », les deux `tsc` à zéro erreur, **216 tests (40 fichiers)**, build de
  production à 1,26 Mo / 248,16 kB, sans dépassement de budget.
- **Non vérifié** : l'écran n'a pas été rouvert dans un navigateur ni sur un téléphone depuis la correction. Le retour
  au champ repose sur `setFocus()` de l'`ion-input`, que jsdom ne peut pas exercer : les tests vérifient qu'il est
  appelé, pas que le clavier s'ouvre sur Android.
- **Même motif ailleurs, non traité faute de demande** : `catalog-admin.page.ts` et
  `scientific-enrichment-admin.component.ts` exigent eux aussi un motif de trois caractères et écrivent leur refus
  dans un `message()` unique, loin de la ligne concernée. Ces deux écrans n'ont pas été filmés et aucun défaut n'y a
  été constaté ; ils restent à regarder.
- **`design.md` est à jour** (§ Littérature — J6.2, et renvoi dans § Aide documentaire) : il décrit le libellé du
  champ, l'emplacement du refus sous ce champ, le retour au champ et l'effacement du message précédent, avec la raison
  — les boutons de décision sont répartis sur toute la hauteur de la carte. Autorisation reçue le 22 décembre 2026.

**Suites après la correction du titre** (frontend seul, le backend n'a reçu aucune modification) : lint « All files
pass linting », les deux `tsc` à zéro erreur, **194 tests (36 fichiers)**, build de production à 1,26 Mo / 248,18 kB.

**Limites, et elles comptent.** L'interface est en **français dans les deux séries** : seules les légendes et la voix
sont traduites, l'application n'ayant pas de version anglaise. Le
format **`.webm` (VP9 + Opus)** ne s'ouvre ni dans PowerPoint ni dans WhatsApp : un **`.mp4` (H.264 + AAC)** est donc
produit à côté de chaque vidéo par `npm run convert`. Le ffmpeg livré avec Playwright n'encode ni H.264 ni son ;
`ffmpeg-static` a été installé dans l'atelier pour cela, sans rien poser sur la machine. Rien n'a été filmé **sur
un téléphone ni sur Android** : tout est tourné dans un navigateur de bureau en 1280×720. Enfin, **les fichiers vidéo
ne sont pas versionnés** (`.gitignore`) : seuls l'atelier, les scénarios et les index le sont, et une campagne se
retourne en une commande par langue.

## Sauvegarde de la base et entretien de PostgreSQL — 10 décembre 2026

`deploy/backup-ethnovigil-db.sh` et `deploy/update-ethnovigil-postgres.sh` sont nouveaux. Ils agissent sur la base
de production : ils ont donc été exercés hors serveur, avec un faux PostgreSQL (`pg_isready`, `pg_dump` et
`pg_restore` remplacés par des scripts) et une fausse date, pour parcourir plusieurs mois en quelques secondes.

Avec `KEEP_DAILY=3` et `KEEP_MONTHLY=2`, sur huit passages du 28 décembre 2026 au 1er mars 2027 :

- rotation respectée : 3 quotidiennes et 2 mensuelles conservées, les plus anciennes supprimées ;
- une seule copie mensuelle par mois, prise au premier passage réussi du mois ;
- `pg_dump` en échec : le script s'arrête, ne garde pas de fichier `.partial` et **ne supprime rien** ;
- sauvegarde vide (aucune table à la relecture) : écartée, et **rien supprimé** non plus ;
- `BACKUP_DIR` sous `public_html` : refusé avant toute écriture.

Non vérifié : l'exécution réelle sur le serveur, la ligne cron, et `update-ethnovigil-postgres.sh` de bout en bout
(il demande une vraie mise à jour `micromamba`). Les deux scripts passent `bash -n`.

### Pose dans cron — 13 décembre 2026

`deploy/install-backup-cron.sh` écrit dans la crontab du compte : il a été exercé hors serveur, avec un `HOME`
factice, un script de sauvegarde factice et un faux `crontab` (`-l` relit un fichier, `-` le réécrit). Quatre cas :

- aucune crontab au départ : elle est créée avec le commentaire et la ligne de sauvegarde ;
- crontab contenant déjà `@reboot … pm2 resurrect` : la ligne existante est **conservée**, la nouvelle ajoutée à la
  suite, et l'ancienne crontab recopiée dans `~/crontab-avant-sauvegarde-<date>.txt` ;
- second passage : la ligne est reconnue, rien n'est ajouté (pas de doublon) ;
- première sauvegarde en échec : le script s'arrête, affiche la fin du journal et **ne touche pas à la crontab** ;
- `crontab` introuvable : arrêt sans modification, avec la ligne à poser à la main.

Non vérifié : l'exécution sur le serveur lui-même et le déclenchement réel par cron le lendemain. Le script passe
`bash -n`.

## Console d'administration `/tranquil` — 12 décembre 2026

**Tests automatisés ajoutés** (19 tests unitaires en 5 fichiers, et un test de bout en bout) :

- `tranquil-rules.spec.ts` (backend, 5 tests) : refus d'agir sur son propre compte, refus de retirer son rôle au
  dernier administrateur actif, actions ordinaires autorisées, files de revue vides conservées, attente jamais
  négative ;
- `tranquil.guard.spec.ts` (backend, 3 tests) : une application Nest/Fastify minimale, sans base, compare le refus de
  la console à l'appel d'une adresse inexistante ;
- `tranquil-queries.spec.ts` (backend, 3 tests) : relit le source du dépôt, commentaires retirés, et vérifie que les
  tables de terrain (`surveys`, `observations`, `botanical_photos`) n'y sont lues qu'en `count(*)`, qu'aucune colonne
  de contenu ou de position n'y est sélectionnée, et que seuls le statut et le code sortent de `sync_operations.response` ;
- `tranquil.guard.spec.ts` (frontend, 3 tests) : la section s'ouvre sur le web pour un administrateur, ne correspond
  ni pour un enquêteur, ni pour un réviseur, ni pour un visiteur, et n'existe pas dans l'application Android ;
- `console-format.spec.ts` (frontend, 5 tests) : décodage d'un changement de rôle du journal, code inconnu affiché tel
  quel plutôt que masqué, pluriel de l'attente, dates en clair et valeur absente, noms des rôles en français.

**Réponse identique à celle d'une adresse inexistante.** La propriété demandée par l'ADR-0032 a été vérifiée en
comparant les deux corps de réponse, relevés en exécution :

```
inconnue : {"statusCode":404,"message":"Not Found","timestamp":"…","path":"/api/v1/adresse-qui-n-existe-pas"}
refus    : {"statusCode":404,"message":"Not Found","timestamp":"…","path":"/api/v1/tranquil/overview"}
```

Seul `path` diffère, et il n'est que l'écho de l'adresse demandée : il est tout aussi présent sur une route inconnue.
Aucun `401` ni `403` n'apparaît, pour aucune des causes de refus (jeton absent, jeton invalide, compte non
administrateur).

**Test de bout en bout, contre PostgreSQL** (`app.e2e-spec.ts`, ADR-0032). Les requêtes SQL de la console sont
écrites à la main : elles ne valent que si elles s'exécutent. Le test couvre, sur la base de recette remplie par les
26 tests qui le précèdent :

- les six sections refusées sans jeton, avec un jeton invalide, pour un collecteur et pour un réviseur — les quatre
  corps de réponse sont comparés champ à champ à celui d'une adresse inexistante, `timestamp` et `path` mis à part ;
- les six sections servies à l'administrateur, avec les effectifs attendus, neuf files de revue, les conflits et les
  envois refusés réellement présents en base ;
- les noms de champs relevés récursivement dans cinq réponses : aucun `snapshot`, `payload`, `response`, `latitude`,
  `longitude`, `notes` ni `photos` ;
- la pagination et le filtre du journal, la recherche d'un compte par courriel ;
- les refus `409` sur son propre rôle et sa propre activité, le `404` sur un compte inconnu, le `400` sur un champ
  inattendu ;
- la désactivation d'un compte : auditée une fois, et pas une seconde quand la même décision est rejouée (compté en
  base avant et après) ;
- les quotas d'analyses lus depuis la console.

**Régression trouvée par ces tests.** Quatre routes avaient changé d'adresse, mais les tests de bout en bout
appelaient encore les anciennes : ils ont été corrigés, et leurs attentes `403` sont devenues `404`, puisque la
console ne confirme pas son existence.

**Vérifications d'ensemble.** Backend : `npm run lint`, `npm test` (57 tests, 16 fichiers, contre 51 en 14 fichiers
avant), `npm run test:e2e` (27 tests, contre 26 avant) et `npm run build` réussis. Frontend :
`npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npm test` (121 tests, 29 fichiers, contre 113 en 27 avant)
et le build de production inclus dans `npm test` réussis, sans dépassement de budget ; les six sections de la console
sont servies en chargement différé.

**Examen visuel, 12 décembre 2026.** L'API a été démarrée sur le schéma de recette `ethnovigil_e2e`, déjà rempli
par les tests de bout en bout (5 comptes, 6 enquêtes, 17 observations, 2 conflits, 16 envois refusés, 83 événements
d'audit), et le serveur de développement Angular sur `localhost:4200`. Edge sans interface, piloté par le protocole
DevTools à 1440 × 900, s'est connecté comme administrateur puis a parcouru les six sections ; les pages plus hautes
que l'écran ont reçu une seconde capture après défilement. **Aucune erreur de console** sur aucune des six pages.

Cinq défauts ont été vus et corrigés :

- **la section Calcul n'avait pas les paquets du catalogue**, alors que l'ADR-0032 les y place et que les routes
  serveur existaient : liste, création et publication ont été ajoutées, avec leur confirmation ;
- **la liste déroulante de rôle affichait partout « Enquêteur »** : `[value]` sur le `select` est appliqué avant que
  `@for` ne crée les options, qui le remplacent ; l'attribut `selected` porte désormais sur l'option ;
- **les motifs de refus et la plupart des actions du journal s'affichaient en anglais technique**
  (`pregnancy_month_without_pregnancy`, `results_uploaded`) : les tables de libellés ont été complétées à partir des
  codes réellement émis par le serveur et relevés en base ;
- **les dénombrements étaient toujours au pluriel** (« 1 administrateurs », « 5 compte(s) ») : deux fonctions
  d'accord, testées, les remplacent ;
- **le champ de recherche coupait son indication** (« Nom, téléphone ou e-mai ») : il a maintenant une largeur
  minimale.

La chaîne d'écriture a été exercée depuis l'interface, et non seulement par l'API : création d'un paquet au
formulaire (brouillon, 0 espèce), publication après confirmation (7 espèces, version incrémentée), puis suppression
du paquet d'essai du schéma de recette.

Quatre tests frontend ont été ajoutés pour les paquets (`tranquil-compute.component.spec.ts` : portée écrite avec
son filtre, identifiant refusé sans appel au serveur, filtre obligatoire selon la portée, envoi et remise à zéro du
formulaire) et trois pour les libellés et les accords. Frontend après corrections : lint, 128 tests (30 fichiers) et
build de production réussis.

**Écran étroit, 820 px et 390 px.** Les six sections ont été reprises aux deux largeurs, toujours sans erreur de
console. Quatre défauts de plus, corrigés :

- **toute la page débordait horizontalement** dès qu'un tableau était plus large que l'écran, phrases d'introduction
  comprises : dans une grille, un enfant impose la largeur de son contenu tant qu'il n'a pas `min-width: 0`. La
  colonne de contenu l'a maintenant, et seul le tableau défile, dans son cadre ;
- **la bande de navigation occupait le tiers de l'écran** sur une page courte : les deux rangées de la grille se
  partageaient la hauteur, faute de `grid-template-rows: auto 1fr` ;
- **le mot « Console » chevauchait la première section**, les éléments de la bande se comprimant les uns les autres ;
  il s'efface désormais derrière son logo sous 900 px, ce qui laisse les six sections tenir à 820 px ;
- **un libellé se retrouvait seul en bout de ligne**, séparé de son champ (« Portée » sans sa liste) : chaque paire est
  maintenant insécable.

Écart assumé, et corrigé dans `design.md` qui décrivait autre chose : les tableaux **ne deviennent pas des cartes
empilées** sous 900 px ; ils défilent horizontalement dans leur cadre. À 390 px, un tableau de sept colonnes demande
donc un geste latéral.

**Console en Angular seul, 12 décembre 2026** (amendement de l'ADR-0032). Les trois dernières dépendances
d'Ionic — `ion-content`, `ion-icon`, `AlertController` — ont été retirées de la console. Ce qui a été vérifié :

- `console-confirm.component.spec.ts` (3 tests) : la question s'affiche et « Confirmer » rend vrai ; « Annuler » rend
  faux ; une fermeture sans réponse, celle d'Échap ou d'un clic hors du cadre, rend faux elle aussi. jsdom 27 connaît
  `HTMLDialogElement` mais n'en expose que l'attribut `open` : `src/test-setup.ts` lui ajoute `show`, `showModal` et
  `close`, qui se bornent à ouvrir, fermer et annoncer la fermeture. Le fond assombri, le piège au clavier et la
  touche Échap restent l'affaire du navigateur et ont été vérifiés à l'écran, pas ici ;
- suite complète du frontend : lint, **131 tests (31 fichiers)**, contre 128 en 30 avant ;
- **budget de style relevé**, car la construction de production échouait : la feuille de la console pèse 8 kB une
  fois compilée, au-dessus des 6 kB hérités du gabarit Angular pour un style de composant. Le seuil passe à 9 kB
  d'avertissement et 12 kB d'erreur ; les feuilles des écrans de terrain, dix fois plus petites, restent surveillées ;
- à l'écran, en 1440, 820 et 390 px, toujours sans erreur de console : la boîte de confirmation s'ouvre au centre, le
  clavier se pose sur « Annuler », Échap et « Annuler » la referment sans rien changer à la ligne visée, et
  « Confirmer » publie bien le paquet (essai réel, paquet supprimé ensuite du schéma de recette) ;
- à 390 px, la boîte mesure 358 px et tient dans l'écran : fixer `max-width` seul levait la borne que le navigateur
  applique à un `dialog`, elle est désormais `min(420px, calc(100% - 32px))` ;
- corrigé pendant cet examen : le défilement emportait la colonne latérale avec le contenu, héritage de l'enveloppe
  `ion-content`. La coque ne défile plus ; sur grand écran la navigation reste en place, et seule la zone de contenu
  défile ;
- écart relevé en retirant les règles de style devenues mortes : les cartes de liste vide n'ont jamais porté
  l'**icône grise de 32 px** que `design.md` leur prêtait, seulement leur phrase. Le document dit désormais ce qui est
  fait, comme pour les tableaux.

**Non vérifié** : la console en production ; sur un vrai appareil tactile (le défilement de la bande et des tableaux
n'a été exercé qu'au script) ; le comportement d'un compte **désactivé** ou d'un **jeton expiré**, qui dépend
d'`AuthGuard` (la garde ne distingue toutefois aucune cause de refus) ; le verrou applicatif sous accès concurrents,
exercé ici en séquence seulement.

## Page d'accueil web — 3 décembre 2026

- **Tests automatisés** (`landing.page.spec.ts`, `landing.guard.spec.ts`) :
  - un visiteur voit la connexion et l'inscription ; une session ouverte voit « Mon espace » et aucune inscription ;
  - les onglets du parcours changent l'écran du téléphone, à la souris et au clavier (flèches, retour au début) ;
  - le menu mobile s'ouvre puis se referme après le choix d'une section ;
  - le titre du document et la couleur de barre (`theme-color`) suivent l'entrée et la sortie de la page, la couleur de l'application étant rendue à la sortie ;
  - la démonstration propose « Douleur abdominale » et « Vertiges » sans modifier le terme saisi, ne propose rien pour un terme inconnu, efface la décision quand le terme change et borne la saisie à 120 caractères ;
  - la racine `/` affiche la page d'accueil à un visiteur web ; le garde la refuse à une session ouverte et dans l'application Android.
- Les deux blocs qui rendent la page entière ont un délai de 20 s : sous la charge de la suite complète, le premier rendu a pris près de 7 s.
- **Suite complète** : frontend 113 tests (27 fichiers). Lint et build de production réussis, sans dépassement du budget de style par composant.
- **Examen visuel** du build de production servi en local, dans Chrome sans interface, à 1440 × 900 et 390 × 844 (mobile). Corrigés pendant l'examen :
  - le titre principal passait sur cinq lignes ;
  - les onglets du parcours passaient à la ligne ;
  - sur mobile, le contenu du parcours débordait à droite et la maquette de téléphone était tassée ;
  - l'introduction des rôles et les intertitres héritaient de styles trop larges.

Non vérifié : Firefox, Safari, un vrai téléphone, et la page servie en production derrière la CSP d'Apache.

### Aperçu des liens et animations — 3 décembre 2026

- **Suite complète** : frontend 113 tests (27 fichiers), lint et build de production réussis, sans dépassement du budget de style par composant. Le hero dépassait de 907 octets : son décor et son illustration sont devenus des composants.
- **Examen visuel** du build servi en local, dans Chrome sans interface, à 1440 × 900 et 390 × 844, captures prises une fois les animations terminées : titre, feuilles, maquette, cartes flottantes et illustrations des chapitres complets ; barre de progression et parallaxe présentes. Avec `prefers-reduced-motion` émulé, la page s'affiche directement dans son état final. Corrigé pendant l'examen : sur mobile, la parallaxe faisait glisser le texte du hero sur la maquette placée dessous ; elle est coupée quand les colonnes s'empilent.
- **Aperçu des liens** : balises vérifiées dans `index.html` (adresses absolues, image 1200 × 630 de 73 ko).

Non vérifié : la fluidité sur un téléphone d'entrée de gamme, Firefox et Safari, et l'aperçu réel dans WhatsApp, Facebook et LinkedIn, qui demande le site de production.

## Jalon J9, métabolites les mieux documentés — 12 décembre 2026

L'ADR-0033 remplace le docking, reporté, par le classement des molécules d'une plante selon le nombre d'articles
distincts qui les rapportent, et par le contrôle d'ouverture de chaque référence.

**Tests automatisés ajoutés** (14 tests en 3 fichiers) :

- `insilico.service.spec.ts` (backend, 6 tests) : `countArticles` dédoublonne par DOI puis par identifiant Wikidata,
  ignore les relations non acceptées, sépare les articles trouvés sous un synonyme GBIF, et ne les compte pas deux
  fois quand le même article apparaît sous les deux noms ; le tri place la molécule la plus citée d'abord, puis
  départage par niveau de preuve, puis par nom ;
- `tests/test_references_db.py` (worker, 4 tests) : une référence qui s'ouvre passe à `resolved`, une référence
  absente à `not_found`, un service injoignable n'écrit rien et compte l'indisponibilité, et une relation sans DOI est
  recensée sans être annotée ;
- `molecule-card.component.spec.ts` (frontend, 4 tests) : singulier et pluriel du compte d'articles, absence des mots
  « quantité », « teneur » et « abondance » du rendu, mention distincte du nom à vérifier, et distinction entre
  « lien non vérifié » et « lien introuvable sur doi.org ».

Le test de bout en bout (`app.e2e-spec.ts`) vérifie en plus les compteurs renvoyés par la fiche in silico
(`articleCount`, `uncertainArticleCount`, `pendingEvidenceCount`) et la route `POST /api/v1/insilico/reference-checks`
dans ses trois issues : `403` pour un enquêteur, `400` sur un identifiant qui n'est pas un UUID, `201` et un job
`reference_check` en file pour un réviseur.

**Suites complètes** : backend 63 tests (16 fichiers), bout en bout 27 tests, worker 39 tests, frontend 135 tests
(32 fichiers) ; lint et build de production réussis des deux côtés. La migration `ReferenceCheck1764400000000` a été
exécutée sur le schéma de recette et sur la base de travail.

**Défaut corrigé pendant la recette : ordre des références non déterministe.** Le test de bout en bout a échoué après
la migration, deux références d'une même molécule s'affichant dans l'ordre inverse. Elles partageaient leur
`created_at` à la milliseconde près, et le nouvel index partiel avait changé le plan d'exécution. Le tri a été
complété (`ORDER BY e.species_id, m.inchikey, e.created_at, e.reference_doi NULLS LAST, e.id`). Ce n'était pas un
défaut du test : un rapport archivé doit se relire à l'identique.

**Défaut corrigé avant exécution : contrainte de job amputée.** La rédaction initiale de la migration réécrivait
`insilico_analyses_kind_check` sans `toxicity_import`, ajouté par la migration de J8. Les quatre valeurs sont
désormais listées.

**Examen à l'écran**, sur le schéma de recette, avec dix relations de démonstration supprimées après coup, Edge sans
interface, aucune erreur de console : le classement s'affiche dans l'ordre attendu — « Cité par 3 articles » puis
« dont 1 sous un nom à vérifier », les molécules à deux articles, enfin une molécule sans article accompagnée de
« et 1 relation encore à examiner » —, la phrase qui explique le classement et le bouton « Vérifier les liens des
références » sont présents, et chaque référence s'ouvre dans un nouvel onglet. Le contrôle des liens a ensuite été
lancé sur douze références : les deux DOI réels sont passés à « lien vérifié le 12 décembre 2026 », les dix DOI
fabriqués à « lien introuvable sur doi.org », sans qu'aucune relation soit écartée.

`design.md` décrit depuis le même jour, avec l'autorisation reçue, la phrase d'ouverture, le compte d'articles sur la
carte molécule et les trois états du lien.

Non vérifié : une plante réelle portant plusieurs centaines de références, et donc la durée réelle du contrôle et son
comportement au-delà des 300 références d'une exécution.

## Jalon J10, aide documentaire — 12 décembre 2026

L'ADR-0034 ajoute une couche IA qui **propose** des affirmations documentaires à partir du résumé autorisé d'une
source. Elle ne décide de rien : tout passe par la revue de J4.2.

**Tests automatisés ajoutés** (29 tests en 4 fichiers) :

- `src/ai/ai-whitelist.spec.ts` (backend, 5 tests) : relit `ai-extraction.service.ts`, `ai-extraction.prompt.ts` et
  `ai-provider.ts`, commentaires retirés, et échoue si la couche interroge une table de terrain, nomme une table hors
  de la liste autorisée, écrit `verification_status = 'accepted'`, construit un texte ailleurs que dans le fichier
  prévu, ou laisse remonter un détail technique du fournisseur ;
- `src/ai/ai-extraction.spec.ts` (backend, 12 tests) : le texte envoyé ne porte que l'espèce, la source et le résumé,
  et il est borné ; une proposition dont le passage est absent du résumé est écartée, comme une catégorie inventée ;
  une réponse entourée de prose ou de balises de code reste lisible, une réponse illisible rend une liste vide sans
  lever ; la citation reste acceptée malgré la casse, les espaces, les apostrophes et tirets typographiques, mais pas
  en dessous de vingt caractères ;
- `src/ai/ai-extraction-write.spec.ts` (backend, 5 tests) : exécute le flux complet contre une base factice et un
  fournisseur factice, sans réseau. Il vérifie ce qui est réellement écrit — affirmation sans statut explicite donc
  `pending`, source, lien avec l'extraction —, le compte rendu d'exécution, le cas où rien n'est citable, et un échec
  de fournisseur qui n'écrit aucune affirmation. Il vérifie aussi que l'exécution ne fait que trois lectures, toutes
  sur des tables scientifiques ;
- `ai-assistance-labels.spec.ts` (frontend, 7 tests) : la mention porte le modèle, la date et « à vérifier », et ne
  dit jamais « validé », « confirmé » ou « prouvé » ; le compte rendu annonce les propositions écartées, au singulier
  comme au pluriel, dit qu'une extraction est en cours, et rapporte un échec sans détail technique.

Le test de bout en bout couvre les trois issues de `POST /api/v1/ai/extractions` : `403` pour un collecteur, `400` sur
une requête incomplète, `503` faute de clé configurée — ce qui est l'état de la recette, de sorte qu'**aucun test ne
peut déclencher d'appel distant**.

**Suites complètes** : backend 85 tests (19 fichiers), bout en bout 27 tests, frontend 142 tests (33 fichiers) ; lint
et build de production réussis des deux côtés. `npm audit --omit=dev` ne relève aucune vulnérabilité après l'ajout de
`@anthropic-ai/sdk` 1.20.0. La migration `AiDocumentary1764500000000` a été exécutée sur la base de travail et sur le
schéma de recette.

**Choix de conception pris pendant l'écriture des tests** : la configuration est lue au point d'usage et non dans un
champ d'instance, et le délai d'attente appartient au fournisseur. Sans cela, le service exigeait un environnement
complet pour être construit, et le flux d'écriture n'était pas testable. Côté frontend, les deux phrases montrées au
réviseur vivent dans `ai-assistance-labels.ts`, hors du composant : les tester n'oblige plus à charger toute la
chaîne Ionic, que le compilateur JIT refuse en test.

Non vérifié, et c'est l'essentiel : **aucun appel réel n'a été passé**, aucune clé n'étant configurée. La qualité des
propositions sur un vrai résumé, leur coût et la durée d'une extraction restent inconnus.

**Relevé en base après l'implémentation** : les 3 212 sources de la base de travail sont toutes `pending`, aucune ne
porte de résumé, et aucune espèce n'est validée. L'écran n'a donc pas pu être examiné en situation.

### Les deux voies d'approvisionnement des résumés — 12 décembre 2026

L'amendement de l'ADR-0034 ouvre les deux voies, et sept tests gardent la seule règle qui engage le projet
(`src/species/connectors/authorized-abstract.spec.ts`) : un résumé n'est conservé à l'import que si l'article est en
accès ouvert **et** porte une licence libre nommée ; les variantes de casse et d'espaces sont acceptées ; un article
non ouvert, une licence inconnue ou un article ouvert sans licence déclarée sont refusés, et le refus est consigné en
nommant la licence ; la longueur est bornée ; l'absence de résumé reste muette.

Ce que ces tests ne couvrent pas : la réponse réelle d'Europe PMC. Elle a été relevée une fois à la main, le
12 décembre 2026, sur « Vernonia amygdalina » — trois articles, dont un seul en accès ouvert sous `cc by`, les deux
autres renvoyant pourtant leur résumé. C'est précisément ce que la règle écarte.
