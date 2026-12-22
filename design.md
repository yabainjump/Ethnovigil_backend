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

- **Quantité et dose** (ADR-0021 amendé, 13 décembre 2026) : le bloc demande une **quantité** (champ numérique facultatif, pas de 0,25), une **unité** en `ion-select` — la liste commence par « Non précisée » puis les contenants du terrain, cuillère à café, cuillère à soupe, verre, verre en bambou, tasse, bol, bouteille, calebasse, poignée, pincée, goutte, et ne propose litre, millilitre et gramme qu’ensuite — puis un champ libre « Dans ses mots (facultatif) ». Une indication en texte secondaire dit quoi faire quand la personne ne chiffre pas : laisser la quantité vide et écrire ce qu’elle dit. Le bloc « Dose au moment de l’effet » a la même forme, quantité et unité côte à côte. Les champs « Quantité de plante utilisée » et « Quantité préparée » ne sont plus affichés.
- **Sous-blocs** : chaque groupe de la fiche est un `fieldset` à bordure fine et légende Vert Forêt, comme le bloc « Quantité et dose » de J5 : Récolte, Plante seule ou en mélange, Dose au moment de l’effet, Personne ayant présenté l’effet, Connaissances de l’informateur. Un détail qui dépend d’une réponse (plantes du mélange, mois de grossesse, plantes citées) n’apparaît qu’après cette réponse.
- **Choix multiples** : lieu de récolte, substances du mélange et systèmes touchés utilisent `app-choice-chips`. Pour les systèmes, aucune pastille cochée signifie « Non classé » : cette valeur n’est donc pas proposée comme pastille. Hépatique et Digestif restent deux pastilles distinctes.
- **Âge** : l’âge réel est un champ numérique facultatif, suivi de la tranche d’âge en `ion-select`. Quand l’âge réel suffit à fixer la tranche, celle-ci se remplit seule et une indication « Tranche déduite de l’âge réel » s’affiche. Pour la personne ayant présenté l’effet, l’âge s’accompagne d’une unité (ans, mois, jours). Une indication rappelle que l’informateur et cette personne peuvent être différents et qu’aucun nom n’est demandé.
- **Suggestions de saisie** : sous un champ libre vide, des pastilles proposent les valeurs de la fiche : Medumba pour la langue, les lieux pour l’enquête. Elles reprennent le gabarit des Chips Botaniques (44 px, `focus-visible`) et ne remplacent jamais la saisie libre.
- **Lieux en cascade** (ADR-0021 amendé, 13 décembre 2026) : les quatre champs de lieu — Région, Département, Arrondissement, Localité — portent chacun ces pastilles, et chaque niveau ne propose que les enfants du lieu choisi au-dessus. Choisir un lieu vide les niveaux en dessous, qui ne se rapportent plus à rien. Un niveau supérieur laissé vide, ou écrit à la main hors de la liste, ne filtre rien : toutes les propositions du niveau restent offertes, parce qu’un découpage incomplet ne doit pas bloquer une saisie. Un champ déjà rempli n’affiche plus de pastilles, comme auparavant pour la localité.
- **Numéro de fiche** : premier champ de l’étape Identification, facultatif. Un numéro déjà utilisé dans l’enquête ramène à cette étape avec un message d’erreur sous le champ.
- **Lieux** : écran `/localities-admin`, titré « Lieux proposés », accessible à l’administrateur depuis le menu ⋮ du profil. Un panneau unique contient le formulaire d’ajout et la liste. Le formulaire demande le nom, le **niveau** (`ion-select` : Région, Département, Arrondissement, Localité) et, sauf pour une région, le lieu **auquel il est rattaché** — ce dernier ne propose que les lieux du niveau juste au-dessus, et « Aucun » reste possible. La liste est rendue du niveau le plus large au plus fin ; chaque ligne porte le nom, puis en petit texte secondaire son niveau et son parent, deux boutons ↑ ↓ de 44 px pour l’ordre — inactifs quand le voisin n’est pas du même niveau sous le même parent — et un interrupteur « proposé ». Un lieu désactivé est barré en texte secondaire. Il n’y a pas de suppression. Un rattachement incohérent est refusé par le serveur et expliqué en une phrase, sans vocabulaire technique.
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
  - un champ « Motif de décision (obligatoire pour accepter ou rejeter) » ;
  - les références à examiner, avec titre en lien, revue et année en texte secondaire, et boutons de 44 px « Accepter » (plein) et « Rejeter » (contour) ;
  - le formulaire d’affirmation (catégorie, nature de la preuve, terme du dictionnaire pour un effet indésirable ou une toxicité, texte, population, références acceptées en cases à cocher de 44 px, page, passage) ;
  - les affirmations à valider.

  Les résultats sont annoncés en texte Vert Émeraude ou rouge, en pied de carte.
- **Le motif manquant se dit sous le champ, jamais en pied de carte.** Le champ est en tête, les boutons de décision
  sont répartis sur toute la hauteur de la carte : un message placé en bas serait, pour un réviseur qui décide au
  milieu de la file, hors de l'écran, et son clic paraîtrait sans effet. Une décision sans motif n'est donc pas
  envoyée, et la carte fait trois choses à la fois : elle écrit le refus **immédiatement sous le champ**, en rouge et
  en `role="alert"`, elle y **ramène** le réviseur (défilement, puis focus dans le champ), et elle **efface** le
  message de l'action précédente — un « Affirmation validée. » resté affiché ne doit jamais passer pour la réponse au
  clic en cours. Le refus se lève dès que le motif atteint sa longueur, pas à la première frappe. Autorisation du
  22 décembre 2026.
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
  - le compte d’articles, décrit à la section suivante, placé **avant** la pastille de niveau ;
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

## Métabolites les mieux documentés — J9 (ADR-0033)

Le classement n’ajoute aucune carte ni aucun écran : il change l’**ordre** des molécules acceptées et ajoute trois
textes. Rien n’est masqué, rien n’est coupé — toutes les molécules citées restent affichées, par 12 comme en J7.

- **Phrase d’ouverture** sous le titre « Molécules acceptées (n) », en texte secondaire gris, avant la grille :
  « Les molécules sont classées par le nombre d’articles qui les rapportent dans cette plante, la plus citée d’abord.
  Ce nombre compte des publications : il ne dit pas en quelle quantité la molécule est présente. Chaque référence
  s’ouvre dans un nouvel onglet. » Elle n’apparaît pas quand la liste est vide. La deuxième phrase est obligatoire :
  « les plus présents » doit se lire comme « les mieux documentés », jamais comme une mesure. Les mots **quantité**,
  **teneur**, **abondance** et **concentration** sont proscrits de cet affichage.
- **Compte d’articles**, sur la carte molécule, entre la famille chimique et la pastille de niveau. Une ligne qui se
  replie, trois éléments de taille décroissante :
  - le compte, en Vert Forêt gras : « Cité par 1 article », « Cité par n articles ». Sans article sous le nom de
    l’espèce : « Aucun article sous le nom de l’espèce » s’il en existe sous un synonyme, sinon « Aucun article
    recensé ». Le singulier et le zéro sont écrits en toutes lettres ;
  - les articles trouvés sous un synonyme douteux, en ambre : « dont 1 sous un nom à vérifier ». Ils ne sont jamais
    additionnés au compte principal ;
  - les relations encore à examiner, en gris : « et 1 relation encore à examiner ». Elles n’entrent pas dans le
    compte ; la mention dit seulement que la liste n’est pas arrêtée.
- **État du lien**, dans le `details` « sources et identifiants », en petit texte sous chaque référence : « lien
  vérifié le 12 décembre 2026 » en gris, « lien introuvable sur doi.org » en ambre, « lien non vérifié » en gris tant
  que le contrôle n’a pas eu lieu. Une référence sans DOI n’affiche pas d’état. Un lien introuvable **n’écarte pas**
  la relation et ne change ni le compte, ni l’ordre : il l’annote.
- **Contrôle des liens** (réviseurs, administrateur) : bouton contour de petite taille « Vérifier les liens des
  références », sous la phrase d’ouverture. Il est désactivé pendant un calcul en cours. Le contrôle est une tâche de
  fond, jamais une attente à l’écran : l’état des liens se met à jour au rechargement de la fiche.
- **Revue et rapports** : le même ordre et le même compte servent dans « À valider », dans la rubrique 4 du rapport
  PDF — colonne « Articles », écrite « 7 » ou « 7 (+2 à vérifier) », avec une note qui rappelle ce que ce nombre
  compte — et dans le CSV, ligne « Articles qui la rapportent », écrite « 7 pour l’espèce, 2 sous un nom à vérifier ».
  Une molécule présente à la fois en acceptée et en attente figure dans les deux listes, avec le même compte.

## Aide documentaire — J10 (ADR-0034)

L'aide documentaire n'ouvre aucun écran : elle s'ajoute à la carte « Base bibliographique » de la fiche plante,
réservée aux réviseurs et à l'administrateur. Elle disparaît entièrement quand aucune clé n'est configurée sur le
serveur — mieux vaut une fonction absente qu'un bouton qui échoue.

- **Bloc « Aide documentaire »**, entre le formulaire de saisie et la file de validation, visible seulement s'il
  existe au moins une référence acceptée. Une phrase en texte secondaire ouvre le bloc : un modèle de langage relit le
  résumé autorisé d'une référence et **propose** des affirmations, au plus douze ; il ne décide de rien, chaque
  proposition arrive dans la file avec le passage qu'elle cite, et c'est le réviseur qui valide ou rejette. La phrase
  dit aussi qu'une proposition dont le passage ne se retrouve pas dans le résumé est écartée avant de lui parvenir.
- **Ce qui reste du quota**, en texte secondaire sous cette phrase : « Vos demandes assistées : 1/2 en cours ·
  3/20 sur 24 h », suivi du fait qu'aide documentaire et synthèse par plante partagent cette même borne et sont
  comptées ensemble. Une seule mention pour les deux fonctions, parce qu'il n'y a qu'un compteur : en afficher deux
  laisserait croire à deux réserves. Elle est là pour qu'un refus ne surprenne pas, et elle ne nomme aucun montant
  — ce que la couche IA coûte ne s'affiche nulle part dans l'application (ADR-0034, points 9 et 15).
- **Un bouton contour par référence acceptée**, de 44 px, « Proposer des affirmations », sous le titre de la
  référence qu'il concerne, désactivé pendant une action en cours.
- **Saisie du résumé autorisé**, sous chaque référence — en attente comme acceptée —, dans un pli dont le titre dit
  l'état : « Résumé autorisé (1 240 caractères) » ou « Résumé autorisé — non renseigné ». Le pli contient une phrase
  qui explique que c'est le seul texte lu par l'aide documentaire, qu'aucun import ne le remplit pour les articles
  sous droits réservés et que le texte intégral n'est jamais déposé ; puis une zone de texte de six lignes, un champ
  « Droits sous lesquels vous le conservez » et un bouton « Enregistrer le résumé ». Un champ vidé efface le résumé.
  Une référence acceptée sans résumé n'offre pas de bouton d'extraction : elle affiche, en ambre, que le modèle ne
  peut pas la lire et invite à recopier le résumé.
- **Compte rendu de la dernière extraction**, sous les boutons, en texte secondaire : « Dernière extraction :
  3 propositions, 2 écartées faute de passage retrouvé. » Pendant le calcul : « Extraction en cours : rechargez la
  fiche dans un instant » — l'écran n'attend jamais devant un sablier. En cas d'échec, le message court du serveur,
  sans détail technique.
- **Affirmation proposée**, dans « Affirmations à valider » : la ligne porte un liseré gauche ambre de 3 px et deux
  éléments de plus qu'une saisie humaine :
  - la mention en ambre « Proposé par un modèle de langage (*modèle*), le *date* · à vérifier ». Elle ne dit jamais
    « validé », « confirmé » ni « prouvé », et ne disparaît pas tant que l'affirmation est en attente ;
  - le passage cité, en bloc sur Fond Ambre Léger, entre guillemets français, suivi du titre de la référence en petit
    texte gris.

  Les boutons « Valider » et « Rejeter » sont ceux de J4.2, inchangés : la décision reste au même endroit, qu'une
  affirmation vienne d'un modèle ou d'un clavier.
- **Aucune marque n'est ajoutée à une affirmation déjà validée.** Une fois acceptée par un réviseur, elle est son
  affirmation, et la fiche ne la distingue plus des autres.

## Synthèse par plante — J10 (ADR-0034)

Le second livrable de J10 n'ouvre pas davantage d'écran : il s'ajoute à la même carte « Base bibliographique » de la
fiche plante, après la file « Affirmations à valider », et reste réservé aux réviseurs et à l'administrateur. À la
différence de l'aide documentaire, le bloc ne s'efface pas quand la fonction est indisponible : il reste à l'écran et
dit pourquoi elle l'est.

- **Phrase d'ouverture** en texte secondaire, sous le titre « Synthèse par plante » : un modèle organise en trois
  sections les affirmations que le réviseur a **déjà validées** pour cette plante ; il n'ajoute aucun fait ; chaque
  section doit citer un énoncé validé, sans quoi le serveur l'écarte ; et rien n'entre dans un rapport avant la
  décision du réviseur. Ces quatre énoncés sont indissociables : ils disent ce que le réviseur lit, et donc ce qu'il
  lui reste à vérifier.
- **Lancement ou empêchement, jamais les deux — et ni l'un ni l'autre tant que l'état n'est pas connu.** Le titre et
  la phrase d'ouverture restent toujours à l'écran, mais le couple bouton/empêchement n'apparaît qu'une fois
  l'aperçu obtenu du serveur : avant cela, et si son chargement échoue, aucun bouton n'est proposé. Un bouton qui
  promet une action dont on ignore si elle fonctionne vaut moins qu'un blanc d'un instant. Quand la synthèse est
  possible, un bouton contour de petite taille et
  de 44 px, « Proposer une synthèse », désactivé pendant une action en cours. Sinon, un message en ambre (classe
  `caution`) prend sa place et nomme l'obstacle : « La synthèse assistée n'est pas configurée sur ce serveur. » quand
  aucune clé n'est posée ; ou, en deçà du minimum d'affirmations validées, une phrase qui rappelle que la synthèse part
  des affirmations déjà validées, puis donne le minimum exigé et le compte réel de la plante. Un empêchement nommé vaut
  mieux qu'un bouton inerte, et le compte réel dit au réviseur ce qui lui manque.
- **Compte rendu de la dernière synthèse**, sous le bouton, en texte secondaire. Pendant le calcul : « Synthèse en
  cours : rechargez la fiche dans un instant. » — l'écran n'attend jamais devant un sablier. En cas d'échec, le message
  court du serveur, sans détail technique. Sinon le compte rendu dit l'état de la revue : **à relire** (le nombre de
  sections, celles qu'un passage manquant a fait écarter, le nombre d'affirmations validées dont elle part, et qu'elle
  n'entrera dans aucun rapport avant d'être acceptée), **acceptée** (la date de la décision, et que le prochain rapport
  produit la contiendra), **rejetée** (avec l'invitation à la relancer si les affirmations ont changé), ou **aucune
  section retenue** — et, dans ce dernier cas, si c'est faute de passage retrouvé que rien n'a été gardé.
- **Synthèse à relire** : une carte au liseré gauche ambre de 3 px (classe `proposed`), le même liseré qu'une
  affirmation proposée, parce que c'est la même chose qui est en jeu — un texte que personne n'a encore tranché. Elle
  porte en tête la mention en ambre « Proposé par un modèle de langage (*modèle*) · à vérifier avant d'entrer dans un
  rapport », puis, pour chaque section, son titre en gras, son texte, et les passages cités sous le texte.
- **Les trois sections, dans cet ordre** : « Usages rapportés », « Données expérimentales et cliniques », « Signaux de
  sécurité ». L'ordre est fixe et va du rapporté au mesuré, puis au risque : il ne dépend ni du modèle, ni du volume de
  chaque section.
- **Les passages cités sont montrés, non repliés** : chacun en bloc de citation sur Fond Ambre Léger, entre guillemets
  français, suivi de la mention « énoncé validé » en petit texte gris. C'est ce que le réviseur confronte au texte de
  la section. Ils restent visibles parce que le garde-fou du serveur n'exige qu'un passage retrouvé par section, et non
  une vérification phrase par phrase : une section peut donc citer juste et rédiger mal, et seule la lecture humaine
  le voit.
- **Note de couverture**, en ambre, sous les sections : elle nomme les catégories où aucune affirmation validée
  n'existe et ajoute que la synthèse ne dit rien de ces aspects, ce qui ne signifie pas qu'ils soient sans objet. Ce
  comptage vient du serveur, qui lit les affirmations validées ; il ne vient jamais du modèle, et ne lui est pas
  demandé.
- **Décision**, en bas de la carte : deux boutons de 44 px, « Accepter la synthèse » (plein) et « Rejeter » (contour),
  désactivés pendant une action en cours. Ils n'apparaissent que si au moins une section a été retenue : il n'y a rien
  à accepter d'une synthèse vide. Comme les autres décisions de revue, ils exigent un motif de 3 caractères au
  minimum, saisi dans le champ « Motif de décision » déjà en tête de carte — ces boutons étant les plus bas de toute
  la carte, c'est pour eux que le refus écrit sous le champ, et le retour au champ, comptent le plus (§ Littérature).
- **Pli « Synthèse en vigueur, que le prochain rapport figera »**, avec le nombre de sections entre parenthèses dans
  son résumé. Il montre, pour chaque section de la synthèse acceptée, son titre en gras et son texte. Les passages
  cités n'y figurent pas : la vérification a eu lieu, et le pli ne sert plus qu'à relire ce qu'un rapport reprendra.

## Identification assistée par photo — J11 (ADR-0035)

Cette fonction vit dans l'application de terrain, à l'étape « Photographies » du formulaire d'observation, et nulle
part ailleurs : c'est là qu'est l'enquêteur, devant sa plante. Elle n'ouvre aucun écran et n'ajoute aucune étape.

- **Case d'accord**, sous la grille des photographies, dans un `ion-item` : « Le répondant accepte qu'une photographie
  de cette plante soit envoyée à un service d'identification ». Elle n'est ni cochée par défaut, ni rappelée ailleurs,
  ni déduite d'autre chose. Sous elle, une phrase en texte secondaire dit ce qui part et ce qui n'en revient pas :
  seuls les pixels, sans position, sans date, sans appareil, sans rien de l'enquête ; et la réponse n'est jamais une
  identification. C'est la seule case de l'application qui autorise une sortie de donnée de terrain, et elle se lit
  avant d'être cochée.
- **Sans cette case, le panneau d'analyse n'existe pas.** Pas de bouton grisé, pas d'explication, rien : un bouton
  grisé serait une invitation à aller chercher l'accord après coup (ADR-0035, point 14). Décocher la case le fait
  disparaître aussitôt.
- **Panneau « Identification assistée »**, carte blanche à liseré, sous la case :
  - **l'avertissement du point 9 en premier**, en ambre, avant tout bouton et avant toute réponse : le modèle n'est
    pas entraîné sur la flore camerounaise, il n'a pas été mesuré sur elle, et sa proposition ne remplace ni une clé
    botanique, ni un herbier, ni l'avis d'un botaniste. Il vient du serveur, il ne se referme pas, il ne se désactive
    pas, et il est là même quand aucune analyse n'a été demandée ;
  - **le choix de la photographie**, en pastilles de 44 px nommées par leur vue — plante entière, feuille, fleur,
    fruit, écorce, racine —, et seulement quand il y en a plus d'une à choisir ;
  - **ce qui reste du quota**, en texte secondaire : « 7 analyse(s) restante(s) sur 10 par 24 heures », qui passe en
    ambre une fois l'enveloppe épuisée. Aucun montant, jamais, comme pour l'aide documentaire ;
  - **la case du point 6**, de 44 px : « Je confirme qu'aucune personne n'apparaît sur la ou les photographies que
    j'envoie. » Elle est demandée une fois par visite de l'écran, pas à chaque photo — répétée, elle serait cochée
    sans être lue. C'est une responsabilité, pas une garantie, et elle est portée par celui qui envoie ;
  - **lancement ou empêchement, jamais les deux**, et ni l'un ni l'autre tant que l'état du serveur n'est pas connu.
    Le bouton « Demander une analyse » ou, à sa place, la raison en une phrase : observation à enregistrer d'abord,
    fonction inexistante hors ligne, vue non botanique, transfert inachevé, confirmation manquante, quota atteint.
- **Réponse**, sous le panneau, une entrée par analyse, la plus récente d'abord :
  - **le niveau en mots**, en ambre et jamais en chiffres : « Hypothèse à vérifier », « Plusieurs genres possibles »,
    « Photo insuffisante ». Aucun pourcentage n'apparaît nulle part, et « photo insuffisante » n'est pas un échec ;
  - **au plus cinq pistes**, en liste numérotée. Chacune porte son nom en gras, puis « Ce que montre la photo : » et,
    s'il y a lieu, « Ce qui manque ou contredit : ». Aucune n'est mise en avant, aucune n'est présentée comme la
    bonne, et le nom n'est jamais recopié dans « nom présumé » : le collecteur l'y porte lui-même s'il le juge bon ;
  - **une phrase qui dit quoi en faire** : aucune de ces pistes n'est une identification ; pour en retenir une, on
    crée une proposition d'identification, qu'un réviseur tranche, et une espèce absente du catalogue devra d'abord
    y être inscrite ;
  - **ce que le serveur a écarté**, en texte secondaire, quand il y en a : « 2 proposition(s) écartée(s) par le
    serveur : chiffre de confiance, doublon ou nom sans appui. » Le dire vaut mieux que de faire disparaître ;
  - **ce qui est parti**, en texte secondaire : le modèle, sa version, la taille envoyée et les métadonnées retirées
    par leur nom. C'est la trace du point 10, lisible par celui-là même qui a demandé l'envoi ;
  - **un échec** s'affiche en rouge avec le message court du serveur, sans aucun détail technique — et la cause la
    plus importante s'y lit en clair : « Des métadonnées subsistaient après nettoyage : la photographie n'a pas été
    envoyée. »

## Toxicologie — J8

- **Rubrique « Toxicologie prédictive »** (fiche plante, tous les rôles, en ligne) : carte placée après la phytochimie, icône flacon. La note en Fond Ambre Léger rappelle qu'une prédiction vient d'un modèle appliqué à la seule structure, ne mesure rien et n'exclut rien.
  - **Compteurs** : trois tuiles Menthe (acceptées, à valider, rejetées).
  - **Lot en cours** : bloc Menthe à liseré gauche, ambre pendant la lecture du fichier, rouge en cas d'échec. Il contient une **liste numérotée de trois étapes** : copier la structure d'une molécule et la soumettre à l'outil, télécharger son résultat en CSV, le déposer **sur la ligne de cette molécule**. Le bouton de dépôt est un champ de fichier masqué derrière un libellé de 44 px.
  - **Un fichier par molécule, et la liste qui va avec** (amendement de l'ADR-0027, 22 décembre 2026, autorisation du même jour). L'interface de ProTox n'accepte **qu'une molécule à la fois** et son export **ne nomme pas** la molécule : c'est donc le dépôt qui la désigne, et l'écran doit rendre ce rattachement évident, puisqu'une erreur y attribuerait une toxicité à la mauvaise molécule.
    - Sous les trois étapes, une ligne d'avancement en Vert Forêt gras : « 3 molécule(s) lue(s) sur 7 ».
    - Puis **une carte par molécule** : fond blanc, bordure `#E1EBE6`, rayon 12 px. Elle porte le nom de la molécule en gras, sa **structure SMILES** en caractères à chasse fixe, 0,72 rem, gris — elle se coupe en bout de ligne plutôt que de pousser la carte hors de l'écran. Une molécule dont le fichier est lu prend un **liseré gauche Vert Émeraude** de 3 px.
    - **L'état, en une ligne** : « Aucun fichier déposé » en gris, « Lecture en cours… », « 45 prédiction(s) lue(s) · protox-web.csv », ou le message d'échec en ambre. Jamais un compte à zéro là où rien n'a été lu.
    - **Deux actions** de 44 px en bout de carte : « Copier la structure », qui met le SMILES dans le presse-papiers, et « Déposer le fichier », qui devient « Remplacer le fichier » une fois la molécule lue. Au-delà de 720 px, les actions passent à droite de la carte ; en dessous, elles s'empilent.
    - **Le dépôt d'un fichier de lot reste possible**, replié dans un pli « Déposer un seul fichier pour tout le lot », avec la phrase qui dit à qui il s'adresse : un fichier qui **nomme chaque molécule** dans une colonne. Replié parce que ce n'est plus le cas courant.
  - Un lot « en attente de validation » **accepte toujours des fichiers** : le réviseur peut commencer à lire pendant que le chercheur soumet les molécules suivantes.
  - **Préparer un lot** : `details` avec l'outil, sa version (obligatoire), la date du calcul et une remarque.
- **Tableau des prédictions** : une table par famille (toxicité aiguë, toxicité d'organe, effets étudiés, métabolisme, voies, événements initiateurs, cibles), dans cet ordre. *L'export web de ProTox ne contient ni toxicité aiguë ni cibles : ces deux tables restent alors absentes, et rien ne les remplace (constat du 22 décembre 2026).* Colonnes : point étudié, résultat du modèle, confiance. Une valeur absente s'écrit en gris italique (« Non renseigné par le modèle », « confiance non fournie ») et n'est jamais remplacée par zéro. Sous chaque molécule, une ligne de provenance donne le modèle, sa version et la date.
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

## Console d'administration `/tranquil` — ADR-0032

Premier écran du projet pensé pour un **grand écran**, et non pour un téléphone : l'administrateur travaille au bureau, sur des listes. Il reste dans l'application Angular, avec les mêmes jetons de couleur et de typographie ; seule la mise en page change. Il n'existe que sur le web, pour l'administrateur, et l'application Android ne l'embarque pas. Autorisation donnée le 12 décembre 2026.

- **Écrite en Angular seul** : la console n'utilise aucun composant d'Ionic. Elle n'a ni `ion-content`, ni `ion-icon`, ni boîte de dialogue d'Ionic ; son défilement, ses dix icônes (tracés SVG de 20 px, trait de 1,8 px, couleur héritée du texte) et ses confirmations sont à elle. L'application de terrain, elle, reste entièrement Ionic : la console partage ses couleurs et sa typographie, pas ses composants. Décidé le 12 décembre 2026.
- **Gabarit en deux colonnes**, hors `ion-tabs` : la console occupe tout l'écran, sans barre d'onglets inférieure.
  - **Colonne latérale** de 248 px, fond `#FFFFFF`, filet droit `#E1EBE6`. En tête, le logo de 28 px et le mot « Console » en Micro/Overline (11 px, 700, `+0.05em`), couleur `#586B64`. Puis six entrées de 44 px, icône de 20 px à gauche : Vue d'ensemble, Comptes, Revues, Calcul, Synchronisation, Journal. L'entrée active prend le fond `#DDEBE1`, le texte `#153F35` en 600 et un liseré gauche de 3 px en `#198368`. Sous un filet, trois liens sortants vers les écrans existants (Localités, Dictionnaire, Catalogue), suivis de « Quitter la console », qui revient au tableau de bord.
  - **Zone de contenu** sur fond `#F8F9F5`, padding de 24 px, largeur maximale de 1 200 px. Titre de section en Display (24 px, 800) et, dessous, une phrase grise qui dit ce que la section montre.
  - **Sous 900 px de large**, la colonne latérale passe au-dessus du contenu en bande horizontale défilante, haute d'une seule entrée : le mot « Console » disparaît derrière son logo, séparé des sections par un filet, et les entrées se resserrent pour que les six tiennent sur une tablette. Les liens vers les écrans existants et « Quitter la console » suivent dans la même bande, atteints en la faisant défiler.
  - **Les tableaux ne se transforment pas en cartes** : ils défilent horizontalement dans leur propre cadre, la page elle-même ne débordant jamais. Sur un téléphone, un tableau de sept colonnes demande donc un geste latéral pour être lu en entier. La console est faite pour le bureau : elle reste utilisable sur un petit écran sans y être optimisée.
  - **Les lignes de filtres s'empilent** sous 900 px, chaque libellé restant collé au champ qu'il nomme ; aucun libellé ne se retrouve seul en bout de ligne.
- **Tuiles de la vue d'ensemble** : cartes blanches, rayon 16 px, bordure `#E1EBE6`, padding 16 px, grille auto-ajustée de 220 px minimum. Libellé en Label/Caption gris, valeur en 28 px/800 `#153F35`, puis une ligne de détail grise. Une tuile dont la valeur appelle une action (échecs de calcul, conflits, revues en attente) prend la valeur en Ambre `#D69A42` dès qu'elle dépasse zéro, jamais en rouge : ce sont des choses à regarder, pas des pannes. La tuile entière est cliquable et mène à sa section.
- **Tableaux** : fond blanc, rayon 12 px, bordure `#E1EBE6`. En-tête sur `#EBF8F2`, texte `#1F5C4A` en Micro/Overline. Lignes séparées d'un filet `#E1EBE6`, survol `#F8F9F5`, hauteur minimale de 48 px. Les dates s'écrivent en entier (« 3 décembre 2026 »), jamais en relatif seul. Une liste vide affiche une carte centrée : une phrase grise, sans icône ni bouton — la console annonce un manque de données, elle n'en fait pas un événement.
- **Puces de rôle** : pilule de 11 px/700 — collecteur sur `#DDEBE1`/`#153F35`, réviseur sur `#EAF0FA`/`#2C4A8C`, administrateur sur `#FDF3E1`/`#8A5A12`. Un compte désactivé affiche en plus une pilule grise « désactivé » et sa ligne passe à 55 % d'opacité.
- **Ancienneté d'une file de revue** : en gris jusqu'à 6 jours, en Ambre à partir de 7, avec le nombre de jours en toutes lettres (« 9 jours d'attente »). Aucun seuil n'est présenté comme une alerte : c'est une information de charge.
- **Confirmations** : fenêtre de 420 px au plus, posée sur l'élément `dialog` du navigateur — fond assombri, piège au clavier et fermeture par Échap viennent de lui, non d'une bibliothèque. Un titre en 18 px/700, la phrase d'explication en dessous, puis « Annuler » et « Confirmer » alignés à droite. Toute fermeture qui n'est pas « Confirmer » — Échap, clic hors du cadre, Annuler — vaut refus : aucune action de la console ne part sur un geste ambigu.
- **Actions sur un compte** : boutons contour de 36 px en bout de ligne. Toute action ouvre une **confirmation** qui nomme la personne et l'effet (« Dédé Ngo perdra l'accès à la plateforme dès sa prochaine requête. »). Les deux actions interdites — agir sur son propre compte, retirer le dernier administrateur actif — n'affichent pas de bouton désactivé : le bouton est absent, et une phrase grise en bout de ligne en donne la raison.
- **Deux jeux de quotas dans la section Calcul, qui ne doivent pas se confondre.** Sous « Quotas d'analyses » vient
  « Quotas d'aide documentaire », présenté de la même manière — deux champs numériques, « Demandes d'IA simultanées »
  et « Demandes d'IA par 24 heures », puis un bouton « Enregistrer » et la mention « Enregistré. » —, mais son
  paragraphe dit en toutes lettres ce qui les sépare : les demandes d'extraction et de synthèse sont comptées
  ensemble parce que ces limites bornent la **dépense chez le fournisseur d'IA**, tandis que les quotas d'analyses
  protègent le **serveur de calcul**. Deux blocs qui se ressemblent et ne bornent pas la même chose sont une source
  d'erreur : c'est le texte, non la disposition, qui les distingue. Enregistrer l'un éteint la mention de l'autre,
  pour qu'un « Enregistré. » resté affiché ne laisse jamais croire à un enregistrement qui n'a pas eu lieu. Aucune
  confirmation n'est demandée, ici comme pour les quotas d'analyses : une borne se corrige en la réécrivant.
- **Formulaires de la section Calcul** : les quotas d'analyses et la création d'un paquet du catalogue tiennent sur une ligne de champs, alignés à gauche et repliés si l'écran se rétrécit. Un champ de saisie fait au moins 260 px, pour que son indication reste entière. La portée d'un paquet commande le champ qui la suit : une région ou une famille demandent une valeur, « tout le catalogue validé » n'en demande aucune et le champ disparaît. Un paquet en brouillon porte son état en Ambre : il n'est encore sur aucun téléphone. Publier ouvre une confirmation qui nomme le paquet et dit ce qui en découle.
- **Ce que la console ne montre jamais** : aucune parole de répondant, aucun contenu de fiche, aucune coordonnée, aucun instantané de synchronisation. Les sections Synchronisation et Journal n'affichent que des comptes, des dates, des types et des codes.
- **Codes du serveur traduits, jamais masqués** : un motif de refus de synchronisation, une action du journal et un type d'élément s'affichent en français quand la console sait les nommer, et tels quels sinon. Une nouveauté du serveur reste donc lisible sans attendre une mise à jour de l'interface. Les motifs décrivent l'incohérence relevée (« Mois de grossesse sans grossesse déclarée »), jamais le contenu de la fiche.
- **Les revues sont en lecture seule** : chaque ligne porte un lien « Ouvrir » vers l'écran où un réviseur décide. Aucun bouton d'acceptation ou de rejet n'existe dans la console.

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
