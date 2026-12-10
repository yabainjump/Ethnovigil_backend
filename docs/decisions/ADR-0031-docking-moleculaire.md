# ADR-0031 — Docking moléculaire : cibles validées, calcul bridé, poses archivées (J9)

## Statut

Proposé le 10 décembre 2026, avec la demande « attaquer J9 ».

L'utilisatrice a tranché le même jour le point qui conditionnait la conception : **le calcul tourne sur le VPS cPanel
déjà en service, bridé**, plutôt que sur une machine de calcul séparée ou par dépôt de fichier comme J8.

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
   exactes de Vina, Meeko, RDKit et Python. Rejouer un calcul avec ces mêmes entrées doit redonner les mêmes poses.

5. **Le calcul est bridé, parce que le serveur est partagé** (décision du 10 décembre 2026) :
   - **un seul docking à la fois** sur toute l'instance, par un verrou consultatif PostgreSQL ; les autres lots
     attendent leur tour en `pending` ;
   - **un seul cœur** par exécution (`--cpu 1`) et **priorité basse** (`nice`), pour que le site voisin reste servi ;
   - **durée maximale par couple** (10 minutes par défaut, réglable) : au-delà, le couple est marqué `failed` avec le
     code `timeout`, sans arrêter le reste du lot ;
   - **exhaustivité bornée** (8 par défaut, maximum 32) et **nombre de molécules borné par lot** (50 par défaut) ;
   - les quotas d'analyses par utilisateur de l'ADR-0022 s'appliquent sans changement.

   Ces valeurs vivent dans `insilico_settings` et sont modifiables par l'administrateur, sans redéploiement.

6. **Nouvelles tables** (migration additive, aucune table existante modifiée sauf la contrainte `kind` des analyses,
   étendue à `docking`) :
   - `docking_targets` : code PDB, chaîne, métadonnées figées, boîte, ligand de référence, hypothèse, statut de
     validation, décideur et motif ;
   - `docking_batches` : le lot (espèce, cible, paramètres, statut, lanceur), sur le modèle de `toxicity_submissions` ;
   - `docking_batch_molecules` : la liste figée des molécules soumises, avec le SMILES réellement utilisé ;
   - `docking_runs` : un couple molécule × cible (statut, empreintes, versions, durée, code d'erreur) ;
   - `docking_poses` : une pose (rang, affinité en kcal/mol, RMSD inférieur et supérieur), rattachée à son run.

7. **Les fichiers vont dans le stockage privé**, hors racine web, derrière la même abstraction que les photos et les
   fichiers de résultats (ADR-0009) : récepteur préparé, ligand préparé, poses. Ils ne sont servis qu'à un utilisateur
   authentifié et habilité, jamais en accès direct.

8. **Interprétation : rien n'est conclu.** L'interface et les rapports affichent, à côté de chaque score, la phrase
   déjà retenue pour la toxicologie, adaptée : *« Un score de docking mesure l'ajustement d'une structure dans un site
   de liaison, calculé par un logiciel. Il ne démontre ni liaison réelle, ni activité, ni toxicité, et ne vaut pas pour
   la plante entière. »* Aucun seuil d'affinité n'est présenté comme « bon » ou « actif ». Le classement par score est
   possible, mais il est explicitement présenté comme un ordre de calcul, non comme un ordre d'intérêt biologique.

9. **Validation humaine du résultat.** Un lot terminé passe en `awaiting_validation`. Un réviseur accepte ou rejette
   l'ensemble, avec un motif. Seuls les lots acceptés alimentent la rubrique 7 du rapport (ADR-0030) ; tant qu'aucun
   lot n'est accepté pour l'espèce, la rubrique continue d'afficher « non réalisé à ce stade ».

10. **Visualisation 3D servie par le site.** `3dmol` est installé en dépendance du frontend et servi depuis le
    domaine, jamais depuis un CDN, pour rester dans la CSP (ADR-0028). La vue charge le récepteur et les poses depuis
    l'API authentifiée. Elle est facultative : la page reste lisible et complète sans elle, en tableau, si WebGL
    manque ou si l'appareil est trop modeste.

11. **Hors ligne : inchangé.** Aucune donnée de docking n'est copiée sur le téléphone. Le module reste en ligne,
    conformément à l'ADR-0022. La collecte de terrain n'est pas touchée.

## Alternatives écartées

- **Machine de calcul séparée** (ADR-0022, VPS Hostinger KVM 4) : plus rapide et sans risque pour le site voisin, mais
  un coût mensuel récurrent et une seconde machine à administrer, à sauvegarder et à tenir à jour. Écartée par
  l'utilisatrice le 10 décembre 2026. Si le bridage se révèle trop lent, cet ADR n'empêche pas d'y revenir : le worker
  et les tables ne changeraient pas, seule l'adresse de la base changerait.
- **Docking par dépôt de fichier**, comme J8 : aucun coût serveur, mais la préparation du récepteur et du ligand est
  précisément l'étape où se logent les erreurs silencieuses. L'automatiser et l'archiver est ce qui rend le résultat
  reproductible, ce que le cahier des charges exige explicitement.
- **Docking aveugle** sur toute la protéine : simple à proposer, mais il donne des scores ininterprétables et consomme
  beaucoup de calcul. Refusé au point 2.
- **Mol\*** comme visionneuse : plus complet et plus répandu, mais nettement plus lourd à embarquer pour un besoin qui
  se limite à afficher une protéine et quelques poses.
- **Un seuil d'affinité** marquant les molécules « prometteuses » : ce serait exactement la conclusion automatique que
  le § 2.4.16 interdit.

## Conséquences

- La rubrique 7 des rapports (ADR-0030) cesse d'être vide dès qu'un lot est accepté, **sans changer le format de
  l'instantané** : elle était déjà prévue. Le format `ethnovigil-rapport-2` n'est pas nécessaire.
- Le serveur gagne deux dépendances conda-forge (`vina`, `meeko`), installées comme PostgreSQL, sans root. Le script
  de déploiement du worker doit les vérifier au démarrage, comme il vérifie déjà RDKit.
- Les calculs seront **lents** : un seul cœur, un seul lot à la fois. Un lot de 50 molécules sur une cible peut occuper
  le serveur plusieurs heures. C'est le prix du choix d'hébergement, et il doit être annoncé dans l'interface
  (estimation de la durée au lancement) pour que personne ne croie à un blocage.
- Les fichiers de poses occupent de la place : quelques dizaines de kilo-octets par couple. La rotation n'est pas
  nécessaire au départ, mais la taille du stockage privé doit être surveillée, comme celle des photos.
- La recette (§ 2.4.18) demandera une démonstration réelle : une plante validée, ses molécules acceptées, une cible
  justifiée, un lot exécuté et accepté. Elle ne peut avoir lieu qu'après la revue scientifique en attente.
