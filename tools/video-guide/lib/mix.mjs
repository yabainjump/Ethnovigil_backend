// Montage d'une prise : la vidéo muette sortie de Playwright reçoit la narration, chaque phrase
// posée à l'instant où sa légende est apparue. Un seul passage de ffmpeg compresse l'image et
// construit la bande-son, pour ne pas ré-encoder deux fois.
import { spawn } from 'node:child_process';
import { copyFile } from 'node:fs/promises';
import { ffmpegPath } from './shrink.mjs';

/** Le ffmpeg complet, s'il y en a un : celui de Playwright ne sait pas encoder d'audio. */
export async function fullFfmpegPath() {
  const candidates = [process.env['EVG_FFMPEG'], 'ffmpeg'];
  try {
    const { createRequire } = await import('node:module');
    candidates.push(createRequire(import.meta.url)('ffmpeg-static'));
  } catch {
    // ffmpeg-static n'est pas installé : on se rabat sur les autres pistes.
  }
  for (const candidate of candidates) {
    if (!candidate) continue;
    const encoders = await new Promise((resolve) => {
      const child = spawn(candidate, ['-hide_banner', '-encoders']);
      let text = '';
      child.stdout.on('data', (chunk) => { text += chunk; });
      child.on('error', () => resolve(''));
      child.on('close', () => resolve(text));
    });
    if (/\blibopus\b|\baac\b/.test(encoders)) return candidate;
  }
  return null;
}

function run(binary, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args);
    let complaint = '';
    child.stderr.on('data', (chunk) => { complaint += chunk; });
    child.on('error', reject);
    child.on('close', (code) => (code === 0
      ? resolve()
      : reject(new Error(`ffmpeg a rendu ${code} : ${complaint.trim().split('\n').slice(-4).join(' / ')}`))));
  });
}

/**
 * Écrit `target` (.webm, VP9 + Opus) à partir de `source` et des répliques `cues`.
 * Sans voix ni ffmpeg complet, se rabat sur la compression muette de `shrink.mjs`.
 */
export async function mixVoice(source, target, cues) {
  const ffmpeg = (await fullFfmpegPath()) ?? (await ffmpegPath());
  if (!ffmpeg) {
    await copyFile(source, target);
    return { compressed: false, spoken: 0 };
  }
  const video = ['-c:v', 'libvpx-vp9', '-crf', '40', '-b:v', '0', '-r', '15',
    '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1'];

  if (!cues || cues.length === 0) {
    await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', source, ...video, '-an', '-y', target]);
    return { compressed: true, spoken: 0 };
  }

  const inputs = [];
  const chains = [];
  cues.forEach((cue, index) => {
    inputs.push('-i', cue.file);
    // `adelay` prend des millisecondes par canal ; `all=1` évite d'avoir à les compter.
    chains.push(`[${index + 1}:a]aresample=48000,adelay=${Math.max(0, Math.round(cue.at))}:all=1[v${index}]`);
  });
  // `normalize=0` : sans cela, amix divise le volume par le nombre d'entrées et la voix s'efface.
  // `apad` rend la bande-son infinie, et `-shortest` la recoupe à la durée exacte de l'image :
  // sans ce couple, une narration plus courte que la vidéo la tronquerait.
  const mix = `${cues.map((_, index) => `[v${index}]`).join('')}`
    + `amix=inputs=${cues.length}:dropout_transition=0:normalize=0,apad[a]`;
  await run(ffmpeg, [
    '-hide_banner', '-loglevel', 'error',
    '-i', source, ...inputs,
    '-filter_complex', `${chains.join(';')};${mix}`,
    '-map', '0:v:0', '-map', '[a]',
    ...video, '-c:a', 'libopus', '-b:a', '64k',
    '-shortest', '-y', target,
  ]);
  return { compressed: true, spoken: cues.length };
}
