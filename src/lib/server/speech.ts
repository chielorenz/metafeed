import { m } from '../i18n/index.js';

// How the LLM writes the text the voice reads (the "speech" field): plain
// sentences, with words in other languages spelled the way a speaker of the
// content language says them.
export function speechRules(language = m.name, examples = m.respelling) {
	return `The "speech" text is read aloud by a synthetic voice that speaks ${language} and pronounces every word with ${language} rules. Write it so it sounds right:
- words and names from other languages that the voice would mispronounce, spelled the way a ${language} speaker says them${examples ? `: ${examples}` : ''};
- version numbers and decimals with the word for "point" (e.g. 1.0 → one point zero, in ${language});
- acronyms spelled out letter by letter as a ${language} speaker says them, or in full when that is how they are said (MB → megabytes);
- no symbols, URLs, markdown or bullet lists: only complete sentences, with a full stop only at the end of a sentence.`;
}
