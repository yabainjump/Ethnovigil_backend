# ADR-0035 — Identification assistée d'une plante à partir d'une photo (J11)

## Statut

Proposé le 12 décembre 2026, à la demande de l'utilisatrice : « pendant la collecte, au niveau des images des
plantes à ajouter, l'IA doit être en mesure d'analyser la plante et dire de quelle plante il s'agit ». La voie
retenue est la **voie 2** — interroger un modèle multimodal existant — et non l'entraînement d'un modèle propre.

**Accepté le 13 décembre 2026** par l'utilisatrice, qui a choisi de démarrer J11 et a tranché le même jour les
trois points qui bloquaient l'écriture du code (points 13 à 15 ci-dessous).

**Reste à soumettre à l'encadrement scientifique** : c'est leur thèse qui porterait le risque d'une identification
fausse, et la rétention standard du fournisseur s'applique à des images de terrain. L'acceptation ci-dessus ouvre
l'écriture du code ; elle ne vaut pas accord de l'encadrement, et la fonction ne doit pas être mise à la
disposition des collecteurs en production avant cet accord.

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
   (plante entière, feuille, fleur, fruit, écorce, racine — la racine ajoutée le 13 décembre 2026, voir l'amendement). Avant le premier envoi d'une session, le collecteur confirme que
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

13. **Quota : dix photos par collecteur et par jour.** Le coût est à la photo et ce quota en est la seule borne.
    Dix suffisent pour les plantes vraiment incertaines d'une journée de terrain, et ne permettent pas de
    photographier systématiquement tout ce qu'on croise — ce qui est la forme concrète du risque de dépendance.
    La borne est réglable depuis la console d'administration, par le mécanisme posé pour l'aide documentaire
    (ADR-0034, point 9), avec des compteurs **distincts** : une analyse de photo et une demande documentaire ne
    coûtent pas la même chose et ne servent pas les mêmes personnes.

14. **L'accord du répondant est demandé observation par observation.** Le formulaire de consentement de l'enquête
    mentionne l'envoi possible de photographies de plantes à un service extérieur, et chaque observation porte une
    case disant si le répondant l'accepte. **Sans cette case, la fonction est absente de l'écran** pour les photos
    de cette observation : ce n'est pas un avertissement que l'on passe, c'est une condition. Un consentement
    général seul a été écarté parce qu'il retire au répondant la possibilité de refuser pour une plante en
    particulier ; l'absence de tout accord spécifique a été écartée parce qu'une photo prise chez quelqu'un reste
    prise chez lui, même nettoyée, et que cela devrait pouvoir se défendre devant un comité d'éthique.

15. **Le modèle propose librement, mais ce qu'il nomme hors catalogue est marqué comme tel.** La liste n'est pas
    fermée aux espèces du catalogue : une enquête de terrain rencontre précisément des plantes qui n'y sont pas, et
    les fermer reviendrait à rendre la fonction muette là où elle serait la plus utile. En contrepartie, tout
    candidat absent du catalogue est affiché comme absent, et une proposition hors catalogue **ne peut pas être
    acceptée** tant qu'un réviseur n'a pas créé la fiche d'espèce correspondante. Le risque principal de cet ADR —
    un nom plausible et faux — n'est donc pas masqué : il est rendu visible à l'endroit où quelqu'un décide.

## Amendement du 13 décembre 2026 — « ré-encode » devient « reconstruit et vérifie »

Le point 5 écrit que le serveur **ré-encode** l'image. Ce qu'il fait réellement est plus étroit, et le dire est
nécessaire : il **reconstruit** le fichier en ne gardant que les segments nécessaires au décodage — pour un JPEG,
les tables et les pixels ; pour un PNG, `IHDR`, `PLTE`, `IDAT`, `IEND`, `tRNS` — puis **relit son propre résultat**
et refuse l'envoi s'il y subsiste le moindre segment non essentiel.

Pourquoi ne pas ré-encoder : un ré-encodage demande un décodeur d'image, donc `sharp` ou l'équivalent, c'est-à-dire
une dépendance native sur un VPS cPanel partagé où l'on ne contrôle ni la version de Node ni la chaîne de
compilation. Le gain serait nul sur les risques nommés au point 2 du présent ADR : position, date, appareil,
orientation et vignette vivent tous dans les segments supprimés, jamais dans les pixels. Le nettoyage, lui, est
vérifiable par un test — `src/ai/ai-photo-image.spec.ts` fabrique des images portant une position GPS et un numéro
de série d'appareil, puis vérifie que ces chaînes ne sont plus dans les octets — ce qu'un ré-encodage opaque ne
serait pas.

Ce que cet amendement ne change pas : aucune image non nettoyée ne peut partir, et une image dont le nettoyage
laisse un résidu n'est pas envoyée du tout.

**La racine est ajoutée aux vues envoyables**, par décision de l'utilisatrice le 13 décembre 2026 : le point 6
énumérait « plante entière, feuille, fleur, fruit, écorce », et la colonne `botanical_photos.type` connaissait aussi
`root` sans que l'ADR le nomme. Une racine photographiée est aussi botanique qu'une écorce, elle porte souvent ce
qui permet de trancher, et elle n'ajoute aucun risque que l'écorce ne porte déjà. Le point 6 se lit donc avec six
vues. `other` reste exclu : une photo « autre » peut montrer n'importe quoi, y compris des personnes.

La confirmation du point 6 — « aucune personne n'apparaît sur cette photographie » — est demandée une fois par
session d'écran, et non à chaque envoi : répétée à chaque photo, elle serait cochée sans être lue. Ce qui est tracé
est la demande elle-même, qui ne peut pas exister sans la confirmation, et non une case enregistrée séparément.

## Mise en œuvre

| Fichier | Rôle |
| --- | --- |
| `src/ai/ai-photo-image.ts` | Nettoyage et vérification du nettoyage (point 5). Aucune dépendance native. |
| `src/ai/ai-photo.prompt.ts` | Consigne envoyée et lecture de la réponse : bornes des points 3 et 4, tenues par le code. |
| `src/ai/ai-photo.service.ts` | Droits, accord, type de vue, quota, nettoyage, appel, traçabilité (points 5 à 10, 13, 14). |
| `src/ai/ai-photo.controller.ts` | `POST /api/v1/ai/photo-identifications`, `GET …/observations/:id`. |
| `src/ai/ai-quota.service.ts` | Compteurs de photos, distincts de ceux de l'aide documentaire (point 13). |
| `src/database/migrations/1764800000000-photo-identification.ts` | `photo_identifications`, `observations.ai_photo_consent`, lien facultatif depuis `identification_proposals`, bornes. |
| `src/validation/validation.service.ts` | Une proposition peut citer une analyse, à condition d'en reprendre un candidat mot pour mot (points 10 et 15). |
| `src/app/core/models/ai-photo.model.ts` (frontend) | Ce que l'écran affiche, et pourquoi il n'affiche rien. |
| `src/app/features/observations/photo-identification.component.ts` | Le panneau, absent sans accord (point 14). |

Le point 15 ne demandait aucun code nouveau : `ValidationService.decide` refusait déjà de confirmer une proposition
sans espèce **validée**. Un candidat hors catalogue reste donc une proposition en attente tant que la fiche
d'espèce n'existe pas — ce qui est exactement l'arbitrage demandé.

Reste à faire avant toute mise à disposition : l'accord de l'encadrement scientifique (voir Statut), l'application
de la migration en production, et la pose d'une clé de fournisseur sur le serveur. Sans clé, la fonction se déclare
indisponible et l'écran ne la propose pas.

## Conséquences

- La frontière de l'ADR-0034 n'est plus absolue : elle devient « aucune donnée de terrain, sauf les pixels d'une
  photo botanique, nettoyés, sur demande explicite ». `docs/security.md` doit le dire en ces termes.
- Une table nouvelle est nécessaire pour les analyses et leur traçabilité ; `identification_proposals` reçoit un
  lien facultatif vers l'analyse d'origine.
- Le coût est à la photo, et il n'est pas négligeable : le quota du point 8 est la seule borne.
- La rétention standard du fournisseur s'applique à des images de terrain. C'est le point le plus lourd de cet ADR,
  et il doit être présenté comme tel à l'encadrement.

## Points tranchés le 13 décembre 2026

Les trois points qui bloquaient l'écriture du code ont été tranchés par l'utilisatrice et sont inscrits dans la
décision ci-dessus : le quota (point 13), l'accord du répondant (point 14) et le rapport au catalogue (point 15).

Reste ouvert, et il ne dépend pas de nous : **l'accord de l'encadrement scientifique**, à qui les trois risques et
la rétention des images doivent être présentés tels qu'ils sont écrits plus haut.
