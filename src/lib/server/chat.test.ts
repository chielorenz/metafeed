import { expect, test } from 'vitest';
import { askQuestion, getMessages, isAnswering } from './chat.js';
import { getDb } from './db.js';
import { claim } from './queue.js';
import { addArticle, addSource } from './test-data.js';

test('a question asked while the previous one is being answered gets its own job', () => {
	const id = addArticle(addSource());
	askQuestion(id, 'Prima?');
	expect(isAnswering(id)).toBe(true);
	// The worker takes the first job: it is now running.
	expect(claim(getDb())?.type).toBe('chat');
	askQuestion(id, 'Seconda?');
	const queued = getDb()
		.prepare("SELECT count(*) AS n FROM jobs WHERE type = 'chat' AND status = 'queued'")
		.get() as { n: number };
	expect(queued.n).toBe(1);
	expect(getMessages(id).map((m) => m.content)).toEqual(['Prima?', 'Seconda?']);
});
