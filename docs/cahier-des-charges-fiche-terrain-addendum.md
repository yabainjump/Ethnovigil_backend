# Addendum au cahier des charges — Fiche d’enquête terrain (J5.3)

Reçu le 19 novembre 2026 : « Fiche d’enquête ethnobotanique et de phytovigilance », version du 10 novembre 2026. Cet addendum complète `Cahier_des_charges_fonctionnel.docx`, qui n’est pas modifié. Il compare chaque champ de la fiche papier au modèle livré en J5/J5.1 (ADR-0019) et propose les évolutions nécessaires. La décision de modélisation est l’ADR-0021, acceptée le 20 novembre 2026. Elle est implémentée au jalon J5.3 (20 novembre 2026) : les champs « Manquant » et « Partiel » ci-dessous sont désormais saisis, sauf la liste de localités modifiable par l’administrateur et les définitions de la gravité (voir « Mise en œuvre » dans l’ADR-0021). Les tableaux décrivent l’écart constaté avant J5.3.

## Principes repris de la fiche

- Une fiche décrit **un entretien avec un informateur, à propos d’une plante**, et éventuellement d’un effet indésirable. Dans EthnoVigil, elle correspond donc à une **observation** d’une enquête, l’enquête restant la mission de terrain (lieu, enquêteur, objectif).
- Les choix proposés deviennent des **listes fermées avec « Autre » et « Inconnu »**, comme en J5.1. Le texte libre historique reste conservé.
- L’informateur (qui parle) et le patient (qui a présenté l’effet) sont **deux personnes potentiellement distinctes** : un tradipraticien peut rapporter le cas d’un patient.
- Les paroles du répondant restent sans interprétation automatique. La fiche n’introduit aucune inférence de causalité.

## Correspondance champ par champ

Légende : **Couvert** = déjà saisi tel quel ; **Partiel** = saisi autrement ou incomplètement ; **Manquant** = absent du modèle.

### Section 1 — Informations générales et démographiques

| Champ de la fiche | Modèle actuel | État | Évolution proposée |
|---|---|---|---|
| N° de la fiche | Code d’enquête `ENQ-…` (par enquête) | Manquant | Numéro de fiche facultatif par observation, unique dans l’enquête |
| Date de l’enquête | `collectedAt` de la source, dates de l’enquête | Couvert | — |
| Enquêteur | `investigatorName` de l’enquête | Couvert | — |
| Localité ou arrondissement (Bangangté, Bazou, Banekane, Banngoulap, autre) | `subdivision` et `locality` en texte libre | Partiel | Liste de localités proposées, configurable, avec « Autre » et saisie libre |
| Profil de l’informateur | `type` de source (observation directe, entretien, littérature, autre) | Manquant | Liste fermée : tradipraticien ou herboriste, vendeur de plantes au marché, patient ou ménage, professionnel de santé, autre |
| Sexe | — | Manquant | M, F, non renseigné |
| Âge | — | Manquant | Âge réel facultatif et borné, et tranche d’âge obligatoire pour l’analyse (voir « Tranches d’âge ») |

### Section 2 — Caractéristiques botaniques et usages

| Champ de la fiche | Modèle actuel | État | Évolution proposée |
|---|---|---|---|
| Nom local | `localName` | Couvert | — |
| Langue locale (Medumba, autre) | `localNameLanguage` en texte libre | Partiel | Medumba proposé en premier choix, saisie libre conservée |
| Nom scientifique présumé | `presumedScientificName` | Couvert | — |
| Lieu de récolte (forêt, champ ou jardin, bord de route ou jachère, marché, autre) et village ou lieu-dit | `plantOrigins` : sauvage, cultivée, achetée… | Partiel : l’origine n’est pas le lieu | Nouvelle liste « lieu de récolte » et texte « village ou lieu-dit ». `plantOrigins` est conservé |
| Période de récolte (saison sèche, saison des pluies, toute l’année) et mois | — | Manquant | Liste de saisons et mois facultatif |
| Parties utilisées | `plantParts` | Couvert | « Écorces de tige » correspond à Écorce, « Fruits ou graines » à Fruit et Graine |
| Mode de préparation | `preparationMethods` | Partiel | Ajouter « macération à froid dans l’eau » et « macération alcoolique (vin de palme, arki) ». Renommer en « Trituration ou poudre » et « Cataplasme ou usage externe » |
| Plante seule ou en mélange : noms des autres plantes, substances (miel, sel, citron, alcool, autre), fréquence du mélange (toujours, souvent, parfois) | Texte libre `reportedPreparation` seulement | Manquant | Statut de mélange, noms des plantes associées, substances en choix multiple, fréquence |
| Voie d’administration (orale, cutanée ou friction, lavement ou rectale, oculaire ou auriculaire) | `administrationRoutes` | Partiel | Ajouter « rectale (lavement) » et « auriculaire ». Renommer en « Cutanée ou friction » |
| Posologie habituelle | Quantités, fréquence et durée (J5.1) | Couvert | — |
| Indications revendiquées | `reportedIndication` | Couvert | — |

### Section 3 — Notification de l’effet indésirable (une manifestation rapportée)

| Champ de la fiche | Modèle actuel | État | Évolution proposée |
|---|---|---|---|
| Description détaillée des symptômes | `reportedTerm`, verbatim obligatoire | Couvert | — |
| Système touché (plusieurs choix) | `bodySystem`, un seul choix | Partiel | Passer à un choix multiple. L’ancien champ reste lisible (voir ADR-0021) |
| Délai d’apparition : immédiat (< 2 h), précoce (2 à 24 h), tardif (> 24 h ou prises répétées) | `onsetDelay` en texte libre | Partiel | Catégorie fermée, avec le texte libre conservé |
| Dose prise au moment de l’effet et comparaison à la dose habituelle (identique, supérieure, inférieure, inconnue) | — | Manquant | Quantité en texte borné et comparaison fermée |
| Nombre de prises avant l’effet ; durée du traitement en jours | — (`duration` est la durée de la manifestation) | Manquant | Deux entiers facultatifs et bornés |
| Gravité estimée (légère, modérée, sévère), avec définitions | `severity` | Couvert | Afficher les définitions de la fiche comme aide à la saisie |
| Évolution : guérison sans séquelle, séquelles, décès, inconnue | `evolution` : disparue, en amélioration, persistante, en aggravation, inconnue | Partiel | Ajouter « guérison sans séquelle », « séquelles » et « décès » comme valeurs distinctes. « Disparue » est conservée et définie comme « épisode unique, ne s’est plus reproduit » (décision du 19 novembre 2026) |

### Section 4 — Facteurs de risque et prises concomitantes

| Champ de la fiche | Modèle actuel | État | Évolution proposée |
|---|---|---|---|
| Profil du patient : enfant (< 12 ans), adulte, personne âgée (> 60 ans), femme enceinte (mois de grossesse), femme allaitante | — | Manquant | Âge réel facultatif et tranche d’âge du patient (mêmes tranches que l’informateur), grossesse avec mois facultatif et allaitement, au niveau de la manifestation |
| Plantes déconseillées chez la femme enceinte (oui, non, ne sait pas) | — | Manquant | Réponse de l’informateur, au niveau de l’entretien |
| Plantes déconseillées chez l’enfant (oui, non, ne sait pas) | — | Manquant | Idem |
| Prises concomitantes | `concomitantStatus` et produits typés (J5) | Couvert | — |

## Tranches d’âge

Décision du 19 novembre 2026 : l’âge réel peut être saisi, mais **l’étude se fait par tranche d’âge**. Les mêmes tranches servent pour l’informateur et pour le patient.

- Si l’âge réel est saisi, la tranche en est déduite automatiquement. Ce calcul est un simple classement, pas une interprétation.
- Sinon, l’enquêteur choisit directement la tranche, ou « inconnue ».
- Pour le patient, l’âge réel s’exprime en jours, en mois ou en années, car les premières tranches se comptent en jours et en mois.
- Les statistiques et les exports partagés utilisent la tranche. L’âge réel n’est exporté que sur choix explicite (ADR-0021).

| Tranche | Bornes retenues le 20 novembre 2026 |
|---|---|
| Nouveau-né | 0 à 27 jours |
| Nourrisson | 28 jours à 23 mois |
| Petit enfant | 2 à 5 ans |
| Enfant | 6 à 11 ans |
| Adolescent | 12 à 17 ans |
| Puis par 5 ans | 18–24, 25–29, 30–34, …, 80–84, 85 ans et plus |

Les cinq premières bornes suivent la classification pédiatrique ICH E11, d’usage courant en pharmacovigilance. Elle sépare seulement 2–5 et 6–11 ans en deux tranches. La première tranche adulte couvre 18 à 24 ans, pour que les suivantes tombent sur les découpages quinquennaux habituels (25–29, 30–34…). La catégorie « personne âgée (> 60 ans) » de la fiche se retrouve en regroupant les tranches à partir de 60 ans.

## Points tranchés le 19 novembre 2026

1. **Hépatique et digestif** : les deux systèmes restent **distincts**, et on peut cocher les deux.
2. **Évolution** : « guérison sans séquelle » et « disparue » sont **deux valeurs différentes**. « Disparue » désigne un épisode unique qui ne s’est plus reproduit. Les valeurs J5 « en amélioration », « persistante » et « en aggravation » sont conservées.
3. **Adolescent** : ajouté, dans les tranches d’âge ci-dessus.
4. **Âge** : âge réel facultatif, tranche d’âge pour l’étude.

## Points retenus par défaut le 20 novembre 2026

Ces choix ont été approuvés avec l’ADR-0021. Ils restent modifiables avant l’implémentation de J5.3.

1. **Bornes des tranches** : celles du tableau ci-dessus.
2. **Localités** : les quatre localités de la fiche (Bangangté, Bazou, Banekane, Banngoulap) sont proposées par défaut, dans une liste modifiable par l’administrateur, avec « Autre » et saisie libre.
3. **Questions de connaissance** : si l’informateur répond « oui », les noms des plantes qu’il cite sont notés en texte borné, sans rapprochement automatique avec le catalogue.

## Hors périmètre

Aucune normalisation automatique des symptômes, aucun score d’imputabilité et aucune alerte de toxicité ne découlent de ces champs. Ils alimenteront les statistiques descriptives J6 et le rapprochement prévu par le module in silico (`cahier-des-charges-in-silico-addendum.md`), toujours sous validation humaine.
