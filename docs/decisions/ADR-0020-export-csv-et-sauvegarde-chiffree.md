# ADR-0020 — Export CSV et sauvegarde locale chiffrée (J5.2)

## Statut

Accepté le 17 novembre 2026.

## Contexte

Le cahier des charges (module 8) exige l’export des données vers Excel/CSV. Par ailleurs, la base SQLCipher est irrécupérable si l’appareil est perdu ou si sa clé est détruite (ADR-0002) ; une enquête jamais synchronisée n’a alors aucune copie.

## Décision

**Export CSV, calculé sur l’appareil et donc disponible hors ligne**

- Cinq jeux, un fichier chacun : enquêtes, observations, usages, manifestations (une ligne par manifestation, avec la plante, l’usage lié et les produits concomitants) et sources.
- Format compatible avec Excel en français : UTF-8 avec BOM, séparateur `;`, fins de ligne CRLF, tous les champs entre guillemets.
- Neutralisation des formules : une cellule commençant par `=`, `+`, `-`, `@`, une tabulation ou un retour chariot est préfixée par une apostrophe.
- Le terme rapporté est exporté tel quel ; les valeurs contrôlées sont exportées avec leur libellé français.
- Coordonnées : exclues par défaut, ou arrondies à 2 décimales (environ 1 km), ou exactes sur choix explicite. Les pseudonymes des répondants peuvent être retirés.
- Destination : téléchargement dans le navigateur ; `Documents/EthnoVigil/` sur Android. `WRITE_EXTERNAL_STORAGE` est déclarée uniquement jusqu’à Android 10 (`maxSdkVersion=29`).

**Sauvegarde chiffrée**

- Contenu : un fichier `.evbackup` avec les enquêtes et observations actives de l’identité courante (usages, manifestations, sources, localisation, métadonnées), **sans les octets des photographies**. Celles-ci restent couvertes par le transfert privé J3.3.
- Chiffrement : AES-GCM 256 bits. La clé est dérivée de la phrase secrète par PBKDF2-SHA-256 (600 000 itérations, sel aléatoire de 16 octets, IV de 12 octets). La phrase secrète compte au moins 12 caractères ; elle n’est jamais stockée ni journalisée et ne peut pas être récupérée.
- Restauration strictement additive : un identifiant déjà présent n’est jamais remplacé. Les enregistrements restaurés passent par le dépôt local habituel, donc par l’outbox lorsqu’une session est active. Le format, la version et les bornes sont validés avant toute écriture. Il est recommandé de synchroniser avant de restaurer, pour ne pas créer de conflit visible.

## Conséquences

Les exports et sauvegardes sortent du stockage privé chiffré : leur protection relève de l’utilisateur, et l’interface le rappelle. Aucun export ni sauvegarde n’est envoyé au serveur ou journalisé, et aucun ne doit être versionné.
