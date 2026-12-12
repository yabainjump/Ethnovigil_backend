# ADR-0031 — Docking moléculaire : cibles validées, calcul borné et mesuré, classement sans seuil (J9)

## Statut

**Reporté le 12 décembre 2026, sans être rejeté.** L'encadrement scientifique a répondu aux questions du J9 :

> « On n'a pas forcément besoin du docking pour faire ça. On peut le garder pour après. Pour l'instant,
> concentrons-nous sur les métabolites les plus présents, c'est ça la priorité. »

La démarche retenue par le protocole de thèse (§ II.3.4, à partir de la page 38) est une **toxicologie des
réseaux** menée par l'équipe scientifique elle-même sur SwissADME, SwissTargetPrediction et ProTox. Le docking
moléculaire n'y figure pas. L'encadrement ajoute qu'EthnoVigil n'est pas censée mener seule une étude in silico, et
que ce travail pourrait relever d'une autre thèse ou d'un complément de modules.

Cet ADR n'est pas abandonné : son contenu reste valable le jour où le docking sera demandé. Rien n'en a été
implémenté. Le jalon J9 est redéfini — voir l'ADR qui lui succédera, consacré aux **métabolites les mieux
documentés d'une plante** et à leur export vers les outils que l'équipe utilise.

### Historique de la proposition

Proposé le 10 décembre 2026, avec la demande « attaquer J9 ».

L'utilisatrice a tranché le même jour le point qui conditionnait la conception : **le calcul tourne sur le VPS cPanel
déjà en service**, plutôt que sur une machine de calcul séparée ou par dépôt de fichier comme J8.

Revu le même jour, après une première lecture. Trois points ont été arbitrés :

- l'**hypothèse écrite obligatoire** avant tout calcul (point 1) est confirmée, contrainte comprise ;
- la **lenteur du bridage initial est jugée inacceptable**. Le point 5 est réécrit : le parallélisme passe au niveau
  des couples molécule × cible, et aucune durée ne sera annoncée avant une mesure réelle. L'estimation « plusieurs
  heures » de la première version était une borne pessimiste — le délai d'abandon multiplié par la taille du lot —
  et non un chronométrage ;
- l'encadrement scientifique **demande un classement de molécules candidates**. Le point 8 est réécrit pour le
  produire sans franchir de seuil, à cinq conditions.

Cet ADR met en œuvre le module 3 de l'[ADR-0022](ADR-0022-architecture-module-in-silico.md) (§ 2.4.5 du cahier des
charges in silico). Il ne remplace aucune décision acceptée. Il complète l'[ADR-0026](ADR-0026-moteur-phytochimique.md)
(molécules acceptées), l'[ADR-0027](ADR-0027-toxicologie-import-controle.md) (prédictions) et
l'[ADR-0030](ADR-0030-rapports-scientifiques.md) (rubrique 7 du rapport, jusqu'ici « non réalisé »).

## Contexte

Le cahier des charges demande, pour une plante dont les molécules sont validées : la **sélection de molécules et de
cibles protéiques justifiée par une hypothèse documentée**, une **préparation reproductible**, l'**exécution** du
docking (AutoDock Vina ou équivalent), des **résultats complets** et une **visualisation 3D**. Le § 2.4.16 pose deux
non-négociables qui gouvernent toute la conception :

- **aucun choix définitif de cible sans validation humaine** ;
- **un score de docking ne prouve ni liaison, ni activité, ni toxicité**.

Trois contraintes propres à EthnoVigil s'y ajoutent.

1. **Le serveur est partagé.** L'ADR-0022 prévoyait un VPS de calcul séparé (Hostinger KVM 4). Le déploiement réel
   (ADR-0028) a tout installé sur un VPS cPanel qui héberge aussi un autre site. Un docking sature facilement
   plusieurs cœurs pendant des minutes : laissé libre, il dégraderait le service voisin.
2. **La politique de sécurité du navigateur interdit les ressources tierces.** L'en-tête CSP en production autorise
   `script-src 'self' 'wasm-unsafe-eval'`. Une visionneuse 3D chargée depuis un CDN serait bloquée : elle doit être
   servie par le site lui-même.
3. **Rien ne doit pouvoir être pris pour un résultat expérimental.** Le docking est une prédiction informatique, au
   même titre que la toxicologie de J8 : les rapports la distinguent déjà visuellement (ADR-0030).

### Outils vérifiés le 10 décembre 2026

| Outil | Rôle | Licence et accès | Conclusion |
|---|---|---|---|
| **AutoDock Vina** 1.2.6 (`conda-forge/vina`) | Moteur de docking | Apache 2.0. Paquet conda-forge installable sans root, comme PostgreSQL 18 (ADR-0028) | Retenu : nommé par l'ADR-0022, licence permissive, installation déjà maîtrisée |
| **Meeko** (`conda-forge/meeko`, laboratoire Forli, Scripps) | Préparation du ligand : molécule RDKit → PDBQT, puis relecture des poses vers SDF | Logiciel libre, voie d'installation recommandée par la documentation de Vina | Retenu : évite d'écrire nous-mêmes une conversion PDBQT, qui est une source d'erreur silencieuse |
| **RDKit** 2026.9.2 | Déjà en service (J7) : structures, hydrogènes explicites, conformère 3D | Déjà installé | Réutilisé. Meeko ne génère ni coordonnées 3D ni états de protonation : c'est RDKit qui les fournit |
| **RCSB PDB** | Cibles protéiques | Fichiers de l'archive et API en **CC0 1.0** ; l'attribution aux auteurs de la structure est encouragée, non obligatoire | Retenu comme source unique de cibles. Les champs provenant de ressources tierces intégrées (par exemple DrugBank, CC BY-NC) ne sont pas repris |
| **3Dmol.js** (npm `3dmol`) | Visualisation 3D | BSD-3-Clause, se sert en fichier statique | Retenu : plus léger que Mol*, suffisant pour afficher une protéine et quelques poses |

## Décision

1. **La cible est choisie et justifiée par un humain.** Aucune sélection automatique de cible. Un réviseur ou
   l'administrateur enregistre une cible à partir d'un code PDB, avec une **hypothèse documentée obligatoire** (motif
   libre, au moins 30 caractères) expliquant pourquoi cette protéine est pertinente pour la plante étudiée. Le serveur
   récupère les métadonnées publiques (titre, organisme, méthode, résolution, ligands co-cristallisés) et les fige.
   Une cible reste `draft` jusqu'à la décision motivée d'un réviseur ; seules les cibles `validated` peuvent être
   utilisées pour un calcul.

2. **Le site de liaison est explicite, jamais deviné.** La boîte de docking (centre et dimensions, en ångströms) est
   obligatoire et enregistrée avec la cible. Deux manières de l'obtenir, toutes deux relues par un humain :
   - **à partir d'un ligand co-cristallisé** de l'entrée PDB : le serveur propose le centre de masse de ce ligand et
     une boîte qui l'englobe avec une marge ; le code du ligand utilisé est conservé ;
   - **saisie directe** des coordonnées par le réviseur.

   Un docking « aveugle » sur la protéine entière est refusé : il produit des scores sans signification et coûte cher
   en calcul. Si aucun site n'est connu, la cible ne peut pas être validée.

3. **Les ligands sont les molécules déjà acceptées.** Seules les molécules `accepted` du dossier phytochimique de
   l'espèce (J7, ADR-0026) peuvent être dockées, et seulement pour une espèce dont la fiche est validée (ADR-0029).
   La liste est figée à la création du lot, comme pour J8 : le calcul porte sur ce qui a été soumis, pas sur l'état
   courant du dossier.

4. **Préparation reproductible.** Pour chaque couple (molécule, cible), le worker conserve : le SMILES soumis, la
   graine aléatoire, la méthode de génération du conformère, l'état de protonation retenu, le fichier PDBQT du ligand
   et celui du récepteur, leurs empreintes SHA-256, la boîte, l'exhaustivité, le nombre de modes, et les versions
   exactes de Vina, Meeko, RDKit et Python. Rejouer un calcul avec ces mêmes entrées doit redonner les mêmes
   poses. C'est cette exigence, et non la charge du serveur, qui impose un seul cœur par docking au point 5.

5. **Le parallélisme porte sur les couples, jamais sur un docking isolé** (décision du 10 décembre 2026, revue le
   même jour) :
   - **chaque docking garde un seul cœur** (`--cpu 1`). Ce n'est pas une mesure de charge mais l'exigence du point 4 :
     au-delà d'un cœur, Vina n'est plus déterministe, même à graine fixée, parce que l'ordre dans lequel ses fils se
     partagent le travail varie d'une exécution à l'autre. La reproductibilité demandée par le cahier des charges
     tomberait ;
   - **plusieurs couples tournent en parallèle**, chacun sur son cœur, sous un verrou consultatif PostgreSQL qui
     compte des places au lieu d'en garder une seule. Le nombre simultané vit dans `insilico_settings`, **2 au
     départ**. Il n'est pas déduit de `nproc` : sur un VPS cPanel, `nproc` annonce les cœurs de la machine hôte, pas
     ce que le compte peut réellement consommer. L'administrateur le relève après mesure, en laissant de la marge au
     site voisin ;
   - **priorité basse** (`nice`) conservée : le noyau rend la main dès qu'Apache a besoin du processeur. C'est la
     protection qui compte pour le site voisin, et elle ne coûte rien en vitesse quand le serveur est au repos ;
   - **durée maximale par couple** (10 minutes par défaut, réglable) : au-delà, le couple est marqué `failed` avec le
     code `timeout`, sans arrêter le reste du lot ;
   - **exhaustivité bornée** (8 par défaut, maximum 32) et **nombre de molécules borné par lot** (50 par défaut) ;
   - les quotas d'analyses par utilisateur de l'ADR-0022 s'appliquent sans changement.

   Ces valeurs vivent dans `insilico_settings` et sont modifiables par l'administrateur, sans redéploiement.

   **Un étalonnage précède tout relèvement.** La taille réelle du VPS n'est documentée ni dans l'ADR-0028 ni dans
   `docs/deployment.md` : elle doit y être relevée. Un docking réel est ensuite chronométré sur une molécule du
   dossier et sur la cible de démonstration, et le résultat consigné. L'annonce de durée faite à l'utilisateur au
   lancement d'un lot découle de cette mesure, jamais d'un calcul théorique ; tant qu'elle n'existe pas, l'interface
   montre l'avancement du lot sans prétendre à une estimation.

6. **Nouvelles tables** (migration additive, aucune table existante modifiée sauf la contrainte `kind` des analyses,
   étendue à `docking`) :
   - `docking_targets` : code PDB, chaîne, métadonnées figées, boîte, ligand de référence, hypothèse, statut de
     validation, décideur et motif ;
   - `docking_batches` : le lot (espèce, cible, paramètres, statut, lanceur), sur le modèle de `toxicity_submissions` ;
   - `docking_batch_molecules` : la liste figée des molécules soumises, avec le SMILES réellement utilisé et le
     **nombre d'atomes lourds**, nécessaire à l'efficacité du ligand du point 8 ; le rapport lui-même n'est pas
     stocké, il se calcule à l'affichage pour qu'il n'existe qu'une source de vérité ;
   - `docking_runs` : un couple molécule × cible (statut, empreintes, versions, durée, code d'erreur), plus trois
     champs issus du point 8 : un drapeau **témoin** qui distingue le re-docking du ligand natif des dockings de
     métabolites, son **RMSD par rapport à la pose expérimentale** — à ne pas confondre avec les RMSD internes de
     Vina ci-dessous —, et la **rétention** décidée par le réviseur (drapeau, date, auteur) ;
   - `docking_poses` : une pose (rang, affinité en kcal/mol, RMSD inférieur et supérieur **au sens de Vina**, c'est-à-
     dire par rapport à la meilleure pose du même calcul), rattachée à son run.

7. **Les fichiers vont dans le stockage privé**, hors racine web, derrière la même abstraction que les photos et les
   fichiers de résultats (ADR-0009) : récepteur préparé, ligand préparé, poses. Ils ne sont servis qu'à un utilisateur
   authentifié et habilité, jamais en accès direct.

8. **Un classement est produit, aucun seuil n'est franchi** (décision du 10 décembre 2026, sur accord de
   l'encadrement scientifique). L'interface et les rapports affichent, à côté de chaque score, la phrase déjà retenue
   pour la toxicologie, adaptée : *« Un score de docking mesure l'ajustement d'une structure dans un site de liaison,
   calculé par un logiciel. Il ne démontre ni liaison réelle, ni activité, ni toxicité, et ne vaut pas pour la plante
   entière. »*

   Le § 2.4.16 interdit la conclusion automatique, pas la mise en ordre : classer des molécules sur une même cible est
   l'usage normal du criblage virtuel. Le classement est donc retenu, à cinq conditions qui le rendent lisible.
   - **Un témoin sur la même cible.** Le ligand co-cristallisé de l'entrée PDB est re-docké dans la même boîte, avec
     les mêmes paramètres, avant le lot. Le RMSD entre la pose calculée et la pose expérimentale est affiché : il
     vérifie que la préparation du récepteur est correcte et donne l'échelle du score sur cette cible précise. Deux
     cas restent consultables mais voient leur classement **marqué non étalonné** : un témoin qui s'écarte de la pose
     connue, et une cible dont la boîte a été saisie à la main sans ligand co-cristallisé disponible (point 2), où
     aucun témoin n'est possible. Le marquage apparaît dans l'interface et dans le rapport, à côté du classement.
   - **L'efficacité du ligand à côté du score.** Le score de Vina croît avec le nombre d'atomes lourds : trié brut, il
     remonte mécaniquement les plus grosses molécules. Le score ramené au nombre d'atomes lourds est donc affiché, et
     le tableau se trie sur l'un comme sur l'autre.
   - **Jamais de comparaison entre cibles.** Les scores ne se comparent qu'au sein d'une même cible et d'une même
     boîte. Le classement est toujours rendu par cible ; aucun classement global n'est proposé.
   - **La liste est arrêtée par un humain.** Le réviseur choisit les molécules retenues et motive son choix. Ni
     l'interface ni le rapport ne désignent de « premières » par eux-mêmes.
   - **Le vocabulaire dit ce que c'est.** La liste s'intitule « molécules retenues pour examen expérimental », jamais
     « molécules actives », « prometteuses » ou « candidats médicaments ». C'est une priorité de travail, pas un
     résultat.

   Aucun seuil d'affinité en kcal/mol n'est présenté comme une frontière entre favorable et défavorable.

9. **Validation humaine du résultat, en un seul acte.** Un lot terminé passe en `awaiting_validation`. Le réviseur
   accepte ou rejette l'ensemble avec un motif et, dans le même geste, **arrête la liste des molécules retenues** du
   point 8 : accepter un lot sans rien retenir est permis et veut dire quelque chose. Seuls les lots acceptés
   alimentent la rubrique 7 du rapport (ADR-0030) ; tant qu'aucun lot n'est accepté pour l'espèce, la rubrique
   continue d'afficher « non réalisé à ce stade ».

10. **Visualisation 3D servie par le site.** `3dmol` est installé en dépendance du frontend et servi depuis le
    domaine, jamais depuis un CDN, pour rester dans la CSP (ADR-0028). La vue charge le récepteur et les poses depuis
    l'API authentifiée. Elle est facultative : la page reste lisible et complète sans elle, en tableau, si WebGL
    manque ou si l'appareil est trop modeste.

11. **Hors ligne : inchangé.** Aucune donnée de docking n'est copiée sur le téléphone. Le module reste en ligne,
    conformément à l'ADR-0022. La collecte de terrain n'est pas touchée.

## Alternatives écartées

- **Machine de calcul séparée** (ADR-0022, VPS Hostinger KVM 4) : plus rapide et sans risque pour le site voisin, mais
  un coût mensuel récurrent et une seconde machine à administrer, à sauvegarder et à tenir à jour. Écartée par
  l'utilisatrice le 10 décembre 2026, qui a préféré mesurer avant de payer. Si l'étalonnage du point 5 déçoit, cet ADR
  n'empêche pas d'y revenir : ni le worker ni les tables ne changeraient, seule l'adresse de la base changerait.
- **Docking par dépôt de fichier**, comme J8 : aucun coût serveur, mais la préparation du récepteur et du ligand est
  précisément l'étape où se logent les erreurs silencieuses. L'automatiser et l'archiver est ce qui rend le résultat
  reproductible, ce que le cahier des charges exige explicitement.
- **Docking aveugle** sur toute la protéine : simple à proposer, mais il donne des scores ininterprétables et consomme
  beaucoup de calcul. Refusé au point 2.
- **Mol\*** comme visionneuse : plus complet et plus répandu, mais nettement plus lourd à embarquer pour un besoin qui
  se limite à afficher une protéine et quelques poses.
- **Un seuil d'affinité** marquant automatiquement les molécules « prometteuses » : ce serait la conclusion
  automatique que le § 2.4.16 interdit, et un seuil en kcal/mol n'a de sens ni d'une cible à l'autre, ni d'une taille
  de molécule à l'autre. Le classement, lui, est retenu au point 8 : c'est l'étiquette automatique qui est écartée,
  pas la mise en ordre.
- **Un docking sur plusieurs cœurs** (`--cpu` au-delà de 1) : le gain serait immédiat et gratuit, mais Vina perd son
  déterminisme quand ses fils se partagent un même calcul, et la reproductibilité exigée au § 2.4.5 tomberait. Le
  parallélisme a donc été déplacé d'un niveau, sur les couples (point 5).
- **Une machine louée à l'heure**, créée au lancement d'un lot et détruite à la fin : coût presque nul pour un usage
  occasionnel, mais c'est la variante la plus lourde à écrire et à exploiter — provisionnement, sécurisation,
  transfert des fichiers, destruction, et un worker qui doit savoir fonctionner dans deux modes. Écartée par
  l'utilisatrice le 10 décembre 2026 au profit du parallélisme mesuré sur la machine en service.

## Conséquences

- La rubrique 7 des rapports (ADR-0030) cesse d'être vide dès qu'un lot est accepté, **sans changer le format de
  l'instantané** : elle était déjà prévue. La liste « molécules retenues pour examen expérimental », le témoin et son
  RMSD vivent dans cette même rubrique, et non dans une rubrique nouvelle : le format `ethnovigil-rapport-2` reste
  donc inutile, conformément à la règle posée par l'ADR-0030.
- **Les cinq conditions du point 8 doivent être soumises à l'encadrement scientifique avant d'être codées.** L'accord
  obtenu porte sur le principe d'un classement ; l'efficacité du ligand et le re-docking du témoin n'en faisaient
  probablement pas partie, et ce sont eux qui distinguent un classement défendable d'un palmarès trompeur.
- Le serveur gagne deux dépendances conda-forge (`vina`, `meeko`), installées comme PostgreSQL, sans root. Le script
  de déploiement du worker doit les vérifier au démarrage, comme il vérifie déjà RDKit.
- **La durée d'un lot reste à mesurer, et aucune estimation ne sera affichée avant.** Un couple ordinaire se docke en
  dizaines de secondes à quelques minutes sur un cœur, ce qui placerait un lot de 50 molécules sur deux couples
  parallèles dans l'ordre de la dizaine de minutes plutôt que de l'heure — mais ce raisonnement n'est pas un
  chronométrage, et il ne doit pas être présenté comme tel à l'utilisateur. La taille du VPS doit d'abord être
  relevée et consignée dans `docs/deployment.md`, où elle manque.
- Les fichiers de poses occupent de la place : quelques dizaines de kilo-octets par couple. La rotation n'est pas
  nécessaire au départ, mais la taille du stockage privé doit être surveillée, comme celle des photos.
- La recette (§ 2.4.18) demandera une démonstration réelle : une plante validée, ses molécules acceptées, une cible
  justifiée, un lot exécuté et accepté. Elle ne peut avoir lieu qu'après la revue scientifique en attente.
