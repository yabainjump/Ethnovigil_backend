// Localise le Chromium installé par Playwright et ouvre un contexte qui s'enregistre.
// Aucun paquet `playwright` complet n'est installé : seul `playwright-core` est présent,
// et les navigateurs viennent du cache partagé `ms-playwright` déjà sur la machine.
import { chromium } from 'playwright-core';
import { readdir, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const CACHE = process.env['PLAYWRIGHT_BROWSERS_PATH']
  ?? path.join(process.env['LOCALAPPDATA'] ?? '', 'ms-playwright');

/** Chemin de l'exécutable Chromium le plus récent du cache. */
export async function chromiumPath() {
  if (process.env['EVG_CHROME']) return process.env['EVG_CHROME'];
  const entries = (await readdir(CACHE)).filter((name) => /^chromium-\d+$/.test(name));
  if (entries.length === 0) throw new Error(`Aucun Chromium dans ${CACHE}`);
  entries.sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const entry of entries) {
    // Les versions récentes rangent l'exécutable sous `chrome-win64`; les anciennes sous `chrome-win`.
    for (const folder of ['chrome-win64', 'chrome-win']) {
      const candidate = path.join(CACHE, entry, folder, 'chrome.exe');
      if (existsSync(candidate)) return candidate;
    }
  }
  throw new Error(`Exécutable Chromium introuvable dans ${CACHE}`);
}

/**
 * Ouvre un contexte persistant qui enregistre une vidéo dans `videoDir`.
 * Un contexte = une vidéo : les mini-vidéos sont obtenues en fermant le contexte
 * à la fin de chaque étape. Le profil, lui, est conservé d'une étape à l'autre :
 * les brouillons d'enquête vivent dans IndexedDB et doivent survivre entre deux vidéos.
 */
export async function openStageContext({ videoDir, userDataDir, size = { width: 1280, height: 720 }, session = null, locale = 'fr-FR' }) {
  await mkdir(videoDir, { recursive: true });
  await mkdir(userDataDir, { recursive: true });
  const context = await chromium.launchPersistentContext(userDataDir, {
    executablePath: await chromiumPath(),
    headless: true,
    args: ['--force-device-scale-factor=1', '--hide-scrollbars'],
    viewport: size,
    recordVideo: { dir: videoDir, size },
    locale,
    timezoneId: 'Africa/Douala',
    permissions: ['geolocation'],
    geolocation: { latitude: 5.1489, longitude: 10.5178 }, // Bangangté, pour que la carte montre le terrain
    deviceScaleFactor: 1,
  });
  if (session) {
    // La session vit dans `sessionStorage` (clé `authenticated-session`) : on la pose avant le
    // premier script de l'application, pour que la vidéo démarre sur l'écran utile et non sur
    // la page de connexion — celle-ci a sa propre mini-vidéo.
    await context.addInitScript(([key, value]) => {
      window.sessionStorage.setItem(key, value);
    }, ['authenticated-session', JSON.stringify(session)]);
  }
  await context.addInitScript(overlayScript);
  return context;
}

/** Bandeau de légende, badge de titre et curseur visible : injectés dans chaque document. */
function overlayScript() {
  const style = (element, declarations) => Object.assign(element.style, declarations);
  const make = (id, declarations) => {
    const existing = document.getElementById(id);
    if (existing) return existing;
    const element = document.createElement('div');
    element.id = id;
    style(element, { position: 'fixed', zIndex: '2147483647', pointerEvents: 'none', ...declarations });
    document.body.appendChild(element);
    return element;
  };

  const caption = () => make('evg-caption', {
    left: '0', right: '0', bottom: '0', padding: '16px 28px 18px',
    font: '500 21px/1.35 "Segoe UI", system-ui, sans-serif', color: '#f8fafc',
    background: 'linear-gradient(to top, rgba(2,6,23,.94) 60%, rgba(2,6,23,0))',
    textShadow: '0 1px 3px rgba(0,0,0,.6)', transition: 'opacity .25s', opacity: '0',
    textAlign: 'center', letterSpacing: '.1px',
  });
  const badge = () => make('evg-badge', {
    left: '18px', top: '14px', padding: '7px 14px', borderRadius: '999px',
    font: '600 13px/1 "Segoe UI", system-ui, sans-serif', color: '#ecfdf5',
    background: 'rgba(6,78,59,.88)', border: '1px solid rgba(167,243,208,.35)',
    letterSpacing: '.3px', opacity: '0', transition: 'opacity .25s',
  });
  const cursor = () => make('evg-cursor', {
    width: '22px', height: '22px', marginLeft: '-11px', marginTop: '-11px', borderRadius: '50%',
    border: '2px solid rgba(225,29,72,.9)', background: 'rgba(225,29,72,.22)',
    left: '-60px', top: '-60px', transition: 'transform .12s ease-out',
  });

  window.__evgSay = (text) => { const bar = caption(); bar.textContent = text ?? ''; bar.style.opacity = text ? '1' : '0'; };
  window.__evgBadge = (text) => { const chip = badge(); chip.textContent = text ?? ''; chip.style.opacity = text ? '1' : '0'; };
  window.__evgHalo = (box) => {
    const halo = make('evg-halo', { border: '3px solid #e11d48', borderRadius: '10px', boxShadow: '0 0 0 4px rgba(225,29,72,.18)', transition: 'opacity .2s', opacity: '0' });
    if (!box) { halo.style.opacity = '0'; return; }
    style(halo, { left: `${box.x - 4}px`, top: `${box.y - 4}px`, width: `${box.width + 8}px`, height: `${box.height + 8}px`, opacity: '1' });
  };
  window.__evgPulse = (down) => { const dot = cursor(); dot.style.transform = down ? 'scale(.62)' : 'scale(1)'; };

  const place = (event) => { const dot = cursor(); style(dot, { left: `${event.clientX}px`, top: `${event.clientY}px` }); };
  addEventListener('mousemove', place, true);
  addEventListener('mousedown', () => window.__evgPulse(true), true);
  addEventListener('mouseup', () => window.__evgPulse(false), true);
}
