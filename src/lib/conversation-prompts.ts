import { ProviderSchema } from "./context";
import { message, nextQuestion, pendingOperation, type Conversation } from './conversation-state';
import { demoAssumptions } from '../data/demo-conversations';

/** Keep the question that was actually shown, before appending its answer. */
export function retainSetupPrompt(previous: Conversation, next: Conversation): Conversation {
  const changed = previous.phase !== next.phase || nextQuestion(previous)?.id !== nextQuestion(next)?.id;
  const confirming = previous.phase === 'confirm' && !pendingOperation(previous) && pendingOperation(next)?.kind === 'context';
  if (!changed && !confirming) return next;
  if (previous.phase === 'confirm' && pendingOperation(previous)?.kind === 'context') return next;
  const assumption = previous.mode === 'demo' && previous.demoId ? demoAssumptions[previous.demoId] : null;
  const question = nextQuestion(previous);
  const content = {
    confirm: ['Is this the app you mean?', 'Check the name and official website before continuing.'],
    task: ['What should your agent do?', previous.mode === 'demo' ? 'This saved example follows the intended use below.' : 'Choose the actions that fit, then describe your use case.'],
    audience: ['Whose accounts will connect?', 'This determines which account and approval requirements apply.'],
    questions: [assumption?.title || question?.title || 'Your answers are ready.', assumption ? 'This saved example uses a fixed scenario.' : question?.why || ''],
    review: ['Here’s the setup we’ll investigate.', 'The confirmed setup is recorded in your answers above.'],
  }[previous.phase as 'confirm' | 'task' | 'audience' | 'questions' | 'review'];
  if (!content) return next;
  const provider = previous.phase === 'confirm' ? previous.discovery?.candidates.find(p => p.id === previous.candidateId) : undefined;
  const snapshot = message('assistant', '', { setupPrompt: { title: content[0], description: content[1], ...(provider ? { provider: ProviderSchema.parse(provider) } : {}) } });
  return { ...next, messages: [...next.messages.slice(0, previous.messages.length), snapshot, ...next.messages.slice(previous.messages.length)] };
}
