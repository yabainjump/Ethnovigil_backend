import { createHash } from 'node:crypto';
import {
  BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, Logger, NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { appEnvironment } from '../config/environment.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { returnedRow } from '../database/returning.js';
import { ASSERTION_CATEGORIES } from './ai-extraction.prompt.js';
import { AiProviderError, AnthropicProvider, OpenRouterProvider, type AiProvider } from './ai-provider.js';
import { AiQuotaService } from './ai-quota.service.js';
import {
  MAX_ASSERTIONS, MAX_METABOLITES, MIN_ASSERTIONS, SYNTHESIS_SYSTEM_PROMPT, buildSynthesisPrompt, coverageOf,
  parseSynthesis, type ProposedSection, type SynthesisAssertion, type SynthesisInput, type SynthesisMetabolite,
} from './ai-synthesis.prompt.js';

/**
 * J10, second livrable (ADR-0034) : production de la synthèse par plante.
 *
 * Ce fichier **produit** une synthèse ; il ne la valide jamais. Il n'y a ici aucun chemin qui pose
 * `review_status = 'accepted'` ni `reviewed_by` : la décision du réviseur vit dans `ai-synthesis-review.service.ts`,
 * pour que le code qui parle au modèle n'ait aucun moyen de faire entrer sa sortie dans un rapport (point 10).
 *
 * Il ne touche pas non plus aux affirmations : il les lit, acceptées, et c'est tout. Aucun `INSERT` ni `UPDATE` sur
 * `documentary_assertions` n'existe dans ce fichier, et `ai-whitelist.spec.ts` le vérifie en relisant le source.
 */
@Injectable()
export class AiSynthesisService {
  private readonly logger = new Logger(AiSynthesisService.name);
  /** Une exécution à la fois dans ce processus : l'appel distant est long et payant. */
  private running = false;

  constructor(private readonly db: DataSource, private readonly quota: AiQuotaService) {}

  configuration() {
    const environment = appEnvironment();
    return {
      provider: environment.aiProvider,
      model: environment.aiModel,
      available: Boolean(this.apiKey()),
      maxAssertions: MAX_ASSERTIONS,
      minAssertions: MIN_ASSERTIONS,
    };
  }

  async start(speciesId: string, user: AuthenticatedUser) {
    if (!this.apiKey())
      throw new ServiceUnavailableException("La couche d'aide documentaire n'est pas configurée");
    const environment = appEnvironment();
    const input = await this.readInput(speciesId);
    const prompt = buildSynthesisPrompt(input);
    // Quota, verrou et écriture dans la même transaction (point 9) : hors transaction, le verrou serait relâché
    // avant l'INSERT et deux demandes simultanées franchiraient la borne ensemble.
    const id = await this.db.transaction(async (manager) => {
      const refusal = await this.quota.refusalFor(manager, user.id);
      if (refusal) throw new HttpException(refusal, HttpStatus.TOO_MANY_REQUESTS);
      const rows = await manager.query<Array<{ id: string }>>(
        `INSERT INTO ai_syntheses(species_id, provider, model, input_sha256, input_chars, assertion_count,
           metabolite_count, requested_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [
          speciesId, environment.aiProvider, environment.aiModel,
          createHash('sha256').update(prompt).digest('hex'), prompt.length,
          input.assertions.length, input.metabolites.length, user.id,
        ],
      ).catch((error: unknown) => {
        if (String(error).includes('ai_syntheses_active_idx'))
          throw new ConflictException('Une synthèse est déjà en cours pour cette plante');
        throw error;
      });
      await manager.query(
        "INSERT INTO audit_events(actor_id, entity_type, entity_id, action) VALUES ($1, 'ai_synthesis', $2, 'requested')",
        [user.id, rows[0].id],
      );
      return rows[0].id;
    });
    // L'appel distant dure. La requête rend la main tout de suite, comme les moteurs J7 et J8 (point 9).
    setImmediate(() => void this.drain());
    return { id, status: 'pending' as const };
  }

  /**
   * Lit, et rien de plus, ce que l'ADR autorise à envoyer : le nom de l'espèce, ses synonymes, les affirmations
   * documentaires qu'un réviseur a acceptées, et les métabolites dont la relation à l'espèce est acceptée.
   *
   * Une plante sans affirmation acceptée n'est pas synthétisable, et le dire est plus honnête que de demander au
   * modèle d'écrire à partir de rien.
   */
  /** `protected` pour qu'un test puisse vérifier les refus de lecture sans monter l'environnement complet. */
  protected async readInput(speciesId: string): Promise<SynthesisInput> {
    const species = await this.db.query<Array<{ scientificName: string; validationStatus: string }>>(
      'SELECT scientific_name AS "scientificName", validation_status AS "validationStatus" FROM botanical_species WHERE id = $1',
      [speciesId],
    );
    if (!species.length) throw new NotFoundException();
    if (species[0].validationStatus !== 'validated') throw new BadRequestException('species_not_validated');
    const synonyms = await this.db.query<Array<{ name: string }>>(
      'SELECT scientific_name AS name FROM species_synonyms WHERE species_id = $1 ORDER BY scientific_name LIMIT 20',
      [speciesId],
    );
    // Seules les affirmations acceptées, avec leurs sources acceptées. Une affirmation peut citer plusieurs
    // sources : elles sont regroupées, sans quoi la même affirmation partirait plusieurs fois.
    const assertions = await this.db.query<Array<SynthesisAssertion>>(
      `SELECT a.category, a.evidence_nature AS "evidenceNature", a.statement, a.population,
              a.plant_part AS "plantPart",
              COALESCE(string_agg(DISTINCT COALESCE(NULLIF(s.doi, ''), s.title), ' ; '), '') AS reference
         FROM documentary_assertions a
         LEFT JOIN assertion_sources x ON x.assertion_id = a.id
         LEFT JOIN scientific_sources s ON s.id = x.source_id AND s.review_status = 'accepted'
        WHERE a.species_id = $1 AND a.verification_status = 'accepted'
        GROUP BY a.id, a.category, a.evidence_nature, a.statement, a.population, a.plant_part, a.created_at
        ORDER BY a.category, a.created_at
        LIMIT $2`,
      [speciesId, MAX_ASSERTIONS],
    );
    if (assertions.length < MIN_ASSERTIONS) throw new BadRequestException('not_enough_accepted_assertions');
    const metabolites = await this.db.query<Array<SynthesisMetabolite>>(
      `SELECT m.preferred_name AS name,
              COALESCE(NULLIF(m.np_class, ''), NULLIF(m.classyfire_class, ''), '') AS "chemicalClass",
              COUNT(DISTINCT e.reference_doi)::int AS "articleCount"
         FROM species_metabolite_evidence e
         JOIN metabolites m ON m.id = e.metabolite_id
        WHERE e.species_id = $1 AND e.review_status = 'accepted'
        GROUP BY m.id, m.preferred_name, m.np_class, m.classyfire_class
        ORDER BY COUNT(DISTINCT e.reference_doi) DESC, m.preferred_name
        LIMIT $2`,
      [speciesId, MAX_METABOLITES],
    );
    return {
      scientificName: species[0].scientificName,
      synonyms: synonyms.map((row) => row.name),
      assertions,
      metabolites,
    };
  }

  /** Prend les synthèses en attente, une par une, tant qu'il en reste. */
  async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      let next = await this.claim();
      while (next) {
        await this.run(next);
        next = await this.claim();
      }
    } finally {
      this.running = false;
    }
  }

  /** Verrou en base : deux processus ne prennent jamais la même synthèse. */
  private async claim(): Promise<{ id: string; speciesId: string } | null> {
    // `UPDATE ... RETURNING` rend la paire [lignes, nombre]. Voir `src/database/returning.ts`.
    return returnedRow<{ id: string; speciesId: string }>(
      await this.db.query(
        `UPDATE ai_syntheses SET status = 'running', started_at = now()
          WHERE id = (SELECT id FROM ai_syntheses WHERE status = 'pending'
                       ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
          RETURNING id, species_id AS "speciesId"`,
      ),
    );
  }

  protected async run(job: { id: string; speciesId: string }): Promise<void> {
    try {
      const input = await this.readInput(job.speciesId);
      const answer = await this.provider().complete({
        system: SYNTHESIS_SYSTEM_PROMPT,
        user: buildSynthesisPrompt(input),
        maxOutputTokens: 8_000,
      });
      const { kept, discarded } = parseSynthesis(answer.text, input);
      // La couverture est comptée par le serveur, jamais demandée au modèle : c'est elle qui dit au rapport sur
      // quoi la synthèse se tait.
      const coverage = coverageOf(input.assertions, ASSERTION_CATEGORIES);
      await this.writeSections(job.id, kept, coverage, answer, discarded);
      this.logger.log(`synthèse ${job.id}: ${kept.length} section(s), ${discarded} écartée(s)`);
    } catch (error) {
      const message = error instanceof AiProviderError ? error.message : 'La synthèse a échoué';
      await this.db.query(
        "UPDATE ai_syntheses SET status = 'failed', safe_message = $2, finished_at = now() WHERE id = $1",
        [job.id, message],
      );
      this.logger.warn(`synthèse ${job.id}: ${message}`);
    }
  }

  /**
   * Écrit le texte produit. L'état de revue n'est pas touché : la synthèse reste `pending` jusqu'à ce qu'un
   * réviseur en décide, et une synthèse sans section retenue est marquée terminée sans rien à lire — ce qui est
   * plus clair qu'un échec, puisque l'appel a bien eu lieu.
   */
  private async writeSections(
    id: string,
    sections: ProposedSection[],
    coverage: { covered: Array<{ category: string; count: number }>; missing: string[] },
    answer: { model: string; responseId: string },
    discarded: number,
  ): Promise<void> {
    await this.db.query(
      `UPDATE ai_syntheses SET status = 'completed', model_version = $2, response_id = $3, sections = $4::jsonb,
              coverage = $5::jsonb, discarded_count = $6, finished_at = now() WHERE id = $1`,
      [id, answer.model, answer.responseId, JSON.stringify(sections), JSON.stringify(coverage), discarded],
    );
  }

  private apiKey(): string | undefined {
    const environment = appEnvironment();
    return environment.aiProvider === 'anthropic'
      ? environment.anthropicApiKey : environment.openrouterApiKey;
  }

  /** `protected` pour qu'un test puisse exécuter le flux complet sans appeler de fournisseur distant. */
  protected provider(): AiProvider {
    const environment = appEnvironment();
    const key = this.apiKey();
    if (!key) throw new AiProviderError("La couche d'aide documentaire n'est pas configurée");
    return environment.aiProvider === 'anthropic'
      ? new AnthropicProvider(key, environment.aiModel, environment.aiTimeoutMs)
      : new OpenRouterProvider(key, environment.aiModel, environment.aiTimeoutMs);
  }
}
