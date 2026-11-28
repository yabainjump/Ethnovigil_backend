#!/usr/bin/env node
// Sous Windows, Vite charge Vitest deux fois quand le dossier courant commence par une lettre de lecteur en
// minuscule (« d:\ » au lieu de « D:\ », ce que font certains éditeurs et Git Bash). Tous les tests échouent alors
// avant même de démarrer : « Vitest failed to find the runner » ou « Cannot read properties of undefined (reading
// 'config') ». Ce lanceur remet la lettre en majuscule, puis exécute le script Node demandé.
//
//   node tools/run-with-upper-drive.mjs node_modules/vitest/vitest.mjs run
import { spawnSync } from 'node:child_process';

const [script, ...args] = process.argv.slice(2);
if (!script) {
  console.error('Usage : node tools/run-with-upper-drive.mjs <script Node> [arguments…]');
  process.exit(2);
}
const cwd = process.platform === 'win32'
  ? process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase())
  : process.cwd();
const result = spawnSync(process.execPath, [script, ...args], { cwd, stdio: 'inherit' });
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
