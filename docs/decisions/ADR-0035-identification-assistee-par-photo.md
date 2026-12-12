# ADR-0035 — Identification assistée d'une plante à partir d'une photo (J11)

## Statut

Proposé le 12 décembre 2026, à la demande de l'utilisatrice : « pendant la collecte, au niveau des images des
plantes à ajouter, l'IA doit être en mesure d'analyser la plante et dire de quelle plante il s'agit ». La voie
retenue est la **voie 2** — interroger un modèle multimodal existant — et non l'entraînement d'un modèle propre.

En attente de validation, et à soumettre à l'encadrement scientifique : c'est leur thèse qui porterait le risque
d'une identification fausse.

## Contexte

Le besoin figure au cahier des charges et l'[ADR-0011](ADR-0011-referentiel-validation-et-pipeline-ia.md) l'a cadré
le 30 octobre 2026, puis écarté faute de modèle : « Aucun modèle n'est livré faute de dataset camerounais validé et
mesuré. L'endpoint de prédiction retourne explicitement `503`. Aucun score simulé ou nom botanique inventé n'est
présenté. »

Ce qui existe déjà et que cet ADR ne refait pas :

- **la file de propositions d'identification** (J4) : un collecteur propose un nom, un réviseur confirme, corrige ou
  rejette, avec motivation obligatoire ;
- **le pipeline de jeu de données** : photo rattachée à une espèce validée, licence, base de consentement,
  dédoublonnage par empreinte, répartition déterministe train/validation/test, revue humaine ;
- **l'écran « Préparation IA »**, qui affiche aujourd'hui « modèle validé : Non ».

Ce qui a changé depuis octobre : un modèle multimodal est accessible par l'API Claude, déjà intégrée par
l'[ADR-0034](ADR-0034-couche-ia-documentaire.md). Il n'est pas entraîné sur la flore camerounaise.

## Ce que cette décision coûte, dit franchement

L'ADR-0034, accepté le même jour, pose que **rien de ce que le terrain produit ne sort vers un fournisseur d'IA**.
Une photo prise pendant une enquête est une donnée de terrain. Cet ADR **amende cette frontière** pour un cas
précis, et il faut le voir pour ce que c'est : une exception, pas une évolution naturelle.

Trois risques, qu'aucune précaution n'annule complètement :

1. **Un nom plausible et faux.** Un modèle généraliste produira toujours un nom, et il sera crédible. C'est plus
   dangereux que pas de nom du tout, parce qu'un enquêteur pressé le recopiera. C'est le risque principal, et il
   est scientifique, pas technique.
2. **Ce que montre la photo.** Une photo de terrain peut porter des coordonnées GPS dans ses métadonnées, montrer
   une main, un visage, une maison, un champ reconnaissable.
3. **La dépendance.** Une identification assistée confortable peut décourager le travail d'herbier et de clé
   botanique dont la thèse a besoin.

## Décision

1. **Une proposition, jamais une identification.** Le modèle alimente la file existante de propositions
   d'identification. Il ne modifie aucune observation, n'écrit aucun nom dans une fiche, et ne crée aucune espèce
   au catalogue. Le réviseur confirme, corrige ou rejette, comme pour une proposition humaine.

2. **Le nom proposé n'est jamais recopié automatiquement** dans le champ « nom présumé » de l'observation. Il
   s'affiche à côté, et le collecteur doit l'y porter lui-même s'il le juge bon.

3. **Plusieurs candidats, jamais un seul.** La réponse présente au plus cinq candidats, avec pour chacun ce qui, sur
   la photo, soutient ou contredit l'hypothèse. Un seul nom affiché seul se lit comme une réponse ; une liste se lit
   comme une piste.

4. **Aucun pourcentage de confiance.** Le modèle n'a pas de calibration sur cette flore : un « 87 % » serait
   inventé. Le niveau s'exprime en mots — « hypothèse à vérifier », « plusieurs genres possibles », « photo
   insuffisante » — et l'absence de réponse est une réponse valable.

5. **Seuls les pixels partent.** Le serveur ré-encode l'image avant tout envoi et en retire toutes les métadonnées :
   position, date, appareil, orientation, vignette. Ne partent jamais : le nom local relevé, l'enquête,
   l'observation, le répondant, la localité, la date de collecte, l'identité de l'enquêteur. Le modèle reçoit une
   image et une consigne, rien d'autre — pas même le pays.

6. **Seules les vues botaniques sont envoyées.** Une photo ne peut partir que si son type de vue est botanique
   (plante entière, feuille, fleur, fruit, écorce). Avant le premier envoi d'une session, le collecteur confirme que
   la photo ne montre aucune personne. Ce n'est pas une garantie — c'est une responsabilité, et elle est tracée.

7. **Jamais automatique.** Aucune analyse ne part à la prise de vue ni au transfert. Le collecteur la demande
   explicitement, photo par photo, et en ligne seulement. Hors ligne, la fonction est absente de l'écran, et
   l'application ne met rien en file d'attente pour plus tard.

8. **Ouverte aux collecteurs**, parce que c'est l'enquêteur qui est devant la plante, avec un quota par utilisateur
   et par jour. Les réviseurs et l'administrateur y accèdent aussi depuis la file de revue.

9. **Avertissement permanent, et exact.** Sous chaque réponse : le modèle n'est pas entraîné sur la flore
   camerounaise, il n'a pas été mesuré sur elle, et sa proposition ne remplace ni une clé botanique, ni un herbier,
   ni l'avis d'un botaniste. Cette phrase ne se referme pas et ne se désactive pas.

10. **Traçabilité.** Chaque analyse conserve le fournisseur, le modèle, sa version, la date, l'empreinte de l'image
    envoyée après nettoyage, l'identifiant de la réponse et le demandeur. Une proposition acceptée garde le lien
    vers l'analyse qui l'a suggérée : on doit pouvoir savoir, plus tard, quelles identifications du jeu de données
    ont commencé par une suggestion de machine.

11. **L'ADR-0011 n'est pas abrogé.** L'entraînement d'un modèle sur un jeu camerounais validé reste la voie de fond,
    et le pipeline de jeu de données continue. `POST /v1/ai/predict` continue de répondre `503` : il désigne ce
    modèle-là, qui n'existe toujours pas. La présente fonction est distincte et porte un autre nom.

12. **Rien de tout cela n'entre dans un rapport.** Une suggestion de modèle n'apparaît ni dans les rapports par
    plante, ni dans les statistiques, ni dans les exports, tant qu'un réviseur ne l'a pas transformée en
    identification confirmée — auquel cas c'est son identification, pas celle du modèle.

## Conséquences

- La frontière de l'ADR-0034 n'est plus absolue : elle devient « aucune donnée de terrain, sauf les pixels d'une
  photo botanique, nettoyés, sur demande explicite ». `docs/security.md` doit le dire en ces termes.
- Une table nouvelle est nécessaire pour les analyses et leur traçabilité ; `identification_proposals` reçoit un
  lien facultatif vers l'analyse d'origine.
- Le coût est à la photo, et il n'est pas négligeable : le quota du point 8 est la seule borne.
- La rétention standard du fournisseur s'applique à des images de terrain. C'est le point le plus lourd de cet ADR,
  et il doit être présenté comme tel à l'encadrement.

## Points à trancher avant d'écrire le code

1. **Le quota par collecteur et par jour** : combien de photos ? Une dizaine suffit-elle pour aider sans ouvrir la
   porte à l'usage systématique ?
2. **Faut-il demander l'accord du répondant** quand la photo est prise chez lui, avant d'envoyer l'image à un
   service extérieur ? La base de consentement du pipeline de jeu de données existe déjà pour un usage voisin.
3. **Faut-il restreindre aux espèces déjà au catalogue** — le modèle choisit alors dans une liste fermée, ce qui
   réduit les noms fantaisistes mais interdit de signaler une plante absente du catalogue, qui est précisément ce
   qu'une enquête de terrain peut rencontrer.
