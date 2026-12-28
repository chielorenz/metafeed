// The language of this installation (APP_LANGUAGE), fixed while the app runs:
// the same on the server and in the browser.
import { APP_LANGUAGE } from '$app/env/public';
import { LANGUAGES } from './languages.js';

export const lang = APP_LANGUAGE;
export const m = LANGUAGES[lang];
