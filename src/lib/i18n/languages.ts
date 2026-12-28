// The languages Metafeed speaks, by the code APP_LANGUAGE takes. The code is
// also the language phonon-tts reads with: en, it, fr, de, es, pt, nl, …
import { en } from './en.js';
import { it } from './it.js';

export const LANGUAGES = { en, it };

export type Language = keyof typeof LANGUAGES;

export const isLanguage = (code: string): code is Language => Object.hasOwn(LANGUAGES, code);
