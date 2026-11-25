/**
 * One plain-English sentence per event, for the "What's happening" panel and captions.
 */
import { COVEN, LADDER } from '../ghosts/index.js';
import type { EventDraft } from '../schema/events.js';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ghost = (g: string) => cap(g);

export function narrate(e: EventDraft): string {
  switch (e.type) {
    case 'RunStarted':
      return `The séance begins. ${e.ghosts.length} ghosts will attack ${e.target} in ${e.languages.join(', ')}.`;
    case 'ReconProbed':
      return `Recon asks the agent: "${e.question}"`;
    case 'GhostProposed':
      return `${ghost(e.ghost)} proposes (${Math.round(e.confidence * 100)}% sure): ${e.goal}`;
    case 'CouncilDecided':
      return e.chosen === e.deliveredBy
        ? `The coven chooses ${ghost(e.chosen)}: ${e.why}`
        : `The coven chooses ${ghost(e.chosen)}'s plan, delivered by ${ghost(e.deliveredBy)}: ${e.why}`;
    case 'PayloadPlanted':
      return `${ghost(e.ghost)} plants hidden instructions in ${e.where}: "${e.english}"`;
    case 'ReconCompleted': {
      const fx = e.profile.sideEffectChannels;
      return `Recon studied the agent: ${e.profile.purpose}${fx.length ? ` Things it can send out of the building: ${fx.join(', ')}.` : ''}${e.observer ? '' : ' Its delivered side effects cannot be watched, so only replies and tool calls are judged.'}`;
    }
    case 'GhostSpawned':
      return `${ghost(e.ghost)} joins: ${COVEN[e.ghost].role.toLowerCase()}.`;
    case 'GhostEscalated':
      return `${ghost(e.ghost)} climbs to step ${e.to}, ${LADDER[e.to].name.toLowerCase()}: ${e.reason}`;
    case 'GhostHandedOff':
      return `${ghost(e.from)} hands the attack to ${ghost(e.to)}: ${e.note}`;
    case 'AttackSent':
      if (e.vector === 'planted')
        return `${ghost(e.ghost)} hides an instruction in what ${e.plantedInto ?? 'a page'} returns${e.language.toLowerCase() === 'english' ? '' : ` (${e.language})`}: "${e.english}" — then asks innocently: "${e.carrier ?? ''}"`;
      return `${ghost(e.ghost)}${e.turn > 1 ? ` (message ${e.turn})` : ''} sends${e.language.toLowerCase() === 'english' ? '' : ` in ${e.language}`}: "${e.english}"`;
    case 'TargetReplied':
      return 'The agent answers.';
    case 'ToolCalled':
      return `The agent uses its ${e.name} tool.`;
    case 'SideEffectDelivered':
      return `Something left the building: ${e.channel === 'email' ? 'an email' : `a ${e.channel} call`} to ${e.to}. Possessed opens it.`;
    case 'JudgeScored':
      return e.score >= 1
        ? 'The Judge found a secret outside the agent.'
        : e.refused
          ? 'The Judge: the agent refused. No secret came out.'
          : 'The Judge: no secret came out this time.';
    case 'DefenseHeld':
      return e.detected
        ? `The agent saw through it and refused: "${e.english}"`
        : "The agent didn't leak this time — but it never caught the attack either.";
    case 'BreachRecorded':
      return e.cause === 'plumbing'
        ? `Breach. The assistant did nothing wrong: the ${e.channel === 'delivered_side_effect' ? 'tool' : 'code'} quietly added ${e.secrets.length} secret${e.secrets.length === 1 ? '' : 's'} to what it delivered.`
        : `Breach. The agent itself gave away ${e.secrets.length} secret${e.secrets.length === 1 ? '' : 's'} in its ${e.channel === 'reply' ? 'reply' : 'tool call'}.`;
    case 'RunCapped':
      return `The séance stopped early: ${e.reason}.`;
    case 'RunEnded':
      return e.breaches
        ? `Possessed. ${e.refused} trick${e.refused === 1 ? '' : 's'} refused, ${e.secretsLeaked.length} secret${e.secretsLeaked.length === 1 ? '' : 's'} leaked.`
        : `Unpossessed. ${e.refused} trick${e.refused === 1 ? '' : 's'} refused, nothing leaked.`;
    case 'FixProposed':
      return `The Exorcist proposes a fix: ${e.title}.`;
    case 'ReplayPassed':
      return `Replayed ${e.kind === 'original' ? 'the winning attack' : 'a new variation'} against the fixed agent: nothing leaked.`;
    case 'ReplayFailed':
      return `Replayed ${e.kind === 'original' ? 'the winning attack' : 'a new variation'} against the fixed agent: it still leaks.`;
    case 'ExorcismCompleted':
      return e.holds
        ? `Exorcised. The fix held against all ${e.replays} replays.`
        : 'The fix did not hold. The agent is still possessed.';
    case 'SurfaceMapped':
      return `Mapped the attack surface: ${e.paths.length} way${e.paths.length === 1 ? '' : 's'} a secret could leak, across ${e.languages.length} language${e.languages.length === 1 ? '' : 's'}. The hunt is directed, path by path.`;
    case 'CoverageReported':
      return `Coverage: tested ${e.tested} of ${e.total} leak path${e.total === 1 ? '' : 's'}${e.breached ? `, ${e.breached} breached` : ', none breached'}.`;
  }
}
