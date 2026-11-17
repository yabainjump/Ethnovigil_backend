# ADR-0019 — Manifestations rapportées et listes contrôlées (J5, J5.1)

## Statut

Accepté le 17 novembre 2026 (demande « faisons tout le jalon 5 »).

## Contexte

Le cahier des charges (§ 5 à 13) place au centre de la thèse les manifestations indésirables rapportées après usage d’une plante, avec leurs circonstances, leur gravité et les produits concomitants. Le modèle J2–J4 ne les représentait pas, et préparation, voie et dose restaient en texte libre, inexploitable statistiquement.

## Décision

**Manifestation rapportée** (`adverseEvents`, 50 au plus par observation), enfant de l’observation :

- `reportedTerm` obligatoire : le terme exact du répondant, jamais remplacé par une terminologie médicale. Aucun terme normalisé n’est stocké avant J6 (normalisation assistée puis validée humainement).
- `relatedUseId` facultatif : usage de la même observation à l’origine de la prise. Vérifié par l’API contre les usages du même envoi, sans clé étrangère, car les usages sont remplacés en bloc à chaque synchronisation.
- Circonstances en texte borné : période d’apparition, délai après la prise, durée, intensité perçue, autres facteurs explicatifs, notes.
- Listes fermées, avec une valeur explicite « inconnu » par défaut : système/appareil (classement manuel, modifiable), évolution, poursuite de la plante, réapparition après nouvelle prise, gravité rapportée (légère, modérée, sévère, inconnue), conséquences (choix multiple).
- Produits concomitants : statut `none | reported | unknown` (« aucun » est distinct de « non renseigné ») et liste bornée (20) de produits typés : médicament, autre plante, complément, aliment, alcool/substance, autre.

**Listes contrôlées J5.1** :

- Usage : parties utilisées, modes de préparation et voies d’administration en choix multiples ; quantité de plante, quantité préparée, quantité administrée et durée d’utilisation en texte borné ; `doseStatus` (`not-asked | reported | partial | unknown`). Les champs libres historiques restent intacts.
- Observation : origines de la plante (sauvage, cultivée, achetée, récoltée par le répondant, autre, inconnue).

**Stockage** :

- PostgreSQL : table `adverse_events` (tableaux `text[]` pour les choix multiples, `jsonb` pour les produits), colonnes additives sur `ethnobotanical_uses` et `observations`. Migration additive, sans suppression.
- SQLite/SQLCipher : schéma v5 additif, table `adverse_events` et colonnes JSON.
- IndexedDB : pas de nouveau store ; la manifestation est imbriquée dans la ligne d’observation, déjà conservée entière hors relations.

**Compatibilité** : tous les nouveaux champs sont facultatifs dans l’API. Un client antérieur qui omet une clé ne l’efface pas : les manifestations, les origines et les champs structurés d’un usage de même identifiant sont alors conservés. Une clé présente remplace la valeur, y compris par une liste vide.

**Présentation** : l’interface et les exports parlent de « manifestation rapportée » et rappellent qu’aucune causalité ni toxicité n’est établie.

## Conséquences

Les statistiques J6 pourront croiser plante, manifestation, système, préparation et voie sans analyse de texte libre. La normalisation des termes et la détection de signaux restent hors périmètre jusqu’à leur jalon.
