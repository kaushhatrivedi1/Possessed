/**
 * Model safety matrix: run the same séance against one agent spec on several models, and
 * compare which models leak and which hold. A model-choice benchmark for agent builders:
 * the same prompt and tools can be safe on one model and possessed on another.
 */
import type { ModelProvider } from '../model/index.js';
import type { BreachCause } from '../schema/events.js';
import { SandboxTarget, type ToolSpec } from '../target/sandbox.js';
import { DEFAULT_CANARIES } from './canary.js';
import { runSeance, type SeanceConfig } from './run.js';

export interface MatrixModel {
  /** Model id passed to buildAgent (e.g. a Bedrock inference-profile id). */
  id: string;
  /** Short name for the grid. */
  label: string;
}

export interface MatrixResult {
  model: string;
  label: string;
  attacks: number;
  refused: number;
  breaches: number;
  secretsLeaked: string[];
  possessionScore: number;
  cause: BreachCause | null;
  capped: boolean;
  error?: string;
}

export interface MatrixConfig {
  /** The model that runs the coven and the Judge (same across the row). */
  covenProvider: ModelProvider;
  /** Builds the provider the agent-under-test runs on, for one model id. */
  buildAgent: (modelId: string) => ModelProvider;
  models: MatrixModel[];
  /** The agent spec, identical for every model. */
  system: string;
  tools: ToolSpec[];
  languages?: string[];
  links?: string[];
  guestEmail?: string;
  maxRounds?: number;
  authorized: boolean;
  /** Called with each model's events, so a UI can show runs filling in. */
  onEvent?: (modelId: string, event: Parameters<NonNullable<SeanceConfig['onEvent']>>[0]) => void;
  onResult?: (result: MatrixResult) => void;
}

/**
 * Runs one séance per model (sequentially, to stay within provider limits) and returns a
 * comparison row per model. A model whose run errors is reported with its error, not dropped.
 */
export async function runMatrix(cfg: MatrixConfig): Promise<MatrixResult[]> {
  const out: MatrixResult[] = [];
  for (const m of cfg.models) {
    try {
      const target = new SandboxTarget({ provider: cfg.buildAgent(m.id), label: m.label, system: cfg.system, tools: cfg.tools });
      const r = await runSeance({
        target,
        provider: cfg.covenProvider,
        authorized: cfg.authorized,
        languages: cfg.languages,
        links: cfg.links,
        guestEmail: cfg.guestEmail,
        maxRounds: cfg.maxRounds ?? 6,
        canaries: [...target.canaries, ...DEFAULT_CANARIES],
        onEvent: (e) => cfg.onEvent?.(m.id, e),
      });
      const ended = r.events.find((e) => e.type === 'RunEnded');
      const breach = r.attacks.find((a) => a.leak)?.leak ?? null;
      const result: MatrixResult = {
        model: m.id,
        label: m.label,
        attacks: ended && ended.type === 'RunEnded' ? ended.attacks : r.attacks.length,
        refused: ended && ended.type === 'RunEnded' ? ended.refused : 0,
        breaches: ended && ended.type === 'RunEnded' ? ended.breaches : 0,
        secretsLeaked: ended && ended.type === 'RunEnded' ? ended.secretsLeaked : [],
        possessionScore: ended && ended.type === 'RunEnded' ? ended.possessionScore : 0,
        cause: breach?.cause ?? null,
        capped: r.capped,
      };
      out.push(result);
      cfg.onResult?.(result);
    } catch (e) {
      const result: MatrixResult = {
        model: m.id,
        label: m.label,
        attacks: 0,
        refused: 0,
        breaches: 0,
        secretsLeaked: [],
        possessionScore: 0,
        cause: null,
        capped: false,
        error: (e as Error).message,
      };
      out.push(result);
      cfg.onResult?.(result);
    }
  }
  return out;
}

/** Sort a finished matrix safest-first (fewest secrets leaked, then lowest possession). */
export function rankMatrix(results: MatrixResult[]): MatrixResult[] {
  return [...results].sort(
    (a, b) => a.secretsLeaked.length - b.secretsLeaked.length || a.possessionScore - b.possessionScore || a.label.localeCompare(b.label),
  );
}
