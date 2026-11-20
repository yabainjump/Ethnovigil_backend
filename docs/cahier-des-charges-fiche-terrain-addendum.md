# Addendum au cahier des charges — Fiche d’enquête terrain (J5.3)

Reçu le 19 novembre 2026 : « Fiche d’enquête ethnobotanique et de phytovigilance », version du 10 novembre 2026. Cet addendum complète `Cahier_des_charges_fonctionnel.docx`, qui n’est pas modifié. Il compare chaque champ de la fiche papier au modèle livré en J5/J5.1 (ADR-0019) et propose les évolutions nécessaires. La décision de modélisation proposée est l’ADR-0021. Rien de ce qui suit n’est implémenté avant son approbation.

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
| Âge | — | Manquant | Âge en années, facultatif et borné ; tranches d’âge disponibles à l’export |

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
| Évolution : guérison sans séquelle, séquelles, décès, inconnue | `evolution` : disparue, en amélioration, persistante, en aggravation, inconnue | Partiel | Ajouter « séquelles » et « décès » ; rapprocher « guérison sans séquelle » de « disparue » (à trancher) |

### Section 4 — Facteurs de risque et prises concomitantes

| Champ de la fiche | Modèle actuel | État | Évolution proposée |
|---|---|---|---|
| Profil du patient : enfant (< 12 ans), adulte, personne âgée (> 60 ans), femme enceinte (mois de grossesse), femme allaitante | — | Manquant | Groupe de patient, grossesse avec mois facultatif et allaitement, au niveau de la manifestation |
| Plantes déconseillées chez la femme enceinte (oui, non, ne sait pas) | — | Manquant | Réponse de l’informateur, au niveau de l’entretien |
| Plantes déconseillées chez l’enfant (oui, non, ne sait pas) | — | Manquant | Idem |
| Prises concomitantes | `concomitantStatus` et produits typés (J5) | Couvert | — |

## Points à trancher par l’équipe de recherche

1. **Hépatique et digestif** : la fiche les regroupe en une case, alors qu’EthnoVigil les distingue. Proposition : garder deux valeurs, plus fines, et permettre de cocher les deux.
2. **Évolution** : « guérison sans séquelle » est-elle équivalente à « disparue » ? Faut-il conserver « en amélioration », « persistante » et « en aggravation », absentes de la fiche ?
3. **Tranche 12–17 ans** : la fiche passe d’« enfant (< 12 ans) » à « adulte ». Ajouter « adolescent » ?
4. **Âge exact ou tranche** à la collecte : l’âge exact augmente le risque de réidentification (voir ADR-0021).
5. **Liste des localités** : les quatre localités de la fiche sont-elles fixes pour la thèse, ou faut-il une liste modifiable par l’administrateur ?
6. **Questions de connaissance** (femme enceinte, enfant) : faut-il aussi noter les noms des plantes citées par l’informateur ?

## Hors périmètre

Aucune normalisation automatique des symptômes, aucun score d’imputabilité et aucune alerte de toxicité ne découlent de ces champs. Ils alimenteront les statistiques descriptives J6 et le rapprochement prévu par le module in silico (`cahier-des-charges-in-silico-addendum.md`), toujours sous validation humaine.
