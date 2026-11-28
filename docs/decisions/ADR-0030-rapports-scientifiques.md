# ADR-0030 — Rapports scientifiques par plante (J8.1)

## Statut

Accepté le 28 novembre 2026, avec la demande « J8.1 : rapports PDF et CSV ». L'utilisatrice a retenu :

- un terrain **agrégé, sans verbatim** : des effectifs, aucune parole de répondant, aucun lieu, aucune donnée personnelle ;
- une production et une validation réservées aux **réviseurs et à l'administrateur** ;
- l'**archivage de chaque version**, une version validée ne changeant plus ;
- une rubrique « Rapport scientifique » sur la fiche plante, décrite dans `design.md` avec autorisation.

Cet ADR met en œuvre le point 7 de l'ADR-0022 et le découpage de l'ADR-0027 (PDF et CSV, Excel ouvrant le CSV).

## Contexte

Le cahier des charges in silico (§ 2.4.10) demande un rapport par plante en douze rubriques :
- identification de la plante ;
- informations ethnobotaniques ;
- manifestations indésirables rapportées ;
- métabolites documentés ;
- informations chimiques ;
- prédictions toxicologiques ;
- docking ;
- synthèse par IA ;
- références ;
- méthodes et logiciels ;
- limites ;
- date de l'analyse.

Il impose deux règles :
- le rapport sépare visuellement les données documentaires, les prédictions informatiques et les résultats expérimentaux ;
- la validation des rapports revient au chercheur (§ 2.4.8).

Le § 2.4.16 interdit en outre tout résultat présenté comme calculé alors qu'il ne l'a pas été.

## Décision

1. **Instantané figé.** Produire un rapport rassemble toutes les données de la plante dans un instantané JSON, enregistré dans le stockage privé avec son empreinte SHA-256. Le PDF et le CSV en sont des **rendus**. À la validation ou au rejet, ils sont refaits depuis le même instantané, avec le tampon du réviseur. L'empreinte des données ne change pas, celle des fichiers oui. Une version examinée ne change plus : une correction passe par une nouvelle version.
2. **Contenu, rubrique par rubrique.**
   - **Identification** : fiche du catalogue, synonymes, noms vernaculaires signalés ou vérifiés, identifiants externes.
   - **Terrain** : le calcul descriptif J6 (ADR-0023), restreint aux observations dont l'identification est **confirmée**. Il donne des effectifs par partie, préparation, voie, utilisation en mélange, terme normalisé, système, gravité, évolution et délai.
     - Les observations qui ne portent que le nom présumé sont **signalées, jamais comptées**.
     - Le terme exact des répondants, l'indication en texte libre, les alias et les localités ne sont **pas lus**.
   - **Affirmations documentaires** validées : une affirmation clinique ou expérimentale publiée relève de la nature « expérimental », les autres de la nature « documentaire ».
   - **Métabolites et chimie** : relations acceptées (J7), avec formule, masse, classes, InChIKey, numéro PubChem, partie de la plante, version de LOTUS et DOI.
   - **Prédictions** : prédictions acceptées (J8), avec modèle, version et date. Une valeur ou une confiance absente reste « non renseignée ».
   - **Docking** (J9) et **synthèse par IA** (J10) : « Non réalisé à ce stade », jamais un contenu de remplacement.
   - **Méthodes** : version de LOTUS et DOI, analyses avec les versions de leurs outils et l'empreinte de leurs entrées, lots de prédiction avec l'empreinte du fichier, format du rapport.
   - **Limites** : textes fixes par nature.
   - **Date** : production et décision.
3. **Natures de données.** Cinq natures : terrain (rapporté), documentaire, expérimental (publié), prédiction informatique, méthode. Le PDF les distingue par une couleur, un libellé de rubrique et une légende. Le CSV, en format long (une ligne par donnée), porte une colonne « Nature » filtrable dans Excel.
4. **PDF produit par le serveur avec `pdfkit` 0.20.2** (MIT), en JavaScript pur.
   - Le VPS n'a pas de droits root : impossible d'y installer un navigateur sans fenêtre pour imprimer du HTML.
   - La police embarquée est **DejaVu Sans** (`dejavu-fonts-ttf` 2.37.3, licence libre Bitstream Vera et domaine public) : les polices standard du PDF ne savent pas écrire le grec des noms de molécules (α, β).
   - Les versions sont exactes, et publiées depuis plus de deux semaines au moment du choix. L'audit des dépendances d'exécution ne signale aucune vulnérabilité.
5. **CSV** aux conventions de l'export J5.2 : BOM UTF-8, séparateur « ; », CRLF, champs entre guillemets, formules neutralisées.
6. **Accès.**
   - Routes réservées aux réviseurs et à l'administrateur : un rapport agrège les enquêtes de toute l'étude, qu'un collecteur ne voit pas.
   - Une fiche en brouillon n'a pas de rapport (`400`) : l'identité botanique doit être garantie.
   - Production, validation et rejet sont audités (`report_generated`, `report_validated`, `report_rejected`).
   - Un fichier archivé dont l'empreinte ne correspond plus n'est jamais servi.
7. **Stockage.** Les fichiers vivent sous `MEDIA_STORAGE_PATH/reports/<espèce>/<rapport>/`, hors racine web, comme les photographies. Table `species_reports`, migration additive `SpeciesReports1764300000000`.

## Alternatives écartées

- **Régénérer à chaque téléchargement** : deux téléchargements du « même » rapport pourraient différer, et une validation ne figerait rien.
- **Imprimer un gabarit HTML avec un navigateur sans fenêtre** : rendu plus riche, mais impossible à installer sans root sur le VPS, et lourd en mémoire.
- **Produire le PDF dans l'application** : le PDF varierait selon l'appareil, et le serveur ne garderait pas la version validée.
- **Inclure le verbatim des répondants** : refusé, car un rapport est fait pour circuler.
- **Fichier Excel natif** : ajourné, le CSV s'ouvre dans Excel (ADR-0027).

## Conséquences

- Un rapport validé peut être cité dans la thèse et retrouvé à l'identique, empreintes à l'appui.
- Les rubriques docking et IA se rempliront aux jalons J9 et J10, sans changer le format de l'instantané. Un ajout de rubrique demandera une nouvelle version du format (`ethnovigil-rapport-2`).
- Les libellés des listes contrôlées sont dupliqués côté serveur (`reports/report-labels.ts`). Ils doivent rester alignés avec ceux de l'application.
- Un rapport d'exemple de 43 métabolites tient en 6 pages. Pour une plante riche (400 métabolites dans LOTUS pour le goyavier), il faut compter plusieurs dizaines de pages, surtout pour les tableaux de chimie.
