import { getDb } from './db.js';
import { enqueue, lastJobStatus, registerJob } from './jobs.js';
import { ask } from './llm.js';
import { describeArticle, getArticleSource, READING_RULES } from './summarize.js';

type ChatMessage = { id: number; role: 'user' | 'assistant' | 'error'; content: string };

const SYSTEM = `Rispondi a domande su un articolo, in italiano.
${READING_RULES}
Basati sull'articolo; se la risposta non c'è, dillo e, se utile, aggiungi ciò che sai specificando che non viene dall'articolo.
Scrivi testo semplice, senza markdown: frasi chiare e paragrafi brevi separati da una riga vuota.`;

export function getMessages(articleId: number) {
	return getDb()
		.prepare('SELECT id, role, content FROM chat_messages WHERE article_id = ? ORDER BY id')
		.all(articleId) as ChatMessage[];
}

// True while the last question is waiting for an answer.
export function isAnswering(articleId: number) {
	const status = lastJobStatus('chat', { articleId });
	return status === 'queued' || status === 'running';
}

export function askQuestion(articleId: number, question: string) {
	getDb()
		.prepare(`INSERT INTO chat_messages (article_id, role, content) VALUES (?, 'user', ?)`)
		.run(articleId, question);
	// Not unique: a question asked while the previous answer is being written
	// needs a job of its own. A job finding no question to answer does nothing.
	enqueue('chat', { articleId });
}

async function answer({ articleId }: { articleId: number }) {
	const db = getDb();
	const messages = getMessages(articleId).filter((m) => m.role !== 'error');
	if (messages.at(-1)?.role !== 'user') return;

	const article = getArticleSource(articleId);
	if (!article) return;

	const conversation = messages
		.map((m) => `${m.role === 'user' ? 'Utente' : 'Assistente'}: ${m.content}`)
		.join('\n\n');

	const prompt = [
		describeArticle(article),
		'',
		'Conversazione:',
		conversation,
		'',
		'Rispondi all\'ultima domanda dell\'utente.'
	].join('\n');

	const reply = (await ask(prompt, { system: SYSTEM, tier: 'smart', web: Boolean(article.url) })).trim();
	db.prepare(`INSERT INTO chat_messages (article_id, role, content) VALUES (?, 'assistant', ?)`).run(
		articleId,
		reply
	);
}

export function setupChat() {
	registerJob('chat', answer, ({ articleId }, message) => {
		getDb()
			.prepare(`INSERT INTO chat_messages (article_id, role, content) VALUES (?, 'error', ?)`)
			.run(articleId, `Risposta non riuscita: ${message}`);
	});
}
