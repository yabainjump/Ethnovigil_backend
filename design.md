web application/stitch/projects/16736609980634558590/screens/e07de9b2f0494fbe920e45f261706b36
# DESIGN.md — Spécification Officielle du Design System EthnoVigil

> **Projet** : EthnoVigil — Recherche ethnobotanique & pharmacovigilance végétale au Cameroun  
> **Signature** : *« De l'observation à la connaissance scientifique »*  
> **Framework cible** : Ionic Framework v7+ / Angular v17+ / Capacitor  
> **Référence d'ergonomie** : Material Design 3 (Android Mobile First, 390 px)

---

## 1. Identité Visuelle & Philosophie UX/UI

### 1.1 Positionnement & Rôle Métier
EthnoVigil est une application scientifique destinée aux médecins, pharmacologues, ethnobotanistes et enquêteurs de terrain. L'interface n'est ni un portail de télémédecine grand public, ni un tableur académique brut :
- **Modern Scientific Healthcare UI** : Pureté visuelle, blancheur reposante, typographie hautement lisible sous forte luminosité tropicale (WCAG AAA pour les textes critiques).
- **Crédibilité & Rigueur Pharmaceutique** : Les données empiriques locales (verbatim vernaculaire, savoir traditionnel) sont strictement distinguées de la littérature scientifique normée (MedDRA v27.0, OMS, CAMES, PubMed).
- **Terrain & Fonctionnement Hors-ligne (Offline-First)** : L'interface garantit une ergonomie sécurisée lors des collectes en brousse ou marchés (cibles tactiles ≥ 44–48 px, feedback haptique/visuel instantané, pas de blocage réseau).
- **Assistance IA Non-Prescriptive** : L'intelligence artificielle (NLP, normalisation terminologique) est présentée sous forme d'assistant soumis à la décision souveraine du chercheur (*Protocole de validation éthique obligatoire*).

---

### 1.2 Logo

Logo officiel retenu le 28 novembre 2026 : la variante « disque vert forêt » de la planche fournie (en haut à gauche).
- **Emblème** : disque en dégradé du Vert Émeraude au Vert Forêt, cerclé d'un filet clair, portant un bouclier et une feuille vert tendre. Le bouclier dit la vigilance, la feuille la plante.
- **Nom** : « EthnoVigil » s'écrit en texte, dans la typographie de l'application, et jamais comme une image : il reste net à toutes les tailles.
- **Fichiers** : `src/assets/brand/ethnovigil-mark-128.png` (interface) et `-512.png` ; icône d'onglet `assets/icon/favicon.png` (64 px) ; icône d'écran d'accueil iOS `assets/icon/apple-touch-icon.png` (180 px, fond crème).
- **Android** : icône adaptative à fond crème `#F8F3EF`, le disque occupant la zone toujours visible (66 dp sur 108), de sorte qu'aucune forme d'icône ne le rogne ; écran de démarrage crème, disque centré à 26 % du petit côté.
- **Usages** : en-tête (34 px, 32 px sur petit écran), écrans de connexion et d'inscription (42 px). Taille minimale : 24 px. Ne pas déformer, recolorer ni poser sur un fond vert, où le disque se perd.
- **Source** : la planche fournie ne fait que 1080 × 540 px, et chaque disque y mesure environ 190 px ; la planche avait en outre été étirée en largeur, et le disque a été remis rond à l'extraction. Les tailles jusqu'à 192 px sont nettes. Pour l'icône Android 432 px et les écrans de démarrage, une source vectorielle ou en haute définition donnerait un rendu plus net.

## 2. Palette Chromatique & Rôles Sémantiques

La palette est inspirée de la canopée camerounaise, des herbiers nationaux et de la signalétique médicale de pharmacovigilance.

### 2.1 Couleurs Fondamentales de Marque
| Nom de Token | Code HEX | Rôle Sémantique & Utilisation | Variable CSS Ionic proposée |
| :--- | :--- | :--- | :--- |
| **Vert Forêt Profond** | `#153F35` | En-têtes majeurs, barres d'action d'autorité, cartes de mission sombres, boutons primaires prioritaires | `--ion-color-forest: #153F35;` |
| **Vert Émeraude Scientifique** | `#198368` | Couleur primaire d'interaction, validation, onglets actifs, toggles, boutons d'action principale | `--ion-color-primary: #198368;` |
| **Vert Émeraude Sombre** | `#0f5644` | États de survol / focus / pressed sur le vert émeraude | `--ion-color-primary-shade: #0f5644;` |
| **Vert Sauge Clair** | `#DDEBE1` | Conteneurs secondaires, badges botaniques, séparateurs adoucis, fonds de puces | `--ion-color-sage: #DDEBE1;` |
| **Vert Menthe Pâle** | `#EBF8F2` | Fonds de cartes de réussite, conteneurs d'harmonisation IA validée | `--ion-color-mint-light: #EBF8F2;` |
| **Blanc Ivoire / Surface** | `#F8F9F5` | Fond général de l'application (surface background non éblouissante en plein soleil) | `--ion-background-color: #F8F9F5;` |
| **Blanc Pur** | `#FFFFFF` | Fond des cartes interactives (surface container lowest/elevated), modales et fenêtres | `--ion-color-step-0: #FFFFFF;` |

### 2.2 Couleurs Neutres & Typographiques
| Nom de Token | Code HEX | Rôle Sémantique & Utilisation | Variable CSS Ionic proposée |
| :--- | :--- | :--- | :--- |
| **Texte Principal / Onyx Vert** | `#23332E` | Titres, corps de texte principal, icônes principales (contraste > 7:1 sur ivoire) | `--ion-text-color: #23332E;` |
| **Texte Secondaire / Neutre Sage** | `#586B64` | Métadonnées, sous-titres, libellés d'auteurs, légendes d'herbier | `--ion-color-medium: #586B64;` |
| **Texte Tertiaire / Muted** | `#849690` | Placeholders de champs, mentions de pagination, horodatages passifs | `--ion-color-medium-tint: #849690;` |
| **Bordure Douce** | `#E1EBE6` | Délimitation fine des cartes, champs d'entrée au repos | `--ion-border-color: #E1EBE6;` |
| **Bordure Accent** | `#C2DCD2` | Bordures des conteneurs interactifs sélectionnés ou actifs | `--ion-border-active: #C2DCD2;` |

### 2.3 Couleurs d'Alerte Médicale & Pharmacovigilance
| Nom de Token | Code HEX | Rôle Sémantique & Utilisation | Variable CSS Ionic proposée |
| :--- | :--- | :--- | :--- |
| **Ambre Pharmacovigilance** | `#D69A42` | Alertes de vigilance, effets indésirables déclarés, fiches brouillons ou en attente d'IA | `--ion-color-warning: #D69A42;` |
| **Fond Ambre Léger** | `#FEF6EC` | Conteneur des bannières d'alerte bibliographique et d'interactions toxiques | `--ion-color-warning-surface: #FEF6EC;` |
| **Bordure Ambre Douce** | `#F7E2C2` | Séparateur des avertissements toxicologiques | `--ion-color-warning-border: #F7E2C2;` |
| **Rouge Médical / Rejet** | `#D9534F` | Actions de refus/rejet d'une hypothèse IA, suppression, arrêt d'enquête critique | `--ion-color-danger: #D9534F;` |
| **Fond Rouge Doux** | `#FDF2F2` | Bouton secondaire "Rejeter / Refuser", badges de toxicité critique | `--ion-color-danger-surface: #FDF2F2;` |
| **Bleu Cyan Informatique** | `#1F7A8C` | Badges de géolocalisation GPS GLONASS, connectivité radio de terrain | `--ion-color-info: #1F7A8C;` |

---

## 3. Typographie

La police officielle est **Inter** (ou à défaut la police système Android *Roboto* avec letter-spacing ajusté).

### 3.1 Échelle Typographique & Rôles
| Rôle Typo | Taille (px / rem) | Graisse (Weight) | Hauteur de ligne (Line-Height) | Letter-Spacing | Usage type dans EthnoVigil |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Display / Page Title** | 24 px (1.5rem) | 800 (Bold) | 32 px (1.33) | -0.02em | Titre d'écran principal (*« Analyse & Normalisation IA »*, *« Bonjour, Dr... »*) |
| **Section Header (H2)** | 18 px (1.125rem) | 700 (Bold) | 26 px (1.44) | -0.01em | Noms de sections (*« Indicateurs de surveillance »*, *« Taxonomie & Signalement »*) |
| **Card Title (H3)** | 16 px (1.0rem) | 600 (SemiBold) | 22 px (1.375) | 0 | Nom vernaculaire de plante, intitulé d'enquête, bloc verbatim |
| **Latin Scientific Name** | 15 px (0.9375rem) | 500 (Medium) *Italic* | 20 px (1.33) | 0.01em | Binôme binomial latin obligatoire en italique (*Prunus africana*, *Voacanga africana*) |
| **Body (Default)** | 14 px (0.875rem) | 400 (Regular) | 20 px (1.42) | 0 | Paragraphes de terrain, citations d'enquêtes, détails posologiques |
| **Body Medium / Action** | 14 px (0.875rem) | 600 (SemiBold) | 20 px (1.42) | 0.01em | Textes de boutons, onglets, puces actives, labels de champs requis |
| **Label / Caption (Small)** | 12 px (0.75rem) | 500 / 600 | 16 px (1.33) | +0.02em | Badges de statut, familles botaniques, identifiants d'enquêtes (*ENQ-2024-094*) |
| **Micro / Overline** | 11 px (0.6875rem) | 700 (Bold) | 14 px (1.27) | +0.05em | Tout-en-majuscules de contexte (*« PHARMACO-NLP BIOVIGILANCE »*, *« MEDDRA V27.0 »*) |

---

## 4. Système d'Espacement, Formes & Élévations

### 4.1 Grille d'Espacement (Système 4px / 8px)
- **Base 4** : `4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`.
- **Marge latérale mobile standard** : `16px` (padding gauche/droite de l'écran principal).
- **Gouttière entre cartes** : `12px` ou `16px`.
- **Padding intérieur des cartes** : `16px` (standard) / `12px` (cartes compactes d'enquêtes).

### 4.2 Rayons de Courbure (Border Radius)
EthnoVigil utilise un système adouci très moderne inspiré de Material 3 et de la pharmacopée naturelle :
- **Petit (`rounded-md` / `8px`)** : Champs de saisie standards, boutons d'action secondaires compacts, barres de progression.
- **Moyen (`rounded-lg` / `12px`)** : Badges d'état détaillés, vignettes photographiques d'herbier, petits blocs statistiques.
- **Grand (`rounded-xl` / `16px`)** : Cartes d'enquêtes, conteneurs de verbatims terrain, cartes de synthèse.
- **Extra-Grand (`rounded-2xl` / `20px` à `24px`)** : Carte Héroïque de mission, conteneur de carte géographique, modales de confirmation.
- **Pilule (`rounded-full` / `9999px`)** : Chips de sélection d'organes végétaux, filtres d'enquêtes horizontaux, boutons flottants (FAB).

### 4.3 Ombres & Élévation (Box Shadows)
Dans un contexte médical de terrain, les ombres grasses sont proscrites au profit d'ombres très légères et de contours contrastés :
- **Surface Level 0 (Flat)** : `border: 1px solid #E1EBE6; background: #FFFFFF;`
- **Surface Level 1 (Card Hover / Standard)** : `box-shadow: 0 1px 3px rgba(35, 51, 46, 0.05), 0 1px 2px rgba(35, 51, 46, 0.03);`
- **Surface Level 2 (Floating Action Button & Header)** : `box-shadow: 0 4px 12px rgba(21, 63, 53, 0.12);`
- **Surface Level 3 (Modales & Tiroirs)** : `box-shadow: 0 10px 25px -5px rgba(21, 63, 53, 0.2);`

---

## 5. Composants UI & Spécifications

### 5.1 En-tête Principal (Top App Bar)
- **Hauteur** : 56 px à 64 px selon la densité d'icônes.
- **Composants intégrés** :
  - Logo officiel EthnoVigil à gauche (emblème rond de 34 px, 32 px sur petit écran ; voir 1.2).
  - Titre de la page avec tag de pays (*CM* dans un badge émeraude léger).
  - Statut de connectivité radio : puce verte avec icône Wi-Fi/Antenne (indique l'état synchronisé ou hors-ligne).
  - Avatar rond du chercheur (36 px x 36 px) avec liseré blanc ; il ouvre la page Profil.
  - **Sur la page Profil**, l'avatar, qui mènerait à la page courante, est remplacé par un bouton **⋮** de 44 px (icône `ellipsis-vertical`, Vert Forêt). Il déroule, sous lui et aligné à droite, le **menu du profil** : carte blanche d'au moins 240 px, entrées de 48 px avec icône à gauche — Synchronisation, Export et sauvegarde, puis pour l'administrateur seulement Localités proposées et Dictionnaire des termes — et, séparée par un filet, « Fermer la session » en rouge.

### 5.2 Barre de Navigation Inférieure (Bottom Tab Bar)
- **Disposition** : 5 onglets réguliers fixes en bas d'écran.
- **Hauteur** : 64 px + padding zone de sécurité Android (`env(safe-area-inset-bottom)`).
- **Fond** : `#FFFFFF` avec bordure supérieure `1px solid #E1EBE6`.
- **Onglets** :
  1. `Accueil` : Icône Grille / Dashboard.
  2. `Enquêtes` : Icône Presse-papier / Formulaires.
  3. `Plantes` : Icône Feuille / Botanique.
  4. `Analyse` : Icône Flacon / Laboratoire NLP (état actif : surlignage émeraude `#198368` et fond pilule doux).
  5. `Profil` : Icône Personne cerclée. Depuis le 28 novembre 2026, il remplace l'onglet « Plus » : ce que celui-ci contenait passe dans le menu ⋮ de la page Profil (voir 5.1). L'ancienne adresse `/more` mène au profil.
- **Synchronisation** : la page reste entière (`/sync`), ouverte depuis le menu ⋮, avec un bouton retour vers le profil. Le panneau « Serveur », qui permettait de changer l'adresse de l'API, n'existe que dans une version de développement : en production, l'adresse est fixée à la compilation et une adresse enregistrée auparavant sur l'appareil est effacée.

### 5.3 Boutons d'Action (Buttons)
- **Hauteur minimale tactile** : 44 px (idéal terrain : 48 px à 52 px pour les boutons primaires).
- **Bouton Primaire Terrain** :
  - Fond `#153F35` ou `#198368`, texte `#FFFFFF`, graisse 600, coins arrondis 12px ou 24px.
  - Exemple : *« + Nouvelle enquête »*, *« Synchroniser »*, *« Sauvegarder dans le Registre »*.
- **Bouton d'Action IA & Validation (Trio standard)** :
  1. **Accepter** : Fond `#198368`, icône check, texte blanc.
  2. **Modifier** : Fond `#FFFFFF`, bordure `1px solid #C2DCD2`, texte `#23332E`.
  3. **Rejeter / Refuser** : Fond `#FDF2F2`, bordure `1px solid #F5C6CB`, texte `#D9534F`.
- **Bouton Flottant (FAB)** :
  - Fixé à 80 px du bas (au-dessus de la Tab Bar), à droite ou centré selon le cas. Fond `#153F35`, forme pilule avec label *« + Nouvelle enquête »*.

### 5.4 Formulaires & Saisie de Terrain
- **Champ texte & Recherche** :
  - Hauteur : 44 px à 48 px. Fond blanc, bordure `#E1EBE6`, rayon 8px à 12px.
  - Champ de recherche avec bouton de suppression claire immédiate (*croix grise*) et bouton de filtre contextuel.
- **Sélecteurs Multiples d'Organes (Chips Botaniques)** :
  - Disposition en grille horizontale/wrap.
  - État non-sélectionné : Fond `#F8F9F5`, bordure `#E1EBE6`, texte `#586B64`.
  - État sélectionné : Fond `#DDEBE1`, bordure `#198368`, coche verte apparente, texte `#153F35` (SemiBold).
- **Indicateur de Progression (Stepper Multi-étapes)** :
  - Étape courante affichée en haut (ex: *« Étape 2 sur 6 (35% complété) »*).
  - Barre de progression segmentée avec ronds numérotés ou validés par un check vert.
  - Bouton permanent *« Enregistrer comme brouillon »* avec sauvegarde automatique toutes les 30s.

### 5.5 Module Photographique de Terrain
- Obligation de photographier 3 éléments clés pour la certification botanique :
  1. Face supérieure de la feuille.
  2. Rameau fleuri ou inflorescence.
  3. Tranche fraîche d'écorce ou racine.
- Cartes carrées avec aperçu photo, badge de confirmation vert, ou bouton d'ajout photo avec icône caméra et libellé de l'organe manquant.

---

## 6. Règles Spécifiques : IA, Normalisation & Pharmacovigilance

### 6.1 Cartes de Normalisation NLP (Assistant Bio-Vigilance)
Toute analyse IA doit obligatoirement présenter :
1. **Le verbatim brut de terrain** : Entre guillemets italiens, avec l'origine linguistique (ex: *« grand vertige après avoir bu la décoction et mal de cœur » (Bassa/Yaoundé)*).
2. **L'alignement MedDRA standardisé** : Code PT (Preferred Term) et SOC (System Organ Class) avec jauge de certitude (ex: *94%*).
3. **L'alerte de corrélation bibliographique** : Bannière ambre en cas de concordance connue avec la littérature (ex: toxicité d'alcaloïdes indoliques documentée).
4. **La décision humaine** : Boutons *Accepter*, *Modifier*, *Rejeter*.

### 6.2 Avertissement Scientifique & Juridique Légal
Présent sur les fiches de plantes et de comparaison :
> *« Notice scientifique & réglementaire : Les données présentées sont des observations ethnopharmacologiques recueillies en milieu traditionnel. Elles n'équivalent pas à une Autorisation de Mise sur le Marché (AMM) ni à un protocole clinique standardisé validé par le Ministère de la Santé Publique du Cameroun. »*

## Référentiel extensible — J4.1

La recherche du catalogue affiche un nombre total, une pagination précédente/suivante et conserve les filtres. L’administration « Sources scientifiques / Importations » regroupe, sans les confondre : état des connecteurs, prévisualisation CSV/JSON, progression/pause/reprise des lots, erreurs, puis file de validation humaine.

Les statuts utilisent texte + couleur : disponible, configuration requise, manuel uniquement, en attente, en cours, en pause, partiel et erreur. Un paquet hors ligne montre clairement sa région/famille, sa version, son nombre de taxons et sa taille estimée avant téléchargement. L’interface ne promet jamais un catalogue illimité et ne masque jamais la provenance ou la licence d’un média.

## Enrichissement scientifique — J4.2

L’administration conserve une seule page. Le bloc d’enrichissement y ajoute quatre compteurs compacts, une sélection pilote limitée à dix taxons, une prévisualisation distincte du lancement, des barres de progression et une file paginée. La comparaison présente l’ancienne valeur barrée, la proposition, les fournisseurs et les champs indisponibles avant les actions compactes Accepter/Rejeter. Sur mobile, les compteurs passent sur deux colonnes et les taxons sur une colonne; aucune action principale ne dépasse la largeur utile.

## Phytovigilance et export — J5

- **Étape « Manifestations rapportées »** : 6ᵉ étape du formulaire d’observation (7 étapes au total). Le bouton « Ajouter » et le liseré des cartes de manifestation utilisent l’Ambre Pharmacovigilance (§ 2.3). Une note en Fond Ambre Léger rappelle en permanence qu’une manifestation enregistrée n’établit ni causalité ni toxicité. Le terme rapporté reste un champ libre obligatoire, placé en tête de carte; le système/appareil est un classement manuel signalé comme tel.
- **Listes contrôlées** : les choix uniques passent par `ion-select`; les choix multiples (préparation, voie, conséquences, produits concomitants) utilisent le composant partagé `app-choice-chips`, qui reprend les Chips Botaniques du § 5.4 (pilule, cible tactile de 44 px, coche, `aria-pressed`). Les valeurs « inconnu » ou « aucune » sont exclusives et désélectionnent les autres. La valeur « inconnu » est toujours proposée pour ne pas pousser l’enquêteur à compléter une information absente.
- **Écran « Export et sauvegarde »** (`/data-export`, accessible depuis le menu ⋮ du profil) : trois panneaux empilés : export CSV, sauvegarde chiffrée, restauration. Chaque panneau porte un sur-titre, un titre et une explication courte. Les options de confidentialité (coordonnées exclues, arrondies ou exactes; pseudonymes des répondants) sont visibles avant l’action. Un avertissement rappelle qu’un fichier exporté n’est plus chiffré. La restauration n’est qu’additive et l’annonce avant l’action. Ses résultats sont annoncés par `aria-live`.
- **Accueil** : la tuile « Manifestations rapportées » rejoint les indicateurs en tonalité ambre. La colonne de la page est bornée (`minmax(0, 1fr)`) : le bandeau des plantes récentes défile dans sa carte sans jamais élargir l’écran.

## Fiche d’enquête terrain — J5.3

Le formulaire garde ses 7 étapes. Les champs de la fiche papier s’insèrent dans les étapes existantes, dans l’ordre de la fiche, pour que l’enquêteur la reconnaisse (ADR-0021).

- **Sous-blocs** : chaque groupe de la fiche est un `fieldset` à bordure fine et légende Vert Forêt, comme le bloc « Quantité et dose » de J5 : Récolte, Plante seule ou en mélange, Dose au moment de l’effet, Personne ayant présenté l’effet, Connaissances de l’informateur. Un détail qui dépend d’une réponse (plantes du mélange, mois de grossesse, plantes citées) n’apparaît qu’après cette réponse.
- **Choix multiples** : lieu de récolte, substances du mélange et systèmes touchés utilisent `app-choice-chips`. Pour les systèmes, aucune pastille cochée signifie « Non classé » : cette valeur n’est donc pas proposée comme pastille. Hépatique et Digestif restent deux pastilles distinctes.
- **Âge** : l’âge réel est un champ numérique facultatif, suivi de la tranche d’âge en `ion-select`. Quand l’âge réel suffit à fixer la tranche, celle-ci se remplit seule et une indication « Tranche déduite de l’âge réel » s’affiche. Pour la personne ayant présenté l’effet, l’âge s’accompagne d’une unité (ans, mois, jours). Une indication rappelle que l’informateur et cette personne peuvent être différents et qu’aucun nom n’est demandé.
- **Suggestions de saisie** : sous un champ libre vide, des pastilles proposent les valeurs de la fiche : Medumba pour la langue, les quatre localités pour l’enquête. Elles reprennent le gabarit des Chips Botaniques (44 px, `focus-visible`) et ne remplacent jamais la saisie libre.
- **Numéro de fiche** : premier champ de l’étape Identification, facultatif. Un numéro déjà utilisé dans l’enquête ramène à cette étape avec un message d’erreur sous le champ.
- **Localités** : écran `/localities-admin`, accessible à l’administrateur depuis le menu ⋮ du profil. Un panneau unique contient le champ d’ajout et la liste. Chaque ligne porte le nom, deux boutons ↑ ↓ de 44 px pour l’ordre, et un interrupteur « proposée ». Une localité désactivée est barrée en texte secondaire. Il n’y a pas de suppression.
- **Choix longs** : la valeur affichée d’un `ion-select` passe à la ligne au lieu d’être tronquée (style global).
- **Restauration** : une indication rappelle de choisir le fichier avec le bouton de l’application (Documents › EthnoVigil), et non depuis l’application Fichiers du téléphone.
- **Export** : deux réglages s’ajoutent avant l’action : « Âges » (tranches, tranches et âges réels, exclus) et « Inclure sexe, grossesse et allaitement », désactivé par défaut. Une indication en texte secondaire rappelle le risque de réidentification.


## Statistiques — J6

Écran `/statistics`, ouvert depuis l’onglet Analyse par la carte « Statistiques de terrain » (ADR-0023).

- **Périmètre** : pour un réviseur ou l’administrateur, un `ion-segment` en tête bascule entre « Mes fiches » (calcul hors ligne) et « Toute l’étude » (serveur). Les libellés passent à la ligne plutôt que d’être tronqués. Une phrase en texte secondaire rappelle d’où viennent les chiffres. L’enquêteur ne voit que « Mes fiches », sans segment.
- **Avertissement** : une note en Fond Ambre Léger (§ 2.3) reste visible en tête. Elle rappelle que les effectifs décrivent des déclarations, sans causalité ni toxicité, que les termes ne sont pas normalisés, et qu’un effectif inférieur à 5 demande de la prudence.
- **Filtres** : un panneau de `ion-select` (plante, manifestation, système, localité, partie, préparation, voie) avec « Appliquer » et « Effacer ». Plante et manifestation s’ouvrent en feuille d’actions, car leurs listes sont longues.
- **Tuiles de totaux** : petits blocs statistiques (`12px`, § 4.2) en grille auto-adaptative. Chiffre en Vert Forêt, libellé en texte secondaire. Les tuiles de manifestations utilisent le Fond Ambre Léger.
- **Tableaux de fréquence** : composant partagé `app-frequency-bars`. Chaque ligne affiche libellé, effectif et part en texte, puis une barre décorative (`aria-hidden`) de 8 px, en Vert Émeraude ou en Ambre Pharmacovigilance pour les manifestations. La longueur est relative au plus grand effectif du tableau. Le dénominateur est indiqué sous le titre, avec la mention « plusieurs choix possibles » quand c’est le cas. Les 8 premières lignes s’affichent, la suite par un bouton texte de 44 px.
- **Plantes** : tableau accessible (`th scope`), 15 premières lignes. La base du nom (scientifique présumé ou local) est rappelée sous chaque plante. Le tableau défile horizontalement dans sa carte si besoin, sans élargir l’écran.
- **Graphiques** : barres seulement, sans diagramme circulaire, par décision du 20 novembre 2026.
- **Export** : un panneau final « Exporter ces tableaux » propose un bouton contour pleine largeur et annonce les fichiers produits par `aria-live`.


## Normalisation — J6.1

- **Bloc « Terme normalisé »** : `fieldset` à légende Vert Forêt, placé dans chaque carte de manifestation juste sous le terme rapporté.
  - À examiner : la proposition apparaît en gras, suivie de son système et de la mention « à valider par l’équipe » en texte secondaire, avec deux boutons de 44 px, « Accepter » (plein) et « Refuser » (contour).
  - Terme retenu : le terme est en gras, suivi de « proposition acceptée », « terme corrigé » ou « harmonisé par un réviseur », et d’un lien texte « Revoir ». Si le système du terme n’est pas coché, un bouton contour propose de l’ajouter.
  - Un `ion-select` en feuille d’actions permet de choisir un autre terme du dictionnaire.
  - Une indication rappelle que le terme rapporté reste la référence.
- **Dictionnaire des termes** (`/terms-admin`, administrateur, depuis le menu ⋮ du profil) : même gabarit que les localités.
  - Le formulaire d’ajout et de modification s’ouvre en tête : terme, système, synonymes un par ligne.
  - Chaque ligne affiche le terme, puis en texte secondaire le système, « validé » ou « à valider » et les synonymes. Elle porte un bouton « Modifier » et deux interrupteurs : terme validé, terme proposé.
  - Une ligne désactivée est barrée.
- **Harmoniser les termes** (`/normalization`, réviseur et administrateur, depuis Analyse) :
  - deux boutons de filtre, « À examiner » et « Tous les termes » ;
  - une carte par terme rapporté, affiché tel quel, avec ses effectifs, les décisions actuelles, la proposition du dictionnaire, un `ion-select` du terme, puis « Appliquer à n » et « Aucun terme » ;
  - le résultat est annoncé par `aria-live`.
- **Statistiques** : le tableau « Termes normalisés » suit celui des termes rapportés. Une section « Doublons possibles » liste les dénominations à vérifier : noms en gras, explication et effectif en texte secondaire. Elle rappelle que rien n’est fusionné.


## Littérature — J6.2

- **Base bibliographique** (fiche plante, réviseurs et administrateur) : carte placée après « Usages rapportés & références ». Elle contient, dans l’ordre :
  - un champ « Motif de décision » ;
  - les références à examiner, avec titre en lien, revue et année en texte secondaire, et boutons de 44 px « Accepter » (plein) et « Rejeter » (contour) ;
  - le formulaire d’affirmation (catégorie, nature de la preuve, terme du dictionnaire pour un effet indésirable ou une toxicité, texte, population, références acceptées en cases à cocher de 44 px, page, passage) ;
  - les affirmations à valider.

  Les résultats sont annoncés en texte Vert Émeraude ou rouge.
- **Terrain et littérature** (`/literature`, depuis Analyse) : la note en Fond Ambre Léger rappelle qu’un rapprochement ne démontre ni causalité ni toxicité. Viennent ensuite :
  - les **pistes à investiguer**, en cartes à liseré ambre ; un cas sévère porte un liseré gauche rouge, et une étiquette en petites capitales indique le type de piste ;
  - les **espèces comparables**, en boutons pleine largeur avec effectifs en texte secondaire ;
  - la **comparaison** de l’espèce choisie, en trois listes : deux sources, terrain seul, littérature seule. Chaque terme montre son système et ses effectifs, puis les affirmations avec leurs références en lien (DOI de préférence), sous un filet gauche.
- **Statistiques** : tuile « Fiches à vérifier ». En vue étude, la tuile ambre « Pistes à investiguer » est un lien vers `/literature`. Le filtre « Terme normalisé » s’ouvre en feuille d’actions.

## Phytochimie — J7

- **Rubrique « Analyse in silico : phytochimie »** (fiche plante, tous les rôles) : carte blanche à rayon 20 px, placée après « Usages rapportés & références ». Le titre porte une icône flacon. Juste en dessous, une note en Fond Ambre Léger rappelle qu’une molécule rapportée ne prouve ni activité, ni toxicité, ni lien avec une manifestation.
  - **Compteurs** : trois tuiles Menthe (acceptées, à valider, rejetées), chiffre Vert Émeraude.
  - **Lancement** : bouton plein de 44 px « Rechercher les métabolites (LOTUS version) », suivi du quota en texte secondaire. Si l’espèce n’est pas validée ou si LOTUS n’est pas importé, une phrase explique pourquoi l’analyse est impossible.
  - **Analyse en cours ou récente** : bloc Menthe à liseré gauche de 4 px. Le liseré est Vert Émeraude en cours, ambre en attente de validation, vert forêt une fois terminée, rouge en cas d’échec. Le bloc contient :
    - l’état et l’auteur ;
    - le résumé chiffré ;
    - le nom sous lequel la plante a été trouvée ;
    - les versions (LOTUS, RDKit, programme) et le début de l’empreinte, en petit texte gris ;
    - un bouton contour « Annuler » pour le demandeur.

    Il est annoncé par `aria-live`. L’historique est replié dans un `details`.
- **Carte molécule** : grille de cartes de 220 px minimum, une colonne sous 480 px. Chaque carte contient :
  - la structure 2D sur fond blanc, en 13/10 ;
  - le nom (3 lignes au plus, nom complet en infobulle) ;
  - la formule et la masse au format français ;
  - la famille chimique (voie › superclasse › classe) ;
  - une pastille de niveau de preuve : Sauge pour rapporté, bleu pour identifié, violet pour quantifié ;
  - les avertissements de structure en ambre ;
  - un `details` « sources et identifiants » : DOI en lien, version LOTUS ou saisie d’un chercheur, nom trouvé, InChIKey et lien PubChem.

  Un nom trouvé par synonyme hétérotypique ou pro parte porte la mention ambre « à vérifier ». La structure a un texte alternatif « Structure 2D de … ».
- **Revue** (réviseurs, administrateur) : « À valider (n molécules) » regroupe :
  - une case « Tout sélectionner » de 44 px ;
  - un motif facultatif ;
  - les boutons « Accepter la sélection » (plein) et « Rejeter la sélection » (contour rouge) ;
  - des cartes à case « Sélectionner ». Une carte sélectionnée a un contour Vert Émeraude de 2 px.

  Les listes s’affichent par 12, avec un bouton « Afficher plus ».
- **Saisie manuelle** : `details` « Ajouter un métabolite publié (CID PubChem + DOI) », avec les champs CID, DOI, niveau de preuve, partie, extrait, méthode et remarque, puis le bouton plein « Envoyer pour vérification ».
- **Hors ligne** : une phrase d’état remplace le lancement, et seules les molécules acceptées et mises en cache s’affichent, dessinées sur l’appareil. Une fiche reconstituée depuis un paquet catalogue porte une note ambre en tête. L’attribution LOTUS (CC BY 4.0) et la mention RDKit.js figurent en pied de carte.

## Toxicologie — J8

- **Rubrique « Toxicologie prédictive »** (fiche plante, tous les rôles, en ligne) : carte placée après la phytochimie, icône flacon. La note en Fond Ambre Léger rappelle qu'une prédiction vient d'un modèle appliqué à la seule structure, ne mesure rien et n'exclut rien.
  - **Compteurs** : trois tuiles Menthe (acceptées, à valider, rejetées).
  - **Lot en cours** : bloc Menthe à liseré gauche, ambre pendant la lecture du fichier, rouge en cas d'échec. Il contient une **liste numérotée de trois étapes** : télécharger la liste des molécules, la soumettre à l'outil, déposer le fichier de résultats. Le bouton de dépôt est un champ de fichier masqué derrière un libellé de 44 px.
  - **Préparer un lot** : `details` avec l'outil, sa version (obligatoire), la date du calcul et une remarque.
- **Tableau des prédictions** : une table par famille (toxicité aiguë, toxicité d'organe, effets étudiés, métabolisme, voies, événements initiateurs, cibles), dans cet ordre. Colonnes : point étudié, résultat du modèle, confiance. Une valeur absente s'écrit en gris italique (« Non renseigné par le modèle », « confiance non fournie ») et n'est jamais remplacée par zéro. Sous chaque molécule, une ligne de provenance donne le modèle, sa version et la date.
- **Revue** (réviseurs, administrateur) : même disposition qu'en phytochimie — case « Tout sélectionner », motif facultatif, boutons « Accepter » et « Rejeter la sélection », molécules sélectionnables encadrées en Vert Émeraude.
- **Hors ligne** : la rubrique affiche une phrase d'état. Les prédictions ne sont pas enregistrées sur l'appareil.

## Validation des fiches d'espèce — ADR-0029

- **Bloc « Validation de la fiche »** (fiche plante, réviseurs et administrateur, en ligne) : carte blanche à coins arrondis, comme les rubriques Phytochimie et Toxicologie, placée juste sous l'en-tête de la fiche. Icône bouclier vert.
  - **État** : bandeau à liseré gauche — Vert Forêt pour « Validée », ambre sur Fond Ambre Léger pour « Brouillon », rouge sur fond rosé pour « Retirée ». La date de la dernière décision suit en gris (« depuis le 28 novembre 2026 »).
  - **Conséquence** : une phrase grise rappelle ce que l'état implique pour les collecteurs, les paquets hors ligne et les analyses in silico.
  - **Motif enregistré**, s'il existe, puis un champ « Motif de la décision (facultatif) », 1 000 caractères au plus, avec compteur.
  - **Boutons** de 44 px de haut, seulement ceux qui changent l'état : « Valider la fiche » (plein, Vert Émeraude), « Remettre en brouillon » (contour), « Retirer » (contour rouge). Une fiche retirée propose « Valider de nouveau ».
  - Confirmation en vert gras après la décision, erreur en rouge gras ; la fiche se recharge.
- Les collecteurs ne voient ni le bloc ni le motif.

## Rapports — J8.1 (ADR-0030)

- **Rubrique « Rapport scientifique »** (fiche plante, réviseurs et administrateur, en ligne) : carte blanche à coins arrondis, placée après la toxicologie, icône document.
  - Une phrase grise explique le contenu, puis le bouton « Produire un rapport » (44 px). Sur une fiche non validée, il est désactivé, avec la raison en gris dessous.
  - **Versions**, de la plus récente à la plus ancienne : bloc à liseré gauche — ambre sur Fond Ambre Léger pour un brouillon, Vert Forêt sur Menthe pour un rapport validé, rouge sur fond rosé pour un rapport rejeté. Chaque bloc donne la version et une puce d'état, l'auteur et la date, la décision et son motif, un résumé (observations, manifestations, métabolites, prédictions, références), puis les boutons contour « PDF » et « CSV ».
  - Un brouillon porte en plus un champ « Motif de la décision (facultatif) » et les boutons « Valider ce rapport » (plein) et « Rejeter » (contour rouge).
- **Le PDF** (A4, DejaVu Sans) :
  - **En-tête** : titre, nom scientifique en italique, famille, version et date, puis un bandeau d'état — ambre « BROUILLON — NON VALIDÉ PAR UN RÉVISEUR. Ne pas citer. », vert « VALIDÉ par … le … », rouge pour un rejet.
  - **Légende** des natures, puis les douze rubriques numérotées. Chaque rubrique ouvre sur un trait de 4 px et un libellé à droite, dans la couleur de sa nature :
    - terrain `#2B7A78` ;
    - documentaire `#1F5C4A` ;
    - expérimental `#3B5BA5` ;
    - prédiction `#B7791F` ;
    - méthode `#5F6B66`.
  - **Tableaux** : en-tête sur le fond léger de la nature, lignes séparées d'un filet. Dans les tableaux mixtes, un trait à gauche de chaque ligne donne sa nature.
  - **Encadrés** pour les avertissements, aux couleurs de leur nature.
  - **Pied de page** sur chaque page : plante, version, état, début de l'empreinte des données, pagination.
- **Le CSV** : une ligne par donnée, colonnes Rubrique, Nature, Élément, Attribut, Valeur, Effectif, Part, Source, Date ; s'ouvre dans Excel et se filtre par nature.

---

## 7. Règles Spécifiques : Mode Hors-Ligne & Cache Local

1. **Bannière d'état du cache** : Affichée en tête de liste : *« X fiches en cache local • Connexion réseau rétablie. Les protocoles de terrain sont prêts pour le téléversement crypté. »*
2. **Badges de synchronisation sur chaque fiche** :
   - `Synchronisé` : Pastille verte (`#198368`) avec icône double-check.
   - `Hors-ligne` : Pastille neutre grisée avec icône nuage barré.
   - `À valider par IA` : Pastille turquoise avec icône robot/flacon.
   - `Brouillon local` : Pastille ambre (`#D69A42`) avec icône crayon.
3. **Conformité Nagoya** : Mention obligatoire lors de la synchronisation : *« Données conformes au Protocole de Nagoya sur l'accès et le partage des avantages »*.

---

## 8. Correspondance avec Ionic Framework & Angular

### 8.1 Structure de Gabarit Ionic
- `ion-app` : Conteneur global avec `--ion-background-color: #F8F9F5`.
- `ion-header` : Top bar personnalisée avec `ion-toolbar` sans ombre exagérée (`no-border`).
- `ion-content` : Défilement fluide Android avec classe `.ion-padding` et espacement bas pour éviter le masquage par la tab bar.
- `ion-tabs` & `ion-tab-bar` : Configuration à 5 `ion-tab-button` personnalisés via les variables CSS définies ci-dessous.

### 8.2 Fichier `variables.scss` Recommandé pour Ionic/Angular
```scss
:root {
  /* EthnoVigil Brand Palette */
  --ion-color-primary: #198368;
  --ion-color-primary-rgb: 25, 131, 104;
  --ion-color-primary-contrast: #ffffff;
  --ion-color-primary-shade: #15735b;
  --ion-color-primary-tint: #308f77;

  --ion-color-forest: #153F35;
  --ion-color-forest-contrast: #ffffff;

  --ion-color-sage: #DDEBE1;
  --ion-color-sage-contrast: #153F35;

  --ion-color-warning: #D69A42;
  --ion-color-warning-rgb: 214, 154, 66;
  --ion-color-warning-contrast: #ffffff;

  --ion-color-danger: #D9534F;
  --ion-color-danger-contrast: #ffffff;

  /* Surfaces & Typography */
  --ion-background-color: #F8F9F5;
  --ion-item-background: #FFFFFF;
  --ion-card-background: #FFFFFF;
  --ion-text-color: #23332E;

  /* Font & Dimensions */
  --ion-font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Roboto', sans-serif;
  --app-card-radius: 16px;
  --app-chip-radius: 9999px;
  --app-button-radius: 12px;
}
```

---
*Document certifié conforme aux écrans haute fidélité du projet EthnoVigil générés sur Google Stitch.*
