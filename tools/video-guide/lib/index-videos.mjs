// Écrit l'index d'un dossier à partir des fichiers qui s'y trouvent, et non des étapes que
// le tournage vient de produire : rejouer une seule étape ne doit pas amputer la liste.
import { readdir, stat, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { ffmpegPath } from './shrink.mjs';

/** Durée en secondes, lue dans ce que ffmpeg dit du fichier ; `null` s'il ne sait pas. */
async function durationOf(file) {
  const ffmpeg = await ffmpegPath();
  if (!ffmpeg) return null;
  const said = await new Promise((resolve) => {
    const child = spawn(ffmpeg, ['-hide_banner', '-i', file]);
    let text = '';
    child.stderr.on('data', (chunk) => { text += chunk; });
    child.on('close', () => resolve(text));
    child.on('error', () => resolve(''));
  });
  const match = said.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return null;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

/** Réécrit `README.md` dans `destination`, en nommant chaque vidéo d'après le scénario. */
export async function writeIndex(destination, scenario, lang) {
  const files = (await readdir(destination)).filter((name) => name.endsWith('.webm')).sort();
  if (files.length === 0) return 0;
  const titles = new Map(scenario.steps.map((step) => [`${step.id}.webm`, step.title[lang]]));
  const rows = [];
  let seconds = 0;
  let bytes = 0;
  for (const file of files) {
    const full = path.join(destination, file);
    const { size } = await stat(full);
    const length = await durationOf(full);
    seconds += length ?? 0;
    bytes += size;
    const unit = lang === 'fr' ? 'Ko' : 'kB';
    rows.push(`| \`${file}\` | ${titles.get(file) ?? '—'} | ${length ? `${Math.round(length * 10) / 10} s` : '—'} | ${Math.round(size / 1024)} ${unit} |`);
  }
  const heading = lang === 'fr'
    ? `# ${scenario.badge.fr} — guide vidéo\n\n${files.length} vidéos · ${Math.round(seconds)} s en tout · ${Math.round(bytes / 1024)} Ko\n\n| Vidéo | Sujet | Durée | Poids |\n| --- | --- | --- | --- |\n`
    : `# ${scenario.badge.en} — video guide\n\n${files.length} videos · ${Math.round(seconds)} s in total · ${Math.round(bytes / 1024)} kB\n\n| Video | Topic | Length | Size |\n| --- | --- | --- | --- |\n`;
  await writeFile(path.join(destination, 'README.md'), `${heading}${rows.join('\n')}\n`, 'utf8');
  return files.length;
}
