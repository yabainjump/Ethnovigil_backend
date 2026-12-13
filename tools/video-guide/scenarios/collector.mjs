import { exactFirst } from '../lib/stage.mjs';

// Parcours de l'enquêteur : Manuela Ndongo, du terrain à l'envoi.
// Huit mini-vidéos : chacune ouvre la fiche là où la précédente l'a laissée et se termine
// par un enregistrement, puisque le brouillon ne survit pas à la fermeture du navigateur.
// Les données saisies sont fictives : elles servent à montrer l'écran, pas à documenter un savoir.

const FICTION = {
  survey: {
    title: 'Enquête Ndé — décembre 2026',
    investigator: 'Manuela Ndongo',
    objective: 'Recenser les plantes citées contre les troubles digestifs dans les marchés du Ndé.',
  },
  plant: { localName: 'Ngoyè', language: 'Medumba', scientific: 'Garcinia kola', family: 'Clusiaceae' },
  use: {
    category: 'Digestif',
    indication: 'Maux de ventre et ballonnements après les repas',
    amount: '1',
    inHerWords: 'un verre en bambou, le matin',
  },
  source: { alias: 'RP-014' },
};

const useField = (name) => `div[formArrayName="uses"] ion-input[formControlName="${name}"] input`;
const useArea = (name) => `div[formArrayName="uses"] ion-textarea[formControlName="${name}"] textarea`;
const useChip = (control, label) => `div[formArrayName="uses"] app-choice-chips[formControlName="${control}"] button.chip:has-text("${label}")`;
const useSelect = (name) => `div[formArrayName="uses"] ion-select[formControlName="${name}"]`;
const sourceSelect = (name) => `div[formArrayName="sources"] ion-select[formControlName="${name}"]`;

/** Ouvre un `ion-select` puis choisit une option dans la feuille Ionic. */
async function pickIn(stage, selector, label) {
  await stage.click(selector);
  const sheet = stage.page.locator('ion-alert, ion-popover').first();
  await sheet.waitFor({ state: 'visible', timeout: 6000 });
  await stage.beat(320);
  await (await exactFirst(sheet, label)).click();
  await stage.beat(260);
  const confirm = sheet.locator('button', { hasText: /^(OK|Valider)$/i }).first();
  if (await confirm.count()) await confirm.click();
  await sheet.waitFor({ state: 'hidden', timeout: 6000 }).catch(() => undefined);
  await stage.beat(420);
}

/** Va à une section du formulaire d'observation par son onglet numéroté. */
const goToSection = (stage, label) => stage.click(`nav.steps button:has-text("${label}")`, { after: 800 });

/**
 * Ouvre l'enquête du jour, puis la fiche de plante déjà commencée.
 * La liste vient d'IndexedDB et met parfois plusieurs secondes à se peindre : on attend
 * franchement, puis on recharge une fois avant d'abandonner.
 */
async function openRecord(stage) {
  await stage.go('/surveys');
  const card = stage.page.locator('a.survey-card').first();
  try {
    await card.waitFor({ state: 'visible', timeout: 20000 });
  } catch {
    await stage.page.reload({ waitUntil: 'domcontentloaded' });
    await card.waitFor({ state: 'visible', timeout: 30000 });
  }
  await stage.click(card, { after: 1300 });
  const record = stage.page.locator('a[href*="/observations/"][href$="/edit"]').first();
  await record.waitFor({ state: 'visible', timeout: 20000 });
  await stage.click(record, { after: 1600 });
}

/** Le bouton « Enregistrer » ne vit qu'à la dernière section : on y passe pour clore la fiche. */
async function saveRecord(stage) {
  await stage.say('save-hint');
  await goToSection(stage, 'Sources');
  await stage.click('ion-button[type="submit"]', { after: 2200 });
  await stage.page.waitForURL(/\/surveys\/[0-9a-f-]+$/, { timeout: 12000 }).catch(() => undefined);
  await stage.beat(900);
}

export const collector = {
  role: 'collector',
  folder: 'enqueteur',
  badge: { fr: 'Enquêteur · Manuela Ndongo', en: 'Field collector · Manuela Ndongo' },
  account: { identifier: '+237650000011', displayName: 'Manuela Ndongo' },
  // Légendes communes à plusieurs étapes : elles sont dites partout où l'étape les appelle.
  shared: {
    'save-hint': {
      fr: 'On termine par « Enregistrer », au bas de la dernière section.',
      en: 'Finish with “Enregistrer”, at the foot of the last section.',
    },
  },
  steps: [
    {
      id: '01-connexion',
      title: { fr: 'Se connecter', en: 'Signing in' },
      anonymous: true,
      captions: {
        intro: { fr: 'EthnoVigil s’ouvre sur l’écran de connexion.', en: 'EthnoVigil opens on the sign-in screen.' },
        phone: { fr: 'L’enquêteur entre son numéro de téléphone, sans l’indicatif.', en: 'The collector types their phone number, without the country code.' },
        password: { fr: 'Puis son mot de passe ; l’œil sert à le relire en cas de doute.', en: 'Then their password; the eye icon re-reads it if needed.' },
        submit: { fr: 'Un appui sur « Connexion » ouvre le tableau de bord.', en: 'Tapping “Connexion” opens the dashboard.' },
        done: { fr: 'Le tableau de bord résume la mission en cours.', en: 'The dashboard sums up the current mission.' },
      },
      async run(stage, { password }) {
        await stage.go('/auth/login');
        await stage.say('intro');
        await stage.type('ion-input[formControlName="identifier"] input', '6 50 00 00 11', { delay: 85 });
        await stage.say('phone');
        await stage.type('ion-input[formControlName="password"] input', password, { delay: 40 });
        // On montre le bouton sans l'actionner : un mot de passe n'a rien à faire en clair dans une vidéo.
        await stage.highlight('button[aria-label="Afficher le mot de passe"]', { hold: 900 });
        await stage.say('password');
        await stage.say('submit');
        await stage.click('ion-button[type="submit"]', { after: 1600 });
        await stage.page.waitForURL('**/dashboard', { timeout: 15000 }).catch(() => undefined);
        await stage.beat(1100);
        await stage.say('done');
      },
    },
    {
      id: '02-nouvelle-enquete',
      title: { fr: 'Créer une enquête', en: 'Creating a survey' },
      captions: {
        intro: { fr: 'Une mission commence par une enquête : le registre de terrain.', en: 'Every mission starts with a survey: the field register.' },
        title: { fr: 'On nomme la mission et l’enquêteur qui la mène.', en: 'Name the mission and the collector who runs it.' },
        cascade: { fr: 'Les lieux se choisissent de proche en proche : la région d’abord.', en: 'Places are picked step by step: the region first.' },
        department: { fr: 'Le département ne propose plus que ceux de la région choisie.', en: 'The department list now only shows those of the chosen region.' },
        subdivision: { fr: 'Puis l’arrondissement, puis la localité. Aucune frappe.', en: 'Then the subdivision, then the locality. No typing at all.' },
        save: { fr: 'La fiche est enregistrée sur le téléphone, même hors connexion.', en: 'The record is saved on the phone, offline included.' },
      },
      async run(stage) {
        await stage.go('/surveys');
        await stage.say('intro');
        await stage.click('ion-button[routerLink="/surveys/new"]:visible', { after: 1300 });
        await stage.type('ion-input#title input', FICTION.survey.title);
        await stage.type('ion-input#investigator input', FICTION.survey.investigator);
        await stage.say('title');
        await stage.say('cascade');
        await stage.click(stage.chip('Régions proposées', 'Ouest'));
        await stage.say('department');
        await stage.click(stage.chip('Départements proposés', 'Ndé'));
        await stage.say('subdivision');
        await stage.click(stage.chip('Arrondissements proposés', 'Bangangté'));
        await stage.click(stage.chip('Localités proposées', 'Banekane'));
        await stage.type('ion-textarea#objective textarea', FICTION.survey.objective, { delay: 18 });
        await stage.say('save');
        await stage.click('ion-button.submit', { after: 2000 });
        await stage.beat(1000);
      },
    },
    {
      id: '03-identification',
      title: { fr: 'Identifier la plante', en: 'Identifying the plant' },
      captions: {
        intro: { fr: 'Dans l’enquête ouverte, on ajoute une plante observée.', en: 'Inside the open survey, we add an observed plant.' },
        localName: { fr: 'Le nom local vient en premier : c’est celui que la personne emploie.', en: 'The local name comes first: the one the respondent uses.' },
        scientific: { fr: 'Le nom scientifique reste présumé tant qu’un réviseur ne l’a pas confirmé.', en: 'The scientific name stays presumed until a reviewer confirms it.' },
        certainty: { fr: 'On dit franchement le degré de certitude.', en: 'The level of certainty is stated plainly.' },
        saved: { fr: 'Enregistré : la plante entre dans l’enquête, le reste viendra après.', en: 'Saved: the plant joins the survey, the rest can follow later.' },
      },
      async run(stage) {
        await stage.go('/surveys');
        await stage.click('a.survey-card', { after: 1300 });
        await stage.say('intro');
        await stage.click('ion-button:has-text("Ajouter")', { after: 1600 });
        await stage.type('ion-input[formControlName="localName"] input', FICTION.plant.localName);
        await stage.click(stage.chip('Langue proposée', FICTION.plant.language)).catch(async () => {
          await stage.type('ion-input[formControlName="localNameLanguage"] input', FICTION.plant.language);
        });
        await stage.say('localName');
        await stage.type('ion-input[formControlName="presumedScientificName"] input', FICTION.plant.scientific);
        await stage.type('ion-input[formControlName="botanicalFamily"] input', FICTION.plant.family);
        await stage.say('scientific');
        await stage.select('identificationCertainty', 'Moyenne');
        await stage.say('certainty');
        await saveRecord(stage);
        await stage.say('saved');
      },
    },
    {
      id: '04-usage-declare',
      title: { fr: 'L’usage déclaré', en: 'The reported use' },
      captions: {
        intro: { fr: 'La section « Usages » recueille ce que la personne déclare faire.', en: 'The “Usages” section records what the person says they do.' },
        add: { fr: 'Un usage par recette : catégorie, puis indication rapportée.', en: 'One use per recipe: category, then reported indication.' },
        parts: { fr: 'Les parties utilisées se cochent par pastilles.', en: 'The parts used are picked as chips.' },
        preparation: { fr: 'Puis le mode de préparation et la voie d’administration.', en: 'Then the preparation method and the route.' },
        saved: { fr: 'L’usage rejoint la fiche de la plante.', en: 'The use joins the plant record.' },
      },
      async run(stage) {
        await openRecord(stage);
        await goToSection(stage, 'Usages');
        await stage.say('intro');
        await stage.click('.section-head ion-button:has-text("Ajouter")', { after: 900 });
        await stage.type(useField('category'), FICTION.use.category);
        await stage.type(useArea('reportedIndication'), FICTION.use.indication, { delay: 22 });
        await stage.say('add');
        await stage.click(useChip('plantParts', 'Graine'));
        await stage.click(useChip('plantParts', 'Écorce'));
        await stage.say('parts');
        await stage.click(useChip('preparationMethods', 'Décoction'));
        await stage.click(useChip('administrationRoutes', 'Orale')).catch(() => undefined);
        await stage.say('preparation');
        await saveRecord(stage);
        await stage.say('saved');
      },
    },
    {
      id: '05-dose-du-terrain',
      title: { fr: 'La dose, en contenants', en: 'Dose, in containers' },
      captions: {
        intro: { fr: 'Reste la dose : la partie que le terrain chiffre rarement.', en: 'Now the dose: the part the field rarely puts a number on.' },
        status: { fr: 'On dit d’abord si la dose a été abordée pendant l’entretien.', en: 'First state whether the dose came up during the interview.' },
        amount: { fr: 'La quantité se dit en contenants : verre, cuillère, calebasse.', en: 'The amount is given in containers: glass, spoon, calabash.' },
        unit: { fr: 'Le verre en bambou est dans la liste ; personne ne parle en millilitres.', en: 'The bamboo glass is on the list; nobody speaks in millilitres.' },
        words: { fr: 'Et l’on garde ses mots, tels qu’elle les a dits.', en: 'And her own words are kept, exactly as she said them.' },
        hint: { fr: 'Aucune conversion automatique : l’enquête ne reformule pas le terrain.', en: 'No automatic conversion: the survey never rewrites the field.' },
        saved: { fr: 'La dose est enregistrée avec l’usage.', en: 'The dose is saved alongside the use.' },
      },
      async run(stage) {
        await openRecord(stage);
        await goToSection(stage, 'Usages');
        await stage.say('intro');
        await pickIn(stage, useSelect('doseStatus'), 'Renseignée');
        await stage.say('status');
        await stage.type(useField('administeredAmount'), FICTION.use.amount);
        await stage.say('amount');
        await pickIn(stage, useSelect('administeredUnit'), 'Verre en bambou');
        await stage.say('unit');
        await stage.type(useField('administeredQuantity'), FICTION.use.inHerWords, { delay: 26 });
        await stage.say('words');
        await stage.highlight('div[formArrayName="uses"] p.hint', { hold: 1300 });
        await stage.say('hint');
        await saveRecord(stage);
        await stage.say('saved');
      },
    },
    {
      id: '06-source-et-consentement',
      title: { fr: 'Source et consentement', en: 'Source and consent' },
      captions: {
        intro: { fr: 'Dernière section : qui a parlé, et dans quelles conditions.', en: 'Last section: who spoke, and under what conditions.' },
        alias: { fr: 'Le répondant est désigné par un pseudonyme, jamais par son nom.', en: 'The respondent is referred to by an alias, never by name.' },
        profile: { fr: 'Son profil éclaire la portée de ce qu’il rapporte.', en: 'Their profile puts what they report in context.' },
        consent: { fr: 'Le consentement est consigné explicitement.', en: 'Consent is recorded explicitly.' },
        saved: { fr: 'La fiche est complète et consignée dans l’enquête.', en: 'The record is complete and filed in the survey.' },
      },
      async run(stage) {
        await openRecord(stage);
        await goToSection(stage, 'Sources');
        await stage.say('intro');
        await stage.type('div[formArrayName="sources"] ion-input[formControlName="respondentAlias"] input', FICTION.source.alias);
        await stage.say('alias');
        await pickIn(stage, sourceSelect('informantProfile'), 'Tradipraticien');
        await stage.say('profile');
        await pickIn(stage, sourceSelect('consent'), 'Obtenu');
        await stage.say('consent');
        await stage.click('ion-button[type="submit"]', { after: 2200 });
        await stage.beat(1100);
        await stage.say('saved');
      },
    },
    {
      id: '07-photos-et-lieu',
      title: { fr: 'Photos et localisation', en: 'Photos and location' },
      captions: {
        intro: { fr: 'Deux sections restent : les photographies et le lieu.', en: 'Two sections are left: photographs and location.' },
        kind: { fr: 'On annonce ce que montre la photo : feuille, fleur, écorce…', en: 'State what the photo shows: leaf, flower, bark…' },
        camera: { fr: 'Sur le téléphone, l’appareil s’ouvre ici ; l’image reste dans l’application.', en: 'On a phone the camera opens here; the image stays inside the app.' },
        location: { fr: 'La localisation est facultative : elle protège les lieux de récolte.', en: 'Location is optional: it protects harvesting sites.' },
        capture: { fr: '« Capturer ma position » remplit les coordonnées d’un geste.', en: '“Capturer ma position” fills the coordinates in one tap.' },
        saved: { fr: 'Enregistré : la fiche est prête à partir.', en: 'Saved: the record is ready to go.' },
      },
      async run(stage) {
        await openRecord(stage);
        await goToSection(stage, 'Photos');
        await stage.say('intro');
        await stage.say('kind');
        await stage.highlight('ion-select', { hold: 1100 });
        await stage.say('camera');
        await stage.highlight('.photo-actions', { hold: 1200 });
        await goToSection(stage, 'Localisation');
        await stage.say('location');
        await stage.say('capture');
        await stage.click('ion-button:has-text("Capturer ma position")', { after: 2400 });
        await stage.reveal('div.coordinates');
        await stage.beat(1100);
        await saveRecord(stage);
        await stage.say('saved');
      },
    },
    {
      id: '08-envoi',
      title: { fr: 'Envoyer au serveur', en: 'Sending to the server' },
      captions: {
        intro: { fr: 'Tant que le réseau manque, tout reste dans le téléphone.', en: 'While the network is away, everything stays on the phone.' },
        page: { fr: 'L’écran de synchronisation montre ce qui attend d’être envoyé.', en: 'The sync screen shows what is waiting to be sent.' },
        send: { fr: 'Un appui envoie les fiches, sans perdre l’ordre.', en: 'One tap sends the records, in order.' },
        done: { fr: 'Envoyé : le réviseur peut maintenant les relire.', en: 'Sent: the reviewer can now go through them.' },
      },
      async run(stage) {
        await stage.go('/sync');
        await stage.say('intro');
        await stage.say('page');
        await stage.say('send');
        await stage.click('ion-button:has-text("Synchroniser maintenant")', { after: 3000 });
        await stage.beat(2000);
        await stage.say('done');
      },
    },
  ],
};
