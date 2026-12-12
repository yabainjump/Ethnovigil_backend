import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
import { ASSERTION_CATEGORY_LABELS, NATURE_LABELS, labelOf, type ReportNature } from './report-labels.js';
import { REPORT_LIMITS, RUBRICS, reportLimits, type CountLine, type ReportSnapshot } from './report-model.js';
import type { ReportStatus } from './report-csv.js';

// DejaVu Sans couvre le grec et les symboles scientifiques (α-pinène, ± µ ≤) que les polices standard du PDF ignorent.
const require = createRequire(import.meta.url);
const FONT = { regular: require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf'), bold: require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'),
  italic: require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Oblique.ttf') };

/** Une couleur par nature de donnée (design.md, « Rapports — J8.1 ») : trait, fond léger. */
export const NATURE_COLORS: Record<ReportNature, { stroke: string; fill: string }> = {
  terrain: { stroke: '#2B7A78', fill: '#E6F4F1' },
  documentaire: { stroke: '#1F5C4A', fill: '#EAF3EE' },
  experimental: { stroke: '#3B5BA5', fill: '#EAF0FB' },
  predictif: { stroke: '#B7791F', fill: '#FDF3E1' },
  methode: { stroke: '#5F6B66', fill: '#F1F3F2' },
};
const INK = '#16322A';
const MUTED = '#5F6B66';
const MARGIN = 48;

/**
 * « 7 » ou « 7 (+2 à vérifier) » : les articles trouvés sous un synonyme incertain restent visibles sans se
 * confondre avec ceux de l'espèce elle-même (ADR-0033, protocole § II.3.4.2).
 */
function articles(molecule: { articleCount: number; uncertainArticleCount: number }): string {
  return molecule.uncertainArticleCount
    ? `${molecule.articleCount} (+${molecule.uncertainArticleCount} à vérifier)` : String(molecule.articleCount);
}

interface Column { header: string; width: number; align?: 'left' | 'right' }

/** Rend le PDF d'un rapport depuis son instantané. Même instantané, même contenu. */
export function renderReportPdf(snapshot: ReportSnapshot, status: ReportStatus, dataSha256: string): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4', margins: { top: MARGIN, bottom: MARGIN + 18, left: MARGIN, right: MARGIN }, bufferPages: true,
    info: { Title: `Rapport scientifique — ${snapshot.species.scientificName}`, Author: 'EthnoVigil', Subject: `Rapport version ${snapshot.report.version}`,
      Creator: snapshot.format, CreationDate: new Date(snapshot.report.generatedAt) },
  });
  doc.registerFont('regular', FONT.regular); doc.registerFont('bold', FONT.bold); doc.registerFont('italic', FONT.italic);
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });

  const width = doc.page.width - MARGIN * 2;
  const bottom = () => doc.page.height - doc.page.margins.bottom;
  const ensure = (height: number) => { if (doc.y + height > bottom()) doc.addPage(); };
  const text = (value: string, options: PDFKit.Mixins.TextOptions & { font?: string; size?: number; color?: string } = {}) => {
    doc.font(options.font ?? 'regular').fontSize(options.size ?? 9).fillColor(options.color ?? INK).text(value, { width, ...options });
  };

  // --- En-tête, statut, légende ---
  text('EthnoVigil — Rapport scientifique par plante', { font: 'bold', size: 15 });
  doc.moveDown(0.2);
  text(`${snapshot.species.scientificName}`, { font: 'italic', size: 13, continued: true });
  text(` ${snapshot.species.author}`, { size: 11, color: MUTED });
  doc.moveDown(0.15);
  text(`${snapshot.species.family} · version ${snapshot.report.version} du rapport · produit le ${dateFr(snapshot.report.generatedAt)}`, { size: 9, color: MUTED });
  doc.moveDown(0.6);
  const banner = status.status === 'validated' ? { stroke: '#1F5C4A', fill: '#DDF0E6' } : status.status === 'rejected' ? { stroke: '#B42318', fill: '#FDECEC' } : { stroke: '#B7791F', fill: '#FDF3E1' };
  const bannerText = status.status === 'draft' ? 'BROUILLON — NON VALIDÉ PAR UN RÉVISEUR. Ne pas citer.'
    : `${status.status === 'validated' ? 'VALIDÉ' : 'REJETÉ'} par ${status.reviewedBy ?? 'un réviseur'} le ${status.reviewedAt ? dateFr(status.reviewedAt) : ''}${status.note ? ` — ${status.note}` : ''}`;
  box(banner, bannerText, 'bold', 10);
  doc.moveDown(0.6);
  text('Nature des données', { font: 'bold', size: 9 });
  for (const nature of ['terrain', 'documentaire', 'experimental', 'predictif', 'methode'] as const) {
    const y = doc.y + 2; doc.rect(MARGIN, y, 9, 9).fill(NATURE_COLORS[nature].stroke);
    doc.font('regular').fontSize(8.5).fillColor(INK).text(NATURE_LABELS[nature], MARGIN + 14, doc.y, { width: width - 14 });
  }
  doc.x = MARGIN; doc.moveDown(0.4);

  // --- 1. Identification ---
  const s = snapshot.species;
  rubric(1, 'documentaire');
  table([{ header: 'Champ', width: 0.3 }, { header: 'Valeur', width: 0.7 }], [
    ['Nom scientifique', `${s.scientificName} ${s.author}`.trim()], ['Famille', s.family], ['Genre', s.genus], ['Rang', s.rank],
    ['Statut taxonomique', s.taxonomicStatus], ['Fiche validée le', s.validatedAt ? dateFr(s.validatedAt) : 'Non renseigné'],
    ['Synonymes', s.synonyms.join(', ') || 'Aucun'], ['Noms vernaculaires', s.vernacularNames.join(', ') || 'Aucun'],
    ...s.identifiers.map((id) => [`Identifiant ${id.provider}`, id.externalId]),
  ], 'documentaire');

  // --- 2. Ethnobotanique ---
  const f = snapshot.field;
  rubric(2, 'terrain');
  note(`${f.observations} observation(s) à identification confirmée, dans ${f.surveys} enquête(s), ${f.respondents} source(s) d’information, ${f.uses} usage(s) décrit(s). `
    + `${f.presumedOnly} observation(s) ne portent que le nom présumé de la plante : elles ne sont pas comptées.`, 'terrain');
  countTable('Partie utilisée', f.plantParts); countTable('Préparation', f.preparations); countTable('Voie d’administration', f.routes);
  countTable('Utilisation seule ou en mélange', f.mixtures);
  statements(snapshot.documented.filter((d) => !['Effet indésirable', 'Toxicité'].includes(d.category)), 'Usages et informations documentés');

  // --- 3. Manifestations ---
  rubric(3, 'terrain');
  note(`${f.manifestations} manifestation(s) rapportée(s), dans ${f.observationsWithManifestation} observation(s) ; ${f.toNormalize} encore à normaliser. `
    + 'Les termes exacts des répondants ne figurent pas dans ce rapport : seuls les termes normalisés sont comptés.', 'terrain');
  countTable('Terme normalisé', f.normalizedTerms); countTable('Système', f.bodySystems); countTable('Gravité', f.severities);
  countTable('Évolution', f.evolutions); countTable('Délai d’apparition', f.onsets);
  statements(snapshot.documented.filter((d) => ['Effet indésirable', 'Toxicité'].includes(d.category)), 'Effets indésirables et toxicité documentés');

  // --- 4 et 5. Métabolites et chimie ---
  rubric(4, 'documentaire');
  if (!snapshot.metabolites.length) note('Aucun métabolite accepté par un réviseur pour cette espèce.', 'documentaire');
  else {
    // Les molécules arrivent classées par nombre d'articles (ADR-0033) : la colonne le montre, et la note dit ce
    // que ce nombre compte, pour qu'il ne se lise pas comme une teneur.
    note('Les molécules sont classées par le nombre d’articles qui les rapportent dans cette plante. '
      + 'Ce nombre compte des publications ; il ne dit pas en quelle quantité la molécule est présente.', 'documentaire');
    table([{ header: 'Métabolite', width: 0.27 }, { header: 'Articles', width: 0.09, align: 'right' }, { header: 'Niveau', width: 0.11 },
      { header: 'Partie', width: 0.16 }, { header: 'Source et référence', width: 0.37 }],
    snapshot.metabolites.map((m) => [m.name, articles(m), m.level, m.parts.join(', ') || '—',
      [...m.sources, ...m.references.map((doi) => `doi:${doi}`)].join(' · ')]), 'documentaire');
  }
  rubric(5, 'documentaire');
  if (snapshot.metabolites.length) table([{ header: 'Métabolite', width: 0.24 }, { header: 'Formule', width: 0.13 }, { header: 'Masse (Da)', width: 0.11, align: 'right' },
    { header: 'CID', width: 0.1, align: 'right' }, { header: 'Classe chimique', width: 0.42 }],
    snapshot.metabolites.map((m) => [m.name, m.formula, m.exactMass === null ? '—' : m.exactMass.toLocaleString('fr-FR', { minimumFractionDigits: 4, maximumFractionDigits: 4 }), m.pubchemCid ? String(m.pubchemCid) : '—',
      [m.pathway, m.superclass, m.chemicalClass].filter(Boolean).join(' › ') || '—']), 'documentaire');
  else note('Sans métabolite accepté, aucune information chimique.', 'documentaire');

  // --- 6. Prédictions ---
  rubric(6, 'predictif');
  note(REPORT_LIMITS.find((limit) => limit.nature === 'predictif')?.text ?? '', 'predictif');
  if (!snapshot.toxicity.length) note('Aucune prédiction toxicologique acceptée par un réviseur pour cette espèce.', 'predictif');
  for (const molecule of snapshot.toxicity) {
    ensure(40); text(molecule.name, { font: 'bold', size: 9 });
    table([{ header: 'Famille', width: 0.2 }, { header: 'Point étudié', width: 0.25 }, { header: 'Résultat du modèle', width: 0.2 },
      { header: 'Confiance', width: 0.13 }, { header: 'Modèle et date', width: 0.22 }],
      molecule.predictions.map((p) => [p.category, p.endpoint, p.result, p.confidence, `${p.model} ${p.version}${p.date ? ` · ${p.date}` : ''}`]), 'predictif');
  }

  // --- 7 et 8. Docking et IA ---
  rubric(7, 'predictif'); note('Non réalisé à ce stade : le docking moléculaire est prévu au jalon J9. Aucun résultat n’est affiché à sa place.', 'predictif');
  // Rubrique 8 : écrite seulement si un réviseur a validé la synthèse (ADR-0034, point 10). Sans validation, elle
  // garde son « non réalisée » — une synthèse produite mais non acceptée n'apparaît nulle part.
  rubric(8, 'predictif');
  const synthesis = snapshot.synthesis;
  if (!synthesis) note('Non réalisée pour cette plante : aucune synthèse n’a été validée par un réviseur. Rien n’est affiché à sa place.', 'predictif');
  else {
    note(`Rédigée par ${synthesis.model} à partir des ${synthesis.assertionCount} affirmations documentaires validées de cette plante, `
      + `puis acceptée par un réviseur le ${dateFr(synthesis.reviewedAt)}. Proposée par un modèle de langage, vérifiée par un humain.`, 'predictif');
    for (const section of synthesis.sections) {
      ensure(40); text(section.title, { font: 'bold', size: 9 });
      text(section.text, { size: 9 });
    }
    if (!synthesis.sections.length) note('La synthèse validée ne contient aucune section : rien n’est affiché à sa place.', 'predictif');
    // Ce que les affirmations ne couvrent pas est un comptage du serveur, jamais une phrase du modèle.
    if (synthesis.coverage.missing.length)
      note(`Aucune affirmation validée pour cette plante dans les catégories suivantes : ${synthesis.coverage.missing.map((category) => labelOf(ASSERTION_CATEGORY_LABELS, category)).join(', ')}. `
        + 'La synthèse ne dit donc rien de ces aspects, ce qui ne signifie pas qu’ils soient sans objet.', 'predictif');
  }

  // --- 9. Références ---
  rubric(9, 'documentaire');
  if (!snapshot.references.length) note('Aucune référence acceptée.', 'documentaire');
  snapshot.references.forEach((reference, index) => {
    ensure(24); text(`${index + 1}. ${reference.text}${reference.doi ? ` — doi:${reference.doi}` : ''}${!reference.doi && reference.url ? ` — ${reference.url}` : ''}`, { size: 8.5 });
  });

  // --- 10. Méthodes ---
  rubric(10, 'methode');
  table([{ header: 'Étape', width: 0.3 }, { header: 'Outil et version', width: 0.36 }, { header: 'Statut, date, empreinte', width: 0.34 }], [
    ...snapshot.methods.lotus.map((release) => ['Base phytochimique LOTUS', `Version figée ${release.version}`, `doi:${release.doi} · ${release.license}`]),
    ...snapshot.methods.analyses.map((a) => [a.kind, a.tools || '—', [a.status, a.finishedAt ? dateFr(a.finishedAt) : '', a.inputSha256 ? `entrée ${a.inputSha256.slice(0, 16)}…` : ''].filter(Boolean).join(' · ')]),
    ...snapshot.methods.submissions.map((sub) => ['Prédiction toxicologique (import contrôlé)', `${sub.tool} ${sub.version}`, [sub.predictedOn ?? '', sub.fileSha256 ? `fichier ${sub.fileSha256.slice(0, 16)}…` : ''].filter(Boolean).join(' · ')]),
    ['Rapport', snapshot.format, `données sha256 ${dataSha256}`],
  ], 'methode');

  // --- 11. Limites ---
  rubric(11, 'methode');
  for (const limit of reportLimits(snapshot)) note(limit.text, limit.nature);

  // --- 12. Date ---
  rubric(12, 'methode');
  text(`Produit le ${dateFr(snapshot.report.generatedAt)} par ${snapshot.report.generatedBy}. Les données sont celles de cet instant.`);
  if (status.reviewedAt) text(`${status.status === 'validated' ? 'Validé' : 'Rejeté'} le ${dateFr(status.reviewedAt)} par ${status.reviewedBy ?? 'un réviseur'}.`);

  // --- Pieds de page ---
  const range = doc.bufferedPageRange();
  for (let index = 0; index < range.count; index++) {
    doc.switchToPage(range.start + index);
    const footer = `EthnoVigil · ${snapshot.species.scientificName} · rapport v${snapshot.report.version} · ${status.status === 'draft' ? 'BROUILLON' : status.status === 'validated' ? 'validé' : 'rejeté'} · données ${dataSha256.slice(0, 12)} · page ${index + 1}/${range.count}`;
    // Le pied de page est sous la marge du bas : sans lever cette marge, pdfkit ouvrirait une page de plus pour l'écrire.
    const bottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font('regular').fontSize(7).fillColor(MUTED).text(footer, MARGIN, doc.page.height - MARGIN + 4, { width, align: 'center', lineBreak: false });
    doc.page.margins.bottom = bottomMargin;
  }
  doc.end();
  return done;

  function rubric(number: number, nature: ReportNature) {
    ensure(60); doc.moveDown(0.8);
    const y = doc.y;
    doc.rect(MARGIN, y, 4, 16).fill(NATURE_COLORS[nature].stroke);
    doc.font('bold').fontSize(11.5).fillColor(INK).text(`${number}. ${RUBRICS[number - 1]}`, MARGIN + 10, y + 1, { width: width - 130, continued: false });
    doc.font('bold').fontSize(7.5).fillColor(NATURE_COLORS[nature].stroke).text(NATURE_LABELS[nature].toUpperCase(), MARGIN + width - 120, y + 4, { width: 120, align: 'right' });
    doc.x = MARGIN; doc.y = y + 22;
  }
  /** Encadré coloré : la hauteur est mesurée avant d'écrire, pour que le texte n'apparaisse qu'une fois dans le PDF. */
  function box(colors: { stroke: string; fill: string }, value: string, font: string, size: number) {
    const inner = width - 20;
    const height = doc.font(font).fontSize(size).heightOfString(value, { width: inner }) + 14;
    ensure(height);
    const top = doc.y;
    doc.save().rect(MARGIN, top, width, height).lineWidth(0.8).fillAndStroke(colors.fill, colors.stroke).restore();
    doc.font(font).fontSize(size).fillColor(INK).text(value, MARGIN + 10, top + 7, { width: inner });
    doc.x = MARGIN; doc.y = top + height;
  }
  function note(value: string, nature: ReportNature) {
    doc.moveDown(0.2); box(NATURE_COLORS[nature], value, 'regular', 8.5); doc.moveDown(0.3);
  }
  function countTable(title: string, items: CountLine[]) {
    if (!items.length) return;
    table([{ header: title, width: 0.6 }, { header: 'Effectif', width: 0.2, align: 'right' }, { header: 'Part', width: 0.2, align: 'right' }],
      items.map((item) => [item.label, String(item.count), `${(Math.round(item.share * 1000) / 10).toLocaleString('fr-FR')} %`]), 'terrain');
  }
  function statements(items: ReportSnapshot['documented'], title: string) {
    if (!items.length) return;
    ensure(30); doc.moveDown(0.3); text(title, { font: 'bold', size: 9 });
    table([{ header: 'Nature', width: 0.17 }, { header: 'Catégorie', width: 0.17 }, { header: 'Affirmation validée', width: 0.44 }, { header: 'Références', width: 0.22 }],
      items.map((item) => [NATURE_LABELS[item.nature], `${item.category} (${item.evidence})`, item.population ? `${item.statement} — population : ${item.population}` : item.statement,
        item.sources.join(' · ') || '—']), 'documentaire', items.map((item) => item.nature));
  }
  function table(columns: Column[], rows: string[][], nature: ReportNature, rowNatures?: ReportNature[]) {
    const widths = columns.map((column) => column.width * width);
    const padding = 4;
    const rowHeight = (cells: string[], font: string) => Math.max(...cells.map((cell, i) =>
      doc.font(font).fontSize(8).heightOfString(cell || '—', { width: widths[i] - padding * 2 }))) + padding * 2;
    const drawRow = (cells: string[], font: string, fill: string | null, accent?: string) => {
      const height = rowHeight(cells, font);
      if (doc.y + height > bottom()) { doc.addPage(); drawHeader(); }
      const y = doc.y;
      if (fill) doc.rect(MARGIN, y, width, height).fill(fill);
      if (accent) doc.rect(MARGIN, y, 2.5, height).fill(accent);
      let x = MARGIN;
      cells.forEach((cell, i) => {
        doc.font(font).fontSize(8).fillColor(INK).text(cell || '—', x + padding, y + padding, { width: widths[i] - padding * 2, align: columns[i].align ?? 'left' });
        x += widths[i];
      });
      doc.moveTo(MARGIN, y + height).lineTo(MARGIN + width, y + height).lineWidth(0.4).strokeColor('#D6E2DC').stroke();
      doc.x = MARGIN; doc.y = y + height;
    };
    const drawHeader = () => drawRow(columns.map((column) => column.header), 'bold', NATURE_COLORS[nature].fill);
    ensure(40); drawHeader();
    rows.forEach((row, index) => drawRow(row, 'regular', null, rowNatures ? NATURE_COLORS[rowNatures[index]].stroke : undefined));
    doc.moveDown(0.4);
  }
}

function dateFr(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Douala' });
}
