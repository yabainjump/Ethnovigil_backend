// Ré-encodage des captures : Playwright écrit un VP9 généreux (≈ 65 Ko/s), illisible sur une
// connexion de terrain. À 15 images/seconde et CRF 40, la même vidéo pèse dix fois moins
// sans que le texte de l'écran devienne flou — un enregistrement d'interface bouge peu.
import { spawn } from 'node:child_process';
import { readdir, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const CACHE = process.env['PLAYWRIGHT_BROWSERS_PATH']
  ?? path.join(process.env['LOCALAPPDATA'] ?? '', 'ms-playwright');

let cached;

/** ffmpeg livré avec les navigateurs Playwright ; il sait lire et écrire du VP9, cela suffit ici. */
export async function ffmpegPath() {
  if (cached !== undefined) return cached;
  if (process.env['EVG_FFMPEG']) return (cached = process.env['EVG_FFMPEG']);
  const entries = (await readdir(CACHE)).filter((name) => /^ffmpeg-\d+$/.test(name));
  entries.sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const entry of entries) {
    const candidate = path.join(CACHE, entry, 'ffmpeg-win64.exe');
    if (existsSync(candidate)) return (cached = candidate);
  }
  return (cached = null);
}

/** Compresse `source` vers `target`; recopie simplement le fichier si ffmpeg manque. */
export async function shrink(source, target) {
  const ffmpeg = await ffmpegPath();
  if (!ffmpeg) {
    await copyFile(source, target);
    return { compressed: false };
  }
  await new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-i', source,
      '-c:v', 'libvpx-vp9', '-crf', '40', '-b:v', '0',
      '-r', '15', '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1',
      '-y', target,
    ]);
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg a rendu ${code}`))));
  });
  return { compressed: true };
}
