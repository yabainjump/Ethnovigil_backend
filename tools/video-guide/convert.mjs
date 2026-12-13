// Conversion des captures en MP4 (H.264), pour les écrans qui refusent le VP9 :
// PowerPoint, WhatsApp, l'aperçu de Windows, la plupart des téléphones.
//
// Le ffmpeg livré avec Playwright, qui suffit à compresser les prises (lib/shrink.mjs),
// n'encode que le VP9 et le PNG : il ne peut pas produire un MP4. Il faut donc un ffmpeg
// complet, cherché dans cet ordre :
//   1. la variable EVG_FFMPEG ;
//   2. le PATH ;
//   3. node_modules/ffmpeg-static (npm install ffmpeg-static dans ce dossier) ;
//   4. les emplacements d'installation habituels sous Windows (winget, chocolatey).
//
// Usage : node convert.mjs [--role enqueteur|reviseur|administrateur] [--lang fr|en] [--force]
import { spawn, execFile } from 'node:child_process';
import { readdir, stat, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VIDEOS = path.resolve(HERE, '..', '..', 'docs', 'guide', 'videos');
const FOLDERS = ['enqueteur', 'reviseur', 'administrateur', 'science'];
const LANGS = ['fr', 'en'];

const CANDIDATES = [
  process.env['EVG_FFMPEG'],
  'ffmpeg',
  path.join(HERE, 'node_modules', 'ffmpeg-static', 'ffmpeg.exe'),
  path.join(HERE, 'node_modules', 'ffmpeg-static', 'ffmpeg'),
  path.join(process.env['LOCALAPPDATA'] ?? '', 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'),
  'C:/ProgramData/chocolatey/bin/ffmpeg.exe',
  'C:/ffmpeg/bin/ffmpeg.exe',
].filter(Boolean);

/** Rend le chemin du premier ffmpeg qui sait écrire du H.264, ou null. */
async function findEncoder() {
  for (const candidate of CANDIDATES) {
    const encoders = await new Promise((resolve) => {
      execFile(candidate, ['-hide_banner', '-encoders'], { timeout: 20000 }, (error, out) => {
        resolve(error && !out ? '' : String(out ?? ''));
      });
    });
    if (/\blibx264\b/.test(encoders)) return candidate;
  }
  return null;
}

async function exists(file) {
  try {
    await access(file, constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

/** Convertit une capture. Un enregistrement d'écran à 15 images/s reste net à CRF 26. */
function convert(ffmpeg, source, target) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-i', source,
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '26',
      '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.0',
      '-movflags', '+faststart',
      // La narration est en Opus dans le `.webm` ; le MP4 veut de l'AAC. Une vidéo muette le reste.
      '-c:a', 'aac', '-b:a', '96k',
      '-y', target,
    ]);
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg a rendu ${code}`))));
  });
}

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? null : process.argv[index + 1];
}

const onlyRole = arg('role');
const onlyLang = arg('lang');
const force = process.argv.includes('--force');

const ffmpeg = await findEncoder();
if (!ffmpeg) {
  console.error(
    'Aucun ffmpeg capable de H.264 trouvé.\n' +
      "Celui de Playwright n'encode que le VP9 : il ne peut pas produire un MP4.\n" +
      'Pour en obtenir un, au choix :\n' +
      '  npm install ffmpeg-static        (dans ce dossier, rien à installer sur la machine)\n' +
      '  winget install Gyan.FFmpeg       (installation système)\n' +
      "Puis relancer. Un ffmpeg déjà installé ailleurs se désigne par EVG_FFMPEG='<chemin>'.",
  );
  process.exit(1);
}
console.log(`ffmpeg : ${ffmpeg}`);

let converted = 0;
let skipped = 0;
let bytesIn = 0;
let bytesOut = 0;

for (const folder of FOLDERS) {
  if (onlyRole && folder !== onlyRole) continue;
  for (const lang of LANGS) {
    if (onlyLang && lang !== onlyLang) continue;
    const directory = path.join(VIDEOS, folder, lang);
    if (!(await exists(directory))) continue;
    const files = (await readdir(directory)).filter((name) => name.endsWith('.webm')).sort();
    for (const file of files) {
      const source = path.join(directory, file);
      const target = source.replace(/\.webm$/, '.mp4');
      if (!force && (await exists(target))) {
        const [a, b] = await Promise.all([stat(source), stat(target)]);
        if (b.mtimeMs >= a.mtimeMs) {
          skipped += 1;
          continue;
        }
      }
      await convert(ffmpeg, source, target);
      const [a, b] = await Promise.all([stat(source), stat(target)]);
      bytesIn += a.size;
      bytesOut += b.size;
      converted += 1;
      console.log(
        `  ${folder}/${lang}/${file.replace(/\.webm$/, '.mp4')}` +
          ` — ${Math.round(a.size / 1024)} Ko → ${Math.round(b.size / 1024)} Ko`,
      );
    }
  }
}

console.log(
  `\n${converted} converties, ${skipped} déjà à jour` +
    (converted ? ` · ${Math.round(bytesIn / 1024)} Ko de VP9 → ${Math.round(bytesOut / 1024)} Ko de H.264` : ''),
);
