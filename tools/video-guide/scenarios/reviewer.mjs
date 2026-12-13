// Parcours du réviseur : Michaella Kouamouo, de la réception des fiches à la validation.
// Elle ne saisit pas de terrain : elle relit, harmonise et tranche. Chaque mini-vidéo part
// d'un écran complet et montre une décision.

/** Va à une section du formulaire d'observation par son onglet numéroté. */
const goToSection = (stage, label) => stage.click(`nav.steps button:has-text("${label}")`, { after: 800 });

export const reviewer = {
  role: 'reviewer',
  folder: 'reviseur',
  badge: { fr: 'Réviseur · Michaella Kouamouo', en: 'Reviewer · Michaella Kouamouo' },
  account: { identifier: '+237650000022', displayName: 'Michaella Kouamouo' },
  steps: [
    {
      id: '01-connexion',
      title: { fr: 'Se connecter', en: 'Signing in' },
      anonymous: true,
      captions: {
        intro: { fr: 'Le réviseur se connecte avec son propre numéro.', en: 'The reviewer signs in with their own number.' },
        role: { fr: 'Son rôle lui ouvre des écrans que l’enquêteur n’a pas.', en: 'Their role opens screens the collector does not have.' },
        done: { fr: 'Un cinquième onglet apparaît : « Analyse ».', en: 'A fifth tab appears: “Analyse”.' },
      },
      async run(stage, { password }) {
        await stage.go('/auth/login');
        await stage.say('intro');
        await stage.type('ion-input[formControlName="identifier"] input', '6 50 00 00 22', { delay: 85 });
        await stage.type('ion-input[formControlName="password"] input', password, { delay: 40 });
        await stage.say('role');
        await stage.click('ion-button[type="submit"]', { after: 1600 });
        await stage.page.waitForURL('**/dashboard', { timeout: 15000 }).catch(() => undefined);
        await stage.beat(1200);
        await stage.say('done');
      },
    },
    {
      id: '02-recevoir-les-fiches',
      title: { fr: 'Recevoir les fiches', en: 'Receiving the records' },
      captions: {
        intro: { fr: 'Les fiches envoyées par l’enquêteur arrivent par la synchronisation.', en: 'Records sent by the collector arrive through synchronisation.' },
        sync: { fr: 'Un appui suffit : le serveur rend ce qui est nouveau.', en: 'One tap is enough: the server hands back what is new.' },
        list: { fr: 'L’enquête du Ndé apparaît, avec son enquêteur et son lieu.', en: 'The Ndé survey shows up, with its collector and its place.' },
        record: { fr: 'La plante documentée s’ouvre comme sur le terrain.', en: 'The documented plant opens just as in the field.' },
        dose: { fr: 'Le réviseur lit la dose telle qu’elle a été dite : un verre en bambou.', en: 'The reviewer reads the dose as it was said: a bamboo glass.' },
        untouched: { fr: 'Rien n’est reformulé ; les mots du répondant restent intacts.', en: 'Nothing is rewritten; the respondent’s words stay intact.' },
      },
      async run(stage) {
        await stage.go('/sync');
        await stage.say('intro');
        await stage.say('sync');
        await stage.click('ion-button:has-text("Synchroniser maintenant")', { after: 4000 });
        await stage.beat(2500);
        await stage.go('/surveys');
        await stage.say('list');
        await stage.click('a.survey-card', { after: 1500 });
        await stage.say('record');
        await stage.click('a[href*="/observations/"][href$="/edit"]', { after: 1800 });
        await goToSection(stage, 'Usages');
        await stage.reveal('div[formArrayName="uses"] ion-input[formControlName="administeredQuantity"] input');
        await stage.say('dose');
        await stage.highlight('div[formArrayName="uses"] ion-input[formControlName="administeredQuantity"] input', { hold: 1400 });
        await stage.say('untouched');
      },
    },
    {
      id: '03-harmoniser-les-termes',
      title: { fr: 'Harmoniser les termes', en: 'Harmonising terms' },
      captions: {
        intro: { fr: 'L’onglet « Analyse » rassemble le travail du réviseur.', en: 'The “Analyse” tab gathers the reviewer’s work.' },
        open: { fr: 'Premier chantier : les termes rapportés par le terrain.', en: 'First job: the terms reported from the field.' },
        groups: { fr: 'Chaque ligne regroupe les écritures d’un même trouble.', en: 'Each row groups the spellings of one same complaint.' },
        proposal: { fr: 'Le dictionnaire propose un terme ; le réviseur garde la main.', en: 'The dictionary suggests a term; the reviewer keeps the final say.' },
        apply: { fr: '« Appliquer » pose le terme choisi sur toutes les manifestations.', en: '“Appliquer” sets the chosen term on every matching report.' },
        done: { fr: 'La décision est tracée à son nom, et rien n’est effacé.', en: 'The decision is logged in their name, and nothing is erased.' },
      },
      async run(stage) {
        await stage.go('/analysis');
        await stage.say('intro');
        await stage.say('open');
        await stage.click('ion-button:has-text("Harmoniser les termes")', { after: 2200 });
        await stage.say('groups');
        await stage.say('proposal');
        await stage.say('apply');
        await stage.click('ion-button:has-text("Appliquer à")', { after: 2600 });
        await stage.beat(1200);
        await stage.say('done');
      },
    },
    {
      id: '04-molecules-a-valider',
      title: { fr: 'Les molécules à valider', en: 'Molecules awaiting review' },
      captions: {
        intro: { fr: 'Le référentiel botanique porte la chimie connue de chaque espèce.', en: 'The botanical reference carries the known chemistry of each species.' },
        search: { fr: 'On cherche l’espèce par son nom scientifique.', en: 'Search the species by its scientific name.' },
        open: { fr: 'Sa fiche réunit description, sources et phytochimie.', en: 'Its record gathers description, sources and phytochemistry.' },
        pending: { fr: 'Les molécules trouvées dans la littérature attendent un avis humain.', en: 'Molecules found in the literature wait for a human opinion.' },
        names: { fr: 'Leurs noms sont visibles : la recherche peut continuer à partir de là.', en: 'Their names are visible: research can carry on from there.' },
        decide: { fr: 'Le réviseur accepte ou rejette ; aucune molécule n’entre toute seule.', en: 'The reviewer accepts or rejects; no molecule enters on its own.' },
      },
      async run(stage) {
        await stage.go('/plants');
        await stage.say('intro');
        await stage.type('ion-input input', 'Vernonia', { delay: 90 });
        await stage.say('search');
        // La recherche est différée côté application : on vise la carte par son nom, et non
        // la première de la liste, qui peut encore être celle d'avant le filtrage.
        const card = stage.page.locator('a[href^="/plants/"]', { hasText: 'Vernonia' });
        await card.first().waitFor({ state: 'visible', timeout: 10000 });
        await stage.beat(700);
        await stage.click(card, { after: 600 });
        // La fiche met une dizaine de secondes à s'afficher — c'est une lenteur connue de
        // l'application, pas du tournage. La légende occupe l'attente, et on attend le panneau
        // lui-même plutôt qu'un délai au jugé.
        await stage.say('open');
        const panel = stage.page.locator('app-phytochemistry-panel');
        try {
          await panel.waitFor({ state: 'visible', timeout: 20000 });
        } catch {
          // La fiche échoue par intermittence (« Fiche indisponible ») : un rechargement la ramène.
          await stage.page.reload({ waitUntil: 'domcontentloaded' });
          await panel.waitFor({ state: 'visible', timeout: 30000 });
        }
        await stage.reveal('app-phytochemistry-panel');
        await stage.beat(1000);
        await stage.say('pending');
        await stage.reveal('app-molecule-card', { after: 1100 });
        await stage.say('names');
        await stage.highlight('app-molecule-card', { hold: 1500 });
        await stage.reveal('app-phytochemistry-panel .actions');
        await stage.highlight('app-phytochemistry-panel .actions', { hold: 1600 });
        await stage.say('decide');
      },
    },
    {
      id: '05-toute-l-etude',
      title: { fr: 'Toute l’étude', en: 'The whole study' },
      captions: {
        intro: { fr: 'Les statistiques comptent ce qui a été déclaré, rien de plus.', en: 'The statistics count what was reported, nothing more.' },
        scope: { fr: 'L’enquêteur voit ses fiches ; le réviseur voit toute l’étude.', en: 'A collector sees their own records; a reviewer sees the whole study.' },
        caution: { fr: 'Un effectif inférieur à cinq est à lire avec prudence.', en: 'A count below five should be read with care.' },
        filters: { fr: 'Les filtres croisent plante, manifestation, lieu et préparation.', en: 'Filters cross plant, complaint, place and preparation.' },
        done: { fr: 'Aucune causalité n’est conclue : ce sont des déclarations.', en: 'No causality is concluded: these are declarations.' },
      },
      async run(stage) {
        await stage.go('/statistics');
        await stage.say('intro');
        await stage.click('ion-segment-button[value="study"]', { after: 2600 });
        await stage.say('scope');
        await stage.highlight('.hint', { hold: 1500 });
        await stage.say('caution');
        await stage.reveal('ion-button:has-text("Appliquer")');
        await stage.say('filters');
        await stage.click('ion-button:has-text("Appliquer")', { after: 1200 });
        // Le calcul traverse le serveur : on attend le tableau plutôt qu'un délai au jugé.
        await stage.page.locator('.results, .table-wrap, .empty').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => undefined);
        await stage.reveal('.results, .table-wrap, .empty', { after: 1300 });
        await stage.say('done');
      },
    },
  ],
};
