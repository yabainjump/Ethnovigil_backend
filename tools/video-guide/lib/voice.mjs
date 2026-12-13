// Narration des mini-vidéos : les légendes sont dites par une voix de synthèse de Windows,
// hors ligne et sans qu'aucun texte ne quitte la machine. Les voix féminines installées sont
// Hortense et Julie en français, Zira, Hazel et Susan en anglais.
//
// La voix est synthétisée AVANT le tournage, pour que le rythme des étapes se règle sur elle :
// une légende reste affichée le temps qu'elle soit dite, pas une durée devinée.
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';

// Voix retenues par la responsable du projet le 13 décembre 2026, après écoute : Julie en
// français (plus vive qu'Hortense), Zira en anglais.
const DEFAULTS = { fr: 'Microsoft Julie', en: 'Microsoft Zira' };

/** Nom de la voix pour une langue ; `EVG_VOICE_FR` / `EVG_VOICE_EN` l'emportent. */
export function voiceFor(lang) {
  return process.env[`EVG_VOICE_${lang.toUpperCase()}`] ?? DEFAULTS[lang] ?? DEFAULTS.fr;
}

/** Durée d'un WAV, lue dans son en-tête : inutile de déranger ffmpeg pour cela. */
export async function wavSeconds(file) {
  const buffer = await readFile(file);
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF') return null;
  let byteRate = 0;
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    if (id === 'fmt ') byteRate = buffer.readUInt32LE(offset + 16);
    if (id === 'data' && byteRate > 0) return size / byteRate;
    offset += 8 + size + (size % 2);
  }
  return null;
}

/**
 * Écrit un WAV par légende dans `dir` et rend une Map `clé → { file, seconds }`.
 * Un seul PowerShell pour tout le lot : en démarrer un par phrase coûterait plus que la synthèse.
 */
export async function synthesize({ dir, lang, entries, rate = 0 }) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const jobFile = path.join(dir, 'phrases.json');
  await writeFile(jobFile, JSON.stringify(entries), 'utf8');

  // Le nom demandé n'existe pas toujours tel quel : Windows PowerShell ne voit que les voix
  // « Desktop », PowerShell 7 voit aussi les autres. On choisit donc par correspondance, puis
  // à défaut la première voix féminine de la bonne langue.
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$job = Get-Content -LiteralPath '${jobFile.replace(/'/g, "''")}' -Raw -Encoding UTF8 | ConvertFrom-Json
$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
$installees = $speaker.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo }
$voulue = '${voiceFor(lang).replace(/'/g, "''")}'
$choisie = $installees | Where-Object { $_.Name -eq $voulue } | Select-Object -First 1
if (-not $choisie) { $choisie = $installees | Where-Object { $_.Name -like "*$voulue*" } | Select-Object -First 1 }
if (-not $choisie) {
  $choisie = $installees |
    Where-Object { $_.Culture.Name -like '${lang}-*' -and $_.Gender -eq 'Female' } |
    Select-Object -First 1
}
if (-not $choisie) {
  throw "aucune voix ne correspond a '$voulue' ni a une voix feminine ${lang} ; installees : " + (($installees | ForEach-Object { $_.Name }) -join ', ')
}
$speaker.SelectVoice($choisie.Name)
$speaker.Rate = ${rate}
Write-Output $choisie.Name
foreach ($item in $job) {
  $out = Join-Path '${dir.replace(/'/g, "''")}' ($item.key + '.wav')
  $speaker.SetOutputToWaveFile($out)
  $speaker.Speak($item.text)
}
$speaker.Dispose()
`;
  const scriptFile = path.join(dir, 'say.ps1');
  await writeFile(scriptFile, script, 'utf8');

  // PowerShell 7 d'abord : lui seul voit les voix qui ne portent pas le suffixe « Desktop ».
  const shells = ['pwsh.exe', 'powershell.exe'];
  let used = null;
  let lastComplaint = '';
  for (const shell of shells) {
    const outcome = await new Promise((resolve) => {
      const child = spawn(shell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptFile], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let said = '';
      let complaint = '';
      child.stdout.on('data', (chunk) => { said += chunk; });
      child.stderr.on('data', (chunk) => { complaint += chunk; });
      child.on('error', (error) => resolve({ code: -1, said, complaint: error.message }));
      child.on('close', (code) => resolve({ code, said, complaint }));
    });
    if (outcome.code === 0) {
      used = outcome.said.trim().split(/\r?\n/)[0] ?? voiceFor(lang);
      break;
    }
    lastComplaint = outcome.complaint;
  }
  if (!used) throw new Error(`la synthèse vocale a échoué : ${lastComplaint.trim().slice(0, 400)}`);

  const written = new Set((await readdir(dir)).filter((name) => name.endsWith('.wav')));
  const voice = new Map();
  for (const { key } of entries) {
    const file = path.join(dir, `${key}.wav`);
    if (!written.has(`${key}.wav`)) throw new Error(`voix manquante pour « ${key} »`);
    const seconds = await wavSeconds(file);
    if (!seconds) throw new Error(`durée illisible pour « ${key} »`);
    voice.set(key, { file, seconds });
  }
  voice.usedVoice = used;
  return voice;
}

/**
 * Toutes les phrases d'une étape : ses propres légendes, plus celles que le scénario partage
 * entre étapes (le rappel d'enregistrement, par exemple). Les clés partagées sont préfixées.
 */
export function phrasesOf(scenario, step, lang) {
  const entries = [];
  for (const [key, text] of Object.entries(step.captions ?? {})) {
    if (text[lang]) entries.push({ key, text: text[lang] });
  }
  for (const [key, text] of Object.entries(scenario.shared ?? {})) {
    if (text[lang]) entries.push({ key: `shared.${key}`, text: text[lang] });
  }
  return entries;
}
