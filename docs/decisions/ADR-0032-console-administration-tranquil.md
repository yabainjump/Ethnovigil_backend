# ADR-0032 — Console d'administration web `/tranquil`

## Statut

Accepté le 12 décembre 2026. L'utilisatrice a arrêté le même jour :

- une console **réservée à l'administrateur** et **disponible sur le web uniquement** ;
- l'adresse **`/tranquil`** à l'écran et **`/api/v1/tranquil/…`** côté serveur, plutôt que `/admin`, pour ne pas offrir de
  cible évidente aux robots qui testent les adresses d'administration courantes ;
- qu'un compte non administrateur reçoive **la même réponse qu'une adresse inexistante**, et non un refus d'accès qui
  confirmerait que la console existe ;
- **pas de suivi des dépenses ni des quotas d'IA** : ils se gèrent dans les consoles d'Anthropic et d'OpenRouter ;
- les **quotas d'analyses de l'application** (ADR-0022, point 8) restent réglables dans la console : ils ne dépendent
  d'aucun fournisseur et ne se règlent nulle part ailleurs.

Cet ADR complète les ADR 0006 (sécurité de l'API), 0010 (rôles), 0022 (quotas) et 0028 (déploiement). Il modifie un
contrat public : quatre routes d'administration sans écran déménagent sous `/api/v1/tranquil` (point 5).

## Contexte

- **Trois tâches de l'administrateur n'ont pas d'écran** : attribuer un rôle, régler les quotas d'analyses, publier les
  paquets du catalogue hors ligne. Le document « Les rôles des utilisateurs » (12 décembre 2026) les signale comme
  « intervention technique » : en production, elles passent par des appels manuels à l'API.
- **Rien ne donne une vue d'ensemble** de ce qui attend les réviseurs. Chaque file vit dans son propre écran
  (identifications, accréditations, fiches, molécules, prédictions, rapports), et la plus ancienne demande en attente
  n'apparaît nulle part.
- **L'application est conçue pour un téléphone** (`design.md`, 390 px). L'administrateur travaille au bureau, sur un
  grand écran, avec des listes que l'interface mobile affiche mal.
- Les routes d'administration actuelles se reconnaissent à leur nom et répondent 401 ou 403, ce qui confirme leur
  existence à qui les cherche.

## Décision

1. **Web uniquement, administrateur uniquement.** La route `/tranquil` porte une garde `canMatch` : elle ne
   correspond que sur le web (pas dans l'application Android) et pour une session administrateur. Dans tous les autres
   cas, la route ne correspond pas et l'application se comporte exactement comme pour une adresse inconnue
   (renvoi vers l'accueil, ou vers la connexion sans session). La console est chargée à la demande, en module séparé.

2. **API sous `/api/v1/tranquil`, avec une seule garde qui répond 404.** Jeton absent, invalide ou expiré, compte
   désactivé, rôle autre qu'`admin` : la réponse est un 404 dont le corps est identique à celui d'une route
   inexistante. Ces routes ne renvoient jamais 401 ni 403. Le contrôle d'accès réel reste celui qui existe déjà :
   jeton vérifié, compte actif et rôle relu en base à chaque requête.

   **Le nom n'est pas une protection.** Il figure dans le code JavaScript que tout navigateur télécharge. Il gêne les
   robots qui testent `/admin`, pas un attaquant qui lit le code : la sécurité repose entièrement sur le serveur.

3. **Six sections.**
   - **Vue d'ensemble** : comptes par rôle (actifs et désactivés), volume de collecte (enquêtes, observations, photos
     en erreur de transfert), total des revues en attente, analyses en échec sur sept jours, conflits et envois
     rejetés récents. Chaque tuile mène à sa section.
   - **Comptes et rôles** : liste paginée, recherche par nom ou numéro ; nom, téléphone ou e-mail, rôle, statut,
     profil vérifié ou non, date d'inscription. Actions : changer le rôle, désactiver, réactiver. Deux garde-fous :
     l'administrateur ne peut agir **ni sur son propre compte**, ni retirer **le dernier administrateur actif**. Chaque
     action est inscrite au journal d'audit. Son effet est immédiat : le rôle du jeton ne correspond plus à celui de
     la base, ou le compte est désactivé, et la requête suivante de l'utilisateur est refusée.
   - **Revues en attente** : pour chaque file, le nombre d'éléments et l'ancienneté du plus ancien — identifications,
     accréditations, fiches d'espèce en brouillon, candidats d'import, propositions d'enrichissement, affirmations
     documentaires, molécules, prédictions, rapports en brouillon. Lecture seule : un lien ouvre l'écran existant où le
     réviseur décide. **La console ne décide rien à la place des réviseurs.**
   - **Calcul** : analyses phytochimiques et lots de prédictions en cours, en attente ou en échec (espèce, lanceur,
     date, code d'erreur), avec annulation ; quotas d'analyses par utilisateur ; paquets du catalogue hors ligne
     (liste, création, publication).
   - **Synchronisation** : conflits enregistrés et envois rejetés, en **métadonnées seulement** : compte, type
     d'élément, date, code de refus. Jamais le contenu des fiches ni les instantanés conservés pour les conflits.
   - **Journal d'audit** : événements paginés, filtrables par période, type d'action et auteur : date, auteur, action,
     type d'élément.

   Les écrans existants des localités, du dictionnaire et du catalogue restent accessibles depuis la console par un
   lien ; ils ne sont pas réécrits.

4. **Données affichées.** Uniquement des comptes, des statuts, des dates, des effectifs et des métadonnées. Aucune
   parole de répondant, aucun contenu de fiche, aucune coordonnée, aucun instantané de synchronisation. La liste des
   comptes contient des données personnelles (nom, téléphone, e-mail) : elle est réservée à l'administrateur, n'a pas
   d'export, n'est jamais journalisée et reste servie en `no-store`, comme toute l'API.

5. **Les routes d'administration sans écran déménagent.** `PATCH /api/v1/users/:id/role`,
   `GET|PATCH /api/v1/insilico/settings`, `POST /api/v1/catalog-packages` et `PATCH /api/v1/catalog-packages/:id/publish`
   passent sous `/api/v1/tranquil/…`, et leurs anciennes adresses sont retirées : aucun écran ne les appelait. Les
   routes d'administration qu'utilise l'application installée sur les téléphones (localités, dictionnaire, catalogue,
   enrichissement) restent en place, pour ne pas casser les versions déjà distribuées.

6. **Architecture.** Côté serveur, un module `tranquil` (contrôleur, service, dépôt) lit les tables existantes et
   réutilise les services en place pour les actions (changement de rôle, réglages in silico, paquets du catalogue).
   **Aucune table n'est créée.** Un index additif sur la date du journal d'audit n'est ajouté que si la mesure le
   justifie. Côté client, `features/tranquil/` a sa propre mise en page pour grand écran — navigation latérale, zone
   de contenu, tableaux — avec les jetons de `design.md`. Cette mise en page est décrite dans `design.md`, avec
   l'autorisation de l'utilisatrice.

## Alternatives écartées

- **La route `/admin`** : c'est la première adresse que testent les robots.
- **Une application séparée**, sur un second domaine : deux déploiements, deux politiques de sécurité, deux
  authentifications, pour un seul administrateur. Disproportionné.
- **Un refus 403 explicite** : il confirme l'existence de la console à qui la cherche.
- **Le suivi des dépenses et des quotas d'IA** : écarté par l'utilisatrice, qui les gère dans les consoles des
  fournisseurs.
- **La console dans l'application Android** : des écrans denses, pensés pour un grand écran, alors que
  l'administrateur travaille au bureau.
- **Garder les anciennes routes en plus des nouvelles** : deux portes pour une même action, dont une reconnaissable.

## Conséquences

- Les trois tâches signalées « sans écran » dans le document des rôles en obtiennent un. Ce document et son PDF
  ont été mis à jour à la livraison.
- Un script ou une commande manuelle qui appelait les anciennes routes doit utiliser les nouvelles adresses.
- Mis à jour à l'implémentation : `docs/backend-api.md`, `docs/architecture.md`, `docs/security.md`,
  `docs/testing.md`, `design.md` (avec autorisation) et `docs/project-status.md`.

## Implémentation — 12 décembre 2026

La console est livrée le jour de la décision. Module `ethnovigil_backend/src/tranquil/` (garde, contrôleur, service,
dépôt, règles pures, DTO) et `ethnovigil_frontend/src/app/features/tranquil/` (coque et six sections, chargées à la
demande). Aucune table créée, conformément au point 6.

Dix-neuf tests unitaires et un test de bout en bout ont été écrits, détaillés dans `docs/testing.md` : réponse
identique à une adresse inexistante sans jeton, avec un jeton invalide, pour un collecteur et pour un réviseur ;
refus d'agir sur son propre compte ; refus de retirer le dernier administrateur actif ; files de revue ; garde côté
client sur le web et sur Android ; formats d'affichage ; absence de tout champ de contenu de terrain dans les
réponses, vérifiée à la fois par relecture du dépôt et sur les réponses réelles ; audit écrit une seule fois quand
une décision est rejouée.

Le test de bout en bout a trouvé une régression : les tests existants appelaient encore les anciennes adresses des
quatre routes déplacées (point 5). Elles ont été corrigées, et leurs attentes `403` sont devenues `404`.

L'examen à l'écran, mené contre la base de recette, a montré que la section Calcul avait été livrée **sans les
paquets du catalogue**, que le point 5 y place pourtant : la liste, la création et la publication ont été ajoutées.
Quatre autres défauts d'affichage ont été corrigés au passage ; `docs/testing.md` les détaille.

Deux points de la liste prévue restent sans test : le refus opposé à un **administrateur désactivé** et celui
opposé à un **jeton expiré**. La garde ne distingue toutefois aucun cas : tout échec d'`AuthGuard`, quelle qu'en
soit la cause, est converti en une seule et même réponse.

## Amendement du 12 décembre 2026 — la console est écrite en Angular seul

Demandé le jour même : « l'admin doit être en Angular pur ». La console ne contient plus aucun composant d'Ionic.
Trois dépendances restaient ; elles sont remplacées par du code à nous, dans le dossier de la console :

| Avant | Après |
| --- | --- |
| `ion-content` autour de la coque | la page porte son défilement ; sur grand écran, la colonne latérale reste en place et seule la zone de contenu défile |
| `ion-icon` et les icônes d'`ionicons` | `console-icon.component.ts` : dix tracés SVG de 20 px, trait de 1,8 px, couleur héritée du texte |
| `AlertController` d'Ionic | `console-confirm.component.ts` : l'élément `dialog` du navigateur, ouvert par `showModal()` |

Pourquoi c'était possible sans rien perdre : la console n'empruntait à Ionic ni geste tactile, ni cycle de vie, ni
composant de formulaire. Elle n'utilisait que l'enveloppe de défilement, un jeu d'icônes et une boîte de dialogue —
trois choses que le navigateur sait faire. Le fond assombri, le piège au clavier et la fermeture par Échap viennent
désormais de `dialog` lui-même. Toute fermeture qui n'est pas « Confirmer » vaut refus.

Ce que cela ne change pas : l'application de terrain reste entièrement Ionic, le routage reste celui d'Angular sous
`ion-router-outlet`, et la console garde les couleurs et la typographie de `design.md`. Aucune route, aucun contrat
d'API, aucune règle d'autorisation n'est touchée.

Conséquence mesurée : la feuille de style de la console atteint 8 kB une fois compilée, car elle porte seule une
mise en page qu'Ionic fournissait en partie. Le budget `anyComponentStyle` du projet, hérité du gabarit Angular
(4 kB d'avertissement, 6 kB d'erreur), refusait la construction de production. Il passe à 9 kB et 12 kB : c'est le
prix d'une page qui dessine sa propre coque, et le garde-fou reste en place pour les écrans de terrain, dont les
feuilles sont dix fois plus petites.

Vérifié : les 131 tests du frontend passent, dont trois nouveaux sur la boîte de confirmation ; construction de
production réussie ; à l'écran, en 1440, 820 et 390 px, la publication d'un paquet confirmée aboutit, la même boîte
refermée par Échap ou par « Annuler » ne change rien, et la boîte tient dans un écran de 390 px.
