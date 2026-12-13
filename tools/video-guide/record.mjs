// Pilote d'enregistrement : un contexte par étape, donc un fichier vidéo par étape.
//
//   node record.mjs --role collector --lang fr
//   node record.mjs --role reviewer --lang en --only 02
//
// Les mots de passe de démonstration viennent de l'environnement (EVG_PASSWORD), jamais du dépôt.
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStageContext } from './lib/browser.mjs';
import { mintSession } from './lib/session.mjs';
import { Stage } from './lib/stage.mjs';
import { scenarios } from './scenarios/index.mjs';
import { writeIndex } from './lib/index-videos.mjs';
import { mixVoice } from './lib/mix.mjs';
import { phrasesOf, synthesize, voiceFor } from './lib/voice.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = new Map();
for (let index = 2; index < process.argv.length; index += 2) {
  args.set(process.argv[index].replace(/^--/, ''), process.argv[index + 1]);
}

const role = args.get('role');
const lang = args.get('lang') ?? 'fr';
const only = args.get('only');
const outRoot = path.resolve(here, args.get('out') ?? '../../docs/guide/videos');
const scenario = scenarios[role];
if (!scenario) throw new Error(`Rôle inconnu : ${role} (attendu : ${Object.keys(scenarios).join(', ')})`);
if (!['fr', 'en'].includes(lang)) throw new Error(`Langue inconnue : ${lang}`);

const password = process.env['EVG_PASSWORD'];
if (!password) throw new Error('EVG_PASSWORD manquant : le mot de passe de démonstration ne vit pas dans le dépôt.');

const session = await mintSession(scenario.account.identifier, password);
const destination = path.join(outRoot, scenario.folder, lang);
await mkdir(destination, { recursive: true });
const scratch = path.join(here, '.record', `${role}-${lang}`);
const profile = path.join(here, '.profile', `${role}-${lang}`);
await rm(scratch, { recursive: true, force: true });
// Une série complète repart d'un profil neuf ; un tournage ciblé (--only) réutilise
// le profil existant, puisque l'étape visée s'appuie sur ce que la précédente a laissé.
if (!only) await rm(profile, { recursive: true, force: true });

// La narration est synthétisée avant de filmer : le rythme des étapes se règle sur elle, et non
// l'inverse. `--muet` rend l'ancien comportement, légendes seules.
const silent = process.argv.includes('--muet') || process.argv.includes('--silent');
if (!silent) process.stdout.write(`voix : ${voiceFor(lang)}\n`);

const made = [];
for (const step of scenario.steps) {
  if (only && !step.id.startsWith(only)) continue;
  const videoDir = path.join(scratch, step.id);
  const voice = silent
    ? null
    : await synthesize({ dir: path.join(here, '.voice', `${role}-${lang}`, step.id), lang, entries: phrasesOf(scenario, step, lang) });
  const context = await openStageContext({
    videoDir,
    userDataDir: profile,
    session: step.anonymous ? null : session,
    locale: lang === 'fr' ? 'fr-FR' : 'en-GB',
  });
  // Dix secondes suffisent à toute attente légitime de ces scénarios : au-delà, c'est un
  // sélecteur qui ne correspond plus, et mieux vaut le savoir vite que filmer trente secondes de vide.
  context.setDefaultTimeout(10000);
  const page = context.pages()[0] ?? await context.newPage();
  const started = Date.now();
  const stage = new Stage(page, {
    lang,
    captions: step.captions,
    shared: scenario.shared,
    badge: `${scenario.badge[lang]} · ${step.title[lang]}`,
    voice,
    startedAt: started,
  });
  let failure = null;
  try {
    await step.run(stage, { password, account: scenario.account });
    await stage.hush();
    await stage.beat(900);
  } catch (error) {
    failure = error;
    await page.screenshot({ path: path.join(scratch, `${step.id}-echec.png`), fullPage: false }).catch(() => undefined);
  }
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  // Le chemin se demande tant que le contexte vit ; le fichier, lui, n'est complet qu'après sa fermeture.
  const videoPath = failure ? null : await page.video().path();
  await context.close();
  if (failure) {
    process.stderr.write(`✗ ${step.id} : ${failure.message}\n   capture : ${path.join(scratch, `${step.id}-echec.png`)}\n`);
    process.exitCode = 1;
    break;
  }
  const file = path.join(destination, `${step.id}.webm`);
  await rm(file, { force: true });
  const { spoken } = await mixVoice(videoPath, file, stage.cues);
  await rm(videoPath, { force: true });
  // Un MP4 muet d'une prise précédente mentirait sur le contenu : il est retiré, `convert.mjs` le refait.
  await rm(file.replace(/\.webm$/, '.mp4'), { force: true });
  const { size } = await stat(file);
  made.push({ id: step.id, title: step.title[lang], seconds, kilobytes: Math.round(size / 1024) });
  process.stdout.write(`✓ ${step.id}  ${seconds}s  ${Math.round(size / 1024)} Ko  ${spoken} phrases\n`);
}

await writeIndex(destination, scenario, lang);

// En cas d'échec le dossier de travail reste : il contient la capture qui montre où ça a cassé.
if (!process.exitCode) await rm(scratch, { recursive: true, force: true }).catch(() => undefined);
