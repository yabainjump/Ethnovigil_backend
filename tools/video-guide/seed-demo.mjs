// Garnit le schéma de démonstration pour que les écrans du réviseur et de l'administrateur
// aient de quoi montrer. Deux apports, bien séparés :
//
//  1. le référentiel scientifique (espèces, métabolites, preuves) recopié depuis le schéma de
//     travail : ce sont des données publiques, jamais des fiches d'enquête ;
//  2. quelques manifestations indésirables fictives, pour que l'écran « Harmoniser les termes »
//     ait des lignes à regrouper.
//
// Les colonnes qui désignent une personne (created_by, reviewed_by…) sont remises à NULL :
// les comptes du schéma de travail n'existent pas ici, et la démonstration n'a pas à les citer.
//
//   node seed-demo.mjs            (copie + manifestations)
//   node seed-demo.mjs --check    (ne fait que compter)
import { Client } from 'pg';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const SOURCE = process.env['EVG_SOURCE_SCHEMA'] ?? 'public';
const TARGET = process.env['EVG_DEMO_SCHEMA'] ?? 'ethnovigil_demo';
const ENV = process.env['EVG_ENV_FILE'] ?? 'd:/personnel/Michaela/projet/ethnovigil_backend/.env';
const checkOnly = process.argv.includes('--check');

// Dans l'ordre des dépendances. `blank` : colonnes vidées à la copie.
const TABLES = [
  { name: 'botanical_species', blank: ['created_by', 'validated_by'] },
  { name: 'metabolites', blank: [] },
  { name: 'vernacular_names', blank: [] },
  // La version LOTUS voyage avec les preuves : une contrainte exige que la preuve nomme la
  // publication dont elle vient.
  { name: 'lotus_releases', blank: [] },
  { name: 'species_metabolite_evidence', blank: ['created_by', 'reviewed_by', 'analysis_id'] },
];

const url = readFileSync(ENV, 'utf8').split(/\r?\n/).find((line) => line.startsWith('DATABASE_URL='))?.slice('DATABASE_URL='.length);
if (!url) throw new Error(`DATABASE_URL introuvable dans ${ENV}`);
const client = new Client({ connectionString: url });
await client.connect();

async function count(schema, table) {
  const { rows } = await client.query(`SELECT count(*)::int AS n FROM ${schema}.${table}`);
  return rows[0].n;
}

async function columnsOf(schema, table) {
  const { rows } = await client.query(
    'SELECT column_name, is_nullable FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 ORDER BY ordinal_position',
    [schema, table],
  );
  return rows;
}

// Remise à zéro du terrain : les fiches tournées lors d'une campagne précédente doivent
// disparaître, sinon la liste du réviseur ouvre la mauvaise enquête. Le référentiel reste.
if (process.argv.includes('--reset-field')) {
  if (!/demo/.test(TARGET)) throw new Error(`Refus : ${TARGET} ne ressemble pas à un schéma de démonstration.`);
  await client.query(`TRUNCATE ${TARGET}.surveys, ${TARGET}.observations CASCADE`);
  await client.query(`DELETE FROM ${TARGET}.localities WHERE name = 'Haut-Nkam'`);
  await client.query(`UPDATE ${TARGET}.species_metabolite_evidence SET review_status = 'pending', reviewed_by = NULL, reviewed_at = NULL`);
  process.stdout.write(`Terrain remis à zéro dans ${TARGET} ; le référentiel est conservé.\n`);
  await client.end();
  process.exit(0);
}

// Remet le volet scientifique dans l'état d'avant le tournage : fiche en brouillon, molécules
// à valider, propositions et synthèses effacées. Les sources documentaires et les données LOTUS
// restent, puisque ce sont les matériaux que la démonstration consomme.
if (process.argv.includes('--reset-science')) {
  if (!/demo/.test(TARGET)) throw new Error(`Refus : ${TARGET} ne ressemble pas à un schéma de démonstration.`);
  await client.query(`DELETE FROM ${TARGET}.ai_extraction_assertions`);
  await client.query(`DELETE FROM ${TARGET}.ai_extractions`);
  await client.query(`DELETE FROM ${TARGET}.ai_syntheses`);
  await client.query(`DELETE FROM ${TARGET}.assertion_sources`);
  await client.query(`DELETE FROM ${TARGET}.documentary_assertions`);
  await client.query(`DELETE FROM ${TARGET}.species_reports`);
  await client.query(`UPDATE ${TARGET}.species_metabolite_evidence SET review_status = 'pending', reviewed_by = NULL, reviewed_at = NULL`);
  await client.query(
    `UPDATE ${TARGET}.botanical_species
        SET validation_status = 'draft', validation_note = 'Fiche en attente de relecture scientifique.',
            validated_by = NULL, validated_at = NULL
      WHERE scientific_name = $1`,
    [process.env['EVG_DEMO_SPECIES'] ?? 'Psidium guajava'],
  );
  process.stdout.write(`Volet scientifique remis à zéro dans ${TARGET} ; sources et LOTUS conservés.\n`);
  await client.end();
  process.exit(0);
}

if (checkOnly) {
  for (const { name } of TABLES) {
    process.stdout.write(`${name.padEnd(30)} ${SOURCE}: ${await count(SOURCE, name)}   ${TARGET}: ${await count(TARGET, name)}\n`);
  }
  process.stdout.write(`${'adverse_events'.padEnd(30)} ${TARGET}: ${await count(TARGET, 'adverse_events')}\n`);
  await client.end();
  process.exit(0);
}

// Les colonnes qui désignent une personne et refusent NULL reçoivent le compte d'administration
// de la démonstration : la ligne doit bien porter un auteur, et ce sera celui-là.
const { rows: admins } = await client.query(`SELECT id FROM ${TARGET}.users WHERE role = 'admin' ORDER BY display_name LIMIT 1`);
const fallbackActor = admins[0]?.id ?? null;

// 1. Référentiel scientifique.
for (const { name, blank } of TABLES) {
  const source = await columnsOf(SOURCE, name);
  const target = new Map((await columnsOf(TARGET, name)).map((row) => [row.column_name, row.is_nullable]));
  const shared = source.filter((row) => target.has(row.column_name)).map((row) => row.column_name);
  const projection = shared.map((column) => {
    if (!blank.includes(column)) return `"${column}"`;
    if (target.get(column) === 'YES') return `NULL AS "${column}"`;
    return `'${fallbackActor}'::uuid AS "${column}"`;
  }).join(', ');
  const columns = shared.map((column) => `"${column}"`).join(', ');
  const { rowCount } = await client.query(
    `INSERT INTO ${TARGET}.${name} (${columns}) SELECT ${projection} FROM ${SOURCE}.${name} ON CONFLICT DO NOTHING`,
  );
  process.stdout.write(`${name.padEnd(30)} +${rowCount}\n`);
}

// 1 bis. LOTUS, mais seulement pour l'espèce que la démonstration analyse. Les 227 298 structures
// du schéma de travail n'ont rien à faire ici : l'analyse ne lit que les occurrences du taxon
// qu'on lui donne, et une copie ciblée tient en quelques centaines de lignes.
const LOTUS_FOR = (process.env['EVG_LOTUS_TAXON'] ?? 'Psidium guajava').split('|');
{
  const names = LOTUS_FOR.map((name) => name.trim()).filter(Boolean);
  const occurrences = await client.query(
    `INSERT INTO ${TARGET}.lotus_occurrences
       SELECT * FROM ${SOURCE}.lotus_occurrences WHERE organism_name = ANY($1::text[])
     ON CONFLICT DO NOTHING`,
    [names],
  );
  const structures = await client.query(
    `INSERT INTO ${TARGET}.lotus_structures
       SELECT * FROM ${SOURCE}.lotus_structures
        WHERE inchikey IN (SELECT inchikey FROM ${SOURCE}.lotus_occurrences WHERE organism_name = ANY($1::text[]))
     ON CONFLICT DO NOTHING`,
    [names],
  );
  process.stdout.write(`lotus (${names.join(', ')})`.padEnd(30) + ` +${occurrences.rowCount} occurrences, +${structures.rowCount} structures\n`);
}

// 2. Manifestations fictives, rattachées à la première observation du schéma de démonstration.
const { rows: observations } = await client.query(`SELECT id FROM ${TARGET}.observations ORDER BY client_created_at LIMIT 1`);
if (observations.length === 0) {
  process.stdout.write('Aucune observation : les manifestations ne sont pas posées.\n');
} else {
  const observationId = observations[0].id;
  // Des formulations différentes du même trouble : c'est exactement ce que l'écran d'harmonisation regroupe.
  const terms = ['Maux de tête', 'maux de tete', 'Mal de tête léger', 'Brûlures d’estomac', 'brulure estomac'];
  let added = 0;
  for (const term of terms) {
    const { rowCount } = await client.query(
      `INSERT INTO ${TARGET}.adverse_events (id, observation_id, reported_term) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [randomUUID(), observationId, term],
    );
    added += rowCount;
  }
  process.stdout.write(`adverse_events                 +${added}\n`);
}

await client.end();
