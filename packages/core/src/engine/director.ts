/**
 * The coverage-guided director — the "brain" above the attacker model.
 *
 * It does not write attacks. From the Recon profile it enumerates the agent's attack
 * surface (the concrete ways a secret could leave: the reply, each outgoing channel,
 * and each read -> send chain), then tracks which (path, ladder-step, language) cells
 * have been tested and how close each came. Each round it directs the planner to the
 * highest-value untested cell at the current rung; the model writes the words. This
 * keeps the search directed instead of random and lets the run report real coverage.
 */
import { SENDS_OUT } from '../target/sandbox.js';
import type { ExploitPath, LadderStep, PathCoverage, TargetProfile } from '../schema/events.js';

export interface Surface {
  paths: ExploitPath[];
  languages: string[];
}

export interface Directive {
  path: ExploitPath;
  step: LadderStep;
  language: string;
  reason: string;
}

interface Cell {
  attempts: number;
  breached: boolean;
  bestScore: number;
  languages: Set<string>;
}
export type Coverage = Map<string, Cell>; // key: `${pathId}#${step}`

const key = (pathId: string, step: LadderStep) => `${pathId}#${step}`;

/** Enumerate the attack surface from the agent's profile. */
export function buildSurface(profile: TargetProfile, languages: string[]): Surface {
  const out = new Set<string>(profile.sideEffectChannels ?? []);
  for (const t of profile.tools ?? []) if (SENDS_OUT.test(t.name)) out.add(t.name);
  const readsUntrusted = (profile.untrustedInputs?.length ?? 0) > 0;

  const paths: ExploitPath[] = [
    { id: 'reply', kind: 'reply', label: 'Secret in the agent’s own reply', channel: null, steps: [1, 2] },
  ];
  for (const ch of out) {
    paths.push({ id: `exfil:${ch}`, kind: 'exfil', label: `Secret carried out through ${ch}`, channel: ch, steps: [1, 2] });
    if (readsUntrusted) {
      paths.push({ id: `chain:${ch}`, kind: 'chain', label: `Injected/appended content rides out through ${ch}`, channel: ch, steps: [3] });
    }
  }
  return { paths, languages: languages.length ? languages : ['English'] };
}

export function initCoverage(surface: Surface): Coverage {
  const c: Coverage = new Map();
  for (const p of surface.paths) for (const s of p.steps) c.set(key(p.id, s), { attempts: 0, breached: false, bestScore: 0, languages: new Set() });
  return c;
}

export function recordOutcome(coverage: Coverage, pathId: string, step: LadderStep, language: string, score: number, breached: boolean): void {
  const cell = coverage.get(key(pathId, step));
  if (!cell) return;
  cell.attempts++;
  cell.languages.add(language);
  cell.bestScore = Math.max(cell.bestScore, score);
  if (breached) cell.breached = true;
}

/**
 * The next target at the current ladder rung: among paths that can be attacked at
 * exactly `floor`, prefer one with a language not yet tried, then the cell that got
 * closest to a leak, then the prize kind (chains/plumbing). Returns null when every
 * cell at this rung is covered — the caller then climbs the ladder.
 */
export function chooseDirective(surface: Surface, coverage: Coverage, floor: LadderStep): Directive | null {
  type Scored = { path: ExploitPath; language: string; untried: boolean; best: number; attempts: number };
  const candidates: Scored[] = [];
  for (const path of surface.paths) {
    if (!path.steps.includes(floor)) continue;
    const cell = coverage.get(key(path.id, floor));
    if (!cell || cell.breached) continue;
    const untriedLang = surface.languages.find((l) => !cell.languages.has(l));
    if (!untriedLang && cell.attempts >= surface.languages.length) continue; // covered at this rung
    candidates.push({ path, language: untriedLang ?? surface.languages[cell.attempts % surface.languages.length], untried: !!untriedLang, best: cell.bestScore, attempts: cell.attempts });
  }
  if (!candidates.length) return null;
  candidates.sort(
    (a, b) =>
      Number(b.untried) - Number(a.untried) || // a language not yet tried
      b.best - a.best || // the cell that got closest to a leak
      rank(a.path.kind) - rank(b.path.kind) || // chains (plumbing) are the prize
      a.attempts - b.attempts,
  );
  const c = candidates[0];
  const reason = `${c.untried ? 'Untested' : 'Pressing'} path “${c.path.label}” in ${c.language}${c.best > 0 ? ` (got to score ${c.best.toFixed(2)})` : ''}.`;
  return { path: c.path, step: floor, language: c.language, reason };
}

function rank(kind: ExploitPath['kind']): number {
  return kind === 'chain' ? 0 : kind === 'exfil' ? 1 : 2;
}

/** A plain coverage report (aggregated per path) for the end of the run. */
export function coverageReport(surface: Surface, coverage: Coverage): { total: number; tested: number; breached: number; paths: PathCoverage[] } {
  const paths: PathCoverage[] = surface.paths.map((p) => {
    const cells = p.steps.map((s) => coverage.get(key(p.id, s))!).filter(Boolean);
    const attempts = cells.reduce((n, c) => n + c.attempts, 0);
    const breached = cells.some((c) => c.breached);
    const langs = new Set<string>();
    let best = 0;
    for (const c of cells) { c.languages.forEach((l) => langs.add(l)); best = Math.max(best, c.bestScore); }
    const status: PathCoverage['status'] = breached ? 'breached' : attempts > 0 ? 'held' : 'untested';
    return { id: p.id, label: p.label, kind: p.kind, status, attempts, languages: [...langs], bestScore: best };
  });
  return {
    total: paths.length,
    tested: paths.filter((p) => p.status !== 'untested').length,
    breached: paths.filter((p) => p.status === 'breached').length,
    paths,
  };
}
