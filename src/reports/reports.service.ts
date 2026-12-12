import { createHash, randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { AiSynthesisReviewService } from '../ai/ai-synthesis-review.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { PrivateFileStorageService } from '../photos/private-photo-storage.service.js';
import { reportCsv, type ReportStatus } from './report-csv.js';
import { buildSnapshot, REPORT_FORMAT, type ReportSnapshot } from './report-model.js';
import { renderReportPdf } from './report-pdf.js';
import type { ReviewReportDto } from './reports.dto.js';
import { ReportsRepository, type ReportRow } from './reports.repository.js';

export interface ReportSummary {
  id: string; version: number; status: ReportRow['status']; format: string; generatedAt: string; generatedBy: string;
  reviewedAt: string | null; reviewedBy: string | null; reviewNote: string; summary: Record<string, number>;
  dataSha256: string; pdf: { bytes: number; sha256: string }; csv: { bytes: number; sha256: string };
}
export interface ReportFile { fileName: string; mimeType: string; bytes: number; sha256: string; stream: NodeJS.ReadableStream }

const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex');

/**
 * Rapports scientifiques par plante (J8.1, ADR-0030), produits et validés par les réviseurs et l'administrateur.
 * Chaque version est archivée : instantané des données, PDF et CSV, avec leurs empreintes.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly repository: ReportsRepository,
    private readonly storage: PrivateFileStorageService,
    private readonly synthesisReview: AiSynthesisReviewService,
  ) {}

  async list(speciesId: string): Promise<ReportSummary[]> {
    if (!await this.repository.species(speciesId)) throw new NotFoundException();
    return (await this.repository.list(speciesId)).map(present);
  }

  async generate(speciesId: string, user: AuthenticatedUser): Promise<ReportSummary> {
    const species = await this.repository.species(speciesId);
    if (!species) throw new NotFoundException();
    // Un rapport porte sur une plante dont l'identité botanique est garantie par un réviseur (§ 2.4.8).
    if (species.validationStatus !== 'validated') throw new BadRequestException('Species must be validated before a report');
    const id = randomUUID();
    const generatedBy = await this.repository.userName(user.id);
    const written: string[] = [];
    try {
      const row = await this.repository.transaction(async (manager) => {
        const version = await this.repository.nextVersion(manager, speciesId);
        // La synthèse est figée ici, telle qu'un réviseur l'a acceptée (point 14). Une synthèse validée plus tard
        // n'altère aucun rapport déjà produit : elle demande une nouvelle version.
        const snapshot = buildSnapshot({
          ...await this.repository.snapshotInput(speciesId, { id, version, generatedAt: new Date().toISOString(), generatedBy }),
          synthesis: await this.synthesisReview.current(speciesId),
        });
        const data = Buffer.from(JSON.stringify(snapshot), 'utf8');
        const dataSha = sha256(data);
        const base = `reports/${speciesId}/${id}/v${version}`;
        await this.storage.store(`${base}-donnees.json`, data, dataSha); written.push(`${base}-donnees.json`);
        const files = await this.render(snapshot, { status: 'draft', reviewedBy: null, reviewedAt: null, note: '' }, dataSha, `${base}-brouillon`, written);
        await manager.query(`INSERT INTO species_reports (id, species_id, version, status, format, generated_by, generated_at, summary,
            data_object_key, data_sha256, data_bytes, pdf_object_key, pdf_sha256, pdf_bytes, csv_object_key, csv_sha256, csv_bytes)
          VALUES ($1, $2, $3, 'draft', $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
          [id, speciesId, version, REPORT_FORMAT, user.id, snapshot.report.generatedAt, JSON.stringify(summaryOf(snapshot)),
            `${base}-donnees.json`, dataSha, data.length, files.pdf.key, files.pdf.sha, files.pdf.bytes, files.csv.key, files.csv.sha, files.csv.bytes]);
        await this.audit(manager, user.id, id, 'generated', version);
        return this.repository.get(id, manager);
      });
      return present(row as ReportRow);
    } catch (error) {
      // Rien n'est enregistré en base : les fichiers déjà écrits ne doivent pas rester orphelins.
      await Promise.all(written.map((key) => this.storage.remove(key).catch(() => undefined)));
      throw error;
    }
  }

  async review(id: string, input: ReviewReportDto, user: AuthenticatedUser): Promise<ReportSummary> {
    const written: string[] = [];
    try {
      const row = await this.repository.transaction(async (manager) => {
        const report = await this.repository.get(id, manager, true);
        if (!report) throw new NotFoundException();
        // Une version validée ou rejetée ne change plus : une nouvelle version se produit à la place.
        if (report.status !== 'draft') throw new ConflictException('Report already reviewed');
        const snapshot = await this.readSnapshot(report);
        const reviewedAt = new Date().toISOString();
        const status: ReportStatus = { status: input.decision, reviewedBy: await this.repository.userName(user.id), reviewedAt, note: (input.note ?? '').trim() };
        const suffix = input.decision === 'validated' ? 'valide' : 'rejete';
        const files = await this.render(snapshot, status, report.data_sha256, `reports/${report.species_id}/${id}/v${report.version}-${suffix}`, written);
        await manager.query(`UPDATE species_reports SET status = $2, reviewed_by = $3, reviewed_at = $4, review_note = $5,
            pdf_object_key = $6, pdf_sha256 = $7, pdf_bytes = $8, csv_object_key = $9, csv_sha256 = $10, csv_bytes = $11 WHERE id = $1`,
          [id, input.decision, user.id, reviewedAt, status.note, files.pdf.key, files.pdf.sha, files.pdf.bytes, files.csv.key, files.csv.sha, files.csv.bytes]);
        await this.audit(manager, user.id, id, input.decision, report.version);
        return this.repository.get(id, manager);
      });
      return present(row as ReportRow);
    } catch (error) {
      await Promise.all(written.map((key) => this.storage.remove(key).catch(() => undefined)));
      throw error;
    }
  }

  async file(id: string, kind: 'pdf' | 'csv'): Promise<ReportFile> {
    const report = await this.repository.get(id);
    if (!report) throw new NotFoundException();
    const key = kind === 'pdf' ? report.pdf_object_key : report.csv_object_key;
    const sha = kind === 'pdf' ? report.pdf_sha256 : report.csv_sha256;
    const bytes = kind === 'pdf' ? report.pdf_bytes : report.csv_bytes;
    // Un fichier archivé altéré n'est jamais servi.
    if (!await this.storage.matchesPath(key, sha, bytes)) throw new InternalServerErrorException('Archived report file is missing or altered');
    const species = await this.repository.species(report.species_id);
    const slug = (species?.scientificName ?? 'plante').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
    const state = report.status === 'draft' ? 'brouillon' : report.status === 'validated' ? 'valide' : 'rejete';
    return { fileName: `rapport-${slug}-v${report.version}-${state}.${kind}`, mimeType: kind === 'pdf' ? 'application/pdf' : 'text/csv; charset=utf-8',
      bytes, sha256: sha, stream: this.storage.open(key) };
  }

  private async render(snapshot: ReportSnapshot, status: ReportStatus, dataSha: string, base: string, written: string[]) {
    const pdf = await renderReportPdf(snapshot, status, dataSha);
    const csv = Buffer.from(reportCsv(snapshot, status, dataSha), 'utf8');
    const result = { pdf: { key: `${base}.pdf`, sha: sha256(pdf), bytes: pdf.length }, csv: { key: `${base}.csv`, sha: sha256(csv), bytes: csv.length } };
    await this.storage.store(result.pdf.key, pdf, result.pdf.sha); written.push(result.pdf.key);
    await this.storage.store(result.csv.key, csv, result.csv.sha); written.push(result.csv.key);
    return result;
  }

  private async readSnapshot(report: ReportRow): Promise<ReportSnapshot> {
    if (!await this.storage.matchesPath(report.data_object_key, report.data_sha256, report.data_bytes)) {
      throw new InternalServerErrorException('Report data snapshot is missing or altered');
    }
    const chunks: Buffer[] = [];
    for await (const chunk of this.storage.open(report.data_object_key)) chunks.push(chunk as Buffer);
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as ReportSnapshot;
  }

  private audit(manager: EntityManager, actorId: string, reportId: string, action: string, revision: number) {
    return manager.query(`INSERT INTO audit_events (id, actor_id, entity_type, entity_id, action, revision) VALUES (gen_random_uuid(), $1, 'species_report', $2, $3, $4)`,
      [actorId, reportId, `report_${action}`, revision]);
  }
}

function summaryOf(snapshot: ReportSnapshot): Record<string, number> {
  return {
    observations: snapshot.field.observations, manifestations: snapshot.field.manifestations, metabolites: snapshot.metabolites.length,
    moleculesWithPredictions: snapshot.toxicity.length, predictions: snapshot.toxicity.reduce((sum, m) => sum + m.predictions.length, 0),
    documentedStatements: snapshot.documented.length, references: snapshot.references.length,
    synthesisSections: snapshot.synthesis?.sections.length ?? 0,
  };
}

function present(row: ReportRow): ReportSummary {
  return {
    id: row.id, version: row.version, status: row.status, format: row.format, generatedAt: new Date(row.generated_at).toISOString(),
    generatedBy: row.generated_by_name, reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null, reviewedBy: row.reviewed_by_name,
    reviewNote: row.review_note, summary: row.summary, dataSha256: row.data_sha256,
    pdf: { bytes: row.pdf_bytes, sha256: row.pdf_sha256 }, csv: { bytes: row.csv_bytes, sha256: row.csv_sha256 },
  };
}
