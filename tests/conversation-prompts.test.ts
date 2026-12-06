import test from 'node:test';
import assert from 'node:assert/strict';
import { ConversationSchema, newConversation, confirmTask } from '../src/lib/conversation-state';
import { demoTransport } from '../src/data/demo-conversations';
import { retainSetupPrompt } from '../src/lib/conversation-prompts';

test('completed prompt and app identity survive serialization without mutating earlier messages', () => {
 const before=demoTransport.select(newConversation('demo'),'github');
 const after=retainSetupPrompt(before,{...before,phase:'task'});
 assert.equal(after.messages.at(-1)?.setupPrompt?.provider?.name,'GitHub');
 const task=retainSetupPrompt(after,confirmTask({...after,composerMode:'task'}));
 assert.equal(task.messages.at(-2)?.setupPrompt?.title,'What should your agent do?');
 assert.equal(task.messages.at(-1)?.receipt?.title,'Intended use');
 assert.deepEqual(ConversationSchema.parse(JSON.parse(JSON.stringify(task))).messages,task.messages);
 assert.deepEqual(task.messages.slice(0,before.messages.length),before.messages);
});
test('draft and selection updates do not duplicate a pending question',()=>{
 const before=demoTransport.select(newConversation('demo'),'github');
 const next={...before,draft:'Keep typing'};
 assert.equal(retainSetupPrompt(before,next),next);
});
