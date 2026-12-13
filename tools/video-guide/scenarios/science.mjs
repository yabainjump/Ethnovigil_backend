// Le volet scientifique, joué par le réviseur : valider une fiche, chercher les métabolites dans
// la littérature, trancher molécule par molécule, puis l'aide documentaire — un modèle de langage
// qui *propose* des affirmations et une synthèse, qu'un humain accepte ou rejette.
//
// Rien n'est simulé : l'analyse tourne vraiment dans le moteur Python, et les appels d'IA partent
// vraiment chez le fournisseur. L'espèce de démonstration est le goyavier, que LOTUS documente
// largement et dont une publication en accès ouvert sous licence cc by porte le résumé.

/**
 * Remplit le cache botanique local. Sans cela, l'application répond « Fiche indisponible » :
 * elle ne lit la fiche détaillée que dans son cache hors ligne, jamais au serveur, même
 * connectée. Une synchronisation suffit, et c'est de toute façon le premier geste d'un réviseur.
 */
async function warmCatalog(stage) {
  await stage.go('/sync');
  const button = stage.page.locator('ion-button:has-text("Synchroniser maintenant")').first();
  if (await button.count()) {
    await button.click();
    await stage.beat(5000);
  }
}

/** Ouvre la fiche d'une espèce par son nom, avec le filet d'attente que la fiche réclame. */
async function openSpecies(stage, name) {
  await stage.go('/plants');
  await stage.type('ion-input input', name, { delay: 85 });
  const card = stage.page.locator('a[href^="/plants/"]', { hasText: name });
  await card.first().waitFor({ state: 'visible', timeout: 15000 });
  await stage.beat(600);
  await stage.click(card, { after: 600 });
  // La fiche met une dizaine de secondes à se peindre : lenteur connue de l'application.
  const detail = stage.page.locator('app-phytochemistry-panel, app-species-validation');
  try {
    await detail.first().waitFor({ state: 'visible', timeout: 25000 });
  } catch {
    await stage.page.reload({ waitUntil: 'domcontentloaded' });
    await detail.first().waitFor({ state: 'visible', timeout: 30000 });
  }
  await stage.beat(900);
}

export const science = {
  role: 'science',
  folder: 'science',
  badge: { fr: 'Science · Michaella Kouamouo', en: 'Science · Michaella Kouamouo' },
  account: { identifier: '+237650000022', displayName: 'Michaella Kouamouo' },
  steps: [
    {
      id: '01-valider-la-fiche',
      title: { fr: 'Valider une fiche d’espèce', en: 'Validating a species record' },
      captions: {
        intro: {
          fr: 'Avant tout calcul, une fiche d’espèce doit être validée par un réviseur.',
          en: 'Before any computation, a species record must be validated by a reviewer.',
        },
        why: {
          fr: 'Tant qu’elle est en brouillon, les enquêteurs ne la voient pas et le calcul reste fermé.',
          en: 'While it stays a draft, collectors cannot see it and computation stays closed.',
        },
        block: {
          fr: 'Le bloc de validation dit l’état de la fiche et ce qu’il autorise.',
          en: 'The validation block states the record status and what it allows.',
        },
        note: {
          fr: 'Le motif est facultatif, mais il reste dans le journal d’audit.',
          en: 'The reason is optional, but it stays in the audit log.',
        },
        click: {
          fr: 'Un clic sur « Valider la fiche », et la décision porte un nom et une date.',
          en: 'One click on “Valider la fiche”, and the decision carries a name and a date.',
        },
        done: {
          fr: 'La fiche est validée : le moteur de calcul lui est maintenant ouvert.',
          en: 'The record is validated: the computation engine is now open to it.',
        },
      },
      async run(stage) {
        // On ouvre d'abord : l'incrustation n'existe qu'une fois une page de l'application chargée.
        await warmCatalog(stage);
        await openSpecies(stage, 'Psidium');
        await stage.say('intro');
        await stage.say('why');
        const block = stage.page.locator('app-species-validation');
        await stage.reveal(block, { after: 800 });
        await stage.say('block');
        await stage.highlight(block.locator('.state'), { hold: 1400 });
        await stage.type(block.locator('ion-input input'), 'Espèce de démonstration du guide vidéo.', { delay: 38 });
        await stage.say('note');
        // Le texte d'un `ion-button` porte des espaces autour : un motif ancré ne l'attrape pas.
        const validate = block.locator('ion-button', { hasText: /Valider la fiche/ }).first();
        await validate.waitFor({ state: 'visible', timeout: 10000 });
        await stage.say('click');
        await stage.click(validate, { after: 2600 });
        await stage.say('done');
      },
    },
    {
      id: '02-chercher-les-molecules',
      title: { fr: 'Chercher les molécules', en: 'Searching for molecules' },
      captions: {
        intro: {
          fr: 'La phytochimie connue d’une plante se cherche dans LOTUS, une base publique.',
          en: 'The known phytochemistry of a plant is searched in LOTUS, a public database.',
        },
        launch: {
          fr: 'Un bouton suffit : la recherche part et le calcul se fait sur le serveur.',
          en: 'One button is enough: the search starts and runs on the server.',
        },
        wait: {
          fr: 'L’analyse travaille sous les noms de l’espèce et sous ses synonymes.',
          en: 'The analysis works under the species name and under its synonyms.',
        },
        result: {
          fr: 'Les molécules trouvées arrivent toutes « à valider ». Aucune n’entre seule.',
          en: 'Every molecule found arrives “to be validated”. None enters on its own.',
        },
        count: {
          fr: 'Cinq cents relations ici : c’est ce que la littérature rapporte, pas ce que la plante contient.',
          en: 'Five hundred links here: what the literature reports, not what the plant contains.',
        },
      },
      async run(stage) {
        await openSpecies(stage, 'Psidium');
        await stage.say('intro');
        const panel = stage.page.locator('app-phytochemistry-panel');
        await stage.reveal(panel, { after: 700 });
        const launch = panel.locator('ion-button', { hasText: /Rechercher les métabolites/i }).first();
        await stage.say('launch');
        if (await launch.count()) await stage.click(launch, { after: 1200 });
        await stage.say('wait');
        await stage.beat(2500);
        await stage.say('result');
        await stage.reveal('app-molecule-card', { after: 1000 });
        await stage.say('count');
      },
    },
    {
      id: '03-trancher-molecule-par-molecule',
      title: { fr: 'Trancher molécule par molécule', en: 'Deciding molecule by molecule' },
      captions: {
        intro: {
          fr: 'Chaque molécule porte son niveau de preuve, sa référence et l’origine de son nom.',
          en: 'Each molecule carries its evidence level, its reference and where its name comes from.',
        },
        pick: {
          fr: 'Le réviseur coche celles qu’il retient après lecture des références.',
          en: 'The reviewer ticks those they keep after reading the references.',
        },
        accept: {
          fr: '« Accepter la sélection » les fait entrer dans les molécules acceptées.',
          en: '“Accept selection” moves them into the accepted molecules.',
        },
        rank: {
          fr: 'Les acceptées sont classées par nombre d’articles distincts qui les rapportent.',
          en: 'Accepted ones are ranked by the number of distinct articles reporting them.',
        },
        warn: {
          fr: 'Ce nombre compte des publications : il ne dit pas en quelle quantité la molécule est présente.',
          en: 'That number counts publications: it does not say how much of the molecule is present.',
        },
      },
      async run(stage) {
        await openSpecies(stage, 'Psidium');
        await stage.say('intro');
        const panel = stage.page.locator('app-phytochemistry-panel');
        await stage.reveal('app-molecule-card', { after: 800 });
        await stage.highlight('app-molecule-card', { hold: 1500 });
        await stage.say('pick');
        // Trois molécules suffisent à montrer le geste ; la revue réelle en traite des centaines.
        const boxes = panel.locator('app-molecule-card input[type="checkbox"], app-molecule-card ion-checkbox');
        const count = Math.min(3, await boxes.count());
        for (let index = 0; index < count; index += 1) {
          await stage.click(boxes.nth(index), { after: 420 });
        }
        await stage.say('accept');
        const accept = panel.locator('ion-button', { hasText: /Accepter la sélection/i }).first();
        if (await accept.count()) await stage.click(accept, { after: 2200 });
        await stage.say('rank');
        const accepted = panel.locator('h3', { hasText: /Molécules acceptées/i }).first();
        if (await accepted.count()) await stage.reveal(accepted, { after: 1000 });
        await stage.say('warn');
      },
    },
    {
      id: '04-aide-documentaire',
      title: { fr: 'L’aide documentaire', en: 'Documentary assistance' },
      captions: {
        intro: {
          fr: 'La base bibliographique rassemble les références acceptées pour l’espèce.',
          en: 'The bibliography gathers the references accepted for the species.',
        },
        source: {
          fr: 'Celle-ci est en accès ouvert sous licence libre : son résumé peut être conservé.',
          en: 'This one is open access under a free licence: its abstract may be kept.',
        },
        ask: {
          fr: 'Un modèle de langage relit ce résumé et propose des affirmations.',
          en: 'A language model reads that abstract and proposes statements.',
        },
        wait: {
          fr: 'L’appel part maintenant. Seules des données scientifiques publiques sortent du serveur.',
          en: 'The call goes out now. Only public scientific data leaves the server.',
        },
        reload: {
          fr: 'Le travail se fait à part : l’écran demande de recharger la fiche dans un instant.',
          en: 'The work runs aside: the screen asks to reload the record in a moment.',
        },
        result: {
          fr: 'Les propositions arrivent « à vérifier », avec le modèle, la date et le passage cité.',
          en: 'Proposals arrive “to be checked”, with the model, the date and the quoted passage.',
        },
        guard: {
          fr: 'Une proposition dont le passage ne se retrouve pas dans le texte est écartée par le serveur.',
          en: 'A proposal whose passage is not found in the text is discarded by the server.',
        },
        human: {
          fr: 'Rien n’est accepté au nom d’un modèle : le réviseur valide ou rejette, comme avant.',
          en: 'Nothing is accepted in a model’s name: the reviewer validates or rejects, as before.',
        },
      },
      async run(stage) {
        await openSpecies(stage, 'Psidium');
        const editor = stage.page.locator('app-literature-editor');
        await stage.reveal(editor, { after: 900 });
        await stage.say('intro');
        await stage.say('source');
        await stage.say('ask');
        const propose = editor.locator('ion-button', { hasText: /Proposer des affirmations/i }).first();
        await stage.say('wait');
        if (await propose.count()) {
          await stage.click(propose, { after: 1500 });
          // L'extraction réelle a pris de treize à vingt secondes lors des mesures de décembre.
          await stage.beat(9000);
        }
        // L'extraction tourne à part : l'application elle-même demande de recharger la fiche.
        await stage.say('reload');
        await stage.page.reload({ waitUntil: 'domcontentloaded' });
        await stage.page.locator('app-literature-editor').first().waitFor({ state: 'visible', timeout: 30000 });
        await stage.beat(1500);
        const pending = stage.page.locator('app-literature-editor h3', { hasText: /Affirmations à valider/i }).first();
        if (await pending.count()) await stage.reveal(pending, { after: 1200 });
        await stage.say('result');
        await stage.say('guard');
        await stage.say('human');
      },
    },
    {
      id: '05-synthese-par-plante',
      title: { fr: 'La synthèse par plante', en: 'The per-plant synthesis' },
      captions: {
        intro: {
          fr: 'La synthèse organise ce qu’un réviseur a déjà accepté. Elle n’ajoute aucun fait.',
          en: 'The synthesis organises what a reviewer has already accepted. It adds no fact.',
        },
        validate: {
          fr: 'Il faut donc d’abord valider les propositions, une par une, en lisant le passage cité.',
          en: 'So the proposals must be validated first, one by one, reading the quoted passage.',
        },
        why: {
          fr: 'Aucune décision n’est prise sans motif : l’application en exige un avant tout clic.',
          en: 'No decision is taken without a reason: the app requires one before any click.',
        },
        sections: {
          fr: 'Trois sections : usages rapportés, données expérimentales, signaux de sécurité.',
          en: 'Three sections: reported uses, experimental data, safety signals.',
        },
        ask: {
          fr: 'Là encore, le modèle propose et le serveur vérifie chaque passage cité.',
          en: 'Here too the model proposes, and the server checks every quoted passage.',
        },
        cover: {
          fr: 'Une note dit ce que les sources ne couvrent pas : la synthèse reflète la base, pas la plante.',
          en: 'A note states what the sources do not cover: it reflects the database, not the plant.',
        },
        freeze: {
          fr: 'Acceptée, elle est figée dans le rapport archivé, avec le modèle et la date.',
          en: 'Once accepted, it is frozen in the archived report, with the model and the date.',
        },
      },
      async run(stage) {
        await openSpecies(stage, 'Psidium');
        const editor = stage.page.locator('app-literature-editor');
        await stage.reveal(editor, { after: 800 });
        await stage.say('intro');
        // La synthèse exige au moins trois affirmations validées : on les valide à l'écran,
        // ce qui est de toute façon le geste réel du réviseur.
        await stage.say('validate');
        // L'éditeur se peint après le reste de la fiche : sans cette attente, la liste des
        // propositions est encore vide et aucune n'est validée.
        await editor.first().waitFor({ state: 'visible', timeout: 30000 });
        // L'application refuse toute décision sans motif d'au moins trois caractères, et le
        // refus est silencieux côté réseau : rien ne part tant que ce champ est vide.
        await stage.say('why');
        await stage.type(editor.locator('ion-input input').first(), 'Passage retrouvé dans le résumé de la source.', { delay: 32 });
        const approve = editor.locator('ion-button', { hasText: /^\s*Valider\s*$/ });
        await approve.first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => undefined);
        for (let index = 0; index < 4; index += 1) {
          const button = approve.first();
          if (!(await button.count())) break;
          await stage.click(button, { after: 1600 });
        }
        const block = editor.locator('h3', { hasText: /Synthèse par plante/i }).first();
        if (await block.count()) await stage.reveal(block, { after: 900 });
        await stage.say('sections');
        await stage.say('ask');
        const propose = editor.locator('ion-button', { hasText: /Proposer une synthèse/i }).first();
        if (await propose.count()) {
          await stage.click(propose, { after: 1500 });
          await stage.beat(11000);
        }
        // Comme l'extraction, la synthèse se fabrique à part : on recharge pour la voir.
        await stage.page.reload({ waitUntil: 'domcontentloaded' });
        await editor.first().waitFor({ state: 'visible', timeout: 30000 });
        await stage.beat(1200);
        const made = editor.locator('h3', { hasText: /Synthèse par plante/i }).first();
        if (await made.count()) await stage.reveal(made, { after: 1200 });
        await stage.say('cover');
        await stage.say('freeze');
      },
    },
    {
      id: '06-le-rapport-de-la-plante',
      title: { fr: 'Le rapport de la plante', en: 'The plant report' },
      captions: {
        intro: {
          fr: 'Tout ce qui précède se rassemble dans un rapport par plante.',
          en: 'Everything above comes together in a per-plant report.',
        },
        formats: {
          fr: 'Deux formats : un PDF à lire et un CSV à retravailler.',
          en: 'Two formats: a PDF to read and a CSV to work from.',
        },
        archive: {
          fr: 'Chaque version est archivée : un rapport ancien ne change pas quand la base avance.',
          en: 'Every version is archived: an old report does not change as the database moves on.',
        },
        end: {
          fr: 'Le rapport cite ses sources, et chaque référence s’ouvre d’un clic.',
          en: 'The report cites its sources, and every reference opens with one click.',
        },
      },
      async run(stage) {
        await openSpecies(stage, 'Psidium');
        await stage.say('intro');
        const reports = stage.page.locator('app-species-reports');
        if (await reports.count()) {
          await stage.reveal(reports, { after: 1000 });
          await stage.highlight(reports, { hold: 1500 });
        }
        await stage.say('formats');
        await stage.say('archive');
        await stage.say('end');
      },
    },
  ],
};
