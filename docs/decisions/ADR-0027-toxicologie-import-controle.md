# ADR-0027 — Toxicologie prédictive par import contrôlé (J8)

## Statut

Accepté le 25 novembre 2026, avec la demande « passons au J8 ». L'utilisatrice a retenu, parmi quatre options présentées :
- l'**import contrôlé** plutôt qu'un appel automatisé ou un modèle local ;
- le découpage **J8 (toxicologie) puis J8.1 (rapports)** ;
- les rapports en **PDF et CSV**, l'Excel s'ouvrant depuis un CSV.

Cet ADR met en œuvre le module 2 de l'ADR-0022 (§ 2.4.4 du cahier des charges in silico). Il ne remplace aucune décision acceptée.

**Amendé le 22 décembre 2026 : un fichier par molécule, et non un fichier par lot.** Le premier fichier réel de
ProTox 3.0 a démenti l'hypothèse centrale du point 2 ci-dessous. Décision prise par la responsable du projet, après
présentation des deux voies possibles.

- **Ce que le fichier réel montre.** L'export de l'interface web porte les colonnes `Classification`, `Target`,
  `Shorthand`, `Prediction`, `Probability` — et **aucune ne nomme la molécule**. Le formulaire n'en accepte qu'une à
  la fois : `Tamoxifen,Aspirin is not a valid Pubchem-Name`. Le format à cinq colonnes décrit par la FAQ, avec sa
  colonne `input`, est celui du **script d'API**, qui n'existe plus : `comptox.charite.de/protox3/protox3_api.py`
  redirige (301) vers `tox.charite.de`, qui répond **404**. Vérifié le 22 décembre 2026.
- **Ce que le point 5 prévoyait ne suffit pas.** Il annonçait qu'un écart de format serait « une correction de
  données, sans migration ». C'est vrai du classement des points — corriger le profil fait lire les 45 lignes du
  fichier réel, mesuré — mais faux de la molécule : la colonne `input` est **exigée par le code**, et aucun réglage
  de profil n'invente une colonne absente.
- **Décision.** Le **lot reste** : il fige les molécules à soumettre et porte la revue. Ce qui change, c'est le
  dépôt : **un fichier par molécule du lot**, la molécule étant désignée dans l'application au moment du dépôt, et
  non lue dans le fichier. Le lot accepte un fichier après l'autre ; chacun est importé pour sa seule molécule.
- **Voie écartée : la fusion à la main.** Le chercheur aurait assemblé les fichiers dans un tableur en ajoutant une
  colonne `input`, sans aucune ligne de code. Écartée parce que le rapprochement par InChIKey rejette une molécule
  **inconnue** mais ne détecte pas une molécule **intervertie** : coller le mauvais SMILES devant le bon bloc
  attribuerait silencieusement une hépatotoxicité à la mauvaise molécule. Dans un projet de phytovigilance, c'est
  l'erreur à rendre impossible, pas à rendre probable.
- **Garde-fou du rattachement.** Si un fichier rattaché à une molécule en nomme malgré tout une autre — cas d'un
  fichier produit par le script d'API, ou d'un fichier fusionné —, ses lignes sont **écartées et comptées**, jamais
  attribuées. Le compte rendu du lot les nomme.
- **Deux familles absentes de l'export, et ce n'est pas un défaut de lecture.** Le fichier réel ne contient ni la
  toxicité aiguë (DL50 et classe) ni les 16 cibles, que ProTox calcule pourtant toujours : le bouton de
  téléchargement n'exporte que le tableau des modèles additionnels. Le point 4 s'applique tel quel — ces tables
  restent vides et s'affichent « non renseigné », plutôt que d'être comblées.
- **Choix des molécules du lot.** Puisqu'une soumission demande environ sept minutes de navigateur par molécule,
  figer les centaines de molécules acceptées d'une espèce rendrait tout lot incomplet par construction. Le lot est
  donc créé sur une **sélection** de molécules, les premières du classement de J9 en pratique. À défaut de sélection,
  le comportement d'origine — toutes les molécules acceptées — est conservé.
- **Une demande à la Charité reste ouverte** : leur FAQ annonce un script qui n'existe plus. S'il revient, le format
  à colonne `input` redevient lisible sans rien changer — les deux jeux d'en-têtes sont acceptés.

## Contexte

Le cahier des charges demande des prédictions automatiques de toxicité aiguë, hépatique, rénale, cellulaire, de mutagénicité, de génotoxicité et de cancérogénicité, sur les molécules sélectionnées. Le § 2.4.16 pose un non-négociable : **ne jamais inventer un score, une classe ou une confiance absents de la sortie du modèle**, et toujours afficher le modèle, sa version, la date et les limites.

Trois outils ont été vérifiés le 25 novembre 2026. Aucun ne permet aujourd'hui une automatisation complète couvrant ces points :

| Outil | Couverture | Accès automatisé | Conclusion |
|---|---|---|---|
| **ProTox 3.0** (Charité Berlin) | Complète : toxicité aiguë (DL50 et classe), hépato-, néphro-, neuro-, cardio- et cytotoxicité, mutagénicité, cancérogénicité, immunotoxicité, 12 voies Tox21, événements moléculaires initiateurs, cytochromes | Le script d'interrogation annoncé par la FAQ (`protox3_api.py`) renvoie 404 sur les deux domaines. Le formulaire web conserve le choix des modèles dans le navigateur (`localStorage`), donc il n'est pas reproductible par une requête. Limite annoncée : 250 requêtes par jour et par adresse IP. Service réservé aux usages académiques et non commerciaux ; site sous licence CC BY-ND 4.0 | Automatisation impossible aujourd'hui, et imiter le formulaire irait contre les conditions du service |
| **TEST** (US EPA) | Partielle : dose létale orale chez le rat, test d'Ames, toxicité du développement, écotoxicité, propriétés physico-chimiques. **Ni hépato-, ni néphro-, ni cancérogénicité** | Dépôt GitHub sans fichier de licence ; installateur fourni pour Windows seulement ; aucune exécution en ligne de commande documentée | Écarté pour J8 : ne couvre pas l'essentiel du besoin |
| **OPERA** | Propriétés physico-chimiques, ADME, récepteurs (CERAPP, CoMPARA) | Ligne de commande, domaine d'applicabilité fourni | Hors sujet pour la toxicité d'organe |

L'ADR-0022 (point 9) prévoyait déjà ce cas : « Un outil sans accès automatisable autorisé reste manuel, comme POWO et APD. »

## Décision

1. **Import contrôlé.** Le chercheur exécute l'outil lui-même, puis dépose son fichier de résultats dans EthnoVigil. La plateforme n'exécute aucun modèle de toxicité et n'interroge aucun service de prédiction.
2. **Lot figé.** Créer un lot enregistre la liste exacte des molécules **acceptées en phytochimie** (J7), avec la structure réellement soumise. Le fichier de résultats est ensuite rapproché de cette liste, et non de l'état courant du dossier, qui peut changer entre-temps. Un seul lot par espèce et par outil peut attendre son fichier. *Amendé le 22 décembre 2026 : le lot est créé sur une sélection de ces molécules, et reçoit **un fichier par molécule** plutôt qu'un fichier unique.*
3. **Lecture par le serveur de calcul.** Le dépôt crée un job `toxicity_import`. Le worker Python :
   - relit le fichier depuis le stockage privé et **vérifie son empreinte SHA-256** ;
   - rattache chaque ligne à la molécule désignée au dépôt ; pour un fichier qui couvre plusieurs molécules, il rapproche chaque ligne par InChIKey recalculé avec RDKit, ce qui reconnaît la même structure écrite autrement *(amendé le 22 décembre 2026)* ;
   - écrit une prédiction par couple (molécule, point étudié), **en attente de validation**.

   Une ligne sans correspondance ou sans point étudié est comptée et écartée, jamais devinée. Un fichier dont aucune ligne ne correspond est refusé : il vient probablement d'un autre lot.
4. **Rien n'est complété.** `outcome`, `numeric_value`, `unit`, `class_label` et `probability` sont nullables et ne sont remplis que si le fichier les contient. Une confiance absente s'affiche « confiance non fournie », jamais zéro. Une probabilité hors de l'intervalle 0–1 est écartée : elle signale un format mal interprété. La ligne d'origine est conservée telle quelle (`raw_row`).
5. **Format décrit par un profil, pas par le code.** `science/toxicity-profiles.json` décrit les colonnes, les familles de points et les valeurs actif/inactif de chaque outil. Le profil `protox3` a été écrit d'après la FAQ publique du service ; le profil `generic` accepte tout fichier comportant une entrée, un point étudié et une prédiction. *Amendé le 22 décembre 2026 : **le profil a été confronté à un fichier réel** et corrigé en conséquence. La correction de profil a suffi pour les familles de points, mais pas pour la molécule — voir l'amendement en tête d'ADR.*
6. **Provenance affichée partout.** Chaque prédiction porte le nom du modèle, la version de l'outil saisie par le chercheur et la date du calcul. Le lot conserve le nom du fichier, sa taille et son empreinte.
7. **Validation humaine.** Les prédictions restent en attente jusqu'à la décision d'un réviseur ou de l'administrateur, prise molécule par molécule et auditée. Un lot dont toutes les prédictions sont examinées passe à « terminé ».
8. **Avertissement permanent.** Un texte unique, servi par l'API, accompagne la rubrique : les prédictions viennent d'un modèle informatique appliqué à la seule structure chimique, elles ne mesurent rien, ne valent pas pour la plante entière, ne décrivent pas un risque pour une personne, et une prédiction négative n'exclut pas un danger.
9. **En ligne uniquement.** Contrairement aux molécules de J7, les prédictions ne sont pas copiées sur l'appareil : ce sont des résultats de modèles, à lire avec leur contexte et leurs limites. La rubrique indique qu'elle demande une connexion.

## Alternatives écartées

- **Imiter le formulaire web de ProTox** : le service n'expose pas ce chemin, le choix des modèles n'y transite pas, et sa limite journalière comme ses conditions d'usage visent un emploi interactif. Fragile et contraire à l'esprit du service.
- **Embarquer un modèle de toxicité** : les projets libres trouvés sont partiels, non maintenus, et aucun ne couvre l'hépato- ou la néphrotoxicité. Afficher leurs sorties comme des prédictions fiables serait trompeur.
- **Attendre un accès automatisé** : une demande à la Charité reste possible, mais elle ne peut pas conditionner le calendrier de la thèse. L'import contrôlé restera de toute façon utile pour les outils sans API.
- **Accepter les prédictions sans revue** : contraire au § 2.4.8 et au reste de la plateforme.

## Conséquences

- Le chercheur fait une manipulation hors de l'application : télécharger la liste, lancer l'outil, enregistrer le fichier. La rubrique l'énonce en trois étapes numérotées.
- La traçabilité est au moins aussi bonne qu'avec un appel automatisé : le fichier d'origine est archivé avec son empreinte, et la version de l'outil est saisie explicitement.
- La limite de 250 requêtes par jour de ProTox cesse d'être un problème : c'est le chercheur qui l'observe, dans son usage interactif normal.
- Les fichiers déposés sont conservés avec leur lot, y compris après annulation : ils expliquent ce qui a été lu. Ils vivent dans le stockage privé (`MEDIA_STORAGE_PATH`), hors racine web, comme les photographies.
- Le profil ProTox devra être confronté à un fichier réel lors de la première utilisation, et corrigé si nécessaire. C'est une correction de données, sans migration.
- Si un accès automatisé devient disponible, il s'ajoutera comme un second moyen d'alimenter les mêmes tables, sans changer ni le modèle de données ni l'interface.
