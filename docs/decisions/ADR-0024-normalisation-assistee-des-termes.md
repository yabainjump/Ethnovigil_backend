# ADR-0024 — Normalisation assistée des termes rapportés et doublons (J6.1)

## Statut

Accepté le 21 novembre 2026. La porteuse du projet a choisi un dictionnaire local plutôt qu'un modèle d'IA externe, une liste de départ proposée puis corrigée par l'administrateur, et une validation par l'enquêteur puis, si besoin, par un réviseur. La liste de départ reste à valider par l'équipe de recherche.

## Contexte

Le cahier des charges demande une terminologie standardisée pour les paroles des répondants (§ 9), une classification par système modifiable (§ 10) et le signalement des doublons de noms (§ 23). Les paroles des répondants sont des données d'enquête : l'ADR-0022 interdit de les envoyer à un service externe, y compris la couche IA retenue (OpenRouter). La collecte doit rester possible hors ligne.

## Décision

1. **Dictionnaire local, pas d'IA.** Table serveur `normalized_terms` : libellé, système, synonymes, actif, validé. Elle est lue par tout compte connecté et gardée sur le téléphone pour le hors-ligne. Tant qu'aucune liste n'a été reçue, la liste de départ embarquée est utilisée, avec les mêmes identifiants. Rien n'est supprimé : un terme est désactivé. MedDRA, sous licence, n'est pas utilisé.
2. **Liste de départ.** 40 termes en français simple, un par système courant, avec leurs synonymes de terrain, dont les exemples du § 9. Tous sont marqués « à valider », et l'administrateur les corrige depuis l'application.
3. **Proposition calculée sur l'appareil.** Le moteur `term-normalization.ts` est copié côte à côte dans le frontend et le backend. La comparaison ignore casse, accents et ponctuation. Trois niveaux de correspondance : identique à un libellé ou un synonyme, contient l'expression entière, ou orthographe proche (distance d'édition). En dessous du seuil de 0,75, aucune proposition n'est faite. Le calcul est déterministe et explicable, et aucun terme ne quitte l'application.
4. **Décision par manifestation**, ajoutée de façon additive :
   - `proposedTerm` : le terme proposé ;
   - `normalizedTerm` et `normalizedTermId` : le terme retenu ;
   - `normalizationStatus` : `pending`, `accepted`, `modified` ou `refused` ;
   - `normalizationBy` : `none`, `collector` ou `reviewer`.

   Le terme rapporté n'est jamais modifié. Un terme retenu n'existe que si la proposition est acceptée ou corrigée. La même règle est appliquée par le store, l'API (`inconsistent_normalization`, `unknown_normalized_term`) et une contrainte PostgreSQL. Stockage : colonne JSON `fiche_details` sur SQLite (sans nouvelle migration native), objets imbriqués sur IndexedDB, colonnes typées sur PostgreSQL. Un client antérieur conserve la décision serveur.
5. **Validation.**
   - L'enquêteur accepte, choisit un autre terme du dictionnaire ou refuse, sur la fiche et hors ligne. Il ne peut pas saisir de terme libre : une forme nouvelle s'ajoute au dictionnaire comme synonyme.
   - Le système du terme retenu est proposé, jamais coché d'office (§ 10).
   - Un réviseur ou l'administrateur harmonise toute l'étude, un terme rapporté à la fois (même regroupement que les statistiques). Chaque observation touchée change de révision et entre dans le journal de synchronisation : les téléphones reçoivent la correction. Une modification locale en attente sur la même observation produit un conflit, résolu selon le protocole J3.2.
6. **Doublons possibles (§ 23).** Les statistiques signalent, sans rien fusionner :
   - plusieurs noms locaux pour un même nom scientifique présumé ;
   - un même nom local pour plusieurs noms scientifiques ;
   - des orthographes proches.
7. **Statistiques.** Un tableau « Termes normalisés » s'ajoute à côté des termes rapportés, qui restent la référence.

## Alternatives écartées

- **Normalisation par OpenRouter** : elle enverrait des paroles de répondants à un tiers, contraire à l'ADR-0022, et ne fonctionnerait pas hors ligne.
- **Terme normalisé libre** : il recréerait la dispersion qu'on cherche à réduire.
- **Fusion automatique des doublons** : l'identité botanique relève d'une décision humaine (J4).

## Conséquences

- Un enrichissement du dictionnaire améliore les propositions à la prochaine synchronisation, sans mise à jour de l'application.
- La sauvegarde chiffrée J5.2 inclut ces champs : sa version de contenu 2 reste valable, car les champs sont facultatifs à la lecture.
- J6.2 pourra comparer les termes normalisés avec la littérature.
