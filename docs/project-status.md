# État du projet

## Jalon courant

**J9 (docking moléculaire) est en conception : l'ADR-0031 est proposé le 10 décembre 2026 et attend validation.** Le point qui conditionnait la conception a été tranché le même jour : le calcul tournera sur le VPS cPanel déjà en service, **bridé** (un lot à la fois, un cœur, priorité basse, durée maximale), et non sur la machine de calcul séparée qu'envisageait l'ADR-0022. La cible protéique et son site de liaison sont validés par un humain, jamais choisis automatiquement ; AutoDock Vina 1.2.6 et Meeko entrent dans le worker ; aucun seuil d'affinité n'est présenté comme favorable. Aucun code n'a encore été écrit.

**J8 (toxicologie prédictive, ADR-0027) est implémenté et vérifié le 25 novembre 2026.** Aucun outil de prédiction n'offre aujourd'hui un accès automatisé couvrant le besoin : ProTox 3.0 a perdu son script d'interrogation et garde le choix des modèles dans le navigateur ; TEST ne prédit ni l'hépato-, ni la néphro-, ni la cancérogénicité. J8 procède donc par **import contrôlé** : l'application fige les molécules acceptées, le chercheur exécute l'outil, puis dépose son fichier de résultats, que le serveur de calcul relit et rapproche molécule par molécule. Rien n'est complété : une confiance absente reste « non fournie ». Les prédictions sont validées par un réviseur et affichées avec le modèle, sa version et la date.

Le format de lecture de ProTox a été écrit d'après sa documentation publique : il devra être confronté à un fichier réel lors de la première utilisation.

**J7 (moteur phytochimique, ADR-0026) est implémenté et vérifié les 21 et 22 novembre 2026.** Il comprend :
- le programme de calcul Python et RDKit, dans `ethnovigil_backend/science/` ;
- LOTUS 260413 importé, avec empreintes vérifiées ;
- la recherche des métabolites d’une espèce validée, sous ses noms du catalogue et de GBIF ;
- la saisie manuelle par CID PubChem et DOI ;
- la revue groupée par les réviseurs ;
- les molécules acceptées consultables hors ligne et dessinées par RDKit.js.

La recette sur téléphone (SM-S9180) a été faite le 25 novembre 2026 : saisie, revue, consultation hors ligne et paquet catalogue. L’essai réel sur le ndolé a produit 48 relations sur 35 molécules. Elles restent « à valider », et l’espèce est en brouillon.

**Le jalon 6 est clos le 21 novembre 2026.** J6.2 (ADR-0025) rend la base bibliographique utilisable : références acceptées, affirmations rattachées au dictionnaire et validées. Il compare, par espèce, le terrain et la littérature, et liste les pistes à investiguer, sans conclusion de toxicité. Les compléments de J6 sont livrés : export des décisions de normalisation, filtre par terme normalisé, tableau de bord chercheur.

**J6.1 (normalisation assistée et doublons, ADR-0024) est implémenté et vérifié le 21 novembre 2026** : dictionnaire local de 40 termes « à valider », proposition hors ligne sur la fiche, harmonisation par un réviseur transmise par la synchronisation, termes normalisés et doublons possibles dans les statistiques, sans IA ni envoi de parole de répondant.

**J6 (statistiques descriptives, ADR-0023) est implémenté et vérifié le 21 novembre 2026.** L’écran Statistiques est calculé hors ligne sur les fiches de l’enquêteur, et sur le serveur pour toute l’étude (réviseurs, administrateur). Il présente totaux, fréquences, plantes classées, associations plante–manifestation, filtres du § 21 et export CSV, sans IA ni conclusion de causalité. Suivent J6.1 (normalisation des termes, doublons) et J6.2 (comparaison terrain/littérature).

Jalon 5 implémenté le 17 novembre 2026 et recetté sur téléphone le 19 novembre 2026 : manifestations rapportées (J5), listes contrôlées pour usage, préparation, voie et dose (J5.1), export CSV et sauvegarde chiffrée (J5.2). J5.3, l’alignement de la saisie sur la fiche d’enquête terrain (ADR-0021), est implémenté et recetté sur téléphone le 20 novembre 2026 : SQLite v6, migration PostgreSQL additive, tranches d’âge, export protégé, liste de localités modifiable par l’administrateur. **Le jalon 5 est clos le 20 novembre 2026** : la restauration par le sélecteur de fichiers Android et sur un appareil vierge est vérifiée. Le jalon 4 est clos côté technique : la migration J4.2 est appliquée et le pilote réel de dix taxons a produit dix propositions, qui attendent la revue d’un scientifique habilité. Aucun modèle IA n’est déclaré disponible faute de dataset scientifique réel.

Le plafond pilote historique de 50–200 espèces est abandonné par l’ADR-0014. PostgreSQL dispose d’un modèle extensible, d’index de recherche, d’une pagination, de connecteurs indépendants, de jobs avec checkpoint/pause/reprise et de paquets Android sélectifs. La migration additive est appliquée. Le pilote réel de dix taxons a collecté dix candidats sur dix sans erreur et reste entièrement `pending`; aucun taxon n’a été publié automatiquement.

## Progression

- Phase 1, analyse ciblée : terminée.
- Phase 2, modélisation : terminée; les quatre recommandations ont été approuvées.
- Phase 3, stockage : terminée; IndexedDB v2 et SQLite/SQLCipher avec migrations et import historique additif.
- Phase 4, fonctionnalités : terminée; enquêtes, observations, usages, sources, photographies et GPS.
- Phase 5, interface : terminée; tableau de bord réel, recherche/filtres, détail, statuts et formulaire en six sections.
- Phase 6, tests : automatisation et build terminés; recette réelle hors ligne validée pour SQLite/SQLCipher, caméra, galerie, GPS, photos multiples et persistance après redémarrage.
- Phase 7, documentation : terminée; architecture, données, API, tests et ADR applicables actualisés.
- Phase 8, synchronisation J3.2 : implémentation, reprise sur rejet, idempotence, recette Android HTTPS et lecture par second client validées.
- Phase 9, photographies J3.3 : transfert privé, intégrité, reprise, idempotence et autorisations validés automatiquement et sur Android physique avec trois médias.
- Phase 10, identité J4.0 : inscription téléphone, connexion compatible comptes historiques, profil scientifique, photo privée, tableau de bord personnel et audit implémentés.
- Interface profil J4.0 consolidée : écran de consultation conforme à la maquette, écran d’édition séparé, compteurs locaux, synchronisation et accréditations réelles; aucun badge ou score fictif.
- Tableau de bord mobile consolidé : accueil personnalisé, état connecté/hors ligne, indicateurs locaux, plantes récentes avec photos privées, activités de terrain, cache botanique et accès au profil depuis un avatar réel ou ses initiales. L’en-tête, les actions, le module d’analyse et les grilles s’adaptent aux écrans étroits sans couper les mots ni réduire les zones tactiles.
- Interfaces Figma intégrées sur les parcours connexion, inscription, tableau de bord, enquêtes, collecte en six étapes, fiche plante, validation scientifique, profil et édition. Les métriques, photos et statuts restent dynamiques; aucun exemple fictif de la maquette n’est conservé.
- L’administration du catalogue fournit des modèles JSON/CSV téléchargeables, accepte les tableaux, objets enveloppes et fragments JSON récupérables, détecte la colonne `scientificName` d’un CSV et annonce explicitement le nombre de noms chargés avant lancement du lot.
- Les lots scientifiques actifs actualisent automatiquement leur progression toutes les 1,5 seconde et affichent une barre, le nombre d’étapes terminées, les erreurs, le pourcentage et un libellé d’état. La file de revue est rechargée à la fin du traitement.
- Un HTTP 401 pendant le suivi d’un import arrête immédiatement l’actualisation, efface la session expirée et renvoie vers la connexion; le job backend continue indépendamment et redevient consultable après reconnexion.
- La file scientifique est paginée par 20, filtrable par lot et état, et présente des actions compactes alignées sur la maquette. Une confirmation motivée accepte en une transaction jusqu’à 500 correspondances exactes comme brouillons; les ambiguïtés restent individuelles et rien n’est publié automatiquement (ADR-0015).
- La projection normalisée borne le type de publication externe à la capacité PostgreSQL de 120 caractères, tout en conservant la valeur fournisseur complète dans le candidat JSON; un libellé Europe PMC plus long ne peut plus annuler une acceptation groupée.
- Le catalogue reviewer/admin affiche désormais les miniatures et compteurs candidats, les API de provenance (GBIF, iNaturalist, Wikimedia Commons, Europe PMC, PubMed) et les liens officiels sans transformer ces éléments en contenus validés. La recherche principale est réduite à un champ automatique unique avec correspondance partielle.
- Après ajout réussi d’une photographie à une observation déjà enregistrée, le parcours terrain revient directement au tableau de bord. Une annulation ou une erreur photo conserve le formulaire ouvert et affiche l’erreur locale.
- Phase 11, science J4.1–J4.3 : accréditations privées, catalogue botanique contrôlé, validation humaine, cache de référence et pipeline dataset implémentés sans données inventées.
- Phase 12, extension J4.1 : terminée techniquement; validation scientifique/juridique du pilote et autorisation d’une montée en charge encore requises.
- Phase 13, enrichissement J4.2 : moteur, migration additive, API protégée, interface de revue, tests et documentation terminés. Migration appliquée après sauvegarde ; pilote réel de 10 taxons sans erreur, 10 propositions `review_pending` (`j4.2-pilot-report.md`).
- Phase 14, manifestations J5/J5.1 : modèle additif sur les trois stockages, synchronisation compatible avec les clients antérieurs, étape « Manifestations » du formulaire (7 étapes), pastilles de choix multiples, compteur au tableau de bord, ADR-0019.
- Phase 15, export J5.2 : cinq CSV compatibles Excel, sauvegarde AES-GCM/PBKDF2 sans photos et restauration additive, ADR-0020.

## Vérifié

- 10 décembre 2026 : sauvegarde quotidienne de la base et entretien de PostgreSQL outillés (`deploy/backup-ethnovigil-db.sh`, `deploy/update-ethnovigil-postgres.sh`, `deployment.md`). Exercés hors serveur avec un faux PostgreSQL : rotation, refus d'une sauvegarde vide ou interrompue, aucun fichier supprimé après un échec (`testing.md`). Le guide d'utilisation (27 pages, captures de démonstration) est publié dans `docs/guide/`. Non vérifié : l'exécution réelle sur le serveur et la ligne cron, qui restent à poser.
- 3 décembre 2026 (suite) : aperçu des liens partagés (Open Graph et Twitter, image 1200 × 630) et animations de la page d’accueil ; mention « CM » retirée de l’en-tête de cette page seulement. Frontend : lint, 113 tests (27 fichiers) et build de production réussis, sans dépassement de budget. Rendu examiné dans Chrome sans interface à 1440 px et 390 px, puis avec `prefers-reduced-motion` émulé : état final complet, aucune erreur de console. Non vérifié : l’aperçu réel dans WhatsApp, Facebook et LinkedIn (le site de production ne sert pas encore l’image), la fluidité sur un téléphone d’entrée de gamme, Firefox et Safari.
- 3 décembre 2026 : page d’accueil publique du site web (voir `architecture.md`, « Domaine et interface »). Frontend : lint, 113 tests (27 fichiers) et build de production réussis, sans dépassement de budget. Rendu examiné sur le build local dans Chrome sans interface, à 1440 px et à 390 px (mobile) : aucune erreur de console, aucun débordement horizontal. Non vérifié : Firefox, Safari, un vrai téléphone et le site de production, où la page n’est pas encore déployée.
- 19 novembre 2026 : recette Android J5 sur le SM-S9180 réussie (migration v4 → v5, manifestations synchronisées, CSV, sauvegarde/restauration). Corrections : connexion par e-mail, débordement du tableau de bord mobile, démarrage après rechargement de la WebView, titre du formulaire d’observation et heure locale des fichiers exportés. Frontend : lint et 45 tests réussis.
- 17 novembre 2026 : backend 24 tests unitaires et 17 E2E, frontend 41 tests, lint, build de production et audits runtime (0 vulnérabilité) réussis. Les migrations J4.2 et J5 sont appliquées sur la base de travail après `pg_dump`, avec les données existantes intactes (3 enquêtes, 12 observations, 298 taxons).
- Les modules racine portent les noms explicites `ethnovigil_frontend` et `ethnovigil_backend`; les commandes npm racine et le build Android utilisent ces chemins.
- `npm run lint`, `npm test` et `npm run build` réussissent pour l’ensemble du dépôt.
- Les audits runtime frontend et backend signalent 0 vulnérabilité.
- `npm run android:build` synchronise SQLite 8.1.1, Camera 8.2.6, Filesystem 8.1.5 et Geolocation 8.2.4 puis assemble l’APK debug avec succès.
- Sur le téléphone physique, après arrêt forcé et redémarrage hors ligne : 2 enquêtes, 2 observations, 3 photos actives, 2 localisations, 3 relations photo valides et 3 fichiers privés ont été relus.
- PostgreSQL 18.3 natif est sain sur `127.0.0.1:5432`; les migrations initiale et J3.2 sont appliquées sans Docker.
- Les E2E PostgreSQL nettoient uniquement le schéma gardé `ethnovigil_e2e`; la base de recette n’est pas tronquée.
- Le proxy HTTPS LAN a répondu 200 avec validation de sa chaîne locale, et le téléphone atteint son port TCP 3443.
- L’API `/api/v1` protège les routes métier par JWT, rôles et propriété; les tests E2E valident authentification, validation stricte, enquête, conflit de révision et observation relationnelle.
- 28 tests frontend, 20 tests backend unitaires et 16 tests backend E2E réussissent; imports, enrichissement borné et revue humaine sont couverts.
- La consolidation visuelle du tableau de bord passe le lint, les 23 tests frontend et le build web de production; la recette visuelle Android reste volontairement manuelle.
- L’alignement global Figma du 1er novembre 2026 passe `npm run lint`, les 23 tests frontend et `npm run build`; aucun test ni lancement sur téléphone n’a été effectué pour cette modification.
- L’APK debug responsive du 1er novembre 2026 (18 381 199 octets, SHA-256 `D35E1A78A6D79B2193D8FBE35FB5F2CD3313CEFA0DC3BE415627078418C5A958`) a été installé par `adb install -r` sur le SM-S9180. Le paquet `cm.ethnovigil.app` est présent; l’application n’a pas été lancée automatiquement et les données SQLCipher n’ont pas été réinitialisées.
- Le build Android debug réussit avec HTTPS obligatoire et confiance dans une autorité utilisateur uniquement pour la recette debug LAN.
- Le dernier APK J3.2 a été installé par mise à jour sur le SM-S9180 le 29 octobre, sans désinstaller l’application ni réinitialiser SQLCipher.
- La recette fictive Android a conservé 1 enquête et 10 observations après redémarrage hors ligne, puis les a synchronisées par HTTPS : PostgreSQL contient 11 UUID métier distincts, 11 opérations acceptées, aucun rejet et 11 changements. Un rejeu n’a modifié aucun compteur; un second client a tiré les 11 changements.
- Deux défauts démontrés ont été corrigés : projection réseau des clés `observationId` imbriquées refusées par le DTO, puis relance manuelle immédiate des opérations en échec sans attendre le backoff automatique.
- Trois photos Android ont été transférées avec UUID distincts, intégrité taille/SHA-256, téléchargement authentifié et rejeu sans doublon. Une coupure réseau conserve la session et rend le média relançable; seul un vrai HTTP 401 expire la session.
- La migration PostgreSQL additive J4.0 est appliquée sans réinitialisation. Les E2E valident inscription, rôle collecteur, doublon générique, profil isolé et audit.
- L’APK J4.0 est installée par mise à jour sur le SM-S9180; démarrage et rendu des écrans connexion/inscription vérifiés sans crash ni réinitialisation locale.
- Les deux migrations scientifiques additives sont appliquées, y compris l’unicité insensible à la casse des noms scientifiques actifs. Les E2E valident permissions, justificatif privé, taxon contrôlé, proposition/décision, dataset sans doublon, manifeste, changement de rôle et indisponibilité explicite de l’IA.
- L’APK J4 finale de 18 380 524 octets (`217F7F3FAB5A48553B35691E6C411E1A20647AA61A7EA34436E2AE33E196774D`) a été installée par `adb install -r` sur le SM-S9180. Accueil, API en ligne, Plantes et Analyse ont été contrôlés visuellement sans réinitialiser SQLCipher.
- Le parcours de démarrage a ensuite été normalisé : login obligatoire sans session, redirection directe vers le dashboard avec session Android valide, profil sur une page dédiée et déconnexion explicite. Le nouvel APK est installé sans lancement; sa recette appareil est volontairement laissée à l’utilisateur.
- `design.md` décrit maintenant la pagination, les états d’import et les paquets hors ligne J4.1, conformément à l’autorisation reçue.
- Le pilote `30a613e0-0013-4264-8cf0-9429e17002ab` contient 10 correspondances GBIF exactes, 10 identifiants iNaturalist, 0 erreur et aucun objet publié.
- Le benchmark temporaire mesure la recherche partielle à 10,35 ms sur 10 000 lignes; le rapport complet est dans `catalog-capacity-plan.md`.

## Fonctionnalités livrées

- Enquêtes UUID avec code lisible, territoire, enquêteur, objectif, notes, recherche, filtres et statuts brouillon/terminée/archivée.
- Plusieurs observations par enquête, identification prudente, description botanique, usages déclaratifs, sources pseudonymisées et consentement.
- Photos multiples hors ligne, miniatures, hash SHA-256 et suppression contrôlée.
- GPS automatique à la demande et saisie manuelle validée.
- Statistiques calculées depuis les données locales.
- Migration additive et idempotente des anciens brouillons sans suppression du store historique.
- PostgreSQL relationnel avec migrations explicites, contraintes, propriété, tombstones et audit technique.
- API REST `/api/v1` avec JWT court, comptes provisionnés hors API, rôles, validation stricte et conflit de révision explicite.
- Outbox transactionnelle IndexedDB/SQLite, reprise avec backoff, opérations serveur idempotentes et états visibles dans l’écran Synchronisation.
- Push/pull bidirectionnel avec curseur monotone, isolation par collecteur, conflits persistants et tombstones.
- URL API configurable sans IP de production codée en dur; JWT court protégé par le Keystore sur Android et limité à la session navigateur sur ordinateur.
- Littérature J6.2 : saisie et revue des références et affirmations depuis la fiche plante, comparaison terrain/littérature par espèce, pistes à investiguer, tuiles « Fiches à vérifier » et « Pistes à investiguer ».
- Normalisation J6.1 : proposition du dictionnaire sur chaque manifestation (accepter, choisir un autre terme, refuser), hors ligne; harmonisation de toute l’étude par un réviseur; dictionnaire administré; doublons possibles de noms de plantes.
- Statistiques J6 : totaux du tableau de bord chercheur, 13 tableaux de fréquence avec dénominateur explicite, plantes associées au plus grand nombre de manifestations, associations plante–système et plante–terme, filtres plante, terme, système, localité, partie, préparation et voie, export CSV au format long; hors ligne pour l’enquêteur, toute l’étude pour les chercheurs.
- Fiche d’enquête terrain J5.3 : numéro de fiche unique par enquête, récolte, mélanges, profil de l’informateur, systèmes multiples, délai catégorisé, dose au moment de l’effet, profil du patient avec âge réel facultatif et tranche d’âge, export avec tranche par défaut et données sensibles sur option.

## Limites et risques ouverts

- La modification finale d’observation après redémarrage, son incrément de révision et la consultation visuelle explicite des deux photos en plein écran restent à confirmer. L’intégrité des lignes, relations et fichiers photo est toutefois démontrée.
- IndexedDB n’est pas chiffré applicativement ; il n’existe ni authentification locale ni révocation hors ligne. La sauvegarde chiffrée J5.2 exclut les octets photo et doit être déclenchée par l’utilisateur.
- J5 a été validé sur le SM-S9180 le 19 novembre 2026 : migration SQLCipher v4 → v5 sans perte, saisie et synchronisation de deux manifestations, export CSV ouvert dans Excel, sauvegarde chiffrée et restauration additive (voir `testing.md`). Restent non vérifiés le sélecteur de fichiers natif pour `.evbackup` et la restauration sur un appareil vierge. `design.md` décrit les écrans J5, avec l’autorisation reçue le 19 novembre.
- Les 5 alertes npm frontend restantes concernent l’outillage de développement (`undici` via Angular build et `uuid` via Capacitor CLI); les remédiations automatiques proposées sont incompatibles et n’ont pas été forcées.
- Pas de service worker pour un démarrage web à froid hors ligne.
- La page d’accueil web (3 décembre 2026) introduit des motifs visuels propres au site : hero vert forêt, feuilles en filigrane, maquette de téléphone. `design.md` ne les décrit pas encore, faute d’autorisation de le modifier. La page ne propose pas de lien de téléchargement de l’APK, aucun n’étant publié.
- Logo officiel en place depuis le 28 novembre 2026 (`design.md` § 1.2) : en-tête, connexion, inscription, onglet du navigateur, icône iOS, icône et écran de démarrage Android. Il a été extrait d'une planche de 1080 × 540 px : une source en haute définition rendrait l'icône Android et l'écran de démarrage plus nets.
- La coupure/reprise a été exercée par création hors ligne, arrêt forcé, reconnexion et reprise d’opérations initialement rejetées; aucune donnée locale existante n’a été réinitialisée.
- Les photos restent originales en local; J3.3 ajoute transfert privé, reprise persistante, intégrité, téléchargement autorisé et suppression coordonnée.

## Hors périmètre respecté

Aucune reconnaissance IA, normalisation automatique de terme, inférence de causalité, publication de média, mise en production ou fusion automatique de conflit n’a été ajoutée.

## Nouveaux éléments du besoin — 19 novembre 2026

- **Fiche d’enquête ethnobotanique et de phytovigilance** (version du 10 novembre 2026). Elle couvre l’informateur, la plante et ses usages, l’effet indésirable et les facteurs de risque. Elle est comparée champ par champ au modèle J5 dans `cahier-des-charges-fiche-terrain-addendum.md`. Les écarts principaux sont : profil, sexe et âge de l’informateur ; lieu et période de récolte ; mélanges ; dose au moment de l’effet ; systèmes multiples ; délai catégorisé ; profil du patient. La modélisation est l’ADR-0021.
- **Cahier des charges du module d’analyse in silico** (v1.0) : métabolites, prédiction toxicologique, docking, IA documentaire, mise en relation avec le terrain et rapports, sous architecture hybride automatisation et validation humaine. Résumé et découpage dans `cahier-des-charges-in-silico-addendum.md`. L’architecture (ADR-0022) conserve Angular/Ionic et NestJS, et ajoute un worker Python séparé.
- Ces deux ADR ont été **acceptés le 20 novembre 2026**. Aucun code n’a encore été modifié pour ces éléments.
- **Arbitrages du 19 novembre 2026**, intégrés aux addenda et aux ADR :
  - Fiche terrain : les systèmes hépatique et digestif restent distincts. « Guérison sans séquelle » est distincte de « disparue » (épisode unique). L’âge réel est facultatif et l’étude se fait par tranche : nouveau-né, nourrisson, petit enfant, enfant, adolescent, puis par 5 ans. Les bornes ont été retenues le 20 novembre 2026.
  - In silico : tout utilisateur connecté peut lancer une analyse, avec des quotas. La démonstration porte sur 3 à 5 plantes bien connues. La couche IA passe par OpenRouter (modèle recommandé : Claude Opus 5.5), avec rétention nulle. Le 20 novembre 2026, l’hébergement du calcul a été fixé sur un VPS Hostinger (KVM 4 recommandé), à mettre en place au déploiement.

## Prochaine reprise

1. Relecture des définitions de comptage de l’ADR-0023 par l’équipe de recherche avant l’analyse finale.
2. Relecture de la liste de départ des termes normalisés (40 termes, synonymes, systèmes) par l’équipe de recherche, depuis « Profil → ⋮ → Dictionnaire des termes ».
3. Constituer la base bibliographique (références acceptées, affirmations validées et rattachées au dictionnaire) et valider les identifications : la comparaison J6.2 en dépend. Faire revoir par l’équipe les seuils des pistes (ADR-0025).
4. Revue scientifique des 10 propositions J4.2 et des candidats J4.1 par un réviseur habilité. Elle est aussi requise pour le module in silico, qui ne rapproche que les observations à identification confirmée.
5. Démonstration J7 sur les plantes retenues le 21 novembre 2026 :
   - goyavier (*Psidium guajava*) et avocatier (*Persea americana*) : brouillons du catalogue ;
   - *Physalis angulata*, *Alchornea cordifolia* et *Terminalia glaucescens* : importées le 21 novembre 2026, les trois propositions attendent la revue de l’import ;
   - ndolé (*Vernonia amygdalina*) : essai de développement.

   Un réviseur doit valider ces espèces dans le catalogue, puis lancer l’analyse et examiner les molécules. LOTUS couvre :
   - *P. guajava* : 402 structures ;
   - *P. americana* : 156 ;
   - *P. angulata* : 100 ;
   - *A. cordifolia* : 9 ;
   - *T. glaucescens* : aucune, d’où la saisie manuelle (CID et DOI tirés de publications).
6. **Mise en production sur le VPS cPanel, le 28 novembre 2026** (ADR-0028, `docs/deployment.md`, compte rendu dans `testing.md`). Le site est servi sur `https://ethnovigil.yaba-in.com` et l'API sur `https://api.ethnovigil.yaba-in.com/api`. Trois processus tournent sous le PM2 partagé avec Tinguilin : PostgreSQL 18 installé dans le compte (celui du système est en version 10), l'API sur Node 22 et le worker sur Python 3.12. LOTUS est importé et le compte administrateur existe. Restent à faire : la vérification dans le navigateur (connexion, structures, une analyse traitée par le worker), la synchronisation de l'APK, la sauvegarde quotidienne de la base et sa rotation, et l'entretien de sécurité de PostgreSQL (`micromamba update`, chaque mois).
   - Le premier usage a révélé qu'**aucun écran ne permettait de valider une fiche d'espèce**, condition pour que les collecteurs la voient et que le calcul s'ouvre. Le bloc « Validation de la fiche » (ADR-0029) le permet désormais aux réviseurs et à l'administrateur, avec un motif et un audit.
   - Sauvegarde quotidienne et entretien de PostgreSQL : les scripts existent depuis le 10 décembre 2026. **Reste à les poser sur le serveur** (`cp ~/apps/ethnovigil_backend/deploy/*.sh ~/`), à ajouter la ligne cron et à vérifier le lendemain. Une copie des sauvegardes hors du serveur reste à organiser.
   - Les tests locaux échouaient tous depuis le 26 novembre à cause de la casse de la lettre de lecteur sous Windows. C'est résolu par `tools/run-with-upper-drive.mjs` (`testing.md`).
7. Constat à investiguer : la fiche plante met 5 à 10 s à s’afficher pendant une navigation chargée, alors que l’API répond en 0,1 s quand on la mesure seule (`testing.md`).
8. Confronter le profil de lecture de ProTox 3.0 à un vrai fichier de résultats, et corriger `science/toxicity-profiles.json` si le format diffère.
9. Recette de J8 sur téléphone, reportée à J8.1 : le dépôt d'un fichier depuis Android n'a pas encore été exercé.
10. **J8.1 livré le 28 novembre 2026** (ADR-0030) : rapports par plante en PDF et CSV, versions archivées et validées par un réviseur. Reste à le voir fonctionner en production sur une plante validée, avec ses métabolites et ses prédictions. Ensuite : docking (J9), IA documentaire et fiche intégrée (J10).
11. **J9, docking** : faire valider l'ADR-0031, puis implémenter dans l'ordre migration additive, moteur du worker, API, interface et visualisation 3D. La recette demande une plante validée avec ses molécules acceptées : elle dépend donc de la revue scientifique en attente (points 4 et 5).

Publication : le code est publié en deux dépôts, `ethnovigil_frontend` et `ethnovigil_backend` (ADR-0018) ; la documentation vit dans le dépôt backend.
