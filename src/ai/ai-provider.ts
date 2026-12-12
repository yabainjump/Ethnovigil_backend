import Anthropic from '@anthropic-ai/sdk';

/**
 * J10 (ADR-0034), point 4 : une seule couche, deux fournisseurs interchangeables par configuration. L'appel part
 * du serveur et de lui seul. Le texte envoyé est celui que `ai-extraction.prompt.ts` a construit : aucun autre
 * chemin ne mène ici.
 */
export interface AiCompletionRequest {
  system: string;
  user: string;
  maxOutputTokens: number;
}

export interface AiCompletionResult {
  text: string;
  /** Le modèle tel que le fournisseur le nomme dans sa réponse, et non celui qui a été demandé. */
  model: string;
  responseId: string;
}

export interface AiProvider {
  readonly name: 'anthropic' | 'openrouter';
  readonly model: string;
  complete(request: AiCompletionRequest): Promise<AiCompletionResult>;
}

/** Levée quand le fournisseur ne répond pas ou répond mal : le message reste sans détail technique. */
export class AiProviderError extends Error {}

/**
 * API Claude d'Anthropic, par le SDK officiel. La rétention standard est acceptée par l'ADR-0034 parce que seules
 * des données scientifiques publiques sortent du serveur.
 */
export class AnthropicProvider implements AiProvider {
  readonly name = 'anthropic' as const;
  private readonly client: Anthropic;

  constructor(apiKey: string, readonly model: string, private readonly timeoutMs: number) {
    this.client = new Anthropic({ apiKey });
  }

  async complete(request: AiCompletionRequest): Promise<AiCompletionResult> {
    try {
      // `fallbacks: 'default'` laisse Anthropic rejouer la requête sur un modèle de repli si un classificateur
      // de sécurité décline la demande. Un résumé d'article de toxicologie parle de poisons et d'effets
      // indésirables : le cas n'a rien de théorique ici.
      const message = await this.client.beta.messages.create(
        {
          model: this.model,
          max_tokens: request.maxOutputTokens,
          system: request.system,
          messages: [{ role: 'user', content: request.user }],
          output_config: { effort: 'medium' },
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        },
        { timeout: this.timeoutMs },
      );
      if (message.stop_reason === 'refusal')
        throw new AiProviderError('Le modèle a refusé de traiter ce texte');
      const text = message.content
        .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text')
        .map((block) => block.text)
        .join('\n')
        .trim();
      if (!text) throw new AiProviderError('Réponse vide du fournisseur');
      return { text, model: message.model, responseId: message.id };
    } catch (error) {
      throw asProviderError(error);
    }
  }
}

/**
 * OpenRouter, retenu par l'ADR-0022 et conservé. Le compte impose le routage vers des fournisseurs à rétention
 * nulle ; cette classe ne fait qu'envoyer la requête, le réglage vit dans le compte.
 */
export class OpenRouterProvider implements AiProvider {
  readonly name = 'openrouter' as const;

  constructor(private readonly apiKey: string, readonly model: string, private readonly timeoutMs: number) {}

  async complete(request: AiCompletionRequest): Promise<AiCompletionResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          model: this.model,
          max_tokens: request.maxOutputTokens,
          messages: [
            { role: 'system', content: request.system },
            { role: 'user', content: request.user },
          ],
        }),
      });
      if (!response.ok) throw new AiProviderError(`Le fournisseur a refusé la requête (${response.status})`);
      const payload = (await response.json()) as {
        id?: string;
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = String(payload.choices?.[0]?.message?.content ?? '').trim();
      if (!text) throw new AiProviderError('Réponse vide du fournisseur');
      return { text, model: String(payload.model ?? this.model), responseId: String(payload.id ?? '') };
    } catch (error) {
      throw asProviderError(error);
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Un échec de fournisseur ne doit jamais remonter tel quel : il porterait l'URL, parfois la clé, et le détail de
 * l'erreur distante. Seul un message court est conservé, et il finit dans `ai_extractions.safe_message`.
 */
function asProviderError(error: unknown): AiProviderError {
  if (error instanceof AiProviderError) return error;
  if (error instanceof Error && error.name === 'AbortError')
    return new AiProviderError("Le fournisseur n'a pas répondu dans le délai imparti");
  return new AiProviderError("Le fournisseur d'IA est indisponible");
}
