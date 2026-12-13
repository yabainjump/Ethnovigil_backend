// Parcours de l'administrateur : Husein Menakam, la console et ce qu'elle surveille.
// Rien d'irréversible n'est fait devant la caméra : les comptes sont montrés, pas modifiés.
// Seul ajout : un département réel de l'Ouest, pour montrer comment un lieu entre dans la liste.

export const admin = {
  role: 'admin',
  folder: 'administrateur',
  badge: { fr: 'Administrateur · Husein Menakam', en: 'Administrator · Husein Menakam' },
  account: { identifier: '+237650000033', displayName: 'Husein Menakam' },
  steps: [
    {
      id: '01-connexion',
      title: { fr: 'Se connecter', en: 'Signing in' },
      anonymous: true,
      captions: {
        intro: { fr: 'L’administrateur se connecte comme tout le monde.', en: 'The administrator signs in like everyone else.' },
        web: { fr: 'Sa console n’existe que sur le web : jamais sur le téléphone.', en: 'Their console only exists on the web: never on the phone.' },
        done: { fr: 'Le tableau de bord d’abord ; la console se rejoint par son adresse.', en: 'The dashboard first; the console is reached by its address.' },
      },
      async run(stage, { password }) {
        await stage.go('/auth/login');
        await stage.say('intro');
        await stage.type('ion-input[formControlName="identifier"] input', '6 50 00 00 33', { delay: 85 });
        await stage.type('ion-input[formControlName="password"] input', password, { delay: 40 });
        await stage.say('web');
        await stage.click('ion-button[type="submit"]', { after: 1600 });
        await stage.page.waitForURL('**/dashboard', { timeout: 15000 }).catch(() => undefined);
        await stage.beat(1200);
        await stage.say('done');
      },
    },
    {
      id: '02-la-console',
      title: { fr: 'La console', en: 'The console' },
      captions: {
        intro: { fr: 'La console dit l’état de la plateforme en un écran.', en: 'The console states the platform’s condition in one screen.' },
        accounts: { fr: 'Combien de comptes, et dans quels rôles.', en: 'How many accounts, and in which roles.' },
        reviews: { fr: 'Ce qui attend un réviseur, et depuis combien de temps.', en: 'What is waiting for a reviewer, and for how long.' },
        collect: { fr: 'Ce que le terrain a envoyé : enquêtes, observations, espèces.', en: 'What the field has sent: surveys, observations, species.' },
        health: { fr: 'Et ce qui va mal : calculs en échec, conflits de synchronisation.', en: 'And what is going wrong: failed computations, sync conflicts.' },
        menu: { fr: 'Chaque tuile mène à sa section ; le menu les reprend toutes.', en: 'Each tile leads to its section; the menu lists them all.' },
      },
      async run(stage) {
        await stage.go('/tranquil');
        await stage.say('intro');
        await stage.highlight('a.console-tile:has-text("Comptes actifs")', { hold: 1300 });
        await stage.say('accounts');
        await stage.highlight('a.console-tile:has-text("Revues en attente")', { hold: 1300 });
        await stage.say('reviews');
        await stage.highlight('a.console-tile:has-text("Collecte")', { hold: 1300 }).catch(() => undefined);
        await stage.say('collect');
        await stage.highlight('a.console-tile:has-text("Synchronisation")', { hold: 1300 });
        await stage.say('health');
        await stage.say('menu');
      },
    },
    {
      id: '03-comptes-et-roles',
      title: { fr: 'Comptes et rôles', en: 'Accounts and roles' },
      captions: {
        intro: { fr: 'Les comptes de la plateforme, avec leur rôle et leur état.', en: 'The platform’s accounts, with their role and their state.' },
        search: { fr: 'On retrouve une personne par son nom ou son numéro.', en: 'A person is found by name or by number.' },
        role: { fr: 'Changer un rôle prend effet à la requête suivante de la personne.', en: 'A role change takes effect on that person’s next request.' },
        disable: { fr: 'Désactiver retire l’accès sans effacer ce qui a été collecté.', en: 'Disabling removes access without erasing what was collected.' },
        audit: { fr: 'Chaque geste est inscrit au journal, avec son auteur.', en: 'Every action is written to the log, with its author.' },
      },
      async run(stage) {
        await stage.go('/tranquil/comptes');
        await stage.say('intro');
        await stage.type('input[placeholder*="Nom"]', 'Manuela', { delay: 70 });
        await stage.click('button:has-text("Rechercher")', { after: 1800 });
        await stage.say('search');
        await stage.highlight('table select', { hold: 1500 });
        await stage.say('role');
        await stage.highlight('table button:has-text("Désactiver")', { hold: 1500 });
        await stage.say('disable');
        await stage.say('audit');
      },
    },
    {
      id: '04-lieux-proposes',
      title: { fr: 'Les lieux proposés', en: 'The suggested places' },
      captions: {
        intro: { fr: 'Les lieux proposés à l’enquêteur se tiennent ici.', en: 'The places offered to the collector are kept here.' },
        levels: { fr: 'Quatre niveaux : région, département, arrondissement, localité.', en: 'Four levels: region, department, subdivision, locality.' },
        add: { fr: 'On ajoute un département en le rattachant à sa région.', en: 'A department is added by attaching it to its region.' },
        attach: { fr: 'Le rattachement décide de ce que l’enquêteur verra ensuite.', en: 'The attachment decides what the collector will see next.' },
        done: { fr: 'Le Haut-Nkam rejoint l’Ouest ; la cascade s’en souviendra.', en: 'Haut-Nkam joins Ouest; the cascade will remember.' },
        off: { fr: 'Un lieu désactivé n’est plus proposé, sans toucher aux enquêtes faites.', en: 'A disabled place stops being offered, leaving past surveys alone.' },
      },
      async run(stage) {
        await stage.go('/localities-admin');
        await stage.say('intro');
        await stage.say('levels');
        await stage.type('ion-input[formControlName="name"] input, ion-input#locality-name input', 'Haut-Nkam', { delay: 70 });
        await stage.say('add');
        await stage.select('kind', 'Département');
        await stage.select('parentId', 'Ouest');
        await stage.say('attach');
        await stage.click('ion-button:has-text("Ajouter")', { after: 2400 });
        await stage.beat(1200);
        await stage.say('done');
        await stage.highlight('.locality-list ion-toggle', { hold: 1400 }).catch(() => undefined);
        await stage.say('off');
      },
    },
    {
      id: '05-journal',
      title: { fr: 'Le journal', en: 'The log' },
      captions: {
        intro: { fr: 'Le journal garde la trace de ce que chacun a décidé.', en: 'The log keeps track of what each person decided.' },
        lines: { fr: 'Qui, quoi, quand : rien n’est effacé, tout est daté.', en: 'Who, what, when: nothing is erased, everything is dated.' },
        why: { fr: 'C’est ce qui rend une décision scientifique défendable.', en: 'That is what makes a scientific decision defensible.' },
        leave: { fr: '« Quitter la console » ramène à l’application ordinaire.', en: '“Quitter la console” returns to the ordinary application.' },
      },
      async run(stage) {
        await stage.go('/tranquil/journal');
        await stage.say('intro');
        await stage.beat(900);
        await stage.say('lines');
        await stage.say('why');
        await stage.highlight("button.console-leave", { hold: 1400 });
        await stage.say('leave');
      },
    },
  ],
};
